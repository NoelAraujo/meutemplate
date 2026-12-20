#!/usr/bin/env python3
"""União de parágrafos ao apagar uma seleção entre blocos no modo fluido.

Cobre o caso comum de dois parágrafos, variações de metadados (coluna, área,
grupo/papel) e a seleção entre fragmentos de um mesmo parágrafo dividido entre
páginas. Usa uma instância local do editor; sem MEUTEMPLATE_TEST_URL sobe um
Vite próprio.

    MEUTEMPLATE_TEST_URL=http://127.0.0.1:15200 python3 frontend/tests/edicao-fluida-uniao.browser.py
"""
import json
import os
import socket
import subprocess
import tempfile
import time
import urllib.request
from pathlib import Path

from playwright.sync_api import sync_playwright

FRONTEND = Path(__file__).resolve().parents[1]
CHROME = os.environ.get('CHROME', '/usr/bin/chromium-browser')
URL = os.environ.get('MEUTEMPLATE_TEST_URL')
if not URL:
    with socket.socket() as sock:
        sock.bind(('127.0.0.1', 0))
        PORTA = sock.getsockname()[1]
    LOG = tempfile.TemporaryFile()
    SERVIDOR = subprocess.Popen(
        ['node', 'node_modules/vite/bin/vite.js', '--host', '127.0.0.1',
         '--port', str(PORTA), '--strictPort'], cwd=FRONTEND,
        stdout=LOG, stderr=subprocess.STDOUT)
    URL = f'http://127.0.0.1:{PORTA}'
    for _ in range(120):
        try:
            urllib.request.urlopen(URL, timeout=.3).close()
            break
        except OSError:
            time.sleep(.1)
    else:
        SERVIDOR.kill()
        raise RuntimeError('Vite não subiu')
else:
    SERVIDOR = None


def documento(blocks, literal=False):
    return {'blocks': blocks, 'literal': literal, 'nocite': False,
            'estilo': {'id': 'artbook', 'versao': 1}, 'metadadosAcademicos': {}}


def par(id_, texto, **extra):
    return {'id': id_, 'tipo': 'paragrafo', 'dados': {'texto': texto, **extra}}


def abrir(navegador, doc):
    contexto = navegador.new_context(viewport={'width': 1500, 'height': 1100})
    pagina = contexto.new_page()
    pagina.set_default_timeout(6000)
    erros = []
    pagina.on('pageerror', lambda erro: erros.append(str(erro)))
    pagina.add_init_script(
        "localStorage.setItem('artbook-doc-v2', %s);"
        "localStorage.setItem('artbook-edicao-fluida-v1', 'sim');"
        % json.dumps(json.dumps(doc)))
    pagina.goto(URL)
    pagina.wait_for_function('window.__artbook && document.querySelector("#paginas .par")', timeout=15000)
    pagina.wait_for_timeout(300)
    return contexto, pagina, erros


def blocos(pagina):
    return pagina.evaluate("""async () => {
      const st = await import('/src/state.ts');
      return st.doc.blocks.map((b) => ({ id: b.id, tipo: b.tipo, dados: b.dados, coluna: b.coluna }));
    }""")


def selecionar(pagina, inicio, fim):
    pagina.evaluate("""({ inicio, fim }) => {
      const a = document.querySelector('#paginas [data-id="' + inicio.id + '"][data-campo="texto"]');
      const b = [...document.querySelectorAll('#paginas [data-id="' + fim.id + '"][data-campo="texto"]')].at(-1);
      a.focus();
      const s = getSelection(); s.removeAllRanges();
      const r = document.createRange();
      r.setStart(a.firstChild, inicio.offset);
      r.setEnd(b.firstChild, fim.offset);
      s.addRange(r);
    }""", {'inicio': inicio, 'fim': fim})


with sync_playwright() as pw:
    navegador = pw.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])

    # 1. Dois parágrafos com metadados diferentes: a seleção une o que sobra no
    #    bloco de início e remove o bloco final.
    ctx, pagina, erros = abrir(navegador, documento([
        par('p1', 'AAA BBB CCC'),
        par('p2', 'DDD EEE FFF', _area='b', _grupo='g2', _papel='resolucao'),
    ]))
    selecionar(pagina, {'id': 'p1', 'offset': 3}, {'id': 'p2', 'offset': 3})
    pagina.keyboard.press('Backspace')
    pagina.wait_for_timeout(400)
    estado = blocos(pagina)
    assert [b['id'] for b in estado] == ['p1'], estado
    assert estado[0]['dados']['texto'].replace('​', '') == 'AAA EEE FFF', estado
    assert not erros, erros
    pagina.keyboard.press('Control+z')
    pagina.wait_for_timeout(300)
    assert [b['id'] for b in blocos(pagina)] == ['p1', 'p2']
    print('metadados diferentes e desfazer OK', flush=True)
    ctx.close()

    # 2. Um bloco de outro tipo inteiramente coberto entre as pontas também sai.
    ctx, pagina, erros = abrir(navegador, documento([
        par('p1', 'AAA BBB CCC'),
        {'id': 'meio', 'tipo': 'citacao', 'dados': {'texto': 'MEIO'}},
        par('p2', 'DDD EEE FFF'),
    ]))
    selecionar(pagina, {'id': 'p1', 'offset': 3}, {'id': 'p2', 'offset': 3})
    pagina.keyboard.press('Backspace')
    pagina.wait_for_timeout(400)
    estado = blocos(pagina)
    assert [b['id'] for b in estado] == ['p1'], estado
    assert estado[0]['dados']['texto'].replace('​', '') == 'AAA EEE FFF', estado
    assert not erros, erros
    print('bloco intermediário removido OK', flush=True)
    ctx.close()

    # 3. Um parágrafo repartido entre páginas: seleção entre fragmentos do
    #    mesmo bloco funde o prefixo e o sufixo.
    texto = ('palavra ' * 600).strip()
    ctx, pagina, erros = abrir(navegador, documento([par('p1', texto)]))
    local = pagina.locator('#paginas .par[data-id="p1"][data-campo="texto"]')
    fragmentos = local.count()
    assert fragmentos > 1, fragmentos
    trechos = local.evaluate_all("els => els.map(e => e.textContent.replace(/\u200b/g, ''))")
    selecionar(pagina, {'id': 'p1', 'offset': 8}, {'id': 'p1', 'offset': 8})
    pagina.keyboard.press('Backspace')
    pagina.wait_for_timeout(500)
    estado = blocos(pagina)
    assert [b['id'] for b in estado] == ['p1'], estado
    assert estado[0]['dados']['texto'].replace('​', '') == trechos[0][:8] + trechos[-1][8:], estado[0]['dados']['texto'][:80]
    assert not erros, erros
    print('fragmentos do mesmo parágrafo OK', flush=True)
    ctx.close()

    navegador.close()

if SERVIDOR:
    SERVIDOR.terminate()
    SERVIDOR.wait(timeout=5)
