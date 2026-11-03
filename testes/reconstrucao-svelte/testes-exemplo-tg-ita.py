"""Carrega o exemplo pelo menu real; requer SVELTE_URL (padrão :5200)."""
import json
import os
import shutil
from playwright.sync_api import sync_playwright

anterior = {'blocks': [{'id': 'anterior', 'tipo': 'paragrafo', 'dados': {'texto': 'Documento anterior'}}],
            'literal': True, 'nocite': True, 'estilo': {'id': 'artbook', 'versao': 1}, 'metadadosAcademicos': {}}
with sync_playwright() as p:
    executable = next((shutil.which(name) for name in ['chromium-browser', 'chromium', 'google-chrome'] if shutil.which(name)), None)
    browser = p.chromium.launch(executable_path=executable, args=['--no-sandbox'])
    page = browser.new_page(viewport={'width': 1440, 'height': 900})
    page.add_init_script("localStorage.setItem('artbook-doc-v2', " + json.dumps(json.dumps(anterior)) + ");")
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('dialog', lambda dialog: dialog.accept())
    page.goto(os.environ.get('SVELTE_URL', 'http://127.0.0.1:5200'), wait_until='networkidle')
    page.locator('[data-ribbon-target="#exemplo"]').first.evaluate('(b) => b.click()')
    page.wait_for_function("document.documentElement.dataset.perfilDocumento === 'tg-ita' && document.querySelectorAll('#paginas .papel').length > 12")
    page.wait_for_function("Array.from(document.querySelectorAll('#paginas img')).every(img => img.complete && img.naturalWidth > 0)")
    documento = page.evaluate("JSON.parse(localStorage.getItem('artbook-doc-v2'))")
    tipos = {b['tipo'] for b in documento['blocks']}
    assert tipos == {'pretextuais-ita', 'capitulo', 'secao', 'paragrafo', 'lista', 'nota-lateral', 'citacao', 'codigo', 'equacao', 'tabela', 'figura', 'referencia'}, tipos
    assert not documento['literal'] and not documento['nocite']
    assert len({b['id'] for b in documento['blocks']}) == len(documento['blocks'])
    paginas = set(page.locator('.pagina-pretextual').evaluate_all('(es)=>es.map(e=>e.getAttribute("aria-label"))'))
    esperadas = {'capa', 'rosto', 'ficha', 'aprovacao', 'dedicatoria', 'agradecimentos', 'epigrafe', 'resumo', 'abstract', 'lista-figuras', 'lista-tabelas', 'lista-siglas', 'lista-simbolos', 'sumario'}
    assert esperadas <= paginas, (esperadas - paginas)
    texto = page.locator('#paginas').inner_text()
    assert '??' not in texto, 'Referência cruzada não resolvida'
    assert 'Arranjo linear de antenas' in texto and 'Caderno demonstrativo' in texto
    assert page.locator('#paginas .tabela').count() == 2
    assert page.locator('#paginas .equacao-plot').count() == 1
    page.wait_for_selector('#paginas .equacao-plot .js-plotly-plot', timeout=15000)
    total = page.locator('#paginas .papel').count()
    assert page.locator('.area').evaluate('(el)=>el.scrollTop') < 100
    page.locator('#tab-estrutura').focus()
    page.keyboard.press('Control+z')
    page.wait_for_function("document.documentElement.dataset.perfilDocumento === 'artbook'")
    restaurado = page.evaluate("JSON.parse(localStorage.getItem('artbook-doc-v2'))")
    # O estado acrescenta o campo vazio de extras do cabeçalho.
    assert restaurado.pop('extrasCabecalho', {}) == {}
    assert restaurado == anterior, (restaurado, anterior)
    assert not errors, errors
    print(f'OK: exemplo TG ITA com {len(documento["blocks"])} blocos e {total} folhas; imagens, listas, referências e desfazer verificados.')
    browser.close()
