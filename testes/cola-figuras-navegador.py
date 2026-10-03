#!/usr/bin/env python3
"""Ensaio P2P isolado do protótipo de transferência de figuras."""
from __future__ import annotations

import base64
import hashlib
import functools
import http.server
import socket
import os
import subprocess
import time
from pathlib import Path

from playwright.sync_api import sync_playwright

RAIZ = Path(__file__).resolve().parent.parent
CHROME = '/usr/bin/chromium-browser'
PNG = base64.b64decode(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/gT8AAAAASUVORK5CYII='
)
# Mantém um PNG válido no início e acrescenta bytes determinísticos para
# exercitar vários chunks de 48 KiB sem depender de fixture binária externa.
IMAGEM_TESTE = PNG + bytes((i * 31) % 256 for i in range(120_000))


def porta_livre():
    with socket.socket() as sock:
        sock.bind(('127.0.0.1', 0))
        return sock.getsockname()[1]


def aguardar_health(porta, proc):
    import urllib.request
    limite = time.monotonic() + 8
    while time.monotonic() < limite:
        if proc.poll() is not None:
            raise RuntimeError('servidor de sinalização encerrou antes de iniciar')
        try:
            urllib.request.urlopen(f'http://127.0.0.1:{porta}/', timeout=.3).read()
            return
        except Exception:
            time.sleep(.1)
    raise RuntimeError('timeout ao iniciar sinalizador')


def main():
    porta_http, porta_ws = porta_livre(), porta_livre()

    class Handler(http.server.SimpleHTTPRequestHandler):
        def guess_type(self, path):
            if path.endswith('.mjs'):
                return 'text/javascript'
            return super().guess_type(path)

        def log_message(self, *_args):
            pass

    servidor_http = http.server.ThreadingHTTPServer(
        ('127.0.0.1', porta_http),
        functools.partial(Handler, directory=str(RAIZ)),
    )
    import threading
    thread_http = threading.Thread(target=servidor_http.serve_forever, daemon=True)
    thread_http.start()
    proc_ws = subprocess.Popen(
        ['node', str(RAIZ / 'servidor/cola/sinalizador.mjs'), str(porta_ws)],
        stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
        env={**os.environ, 'REGISTRAR': '1'},
    )
    browser = None
    try:
        aguardar_health(porta_ws, proc_ws)
        url = f'http://127.0.0.1:{porta_http}/testes/cola-figuras.html'
        sig = f'ws://127.0.0.1:{porta_ws}'
        room = f'teste-figuras-{time.time_ns()}'
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
            ctx_a, ctx_b = browser.new_context(), browser.new_context()
            a, b = ctx_a.new_page(), ctx_b.new_page()
            requests = []
            for pagina in (a, b):
                pagina.on('request', lambda req: requests.append((req.method, req.url)))
            a.goto(url); b.goto(url)
            for pagina in (a, b):
                pagina.locator('#sala').fill(room)
                pagina.locator('#sinalizacao').fill(sig)
                pagina.locator('#entrar').click()
            a.get_by_text('Canal WebRTC de figuras pronto.').wait_for(timeout=30000)
            b.get_by_text('Canal WebRTC de figuras pronto.').wait_for(timeout=30000)
            estado_y_antes = a.evaluate('() => window.__tamanhoEstadoYjs()')

            a.locator('#arquivo').set_input_files({
                'name': 'pixel.png', 'mimeType': 'image/png', 'buffer': IMAGEM_TESTE,
            })
            li_b = b.locator('#figuras li').filter(has_text='pixel.png')
            li_b.wait_for(timeout=20000)
            estado_y_depois = a.evaluate('() => window.__tamanhoEstadoYjs()')
            crescimento_y = estado_y_depois - estado_y_antes
            assert 0 <= crescimento_y < 4096, (estado_y_antes, estado_y_depois)
            assert crescimento_y < len(IMAGEM_TESTE), crescimento_y
            print(f'OK: Y.Doc recebeu só metadados da figura (+{crescimento_y} bytes codificados)')
            li_b.get_by_role('button', name='Solicitar ao par').click()
            b.get_by_text('Recebida e conferida: pixel.png').wait_for(timeout=20000)
            hash_esperado = hashlib.sha256(IMAGEM_TESTE).hexdigest()
            hash_visto = li_b.locator('code').inner_text()
            assert hash_visto == hash_esperado, (hash_visto, hash_esperado)
            assert li_b.locator('img').count() == 1
            assert 'Enviando ' in a.locator('#log').inner_text()
            assert 'Recebendo ' in b.locator('#log').inner_text()
            print(f'OK: transferência P2P de {len(IMAGEM_TESTE)} bytes em múltiplas partes, progresso, SHA-256 e prévia')

            a.reload(); b.reload()
            for pagina in (a, b):
                pagina.locator('#sala').fill(room)
                pagina.locator('#sinalizacao').fill(sig)
                pagina.locator('#entrar').click()
            li_b = b.locator('#figuras li').filter(has_text='pixel.png')
            li_b.wait_for(timeout=30000)
            li_b.get_by_role('button', name='Solicitar ao par').click()
            b.get_by_text('Guardada localmente: pixel.png').wait_for(timeout=15000)
            assert li_b.locator('img').count() == 1
            assert 'Enviando' not in a.locator('#log').inner_text()
            print('OK: recarga reutiliza a cópia local sem nova transferência')

            a.locator('#sair').click()
            a.get_by_text('Saiu da sala.').wait_for(timeout=10000)
            b.evaluate("""() => new Promise((resolve, reject) => {
                const req = indexedDB.deleteDatabase('artbook-midia');
                req.onsuccess = resolve; req.onerror = () => reject(req.error);
                req.onblocked = () => reject(new Error('banco de mídia bloqueado'));
            })""")
            li_b.get_by_role('button', name='Solicitar ao par').click()
            b.get_by_text(f'Aguardando um par com a figura {hash_esperado[:12]}').wait_for(timeout=5000)
            print('OK: sem detentor e sem cópia local, o teste mostra estado aguardando par')
            assert not any(method in {'POST', 'PUT'} and '/api/imagens' in url for method, url in requests)
            print('OK: nenhum upload HTTP para /api/imagens')
            ctx_a.close(); ctx_b.close()
            browser.close()
            browser = None
        proc_ws.terminate()
        sinalizacao = proc_ws.communicate(timeout=3)[0]
        assert b'pixel.png' not in sinalizacao and base64.b64encode(IMAGEM_TESTE) not in sinalizacao
        print('OK: nome e bytes da imagem não aparecem nos logs do sinalizador')
        return 0
    finally:
        if browser:
            try:
                browser.close()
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
