"""Seleção entre campos editáveis na folha. Requer o editor local."""
import os
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROME', '/usr/bin/chromium-browser'),
                                 args=['--no-sandbox'])
    page = browser.new_page()
    page.context.grant_permissions(['clipboard-read', 'clipboard-write'])
    page.goto(os.getenv('MEUTEMPLATE_TEST_URL', 'http://127.0.0.1:15200'))
    page.set_default_timeout(5000)
    page.locator('#vazio').click()
    linhas = ['Primeiro texto', 'Segundo texto', 'Terceiro texto']
    for i, linha in enumerate(linhas):
        if i:
            page.keyboard.press('Enter')
        page.keyboard.type(linha)
    campos = page.locator('#paginas .par')
    page.wait_for_function("() => localStorage.getItem('artbook-doc-v2')?.includes('Terceiro texto')")
    pontos = campos.evaluate_all("""els=>els.map((el,i)=>{
        const r = new Range();
        r.setStart(el.firstChild, i === 0 ? 2 : 3);
        r.collapse(true);
        const b = r.getBoundingClientRect();
        return [b.x, b.y + b.height / 2];
    })""")

    def conferir(esperado):
        assert [t.replace(chr(8203), '') for t in campos.all_text_contents()] == esperado

    for fundo in ['.papel', '.area']:
        page.mouse.click(*pontos[0])
        page.keyboard.press('Control+a')
        page.locator(fundo).first.click(position={'x': 12, 'y': 100})
        page.wait_for_timeout(400)  # inclui o redesenho após focusout
        assert not page.locator('#paginas [data-sel], #paginas [data-campo]:focus').count()
        assert page.evaluate('getSelection().isCollapsed')
        assert campos.evaluate_all("els => els.every(el => getComputedStyle(el).opacity === '1')")

    page.mouse.click(*pontos[0])
    page.locator('.area').first.click(position={'x': 12, 'y': 100})
    page.mouse.click(*pontos[1])
    page.wait_for_timeout(400)
    assert campos.nth(1).evaluate('el => document.activeElement === el')

    for inicio, fim in [(0, 2), (2, 0)]:
        page.mouse.move(*pontos[inicio])
        page.mouse.down()
        page.mouse.move(*pontos[fim], steps=10)
        page.mouse.up()
        page.keyboard.press('Control+c')
        assert page.evaluate('navigator.clipboard.readText()') == 'imeiro texto\nSegundo texto\nTer'
        page.keyboard.press('Backspace')
        conferir(['Prceiro texto'])
        page.keyboard.press('Control+z')
        conferir(linhas)

    page.mouse.click(*pontos[0])
    page.keyboard.press('Shift+ArrowDown')
    page.keyboard.press('Control+c')
    assert page.evaluate('navigator.clipboard.readText()') == 'imeiro texto\nSegundo texto'
    page.keyboard.press('Control+a')
    page.keyboard.press('Control+x')
    conferir([''])
    assert page.evaluate('navigator.clipboard.readText()') == '\n'.join(linhas)
    page.keyboard.press('Control+z')
    conferir(linhas)
    page.mouse.click(*pontos[0])
    page.keyboard.down('Shift')
    page.mouse.click(*pontos[2])
    page.keyboard.up('Shift')
    page.keyboard.type('XYZ')
    conferir(['PrXYZceiro texto'])
    page.keyboard.press('End')
    page.keyboard.press('Enter')
    page.keyboard.type('Outro texto')
    linhas = ['PrXYZceiro texto', 'Outro texto']
    page.evaluate("document.querySelector('#modo-latex').click()")
    page.wait_for_selector('.painel-latex-editor .cm-editor')
    page.wait_for_timeout(600)
    pontos = campos.evaluate_all("""els=>els.map(el=>{
        const r = new Range();
        r.setStart(el.firstChild, 2);
        r.collapse(true);
        const b = r.getBoundingClientRect();
        return [b.x, b.y + b.height / 2];
    })""")
    page.mouse.move(*pontos[0])
    page.mouse.down()
    page.mouse.move(*pontos[1], steps=10)
    page.mouse.up()
    page.wait_for_timeout(300)
    page.keyboard.press('Control+c')
    assert page.evaluate('navigator.clipboard.readText()') == 'XYZceiro texto\nOu'
    conferir(linhas)
    browser.close()
