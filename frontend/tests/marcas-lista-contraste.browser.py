#!/usr/bin/env python3
"""Os badges da lista de blocos ficam legíveis em todas as paletas, com a linha selecionada ou não.

Conta com o fundo e o texto que o navegador realmente pinta: a regra da linha selecionada
já deixou o texto do badge claro sobre o fundo claro dele, sem nenhum erro no console.

MEUTEMPLATE_TEST_URL=http://127.0.0.1:15200 python3 frontend/tests/marcas-lista-contraste.browser.py [foto.png]
"""
import os
import sys
from playwright.sync_api import sync_playwright

URL = os.environ.get('MEUTEMPLATE_TEST_URL', 'http://127.0.0.1:5200')
CHROMIUM = os.environ.get('CHROMIUM', '/usr/bin/chromium-browser')
FOTO = sys.argv[1] if len(sys.argv) > 1 else None
MINIMO = 4.5

# frontend/src/ui/aparencia-editor-modelo.mts (TEMAS_EDITOR e coresEscurasDoTema)
CHAVES = ['title', 'title-text', 'ribbon', 'panel', 'canvas', 'text', 'muted', 'border', 'accent', 'on-accent', 'selected']
PALETAS = {
    'meutemplate': ['#2b2a29', '#f5f3f1', '#ffffff', '#f1f3f6', '#292e36', '#24364b', '#5c697a', '#dce3ed', '#475569', '#ffffff', '#e7ecf2'],
    'ITA': ['#153951', '#ffffff', '#ffffff', '#edf3f8', '#142a3c', '#203748', '#526677', '#cddce7', '#1f4e79', '#ffffff', '#dceaf5'],
    'USP': ['#010337', '#ffffff', '#ffffff', '#f6f6fa', '#ededed', '#010337', '#5c5c72', '#d8d8e2', '#ebaf42', '#010337', '#fff0cd'],
    'UNIP': ['#0b4c8c', '#ffed00', '#ffffff', '#f0f4fa', '#122e50', '#193953', '#52667b', '#ccd9e7', '#0b4c8c', '#ffffff', '#fff9cf'],
    'UNIFESP': ['#075735', '#ffffff', '#ffffff', '#edf5f0', '#153b2d', '#213e32', '#526b5e', '#cbded1', '#0b7a4b', '#ffffff', '#dcefe3'],
    'FAPESP': ['#014282', '#ffffff', '#ffffff', '#eef2f8', '#18283e', '#243a55', '#54657c', '#ced9e7', '#014282', '#ffffff', '#dfeafa'],
    'escuro': None,
}

MEDIR = """() => {
    const tela = document.createElement('canvas'); tela.width = tela.height = 1;
    const ctx = tela.getContext('2d', { willReadFrequently: true });
    const pinta = (base, cor) => {
        if (base) { ctx.fillStyle = `rgb(${base[0]} ${base[1]} ${base[2]})`; ctx.fillRect(0, 0, 1, 1); } else ctx.clearRect(0, 0, 1, 1);
        ctx.fillStyle = cor; ctx.fillRect(0, 0, 1, 1);
        return [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3);
    };
    const lum = c => { const v = c.map(x => { x /= 255; return x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4; }); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; };
    const contraste = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };
    // Sobe até um fundo opaco e desce compondo as camadas translúcidas.
    const fundoDe = el => {
        const camadas = [];
        for (let n = el; n; n = n.parentElement) {
            const cor = getComputedStyle(n).backgroundColor;
            camadas.push(cor);
            const px = (() => { ctx.clearRect(0, 0, 1, 1); ctx.fillStyle = cor; ctx.fillRect(0, 0, 1, 1); return ctx.getImageData(0, 0, 1, 1).data[3]; })();
            if (px === 255) break;
        }
        let base = [255, 255, 255];
        for (const cor of camadas.reverse()) base = pinta(base, cor);
        return base;
    };
    return [...document.querySelectorAll('.lista-blocos .marca')].filter(m => m.offsetParent).map(m => {
        const fundo = fundoDe(m);
        const linha = m.closest('li[data-id]');
        return {
            classe: [...m.classList].find(c => c !== 'marca') || 'marca',
            selecionada: linha?.getAttribute('aria-selected') === 'true' && !m.closest('.filhos li[data-id] .filhos'),
            contraste: Math.round(contraste(pinta(fundo, getComputedStyle(m).color), fundo) * 10) / 10,
        };
    });
}"""

def aplicar(page, nome, valores):
    # O tema escuro vem do botão real do app: ele troca a paleta e liga data-tema.
    escuro = page.evaluate("document.documentElement.dataset.tema === 'escuro'")
    if (nome == 'escuro') != escuro:
        page.locator('[data-ribbon-target="#tema"]').first.evaluate('(b) => b.click()')
        # A troca de tema tem transição: medir antes do fim lê uma cor intermediária.
        page.wait_for_timeout(500)
    page.evaluate("""([chaves, valores]) => {
        chaves.forEach((c, i) => valores ? document.documentElement.style.setProperty('--editor-' + c, valores[i]) : document.documentElement.style.removeProperty('--editor-' + c));
    }""", [CHAVES, None if nome == 'escuro' else valores])
    page.wait_for_timeout(40)


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=CHROMIUM, args=['--no-sandbox'])
    page = browser.new_page(viewport={'width': 1440, 'height': 1000}, reduced_motion='reduce')
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('dialog', lambda d: d.accept())
    page.goto(URL)
    page.wait_for_selector('#ribbon-editor')
    page.wait_for_selector('#paginas .papel')
    page.locator('[data-ribbon-target="#exemplo"]').first.evaluate('(b) => b.click()')
    page.wait_for_function("document.querySelector('.capitulo-referencias') !== null", timeout=30000)
    page.wait_for_timeout(600)
    page.locator('[data-ribbon-target="inserir:exercicio-proposto"]').first.evaluate('(b) => b.click()')
    page.wait_for_selector('.lista-blocos .marca-papel', state='attached', timeout=15000)
    page.wait_for_timeout(500)
    # Abre o que estiver recolhido, para os badges entrarem na tela.
    page.evaluate("""() => {
        const m = document.querySelector('.lista-blocos .marca-papel');
        for (let n = m.parentElement; n; n = n.parentElement) if (n.matches?.('details')) n.open = true;
    }""")

    # Faz a medida com a linha do exercício selecionada e, depois, com uma referência citada selecionada.
    ruins, vistos = [], set()
    for selecao in ('.marca-papel', '.marca-citada'):
        page.evaluate("""(s) => {
            const li = document.querySelector(`.lista-blocos ${s}`)?.closest('li[data-id]');
            li?.querySelector(':scope > .rot')?.click();
        }""", selecao)
        page.wait_for_timeout(300)
        for nome, valores in PALETAS.items():
            aplicar(page, nome, valores)
            for m in page.evaluate(MEDIR):
                vistos.add((m['classe'], m['selecionada']))
                if m['contraste'] < MINIMO:
                    ruins.append((nome, m['classe'], 'selecionada' if m['selecionada'] else 'normal', m['contraste']))
    if FOTO:
        aplicar(page, 'escuro', None)
        page.evaluate("""() => {
            const li = document.querySelector('.lista-blocos .marca-papel').closest('li[data-id]');
            li.querySelector(':scope > .rot').click();
            li.scrollIntoView({ block: 'center' });
        }""")
        page.wait_for_timeout(300)
        page.screenshot(path=FOTO, clip={'x': 0, 'y': 190, 'width': 340, 'height': 810})
    print('Combinações vistas:', sorted(vistos))
    assert ('marca-papel', True) in vistos and ('marca-papel', False) in vistos, vistos
    assert ('marca-grupo', True) in vistos and ('marca-citada', False) in vistos, vistos
    assert not errors, errors
    assert not ruins, f'{len(sorted(set(ruins)))} combinações abaixo de {MINIMO}:1 → {sorted(set(ruins))}'
    print(f'OK: todos os badges vistos passam de {MINIMO}:1 nas {len(PALETAS)} paletas.')
    browser.close()
