#!/usr/bin/env python3
"""Templates simples: "Página limpa · 1 coluna" e "· 2 colunas".

O que este teste cobra no navegador de verdade:
  1. o perfil aplica a composição certa e a folha é A4 (210 × 297 mm);
  2. a página nasce em branco — sem capa, sumário ou pré-textuais;
  3. na versão de duas colunas, as colunas são IGUAIS e o bloco marcado como
     "nota" cai na da DIREITA (o texto, na da esquerda);
  4. o bloco vai para a coluna escolhida e a escolha sobrevive ao F5.

Roda com o servidor de desenvolvimento do Vite:
    python3 frontend/tests/pagina-limpa.browser.py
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

PARAGRAFO = ('Lorem ipsum dolor sit amet, consectetur adipiscing elit. '
             'Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. ')


def documento(perfil, blocos):
    return {
        'blocks': blocos,
        'literal': False, 'nocite': False,
        'estilo': {'id': perfil, 'versao': 1},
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
            page = browser.new_page(viewport={'width': 1500, 'height': 1100})
            erros = []
            page.on('pageerror', lambda erro: erros.append(str(erro)))
            page.goto(url)
            page.wait_for_function('window.__artbook')

            # ---- 1 coluna -------------------------------------------------
            page.evaluate("""(doc) => localStorage.setItem('artbook-doc-v2', JSON.stringify(doc))""",
                          documento('pagina-limpa', [
                              {'id': 'p1', 'tipo': 'paragrafo', 'dados': {'texto': PARAGRAFO}},
                          ]))
            page.reload()
            page.wait_for_function('window.__artbook && document.querySelector("#paginas .par")')
            page.wait_for_timeout(500)
            uma = page.evaluate("""() => {
                const papel = document.querySelector('.papel');
                const estilo = getComputedStyle(document.documentElement);
                return {
                    composicao: document.documentElement.dataset.composicao,
                    // A folha é desenhada com o ZOOM do editor (transform), então
                    // o tamanho real vem do CSS, e a proporção confirma o A4.
                    papelW: papel?.getBoundingClientRect().width || 0,
                    papelH: papel?.getBoundingClientRect().height || 0,
                    cssW: estilo.getPropertyValue('--papel-w').trim(),
                    cssH: estilo.getPropertyValue('--papel-h').trim(),
                    texto: document.querySelector('#paginas .par')?.innerText || '',
                    pretextuais: document.querySelectorAll('#paginas .papel-pretextual').length,
                    nota: document.querySelectorAll('#paginas .coluna-nota .par').length,
                };
            }""")
            caso('O perfil de uma coluna aplica a composição certa', uma['composicao'] == 'uma-coluna', str(uma['composicao']))
            proporcao = uma['papelH'] / uma['papelW'] if uma['papelW'] else 0
            caso('A folha é A4 (210 × 297 mm)',
                 uma['cssW'] == '210mm' and uma['cssH'] == '297mm' and abs(proporcao - 297 / 210) < 0.02,
                 f"css {uma['cssW']} × {uma['cssH']}, proporção {proporcao:.3f}")
            caso('A página nasce em branco, sem pré-textuais', uma['pretextuais'] == 0, str(uma['pretextuais']))
            caso('O parágrafo sai na coluna de leitura', 'Lorem ipsum' in uma['texto'])
            caso('Sem coluna lateral na versão de uma coluna', uma['nota'] == 0, str(uma['nota']))

            # ---- 2 colunas ------------------------------------------------
            page.evaluate("""(doc) => localStorage.setItem('artbook-doc-v2', JSON.stringify(doc))""",
                          documento('pagina-duas-colunas', [
                              {'id': 'esq', 'tipo': 'paragrafo', 'dados': {'texto': 'COLUNA ESQUERDA ' + PARAGRAFO}},
                              {'id': 'dir', 'tipo': 'paragrafo', 'dados': {'texto': 'COLUNA DIREITA ' + PARAGRAFO}, 'coluna': 'nota'},
                          ]))
            page.reload()
            page.wait_for_function('window.__artbook && document.querySelector("#paginas .par")')
            page.wait_for_timeout(500)
            duas = page.evaluate("""() => {
                const caixa = (seletor) => {
                    const el = document.querySelector(seletor);
                    return el ? el.getBoundingClientRect() : null;
                };
                const nota = caixa('#paginas .coluna-nota');
                const texto = caixa('#paginas .coluna-texto');
                const parNaColuna = (coluna, id) => !!document.querySelector(
                    `#paginas .coluna-${coluna} [data-id="${id}"]`);
                return {
                    composicao: document.documentElement.dataset.composicao,
                    notaW: nota?.width || 0,
                    textoW: texto?.width || 0,
                    textoX: texto?.left || 0,
                    notaX: nota?.left || 0,
                    esquerda: parNaColuna('texto', 'esq'),
                    direita: parNaColuna('nota', 'dir'),
                };
            }""")
            caso('O perfil de duas colunas aplica a composição certa', duas['composicao'] == 'duas-colunas', str(duas['composicao']))
            caso('As duas colunas têm a MESMA largura',
                 abs(duas['textoW'] - duas['notaW']) < 1.5 and duas['textoW'] > 100,
                 f"texto {duas['textoW']:.1f} × nota {duas['notaW']:.1f}")
            caso('A coluna de texto fica à esquerda da de notas', duas['textoX'] < duas['notaX'],
                 f"texto x={duas['textoX']:.1f}, nota x={duas['notaX']:.1f}")
            caso('O bloco sem coluna vai para a esquerda', duas['esquerda'])
            caso('O bloco marcado como "nota" vai para a direita', duas['direita'])

            # ---- a escolha sobrevive ao F5 ---------------------------------
            page.reload()
            page.wait_for_function('window.__artbook && document.querySelector("#paginas .par")')
            page.wait_for_timeout(400)
            caso('A coluna escolhida sobrevive ao F5',
                 page.evaluate("""() => !!document.querySelector('#paginas .coluna-nota [data-id="dir"]')"""))

            caso('Sem erro de página', not erros, '; '.join(erros[:3]))
            browser.close()
    finally:
        servidor.kill()
        log.close()

    print('\nResumo:')
    for nome, ok in resultados:
        print(f"  [{'PASSOU' if ok else 'FALHOU'}] {nome}")
    falhas = [nome for nome, ok in resultados if not ok]
    if falhas:
        print(f"\n{len(falhas)} falha(s).")
        raise SystemExit(1)
    print('\nTodos os casos passaram.')


if __name__ == '__main__':
    main()
