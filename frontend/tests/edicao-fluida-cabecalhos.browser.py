#!/usr/bin/env python3
"""Títulos/cabeçalhos como editor de texto no modo fluido.

Cobre seleção no título (incluindo o número), apagar título inteiro, Backspace
no começo, Enter no meio, seleção entre campos com títulos e o número editável
do capítulo. Usa instância local do editor:

    MEUTEMPLATE_TEST_URL=http://127.0.0.1:15210 python3 frontend/tests/edicao-fluida-cabecalhos.browser.py
"""
import json
import os
from playwright.sync_api import sync_playwright

URL = os.environ.get('MEUTEMPLATE_TEST_URL', 'http://127.0.0.1:15200')
CHROME = os.environ.get('CHROME', '/usr/bin/chromium-browser')
PAUSA = 2000


def documento(blocks):
    return {
        'blocks': blocks,
        'literal': False,
        'nocite': False,
        'estilo': {'id': 'artbook', 'versao': 1},
        'metadadosAcademicos': {},
    }


BASE = documento([
    {'id': 's1', 'tipo': 'secao', 'dados': {'titulo': 'Título de teste', 'etiqueta': ''}},
    {'id': 'p1', 'tipo': 'paragrafo', 'dados': {'texto': 'Parágrafo antes'}},
    {'id': 'p2', 'tipo': 'paragrafo', 'dados': {'texto': 'Parágrafo depois'}},
])

CURTO = documento([
    {'id': 's1', 'tipo': 'secao', 'dados': {'titulo': 'A', 'etiqueta': ''}},
    {'id': 'p1', 'tipo': 'paragrafo', 'dados': {'texto': 'Depois'}},
])

CAPITULO = documento([
    {'id': 'cap', 'tipo': 'capitulo', 'dados': {
        'numero': '7', 'prefixo': '3', 'titulo': 'Capítulo teste', 'etiqueta': ''}},
    {'id': 'p1', 'tipo': 'paragrafo', 'dados': {'texto': 'Depois'}},
])


def texto(valor):
    return valor.replace('\u200b', '')


with sync_playwright() as pw:
    navegador = pw.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
    erros = []

    def abrir(doc, seletor):
        contexto = navegador.new_context(viewport={'width': 1440, 'height': 1000})
        contexto.grant_permissions(['clipboard-read', 'clipboard-write'])
        pagina = contexto.new_page()
        pagina.set_default_timeout(6000)
        pagina.on('pageerror', lambda erro: erros.append(str(erro)))
        pagina.add_init_script("localStorage.setItem('artbook-doc-v2', "
                              + json.dumps(json.dumps(doc)) + ")")
        pagina.goto(URL)
        pagina.wait_for_selector(seletor)
        pagina.wait_for_timeout(350)
        return contexto, pagina

    def blocos(pagina):
        return pagina.evaluate(
            "JSON.parse(localStorage.getItem('artbook-doc-v2')).blocks")

    def estado_selecao(pagina):
        return pagina.evaluate("""() => {
            const s = getSelection();
            const r = s.rangeCount ? s.getRangeAt(0) : null;
            return {
                texto: s.toString(),
                campo: document.activeElement?.dataset?.campo,
                id: document.activeElement?.dataset?.id,
                inicio: r ? r.startOffset : null,
                colapsada: s.isCollapsed,
            };
        }""")

    # 1. Seleção funcional dentro do título; o número não é zona morta.
    contexto, pagina = abrir(BASE, '#paginas header.secao .tit')
    numero = pagina.locator('#paginas header.secao .num').first
    caixa_numero = numero.bounding_box()
    pagina.mouse.click(caixa_numero['x'] + caixa_numero['width'] / 2,
                       caixa_numero['y'] + caixa_numero['height'] / 2)
    pagina.wait_for_timeout(120)
    estado = estado_selecao(pagina)
    assert estado['campo'] == 'titulo' and estado['inicio'] == 0, estado
    titulo = pagina.locator('#paginas header.secao .tit').first
    caixa_titulo = titulo.bounding_box()
    pagina.mouse.move(caixa_numero['x'] + caixa_numero['width'] / 2,
                      caixa_numero['y'] + caixa_numero['height'] / 2)
    pagina.mouse.down()
    pagina.mouse.move(caixa_titulo['x'] + caixa_titulo['width'] * 0.6,
                      caixa_titulo['y'] + caixa_titulo['height'] / 2, steps=6)
    pagina.mouse.up()
    pagina.wait_for_timeout(120)
    estado = estado_selecao(pagina)
    assert estado['texto'].startswith('Título') and '1.1' not in estado['texto'], estado
    assert estado['campo'] == 'titulo', estado
    pagina.mouse.click(caixa_titulo['x'] + 8,
                       caixa_titulo['y'] + caixa_titulo['height'] / 2, click_count=3)
    pagina.wait_for_timeout(120)
    assert estado_selecao(pagina)['texto'] == 'Título de teste'
    # Teclado: selecionar um trecho e apagar mantém o título e a numeração.
    pagina.keyboard.press('Home')
    pagina.keyboard.press('Shift+ArrowRight')
    pagina.keyboard.press('Backspace')
    pagina.wait_for_timeout(PAUSA)
    assert pagina.locator('#paginas header.secao').count() == 1
    assert texto(pagina.locator('#paginas header.secao .tit').inner_text()) == 'ítulo de teste'
    assert blocos(pagina)[0]['dados']['titulo'] == 'ítulo de teste'
    assert pagina.locator('#paginas header.secao .num').inner_text().strip() == '1.1'
    contexto.close()
    print('seleção e número do título OK')

    # 2. Apagar a seleção inteira do título remove o cabeçalho (com número),
    #    deixa o foco num campo vizinho e o Ctrl+Z devolve tudo.
    for tecla in ['Backspace', 'Delete']:
        contexto, pagina = abrir(BASE, '#paginas header.secao .tit')
        titulo = pagina.locator('#paginas header.secao .tit').first
        caixa = titulo.bounding_box()
        pagina.mouse.click(caixa['x'] + 8, caixa['y'] + caixa['height'] / 2, click_count=3)
        pagina.wait_for_timeout(120)
        assert estado_selecao(pagina)['texto'] == 'Título de teste'
        pagina.keyboard.press(tecla)
        pagina.wait_for_timeout(PAUSA)
        assert pagina.locator('#paginas header.secao').count() == 0, tecla
        salvo = blocos(pagina)
        assert all(b['tipo'] != 'secao' for b in salvo), salvo
        assert [b['dados']['texto'] for b in salvo] == ['Parágrafo antes', 'Parágrafo depois']
        assert estado_selecao(pagina)['campo'] in ('texto', None)
        assert pagina.evaluate("document.activeElement?.matches('[data-campo]')")
        pagina.keyboard.press('Control+z')
        pagina.wait_for_timeout(PAUSA)
        assert pagina.locator('#paginas header.secao').count() == 1, tecla
        assert blocos(pagina)[0]['dados']['titulo'] == 'Título de teste'
        contexto.close()
        print('apagar título inteiro', tecla, 'e desfazer OK')

    # 3. Backspace no começo de título com texto vira parágrafo, sem perder texto.
    contexto, pagina = abrir(BASE, '#paginas header.secao .tit')
    titulo = pagina.locator('#paginas header.secao .tit').first
    caixa = titulo.bounding_box()
    pagina.mouse.click(caixa['x'] + 8, caixa['y'] + caixa['height'] / 2)
    pagina.keyboard.press('Home')
    pagina.keyboard.press('Backspace')
    pagina.wait_for_timeout(PAUSA)
    assert pagina.locator('#paginas header.secao').count() == 0
    salvo = blocos(pagina)
    assert salvo[0]['tipo'] == 'paragrafo' and salvo[0]['dados']['texto'] == 'Título de teste'
    assert [b['dados']['texto'] for b in salvo[1:]] == ['Parágrafo antes', 'Parágrafo depois']
    assert estado_selecao(pagina)['campo'] == 'texto'
    pagina.keyboard.press('Control+z')
    pagina.wait_for_timeout(PAUSA)
    assert pagina.locator('#paginas header.secao').count() == 1
    contexto.close()
    print('Backspace no início do título OK')

    # 4. Apagar o último caractere também converte o título vazio em parágrafo.
    contexto, pagina = abrir(CURTO, '#paginas header.secao .tit')
    titulo = pagina.locator('#paginas header.secao .tit').first
    caixa = titulo.bounding_box()
    pagina.mouse.click(caixa['x'] + 3, caixa['y'] + caixa['height'] / 2)
    pagina.keyboard.press('End')
    pagina.keyboard.press('Backspace')
    pagina.wait_for_timeout(PAUSA)
    assert pagina.locator('#paginas header.secao').count() == 0
    salvo = blocos(pagina)
    assert salvo[0]['tipo'] == 'paragrafo' and salvo[0]['dados']['texto'] == ''
    assert salvo[1]['dados']['texto'] == 'Depois'
    contexto.close()
    print('título esvaziado vira parágrafo OK')

    # 5. Enter no meio: à esquerda fica no título (com a numeração) e à direita
    #    vira parágrafo depois; nada de texto se perde.
    contexto, pagina = abrir(BASE, '#paginas header.secao .tit')
    titulo = pagina.locator('#paginas header.secao .tit').first
    caixa = titulo.bounding_box()
    pagina.mouse.click(caixa['x'] + 8, caixa['y'] + caixa['height'] / 2)
    pagina.keyboard.press('Home')
    for _ in range(6):
        pagina.keyboard.press('ArrowRight')
    pagina.keyboard.press('Enter')
    pagina.wait_for_timeout(PAUSA)
    salvo = blocos(pagina)
    assert salvo[0]['tipo'] == 'secao'
    assert salvo[0]['dados']['titulo'] == 'Título'
    assert salvo[1]['tipo'] == 'paragrafo' and salvo[1]['dados']['texto'] == 'de teste'
    assert pagina.locator('#paginas header.secao .num').inner_text().strip() == '1.1'
    assert estado_selecao(pagina)['campo'] == 'texto'
    pagina.keyboard.press('Control+z')
    pagina.wait_for_timeout(PAUSA)
    assert blocos(pagina)[0]['dados']['titulo'] == 'Título de teste'
    assert all(b['tipo'] != 'paragrafo' or b['dados']['texto'] != 'de teste'
               for b in blocos(pagina))
    contexto.close()
    print('Enter no meio do título OK')

    # 6. Ctrl+A/seleção entre campos com título: copia, apaga e desfaz.
    contexto, pagina = abrir(BASE, '#paginas header.secao .tit')
    pagina.locator('#paginas header.secao .tit').first.click()
    pagina.keyboard.press('Control+a')
    pagina.wait_for_timeout(150)
    assert pagina.locator('#paginas').get_attribute('data-selecao-multipla') is not None
    pagina.keyboard.press('Control+c')
    pagina.wait_for_timeout(150)
    assert pagina.evaluate('navigator.clipboard.readText()') == (
        'Título de teste\nParágrafo antes\nParágrafo depois')
    pagina.keyboard.press('Control+x')
    pagina.wait_for_timeout(PAUSA)
    assert pagina.locator('#paginas header.secao').count() == 0
    salvo = blocos(pagina)
    assert len(salvo) == 1 and salvo[0]['tipo'] == 'paragrafo' and salvo[0]['dados']['texto'] == ''
    pagina.keyboard.press('Control+z')
    pagina.wait_for_timeout(PAUSA)
    assert pagina.locator('#paginas header.secao').count() == 1
    assert blocos(pagina) == BASE['blocks']
    contexto.close()
    print('Ctrl+A com título: copiar, apagar e desfazer OK')

    # 7. Seleção parcial que cruza título e parágrafo preserva os dois trechos.
    contexto, pagina = abrir(BASE, '#paginas header.secao .tit')
    pagina.evaluate("""() => {
        const tit = document.querySelector('#paginas header.secao .tit');
        const ps = [...document.querySelectorAll('#paginas .par')];
        getSelection().setBaseAndExtent(tit.firstChild, 6, ps[1].firstChild, 4);
    }""")
    pagina.wait_for_timeout(150)
    assert pagina.locator('#paginas').get_attribute('data-selecao-multipla') is not None
    pagina.keyboard.press('Backspace')
    pagina.wait_for_timeout(PAUSA)
    salvo = blocos(pagina)
    assert [b['id'] for b in salvo] == ['s1', 'p2'], salvo
    assert salvo[0]['tipo'] == 'secao' and salvo[0]['dados']['titulo'] == 'Título'
    assert salvo[1]['tipo'] == 'paragrafo' and salvo[1]['dados']['texto'] == 'grafo depois'
    assert pagina.locator('#paginas header.secao').count() == 1
    contexto.close()
    print('seleção parcial título+parágrafo OK')

    # 8. Capítulo: o número é editável e fica separado do título/prefixo;
    #    apagar o título inteiro remove o cabeçalho e o Undo devolve os dados.
    contexto, pagina = abrir(CAPITULO, '#paginas header.capitulo .tit')
    numero = pagina.locator('#paginas header.capitulo .num').first
    caixa_numero = numero.bounding_box()
    pagina.mouse.click(caixa_numero['x'] + caixa_numero['width'] / 2,
                       caixa_numero['y'] + caixa_numero['height'] / 2, click_count=3)
    pagina.wait_for_timeout(120)
    assert estado_selecao(pagina)['campo'] == 'numero'
    pagina.keyboard.press('Backspace')
    pagina.wait_for_timeout(PAUSA)
    dados = blocos(pagina)[0]['dados']
    assert dados['numero'] == '' and dados['prefixo'] == '3' and dados['titulo'] == 'Capítulo teste', dados
    contexto.close()

    contexto, pagina = abrir(CAPITULO, '#paginas header.capitulo .tit')
    titulo = pagina.locator('#paginas header.capitulo .tit').first
    caixa = titulo.bounding_box()
    pagina.mouse.click(caixa['x'] + 8, caixa['y'] + caixa['height'] / 2, click_count=3)
    pagina.wait_for_timeout(120)
    assert estado_selecao(pagina)['texto'] == 'Capítulo teste'
    assert estado_selecao(pagina)['campo'] == 'titulo'
    pagina.keyboard.press('Backspace')
    pagina.wait_for_timeout(PAUSA)
    assert pagina.locator('#paginas header.capitulo').count() == 0
    salvo = blocos(pagina)
    assert all(b['tipo'] != 'capitulo' for b in salvo), salvo
    assert salvo[0]['dados']['texto'] == 'Depois'
    pagina.keyboard.press('Control+z')
    pagina.wait_for_timeout(PAUSA)
    assert blocos(pagina) == CAPITULO['blocks']
    contexto.close()
    print('capítulo: número, prefixo e título OK')

    assert not erros, erros
    navegador.close()
    print('OK: cabeçalhos no modo fluido.')
