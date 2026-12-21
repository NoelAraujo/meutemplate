#!/usr/bin/env python3
"""Comandos do ribbon usando o editor real, sem simular o motor.

MEUTEMPLATE_TEST_URL=http://127.0.0.1:15200 python3 frontend/tests/ribbon-comandos.browser.py
O servidor deve usar uma pasta de dados de teste. Chromium pode ser definido por CHROMIUM.
"""
import os

from playwright.sync_api import sync_playwright

URL = os.environ.get('MEUTEMPLATE_TEST_URL', 'http://127.0.0.1:15200')
CHROMIUM = os.environ.get('CHROMIUM', '/usr/bin/chromium-browser')


def categoria(page, nome):
    # click() por código tem detail 0: não conta como duplo clique, que recolheria o ribbon.
    page.locator('.ribbon-categorias').get_by_role('button', name=nome, exact=True).evaluate('b => b.click()')
    page.wait_for_function("""nome => {
        const faixa = document.querySelector('.ribbon-faixa');
        const grupos = [...faixa.querySelectorAll('.ribbon-grupo.iluminado')].filter(g => !g.hidden);
        if (grupos[0]?.dataset.categoria !== nome) return false;
        const caixa = faixa.getBoundingClientRect();
        const esq = grupos[0].getBoundingClientRect().left, dir = grupos.at(-1).getBoundingClientRect().right;
        const centrada = Math.abs((esq + dir) / 2 - (caixa.left + caixa.width / 2)) < 3;
        const nasPontas = faixa.scrollLeft <= 2 || faixa.scrollLeft >= faixa.scrollWidth - faixa.clientWidth - 2;
        const maiorQueATela = dir - esq > faixa.clientWidth - 88 && Math.abs(esq - caixa.left - 44) < 3;
        return centrada || nasPontas || maiorQueATela;
    }""", arg=nome)


def desvio_do_centro(page):
    return page.evaluate("""() => {
        const faixa = document.querySelector('.ribbon-faixa'), caixa = faixa.getBoundingClientRect();
        const g = [...faixa.querySelectorAll('.ribbon-grupo.iluminado')].filter(x => !x.hidden);
        return Math.abs((g[0].getBoundingClientRect().left + g.at(-1).getBoundingClientRect().right) / 2 - (caixa.left + caixa.width / 2));
    }""")


def selecionar_campo(page):
    page.evaluate("""() => {
        const campo = document.querySelector('#paginas [contenteditable=true][data-campo]');
        campo.focus();
        const range = document.createRange(); range.selectNodeContents(campo);
        const selecao = getSelection(); selecao.removeAllRanges(); selecao.addRange(range);
        document.dispatchEvent(new Event('selectionchange'));
    }""")


def main():
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=CHROMIUM, args=['--no-sandbox'])
        context = browser.new_context(permissions=['clipboard-read', 'clipboard-write'], viewport={'width': 1440, 'height': 1000})
        page = context.new_page()
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.goto(URL)
        page.wait_for_selector('#ribbon-editor')
        page.wait_for_function("document.querySelector('[data-ribbon-target=\"inserir:paragrafo\"]') !== null")

        # Confere cada ligação do catálogo sem executar limpar, imprimir, baixar ou criar sala.
        audit = page.evaluate("""() => {
            const results = []; let reached;
            const capture = event => {
                const button = event.target.closest('button');
                if (button && !button.closest('#ribbon-editor')) {
                    reached = button; event.preventDefault(); event.stopImmediatePropagation();
                }
            };
            document.addEventListener('click', capture, true);
            try {
                for (const button of document.querySelectorAll('[data-ribbon-target]')) {
                    const selector = button.dataset.ribbonTarget;
                    if (!selector.startsWith('#')) continue;
                    const target = document.querySelector(selector);
                    if (!target) throw Error('Alvo ausente: ' + selector);
                    const checked = target.getAttribute('aria-checked') ?? target.getAttribute('aria-pressed');
                    if (button.hidden !== target.hidden) throw Error('hidden divergente: ' + selector);
                    if (target.disabled && !button.disabled) throw Error('disabled divergente: ' + selector);
                    if (checked !== null && button.getAttribute('aria-pressed') !== checked) throw Error('estado divergente: ' + selector);
                    if (button.disabled || button.hidden) continue;
                    reached = null; button.click();
                    if (reached !== target) throw Error('Comando não delegado: ' + selector);
                    results.push(selector);
                }
            } finally { document.removeEventListener('click', capture, true); }
            return results.length;
        }""")
        assert audit >= 25, audit

        page.evaluate("""async () => {
            const { obterComandosInsercao } = await import('/src/ui/comandos-insercao.ts');
            const api = obterComandosInsercao();
            const ids = new Set([...document.querySelectorAll('[data-ribbon-target^="inserir:"]')].map(b => b.dataset.ribbonTarget.slice(8)));
            for (const item of api.listar()) if (!ids.has(item.id)) throw Error('Inserção não exposta no ribbon: ' + item.id);
            const { definirModoColaborativo } = await import('/src/cola/modo.ts');
            const estado = await import('/src/state.ts');
            const quantidade = estado.doc.blocks.length;
            definirModoColaborativo(true);
            try {
                if (api.permitido()) throw Error('Leitor colaborativo recebeu permissão de inserção');
                const resultado = await api.executar('paragrafo', document.querySelector('[data-ribbon-target="inserir:paragrafo"]'));
                if (resultado || estado.doc.blocks.length !== quantidade) throw Error('Inserção em modo leitura');
            } finally { definirModoColaborativo(false); }
        }""")
        page.locator('#paleta').evaluate('(el) => el.remove()')
        page.locator('#recolher-painel-esq').evaluate('(el) => el.click()')

        for nome in ['Arquivo', 'Início', 'Inserir', 'Referências', 'Layout', 'Ensino', 'Revisão', 'Exibir', 'Aparência', 'IA']:
            categoria(page, nome)
            assert page.locator('.ribbon-grupo.iluminado').count() > 0

        # Longe das pontas e menor que a tela, a categoria fica no centro exato.
        for nome in ['Layout', 'Revisão']:
            categoria(page, nome)
            page.wait_for_timeout(800)
            assert desvio_do_centro(page) < 3, nome

        # Na troca, o destaque passa de uma categoria à outra durante o deslize, e não antes dele.
        categoria(page, 'Layout')
        page.wait_for_timeout(700)
        quadros = page.evaluate("""() => new Promise(fim => {
            const faixa = document.querySelector('.ribbon-faixa');
            const velho = document.querySelector('.ribbon-grupo[data-categoria="Layout"]');
            const novo = document.querySelector('.ribbon-grupo[data-categoria="Revisão"]');
            const aba = [...document.querySelectorAll('.ribbon-categorias button')].find(b => b.textContent === 'Revisão');
            const veu = g => Number(getComputedStyle(g, '::after').opacity), inicio = faixa.scrollLeft, q = [];
            aba.click();
            const t0 = performance.now();
            const ler = () => {
                q.push({ t: performance.now() - t0, s: faixa.scrollLeft - inicio, velho: veu(velho), novo: veu(novo) });
                performance.now() - t0 < 900 ? requestAnimationFrame(ler) : fim(q);
            };
            ler();
        })""")
        percurso = quadros[-1]['s']
        assert percurso > 100, percurso
        assert quadros[0]['velho'] < .1 and quadros[0]['novo'] > .75, quadros[0]
        assert quadros[-1]['velho'] > .8 and quadros[-1]['novo'] < .05, quadros[-1]
        meio = min(quadros, key=lambda q: abs(q['s'] - percurso / 2))
        assert .2 < meio['velho'] < .65 and .2 < meio['novo'] < .65, meio
        categoria(page, 'Revisão')

        # Fora da categoria ativa: véu de 85% e desfoque, que somem com o mouse.
        estado_veu = """() => {
            const g = document.querySelector('.ribbon-grupo.discreto:not([hidden])');
            return [getComputedStyle(g, '::after').opacity, getComputedStyle(g.querySelector('.ribbon-grupo-titulo')).filter];
        }"""
        page.mouse.move(2, 2)
        page.wait_for_function("getComputedStyle(document.querySelector('.ribbon-grupo.discreto:not([hidden])'), '::after').opacity === '0.85'")
        assert page.evaluate(estado_veu)[1] == 'blur(1.1px)'
        assert page.locator('.ribbon-grupo.iluminado').first.evaluate("(g) => getComputedStyle(g, '::after').opacity") == '0'
        vizinho = page.locator('.ribbon-grupo.discreto:not([hidden])').first
        vizinho.evaluate("(g) => { g.scrollIntoView({inline:'nearest'}) }")
        vizinho.hover()
        page.wait_for_function("""() => {
            const g = document.querySelector('.ribbon-grupo.discreto:hover');
            return g && getComputedStyle(g, '::after').opacity === '0' && getComputedStyle(g.querySelector('.ribbon-grupo-titulo')).filter === 'none';
        }""")
        page.mouse.move(2, 2)

        # A atividade em dupla saiu do menu de inserção.
        assert page.locator('[data-ribbon-target="inserir:exercicio-dupla"]').count() == 0
        # O título de cada grupo fica centralizado na peça.
        assert page.evaluate("""() => [...document.querySelectorAll('.ribbon-grupo:not([hidden]) .ribbon-grupo-titulo')].every(t => {
            const g = t.closest('.ribbon-grupo').getBoundingClientRect(), r = document.createRange();
            r.selectNodeContents(t);
            const c = r.getBoundingClientRect();
            return Math.abs((c.left + c.right) / 2 - (g.left + g.right) / 2) < 1.5;
        })"""), 'título de grupo fora do centro da peça'
        # Ícones Bootstrap (grade 16, preenchidos), com o tamanho seguindo a hierarquia.
        assert page.evaluate("""() => [...document.querySelectorAll('.ribbon-ferramenta svg')].every(s => s.getAttribute('viewBox') === '0 0 16 16' && s.querySelector('path,g'))""")
        assert page.locator('[data-ribbon-target="#desfazer"].ribbon-ferramenta-pequena').count() == 1
        assert page.locator('.ribbon-ferramenta-principal[data-ribbon-target="inserir:capitulo"]').count() == 1

        # Deslizar à mão muda a aba para a categoria do centro; nas pontas, a primeira e a última.
        page.wait_for_timeout(1000)
        faixa_mao = page.locator('.ribbon-faixa')
        faixa_mao.evaluate('(el) => { el.scrollLeft = 0 }')
        page.wait_for_function("document.querySelector('.ribbon-categorias [aria-pressed=true]').textContent === 'Arquivo'")
        faixa_mao.evaluate('(el) => { el.scrollLeft = el.scrollWidth }')
        page.wait_for_function("document.querySelector('.ribbon-categorias [aria-pressed=true]').textContent === 'IA'")

        # Clicar num comando de outra categoria ativa a categoria dele e executa o comando.
        ativa = "document.querySelector('.ribbon-categorias [aria-pressed=true]').textContent"
        categoria(page, 'Início')
        page.wait_for_timeout(800)
        blocos_antes = page.evaluate('async () => (await window.__testeSvelte.obterMotor()).documento().blocks.length')
        capitulo = page.locator('.ribbon-grupo[data-categoria="Inserir"] [data-ribbon-target="inserir:capitulo"]')
        capitulo.click()
        assert page.evaluate(ativa) == 'Inserir'
        page.wait_for_function("async (n) => (await window.__testeSvelte.obterMotor()).documento().blocks.length === n + 1", arg=blocos_antes)
        page.wait_for_timeout(800)
        assert page.evaluate("[...document.querySelectorAll('.ribbon-grupo.iluminado')].every(g => g.dataset.categoria === 'Inserir')")

        # Com submenu: o painel só abre quando o botão termina de deslizar, e abre colado nele.
        categoria(page, 'Início')
        page.wait_for_timeout(800)
        secao_fora = page.locator('.ribbon-grupo[data-categoria="Inserir"] [data-ribbon-target="inserir:secao"]')
        x_antes = secao_fora.bounding_box()['x']
        secao_fora.click()
        assert page.evaluate(ativa) == 'Inserir'
        assert secao_fora.get_attribute('aria-expanded') == 'false', 'o submenu abriu antes de a categoria chegar'
        page.wait_for_selector('.foco-inserir-flyout:not([hidden])')
        caixa_secao, caixa_painel = secao_fora.bounding_box(), page.locator('.foco-inserir-flyout').bounding_box()
        assert abs(caixa_secao['x'] - x_antes) > 5, (caixa_secao, x_antes)
        assert abs(caixa_painel['x'] - caixa_secao['x']) < 2 and abs(caixa_painel['y'] - (caixa_secao['y'] + caixa_secao['height'] + 8)) < 2, (caixa_painel, caixa_secao)
        page.keyboard.press('Escape')
        page.locator('.foco-inserir-flyout [data-fly="close"]').evaluate('(b) => b.isConnected && !b.closest("[hidden]") && b.click()')

        # Comando desativado de outra categoria: troca a categoria sem executar nada.
        categoria(page, 'Arquivo')
        page.wait_for_timeout(800)
        colar = page.locator('.ribbon-grupo[data-categoria="Início"] [data-ribbon-target="clipboard:colar"]')
        page.evaluate("document.getSelection().removeAllRanges(); document.dispatchEvent(new Event('selectionchange'))")
        page.wait_for_function("document.querySelector('[data-ribbon-target=\"clipboard:colar\"]').disabled")
        blocos_antes = page.evaluate('async () => (await window.__testeSvelte.obterMotor()).documento().blocks.length')
        caixa_colar = colar.bounding_box()
        page.mouse.click(caixa_colar['x'] + caixa_colar['width'] / 2, caixa_colar['y'] + caixa_colar['height'] / 2)
        page.wait_for_function(f"{ativa} === 'Início'")
        assert page.evaluate('async () => (await window.__testeSvelte.obterMotor()).documento().blocks.length') == blocos_antes
        page.wait_for_timeout(800)

        # Setas e Shift + roda movem a faixa sem rolar a página.
        faixa = page.locator('.ribbon-faixa')
        faixa.evaluate('(el) => el.scrollLeft = 0')
        page.locator('.ribbon-proxima').click()
        page.wait_for_function("document.querySelector('.ribbon-faixa').scrollLeft > 40")
        faixa.evaluate("el => el.dispatchEvent(new WheelEvent('wheel', {deltaY: 100, shiftKey: true, bubbles: true, cancelable: true}))")
        assert page.evaluate('window.scrollY') == 0

        categoria(page, 'Inserir')
        # Os níveis são escolhas do submenu, sem três botões extras na faixa.
        for tipo in ['subsecao', 'subsubsecao', 'subsubsubsecao']:
            assert page.locator(f'#ribbon-editor [data-ribbon-target="inserir:{tipo}"]').count() == 0
        secao = page.locator('.ribbon-grupo[data-categoria="Inserir"] [data-ribbon-target="inserir:secao"]')
        for nivel, tipo in [(1, 'secao'), (2, 'subsecao'), (3, 'subsubsecao'), (4, 'subsubsubsecao')]:
            antes = page.evaluate('async () => (await window.__testeSvelte.obterMotor()).documento().blocks.length')
            secao.click()
            assert secao.get_attribute('aria-expanded') == 'true'
            assert page.locator('.foco-inserir-flyout [data-fly^="do:secao:"]').count() == 4
            page.locator(f'[data-fly="do:secao:{nivel}"]').click()
            page.wait_for_function("""async ({antes,tipo}) => {
                const blocos = (await window.__testeSvelte.obterMotor()).documento().blocks;
                return blocos.length === antes + 1 && blocos.some(b => b.tipo === tipo);
            }""", arg={'antes': antes, 'tipo': tipo})
            assert secao.get_attribute('aria-expanded') == 'false'
        page.locator('[data-ribbon-target="inserir:tabela"]').click()
        assert page.evaluate("document.documentElement.dataset.painelEsq === 'recolhido'")
        assert page.locator('[data-form=tabela]').is_visible()
        page.locator('[data-fly=close]').click()
        page.locator('[data-ribbon-target="inserir:linha-do-tempo"]').click()
        assert page.locator('[data-form=figura-linha-do-tempo]').is_visible()
        page.locator('[data-fly=close]').click()

        categoria(page, 'Início')
        page.locator('.ribbon-grupo[data-categoria="Início"] [data-ribbon-target="inserir:paragrafo"]').click()
        assert page.evaluate("document.documentElement.dataset.painelEsq === 'recolhido'")
        page.wait_for_selector('#paginas [contenteditable=true][data-campo]')
        page.evaluate("""() => {
            const campo = document.querySelector('#paginas [contenteditable=true][data-campo]');
            campo.focus(); campo.textContent = 'Texto para testar';
            campo.dispatchEvent(new InputEvent('input', {bubbles:true, inputType:'insertText', data:'Texto para testar'}));
        }""")
        selecionar_campo(page)
        assert page.locator('.ribbon-grupo', has_text='Formatação').count() == 0
        bold = page.locator('#fmt-barra [data-fmt="bold"]')
        bold.wait_for(state='visible')
        bold.click()
        page.wait_for_selector('#paginas [contenteditable=true] b')
        assert 'Texto para testar' in page.locator('#paginas [contenteditable=true] b').first.inner_text()
        page.locator('[data-ribbon-target="clipboard:copiar"]').click()
        page.wait_for_function("navigator.clipboard.readText().then(t => t.includes('Texto para testar'))")
        page.evaluate("navigator.clipboard.writeText('Novo trecho')")
        page.locator('[data-ribbon-target="clipboard:colar"]').click()
        page.wait_for_function("document.querySelector('#paginas').textContent.includes('Novo trecho')")

        # O editor agrupa a sessão de digitação inteira em um único checkpoint.
        undo = page.locator('[data-ribbon-target="#desfazer"]')
        assert not undo.is_disabled()
        undo.click()
        page.wait_for_function("!document.querySelector('#paginas').textContent.includes('Novo trecho')")
        page.locator('[data-ribbon-target="#refazer"]').click()
        page.wait_for_function("document.querySelector('#paginas').textContent.includes('Novo trecho')")
        assert not errors, errors
        print(f'OK: {audit} delegações, estados, 8 categorias, setas, inserção, formato, clipboard e desfazer reais.')
        browser.close()


if __name__ == '__main__':
    main()
