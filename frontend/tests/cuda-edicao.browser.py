#!/usr/bin/env python3
"""Editor CUDA opcional: seleção, geometria, validação, persistência e desfazer."""
import os
import runpy
from pathlib import Path
from playwright.sync_api import sync_playwright

TESTES = Path(__file__).resolve().parent
DOC = runpy.run_path(str(TESTES / 'diagrama-cuda.browser.py'))['DOC']


def main():
    servidor, log, url = runpy.run_path(str(TESTES / 'material-versao.browser.py'))['abrir_servidor']()
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/chromium-browser'), args=['--no-sandbox'], headless=True)
            page = browser.new_page(viewport={'width': 1600, 'height': 1100})
            page.set_default_timeout(7000)
            erros, requisicoes = [], []
            page.on('pageerror', lambda e: erros.append(str(e)))
            page.on('request', lambda r: requisicoes.append(r.url))
            page.goto(url)
            page.wait_for_function('window.__artbook')
            assert not any('cuda-editor' in r or 'diagrama-cuda.ts' in r for r in requisicoes)
            page.evaluate('(doc) => localStorage.setItem("artbook-doc-v2", JSON.stringify(doc))', DOC)
            page.reload()
            page.wait_for_selector('[data-cuda-thread="0"]')
            page.evaluate('document.documentElement.dataset.tema="escuro"')
            page.locator('[data-cuda-thread="0"]').click()
            page.wait_for_selector('.cuda-editor:not([hidden])')
            page.get_by_role('button', name='Destacar thread', exact=True).click()
            dados = lambda: page.evaluate('JSON.parse(localStorage.getItem("artbook-doc-v2")).blocks[0].dados')
            assert dados()['destaques'] == '0,5'
            page.locator('[data-cuda-block="0,0,0"] .cuda-grupo').click()
            page.get_by_role('button', name='Destacar bloco inteiro').click()
            assert set(dados()['destaques'].split(',')) == {'0', '1', '2', '3', '5'}
            page.locator('[data-cuda-key="gridX"]').fill('9')
            page.locator('[data-cuda-key="gridX"]').press('Tab')
            assert page.locator('.cuda-editor-erro').is_visible()
            assert dados()['gridX'] == '2'
            page.locator('.cuda-editor summary').click()
            page.get_by_role('button', name='Grade 2D', exact=True).click()
            assert dados()['dimBloco'] == '2D' and dados()['blocoY'] == '2'
            page.locator('[data-cuda-key="gridY"]').fill('2')
            page.locator('[data-cuda-key="gridY"]').press('Tab')
            assert dados()['gridY'] == '2'
            page.locator('[data-cuda-thread="4"]').focus()
            page.locator('[data-cuda-thread="4"]').press('Enter')
            assert 'Thread i = 4' in page.locator('.cuda-editor').inner_text()
            page.locator('[data-cuda-key="n"]').fill('5')
            page.locator('[data-cuda-key="n"]').press('Tab')
            assert dados()['n'] == '5'
            page.locator('.cuda-svg').click(position={'x': 1, 'y': 1})
            page.keyboard.press('Control+z')
            page.wait_for_function('JSON.parse(localStorage.getItem("artbook-doc-v2")).blocks[0].dados.n === "6"')
            page.reload()
            page.wait_for_selector('[data-cuda-thread="0"]')
            assert dados()['gridY'] == '2'
            page.locator('[data-cuda-thread="0"]').click()
            page.evaluate('document.documentElement.dataset.tema="escuro"')
            page.locator('.cuda-editor').scroll_into_view_if_needed()
            page.wait_for_timeout(500)
            assert page.locator('.diagrama-cuda .cuda-svg').is_visible()
            assert page.locator('.cuda-editor').evaluate('(e)=>e.scrollWidth <= e.clientWidth')
            page.screenshot(path='/tmp/cuda-editor-visual.png')
            assert not erros, erros
            browser.close()
        print('CUDA: carregamento opcional, edição visual, seleção, limites, desfazer e reabertura: OK')
    finally:
        servidor.kill()
        servidor.wait(timeout=5)
        log.close()


if __name__ == '__main__':
    main()
