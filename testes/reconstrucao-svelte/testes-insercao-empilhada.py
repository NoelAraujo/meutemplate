"""Regressão do código após o bloco 8 com pré-textuais empilhados.
Requer Vite em SVELTE_URL (:5200); não altera projetos do backend.
"""
import os
import shutil
from playwright.sync_api import sync_playwright

URL = os.environ.get('SVELTE_URL', 'http://127.0.0.1:5200')
with sync_playwright() as p:
    executable = next((shutil.which(n) for n in ['google-chrome', 'chromium', 'chromium-browser'] if shutil.which(n)), None)
    browser = p.chromium.launch(executable_path=executable, args=['--no-sandbox'])
    for empilhar in [False, True]:
        for origem in ['inline', 'paleta']:
            context = browser.new_context(viewport={'width': 1440, 'height': 900})
            preferencia = 'sim' if empilhar else 'nao'
            context.add_init_script(f"localStorage.setItem('artbook-pretextuais-empilhados-v1', '{preferencia}')")
            page = context.new_page()
            errors = []
            page.on('pageerror', lambda error: errors.append(str(error)))
            page.goto(URL, wait_until='networkidle')
            page.locator('[data-ribbon-target="#exemplo"]').first.evaluate('(b) => b.click()')
            page.wait_for_function('document.querySelectorAll("#paginas .papel").length > 20')
            page.wait_for_timeout(150)
            assert bool(page.locator('.pretextual-empilhada-oculta').count()) == empilhar
            alvo = page.locator('#paginas [data-id="radar-9"][data-nome]').first
            if origem == 'paleta':
                alvo.click()
                page.locator('#tab-inserir').evaluate('(b) => b.click()')
            box = alvo.bounding_box()
            area = page.locator('.area')
            area.evaluate('(a, delta) => a.scrollTop += delta', box['y'] + box['height'] - 550)
            page.wait_for_timeout(200)
            box = alvo.bounding_box()
            antes = page.evaluate("JSON.parse(localStorage.getItem('artbook-doc-v2'))")
            scroll_antes = area.evaluate('(a) => a.scrollTop')
            altura = page.locator('#paginas .papel').last.bounding_box()['height']
            if origem == 'inline':
                page.mouse.move(box['x'] + box['width'] / 2, box['y'] + box['height'] - 1)
                page.locator('.inserter-guia button').click()
                page.locator('.inserter-menu [data-tipo="codigo"]').click()
            else:
                page.locator('[data-ribbon-target="inserir:codigo"]').first.evaluate('(b) => b.click()')
            page.wait_for_timeout(400)
            depois = page.evaluate("JSON.parse(localStorage.getItem('artbook-doc-v2'))")
            assert len(depois['blocks']) == len(antes['blocks']) + 1
            novo = depois['blocks'][10]
            assert novo['tipo'] == 'codigo', novo
            assert depois['blocks'][9]['id'] == 'radar-9'
            assert depois['blocks'][11]['id'] == 'radar-10'
            scroll_depois = area.evaluate('(a) => a.scrollTop')
            assert abs(scroll_depois - scroll_antes) < altura, (empilhar, origem, scroll_antes, scroll_depois)
            visivel = page.locator(f'#paginas [data-id="{novo["id"]}"][data-nome]').first.evaluate('''el => {
                const a = document.querySelector('.area').getBoundingClientRect(), r = el.getBoundingClientRect();
                return r.bottom > a.top && r.top < a.bottom;
            }''')
            assert visivel, (empilhar, origem, 'código fora da vista')
            page.locator('#tab-estrutura').focus()
            page.keyboard.press('Control+z')
            page.wait_for_timeout(150)
            assert page.evaluate("JSON.parse(localStorage.getItem('artbook-doc-v2')).blocks") == antes['blocks']
            assert abs(area.evaluate('(a) => a.scrollTop') - scroll_antes) < altura
            assert not errors, errors
            print(f'PASS empilhar={empilhar} / {origem}: código entre blocos 8 e 9; scroll {scroll_antes:.0f} → {scroll_depois:.0f}; undo preservado')
            context.close()
    browser.close()
