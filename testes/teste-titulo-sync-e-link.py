#!/usr/bin/env python3
"""Teste automatizado para verificar:
1. Edição síncrona do título com acentos/composição IME sem multiplicação de cópias.
2. Entrada na sala via URL compartilhada (?cola=...&projeto=...&sinalizacao=...).
3. Diagnóstico e logs de conexão e preservação da URL em caso de sinalizador indisponível.
"""
import importlib.util
from pathlib import Path
import sys

from playwright.sync_api import sync_playwright

RAIZ = Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location('cola_harness', Path(__file__).with_name('cola-navegador.py'))
h = importlib.util.module_from_spec(spec)
spec.loader.exec_module(h)


def testar_sync_titulo_e_link():
    h.preparar_pagina()
    porta = h.porta_livre(8850, {8765})
    porta_sig = h.porta_livre(9150, {8765, porta})
    servidor = h.subir_servidor_arquivos(porta)
    sinalizador = h.subir_sinalizador(porta_sig)

    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(executable_path=h.CHROME, args=['--no-sandbox'])
            try:
                # 1. Abrir host e configurar perfil tg-ita
                contexto_a = browser.new_context()
                a = contexto_a.new_page()
                a.goto(f'http://127.0.0.1:{porta}/app.html', wait_until='domcontentloaded')
                a.wait_for_function("() => document.querySelector('#status')?.classList.contains('status-ok')")

                # Ativar perfil tg-ita com bloco de pré-textuais
                a.evaluate("""async () => {
                    const st = await import('/src/state.js');
                    const { blocks } = await import('/src/blocks/registry.js');
                    const pre = {
                        id: 'pre-ita',
                        tipo: 'pretextuais-ita',
                        dados: structuredClone(blocks['pretextuais-ita'].defaults),
                    };
                    pre.dados.titulo = 'Título Inicial';
                    st.carregarDocumento({ blocks: [pre], estilo: { id: 'tg-ita', versao: 1 } });
                    st.salvar();
                }""")
                a.reload(wait_until='domcontentloaded')
                a.wait_for_function("() => document.querySelector('#status')?.classList.contains('status-ok')")

                # 2. Criar sala e obter convite
                convite = a.evaluate("url => window.__artbookCollab.criarSala(url)", f'ws://127.0.0.1:{porta_sig}')
                link = convite['link']
                assert '?cola=' in link and '&sinalizacao=' in link, f'Link inválido: {link}'
                print(f'Convite criado: {link}')

                # 3. Abrir par remoto usando o link do convite
                contexto_b = browser.new_context()
                b = contexto_b.new_page()
                b.goto(link, wait_until='domcontentloaded')

                # Esperar ambos estarem conectados e editáveis
                a.wait_for_function("() => window.__artbookCollab?.estado().pares >= 1")
                b.wait_for_function("() => window.__artbookCollab?.estado().editavel === true")
                print('Ambos pares conectados com sucesso!')

                # 4. Digitar título na Capa simulando evento de composição IME / acentuação
                seletor_titulo = '#paginas [data-id="pre-ita"][data-campo="titulo"]'
                el_titulo = a.locator(seletor_titulo).first
                el_titulo.click()

                # Simula composição de texto acentuado: "MELHOR TÍTULO DE GRADUAÇÃO"
                texto_novo = "MELHOR TÍTULO DE GRADUAÇÃO"
                a.evaluate("""([sel, texto]) => {
                    const el = document.querySelector(sel);
                    el.focus();
                    el.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
                    el.textContent = texto;
                    el.dispatchEvent(new Event('input', { bubbles: true }));
                    el.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, data: texto }));
                    el.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
                }""", [seletor_titulo, texto_novo])

                # Esperar sincronizar no par B
                b.wait_for_function("""texto => {
                    const els = [...document.querySelectorAll('#paginas [data-id="pre-ita"][data-campo="titulo"]')];
                    return els.length > 0 && els[0].textContent.trim() === texto;
                }""", arg=texto_novo)

                # Verificar se NÃO gerou múltiplas cópias no par B
                titulos_b = b.evaluate("""() => {
                    const els = [...document.querySelectorAll('#paginas [data-id="pre-ita"][data-campo="titulo"]')];
                    return els.map(e => e.textContent.trim());
                }""")
                for i, t in enumerate(titulos_b):
                    assert t == texto_novo, f'Elemento {i} tem texto incorreto ou duplicado: {t!r}'
                print(f'Verificado: {len(titulos_b)} elementos espelhados no par B possuem exatamente "{texto_novo}".')

                # Verificar estado interno de blocks no par B
                titulo_estado = b.evaluate("""async () => {
                    const st = await import('/src/state.js');
                    return st.blocoPorId('pre-ita').dados.titulo;
                }""")
                assert titulo_estado == texto_novo, f'Estado do bloco tem duplicação: {titulo_estado!r}'
                print('Estado interno do bloco verificado sem duplicações!')

                # 5. Testar tentativa de convite com sinalizador offline e preservação da URL
                contexto_c = browser.new_context()
                c = contexto_c.new_page()
                link_porta_fechada = f'http://127.0.0.1:{porta}/app.html?cola=sala-fantasma&projeto=artbook-sala-fantasma&sinalizacao=ws://127.0.0.1:9999'
                c.goto(link_porta_fechada, wait_until='domcontentloaded')
                # Esperar notificação de falha na sala
                c.wait_for_selector('.status-offline, .status-erro', timeout=10000)
                # Verificar se a URL NÃO foi apagada
                url_atual = c.url
                assert 'cola=sala-fantasma' in url_atual, f'URL do convite foi apagada após erro: {url_atual}'
                print('Verificado: URL preservada após falha de conexão com sinalizador!')

                # Verificar diagnósticos registrados
                logs = c.evaluate("() => window.artbookDiagnosticos.listar()")
                logs_cola = [l for l in logs if l.get('area') in ('cola', 'sinalizacao', 'cola-figuras')]
                assert any(l.get('evento') == 'lendo-convite' for l in logs_cola), f'Não registrou lendo-convite: {logs}'
                print(f'Diagnósticos de convite e sinalização registrados com sucesso: {logs_cola}')

            finally:
                browser.close()
    finally:
        for processo in (servidor, sinalizador):
            processo.terminate()
            try:
                processo.wait(timeout=3)
            except Exception:
                processo.kill()


if __name__ == '__main__':
    testar_sync_titulo_e_link()
    print('Todos os testes de sync de título e link passaram com sucesso!')
