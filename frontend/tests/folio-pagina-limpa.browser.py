#!/usr/bin/env python3
"""Nos dois modelos de Página limpa o número fica no pé, centralizado; nos outros perfis, não muda.

MEUTEMPLATE_TEST_URL=http://127.0.0.1:15200 python3 frontend/tests/folio-pagina-limpa.browser.py [pasta-das-fotos]
"""
import os
import sys
from playwright.sync_api import sync_playwright

URL = os.environ.get('MEUTEMPLATE_TEST_URL', 'http://127.0.0.1:5200')
CHROMIUM = os.environ.get('CHROMIUM', '/usr/bin/chromium-browser')
FOTOS = sys.argv[1] if len(sys.argv) > 1 else None
TEXTO = 'Texto de preenchimento para encher a folha e passar para a seguinte. ' * 70


def documento(perfil):
    blocos = [{'id': f'p{i}', 'tipo': 'paragrafo', 'dados': {'texto': TEXTO}} for i in range(6)]
    return {'blocks': blocos, 'literal': False, 'nocite': False, 'estilo': {'id': perfil, 'versao': 1}, 'metadadosAcademicos': {}}


MEDIR = """() => [...document.querySelectorAll('#paginas > .papel')].map((f, i) => {
    const n = f.querySelector('.folio .numero');
    if (!n) return null;
    const p = f.getBoundingClientRect(), r = document.createRange();
    r.selectNodeContents(n);
    const c = r.getBoundingClientRect(), z = p.width / f.offsetWidth;
    return {
        folha: i + 1, texto: n.innerText.trim(), paridade: f.dataset.paridade,
        altura: (c.top - p.top) / p.height,
        centro: ((c.left + c.right) / 2 - p.left) / p.width,
        fundoDoTexto: Math.max(...[...f.querySelectorAll('.par')].map(e => e.getBoundingClientRect().bottom), 0) - p.top,
        topoDoNumero: c.top - p.top,
    };
}).filter(Boolean)"""


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=CHROMIUM, args=['--no-sandbox'])
    for perfil in ('pagina-limpa', 'pagina-duas-colunas'):
        for revista in (True, False):
            page = browser.new_page(viewport={'width': 1500, 'height': 1200})
            errors = []
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.goto(URL)
            page.evaluate('(d) => localStorage.setItem("artbook-doc-v2", JSON.stringify(d))', documento(perfil))
            page.reload()
            page.wait_for_selector('#ribbon-editor')
            page.wait_for_selector('#paginas .par')
            page.wait_for_timeout(400)
            alvo = page.locator('[data-ribbon-target="#revista"]')
            if alvo.count() and (alvo.get_attribute('aria-pressed') == 'true') != revista:
                alvo.evaluate('(b) => b.click()')
                page.wait_for_timeout(400)
            folios = page.evaluate(MEDIR)
            assert len(folios) >= 3, (perfil, 'o caso precisa de folhas pares e ímpares', len(folios))
            for indice, f in enumerate(folios, start=1):
                assert f['altura'] > .93, (perfil, revista, 'número fora do pé', f)
                assert abs(f['centro'] - .5) < .02, (perfil, revista, 'número fora do centro', f)
                assert f['texto'] == str(indice), (perfil, revista, 'número deve ser o da própria folha', f)
                assert f['topoDoNumero'] > f['fundoDoTexto'], (perfil, revista, 'número sobre o texto', f)
            # A coluna usa a altura da folha e nada escapa dela, em qualquer folha cheia.
            ocupacao = page.evaluate("""() => [...document.querySelectorAll('#paginas > .papel')].slice(0, -1).flatMap(f => {
                const m = f.querySelector('.mancha').getBoundingClientRect();
                return [...f.querySelectorAll('.coluna')].filter(c => c.offsetWidth && c.querySelector('.par')).map(c => {
                    const r = document.createRange();
                    r.selectNodeContents(c.querySelector('.par:last-of-type'));
                    return (r.getBoundingClientRect().bottom - m.top) / m.height;
                });
            })""")
            assert ocupacao, perfil
            assert min(ocupacao) > .93, (perfil, revista, 'coluna fechada antes do fim', min(ocupacao))
            assert max(ocupacao) <= 1.005, (perfil, revista, 'texto além da mancha', max(ocupacao))
            if FOTOS and revista:
                page.locator('#paginas > .papel').first.screenshot(path=os.path.join(FOTOS, perfil + '.png'))
            assert not errors, errors
            print(f"OK: {perfil} {'lado a lado' if revista else 'folha a folha'}: {len(folios)} folhas com o número no pé")
            page.close()

    # Os outros perfis seguem como eram: número no alto.
    for perfil in ('tg-ita', 'artbook'):
        page = browser.new_page(viewport={'width': 1500, 'height': 1200})
        page.goto(URL)
        page.evaluate('(d) => localStorage.setItem("artbook-doc-v2", JSON.stringify(d))', documento(perfil))
        page.reload()
        page.wait_for_selector('#ribbon-editor')
        page.wait_for_selector('#paginas .par')
        page.wait_for_timeout(400)
        folios = page.evaluate(MEDIR)
        assert folios and all(f['altura'] < .1 for f in folios), (perfil, folios)
        print(f'OK: {perfil}: número continua no alto')
        page.close()
    browser.close()
