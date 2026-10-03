#!/usr/bin/env python3
"""Teste E2E do seletor/dropdown de cursos do ITA (na folha e no inspetor)."""
import importlib.util
from pathlib import Path
import sys

from playwright.sync_api import sync_playwright

RAIZ = Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location('cola_harness', Path(__file__).with_name('cola-navegador.py'))
h = importlib.util.module_from_spec(spec)
spec.loader.exec_module(h)


def testar_dropdown_curso():
    h.preparar_pagina()
    porta = h.porta_livre(8875, {8765, 8766})
    servidor = h.subir_servidor_arquivos(porta)

    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(executable_path=h.CHROME, args=['--no-sandbox'])
            try:
                page = browser.new_page()
                page.goto(f'http://127.0.0.1:{porta}/app.html', wait_until='domcontentloaded')
                page.wait_for_function("() => document.querySelector('#status')?.classList.contains('status-ok')")

                # Carregar perfil tg-ita com bloco pretextual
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

                # 1. Testar o menu flutuante ao focar/clicar no campo curso da Capa
                seletor_curso_capa = '#paginas [data-id="pre-ita"][data-campo="curso"]'
                page.locator(seletor_curso_capa).first.click()

                # Menu deve aparecer
                menu = page.locator('#menu-comodidades-campo')
                page.wait_for_function("() => { const m = document.querySelector('#menu-comodidades-campo'); return m && m.style.display !== 'none' && m.querySelectorAll('li').length === 6; }")
                print('Menu de comodidades de curso aberto com 6 opções!')

                # Selecionar "Curso de Engenharia Aeroespacial" clicando no segundo item
                opcao_aero = page.locator('#menu-comodidades-campo li').filter(has_text='Curso de Engenharia Aeroespacial')
                assert opcao_aero.count() == 1, 'Opção Aeroespacial não encontrada'
                opcao_aero.click()

                # Menu deve fechar
                page.wait_for_function("() => { const m = document.querySelector('#menu-comodidades-campo'); return !m || m.style.display === 'none'; }")

                # Verificar se o campo curso na Capa, Rosto e Ficha atualizou
                page.wait_for_function("""() => {
                    const campos = [...document.querySelectorAll('#paginas [data-id="pre-ita"][data-campo="curso"]')];
                    return campos.length >= 3 && campos.every(c => c.textContent.includes('Curso de Engenharia Aeroespacial'));
                }""")
                print('Curso de Engenharia Aeroespacial propagado para Capa, Rosto e Ficha!')

                # 2. Testar seleção pelo painel Inspetor
                page.locator('li[data-id="pre-ita"]').click()
                select_curso = page.locator('#pretextual-curso-select')
                page.wait_for_function("() => document.querySelector('#pretextual-curso-select') !== null")
                valor_select = select_curso.input_value()
                assert valor_select == 'Curso de Engenharia Aeroespacial', f'Select do inspetor incorreto: {valor_select}'
                print(f'Select do inspetor sincronizado com valor da folha: {valor_select}')

                # Mudar no Inspetor para "Curso de Engenharia de Computação"
                select_curso.select_option('Curso de Engenharia de Computação')

                # Verificar se a folha atualizou
                page.wait_for_function("""() => {
                    const campos = [...document.querySelectorAll('#paginas [data-id="pre-ita"][data-campo="curso"]')];
                    return campos.every(c => c.textContent.includes('Curso de Engenharia de Computação'));
                }""")
                print('Mudança no Inspetor para Computação propagada para as folhas!')

                # 3. Testar filtro ao digitar
                campo_curso = page.locator(seletor_curso_capa).first
                campo_curso.click()
                page.wait_for_function("() => { const m = document.querySelector('#menu-comodidades-campo'); return m && m.style.display !== 'none'; }")

                # Digitar "civil"
                campo_curso.fill('civil')
                page.wait_for_function("""() => {
                    const itens = document.querySelectorAll('#menu-comodidades-campo li');
                    return itens.length === 1 && itens[0].textContent.includes('Civil-Aeronáutica');
                }""")
                print('Filtro dinâmico ao digitar funcionou (1 opção para "civil")!')

                # Pressionar Enter para selecionar a opção filtrada
                page.keyboard.press('Enter')
                page.wait_for_function("""() => {
                    const campos = [...document.querySelectorAll('#paginas [data-id="pre-ita"][data-campo="curso"]')];
                    return campos.every(c => c.textContent.includes('Curso de Engenharia Civil-Aeronáutica'));
                }""")
                print('Seleção por teclado (Enter) funcionou perfeitamente!')

                # 4. Testar fechamento via Escape
                campo_curso.click()
                page.wait_for_function("() => { const m = document.querySelector('#menu-comodidades-campo'); return m && m.style.display !== 'none'; }")
                page.keyboard.press('Escape')
                page.wait_for_function("() => { const m = document.querySelector('#menu-comodidades-campo'); return !m || m.style.display === 'none'; }")
                print('Fechamento do menu com Escape funcionou!')

            finally:
                browser.close()
    finally:
        servidor.terminate()
        try: servidor.wait(timeout=3)
        except Exception: servidor.kill()


if __name__ == '__main__':
    testar_dropdown_curso()
    print('Todos os testes do seletor/dropdown de curso passaram com sucesso!')
