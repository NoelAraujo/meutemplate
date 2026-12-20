#!/usr/bin/env python3
"""O menu lateral tem Estrutura, Inspetor e Cores; inserir é pelo ribbon, inclusive no celular.

MEUTEMPLATE_TEST_URL=http://127.0.0.1:15200 python3 frontend/tests/menu-lateral.browser.py
"""
import os
from playwright.sync_api import sync_playwright

URL = os.environ.get('MEUTEMPLATE_TEST_URL', 'http://127.0.0.1:5200')
CHROMIUM = os.environ.get('CHROMIUM', '/usr/bin/chromium-browser')
BLOCOS = 'async () => (await window.__testeSvelte.obterMotor()).documento().blocks.length'


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=CHROMIUM, args=['--no-sandbox'])

    page = browser.new_page(viewport={'width': 1440, 'height': 1000})
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(URL)
    page.wait_for_selector('#ribbon-editor')
    page.wait_for_selector('#paginas .papel')
    visiveis = page.evaluate("[...document.querySelectorAll('.trilho-abas-esq [data-tab]')].filter(b => b.offsetParent).map(b => b.dataset.tab)")
    assert visiveis == ['estrutura', 'inspetor', 'aparencia'], visiveis
    assert not page.locator('#paleta').is_visible()
    assert page.locator('[data-ribbon-target="painel:inserir"]').count() == 0, 'o ribbon não pode apontar para o painel removido'
    assert 'ribbon' in page.locator('#vazio').inner_text().lower()
    print('OK: menu lateral com Estrutura, Inspetor e Cores')

    # O trilho do painel recolhido só existe com o painel fechado, e reabre o painel.
    assert not page.locator('.painel-esq .trilho-esq').is_visible(), 'trilho à mostra com o painel aberto'
    assert 'Inserir' not in page.locator('.painel-esq .trilho-esq').inner_text()
    page.locator('.fechar-painel-bancada button').click()
    page.wait_for_function("document.documentElement.dataset.painelEsq === 'recolhido'")
    # A saída do painel é animada: o atributo muda na hora, a visibilidade no fim.
    page.wait_for_function("getComputedStyle(document.querySelector('.painel-esq')).visibility === 'hidden'")
    assert not page.locator('#aba-estrutura').is_visible()
    page.wait_for_timeout(200)
    if os.environ.get('FOTO_RECOLHIDO'):
        page.screenshot(path=os.environ['FOTO_RECOLHIDO'], clip={'x': 0, 'y': 190, 'width': 420, 'height': 400})
    page.locator('#tab-estrutura').click()
    page.wait_for_function("document.documentElement.dataset.painelEsq !== 'recolhido'")
    assert page.locator('#aba-estrutura').is_visible() and not page.locator('.painel-esq .trilho-esq').is_visible()
    print('OK: recolher e reabrir o painel')

    # O teclado não para no botão escondido, e os três painéis abrem.
    page.locator('#tab-estrutura').focus()
    page.keyboard.press('ArrowDown')
    assert page.evaluate('document.activeElement.id') == 'tab-inspetor'
    page.keyboard.press('ArrowUp')
    assert page.evaluate('document.activeElement.id') == 'tab-estrutura'
    page.keyboard.press('End')
    assert page.evaluate('document.activeElement.id') == 'tab-aparencia'
    print('OK: teclado percorre só os botões visíveis')

    # Quem tinha a aba Inserir salva abre em Estrutura, sem painel vazio.
    page.evaluate("localStorage.setItem('meutemplate-aba-editor-v1', 'inserir')")
    page.reload()
    page.wait_for_selector('#ribbon-editor')
    page.wait_for_selector('#paginas .papel')
    assert page.locator('#tab-estrutura').get_attribute('aria-selected') == 'true'
    assert page.locator('#aba-estrutura').is_visible() and not page.locator('#aba-inserir').is_visible()
    print('OK: preferência antiga cai em Estrutura')

    # Inserir pelo ribbon continua igual.
    antes = page.evaluate(BLOCOS)
    page.locator('[data-ribbon-target="inserir:paragrafo"]').first.evaluate('(b) => b.click()')
    page.wait_for_function('async (n) => (await window.__testeSvelte.obterMotor()).documento().blocks.length === n + 1', arg=antes)
    assert not errors, errors
    page.close()

    # No celular, a inserção também é pelo ribbon.
    page = browser.new_page(viewport={'width': 400, 'height': 800}, has_touch=True)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(URL)
    page.wait_for_selector('#ribbon-editor', state='attached')
    page.wait_for_selector('#paginas .papel')
    page.wait_for_timeout(500)
    assert page.locator('#ribbon-editor').is_visible()
    antes = page.evaluate(BLOCOS)
    page.locator('[data-ribbon-target="inserir:paragrafo"]').first.click()
    page.wait_for_function('async (n) => (await window.__testeSvelte.obterMotor()).documento().blocks.length === n + 1', arg=antes)
    print('OK: no celular, o ribbon insere')
    assert page.locator('#mobile-editor-insert').count() == 0, 'o + do celular foi removido'
    assert not errors, errors
    print('OK: celular sem o +')
    browser.close()
