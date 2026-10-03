#!/usr/bin/env python3
"""Teste de carga do compartilhamento P2P de figuras com muitos navegadores.

Cada usuário roda em um BrowserContext isolado. O teste mede a formação da
malha WebRTC completa e transfere uma imagem do primeiro ao último usuário.
"""
from __future__ import annotations

import argparse
import base64
import functools
import hashlib
import http.server
import os
import socket
import subprocess
import threading
import time
from pathlib import Path

from playwright.sync_api import sync_playwright

RAIZ = Path(__file__).resolve().parent.parent
CHROME = '/usr/bin/chromium-browser'
SINALIZADOR = RAIZ / 'backend/realtime/cola/sinalizador.mjs'
PNG = base64.b64decode(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/gT8AAAAASUVORK5CYII='
)
IMAGEM_TESTE = PNG + bytes((i * 31) % 256 for i in range(120_000))


def porta_livre():
    with socket.socket() as sock:
        sock.bind(('127.0.0.1', 0))
        return sock.getsockname()[1]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--usuarios', type=int, default=50, help='número de usuários (padrão: 50)')
    parser.add_argument('--timeout', type=int, default=180, help='timeout de convergência em segundos')
    args = parser.parse_args()
    if args.usuarios < 2:
        parser.error('--usuarios precisa ser pelo menos 2')

    porta_http, porta_ws = porta_livre(), porta_livre()

    class Handler(http.server.SimpleHTTPRequestHandler):
        def guess_type(self, path):
            if path.endswith(('.mjs', '.js')):
                return 'text/javascript'
            if path.endswith('.wasm'):
                return 'application/wasm'
            return super().guess_type(path)

        def log_message(self, *_args):
            pass

    servidor_http = http.server.ThreadingHTTPServer(
        ('127.0.0.1', porta_http),
        functools.partial(Handler, directory=str(RAIZ)),
    )
    threading.Thread(target=servidor_http.serve_forever, daemon=True).start()
    proc_ws = subprocess.Popen(
        ['node', str(SINALIZADOR), str(porta_ws)],
        stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT,
        env={**os.environ, 'HOST': '127.0.0.1'},
    )
    browser = None
    contexts = []
    try:
        import urllib.request
        deadline = time.monotonic() + 10
        while time.monotonic() < deadline:
            if proc_ws.poll() is not None:
                raise RuntimeError('sinalizador encerrou antes de iniciar')
            try:
                urllib.request.urlopen(f'http://127.0.0.1:{porta_ws}/health', timeout=.3).read()
                break
            except Exception:
                time.sleep(.1)
        else:
            raise RuntimeError('timeout ao iniciar o sinalizador')

        url = f'http://127.0.0.1:{porta_http}/testes/cola-figuras.html'
        sig = f'ws://127.0.0.1:{porta_ws}'
        sala = f'teste-figuras-carga-{time.time_ns()}'
        with sync_playwright() as pw:
            browser = pw.chromium.launch(
                executable_path=CHROME,
                args=['--no-sandbox', '--disable-background-timer-throttling',
                      '--disable-renderer-backgrounding'],
            )
            pages = []
            for i in range(args.usuarios):
                context = browser.new_context()
                contexts.append(context)
                page = context.new_page()
                page.goto(url, wait_until='domcontentloaded')
                page.locator('#compactar').uncheck()
                page.locator('#sala').fill(sala)
                page.locator('#sinalizacao').fill(sig)
                # Dispara sem aguardar navegação automática do Playwright; a
                # entrada em sala é assíncrona e dezenas de abas podem atrasar
                # a resposta do renderer sem que o clique tenha falhado.
                page.evaluate("document.querySelector('#entrar').click()")
                pages.append(page)
                if (i + 1) % 10 == 0 or i + 1 == args.usuarios:
                    print(f'Iniciando usuários: {i + 1}/{args.usuarios}', flush=True)

            for i, page in enumerate(pages):
                page.get_by_text(f'Na sala {sala}.').wait_for(timeout=30000)
                if (i + 1) % 10 == 0 or i + 1 == args.usuarios:
                    print(f'Conectados ao sinalizador: {i + 1}/{args.usuarios}', flush=True)

            # Aguarda as conexões de dados diretas. Em malha completa, N usuários
            # exigem N*(N-1)/2 conexões WebRTC.
            alvo_por_usuario = args.usuarios - 1
            fim = time.monotonic() + args.timeout
            amostra = 0
            while time.monotonic() < fim:
                conectados = [
                    page.evaluate("""() => (document.querySelector('#log').textContent.match(/WebRTC: connected/g) || []).length""")
                    for page in pages
                ]
                completos = sum(n >= alvo_por_usuario for n in conectados)
                amostra += 1
                if completos == args.usuarios:
                    break
                if amostra % 5 == 0:
                    print(f'Malha WebRTC: {completos}/{args.usuarios} usuários completos; '
                          f'mínimo observado {min(conectados)}/{alvo_por_usuario}', flush=True)
                time.sleep(1)
            else:
                raise AssertionError(
                    f'malha incompleta após {args.timeout}s: '
                    f'{sum(n >= alvo_por_usuario for n in conectados)}/{args.usuarios} '
                    f'com {alvo_por_usuario} conexões; min={min(conectados)}, max={max(conectados)}'
                )

            print(f'OK: malha completa com {args.usuarios} usuários e '
                  f'{args.usuarios * (args.usuarios - 1) // 2} conexões P2P', flush=True)

            # Publica uma figura no usuário 1 e solicita no último. O receptor
            # precisa validar hash e bytes antes de mostrar a prévia.
            pages[0].locator('#arquivo').set_input_files({
                'name': 'carga.png', 'mimeType': 'image/png', 'buffer': IMAGEM_TESTE,
            })
            receptor = pages[-1]
            item = receptor.locator('#figuras li').filter(has_text='carga.png')
            item.wait_for(timeout=30000)
            item.get_by_role('button', name='Solicitar ao par').click()
            try:
                receptor.get_by_text('Recebida e conferida: carga.png').wait_for(timeout=60000)
            except Exception:
                print('Log do receptor após timeout:\n' + receptor.locator('#log').inner_text(), flush=True)
                print('Log do publicador:\n' + pages[0].locator('#log').inner_text(), flush=True)
                raise
            hash_esperado = hashlib.sha256(IMAGEM_TESTE).hexdigest()
            assert item.locator('code').inner_text() == hash_esperado
            assert item.locator('img').count() == 1
            print(f'OK: figura de {len(IMAGEM_TESTE)} bytes transferida do usuário 1 '
                  f'ao usuário {args.usuarios}; SHA-256 conferido', flush=True)

            # Também mede crescimento do documento Yjs: somente os metadados
            # devem chegar lá, nunca os bytes da imagem.
            crescimento = pages[0].evaluate('() => window.__tamanhoEstadoYjs()')
            assert crescimento < len(IMAGEM_TESTE), crescimento
            print(f'OK: estado Yjs do publicador com {crescimento} bytes (sem embutir a imagem)', flush=True)
            browser.close()
            browser = None
        return 0
    finally:
        if browser:
            try:
                browser.close()
            except Exception:
                pass
        for context in contexts:
            try:
                context.close()
            except Exception:
                pass
        servidor_http.shutdown()
        servidor_http.server_close()
        if proc_ws.poll() is None:
            proc_ws.terminate()
            try:
                proc_ws.wait(timeout=3)
            except subprocess.TimeoutExpired:
                proc_ws.kill()


if __name__ == '__main__':
    raise SystemExit(main())
