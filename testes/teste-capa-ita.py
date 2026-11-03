"""Auditoria raster da capa ITA; requer Vite em localhost:5200."""
import fitz
import numpy as np
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
import os
OUT=Path(os.environ.get('SAIDA', ROOT/'docs/relatorios/figuras-capa-ita'))
OUT.mkdir(parents=True,exist_ok=True)
pdf=fitz.open(ROOT/'testes/mockup-tcc/Trabalhos_de_graduacao/4.Modelo_TG.pdf')
pix=pdf[0].get_pixmap(matrix=fitz.Matrix(2,2));pix.save(str(OUT/'referencia.png'))
a=np.frombuffer(pix.samples,dtype=np.uint8).reshape(pix.height,pix.width,pix.n)
black=(a[:,:,:3].max(axis=2)<100)
# Janela só da primeira linha, sem os traços da moldura nas laterais.
referencia = next(y for y in range(155,210) if 100 < black[y,170:1070].sum() < 850)
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);page=b.new_page(viewport={'width':1500,'height':1000},device_scale_factor=1.5)
 page.goto(__import__('os').environ.get('SVELTE_URL','http://127.0.0.1:5200'));page.wait_for_function('window.__artbook')
 page.locator('#estilo-documento').evaluate("el=>{el.value='tg-ita';el.dispatchEvent(new Event('change',{bubbles:true}))}")
 page.locator('#tab-inserir').evaluate('(b) => b.click()');page.locator('#paleta [data-tipo="pretextuais"]').evaluate('(b) => b.click()');page.wait_for_timeout(500)
 page.evaluate("document.documentElement.style.setProperty('--zoom','1')")
 # A contagem de pixels pretos depende do negrito instalado: Times New Roman sem variante
 # bold desenha o topo das letras mais fino. A Liberation Serif tem as mesmas métricas e o negrito.
 page.add_style_tag(content=".pagina-pretextual.capa header{font-family:'Liberation Serif',serif}")
 page.wait_for_timeout(150)
 capa=page.locator('.pagina-pretextual.capa').first
 print(capa.evaluate("el=>{const s=getComputedStyle(el,'::before');const h=el.querySelector('header');return {capa:el.getBoundingClientRect().toJSON(),header:h.getBoundingClientRect().toJSON(),molduraTop:s.top,molduraLeft:s.left,molduraWidth:s.width,headerStyle:getComputedStyle(h).font}}"))
 capa.screenshot(path=str(OUT/'depois.png'))
 b.close()
from PIL import Image
im=np.array(Image.open(OUT/'depois.png').convert('RGB'));black=im.max(axis=2)<100
principal = next(y for y in range(155,210) if 100 < black[y,170:1070].sum() < 850)
assert abs(principal - referencia) <= 2, (principal, referencia)
assert not black[171:173,170:1070].any(), 'Texto encosta na borda superior'
print(f'PASS 144dpi: referência y={referencia}px; CSS y={principal}px; borda y=170px; 2 linhas de pixels livres após a borda.')
