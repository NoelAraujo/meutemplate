#!/usr/bin/env python3
"""Dois contexts Chromium exercitam estrutura Yjs formato 2 no editor.

Uso: python3 testes/cola-estrutura-browser.py

Inicia servidor HTTP e sinalizador apenas em loopback, sem Railway. O teste usa
os métodos de diagnóstico da app para marcar operações concorrentes de modo
determinístico; a criação e hidratação continuam passando pelo editor real.
Eventos e estados dos dois peers são acumulados em testes/logs/estrutura-browser.jsonl.
"""
from __future__ import annotations

import json
import shutil
import socket
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LOG = ROOT / 'testes' / 'logs' / 'estrutura-browser.jsonl'
TEMP = Path('/tmp/cola-estrutura-browser')
PAGE = TEMP / 'pagina'
SERVER = TEMP / 'servidor.py'
CHROME = '/usr/bin/chromium-browser'

sys.path.insert(0, str(ROOT / 'testes'))
from log_estrutura_browser import LOG, registrar_log  # noqa: E402


def livre(start: int) -> int:
    for port in range(start, start + 5000):
        with socket.socket() as sock:
            try:
                sock.bind(('127.0.0.1', port))
                return port
            except OSError:
                pass
    raise RuntimeError(f'nenhuma porta livre a partir de {start}')


def preparar():
    if PAGE.exists():
        shutil.rmtree(PAGE)
    PAGE.mkdir(parents=True)
    for nome, alvo in {
        'cola': ROOT / 'vendor' / 'cola',
        'src': ROOT / 'src',
        'vendor': ROOT / 'vendor',
        'css': ROOT / 'css',
        'fonts': ROOT / 'fonts',
        'imagens': ROOT / 'imagens',
        'app.html': ROOT / 'index.html',
    }.items():
        (PAGE / nome).symlink_to(alvo)
    (PAGE / 'index.html').write_text('<!doctype html><html><head><meta charset="utf-8"></head><body></body></html>', encoding='utf-8')
    SERVER.parent.mkdir(parents=True, exist_ok=True)
    SERVER.write_text('''import os, sys\nfrom http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer\nclass H(SimpleHTTPRequestHandler):\n def guess_type(self, path):\n  return "text/javascript" if path.endswith((".mjs", ".js")) else super().guess_type(path)\n def do_GET(self):\n  if self.path == "/api/status":\n   body = b'{"projetos":false,"upload":false}'\n   self.send_response(200); self.send_header("Content-Type", "application/json"); self.send_header("Content-Length", str(len(body))); self.end_headers(); self.wfile.write(body); return\n  return super().do_GET()\nos.chdir(sys.argv[2]); ThreadingHTTPServer(("127.0.0.1", int(sys.argv[1])), H).serve_forever()\n''', encoding='utf-8')


def wait(page, expression: str, timeout=12):
    try:
        page.wait_for_function(expression, timeout=timeout * 1000, polling=50)
    except Exception as exc:
        try:
            detail = state(page)
        except Exception as nested:
            detail = repr(nested)
        raise AssertionError(f'condition timed out: {expression}; state={detail!r}') from exc


def wait_same(a, b, timeout=12):
    deadline = time.monotonic() + timeout
    last = None
    while time.monotonic() < deadline:
        sa, sb = state(a), state(b)
        last = (sa, sb)
        if sa['y'] == sb['y'] and sa['y'] == sa['local'] == sa['lista'] and sb['y'] == sb['local'] == sb['lista']:
            return sa, sb
        time.sleep(.05)
    raise AssertionError(f'peers/DOM did not converge: A={last[0]!r}; B={last[1]!r}')


def state(page):
    return page.evaluate("""() => ({
      api: window.__artbookCollab.estado(),
      y: window.__artbookCollab.ordem(),
      local: window.__artbookCollab.ordemLocal(),
      lista: [...document.querySelectorAll('#lista-blocos li[data-id]')]
        .map(el => el.dataset.id),
    })""")


def log(event: str, **fields):
    registrar_log('estrutura-browser', event, **fields)


def main() -> int:
    preparar()
    port_http, port_sig = livre(8800), livre(9100)
    http = subprocess.Popen([sys.executable, str(SERVER), str(port_http), str(PAGE)],
                            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    sig = subprocess.Popen(['node', str(ROOT / 'servidor' / 'cola' / 'sinalizador.mjs'), str(port_sig)],
                           stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    contexts = []
    errors = []
    stage = 'startup'
    try:
        deadline = time.monotonic() + 8
        while time.monotonic() < deadline:
            try:
                import urllib.request
                urllib.request.urlopen(f'http://127.0.0.1:{port_http}/app.html', timeout=1).read(1)
                urllib.request.urlopen(f'http://127.0.0.1:{port_sig}/', timeout=1).read(1)
                break
            except Exception:
                time.sleep(.05)
        else:
            raise RuntimeError('servidor local ou sinalizador não iniciou')

        from playwright.sync_api import sync_playwright
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
            ca, cb = browser.new_context(), browser.new_context()
            contexts.extend([ca, cb])
            a, b = ca.new_page(), cb.new_page()
            for side, page in [('A', a), ('B', b)]:
                page.on('pageerror', lambda error, side=side: errors.append(f'{side}:pageerror:{error}'))
                page.on('console', lambda msg, side=side: errors.append(f'{side}:console:{msg.text}') if msg.type == 'error' else None)
                page.on('response', lambda response, side=side: errors.append(f'{side}:http{response.status}:{response.url}') if response.status >= 400 else None)
            initial = [
                {'id': f'base-{i}', 'tipo': 'paragrafo', 'dados': {'texto': f'Base {i}'}}
                for i in range(4)
            ]
            snapshot = json.dumps({'blocks': initial, 'literal': False, 'nocite': False})
            for context in (ca, cb):
                context.add_init_script("localStorage.setItem('artbook-doc-v2', " + json.dumps(snapshot) + ");")
            app_url = f'http://127.0.0.1:{port_http}/app.html'
            a.goto(app_url, wait_until='domcontentloaded')
            wait(a, '() => !!window.__artbookCollab')
            created = a.evaluate('url => window.__artbookCollab.criarSala(url)', f'ws://127.0.0.1:{port_sig}')
            b.goto(created['link'], wait_until='domcontentloaded')
            wait(b, '() => !!window.__artbookCollab')
            wait(a, '() => window.__artbookCollab.estado().editavel')
            wait(b, '() => window.__artbookCollab.estado().editavel')
            fmt = a.evaluate("async () => (await import('/src/cola/doc.js')).VERSAO_FORMATO")
            if fmt != 2:
                raise AssertionError(f'build não está no formato 2: {fmt}')
            wait(a, '() => JSON.stringify(window.__artbookCollab.ordem()) === JSON.stringify(window.__artbookCollab.ordemLocal())')
            wait(b, '() => JSON.stringify(window.__artbookCollab.ordem()) === JSON.stringify(window.__artbookCollab.ordemLocal())')
            log('sala-pronta', formato=fmt, estado_a=state(a), estado_b=state(b))

            # Move via a operação estrutural do editor e confirma Y.Doc + DOM
            # local em ambos os peers.
            stage = 'move'
            for _ in range(3):
                linha = a.locator('#lista-blocos li[data-id="base-3"]')
                linha.hover()
                linha.locator('button[data-act="up"]').click()
            expected = ['base-3', 'base-0', 'base-1', 'base-2']
            expected_json = json.dumps(expected, separators=(',', ':'))
            wait(a, f'() => JSON.stringify(window.__artbookCollab.ordem()) === {json.dumps(expected_json)}')
            wait(b, f'() => JSON.stringify(window.__artbookCollab.ordem()) === {json.dumps(expected_json)}')
            log('movimento-remoto', esperado=expected, estado_a=state(a), estado_b=state(b))

            # Insere pelo fluxo estrutural ligado ao inserter do editor.
            stage = 'insert'
            caixa = b.locator('[data-id="base-0"][data-nome]').first.bounding_box()
            if not caixa:
                raise AssertionError('bloco base-0 sem bounding box para inserir via editor')
            b.mouse.move(caixa['x'] + caixa['width'] / 2, caixa['y'] + caixa['height'] - 2)
            b.locator('button[aria-label="Inserir bloco aqui"]').wait_for(state='visible', timeout=3000)
            b.locator('button[aria-label="Inserir bloco aqui"]').click()
            b.locator('.inserter-menu button[data-tipo="paragrafo"]').click()
            inserted = b.evaluate("() => window.__artbookCollab.ordemLocal().find(id => !['base-0','base-1','base-2','base-3'].includes(id))")
            if not inserted:
                raise AssertionError('editor recusou inserir parágrafo')
            wait(a, f"() => window.__artbookCollab.ordem().includes({json.dumps(inserted)})")
            wait(b, f"() => window.__artbookCollab.ordem().includes({json.dumps(inserted)})")
            log('insercao-remota', id=inserted, estado_a=state(a), estado_b=state(b))

            # Dispara duas operações sem aguardar round-trip da rede para
            # exercitar updates independentes concorrentes: primeiro derruba
            # WebRTC nos dois contexts e confirma 0 peers.
            stage = 'concurrent-insert'
            a.evaluate('() => window.__artbookCollab.desconectar()')
            b.evaluate('() => window.__artbookCollab.desconectar()')
            wait(a, '() => window.__artbookCollab.estado().pares === 0')
            wait(b, '() => window.__artbookCollab.estado().pares === 0')
            log('peers-desconectados-antes-insert', estado_a=state(a), estado_b=state(b))
            ida = a.evaluate("() => window.__artbookCollab.inserirBloco('paragrafo', 1)")
            idb = b.evaluate("() => window.__artbookCollab.inserirBloco('paragrafo', 1)")
            if not ida or not idb or ida == idb:
                raise AssertionError(f'IDs concorrentes inválidos: {ida!r}, {idb!r}')
            sa_off, sb_off = state(a), state(b)
            if sa_off['y'] == sb_off['y'] or ida in sb_off['y'] or idb in sa_off['y']:
                raise AssertionError(f'peers deveriam divergir enquanto desconectados: A={sa_off!r}; B={sb_off!r}')
            log('insert-locais-divergentes-offline', ids=[ida, idb], estado_a=sa_off, estado_b=sb_off)
            a.evaluate('() => window.__artbookCollab.reconectar()')
            b.evaluate('() => window.__artbookCollab.reconectar()')
            wait(a, '() => window.__artbookCollab.estado().pares === 1')
            wait(b, '() => window.__artbookCollab.estado().pares === 1')
            wait_same(a, b)
            sa, sb = state(a), state(b)
            if sa['y'] != sb['y'] or len(sa['y']) != len(set(sa['y'])):
                raise AssertionError(f'insert concorrente divergiu/duplicou: A={sa!r}; B={sb!r}')
            log('insercao-concorrente', ids=[ida, idb], estado_a=sa, estado_b=sb)

            # Dois usuários movem o mesmo bloco em sentidos opostos antes do
            # transporte entregar os updates, novamente com ambos a 0 peers.
            # A ordem pode refletir desempate,
            # mas precisa ser idêntica, completa e sem IDs duplicados.
            stage = 'concurrent-move'
            alvo = 'base-1'
            a.evaluate('() => window.__artbookCollab.desconectar()')
            b.evaluate('() => window.__artbookCollab.desconectar()')
            wait(a, '() => window.__artbookCollab.estado().pares === 0')
            wait(b, '() => window.__artbookCollab.estado().pares === 0')
            a.evaluate("id => window.__artbookCollab.moverBloco(id, 0)", alvo)
            b.evaluate("id => window.__artbookCollab.moverBloco(id, window.__artbookCollab.ordemLocal().length - 1)", alvo)
            sa_off, sb_off = state(a), state(b)
            if sa_off['y'] == sb_off['y']:
                raise AssertionError(f'moves concorrentes deveriam divergir offline: A={sa_off!r}; B={sb_off!r}')
            log('move-local-divergente-offline', alvo=alvo, estado_a=sa_off, estado_b=sb_off)
            a.evaluate('() => window.__artbookCollab.reconectar()')
            b.evaluate('() => window.__artbookCollab.reconectar()')
            wait(a, '() => window.__artbookCollab.estado().pares === 1')
            wait(b, '() => window.__artbookCollab.estado().pares === 1')
            wait_same(a, b)
            wait(a, '() => JSON.stringify(window.__artbookCollab.ordem()) === JSON.stringify(window.__artbookCollab.ordemLocal()) && window.__artbookCollab.ordem().length === 7')
            wait(b, '() => JSON.stringify(window.__artbookCollab.ordem()) === JSON.stringify(window.__artbookCollab.ordemLocal()) && window.__artbookCollab.ordem().length === 7')
            sa, sb = state(a), state(b)
            if sa['y'] != sb['y'] or len(sa['y']) != len(set(sa['y'])) or set(sa['y']) != set(sb['y']):
                raise AssertionError(f'movimento concorrente divergiu/duplicou: A={sa!r}; B={sb!r}')
            if sa['lista'] != sa['y'] or sb['lista'] != sb['y']:
                raise AssertionError(f'DOM da lista não reflete a ordem compartilhada: A={sa!r}; B={sb!r}')
            log('movimento-concorrente-mesmo-id', estado_a=sa, estado_b=sb)
            if errors:
                raise AssertionError(f'erros do navegador: {errors[-20:]!r}')
            log('sucesso', formato=fmt, movimentos=2, insercoes=3, estado_a=sa, estado_b=sb)
            print(f'PASS: formato {fmt}; insert/move local e remoto convergiram; 7 IDs únicos; DOM igual nos dois peers')
            print(f'LOG: {LOG}')
            browser.close()
        return 0
    except Exception as exc:
        log('falha', etapa=stage, erro=repr(exc), erros_browser=errors[-20:])
        print(f'FAIL: {exc}', file=sys.stderr)
        if contexts:
            try:
                for context in contexts:
                    for page in context.pages:
                        print(f'DIAG {page.url}: {state(page)}', file=sys.stderr)
            except Exception:
                pass
        print(f'LOG: {LOG}', file=sys.stderr)
        return 1
    finally:
        for context in contexts:
            try:
                context.close()
            except Exception:
                pass
        for proc in (sig, http):
            proc.terminate()
            try:
                proc.wait(timeout=3)
            except subprocess.TimeoutExpired:
                proc.kill()


if __name__ == '__main__':
    raise SystemExit(main())
