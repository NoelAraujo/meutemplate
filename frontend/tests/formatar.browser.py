#!/usr/bin/env python3
"""Barra de formato da seleção: aplicar E remover cada formato.

O caso que motivou o teste: com a palavra em destaque (`==palavra==`), clicar
no botão `==` de novo não tirava o destaque. O recorte da seleção vinha só com
texto (o `<span class="keyterm">` ficava vazio na árvore) e o texto era
reinserido DENTRO dele — o formato continuava.

    python3 frontend/tests/formatar.browser.py
"""
import os
import socket
import subprocess
import tempfile
import time
import urllib.request
from pathlib import Path

from playwright.sync_api import sync_playwright

FRONTEND = Path(__file__).resolve().parents[1]
TEXTO = 'Antes palavra meio fim.'

DOC = {
    'blocks': [{'id': 'p1', 'tipo': 'paragrafo', 'dados': {'texto': TEXTO}}],
    'literal': False, 'nocite': False,
    'estilo': {'id': 'artbook', 'versao': 1},
    'metadadosAcademicos': {},
}


def abrir_servidor():
    with socket.socket() as sock:
        sock.bind(('127.0.0.1', 0))
        porta = sock.getsockname()[1]
    log = tempfile.TemporaryFile()
    servidor = subprocess.Popen(
        ['node', 'node_modules/vite/bin/vite.js', '--host', '127.0.0.1',
         '--port', str(porta), '--strictPort'], cwd=FRONTEND,
        stdout=log, stderr=subprocess.STDOUT)
    url = f'http://127.0.0.1:{porta}'
    for _ in range(120):
        try:
            urllib.request.urlopen(url, timeout=.3).close()
            return servidor, log, url
        except OSError:
            time.sleep(.1)
    log.seek(0)
    servidor.kill()
    raise RuntimeError(log.read().decode())


def main():
    servidor, log, url = abrir_servidor()
    resultados = []

    def caso(nome, ok, detalhe=''):
        resultados.append((nome, ok))
        print(f"   {'✅' if ok else '❌'} {nome}{f' — {detalhe}' if detalhe and not ok else ''}")

    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(
                executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'),
                args=['--no-sandbox'], headless=True)
            page = browser.new_page(viewport={'width': 1400, 'height': 1000})
            erros = []
            page.on('pageerror', lambda erro: erros.append(str(erro)))
            page.goto(url)
            page.wait_for_function('window.__artbook')
            page.evaluate("(doc) => localStorage.setItem('artbook-doc-v2', JSON.stringify(doc))", DOC)
            page.reload()
            page.wait_for_selector('#paginas .par')
            page.wait_for_timeout(400)

            def texto_do_modelo():
                return page.evaluate("""() => JSON.parse(localStorage.getItem('artbook-doc-v2')).blocks[0].dados.texto""")

            def selecionar(palavra):
                return page.evaluate("""(palavra) => {
                    const p = document.querySelector('#paginas .par');
                    const walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
                    let no;
                    while ((no = walker.nextNode())) {
                        const i = no.nodeValue.indexOf(palavra);
                        if (i >= 0) {
                            const r = document.createRange();
                            r.setStart(no, i); r.setEnd(no, i + palavra.length);
                            const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r);
                            return sel.toString();
                        }
                    }
                    return '';
                }""", palavra)

            def clicar(fmt):
                page.wait_for_timeout(250)
                page.click(f'#fmt-barra [data-fmt="{fmt}"]')
                page.wait_for_timeout(450)

            # --- destaque ---------------------------------------------------
            assert selecionar('palavra') == 'palavra'
            clicar('keyterm')
            caso('Destaque aplica na palavra selecionada', texto_do_modelo() == 'Antes ==palavra== meio fim.',
                 texto_do_modelo())
            selecionar('palavra')
            clicar('keyterm')
            caso('Destaque SAI ao clicar de novo', texto_do_modelo() == TEXTO, texto_do_modelo())

            # --- negrito ----------------------------------------------------
            selecionar('meio')
            clicar('bold')
            caso('Negrito aplica', texto_do_modelo() == 'Antes palavra **meio** fim.', texto_do_modelo())
            selecionar('meio')
            clicar('bold')
            caso('Negrito sai ao clicar de novo', texto_do_modelo() == TEXTO, texto_do_modelo())

            # --- itálico ----------------------------------------------------
            selecionar('fim')
            clicar('italic')
            caso('Itálico aplica', texto_do_modelo() == 'Antes palavra meio *fim*.', texto_do_modelo())
            selecionar('fim')
            clicar('italic')
            caso('Itálico sai ao clicar de novo', texto_do_modelo() == TEXTO, texto_do_modelo())

            # --- código no meio do texto ------------------------------------
            selecionar('meio')
            clicar('code')
            caso('Código inline aplica', texto_do_modelo() == 'Antes palavra `meio` fim.', texto_do_modelo())
            selecionar('meio')
            clicar('code')
            caso('Código inline sai ao clicar de novo', texto_do_modelo() == TEXTO, texto_do_modelo())

            caso('Sem erro de página', not erros, '; '.join(erros[:3]))
            browser.close()
    finally:
        servidor.kill()
        log.close()

    print('\nResumo:')
    for nome, ok in resultados:
        print(f"  [{'PASSOU' if ok else 'FALHOU'}] {nome}")
    if not all(ok for _, ok in resultados):
        raise SystemExit(1)
    print('\nTodos os casos passaram.')


if __name__ == '__main__':
    main()
