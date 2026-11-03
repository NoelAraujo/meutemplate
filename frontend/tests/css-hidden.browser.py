#!/usr/bin/env python3
"""Browser regression checks for the global `[hidden]` CSS contract.

Uses the live frontend CSS and the isolated Vite bootstrap from
`css-camadas.browser.py`. A failing assertion exits nonzero.
"""
import importlib.util
import json
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve()
HELPER = HERE.with_name('css-camadas.browser.py')
SPEC = importlib.util.spec_from_file_location('css_camadas_helpers', HELPER)
H = importlib.util.module_from_spec(SPEC)
sys.modules[SPEC.name] = H
SPEC.loader.exec_module(H)


def exigir(condicao, mensagem):
    if not condicao:
        raise AssertionError(mensagem)


def verificar_hidden(page, etapa):
    resultado = page.evaluate("""() => {
      const ocultos = [...document.querySelectorAll('[hidden]:not([hidden="until-found" i])')]
        .map(el => ({tag: el.tagName, id: el.id, cls: String(el.className || ''),
          display: getComputedStyle(el).display}));
      const excecao = [...document.querySelectorAll('[hidden="until-found" i]')].map(el => ({
        id: el.id, display: getComputedStyle(el).display,
        contentVisibility: getComputedStyle(el).contentVisibility,
      }));
      return {ocultos, excecao};
    }""")
    errados = [el for el in resultado['ocultos'] if el['display'] != 'none']
    exigir(not errados, f'{etapa}: elementos [hidden] visíveis: {errados[:8]}')
    return resultado


def executar():
    servidor, log, url = H.abrir_servidor()
    page_errors = []
    etapas = []
    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=H.CHROME,
                                         args=['--no-sandbox', '--font-render-hinting=none'],
                                         headless=True)
            context = browser.new_context(viewport={'width': 1440, 'height': 1000},
                                          locale='pt-BR', timezone_id='America/Sao_Paulo')
            page = context.new_page()
            page.on('pageerror', lambda error: page_errors.append(str(error)))
            # Self-host fixture: no cloud request leaves the local browser.
            page.route('**/api/cloud/v1/capacidades', lambda route: route.fulfill(
                status=200, content_type='application/json', body='{"capacidades":[]}'))
            page.goto(url)
            H.preparar(page, 'artbook', 'nao')
            page.wait_for_selector('#tab-estrutura[role="tab"]')

            # Layered author-important declaration plus inline normal style:
            # the global important rule must keep hidden content out of view.
            page.evaluate("""() => {
              const style = document.createElement('style');
              style.textContent = '@layer componentes { #fixture-hidden { display:block !important } }';
              document.head.append(style);
              const fixture = document.createElement('div');
              fixture.id = 'fixture-hidden'; fixture.hidden = true;
              fixture.setAttribute('style', 'display:block');
              fixture.textContent = 'fixture'; document.body.append(fixture);
              const untilFound = document.createElement('div');
              untilFound.id = 'fixture-until-found'; untilFound.setAttribute('hidden', 'until-found');
              document.body.append(untilFound);
            }""")
            valores = page.evaluate("""() => ({
              hidden: getComputedStyle(document.querySelector('#fixture-hidden')).display,
              untilDisplay: getComputedStyle(document.querySelector('#fixture-until-found')).display,
              untilContentVisibility: getComputedStyle(document.querySelector('#fixture-until-found')).contentVisibility,
            })""")
            exigir(valores['hidden'] == 'none', f'hidden + importante em camada deve ocultar; recebido {valores}')
            exigir(valores['untilDisplay'] == 'block', f'until-found deve ser excluído da regra global: {valores}')
            exigir(valores['untilContentVisibility'] == 'hidden',
                   f'until-found deve manter content-visibility:hidden do navegador: {valores}')
            etapas.append('fixture hidden/until-found')
            verificar_hidden(page, 'fixture inicial')

            page.locator('#fixture-hidden').evaluate('(el) => el.removeAttribute("hidden")')
            display_visivel = page.locator('#fixture-hidden').evaluate('(el) => getComputedStyle(el).display')
            exigir(display_visivel == 'block',
                   f'remover hidden deve revelar fixture apesar do inline normal; display={display_visivel}')
            etapas.append('fixture revelada')

            # The three visible left-panel tabs each use the native hidden property.
            # Inserir keeps its hidden tab and panel: `criarPaleta` registers the insertion commands there.
            verificar_hidden(page, 'estrutura inicial')
            for aba in ('inspetor', 'aparencia', 'estrutura'):
                page.locator(f'#tab-{aba}').click()
                page.wait_for_function("aba => document.querySelector(`#aba-${aba}`)?.hidden === false", arg=aba)
                estado = page.evaluate("""aba => ({
                  ativo: document.querySelector(`#tab-${aba}`).getAttribute('aria-selected'),
                  display: getComputedStyle(document.querySelector(`#aba-${aba}`)).display,
                  hiddenVisiveis: [...document.querySelectorAll('[hidden]:not([hidden="until-found" i])')]
                    .filter(el => getComputedStyle(el).display !== 'none')
                    .map(el => ({id: el.id, cls: String(el.className || ''), display: getComputedStyle(el).display})),
                })""", aba)
                exigir(estado['ativo'] == 'true', f'aba {aba} não ficou selecionada: {estado}')
                exigir(estado['display'] != 'none', f'aba {aba} segue invisível: {estado}')
                exigir(not estado['hiddenVisiveis'], f'aba {aba}: [hidden] visíveis: {estado["hiddenVisiveis"][:8]}')
                etapas.append(f'aba {aba}')

            # Select a real block where available, then verify its editor can be
            # shown through the real Inspetor tab and all hidden descendants stay hidden.
            primeiro_bloco = page.locator('#lista-blocos > li').first
            if primeiro_bloco.count():
                primeiro_bloco.click()
                page.locator('#tab-inspetor').click()
                page.wait_for_timeout(150)
                exigir(page.locator('#aba-inspetor').evaluate('(el) => !el.hidden'),
                       'seleção de bloco não deixou o inspetor visível')
                etapas.append('seleção de bloco/inspetor')
            verificar_hidden(page, 'após seleção')

            # Exercise the actual scientific-generator dialog and its hidden
            # preview pane. The route above returns an empty self-host catalog.
            botao_gerador = page.locator('button[data-gerador-figuras]')
            botao_gerador.wait_for(state='visible', timeout=10000)
            botao_gerador.click()
            dialogo = page.locator('dialog.nuvem-dialogo')
            dialogo.wait_for(state='attached', timeout=5000)
            page.wait_for_function("""() => {
              const d = document.querySelector('dialog.nuvem-dialogo');
              return !!d && d.open && getComputedStyle(d).display !== 'none'
                && d.getBoundingClientRect().width > 0 && d.getBoundingClientRect().height > 0;
            }""")
            pre = dialogo.locator('[data-previa-bloco]')
            exigir(pre.evaluate('(el) => el.hidden && getComputedStyle(el).display === "none"'),
                   'descendente [hidden] do diálogo está visível')
            verificar_hidden(page, 'diálogo aberto')
            dialogo.locator('[data-aba="bloco"]').click()
            exigir(pre.evaluate('(el) => !el.hidden && getComputedStyle(el).display !== "none"'),
                   'alternar para Bloco não revelou o preview')
            dialogo.locator('[data-aba="documento"]').click()
            exigir(pre.evaluate('(el) => el.hidden && getComputedStyle(el).display === "none"'),
                   'retornar a Documento não ocultou o preview de bloco')
            verificar_hidden(page, 'diálogo alternado')

            dialogo.locator('[data-fechar]').click()
            page.wait_for_function("!document.querySelector('dialog.nuvem-dialogo')?.open")
            foco = page.evaluate("""() => ({
              existe: !!document.activeElement,
              dentroDoDialogo: !!document.querySelector('dialog.nuvem-dialogo')?.contains(document.activeElement),
              id: document.activeElement?.id || '',
            })""")
            exigir(not foco['dentroDoDialogo'], f'foco permaneceu preso após fechar diálogo: {foco}')
            etapas.append('diálogo showModal/descendentes/fechamento e foco')
            verificar_hidden(page, 'final')

            if page_errors:
                raise AssertionError(f'erros de página: {page_errors}')
            context.close()
            browser.close()
    finally:
        servidor.kill()
        log.close()
    print(json.dumps({'ok': True, 'etapas': etapas, 'pageErrors': page_errors}, ensure_ascii=False, indent=2))


if __name__ == '__main__':
    try:
        executar()
    except Exception as erro:
        print(f'FALHA: {erro}', file=sys.stderr)
        raise
