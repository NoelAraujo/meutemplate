#!/usr/bin/env python3
"""Fonte e tamanhos da capa pelo inspetor, nos dois formatos do Livro Editorial.

MEUTEMPLATE_TEST_URL=http://127.0.0.1:15200 python3 frontend/tests/capa-tipografia.browser.py
MEUTEMPLATE_FOTOS=/pasta grava retratos da tela.
"""
import json
import os
from playwright.sync_api import sync_playwright

URL = os.environ.get('MEUTEMPLATE_TEST_URL', 'http://127.0.0.1:15200')
FOTOS = os.environ.get('MEUTEMPLATE_FOTOS')
PIXEL = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='
MEDIR = """() => Object.fromEntries(['etiqueta', 'titulo', 'subtitulo', 'descricao', 'data'].map((parte) => {
    const c = getComputedStyle(document.querySelector(`#paginas .capa-${parte}`));
    return [parte, { fonte: c.fontFamily.split(',')[0].replace(/["']/g, ''), pt: Math.round(parseFloat(c.fontSize) * 7.5) / 10 }];
}))"""


def documento(perfil, imagem):
    return {'estilo': {'id': perfil, 'versao': 1}, 'literal': False, 'nocite': False, 'metadadosAcademicos': {}, 'blocks': [
        {'id': 'capa', 'tipo': 'capa', 'coluna': 'texto', 'dados': {
            'etiqueta': 'SELO', 'titulo': 'Meu livro', 'subtitulo': 'Um subtítulo',
            'descricao': 'Autora Fulana', 'data': 'dezembro de 2026', **({'imagem': PIXEL} if imagem else {})}},
        {'id': 'cap', 'tipo': 'capitulo', 'coluna': 'texto', 'dados': {'titulo': 'Começo'}},
        {'id': 'p', 'tipo': 'paragrafo', 'coluna': 'texto', 'dados': {'texto': 'Corpo do livro.'}},
    ]}


with sync_playwright() as p:
    navegador = p.chromium.launch(executable_path=os.environ.get('CHROMIUM', '/usr/bin/chromium-browser'), args=['--no-sandbox'])
    for perfil, titulo_pt, imagem in (('rose-editorial-a4', 44, False), ('rose-editorial-14x21', 33, True)):
        contexto = navegador.new_context(viewport={'width': 1440, 'height': 900}, reduced_motion='reduce')
        page = contexto.new_page()
        page.set_default_timeout(15000)
        erros = []
        page.on('pageerror', lambda e: erros.append(str(e)))
        page.goto(URL)
        page.wait_for_function('window.__artbook')
        page.wait_for_timeout(1200)  # o salvamento pendente sobrescreveria o documento do teste
        page.evaluate("doc => localStorage.setItem('artbook-doc-v2', JSON.stringify(doc))", documento(perfil, imagem))
        page.reload()
        page.wait_for_selector('#paginas .capa-titulo')
        page.wait_for_timeout(800)
        antes = page.evaluate(MEDIR)
        assert antes['titulo'] == {'fonte': 'Livro Editorial Sans', 'pt': titulo_pt}, (perfil, antes)

        # Com o cursor na capa, o ribbon abre as listas; escolher de novo funciona sem outro clique na folha.
        tamanho = page.locator('[data-ribbon-tipografia="tamanho"]').first
        page.locator('#paginas .capa-titulo').click()
        page.wait_for_timeout(300)
        assert f'{titulo_pt} pt' in tamanho.inner_text(), tamanho.inner_text()
        for pt in (24, 60):
            tamanho.click()
            page.locator('.menu-tipografia').get_by_text(f'{pt} pt', exact=True).click()
            page.wait_for_timeout(500)
            assert page.evaluate(MEDIR)['titulo']['pt'] == pt
            assert f'{pt} pt' in tamanho.inner_text()
        page.locator('[data-ribbon-tipografia="fonte"]').first.click()
        page.locator('.menu-tipografia').get_by_text('Latin Modern Roman').click()
        page.wait_for_timeout(500)
        assert page.evaluate(MEDIR)['data']['fonte'] == 'MT Roman'

        # Os mesmos valores no Inspetor.
        page.locator('[data-ribbon-target="painel:inspetor"]').first.click()
        fonte = page.locator('select[data-key="fonte"]')
        fonte.wait_for()
        assert fonte.input_value() == 'roman'
        for campo, valor in (('tituloTamanho', '150'), ('subtituloTamanho', '120'), ('textosTamanho', '200')):
            numero = page.locator(f'input[type=number][data-key="{campo}"]')
            numero.fill(valor)
            numero.press('Tab')
        page.wait_for_timeout(1200)
        depois = page.evaluate(MEDIR)
        if FOTOS:
            page.screenshot(path=f'{FOTOS}/capa-{perfil}.png')
        assert {v['fonte'] for v in depois.values()} == {'MT Roman'}, depois
        for parte, vezes in (('titulo', 1.5), ('subtitulo', 1.2), ('etiqueta', 2), ('descricao', 2), ('data', 2)):
            assert abs(depois[parte]['pt'] - antes[parte]['pt'] * vezes) <= .2, (parte, antes[parte], depois[parte])
        # O resto do livro continua com a fonte do modelo.
        assert 'MT Roman' not in page.evaluate("getComputedStyle(document.querySelector('#paginas .par')).fontFamily")
        assert page.evaluate("document.querySelectorAll('#paginas .papel-capa-editorial').length") == 1

        # Recarregar conserva a escolha; voltar ao modelo limpa a folha.
        page.reload()
        page.wait_for_selector('#paginas .capa-titulo')
        page.wait_for_timeout(800)
        assert page.evaluate(MEDIR) == depois
        page.locator('#paginas .capa-titulo').click()
        page.wait_for_timeout(300)
        page.locator('[data-ribbon-target="painel:inspetor"]').first.click()
        page.locator('select[data-key="fonte"]').select_option('')
        for campo in ('tituloTamanho', 'subtituloTamanho', 'textosTamanho'):
            numero = page.locator(f'input[type=number][data-key="{campo}"]')
            numero.fill('100')
            numero.press('Tab')
        page.wait_for_timeout(1200)
        assert page.evaluate(MEDIR) == antes
        assert not erros, erros
        print(perfil, json.dumps(depois, ensure_ascii=False))
        contexto.close()
    navegador.close()
print('ok: tipografia da capa')
