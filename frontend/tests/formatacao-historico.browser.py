#!/usr/bin/env python3
"""Comandos de formato têm passos próprios de Desfazer/Refazer."""
import os
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/chromium-browser',args=['--no-sandbox'])
    page=b.new_page(viewport={'width':1440,'height':1000});erros=[];page.on('pageerror',lambda e:erros.append(str(e)))
    page.goto(os.environ.get('MEUTEMPLATE_TEST_URL','http://127.0.0.1:5200'));page.wait_for_selector('#ribbon-editor')
    page.locator('[data-ribbon-target="inserir:paragrafo"]').first.evaluate('(e)=>e.click()')
    campo=page.locator('#paginas [contenteditable=true][data-campo="texto"]').first
    def selecionar():
        campo.evaluate('''e=>{e.focus();const r=document.createRange();r.selectNodeContents(e);const s=getSelection();s.removeAllRanges();s.addRange(r);document.dispatchEvent(new Event('selectionchange'));}''')
    def texto():
        return page.evaluate('async()=>(await window.__testeSvelte.obterMotor()).documento().blocks.find(b=>b.tipo==="paragrafo").dados.texto')
    selecionar();page.keyboard.type('Texto que permanece')
    # Sem pausa ou blur: a formatação não pode compartilhar o checkpoint da digitação.
    selecionar();page.locator('#fmt-barra [data-fmt=bold]').click()
    assert texto()=='**Texto que permanece**',texto()
    page.keyboard.press('Control+z')
    assert texto()=='Texto que permanece',texto()
    assert campo.locator('b').count()==0
    page.keyboard.press('Control+Shift+z')
    assert texto()=='**Texto que permanece**',texto()
    # Botão da faixa e Ctrl+Z usam o mesmo histórico.
    page.locator('[data-ribbon-target="#desfazer"]').evaluate('(e)=>e.click()')
    assert texto()=='Texto que permanece',texto()
    selecionar();page.locator('#fmt-barra [data-fmt=italic]').click()
    selecionar();page.locator('#fmt-barra [data-fmt=underline]').click()
    page.keyboard.press('Control+z');assert texto()=='*Texto que permanece*',texto()
    page.keyboard.press('Control+z');assert texto()=='Texto que permanece',texto()
    # A mudança de fonte também ganha seu próprio passo.
    selecionar();page.get_by_role('button',name='Fonte do trecho selecionado',exact=True).click()
    page.locator('#fmt-fontes [data-fonte=roman]').click()
    page.wait_for_function('document.querySelector("#paginas [data-fonte-inline=roman]")!==null')
    page.keyboard.press('Control+z');assert texto()=='Texto que permanece',texto()
    selecionar();page.keyboard.press('Control+b')
    assert texto()=='**Texto que permanece**',texto()
    page.keyboard.press('Control+z');assert texto()=='Texto que permanece',texto()
    # O modo Sugerir não pode engolir o atalho de desfazer uma formatação.
    page.locator('#modo-sugerir').evaluate('(e)=>e.click()')
    selecionar();page.locator('#fmt-barra [data-fmt=bold]').click()
    assert texto()=='**Texto que permanece**',texto()
    page.keyboard.press('Control+z');assert texto()=='Texto que permanece',texto()
    page.keyboard.press('Control+Shift+z');assert texto()=='**Texto que permanece**',texto()
    page.keyboard.press('Control+z');assert texto()=='Texto que permanece',texto()
    # Ctrl+Z ainda cancela uma sugestão em digitação, sem desfazer o texto original.
    campo.evaluate("e=>{e.focus();const r=document.createRange();r.selectNodeContents(e);r.collapse(false);getSelection().removeAllRanges();getSelection().addRange(r)}")
    page.keyboard.type(' novo')
    assert page.locator('.rv-typing').count()>0
    page.keyboard.press('Control+z')
    assert page.locator('.rv-typing').count()==0
    assert texto()=='Texto que permanece',texto()
    assert not erros,erros
    print('OK: negrito, itálico, sublinhado e fonte independentes da digitação; Ctrl+Z, botão Desfazer, Refazer, Ctrl+B e modo Sugerir.')
    b.close()
