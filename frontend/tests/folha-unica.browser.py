#!/usr/bin/env python3
"""Uma folha por vez: só a folha de interesse na bancada, e a rolagem não troca de folha.

MEUTEMPLATE_TEST_URL=http://127.0.0.1:15200 python3 frontend/tests/folha-unica.browser.py
MEUTEMPLATE_FOTOS=/pasta grava retratos da tela.
"""
import os
from playwright.sync_api import sync_playwright

URL = os.environ.get('MEUTEMPLATE_TEST_URL', 'http://127.0.0.1:15200')
FOTOS = os.environ.get('MEUTEMPLATE_FOTOS')
ESTADO = """() => {
    const folhas = [...document.querySelectorAll('#paginas > .papel')];
    const area = document.querySelector('.area'), a = area.getBoundingClientRect();
    return {
        total: folhas.length,
        visiveis: folhas.map((f, i) => getComputedStyle(f).display === 'none' ? -1 : i).filter(i => i >= 0),
        modo: document.documentElement.dataset.folhaUnica ?? null,
        pares: document.documentElement.dataset.paginasPares,
        nav: Number(document.querySelector('.nav-paginas [data-nav="atual"]').value) - 1,
        rolagem: area.scrollTop, maximo: area.scrollHeight - area.clientHeight,
        naTela: folhas.map((f, i) => { const r = f.getBoundingClientRect(); return r.height && r.bottom > a.top && r.top < a.bottom ? i : -1; }).filter(i => i >= 0),
        foco: folhas.findIndex(f => f.contains(document.activeElement)),
    };
}"""

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get('CHROMIUM', '/usr/bin/chromium-browser'), args=['--no-sandbox'])
    page = browser.new_page(viewport={'width': 1440, 'height': 900}, reduced_motion='reduce')
    page.set_default_timeout(15000)
    erros = []
    page.on('pageerror', lambda e: erros.append(str(e)))
    page.on('dialog', lambda d: d.accept())
    page.goto(URL)
    page.wait_for_selector('#ribbon-editor')
    page.wait_for_selector('#paginas .papel')
    page.locator('[data-ribbon-target="#exemplo"]').first.evaluate('(b) => b.click()')
    page.wait_for_function("document.querySelector('.capitulo-referencias') !== null", timeout=30000)
    page.wait_for_timeout(900)

    def estado():
        page.wait_for_timeout(350)
        return page.evaluate(ESTADO)

    def clicar(alvo):
        page.locator(f'[data-ribbon-target="{alvo}"]').first.evaluate('(b) => b.click()')

    def pressionado(alvo):
        return page.locator(f'[data-ribbon-target="{alvo}"]').first.get_attribute('aria-pressed') == 'true'

    def foto(nome):
        if FOTOS:
            page.screenshot(path=f'{FOTOS}/{nome}.png')

    def so_uma(e, qual=None):
        assert len(e['visiveis']) == 1, e
        assert e['visiveis'][0] == e['nav'], ('navegador e folha discordam', e)
        if qual is not None:
            assert e['visiveis'][0] == qual, (qual, e)

    antes = estado()
    assert antes['total'] >= 4 and antes['modo'] is None and len(antes['visiveis']) > 1, antes
    assert not pressionado('#folha-unica')

    clicar('#folha-unica')
    e = estado()
    so_uma(e)
    assert e['modo'] == 'monte' and e['pares'] == 'nao' and pressionado('#folha-unica'), e
    page.get_by_role('tab', name='Layout').or_(page.locator('.ribbon-categorias button', has_text='Layout')).first.click()
    clicar('#zoom-pagina')
    page.wait_for_timeout(300)
    foto('ligado')
    clicar('#zoom-largura')
    print('OK: ligar deixa uma folha, com o monte atrás')

    # O ponto da função: rolar até o fim, e além dele, não troca de folha.
    caixa = page.locator('.area').bounding_box()
    page.mouse.move(caixa['x'] + caixa['width'] / 2, caixa['y'] + caixa['height'] / 2)
    for _ in range(12):
        page.mouse.wheel(0, 1500)
    fim = estado()
    so_uma(fim, e['visiveis'][0])
    assert abs(fim['rolagem'] - fim['maximo']) < 2, fim
    print('OK: rolar não troca de folha')

    page.locator('.nav-paginas [data-nav="atual"]').fill('1')
    page.keyboard.press('Enter')
    so_uma(estado(), 0)
    page.locator('.nav-paginas [data-nav="pro"]').click()
    so_uma(estado(), 1)
    page.locator('.nav-paginas [data-nav="atual"]').fill(str(e['total']))
    page.keyboard.press('Enter')
    ultimo = estado()
    so_uma(ultimo, e['total'] - 1)
    assert ultimo['naTela'] == [e['total'] - 1], ultimo
    print('OK: o navegador troca de folha')

    # Selecionar um bloco na lista traz a folha dele.
    alvo = page.evaluate("""() => {
        const folhas = [...document.querySelectorAll('#paginas > .papel')];
        const contagem = {};
        folhas.forEach((f, i) => { for (const id of new Set([...f.querySelectorAll('[data-id][data-nome]')].map(x => x.dataset.id))) (contagem[id] ??= []).push(i); });
        for (const li of document.querySelectorAll('#lista-blocos li[data-id]')) {
            const onde = contagem[li.dataset.id];
            if (onde?.length === 1 && onde[0] > 0 && onde[0] < folhas.length - 1) return { id: li.dataset.id, folha: onde[0] };
        }
        return null;
    }""")
    assert alvo
    page.locator(f'#lista-blocos li[data-id="{alvo["id"]}"]').first.evaluate('(li) => (li.querySelector(".rot") ?? li).click()')
    so_uma(estado(), alvo['folha'])
    print('OK: selecionar na lista traz a folha do bloco')

    page.reload()
    page.wait_for_selector('#ribbon-editor')
    page.wait_for_function(f"document.querySelectorAll('#paginas > .papel').length === {e['total']}")
    page.wait_for_timeout(1200)
    so_uma(estado(), alvo['folha'])
    print('OK: F5 mantém o modo e a folha')

    page.emulate_media(media='print')
    impressas = page.evaluate("[...document.querySelectorAll('#paginas > .papel')].filter(f => getComputedStyle(f).display !== 'none').length")
    assert impressas == e['total'], impressas
    assert page.evaluate("getComputedStyle(document.querySelector('#paginas'), '::before').content") in ('none', 'normal')
    page.emulate_media(media='screen')
    print('OK: a impressão sai com todas as folhas')

    # Celular: o modo fica suspenso e volta com a largura.
    page.set_viewport_size({'width': 420, 'height': 860})
    assert estado()['modo'] is None
    page.set_viewport_size({'width': 1440, 'height': 900})
    so_uma(estado())
    print('OK: suspenso no celular e de volta na mesa')

    onde = estado()['visiveis'][0]
    clicar('#folha-unica')
    fora = estado()
    assert fora['modo'] is None and len(fora['visiveis']) == len(antes['visiveis']) and fora['pares'] == antes['pares'], (antes, fora)
    capa = max(i for i in fora['visiveis'] if i <= onde)
    assert capa in fora['naTela'], (capa, fora)
    print('OK: desligar devolve a bancada, na mesma folha')

    for botao in ('#revista', '#empilhar-pretextuais', '#empilhar-capitulos'):
        if page.evaluate('(s) => document.querySelector(s).hidden', botao):
            continue
        clicar('#folha-unica')
        so_uma(estado())
        assert not pressionado(botao), botao
        clicar(botao)
        assert estado()['modo'] is None and pressionado(botao), botao
    print('OK: lado a lado e pilhas saem do modo e entregam o que foi pedido')

    # Documento novo: o parágrafo que nasce na folha seguinte (Enter) a traz junto com o cursor.
    contexto = browser.new_context(viewport={'width': 1440, 'height': 900}, reduced_motion='reduce')
    page = contexto.new_page()
    page.set_default_timeout(15000)
    page.on('pageerror', lambda e: erros.append(str(e)))
    page.goto(URL)
    page.wait_for_selector('#ribbon-editor')
    page.locator('[data-ribbon-target="inserir:capitulo"]').first.evaluate('(b) => b.click()')
    page.locator('[data-ribbon-target="inserir:paragrafo"]').first.evaluate('(b) => b.click()')
    clicar('#folha-unica')
    page.wait_for_timeout(400)
    page.locator('#paginas .papel:not(.folha-unica-oculta) p[contenteditable="true"], #paginas .papel:not(.folha-unica-oculta) [data-campo="texto"][contenteditable="true"]').last.click()
    inicial = estado()
    for _ in range(25):
        page.keyboard.press('End')
        page.keyboard.press('Enter')
        page.wait_for_timeout(250)
        page.keyboard.insert_text('Texto curto. ' * 25)
        page.wait_for_timeout(500)
        if estado()['total'] > inicial['total']:
            break
    page.keyboard.press('End')
    page.keyboard.press('Enter')
    page.wait_for_timeout(700)
    page.keyboard.type('FIMDOTEXTO')
    page.wait_for_timeout(900)
    t = estado()
    assert t['total'] > inicial['total'], (inicial, t)
    so_uma(t, t['total'] - 1)
    assert t['foco'] == t['visiveis'][0], t
    assert page.evaluate("[...document.querySelectorAll('#paginas > .papel')].at(-1).textContent.includes('FIMDOTEXTO')")
    foto('digitando')
    print('OK: o cursor que passa de folha a traz junto, sem perder texto')

    assert not erros, erros
    browser.close()
