#!/usr/bin/env python3
"""Confere os layouts A4 e os estilos do espaço de resposta no editor/impresso."""
import os
import re
import socket
import subprocess
import tempfile
import time
import urllib.request
from pathlib import Path

from playwright.sync_api import sync_playwright

FRONTEND = Path(__file__).resolve().parents[1]

DOCUMENTO = {
    'blocks': [
        {'id': 'p1', 'tipo': 'paragrafo', 'dados': {
            'texto': 'Resolva a questão e mostre os cálculos.', '_grupo': 'exercicio-1'}},
        {'id': 'r1', 'tipo': 'espaco-resposta', 'dados': {
            'rotulo': 'Cálculo', 'linhas': '5', 'estilo': 'linhas', '_grupo': 'exercicio-1'}},
        {'id': 'r2', 'tipo': 'espaco-resposta', 'dados': {
            'rotulo': 'Rascunho', 'linhas': '4', 'estilo': 'quadriculado', '_grupo': 'exercicio-1'}},
        {'id': 'r3', 'tipo': 'espaco-resposta', 'dados': {
            'rotulo': 'Resposta final', 'linhas': '3', 'estilo': 'caixa', '_grupo': 'exercicio-1'}},
        {'id': 'p2', 'tipo': 'paragrafo', 'dados': {
            'texto': 'Segundo exercício: compare os resultados.', '_grupo': 'exercicio-2'}},
        {'id': 'r4', 'tipo': 'espaco-resposta', 'dados': {
            'rotulo': 'Comparação', 'linhas': '4', 'estilo': 'linhas', '_grupo': 'exercicio-2'}},
        {'id': 'n1', 'tipo': 'nota-lateral', 'dados': {
            'titulo': 'Observação', 'corpo': 'NOTA lateral permanece na versão de uma coluna.',
            'blocoLateral': 'p1', '_grupo': 'exercicio-1'}},
    ],
    'literal': False,
    'nocite': False,
    'estilo': {'id': 'artbook', 'versao': 1},
    'metadadosAcademicos': {'material': {
        'somenteExercicios': True,
        'layout': 'uma-coluna',
        'grupos': {
            'exercicio-1': {'tipo': 'proposto', 'titulo': '', 'papel': None, 'ocultoNaImpressao': False},
            'exercicio-2': {'tipo': 'proposto', 'titulo': '', 'papel': None, 'ocultoNaImpressao': False},
        },
    }},
}


def iniciar_servidor():
    with socket.socket() as sock:
        sock.bind(('127.0.0.1', 0))
        porta = sock.getsockname()[1]
    log = tempfile.TemporaryFile()
    servidor = subprocess.Popen(
        ['node', 'node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', str(porta), '--strictPort'],
        cwd=FRONTEND, stdout=log, stderr=subprocess.STDOUT,
    )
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


def escolher(page, item):
    # O comando chega pelo ribbon, que dispara o mesmo item do menu.
    page.locator(f'[data-ribbon-target="#{item}"]').first.evaluate('(b) => b.click()')
    page.wait_for_timeout(600)


def main():
    servidor, log, url = iniciar_servidor()
    saidas = []

    def caso(rotulo, resultado, detalhe=''):
        saidas.append((rotulo, bool(resultado)))
        print(f"   {'✅' if resultado else '❌'} {rotulo}{f' — {detalhe}' if detalhe and not resultado else ''}")

    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/chromium-browser'),
                                         args=['--no-sandbox'], headless=True)
            page = browser.new_page(viewport={'width': 1440, 'height': 1050})
            erros = []
            page.on('pageerror', lambda err: erros.append(str(err)))
            page.goto(url)
            page.wait_for_function('window.__artbook')
            page.evaluate('(doc) => localStorage.setItem("artbook-doc-v2", JSON.stringify(doc))', DOCUMENTO)
            page.reload()
            page.wait_for_function('window.__artbook && document.querySelectorAll("#paginas .espaco-resposta").length === 4')
            page.wait_for_timeout(500)

            medidas = page.evaluate("""() => ({
              layout: document.documentElement.dataset.folhaExercicios,
              largura: getComputedStyle(document.querySelector('#paginas .papel')).width,
              altura: getComputedStyle(document.querySelector('#paginas .papel')).height,
              colunas: getComputedStyle(document.querySelector('#paginas .grade')).gridTemplateColumns,
              estilos: [...document.querySelectorAll('#paginas .espaco-resposta')].map((el) => el.dataset.estilo),
              vetores: [...document.querySelectorAll('#paginas .espaco-resposta .pauta-svg path')].map((el) => el.getAttribute('d')),
            })""")
            caso('Layout de uma coluna usa papel A4', medidas['layout'] == 'uma-coluna'
                 and '793.' in medidas['largura'] and '1122.' in medidas['altura'], str(medidas))
            # As faixas da nota e do espaço entre colunas continuam na grade, com largura zero.
            caso('A grade da composição de uma coluna preenche a mancha', len([v for v in medidas['colunas'].split() if float(v.replace('px', '')) > 0]) == 1,
                 medidas['colunas'])
            caso('Os três estilos aparecem na prévia', medidas['estilos'] == ['linhas', 'quadriculado', 'caixa', 'linhas'],
                 str(medidas['estilos']))
            caso('O quadriculado tem linhas horizontais e verticais em SVG',
                 'H100' in medidas['vetores'][1] and 'V100' in medidas['vetores'][1])
            nota_visivel = page.evaluate("""() => document.querySelector('.coluna-texto')?.innerText.includes('NOTA lateral permanece')""")
            caso('Notas laterais continuam visíveis na folha de uma coluna', nota_visivel)
            tex_uma_coluna = page.evaluate("""async () => {
              const st = await import('/src/state.ts');
              const { gerarTeX } = await import('/src/exportar.ts');
              return gerarTeX(st.doc, new Map(), null);
            }""")
            Path('/tmp/folha-modelos-uma-coluna.tex').write_text(tex_uma_coluna, encoding='utf-8')
            caso('LaTeX de uma coluna usa A4 e mantém os espaços no fluxo',
                 r'\geometry{paperwidth=210mm,paperheight=297mm' in tex_uma_coluna
                 and r'\renewcommand{\gridstart}{}' in tex_uma_coluna)

            escolher(page, 'material-layout-duas-colunas')
            colunas = page.evaluate("""() => ({
              layout: document.documentElement.dataset.folhaExercicios,
              largura: getComputedStyle(document.querySelector('#paginas .papel')).width,
              colunas: getComputedStyle(document.querySelector('#paginas .grade')).gridTemplateColumns,
            })""")
            caso('Layout de duas colunas também usa A4', colunas['layout'] == 'duas-colunas'
                 and '793.' in colunas['largura'], str(colunas))
            medidas_colunas = [float(valor.replace('px', '')) for valor in colunas['colunas'].split()]
            caso('As colunas de exercício têm larguras equivalentes', len(medidas_colunas) == 3
                 and abs(medidas_colunas[0] - medidas_colunas[2]) < 1, colunas['colunas'])
            # O fluxo entre as colunas é medido em folha-duas-colunas.browser.py: aqui cabe tudo na esquerda.
            esquerda = page.evaluate("""() => document.querySelector('.coluna-texto')?.innerText.includes('Segundo exercício')""")
            caso('Exercícios curtos enchem a coluna da esquerda primeiro', esquerda)

            tex = page.evaluate("""async () => {
              const st = await import('/src/state.ts');
              const { gerarTeX } = await import('/src/exportar.ts');
              return gerarTeX(st.doc, new Map(), null);
            }""")
            Path('/tmp/folha-modelos.tex').write_text(tex, encoding='utf-8')
            caso('LaTeX recebe a página A4 e duas colunas iguais',
                 r'\geometry{paperwidth=210mm,paperheight=297mm' in tex and r'\columnratio{.5}' in tex)
            caso('LaTeX preserva os três estilos de resposta',
                 all(parte in tex for parte in (r'\rule{\linewidth}', r'\begin{tabular*}', r'\fbox{\parbox')))

            pdf = page.pdf(print_background=True, prefer_css_page_size=True)
            Path('/tmp/folha-modelos-a4.pdf').write_bytes(pdf)
            medias = re.findall(rb'/MediaBox\s*\[([^\]]+)\]', pdf)
            dimensoes = [float(valor) for valor in re.findall(rb'\d+(?:\.\d+)?', medias[0])] if medias else []
            pdf_a4 = len(dimensoes) == 4 and abs(dimensoes[2] - 595.28) < 1 and abs(dimensoes[3] - 841.89) < 1
            caso('A impressão usa página A4', pdf_a4, str(medias[:1]))
            pdf_sem_fundo = page.pdf(print_background=False, prefer_css_page_size=True)
            Path('/tmp/folha-modelos-a4-sem-fundo.pdf').write_bytes(pdf_sem_fundo)
            page.reload()
            page.wait_for_function('document.documentElement.dataset.folhaExercicios === "duas-colunas"')
            salvo = page.evaluate('JSON.parse(localStorage.getItem("artbook-doc-v2")).metadadosAcademicos.material.layout')
            caso('O projeto reabre no layout selecionado', salvo == 'duas-colunas', str(salvo))
            page.screenshot(path='/tmp/folha-modelos-a4.png', full_page=True)
            caso('Sem erro de navegador', not erros, '; '.join(erros[:3]))
            browser.close()
    finally:
        servidor.kill()
        log.close()

    print('\nResumo:')
    for rotulo, ok in saidas:
        print(f"  [{'PASSOU' if ok else 'FALHOU'}] {rotulo}")
    if any(not ok for _, ok in saidas):
        raise SystemExit(1)
    print('\nTodos os casos passaram.')


if __name__ == '__main__':
    main()
