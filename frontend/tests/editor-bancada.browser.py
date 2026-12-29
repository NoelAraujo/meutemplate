#!/usr/bin/env python3
"""Integração da bancada (shell do editor) com o motor real.

Execute com Vite + backend locais (dados de teste isolados):
  MEUTEMPLATE_TEST_URL=http://127.0.0.1:15200 python3 tests/editor-bancada.browser.py
Também aceita URL de preview do build. Não usa projetos do usuário.
"""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

URL = os.environ.get('MEUTEMPLATE_TEST_URL', 'http://127.0.0.1:15200')
CHROME = os.environ.get('CHROME', '/usr/bin/chromium-browser')


def documento(page):
    return page.evaluate('async()=>JSON.stringify((await window.__testeSvelte.obterMotor()).documento())')


def selecionar_categoria(page, nome):
    tab = page.locator('.ribbon-categorias').get_by_role('button', name=nome, exact=True)
    if tab.get_attribute('aria-pressed') != 'true' or tab.get_attribute('aria-expanded') != 'true':
        tab.click()


def comando(page, target):
    # O motor deve receber o comando mesmo se o cartão precisar ser rolado até ele.
    page.locator('.ribbon-ferramenta').evaluate_all('''(es,target)=>{
      const b=es.find(e=>e.dataset.ribbonTarget===target);
      if(!b||b.disabled||b.hidden)throw Error('Comando indisponível: '+target);
      b.click();
    }''', target)


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
    context = browser.new_context(viewport={'width': 1440, 'height': 1000}, reduced_motion='reduce')
    page = context.new_page()
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(URL)
    page.wait_for_selector('#ribbon-editor')
    page.wait_for_selector('#paginas .papel')
    assert page.locator('.ribbon-editor').count() == 1
    assert page.locator('.nav-paginas').count() == 1
    selecionar_categoria(page, 'Inserir')
    cards = page.locator('.ribbon-grupo').count()
    visiveis = page.locator('.ribbon-grupo:visible').evaluate_all('(es)=>es.map(e=>e.dataset.categoria)')
    assert visiveis and set(visiveis) == {'Inserir'}, visiveis
    selecionar_categoria(page, 'Arquivo')
    visiveis = page.locator('.ribbon-grupo:visible').evaluate_all('(es)=>es.map(e=>e.dataset.categoria)')
    assert visiveis and set(visiveis) == {'Arquivo'}, visiveis
    assert page.locator('.ribbon-grupo').count() == cards
    print('OK: cada categoria mostra só os seus grupos, sem remover os outros')

    # Inserção real produz capítulos/folhas do paginador original.
    for _ in range(4):
        comando(page, 'inserir:capitulo')
    page.wait_for_function('document.querySelectorAll("#paginas .papel").length>=4')
    page.wait_for_timeout(200)
    assert page.evaluate('document.documentElement.dataset.paginasPares') == 'sim'
    geometria = page.locator('#paginas .papel').evaluate_all('''es=>es.slice(0,2).map(e=>({
      x:e.getBoundingClientRect().x,y:e.getBoundingClientRect().y,w:e.offsetWidth,h:e.offsetHeight
    }))''')
    assert abs(geometria[0]['y'] - geometria[1]['y']) < 2, geometria
    assert geometria[1]['x'] > geometria[0]['x']
    estado_documento = documento(page)
    pagina_inicial = page.locator('.nav-paginas [data-nav="atual"]').input_value()
    antes = page.locator('#ribbon-editor').bounding_box()
    page.locator('.nav-paginas [data-nav="pro"]').click()
    page.wait_for_function('document.querySelector(".area").scrollTop>10')
    depois = page.locator('#ribbon-editor').bounding_box()
    assert antes['y'] == depois['y']
    assert page.evaluate('window.scrollY') == 0
    # A rolagem é suave: o número só assenta quando ela termina.
    page.wait_for_function('(p) => document.querySelector(".nav-paginas [data-nav=atual]").value !== p', arg=pagina_inicial)
    campo = page.locator('#zoom-val')
    campo.fill('87')
    campo.press('Enter')
    assert campo.input_value() == '87%'
    assert page.evaluate("document.documentElement.style.getPropertyValue('--zoom')") == '0.87'
    campo.fill('130')
    campo.press('Escape')
    assert campo.input_value() == '87%'
    campo.fill('125%')
    campo.blur()
    assert campo.input_value() == '125%'
    zoom_antes = campo.input_value()
    page.locator('#zoom-mais').click()
    assert page.locator('#zoom-val').input_value() != zoom_antes
    print('OK: pares, paginação, rolagem interna e zoom reais')

    page.locator('#tab-blocos').click()
    assert page.evaluate('document.documentElement.dataset.painelEsq') == 'recolhido'
    page.locator('#tab-blocos').click()
    assert page.evaluate('document.documentElement.dataset.painelEsq') != 'recolhido'
    print('OK: recolher/abrir painel pelo dock')

    if not page.locator('#aparencia-editor').is_visible():
        page.locator('.dock-aparencia').click()
    page.wait_for_selector('#aparencia-editor')
    assert page.locator('#aba-estrutura').is_hidden()
    page.locator('#tab-aparencia').click()
    page.wait_for_function('document.documentElement.dataset.painelEsq==="recolhido"')
    page.wait_for_function("getComputedStyle(document.querySelector('.painel-esq')).visibility === 'hidden'")
    assert not page.locator('#aparencia-editor').is_visible()
    page.locator('#tab-aparencia').click()
    # Finaliza o blur dos campos do inspetor antes de comparar preferências de tela.
    page.wait_for_timeout(250)
    estado_documento = documento(page)
    tema = 'ita'
    page.locator('#aparencia-editor-tema').select_option(tema)
    cor = page.evaluate('getComputedStyle(document.documentElement).getPropertyValue("--editor-canvas").trim()')
    fundo = page.locator('.area').evaluate('(e)=>getComputedStyle(e).backgroundColor')
    page.locator('#aparencia-cardRadius').fill('0')
    page.locator('#aparencia-pageRadius').fill('3')
    assert page.locator('.ribbon-grupo').first.evaluate('(e)=>getComputedStyle(e).borderRadius') == '0px'
    assert page.locator('.papel').first.evaluate('(e)=>getComputedStyle(e).borderRadius') == '3px'
    geometria_depois = page.locator('.papel').first.evaluate('(e)=>({w:e.offsetWidth,h:e.offsetHeight})')
    assert geometria_depois == {'w': geometria[0]['w'], 'h': geometria[0]['h']}
    assert documento(page) == estado_documento
    page.locator('#aparencia-editor-tema').select_option('unifesp')
    assert page.locator('.area').evaluate('(e)=>getComputedStyle(e).backgroundColor') != fundo
    page.locator('#aparencia-editor-tema').select_option(tema)
    # Exportar e importar usa o formato real da personalização, não o documento.
    with page.expect_download() as download:
        page.locator('[data-aparencia="json"]').click()
    import json
    paleta_exportada = json.loads(Path(download.value.path()).read_text())
    assert paleta_exportada['colors']['canvas'] == cor
    page.locator('.aparencia-editor-arquivo').set_input_files({
        'name': 'paleta.json', 'mimeType': 'application/json',
        'buffer': json.dumps({**paleta_exportada, 'colors': {**paleta_exportada['colors'], 'accent': '#123456'}}).encode(),
    })
    page.wait_for_function('getComputedStyle(document.documentElement).getPropertyValue("--editor-accent").trim()==="#123456"')
    page.locator('[data-aparencia="desfazer"]').click()
    assert page.locator('#aparencia-editor-tema').input_value() == tema
    # O toggle escuro existente restaura a personalização ao ser desligado.
    comando(page, '#tema')
    page.wait_for_function('document.documentElement.dataset.tema==="escuro"')
    page.wait_for_function('getComputedStyle(document.documentElement).getPropertyValue("--editor-canvas").trim()==="#151c25"')
    comando(page, '#tema')
    page.wait_for_function('getComputedStyle(document.documentElement).getPropertyValue("--editor-canvas").trim()!=="#151c25"')
    assert page.locator('#aparencia-editor-tema').input_value() == tema
    page.reload()
    page.wait_for_selector('#ribbon-editor')
    if not page.locator('#aparencia-editor').is_visible():
        page.locator('.dock-aparencia').click()
    assert page.locator('#aparencia-editor-tema').input_value() == tema
    assert page.locator('#aparencia-cardRadius').input_value() == '0'
    assert page.evaluate('getComputedStyle(document.documentElement).getPropertyValue("--editor-canvas").trim()') == cor
    print('OK: temas e raios persistem sem alterar documento/medidas do papel')
    page.keyboard.press('Escape')
    assert not page.locator('#aparencia-editor').is_visible()

    # Zoom do navegador reduz o viewport CSS: todos os controles continuam alcançáveis.
    for width in [850, 640, 390, 320]:
        page.set_viewport_size({'width': width, 'height': 900})
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'), width
        assert page.locator('.ribbon-seta.ribbon-proxima').is_visible()
        assert page.locator('.nav-paginas').is_visible()
        assert page.locator('.area').bounding_box()['height'] > 200
        selecionar_categoria(page, 'Aparência')
        comando(page, 'aparencia')
        assert page.locator('#aparencia-editor').is_visible()
        page.locator('#tab-aparencia' if width > 680 else '[data-aparencia="fechar"]').click()
    print('OK: responsivo em 850/640/390/320 px, painel acessível')
    page.emulate_media(media='print')
    assert not page.locator('#ribbon-editor').is_visible()
    assert not page.locator('.nav-paginas').is_visible()
    assert page.locator('.papel').first.evaluate('(e)=>getComputedStyle(e).borderRadius') == '0px'
    assert not errors, errors
    print('OK: impressão sem chrome, sem erros de JavaScript')
    browser.close()
