#!/usr/bin/env python3
"""Editar o código da capa no painel Código LaTeX muda só o campo editado.

MEUTEMPLATE_TEST_URL=http://127.0.0.1:15200 python3 frontend/tests/capa-codigo-latex.browser.py
"""
import os
from playwright.sync_api import sync_playwright

URL = os.environ.get('MEUTEMPLATE_TEST_URL', 'http://127.0.0.1:15200')
PIXEL = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='
CAPA = {'etiqueta': 'SELO', 'titulo': 'Meu livro', 'subtitulo': 'Subtitulo', 'descricao': 'Fulana',
        'data': 'maio de 2026', 'imagem': PIXEL}
DOCUMENTO = {'estilo': {'id': 'rose-editorial-a4', 'versao': 1}, 'literal': False, 'nocite': False,
             'metadadosAcademicos': {}, 'blocks': [
                 {'id': 'k', 'tipo': 'capa', 'coluna': 'texto', 'dados': CAPA},
                 {'id': 'c', 'tipo': 'capitulo', 'coluna': 'texto', 'dados': {'titulo': 'Começo'}},
                 {'id': 'p', 'tipo': 'paragrafo', 'coluna': 'texto', 'dados': {'texto': 'Corpo.'}}]}

with sync_playwright() as p:
    navegador = p.chromium.launch(executable_path=os.environ.get('CHROMIUM', '/usr/bin/chromium-browser'), args=['--no-sandbox'])
    page = navegador.new_page(viewport={'width': 1440, 'height': 900}, reduced_motion='reduce')
    page.set_default_timeout(10000)
    page.goto(URL)
    page.wait_for_function('window.__artbook')
    page.wait_for_timeout(1200)  # o salvamento pendente sobrescreveria o documento do teste
    page.evaluate("doc => localStorage.setItem('artbook-doc-v2', JSON.stringify(doc))", DOCUMENTO)
    page.reload()
    page.wait_for_selector('#paginas .capa-subtitulo')
    page.wait_for_function("() => !document.querySelector('#modo-latex').disabled")
    page.evaluate("document.querySelector('#modo-latex').click()")
    page.wait_for_selector('.painel-latex-editor .cm-editor')
    page.wait_for_timeout(800)
    linha = page.locator('.painel-latex-editor .cm-line', has_text='Subtitulo').first
    linha.scroll_into_view_if_needed()
    linha.click()
    page.keyboard.press('End')
    for _ in range(len('\\par}')):
        page.keyboard.press('ArrowLeft')
    page.keyboard.type(' novo', delay=40)
    page.wait_for_timeout(2500)
    blocos = page.evaluate("JSON.parse(localStorage.getItem('artbook-doc-v2')).blocks.map(({id, tipo, dados}) => ({id, tipo, dados}))")
    assert [b['tipo'] for b in blocos] == ['capa', 'capitulo', 'paragrafo'], [(b['tipo'], str(b['dados'])[:90]) for b in blocos]
    assert blocos[0]['dados'] == {**CAPA, 'subtitulo': 'Subtitulo novo'}, blocos[0]
    assert page.locator('#paginas .capa-imagem').count() == 1
    navegador.close()
print('ok: capa editada pelo código')
