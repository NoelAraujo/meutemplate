#!/usr/bin/env python3
"""O limite de 37 caracteres de código cabe na coluna do formato atual.

Mede o cartão de código desenhado na folha (não o CSS): a linha de 37
caracteres NÃO pode rolar na horizontal, e a de 60 precisa rolar — senão o
limite não estaria apertando nada.

Roda com o servidor de desenvolvimento do Vite:
    python3 frontend/tests/codigo-37.browser.py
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


def bloco_codigo(id_, codigo):
    return {'id': id_, 'tipo': 'codigo', 'dados': {
        'linguagem': 'Python', 'titulo': '', 'credito': 'Autoria Própria',
        'quebra': 'nao', 'codigo': codigo,
    }}


def documento():
    return {
        'blocks': [
            {'id': 'cap', 'tipo': 'capitulo', 'dados': {'numero': '', 'prefixo': '', 'titulo': 'Código'}},
            bloco_codigo('c37', 'x' * 37),
            bloco_codigo('c45', '    ' + 'y' * 37 + '    '),
            bloco_codigo('c60', 'z' * 60),
        ],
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
        print(f"   {'✅' if ok else '❌'} {nome}{f' — {detalhe}' if detalhe else ''}")

    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(
                executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'),
                args=['--no-sandbox'], headless=True)
            page = browser.new_page(viewport={'width': 1500, 'height': 1100})
            page.goto(url)
            page.wait_for_function('window.__artbook')
            page.evaluate("""(doc) => localStorage.setItem('artbook-doc-v2', JSON.stringify(doc))""",
                          documento())
            page.reload()
            page.wait_for_function('window.__artbook && document.querySelector("#paginas .codigo pre")')
            page.wait_for_timeout(500)

            medidas = page.evaluate("""() => {
                const ler = (id) => {
                    const bloco = document.querySelector(`#paginas [data-id="${id}"]`);
                    const pre = bloco?.querySelector('pre');
                    if (!pre) return null;
                    return {
                        rolando: pre.scrollWidth > pre.clientWidth + 1,
                        largura: pre.clientWidth,
                        conteudo: pre.scrollWidth,
                    };
                };
                const pre = document.querySelector('#paginas .codigo pre');
                const estilo = getComputedStyle(pre);
                return {
                    c37: ler('c37'), c45: ler('c45'), c60: ler('c60'),
                    fonte: estilo.fontFamily, tamanho: estilo.fontSize,
                    coluna: getComputedStyle(document.documentElement).getPropertyValue('--col-texto').trim(),
                };
            }""")
            print(f"   fonte {medidas['fonte']} {medidas['tamanho']}, coluna {medidas['coluna']}")
            print(f"   37 chars: {medidas['c37']}")
            print(f"   45 chars (37 + 8 de indentação): {medidas['c45']}")
            print(f"   60 chars: {medidas['c60']}")

            caso('37 caracteres cabem na coluna sem rolar',
                 medidas['c37'] and not medidas['c37']['rolando'], str(medidas['c37']))
            caso('37 caracteres + 8 de indentação ainda cabem',
                 medidas['c45'] and not medidas['c45']['rolando'], str(medidas['c45']))
            caso('60 caracteres NÃO cabem (o limite aperta de verdade)',
                 medidas['c60'] and medidas['c60']['rolando'], str(medidas['c60']))
            browser.close()
    finally:
        servidor.kill()
        log.close()

    falhas = [nome for nome, ok in resultados if not ok]
    if falhas:
        print(f"\n{len(falhas)} falha(s).")
        raise SystemExit(1)
    print('\nTodos os casos passaram.')


if __name__ == '__main__':
    main()
