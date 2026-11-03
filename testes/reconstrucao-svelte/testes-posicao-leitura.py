"""Regressão Svelte: Estrutura, posição dentro da folha e recarga real.
Requer SVELTE_URL (padrão :5200). Não altera projetos do backend.
"""
import os
import shutil
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    executable = next((shutil.which(n) for n in ['chromium-browser', 'chromium', 'google-chrome'] if shutil.which(n)), None)
    browser = p.chromium.launch(executable_path=executable, args=['--no-sandbox'])
    page = browser.new_page(viewport={'width': 1440, 'height': 900})
    # Empilhadas, as pré-textuais somem da contagem e o número da folha deixa de bater com o do paginador.
    page.add_init_script("localStorage.setItem('artbook-pretextuais-empilhados-v1', 'nao')")
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(os.environ.get('SVELTE_URL', 'http://127.0.0.1:5200'), wait_until='networkidle')
    page.wait_for_selector('.nav-paginas')
    page.locator('[data-ribbon-target="#exemplo"]').first.evaluate('(b) => b.click()')
    page.wait_for_function("document.querySelectorAll('#paginas .papel').length > 20")
    # Zoom livre mantém o mesmo tamanho durante a recarga: permite conferir
    # também o ponto exato dentro da folha, além do número da página.
    page.locator('#zoom-menos').click()
    page.wait_for_timeout(500)

    def snapshot():
        return page.evaluate('''() => ({
            top: document.querySelector('.area').scrollTop,
            pagina: Number(document.querySelector('[data-nav=atual]').value),
            leitura: JSON.parse(localStorage.getItem('artbook-leitura-v1')),
        })''')

    def recarregar_e_conferir(antes, descricao):
        page.reload(wait_until='networkidle')
        page.wait_for_function('window.__artbook && document.querySelector("[data-nav=atual]")')
        page.wait_for_timeout(350)
        depois = snapshot()
        assert abs(depois['top'] - antes['top']) <= 2, (descricao, antes, depois)
        assert depois['pagina'] == antes['pagina'], (descricao, antes, depois)
        print(f'OK {descricao}: folha {depois["pagina"]}, posição {depois["top"]} px')

    area = page.locator('.area')
    # Inclui voltar da última à primeira, que antes ignorava o índice zero.
    for indice in [25, 6, 0]:
        area.hover()
        page.mouse.wheel(0, 1)
        page.evaluate('''i => {
            const a = document.querySelector('.area');
            const folha = document.querySelectorAll('#paginas .papel')[i];
            a.scrollTop += folha.getBoundingClientRect().top - a.getBoundingClientRect().top + 230;
        }''', indice)
        page.wait_for_timeout(400)
        antes = snapshot()
        assert antes['leitura']['indice'] == antes['pagina'] - 1, antes
        recarregar_e_conferir(antes, 'rolagem e recarga')

    # A seleção na Estrutura navega sem substituir as folhas.
    documento = page.evaluate("JSON.parse(localStorage.getItem('artbook-doc-v2'))")
    # O bloco de pré-textuais não aparece na lista, que começa no primeiro capítulo.
    ids = [next(b['id'] for b in documento['blocks'] if b['tipo'] == 'capitulo')]
    for tipo in ['paragrafo', 'figura', 'equacao']:
        ids.append(next(b['id'] for b in documento['blocks'] if b['tipo'] == tipo))
    ids.append([b['id'] for b in documento['blocks'] if b['tipo'] == 'paragrafo'][-1])
    for id_ in ids:
        page.evaluate('window.folhaAntesDoClique = document.querySelector("#paginas .papel")')
        # O bloco pode estar no grupo de uma página recolhida.
        page.locator(f'#lista-blocos li[data-id="{id_}"] .rot').first.evaluate("(rot) => { rot.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); rot.click(); }")
        assert page.evaluate('window.folhaAntesDoClique === document.querySelector("#paginas .papel")'), id_
        page.wait_for_timeout(400)
        alvo = page.evaluate('''id => {
            const el = [...document.querySelectorAll('#paginas [data-id][data-nome]')].find(e => e.dataset.id === id);
            const a = document.querySelector('.area').getBoundingClientRect();
            const r = el.getBoundingClientRect();
            return { visivel: r.bottom > a.top && r.top < a.bottom, pagina: Number(el.closest('.papel').dataset.pagina) };
        }''', id_)
        antes = snapshot()
        # Com duas folhas lado a lado, a navegação mostra a primeira da abertura.
        assert alvo['visivel'] and abs(antes['pagina'] - alvo['pagina']) <= 1, (id_, alvo, antes)
        recarregar_e_conferir(antes, f'Estrutura: {id_}')

    # Recarregar sem aguardar o debounce precisa gravar a vista atual ao sair.
    area.hover()
    page.mouse.wheel(0, 1)
    page.evaluate('''() => {
        const a = document.querySelector('.area'), folha = document.querySelectorAll('#paginas .papel')[4];
        a.scrollTop += folha.getBoundingClientRect().top - a.getBoundingClientRect().top + 180;
    }''')
    antes = snapshot()
    # O número pode ainda estar no quadro anterior; o teste exige o ponto real.
    page.reload(wait_until='networkidle')
    page.wait_for_timeout(350)
    depois = snapshot()
    assert abs(depois['top'] - antes['top']) <= 2, ('recarga imediata', antes, depois)
    assert depois['pagina'] == 5, depois
    assert not errors, errors
    print('OK recarga imediata: posição atual gravada ao sair')
    browser.close()
