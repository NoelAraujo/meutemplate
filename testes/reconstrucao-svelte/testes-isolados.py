#!/usr/bin/env python3
"""filepath: web/testes/reconstrucao-svelte/testes-isolados.py
Bateria de Testes Automatizados para a Reconstrução do Frontend em Svelte 5.
Cobertura atual (11 cenários):
  1. Carregamento e renderização do editor
  2. Seleção sem pular para o inspetor + reatividade bidirecional
  3. Reordenação de blocos (programática, e validação de DOM)
  4. Arrasto real com mouse na árvore (SortableJS)
  5. Inserção de novo bloco via paleta
  6. VOIP sem cadastro/login
  7. Login sob demanda + checkout Pro com retomada automática
  8. Motor Vanilla real (state.js + paginar.js) paginando dentro do Svelte
  9. Edição real na folha via editar.js
 10. Undo/Redo real na folha via state.js
 11. Stress de paginação (100+ blocos)
"""
import os
import sys
import time
import subprocess
import threading
from pathlib import Path
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

AQUI = Path(__file__).resolve().parent
DIST = AQUI / 'dist'
PORTA = 5210


def build_producao():
    print("🔨 [1/3] Compilando frontend Svelte 5 com Vite...")
    cmd = ["npx", "vite", "build"]
    res = subprocess.run(cmd, cwd=AQUI, capture_output=True, text=True)
    if res.returncode != 0:
        print(f"❌ Erro na compilação do Vite:\n{res.stderr}")
        sys.exit(1)
    print("   Compilação concluída com sucesso em dist/")


class ServidorSilencioso(SimpleHTTPRequestHandler):
    def log_message(self, format, *args):
        pass


def iniciar_servidor():
    os.chdir(DIST)
    httpd = ThreadingHTTPServer(('127.0.0.1', PORTA), ServidorSilencioso)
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
        page.wait_for_load_state("networkidle")
        time.sleep(0.5)

        # ----------------------------------------------------------------------
        # CENÁRIO 1: Renderização estrutural
        # ----------------------------------------------------------------------
        print("\n   [Cenário 1] Verificando montagem da Barra, Painel e Folha real...")
        try:
            esperar_visivel(page, ".barra")
            esperar_visivel(page, ".painel")
            # A folha agora é renderizada pelo motor Vanilla (artbook.css / tg-ita.css)
            page.wait_for_selector(".papel", timeout=10000)
            passou = page.locator(".papel").count() >= 1
        except Exception as e:
            print(f"   ❌ Falha: {e}")
            screenshot_em_falha(page, "cenario1")
            passou = False
        print(f"   {'✅' if passou else '❌'} Cenário 1: Estrutura base montada.")
        resultados.append(("Montagem Estrutural (Barra, Painel, Folha)", passou))

        # ----------------------------------------------------------------------
        # CENÁRIO 2: Seleção + reatividade bidirecional
        # ----------------------------------------------------------------------
        print("\n   [Cenário 2] Seleção mantendo aba + edição no inspetor refletindo na folha real...")
        try:
            # Clica no primeiro parágrafo renderizado pelo motor Vanilla
            page.click(".coluna-texto .par")
            page.wait_for_timeout(200)

            id_selecionado = page.evaluate("""() => window.__testeSvelte.docStore.blocoSelecionadoId""")
            id_do_par = page.eval_on_selector(".coluna-texto .par", "el => el.dataset.id")
            selecao_ok = id_selecionado and id_selecionado == id_do_par

            # Verifica que a aba ativa continua Estrutura
            aba_ativa = page.inner_text(".tab-btn.ativo")
            continua_estrutura = 'estrutura' in aba_ativa.lower()

            page.click("button:has-text('Inspetor')")
            esperar_visivel(page, ".form-inspetor textarea")

            novo_texto = "Texto de teste automatizado via Svelte 5."
            page.fill(".form-inspetor textarea", novo_texto)
            page.wait_for_timeout(500)

            # O motor real renderiza o parágrafo com classe .par
            texto_na_folha = page.inner_text(".coluna-texto .par")
            passou = selecao_ok and continua_estrutura and (novo_texto in texto_na_folha)
        except Exception as e:
            print(f"   ❌ Falha: {e}")
            screenshot_em_falha(page, "cenario2")
            passou = False
        print(f"   {'✅' if passou else '❌'} Cenário 2: Seleção e reatividade consistentes.")
        resultados.append(("Seleção + Reatividade Inspetor/Folha", passou))

        # ----------------------------------------------------------------------
        # CENÁRIO 3: Reordenação de blocos (programática)
        # ----------------------------------------------------------------------
        print("\n   [Cenário 3] Reordenação programática de blocos na folha real...")
        try:
            page.click("button:has-text('Estrutura')")
            page.wait_for_timeout(200)

            # A ordem reflete a do motor Vanilla (state.js); os blocos são
            # filhos diretos de .coluna-texto > .fluxo.
            ordem_antes = page.eval_on_selector_all(
                ".coluna-texto .fluxo > [data-id]",
                "els => els.map(e => e.dataset.id)"
            )
            # Índices 1 e 2 (parágrafo/figura) — o capítulo abre página e fica fora do .fluxo
            page.evaluate("window.__testeSvelte.docStore.reordenarBlocos(1, 2)")
            page.wait_for_timeout(600)
            ordem_depois = page.eval_on_selector_all(
                ".coluna-texto .fluxo > [data-id]",
                "els => els.map(e => e.dataset.id)"
            )
            passou = ordem_antes != ordem_depois and len(ordem_depois) == len(ordem_antes)
        except Exception as e:
            print(f"   ❌ Falha: {e}")
            screenshot_em_falha(page, "cenario3")
            passou = False
        print(f"   {'✅' if passou else '❌'} Cenário 3: Reordenação programática alterou ordem.")
        resultados.append(("Reordenar Blocos (programático)", passou))

        # ----------------------------------------------------------------------
        # CENÁRIO 3b: Arrasto real com mouse (SortableJS)
        # ----------------------------------------------------------------------
        print("\n   [Cenário 3b] Arrasto real com mouse na árvore...")
        try:
            itens = page.locator(".lista-estrutura .bloco-item-linha")
            count = itens.count()
            if count < 2:
                raise Exception("Precisa de pelo menos 2 blocos para arrastar")

            ordem_antes = page.eval_on_selector_all(
                ".lista-estrutura .bloco-item-linha",
                "els => els.map(e => e.dataset.id)"
            )

            origem = itens.nth(0).bounding_box()
            destino = itens.nth(1).bounding_box()
            page.mouse.move(origem['x'] + 20, origem['y'] + 10)
            page.mouse.down()
            page.mouse.move(destino['x'] + 20, destino['y'] + 30, steps=8)
            page.mouse.up()
            page.wait_for_timeout(400)

            ordem_depois = page.eval_on_selector_all(
                ".lista-estrutura .bloco-item-linha",
                "els => els.map(e => e.dataset.id)"
            )
            passou = ordem_antes != ordem_depois
        except Exception as e:
            print(f"   ❌ Falha: {e}")
            screenshot_em_falha(page, "cenario3b")
            passou = False
        print(f"   {'✅' if passou else '❌'} Cenário 3b: Arrasto real alterou ordem na árvore.")
        resultados.append(("Arrastar com Mouse (SortableJS)", passou))

        # ----------------------------------------------------------------------
        # CENÁRIO 4: Inserção via paleta
        # ----------------------------------------------------------------------
        print("\n   [Cenário 4] Inserção dinâmica de bloco via paleta na folha real...")
        try:
            qtd_inicial = page.locator(".coluna-texto .fluxo > [data-id]").count()
            page.click("button:has-text('+ Inserir')")
            page.wait_for_timeout(200)
            page.click(".paleta-card:has-text('Equação')")
            page.wait_for_timeout(600)
            qtd_final = page.locator(".coluna-texto .fluxo > [data-id]").count()
            passou = qtd_final == qtd_inicial + 1
        except Exception as e:
            print(f"   ❌ Falha: {e}")
            screenshot_em_falha(page, "cenario4")
            passou = False
        print(f"   {'✅' if passou else '❌'} Cenário 4: Bloco adicionado ({qtd_inicial} → {qtd_final}).")
        resultados.append(("Inserção Dinâmica de Blocos", passou))

        # ----------------------------------------------------------------------
        # CENÁRIO 5: VOIP sem login
        # ----------------------------------------------------------------------
        print("\n   [Cenário 5] Iniciar sala VOIP sem cadastro/login...")
        try:
            page.click("button:has-text('Colaboração')")
            page.wait_for_timeout(200)
            page.click("button:has-text('Iniciar Sala com VOIP')")
            page.wait_for_timeout(400)
            em_chamada = page.locator("button:has-text('Em Chamada')").is_visible(timeout=3000)
            passou = em_chamada
        except Exception as e:
            print(f"   ❌ Falha: {e}")
            screenshot_em_falha(page, "cenario5")
            passou = False
        print(f"   {'✅' if passou else '❌'} Cenário 5: Sala VOIP iniciada sem login.")
        resultados.append(("VOIP Livre sem Login", passou))

        # ----------------------------------------------------------------------
        # CENÁRIO 6: Login sob demanda + checkout Pro com retomada
        # ----------------------------------------------------------------------
        print("\n   [Cenário 6] Login sob demanda e compra Pro...")
        try:
            page.click(".btn-upgrade")
            esperar_visivel(page, ".modal-card:has-text('Assinatura')")
            checkout_aberto = True

            # Checkout avisa que precisa de login
            page.click(".btn-aviso-login")
            esperar_visivel(page, ".modal-card input[type='email']")

            page.fill(".modal-card input[type='email']", "aluno@ita.br")
            page.fill(".modal-card input[type='password']", "senha123")
            page.click(".modal-card button[type='submit']")

            # Após login, o App deve reabrir o checkout automaticamente
            esperar_visivel(page, ".modal-card:has-text('Assinatura')", timeout=6000)

            # Segue para o passo de pagamento e concorda com os termos
            page.click('[data-testid="continuar-planos"]')
            page.click('[data-testid="termos"]')

            # Confirma pagamento
            page.click('[data-testid="pagar-agora"]')
            esperar_visivel(page, ".chip-pro-badge", timeout=6000)
            tem_badge_pro = page.is_visible(".chip-pro-badge")
            passou = checkout_aberto and tem_badge_pro
        except Exception as e:
            print(f"   ❌ Falha: {e}")
            screenshot_em_falha(page, "cenario6")
            passou = False
        print(f"   {'✅' if passou else '❌'} Cenário 6: Login + checkout Pro aprovado.")
        resultados.append(("Login Sob Demanda + Checkout Pro", passou))

        # ----------------------------------------------------------------------
        # CENÁRIO 7: Motor Vanilla real paginando dentro do Svelte
        # ----------------------------------------------------------------------
        print("\n   [Cenário 7] Motor Vanilla real (state.js + paginar.js) paginando...")
        paginas_inicial = 0
        paginas_final = 0
        try:
            page.wait_for_selector(".papel", timeout=10000)
            paginas_inicial = page.locator(".papel").count()

            # Forçar multipaginação: adicionar dezenas de parágrafos via docStore.
            for _ in range(40):
                page.evaluate("() => window.__testeSvelte.docStore.adicionarBloco('paragrafo')")
                page.wait_for_timeout(40)
            page.wait_for_timeout(800)
            paginas_final = page.locator(".papel").count()

            # Perfil do documento: data-perfil-documento + data-composicao ligam os CSS reais
            page.evaluate("() => window.__testeSvelte.docStore.trocarFormato('tg-ita')")
            page.wait_for_timeout(500)
            perfil = page.evaluate("() => document.documentElement.dataset.perfilDocumento")
            composicao = page.evaluate("() => document.documentElement.dataset.composicao")
            fonte_tgita = page.evaluate("""() => {
              const p = document.querySelector('.coluna-texto .par');
              return p ? getComputedStyle(p).fontFamily : '';
            }""")

            # Páginas pré-textuais do TG ITA (capa, folha de rosto, resumo...)
            id_pretextual = page.evaluate("() => window.__testeSvelte.docStore.inserirPretextuais()")
            page.wait_for_timeout(800)
            qtd_pretextual = page.locator(".papel-pretextual").count()

            # Limpa o bloco pré-textual e volta ao perfil padrão
            if id_pretextual:
                page.evaluate(f"() => window.__testeSvelte.docStore.removerBloco('{id_pretextual}')")
                page.wait_for_timeout(400)
            page.evaluate("() => window.__testeSvelte.docStore.trocarFormato('artbook')")
            page.wait_for_timeout(400)
            perfil_artbook = page.evaluate("() => document.documentElement.dataset.perfilDocumento")
            print(f"      perfil tg-ita: {perfil}/{composicao}, fonte .par: {fonte_tgita[:40]}, pretextuais: {qtd_pretextual}, volta: {perfil_artbook}")
            passou = (paginas_inicial >= 1 and paginas_final > paginas_inicial
                      and perfil == 'tg-ita' and composicao == 'uma-coluna'
                      and qtd_pretextual >= 1 and perfil_artbook == 'artbook')
        except Exception as e:
            print(f"   ❌ Falha: {e}")
            screenshot_em_falha(page, "cenario7")
            passou = False
        print(f"   {'✅' if passou else '❌'} Cenário 7: Motor real paginou ({paginas_inicial} → {paginas_final} páginas).")
        resultados.append(("Motor Vanilla Real (Etapa D)", passou))

        # ----------------------------------------------------------------------
        # CENÁRIO 8: Edição real via editar.js na folha Vanilla
        # ----------------------------------------------------------------------
        print("\n   [Cenário 8] Edição real na folha (editar.js) preservando estado...")
        texto_alvo = f"TEXTO EDITADO {int(time.time())}"
        try:
            page.wait_for_selector(".papel", timeout=10000)

            # Editar via JS: contenteditable + dispatch input (como o editar.js espera)
            resultado = page.evaluate(f'''() => {{
              const par = document.querySelector('.coluna-texto [data-campo="texto"]');
              if (!par) return {{ erro: 'sem paragrafo editavel' }};
              par.textContent = '{texto_alvo}';
              par.dispatchEvent(new Event('input', {{ bubbles: true }}));
              return {{ texto: par.textContent, ok: true }};
            }}''')

            if resultado.get('erro'):
                raise Exception(resultado['erro'])

            page.wait_for_timeout(1200)  # aguardar debounce do editar.js + repaginação

            # Verificar se o texto editado permaneceu na folha real
            texto_na_folha = page.locator('.coluna-texto [data-campo="texto"]').first.inner_text()
            passou = texto_alvo in texto_na_folha
        except Exception as e:
            print(f"   ❌ Falha: {e}")
            screenshot_em_falha(page, "cenario8")
            passou = False
        print(f"   {'✅' if passou else '❌'} Cenário 8: Texto editado persistiu na folha real.")
        resultados.append(("Edição Real na Folha (editar.js)", passou))

        # ----------------------------------------------------------------------
        # CENÁRIO 9: Undo/Redo real na folha (state.js)
        # ----------------------------------------------------------------------
        print("\n   [Cenário 9] Undo/Redo real na folha (Ctrl+Z / Ctrl+Y)...")
        texto_alvo = f"TEXTO UNDO {int(time.time())}"
        try:
            page.wait_for_selector(".papel", timeout=10000)

            # Editar
            page.evaluate(f'''() => {{
              const par = document.querySelector('.coluna-texto [data-campo="texto"]');
              if (!par) throw new Error('sem paragrafo editavel');
              par.textContent = '{texto_alvo}';
              par.dispatchEvent(new Event('input', {{ bubbles: true }}));
            }}''')
            page.wait_for_timeout(1200)

            # Undo
            page.keyboard.press('Control+z')
            page.wait_for_timeout(600)
            texto_undo = page.locator('.coluna-texto [data-campo="texto"]').first.inner_text()
            undo_ok = texto_alvo not in texto_undo
            print(f"      undo: esperava ausencia de '{texto_alvo[:20]}...' -> {'ok' if undo_ok else 'falha'}")
            print(f"      texto_undo: {texto_undo[:60]}")

            # Redo
            page.keyboard.press('Control+y')
            page.wait_for_timeout(600)
            texto_redo = page.locator('.coluna-texto [data-campo="texto"]').first.inner_text()
            redo_ok = texto_alvo in texto_redo
            print(f"      redo: esperava '{texto_alvo[:20]}...' -> {'ok' if redo_ok else 'falha'}")
            print(f"      texto_redo: {texto_redo[:60]}")

            passou = undo_ok and redo_ok
        except Exception as e:
            print(f"   ❌ Falha: {e}")
            screenshot_em_falha(page, "cenario9")
            passou = False
        print(f"   {'✅' if passou else '❌'} Cenário 9: Undo/Redo preservou estado na folha real.")
        resultados.append(("Undo/Redo Real na Folha", passou))

        # ----------------------------------------------------------------------
        # CENÁRIO 10: Stress — paginar muitos blocos em tempo hábil
        # ----------------------------------------------------------------------
        print("\n   [Cenário 10] Stress: inserir blocos até 18+ páginas e medir paginação...")
        paginas_finais = 0
        tamanho_motor = 0
        try:
            page.wait_for_selector(".papel", timeout=10000)

            # Inserir 500 parágrafos via docStore para forçar ~18+ páginas
            for _ in range(500):
                page.evaluate('() => window.__testeSvelte.docStore.adicionarBloco("paragrafo")')
                page.wait_for_timeout(8)

            # Aguardar repaginação final
            page.wait_for_timeout(3000)
            paginas_finais = page.locator(".papel").count()
            tamanho_motor = page.locator(".papel [data-id]").count()
            print(f"      paginas: {paginas_finais}, blocos na folha: {tamanho_motor}")
            passou = paginas_finais >= 18  # 500+ parágrafos devem gerar ~18+ páginas
        except Exception as e:
            print(f"   ❌ Falha: {e}")
            screenshot_em_falha(page, "cenario10")
            passou = False
        print(f"   {'✅' if passou else '❌'} Cenário 10: Stress paginou {paginas_finais} páginas.")
        resultados.append(("Stress de Paginação (500+ blocos)", passou))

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
