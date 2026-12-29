#!/usr/bin/env python3
"""filepath: web/testes/reconstrucao-svelte/testes-isolados.py
Bateria isolada da montagem híbrida (casca Svelte + motor Vanilla), sem backend.

Cobertura (8 cenários):
  1. Montagem estrutural: barra, painel de abas, paleta, inspetor e folha
  2. Abas do painel esquerdo (clique + navegação por teclado)
  3. Inserção de bloco pela paleta
  4. Edição real na folha (editar.js) preservando o texto
  5. Undo/Redo real na folha (state.js)
  6. Troca de perfil do documento (data-perfil-documento/composicao)
  7. Multipaginação (capítulos abrem páginas)
  8. Self-host sem interface de conta (a fronteira aberto × nuvem, no navegador)

Nota: a versão anterior desta suíte exercitava a UI simplificada pré-híbrida
(BarraSuperior/PainelLateral), removida do projeto. Os cenários de VOIP também
saíram: a funcionalidade foi descartada em CHECKPOINTS.md (Etapas F e G).
Persistência real contra o backend é coberta por `testes-backend-real.py`.
"""
import os
import sys
import time
import subprocess
import threading
from pathlib import Path
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

AQUI = Path(__file__).resolve().parent
FRONTEND = AQUI.parents[1] / 'frontend'
DIST = FRONTEND / 'dist'
PORTA = None


def build_producao():
    print("🔨 [1/3] Compilando frontend Svelte 5 com Vite...")
    cmd = ["npx", "vite", "build"]
    res = subprocess.run(cmd, cwd=FRONTEND, capture_output=True, text=True)
    if res.returncode != 0:
        print(f"❌ Erro na compilação do Vite:\n{res.stderr}")
        sys.exit(1)
    print("   Compilação concluída com sucesso em dist/")


class ServidorSilencioso(SimpleHTTPRequestHandler):
    def log_message(self, format, *args):
        pass


def iniciar_servidor():
    global PORTA
    os.chdir(DIST)
    httpd = ThreadingHTTPServer(('127.0.0.1', 0), ServidorSilencioso)
    PORTA = httpd.server_address[1]
    t = threading.Thread(target=httpd.serve_forever, daemon=True)
    t.start()
    return httpd


def esperar_visivel(page, selector, timeout=5000):
    page.wait_for_selector(selector, state='visible', timeout=timeout)


def capturar_erros(page):
    erros = []
    page.on('console', lambda msg: erros.append(msg.text) if msg.type == 'error' else None)
    page.on('pageerror', lambda err: erros.append(str(err)))
    return erros


def screenshot_em_falha(page, nome):
    try:
        caminho = AQUI / f'falha-{nome}.png'
        page.screenshot(path=str(caminho))
        print(f"   📸 Screenshot salva em {caminho}")
    except Exception as e:
        print(f"   ⚠️ Não foi possível salvar screenshot: {e}")


def trocar_perfil(page, perfil):
    page.evaluate(
        """(perfil) => {
             const el = document.querySelector('#estilo-documento');
             el.value = perfil;
             el.dispatchEvent(new Event('change', { bubbles: true }));
           }""",
        perfil,
    )


def painel_ativo(page, painel_id):
    """Um painel está ativo quando não tem o atributo `hidden`."""
    return page.evaluate("(id) => !document.getElementById(id).hidden", painel_id)


def editar_primeiro_paragrafo(page, texto):
    return page.evaluate(
        """(texto) => {
             const par = document.querySelector('#paginas [contenteditable="true"]');
             if (!par) return false;
             par.textContent = texto;
             par.dispatchEvent(new Event('input', { bubbles: true }));
             return true;
           }""",
        texto,
    )


def texto_do_primeiro_paragrafo(page):
    return page.locator('#paginas [contenteditable="true"]').first.inner_text()


def rodar_bateria_testes():
    from playwright.sync_api import sync_playwright

    print(f"🧪 [2/3] Iniciando bateria de testes no Chromium (Porta {PORTA})...")
    resultados = []

    chrome_path = os.environ.get('CHROME', '/usr/bin/google-chrome')
    with sync_playwright() as p:
        browser = p.chromium.launch(
            headless=True,
            executable_path=chrome_path,
            args=['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage']
        )
        page = browser.new_page()
        erros = capturar_erros(page)
        page.goto(f"http://127.0.0.1:{PORTA}/")
        page.wait_for_function('window.__artbook && document.querySelector("#paleta button")')
        page.wait_for_selector('.papel', timeout=10000)

        # ------------------------------------------------------------------
        # CENÁRIO 1: montagem estrutural
        # ------------------------------------------------------------------
        print("\n   [Cenário 1] Montagem da casca Svelte + folha Vanilla...")
        try:
            esperar_visivel(page, ".barra")
            esperar_visivel(page, ".painel-tabs")
            # Paleta e inspetor existem sempre; só a aba ativa fica visível.
            passou = (page.locator("#paleta").count() == 1
                      and page.locator("#inspetor").count() == 1
                      and page.locator("#lista-blocos").count() == 1
                      and page.locator(".papel").count() >= 1)
        except Exception as e:
            print(f"   ❌ Falha: {e}")
            screenshot_em_falha(page, "cenario1")
            passou = False
        print(f"   {'✅' if passou else '❌'} Cenário 1: Estrutura base montada.")
        resultados.append(("Montagem Estrutural (Barra, Abas, Folha)", passou))

        # ------------------------------------------------------------------
        # CENÁRIO 2: abas (clique e teclado)
        # ------------------------------------------------------------------
        print("\n   [Cenário 2] Troca de abas por clique e por teclado...")
        try:
            page.locator('#tab-inserir').evaluate('(b) => b.click()')
            inserir_ok = painel_ativo(page, 'aba-inserir') and not painel_ativo(page, 'aba-inspetor')

            # O botão Estrutura deu lugar a Sumário, Blocos, Figuras e Páginas, no mesmo painel.
            page.click('#tab-paginas')
            estrutura_ok = painel_ativo(page, 'aba-estrutura') and not painel_ativo(page, 'aba-inserir')

            page.locator('#tab-paginas').press('ArrowRight')
            # O botão Inserir saiu do menu lateral: a seta vai de Páginas para Inspetor.
            teclado_ok = page.locator('#tab-inspetor').get_attribute('aria-selected') == 'true'

            inspetor_ok = (painel_ativo(page, 'aba-inspetor')
                           and page.locator('#tab-inspetor').get_attribute('aria-selected') == 'true')
            passou = inserir_ok and estrutura_ok and teclado_ok and inspetor_ok
        except Exception as e:
            print(f"   ❌ Falha: {e}")
            screenshot_em_falha(page, "cenario2")
            passou = False
        print(f"   {'✅' if passou else '❌'} Cenário 2: Abas consistentes.")
        resultados.append(("Abas do Painel (clique + teclado)", passou))

        # ------------------------------------------------------------------
        # CENÁRIO 3: inserção pela paleta
        # ------------------------------------------------------------------
        print("\n   [Cenário 3] Inserção de parágrafo pela paleta...")
        qtd_inicial = qtd_final = 0
        try:
            page.locator('#tab-inserir').evaluate('(b) => b.click()')
            qtd_inicial = page.locator('#paginas [contenteditable="true"]').count()
            page.locator('#paleta button').filter(has_text='Parágrafo').first.click()
            page.wait_for_timeout(700)
            qtd_final = page.locator('#paginas [contenteditable="true"]').count()
            passou = qtd_final == qtd_inicial + 1
        except Exception as e:
            print(f"   ❌ Falha: {e}")
            screenshot_em_falha(page, "cenario3")
            passou = False
        print(f"   {'✅' if passou else '❌'} Cenário 3: Parágrafo inserido ({qtd_inicial} → {qtd_final}).")
        resultados.append(("Inserção de Bloco pela Paleta", passou))

        # ------------------------------------------------------------------
        # CENÁRIO 4: edição real na folha
        # ------------------------------------------------------------------
        print("\n   [Cenário 4] Edição real na folha (editar.js)...")
        texto_editado = f"TEXTO EDITADO {int(time.time())}"
        try:
            aplicou = editar_primeiro_paragrafo(page, texto_editado)
            if not aplicou:
                raise Exception('sem paragrafo editavel')
            page.wait_for_timeout(1200)  # debounce do editar.js + repaginação
            passou = texto_editado in texto_do_primeiro_paragrafo(page)
        except Exception as e:
            print(f"   ❌ Falha: {e}")
            screenshot_em_falha(page, "cenario4")
            passou = False
        print(f"   {'✅' if passou else '❌'} Cenário 4: Texto editado persistiu na folha.")
        resultados.append(("Edição Real na Folha (editar.js)", passou))

        # ------------------------------------------------------------------
        # CENÁRIO 5: undo/redo real
        # ------------------------------------------------------------------
        print("\n   [Cenário 5] Undo/Redo real na folha (Ctrl+Z / Ctrl+Y)...")
        texto_undo = f"TEXTO UNDO {int(time.time())}"
        try:
            editar_primeiro_paragrafo(page, texto_undo)
            page.wait_for_timeout(1200)

            page.keyboard.press('Control+z')
            page.wait_for_timeout(700)
            undo_ok = texto_undo not in texto_do_primeiro_paragrafo(page)

            page.keyboard.press('Control+y')
            page.wait_for_timeout(700)
            redo_ok = texto_undo in texto_do_primeiro_paragrafo(page)
            passou = undo_ok and redo_ok
        except Exception as e:
            print(f"   ❌ Falha: {e}")
            screenshot_em_falha(page, "cenario5")
            passou = False
        print(f"   {'✅' if passou else '❌'} Cenário 5: Undo/Redo preservou estado.")
        resultados.append(("Undo/Redo Real na Folha", passou))

        # ------------------------------------------------------------------
        # CENÁRIO 6: perfil do documento
        # ------------------------------------------------------------------
        print("\n   [Cenário 6] Troca de perfil Artbook ↔ TG ITA...")
        try:
            trocar_perfil(page, 'tg-ita')
            page.wait_for_timeout(700)
            perfil = page.evaluate("() => document.documentElement.dataset.perfilDocumento")
            composicao = page.evaluate("() => document.documentElement.dataset.composicao")

            trocar_perfil(page, 'artbook')
            page.wait_for_timeout(500)
            volta = page.evaluate("() => document.documentElement.dataset.perfilDocumento")
            passou = perfil == 'tg-ita' and composicao == 'uma-coluna' and volta == 'artbook'
        except Exception as e:
            print(f"   ❌ Falha: {e}")
            screenshot_em_falha(page, "cenario6")
            passou = False
        print(f"   {'✅' if passou else '❌'} Cenário 6: Perfil aplicado ({perfil} → {volta}).")
        resultados.append(("Perfil do Documento (Artbook ↔ TG ITA)", passou))

        # ------------------------------------------------------------------
        # CENÁRIO 7: multipaginação
        # ------------------------------------------------------------------
        print("\n   [Cenário 7] Multipaginação: capítulos abrem páginas...")
        paginas_inicial = paginas_final = 0
        try:
            if not page.locator('#paleta').is_visible():
                page.locator('#tab-inserir').evaluate('(b) => b.click()')
            paginas_inicial = page.locator('.papel').count()
            for _ in range(3):
                page.locator('#paleta button[data-tipo="capitulo"]').first.click()
                page.wait_for_timeout(400)
            page.wait_for_timeout(500)
            paginas_final = page.locator('.papel').count()
            passou = paginas_final > paginas_inicial
        except Exception as e:
            print(f"   ❌ Falha: {e}")
            screenshot_em_falha(page, "cenario7")
            passou = False
        print(f"   {'✅' if passou else '❌'} Cenário 7: Motor paginou ({paginas_inicial} → {paginas_final}).")
        resultados.append(("Multipaginação (motor Vanilla)", passou))

        # ------------------------------------------------------------------
        # CENÁRIO 8: a fronteira aberto × nuvem, no NAVEGADOR
        #
        # O build self-host não tem interface de conta: o ponto de extensão da
        # barra (`#conta-editor-svelte`) recebe o stub VAZIO. Este cenário é a
        # prova no navegador de que remover a conta não deixou UI órfã nem
        # quebrou o boot (docs/arquitetura/PLANO-OPEN-CORE.md §5.4).
        #
        # O fluxo de login/checkout saiu daqui: ele era simulado e agora vive no
        # repo privado (meutemplate-enterprise), que tem contas de verdade.
        # ------------------------------------------------------------------
        print("\n   [Cenário 8] Self-host não oferece conta nem plano...")
        try:
            conta = page.locator('#conta-editor-svelte')
            conta.wait_for(state='attached', timeout=8000)
            sobra = (conta.inner_text() or '').strip()
            botoes = conta.locator('button').count()
            # Nenhuma palavra de cobrança em lugar nenhum da página.
            html = page.content().lower()
            proibidas = [termo for termo in ('assinar', 'checkout', 'pix', 'mensalidade')
                         if termo in html]
            passou = sobra == '' and botoes == 0 and not proibidas
            if not passou:
                print(f"      slot de conta: texto={sobra!r} botões={botoes} proibidas={proibidas}")
        except Exception as e:
            print(f"   ❌ Falha: {e}")
            screenshot_em_falha(page, "cenario8")
            passou = False
        print(f"   {'✅' if passou else '❌'} Cenário 8: Sem conta, sem plano, editor inteiro.")
        resultados.append(("Self-host sem interface de conta", passou))

        if erros:
            print("\n⚠️ Erros de console capturados:")
            for err in erros[:20]:
                print(f"   • {err}")

        browser.close()

    return resultados


def main():
    build_producao()
    servidor = iniciar_servidor()
    time.sleep(0.5)

    try:
        resultados = rodar_bateria_testes()
    finally:
        servidor.shutdown()

    print("\n📋 [3/3] Resumo Final dos Testes de Reconstrução em Svelte 5:")
    print("=" * 70)
    todos_passaram = True
    for nome, passou in resultados:
        print(f"  [{'PASSOU' if passou else 'FALHOU'}] {nome}")
        if not passou:
            todos_passaram = False
    print("=" * 70)

    if todos_passaram:
        print("🎉 TODOS OS TESTES PASSARAM COM 100% DE SUCESSO!")
        sys.exit(0)
    else:
        print("❌ Houve falha em um ou mais testes.")
        sys.exit(1)


if __name__ == '__main__':
    main()
