"""Contraste dos comandos do ribbon nas paletas prontas, com o editor local."""
import json
import os
import subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright

paletas = json.loads(subprocess.check_output(['node', '--input-type=module', '-e', """
import {TEMAS_EDITOR, coresEscurasDoTema, TOKENS_CORES} from './src/ui/aparencia-editor-modelo.mts';
console.log(JSON.stringify(TEMAS_EDITOR.flatMap(t => [t.colors, coresEscurasDoTema(t)].map((p,i) =>
  [t.id, i ? 'escuro' : 'claro', Object.fromEntries(Object.entries(p).map(([k,v])=>[TOKENS_CORES[k],v]))]))));
"""], cwd=Path(__file__).resolve().parents[1]))

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROME', '/usr/bin/chromium-browser'),
                                 args=['--no-sandbox'])
    page = browser.new_page(viewport={'width': 1920, 'height': 900})
    page.goto(os.getenv('MEUTEMPLATE_TEST_URL', 'http://127.0.0.1:15200'))
    botao = page.locator('.ribbon-ferramenta:visible').filter(has_text='Código LaTeX').first
    botao.wait_for(timeout=5000)
    page.add_style_tag(content='.ribbon-ferramenta { transition: none }')
    for estado in ['normal', 'hover', 'ativo-hover', 'ativo']:
        if estado == 'hover':
            botao.hover()
        if estado == 'ativo':
            page.mouse.move(0, 0)
        resultados = botao.evaluate("""(b, [paletas, estado]) => {
          const ctx = document.createElement('canvas').getContext('2d');
          function luz() {
            const rgb = [...ctx.getImageData(0,0,1,1).data].slice(0,3).map(x=>x/255)
              .map(x=>x<=.04045 ? x/12.92 : ((x+.055)/1.055)**2.4);
            return rgb[0]*.2126 + rgb[1]*.7152 + rgb[2]*.0722 + .05;
          }
          function pintar(cor) { ctx.fillStyle=cor; ctx.fillRect(0,0,1,1); }
          return paletas.map(([nome,tema,cores])=>{
            const raiz=document.documentElement;
            raiz.dataset.tema=tema;
            for (const [k,v] of Object.entries(cores)) raiz.style.setProperty(k,v);
            b.setAttribute('aria-pressed', String(estado.startsWith('ativo')));
            const fundos=[];
            for(let el=b;el;el=el.parentElement) fundos.unshift(getComputedStyle(el).backgroundColor);
            pintar('white');
            fundos.forEach(pintar);
            const fundo=luz();
            const medir=el=>{pintar(getComputedStyle(el).color);const l=luz();return Math.max(l/fundo,fundo/l)};
            return [nome,tema,medir(b.querySelector('span')),medir(b.querySelector('svg'))];
          });
        }""", [paletas, estado])
        print(estado, min(r[2] for r in resultados), min(r[3] for r in resultados))
        for nome, tema, texto, icone in resultados:
            assert texto >= 4.5 and icone >= 3, (nome, tema, estado, texto, icone)
    browser.close()
