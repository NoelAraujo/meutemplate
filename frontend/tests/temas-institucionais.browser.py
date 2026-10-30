#!/usr/bin/env python3
"""Tema automático na troca de template e escolha manual persistida no navegador."""
import os
from playwright.sync_api import sync_playwright

URL = os.environ.get('MEUTEMPLATE_TEST_URL', 'http://127.0.0.1:5200')
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path='/usr/bin/chromium-browser', args=['--no-sandbox'])
    page = browser.new_page(viewport={'width':1440,'height':1000}, reduced_motion='reduce')
    erros=[];page.on('pageerror',lambda e: erros.append(str(e)))
    page.goto(URL);page.wait_for_selector('#ribbon-editor')
    seletor = page.locator('#aparencia-editor-tema')
    def trocar(perfil, tema):
        page.locator('#estilo-documento').evaluate('(e,perfil)=>{e.value=perfil;e.dispatchEvent(new Event("change",{bubbles:true}))}',perfil)
        page.wait_for_function('(perfil)=>document.documentElement.dataset.perfilDocumento===perfil',arg=perfil)
        page.wait_for_function('(tema)=>document.getElementById("aparencia-editor-tema").value===tema',arg=tema)
    page.locator('#tab-aparencia').click()
    assert page.locator('.aparencia-editor-galeria button').count()==6
    assert seletor.locator('option').all_text_contents()==['Personalizado','meutemplate','ITA','USP · IFSC','UNIP','UNIFESP','FAPESP']
    for perfil,tema in [('tg-ita','ita'),('usp-ifsc','usp'),('tcc-unip','unip'),('tese-unifesp','unifesp'),('fapesp-regular','fapesp')]:
        trocar(perfil,tema)
        assert page.locator('.aparencia-editor-tema[aria-pressed=true]').get_attribute('data-tema')==tema
    # Pode escolher outra instituição sem trocar o template.
    papel=page.locator('.papel').first.evaluate('(e)=>{const c=getComputedStyle(e);return [c.width,c.height,c.fontFamily,c.color]}')
    page.get_by_role('button',name='Aplicar tema USP · IFSC',exact=True).click()
    assert page.locator('.papel').first.evaluate('(e)=>{const c=getComputedStyle(e);return [c.width,c.height,c.fontFamily,c.color]}')==papel
    assert seletor.input_value()=='usp'
    assert page.evaluate('document.documentElement.dataset.perfilDocumento')=='fapesp-regular'
    page.reload();page.wait_for_selector('#ribbon-editor')
    page.wait_for_function('document.documentElement.dataset.perfilDocumento==="fapesp-regular"')
    assert seletor.input_value()=='usp', 'F5 apagou a escolha manual'
    # Outro template, mesmo da mesma instituição, ativa a paleta correspondente.
    trocar('fapesp-bolsas','fapesp')
    if not seletor.is_visible(): page.locator('#tab-aparencia').click()
    page.get_by_role('button',name='Aplicar tema UNIP',exact=True).click()
    assert seletor.input_value()=='unip'
    page.locator('#tema').evaluate('(e)=>e.click()')
    page.wait_for_function('document.documentElement.dataset.tema==="escuro"')
    page.locator('#tema').evaluate('(e)=>e.click()')
    page.wait_for_function('document.documentElement.dataset.tema!=="escuro"')
    assert seletor.input_value()=='unip'
    assert not erros,erros
    page.screenshot(path='/tmp/temas-institucionais-desktop.png')
    page.set_viewport_size({'width':390,'height':844})
    page.screenshot(path='/tmp/temas-institucionais-mobile.png')
    print('OK: seis temas institucionais, troca automática de template, escolha manual e F5 preservados.')
    browser.close()
