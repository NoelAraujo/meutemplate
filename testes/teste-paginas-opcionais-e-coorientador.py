#!/usr/bin/env python3
"""Teste E2E de adição/remoção de co-orientador e controle de páginas opcionais."""
import importlib.util
from pathlib import Path
import sys

from playwright.sync_api import sync_playwright

RAIZ = Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location('cola_harness', Path(__file__).with_name('cola-navegador.py'))
h = importlib.util.module_from_spec(spec)
spec.loader.exec_module(h)


def testar_opcionais_e_coorientador():
    h.preparar_pagina()
    porta = h.porta_livre(8880, {8765, 8766})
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

                # 1. Testar Co-orientador inicialmente desativado (com botão de adicionar)
                btn_add_co = page.locator('.papel-pretextual-rosto [data-pretextual-act="adicionar-coorientador"]')
                assert btn_add_co.count() == 1, 'Botão de adicionar co-orientador não encontrado na folha de rosto'
                print('Botão "+ Adicionar co-orientador(a)" visível na Folha de Rosto inicial.')

                # Clicar para adicionar co-orientador
                btn_add_co.click()

                # Verificar se o campo coorientador apareceu e o botão remover '×' também
                page.wait_for_function("() => document.querySelector('.papel-pretextual-rosto [data-campo=\"coorientador\"]') !== null")
                page.wait_for_function("() => document.querySelector('.papel-pretextual-rosto [data-pretextual-act=\"remover-coorientador\"]') !== null")
                print('Campo e botão remover de co-orientador ativados com sucesso na folha de rosto!')

                # Preencher o coorientador
                campo_co = page.locator('.papel-pretextual-rosto [data-campo="coorientador"]')
                campo_co.fill('Prof. Dr. Roberto Coorientador')

                # Verificar se apareceu na Ficha Catalográfica e Folha de Aprovação
                page.wait_for_function("""() => {
                    const ficha = document.querySelector('.papel-pretextual-ficha')?.textContent || '';
                    const aprov = document.querySelector('.papel-pretextual-aprovacao')?.textContent || '';
                    return ficha.includes('Co-orientador(a): Prof. Dr. Roberto Coorientador')
                        && aprov.includes('Co-orientador(a)');
                }""")
                print('Co-orientador refletido na Ficha Catalográfica e Folha de Aprovação!')

                # Selecionar bloco pré-textual para abrir Inspetor e validar checkbox
                page.locator('li[data-id="pre-ita"]').click()
                chk_co = page.locator('input[data-key="temCoorientador"]')
                assert chk_co.is_checked(), 'Checkbox de co-orientador deveria estar marcada no Inspetor'
                print('Inspetor sincronizado: checkbox de co-orientador está marcada.')

                # Desmarcar co-orientador pelo Inspetor
                chk_co.uncheck()
                page.wait_for_function("() => document.querySelector('.papel-pretextual-rosto [data-pretextual-act=\"adicionar-coorientador\"]') !== null")
                page.wait_for_function("""() => {
                    const ficha = document.querySelector('.papel-pretextual-ficha')?.textContent || '';
                    const aprov = document.querySelector('.papel-pretextual-aprovacao')?.textContent || '';
                    return !ficha.includes('Co-orientador(a):') && !aprov.includes('Co-orientador(a)');
                }""")
                print('Co-orientador desmarcado com sucesso via Inspetor!')

                # 2. Testar páginas opcionais (Dedicatória, Agradecimentos, Epígrafe)
                # Escutar eventos de diagnóstico do navegador
                page.evaluate("""() => {
                    window.__logsDiagnostico = [];
                    window.addEventListener('artbook:diagnostico', (e) => {
                        window.__logsDiagnostico.push(e.detail);
                    });
                }""")

                # Inicialmente todas as 3 estão presentes
                assert page.locator('.papel-pretextual-dedicatoria').count() == 1
                assert page.locator('.papel-pretextual-agradecimentos').count() == 1
                assert page.locator('.papel-pretextual-epigrafe').count() == 1
                print('Páginas opcionais (Dedicatória, Agradecimentos, Epígrafe) presentes por padrão.')

                logs_iniciais = page.evaluate("""() => {
                    const ultimos = window.__logsDiagnostico || [];
                    return ultimos.filter(l => l.area === 'pretextual' || l.area === 'paginador');
                }""")
                print("Logs iniciais de pré-textuais e paginação:")
                for l in logs_iniciais[-2:]:
                    print("  ->", l)

                # Desativar Dedicatória pelo botão "Ocultar página" na própria folha
                btn_ocultar_ded = page.locator('.papel-pretextual-dedicatoria [data-pretextual-act="desativar-dedicatoria"]')
                btn_ocultar_ded.click()

                # Verificar se Dedicatória sumiu do documento
                page.wait_for_function("() => document.querySelector('.papel-pretextual-dedicatoria') === null")
                print('Dedicatória ocultada com sucesso via botão na folha!')

                logs_apos_ded = page.evaluate("""() => {
                    const ultimos = window.__logsDiagnostico || [];
                    return ultimos.filter(l => l.area === 'pretextual' || l.area === 'paginador');
                }""")
                print("Logs após ocultar dedicatória:")
                for l in logs_apos_ded[-4:]:
                    print("  ->", l)

                # Verificar se o checkbox no Inspetor agora está desmarcado
                chk_ded = page.locator('input[data-key="temDedicatoria"]')
                assert not chk_ded.is_checked(), 'Checkbox da dedicatória deveria estar desmarcada'

                # Desativar Epígrafe pelo checkbox do Inspetor
                chk_epi = page.locator('input[data-key="temEpigrafe"]')
                chk_epi.uncheck()
                page.wait_for_function("() => document.querySelector('.papel-pretextual-epigrafe') === null")
                print('Epígrafe desativada com sucesso via Inspetor!')

                logs_apos_epi = page.evaluate("""() => {
                    const ultimos = window.__logsDiagnostico || [];
                    return ultimos.filter(l => l.area === 'pretextual' || l.area === 'paginador');
                }""")
                print("Logs após desativar epígrafe no Inspetor:")
                for l in logs_apos_epi[-4:]:
                    print("  ->", l)

                # Inspecionar as páginas presentes no DOM e seus fólios
                paginas_dom = page.evaluate("""() => {
                    return [...document.querySelectorAll('.papel')].map(p => ({
                        pagina: p.dataset.pagina,
                        classes: p.className,
                        ariaLabel: p.querySelector('article')?.getAttribute('aria-label') || '',
                        folio: p.querySelector('.folio .simples')?.textContent || '',
                        textoPreview: (p.textContent || '').replace(/\\s+/g, ' ').slice(0, 40),
                    }));
                }""")
                print("Páginas no DOM após ocultar Dedicatória e Epígrafe:")
                for p_info in paginas_dom:
                    print("  [DOM Sheet]", p_info)

                # Reativar Dedicatória pelo Inspetor
                chk_ded.check()
                page.wait_for_function("() => document.querySelector('.papel-pretextual-dedicatoria') !== null")
                print('Dedicatória reativada com sucesso via Inspetor!')

            finally:
                browser.close()
    finally:
        servidor.terminate()
        try: servidor.wait(timeout=3)
        except Exception: servidor.kill()


if __name__ == '__main__':
    testar_opcionais_e_coorientador()
    print('Todos os testes de co-orientador e páginas opcionais passaram com sucesso!')
