#!/usr/bin/env python3
"""filepath: web/testes/check-figura.py
Prova das figuras Plotly em Chromium headless. Irmão do `retrato-app.py`: sobe
o `serve.py` sozinho, abre a página no navegador de verdade e julga o que
voltou. Nenhum mock de DOM: o Plotly desenha mesmo.

Duas frentes independentes:

    --conferir-motor   carrega /testes/motor.html e confere, para um corpus de
                       equações, (a) quais tipos de figura cada uma oferece e
                       (b) que TODOS eles desenham SVG sem erro de console.
                       Prova o artefato `vendor/nuwell-plot/motor.mjs` sozinho.

    --conferir-fluxo   abre o editor, cria um bloco Equação, gera a figura pelo
                       painel direito, confere que a folha mostra o gráfico no
                       lugar da equação com a equação na legenda, e que o F5
                       traz tudo de volta.

Uso:
    ./web/testes/check-figura.py --conferir-motor
    ./web/testes/check-figura.py --conferir-fluxo
    CHROME=/usr/bin/chromium ./web/testes/check-figura.py --conferir-motor

Requer: chromium (ou CHROME=...) e playwright (Python).
"""
from __future__ import annotations

import argparse
import re
import struct
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

WEB = Path(__file__).resolve().parent.parent
CHROME_PADRAO = '/usr/bin/chromium-browser'

# O Chromium headless desenha 3D com WebGL por software; sem estas duas flags as
# superfícies e o campo vetorial saem em branco (ou o contexto WebGL falha).
FLAGS = ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-gl=swiftshader']

# O que cada equação DEVE oferecer. É a mesma tabela do teste de Node
# (`src/math/figuras.test.mjs`): aqui ela é desenhada, lá é só classificada —
# se as duas divergirem, uma das duas está errada.
ESPERADO = {
    r'y = x^2': ['explicit_2d'],
    r'f(x) = 3x': ['explicit_2d'],
    r'x^2 + y^2 = 1': ['explicit_2d'],
    r'r = 2\cos\theta': ['polar'],
    r'z = x^2 - y^2': ['surface_3d', 'contour_map'],
    r'\frac{dy}{dx} = y - x': ['ode_1st'],
    r'\frac{d^2y}{dx^2} + y = 0': ['ode_2nd'],
    r'\int_0^1 x^2\,dx': ['definite_integral'],
    r'\int x^2\,dx': ['indefinite_integral'],
    r'\vec{F}(x,y) = (y, -x)': ['vector_field_2d'],
    r'2x + 3y \le 6': ['linear_constraint'],
    # A EDP de calor NÃO é "plotável" pelo analyzeMathInput e mesmo assim tem
    # figura: quem manda é a lista do registry (ver o comentário no motor).
    r'\frac{\partial u}{\partial t} = \alpha \frac{\partial^2 u}{\partial x^2}': ['pde_heat'],
    # Recusas: sem opção e COM motivo.
    r'x = 3': [],
    r'\begin{bmatrix}1&2\\3&4\end{bmatrix}': [],
    r'\begin{align} a &= b \\ c &= d \end{align}': [],
}

# As três recusas: exigem motivo não vazio.
RECUSAS = [r'x = 3', r'\begin{bmatrix}1&2\\3&4\end{bmatrix}',
           r'\begin{align} a &= b \\ c &= d \end{align}']


def subir_servidor(porta: int) -> subprocess.Popen:
    proc = subprocess.Popen(
        [sys.executable, str(WEB / 'servidor' / 'serve.py'), str(porta)],
        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    )
    for _ in range(40):
        try:
            urllib.request.urlopen(f'http://127.0.0.1:{porta}/', timeout=1).read(1)
            return proc
        except Exception:
            time.sleep(0.25)
    proc.terminate()
    raise SystemExit(f'check-figura.py: o servidor não subiu na porta {porta}')


def abrir_navegador():
    from playwright.sync_api import sync_playwright

    chrome = __import__('os').environ.get('CHROME', CHROME_PADRAO)
    p = sync_playwright().start()
    navegador = p.chromium.launch(executable_path=chrome, args=FLAGS)
    return p, navegador


def conferir_motor(porta: int) -> list[str]:
    """Classificação + desenho de cada tipo, no navegador."""
    problemas: list[str] = []

    p, navegador = abrir_navegador()
    try:
        pg = navegador.new_page(viewport={'width': 1200, 'height': 900})
        eventos: list[str] = []
        pg.on('pageerror', lambda e: eventos.append(f'pageerror: {e}'))
        pg.on('console', lambda m: eventos.append(f'console.{m.type}: {m.text}')
              if m.type == 'error' else None)

        pg.goto(f'http://127.0.0.1:{porta}/testes/motor.html')
        pg.wait_for_function("() => window.__motor && window.__motor.estado !== 'iniciado'",
                             timeout=120000)
        relatorio = pg.evaluate('window.__motor')
        navegador.close()
    finally:
        p.stop()

    if relatorio.get('estado') != 'ok':
        problemas.append(f'a sonda não terminou: {relatorio.get("erro")}')
        return problemas

    vistos = {caso['eq']: caso for caso in relatorio['casos']}
    if set(vistos) != set(ESPERADO):
        problemas.append(f'corpus sondado diferente do esperado: {sorted(vistos)}')
        return problemas

    for eq, tipos in ESPERADO.items():
        caso = vistos[eq]
        if caso['opcoes'] != tipos:
            problemas.append(f'{eq!r}: tipos {caso["opcoes"]}, esperado {tipos}')
            continue
        if eq in RECUSAS and not caso['motivo']:
            problemas.append(f'{eq!r}: recusou sem dizer o motivo')
        if not tipos and caso['motivo']:
            continue
        for render in caso['render']:
            if render['erro']:
                problemas.append(f'{eq!r} [{render["id"]}]: {render["erro"]}')
            elif not render['svg']:
                problemas.append(f'{eq!r} [{render["id"]}]: desenhou sem SVG')
            elif render['tracos'] == 0:
                problemas.append(f'{eq!r} [{render["id"]}]: SVG sem nenhum traço')
            elif not render['limpou']:
                problemas.append(f'{eq!r} [{render["id"]}]: limparFigura deixou lixo no quadro')
            else:
                problemas.extend(conferir_margens(eq, render))

    for evento in eventos:
        problemas.append(f'evento inesperado: {evento}')

    total = sum(len(c['render']) for c in relatorio['casos'])
    if not problemas:
        print(f'check-figura.py: motor OK — {len(relatorio["casos"])} equações, '
              f'{total} figuras desenhadas no navegador, margens vazias devolvidas ao desenho.')
    return problemas


# Quanto o desenho pode ficar longe do topo do quadro. O adaptador devolve ao
# desenho a faixa do título (12px); a folga existe para o rótulo do tick mais
# alto, que é desenhado centrado na linha de cima.
TOPO_MAXIMO = 24
# Fração mínima do quadro que a área de desenho tem de ocupar. Antes do
# adaptador, a ODE de 1ª ordem desenhava 89px dos 265 do quadro (34%): o resto
# era a faixa de 100px do título que o motor não desenha.
AREA_MINIMA = 0.55


def conferir_margens(eq: str, render: dict) -> list[str]:
    """As faixas VAZIAS acima e abaixo do desenho.

    O motor traz do nuwell as margens padrão do Plotly — 100px em cima para o
    título e 80px embaixo para a legenda —, e neste editor o título é a própria
    equação (que sai como legenda da figura) e muitas figuras não têm legenda.
    O adaptador (`vendor/nuwell-plot/adaptador/entrada.mjs`) devolve as duas ao
    desenho; aqui se mede que a devolução aconteceu e que nada ficou cortado.
    """
    problemas: list[str] = []
    geo = render.get('geo')
    if not geo or geo.get('topo') is None:
        return problemas     # 3D: o Plotly não expõe a área de desenho em px
    onde = f'{eq!r} [{render["id"]}]'
    if geo['topo'] > TOPO_MAXIMO:
        problemas.append(f'{onde}: o desenho começa a {geo["topo"]}px do topo do quadro '
                         f'(máximo {TOPO_MAXIMO}) — é a faixa vazia do título')
    if geo['rotuloTopo'] is not None and geo['rotuloTopo'] < 0:
        problemas.append(f'{onde}: o rótulo do tick mais alto sai {abs(geo["rotuloTopo"])}px '
                         'acima do quadro (o topo ficou curto)')
    if geo['area'] and geo['svg']['h']:
        fracao = geo['area']['h'] / geo['svg']['h']
        if fracao < AREA_MINIMA:
            problemas.append(f'{onde}: o desenho ocupa {fracao * 100:.0f}% da altura do quadro '
                             f'(mínimo {AREA_MINIMA * 100:.0f}%)')
    for folga in geo['legendas']:
        if folga < -1:
            problemas.append(f'{onde}: a legenda sai {abs(folga)}px abaixo do quadro')
    return problemas


# ---------------------------------------------------------------------------
# Frente 2: a folha
# ---------------------------------------------------------------------------
# Documento injetado pelo MESMO caminho que o editor usa para reabrir um projeto
# (`localStorage['artbook-doc-v2']`, lido por `state.carregar`). Assim a prova da
# folha não depende de nenhum painel: ela começa de um documento já pronto.
#
#   eq-fig    equação COM figura (o gráfico tem de tomar o lugar dela)
#   eq-comum  equação SEM figura (tem de sair como sempre saiu)
#   par-mat   parágrafo com `$$...$$` (regra: só o BLOCO Equação tem figura)
DOC_DA_FOLHA = {
    'blocks': [
        {
            'id': 'eq-fig', 'tipo': 'equacao', 'coluna': 'texto',
            'dados': {'latex': 'y = x^2', 'numerada': 'nao', 'etiqueta': '',
                      'figura': {'tipo': 'explicit_2d', 'altura': 60}},
        },
        {
            'id': 'eq-comum', 'tipo': 'equacao', 'coluna': 'texto',
            'dados': {'latex': 'r = 2\\cos\\theta', 'numerada': 'nao', 'etiqueta': ''},
        },
        {
            'id': 'par-mat', 'tipo': 'paragrafo', 'coluna': 'texto',
            'dados': {'texto': 'A equação no meio do texto: $$z = x^2 - y^2$$ e segue.'},
        },
        # Figura convencional (PNG): existe para provar que a figura da equação
        # entra na MESMA contagem e na MESMA convenção de legenda que ela.
        {
            'id': 'fig-png', 'tipo': 'figura', 'coluna': 'texto',
            'dados': {'imagem': 'testes/_prancha_fig.png',
                      'legenda': 'Uma figura convencional, vinda de um PNG.',
                      'credito': 'Autoria Própria', 'etiqueta': 'fig:png'},
        },
        # Figura ALTA (900×1200), no fim de propósito: é ela que ocupa quase uma
        # página inteira. Sem as dimensões do arquivo ela mediria 46px e desenharia
        # ~500px, empurrando o conteúdo para fora da coluna — é o defeito que a
        # conferência das medidas (e do fim da coluna) tem de pegar.
        {
            'id': 'fig-alta', 'tipo': 'figura', 'coluna': 'texto',
            'dados': {'imagem': 'testes/_alta.png',
                      'legenda': 'Uma figura alta, que sozinha quase enche a coluna.',
                      'credito': 'Autoria Própria', 'etiqueta': ''},
        },
    ],
    'literal': False,
    'nocite': False,
}

MEDIR_FOLHA = """() => {
    const figura = document.querySelector('#paginas figure.equacao-figura');
    const quadro = figura?.querySelector('.equacao-plot');
    const legenda = figura?.querySelector('figcaption.legenda');
    const texto = legenda?.querySelector('.texto');
    const formula = legenda?.querySelector('.mat-exibicao');
    const comum = document.querySelector('#paginas .mat-bloco[data-id="eq-comum"]');
    const noParagrafo = document.querySelector('#paginas [data-id="par-mat"] figure.equacao-figura');
    const paragEquacao = document.querySelector('#paginas [data-id="par-mat"] [data-tex]');
    const png = document.querySelector('#paginas figure.figura');
    const pngTexto = png?.querySelector('figcaption .texto');
    const pngRotulo = png?.querySelector('figcaption .rotulo');
    return {
        temFigura: !!figura,
        temSvg: !!figura?.querySelector('.plot-vivo .main-svg'),
        tracos: figura?.querySelectorAll('.plot-vivo path').length ?? 0,
        temEquacaoNaLegenda: !!legenda?.querySelector('[data-tex]'),
        texDaLegenda: legenda?.querySelector('[data-tex]')?.dataset.tex ?? null,
        campoDaLegenda: legenda?.querySelector('[data-tex]')?.dataset.campo ?? null,
        // A legenda na convenção do .cls: rótulo + travessão + crédito.
        rotulo: legenda?.querySelector('.rotulo')?.textContent ?? null,
        temTravessao: !!legenda?.querySelector('.travessao'),
        credito: legenda?.querySelector('.credito')?.textContent ?? null,
        creditoEditavel: legenda?.querySelector('.credito')?.getAttribute('contenteditable') === 'true',
        textoEditavel: texto?.getAttribute('contenteditable') === 'true',
        rotuloDaFiguraPng: pngRotulo?.textContent ?? null,
        // A equação NÃO pode continuar no fluxo como bloco (ela virou legenda).
        equacaoNoFluxo: !!document.querySelector('#paginas .mat-bloco[data-id="eq-fig"]'),
        alturaQuadro: quadro ? parseFloat(getComputedStyle(quadro).height) : 0,
        // 60mm em px, a 96dpi (o mesmo número que o CSS resolve).
        alturaEsperada: 60 * 96 / 25.4,
        equacaoComumIntacta: !!comum,
        figuraNoParagrafo: !!noParagrafo,
        equacaoDoParagrafo: !!paragEquacao,
        quadros: document.querySelectorAll('#paginas [data-plot-id]').length,
        paginas: window.__artbook?.paginas?.length ?? 0,
        // Alinhamento: a fórmula começa no MESMO recuo do texto de legenda da
        // figura convencional (o `\\captionlegendindent` de 0,5cm).
        formulaEsq: formula ? +formula.getBoundingClientRect().left.toFixed(1) : null,
        textoEsq: texto ? +texto.getBoundingClientRect().left.toFixed(1) : null,
        pngTextoEsq: pngTexto ? +pngTexto.getBoundingClientRect().left.toFixed(1) : null,
        numeros: [...(window.__artbook?.numeros ?? [])],
        // A medida do paginador contra o desenho, página por página.
        paginasMedidas: (window.__artbook?.paginas ?? []).map((p, i) => {
            const papel = document.querySelectorAll('#paginas .papel')[i];
            const mancha = papel?.querySelector('.mancha')?.getBoundingClientRect();
            const itensPagina = p.texto?.itens ?? [];
            const desenhados = [...(papel?.querySelectorAll('.coluna-texto .fluxo > *') ?? [])];
            let fundo = 0;
            for (const el of papel?.querySelectorAll('.coluna .fluxo > *, .coluna .rodape') ?? []) {
                fundo = Math.max(fundo, el.getBoundingClientRect().bottom);
            }
            return {
                n: i + 1,
                itens: itensPagina.map((it, j) => ({
                    nome: it.f.nome || it.f.tipo,
                    altura: Math.round(it.f.altura),
                    desenhada: desenhados[j]?.offsetHeight ?? -1,
                })),
                fundoConteudo: Math.round(fundo),
                fundoMancha: mancha ? Math.round(mancha.bottom) : 0,
            };
        }),
    };
}"""


# A altura que o paginador MEDIU para cada bloco tem de bater com a que a folha
# DESENHA (`offsetHeight` é px de layout, sem o `transform` do zoom). É esta
# igualdade que garante que a figura não é medida antes de a imagem carregar —
# e, portanto, que nada fica cortado no pé da página.
ESPERAR_MEDIDAS = """() => {
    const paginas = window.__artbook?.paginas ?? [];
    const papeis = [...document.querySelectorAll('#paginas .papel')];
    if (!paginas.length || paginas.length !== papeis.length) return false;
    return paginas.every((p, i) => {
        const itens = p.texto?.itens ?? [];
        const desenhados = [...papeis[i].querySelectorAll('.coluna-texto .fluxo > *')];
        if (itens.length !== desenhados.length) return false;
        return itens.every((it, j) => Math.abs(it.f.altura - desenhados[j].offsetHeight) <= 2);
    });
}"""


def conferir_medidas(medidas: dict) -> list[str]:
    """A medida do paginador contra o desenho, e o conteúdo dentro da página.

    Duas invariantes que o retrato não enxerga (ele compara telas, e as duas
    telas podem estar erradas do mesmo jeito):

    1. o paginador mede cada bloco num `#medidor` ANTES de a imagem carregar —
       sem as dimensões do arquivo, a Figura mede 46px e desenha 613px;
    2. o que não cabe vai para a página seguinte. Somando as alturas medidas, o
       conteúdo de cada página tem de caber na coluna.
    """
    problemas: list[str] = []
    for pagina in medidas.get('paginasMedidas') or []:
        for item in pagina['itens']:
            if abs(item['altura'] - item['desenhada']) > 2:
                problemas.append(
                    f'página {pagina["n"]}: o paginador mediu {item["altura"]}px para '
                    f'{item["nome"]!r} e a folha desenha {item["desenhada"]}px '
                    '(a figura com imagem é medida antes de a imagem carregar)')
        if pagina['fundoConteudo'] > pagina['fundoMancha'] + 1:
            problemas.append(
                f'página {pagina["n"]}: o conteúdo passa {pagina["fundoConteudo"] - pagina["fundoMancha"]}px '
                'do fim da coluna — a última figura sai cortada (ela tinha de ir para '
                'a página seguinte)')
    return problemas


def conferir_folha(porta: int) -> list[str]:
    """A folha desenhada a partir de um documento que JÁ tem figura."""
    import json
    import os

    from playwright.sync_api import sync_playwright

    chrome = os.environ.get('CHROME', CHROME_PADRAO)
    problemas: list[str] = []

    with sync_playwright() as p:
        navegador = p.chromium.launch(executable_path=chrome, args=FLAGS)
        pg = navegador.new_page(viewport={'width': 1500, 'height': 1200})
        eventos: list[str] = []
        pg.on('pageerror', lambda e: eventos.append(f'pageerror: {e}'))
        pg.on('console', lambda m: eventos.append(f'console.{m.type}: {m.text}')
              if m.type == 'error' else None)

        pg.goto(f'http://127.0.0.1:{porta}/', wait_until='networkidle')
        pg.evaluate('localStorage.clear()')
        pg.evaluate('(doc) => localStorage.setItem("artbook-doc-v2", JSON.stringify(doc))',
                    DOC_DA_FOLHA)
        pg.reload(wait_until='networkidle')
        pg.wait_for_function('() => !!window.__artbook', timeout=20000)
        # O motor (6 MB) carrega sob demanda e o Plotly desenha depois: espera o
        # SVG aparecer em vez de dormir um tempo fixo.
        try:
            pg.wait_for_selector('#paginas figure.equacao-figura .plot-vivo .main-svg',
                                 timeout=60000)
        except Exception as erro:
            problemas.append(f'o gráfico não apareceu na folha: {erro}')
        # A FIGURA COM IMAGEM depende de a imagem carregar para o paginador saber
        # a altura dela: espera a medida bater com o desenho antes de julgar
        # (documento injetado não traz as dimensões — quem as aprende é a folha).
        try:
            pg.wait_for_function(ESPERAR_MEDIDAS, timeout=20000)
        except Exception:
            problemas.append('a altura medida da figura não convergiu para a desenhada: '
                             'o paginador mede o `<img>` antes de ele carregar')
        medidas = pg.evaluate(MEDIR_FOLHA)
        navegador.close()

    if not medidas['temFigura']:
        problemas.append('o bloco com figura não virou `figure.equacao-figura`')
        return problemas
    if not medidas['temSvg']:
        problemas.append('o quadro não tem Plotly desenhado (.main-svg ausente)')
    if medidas['tracos'] == 0:
        problemas.append('o gráfico desenhado não tem nenhum traço')
    if not medidas['temEquacaoNaLegenda']:
        problemas.append('a equação original não está na legenda da figura')
    elif medidas['texDaLegenda'] != 'y = x^2':
        problemas.append(f'a legenda mostra {medidas["texDaLegenda"]!r}, esperado "y = x^2"')
    if medidas['campoDaLegenda'] != 'latex':
        problemas.append(f'a legenda devia ter data-campo="latex", tem '
                         f'{medidas["campoDaLegenda"]!r} (clicar nela abre o editor)')
    # --- a legenda na convenção do .cls, igual à de uma figura comum ---------
    if medidas['rotulo'] != 'Figura 1':
        problemas.append(f'a legenda devia começar com "Figura 1", começa '
                         f'{medidas["rotulo"]!r}')
    if not medidas['temTravessao']:
        problemas.append('falta o travessão entre o rótulo e o crédito')
    if medidas['credito'] != 'Autoria Própria':
        problemas.append(f'o crédito devia ser "Autoria Própria", é {medidas["credito"]!r}')
    if not medidas['creditoEditavel']:
        problemas.append('o crédito devia ser editável na folha, como no bloco Figura')
    if medidas['textoEditavel']:
        problemas.append('o texto da legenda é a EQUAÇÃO: não pode ser editável '
                         '(quem edita é o painel do MathLive)')
    # A figura da equação entra na MESMA contagem das figuras comuns.
    if medidas['rotuloDaFiguraPng'] != 'Figura 2':
        problemas.append(f'a figura PNG devia ser a "Figura 2" (a da equação é a 1), '
                         f'veio {medidas["rotuloDaFiguraPng"]!r}')
    # --- alinhamento: a fórmula no recuo da legenda --------------------------
    if medidas['textoEsq'] is None or medidas['formulaEsq'] is None:
        problemas.append('não achei o texto/formula da legenda para medir o alinhamento')
    else:
        if abs(medidas['formulaEsq'] - medidas['textoEsq']) > 1:
            problemas.append(f'a fórmula começa em x={medidas["formulaEsq"]} e o texto da '
                             f'legenda em x={medidas["textoEsq"]}: ela tem de começar no '
                             f'MESMO recuo (nada de centralizar dentro do recuo)')
        if abs(medidas['textoEsq'] - medidas['pngTextoEsq']) > 1:
            problemas.append(f'o recuo da legenda da equação (x={medidas["textoEsq"]}) difere '
                             f'do da legenda da figura comum (x={medidas["pngTextoEsq"]})')
    if medidas['equacaoNoFluxo']:
        problemas.append('a equação continuou no fluxo: ela devia ter virado legenda')
    if abs(medidas['alturaQuadro'] - medidas['alturaEsperada']) > 1:
        problemas.append(f'o quadro mede {medidas["alturaQuadro"]:.1f}px e a altura fixa de '
                         f'60mm vale {medidas["alturaEsperada"]:.1f}px — a altura tem de ser '
                         f'determinística, senão a paginação erra')
    if not medidas['equacaoComumIntacta']:
        problemas.append('a equação SEM figura deixou de ser desenhada como antes')
    if medidas['figuraNoParagrafo']:
        problemas.append('um `$$...$$` de parágrafo ganhou figura: a regra é só o BLOCO Equação')
    if not medidas['equacaoDoParagrafo']:
        problemas.append('a equação do parágrafo sumiu da folha')
    if medidas['quadros'] != 1:
        problemas.append(f'há {medidas["quadros"]} quadros na folha, esperado 1')
    if medidas['paginas'] < 1:
        problemas.append('o documento não paginou')
    problemas.extend(conferir_medidas(medidas))

    for evento in eventos:
        problemas.append(f'evento inesperado: {evento}')

    if not problemas:
        print(f'check-figura.py: folha OK — gráfico no lugar da equação '
              f'({medidas["tracos"]} traços, quadro de {medidas["alturaQuadro"]:.0f}px), '
              f'legenda na convenção ({medidas["rotulo"]} -- {medidas["credito"]}, fórmula no '
              f'recuo do \\captionlegendindent), contagem de figuras compartilhada com a '
              f'figura PNG, `$$...$$` de parágrafo sem figura, e a medida do paginador '
              f'batendo com o desenho em todas as páginas.')
    return problemas


# ---------------------------------------------------------------------------
# Frente 3: o fluxo no editor (painel direito + painel flutuante)
# ---------------------------------------------------------------------------
# Documento inicial: um BLOCO Equação (que ganha a opção) e um parágrafo com
# `$$...$$` (que NÃO ganha — é equação no meio do texto).
DOC_DO_FLUXO = {
    'blocks': [
        {'id': 'eq1', 'tipo': 'equacao', 'coluna': 'texto',
         'dados': {'latex': 'y = x^2', 'numerada': 'nao', 'etiqueta': ''}},
        {'id': 'par1', 'tipo': 'paragrafo', 'coluna': 'texto',
         'dados': {'texto': 'No meio do texto vale $$\\int_0^1 x^2\\,dx$$ e segue.'}},
    ],
    'literal': False,
    'nocite': False,
}

MEDIDAS_DO_FLUXO = """() => {
    const caixa = document.querySelector('#inspetor [data-figura-caixa]');
    const quadro = document.querySelector('#paginas .equacao-plot');
    return {
        temCaixa: !!caixa,
        temBotaoGerar: !!document.querySelector('#inspetor [data-figura-act="aplicar"]'),
        rotuloDoBotao: document.querySelector('#inspetor [data-figura-act="aplicar"]')?.textContent?.trim() ?? '',
        temRemover: !!document.querySelector('#inspetor [data-figura-act="remover"]'),
        opcoes: [...document.querySelectorAll('#inspetor [data-figura-tipo] option')]
            .map((o) => o.textContent.trim()),
        temTipo: !!document.querySelector('#inspetor [data-figura-tipo]'),
        alturaDoQuadro: quadro ? parseFloat(getComputedStyle(quadro).height) : 0,
        temFigura: !!document.querySelector('#paginas .equacao-figura'),
        temSvg: !!document.querySelector('#paginas .equacao-figura .plot-vivo .main-svg'),
        equacaoNaLegenda: document.querySelector('#paginas .equacao-figura figcaption [data-tex]')
            ?.dataset.tex ?? null,
        equacaoNoFluxo: !!document.querySelector('#paginas .mat-bloco[data-id="eq1"]'),
        matDoParagrafo: !!document.querySelector('#paginas [data-id="par1"] [data-tex]'),
    };
}"""


def _mm_em_px(mm: float) -> float:
    return mm * 96 / 25.4


def clicar_na_folha(pg, seletor: str) -> None:
    """Clica num trecho da FOLHA sem esbarrar no guia de inserção.

    O `+` do `inserter-inline` aparece sobre o bloco sob o cursor e intercepta o
    clique do Playwright ("subtree intercepts pointer events"). O app escuta
    `pointerdown` (é ali que ele guarda o retângulo da equação clicada) e
    `click`; disparar os dois no alvo reproduz o gesto sem hit-test.
    """
    pg.dispatch_event(seletor, 'pointerdown', {'bubbles': True})
    pg.dispatch_event(seletor, 'click', {'bubbles': True})


def conferir_fluxo(porta: int) -> list[str]:
    """Gera, troca a altura, remove e recarrega — pelos DOIS painéis."""
    import os

    from playwright.sync_api import sync_playwright

    chrome = os.environ.get('CHROME', CHROME_PADRAO)
    problemas: list[str] = []

    with sync_playwright() as p:
        navegador = p.chromium.launch(executable_path=chrome, args=FLAGS)
        pg = navegador.new_page(viewport={'width': 1500, 'height': 1200})
        eventos: list[str] = []
        pg.on('pageerror', lambda e: eventos.append(f'pageerror: {e}'))
        pg.on('console', lambda m: eventos.append(f'console.{m.type}: {m.text}')
              if m.type == 'error' else None)

        pg.goto(f'http://127.0.0.1:{porta}/', wait_until='networkidle')
        pg.evaluate('localStorage.clear()')
        pg.evaluate('(doc) => localStorage.setItem("artbook-doc-v2", JSON.stringify(doc))',
                    DOC_DO_FLUXO)
        pg.reload(wait_until='networkidle')
        pg.wait_for_function('() => !!window.__artbook', timeout=20000)

        # --- 1. o painel direito oferece as figuras do BLOCO Equação --------
        pg.wait_for_selector('#inspetor [data-figura-act="aplicar"]', timeout=60000)
        inicio = pg.evaluate(MEDIDAS_DO_FLUXO)
        if not inicio['temCaixa']:
            problemas.append('o painel direito não mostrou a caixa da figura')
        if not inicio['temTipo']:
            problemas.append('o painel direito não mostrou o seletor de tipo')
        if 'Gráfico 2D' not in ' '.join(inicio['opcoes']):
            problemas.append(f'as opções não trazem o "Gráfico 2D": {inicio["opcoes"]}')
        if inicio['rotuloDoBotao'] != 'Gerar figura':
            problemas.append(f'o botão devia dizer "Gerar figura", diz {inicio["rotuloDoBotao"]!r}')
        if inicio['temRemover']:
            problemas.append('não pode haver "Remover figura" antes de gerar')
        if inicio['temFigura']:
            problemas.append('a folha já veio com figura, sem ninguém gerar')

        # --- 2. equação NO MEIO DO TEXTO não oferece figura -----------------
        clicar_na_folha(pg, '#paginas [data-id="par1"] [data-tex]')
        pg.wait_for_timeout(400)
        if not pg.evaluate("() => document.getElementById('mat-painel').hidden === false"):
            problemas.append('clicar na equação do parágrafo não abriu o painel flutuante')
        if not pg.evaluate("() => document.getElementById('mat-figura').hidden"):
            problemas.append('a caixa de figura apareceu para uma equação no meio do texto')
        pg.keyboard.press('Escape')
        pg.wait_for_timeout(300)

        # --- 3. o painel FLUTUANTE gera a figura ----------------------------
        clicar_na_folha(pg, '#paginas .mat-bloco[data-id="eq1"]')
        pg.wait_for_timeout(400)
        if pg.evaluate("() => document.getElementById('mat-figura').hidden"):
            problemas.append('a caixa de figura não apareceu no painel flutuante do BLOCO Equação')
        if not pg.evaluate(
                "() => !!document.querySelector('#mat-figura [data-figura-act=\"aplicar\"]')"):
            problemas.append('o painel flutuante não ofereceu "Gerar figura"')
        pg.click('#mat-figura [data-figura-act="aplicar"]')
        pg.wait_for_selector('#paginas .equacao-figura .plot-vivo .main-svg', timeout=60000)

        gerado = pg.evaluate(MEDIDAS_DO_FLUXO)
        if not gerado['temSvg']:
            problemas.append('a folha não desenhou o gráfico depois de gerar')
        if gerado['equacaoNaLegenda'] != 'y = x^2':
            problemas.append(f'a legenda não traz a equação: {gerado["equacaoNaLegenda"]!r}')
        if gerado['equacaoNoFluxo']:
            problemas.append('a equação continuou no fluxo depois de virar figura')
        if abs(gerado['alturaDoQuadro'] - _mm_em_px(60)) > 1:
            problemas.append(f'o quadro devia medir {_mm_em_px(60):.0f}px (60mm), '
                             f'mediu {gerado["alturaDoQuadro"]:.0f}px')
        # O painel direito tem de saber do que o flutuante fez.
        if gerado['rotuloDoBotao'] != 'Trocar figura' or not gerado['temRemover']:
            problemas.append(f'o painel direito não acompanhou: botão '
                             f'{gerado["rotuloDoBotao"]!r}, remover={gerado["temRemover"]}')

        # --- 4. a altura, pelo painel direito -------------------------------
        pg.select_option('#inspetor [data-figura-altura]', '80')
        try:
            pg.wait_for_function(
                "(mm) => { const q = document.querySelector('#paginas .equacao-plot');"
                " return !!q && Math.abs(parseFloat(getComputedStyle(q).height) - mm) <= 1; }",
                arg=_mm_em_px(80), timeout=20000)
        except Exception:
            problemas.append('mudar a altura no painel direito não mudou o quadro da folha')

        # --- 5. F5: a figura volta ------------------------------------------
        pg.reload(wait_until='networkidle')
        pg.wait_for_function('() => !!window.__artbook', timeout=20000)
        pg.wait_for_selector('#paginas .equacao-figura .plot-vivo .main-svg', timeout=60000)
        depois = pg.evaluate(MEDIDAS_DO_FLUXO)
        if depois['equacaoNaLegenda'] != 'y = x^2':
            problemas.append('depois do F5 a figura perdeu a equação da legenda')
        if abs(depois['alturaDoQuadro'] - _mm_em_px(80)) > 1:
            problemas.append(f'depois do F5 o quadro mede {depois["alturaDoQuadro"]:.0f}px, '
                             f'esperado {_mm_em_px(80):.0f}px')

        # --- 6. remover: a equação volta ao lugar dela ----------------------
        pg.wait_for_selector('#inspetor [data-figura-act="remover"]', timeout=20000)
        pg.click('#inspetor [data-figura-act="remover"]')
        try:
            pg.wait_for_function(
                "() => !document.querySelector('#paginas .equacao-figura')"
                " && !!document.querySelector('#paginas .mat-bloco[data-id=\"eq1\"]')",
                timeout=20000)
        except Exception:
            problemas.append('remover a figura não devolveu a equação para a folha')
        final = pg.evaluate(MEDIDAS_DO_FLUXO)
        if final['temFigura']:
            problemas.append('a figura continuou na folha depois de removida')
        if final['rotuloDoBotao'] != 'Gerar figura':
            problemas.append(f'depois de remover, o botão devia voltar a "Gerar figura", '
                             f'está {final["rotuloDoBotao"]!r}')

        navegador.close()

    for evento in eventos:
        problemas.append(f'evento inesperado: {evento}')

    if not problemas:
        print('check-figura.py: fluxo OK — painel direito e painel flutuante geram a figura, '
              'a altura vale, o F5 traz de volta e remover devolve a equação; '
              'equação no meio do texto não oferece figura.')
    return problemas


# ---------------------------------------------------------------------------
# Frente 4: as configurações da figura (importadas do nuwell)
# ---------------------------------------------------------------------------
# Uma integral definida, que é o caso que o usuário pegou: o padrão do nuwell
# para ela é SEM escala 1:1 (forçar 1:1 estoura o X para caber a altura e a
# curva vira um risco no centro).
DOC_DAS_OPCOES = {
    'blocks': [
        {'id': 'eq-int', 'tipo': 'equacao', 'coluna': 'texto',
         'dados': {'latex': '\\int_0^1 x^3 - 2x + 1\\,dx', 'numerada': 'nao', 'etiqueta': '',
                   'figura': {'tipo': 'definite_integral', 'altura': 60}}},
    ],
    'literal': False,
    'nocite': False,
}

# Lê o que o Plotly REALMENTE desenhou: `_fullLayout` é o layout resolvido.
MEDIR_OPCOES = """() => {
    const gd = document.querySelector('#paginas .equacao-plot .plot-vivo');
    const fl = gd && gd._fullLayout;
    const caixa = document.querySelector('#inspetor [data-figura-caixa]');
    const quadro = document.querySelector('#paginas .equacao-plot');
    const base = quadro?.getBoundingClientRect().top ?? 0;
    // O texto mais BAIXO do desenho: é ele que seria cortado se o rodapé
    // encolhesse demais. Tudo aqui está na mesma escala (a folha é um
    // `transform`), então as distâncias comparam direto.
    const textos = [...(gd?.querySelectorAll('.main-svg text') ?? [])]
        .map((el) => el.getBoundingClientRect().bottom - base);
    const legenda = gd?.querySelector('.legend')?.getBoundingClientRect();
    return {
        temPlot: !!fl,
        alturaQuadro: quadro ? quadro.getBoundingClientRect().height : 0,
        alturaDesenho: fl?._size?.h ?? null,
        margemBaixo: fl?.margin?.b ?? null,
        fundoDoTexto: textos.length ? +Math.max(...textos).toFixed(1) : null,
        baseDaLegenda: legenda ? +(legenda.bottom - base).toFixed(1) : null,
        scaleanchor: fl?.xaxis?.scaleanchor ?? null,
        aspectoY: fl?.yaxis?.scaleanchor ?? null,
        rangeX: fl?.xaxis?.range ? [+fl.xaxis.range[0].toFixed(3), +fl.xaxis.range[1].toFixed(3)] : null,
        temLegenda: !!gd?.querySelector('.legend'),
        temGrade: !!gd?.querySelector('.ygrid'),
        // O bloco de configurações do painel, com os campos do tipo.
        temConfig: !!caixa?.querySelector('.figura-config'),
        campos: [...(caixa?.querySelectorAll('[data-figura-opcao]') ?? [])]
            .map((el) => el.dataset.figuraOpcao),
        marcados: [...(caixa?.querySelectorAll('input[type=checkbox][data-figura-opcao]') ?? [])]
            .filter((el) => el.checked).map((el) => el.dataset.figuraOpcao),
    };
}"""


def conferir_opcoes(porta: int) -> list[str]:
    """As configurações da figura: padrão certo, efeito no desenho e persistência."""
    import os

    from playwright.sync_api import sync_playwright

    chrome = os.environ.get('CHROME', CHROME_PADRAO)
    problemas: list[str] = []

    def esperar(pg, expressao: str, onde: str) -> None:
        """Espera o satélite redesenhar (ele desenha em rAF, e é assíncrono)."""
        try:
            pg.wait_for_function(expressao, timeout=20000)
        except Exception:
            problemas.append(f'{onde}: o desenho não chegou ao estado esperado')

    with sync_playwright() as p:
        navegador = p.chromium.launch(executable_path=chrome, args=FLAGS)
        pg = navegador.new_page(viewport={'width': 1500, 'height': 1200})
        eventos: list[str] = []
        pg.on('pageerror', lambda e: eventos.append(f'pageerror: {e}'))
        pg.on('console', lambda m: eventos.append(f'console.{m.type}: {m.text}')
              if m.type == 'error' else None)

        pg.goto(f'http://127.0.0.1:{porta}/', wait_until='networkidle')
        pg.evaluate('localStorage.clear()')
        pg.evaluate('(doc) => localStorage.setItem("artbook-doc-v2", JSON.stringify(doc))',
                    DOC_DAS_OPCOES)
        pg.reload(wait_until='networkidle')
        pg.wait_for_selector('#paginas .equacao-figura .plot-vivo .main-svg', timeout=60000)
        pg.wait_for_timeout(400)

        # --- 1. o padrão do nuwell: integral SEM 1:1 -------------------------
        inicial = pg.evaluate(MEDIR_OPCOES)
        if not inicial['temPlot']:
            problemas.append('não achei o layout do Plotly para medir (._fullLayout)')
            return problemas
        if inicial['scaleanchor'] == 'y':
            problemas.append(
                'a integral nasceu com escala 1:1 FORÇADA (xaxis.scaleanchor="y"): é o '
                'defeito relatado — o padrão do nuwell para integral é desligado')
        if not inicial['temLegenda']:
            problemas.append('a legenda devia estar desenhada por padrão')
        if not inicial['temGrade']:
            problemas.append('a grade devia estar desenhada por padrão')
        if inicial['baseDaLegenda'] and inicial['baseDaLegenda'] > inicial['alturaQuadro'] - 1:
            problemas.append('com legenda, ela passou do quadro')

        # --- 2. o painel oferece os campos do TIPO ---------------------------
        if not inicial['temConfig']:
            problemas.append('o painel não mostrou o bloco "Configurações da figura"')
            return problemas
        esperados = {'showGrid', 'showAxisLabels', 'showLegend', 'enforce1to1',
                     'windowXMin', 'windowXMax', 'windowYMin', 'windowYMax'}
        faltando = esperados - set(inicial['campos'])
        if faltando:
            problemas.append(f'faltaram campos de configuração na integral: {sorted(faltando)}')
        if 'palette' in inicial['campos']:
            problemas.append('a integral não tem escala de cores — palette não devia aparecer')
        if 'enforce1to1' in inicial['marcados']:
            problemas.append('a caixinha do 1:1 devia estar DESMARCADA na integral')

        pg.click('#inspetor .figura-config > summary')
        pg.wait_for_timeout(200)

        # --- 3. desligar a legenda muda o desenho ---------------------------
        pg.click('#inspetor [data-figura-opcao="showLegend"]')
        # A espera é pelo DESENHO novo, e não só pela ausência da legenda: entre
        # o redesenho da folha e a passagem do satélite não existe `.plot-vivo`
        # nenhum, e "não tem legenda" já é verdade — a medida sairia vazia.
        esperar(pg, "() => { const gd = document.querySelector('#paginas .plot-vivo');"
                   " return !!gd && !gd.querySelector('.legend') && !!gd._fullLayout?._size; }",
                'desligar a legenda')
        guardado = pg.evaluate('() => JSON.parse(localStorage.getItem("artbook-doc-v2"))'
                               '.blocks[0].dados.figura')
        if guardado.get('opcoes') != {'showLegend': False}:
            problemas.append(f'o documento devia guardar só o delta, guardou '
                             f'{guardado.get("opcoes")}')

        # --- 3b. o rodapé da legenda volta para o desenho --------------------
        # Sem legenda, o rodapé de 80px do Plotly fica VAZIO e o desenho não
        # cresce: era a faixa em branco que empurrava a legenda da figura para
        # longe do gráfico.
        semLegenda = pg.evaluate(MEDIR_OPCOES)
        if semLegenda['margemBaixo'] != 4:
            problemas.append(f'sem legenda o rodapé devia ser 4 (automargin + a folga do '
                             f'descender), é {semLegenda["margemBaixo"]}')
        if semLegenda['alturaDesenho'] <= inicial['alturaDesenho'] * 1.3:
            problemas.append(
                f'o desenho não cresceu no lugar da legenda: {inicial["alturaDesenho"]}px '
                f'antes, {semLegenda["alturaDesenho"]}px depois')
        # E o que sobrou de rodapé tem de caber: nada de cortar os rótulos.
        if semLegenda['fundoDoTexto'] is None:
            problemas.append('não achei texto no desenho para medir o recorte')
        elif semLegenda['fundoDoTexto'] > semLegenda['alturaQuadro'] - 2:
            problemas.append(
                f'o texto mais baixo ({semLegenda["fundoDoTexto"]:.1f}px) passou do quadro '
                f'({semLegenda["alturaQuadro"]:.1f}px): o rodapé encolheu demais')
        # O quadro em si NÃO muda de altura: é ele que a paginação mede.
        if abs(semLegenda['alturaQuadro'] - inicial['alturaQuadro']) > 1:
            problemas.append('a altura do quadro mudou ao desligar a legenda: a paginação '
                             'tem de continuar previsível')

        # --- 4. ligar o 1:1 muda o layout do Plotly --------------------------
        pg.click('#inspetor [data-figura-opcao="enforce1to1"]')
        esperar(pg,
                "() => document.querySelector('#paginas .plot-vivo')"
                "?._fullLayout?.xaxis?.scaleanchor === 'y'",
                'ligar o 1:1')
        ligado = pg.evaluate(MEDIR_OPCOES)
        if ligado['scaleanchor'] != 'y':
            problemas.append('com o 1:1 ligado o eixo tinha de ter scaleanchor="y"')
        if not ligado['temGrade']:
            problemas.append('desligar a legenda não podia desligar a grade')

        # Voltar ao padrão do tipo tem de SAIR do documento (o delta guarda só o
        # que difere do padrão).
        pg.click('#inspetor [data-figura-opcao="enforce1to1"]')
        esperar(pg,
                "() => document.querySelector('#paginas .plot-vivo')"
                "?._fullLayout?.xaxis?.scaleanchor !== 'y'",
                'desligar o 1:1 de volta')
        delta = pg.evaluate('() => JSON.parse(localStorage.getItem("artbook-doc-v2"))'
                            '.blocks[0].dados.figura.opcoes')
        if 'enforce1to1' in (delta or {}):
            problemas.append(f'voltar ao padrão devia tirar a chave do documento: {delta}')

        # --- 5. a janela chega ao motor --------------------------------------
        # (Depois de desligar o 1:1 de propósito: com `scaleanchor`, o Plotly
        # EXPANDE o range para satisfazer a proporção, e a medida do teste
        # passaria a medir o Plotly, não a nossa janela.)
        # O PAR completo: o motor manda `null` no lado vazio, e o Plotly volta ao
        # automático quando um dos lados é nulo — preencher só um lado não muda
        # nada. (É o mesmo que o schema do nuwell documenta para o domínio.)
        for campo, valor in (('windowXMin', '-2'), ('windowXMax', '3')):
            pg.fill(f'#inspetor [data-figura-opcao="{campo}"]', valor)
            pg.eval_on_selector(f'#inspetor [data-figura-opcao="{campo}"]',
                                "el => el.dispatchEvent(new Event('change', { bubbles: true }))")
        esperar(pg,
                "() => { const f = document.querySelector('#paginas .plot-vivo')?._fullLayout;"
                " return !!f?.xaxis?.range && Math.abs(f.xaxis.range[0] + 2) < 0.01"
                " && Math.abs(f.xaxis.range[1] - 3) < 0.01; }",
                'janela x = [-2, 3]')
        comJanela = pg.evaluate(MEDIR_OPCOES)
        if not comJanela['rangeX'] or abs(comJanela['rangeX'][0] + 2) > 0.01 \
                or abs(comJanela['rangeX'][1] - 3) > 0.01:
            problemas.append(f'a janela não foi aplicada: rangeX={comJanela["rangeX"]}')
        if comJanela['temLegenda']:
            problemas.append('a legenda voltou sozinha depois de mexer na janela')

        # --- 6. F5: as configurações voltam -------------------------------
        pg.reload(wait_until='networkidle')
        pg.wait_for_selector('#paginas .equacao-figura .plot-vivo .main-svg', timeout=60000)
        pg.wait_for_timeout(400)
        depois = pg.evaluate(MEDIR_OPCOES)
        if depois['scaleanchor'] == 'y':
            problemas.append('depois do F5 o 1:1 voltou — mas ele tinha sido desligado '
                             '(é o padrão da integral), então não devia estar no documento')
        if depois['temLegenda']:
            problemas.append('depois do F5 a legenda voltou (o delta se perdeu)')
        if not depois['rangeX'] or abs(depois['rangeX'][0] + 2) > 0.01 \
                or abs(depois['rangeX'][1] - 3) > 0.01:
            problemas.append(f'depois do F5 a janela se perdeu: {depois["rangeX"]}')

        navegador.close()

    for evento in eventos:
        problemas.append(f'evento inesperado: {evento}')

    if not problemas:
        print('check-figura.py: opções OK — a integral nasce SEM 1:1, o painel oferece os '
              'campos do tipo, ligar o 1:1 vira scaleanchor, desligar a legenda tira a '
              'legenda E devolve o rodapé ao desenho (sem cortar rótulo), a janela x '
              'chega ao Plotly e o F5 traz tudo; o documento guarda só o delta.')
    return problemas


# ---------------------------------------------------------------------------
# Frente 5: a figura da equação no .tex (o PNG gerado na exportação)
# ---------------------------------------------------------------------------
# Documento com UMA equação que tem figura. Sem PNG gerado, o `.tex` sairia com
# a equação; com ele, o bloco vira figura (o gráfico no lugar, a equação na
# legenda) — é o que faz o PDF ficar igual à folha.
DOC_DO_PNG = {
    'blocks': [
        {'id': 'eq-png', 'tipo': 'equacao', 'coluna': 'texto',
         'dados': {'latex': "y' = -y", 'numerada': 'nao', 'etiqueta': 'fig:png',
                   'credito': 'Autoria Própria',
                   'figura': {'tipo': 'ode_1st', 'altura': 60}}},
    ],
    'literal': False,
    'nocite': False,
}

# A largura da coluna de texto em mm (a mesma do CSS) e a resolução pedida.
COLUNA_MM, DPI = 90.44, 300


def medidas_do_png(dados: bytes) -> tuple[int, int] | None:
    """(largura, altura) do IHDR, ou None se não for PNG."""
    if not dados.startswith(b'\x89PNG\r\n\x1a\n'):
        return None
    return struct.unpack('>II', dados[16:24])


def clicar_no_menu(pg, seletor: str) -> None:
    """Os botões `.tex`, `.bib` e o pacote moram num dropdown: abre e clica."""
    menu = pg.eval_on_selector(seletor, "el => el.closest('[role=\"menu\"]')?.id || ''")
    gatilho = {'menu-exportar': 'abrir-menu-exportar',
               'menu-exibicao': 'abrir-menu-exibicao',
               'menu-documento': 'abrir-menu-documento',
               'menu-colaboracao': 'abrir-menu-colaboracao'}.get(menu)
    if not gatilho:
        raise SystemExit(f'check-figura.py: {seletor} não está em um menu conhecido')
    pg.click(f'#{gatilho}')
    pg.click(seletor)


def conferir_png(porta: int) -> list[str]:
    """A exportação gera o PNG da figura da equação e o `.tex` o cita."""
    import json

    from playwright.sync_api import sync_playwright

    chrome = __import__('os').environ.get('CHROME', CHROME_PADRAO)
    problemas: list[str] = []
    pasta_imagens = WEB / 'imagens'
    antes = set(pasta_imagens.glob('*')) if pasta_imagens.is_dir() else set()

    with sync_playwright() as p:
        navegador = p.chromium.launch(executable_path=chrome, args=FLAGS)
        pg = navegador.new_page(viewport={'width': 1500, 'height': 1200}, accept_downloads=True)
        eventos: list[str] = []
        pg.on('pageerror', lambda e: eventos.append(f'pageerror: {e}'))
        pg.on('console', lambda m: eventos.append(f'console.{m.type}: {m.text}')
              if m.type == 'error' else None)

        pg.goto(f'http://127.0.0.1:{porta}/', wait_until='networkidle')
        pg.evaluate('localStorage.clear()')
        pg.evaluate('(doc) => localStorage.setItem("artbook-doc-v2", JSON.stringify(doc))',
                    DOC_DO_PNG)
        pg.reload(wait_until='networkidle')
        pg.wait_for_selector('#paginas .equacao-plot .plot-vivo .main-svg', timeout=60000)
        pg.wait_for_timeout(400)

        def exportar(rotulo: str) -> str | None:
            """Clica no botão .tex e devolve o texto baixado."""
            try:
                with pg.expect_download(timeout=90000) as info:
                    clicar_no_menu(pg, '#tex')
                caminho = info.value.path()
                return Path(caminho).read_text(encoding='utf-8') if caminho else None
            except Exception as erro:
                problemas.append(f'{rotulo}: o download do .tex não aconteceu ({erro})')
                return None

        def arquivos() -> set:
            return set(pasta_imagens.glob('*')) if pasta_imagens.is_dir() else set()

        def baixar(caminho_rel: str) -> bytes | None:
            """Baixa o PNG pelo MESMO servidor/sessão que recebeu o upload."""
            if not caminho_rel:
                return None
            resposta = pg.request.get(f'http://127.0.0.1:{porta}/{caminho_rel}')
            return resposta.body() if resposta.status == 200 else None

        tex = exportar('primeira exportação')
        depois_da_primeira = arquivos()
        tex2 = exportar('segunda exportação')
        depois_da_segunda = arquivos()

        # --- ZOOM na folha, e exporta de novo --------------------------------
        # O que o autor viu: deu zoom no gráfico e o PNG saiu sem ele. A captura
        # é do quadro vivo, então o ESTADO da vista (zoom/câmera) tem de entrar
        # na assinatura — senão a segunda exportação reaproveita o PNG antigo.
        caixa = pg.locator('#paginas .equacao-plot .plot-vivo').first.bounding_box()
        if caixa:
            pg.mouse.move(caixa['x'] + caixa['width'] * 0.3, caixa['y'] + caixa['height'] * 0.3)
            pg.mouse.down()
            pg.mouse.move(caixa['x'] + caixa['width'] * 0.75, caixa['y'] + caixa['height'] * 0.75, steps=12)
            pg.mouse.up()
            pg.wait_for_timeout(700)
        mais_zoom = pg.evaluate('''() => {
            const gd = document.querySelector('#paginas .equacao-plot .plot-vivo');
            return gd?._fullLayout ? gd._fullLayout.xaxis.range.slice() : null;
        }''')
        tex3 = exportar('exportação com zoom')
        depois_do_zoom = arquivos()

        def caminho_no_tex(texto: str | None) -> str | None:
            achado = re.search(r'\\includegraphics\[width=\\linewidth\]\{(imagens/[A-Za-z0-9._-]+)\}',
                               texto or '')
            return achado.group(1) if achado else None

        caminho = caminho_no_tex(tex)
        caminho3 = caminho_no_tex(tex3)
        png_sem_zoom = baixar(caminho)
        png_com_zoom = baixar(caminho3)
        navegador.close()

    if tex is None:
        for evento in eventos:
            problemas.append(f'evento inesperado: {evento}')
        return problemas

    # --- o .tex cita o PNG, como FIGURA -------------------------------------
    if '\\begin{sidefigure}' not in tex:
        problemas.append('o .tex não trouxe a figura da equação (sem sidefigure)')
    if '$\\displaystyle ' not in tex:
        problemas.append('a equação não foi para a legenda da figura')
    if '\\begin{equation}' in tex or '\\[ ' in tex:
        problemas.append('a equação continuou saindo solta no .tex, além da figura')

    if not caminho:
        problemas.append('o .tex não citou nenhuma imagem para a figura da equação')
        for evento in eventos:
            problemas.append(f'evento inesperado: {evento}')
        return problemas

    # --- o PNG existe, é PNG e está em 300 dpi ------------------------------
    lido = medidas_do_png(png_sem_zoom) if png_sem_zoom else None
    if lido is None:
        problemas.append(f'{caminho} não veio do servidor (ou não é PNG)')
    else:
        largura, altura = lido
        esperado = COLUNA_MM / 25.4 * DPI
        if abs(largura - esperado) > esperado * 0.05:
            problemas.append(f'o PNG saiu com {largura}px de largura: em {DPI} dpi a coluna de '
                             f'{COLUNA_MM}mm pede ~{esperado:.0f}px')
        proporcao = altura / largura
        if abs(proporcao - 60 / COLUNA_MM) > 0.05:
            problemas.append(f'a proporção do PNG ({proporcao:.3f}) não é a do quadro '
                             f'({60 / COLUNA_MM:.3f}): a altura da figura sairia diferente da folha')

    # --- exportar de novo SEM mexer no gráfico não regera -------------------
    if tex2 and tex2 != tex:
        problemas.append('a segunda exportação mudou o .tex: a imagem devia ser reaproveitada '
                         '(mesma assinatura, mesmo caminho)')
    novas = depois_da_segunda - depois_da_primeira
    if novas:
        problemas.append('a segunda exportação gerou imagem nova ('
                         + ', '.join(sorted(a.name for a in novas)) + '): o caminho guardado '
                         'no documento devia ser reaproveitado')

    # --- depois do ZOOM, o PNG é outro (o zoom vai junto) -------------------
    if not caminho3:
        problemas.append('a exportação com zoom não citou imagem no .tex')
    else:
        if caminho3 == caminho:
            problemas.append('depois do zoom o .tex continuou apontando o MESMO PNG: o zoom não '
                             'entrou na assinatura e a captura saiu velha (o defeito relatado)')
        # A imagem pode já existir no servidor (mesmo conteúdo = mesmo nome,
        # derivado do hash): o que importa é o CAMINHO ter mudado e o PNG ser
        # outro.
        if png_com_zoom is None:
            problemas.append(f'{caminho3} (o PNG com zoom) não veio do servidor')
        elif png_sem_zoom is not None and png_com_zoom == png_sem_zoom:
            problemas.append('o PNG com zoom saiu idêntico ao de antes do zoom')
        elif mais_zoom is None:
            problemas.append('não consegui medir o zoom na folha (o arrasto não pegou)')

    # O PNG gerado é da prova, não do livro: some junto com o teste.
    for arquivo in set(pasta_imagens.glob('*')) - antes if pasta_imagens.is_dir() else []:
        arquivo.unlink(missing_ok=True)

    for evento in eventos:
        problemas.append(f'evento inesperado: {evento}')
    if not problemas:
        print(f'check-figura.py: figura no .tex OK — o PNG ({caminho}) entra como FIGURA, '
              f'a equação vira legenda e exportar de novo não regera.')
    return problemas


def main() -> int:
    ap = argparse.ArgumentParser(description='Prova as figuras Plotly no navegador.')
    ap.add_argument('--porta', type=int, default=8803)
    ap.add_argument('--conferir-motor', action='store_true',
                    help='classifica um corpus e desenha todos os tipos (sonda do motor)')
    ap.add_argument('--conferir-folha', action='store_true',
                    help='abre um documento já com figura e confere a folha: gráfico no '
                         'lugar da equação e a equação na legenda')
    ap.add_argument('--conferir-fluxo', action='store_true',
                    help='gera a figura pelo painel do editor e confere a folha')
    ap.add_argument('--conferir-opcoes', action='store_true',
                    help='as configurações da figura: padrão do tipo, efeito no desenho e persistência')
    ap.add_argument('--conferir-png', action='store_true',
                    help='exporta o .tex e confere que a figura da equação virou PNG e entrou nele')
    args = ap.parse_args()

    if not (args.conferir_motor or args.conferir_folha or args.conferir_fluxo
            or args.conferir_opcoes or args.conferir_png):
        ap.error('use --conferir-motor, --conferir-folha, --conferir-fluxo, '
                 '--conferir-opcoes e/ou --conferir-png')

    servidor = subir_servidor(args.porta)
    try:
        if args.conferir_motor:
            problemas = conferir_motor(args.porta)
            if problemas:
                print('MOTOR DE FIGURAS REPROVADO:')
                for p in problemas:
                    print(f'  - {p}')
                return 1
        if args.conferir_folha:
            problemas = conferir_folha(args.porta)
            if problemas:
                print('FOLHA COM FIGURA REPROVADA:')
                for p in problemas:
                    print(f'  - {p}')
                return 1
        if args.conferir_opcoes:
            problemas = conferir_opcoes(args.porta)
            if problemas:
                print('CONFIGURAÇÕES DA FIGURA REPROVADAS:')
                for p in problemas:
                    print(f'  - {p}')
                return 1

        if args.conferir_fluxo:
            problemas = conferir_fluxo(args.porta)
            if problemas:
                print('FLUXO DA FIGURA REPROVADO:')
                for p in problemas:
                    print(f'  - {p}')
                return 1

        if args.conferir_png:
            problemas = conferir_png(args.porta)
            if problemas:
                print('FIGURA DA EQUAÇÃO NO .TEX REPROVADA:')
                for p in problemas:
                    print(f'  - {p}')
                return 1
    finally:
        servidor.terminate()
    return 0


if __name__ == '__main__':
    sys.exit(main())
