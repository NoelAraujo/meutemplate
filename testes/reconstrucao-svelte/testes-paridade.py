"""Teste do shell híbrido; requer Vite em SVELTE_URL (padrão localhost:5200).
Não cria nem remove projetos do backend.
"""
import os
from pathlib import Path
from html.parser import HTMLParser
from playwright.sync_api import sync_playwright
class IDs(HTMLParser):
    def __init__(self):
        super().__init__(); self.ids = []
    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if 'id' in attrs: self.ids.append(attrs['id'])
original = IDs()
original.feed((Path(__file__).resolve().parents[2] / 'frontend/editor.html').read_text())
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    page = browser.new_page(); errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(os.environ.get('SVELTE_URL', 'http://127.0.0.1:5200'))
    page.wait_for_function('window.__artbook && document.querySelector("#paleta button")')
    for id_ in original.ids:
        assert page.locator(f'[id="{id_}"]').count() == 1, id_
    # A bancada é a ÚNICA dona da grade do `.app`. Se alguém guardar a regra
    # antiga com `:not()` e esquecer o que a nova herdava dela, o `.app` vira
    # `block`, a `.area` cresce além da janela e a rolagem interna morre.
    assert page.locator('main.app').evaluate(
        'el => getComputedStyle(el).display') == 'grid', 'a bancada perdeu o display:grid'
    assert page.locator('main.app > .painel-dir').count() == 0
    assert page.locator('.painel-esq #inspetor').count() == 1
    page.locator('#tab-inserir').evaluate('(b) => b.click()')
    assert page.locator('#paleta').is_visible()
    page.locator('#paleta button').filter(has_text='Parágrafo').first.click()
    page.locator('#tab-inspetor').click()
    page.wait_for_selector('#inspetor .inspetor-stats')
    field = page.locator('#paginas [contenteditable="true"]').first
    field.fill('Texto de paridade Svelte'); page.wait_for_timeout(900)
    assert 'Texto de paridade Svelte' in page.locator('#paginas').inner_text()
    assert field.evaluate('(el) => el === document.activeElement'), 'Edição na folha perdeu foco'
    page.locator('#tab-estrutura').click()
    assert page.locator('#lista-blocos').is_visible()
    assert not page.locator('#inspetor').is_visible()
    # O botão Inserir saiu do menu lateral: a seta vai de Estrutura para Inspetor.
    page.locator('#tab-estrutura').press('ArrowRight')
    assert page.locator('#tab-inspetor').get_attribute('aria-selected') == 'true'
    # Regressão: a raiz Svelte deve limitar a bancada, permitindo alcançar
    # páginas pré-textuais por scroll e pelo navegador de páginas.
    page.locator('#estilo-documento').evaluate("el => { el.value = 'tg-ita'; el.dispatchEvent(new Event('change', {bubbles:true})); }")
    # A aba ativa RECOLHE o painel ao ser clicada — só clicar se não estiver.
    if page.locator('#tab-inserir').get_attribute('aria-selected') != 'true':
        page.locator('#tab-inserir').evaluate('(b) => b.click()')
    # A paleta atual desenha os blocos como `.insert-item[data-tipo]`
    # (o antigo `.paleta-pretextuais` não existe mais).
    page.locator('#paleta .insert-item[data-tipo="pretextuais"]').click()
    page.wait_for_function('document.querySelectorAll("#paginas .papel").length >= 4')
    area = page.locator('.area')
    metrics = area.evaluate('(el) => ({height:el.clientHeight, scroll:el.scrollHeight, viewport:innerHeight})')
    assert 0 < metrics['height'] <= metrics['viewport'], metrics
    assert metrics['scroll'] > metrics['height'], metrics
    area.hover(); page.mouse.wheel(0, 900); page.wait_for_timeout(500)
    assert area.evaluate('(el) => el.scrollTop') > 0, 'Roda não alcança páginas inferiores'
    count = page.locator('#paginas .papel').count()
    page.locator('[data-nav="atual"]').fill(str(count))
    page.locator('[data-nav="atual"]').press('Enter')
    page.wait_for_function("() => { const el=document.querySelector('#paginas .papel:last-child'); const r=el.getBoundingClientRect(); const a=document.querySelector('.area').getBoundingClientRect(); return r.bottom > a.top && r.top < a.bottom; }")
    page.locator('#tab-inspetor').click()
    # Os campos do inspetor TG ITA vivem em grupos dobráveis; Orientação abre.
    page.locator('details[data-grupo="pretextual-orientacao"] summary').click()
    page.locator('#orientadorGenero').select_option('feminino')
    page.locator('#orientadorTitulacao').select_option('doutor')
    page.wait_for_function("document.querySelector('.pagina-pretextual.rosto').innerText.includes('Profa. Dra.')")
    for tipo in ['rosto', 'ficha', 'aprovacao']:
        texto = page.locator('.pagina-pretextual.' + tipo).inner_text()
        assert 'Orientadora' in texto and 'Profa. Dra.' in texto, tipo
    assert not errors, errors
    print(f'PASS: {len(original.ids)} IDs; abas, edição, foco, scroll e navegação pré-textual.')
    browser.close()
