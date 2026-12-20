#!/usr/bin/env python3
"""Delete/Backspace apaga o bloco selecionado, fora de campo editável.

Cobre o handler global de teclado (frontend/src/app/barra.ts):
  1. parágrafo, tabela, citação e equação selecionados saem com Delete/Backspace,
     com passo de desfazer, status e seleção no bloco vizinho;
  2. título (seção) selecionado sai e a numeração gerada é recalculada; Ctrl+Z
     e Ctrl+Y continuam valendo;
  3. a Figura mantém o gesto de sempre: bloco Figura fora de célula de prancha
     remove o bloco; célula de prancha limpa só a imagem (e um segundo Delete
     não leva a Prancha junto); imagem de outro tipo (objeto 3D) só é limpa;
  4. digitar em contenteditable/input não apaga bloco, e seleção nula não age.

Com o editor local em execução:
    MEUTEMPLATE_TEST_URL=http://127.0.0.1:15230 /usr/bin/python3.14 \
        frontend/tests/edicao-fluida-blocos.browser.py
Sem a variável, sobe um Vite próprio numa porta livre.
"""
import json
import os
import socket
import subprocess
import tempfile
import time
import urllib.request
from pathlib import Path

from playwright.sync_api import sync_playwright

FRONTEND = Path(__file__).resolve().parents[1]
IMG = ('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJ'
       'AAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==')


def bloco(id_, tipo, dados):
    return {'id': id_, 'tipo': tipo, 'dados': dados}


def documento(blocos):
    return {'blocks': blocos, 'literal': False, 'nocite': False,
            'estilo': {'id': 'artbook', 'versao': 1}, 'metadadosAcademicos': {}}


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
            return servidor, url
        except OSError:
            time.sleep(.1)
    log.seek(0)
    servidor.kill()
    raise RuntimeError(log.read().decode())


def abrir_pagina(browser, url, blocos):
    contexto = browser.new_context(viewport={'width': 1500, 'height': 1100})
    contexto.add_init_script(
        "localStorage.setItem('artbook-doc-v2', %s);"
        % json.dumps(json.dumps(documento(blocos))))
    pagina = contexto.new_page()
    pagina.set_default_timeout(6000)
    erros = []
    pagina.on('pageerror', lambda erro: erros.append(str(erro)))
    pagina.goto(url)
    pagina.wait_for_function(
        'window.__artbook && document.querySelector("#paginas .par")', timeout=15000)
    pagina.wait_for_timeout(300)
    return contexto, pagina, erros


def ids(pagina):
    return pagina.evaluate(
        "async () => (await import('/src/state.ts')).doc.blocks.map(b => b.id)")


def selecao(pagina):
    return pagina.evaluate("async () => (await import('/src/state.ts')).selecao")


def selecionar(pagina, id_):
    """Pela lista: clique real na linha visível; título (linha oculta) pelo estado."""
    linha = pagina.locator(f'#lista-blocos li[data-id={json.dumps(id_)}]').first
    if linha.is_visible():
        linha.click()
    else:
        pagina.evaluate("""async (id) => {
            const st = await import('/src/state.ts');
            const { marcarSelecao } = await import('/src/app/selecao.ts');
            document.activeElement?.blur?.();
            st.selecionar(id);
            marcarSelecao();
        }""", id_)
    pagina.wait_for_timeout(120)


def selecionar_celula(pagina, prancha_id, linha):
    """Célula da prancha pelo estado, como o clique na lista faria."""
    pagina.evaluate("""async ([id, linha]) => {
        const st = await import('/src/state.ts');
        const { estado } = await import('/src/app/estado.ts');
        const { marcarSelecao } = await import('/src/app/selecao.ts');
        document.activeElement?.blur?.();
        st.selecionar(id);
        estado.celulaPrancha = { id, linha, tipo: 'figura' };
        marcarSelecao();
    }""", [prancha_id, linha])
    pagina.wait_for_timeout(120)


def aguardar_identificadores(pagina, esperados):
    pagina.wait_for_function(
        """async (esperados) => {
            const st = await import('/src/state.ts');
            return JSON.stringify(st.doc.blocks.map(b => b.id)) === JSON.stringify(esperados);
        }""", arg=esperados)


def status(pagina):
    return pagina.locator('#status').evaluate(
        'el => [el.textContent, el.title]')


def main():
    servidor = None
    url = os.environ.get('MEUTEMPLATE_TEST_URL')
    if not url:
        servidor, url = abrir_servidor()
    falhas = []

    def conferir(nome, condicao, detalhe=''):
        print(f"   {'OK' if condicao else 'FALHA'}  {nome}"
              + (f" — {detalhe}" if detalhe and not condicao else ''))
        if not condicao:
            falhas.append(nome)

    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(
                executable_path=os.environ.get('CHROME', '/usr/bin/chromium-browser'),
                args=['--no-sandbox'], headless=True)

            # 1. Blocos comuns: remoção por Delete/Backspace, seleção no vizinho,
            #    status, Ctrl+Z e Ctrl+Y.
            base = [
                bloco('par1', 'paragrafo', {'texto': 'Parágrafo A.'}),
                bloco('tab1', 'tabela', {'etiqueta': 'tab-teste', 'legenda': 'Tabela de teste',
                                         'credito': '', 'tabela': {'linhas': [['A', 'B'], ['1', '2']]}}),
                bloco('cit1', 'citacao', {'texto': 'Uma citação.', 'autor': 'Autora'}),
                bloco('eq1', 'equacao', {'etiqueta': 'eq-teste', 'latex': 'x=1', 'numerada': 'sim'}),
            ]
            ctx, page, erros = abrir_pagina(browser, url, base)
            conferir('Documento base renderiza sem erro de página', not erros, str(erros[:1]))
            for id_, tecla, vizinho in [
                ('par1', 'Delete', 'tab1'),
                ('tab1', 'Backspace', 'cit1'),
                ('cit1', 'Delete', 'eq1'),
                ('eq1', 'Backspace', 'cit1'),
            ]:
                selecionar(page, id_)
                conferir(f'{id_} selecionado sem foco em campo', selecao(page) == id_)
                page.keyboard.press(tecla)
                aguardar_identificadores(page, [b['id'] for b in base if b['id'] != id_])
                conferir(f'{tecla} remove {id_}', id_ not in ids(page))
                conferir(f'seleção vai para o vizinho depois de {id_}', selecao(page) == vizinho,
                         f'seleção={selecao(page)!r}, esperado={vizinho!r}')
                texto, titulo = status(page)
                conferir(f'status de {id_} removido',
                         texto == 'bloco removido' and titulo == 'Ctrl+Z traz o bloco de volta.',
                         f'{texto!r} / {titulo!r}')
                page.keyboard.press('Control+z')
                aguardar_identificadores(page, [b['id'] for b in base])
                conferir(f'Ctrl+Z restaura {id_}', ids(page) == [b['id'] for b in base])
                page.keyboard.press('Control+y')
                aguardar_identificadores(page, [b['id'] for b in base if b['id'] != id_])
                conferir(f'Ctrl+Y refaz a remoção de {id_}', id_ not in ids(page))
                page.keyboard.press('Control+z')
                aguardar_identificadores(page, [b['id'] for b in base])
            ctx.close()

            # 2. Título com numeração gerada: remover a seção recalcula a seguinte;
            #    desfazer/refazer preservam a numeração.
            titulos = [
                bloco('cap1', 'capitulo', {'titulo': 'Capítulo Alfa', 'numero': '1'}),
                bloco('sec1', 'secao', {'titulo': 'Seção Um'}),
                bloco('par1', 'paragrafo', {'texto': 'Parágrafo A.'}),
                bloco('sec2', 'secao', {'titulo': 'Seção Dois'}),
                bloco('par2', 'paragrafo', {'texto': 'Parágrafo B.'}),
            ]
            ctx, page, erros = abrir_pagina(browser, url, titulos)
            numeros = lambda: page.locator('#paginas header.secao .num').all_text_contents()
            conferir('Numeração inicial das seções', numeros() == ['1.1', '1.2'], str(numeros()))
            selecionar(page, 'sec1')
            page.keyboard.press('Backspace')
            aguardar_identificadores(page, ['cap1', 'par1', 'sec2', 'par2'])
            conferir('Backspace remove a seção selecionada', 'sec1' not in ids(page))
            conferir('A seção seguinte assume o número 1.1', numeros() == ['1.1'], str(numeros()))
            conferir('A seção removida deixa a seleção no próximo bloco', selecao(page) == 'par1',
                     repr(selecao(page)))
            page.keyboard.press('Control+z')
            aguardar_identificadores(page, ['cap1', 'sec1', 'par1', 'sec2', 'par2'])
            conferir('Ctrl+Z restaura a seção e a numeração', numeros() == ['1.1', '1.2'], str(numeros()))
            page.keyboard.press('Control+y')
            aguardar_identificadores(page, ['cap1', 'par1', 'sec2', 'par2'])
            conferir('Ctrl+Y refaz e renumera', numeros() == ['1.1'], str(numeros()))
            ctx.close()

            # 3. Figura e célula de prancha preservam o comportamento anterior.
            figuras = [
                bloco('par1', 'paragrafo', {'texto': 'Parágrafo A.'}),
                bloco('fig1', 'figura', {'imagem': '', 'legenda': 'Figura vazia', 'etiqueta': 'fig-vazia'}),
                bloco('fig2', 'figura', {'imagem': IMG, 'legenda': 'Figura com imagem', 'etiqueta': 'fig-img'}),
                bloco('o3d', 'objeto-3d', {'imagem': IMG, 'legenda': 'Cena 3D', 'etiqueta': 'obj-3d',
                                           'cena': {'tipo': 'esfera'}}),
                bloco('pr1', 'prancha', {'modelo': 'livre', 'titulo': 'Prancha teste', 'linhas': [
                    {'id': 'l1', 'figura': {'tipo': 'imagem', 'imagem': IMG,
                                            'etiqueta': '', 'legendaFigura': 'A', 'credito': ''}},
                ]}),
            ]
            ctx, page, erros = abrir_pagina(browser, url, figuras)
            for id_ in ['fig1', 'fig2']:
                selecionar(page, id_)
                page.keyboard.press('Delete')
                aguardar_identificadores(page, [b['id'] for b in figuras if b['id'] != id_])
                conferir(f'Delete remove o bloco Figura {id_} inteiro', id_ not in ids(page))
                texto, titulo = status(page)
                conferir(f'Status de Figura removida ({id_})',
                         texto == 'bloco removido' and titulo == 'Ctrl+Z traz a figura de volta.',
                         f'{texto!r} / {titulo!r}')
                page.keyboard.press('Control+z')
                aguardar_identificadores(page, [b['id'] for b in figuras])

            selecionar(page, 'o3d')
            page.keyboard.press('Delete')
            page.wait_for_timeout(250)
            imagem = page.evaluate("""async () => {
                const st = await import('/src/state.ts');
                return String(st.lerDados(st.blocoPorId('o3d'), 'imagem') || '');
            }""")
            conferir('Delete em imagem de outro tipo limpa só a imagem',
                     imagem.strip() == '' and 'o3d' in ids(page))
            texto, titulo = status(page)
            conferir('Status de imagem de objeto 3D removida',
                     texto == 'imagem removida' and titulo == 'Ctrl+Z traz a imagem de volta.',
                     f'{texto!r} / {titulo!r}')
            page.keyboard.press('Control+z')
            page.wait_for_timeout(250)
            imagem = page.evaluate("""async () => {
                const st = await import('/src/state.ts');
                return String(st.lerDados(st.blocoPorId('o3d'), 'imagem') || '');
            }""")
            conferir('Ctrl+Z restaura a imagem do objeto 3D', imagem == IMG)

            selecionar_celula(page, 'pr1', 'l1')
            celula = page.evaluate("async () => (await import('/src/app/estado.ts')).estado.celulaPrancha")
            conferir('Célula da prancha fica escolhida', celula == {'id': 'pr1', 'linha': 'l1', 'tipo': 'figura'},
                     repr(celula))
            page.keyboard.press('Delete')
            page.wait_for_timeout(250)
            imagem = page.evaluate("""async () => {
                const st = await import('/src/state.ts');
                return String(st.lerDados(st.blocoPorId('pr1'), 'linhas.l1.figura.imagem') || '');
            }""")
            conferir('Delete na célula limpa só a imagem', imagem.strip() == '' and 'pr1' in ids(page))
            texto, titulo = status(page)
            conferir('Status de imagem removida',
                     texto == 'imagem removida' and titulo == 'Ctrl+Z traz a imagem de volta.',
                     f'{texto!r} / {titulo!r}')
            page.keyboard.press('Delete')
            page.wait_for_timeout(200)
            conferir('Outro Delete na célula vazia não apaga a Prancha', 'pr1' in ids(page))
            page.keyboard.press('Control+z')
            page.wait_for_timeout(250)
            imagem = page.evaluate("""async () => {
                const st = await import('/src/state.ts');
                return String(st.lerDados(st.blocoPorId('pr1'), 'linhas.l1.figura.imagem') || '');
            }""")
            conferir('Ctrl+Z restaura a imagem da célula', imagem == IMG)
            ctx.close()

            # 4. Teclas de quem está digitando não removem bloco; seleção nula não age.
            guarda = [
                bloco('par1', 'paragrafo', {'texto': 'Parágrafo A.'}),
                bloco('par2', 'paragrafo', {'texto': 'Parágrafo B.'}),
            ]
            ctx, page, erros = abrir_pagina(browser, url, guarda)
            selecionar(page, 'par1')
            page.locator('#paginas .par[data-id="par1"]').first.click()
            page.wait_for_timeout(150)
            conferir('Clique coloca o foco no contenteditable',
                     page.evaluate('!!document.activeElement?.isContentEditable'))
            # No meio do texto, Backspace/Delete apagam caracteres — não podem
            # chegar ao handler global e remover o bloco.
            page.keyboard.press('End')
            page.keyboard.press('ArrowLeft')
            page.keyboard.press('Backspace')
            page.keyboard.press('ArrowLeft')
            page.keyboard.press('Delete')
            page.wait_for_timeout(200)
            conferir('Backspace/Delete digitando não remove bloco', ids(page) == ['par1', 'par2'])
            selecionar(page, 'par1')
            page.evaluate("""() => {
                const i = document.createElement('input');
                i.id = 'teste-input'; i.value = 'abc'; document.body.append(i); i.focus();
            }""")
            page.keyboard.press('Delete')
            page.wait_for_timeout(150)
            conferir('Delete em input não remove bloco', ids(page) == ['par1', 'par2'])
            page.evaluate("() => document.getElementById('teste-input').remove()")
            page.evaluate("async () => { const st = await import('/src/state.ts'); document.activeElement?.blur?.(); st.selecionar(null); }")
            page.keyboard.press('Delete')
            page.wait_for_timeout(150)
            conferir('Delete com seleção nula não muda o documento', ids(page) == ['par1', 'par2'])
            ctx.close()
            browser.close()

    finally:
        if servidor:
            servidor.terminate()
            try:
                servidor.wait(timeout=5)
            except subprocess.TimeoutExpired:
                servidor.kill()

    if falhas:
        raise SystemExit(f'{len(falhas)} falha(s): ' + ', '.join(falhas))
    print('Tudo OK.')


if __name__ == '__main__':
    main()
