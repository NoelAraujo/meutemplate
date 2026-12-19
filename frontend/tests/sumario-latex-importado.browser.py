#!/usr/bin/env python3
"""Sumário e estrutura do arquivo de projetos importados do LaTeX no modo posicional.

Cobre:
  - importação compilada normal (páginas posicionais, sem blocos de título): o
    Sumário lista capítulos/seções do parser, com nível, numeração quando o PDF
    mostra número, página e clique que leva à folha; filtros, busca e a
    estrutura do arquivo aberto no modo LaTeX.
  - importação simplificada: o Sumário continua vindo dos blocos de título.
  - projeto Tufte real (se o ZIP e a geometria compilada estiverem na máquina):
    confere que os capítulos/seções reais aparecem e que o clique leva à página.

Usa o Vite em MEUTEMPLATE_TEST_URL (padrão http://127.0.0.1:5273). O worker de
compilação é interceptado com páginas determinísticas; /api/status responde
"projetos": false para o editor usar o armazenamento privado do navegador.

    python3.14 frontend/tests/sumario-latex-importado.browser.py
"""
import io
import json
import os
from pathlib import Path
import zipfile

from playwright.sync_api import sync_playwright

URL = os.environ.get('MEUTEMPLATE_TEST_URL', 'http://127.0.0.1:5273')
CHROME = os.environ.get('CHROME', '/usr/bin/chromium-browser')

MEDIDAS = {
    'papel-w': 595.276, 'papel-h': 841.89, 'm-lat': 70, 'm-topo': 70, 'm-base': 70,
    'mancha-h': 500, 'mancha-w': 455, 'col-texto': 455, 'col-nota': 0, 'gutter': 0,
    'corpo': 10, 'entrelinha': 12, 'parskip': 0, 'recuo': 20, 'nota': 8, 'nota-ent': 9.6,
    'pequeno': 9, 'pequeno-ent': 10.8, 'capitulo': 14, 'capitulo-ent': 16.8,
    'secao': 12, 'secao-ent': 14.4, 'subsecao': 11, 'subsecao-ent': 13.2,
    'titulo': 16, 'titulo-ent': 19.2, 'autor': 11, 'autor-ent': 13.2,
    'data': 11, 'data-ent': 13.2, 'editora': 10, 'editora-ent': 12,
}

TEX = r'''\documentclass{book}
\begin{document}
\chapter{Introdução}
Texto do primeiro capítulo.
\section{Contexto}
Mais texto do contexto.
\subsection{Detalhes}
Ainda mais texto.
\chapter{Desenvolvimento}
\section{Resultados}
Fim do documento.
\end{document}'''

def linha(x, y, size, text, font='cmr10'):
    return {'x': x, 'y': y, 'size': size, 'font': font, 'text': text}

def paginas_do_fixture():
    corpo = [
        linha(72, 450, 10, 'Texto comum do primeiro capítulo.'),
        linha(72, 464, 10, 'Outra linha de corpo para fixar o tamanho do texto.'),
        linha(72, 478, 10, 'Mais uma linha de corpo do documento.'),
    ]
    return [
        {'lines': [
            linha(80, 100, 10, 'Introdução'),
            linha(300, 100, 10, '2'),
            linha(80, 120, 10, 'Contexto'),
            linha(300, 120, 10, '2'),
            linha(80, 140, 10, 'Desenvolvimento'),
            linha(300, 140, 10, '3'),
        ], 'figures': [], 'rules': []},
        {'lines': [
            linha(72, 80, 20, 'Introdução'),
            *corpo,
            linha(72, 250, 14, '1.1 Contexto'),
            linha(72, 300, 12, 'Detalhes'),
            linha(72, 360, 10, 'Mais texto do contexto.'),
            linha(72, 374, 10, 'Ainda mais texto do contexto.'),
        ], 'figures': [], 'rules': []},
        {'lines': [
            linha(72, 40, 10, 'Introdução 2'),
            linha(72, 80, 20, '2 Desenvolvimento'),
            *corpo,
            linha(72, 250, 14, '2.1 Resultados'),
            linha(72, 360, 10, 'Fim do documento.'),
        ], 'figures': [], 'rules': []},
    ]

def worker_com(dados):
    return (
        'self.onmessage = function(e) {'
        " self.postMessage({progresso: 'Compilando LaTeX', id: e.data && e.data.id});"
        ' self.postMessage(Object.assign({id: e.data && e.data.id}, ' + json.dumps(dados) + '));'
        ' };'
    )

def zip_de(tex):
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, 'w', zipfile.ZIP_DEFLATED) as z:
        z.writestr('main.tex', tex)
    return buf.getvalue()

def abrir_pagina(navegador, worker):
    contexto = navegador.new_context(
        viewport={'width': 1500, 'height': 1100}, service_workers='block',
    )
    pagina = contexto.new_page()
    erros = []
    pagina.on('pageerror', lambda erro: erros.append(str(erro)))
    pagina.route(
        '**/api/status',
        lambda route: route.fulfill(
            status=200, content_type='application/json', body='{"projetos": false}',
        ),
    )
    pagina.route(
        '**/busytex/compilar.js',
        lambda route: route.fulfill(status=200, content_type='text/javascript', body=worker),
    )
    pagina.goto(URL, wait_until='domcontentloaded')
    pagina.wait_for_selector('#ribbon-editor', timeout=60000)
    pagina.wait_for_selector('#paginas .papel', timeout=60000)
    return contexto, pagina, erros

def escolher_arquivo(pagina, nome, conteudo):
    pagina.get_by_role('button', name='Arquivo', exact=True).click()
    pagina.wait_for_timeout(250)
    with pagina.expect_file_chooser() as escolha:
        pagina.locator('.ribbon-ferramenta', has_text='Importar projeto LaTeX').click()
    escolha.value.set_files({
        'name': nome, 'mimeType': 'application/zip', 'buffer': conteudo,
    })
    pagina.wait_for_selector('#modal-confirmar', state='visible', timeout=60000)
    assert pagina.locator('#confirmar-titulo').inner_text() == 'Compilar projeto LaTeX neste navegador?'

def aguardar_nome(pagina):
    pagina.wait_for_function(
        "() => !document.getElementById('modal-nome').hidden", timeout=120000,
    )

def concluir_importacao(pagina, texto_esperado):
    pagina.locator('#nome-confirmar').click()
    pagina.wait_for_function(
        '(texto) => document.getElementById("paginas").innerText.includes(texto)',
        arg=texto_esperado, timeout=60000,
    )
    pagina.wait_for_selector('#modal-nome', state='hidden', timeout=5000)

def importar(pagina, nome, conteudo, modo, texto_esperado):
    escolher_arquivo(pagina, nome, conteudo)
    if modo == 'compilado':
        pagina.locator('#confirmar-botoes button.principal').click()
    else:
        pagina.get_by_role('button', name='importar simplificado').click()
    aguardar_nome(pagina)
    concluir_importacao(pagina, texto_esperado)

def abrir_sumario(pagina):
    pagina.locator('#tab-sumario').click()
    pagina.wait_for_selector('#estrutura-vista .estrutura-toc-item, #estrutura-vista .estrutura-vazio', timeout=10000)

def itens_do_sumario(pagina):
    return pagina.evaluate('''() => [...document.querySelectorAll('#estrutura-vista .estrutura-toc-item')]
      .map((e) => ({
        niveis: [...e.classList].find((c) => c.startsWith('nivel-')) || '',
        titulo: e.querySelector('.estrutura-toc-tit')?.textContent || '',
        numero: e.querySelector('.estrutura-toc-num')?.textContent || '',
        pagina: e.querySelector('.estrutura-toc-pag')?.textContent || '',
        selecionado: e.getAttribute('aria-selected') === 'true',
      }))''')

def clicar_aba(pagina, rotulo):
    pagina.locator('#estrutura-subbarra button', has_text=rotulo).click()
    pagina.wait_for_timeout(200)

def clicar_item(pagina, titulo):
    pagina.locator('#estrutura-vista .estrutura-toc-item', has_text=titulo).first.click()
    pagina.wait_for_timeout(900)

def folha_visivel(pagina, numero):
    return pagina.evaluate('''(numero) => {
      const area = document.querySelector('.app > .area');
      const folha = document.querySelector(`#paginas .papel[data-pagina="${numero}"]`);
      if (!area || !folha) return false;
      const a = area.getBoundingClientRect(), r = folha.getBoundingClientRect();
      return r.bottom > a.top + 1 && r.top < a.bottom - 1;
    }''', numero)

def abrir_modo_latex(pagina):
    pagina.evaluate("document.querySelector('#modo-latex')?.click()")
    pagina.wait_for_function(
        "() => document.documentElement.dataset.modoLatex === 'sim'", timeout=10000,
    )
    pagina.wait_for_selector('.painel-latex:not([hidden])', timeout=10000)

def contorno(pagina):
    # A estrutura é só a do arquivo ativo e nasce recolhida, abaixo da árvore de arquivos.
    estrutura = pagina.locator('.latex-estrutura')
    estrutura.wait_for(state='attached', timeout=10000)
    if not estrutura.evaluate('(e) => e.open'):
        estrutura.locator('summary').click()
    pagina.wait_for_timeout(200)
    return estrutura.evaluate('''(e) => [...e.querySelectorAll('button')]
      .map((b) => b.textContent.trim()).filter(Boolean)''')

def cenario_fixture(navegador):
    dados = {'pages': paginas_do_fixture(), 'medidas': MEDIDAS, 'fontes': {}, 'cores': {}, 'avisos': []}
    worker = worker_com(dados)

    # --- importação compilada / posicional ---------------------------------
    contexto, pagina, erros = abrir_pagina(navegador, worker)
    try:
        importar(pagina, 'sumario-teste.zip', zip_de(TEX), 'compilado', 'Fim do documento.')
        abrir_sumario(pagina)
        itens = itens_do_sumario(pagina)
        assert [i['titulo'] for i in itens] == [
            'Introdução', 'Contexto', 'Detalhes', 'Desenvolvimento', 'Resultados',
        ], itens
        assert [i['niveis'] for i in itens] == [
            'nivel-1', 'nivel-2', 'nivel-3', 'nivel-1', 'nivel-2',
        ], itens
        # Só aparece número quando o PDF compilado mostra o título numerado.
        assert [i['numero'] for i in itens] == ['', '1.1', '', '2', '2.1'], itens
        assert [i['pagina'] for i in itens] == ['p. 2', 'p. 2', 'p. 2', 'p. 3', 'p. 3'], itens

        clicar_aba(pagina, 'Capítulos')
        assert [i['titulo'] for i in itens_do_sumario(pagina)] == ['Introdução', 'Desenvolvimento']
        clicar_aba(pagina, 'Seções')
        assert len(itens_do_sumario(pagina)) == 4
        clicar_aba(pagina, 'Tudo')
        assert len(itens_do_sumario(pagina)) == 5

        busca = pagina.locator('#estrutura-busca')
        busca.fill('resultados')
        pagina.wait_for_timeout(200)
        assert [i['titulo'] for i in itens_do_sumario(pagina)] == ['Resultados']
        busca.fill('introducao')
        pagina.wait_for_timeout(200)
        assert [i['titulo'] for i in itens_do_sumario(pagina)] == ['Introdução']
        busca.fill('')
        pagina.wait_for_timeout(200)

        clicar_item(pagina, 'Desenvolvimento')
        itens = itens_do_sumario(pagina)
        assert next(i for i in itens if i['titulo'] == 'Desenvolvimento')['selecionado'], itens
        assert folha_visivel(pagina, 3), 'clicar no capítulo não levou à página 3'
        clicar_item(pagina, 'Contexto')
        assert next(i for i in itens_do_sumario(pagina) if i['titulo'] == 'Contexto')['selecionado']
        assert folha_visivel(pagina, 2), 'clicar na seção não levou à página 2'

        abrir_modo_latex(pagina)
        titulos_contorno = contorno(pagina)
        for titulo in ('Introdução', 'Contexto', 'Detalhes', 'Desenvolvimento', 'Resultados'):
            assert titulo in titulos_contorno, titulos_contorno
        # Clicar na estrutura leva o cursor ao trecho do .tex.
        rolagem_antes = pagina.evaluate("document.querySelector('.cm-scroller')?.scrollTop || 0")
        pagina.locator('.latex-estrutura button', has_text='Resultados').click()
        pagina.wait_for_timeout(500)
        rolagem_depois = pagina.evaluate("document.querySelector('.cm-scroller')?.scrollTop || 0")
        ativo = pagina.evaluate("document.querySelector('.cm-activeLineGutter')?.textContent || (document.querySelector('.cm-activeLine')?.textContent || '')")
        assert rolagem_depois > rolagem_antes or ativo != '', (rolagem_antes, rolagem_depois, ativo)
        assert not erros, erros
        print('OK: Sumário posicional lista, filtra, busca, navega e a estrutura do arquivo aponta o trecho')
    finally:
        contexto.close()

    # --- importação simplificada: não pode regredir -------------------------
    contexto, pagina, erros = abrir_pagina(navegador, worker)
    try:
        importar(pagina, 'sumario-simples.zip', zip_de(TEX), 'simplificado', 'Fim do documento.')
        abrir_sumario(pagina)
        itens = itens_do_sumario(pagina)
        assert [i['titulo'] for i in itens] == [
            'Introdução', 'Contexto', 'Detalhes', 'Desenvolvimento', 'Resultados',
        ], itens
        assert [i['numero'] for i in itens] == ['1', '1.1', '1.1.1', '2', '2.1'], itens
        clicar_item(pagina, 'Desenvolvimento')
        assert next(i for i in itens_do_sumario(pagina) if i['titulo'] == 'Desenvolvimento')['selecionado']
        assert not erros, erros
        print('OK: importação simplificada mantém o Sumário pelos blocos de título')
    finally:
        contexto.close()

def paginas_do_projeto(caminho):
    linhas = Path(caminho).read_text(encoding='utf-8').strip().split('\n')[1:]
    paginas = {}
    for linha in linhas:
        bloco = json.loads(linha)
        if (bloco.get('T') or bloco.get('tipo')) not in ('p', 'paragrafo'):
            continue
        dados = bloco.get('d') or bloco.get('dados') or {}
        pos = dados.get('posLatex')
        if not pos or 'pagina' not in pos:
            continue
        paginas.setdefault(pos['pagina'], []).append({
            'x': pos.get('x'), 'y': pos.get('y'), 'size': pos.get('size'),
            'font': pos.get('font') or 'cmr10', 'text': dados.get('texto', ''),
        })
    return [
        {'lines': paginas.get(i, []), 'figures': [], 'rules': []}
        for i in range(max(paginas) + 1)
    ]

def cenario_tufte(navegador):
    raiz = Path(__file__).resolve().parents[2]
    zip_tufte = next((
        caminho for caminho in (
            Path('/home/nuwell/Downloads/A_Tufte_Style_Book_with_VDQI_Title_and_Contents_Page.zip'),
            raiz / 'frontend/public/perf-zips/A_Tufte_Style_Book_with_VDQI_Title_and_Contents_Page.zip',
        ) if caminho.is_file()
    ), None)
    projeto = raiz / 'projetos/Tufte-40-com-figuras/projeto.ndjson'
    if not zip_tufte or not projeto.is_file():
        print('SKIP: Tufte real não está nesta máquina')
        return
    paginas = paginas_do_projeto(projeto)
    dados = {'pages': paginas, 'medidas': MEDIDAS, 'fontes': {}, 'cores': {}, 'avisos': []}
    contexto, pagina, erros = abrir_pagina(navegador, worker_com(dados))
    try:
        importar(pagina, zip_tufte.name, zip_tufte.read_bytes(), 'compilado', 'A Tufte-Style Book')
        abrir_sumario(pagina)
        itens = itens_do_sumario(pagina)
        titulos = [i['titulo'] for i in itens]
        assert len(itens) >= 36, len(itens)
        for titulo in ('Introduction', 'The Design of Tufte\'s Books', 'Typefaces',
                       'Page Layout', 'Headings', 'Package Dependencies'):
            assert titulo in titulos, (titulo, titulos[:12])
        assert {i['niveis'] for i in itens} >= {'nivel-1', 'nivel-2', 'nivel-3'}, {i['niveis'] for i in itens}
        # Tufte não imprime número nos títulos: o Sumário também não inventa números.
        assert all(i['numero'] == '' for i in itens), [i for i in itens if i['numero']][:3]
        clicar_aba(pagina, 'Tudo')
        assert len(itens_do_sumario(pagina)) == len(itens)
        busca = pagina.locator('#estrutura-busca')
        busca.fill('typefaces')
        pagina.wait_for_timeout(200)
        assert len(itens_do_sumario(pagina)) == 2, itens_do_sumario(pagina)
        busca.fill('')
        clicar_item(pagina, "The Design of Tufte's Books")
        assert next(i for i in itens_do_sumario(pagina) if i['titulo'] == "The Design of Tufte's Books")['selecionado']
        assert folha_visivel(pagina, 15), 'clicar no capítulo do Tufte não levou à página 15'
        abrir_modo_latex(pagina)
        titulos_contorno = contorno(pagina)
        assert "The Design of Tufte's Books" in titulos_contorno, titulos_contorno[:10]
        assert not erros, erros
        print(f'OK: Tufte posicional com {len(itens)} títulos no Sumário e clique na página certa')
    finally:
        contexto.close()

def main():
    with sync_playwright() as playwright:
        navegador = playwright.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
        try:
            cenario_fixture(navegador)
            cenario_tufte(navegador)
        finally:
            navegador.close()

if __name__ == '__main__':
    main()
