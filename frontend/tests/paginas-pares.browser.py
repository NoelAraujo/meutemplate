#!/usr/bin/env python3
"""Regressão: preferência lado a lado controla o layout e persiste no F5."""
import os
from playwright.sync_api import sync_playwright

URL = os.environ.get('MEUTEMPLATE_TEST_URL', 'http://127.0.0.1:15200')
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/chromium-browser'), args=['--no-sandbox'])
    page = browser.new_page(viewport={'width': 1440, 'height': 1000}, reduced_motion='reduce')
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(URL)
    page.wait_for_selector('#ribbon-editor')
    for _ in range(4):
        page.locator('[data-ribbon-target="inserir:capitulo"]').evaluate('(b)=>b.click()')
    page.wait_for_function('document.querySelectorAll(".papel").length>=4')
    def geometria():
        return page.locator('.papel').evaluate_all('(es)=>es.slice(0,2).map(e=>({x:e.getBoundingClientRect().x,y:e.getBoundingClientRect().y,w:e.offsetWidth,h:e.offsetHeight}))')
    def alternar():
        page.locator('[data-ribbon-target="#revista"]').evaluate('(b)=>b.click()')
    a = geometria()
    assert abs(a[0]['y'] - a[1]['y']) < 2
    alternar()
    page.wait_for_function('document.documentElement.dataset.paginasPares==="nao"')
    b = geometria()
    assert b[1]['y'] > b[0]['y'] + 20
    assert abs(b[0]['x'] - b[1]['x']) < 2
    assert a[0]['w'] == b[0]['w'] and a[0]['h'] == b[0]['h']
    assert page.locator('[data-ribbon-target="#revista"]').get_attribute('aria-pressed') == 'false'
    page.set_viewport_size({'width': 640, 'height': 900})
    page.set_viewport_size({'width': 1440, 'height': 1000})
    assert page.evaluate('document.documentElement.dataset.paginasPares') == 'nao'
    page.reload()
    page.wait_for_selector('#ribbon-editor')
    assert page.evaluate('document.documentElement.dataset.paginasPares') == 'nao'
    alternar()
    page.wait_for_function('document.documentElement.dataset.paginasPares==="sim"')
    assert page.evaluate('document.documentElement.dataset.revista') == 'nao'
    assert page.locator('[data-ribbon-target="#revista"]').get_attribute('aria-pressed') == 'true'
    page.reload()
    page.wait_for_selector('#ribbon-editor')
    assert page.evaluate('document.documentElement.dataset.paginasPares') == 'sim'
    assert not errors, errors
    print('OK: ligado/desligado muda geometria; resize/F5 preservam escolha; medidas e colunas do documento intactas.')
    browser.close()
