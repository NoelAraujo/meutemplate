#!/usr/bin/env python3
"""filepath: web/testes/check-campo.py
Prova do CAMPO VETORIAL 2D no Chromium — irmão do `check-figura.py`, que cobre
as figuras do Plotly. É manual como ele (o `check.sh` não o chama): sobe o
`serve.py` sozinho e julga o que voltou, sem mock de DOM.

O que ele prova, em seis frentes:

    1. PAINEL     o tipo `vector_field_2d` mostra o esquema da VIEW do nuwell
                  ("Configurações do Campo Vetorial"), com os campos e os
                  controles certos — e não o recorte genérico por tipo;
    2. FOLHA      o desenho é o motor de CANVAS (duas camadas), com tinta nas
                  duas, legenda visível e a animação correndo;
    3. OPÇÕES     mexer no painel chega ao motor (useStreamlines, particleCount,
                  showGrid);
    4. ESPAÇO     a folha NÃO perde a barra de Espaço para o motor (o texto da
                  folha é `contenteditable`, e o `keydown` do motor só ignora
                  INPUT/SELECT/TEXTAREA);
    5. LATERAL    na coluna de notas (38,76mm) o desenho cabe: nenhum rótulo de
                  eixo fica fora do quadro — era o defeito do eixo X cortado;
    6. EXPORTAÇÃO `desenharFigura` + `imagemDoQuadro` tiram o PNG do campo (a
                  composição das camadas), e o caminho do Plotly não regride.

Uso:
    ./web/testes/check-campo.py
    CHROME=/usr/bin/chromium ./web/testes/check-campo.py --porta 8801

Requer: chromium (ou CHROME=...) e playwright (Python).
"""
from __future__ import annotations

import argparse
import os
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

WEB = Path(__file__).resolve().parent.parent
CHROME_PADRAO = '/usr/bin/chromium-browser'
FLAGS = ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-gl=swiftshader']

LATEX = '\\vec{F}(x,y) = (y, -x)'

# O que o painel TEM de oferecer para o campo vetorial, nesta ordem. É a
# `getVectorFieldSchema('inline')` do nuwell: o esquema da view mais os quatro
# `domain*` do esquema por tipo.
CAMPOS_ESPERADOS = [
    ('showFieldLines', 'checkbox'), ('fieldDensity', 'range'),
    ('useStreamlines', 'checkbox'), ('showGrid', 'checkbox'),
    ('palette', 'select-one'), ('particleCount', 'range'),
    ('particleSpeed', 'range'), ('trailLength', 'range'), ('domain', 'range'),
    ('showLegend', 'checkbox'), ('powerSaveMode', 'checkbox'),
    ('domainXMin', 'text'), ('domainXMax', 'text'),
    ('domainYMin', 'text'), ('domainYMax', 'text'),
]


def subir_servidor(porta: int) -> subprocess.Popen:
    proc = subprocess.Popen(
        [sys.executable, str(WEB / 'backend' / 'serve.py'), str(porta)],
        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    )
    for _ in range(40):
        try:
            urllib.request.urlopen(f'http://127.0.0.1:{porta}/', timeout=1).read(1)
            return proc
        except Exception:
            time.sleep(0.25)
    proc.terminate()
    raise SystemExit(f'check-campo.py: o servidor não subiu na porta {porta}')


def doc(coluna='texto', opcoes=None):
    figura = {'tipo': 'vector_field_2d', 'altura': 70}
    if opcoes:
        figura['opcoes'] = opcoes
    return {'blocks': [
        {'id': 'eq-vf', 'tipo': 'equacao', 'coluna': coluna,
         'dados': {'latex': LATEX, 'numerada': 'nao', 'etiqueta': '', 'figura': figura}},
    ], 'literal': False, 'nocite': False}


def doc_da_lateral():
    """Duas figuras na coluna de notas: o CAMPO (canvas) e uma ODE (Plotly).

    A ODE entra porque o defeito do eixo X cortado é do caminho do PLOTLY: as
    margens laterais fixas comiam o quadro estreito e o último rótulo do X era
    descartado. O campo vetorial não tem eixos do Plotly — ele desenha os seus no
    canvas —, então quem mede rótulo fora do quadro é a ODE.
    """
    documento = doc('nota')
    documento['blocks'].append({
        'id': 'eq-ode', 'tipo': 'equacao', 'coluna': 'nota',
        'dados': {'latex': '\\frac{dy}{dt} = y(1-y)', 'numerada': 'nao', 'etiqueta': '',
                  'figura': {'tipo': 'ode_1st', 'altura': 70}},
    })
    return documento


# --- leituras na página -----------------------------------------------------

MEDIR_CAMPO = """() => {
    const no = document.querySelector('#paginas .campo-vivo');
    const sup = no && no.querySelector('.campo-superficie');
    const cvs = no ? [...no.querySelectorAll('canvas.campo-camada')] : [];
    const leg = no && no.querySelector('.campo-legenda');
    const tinta = (c) => {
        if (!c || !c.width || !c.height) return 0;
        const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
        let n = 0;
        for (let i = 3; i < d.length; i += 4) if (d[i] > 8) n += 1;
        return n;
    };
    const e = no && no._campoVetorial ? no._campoVetorial.engine : null;
    return {
        temCampo: !!no,
        temMotor: !!e,
        rodando: !!(e && e.rafHandle != null),
        canvases: cvs.length,
        supW: sup ? sup.clientWidth : null,
        supH: sup ? sup.clientHeight : null,
        tintaFundo: tinta(cvs[0]),
        tintaParticulas: tinta(cvs[1]),
        legendaVisivel: !!(leg && !leg.hidden),
        opcoes: e ? {
            palette: e.palette, showGrid: e.showGrid, showFieldLines: e.showFieldLines,
            fieldDensity: e.fieldDensity, particleCount: e.particleCount,
            useStreamlines: e.useStreamlines, domain: e.domain,
            powerSaveMode: e.powerSaveMode, targetFps: e.targetFps,
        } : null,
    };
}"""

MEDIR_PAINEL = """() => {
    const caixa = document.querySelector('#inspetor [data-figura-caixa]');
    if (!caixa) return null;
    const det = caixa.querySelector('details.figura-config');
    if (det) det.open = true;
    return {
        titulo: det ? det.querySelector('summary').textContent : null,
        campos: [...caixa.querySelectorAll('[data-figura-opcao]')]
            .map((c) => [c.dataset.figuraOpcao, c.type]),
    };
}"""

# Todos os rótulos de eixo cabem no quadro? (o `overflow: hidden` do quadro
# cortaria o que passasse, e o Plotly DESCARTA o rótulo que não cabe.) Só vale
# para o caminho do PLOTLY — o campo vetorial desenha os eixos no canvas.
MEDIR_EIXOS = """() => {
    const vivos = [...document.querySelectorAll('#paginas .equacao-plot .plot-vivo')];
    const vivo = vivos.find((n) => n._fullLayout) || null;
    const quadro = vivo ? vivo.closest('.equacao-plot') : null;
    const fl = vivo ? vivo._fullLayout : null;
    if (!quadro || !fl) return null;
    const base = quadro.getBoundingClientRect();
    const escala = base.width / quadro.clientWidth;
    const dentro = (r) => (r.left - base.left) / escala >= -0.6
                      && (r.right - base.left) / escala <= quadro.clientWidth + 0.6;
    const fora = [...vivo.querySelectorAll('.main-svg text')]
        .filter((t) => !dentro(t.getBoundingClientRect()))
        .map((t) => t.textContent);
    return { fora, larguraQuadro: quadro.clientWidth, plotW: +fl._size.w.toFixed(1) };
}"""

# O caminho da EXPORTAÇÃO: monta um palco avulso e tira o PNG, como o
# `figura-export.mjs` faz (é o mesmo `desenharFigura` + `imagemDoQuadro`).
MEDIR_PNG = """async (entrada) => {
    const f = await import('/src/math/figuras.js');
    const op = await import('/src/math/figuras-opcoes.mjs');
    const candidato = await f.candidatoPara(entrada.latex, entrada.tipo);
    if (!candidato) return { erro: 'a equação não gerou candidato' };
    const ajustes = { theme: 'light',
        ...op.opcoesEfetivas({ tipo: entrada.tipo, candidate: candidato, opcoes: {} }) };
    const palco = document.createElement('div');
    palco.style.cssText = `position:fixed;left:-10000px;top:0;`
        + `width:${entrada.largura}px;height:${entrada.altura}px`;
    document.body.appendChild(palco);
    try {
        await f.desenharFigura(palco, candidato, ajustes);
        const dataUrl = await f.imagemDoQuadro(palco,
            { largura: entrada.largura, altura: entrada.altura, escala: 300 / 96 });
        const blob = await (await fetch(dataUrl)).blob();
        const bmp = await createImageBitmap(blob);
        const tela = document.createElement('canvas');
        tela.width = bmp.width; tela.height = bmp.height;
        const ctx = tela.getContext('2d');
        ctx.drawImage(bmp, 0, 0);
        const d = ctx.getImageData(0, 0, tela.width, tela.height).data;
        let tinta = 0;
        for (let i = 0; i < d.length; i += 4) {
            if (d[i] < 245 || d[i + 1] < 245 || d[i + 2] < 245) tinta += 1;
        }
        return { tipo: blob.type, bytes: blob.size, w: bmp.width, h: bmp.height,
                 fracaoTinta: +(tinta / (d.length / 4)).toFixed(4) };
    } finally {
        await f.limparFigura(palco);
        palco.remove();
    }
}"""

# A barra de Espaço não pode ser engolida: `dispatchEvent` devolve `false`
# quando alguém chamou `preventDefault`.
MEDIR_ESPACO = """() => {
    const d = document.createElement('div');
    d.contentEditable = 'true';
    document.body.appendChild(d);
    d.focus();
    const ev = new KeyboardEvent('keydown',
        { code: 'Space', key: ' ', bubbles: true, cancelable: true });
    const preservado = d.dispatchEvent(ev);
    d.remove();
    return preservado;
}"""


def conferir(porta: int) -> list[str]:
    from playwright.sync_api import sync_playwright

    chrome = os.environ.get('CHROME', CHROME_PADRAO)
    problemas: list[str] = []

    def carregar(pg, documento) -> None:
        pg.goto(f'http://127.0.0.1:{porta}/', wait_until='networkidle')
        pg.evaluate('localStorage.clear()')
        pg.evaluate('(doc) => localStorage.setItem("artbook-doc-v2", JSON.stringify(doc))', documento)
        pg.reload(wait_until='networkidle')
        pg.wait_for_selector('#paginas .campo-vivo canvas.campo-camada', timeout=90000)
        pg.wait_for_timeout(1200)

    with sync_playwright() as p:
        navegador = p.chromium.launch(executable_path=chrome, args=FLAGS)
        pg = navegador.new_page(viewport={'width': 1500, 'height': 1300})
        erros: list[str] = []
        pg.on('pageerror', lambda e: erros.append(f'pageerror: {e}'))
        pg.on('console', lambda m: erros.append(f'console.error: {m.text}')
              if m.type == 'error' else None)

        # --- 1. o painel: o esquema da VIEW ---------------------------------
        carregar(pg, doc('texto'))
        painel = pg.evaluate(MEDIR_PAINEL)
        if not painel:
            problemas.append('o painel não mostrou a caixa da figura')
        else:
            if painel['titulo'] != 'Configurações do Campo Vetorial':
                problemas.append(f'título do bloco: {painel["titulo"]!r} '
                                 '(esperado "Configurações do Campo Vetorial")')
            if painel['campos'] != [list(c) for c in CAMPOS_ESPERADOS]:
                problemas.append(f'campos/controles do painel divergem: {painel["campos"]}')

        # --- 2. a folha: o motor de canvas ----------------------------------
        folha = pg.evaluate(MEDIR_CAMPO)
        if not folha['temMotor']:
            problemas.append('o motor do campo não está pendurado no nó da folha')
        if folha['canvases'] != 2:
            problemas.append(f'deviam ser 2 camadas de canvas, são {folha["canvases"]}')
        if not folha['tintaFundo']:
            problemas.append('a camada de FUNDO está vazia (grade/eixos/campo não desenharam)')
        if not folha['tintaParticulas']:
            problemas.append('a camada de PARTÍCULAS está vazia')
        if not folha['legendaVisivel']:
            problemas.append('a legenda do campo não apareceu')
        if not folha['rodando']:
            problemas.append('a animação não começou (o observador de visibilidade não ligou o motor)')
        padrao = folha['opcoes'] or {}
        for chave, esperado in (('palette', 'bicolor'), ('particleCount', 1400),
                                ('fieldDensity', 18), ('domain', 4),
                                ('useStreamlines', True), ('showGrid', True),
                                ('powerSaveMode', True), ('targetFps', 30)):
            if padrao.get(chave) != esperado:
                problemas.append(f'padrão do nuwell para {chave}: {padrao.get(chave)!r} != {esperado!r}')

        # O campo nasce PARADO (linhas de corrente): a camada de cima não muda
        # entre dois instantes (soma amostrada). A animação é opt-in, no passo 3.
        amostra = ("() => { const c = document.querySelectorAll('#paginas canvas.campo-camada')[1];"
                   " let s = 0; const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;"
                   " for (let i = 0; i < d.length; i += 97) s = (s + d[i]) % 1e9; return s; }")
        h1 = pg.evaluate(amostra)
        pg.wait_for_timeout(700)
        h2 = pg.evaluate(amostra)
        if h1 != h2:
            problemas.append('o campo nasceu animado: o padrão tem de ser sem animação')

        # --- 3. as opções chegam ao motor -----------------------------------
        pg.evaluate('() => { const d = document.querySelector("#inspetor details.figura-config");'
                    ' if (d) d.open = true; }')
        pg.evaluate('() => document.querySelector(\'#inspetor [data-figura-opcao="useStreamlines"]\').click()')
        pg.evaluate("""() => {
            const el = document.querySelector('#inspetor [data-figura-opcao="particleCount"]');
            el.value = '2600';
            el.dispatchEvent(new Event('change', { bubbles: true }));
        }""")
        pg.evaluate('() => document.querySelector(\'#inspetor [data-figura-opcao="showGrid"]\').click()')
        pg.wait_for_timeout(1000)
        mexido = (pg.evaluate(MEDIR_CAMPO)['opcoes']) or {}
        for chave, esperado in (('useStreamlines', False), ('particleCount', 2600), ('showGrid', False)):
            if mexido.get(chave) != esperado:
                problemas.append(f'a opção {chave} não chegou ao motor: {mexido.get(chave)!r} != {esperado!r}')
        # Desligadas as linhas de corrente, as partículas andam.
        h1 = pg.evaluate(amostra)
        pg.wait_for_timeout(700)
        h2 = pg.evaluate(amostra)
        if h1 == h2:
            problemas.append('ligada a animação, as partículas não se mexeram em 700ms')

        # --- 4. a barra de Espaço continua sendo da FOLHA --------------------
        if not pg.evaluate(MEDIR_ESPACO):
            problemas.append('a barra de Espaço está sendo engolida pelo motor do campo')

        # --- 5. a coluna LATERAL ---------------------------------------------
        carregar(pg, doc_da_lateral())
        pg.wait_for_selector('#paginas .equacao-plot .plot-vivo .main-svg', timeout=60000)
        pg.wait_for_timeout(900)
        lateral = pg.evaluate(MEDIR_CAMPO)
        if not lateral['temMotor']:
            problemas.append('na coluna de notas o motor do campo não montou')
        if not lateral['tintaParticulas']:
            problemas.append('na coluna de notas a camada de partículas está vazia')
        if lateral['supW'] and lateral['supW'] > 200:
            problemas.append(f'na coluna de notas a superfície ficou larga demais: {lateral["supW"]}px')

        eixos = pg.evaluate(MEDIR_EIXOS)
        if eixos is None:
            problemas.append('na coluna de notas não achei o gráfico para medir os eixos')
        else:
            if eixos['fora']:
                problemas.append(f'na coluna de notas há rótulo de eixo FORA do quadro: {eixos["fora"]}')
            if eixos['plotW'] < 60:
                problemas.append(f'na coluna de notas a área de desenho ficou com {eixos["plotW"]}px')

        # --- 6. a exportação: o PNG do campo, e o Plotly sem regressão -------
        for rotulo, entrada in (
            ('campo vetorial', {'latex': LATEX, 'tipo': 'vector_field_2d', 'largura': 342, 'altura': 249}),
            ('ODE (Plotly)', {'latex': '\\frac{dy}{dt} = y(1-y)', 'tipo': 'ode_1st',
                              'largura': 342, 'altura': 265}),
        ):
            png = pg.evaluate(MEDIR_PNG, entrada)
            if png.get('erro'):
                problemas.append(f'PNG de {rotulo}: {png["erro"]}')
                continue
            if png['tipo'] != 'image/png':
                problemas.append(f'PNG de {rotulo}: não saiu PNG ({png["tipo"]})')
            if png['fracaoTinta'] < 0.01:
                problemas.append(f'PNG de {rotulo}: saiu praticamente em branco ({png["fracaoTinta"]})')
            esperado = round(entrada['largura'] * 300 / 96)
            if abs(png['w'] - esperado) > 2:
                problemas.append(f'PNG de {rotulo}: largura {png["w"]}px != {esperado}px (300 dpi)')

        if erros:
            problemas.append(f'erros de página: {erros[:3]}')
        navegador.close()
    return problemas


def main() -> int:
    ap = argparse.ArgumentParser(description='Prova do campo vetorial 2D no editor.')
    ap.add_argument('--porta', type=int, default=8797, help='porta do serve.py (padrão 8797)')
    args = ap.parse_args()

    servidor = subir_servidor(args.porta)
    try:
        problemas = conferir(args.porta)
    finally:
        servidor.terminate()

    if problemas:
        print('CAMPO VETORIAL REPROVADO:')
        for p in problemas:
            print(f'  - {p}')
        return 1
    print('CAMPO VETORIAL OK — painel da view, canvas animando, opções chegando ao motor, '
          'Espaço preservado, coluna de notas sem corte e PNG da exportação.')
    return 0


if __name__ == '__main__':
    sys.exit(main())
