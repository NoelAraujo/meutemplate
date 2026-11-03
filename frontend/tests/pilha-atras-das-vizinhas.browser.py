#!/usr/bin/env python3
"""O leque da pilha passa por trás das folhas vizinhas, e não por cima delas.

MEUTEMPLATE_TEST_URL=http://127.0.0.1:15200 python3 frontend/tests/pilha-atras-das-vizinhas.browser.py
"""
import os
import sys
from playwright.sync_api import sync_playwright

URL = os.environ.get('MEUTEMPLATE_TEST_URL', 'http://127.0.0.1:5200')
CHROMIUM = os.environ.get('CHROMIUM', '/usr/bin/chromium-browser')
FOTO = sys.argv[1] if len(sys.argv) > 1 else None


def comando(page, alvo):
    page.locator(f'[data-ribbon-target="{alvo}"]').first.evaluate('(b) => b.click()')


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=CHROMIUM, args=['--no-sandbox'])
    page = browser.new_page(viewport={'width': 1640, 'height': 1110}, reduced_motion='reduce')
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('dialog', lambda d: d.accept())
    page.goto(URL)
    page.wait_for_selector('#ribbon-editor')
    page.wait_for_selector('#paginas .papel')
    comando(page, '#exemplo')
    page.wait_for_function("document.querySelector('.capitulo-referencias') !== null", timeout=30000)
    if page.locator('[data-ribbon-target="#revista"]').get_attribute('aria-pressed') != 'true':
        comando(page, '#revista')
    if page.locator('[data-ribbon-target="#empilhar-pos-textuais"]').get_attribute('aria-pressed') != 'true':
        comando(page, '#empilhar-pos-textuais')
    page.wait_for_selector('.papel[data-pilha-quantidade] .postextuais-leque')
    page.wait_for_timeout(400)

    ordem = page.evaluate("""() => {
        const folhas = [...document.querySelectorAll('#paginas > .papel:not(.postextual-empilhada-oculta, .pretextual-empilhada-oculta)')];
        const i = folhas.findIndex(f => f.querySelector('.postextuais-leque'));
        const z = f => { const s = getComputedStyle(f); return [s.position, Number(s.zIndex)]; };
        return { pilha: z(folhas[i]), anteriores: folhas.slice(Math.max(0, i - 2), i).map(z) };
    }""")
    assert ordem['anteriores'], ordem
    assert ordem['pilha'][0] != 'static', ordem
    for posicao, indice in ordem['anteriores']:
        assert posicao != 'static' and indice > ordem['pilha'][1], ordem

    # O conteúdo da própria capa continua acima do leque, e a impressão segue sem leque.
    capa = page.evaluate("""() => {
        const f = document.querySelector('.papel[data-pilha-quantidade] .postextuais-leque').parentElement;
        return [Number(getComputedStyle(f.querySelector('.postextuais-leque')).zIndex), Number(getComputedStyle(f, '::before').zIndex), Number(getComputedStyle(f.querySelector('.mancha')).zIndex)];
    }""")
    assert capa[0] < capa[1] < capa[2], capa
    page.emulate_media(media='print')
    assert page.locator('.postextuais-leque').first.evaluate('(e) => getComputedStyle(e).display') == 'none'
    page.emulate_media(media='screen')

    if FOTO:
        page.locator('.papel[data-pilha-quantidade] .postextuais-leque').first.evaluate("(e) => e.parentElement.scrollIntoView({block:'center'})")
        page.wait_for_timeout(300)
        page.screenshot(path=FOTO)
    assert not errors, errors
    print('OK: leque atrás das folhas vizinhas, capa acima do leque, nada na impressão:', ordem)
    browser.close()
