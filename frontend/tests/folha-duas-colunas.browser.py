#!/usr/bin/env python3
"""Em duas colunas, os exercícios enchem a esquerda, continuam na direita e só então mudam de folha.

MEUTEMPLATE_TEST_URL=http://127.0.0.1:15200 python3 frontend/tests/folha-duas-colunas.browser.py [pasta-das-fotos]
"""
import os
import sys
from playwright.sync_api import sync_playwright

URL = os.environ.get('MEUTEMPLATE_TEST_URL', 'http://127.0.0.1:5200')
CHROMIUM = os.environ.get('CHROMIUM', '/usr/bin/chromium-browser')
FOTOS = sys.argv[1] if len(sys.argv) > 1 else None
QUANTIDADE = 14

POSICOES = """() => {
    const folhas = [...document.querySelectorAll('#paginas > .papel')];
    const titulos = [...document.querySelectorAll('#paginas .exercicio-titulo')].map(t => {
        const coluna = t.closest('.coluna'), folha = t.closest('.papel');
        const g = t.dataset.id;
        return {
            n: t.querySelector('.num').textContent.trim(),
            folha: folhas.indexOf(folha),
            lado: coluna.getBoundingClientRect().left < folha.getBoundingClientRect().left + folha.getBoundingClientRect().width / 2 ? 0 : 1,
            y: Math.round(t.getBoundingClientRect().top),
        };
    });
    return { titulos, folhas: folhas.length };
}"""
GRUPOS_INTEIROS = """async () => {
    const m = await window.__testeSvelte.obterMotor();
    const porGrupo = new Map();
    for (const b of m.documento().blocks) {
        const g = b.dados._grupo; if (!g) continue;
        const el = document.querySelector(`#paginas [data-id="${b.id}"]`);
        if (!el) continue;
        const coluna = el.closest('.coluna');
        (porGrupo.get(g) || porGrupo.set(g, new Set()).get(g)).add(coluna);
    }
    return [...porGrupo.entries()].filter(([, c]) => c.size > 1).map(([g]) => g);
}"""


def comando(page, alvo):
    page.locator(f'[data-ribbon-target="{alvo}"]').first.evaluate('(b) => b.click()')


def conferir(nome, r, grupos_partidos):
    t = r['titulos']
    assert len(t) == QUANTIDADE, (nome, len(t))
    # As duas colunas da mesma folha começam na mesma altura.
    for folha in range(r['folhas']):
        topos = {lado: min((x['y'] for x in t if x['folha'] == folha and x['lado'] == lado), default=None) for lado in (0, 1)}
        if None not in topos.values():
            assert abs(topos[0] - topos[1]) <= 2, (nome, 'colunas desalinhadas no topo', folha, topos)
    # A ordem de leitura (folha, lado, altura) é a ordem dos números.
    lidos = sorted(t, key=lambda x: (x['folha'], x['lado'], x['y']))
    assert [x['n'] for x in lidos] == [f'{i:02d} /' for i in range(1, QUANTIDADE + 1)], (nome, lidos)
    assert r['folhas'] >= 2, (nome, 'o caso precisa passar de uma folha', r['folhas'])
    # Nenhuma folha começa pela direita, e só a última pode deixar a direita vazia.
    for folha in range(r['folhas']):
        lados = {x['lado'] for x in t if x['folha'] == folha}
        assert 0 in lados, (nome, 'folha sem a coluna da esquerda', folha, lidos)
        if folha < r['folhas'] - 1:
            assert 1 in lados, (nome, 'mudou de folha sem usar a coluna da direita', folha, lidos)
    assert not grupos_partidos, (nome, 'exercício partido entre colunas', grupos_partidos)
    print(f"OK: {nome}: {QUANTIDADE} exercícios em {r['folhas']} folhas, da esquerda para a direita")


def foto(page, nome):
    if FOTOS:
        page.locator('.lupa, #paginas').first.screenshot(path=os.path.join(FOTOS, nome + '.png'))


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=CHROMIUM, args=['--no-sandbox'])

    # Folha de exercícios do Artbook, com páginas lado a lado (o espelhamento par/ímpar) e sem.
    for revista in (True, False):
        page = browser.new_page(viewport={'width': 1500, 'height': 1250})
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto(URL)
        page.wait_for_selector('#ribbon-editor')
        page.wait_for_selector('#paginas .papel')
        for _ in range(QUANTIDADE):
            comando(page, 'inserir:exercicio-proposto')
            page.wait_for_timeout(120)
        comando(page, '#material-somente-exercicios')
        page.wait_for_timeout(300)
        comando(page, '#material-layout-duas-colunas')
        page.wait_for_timeout(700)
        if (page.locator('[data-ribbon-target="#revista"]').get_attribute('aria-pressed') == 'true') != revista:
            comando(page, '#revista')
            page.wait_for_timeout(500)
        nome = 'Artbook ' + ('lado a lado' if revista else 'folha a folha')
        conferir(nome, page.evaluate(POSICOES), page.evaluate(GRUPOS_INTEIROS))
        foto(page, 'artbook-' + ('revista' if revista else 'simples'))
        comando(page, '#material-aluno')
        page.wait_for_timeout(600)
        conferir(nome + ', versão do aluno', page.evaluate(POSICOES), page.evaluate(GRUPOS_INTEIROS))
        assert not errors, errors
        page.close()

    # Modelo Página limpa em duas colunas.
    page = browser.new_page(viewport={'width': 1500, 'height': 1250})
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(URL)
    # Abre como o app abre um projeto salvo: o modelo vem do documento, com as folhas de estilo dele.
    page.evaluate("""() => localStorage.setItem('artbook-doc-v2', JSON.stringify({
        blocks: [], literal: false, nocite: false,
        estilo: { id: 'pagina-duas-colunas', versao: 1 }, metadadosAcademicos: {},
    }))""")
    page.reload()
    page.wait_for_selector('#ribbon-editor')
    page.wait_for_selector('#paginas .papel')
    for _ in range(QUANTIDADE):
        comando(page, 'inserir:exercicio-proposto')
        page.wait_for_timeout(120)
    page.wait_for_timeout(600)
    assert page.evaluate('document.documentElement.dataset.perfilDocumento') == 'pagina-duas-colunas'
    larguras = page.evaluate("""() => {
        const g = document.querySelector('#paginas .grade');
        return [g.querySelector('.coluna-texto').offsetWidth, g.querySelector('.coluna-nota').offsetWidth];
    }""")
    assert abs(larguras[0] - larguras[1]) < 2, ('colunas de larguras diferentes', larguras)
    conferir('Página limpa · 2 colunas', page.evaluate(POSICOES), page.evaluate(GRUPOS_INTEIROS))
    foto(page, 'pagina-limpa')
    assert not errors, errors
    browser.close()
