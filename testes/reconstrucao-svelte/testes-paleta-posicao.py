"""Inserir pela paleta deve acompanhar a folha visível, mesmo com seleção antiga.
Requer Vite em SVELTE_URL (:5200); usa contextos isolados, sem projetos.
"""
import json
import os
import shutil
from playwright.sync_api import sync_playwright

URL = os.environ.get('SVELTE_URL', 'http://127.0.0.1:5200')
BLOCOS = []
for i in range(25):
    BLOCOS.extend([
        {'id': f'c{i}', 'tipo': 'capitulo', 'dados': {'numero': str(i + 1), 'titulo': f'Capítulo {i + 1}'}},
        {'id': f'p{i}', 'tipo': 'paragrafo', 'dados': {'texto': ('Texto da página. ' * 35).strip()}},
    ])
TEXTO = ('Texto com negrito e equações. ' * 900).strip()
LONGO = [
    {'id': 'longo', 'tipo': 'paragrafo', 'dados': {'texto': TEXTO}},
    {'id': 'final', 'tipo': 'paragrafo', 'dados': {'texto': 'Fim do documento.'}},
]

with sync_playwright() as p:
    executable = next((shutil.which(n) for n in ['google-chrome', 'chromium', 'chromium-browser'] if shutil.which(n)), None)
    browser = p.chromium.launch(executable_path=executable, args=['--no-sandbox'])
    # Figura e referência abrem submenu antes de existir; a nota lateral não existe no modelo ITA.
    casos = [('selecao-no-fim', tipo) for tipo in ['paragrafo', 'codigo', 'equacao']]
    casos.extend([('selecao-no-inicio', 'paragrafo'), ('continuacao', 'paragrafo')])
    for cenario, tipo in casos:
        context = browser.new_context(viewport={'width': 1440, 'height': 900})
        inicial = {'blocks': LONGO if cenario == 'continuacao' else BLOCOS, 'estilo': {'id': 'tg-ita', 'versao': 1}}
        context.add_init_script("if (!localStorage.getItem('artbook-doc-v2')) localStorage.setItem('artbook-doc-v2', " + json.dumps(json.dumps(inicial)) + ');')
        page = context.new_page()
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.goto(URL, wait_until='networkidle')
        page.wait_for_function('window.__artbook && document.querySelectorAll("#paginas .papel").length > 3')
        if cenario != 'selecao-no-inicio':
            id_final = 'final' if cenario == 'continuacao' else 'p24'
            # Na ponta do parágrafo: o "+" fica no meio da coluna.
            page.locator(f'#paginas .par[data-id="{id_final}"]').first.click(position={'x': 4, 'y': 4})
        # Lado a lado, a folha 1 divide a abertura com a 0: a continuação precisa da abertura seguinte.
        folha = 2 if cenario == 'continuacao' else 4
        page.locator('.area').evaluate('''(area, i) => {
            const papel = document.querySelectorAll('#paginas .papel')[i];
            area.scrollTop += papel.getBoundingClientRect().top - area.getBoundingClientRect().top - 20;
        }''', folha)
        page.wait_for_timeout(300)
        antes = page.evaluate("JSON.parse(localStorage.getItem('artbook-doc-v2'))")
        ids_antes = {b['id'] for b in antes['blocks']}
        scroll_antes = page.locator('.area').evaluate('(area) => area.scrollTop')
        altura = page.locator('#paginas .papel').first.bounding_box()['height']
        page.locator(f'[data-ribbon-target="inserir:{tipo}"]').first.evaluate('(b) => b.click()')
        page.wait_for_timeout(400)
        depois = page.evaluate("JSON.parse(localStorage.getItem('artbook-doc-v2'))")
        novos = [b for b in depois['blocks'] if b['id'] not in ids_antes and b['tipo'] == tipo]
        if cenario == 'continuacao':
            # O bloco novo e a segunda metade do parágrafo são novos IDs.
            registros = page.evaluate('window.artbookDiagnosticos.listar().filter(e => e.evento === "adicao-concluida")')
            novo = next(b for b in novos if b['id'] == registros[-1]['id'])
            assert len(depois['blocks']) == len(antes['blocks']) + 2
            assert sum(b['dados'].get('texto', '').count('Texto com') for b in depois['blocks']) == TEXTO.count('Texto com')
        else:
            assert len(novos) == 1, novos
            novo = novos[0]
            # A equação nasce com o parágrafo que a apresenta.
            assert len(depois['blocks']) == len(antes['blocks']) + (2 if tipo == 'equacao' else 1)
            posicao = next(i for i, b in enumerate(depois['blocks']) if b['id'] == novo['id'])
            if tipo != 'referencia':
                assert posicao < 16, (tipo, posicao, 'inserção usou seleção antiga')
        scroll_depois = page.locator('.area').evaluate('(area) => area.scrollTop')
        assert abs(scroll_depois - scroll_antes) < altura, (cenario, tipo, scroll_antes, scroll_depois, altura)
        if tipo != 'referencia':
            alvo = page.locator(f'#paginas [data-id="{novo["id"]}"][data-nome]').first
            pagina = int(alvo.evaluate('(el) => el.closest(".papel").dataset.pagina'))
            assert pagina <= folha + 2, (cenario, tipo, pagina)
        if page.locator('#mat-cancelar').is_visible():
            page.locator('#mat-cancelar').click()
        page.locator('#tab-estrutura').focus()
        page.keyboard.press('Control+z')
        page.wait_for_timeout(150)
        restaurado = page.evaluate("JSON.parse(localStorage.getItem('artbook-doc-v2'))")
        assert restaurado['blocks'] == antes['blocks'], (cenario, tipo, 'desfazer')
        assert not errors, errors
        print(f'PASS {cenario} / {tipo}: inserção próxima da folha {folha + 1}, sem salto; undo preserva documento')
        context.close()
    browser.close()
