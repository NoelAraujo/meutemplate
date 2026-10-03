#!/usr/bin/env python3
"""Teste do tooltip ao ativar 'Realçar campos editáveis'."""
import importlib.util
from pathlib import Path
import sys

from playwright.sync_api import sync_playwright

RAIZ = Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location('cola_harness', Path(__file__).with_name('cola-navegador.py'))
h = importlib.util.module_from_spec(spec)
spec.loader.exec_module(h)


def testar_tooltip():
    h.preparar_pagina()
    porta = h.porta_livre(8870, {8765})
    servidor = h.subir_servidor_arquivos(porta)

    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(executable_path=h.CHROME, args=['--no-sandbox'])
            try:
                page = browser.new_page()
                page.goto(f'http://127.0.0.1:{porta}/app.html', wait_until='domcontentloaded')
                page.wait_for_function("() => document.querySelector('#status')?.classList.contains('status-ok')")

                # Carregar perfil tg-ita
                page.evaluate("""async () => {
                    const st = await import('/src/state.js');
                    const { blocks } = await import('/src/blocks/registry.js');
                    const pre = {
                        id: 'pre-ita',
                        tipo: 'pretextuais-ita',
                        dados: structuredClone(blocks['pretextuais-ita'].defaults),
                    };
                    st.carregarDocumento({ blocks: [pre], estilo: { id: 'tg-ita', versao: 1 } });
                    st.salvar();
                }""")
                page.reload(wait_until='domcontentloaded')
                page.wait_for_function("() => document.querySelector('#status')?.classList.contains('status-ok')")

                # Selecionar bloco pretextual para abrir inspetor
                page.locator('li[data-id="pre-ita"]').click()

                # Clicar em "Realçar campos editáveis"
                btn_realce = page.locator('[data-pretextual-destacar]')
                btn_realce.click()
                assert page.locator('html').get_attribute('data-pretextual-destaques') == 'todos'
                print('Modo Realçar campos editáveis ativado!')

                # Focar o título
                seletor_titulo = '#paginas [data-id="pre-ita"][data-campo="titulo"]'
                page.locator(seletor_titulo).first.hover()

                # Esperar o tooltip aparecer
                tooltip = page.locator('#tooltip-campo-editavel')
                page.wait_for_function("() => { const t = document.querySelector('#tooltip-campo-editavel'); return t && t.style.display !== 'none' && t.textContent.includes('Título do Trabalho'); }")
                conteudo = tooltip.text_content()
                assert 'Título do Trabalho' in conteudo, f'Tooltip com texto inesperado: {conteudo}'
                print(f'Tooltip exibido com sucesso: {conteudo}')

                # Hover em outro campo (ano)
                seletor_ano = '#paginas [data-id="pre-ita"][data-campo="ano"]'
                page.locator(seletor_ano).first.hover()
                page.wait_for_function("() => { const t = document.querySelector('#tooltip-campo-editavel'); return t && t.textContent.includes('20XX'); }")
                print(f'Tooltip do ano exibido com sucesso: {tooltip.text_content()}')

                # Desativar realce
                btn_realce.click()
                assert page.locator('html').get_attribute('data-pretextual-destaques') != 'todos'
                page.wait_for_function("() => { const t = document.querySelector('#tooltip-campo-editavel'); return !t || t.style.display === 'none' || t.style.opacity === '0'; }")
                print('Tooltip ocultado ao desativar o realce!')

            finally:
                browser.close()
    finally:
        servidor.terminate()
        try: servidor.wait(timeout=3)
        except Exception: servidor.kill()


if __name__ == '__main__':
    testar_tooltip()
    print('Teste de tooltip concluído com sucesso!')
