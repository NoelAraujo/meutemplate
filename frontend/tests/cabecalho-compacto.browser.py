#!/usr/bin/env python3
"""Cabeçalho em duas linhas: marca, abas do ribbon, projeto e ações juntos; a faixa de ferramentas embaixo.
MEUTEMPLATE_TEST_URL=http://127.0.0.1:5200 python3 frontend/tests/cabecalho-compacto.browser.py
"""
import os
from playwright.sync_api import sync_playwright

URL = os.environ.get('MEUTEMPLATE_TEST_URL', 'http://127.0.0.1:5200')
MEDIR = '''() => {
  const caixa = (s) => document.querySelector(s).getBoundingClientRect();
  const pecas = [...document.querySelectorAll('.barra > *, .barra-marca > *')]
    .filter((e) => getComputedStyle(e).position !== 'fixed').map((e) => [e.id || e.className, e.getBoundingClientRect()]).filter(([, r]) => r.width && r.height);
  const bate = [];
  pecas.forEach(([a, x], i) => pecas.slice(i + 1).forEach(([b, y]) => {
    if (x.left < y.right - 1 && y.left < x.right - 1 && x.top < y.bottom - 1 && y.top < x.bottom - 1) bate.push([a, b]);
  }));
  return { topo: caixa('.app').top, bate, vaza: document.documentElement.scrollWidth - innerWidth };
}'''

with sync_playwright() as p:
    navegador = p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/chromium-browser'), args=['--no-sandbox'])
    pagina = navegador.new_page(viewport={'width': 1500, 'height': 900})
    erros = []
    pagina.on('pageerror', lambda e: erros.append(str(e)))
    pagina.goto(URL)
    pagina.wait_for_selector('#ribbon-editor')
    pagina.wait_for_timeout(1000)
    pagina.evaluate("() => document.querySelector('#exemplo').click()")
    pagina.wait_for_selector('#projeto-salvar-nome', timeout=30000)

    for largura in (1920, 1500, 1360, 1300, 820, 390):
        pagina.set_viewport_size({'width': largura, 'height': 900})
        pagina.wait_for_timeout(250)
        medidas = pagina.evaluate(MEDIR)
        assert not medidas['bate'] and medidas['vaza'] <= 0, (largura, medidas)
        if largura >= 1360:
            assert medidas['topo'] <= 82, (largura, medidas)
    pagina.set_viewport_size({'width': 1500, 'height': 900})

    # Rotina não aparece ao lado do nome; problema, sim.
    estado = pagina.locator('#status-salvamento')
    for valor, aparece in (('salvo', False), ('salvando', False), ('erro', True), ('conflito', True), ('offline', True), ('permissao', True)):
        visivel = estado.evaluate("(el, v) => { el.dataset.estado = v; el.textContent = v; return !!el.getClientRects().length; }", valor)
        assert visivel == aparece, (valor, visivel)

    # Trocar de categoria não apaga a seleção do texto da folha.
    abas = pagina.locator('.barra .ribbon-categorias')
    assert pagina.locator('.ribbon-categorias').count() == 1
    campo = pagina.locator('#paginas [contenteditable="true"][data-campo="texto"]').first
    campo.evaluate("(el) => { el.focus(); getSelection().selectAllChildren(el); }")
    texto = pagina.evaluate('() => getSelection().toString()')
    abas.get_by_role('button', name='Inserir', exact=True).click()
    assert texto and pagina.evaluate('() => getSelection().toString()') == texto, 'a aba apagou a seleção'
    assert pagina.locator('.ribbon-grupo[data-categoria="Inserir"]').first.is_visible()
    abas.get_by_role('button', name='Inserir', exact=True).dblclick()
    pagina.wait_for_timeout(400)
    assert pagina.locator('.ribbon-faixa-shell').is_hidden() and pagina.locator('.ribbon-tamanho').is_hidden()
    assert pagina.evaluate(MEDIR)['topo'] <= 42

    # Aparência: o ícone do trilho abre e fecha, sem outro botão no painel.
    icone = pagina.locator('#tab-aparencia')
    icone.click()
    assert pagina.locator('#aparencia-editor').is_visible()
    assert pagina.locator('[data-aparencia="fechar"]').is_hidden()
    icone.click()
    pagina.wait_for_function("getComputedStyle(document.querySelector('.painel-esq')).visibility === 'hidden'")
    assert pagina.locator('#aparencia-editor').is_hidden()
    assert not erros, erros
    print('OK: cabeçalho em duas linhas, estados, seleção, recolher e Aparência')
    navegador.close()
