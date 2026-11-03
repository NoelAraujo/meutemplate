#!/usr/bin/env python3
"""O gabarito fica dentro do espaço para resposta e as duas versões têm o mesmo layout.

MEUTEMPLATE_TEST_URL=http://127.0.0.1:15200 python3 frontend/tests/gabarito-no-espaco.browser.py
"""
import os
from playwright.sync_api import sync_playwright

URL = os.environ.get('MEUTEMPLATE_TEST_URL', 'http://127.0.0.1:5200')
CHROMIUM = os.environ.get('CHROMIUM', '/usr/bin/chromium-browser')
GRUPO = 'exercicio-teste'


def bloco(i, tipo, dados):
    return {'id': i, 'tipo': tipo, 'coluna': 'texto', 'dados': {**dados, '_grupo': GRUPO, '_papel': 'enunciado'}}


BLOCOS = [
    bloco('p1', 'paragrafo', {'texto': 'Quantas porções cabem?'}),
    bloco('r1', 'espaco-resposta', {'rotulo': '', 'linhas': '3', 'estilo': 'caixa', 'resposta': '6 ÷ 2 = **3 porções**.'}),
    bloco('r2', 'espaco-resposta', {'rotulo': 'Cálculo', 'linhas': '2', 'estilo': 'linhas', 'resposta': 'Segunda resposta.'}),
    bloco('r3', 'espaco-resposta', {'rotulo': '', 'linhas': '2', 'estilo': 'quadriculado', 'resposta': 'Terceira resposta.'}),
    bloco('p2', 'paragrafo', {'texto': 'Texto depois dos espaços.'}),
]

CARREGAR = """async ([blocos, grupo]) => {
    const m = await window.__testeSvelte.obterMotor();
    const d = m.documento();
    d.blocks = blocos;
    d.estilo = { id: 'artbook', versao: 1 };
    d.metadadosAcademicos = { material: { grupos: { [grupo]: { tipo: 'proposto', titulo: '' } } } };
    m.sincronizarPerfilNaTela();
    m.renderizar();
}"""
GEOMETRIA = """() => {
    const caixa = [...document.querySelectorAll('.espaco-resposta')].map(e => {
        const r = e.getBoundingClientRect(), z = e.offsetHeight ? r.height / e.offsetHeight : 1;
        const pauta = e.querySelector('.pauta-svg')?.getBoundingClientRect();
        return { h: e.offsetHeight, pauta: pauta ? Math.round(pauta.height / z) : 0, topo: Math.round(r.top / z) };
    });
    return { caixa, depois: Math.round(document.querySelector('[data-id="p2"]').getBoundingClientRect().top), folhas: document.querySelectorAll('#paginas > .papel').length };
}"""
GABARITOS = "document.querySelectorAll('.espaco-resposta .gabarito').length"


def versao(page, nome):
    page.locator(f'[data-ribbon-target="#material-{nome}"]').first.evaluate('(b) => b.click()')
    page.wait_for_timeout(500)


def dado(page, id_bloco):
    return page.evaluate("""async (i) => (await window.__testeSvelte.obterMotor()).documento().blocks.find(b => b.id === i).dados.resposta""", id_bloco)


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=CHROMIUM, args=['--no-sandbox'])
    page = browser.new_page(viewport={'width': 1440, 'height': 1000})
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(URL)
    page.wait_for_selector('#ribbon-editor')
    page.wait_for_selector('#paginas .papel')
    page.evaluate(CARREGAR, [BLOCOS, GRUPO])
    # O botão real sincroniza o estado do app e redesenha; repetir a versão atual não faz nada.
    versao(page, 'aluno')
    versao(page, 'professor')
    page.wait_for_selector('.espaco-resposta .gabarito')
    page.wait_for_timeout(400)

    # Mesma altura e mesma posição nas duas versões; o texto só existe na do professor.
    versao(page, 'professor')
    assert page.evaluate(GABARITOS) == 3
    professor = page.evaluate(GEOMETRIA)
    assert '3' in page.locator('.espaco-resposta .gabarito b').first.inner_text()
    versao(page, 'aluno')
    assert page.evaluate(GABARITOS) == 0
    assert 'Segunda resposta' not in page.locator('#paginas').inner_text()
    assert page.locator('.espaco-resposta [contenteditable]').count() == page.locator('.espaco-resposta .rotulo').count(), 'versão do aluno com campo no miolo'
    aluno = page.evaluate(GEOMETRIA)
    assert professor == aluno, (professor, aluno)
    print('OK: mesmo layout nas duas versões, e o texto só na do professor')

    # Na versão do aluno, manter as resoluções também mantém o gabarito.
    page.locator('[data-ribbon-target="#material-aluno-resolucao"]').first.evaluate('(b) => b.click()')
    page.wait_for_timeout(400)
    assert page.evaluate(GABARITOS) == 3
    page.locator('[data-ribbon-target="#material-aluno-resolucao"]').first.evaluate('(b) => b.click()')
    page.wait_for_timeout(400)
    assert page.evaluate(GABARITOS) == 0
    print('OK: o gabarito obedece a "Ocultar resoluções"')

    # Editar na própria folha mantém as marcações do que não foi tocado.
    versao(page, 'professor')
    campo = page.locator('.gabarito[data-id="r2"]')
    campo.click()
    page.keyboard.press('Control+End')
    page.keyboard.type(' Mais texto')
    page.locator('[data-id="p1"]').first.click()
    page.wait_for_function("""async () => (await window.__testeSvelte.obterMotor()).documento().blocks.find(b => b.id === 'r2').dados.resposta.includes('Mais texto')""")
    assert dado(page, 'r2') == 'Segunda resposta. Mais texto', dado(page, 'r2')
    assert dado(page, 'r1') == '6 ÷ 2 = **3 porções**.', dado(page, 'r1')
    print('OK: edição na folha grava no campo')

    # Maior que o espaço: a caixa cresce, a pauta não estica e nada fica por cima do bloco seguinte.
    antes = page.evaluate(GEOMETRIA)
    longo = '\n\n'.join(f'Linha longa de gabarito número {i}.' for i in range(1, 16))
    page.evaluate("""async ([texto]) => {
        const m = await window.__testeSvelte.obterMotor();
        m.documento().blocks.find(b => b.id === 'r2').dados.resposta = texto;
    }""", [longo])
    versao(page, 'aluno')
    versao(page, 'professor')
    page.wait_for_timeout(500)
    depois = page.evaluate(GEOMETRIA)
    assert depois['caixa'][1]['h'] > antes['caixa'][1]['h'], (antes, depois)
    assert depois['caixa'][1]['pauta'] == antes['caixa'][1]['pauta'], (antes, depois)
    cresceu = depois['caixa'][1]['h'] - antes['caixa'][1]['h']
    assert depois['caixa'][2]['topo'] - antes['caixa'][2]['topo'] >= cresceu - 4 or depois['folhas'] > antes['folhas'], (antes, depois)
    print('OK: gabarito longo faz a caixa crescer, sem esticar a pauta nem invadir o bloco seguinte')

    assert not errors, errors
    browser.close()
