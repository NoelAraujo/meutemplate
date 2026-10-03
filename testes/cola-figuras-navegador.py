#!/usr/bin/env python3
"""Ensaio P2P isolado do protótipo de transferência de figuras."""
from __future__ import annotations

import base64
import argparse
import hashlib
import functools
import http.server
import socket
import os
import json
import subprocess
import time
from pathlib import Path

from playwright.sync_api import sync_playwright

RAIZ = Path(__file__).resolve().parent.parent
CHROME = '/usr/bin/chromium-browser'
LOG_DIAGNOSTICO = RAIZ / 'testes/logs/cola-figuras.jsonl'
PNG = base64.b64decode(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/gT8AAAAASUVORK5CYII='
)
# Mantém um PNG válido no início e acrescenta bytes determinísticos para
# exercitar vários chunks de 48 KiB sem depender de fixture binária externa.
TAMANHO_PADRAO = len(PNG) + 120_000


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
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--tamanho-bytes', type=int, default=TAMANHO_PADRAO,
                        help=f'tamanho do arquivo de teste (padrão: {TAMANHO_PADRAO})')
    tamanho = parser.parse_args().tamanho_bytes
    if not len(PNG) <= tamanho <= 16 * 1024 * 1024:
        parser.error(f'--tamanho-bytes deve ficar entre {len(PNG)} e 16777216')
    imagem_teste = PNG + bytes((i * 31) % 256 for i in range(tamanho - len(PNG)))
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
    import threading
    thread_http = threading.Thread(target=servidor_http.serve_forever, daemon=True)
    thread_http.start()
    proc_ws = subprocess.Popen(
        ['node', str(RAIZ / 'backend/realtime/cola/sinalizador.mjs'), str(porta_ws)],
        stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
        env={**os.environ, 'REGISTRAR': '1'},
    )
    browser = None
    paginas_diagnostico = []
    erros_browser = []
    webp_base64 = None
    execucao = f'teste-figuras-{time.time_ns()}'
    diagnosticos_gravados = False
    try:
        aguardar_health(porta_ws, proc_ws)
        url = f'http://127.0.0.1:{porta_http}/testes/cola-figuras.html'
        sig = f'ws://127.0.0.1:{porta_ws}'
        room = execucao
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
            ctx_a, ctx_b = browser.new_context(), browser.new_context()
            a, b = ctx_a.new_page(), ctx_b.new_page()
            requests = []
            for pagina in (a, b):
                pagina.on('request', lambda req: requests.append((req.method, req.url)))
                pagina.on('pageerror', lambda erro: erros_browser.append({'tipo': 'pageerror', 'erro': str(erro)}))
                pagina.on('console', lambda msg: erros_browser.append({'tipo': 'console', 'erro': msg.text}) if msg.type == 'error' else None)
                pagina.on('requestfailed', lambda req: erros_browser.append({'tipo': 'requestfailed', 'url': req.url, 'erro': req.failure}))
                paginas_diagnostico.append(pagina)
            a.goto(url); b.goto(url)
            for pagina in (a, b):
                pagina.locator('#sala').fill(room)
                pagina.locator('#sinalizacao').fill(sig)
                pagina.locator('#compactar').uncheck()
                pagina.locator('#entrar').click()
            a.get_by_text('Canal WebRTC de figuras pronto.').wait_for(timeout=30000)
            b.get_by_text('Canal WebRTC de figuras pronto.').wait_for(timeout=30000)
            estado_y_antes = a.evaluate('() => window.__tamanhoEstadoYjs()')

            a.locator('#arquivo').set_input_files({
                'name': 'pixel.png', 'mimeType': 'image/png', 'buffer': imagem_teste,
            })
            li_b = b.locator('#figuras li').filter(has_text='pixel.png')
            li_b.wait_for(timeout=20000)
            estado_y_depois = a.evaluate('() => window.__tamanhoEstadoYjs()')
            crescimento_y = estado_y_depois - estado_y_antes
            assert 0 <= crescimento_y < 4096, (estado_y_antes, estado_y_depois)
            assert crescimento_y < len(imagem_teste), crescimento_y
            print(f'OK: Y.Doc recebeu só metadados da figura (+{crescimento_y} bytes codificados)')
            li_b.get_by_role('button', name='Solicitar ao par').click()
            b.get_by_text('Recebida e conferida: pixel.png').wait_for(timeout=20000)
            hash_esperado = hashlib.sha256(imagem_teste).hexdigest()
            hash_visto = li_b.locator('code').inner_text()
            assert hash_visto == hash_esperado, (hash_visto, hash_esperado)
            assert li_b.locator('img').count() == 1
            assert 'Enviando ' in a.locator('#log').inner_text()
            assert 'Recebendo ' in b.locator('#log').inner_text()
            print(f'OK: transferência P2P de {len(imagem_teste)} bytes em múltiplas partes, progresso, SHA-256 e prévia')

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
            b.wait_for_function('() => window.__diagnosticosFiguras.some(e => e.evento === "pedido-aguardando-par")')
            print('OK: sem detentor e sem cópia local, a referência fica em espera e o pedido é enfileirado')

            # O detentor retorna à mesma sala na mesma página. O receptor deve
            # retomar sozinho o pedido pendente, sem refresh nem novo clique.
            a.locator('#entrar').click()
            a.get_by_text('Canal WebRTC de figuras pronto.').wait_for(timeout=30000)
            b.get_by_text('Recebida e conferida: pixel.png').wait_for(timeout=30000)
            assert li_b.locator('img').count() == 1
            evento_memoria = b.evaluate("""() => window.__diagnosticosFiguras.findLast(e => e.evento === 'recebimento-finalizado')""")
            assert evento_memoria and evento_memoria['bytes'] == len(imagem_teste), evento_memoria
            assert evento_memoria['picoBuffersPartes'] >= len(imagem_teste), evento_memoria
            assert evento_memoria['picoEstimadoBytes'] >= len(imagem_teste) * 3, evento_memoria
            print('OK: detentor retorna; fila transfere sem recarregar nem clicar de novo')
            print('Diagnóstico de memória estimada:', json.dumps(evento_memoria, ensure_ascii=False))
            a.locator('#arquivo').set_input_files({
                'name': 'acima-do-limite.png', 'mimeType': 'image/png',
                'buffer': bytes(16 * 1024 * 1024 + 1),
            })
            a.get_by_text('Falha ao guardar: Escolha um arquivo de até 16777216 bytes').wait_for(timeout=10000)
            assert a.locator('#figuras li').count() == 1, 'arquivo acima do limite foi anunciado'
            print('OK: arquivo acima de 16 MiB é rejeitado antes de anunciar metadados')

            # Fluxo padrão: converter para q40 antes do hash, metadata e envio.
            a.locator('#compactar').check()
            png_real = (RAIZ / 'testes/_prancha_fig.png').read_bytes()
            a.locator('#arquivo').set_input_files({
                'name': 'curva.png', 'mimeType': 'image/png', 'buffer': png_real,
            })
            li_webp = b.locator('#figuras li').filter(has_text='curva.webp')
            li_webp.wait_for(timeout=20000)
            meta_webp = a.evaluate("""() => window.__figurasMeta().map(([, meta]) => meta).find(meta => meta.nome === 'curva.webp')""")
            assert meta_webp and meta_webp['mime'] == 'image/webp', meta_webp
            assert meta_webp['tamanho'] < len(png_real), (meta_webp, len(png_real))
            webp_base64 = a.evaluate("(hash) => window.__figuraLocalBase64(hash)", meta_webp['hash'])
            assert webp_base64, 'WebP q40 não encontrado no armazenamento local'
            conversao = a.evaluate("""() => window.__diagnosticosFiguras.findLast(e => e.evento === 'compressao-webp-concluida')""")
            assert conversao and conversao['qualidade'] == 40 and conversao['bytesCompactados'] == meta_webp['tamanho'], conversao
            li_webp.get_by_role('button', name='Solicitar ao par').click()
            b.get_by_text('Recebida e conferida: curva.webp').wait_for(timeout=20000)
            assert li_webp.locator('code').inner_text() == meta_webp['hash']
            assert li_webp.locator('img').count() == 1
            print(f"OK: q40 gerou {meta_webp['tamanho']} bytes WebP, calculou hash depois da conversão e transferiu a prévia")
            assert not any(method in {'POST', 'PUT'} and '/api/imagens' in url for method, url in requests)
            print('OK: nenhum upload HTTP para /api/imagens')
            assert not erros_browser, erros_browser
            print('OK: sem pageerror, console.error ou falha de requisição')
            LOG_DIAGNOSTICO.parent.mkdir(parents=True, exist_ok=True)
            with LOG_DIAGNOSTICO.open('a', encoding='utf-8') as arquivo_log:
                for papel, pagina in (('detentor', a), ('receptor', b)):
                    for evento in pagina.evaluate('() => window.__diagnosticosFiguras'):
                        arquivo_log.write(json.dumps({'execucao': room, 'papel': papel, **evento}, ensure_ascii=False) + '\n')
                for erro in erros_browser:
                    arquivo_log.write(json.dumps({'execucao': room, **erro}, ensure_ascii=False) + '\n')
            diagnosticos_gravados = True
            print(f'Diagnóstico append-only: {LOG_DIAGNOSTICO.relative_to(RAIZ)}')
            ctx_a.close(); ctx_b.close()
            browser.close()
            browser = None
        proc_ws.terminate()
        sinalizacao = proc_ws.communicate(timeout=3)[0]
        assert b'pixel.png' not in sinalizacao, 'nome PNG apareceu nos logs de sinalização'
        assert base64.b64encode(imagem_teste) not in sinalizacao, 'bytes PNG apareceram nos logs de sinalização'
        assert b'curva.webp' not in sinalizacao, 'nome WebP apareceu nos logs de sinalização'
        assert webp_base64.encode('ascii') not in sinalizacao, 'bytes WebP q40 apareceram nos logs de sinalização'
        print('OK: nomes e bytes PNG/WebP não aparecem nos logs do sinalizador')
        return 0
    except Exception as erro:
        if not diagnosticos_gravados:
            with LOG_DIAGNOSTICO.open('a', encoding='utf-8') as arquivo_log:
                for papel, pagina in zip(('detentor', 'receptor'), paginas_diagnostico):
                    try:
                        eventos = pagina.evaluate('() => window.__diagnosticosFiguras')
                    except Exception as falha_leitura:
                        eventos = [{'evento': 'falha-ao-coletar-diagnostico', 'mensagem': str(falha_leitura)}]
                    for evento in eventos:
                        arquivo_log.write(json.dumps({'execucao': execucao, 'papel': papel, **evento}, ensure_ascii=False) + '\n')
                for item in erros_browser:
                    arquivo_log.write(json.dumps({'execucao': execucao, **item}, ensure_ascii=False) + '\n')
                arquivo_log.write(json.dumps({'execucao': execucao, 'tipo': 'falha-harness', 'erro': str(erro)}, ensure_ascii=False) + '\n')
        raise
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
