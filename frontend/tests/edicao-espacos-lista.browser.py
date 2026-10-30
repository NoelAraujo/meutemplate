#!/usr/bin/env python3
"""Digitação com pausa, novos itens e renomeação em pasta nativa isolada (OPFS).
Requer Vite + backend; MEUTEMPLATE_TEST_URL seleciona a instância.
A pasta usada vive no perfil descartável do Chromium, fora dos projetos do usuário.
"""
import os
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium-browser',args=['--no-sandbox']);page=b.new_page(viewport={'width':1440,'height':1000});page.set_default_timeout(10000)
 erros=[];page.on('pageerror',lambda e: erros.append(str(e)))
 page.add_init_script('''window.showDirectoryPicker=async()=>{const d=await (await navigator.storage.getDirectory()).getDirectoryHandle('aqui',{create:true});d.queryPermission=async()=> 'granted';d.requestPermission=async()=> 'granted';return d;}''')
 page.goto(os.environ.get('MEUTEMPLATE_TEST_URL','http://127.0.0.1:5200'));page.wait_for_selector('#ribbon-editor')
 page.locator('[data-ribbon-target="inserir:paragrafo"]').first.evaluate('(b)=>b.click()')
 campo=page.locator('#paginas [contenteditable=true][data-campo="texto"]').first
 campo.evaluate('(e)=>e.focus()');page.keyboard.press('Control+a');page.keyboard.type('Antes ');page.wait_for_timeout(900);page.keyboard.type('depois');page.wait_for_timeout(900)
 assert campo.inner_text().replace('\u200b','')=='Antes depois'
 campo.evaluate('(e)=>e.blur()');page.wait_for_timeout(600)
 page.locator('[data-ribbon-target="inserir:lista"]').first.evaluate('(b)=>b.click()')
 page.get_by_role('button',name='Com marcadores',exact=False).click()
 page.wait_for_timeout(600)
 lista=page.locator('#paginas [data-campo="itens"]').first;lista.evaluate('(e)=>{e.focus();const r=document.createRange();r.selectNodeContents(e);r.collapse(false);getSelection().removeAllRanges();getSelection().addRange(r)}');page.keyboard.press('End');page.keyboard.press('Enter');page.wait_for_timeout(900);page.keyboard.type('Novo item');page.wait_for_timeout(900)
 assert 'Novo item' in lista.inner_text();assert lista.locator('li').count()==3
 page.keyboard.press('Enter');page.wait_for_timeout(900)
 assert lista.locator('li').count()==4
 lista.evaluate('(e)=>e.blur()');page.wait_for_timeout(600)
 assert lista.locator('li').count()==4, 'item vazio desapareceu ou duplicou no redesenho'

 page.locator('#projeto-chip').click();page.locator('#projetos-escolher-pasta').click();page.wait_for_timeout(1000);page.locator('#projetos-fechar').evaluate('(e)=>e.click()')
 page.keyboard.press('Control+s');page.locator('#nome-campo').fill('regressao original');page.locator('#nome-confirmar').click();page.wait_for_function('document.getElementById("projeto-nome").textContent==="regressao-original"')
 page.locator('#projeto-chip').click();page.get_by_role('button',name='Renomear “regressao-original”',exact=True).click();page.locator('#nome-campo').fill('regressao novo');page.locator('#nome-confirmar').click();page.wait_for_timeout(1500)

 assert page.locator('#projeto-nome').inner_text()=='regressao-novo'
 # O arquivo novo existe de verdade e o antigo deixou de existir.
 nomes=page.evaluate("async()=>{const d=await (await navigator.storage.getDirectory()).getDirectoryHandle('aqui');return Array.fromAsync(d.keys())}")
 assert 'regressao-novo' in nomes and 'regressao-original' not in nomes, nomes
 page.get_by_role('button',name='Renomear “regressao-novo”',exact=True).click()
 page.locator('#nome-campo').fill('REGRESSAO-novo')
 page.locator('#nome-confirmar').click()
 page.wait_for_function('document.getElementById("projeto-nome").textContent==="REGRESSAO-novo"')
 nomes=page.evaluate("async()=>{const d=await (await navigator.storage.getDirectory()).getDirectoryHandle('aqui');return Array.fromAsync(d.keys())}")
 assert 'REGRESSAO-novo' in nomes and 'regressao-novo' not in nomes, nomes
 page.get_by_role('button',name='Renomear “REGRESSAO-novo”',exact=True).click()
 page.locator('#nome-campo').fill('REGRESSAO-novo')
 page.locator('#nome-confirmar').click()
 page.wait_for_function('!document.getElementById("nome-erro").hidden')
 assert 'continua' in page.locator('#nome-erro').inner_text()
 assert not erros, erros
 print('OK: espaços com pausa, lista com Enter e item vazio, renomeação com maiúsculas na pasta nativa e nome idêntico recusado.')
 b.close()
