#!/usr/bin/env python3
"""Integração da chamada de voz com dois editores e sinalizador local.

Usa microfone sintético do Chromium. Verifica mídia nos dois sentidos, mudo,
saída/retorno do participante, permissão negada e falha do sinalizador.
"""
import functools
import os
from pathlib import Path
import socket
import subprocess
import tempfile
import threading
import time
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

from playwright.sync_api import sync_playwright

REPO = Path(__file__).resolve().parents[2]
FRONTEND = REPO / 'frontend'
SIGNALIZADOR = REPO / 'backend/realtime/cola/sinalizador.mjs'


def porta_livre():
    with socket.socket() as sock:
        sock.bind(('127.0.0.1', 0))
        return sock.getsockname()[1]


class ServidorSilencioso(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


def estado_voz(page):
    return page.locator('.chamada .estado').inner_text()


def bytes_audio(page):
    return page.evaluate('''async () => {
      const totais = { entrada: 0, saida: 0, codecs: [] };
      for (const pc of window.__rtcPeers) {
        const stats = await pc.getStats();
        const porId = new Map([...stats].map((item) => [item.id, item]));
        for (const item of stats.values()) {
          if (item.kind !== 'audio') continue;
          if (item.type === 'inbound-rtp') totais.entrada += item.bytesReceived || 0;
          if (item.type === 'outbound-rtp') totais.saida += item.bytesSent || 0;
          const codec = porId.get(item.codecId);
          if (codec?.mimeType) totais.codecs.push(codec.mimeType);
        }
      }
      return totais;
    }''')


def main():
    porta_sinal = porta_livre()
    origem_ws = f'ws://127.0.0.1:{porta_sinal}'
    ambiente = {**os.environ, 'VITE_SINALIZADOR_WS_URL': origem_ws, 'VITE_USE_MOCK_BACKEND': 'true'}
    sinalizador = None
    servidor = None

    with tempfile.TemporaryDirectory(prefix='artbook-voz-') as pasta:
        dist = Path(pasta) / 'dist'
        subprocess.run(['npx', 'vite', 'build', '--outDir', str(dist), '--emptyOutDir'],
                       cwd=FRONTEND, env=ambiente, check=True, stdout=subprocess.DEVNULL)
        sinalizador = subprocess.Popen(
            ['node', str(SIGNALIZADOR), str(porta_sinal)],
            cwd=REPO, env=ambiente, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
        )
        servidor = ThreadingHTTPServer(
            ('127.0.0.1', 0), functools.partial(ServidorSilencioso, directory=str(dist)),
        )
        threading.Thread(target=servidor.serve_forever, daemon=True).start()
        origem = f'http://127.0.0.1:{servidor.server_port}/'

        try:
            with sync_playwright() as playwright:
                browser = playwright.chromium.launch(
                    headless=True,
                    executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'),
                    args=['--no-sandbox', '--use-fake-device-for-media-stream',
                          '--use-fake-ui-for-media-stream',
                          '--autoplay-policy=no-user-gesture-required'],
                )
                try:
                    contextos = [browser.new_context(permissions=['microphone']) for _ in range(3)]
                    paginas = [contexto.new_page() for contexto in contextos]
                    erros = []
                    instrumento = '''
                      window.__rtcPeers = [];
                      window.__rtcConfigs = [];
                      window.__tracksCapturadas = [];
                      const getUserMediaOriginal = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
                      navigator.mediaDevices.getUserMedia = async (...args) => {
                        const stream = await getUserMediaOriginal(...args);
                        window.__tracksCapturadas.push(...stream.getTracks());
                        return stream;
                      };
                      const PeerOriginal = window.RTCPeerConnection;
                      window.RTCPeerConnection = new Proxy(PeerOriginal, {
                        construct(alvo, args) {
                          window.__rtcConfigs.push(args[0] || {});
                          const peer = Reflect.construct(alvo, args);
                          window.__rtcPeers.push(peer);
                          return peer;
                        },
                      });
                    '''
                    for page in paginas:
                        page.on('pageerror', lambda erro: erros.append(str(erro)))
                        page.add_init_script(instrumento)

                    anfitria, convidada, terceira = paginas
                    anfitria.goto(origem)
                    anfitria.wait_for_function(
                        'window.__artbookCollab && document.querySelector(".papel")', timeout=20000,
                    )
                    convite = anfitria.evaluate('() => window.__artbookCollab.criarSala()')
                    anfitria.wait_for_function('window.__artbookCollab.estado().ativo', timeout=20000)
                    anfitria.wait_for_selector('.chamada .iniciar', timeout=10000)

                    convidada.goto(convite['link'])
                    convidada.wait_for_function('window.__artbookCollab && document.querySelector(".papel")', timeout=20000)
                    convidada.wait_for_function('window.__artbookCollab.estado().ativo', timeout=20000)
                    convidada.wait_for_selector('.chamada .iniciar', timeout=10000)
                    terceira.goto(convite['link'])
                    terceira.wait_for_function('window.__artbookCollab && document.querySelector(".papel")', timeout=20000)
                    terceira.wait_for_function('window.__artbookCollab.estado().ativo', timeout=20000)
                    terceira.wait_for_selector('.chamada .iniciar', timeout=10000)

                    for page in paginas:
                        page.locator('.chamada .iniciar').click()
                    for page in paginas:
                        page.wait_for_function(
                            'document.querySelector(".chamada .estado")?.textContent.includes("Chamada ativa")',
                            timeout=20000,
                        )
                        page.wait_for_function(
                            'document.querySelectorAll("audio[data-voz-remota]").length === 2',
                            timeout=20000,
                        )

                    antes = [bytes_audio(page) for page in paginas]
                    time.sleep(2.5)
                    depois = [bytes_audio(page) for page in paginas]
                    for inicial, final in zip(antes, depois):
                        assert final['entrada'] > inicial['entrada'], (inicial, final)
                        assert final['saida'] > inicial['saida'], (inicial, final)
                    configuracoes_audio = [page.evaluate('''() => window.__rtcPeers
                      .map((peer, index) => ({
                        audio: peer.getSenders().some((sender) => sender.track?.kind === 'audio'),
                        config: window.__rtcConfigs[index],
                      }))
                      .filter(({ audio }) => audio)
                      .map(({ config }) => config)
                    ''') for page in paginas]
                    assert all(not config.get('iceServers') for configs in configuracoes_audio
                               for config in configs), configuracoes_audio
                    assert not erros, erros
                    print('PASSOU: três participantes trocaram áudio nos dois sentidos sem STUN/TURN.', flush=True)

                    anfitria.locator('.chamada .controle:not(.sair)').click()
                    anfitria.wait_for_function('window.__tracksCapturadas.some((track) => !track.enabled)')
                    anfitria.locator('.chamada .controle:not(.sair)').click()
                    anfitria.wait_for_function('window.__tracksCapturadas.every((track) => track.enabled)')
                    print('PASSOU: mute e retomada da faixa local.', flush=True)

                    convidada.locator('.chamada .sair').click()
                    convidada.wait_for_selector('.chamada .iniciar', timeout=10000)
                    anfitria.wait_for_function('document.querySelectorAll("audio[data-voz-remota]").length === 1', timeout=15000)
                    terceira.wait_for_function('document.querySelectorAll("audio[data-voz-remota]").length === 1', timeout=15000)
                    assert convidada.evaluate('window.__tracksCapturadas.every((track) => track.readyState === "ended")')
                    convidada.locator('.chamada .iniciar').click()
                    for page in paginas:
                        page.wait_for_function('document.querySelectorAll("audio[data-voz-remota]").length === 2', timeout=20000)
                    assert convidada.locator('audio[data-voz-remota]').count() == 2
                    print('PASSOU: saída encerrou o microfone; reentrada refez os dois pares.', flush=True)

                    contexto_negado = browser.new_context()
                    pagina_negada = contexto_negado.new_page()
                    pagina_negada.add_init_script('''
                      window.__tracksCapturadas = [];
                      navigator.mediaDevices.getUserMedia = async () => {
                        throw new DOMException('Permission denied', 'NotAllowedError');
                      };
                    ''')
                    pagina_negada.goto(convite['link'])
                    pagina_negada.wait_for_selector('.chamada .iniciar', timeout=20000)
                    pagina_negada.locator('.chamada .iniciar').click()
                    pagina_negada.wait_for_selector('.chamada .erro', timeout=10000)
                    assert 'Permita o acesso ao microfone' in pagina_negada.locator('.chamada .erro').inner_text()
                    assert not pagina_negada.evaluate('window.__tracksCapturadas.length')
                    contexto_negado.close()
                    print('PASSOU: permissão negada exibiu erro e não reteve tracks.', flush=True)

                    sinalizador.terminate()
                    sinalizador.wait(timeout=5)
                    convidada.wait_for_selector('.chamada .erro', timeout=15000)
                    convidada.locator('.chamada .iniciar').click()
                    convidada.wait_for_selector('.chamada .erro', timeout=15000)
                    assert convidada.evaluate('window.__tracksCapturadas.every((track) => track.readyState === "ended")')
                    assert not erros, erros
                    print('PASSOU: falha do sinalizador encerrou a mídia e informou o problema.', flush=True)
                finally:
                    browser.close()
        finally:
            if servidor:
                servidor.shutdown()
                servidor.server_close()
            if sinalizador and sinalizador.poll() is None:
                sinalizador.terminate()
                sinalizador.wait(timeout=5)


if __name__ == '__main__':
    main()
