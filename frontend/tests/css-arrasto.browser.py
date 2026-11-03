#!/usr/bin/env python3
"""Real mouse reorder through the editor's left block tree (SortableJS)."""
import importlib.util
import json
import sys
import tempfile
from pathlib import Path

from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve()
HELPER = HERE.with_name('css-camadas.browser.py')
SPEC = importlib.util.spec_from_file_location('css_camadas_helpers', HELPER)
H = importlib.util.module_from_spec(SPEC)
sys.modules[SPEC.name] = H
SPEC.loader.exec_module(H)

IDS = ['par-um', 'par-dois', 'par-tres']


def exigir(condicao, mensagem):
    if not condicao:
        raise AssertionError(mensagem)


def documento_tres_paragrafos():
    doc = H.documento('artbook')
    doc['blocks'] = [
        {'id': ident, 'tipo': 'paragrafo', 'dados': {
            'texto': texto,
        }}
        for ident, texto in zip(IDS, (
            'Primeiro parágrafo de teste para reordenar pela árvore real.',
            'Segundo parágrafo de teste para reordenar pela árvore real.',
            'Terceiro parágrafo de teste para reordenar pela árvore real.',
        ))
    ]
    return doc


def ordem_renderizada(page):
    return page.locator('#lista-blocos .pagina-blocos > li[data-id]').evaluate_all(
        "els => els.map(el => el.dataset.id)")


def executar():
    servidor, log, url = H.abrir_servidor()
    page_errors = []
    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(
                executable_path=H.CHROME,
                args=['--no-sandbox', '--font-render-hinting=none'],
                headless=True,
            )
            context = browser.new_context(
                viewport={'width': 1440, 'height': 1000},
                locale='pt-BR', timezone_id='America/Sao_Paulo',
            )
            page = context.new_page()
            page.set_default_timeout(15000)
            page.on('pageerror', lambda error: page_errors.append(str(error)))
            page.goto(url)
            page.evaluate("""([doc, pares]) => {
              localStorage.setItem('artbook-doc-v2', JSON.stringify(doc));
              localStorage.setItem('meutemplate-paginas-pares-v1', pares);
            }""", [documento_tres_paragrafos(), 'nao'])
            page.reload()
            H.esperar_estavel(page)

            lista = page.locator('#lista-blocos')
            cabecalho = lista.locator('.pagina-cabecalho').first
            cabecalho.wait_for(state='visible')
            cabecalho.hover()
            grupo = lista.locator('li.pagina-grupo').first
            page.wait_for_function("""() => {
              const el = document.querySelector('#lista-blocos li.pagina-grupo');
              return !!el && el.classList.contains('aberto');
            }""")

            encontrados = ordem_renderizada(page)
            exigir(encontrados == IDS, f'ordem inicial inesperada na árvore: {encontrados}')
            rows = [lista.locator(f'.pagina-blocos > li[data-id="{ident}"]') for ident in IDS]
            exigir(all(row.count() == 1 for row in rows), 'a árvore não contém os três parágrafos no mesmo grupo')

            # Use the product's own `.sem-animacao` class, not injected CSS or
            # the screenshot harness's animation/caret freeze.
            lista.evaluate("el => el.classList.add('sem-animacao')")
            transicoes = lista.evaluate("""el => {
              const grupo = el.querySelector('li.nivel > .filhos');
              const filho = grupo?.firstElementChild;
              return {
                grupo: grupo ? getComputedStyle(grupo).transitionProperty : null,
                filho: filho ? getComputedStyle(filho).transitionProperty : null,
                classe: el.classList.contains('sem-animacao'),
              };
            }""")
            exigir(transicoes['classe'] and transicoes['grupo'] == 'none' and transicoes['filho'] == 'none',
                   f'.sem-animacao não desliga as transições do mesmo estado: {transicoes}')
            # Capture this frame without adding any style overrides.
            with tempfile.NamedTemporaryFile(prefix='css-arrasto-', suffix='.png') as captura:
                page.screenshot(path=captura.name)

            # SortableJS uses forceFallback in this app. Start on the real drag
            # affordance and release below the last real paragraph row.
            inicio = rows[0].locator('> .ord').bounding_box()
            destino = rows[2].bounding_box()
            exigir(inicio is not None and destino is not None, 'não foi possível medir origem/destino do arrasto')
            x0 = inicio['x'] + inicio['width'] / 2
            y0 = inicio['y'] + inicio['height'] / 2
            x1 = destino['x'] + min(45, destino['width'] / 3)
            y1 = destino['y'] + destino['height'] * 0.88
            page.mouse.move(x0, y0)
            page.mouse.down()
            page.mouse.move(x0 + 8, y0 + 6, steps=5)
            page.wait_for_timeout(80)
            page.mouse.move(x1, y1, steps=24)
            page.wait_for_timeout(220)
            page.mouse.up()

            esperado = ['par-dois', 'par-tres', 'par-um']
            page.wait_for_function("""esperado => {
              const ordem = [...document.querySelectorAll('#lista-blocos .pagina-blocos > li[data-id]')]
                .map(el => el.dataset.id);
              return JSON.stringify(ordem) === JSON.stringify(esperado);
            }""", arg=esperado, timeout=12000)
            page.wait_for_timeout(500)
            ordem_arvore = ordem_renderizada(page)
            ordem_disco = page.evaluate("""() => {
              const doc = JSON.parse(localStorage.getItem('artbook-doc-v2') || '{}');
              return (doc.blocks || []).map(b => b.id).filter(id => id.startsWith('par-'));
            }""")
            exigir(ordem_arvore == esperado, f'a reordenação real não persistiu na árvore: {ordem_arvore}')
            exigir(ordem_disco == esperado, f'a reordenação real não persistiu no documento local: {ordem_disco}')

            # Check keyboard focus with an actual key event after the pointer
            # gesture; the selected tab and active element must both advance.
            tab = page.locator('#tab-estrutura')
            tab.focus()
            page.keyboard.press('ArrowDown')
            foco_teclado = page.evaluate("""() => ({
              id: document.activeElement?.id || '',
              selected: document.activeElement?.getAttribute('aria-selected') || '',
              tag: document.activeElement?.tagName || '',
            })""")
            exigir(foco_teclado['id'] == 'tab-inspetor' and foco_teclado['selected'] == 'true',
                   f'navegação de teclado não moveu o foco efetivo para Inspetor: {foco_teclado}')

            exigir(not page_errors, f'erros de página: {page_errors}')
            print(json.dumps({
                'ok': True,
                'ordem_inicial': encontrados,
                'ordem_arvore_apos_arrasto': ordem_arvore,
                'ordem_localStorage_apos_arrasto': ordem_disco,
                'transicoes_sem_animacao': transicoes,
                'foco_teclado_apos_arrasto': foco_teclado,
                'pageErrors': page_errors,
                'nota': 'arrasto feito com mouse pelo Sortable real; sem DOM reordenado diretamente.',
            }, ensure_ascii=False, indent=2))
            context.close()
            browser.close()
    finally:
        servidor.kill()
        log.close()


if __name__ == '__main__':
    try:
        executar()
    except Exception as erro:
        print(f'FALHA: {erro}', file=sys.stderr)
        raise
