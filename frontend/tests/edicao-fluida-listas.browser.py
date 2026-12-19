#!/usr/bin/env python3
"""Regressões rápidas de atalhos de edição fluida em listas.

Usa uma instância local do editor: MEUTEMPLATE_TEST_URL=http://127.0.0.1:15200
python3 frontend/tests/edicao-fluida-listas.browser.py
"""
import os
from playwright.sync_api import sync_playwright

URL = os.environ.get('MEUTEMPLATE_TEST_URL', 'http://127.0.0.1:15200')

with sync_playwright() as pw:
    browser = pw.chromium.launch(
        executable_path=os.environ.get('CHROME', '/usr/bin/chromium-browser'),
        args=['--no-sandbox'],
    )
    def iniciar(atalho):
        page = browser.new_page()
        page.set_default_timeout(4000)
        page.goto(URL)
        page.locator('#vazio').click()
        page.keyboard.type(atalho)
        return page

    for atalho, tag in [('- ', 'ul'), ('1. ', 'ol')]:
        for tecla in ['Enter', 'Backspace', 'Shift+Tab']:
            page = iniciar(atalho)
            teclado = page.keyboard
            teclado.type('um')
            teclado.press('Enter')
            teclado.type('dois')
            teclado.press('Enter')
            teclado.press(tecla)
            teclado.type('fora')
            assert page.locator(f'#paginas {tag}.lista li').all_text_contents() == ['um', 'dois'], tecla
            assert page.locator('#paginas .par').inner_text().strip(chr(8203)) == 'fora'
            page.wait_for_function("""() => {
                const b = JSON.parse(localStorage.getItem('artbook-doc-v2'))?.blocks;
                return b?.length === 2 && b[0].dados.itens === 'um\\ndois' && b[1].dados.texto === 'fora';
            }""")
            page.close()
            print(atalho, tecla, 'OK')

    for tecla in ['Enter', 'Backspace', 'Shift+Tab']:
        page = iniciar('- ')
        teclado = page.keyboard
        teclado.type('pai')
        teclado.press('Enter')
        teclado.press('Tab')
        assert page.locator('#paginas li[data-nivel="1"]').count() == 1
        teclado.press(tecla)
        assert page.locator('#paginas li[data-nivel="1"]').count() == 0
        assert page.locator('#paginas .lista li').count() == 2
        teclado.press('Enter')
        assert page.locator('#paginas .par:focus').count() == 1
        page.close()
        print('subitem', tecla, 'OK')
    page = iniciar('- ')
    teclado = page.keyboard
    teclado.type('primeiro')
    teclado.press('Enter')
    teclado.type('segundo')
    teclado.press('Shift+Tab')
    teclado.type('!')
    assert page.locator('#paginas .par').inner_text().strip(chr(8203)) == 'segundo!'
    assert page.locator('#paginas .lista li').all_text_contents() == ['primeiro']
    page.close()

    for atalho, teclas in [('# ', ['Enter']), ('> ', ['Enter']),
                           ('```', ['Enter', 'Enter']), ('- ', ['Control+Enter'])]:
        page = iniciar(atalho)
        page.keyboard.type('dentro')
        for tecla in teclas:
            page.keyboard.press(tecla)
        assert page.locator('#paginas .par:focus').count() == 1, atalho
        page.keyboard.type('fora')
        assert 'dentro' in page.locator('#paginas').inner_text(), atalho
        assert page.locator('#paginas .par').inner_text().strip(chr(8203)) == 'fora'
        page.close()
        print(atalho, teclas, 'OK')
    browser.close()
