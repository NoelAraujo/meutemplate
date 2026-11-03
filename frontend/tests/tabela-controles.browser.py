#!/usr/bin/env python3
"""Testa controles de tabela no início da coluna Artbook, zoom e UNIP.

Execute: python3 tests/tabela-controles.browser.py
Requer Playwright e Chrome (CHROME pode substituir o executável).
"""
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
                if servidor.poll() is not None:
                    log.seek(0)
                    raise RuntimeError(log.read().decode())
                try:
                    urllib.request.urlopen(url, timeout=.3).close()
                    break
                except OSError:
                    time.sleep(.1)
            else:
                raise RuntimeError('Vite não iniciou')
            with sync_playwright() as pw:
                browser = pw.chromium.launch(
                    executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'),
                    args=['--no-sandbox'], headless=True,
                )
                page = browser.new_page(viewport={'width': 1400, 'height': 1000})
                page.goto(url)
                page.wait_for_function('window.__artbook')
                page.locator('[data-ribbon-target="inserir:tabela"]').first.evaluate('(b) => b.click()')
                page.locator('[data-form="tabela"]').get_by_role('button', name='Inserir', exact=True).click()
                tabela = page.locator('#paginas .tabela').first
                tabela.wait_for()
                celula = tabela.locator('[data-tabela-celula]').first
                celula.click()
                barra = page.locator('.tabela-acoes-flutuante')
                barra.wait_for(state='visible')
                recorte = tabela.evaluate("""t=>{
                    const coluna=t.closest('.coluna');
                    return {overflow:getComputedStyle(coluna).overflow,
                        cortado:t.querySelector('.tabela-acoes').getBoundingClientRect().top<coluna.getBoundingClientRect().top};
                }""")
                assert recorte == {'overflow': 'hidden', 'cortado': True}, recorte
                altura = tabela.bounding_box()['height']
                tabela.hover()
                assert abs(tabela.bounding_box()['height']-altura) < .5

                def controles_clicaveis():
                    for botao in barra.locator('button').all():
                        assert botao.is_visible()
                        assert botao.evaluate("""b=>{
                            const r=b.getBoundingClientRect();
                            const alvo=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
                            return alvo===b || b.contains(alvo);
                        }"""), botao.get_attribute('data-tabela-act')

                controles_clicaveis()
                print('OK: coluna continua recortada e os quatro controles aparecem inteiros e recebem cliques')
                colunas = tabela.locator('thead th').count()
                linhas = tabela.locator('tbody tr').count()
                barra.locator('[data-tabela-act="adicionar-coluna"]').click()
                assert tabela.locator('thead th').count() == colunas+1
                barra.locator('[data-tabela-act="remover-coluna"]').click()
                assert tabela.locator('thead th').count() == colunas
                barra.locator('[data-tabela-act="adicionar-linha"]').click()
                assert tabela.locator('tbody tr').count() == linhas+1
                barra.locator('[data-tabela-act="remover-linha"]').click()
                assert tabela.locator('tbody tr').count() == linhas
                print('OK: adicionar/remover linhas e colunas funciona depois dos redesenhos')

                page.evaluate("document.documentElement.style.setProperty('--zoom','2')")
                tabela.locator('[data-tabela-celula]').first.click()
                barra.wait_for(state='visible')
                page.wait_for_timeout(100)
                controles_clicaveis()
                page.screenshot(path='/tmp/meutemplate-tabela-controles-artbook.png')
                print('OK: controles visíveis com zoom de 200%')
                page.emulate_media(media='print')
                assert barra.evaluate("b=>getComputedStyle(b).display") == 'none'
                assert tabela.locator(':scope > .tabela-acoes').evaluate("b=>getComputedStyle(b).display") == 'none'
                page.emulate_media(media='screen')
                print('OK: controles não aparecem na impressão')

                page.evaluate("""()=>{
                    document.documentElement.style.setProperty('--zoom','1');
                    const s=document.querySelector('#estilo-documento');
                    s.value='tcc-unip';s.dispatchEvent(new Event('change',{bubbles:true}));
                }""")
                page.wait_for_function('document.documentElement.dataset.perfilDocumento==="tcc-unip"')
                tabela.locator('[data-tabela-celula]').first.click()
                tabela.hover()
                assert not barra.is_visible()
                origem = tabela.locator(':scope > .tabela-acoes')
                assert origem.is_visible()
                origem.locator('[data-tabela-act="adicionar-coluna"]').click()
                assert tabela.locator('thead th').count() == colunas+1
                print('OK: UNIP mantém seus controles na tabela e continua aceitando ações')
                browser.close()
        finally:
            servidor.terminate()
            try:
                servidor.wait(timeout=5)
            except subprocess.TimeoutExpired:
                servidor.kill()
                servidor.wait()


if __name__ == '__main__':
    main()
