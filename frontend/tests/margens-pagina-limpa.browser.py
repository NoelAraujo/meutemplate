#!/usr/bin/env python3
"""Página limpa e Artbook: margens de 17,5 mm (direita 25 e 20 mm no lado a lado) e molduras que seguem a troca de modo.

MEUTEMPLATE_TEST_URL=http://127.0.0.1:15200 python3 frontend/tests/margens-pagina-limpa.browser.py [pasta-das-fotos]
"""
import os
import sys
from playwright.sync_api import sync_playwright

URL = os.environ.get('MEUTEMPLATE_TEST_URL', 'http://127.0.0.1:5200')
CHROMIUM = os.environ.get('CHROMIUM')
FOTOS = sys.argv[1] if len(sys.argv) > 1 else None
TEXTO = 'Texto de preenchimento para encher a folha e passar para a seguinte. '

MEDIR = """() => [...document.querySelectorAll('#paginas > .papel')].map((f, i) => {
    const o = document.querySelectorAll('.reguas-camada > *')[i];
    const p = f.getBoundingClientRect(), r = o.getBoundingClientRect();
    return {
        desvio: Math.max(...['left', 'top', 'width', 'height'].map(k => Math.abs(p[k] - r[k]))),
        rotulos: [...o.querySelectorAll('span')].map(s => s.textContent).filter(t => /^(Sup|Inf|Esq|Dir) /.test(t)).sort(),
        vaza: [...f.querySelectorAll('.coluna')].some(c => c.scrollHeight > c.clientHeight + 2),
    };
})"""


def esperado(pares, perfil):
    if perfil == 'artbook':
        return sorted(['Sup 1,75 cm', 'Inf 1,75 cm', 'Esq 1,75 cm', 'Dir 2,0 cm' if pares else 'Dir 1,75 cm'])
    return sorted(['Sup 1,75 cm', 'Inf 1,75 cm', 'Esq 1,75 cm', 'Dir 2,5 cm' if pares else 'Dir 1,75 cm'])


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=CHROMIUM, args=['--no-sandbox'])
    for perfil in ('pagina-limpa', 'pagina-duas-colunas', 'artbook'):
        page = browser.new_page(viewport={'width': 1500, 'height': 1200})
        erros = []
        page.on('pageerror', lambda e: erros.append(str(e)))
        page.goto(URL)
        page.evaluate("""(d) => { localStorage.setItem('artbook-doc-v2', JSON.stringify(d));
            localStorage.setItem('meutemplate-reguas-margens', 'sim'); }""", {
            'blocks': [{'id': f'p{i}', 'tipo': 'paragrafo', 'dados': {'texto': TEXTO * (70 if i < 3 else 58 + 5 * i)}} for i in range(6)],
            'literal': False, 'nocite': False, 'estilo': {'id': perfil, 'versao': 1}, 'metadadosAcademicos': {}})
        page.reload()
        page.wait_for_selector('#ribbon-editor')
        page.wait_for_selector('#paginas .par')
        page.wait_for_timeout(1200)
        for _ in range(3):
            pares = page.evaluate('document.documentElement.dataset.paginasPares') == 'sim'
            folhas = page.evaluate(MEDIR)
            assert len(folhas) >= 2, (perfil, folhas)
            for f in folhas:
                assert f['desvio'] < 1.5, (perfil, pares, 'moldura fora da folha', f)
                assert not f['vaza'], (perfil, pares, 'texto além da coluna', f)
                assert f['rotulos'] == esperado(pares, perfil), (perfil, pares, f['rotulos'])
            if FOTOS:
                page.screenshot(path=os.path.join(FOTOS, f"{perfil}-{'pares' if pares else 'uma'}.png"))
            print(f"OK: {perfil} {'lado a lado' if pares else 'uma folha'}: {len(folhas)} folhas, {folhas[0]['rotulos']}")
            page.locator('[data-ribbon-target="#revista"]').evaluate('(b) => b.click()')
            page.wait_for_timeout(900)
        assert not erros, erros
        page.close()
    browser.close()
