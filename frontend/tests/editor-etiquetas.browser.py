#!/usr/bin/env python3
"""Reproduz o redesenho da figura ao clicar e confere a âncora do label."""
import os
import socket
import subprocess
import tempfile
import time
import urllib.request
from pathlib import Path

from playwright.sync_api import sync_playwright

FRONTEND = Path(__file__).resolve().parents[1]


def main():
    with socket.socket() as sock:
        sock.bind(('127.0.0.1', 0))
        porta = sock.getsockname()[1]
    with tempfile.TemporaryFile() as log:
        servidor = subprocess.Popen(
            ['node', 'node_modules/vite/bin/vite.js', '--host', '127.0.0.1',
             '--port', str(porta), '--strictPort'], cwd=FRONTEND,
            stdout=log, stderr=subprocess.STDOUT,
        )
        try:
            url = f'http://127.0.0.1:{porta}'
            for _ in range(100):
                try:
                    urllib.request.urlopen(url, timeout=.3).close()
                    break
                except OSError:
                    time.sleep(.1)
            else:
                log.seek(0)
                raise RuntimeError(log.read().decode())
            with sync_playwright() as pw:
                browser = pw.chromium.launch(
                    executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'),
                    args=['--no-sandbox'], headless=True,
                )
                page = browser.new_page(viewport={'width': 1400, 'height': 1000})
                page.goto(url)
                page.wait_for_function('window.__artbook')
                page.evaluate("""async () => {
                    const st = await import('/src/state.ts');
                    st.doc.blocks = [{id:'fig-posicao',tipo:'figura',coluna:'texto',dados:{
                        imagem:'data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="140" height="90"><rect width="140" height="90" fill="goldenrod"/></svg>'),
                        imagemLargura:140,imagemAltura:90,legenda:'Figura de teste',credito:'',etiqueta:''
                    }}];
                    document.getElementById('literal').click();
                }""")
                figura = page.locator('#paginas figure[data-id="fig-posicao"]')
                figura.wait_for()
                painel = page.locator('.editor-etiqueta')

                def perto_da_figura():
                    page.wait_for_function("""() => {
                        const p=document.querySelector('.editor-etiqueta');
                        const f=document.querySelector('#paginas figure[data-id="fig-posicao"]');
                        if (!p || p.hidden || !f) return false;
                        const a=p.getBoundingClientRect(), b=f.getBoundingClientRect();
                        const horizontal=Math.max(0,b.left-a.right,a.left-b.right);
                        const vertical=Math.max(0,b.top-a.bottom,a.top-b.bottom);
                        return a.left>12 && a.top>12 && horizontal<=16 && vertical<=16;
                    }""")

                figura.locator('img').hover()
                assert painel.is_hidden(), 'Padrão clique não deve abrir no hover'
                page.evaluate("window.__figuraAntes = document.querySelector('#paginas figure[data-id=\"fig-posicao\"]')")
                figura.locator('img').click()
                painel.wait_for(state='visible')
                assert page.evaluate('!window.__figuraAntes.isConnected'), 'O clique precisa reproduzir a remoção da âncora antiga'
                perto_da_figura()
                campo = painel.locator('input')
                campo.fill('fig:resultado')
                page.wait_for_function("""async () => {
                    const st=await import('/src/state.ts');
                    return st.blocoPorId('fig-posicao').dados.etiqueta==='fig:resultado';
                }""")
                page.wait_for_timeout(250)
                perto_da_figura()
                assert campo.input_value() == 'fig:resultado'
                assert campo.evaluate('el => el === document.activeElement')
                page.evaluate("document.documentElement.style.setProperty('--zoom','1.5')")
                perto_da_figura()
                page.evaluate("document.querySelector('.area').scrollTop += 80")
                perto_da_figura()
                page.emulate_media(media='print')
                assert painel.evaluate('el=>getComputedStyle(el).display') == 'none'
                page.emulate_media(media='screen')
                campo.press('Enter')
                assert painel.is_hidden()
                page.evaluate("document.getElementById('etiqueta-ao-passar').click()")
                figura.locator('img').hover()
                painel.wait_for(state='visible')
                perto_da_figura()
                campo.fill('fig:hover')
                page.wait_for_timeout(250)
                perto_da_figura()
                campo.press('Enter')
                page.evaluate("""() => {
                    document.getElementById('etiqueta-ao-clicar').click();
                    const estilo=document.getElementById('estilo-documento');
                    estilo.value='tcc-unip';
                    estilo.dispatchEvent(new Event('change',{bubbles:true}));
                }""")
                page.wait_for_function('document.documentElement.dataset.perfilDocumento==="tcc-unip"')
                figura.locator('img').click()
                painel.wait_for(state='visible')
                perto_da_figura()
                page.screenshot(path='/tmp/meutemplate-editor-etiquetas.png')
                browser.close()
                print('OK: clique com redesenho, edição, zoom, rolagem, hover, impressão e UNIP')
        finally:
            servidor.terminate()
            servidor.wait(timeout=10)


if __name__ == '__main__':
    main()
