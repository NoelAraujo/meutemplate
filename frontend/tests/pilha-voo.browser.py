#!/usr/bin/env python3
"""O voo das folhas ao empilhar: sai do lugar certo, pousa na pilha e não dá salto no fim.

Pausa a animação e confere as poses, porque uma folha no lugar errado não gera erro
nenhum: foi assim que as pré-textuais pousaram sobre a página seguinte, sem ninguém
acusar, quando a camada `perfis` passou a vencer o `position: absolute` da classe.

MEUTEMPLATE_TEST_URL=http://127.0.0.1:15200 python3 frontend/tests/pilha-voo.browser.py
"""
import os
from playwright.sync_api import sync_playwright

URL = os.environ.get('MEUTEMPLATE_TEST_URL', 'http://127.0.0.1:5200')
CHROMIUM = os.environ.get('CHROMIUM', '/usr/bin/chromium-browser')

PREPARAR = """(alvo) => {
    const area = document.querySelector('.area');
    const antes = new Map([...document.querySelectorAll('#paginas > .papel')].map(f => [f, f.getBoundingClientRect()]));
    document.querySelector(`[data-ribbon-target="${alvo}"]`).click();
    const pagina = document.querySelector('#paginas');
    const animacoes = pagina.getAnimations({ subtree: true });
    animacoes.forEach(a => a.pause());
    const voo = animacoes.filter(a => a.effect.target.classList?.contains('pilha-em-voo'));
    const leque = animacoes.filter(a => a.effect.target.tagName === 'SPAN');
    const pose = T => { animacoes.forEach(a => { a.currentTime = T; }); };
    const fim = Math.max(...animacoes.map(a => a.effect.getComputedTiming().endTime));
    pose(0);
    const inicio = voo.map(a => {
        const f = a.effect.target, r = f.getBoundingClientRect(), o = antes.get(f);
        const s = getComputedStyle(f);
        return { posicao: s.position, z: Number(s.zIndex), dx: Math.abs(r.left - o.left), dy: Math.abs(r.top - o.top) };
    });
    // Com as duas pilhas ligadas há duas âncoras: vale a da pilha que está sendo alternada.
    const capa = document.querySelector(alvo.includes('pos') ? '.postextuais-leque' : '.pretextuais-leque').parentElement;
    const seguinte = capa.parentElement.querySelector(':scope > .papel[data-pilha-quantidade] ~ .papel:not(.pretextual-empilhada-oculta, .postextual-empilhada-oculta, .pilha-em-voo)');
    const ancora = capa.getBoundingClientRect();
    pose(fim - 1);
    const centro = r => [(r.left + r.right) / 2, (r.top + r.bottom) / 2];
    const [cx, cy] = centro(ancora);
    const pouso = voo.map(a => { const [x, y] = centro(a.effect.target.getBoundingClientRect()); return Math.hypot(x - cx, y - cy); });
    const seguinteNoFimDoVoo = seguinte ? seguinte.getBoundingClientRect() : null;
    const atrasosLeque = leque.map(a => a.effect.getTiming().delay);
    const zCapa = getComputedStyle(capa).zIndex;
    animacoes.forEach(a => { try { a.finish(); } catch { /* a cancelada não termina */ } });
    return new Promise(pronto => setTimeout(() => {
        const depois = seguinte ? seguinte.getBoundingClientRect() : null;
        pronto({
            voando: voo.length, inicio, pouso, zCapa, atrasosLeque, largura: ancora.width,
            pulo: seguinte ? Math.hypot(depois.left - seguinteNoFimDoVoo.left, depois.top - seguinteNoFimDoVoo.top) : 0,
            restos: document.querySelectorAll('.pilha-em-voo').length,
            ocultas: [...document.querySelectorAll('#paginas > .papel')].filter(f => getComputedStyle(f).display === 'none').length,
            rolagem: area.scrollTop,
        });
    }, 200));
}"""


def conferir(nome, r):
    assert r['voando'] >= 1, (nome, r)
    for f in r['inicio']:
        assert f['posicao'] == 'absolute', (nome, 'folha em voo fora de absolute', f)
        assert f['dx'] < 2 and f['dy'] < 2, (nome, 'folha não saiu do próprio lugar', f)
        assert f['z'] < 0, (nome, 'a folha em voo tem de ficar atrás da âncora e das vizinhas', f)
    for distancia in r['pouso']:
        # Rotação de até 5° em torno da base desloca o centro: tolera até 10% da largura.
        assert distancia < r['largura'] * .1, (nome, 'folha pousou fora da pilha', r['pouso'], r['largura'])
    assert r['pulo'] < 1, (nome, 'a folha seguinte pula ao fim da animação', r['pulo'])
    assert r['atrasosLeque'] == sorted(r['atrasosLeque']) or len(set(r['atrasosLeque'])) == 1, (nome, r['atrasosLeque'])
    assert r['restos'] == 0, (nome, r)
    assert r['ocultas'] >= 1, (nome, r)
    print(f"OK: {nome}: {r['voando']} folhas, do lugar certo para a pilha, sem salto ao terminar")


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=CHROMIUM, args=['--no-sandbox'])
    page = browser.new_page(viewport={'width': 1640, 'height': 1110})
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('dialog', lambda d: d.accept())
    page.goto(URL)
    page.wait_for_selector('#ribbon-editor')
    page.wait_for_selector('#paginas .papel')
    page.locator('[data-ribbon-target="#exemplo"]').first.evaluate('(b) => b.click()')
    page.wait_for_function("document.querySelector('.capitulo-referencias') !== null", timeout=30000)
    page.wait_for_timeout(900)

    def alternar(alvo, ligado):
        botao = page.locator(f'[data-ribbon-target="{alvo}"]').first
        if (botao.get_attribute('aria-pressed') == 'true') != ligado:
            botao.evaluate('(b) => b.click()')
            page.wait_for_timeout(1300)

    # Pré-textuais em duas colunas e em uma: a coluna muda o destino de cada folha.
    for revista in (True, False):
        alternar('#revista', revista)
        if not revista:
            # Encaixada na largura, a folha seguinte fica fora da tela e, de propósito, não voa.
            page.locator('[data-ribbon-target="#zoom-pagina"]').first.evaluate('(b) => b.click()')
            page.wait_for_timeout(300)
        alternar('#empilhar-pretextuais', False)
        page.evaluate("document.querySelector('.area').scrollTop = 0")
        page.wait_for_timeout(300)
        conferir('pré-textuais ' + ('lado a lado' if revista else 'em uma coluna'), page.evaluate(PREPARAR, '#empilhar-pretextuais'))

    alternar('#revista', True)
    alternar('#empilhar-pos-textuais', False)
    page.evaluate("""() => {
        const a = document.querySelector('.area');
        const c = document.querySelector('.capitulo-referencias').closest('.papel').getBoundingClientRect();
        a.scrollTop += c.top - a.getBoundingClientRect().top - 90;
    }""")
    page.wait_for_timeout(300)
    conferir('pós-textuais', page.evaluate(PREPARAR, '#empilhar-pos-textuais'))

    assert not errors, errors
    browser.close()
