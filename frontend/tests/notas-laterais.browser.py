#!/usr/bin/env python3
"""Insere notas pela paleta/margem e mede o alinhamento após repaginação."""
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
            stdout=log, stderr=subprocess.STDOUT)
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
                    args=['--no-sandbox'], headless=True)
                page = browser.new_page(viewport={'width': 1400, 'height': 1100})
                page.goto(url)
                page.wait_for_function('window.__artbook')
                page.evaluate("""async () => {
                    const st = await import('/src/state.ts');
                    st.doc.blocks = Array.from({length:4}, (_,i) => ({
                        id:'p'+i, tipo:'paragrafo', dados:{texto:('Bloco '+i+' com conteúdo para testar o alinhamento. ').repeat(5)}
                    }));
                    document.getElementById('literal').click();
                }""")
                page.locator('#paginas .par[data-id="p2"]').click()
                page.locator('[data-ribbon-target="inserir:nota-lateral"]').first.evaluate('(b) => b.click()')
                nota_id = page.evaluate("""async () => {
                    const st = await import('/src/state.ts');
                    const nota = st.doc.blocks.find(b=>b.tipo==='nota-lateral');
                    if (nota.dados.blocoLateral !== 'p2') throw Error('Paleta não vinculou ao bloco selecionado');
                    return nota.id;
                }""")

                def alinhada(bloco, nota):
                    page.wait_for_function("""([bloco,nota]) => {
                        const a=document.querySelector('#paginas .par[data-id="'+bloco+'"]');
                        const b=document.querySelector('#paginas aside[data-id="'+nota+'"]');
                        return a && b && a.closest('.papel')===b.closest('.papel')
                            && Math.abs(a.getBoundingClientRect().top-b.getBoundingClientRect().top)<2;
                    }""", arg=[bloco, nota])

                alinhada('p2', nota_id)
                # Reposicionar uma nota existente pelo inspetor.
                page.click('#tab-inspetor')
                page.locator('#nota-bloco-lateral').select_option('p1')
                alinhada('p1', nota_id)
                # Uma inserção na margem vazia usa o bloco vizinho.
                page.locator('#paginas .par[data-id="p3"]').scroll_into_view_if_needed()
                ponto = page.evaluate("""() => {
                    const b=document.querySelector('#paginas .par[data-id="p3"]');
                    const r=b.getBoundingClientRect();
                    const c=b.closest('.papel').querySelector('.coluna-nota').getBoundingClientRect();
                    return {x:c.left+c.width/2,y:r.top+10};
                }""")
                page.mouse.move(ponto['x'], ponto['y'])
                page.locator('.inserter-guia').wait_for(state='visible')
                page.click('.inserter-guia button')
                page.click('.inserter-menu [data-tipo="nota-lateral"]')
                segunda_id = page.evaluate("""async () => {
                    const st=await import('/src/state.ts');
                    const notas=st.doc.blocks.filter(b=>b.tipo==='nota-lateral');
                    if (notas.length!==2) throw Error('Inserção na margem falhou');
                    const nota=notas.find(b=>b.dados.blocoLateral==='p3');
                    if (!nota) throw Error('Margem não vinculou ao vizinho');
                    if (st.doc.blocks.filter(b=>b.tipo==='paragrafo').length!==4) throw Error('Nota dividiu o parágrafo');
                    return nota.id;
                }""")
                alinhada('p3', segunda_id)
                # O vínculo acompanha a mudança de página causada pelo texto.
                page.evaluate("""async () => {
                    const st=await import('/src/state.ts');
                    st.blocoPorId('p0').dados.texto='Conteúdo anterior que ocupa diversas páginas. '.repeat(220);
                    document.getElementById('literal').click();
                }""")
                alinhada('p3', segunda_id)
                assert page.locator('#paginas .par[data-id="p3"]').evaluate(
                    "el=>Number(el.closest('.papel').dataset.pagina)>1")

                # Nota longa: os cortes conservam a ordem e o vínculo, e o editor
                # remonta o campo completo ao sair de cada fragmento.
                corpo_longo = ('Primeiro parágrafo com **destaque** e fórmula $x+y$.\n\n'
                               'Segundo parágrafo. ' + ' '.join(f'palavra{i:03}' for i in range(320)))
                page.evaluate("""async ({id,corpo}) => {
                    const st=await import('/src/state.ts');
                    st.blocoPorId(id).dados.corpo=corpo;
                    document.getElementById('literal').click();
                    document.getElementById('literal').click();
                }""", {'id': segunda_id, 'corpo': corpo_longo})
                page.wait_for_function("""id => document.querySelectorAll(
                    '#paginas aside[data-id="'+id+'"]'
                ).length > 1""", arg=segunda_id)
                partes = page.locator(f'#paginas aside[data-id="{segunda_id}"]')
                paginas_nota = partes.evaluate_all(
                    "els=>els.map(el=>Number(el.closest('.papel').dataset.pagina))")
                assert paginas_nota == sorted(paginas_nota) and len(set(paginas_nota)) > 1
                texto_partes = ' '.join(partes.all_inner_texts())
                assert all(f'palavra{i:03}' in texto_partes for i in (0, 159, 319))

                for _ in range(2):
                    original = page.evaluate("""async id => {
                        const st=await import('/src/state.ts');
                        return st.blocoPorId(id).dados.corpo;
                    }""", segunda_id)
                    page.evaluate("""id => {
                        const campo=document.querySelector(
                          '#paginas [data-id="'+id+'"][data-campo="corpo"]'
                        );
                        campo.focus();
                        campo.dispatchEvent(new Event('input', {bubbles:true}));
                        campo.blur();
                    }""", segunda_id)
                    page.wait_for_timeout(100)
                    depois = page.evaluate("""async id => {
                        const st=await import('/src/state.ts');
                        return st.blocoPorId(id).dados.corpo;
                    }""", segunda_id)
                    assert depois == original, 'editar/blur preservou texto e parágrafos'
                    page.evaluate("document.getElementById('literal').click()")
                page.screenshot(path='/tmp/meutemplate-notas-laterais.png', full_page=True)
                browser.close()
                print('OK: paleta, reposicionamento, margem vazia, repaginação e notas longas')
        finally:
            servidor.terminate()
            servidor.wait(timeout=10)


if __name__ == '__main__':
    main()
