#!/usr/bin/env python3
"""Ribbon recolhível e inserção real sem a paleta lateral no DOM.

MEUTEMPLATE_TEST_URL=http://127.0.0.1:15200 python3 frontend/tests/ribbon-independente.browser.py
Use backend com diretório de dados de teste isolado.
"""
import os
from playwright.sync_api import sync_playwright

URL = os.environ.get('MEUTEMPLATE_TEST_URL', 'http://127.0.0.1:15200')
CHROME = os.environ.get('CHROME', '/usr/bin/chromium-browser')


def blocos(page):
    return page.evaluate('async()=>(await window.__testeSvelte.obterMotor()).documento().blocks')


def inserir(page, nome):
    button = page.locator('.ribbon-grupo[data-categoria="Inserir"]').get_by_role('button', name=nome, exact=True)
    button.click()


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
    page = browser.new_page(viewport={'width': 1440, 'height': 1000}, reduced_motion='reduce')
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(URL)
    page.wait_for_selector('#ribbon-editor')
    tab = page.locator('.ribbon-categorias').get_by_role('button', name='Inserir', exact=True)
    tab.click()
    assert page.locator('.ribbon-faixa').is_visible()
    altura_aberta = page.locator('#ribbon-editor').bounding_box()['height']
    tab.click()
    assert page.locator('.ribbon-faixa').is_visible()
    tab.dblclick()
    assert not page.locator('.ribbon-faixa').is_visible()
    assert tab.get_attribute('aria-expanded') == 'false'
    assert page.locator('#ribbon-editor').bounding_box()['height'] < altura_aberta / 2
    tab.click()
    assert page.locator('.ribbon-faixa').is_visible()
    assert tab.get_attribute('aria-expanded') == 'true'
    tab.dblclick()
    tab.press('Home')
    assert page.locator('.ribbon-faixa').is_visible()
    assert page.locator('.ribbon-categorias button').first.get_attribute('aria-expanded') == 'true'
    print('OK: clique simples mantém aberto, duplo clique recolhe/reabre, teclado expande')

    # Exclui a interface antiga por completo. Não basta escondê-la e clicar nela por código.
    if page.evaluate('document.documentElement.dataset.painelEsq') != 'recolhido':
        page.locator('.fechar-painel-refinado button').click()
    page.evaluate('document.querySelector("#paleta").remove()')
    tab.click()
    antes = len(blocos(page))
    inserir(page, 'Parágrafo')
    page.wait_for_function('document.querySelector("#paginas [contenteditable=true]")!==null')
    assert len(blocos(page)) == antes + 1
    assert page.evaluate('document.documentElement.dataset.painelEsq') == 'recolhido'
    print('OK: parágrafo real inserido sem paleta e sem abrir painel')

    inserir(page, 'Tabela')
    form = page.locator('[data-form="tabela"]')
    form.wait_for(state='visible')
    form.get_by_role('button', name='Inserir', exact=True).click()
    page.wait_for_function('document.querySelector("#paginas table")!==null')
    assert any(b['tipo'] == 'tabela' for b in blocos(page))
    assert page.evaluate('document.documentElement.dataset.painelEsq') == 'recolhido'
    print('OK: formulário de tabela do motor original, ancorado no ribbon')

    inserir(page, 'Linha do tempo')
    page.locator('[data-form="figura-linha-do-tempo"]').wait_for(state='visible')
    page.locator('[data-fly="close"]').click()
    inserir(page, 'Figura')
    page.locator('.insert-flyout').wait_for(state='visible')
    page.locator('[data-fly="close"]').click()
    antes_modelo = len(blocos(page))
    inserir(page, 'Exercício proposto')
    novos = blocos(page)
    assert len(novos) >= antes_modelo + 3
    assert any(b['tipo'] == 'espaco-resposta' for b in novos)
    assert any(b.get('dados', {}).get('_grupo') for b in novos)
    print('OK: modelo de exercício real com grupo e espaço impresso')
    assert not page.locator('#paleta').count()
    assert page.evaluate('document.documentElement.dataset.painelEsq') == 'recolhido'
    print('OK: linha do tempo e figura sem dependência da barra esquerda')
    assert not errors, errors
    browser.close()
