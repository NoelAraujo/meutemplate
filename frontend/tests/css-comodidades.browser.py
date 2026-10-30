#!/usr/bin/env python3
"""Print/screen CSS behavior for the real TG ITA course-comodities menu."""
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


def estado_menu(page):
    return page.locator('#menu-comodidades-campo').evaluate("""el => ({
      display: getComputedStyle(el).display,
      ariaHidden: el.getAttribute('aria-hidden'),
      options: el.querySelectorAll('[role="option"]').length,
      rect: (() => { const r = el.getBoundingClientRect(); return {width:r.width,height:r.height}; })(),
    })""")


def documento_tg():
    doc = H.documento('tg-ita')
    doc['blocks'].append({
        'id': 'css-fase4-pretextual-tg',
        'tipo': 'pretextuais-ita',
        'dados': {
            'curso': '', 'titulo': 'Teste do menu de curso',
            'autores': ['Ana Silva'], 'ano': '2026', 'orientador': 'Prof. Teste',
            'temCoorientador': False, 'temDedicatoria': False,
            'temAgradecimentos': False, 'temEpigrafe': False, 'temErrata': False,
            'temListaFiguras': False, 'temListaTabelas': False,
            'temAbreviaturas': False, 'temSiglas': False, 'temSimbolos': False,
            'temFolhaRegistro': False, 'temApendice': False,
            'temAnexo': False, 'temGlossario': False,
        },
    })
    return doc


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
            }""", [documento_tg(), 'nao'])
            page.reload()
            H.esperar_estavel(page)

            campo = page.locator('#paginas [data-campo="curso"]').first
            campo.wait_for(state='attached')
            exigir(page.locator('#paginas [data-campo="curso"]').count() > 0,
                   'documento TG ITA não gerou campo de curso pré-textual')
            campo.focus()

            menu = page.locator('#menu-comodidades-campo')
            menu.wait_for(state='attached')
            page.wait_for_function("""() => {
              const el = document.querySelector('#menu-comodidades-campo');
              return !!el && el.getAttribute('aria-hidden') === 'false'
                && getComputedStyle(el).display !== 'none';
            }""")
            aberto = estado_menu(page)
            exigir(aberto['ariaHidden'] == 'false' and aberto['display'] != 'none',
                   f'menu não abriu visível ao focar o campo real: {aberto}')
            exigir(aberto['options'] > 0, f'menu abriu sem opções de curso: {aberto}')
            exigir(aberto['rect']['width'] > 0 and aberto['rect']['height'] > 0,
                   f'menu aberto não tem área visível: {aberto}')

            bloco = page.locator('#paginas .bloco').first
            exigir(page.locator('#paginas .bloco').count() > 0,
                   'fixture não contém bloco real para verificar estado de arrasto')
            bloco.evaluate("el => { el.dataset.arrasto = '1'; }")
            arrasto_tela = bloco.evaluate("""el => ({
              outlineStyle: getComputedStyle(el).outlineStyle,
              outlineWidth: getComputedStyle(el).outlineWidth,
            })""")
            exigir(arrasto_tela['outlineStyle'] != 'none',
                   f'bloco com data-arrasto não recebeu realce em tela: {arrasto_tela}')

            page.emulate_media(media='print')
            page.wait_for_timeout(50)
            menu_print = estado_menu(page)
            arrasto_print = bloco.evaluate("""el => ({
              outlineStyle: getComputedStyle(el).outlineStyle,
              outlineWidth: getComputedStyle(el).outlineWidth,
            })""")
            exigir(menu_print['display'] == 'none',
                   f'menu de curso visível em impressão: {menu_print}')
            exigir(arrasto_print['outlineStyle'] == 'none',
                   f'realce de arrasto chegou à impressão: {arrasto_print}')

            page.emulate_media(media='screen')
            page.wait_for_function("""() => {
              const el = document.querySelector('#menu-comodidades-campo');
              return !!el && el.getAttribute('aria-hidden') === 'false'
                && getComputedStyle(el).display !== 'none';
            }""")
            voltou = estado_menu(page)
            exigir(voltou['display'] != 'none' and voltou['ariaHidden'] == 'false',
                   f'menu não voltou a ficar visível ao retornar para tela: {voltou}')

            page.keyboard.press('Escape')
            page.wait_for_function("""() => {
              const el = document.querySelector('#menu-comodidades-campo');
              return !!el && el.getAttribute('aria-hidden') === 'true'
                && getComputedStyle(el).display === 'none';
            }""")
            fechado = estado_menu(page)
            exigir(fechado['display'] == 'none' and fechado['ariaHidden'] == 'true',
                   f'Escape não fechou o menu real: {fechado}')

            exigir(not page_errors, f'erros de página: {page_errors}')
            print(json.dumps({
                'ok': True,
                'menu_screen_aberto': aberto,
                'menu_print': menu_print,
                'menu_screen_reaberto': voltou,
                'menu_screen_fechado': fechado,
                'arrasto_screen': arrasto_tela,
                'arrasto_print': arrasto_print,
                'pageErrors': page_errors,
                'nota': 'data-arrasto=1 é estado visual simulado; não houve gesto real de arrastar.',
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
