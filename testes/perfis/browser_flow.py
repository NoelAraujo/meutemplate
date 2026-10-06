#!/usr/bin/env python3
"""Fluxo real isolado dos perfis; usa API offline e não abre nenhum projeto do usuário.

⚠️ OBSOLETO — da era do frontend VANILLA, antes da casca Svelte. Não roda mais, e
não é uma asserção errada: o SETUP está errado para a árvore atual.

  - `ROOT` é a raiz do repositório e o teste abre `/index.html`, que não existe
    lá (o `index.html` está em `frontend/`, e quem o serve é o Vite);
  - ele importa `./src/state.js` e usa seletores do runtime vanilla
    (`#estilo-documento`, `dataset.composicao`), que a casca Svelte não expõe.

A cobertura equivalente hoje é `testes/reconstrucao-svelte/testes-isolados.py`,
que é o que `npm test` roda (8 cenários, incluindo perfis Artbook ↔ TG ITA). Se
alguém quiser reviver ESTE arquivo, o conserto não é de asserção: é servir
`frontend/dist` (buildado) e trocar os `import('./src/...')` por leitura de
estado pela superfície `window.__testeSvelte`.

Rodar da pasta web: python3 testes/perfis/browser_flow.py
"""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
import json
import os

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
CHROME = os.environ.get('CHROMIUM_PATH') or next((p for p in (
    '/usr/lib64/chromium-browser/chromium-browser', '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
) if Path(p).is_file()), None)
if not CHROME:
    raise SystemExit('Chromium não encontrado; defina CHROMIUM_PATH.')


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def do_GET(self):
        if self.path == '/api/status':
            body = json.dumps({'projetos': False, 'upload': False, 'pasta': ''}).encode()
            self.send_response(200)
            self.send_header('Content-Type', 'application/json')
            self.send_header('Content-Length', str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        super().do_GET()

    def log_message(self, *_args):
        pass


server = ThreadingHTTPServer(('127.0.0.1', 0), Handler)
Thread(target=server.serve_forever, daemon=True).start()
errors = []

def escolher_perfil(page, perfil):
    page.locator('#abrir-menu-documento').click()
    page.locator(f'#menu-documento [data-perfil="{perfil}"]').click()

try:
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=CHROME, headless=True,
            args=['--no-sandbox', '--disable-dev-shm-usage'])
        page = browser.new_page(viewport={'width': 1440, 'height': 1000})
        page.set_default_timeout(10000)
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.goto(f'http://127.0.0.1:{server.server_port}/index.html')
        # `#status` é elemento SÓ para leitor de tela (`.barra #status` em ui.css
        # usa `clip-path: inset(50%)` e 1×1px), então esperar que ele fique
        # VISÍVEL nunca resolve — foi por isso que este teste ficou vermelho
        # desde que o CSS mudou. A espera útil é o editor ter MONTADO, que é o
        # que o `EditorCompleto.svelte` marca no <html> ao subir.
        page.wait_for_function("document.documentElement.dataset.editorSvelte === 'sim'")
        page.wait_for_function("document.documentElement.dataset.composicao === 'duas-colunas'")
        assert page.locator('#estilo-documento').input_value() == 'artbook'
        assert page.locator('.paleta-pretextuais').count() == 0
        page.locator('#paleta button').filter(has_text='Parágrafo').first.evaluate('(el) => el.click()')
        page.locator('.papel [data-nome="Parágrafo"]').wait_for()
        artbook_width = page.locator('.papel').first.evaluate('(el) => parseFloat(getComputedStyle(el).width)')
        assert abs(artbook_width - 176 / 25.4 * 96) < 1, artbook_width

        escolher_perfil(page, 'tg-ita')
        page.wait_for_function("document.documentElement.dataset.perfilDocumento === 'tg-ita'")
        page.wait_for_function("document.querySelector('.papel')?.getBoundingClientRect().width > 790")
        assert page.locator('.papel .coluna-nota').first.is_hidden()
        assert page.locator('.papel [data-nome="Parágrafo"]').count() == 1
        assert page.locator('#lista-blocos').get_by_text('Escreva aqui.', exact=False).count() == 1

        page.keyboard.press('Control+z')
        page.wait_for_function("document.documentElement.dataset.perfilDocumento === 'artbook'")
        page.keyboard.press('Control+y')
        page.wait_for_function("document.documentElement.dataset.perfilDocumento === 'tg-ita'")

        page.locator('.painel-tab[data-tab="inserir"]').click()
        page.locator('.paleta-pretextuais').click()
        page.locator('.papel-pretextual-capa').wait_for()
        # A capa leva a MARCA DA INSTITUIÇÃO, como o modelo oficial do ITA: o
        # produto reproduz o modelo que a instituição publica. Confere que a
        # marca está lá E que o arquivo carrega — um `<img>` quebrado passaria
        # por um teste que só contasse o elemento.
        marca = page.locator('.papel-pretextual-capa .marca-ita')
        assert marca.count() == 1
        assert marca.evaluate('(img) => img.complete && img.naturalWidth > 0')
        assert page.locator('.papel-pretextual').count() == 11
        assert page.locator('.papel-pretextual-lista-figuras').count() == 0
        assert page.locator('.papel-pretextual-lista-tabelas').count() == 0
        assert page.locator('#inspetor [data-key]').count() == 0
        titulo = page.locator('.papel-pretextual-capa [data-campo="titulo"]')
        assert titulo.get_attribute('data-pretextual-pendente') == 'true'
        assert titulo.evaluate("el => getComputedStyle(el, '::before').color") == 'rgb(155, 75, 0)'
        data_aprovacao = page.locator('.papel-pretextual-aprovacao [data-campo="dataAprovacao"]')
        assert data_aprovacao.get_attribute('data-placeholder') == 'XX de [mês]'
        assert data_aprovacao.get_attribute('data-pretextual-pendente') == 'true'
        data_aprovacao.fill('12 de maio')
        page.wait_for_function("document.querySelector('.papel-pretextual-aprovacao [data-campo=\"dataAprovacao\"]')?.textContent === '12 de maio'")
        page.wait_for_function("!document.querySelector('.papel-pretextual-aprovacao [data-campo=\"dataAprovacao\"]')?.hasAttribute('data-pretextual-pendente')")
        assert page.locator('.papel-pretextual-aprovacao [data-campo="dataAprovacao"]').get_attribute('data-pretextual-pendente') is None

        realce = page.locator('#inspetor [data-pretextual-destacar]')
        realce.click()
        assert page.locator('html').get_attribute('data-pretextual-destaques') == 'todos'
        assert realce.get_attribute('aria-pressed') == 'true'
        titulo = page.locator('.papel-pretextual-capa [data-campo="titulo"]')
        titulo.fill('Título atualizado pelo autor')
        page.wait_for_function("document.querySelector('.papel-pretextual-capa h1')?.textContent === 'Título atualizado pelo autor'")
        page.wait_for_function("document.documentElement.dataset.pretextualDestaques === 'pendentes'")
        page.wait_for_function("!document.querySelector('.papel-pretextual-capa [data-campo=\"titulo\"]')?.hasAttribute('data-pretextual-pendente')")
        assert page.locator('.papel-pretextual-capa [data-campo="titulo"]').get_attribute('data-pretextual-pendente') is None

        adicionar = page.locator('.papel-pretextual-capa [data-pretextual-act="adicionar-autor"]')
        for _ in range(4):
            adicionar.click()
        autores = page.locator('.papel-pretextual-capa .autores-capa [data-pretextual-uma-linha]')
        assert autores.count() == 5
        assert '5/5' in adicionar.inner_text()
        assert adicionar.is_disabled()
        autores.nth(0).fill('Ana Silva\nsegunda linha')
        page.wait_for_function("document.querySelector('.papel-pretextual-capa [data-campo=\"autores.0\"]')?.innerText === 'Ana Silva segunda linha'")
        page.keyboard.press('Enter')
        assert autores.count() == 5

        page.locator('#paleta button').filter(has_text='Figura').evaluate('(el) => el.click()')
        page.locator('.papel [data-nome="Figura"] [data-campo="legenda"]').fill('Figura real de teste')
        page.wait_for_function("document.querySelector('.papel-pretextual-lista-figuras') !== null")
        assert page.locator('.papel-pretextual-lista-tabelas').count() == 0
        page.locator('#paleta button').filter(has_text='Tabela').evaluate('(el) => el.click()')
        page.wait_for_function("document.querySelector('.papel-pretextual-lista-tabelas') !== null")
        assert page.locator('.papel-pretextual').count() == 13

        page.reload()
        page.wait_for_function("document.documentElement.dataset.perfilDocumento === 'tg-ita'")
        assert page.locator('#estilo-documento').input_value() == 'tg-ita'
        page.wait_for_function("document.querySelectorAll('.papel-pretextual').length === 13")
        assert page.locator('.papel-pretextual-lista-figuras').count() == 1
        assert page.locator('.papel-pretextual-lista-tabelas').count() == 1
        assert page.locator('.papel-pretextual-capa .autores-capa [data-pretextual-uma-linha]').count() == 5
        assert page.locator('.papel-pretextual-capa h1').text_content() == 'Título atualizado pelo autor'
        assert page.locator('.papel-pretextual-capa h1').evaluate('(el) => getComputedStyle(el).textTransform') == 'uppercase'
        assert page.locator('.papel-pretextual-capa [data-pretextual-act="adicionar-autor"]').is_disabled()
        assert page.locator('.papel-pretextual-capa h1').text_content() == 'Título atualizado pelo autor'
        assert page.locator('.papel-pretextual-aprovacao [data-campo="dataAprovacao"]').inner_text() == '12 de maio'
        # Pranchas de todos os layouts devem perder a folha estilizada, sem
        # perder imagens, códigos, legendas, etiquetas ou dados para a volta.
        escolher_perfil(page, 'artbook')
        page.wait_for_function("document.documentElement.dataset.perfilDocumento === 'artbook'")
        original = page.evaluate("""async () => {
            const st = await import('./src/state.js');
            const { MODELOS } = await import('./src/blocks/prancha.mjs');
            const { defaultsPretextuaisIta } = await import('./src/perfis/pretextuais-ita.mjs');
            const pranchas = MODELOS.map((modelo, i) => ({ id: `pr-${i}`, tipo: 'prancha', dados: {
                modelo: modelo.id, tema: 'escuro', sangrar: true, recorte: true,
                titulo: `Composição ${i}`, mostrarTitulo: false,
                linhas: Array.from({ length: i === 0 ? 9 : 2 }, (_, j) => ({ id: `l${j}`,
                    figura: { imagem: 'testes/_prancha_fig.png', imagemLargura: 844, imagemAltura: 729,
                        legendaFigura: `Descrição ${i}.${j}`, credito: j ? 'Autoria Própria' : 'Silva (2024)', etiqueta: `fig:${i}-${j}` },
                    codigo: { linguagem: 'Python', codigo: `print(${i}, ${j})`, creditoPrograma: 'Autor' }
                }))
            }}));
            st.carregarDocumento({ estilo: { id: 'artbook', versao: 1 }, blocks: [
                { id: 'pre', tipo: 'pretextuais-ita', dados: structuredClone(defaultsPretextuaisIta) },
                { id: 'cap', tipo: 'capitulo', dados: { numero: '4', titulo: 'Comparação' } },
                ...pranchas
            ] });
            return JSON.stringify(st.doc.blocks);
        }""")
        escolher_perfil(page, 'tg-ita')
        page.wait_for_function("document.querySelectorAll('.subfigura-ita').length === 31")
        assert page.locator('.papel-prancha, .prancha-editor, .prancha-conteudo').count() == 0
        assert page.locator('#paleta button').filter(has_text='Prancha').count() == 0
        assert page.locator('.papel .bloco-codigo').count() == 31
        assert page.locator('.papel-pretextual-lista-figuras li').count() == 12
        assert page.locator('.papel .subfiguras-legenda').filter(has_text='Descrição 11.1').count() == 1
        assert page.evaluate("""async () => {
            const st = await import('./src/state.js');
            return JSON.stringify(st.doc.blocks);
        }""") == original
        page.wait_for_function("[...document.querySelectorAll('.subfigura-ita img')].every(el => el.complete && el.naturalWidth > 0)")
        assert page.locator('.papel .figura-composta-ita .rotulo').filter(has_text='continuação').count() >= 1
        overflow = page.evaluate("""() => [...document.querySelectorAll('.papel .figura-composta-ita, .papel .bloco-codigo')].filter(el => {
            const mancha = el.closest('.mancha');
            return el.getBoundingClientRect().bottom > mancha.getBoundingClientRect().bottom + 1;
        }).map(el => ({id: el.dataset.id, bottom: el.getBoundingClientRect().bottom,
            limit: el.closest('.mancha').getBoundingClientRect().bottom, height: el.getBoundingClientRect().height}))""")
        assert not overflow, overflow
        page.locator('.papel [data-campo="titulo"][data-id="pr-0"]').fill('Título composto editado')
        page.wait_for_function("document.querySelector('.papel [data-campo=\"titulo\"][data-id=\"pr-0\"]')?.textContent === 'Título composto editado'")
        caption = page.locator('.papel [data-campo="linhas.l0.figura.legendaFigura"][data-id="pr-0"]').first
        caption.fill('Descrição editada da primeira parte')
        page.wait_for_function("document.querySelector('[data-campo=\"linhas.l0.figura.legendaFigura\"][data-id=\"pr-0\"]')?.textContent === 'Descrição editada da primeira parte'")
        assert page.locator('#inspetor').get_by_text('Subfigura', exact=False).count() >= 1
        assert page.locator('#inspetor [data-modelo]').count() == 0
        page.locator('#inspetor [data-voltar-prancha]').click()
        assert page.locator('#inspetor [data-key="titulo"]').count() == 1
        assert page.locator('#inspetor [data-modelo]').count() == 0
        codigo = page.locator('.papel pre[data-campo="linhas.l0.codigo.codigo"][data-id="pr-0"]').first
        codigo.fill('print("editado")')
        page.wait_for_function("document.querySelector('pre[data-campo=\"linhas.l0.codigo.codigo\"][data-id=\"pr-0\"]')?.textContent.includes('editado')")
        page.locator('.papel .figura-composta-ita').first.screenshot(path='/tmp/ita-figura-composta.png')
        escolher_perfil(page, 'artbook')
        page.wait_for_function("document.querySelector('.prancha-editor') !== null")
        assert page.locator('#paleta button').filter(has_text='Prancha').count() == 1
        preserved = page.evaluate("""async () => {
            const st = await import('./src/state.js');
            return { dados: st.doc.blocks.find(b => b.id === 'pr-0').dados,
                layouts: st.doc.blocks.filter(b => b.tipo === 'prancha').map(b => b.dados.modelo) };
        }""")
        assert preserved['dados']['linhas'][0]['figura']['legendaFigura'] == 'Descrição editada da primeira parte'
        assert preserved['dados']['titulo'] == 'Título composto editado'
        assert preserved['dados']['linhas'][0]['codigo']['codigo'] == 'print("editado")'
        assert preserved['dados']['tema'] == 'escuro'
        assert preserved['dados']['sangrar'] and preserved['dados']['recorte']
        assert len(set(preserved['layouts'])) == 12
        assert not errors, '\n'.join(errors)
        print('OK: TG ITA, pré-textuais, edição, recarga e conversão dos 12 layouts de prancha.')
        browser.close()
finally:
    server.shutdown()
    server.server_close()
