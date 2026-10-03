#!/usr/bin/env python3
"""Teste isolado do protótipo de voz; grava instrumentação em JSONL."""
from __future__ import annotations

import json
import base64
import ipaddress
import subprocess
import threading
import time
import uuid
from datetime import datetime, timezone
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from playwright.sync_api import sync_playwright

DIR = Path(__file__).resolve().parent
CHROME = '/usr/bin/chromium-browser'
LOG = DIR / 'resultado.jsonl'


def rota_local(endereco: str) -> bool:
    """Confirma que o kernel encaminha o destino pela interface de loopback."""
    familia = '-6' if ipaddress.ip_address(endereco).version == 6 else '-4'
    rota = subprocess.run(['ip', familia, 'route', 'get', endereco], capture_output=True, text=True, check=True).stdout
    return rota.startswith('local ') and ' dev lo ' in rota


def sem_enderecos(snapshot: dict) -> dict:
    """Evita publicar IPs da máquina no artefato de diagnóstico."""
    for peer in snapshot.get('peers', []):
        par = peer.get('candidatePair')
        if par:
            par.pop('localAddress', None)
            par.pop('remoteAddress', None)
    return snapshot


def registrar(execucao: str, evento: str, **dados) -> None:
    LOG.parent.mkdir(parents=True, exist_ok=True)
    with LOG.open('a', encoding='utf-8') as f:
        f.write(json.dumps({'utc': datetime.now(timezone.utc).isoformat(), 'execucao': execucao, 'evento': evento, **dados}, ensure_ascii=False, default=str) + '\n')


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(DIR), **kwargs)

    def log_message(self, *_args):
        pass

    def do_GET(self):
        if self.path == '/favicon.ico':
            self.send_response(204)
            self.end_headers()
            return
        super().do_GET()


def main() -> None:
    run = uuid.uuid4().hex[:12]
    server = ThreadingHTTPServer(('127.0.0.1', 0), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    base = f'http://127.0.0.1:{server.server_port}'
    registrar(run, 'inicio', chromium=CHROME, fake_device=True)
    browser = None
    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=CHROME, headless=True, args=['--no-sandbox', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required'])
            contexts = {name: browser.new_context(permissions=['microphone']) for name in ('A', 'B')}
            pages = {name: contexts[name].new_page() for name in ('A', 'B')}
            requisicoes_externas = []
            for name, page in pages.items():
                page.on('pageerror', lambda error, n=name: registrar(run, 'page-error', peer=n, error=str(error)))
                page.on('console', lambda msg, n=name: registrar(run, 'console-error', peer=n, message=msg.text) if msg.type == 'error' else None)
                page.on('request', lambda req, n=name: requisicoes_externas.append({'peer': n, 'url': req.url}) if req.url.startswith(('http://', 'https://')) and not req.url.startswith(base + '/') else None)
            for name, page in pages.items():
                page.goto(f'{base}/index.html?id={name}')
                page.wait_for_function("document.querySelector('#status').textContent.startsWith('captura-iniciada')", timeout=10000)
            for name, page in pages.items():
                peer = 'B' if name == 'A' else 'A'
                page.evaluate('(peer) => window.beginCall(peer)', peer)
            limite = time.monotonic() + 25
            while time.monotonic() < limite:
                for name, page in pages.items():
                    outro = 'B' if name == 'A' else 'A'
                    for pacote in page.evaluate('window.drainSignals()'):
                        assert pacote['to'] == outro, f"sinalização para destino inesperado: {pacote['to']}"
                        assert pacote['signal']['type'] in ('description', 'candidate', 'bye'), 'tipo de sinal inesperado'
                        assert set(pacote['signal']) <= {'type', 'description', 'candidate'}, 'campo inesperado na sinalização'
                        registrar(run, 'sinalizacao-local', de=name, para=outro, tipo=pacote['signal']['type'])
                        pages[outro].evaluate('(m) => window.receiveSignal(m.de, m.signal)', {'de': name, 'signal': pacote['signal']})
                if all(page.evaluate('window.isConnected()') for page in pages.values()):
                    break
                time.sleep(.05)
            assert all(page.evaluate('window.isConnected()') for page in pages.values()), 'peers não conectaram dentro de 25 s'
            antes = {name: page.evaluate('window.snapshot()') for name, page in pages.items()}
            gravacao = pages['B'].evaluate('window.gravarAudioRemoto(3000)')
            audio = base64.b64decode(gravacao['base64'])
            (DIR / 'audio-sintetico.webm').write_bytes(audio)
            registrar(run, 'audio-gravado', arquivo='audio-sintetico.webm', mime=gravacao['mimeType'], bytes=len(audio))
            for name, page in pages.items():
                page.wait_for_timeout(1500)
                snapshot = page.evaluate('window.snapshot()')
                assert snapshot['peers'][0]['codec'] == 'audio/opus', f"codec inesperado: {snapshot['peers'][0]['codec']}"
                assert snapshot['peers'][0]['inbound']['bytes'] > 0, 'nenhum pacote de áudio recebido'
                assert snapshot['peers'][0]['outbound']['bytes'] > 0, 'nenhum pacote de áudio enviado'
                transports = snapshot['peers'][0]['transports']
                assert any(t['dtlsState'] == 'connected' for t in transports), f"DTLS não conectado: {transports}"
                assert all(t['srtpCipher'] and t['dtlsCipher'] for t in transports), f"cifra ausente: {transports}"
                assert snapshot['peers'][0]['iceServersConfigured'] == 0, 'servidor ICE externo configurado'
                par = snapshot['peers'][0]['candidatePair']
                assert par['localCandidateType'] == par['remoteCandidateType'] == 'host', 'candidato ICE não é host'
                for lado in ('localAddress', 'remoteAddress'):
                    endereco = par[lado]
                    assert endereco and rota_local(endereco), f"rota não local em {lado}"
                anterior = antes[name]
                dt = (snapshot['measuredAt'] - anterior['measuredAt']) / 1000
                delta = snapshot['peers'][0]['outbound']['bytes'] - anterior['peers'][0]['outbound']['bytes']
                bitrate_kbps = round(delta * 8 / dt / 1000, 2) if delta >= 0 and dt > 0 else None
                snapshot['peers'][0]['bitrateMedidoKbps'] = bitrate_kbps
                registrar(run, 'checkpoint', peer=name, snapshot=sem_enderecos(snapshot))
            assert not requisicoes_externas, f"requisições HTTP externas: {requisicoes_externas}"
            registrar(run, 'seguranca-verificada', peers=2, srtp=True, dtls=True, iceHostLoopback=True, servidoresIce=0, requisicoesHttpExternas=0, sinalizacaoSomenteControle=True)
            pages['A'].evaluate('window.setMuted(true)')
            assert pages['A'].evaluate("window.snapshot().then(s => s.peers[0]?.muted)") is True, 'mute não desabilitou a faixa local'
            registrar(run, 'checkpoint-mute', snapshot=sem_enderecos(pages['A'].evaluate('window.snapshot()')))
            pages['B'].evaluate("window.closePeer('A')")
            for pacote in pages['B'].evaluate('window.drainSignals()'):
                pages['A'].evaluate('(m) => window.receiveSignal(m.de, m.signal)', {'de': 'B', 'signal': pacote['signal']})
            fim = time.monotonic() + 5
            while time.monotonic() < fim and pages['A'].evaluate("window.connectionState('B')") == 'connected':
                time.sleep(.05)
            estado_remoto = pages['A'].evaluate("window.connectionState('B')")
            assert estado_remoto != 'connected', 'o peer remoto permaneceu conectado depois da saída'
            registrar(run, 'checkpoint-saida-par', estado_no_outro_lado=estado_remoto, snapshot=sem_enderecos(pages['B'].evaluate('window.snapshot()')))
            print('OK: dois peers conectaram usando microfone falso e WebRTC P2P')
            print('OK: getStats, mute e fechamento do peer registrados')
            print(f'Log: {LOG}')
            for context in contexts.values():
                context.close()
            browser.close()
            browser = None
    except Exception as error:
        registrar(run, 'falha', erro=repr(error))
        raise
    finally:
        server.shutdown()


if __name__ == '__main__':
    main()
