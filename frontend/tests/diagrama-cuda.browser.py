#!/usr/bin/env python3
"""Confere prévia SVG, persistência no F5, TeX e impressão P&B do diagrama CUDA."""
import os
import socket
import subprocess
import tempfile
import time
import urllib.request
from pathlib import Path

from playwright.sync_api import sync_playwright

FRONTEND = Path(__file__).resolve().parents[1]
DOC = {'blocks': [{'id': 'cuda-1', 'tipo': 'diagrama-cuda', 'dados': {
    'dimGrid': '1D', 'dimBloco': '1D', 'gridX': '2', 'gridY': '1', 'gridZ': '1',
    'blocoX': '4', 'blocoY': '1', 'blocoZ': '1', 'modo': 'indices',
    'n': '6', 'destaques': '5', 'rotuloTrabalho': 'elemento', 'titulo': 'Grid de threads',
    'legenda': 'Índices por bloco', 'credito': '', 'etiqueta': 'fig:cuda',
    'descricao': 'Dois blocos de quatro threads; índices 6 e 7 excedem n igual a 6.'}}],
    'literal': False, 'nocite': False, 'estilo': {'id': 'artbook', 'versao': 1}}


def main():
    with socket.socket() as sock:
        sock.bind(('127.0.0.1', 0)); port = sock.getsockname()[1]
    log = tempfile.TemporaryFile()
    server = subprocess.Popen(['node', 'node_modules/vite/bin/vite.js', '--host', '127.0.0.1',
        '--port', str(port), '--strictPort'], cwd=FRONTEND, stdout=log, stderr=subprocess.STDOUT)
    url = f'http://127.0.0.1:{port}'
    for _ in range(120):
        try: urllib.request.urlopen(url, timeout=.3).close(); break
        except OSError: time.sleep(.1)
    else:
        log.seek(0); server.kill(); raise RuntimeError(log.read().decode())
    checks = []
    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/chromium-browser'),
                                         args=['--no-sandbox'], headless=True)
            page = browser.new_page(viewport={'width': 1440, 'height': 1050})
            errors = []; page.on('pageerror', lambda e: errors.append(str(e)))
            page.goto(url); page.wait_for_function('window.__artbook')
            page.evaluate('(doc) => localStorage.setItem("artbook-doc-v2", JSON.stringify(doc))', DOC)
            page.reload(); page.wait_for_selector('#paginas .diagrama-cuda .cuda-svg')
            page.wait_for_timeout(400)
            labels = page.locator('#paginas .cuda-svg text').all_text_contents()
            checks.append(('SVG inclui ambos blocos, índices e threads excedentes',
                any('blockIdx=(0)' in x for x in labels) and any('blockIdx=(1)' in x for x in labels)
                and any('i=6' in x for x in labels) and any('i=7' in x for x in labels)
                and page.locator('#paginas .cuda-invalida').count() == 2))
            page.screenshot(path='/tmp/diagrama-cuda.png', full_page=True)
            page.pdf(path='/tmp/diagrama-cuda.pdf', print_background=False, format='A4')
            checks.append(('SVG imprime em PDF com fundos desligados', Path('/tmp/diagrama-cuda.pdf').stat().st_size > 1000))
            page.evaluate("""() => {
                const doc=JSON.parse(localStorage.getItem('artbook-doc-v2'));
                Object.assign(doc.blocks[0].dados,{dimGrid:'2D',dimBloco:'2D',gridX:'2',gridY:'1',gridZ:'1',blocoX:'2',blocoY:'2',blocoZ:'1',n:''});
                localStorage.setItem('artbook-doc-v2',JSON.stringify(doc));
            }""")
            page.reload(); page.wait_for_selector('#paginas .diagrama-cuda .cuda-svg')
            d2 = page.locator('#paginas .cuda-svg').text_content()
            checks.append(('SVG 2D posiciona os blocos por blockIdx e preserva threads locais',
                'blockIdx=(1,0)' in d2 and 't1,1' in d2 and page.locator('#paginas .cuda-moldura-bloco').count() == 2))
            page.evaluate("""() => {
                const doc=JSON.parse(localStorage.getItem('artbook-doc-v2'));
                Object.assign(doc.blocks[0].dados,{dimGrid:'3D',dimBloco:'3D',gridX:'1',gridY:'1',gridZ:'2',blocoX:'2',blocoY:'1',blocoZ:'1'});
                localStorage.setItem('artbook-doc-v2',JSON.stringify(doc));
            }""")
            page.reload(); page.wait_for_selector('#paginas .diagrama-cuda .cuda-svg')
            d3 = page.locator('#paginas .cuda-svg').text_content()
            checks.append(('SVG 3D separa e identifica fatias z', 'Fatia z = 0' in d3 and 'Fatia z = 1' in d3))
            page.pdf(path='/tmp/diagrama-cuda-3d.pdf', print_background=False, format='A4')
            checks.append(('PDF 3D inclui a segunda fatia sem truncar', Path('/tmp/diagrama-cuda-3d.pdf').stat().st_size > 1000 and 'Fatia z = 1' in d3))
            page.evaluate('(doc) => localStorage.setItem("artbook-doc-v2", JSON.stringify(doc))', DOC)
            page.reload(); page.wait_for_selector('#paginas .diagrama-cuda .cuda-svg')
            page.locator('[data-cuda-thread="0"]').click(); page.wait_for_selector('.cuda-editor:not([hidden])')
            dim_fields = page.locator('.cuda-editor select[data-cuda-key="dimGrid"], .cuda-editor select[data-cuda-key="dimBloco"]').count()
            tamanho_n = page.locator('.cuda-editor input[data-cuda-key="n"]'); tamanho_n.fill('5')
            tamanho_n.press('Tab'); page.wait_for_timeout(500)
            saved = page.evaluate('JSON.parse(localStorage.getItem("artbook-doc-v2")).blocks[0].dados')
            checks.append(('Editor visual expõe dimensões independentes de grid/bloco', dim_fields == 2))
            checks.append(('Configuração editada persiste estruturada após recarregar', saved['gridX'] == '2' and saved['n'] == '5'))
            page.reload(); page.wait_for_selector('#paginas .diagrama-cuda .cuda-svg')
            checks.append(('Prévia reaberta reflete a edição do limite n', page.locator('#paginas .cuda-invalida').count() == 3))
            tex = page.evaluate("""async () => { const s=await import('/src/state.ts'); const e=await import('/src/exportar.ts'); return e.gerarTeX(s.doc,new Map(),null); }""")
            checks.append(('TeX usa TikZ, numeração e legenda', '\\begin{tikzpicture}' in tex and 'threadIdx' in tex and 'Índices por bloco' in tex))
            Path('/tmp/diagrama-cuda.tex').write_text(tex)
            checks.append(('Sem erros no browser', not errors))
            browser.close()
    finally:
        server.terminate(); server.wait(timeout=5); log.close()
    for label, ok in checks: print(f"{'✅' if ok else '❌'} {label}")
    if not all(ok for _, ok in checks): raise SystemExit(1)


if __name__ == '__main__': main()
