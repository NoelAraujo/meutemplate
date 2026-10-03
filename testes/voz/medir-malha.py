#!/usr/bin/env python3
"""Mede uma chamada WebRTC em malha com N participantes locais e microfones falsos."""
from __future__ import annotations

import argparse
import ipaddress
import json
import threading
import time
from datetime import datetime, timezone
from http.server import ThreadingHTTPServer

from playwright.sync_api import sync_playwright

from testar import CHROME, DIR, Handler


def resumo_pessoa(antes: dict, depois: dict) -> dict:
    iniciais = {par['peer']: par for par in antes['peers']}
    duracao = (depois['measuredAt'] - antes['measuredAt']) / 1000
    assert duracao > 0
    bytes_audio = 0
    bytes_transporte = 0
    bytes_recebidos = 0
    bytes_ip_udp_estimados = 0
    conexoes = []
    for par in depois['peers']:
        anterior = iniciais[par['peer']]
        assert par['connectionState'] == 'connected', f"{depois['id']} -> {par['peer']} desconectou"
        assert par['codec'] == 'audio/opus', f"codec inesperado em {depois['id']} -> {par['peer']}"
        assert par['outbound'] and anterior['outbound'] and par['inbound'] and anterior['inbound'], f"RTP ausente: {depois['id']} -> {par['peer']}, antes=({bool(anterior['outbound'])},{bool(anterior['inbound'])}), depois=({bool(par['outbound'])},{bool(par['inbound'])})"
        assert par['candidatePair'] and anterior['candidatePair']
        assert len(par['transports']) == len(anterior['transports']) == 1
        bytes_audio += par['outbound']['bytes'] - anterior['outbound']['bytes']
        delta_transporte = par['transports'][0]['bytesSent'] - anterior['transports'][0]['bytesSent']
        assert delta_transporte >= par['outbound']['bytes'] - anterior['outbound']['bytes'], 'contador do transporte menor que RTP'
        bytes_transporte += delta_transporte
        pacotes = par['transports'][0]['packetsSent'] - anterior['transports'][0]['packetsSent']
        versao_ip = ipaddress.ip_address(par['candidatePair']['remoteAddress']).version
        cabecalho_ip_udp = 48 if versao_ip == 6 else 28
        bytes_ip_udp_estimados += delta_transporte + pacotes * cabecalho_ip_udp
        bytes_recebidos += par['inbound']['bytes'] - anterior['inbound']['bytes']
        conexoes.append({
            'par': par['peer'],
            'pacotes_rtp_por_segundo': round((par['outbound']['packets'] - anterior['outbound']['packets']) / duracao, 2),
            'upload_audio_kbps': round((par['outbound']['bytes'] - anterior['outbound']['bytes']) * 8 / duracao / 1000, 2),
            'upload_transporte_kbps': round(delta_transporte * 8 / duracao / 1000, 2),
            'upload_estimado_ip_udp_kbps': round((delta_transporte + pacotes * cabecalho_ip_udp) * 8 / duracao / 1000, 2),
            'versao_ip': versao_ip,
            'codec': par['codec'],
            'ice': par['candidatePair']['localCandidateType'],
        })
    return {
        'id': depois['id'],
        'conexoes': conexoes,
        'duracao_segundos': round(duracao, 3),
        'upload_audio_kbps': round(bytes_audio * 8 / duracao / 1000, 2),
        'upload_transporte_kbps': round(bytes_transporte * 8 / duracao / 1000, 2),
        'upload_estimado_ip_udp_kbps': round(bytes_ip_udp_estimados * 8 / duracao / 1000, 2),
        'download_audio_kbps': round(bytes_recebidos * 8 / duracao / 1000, 2),
        'erros_navegador': [e for e in depois['events'] if e['evento'].startswith('erro-') or e['evento'] == 'autoplay-falhou'],
    }


def medir_periodo(paginas: dict, nomes: list[str], segundos: float) -> dict:
    antes = {nome: pagina.evaluate('window.snapshot()') for nome, pagina in paginas.items()}
    time.sleep(segundos)
    depois = {nome: pagina.evaluate('window.snapshot()') for nome, pagina in paginas.items()}
    pessoas = [resumo_pessoa(antes[nome], depois[nome]) for nome in nomes]
    assert all(len(p['conexoes']) == len(nomes) - 1 for p in pessoas)
    assert not any(p['erros_navegador'] for p in pessoas), 'erros WebRTC registrados'
    uploads = [p['upload_transporte_kbps'] for p in pessoas]
    uploads_estimados = [p['upload_estimado_ip_udp_kbps'] for p in pessoas]
    return {
        'upload_total_audio_mbps': round(sum(p['upload_audio_kbps'] for p in pessoas) / 1000, 3),
        'upload_total_transporte_mbps': round(sum(uploads) / 1000, 3),
        'upload_total_estimado_ip_udp_mbps': round(sum(uploads_estimados) / 1000, 3),
        'upload_transporte_por_pessoa_kbps': {'min': round(min(uploads), 2), 'media': round(sum(uploads) / len(uploads), 2), 'max': round(max(uploads), 2)},
        'upload_estimado_ip_udp_por_pessoa_kbps': {'min': round(min(uploads_estimados), 2), 'media': round(sum(uploads_estimados) / len(uploads_estimados), 2), 'max': round(max(uploads_estimados), 2)},
        'pessoas': pessoas,
    }


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument('--participantes', type=int, default=10)
    parser.add_argument('--segundos', type=float, default=8)
    parser.add_argument('--comparar', action='store_true', help='compara padrão, 16 kbps, 12 kbps e quatro participantes mudos')
    parser.add_argument('--dtx', action='store_true', help='solicita Opus DTX no SDP remoto do laboratório')
    parser.add_argument('--ptime', type=int, choices=[20, 40, 60], help='solicita duração do pacote Opus em milissegundos')
    args = parser.parse_args()
    if not 2 <= args.participantes <= 12:
        parser.error('use entre 2 e 12 participantes')
    nomes = [f'p{i:02d}' for i in range(args.participantes)]
    servidor = ThreadingHTTPServer(('127.0.0.1', 0), Handler)
    threading.Thread(target=servidor.serve_forever, daemon=True).start()
    base = f'http://127.0.0.1:{servidor.server_port}'
    inicio = time.monotonic()
    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=CHROME, headless=True, args=[
                '--no-sandbox', '--use-fake-device-for-media-stream',
                '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required',
            ])
            contextos = {nome: browser.new_context(permissions=['microphone']) for nome in nomes}
            paginas = {nome: contextos[nome].new_page() for nome in nomes}
            erros_console = []
            for nome, pagina in paginas.items():
                pagina.on('pageerror', lambda erro, n=nome: erros_console.append({'participante': n, 'erro': str(erro)}))
                pagina.goto(f'{base}/index.html?id={nome}' + ('&dtx=1' if args.dtx else '') + (f'&ptime={args.ptime}' if args.ptime else ''))
                pagina.wait_for_function("document.querySelector('#status').textContent.startsWith('captura-iniciada')", timeout=15000)
            print(f'{len(nomes)} participantes capturando áudio; criando {len(nomes) * (len(nomes) - 1) // 2} pares...', flush=True)
            for a in nomes:
                for b in nomes:
                    if a != b:
                        paginas[a].evaluate('(peer) => window.beginCall(peer)', b)
            prazo = time.monotonic() + 90
            ultima_mensagem = 0
            while time.monotonic() < prazo:
                pendentes = 0
                for nome, pagina in paginas.items():
                    for pacote in pagina.evaluate('window.drainSignals()'):
                        destino = pacote['to']
                        assert destino in paginas and destino != nome
                        paginas[destino].evaluate('(m) => window.receiveSignal(m.de, m.signal)', {'de': nome, 'signal': pacote['signal']})
                        pendentes += 1
                conectados = sum(paginas[a].evaluate('(peer) => window.connectionState(peer)', b) == 'connected' for a in nomes for b in nomes if a != b)
                if conectados == 0 and pendentes == 0:
                    erros_sinalizacao = {n: p.evaluate('window.errors()') for n, p in paginas.items()}
                    erros_sinalizacao = {n: e for n, e in erros_sinalizacao.items() if e}
                    assert not erros_sinalizacao, f'erros durante a sinalização: {erros_sinalizacao}'
                if conectados == len(nomes) * (len(nomes) - 1):
                    break
                if time.monotonic() - ultima_mensagem > 8:
                    print(f'conectados {conectados}/{len(nomes) * (len(nomes) - 1)}; sinais nesta rodada {pendentes}', flush=True)
                    ultima_mensagem = time.monotonic()
                time.sleep(.05)
            else:
                raise AssertionError(f'apenas {conectados}/{len(nomes) * (len(nomes) - 1)} conexões estabelecidas')
            if args.dtx:
                assert all(pagina.evaluate('window.dtxSolicitadoEmTodos()') for pagina in paginas.values()), 'DTX não apareceu no SDP remoto de todos os pares'
            if args.ptime:
                assert all(pagina.evaluate('window.ptimeSolicitadoEmTodos()') for pagina in paginas.values()), 'ptime não apareceu no SDP remoto de todos os pares'
            print('Malha conectada; medindo bytes...', flush=True)
            resultado = {
                'utc': datetime.now(timezone.utc).isoformat(),
                'participantes': len(nomes),
                'conexoes_direcionais': len(nomes) * (len(nomes) - 1),
                'pares_webrtc': len(nomes) * (len(nomes) - 1) // 2,
                'duracao_alvo_segundos': args.segundos,
                'ambiente': f'{len(nomes)} contextos Chromium em um computador, microfone falso, ICE sem STUN/TURN',
                'opusDtxSolicitado': args.dtx,
                'ptimeSolicitadoMs': args.ptime,
            }
            if args.comparar:
                fases = []
                def fase(nome: str, bitrate: int | None, mudos: int) -> None:
                    print(f'Medindo {nome}...', flush=True)
                    if bitrate is not None:
                        for pagina in paginas.values():
                            efetivos = pagina.evaluate('(bps) => window.setMaxBitrate(bps)', bitrate)
                            assert len(efetivos) == len(nomes) - 1 and all(x == bitrate for x in efetivos)
                    if mudos:
                        for participante in nomes[1:]:
                            paginas[participante].evaluate('window.setMuted(true)')
                    time.sleep(1.5)
                    metricas = medir_periodo(paginas, nomes, args.segundos)
                    fases.append({'cenario': nome, 'maxBitratePorFluxo': bitrate, 'participantesMudos': mudos, **metricas})
                    print(f"  IP/UDP estimado: {metricas['upload_total_estimado_ip_udp_mbps']} Mbps", flush=True)
                fase('padrao', None, 0)
                fase('max16k', 16000, 0)
                fase('max12k', 12000, 0)
                fase('max12k_4mudos', 12000, len(nomes) - 1)
                resultado['fases'] = fases
                destino = DIR / (f'comparacao-banda-{len(nomes)}' + ('-dtx' if args.dtx else '') + (f'-ptime{args.ptime}' if args.ptime else '') + '-resultado.json')
            else:
                time.sleep(1.5)
                resultado.update(medir_periodo(paginas, nomes, args.segundos))
                destino = DIR / f'malha-{len(nomes)}-resultado.json'
            assert not erros_console, f'erros de página: {erros_console}'
            resultado['tempo_total_teste_segundos'] = round(time.monotonic() - inicio, 2)
            destino.write_text(json.dumps(resultado, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
            if not args.comparar:
                print(f"Upload total da malha (IP+UDP estimado): {resultado['upload_total_estimado_ip_udp_mbps']} Mbps; por pessoa: {resultado['upload_estimado_ip_udp_por_pessoa_kbps']}")
            print(f'Resultado: {destino}')
            for contexto in contextos.values():
                contexto.close()
            browser.close()
    finally:
        servidor.shutdown()


if __name__ == '__main__':
    main()
