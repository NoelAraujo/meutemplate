#!/usr/bin/env python3
"""VoIP real no protótipo Svelte: dois contextos, sinalizador e microfone sintético.

Não toca projetos; build e resultado ficam em diretório temporário. Mede RTP,
codec, DTLS, RTT e jitter; não mede latência boca-ouvido nem qualidade humana.
"""
import functools
import json
import os
from pathlib import Path
import socket
import subprocess
import tempfile
import threading
import time
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from playwright.sync_api import sync_playwright

AQUI = Path(__file__).resolve().parent
WEB = AQUI.parent.parent


def porta_livre():
    with socket.socket() as s:
        s.bind(('127.0.0.1', 0))
        return s.getsockname()[1]


class Silencioso(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


def abrir_menu(page):
    if not page.locator('.voz-popover').is_visible():
        page.locator('.menu-voz > button').click()


def snapshot(page):
    return page.evaluate('() => window.__vozSvelte.diagnostico()')


def main():
    sinal_porta = porta_livre()
    env = {**os.environ, 'VITE_SINALIZADOR_WS_URL': f'ws://127.0.0.1:{sinal_porta}',
           'VITE_USE_MOCK_BACKEND': 'true'}
    resultado = {}
    with tempfile.TemporaryDirectory(prefix='svelte-voz-') as pasta:
        dist = Path(pasta) / 'dist'
        subprocess.run(['npx', 'vite', 'build', '--outDir', str(dist)], cwd=AQUI,
                       env=env, check=True, stdout=subprocess.DEVNULL)
        sinal = subprocess.Popen(['node', str(WEB / 'backend/realtime/cola/sinalizador.mjs'),
                                  str(sinal_porta)], stdout=subprocess.DEVNULL)
        servidor = ThreadingHTTPServer(('127.0.0.1', 0),
            functools.partial(Silencioso, directory=str(dist)))
        threading.Thread(target=servidor.serve_forever, daemon=True).start()
        origem = f'http://127.0.0.1:{servidor.server_port}'
        try:
            with sync_playwright() as p:
                browser = p.chromium.launch(headless=True,
                    executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'),
                    args=['--no-sandbox', '--use-fake-device-for-media-stream',
                          '--autoplay-policy=no-user-gesture-required'])
                try:
                    contextos = [browser.new_context(permissions=['microphone']) for _ in range(2)]
                    paginas = [c.new_page() for c in contextos]
                    erros = []
                    for page in paginas:
                        page.on('pageerror', lambda e: erros.append(str(e)))
                        page.add_init_script('''
                          const original = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
                          navigator.mediaDevices.getUserMedia = async (...args) => {
                            const stream = await original(...args);
                            window.__tracksCapturadas = stream.getTracks();
                            return stream;
                          };
                        ''')
                    a, b = paginas
                    a.goto(origem)
                    abrir_menu(a)
                    a.locator('.voz-entrar').click()
                    a.wait_for_function("window.__vozSvelte.estado().estado === 'aguardando'", timeout=20000)
                    convite = a.locator('.voz-convite').input_value()
                    b.goto(convite)
                    b.locator('.voz-entrar').click()
                    for page in paginas:
                        page.wait_for_function("window.__vozSvelte.estado().estado === 'ativo'", timeout=20000)
                        page.wait_for_function("document.querySelector('audio[data-voz-remota]')?.srcObject?.getAudioTracks().length === 1", timeout=10000)
                    antes = [snapshot(page) for page in paginas]
                    a.wait_for_timeout(2200)
                    depois = [snapshot(page) for page in paginas]
                    for ini, fim in zip(antes, depois):
                        assert fim['participantes'] == 2 and len(fim['pares']) == 1, fim
                        par = fim['pares'][0]
                        assert 'audio/opus' in par['codecs'] and 'connected' in par['dtls'], par
                        for tipo in ['inbound-rtp', 'outbound-rtp']:
                            inicio = sum(s['bytes'] for s in ini['pares'][0]['audio'] if s['tipo'] == tipo)
                            final = sum(s['bytes'] for s in par['audio'] if s['tipo'] == tipo)
                            assert final > inicio, (tipo, inicio, final)
                    resultado['audio_bidirecional'] = depois
                    print('PASSOU: dois visitantes, Opus, DTLS e RTP crescente nos dois sentidos.', flush=True)

                    abrir_menu(a)
                    a.locator('.voz-mudo').click()
                    assert snapshot(a)['tracks'][0]['habilitada'] is False
                    a.locator('.voz-mudo').click()
                    assert snapshot(a)['tracks'][0]['habilitada'] is True
                    print('PASSOU: mudo e retomada do microfone.', flush=True)

                    # Guarda a track original para provar stop(), não só mudança de rótulo.
                    abrir_menu(b)
                    b.locator('.voz-sair').click()
                    b.wait_for_function("window.__vozSvelte.estado().estado === 'inativo'")
                    a.wait_for_function("window.__vozSvelte.estado().participantes === 1", timeout=15000)
                    assert not snapshot(b)['tracks'] and b.locator('audio[data-voz-remota]').count() == 0
                    assert b.evaluate("window.__tracksCapturadas.every(t => t.readyState === 'ended')")
                    assert a.locator('audio[data-voz-remota]').count() == 0
                    print('PASSOU: saída remove conexão e elementos de áudio.', flush=True)

                    b.locator('.voz-entrar').click()
                    for page in paginas:
                        page.wait_for_function("window.__vozSvelte.estado().estado === 'ativo'", timeout=20000)
                        page.wait_for_function("document.querySelectorAll('audio[data-voz-remota]').length === 1")
                    print('PASSOU: reentrada sem duplicar players.', flush=True)

                    # Sinalizador fora do ar: chamada estabelecida pode continuar P2P.
                    sinal.terminate(); sinal.wait(timeout=5)
                    a.wait_for_timeout(1000)
                    assert snapshot(a)['estado'] == 'ativo'
                    for page in paginas:
                        abrir_menu(page); page.locator('.voz-sair').click()
                    b.locator('.voz-entrar').click()
                    b.wait_for_function("window.__vozSvelte.estado().estado === 'erro'", timeout=15000)
                    assert not snapshot(b)['tracks']
                    print('PASSOU: falha de sinalização informa erro e libera microfone.', flush=True)

                    negado = browser.new_context()
                    page = negado.new_page()
                    # Negação determinística pelo browser, sem prompt pendente headless.
                    cdp = negado.new_cdp_session(page)
                    cdp.send('Browser.setPermission', {'permission': {'name': 'audioCapture'},
                        'setting': 'denied', 'origin': origem})
                    page.goto(origem); abrir_menu(page); page.locator('.voz-entrar').click()
                    page.wait_for_function("window.__vozSvelte.estado().estado === 'erro'")
                    assert 'negada' in page.locator('.voz-popover [role=alert]').inner_text()
                    assert not snapshot(page)['tracks']
                    negado.close()
                    assert not erros, erros
                    print('PASSOU: microfone negado; nenhum erro de página.', flush=True)
                    resultado['cenarios'] = ['audio', 'mudo', 'saida', 'reentrada', 'sinalizador_indisponivel', 'microfone_negado']
                finally:
                    browser.close()
        finally:
            servidor.shutdown(); servidor.server_close()
            if sinal.poll() is None:
                sinal.terminate(); sinal.wait(timeout=5)
    destino = Path(os.environ.get('VOZ_RESULTADO', '/tmp/svelte-voz-resultado.json'))
    destino.write_text(json.dumps(resultado, indent=2, ensure_ascii=False))
    print(f'Resultado: {destino}')


if __name__ == '__main__':
    main()
