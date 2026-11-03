#!/usr/bin/env python3
"""Fluxo real isolado dos perfis: TG ITA, pré-textuais, marca, edição e recarga.

Usa API offline e não abre nenhum projeto do usuário. Requer o Vite com backend,
porque o teste importa módulos e a capa pede a marca em /imagens:

  URL=http://127.0.0.1:15200/ python3 testes/perfis/browser_flow.py
"""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
import json
import os

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2] / 'frontend' / 'dist'  # exige `npm run build`
CHROME = os.environ.get('CHROMIUM_PATH') or next((p for p in (
    '/usr/lib64/chromium-browser/chromium-browser', '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
) if Path(p).is_file()), None)
if not CHROME:
    raise SystemExit('Chromium não encontrado; defina CHROMIUM_PATH.')


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def translate_path(self, path):
        # As imagens não entram no build: em produção quem as serve é o backend.
        if path.startswith('/imagens/'):
            return str(ROOT.parent / path.split('?')[0].lstrip('/'))
        return super().translate_path(path)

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
    page.locator('#estilo-documento').evaluate(
        "(s, perfil) => { s.value = perfil; s.dispatchEvent(new Event('change', { bubbles: true })); }", perfil)

try:
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=CHROME, headless=True,
            args=['--no-sandbox', '--disable-dev-shm-usage'])
        page = browser.new_page(viewport={'width': 1440, 'height': 1000})
        # As folhas abaixo são editadas uma a uma: nada de empilhar.
        page.add_init_script("localStorage.setItem('artbook-pretextuais-empilhados-v1', 'nao')")
        page.set_default_timeout(10000)
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.goto(os.environ.get('URL', 'http://127.0.0.1:5200/'))
        # `#status` é elemento SÓ para leitor de tela (`.barra #status` em ui.css
        # usa `clip-path: inset(50%)` e 1×1px), então esperar que ele fique
        # VISÍVEL nunca resolve — foi por isso que este teste ficou vermelho
        # desde que o CSS mudou. A espera útil é o editor ter MONTADO, que é o
        # que o `EditorCompleto.svelte` marca no <html> ao subir.
        page.wait_for_function("document.documentElement.dataset.editorSvelte === 'sim'")
        page.wait_for_function("document.documentElement.dataset.composicao === 'duas-colunas'")
        assert page.locator('#estilo-documento').input_value() == 'artbook'
        assert page.locator('#paleta [data-tipo="pretextuais"]').count() == 0
        page.locator('#paleta button').filter(has_text='Parágrafo').first.evaluate('(el) => el.click()')
        page.locator('.papel [data-nome="Parágrafo"]').wait_for()
        artbook_width = page.locator('.papel').first.evaluate('(el) => parseFloat(getComputedStyle(el).width)')
        assert abs(artbook_width - 176 / 25.4 * 96) < 1, artbook_width

        escolher_perfil(page, 'tg-ita')
        page.wait_for_function("document.documentElement.dataset.perfilDocumento === 'tg-ita'")
        page.wait_for_function("document.querySelector('.papel')?.offsetWidth > 790")
        assert page.locator('.papel .coluna-nota').first.is_hidden()
        assert page.locator('.papel [data-nome="Parágrafo"]').count() == 1
        assert page.locator('#lista-blocos').get_by_text('Escreva aqui.', exact=False).count() == 1

        page.keyboard.press('Control+z')
        page.wait_for_function("document.documentElement.dataset.perfilDocumento === 'artbook'")
        page.keyboard.press('Control+y')
        page.wait_for_function("document.documentElement.dataset.perfilDocumento === 'tg-ita'")

        page.locator('#paleta [data-tipo="pretextuais"]').evaluate('(el) => el.click()')
        page.locator('.papel-pretextual-capa').wait_for()
        # A capa leva a MARCA DA INSTITUIÇÃO, como o modelo oficial do ITA: o
        # produto reproduz o modelo que a instituição publica. Confere que a
        # marca está lá E que o arquivo carrega — um `<img>` quebrado passaria
        # por um teste que só contasse o elemento.
        marca = page.locator('.papel-pretextual-capa .marca-ita')
        assert marca.count() == 1
        page.wait_for_function("document.querySelector('.papel-pretextual-capa .marca-ita')?.naturalWidth > 0")
        assert page.locator('.papel-pretextual').count() == 10
        assert page.locator('.papel-pretextual-lista-figuras').count() == 0
        assert page.locator('.papel-pretextual-lista-tabelas').count() == 0
        # Os textos da capa se editam na própria folha; o inspetor só traz as opções.
        assert page.locator('#inspetor [data-key="titulo"]').count() == 0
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
        if not realce.is_visible():
            page.locator('#tab-inspetor').click()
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

        # Figura pelo documento: as formas do ribbon pedem arquivo ou gravam no backend,
        # e este teste roda sobre arquivos estáticos.
        page.evaluate("""() => {
            const doc = JSON.parse(localStorage.getItem('artbook-doc-v2'));
            doc.blocks.push({ id: 'fig-teste', tipo: 'figura', dados: {
                imagem: 'imagens/instituicoes/ita-marca.png', legenda: 'Figura real de teste', credito: '', etiqueta: '' } });
            localStorage.setItem('artbook-doc-v2', JSON.stringify(doc));
        }""")
        page.reload()
        page.wait_for_function("document.documentElement.dataset.perfilDocumento === 'tg-ita'")
        page.wait_for_function("document.querySelector('.papel-pretextual-lista-figuras') !== null")
        assert page.locator('.papel-pretextual-lista-tabelas').count() == 0
        page.locator('[data-ribbon-target="inserir:tabela"]').first.evaluate('(el) => el.click()')
        page.locator('[data-form="tabela"]').get_by_role('button', name='Inserir', exact=True).click()
        page.wait_for_function("document.querySelector('.papel-pretextual-lista-tabelas') !== null")
        assert page.locator('.papel-pretextual').count() == 12

        page.reload()
        page.wait_for_function("document.documentElement.dataset.perfilDocumento === 'tg-ita'")
        assert page.locator('#estilo-documento').input_value() == 'tg-ita'
        page.wait_for_function("document.querySelectorAll('.papel-pretextual').length === 12")
        assert page.locator('.papel-pretextual-lista-figuras').count() == 1
        assert page.locator('.papel-pretextual-lista-tabelas').count() == 1
        assert page.locator('.papel-pretextual-capa .autores-capa [data-pretextual-uma-linha]').count() == 5
        assert page.locator('.papel-pretextual-capa h1').text_content() == 'Título atualizado pelo autor'
        assert page.locator('.papel-pretextual-capa h1').evaluate('(el) => getComputedStyle(el).textTransform') == 'uppercase'
        assert page.locator('.papel-pretextual-capa [data-pretextual-act="adicionar-autor"]').is_disabled()
        assert page.locator('.papel-pretextual-capa h1').text_content() == 'Título atualizado pelo autor'
        assert page.locator('.papel-pretextual-aprovacao [data-campo="dataAprovacao"]').inner_text() == '12 de maio'
        assert not errors, '\n'.join(errors)
        print('OK: TG ITA, pré-textuais, marca, edição e recarga.')
        browser.close()
finally:
    server.shutdown()
    server.server_close()
