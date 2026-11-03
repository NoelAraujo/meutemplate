"""Regressão da paleta e da recarga do runtime híbrido no Vite (porta 5200).

Usa storage isolado, sem modificar projetos. O cenário de HMR acrescenta um
comentário temporário aos fontes e o remove em finally. Requer Vite dev ativo.
"""
import json
import os
import shutil
from pathlib import Path

from playwright.sync_api import sync_playwright

AQUI = Path(__file__).resolve().parent
WEB = AQUI.parents[1]
URL = os.environ.get('SVELTE_URL', 'http://127.0.0.1:5200')


def esperar_editor(page):
    page.wait_for_function('window.__artbook && document.querySelector("#paleta button")')


def documento(page):
    return page.evaluate('JSON.parse(localStorage.getItem("artbook-doc-v2"))')


def inserir(page, tipo):
    ids_antes = {bloco['id'] for bloco in documento(page)['blocks']}
    page.locator(f'#paleta [data-tipo="{tipo}"]').evaluate('(b) => b.click()')
    blocos = documento(page)['blocks']
    # Equação e figura podem nascer com o parágrafo que as apresenta.
    novos = [bloco for bloco in blocos if bloco['id'] not in ids_antes and bloco['tipo'] == tipo]
    assert len(novos) == 1, (tipo, novos)
    novo = novos[0]
    if page.locator('#mat-cancelar').is_visible():
        page.locator('#mat-cancelar').click()
    lista = '#lista-referencias' if tipo == 'referencia' else '#lista-blocos'
    assert page.locator(f'{lista} li[data-id="{novo["id"]}"]').count() == 1
    registros = page.evaluate('window.artbookDiagnosticos.listar().filter(e => e.area === "insercao")')
    assert registros[-1]['evento'] == 'adicao-concluida', registros[-3:]
    assert registros[-1]['id'] == novo['id']
    return novo


with sync_playwright() as p:
    executable = next((shutil.which(name) for name in ['google-chrome', 'chromium', 'chromium-browser'] if shutil.which(name)), None)
    browser = p.chromium.launch(executable_path=executable, args=['--no-sandbox'])
    for perfil in ['artbook', 'tg-ita']:
        context = browser.new_context(viewport={'width': 1440, 'height': 900})
        initial = {'blocks': [], 'estilo': {'id': perfil, 'versao': 1}}
        context.add_init_script('if (!localStorage.getItem("artbook-doc-v2")) localStorage.setItem("artbook-doc-v2", ' + json.dumps(json.dumps(initial)) + ');')
        page = context.new_page()
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.goto(URL, wait_until='networkidle')
        esperar_editor(page)
        tipos = page.locator('#paleta [data-tipo]:not([aria-haspopup])').evaluate_all('(botoes) => botoes.map(b => b.dataset.tipo)')
        # Modelos, janelas e pré-textuais não criam um único bloco do próprio tipo.
        tipos = [t for t in tipos if t not in {'pretextuais', 'exercicio-proposto', 'exercicio-resolvido', 'cientifico', 'diagrama-cuda', 'apendice', 'anexo'}]
        assert {'capitulo', 'paragrafo', 'codigo', 'equacao'} <= set(tipos), tipos
        for tipo in tipos:
            inserir(page, tipo)
        total = len(documento(page)['blocks'])
        page.locator('#tab-estrutura').focus()
        page.keyboard.press('Control+z')
        assert len(documento(page)['blocks']) == total - 1
        page.keyboard.press('Control+y')
        assert len(documento(page)['blocks']) == total

        if perfil == 'tg-ita':
            page.locator('#paleta [data-tipo="pretextuais"]').evaluate('(b) => b.click()')
            assert documento(page)['blocks'][0]['tipo'] == 'pretextuais-ita'
            assert page.locator('#paginas .papel-pretextual').count() >= 4
            page.locator('#paleta [data-tipo="pretextuais"]').evaluate('(b) => b.click()')
            assert len(documento(page)['blocks']) == total + 1
        else:
            for fonte in [WEB / 'frontend/svelte/src/componentes/EditorCompleto.svelte', WEB / 'frontend/src/ui/palette.ts']:
                original = fonte.read_text()
                comentario = '\n<!-- teste temporário de HMR da paleta -->\n' if fonte.suffix == '.svelte' else '\n// teste temporário de HMR da paleta\n'
                temporario = original + comentario
                antes = documento(page)
                try:
                    with page.expect_navigation(wait_until='domcontentloaded', timeout=15000):
                        fonte.write_text(temporario)
                    esperar_editor(page)
                    assert documento(page) == antes, 'Recarga perdeu o documento'
                    inserir(page, 'paragrafo')
                    print(f'PASS HMR: {fonte.name}; documento preservado e paleta funcional')
                finally:
                    # Não sobrescrever uma eventual edição concorrente.
                    if fonte.read_text() == temporario:
                        with page.expect_navigation(wait_until='domcontentloaded', timeout=15000):
                            fonte.write_text(original)
                        esperar_editor(page)
                    else:
                        raise AssertionError(f'Arquivo editado durante o teste: {fonte}')
        assert not errors, errors
        print(f'PASS {perfil}: {len(tipos)} opções, estado, estrutura, diagnósticos e undo/redo')
        context.close()
    browser.close()
