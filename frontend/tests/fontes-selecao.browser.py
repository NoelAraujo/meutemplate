#!/usr/bin/env python3
"""Fonte só no trecho, persistida na marcação e bloqueada em perfis normativos."""
import os
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get('CHROME','/usr/bin/chromium-browser'),args=['--no-sandbox'])
    page=browser.new_page(viewport={'width':1440,'height':1000},reduced_motion='reduce')
    errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto(os.environ.get('MEUTEMPLATE_TEST_URL','http://127.0.0.1:15200'))
    page.wait_for_selector('#ribbon-editor')
    assert not page.locator('.ribbon-grupo',has_text='Formatação').count()
    page.locator('[data-ribbon-target="inserir:paragrafo"]').first.evaluate('(b)=>b.click()')
    campo=page.locator('#paginas [contenteditable=true][data-campo="texto"]').first
    campo.wait_for()
    campo.evaluate('''e=>{e.focus();e.textContent='Antes alvo depois';e.dispatchEvent(new InputEvent('input',{bubbles:true,inputType:'insertText',data:e.textContent}));}''')
    page.wait_for_timeout(700)
    def selecionar_alvo():
        page.evaluate('''()=>{const e=document.querySelector('#paginas [contenteditable=true][data-campo="texto"]');e.focus();const walker=document.createTreeWalker(e,NodeFilter.SHOW_TEXT);let n;while(n=walker.nextNode()){const i=n.textContent.indexOf('alvo');if(i>=0){const r=document.createRange();r.setStart(n,i);r.setEnd(n,i+4);const s=getSelection();s.removeAllRanges();s.addRange(r);document.dispatchEvent(new Event('selectionchange'));return;}}throw Error('trecho não encontrado');}''')
    selecionar_alvo()
    fonte=page.get_by_role('button',name='Fonte do trecho selecionado',exact=True)
    fonte.click()
    assert not page.locator('.sugerir-selecao').is_visible()
    # O fundo das opções deve ser opaco e o texto escuro, sem herdar a barra escura:
    # em outra camada, os dois vinham da barra e as opções sumiam no menu branco.
    opcao=page.locator('#fmt-fontes [data-fonte="roman"]')
    assert opcao.evaluate('(e)=>getComputedStyle(e).backgroundColor') != 'rgba(0, 0, 0, 0)'
    cor_opcao,cor_barra=opcao.evaluate('(e)=>[getComputedStyle(e).color,getComputedStyle(document.querySelector("#fmt-barra [data-fmt=bold]")).color]')
    assert cor_opcao!=cor_barra,(cor_opcao,cor_barra)
    opcao.click()
    page.wait_for_selector('#paginas [data-fonte-inline="roman"]')
    page.wait_for_timeout(700)
    assert page.locator('#paginas [data-fonte-inline="roman"]').first.inner_text()=='alvo'
    assert 'MT Roman' in page.locator('#paginas [data-fonte-inline="roman"]').first.evaluate('(e)=>getComputedStyle(e).fontFamily')
    dados=page.evaluate('async()=>(await window.__testeSvelte.obterMotor()).documento().blocks.find(b=>b.tipo==="paragrafo").dados.texto')
    assert '\\fonte{roman}{alvo}' in dados, dados
    assert dados.startswith('Antes ') and dados.endswith(' depois'), dados
    with page.expect_download() as download:
        page.locator('[data-ribbon-target="#tex"]').evaluate('(b)=>b.click()')
    tex=open(download.value.path()).read()
    assert 'meutemplateFontesLivres' in tex and 'lmroman12-regular.otf' in tex
    selecionar_alvo();fonte.click();page.locator('#fmt-fontes [data-fonte="heros"]').click()
    page.wait_for_selector('#paginas [data-fonte-inline="heros"]')
    page.wait_for_timeout(700)
    assert page.locator('#paginas [data-fonte-inline="heros"]').first.inner_text()=='alvo'
    # A marcação salva atravessa um ciclo de arquivo do projeto sem perder a fonte.
    awaitable='async()=>{const m=await window.__testeSvelte.obterMotor();return m.serializarNDJSON()}'
    ndjson=page.evaluate(awaitable)
    assert '\\\\fonte{heros}' in ndjson, ndjson
    page.locator('#estilo-documento').evaluate("e=>{e.value='tg-ita';e.dispatchEvent(new Event('change',{bubbles:true}))}")
    page.wait_for_function('document.documentElement.dataset.perfilDocumento==="tg-ita"')
    selecionar_alvo()
    assert not fonte.is_visible()
    assert page.locator('#fmt-barra [data-fmt="bold"]').is_visible()
    assert 'MT Roman' not in campo.evaluate('(e)=>getComputedStyle(e).fontFamily')
    assert not errors, errors
    print('OK: fonte só no trecho, troca de fonte, marcação/LaTeX preservados, formatação contextual mantida e tipografia acadêmica protegida.')
    browser.close()
