"""Regressão do + numa continuação paginada; requer SVELTE_URL (porta 5200).
Usa contextos isolados e não altera projetos do backend.
"""
import json
import os
import shutil
from playwright.sync_api import sync_playwright

URL = os.environ.get('SVELTE_URL', 'http://127.0.0.1:5200')
TEXTO = 'Parágrafo extenso. ' + ('Texto com **negrito**, *itálico* e $\\alpha$ para conferir a inserção no meio do documento. ' * 180)
DOCUMENTO = {'blocks': [{'id': 'original', 'tipo': 'paragrafo', 'coluna': 'texto', 'dados': {'texto': TEXTO}}],
             'estilo': {'id': 'tg-ita', 'versao': 1}}
with sync_playwright() as p:
    executable = next((shutil.which(name) for name in ['chromium-browser', 'chromium', 'google-chrome'] if shutil.which(name)), None)
    browser = p.chromium.launch(executable_path=executable, args=['--no-sandbox'])
    casos = [('fim', tipo) for tipo in ['paragrafo', 'secao', 'codigo', 'equacao', 'figura']]
    casos.append(('inicio', 'paragrafo'))
    for lado, tipo in casos:
        context = browser.new_context(viewport={'width': 1440, 'height': 900})
        context.add_init_script("localStorage.setItem('artbook-doc-v2', " + json.dumps(json.dumps(DOCUMENTO)) + ");")
        page = context.new_page()
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto(URL, wait_until='networkidle')
        page.wait_for_function('document.querySelectorAll(".par[data-id=original]").length > 3')
        area = page.locator('.area')
        fragmento = page.locator('.par[data-id="original"]').nth(1)
        box = fragmento.bounding_box()
        borda = box['y'] + (box['height'] if lado == 'fim' else 0)
        area.evaluate('(el,delta)=>el.scrollTop+=delta', borda - 600)
        page.wait_for_timeout(100)
        box = fragmento.bounding_box()
        antes = area.evaluate('(el)=>el.scrollTop')
        borda = box['y'] + (box['height'] - 1 if lado == 'fim' else 1)
        page.mouse.move(box['x'] + box['width']/2, borda)
        page.locator('.inserter-guia button').click()
        page.locator(f'.inserter-menu [data-tipo="{tipo}"]').click()
        page.wait_for_timeout(300)
        documento = page.evaluate("JSON.parse(localStorage.getItem('artbook-doc-v2'))")
        blocos = documento['blocks']
        # Equação e figura nascem com o parágrafo que as apresenta (`referencias/paragrafo-analise.mts`).
        intro = ['paragrafo'] if tipo in ('equacao', 'figura') else []
        assert [b['tipo'] for b in blocos] == ['paragrafo', *intro, tipo, 'paragrafo'], (tipo, blocos)
        novo_id = blocos[-2]['id']
        novo = page.locator(f'#paginas [data-id="{novo_id}"][data-nome]').first
        folha = int(novo.evaluate('(el)=>el.closest(".papel").dataset.pagina'))
        assert folha <= 3, (tipo, folha)
        altura_folha = page.locator('#paginas .papel').first.bounding_box()['height']
        depois = area.evaluate('(el)=>el.scrollTop')
        assert abs(depois - antes) < altura_folha, (tipo, antes, depois, altura_folha)
        # Texto, formatação e equações permanecem nas duas metades.
        for token in ['Texto com', '**negrito**', '*itálico*', '$\\alpha$']:
            assert sum(b['dados']['texto'].count(token) for b in [blocos[0], blocos[-1]]) == TEXTO.count(token), (tipo, token)
        if tipo == 'equacao':
            page.locator('#mat-cancelar').click()
        else:
            page.keyboard.press('Escape')
        page.locator('#tab-estrutura').focus()
        page.keyboard.press('Control+z')
        page.wait_for_timeout(150)
        restaurado = page.evaluate("JSON.parse(localStorage.getItem('artbook-doc-v2'))")
        assert restaurado['blocks'] == DOCUMENTO['blocks'], (tipo, 'desfazer não restaurou o documento')
        assert not errors, errors
        print(f'OK {tipo} ({lado} do trecho): inserido na folha {folha}; texto preservado; desfazer em uma ação')
        context.close()
    browser.close()
