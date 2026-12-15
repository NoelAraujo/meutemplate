"""Regressão do clique numa coluna vazia: usa a UI real e projetos em memória.

Executar: python3 frontend/tests/poster-insercao.browser.py
"""
import socket
import subprocess
import time
from pathlib import Path
from urllib.parse import urlparse
from urllib.request import urlopen

from playwright.sync_api import sync_playwright

FRONTEND = Path(__file__).resolve().parents[1]


def conferir_posicao(page, bloco_id, coluna, topo):
    el = page.locator(f'.poster-coluna[data-poster-coluna="{coluna}"] [data-id="{bloco_id}"]').first
    el.wait_for()
    real = el.evaluate("""el => {
      const coluna = el.closest('.poster-coluna');
      const r = coluna.getBoundingClientRect();
      return (el.getBoundingClientRect().top - r.top) / (r.width / coluna.offsetWidth);
    }""")
    assert abs(real - topo) < 2, (coluna, topo, real)


def inserir(page, coluna, fracao):
    el = page.locator(f'.poster-coluna[data-poster-coluna="{coluna}"]').first
    r = el.bounding_box()
    x, y = r['x'] + r['width'] / 2, r['y'] + r['height'] * fracao
    page.mouse.move(x, y)
    guia = page.locator('.inserter-guia')
    guia.wait_for(state='visible')
    assert abs(guia.bounding_box()['y'] - y) < 2
    guia.locator('button').click()
    page.locator('.inserter-menu [data-tipo="paragrafo"]').click()
    bloco = page.evaluate("""async () => {
      const s = await import('/src/state.ts');
      return s.doc.blocks.find(b => b.id === s.selecao);
    }""")
    pos = bloco['dados']['_posterPosicao']
    assert pos['coluna'] == coluna, pos
    conferir_posicao(page, bloco['id'], coluna, pos['topo'])
    return bloco


with socket.socket() as reserva:
    reserva.bind(('127.0.0.1', 0))
    porta = reserva.getsockname()[1]
base = f'http://127.0.0.1:{porta}'
servidor = subprocess.Popen(
    ['node', 'node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', str(porta), '--strictPort'],
    cwd=FRONTEND, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
)
armazenado = {'texto': '', 'revisao': 0}


def api(route):
    path = urlparse(route.request.url).path
    metodo = route.request.method
    if path == '/api/status':
        route.fulfill(json={'projetos': True, 'upload': False, 'pasta': 'projetos-isolados'})
    elif path == '/api/config':
        route.fulfill(json={'mode': 'selfhost'})
    elif path.startswith('/api/projetos'):
        if metodo in ('POST', 'PUT'):
            armazenado['texto'] = route.request.post_data
            armazenado['revisao'] += 1
            route.fulfill(json={'id': 'poster-regressao', 'revisao': str(armazenado['revisao'])},
                          headers={'ETag': f'"{armazenado["revisao"]}"'})
        elif path.endswith('/carimbo'):
            route.fulfill(json={'carimbo': str(armazenado['revisao'])})
        elif path == '/api/projetos':
            route.fulfill(json={'projetos': []})
        else:
            route.fulfill(body=armazenado['texto'], content_type='application/x-ndjson',
                          headers={'ETag': f'"{armazenado["revisao"]}"'})
    else:
        route.fulfill(json={})


try:
    for _ in range(100):
        try:
            with urlopen(base, timeout=1):
                break
        except OSError:
            time.sleep(.1)
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path='/usr/bin/chromium-browser', headless=True,
                                    args=['--no-sandbox', '--disable-dev-shm-usage'])
        page = browser.new_page(viewport={'width': 1800, 'height': 1800})
        page.set_default_timeout(10000)
        erros = []
        page.on('pageerror', lambda e: erros.append(str(e)))
        page.route('**/api/**', api)
        page.goto(base)
        page.wait_for_function("document.documentElement.dataset.editorSvelte === 'sim'")
        page.wait_for_selector('#status-salvamento[data-estado="sem-projeto"]', state='attached')
        page.wait_for_function("document.querySelector('#status')?.textContent.trim().toLowerCase() === 'ok'")
        page.locator('#abrir-templates').evaluate('(el) => el.click()')
        page.locator('[data-grupo="Pôsteres acadêmicos"]').click()
        page.locator('[data-template="poster-classico"]').click()
        page.frame_locator('#previa-folha').locator('html[data-perfil-documento="poster-classico"] .par').first.wait_for()
        assert page.locator('#modal-templates').is_visible()
        page.locator('#previa-aplicar').click()
        page.locator('#nome-campo').fill('poster-regressao')
        page.locator('#nome-confirmar').click()
        page.wait_for_selector('.poster-coluna')

        # A terceira coluna está vazia; a posição precisa chegar ao estado e à folha.
        assert page.locator('[data-poster-coluna="3"] [data-nome]').count() == 0
        terceiro = inserir(page, 3, .5)
        campo = page.locator(f'[data-id="{terceiro["id"]}"][contenteditable="true"]')
        campo.fill('Parágrafo colocado no meio da terceira coluna.')
        campo.press('Tab')
        page.locator('#salvar-menu').evaluate('(el) => el.click()')
        page.wait_for_function("document.querySelector('#projeto-chip')?.textContent.includes('poster-regressao')")
        for _ in range(50):
            page.wait_for_timeout(100)
            if 'Parágrafo colocado' in armazenado['texto']:
                break
        assert '_posterPosicao' in armazenado['texto']
        assert 'Parágrafo colocado' in armazenado['texto']

        # Reabre pelo NDJSON salvo, forçando a leitura do arquivo como revisão nova.
        armazenado['revisao'] += 1
        page.reload()
        page.wait_for_selector(f'[data-id="{terceiro["id"]}"][contenteditable="true"]')
        conferir_posicao(page, terceiro['id'], 3, terceiro['dados']['_posterPosicao']['topo'])

        # Os quatro modelos respeitam a coluna e a altura salvas.
        for perfil in ['poster-modular', 'poster-editorial', 'poster-dados', 'poster-classico']:
            page.locator('#estilo-documento').evaluate("(el, perfil) => { el.value = perfil; el.dispatchEvent(new Event('change', {bubbles:true})); }", perfil)
            page.wait_for_function('(perfil) => document.documentElement.dataset.perfilDocumento === perfil', arg=perfil)
            conferir_posicao(page, terceiro['id'], 3, terceiro['dados']['_posterPosicao']['topo'])

        # Insere na segunda coluna, antes do bloco que já está na terceira.
        segundo = inserir(page, 2, .5)
        campo = page.locator(f'[data-id="{segundo["id"]}"][contenteditable="true"]')
        campo.fill(' '.join(['pesquisa'] * 400))
        campo.press('Tab')
        page.wait_for_function("""id => [...document.querySelectorAll('.poster-coluna [data-id]')]
          .filter(e => e.dataset.id === id).some(e => e.closest('.poster-coluna').dataset.posterColuna === '3')""", arg=segundo['id'])
        colunas = page.locator(f'.poster-coluna [data-id="{segundo["id"]}"]').evaluate_all(
            "es => [...new Set(es.map(e => e.closest('.poster-coluna').dataset.posterColuna))]")
        assert colunas == ['2', '3'], colunas
        conferir_posicao(page, segundo['id'], 2, segundo['dados']['_posterPosicao']['topo'])
        assert not erros, erros
        browser.close()
        print('OK: inserção real na terceira coluna, edição, NDJSON, reabertura, quatro modelos e fluxo 2 → 3.')
finally:
    servidor.terminate()
    servidor.wait(timeout=10)
