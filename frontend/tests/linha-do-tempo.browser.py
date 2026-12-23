#!/usr/bin/env python3
"""Linha do tempo: desenho, edição visual na folha e .tex.

O que este teste cobra no navegador de verdade:
  1. o SVG desenha os eventos, com data e losango nos marcos;
  2. o painel ao lado da figura edita os eventos numa tabela (digitar, Enter,
     colar, arrastar, Alt+setas, apagar/desfazer, texto) e a folha acompanha;
  3. digitar não perde o cursor, e cada digitação é UM passo do Ctrl+Z;
  4. as opções (desenho, distância, datas, aviso) sobrevivem ao F5;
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
            page.set_default_timeout(10000)
            # Numa página sem o editor: ao sair, ele gravaria o documento vazio por cima.
            page.goto(f'{url}/package.json')
            page.evaluate("""(doc) => localStorage.setItem('artbook-doc-v2', JSON.stringify(doc))""", DOC)
            page.goto(url)
            page.wait_for_selector('#paginas .linha-do-tempo .lt-svg')
            page.wait_for_timeout(500)

            credito = page.text_content('#paginas .linha-do-tempo .lt-credito')
            caso('O \\citeonline do crédito vira citação na folha',
                 'citeonline' not in credito and 'gao1992' in credito
                 and page.locator('#paginas .lt-credito .cit').count() == 1, credito)

            # A FOLHA não tem barra nem lista: só o desenho e a legenda.
            caso('A folha não mostra a barra de edição (só o desenho)',
                 page.evaluate("""() => document.querySelectorAll('#paginas .lt-ferramentas, #paginas .lt-barra, #paginas .lt-lista').length""") == 0)
            # O painel aparece quando a figura é selecionada.
            page.click('#paginas .linha-do-tempo .lt-seta', force=True)
            page.wait_for_selector('#lt-painel:not([hidden])')
            page.wait_for_timeout(300)
            card = page.evaluate("""() => {
                const painel = document.querySelector('#lt-painel');
                const area = painel.closest('.area');
                const p = painel.getBoundingClientRect();
                const f = document.querySelector('#paginas .linha-do-tempo').getBoundingClientRect();
                return { naArea: painel.parentElement === area, posicao: getComputedStyle(painel).position,
                    linhas: painel.querySelectorAll('.lt-linha').length,
                    altura: painel.querySelector('.lt-tabela').offsetHeight,
                    cobre: p.left < f.right && p.right > f.left && p.top < f.bottom && p.bottom > f.top,
                    estouro: painel.scrollWidth - painel.clientWidth };
            }""")
            caso('O painel fica em .area, fora do papel', card['naArea'] and card['posicao'] == 'absolute', str(card))
            caso('Uma linha compacta por evento', card['linhas'] == 3 and card['altura'] < 120, str(card))
            caso('O painel não cobre a figura nem estoura a largura', not card['cobre'] and card['estouro'] == 0, str(card))

            desenho = page.evaluate("""() => {
                const svg = document.querySelector('#paginas .lt-svg');
                const caixa = svg.getBoundingClientRect();
                return { textos: svg.querySelectorAll('.lt-rotulo').length,
                    datas: [...svg.querySelectorAll('.lt-data')].map((t) => t.textContent),
                    marcos: svg.querySelectorAll('.lt-marco').length, pontos: svg.querySelectorAll('.lt-ponto').length,
                    titulo: document.querySelector('#paginas .lt-titulo')?.textContent || '',
                    largura: caixa.width, altura: caixa.height };
            }""")
            caso('O SVG desenha os três eventos com as datas',
                 desenho['textos'] == 3 and desenho['datas'] == ['2024', '2025', '2026'], str(desenho))
            caso('O marco é círculo cheio e os outros são pontos', desenho['marcos'] == 1 and desenho['pontos'] == 2)
            caso('O título do autor sai acima do desenho', 'Cronologia do projeto' in desenho['titulo'])
            caso('O desenho ocupa a coluna com proporção razoável',
                 desenho['largura'] > 200 and 0.1 < desenho['altura'] / desenho['largura'] < 0.6, str(desenho))
            page.screenshot(path='/tmp/linha-do-tempo.png')

            dados = lambda: page.evaluate("""async () => (await import('/src/state.ts')).doc.blocks[0].dados""")
            eventos = lambda: dados()['eventos'].split('\n')
            campo = lambda i, c: page.locator(f'#lt-painel .lt-linha >> nth={i} >> [data-lt-campo="{c}"]')
            foco = lambda: page.evaluate("""() => {
                const el = document.activeElement;
                const l = el.closest('.lt-linha');
                return [l ? [...l.parentElement.children].indexOf(l) : -1, el.dataset.ltCampo || el.dataset.ltAct || ''];
            }""")
            na_folha = lambda: page.evaluate("""() => [...document.querySelectorAll('#paginas .lt-rotulo')].map((t) => t.textContent)""")
            pausa = lambda ms=450: page.wait_for_timeout(ms)

            # --- acrescentar pelo teclado ----------------------------------
            page.click('#lt-painel [data-lt-act="adicionar"]')
            pausa()
            caso('“+ Evento” abre uma linha com o cursor na data, sem sujar a figura',
                 foco() == [3, 'data'] and len(eventos()) == 3, f'{foco()} {eventos()}')
            page.keyboard.type('2027')
            page.keyboard.press('Enter')
            page.keyboard.type('Pub', delay=20)
            pausa(700)
            page.keyboard.type('licação', delay=20)
            pausa()
            caso('Digitar com pausas mantém o cursor e grava na folha',
                 eventos()[3] == 'Publicação | 2027' and na_folha()[3] == 'Publicação' and foco() == [3, 'rotulo'],
                 f'{eventos()} {na_folha()} {foco()}')
            page.keyboard.press('Enter')
            pausa()
            caso('Enter no nome abre o próximo evento', foco() == [4, 'data'] and len(eventos()) == 4, str(foco()))
            page.locator('#lt-painel .lt-linha >> nth=4 >> [data-lt-act="apagar"]').click()
            pausa()

            # --- renomear, Esc, nome vazio e Ctrl+Z ------------------------
            campo(0, 'rotulo').click()
            page.keyboard.press('Control+A')
            page.keyboard.type('Começo')
            pausa()
            caso('Renomear grava em d.eventos', eventos()[0] == 'Começo | 2024', eventos()[0])
            page.keyboard.press('Control+Z')
            pausa()
            caso('Ctrl+Z desfaz a digitação inteira, na folha e no painel',
                 eventos()[0] == 'Início do projeto | 2024' and campo(0, 'rotulo').input_value() == 'Início do projeto',
                 eventos()[0])
            campo(0, 'rotulo').click()
            page.keyboard.type('zzz')
            page.keyboard.press('Escape')
            pausa()
            esc_ok = eventos()[0] == 'Início do projeto | 2024'
            campo(0, 'rotulo').click()
            page.keyboard.press('Control+A')
            page.keyboard.press('Delete')
            page.keyboard.press('Tab')
            pausa()
            caso('Esc e nome vazio mantêm o nome salvo',
                 esc_ok and eventos()[0] == 'Início do projeto | 2024'
                 and campo(0, 'rotulo').input_value() == 'Início do projeto', eventos()[0])

            # --- marco, apagar e desfazer ----------------------------------
            page.locator('#lt-painel .lt-linha >> nth=0 >> [data-lt-act="marco"]').click()
            pausa()
            caso('O círculo da linha transforma o evento em marco',
                 eventos()[0].endswith('| marco') and page.locator('#paginas .lt-marco').count() == 2)
            page.keyboard.press('Delete')
            pausa()
            caso('Delete num botão do painel não apaga a figura', page.locator('#paginas .linha-do-tempo').count() == 1)
            antes = eventos()
            page.locator('#lt-painel .lt-linha >> nth=1').hover()
            page.locator('#lt-painel .lt-linha >> nth=1 >> [data-lt-act="apagar"]').click()
            pausa()
            apagou = len(eventos()) == 3
            page.click('#lt-painel [data-lt-act="desfazer"]')
            pausa()
            caso('Apagar oferece Desfazer, que devolve o evento ao lugar', apagou and eventos() == antes, str(eventos()))

            # --- mover ------------------------------------------------------
            campo(1, 'rotulo').click()
            page.keyboard.press('Alt+ArrowUp')
            pausa()
            caso('Alt+↑ sobe o evento e leva o cursor', eventos()[0] == antes[1] and foco() == [0, 'rotulo'], str(eventos()))
            origem = page.locator('#lt-painel .lt-alca >> nth=0').bounding_box()
            destino = page.locator('#lt-painel .lt-linha >> nth=3').bounding_box()
            page.mouse.move(origem['x'] + 10, origem['y'] + 15)
            page.mouse.down()
            page.mouse.move(origem['x'] + 10, destino['y'] + destino['height'] - 2, steps=8)
            page.mouse.up()
            pausa()
            caso('Arrastar leva o primeiro para o fim', eventos()[3] == antes[1], str(eventos()))

            # --- clique na figura e fechar ---------------------------------
            page.locator('#paginas [data-lt-evento="2"] .lt-rotulo').click()
            pausa()
            caso('Clicar num evento da figura leva à linha dele',
                 foco() == [2, 'rotulo'] and page.locator('#paginas [data-lt-evento="2"].lt-escolhido').count() == 1, str(foco()))
            page.click('#lt-painel [data-lt-act="fechar"]')
            pausa()
            fechou = page.locator('#lt-painel').is_hidden()
            page.locator('#paginas [data-lt-evento="0"] .lt-rotulo').click()
            pausa()
            caso('Fechar esconde o painel; clicar na figura reabre', fechou and page.locator('#lt-painel').is_visible())

            # --- colar e modo texto ----------------------------------------
            campo(3, 'rotulo').click()
            page.evaluate("""() => {
                const dt = new DataTransfer();
                dt.setData('text/plain', '10/2028\\tRevisão\\n11/2028\\tCongresso');
                document.activeElement.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
            }""")
            pausa()
            caso('Colar duas linhas de planilha cria dois eventos',
                 eventos()[4:] == ['Revisão | 10/2028', 'Congresso | 11/2028'], str(eventos()))
            page.click('#lt-painel [data-lt-act="texto"]')
            page.fill('#lt-painel [data-lt-texto]', 'Entrega | 2030 | marco\nInício | 2020\n2021 Protótipo')
            pausa()
            page.click('#lt-painel [data-lt-act="texto"]')
            pausa()
            caso('Editar como texto troca a lista inteira',
                 eventos() == ['Entrega | 2030 | marco', 'Início | 2020', 'Protótipo | 2021']
                 and campo(2, 'data').input_value() == '2021', str(eventos()))

            # --- distância conforme as datas -------------------------------
            page.click('#lt-painel [data-lt-valor="proporcional"]')
            pausa()
            page.click('#lt-painel [data-lt-act="ordenar"]')
            pausa()
            caso('Ordenar põe a lista na ordem das datas',
                 eventos() == ['Início | 2020', 'Protótipo | 2021', 'Entrega | 2030 | marco'], str(eventos()))
            xs = page.evaluate("""() => [...document.querySelectorAll('#paginas :is(.lt-ponto, .lt-marco)')].map((el) => Number(el.getAttribute('cx')))""")
            caso('A distância segue as datas (2020, 2021, 2030)', xs[1] - xs[0] < (xs[2] - xs[1]) * .6, str(xs))
            campo(1, 'data').click()
            page.keyboard.press('Control+A')
            page.keyboard.type('xx')
            quieto = page.locator('#lt-painel .lt-linha-aviso:visible').count() == 0
            page.keyboard.press('Tab')
            pausa()
            caso('Data não reconhecida avisa na própria linha, e só ao sair do campo',
                 quieto and 'Não reconheci' in page.locator('#lt-painel .lt-linha >> nth=1').inner_text())
            campo(1, 'data').fill('2021')
            pausa()
            aviso = page.locator('#lt-painel [data-lt-caixa="ocultarAviso"]')
            tinha = aviso.is_checked() and page.locator('#paginas .lt-aviso').count() == 1
            aviso.uncheck()
            pausa()
            caso('O aviso de espaçamento sai da figura quando o autor dispensa',
                 tinha and page.locator('#paginas .lt-aviso').count() == 0 and dados().get('ocultarAviso') is True)

            # --- desenho, datas, legenda -----------------------------------
            page.click('#lt-painel [data-lt-valor="datas-a-esquerda"]')
            pausa()
            page.screenshot(path='/tmp/linha-do-tempo-esquerda.png')
            caso('Datas à esquerda da reta', page.evaluate("""() => {
                const x = (s) => document.querySelector('#paginas ' + s).getBoundingClientRect();
                return x('.lt-data').right < x('.lt-ponto').left && x('.lt-rotulo').left > x('.lt-ponto').right;
            }"""))
            page.keyboard.press('ArrowLeft')
            pausa()
            caso('As setas trocam o desenho', dados()['orientacao'] == 'vertical')
            page.uncheck('#lt-painel [data-lt-caixa="mostrarDatas"]')
            pausa()
            caso('Desligar “Mostrar as datas” tira as datas do desenho', page.locator('#paginas .lt-data').count() == 0)
            page.fill('#lt-legenda', 'Legenda nova.')
            pausa()
            caso('A legenda editada no painel sai na folha',
                 'Legenda nova.' in page.text_content('#paginas .linha-do-tempo figcaption'))

            # --- persistência ---------------------------------------------
            salvo = dados()
            page.reload()
            page.wait_for_selector('#paginas .linha-do-tempo .lt-svg')
            pausa()
            caso('Tudo sobrevive ao F5', dados() == salvo, str(dados()))

            # --- larguras em que a figura não tem lateral -------------------
            for largura in (1920, 1280, 1024, 390):
                page.set_viewport_size({'width': largura, 'height': 900})
                pausa(600)
                page.evaluate("""async () => {
                    (await import('/src/state.ts')).selecionar(null);
                    document.querySelector('#paginas .lt-ponto').dispatchEvent(new MouseEvent('click', { bubbles: true }));
                }""")
                pausa(700)
                medida = page.evaluate("""() => {
                    const p = document.querySelector('#lt-painel').getBoundingClientRect();
                    const f = document.querySelector('#paginas .linha-do-tempo .lt-svg').getBoundingClientRect();
                    const a = document.querySelector('.area').getBoundingClientRect();
                    return { p: [p.left, p.top, p.right, p.bottom].map(Math.round), f: [f.left, f.top, f.right, f.bottom].map(Math.round),
                        a: [a.left, a.right].map(Math.round) };
                }""")
                p, f, a = medida['p'], medida['f'], medida['a']
                caso(f'Em {largura} px o painel cabe na área e não cobre a figura',
                     p[2] > p[0] and p[0] >= a[0] and p[2] <= a[1] + 1
                     and not (p[0] < f[2] and p[2] > f[0] and p[1] < f[3] and p[3] > f[1]), str(medida))
                page.screenshot(path=f'/tmp/linha-do-tempo-{largura}.png')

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
