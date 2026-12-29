#!/usr/bin/env python3
"""Tamanho de um trecho pelo ribbon: selecionar, abrir a lista, escolher.

MEUTEMPLATE_TEST_URL=http://127.0.0.1:15200 python3 frontend/tests/tamanho-trecho.browser.py
MEUTEMPLATE_FOTOS=/pasta grava retratos da tela.
"""
import json
import os
from playwright.sync_api import sync_playwright

URL = os.environ.get('MEUTEMPLATE_TEST_URL', 'http://127.0.0.1:15200')
FOTOS = os.environ.get('MEUTEMPLATE_FOTOS')
TEXTO = 'Primeira palavra **muito importante** do livro, e mais texto para completar a linha inteira do parágrafo.'
SELECIONAR = """(alvo) => {
    const campo = document.querySelector('#paginas [data-id="p"][data-campo="texto"]');
    campo.focus();
    const nos = document.createTreeWalker(campo, NodeFilter.SHOW_TEXT), partes = [];
    let texto = '';
    for (let n = nos.nextNode(); n; n = nos.nextNode()) { partes.push([n, texto.length]); texto += n.data; }
    const ini = texto.indexOf(alvo), fim = ini + alvo.length;
    if (ini < 0) throw new Error('trecho ausente: ' + texto);
    const em = (pos, borda) => { const [n, base] = partes.findLast(([, b]) => borda ? b < pos : b <= pos); return [n, pos - base]; };
    getSelection().setBaseAndExtent(...em(ini), ...em(fim, true));
}"""


def documento(perfil):
    return {'estilo': {'id': perfil, 'versao': 1}, 'literal': False, 'nocite': False, 'metadadosAcademicos': {}, 'blocks': [
        {'id': 'cap', 'tipo': 'capitulo', 'coluna': 'texto', 'dados': {'titulo': 'Um \\tamanho{30}{começo} novo'}},
        {'id': 'p', 'tipo': 'paragrafo', 'coluna': 'texto', 'dados': {'texto': TEXTO}},
        {'id': 'q', 'tipo': 'paragrafo', 'coluna': 'texto', 'dados': {'texto': 'Parágrafo seguinte.'}},
    ]}


with sync_playwright() as p:
    navegador = p.chromium.launch(executable_path=os.environ.get('CHROMIUM', '/usr/bin/chromium-browser'), args=['--no-sandbox'])
    for perfil in ('rose-editorial-a4', 'rose-editorial-14x21', 'artbook', 'tg-ita'):
        contexto = navegador.new_context(viewport={'width': 1440, 'height': 900}, reduced_motion='reduce')
        page = contexto.new_page()
        page.set_default_timeout(8000)
        erros = []
        page.on('pageerror', lambda e: erros.append(str(e)))
        page.goto(URL)
        page.wait_for_function('window.__artbook')
        page.wait_for_timeout(1200)  # o salvamento pendente sobrescreveria o documento do teste
        page.evaluate("doc => localStorage.setItem('artbook-doc-v2', JSON.stringify(doc))", documento(perfil))
        page.reload()
        page.wait_for_selector('#paginas [data-id="p"]')
        page.wait_for_timeout(800)
        # O cabeçalho das páginas repete o título: a marcação não pode aparecer nele.
        assert 'tamanho{' not in page.locator('#paginas').inner_text()
        botao = page.locator('[data-ribbon-tipografia="tamanho"]').first

        def gravado():
            page.wait_for_timeout(1300)
            doc = page.evaluate("JSON.parse(localStorage.getItem('artbook-doc-v2'))")
            # O editor regrava o negrito palavra por palavra; aqui só interessa o tamanho.
            return next(b['dados']['texto'] for b in doc['blocks'] if b['id'] == 'p').replace('** **', ' ')

        def escolher(nome):
            botao.click()
            page.locator('.menu-tipografia').get_by_text(nome, exact=True).click()
            page.wait_for_timeout(400)

        assert botao.is_disabled(), 'sem seleção não há o que mudar'
        page.evaluate(SELECIONAR, 'palavra')
        page.wait_for_timeout(300)
        if perfil == 'tg-ita':
            assert botao.is_disabled(), 'o modelo normativo fixa o tamanho'
            contexto.close()
            continue
        altura = "document.querySelector('#paginas [data-id=\"p\"]').offsetHeight"
        antes = page.evaluate(altura)
        escolher('24 pt')
        assert gravado() == TEXTO.replace('palavra', '\\tamanho{24}{palavra}'), gravado()
        assert '24 pt' in botao.inner_text(), botao.inner_text()
        assert page.evaluate(altura) > antes, 'a linha cresce com a palavra'
        # A seleção continua de pé: trocar outra vez não pede outro clique no texto.
        escolher('36 pt')
        assert gravado() == TEXTO.replace('palavra', '\\tamanho{36}{palavra}'), gravado()
        if FOTOS:
            botao.click()
            page.screenshot(path=f'{FOTOS}/trecho-{perfil}.png')
            page.keyboard.press('Escape')
        escolher('Tamanho do modelo')
        assert gravado() == TEXTO, gravado()

        # Atravessa o negrito, e depois só um pedaço volta ao tamanho do modelo.
        page.evaluate(SELECIONAR, 'palavra muito importante do')
        page.wait_for_timeout(200)
        escolher('18 pt')
        page.wait_for_timeout(900)
        page.evaluate(SELECIONAR, 'importante')
        page.wait_for_timeout(200)
        escolher('Tamanho do modelo')
        texto = gravado()
        print(perfil, json.dumps(texto, ensure_ascii=False))
        medidas = page.evaluate("""() => {
            const campo = document.querySelector('#paginas [data-id="p"][data-campo="texto"]'), nos = document.createTreeWalker(campo, NodeFilter.SHOW_TEXT), saida = {};
            for (let n = nos.nextNode(); n; n = nos.nextNode()) for (const palavra of n.data.trim().split(/\\s+/)) {
                const c = getComputedStyle(n.parentElement); saida[palavra] ??= [Math.round(parseFloat(c.fontSize) * 7.5) / 10, Number(c.fontWeight) >= 600];
            }
            return saida;
        }""")
        assert medidas['muito'] == [18, True] and medidas['palavra'] == [18, False] and medidas['do'] == [18, False], medidas
        assert medidas['importante'][0] < 13 and medidas['importante'][1], medidas
        # O parágrafo inteiro continua um trecho só, mesmo depois de digitar nele.
        page.locator('#paginas [data-id="q"]').click(click_count=3)
        page.wait_for_timeout(200)
        escolher('20 pt')
        page.wait_for_timeout(900)
        page.locator('#paginas [data-id="q"]').click()
        page.keyboard.press('End')
        page.keyboard.type(' Mais')
        page.wait_for_timeout(1300)
        doc = page.evaluate("JSON.parse(localStorage.getItem('artbook-doc-v2'))")
        inteiro = next(b['dados']['texto'] for b in doc['blocks'] if b['id'] == 'q')
        assert inteiro.count('tamanho{20}') == 1 and 'Parágrafo seguinte.' in inteiro, inteiro
        page.reload()
        page.wait_for_selector('#paginas [data-id="p"]')
        page.wait_for_timeout(800)
        assert gravado() == texto
        assert not erros, erros
        contexto.close()
    navegador.close()
print('ok: tamanho do trecho')
