#!/usr/bin/env python3
"""Linha do tempo: desenho, edição visual na folha e .tex.

O que este teste cobra no navegador de verdade:
  1. o SVG desenha os eventos, com data e losango nos marcos;
  2. a barra da folha ACRESCENTA evento e a lista acompanha;
  3. o rótulo é editado no próprio desenho (contenteditable) e persiste;
  4. as opções (escala, orientação, datas) mudam o desenho e sobrevivem ao F5;
  5. o .tex sai em TikZ com os mesmos eventos;
  6. sem erro de página.

    python3 frontend/tests/linha-do-tempo.browser.py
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

DOC = {
    'blocks': [{
        'id': 'lt1', 'tipo': 'linha-do-tempo',
        'dados': {
            'eventos': 'Início do projeto | 2024\nPrimeiro protótipo | 2025\nEntrega final | 2026 | marco',
            'escala': 'sequencia', 'orientacao': 'horizontal', 'mostrarDatas': True,
            'titulo': 'Cronologia do projeto', 'legenda': 'Linha do tempo do projeto.',
            'credito': r'Adaptado de \citeonline{gao1992}', 'etiqueta': 'fig:tempo', 'descricao': '',
        },
    }],
    'literal': False, 'nocite': False,
    'estilo': {'id': 'artbook', 'versao': 1},
    'metadadosAcademicos': {},
}


def abrir_servidor():
    with socket.socket() as sock:
        sock.bind(('127.0.0.1', 0))
        porta = sock.getsockname()[1]
    log = tempfile.TemporaryFile()
    servidor = subprocess.Popen(
        ['node', 'node_modules/vite/bin/vite.js', '--host', '127.0.0.1',
         '--port', str(porta), '--strictPort'], cwd=FRONTEND,
        stdout=log, stderr=subprocess.STDOUT)
    url = f'http://127.0.0.1:{porta}'
    for _ in range(120):
        try:
            urllib.request.urlopen(url, timeout=.3).close()
            return servidor, log, url
        except OSError:
            time.sleep(.1)
    log.seek(0)
    servidor.kill()
    raise RuntimeError(log.read().decode())


def main():
    servidor, log, url = abrir_servidor()
    resultados = []

    def caso(nome, ok, detalhe=''):
        resultados.append((nome, ok))
        print(f"   {'✅' if ok else '❌'} {nome}{f' — {detalhe}' if detalhe and not ok else ''}")

    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(
                executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'),
                args=['--no-sandbox'], headless=True)
            page = browser.new_page(viewport={'width': 1500, 'height': 1100})
            erros = []
            page.on('pageerror', lambda erro: erros.append(str(erro)))
            page.goto(url)
            page.wait_for_function('window.__artbook')
            page.evaluate("""(doc) => localStorage.setItem('artbook-doc-v2', JSON.stringify(doc))""", DOC)
            page.reload()
            page.wait_for_selector('#paginas .linha-do-tempo .lt-svg')
            page.wait_for_timeout(500)

            credito = page.text_content('#paginas .linha-do-tempo .lt-credito')
            caso('O \\citeonline do crédito vira citação na folha',
                 'citeonline' not in credito and 'gao1992' in credito
                 and page.locator('#paginas .lt-credito .cit').count() == 1, credito)

            # A FOLHA não tem barra nem lista: só o desenho e a legenda.
            caso('A folha não mostra a barra de edição (só o desenho)',
                 page.evaluate("""() => document.querySelectorAll('#paginas .lt-ferramentas, #paginas .lt-barra, #paginas .lt-lista').length""") == 0)
            # O card flutuante aparece quando a figura é selecionada.
            page.click('#paginas .linha-do-tempo')
            page.wait_for_selector('#lt-painel:not([hidden])')
            page.wait_for_timeout(300)
            card = page.evaluate("""() => {
                const painel = document.querySelector('#lt-painel');
                const area = painel?.closest('.area');
                const figura = document.querySelector('#paginas .linha-do-tempo');
                return {
                    dentroDaArea: !!painel && !!area && painel.parentElement === area,
                    foraDoPapel: !!painel && !painel.closest('.papel'),
                    botoes: painel?.querySelectorAll('[data-lt-act]').length || 0,
                    linhas: painel?.querySelectorAll('.lt-linha').length || 0,
                    posicao: painel ? getComputedStyle(painel).position : '',
                    perto: !!painel && !!figura
                        && Math.abs(painel.getBoundingClientRect().top - figura.getBoundingClientRect().top) < 200,
                };
            }""")
            caso('O card flutuante fica em .area, fora do papel',
                 card['dentroDaArea'] and card['foraDoPapel'] and card['posicao'] == 'absolute', str(card))
            caso('O card traz a barra e uma linha por evento',
                 card['botoes'] >= 4 and card['linhas'] == 3, str(card))
            caso('O card aparece ao lado da figura', card['perto'])

            desenho = page.evaluate("""() => {
                const svg = document.querySelector('#paginas .lt-svg');
                const textos = [...svg.querySelectorAll('.lt-rotulo')].map((t) => t.textContent);
                const datas = [...svg.querySelectorAll('.lt-data')].map((t) => t.textContent);
                return {
                    textos, datas,
                    marcos: svg.querySelectorAll('.lt-marco').length,
                    pontos: svg.querySelectorAll('.lt-ponto').length,
                    rotulosEditaveis: document.querySelectorAll('#lt-painel [data-evento-rotulo]').length,
                    linhas: document.querySelectorAll('#lt-painel .lt-linha').length,
                    titulo: document.querySelector('#paginas .lt-titulo')?.textContent || '',
                    largura: svg.getBoundingClientRect().width,
                    altura: svg.getBoundingClientRect().height,
                };
            }""")
            caso('O SVG desenha os três eventos', len(desenho['textos']) == 3, str(desenho['textos']))
            caso('As datas aparecem', desenho['datas'] == ['2024', '2025', '2026'], str(desenho['datas']))
            caso('O marco vira losango e os outros são pontos',
                 desenho['marcos'] == 1 and desenho['pontos'] == 2,
                 f"{desenho['marcos']} losangos, {desenho['pontos']} pontos")
            caso('A lista do card tem uma linha por evento',
                 desenho['linhas'] == 3 and desenho['rotulosEditaveis'] == 3, str(desenho['linhas']))
            caso('O título do autor sai acima do desenho', 'Cronologia do projeto' in desenho['titulo'])
            caso('O desenho ocupa a coluna com proporção razoável',
                 desenho['largura'] > 200 and 0.1 < desenho['altura'] / desenho['largura'] < 0.6,
                 f"{desenho['largura']:.0f} × {desenho['altura']:.0f}")
            page.screenshot(path='/tmp/linha-do-tempo.png', full_page=True)

            # --- edição visual: acrescentar evento -------------------------
            page.click('#lt-painel [data-lt-act="adicionar"]')
            page.wait_for_timeout(500)
            depois = page.evaluate("""() => ({
                eventos: JSON.parse(localStorage.getItem('artbook-doc-v2')).blocks[0].dados.eventos,
                linhas: document.querySelectorAll('#lt-painel .lt-linha').length,
                textos: document.querySelectorAll('#paginas .lt-rotulo').length,
            })""")
            caso('“+ Evento” acrescenta na lista e no desenho',
                 depois['linhas'] == 4 and depois['textos'] == 4 and depois['eventos'].count('\n') == 3,
                 str(depois))

            # --- edição visual: renomear o rótulo no desenho ---------------
            page.click('#lt-painel [data-evento-rotulo="0"]')
            page.keyboard.press('Control+A')
            page.keyboard.type('Começo')
            page.keyboard.press('Enter')
            page.wait_for_timeout(600)
            renomeado = page.evaluate("""() => ({
                eventos: JSON.parse(localStorage.getItem('artbook-doc-v2')).blocks[0].dados.eventos,
                primeiro: document.querySelector('#paginas .lt-rotulo')?.textContent,
            })""")
            caso('Renomear no desenho grava em d.eventos',
                 'Começo | 2024' in renomeado['eventos'] and 'Começo' in (renomeado['primeiro'] or ''),
                 str(renomeado))

            # Esc desiste e rótulo vazio não apaga o evento: os dois devolvem o nome salvo.
            page.click('#lt-painel [data-evento-rotulo="0"]')
            page.keyboard.press('Control+A')
            page.keyboard.type('Rascunho')
            page.keyboard.press('Escape')
            page.wait_for_timeout(300)
            page.click('#lt-painel [data-evento-rotulo="0"]')
            page.keyboard.press('Control+A')
            page.keyboard.press('Delete')
            page.keyboard.press('Enter')
            page.wait_for_timeout(300)
            desistiu = page.evaluate("""() => ({
                eventos: JSON.parse(localStorage.getItem('artbook-doc-v2')).blocks[0].dados.eventos,
                campo: document.querySelector('#lt-painel [data-evento-rotulo="0"]')?.textContent,
            })""")
            caso('Esc e rótulo vazio mantêm o nome salvo',
                 'Começo | 2024' in desistiu['eventos'] and desistiu['campo'] == 'Começo', str(desistiu))

            # --- marcar um evento como marco ------------------------------
            page.click('#lt-painel [data-lt-act="marco"][data-lt-indice="0"]')
            page.wait_for_timeout(500)
            caso('O botão ◆ transforma o ponto em losango',
                 page.evaluate("""() => document.querySelectorAll('#paginas .lt-marco').length""") == 2)

            # --- escala proporcional --------------------------------------
            # Anos BEM separados (2020, 2021, 2030): em sequência ficam por igual,
            # proporcionais ficam colados no início — é o que prova a diferença.
            page.evaluate("""(eventos) => {
                const doc = JSON.parse(localStorage.getItem('artbook-doc-v2'));
                doc.blocks[0].dados.eventos = eventos;
                doc.blocks[0].dados.escala = 'sequencia';
                localStorage.setItem('artbook-doc-v2', JSON.stringify(doc));
            }""", 'Início | 2020\nProtótipo | 2021\nEntrega | 2030 | marco')
            page.reload()
            page.wait_for_selector('#paginas .linha-do-tempo .lt-svg')
            page.wait_for_timeout(400)
            # Depois do F5 nada está selecionado, e o card só aparece com a figura selecionada.
            page.click('#paginas .linha-do-tempo')
            page.wait_for_selector('#lt-painel:not([hidden])')
            posicoes = lambda: page.evaluate("""() => [...document.querySelectorAll('#paginas .lt-ponto, #paginas .lt-marco')]
                .map((el) => Number(el.getAttribute('cx') || el.getAttribute('d').split(' ')[0].slice(1)))""")
            antes_x = posicoes()
            page.click('#lt-painel [data-lt-act="escala"]')
            page.wait_for_timeout(500)
            depois_x = posicoes()
            caso('A escala proporcional reposiciona pelo ANO (2020, 2021, 2030)',
                 page.evaluate("""() => JSON.parse(localStorage.getItem('artbook-doc-v2')).blocks[0].dados.escala""") == 'proporcional'
                 and depois_x[1] < antes_x[1] - 20 and abs(depois_x[2] - antes_x[2]) < 1,
                 f"{antes_x} -> {depois_x}")

            # --- orientação vertical --------------------------------------
            page.click('#lt-painel [data-lt-act="orientacao"]')
            page.wait_for_timeout(500)
            caso('A orientação vertical muda o desenho',
                 page.evaluate("""() => !!document.querySelector('#paginas .lt-svg.lt-vertical')"""))

            # --- datas liga/desliga ---------------------------------------
            page.click('#lt-painel [data-lt-act="datas"]')
            page.wait_for_timeout(500)
            caso('Desligar “Datas” tira as datas do desenho',
                 page.evaluate("""() => document.querySelectorAll('#paginas .lt-data').length""") == 0)

            # --- persistência ---------------------------------------------
            page.reload()
            page.wait_for_selector('#paginas .linha-do-tempo .lt-svg')
            page.wait_for_timeout(400)
            caso('Tudo sobrevive ao F5 (escala, orientação, datas, eventos)',
                 page.evaluate("""() => {
                     const d = JSON.parse(localStorage.getItem('artbook-doc-v2')).blocks[0].dados;
                     return d.escala === 'proporcional' && d.orientacao === 'vertical'
                         && d.mostrarDatas === false && d.eventos.split('\\n').length === 3;
                 }"""))

            # --- .tex ------------------------------------------------------
            tex = page.evaluate("""async () => {
                const s = await import('/src/state.ts');
                const e = await import('/src/exportar.ts');
                return e.gerarTeX(s.doc, new Map(), null);
            }""")
            caso('O .tex sai em TikZ com os eventos e a etiqueta',
                 '\\begin{tikzpicture}' in tex and 'Início' in tex and 'fig:tempo' in tex,
                 tex[:200])
            caso('O .tex leva o crédito da figura',
                 '\\renewcommand{\\sidecaptioncredit}{Adaptado de \\citeonline{gao1992}}' in tex)
            Path('/tmp/linha-do-tempo.tex').write_text(tex)

            caso('Sem erro de página', not erros, '; '.join(erros[:3]))
            browser.close()
    finally:
        servidor.kill()
        log.close()

    print('\nResumo:')
    for nome, ok in resultados:
        print(f"  [{'PASSOU' if ok else 'FALHOU'}] {nome}")
    falhas = [nome for nome, ok in resultados if not ok]
    if falhas:
        print(f"\n{len(falhas)} falha(s).")
        raise SystemExit(1)
    print('\nTodos os casos passaram.')


if __name__ == '__main__':
    main()
