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
    botao = page.locator('.ribbon-categorias').get_by_role('button', name=nome, exact=True)
    if botao.get_attribute('aria-expanded') != 'true':
        botao.click()
    page.wait_for_function("""nome => {
        const faixa = document.querySelector('.ribbon-faixa');
        const primeiro = faixa.querySelector('.ribbon-grupo.iluminado');
        return primeiro?.dataset.categoria === nome &&
            (Math.abs(primeiro.getBoundingClientRect().left - faixa.getBoundingClientRect().left - 12) < 3 || faixa.scrollLeft >= faixa.scrollWidth - faixa.clientWidth - 2);
    }""", arg=nome)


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

        for nome in ['Arquivo', 'Início', 'Inserir', 'Layout', 'Revisão', 'Exibir', 'Aparência', 'IA']:
            categoria(page, nome)
            assert page.locator('.ribbon-grupo.iluminado').count() > 0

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
