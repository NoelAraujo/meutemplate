#!/usr/bin/env python3
"""Atrasa o motor para detectar exibição inicial do layout/tema antigos.
MEUTEMPLATE_TEST_URL=http://127.0.0.1:15200 python3 frontend/tests/editor-primeiro-frame.browser.py
O cenário de atraso requer Vite dev; o resto da suíte cobre o build.
"""
import os
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/chromium-browser'), args=['--no-sandbox'])
    page = browser.new_page(viewport={'width': 1440, 'height': 1000})
    page.add_init_script('''localStorage.setItem('meutemplate-aparencia-editor-v1', JSON.stringify({version:1,colors:{title:'#123456',canvas:'#193b4f'},cardRadius:3,pageRadius:0,temaTemplate:'meutemplate',perfilTemplate:'artbook'}));''')
    def atrasar_motor(route):
        response = route.fetch()
        route.fulfill(response=response, body='await new Promise(r=>setTimeout(r,1500));\n' + response.text())
    page.route('**/src/app.ts', atrasar_motor)
    page.goto(os.environ.get('MEUTEMPLATE_TEST_URL', 'http://127.0.0.1:15200'), wait_until='commit')
    page.wait_for_selector('#ribbon-carregando')
    assert page.evaluate('document.documentElement.dataset.bancada') == 'sim'
    assert page.locator('.barra').evaluate('(e)=>getComputedStyle(e).backgroundColor') == 'rgb(18, 52, 86)'
    assert page.locator('.barra-menu-trigger').first.is_hidden()
    assert page.locator('#ribbon-editor').count() == 0
    altura_inicial = page.locator('#ribbon-carregando').bounding_box()['height']
    page.wait_for_selector('#ribbon-editor')
    assert not page.locator('#ribbon-carregando').count()
    assert page.locator('.barra').evaluate('(e)=>getComputedStyle(e).backgroundColor') == 'rgb(18, 52, 86)'
    altura_final = page.locator('#ribbon-editor').bounding_box()['height']
    assert abs(altura_final-altura_inicial) < 5, (altura_inicial, altura_final)
    print('OK: tema/layout novos antes do motor, sem menus antigos nem salto do ribbon:', altura_inicial, altura_final)
    browser.close()
