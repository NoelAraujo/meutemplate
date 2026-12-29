#!/usr/bin/env python3
"""Digitar num parágrafo que se parte entre folhas: o cursor segue o texto.

Regressão: o cursor ficava preso no fim da primeira parte, e o que se digitasse
depois entrava no meio da frase.

MEUTEMPLATE_TEST_URL=http://127.0.0.1:15200 python3 frontend/tests/cursor-entre-folhas.browser.py
"""
import os
from playwright.sync_api import sync_playwright

URL = os.environ.get('MEUTEMPLATE_TEST_URL', 'http://127.0.0.1:15200')
PARTES = "[...document.querySelectorAll('#paginas p[data-campo=\"texto\"]')].map(e => e.textContent.replace(/\\u200b/g, ''))"
CURSOR = """() => {
    const s = getSelection(), n = s.anchorNode, folhas = [...document.querySelectorAll('#paginas > .papel')];
    const r = s.getRangeAt(0).cloneRange(); r.selectNodeContents((n.nodeType === 1 ? n : n.parentElement).closest('[data-campo]'));
    r.setEnd(n, s.anchorOffset);
    const c = s.getRangeAt(0).getBoundingClientRect(), a = document.querySelector('.area').getBoundingClientRect();
    return { folha: folhas.findIndex(f => f.contains(n)), antes: r.toString().replace(/\\u200b/g, '').slice(-9),
             aVista: c.bottom > a.top && c.top < a.bottom };
}"""

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get('CHROMIUM', '/usr/bin/chromium-browser'), args=['--no-sandbox'])
    for modo in ('todas as folhas', 'uma folha por vez'):
        page = browser.new_context(viewport={'width': 1440, 'height': 900}, reduced_motion='reduce').new_page()
        page.set_default_timeout(10000)
        erros = []
        page.on('pageerror', lambda e: erros.append(str(e)))
        page.goto(URL)
        page.wait_for_selector('#ribbon-editor')
        for alvo in ('inserir:capitulo', 'inserir:paragrafo') + (('#folha-unica',) if modo.startswith('uma') else ()):
            page.locator(f'[data-ribbon-target="{alvo}"]').first.evaluate('(b) => b.click()')
        page.wait_for_timeout(400)
        page.locator('#paginas p[data-campo="texto"]').last.click()
        page.keyboard.press('Control+End')
        for _ in range(12):
            page.keyboard.insert_text(' Texto corrido para encher a folha e passar para a seguinte.' * 12)
            page.wait_for_timeout(700)
            if len(page.evaluate(PARTES)) > 1:
                break
        assert len(page.evaluate(PARTES)) == 2

        # Em pedaços, com repaginação no meio: cada pedaço continua o anterior.
        for pedaco in (' ALFA', ' BETA', ' GAMA'):
            page.keyboard.type(pedaco)
            page.wait_for_timeout(700)
        partes = page.evaluate(PARTES)
        assert partes[-1].endswith(' ALFA BETA GAMA'), (modo, partes[-1][-60:])
        c = page.evaluate(CURSOR)
        assert c['folha'] == 1 and c['antes'] == 'BETA GAMA' and c['aVista'], (modo, c)

        # No meio da primeira parte: o corte anda, o cursor não.
        if modo.startswith('uma'):
            page.locator('.nav-paginas [data-nav="ant"]').click()
        page.locator('#paginas p[data-campo="texto"]').first.click(position={'x': 200, 'y': 60})
        page.keyboard.type('UM')
        page.wait_for_timeout(700)
        page.keyboard.type('DOIS')
        page.wait_for_timeout(700)
        assert 'UMDOIS' in page.evaluate(PARTES)[0], modo
        c = page.evaluate(CURSOR)
        assert c['folha'] == 0 and c['antes'].endswith('UMDOIS'), (modo, c)
        assert ' '.join(page.evaluate(PARTES)).count('passar para a seguinte') >= 12
        assert not erros, erros
        print(f'OK: {modo}: o cursor segue o texto pela quebra de folha')
    browser.close()
