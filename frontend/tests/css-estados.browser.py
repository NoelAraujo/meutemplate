#!/usr/bin/env python3
"""Estados e impressão completa da Fase 0 (PLANO-CAMADAS-CSS.md).

Complementa `css-camadas.browser.py` (que NÃO é editado nem duplicado: os
helpers vêm de lá por `importlib`). Fecha as lacunas registradas em
BASELINE-CAPTURAS.md: 768 px, mobile em modo edição, painel recolhido/aberto,
abas do painel (`[hidden]`), aparência aberta, pré-textuais e PDF inteiro.

Por perfil (15, o catálogo inteiro):
  • tablet-768*      — 768 × 1024, sem toque (faixa 681–850 px dos @media)
  • mobile-*         — 390 × 844, toque, DPR 2: modos page / edit / insert
  • desk-*           — 1500 × 1100: painel aberto (4 abas), recolhido, reaberto
  • pretextual-*     — o mesmo documento com o bloco pré-textual do perfil
                       (só nos perfis que têm um); 3 primeiras folhas
Nos 4 perfis com código (artbook, tese-ita, tese-unifesp, tcc-unip):
  • pdf-completo-pNNN.png   — PDF INTEIRO (sem `page_ranges`), uma PNG por página
  • pdf-pretextual-pNNN.png — idem, com o pré-textual (exceto artbook)
Mais uma prova isolada de `@page` dentro de `@layer` (Chromium + PDF + PyMuPDF).

Cada estado grava também uma SONDA de `[hidden]`: quantos elementos têm o
atributo e quais deles NÃO estão com `display:none` (a Fase 2 mexe nisso).

Uso (da raiz do repo; sobe o próprio Vite numa porta livre):
    python3 frontend/tests/css-estados.browser.py capturar --saida testes/css-camadas/estados-fase0
    python3 frontend/tests/css-estados.browser.py comparar  testes/css-camadas/estados-fase0 testes/css-camadas/estados-fase1
    python3 frontend/tests/css-estados.browser.py capturar --saida /tmp/x --perfis tese-ita --so estados

`comparar` sai com 1 se alguma imagem, sonda ou resultado de `@page` divergir
e grava `diff-*.png` ao lado da imagem nova.
"""
import argparse
import hashlib
import importlib.util
import json
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

sys.dont_write_bytecode = True  # não deixa __pycache__ do módulo importado em frontend/tests

import fitz  # PyMuPDF
from playwright.sync_api import sync_playwright

AQUI = Path(__file__).resolve().parent


def _carregar_base():
    spec = importlib.util.spec_from_file_location('css_camadas_base', AQUI / 'css-camadas.browser.py')
    modulo = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(modulo)
    return modulo


base = _carregar_base()
PERFIS, RAIZ, CHROME = base.PERFIS, base.RAIZ, base.CHROME

# Ruído de antialias observado nas comparações do baseline: só a borda de
# arredondamento desses elementos varia por poucos pixels. A sonda abaixo
# compara texto, geometria e estilo computado para que as máscaras não escondam
# mudanças de conteúdo, tamanho ou aparência. A máscara de marca é herdada do
# harness-base e mantém a justificativa original.
MOTIVOS_MASCARA = {
    '.barra-marca-icone': 'antialias varia com a cor de fundo recebida assincronamente; fora do escopo das camadas',
    '.nav-paginas-num': 'antialias da borda arredondada varia em 8–12 pixels entre capturas',
    '.count-badge': 'antialias da borda arredondada varia em 4 pixels entre capturas',
}
SELETORES_MASCARA = [*base.INSTAVEIS, '.nav-paginas-num', '.count-badge']

PERFIS_COM_CODIGO = ['artbook', 'tese-ita', 'tese-unifesp', 'tcc-unip']

# Bloco pré-textual de cada perfil (`blocks/catalogo.mts`). Perfis ausentes não
# têm pré-textual: artbook, página limpa e pôsteres.
PRETEXTUAL = {
    'tg-ita': 'pretextuais-ita', 'tese-ita': 'pretextuais-ita',
    'tcc-unip': 'pretextuais-unip', 'tese-unifesp': 'pretextuais-unifesp',
    'usp-ifsc': 'pretextuais-usp-ifsc', 'usp-ifsc-en': 'pretextuais-usp-ifsc',
    'fapesp-regular': 'pretextuais-fapesp', 'fapesp-bolsas': 'pretextuais-fapesp',
}

# Campos mínimos e fictícios; o app completa o resto com os defaults do catálogo.
DADOS_PRETEXTUAL = {
    'autores': ['Autora Exemplo da Silva'], 'titulo': 'Camadas de estilo e ordem da cascata',
    'subtitulo': 'Um documento fixo de referência', 'curso': 'Engenharia', 'orientador': 'Prof. Orientador Exemplo',
    'cidade': 'São Paulo', 'local': 'São Carlos', 'ano': '2026',
    'pesquisador': 'Autora Exemplo da Silva', 'instituicao': 'Instituição Exemplo',
    'resumo': 'Resumo fictício usado só para fotografar a página pré-textual.',
    'abstract': 'Fictitious abstract used only to photograph the front-matter page.',
}

CODIGO_LONGO = ('linha_unica_muito_longa = "' + 'x' * 110 + '"\n'
                'for i in range(3):\n'
                '    print(i, linha_unica_muito_longa[:20])\n')


def documento_estendido(perfil, com_pretextual):
    """O documento fixo da Fase 0 + um 2º bloco de código sem quebra (impressão)."""
    doc = base.documento(perfil)
    n = len(doc['blocks'])
    doc['blocks'].insert(9, base.bloco(n + 1, 'codigo', {
        'linguagem': 'python', 'titulo': 'Linha longa', 'codigo': CODIGO_LONGO,
        'credito': 'Fonte: o autor.', 'quebra': 'nao'}))
    if com_pretextual:
        tipo = PRETEXTUAL[perfil]
        doc['blocks'].insert(0, base.bloco(0, tipo, dict(DADOS_PRETEXTUAL)))
    return doc


def preparar_doc(page, doc, pares='nao'):
    """Igual a `base.preparar`, mas com um documento qualquer."""
    page.evaluate("""([doc, pares]) => {
        localStorage.setItem('artbook-doc-v2', JSON.stringify(doc));
        localStorage.setItem('meutemplate-paginas-pares-v1', pares);
    }""", [doc, pares])
    page.reload()
    page.add_style_tag(content=base.CONGELAR)
    base.esperar_estavel(page)
    page.evaluate('() => { document.activeElement?.blur?.(); window.getSelection()?.removeAllRanges(); }')
    page.mouse.move(0, 0)
    page.wait_for_timeout(200)


SONDA_JS = """() => {
  const desc = (e) => {
    const partes = [];
    for (let n = e, i = 0; n && n.nodeType === 1 && i < 4; n = n.parentElement, i++) {
      const cls = [...n.classList].slice(0, 2).map(c => '.' + c).join('');
      partes.unshift(n.tagName.toLowerCase() + (n.id ? '#' + n.id : '') + cls);
    }
    return partes.join(' > ');
  };
  const ocultos = [...document.querySelectorAll('[hidden]')];
  // Mede o `display` COMPUTADO do próprio elemento com [hidden]; não é visibilidade efetiva
  // (um ancestral com display:none, `visibility` ou opacidade não entra aqui).
  const vazando = ocultos.filter(e => getComputedStyle(e).display !== 'none').map(desc).sort();
  const abas = [...document.querySelectorAll('[role="tabpanel"]')].map(p => ({
    id: p.id, hidden: p.hidden, display: getComputedStyle(p).display,
  }));
  const inspecionarVisual = (seletor) => [...document.querySelectorAll(seletor)].map(e => {
    const r = e.getBoundingClientRect(), s = getComputedStyle(e);
    const arredondar = n => Math.round(n * 1000) / 1000;
    return {
      texto: (e.textContent || '').replace(/\\s+/g, ' ').trim(),
      rect: { x: arredondar(r.x), y: arredondar(r.y), width: arredondar(r.width), height: arredondar(r.height),
              top: arredondar(r.top), right: arredondar(r.right), bottom: arredondar(r.bottom), left: arredondar(r.left) },
      display: s.display, visibility: s.visibility, color: s.color, backgroundColor: s.backgroundColor,
      border: s.border, borderColor: s.borderColor, borderWidth: s.borderWidth,
      borderStyle: s.borderStyle, borderRadius: s.borderRadius,
      font: { family: s.fontFamily, size: s.fontSize, weight: s.fontWeight, style: s.fontStyle, lineHeight: s.lineHeight },
      size: { width: s.width, height: s.height },
    };
  });
  const d = document.documentElement.dataset;
  return {
    ocultos: ocultos.length, ocultos_display_proprio_nao_none: vazando, abas,
    dataset: { painelEsq: d.painelEsq || '', mobileMode: d.mobileMode || '',
               paginasPares: d.paginasPares || '', bancada: d.bancada || '' },
    pretextuais: document.querySelectorAll('#paginas .papel-pretextual').length,
    folhas: document.querySelectorAll('#paginas .papel').length,
    mascaras_sondadas: {
      nav_pagina: inspecionarVisual('.nav-paginas'),
      contador_nav: inspecionarVisual('.nav-paginas-num'),
      badge_contagem: inspecionarVisual('.count-badge'),
    },
    rolagem_area: (() => { const a = document.querySelector('.area');
      return a ? [a.scrollWidth, a.clientWidth, getComputedStyle(a).overflowY] : null; })(),
    app_display: (() => { const a = document.querySelector('.app');
      return a ? getComputedStyle(a).display : null; })(),
  };
}"""


class Sessao:
    """Uma captura de perfil: acumula imagens e sondas e guarda o que não deu."""

    def __init__(self, pasta, info):
        self.pasta, self.info = pasta, info
        info.setdefault('sondas', {})
        info.setdefault('lacunas', [])

    def foto(self, page, nome, sonda=True):
        page.screenshot(path=str(self.pasta / f'{nome}.png'), animations='disabled',
                        mask=[page.locator(s) for s in SELETORES_MASCARA], mask_color='#ff00ff')
        if sonda:
            self.info['sondas'][nome] = page.evaluate(SONDA_JS)

    def lacuna(self, estado, motivo):
        self.info['lacunas'].append({'estado': estado, 'motivo': motivo})
        print(f'   ⚠ lacuna {estado}: {motivo}', flush=True)


RECOLHER = '.fechar-painel-bancada button'   # o dock; `#recolher-painel-esq` fica oculto na bancada
REABRIR = '#tab-estrutura'                  # com o painel recolhido, qualquer aba reabre


def folhas_visiveis(page, pasta, prefixo, quantas=3):
    """Como `base.fotografar_folhas`, mas pula folha oculta (pré-textuais empilhados)."""
    folhas = page.locator('#paginas .papel')
    feitas = []
    for i in range(folhas.count()):
        if len(feitas) >= quantas:
            break
        if not folhas.nth(i).is_visible():
            continue
        folhas.nth(i).screenshot(path=str(pasta / f'{prefixo}-folha-{i + 1}.png'), animations='disabled')
        feitas.append(i + 1)
    return {'total': folhas.count(), 'fotografadas': feitas}


def clicar_se_existir(page, seletor, sessao, estado):
    alvo = page.locator(seletor)
    if alvo.count() == 0 or not alvo.first.is_visible():
        sessao.lacuna(estado, f'{seletor} ausente ou invisível')
        return False
    alvo.first.click()
    page.mouse.move(0, 0)
    page.wait_for_timeout(350)
    return True


DESCREVER_ALVO_JS = """(e) => {
  const r = e.getBoundingClientRect();
  const x = r.x + r.width / 2, y = r.y + r.height / 2;
  const t = document.elementFromPoint(x, y);
  const d = (n) => n ? n.tagName.toLowerCase() + (n.id ? '#' + n.id : '') + [...n.classList].slice(0, 2).map(c => '.' + c).join('') : null;
  return { bbox: [r.x, r.y, r.width, r.height].map(v => Math.round(v * 10) / 10), ponto: [Math.round(x), Math.round(y)],
           interceptor: (t === e || e.contains(t)) ? null : d(t) };
}"""


def tocar(page, alvo, sessao, estado):
    """Toque REAL com limite de 1 s. Se o app bloqueia (elemento sobreposto), registra o bloqueio
    (bbox + `elementFromPoint`) e cai num clique SINTÉTICO, que o estado denuncia no nome e no manifesto.
    Devolve 'real' ou 'sintetico'; o toque sintético NÃO prova que um dedo alcançaria o botão."""
    toques = sessao.info.setdefault('toques', {})
    try:
        alvo.tap(timeout=1000)
        toques[estado] = {'modo': 'real'}
        return 'real'
    except Exception as erro:  # TimeoutError do Playwright: ação bloqueada
        toques[estado] = {'modo': 'sintetico', 'bloqueio': alvo.evaluate(DESCREVER_ALVO_JS),
                          'erro': str(erro).splitlines()[0]}
        alvo.evaluate('(e) => e.click()')
        print(f'   ⚠ toque real bloqueado em {estado}: {toques[estado]["bloqueio"]}', flush=True)
        return 'sintetico'


def estados_tablet(browser, url, perfil, sessao):
    ctx = browser.new_context(viewport={'width': 768, 'height': 1024}, reduced_motion='reduce',
                              locale='pt-BR', timezone_id='America/Sao_Paulo')
    page = ctx.new_page()
    page.on('pageerror', lambda e: sessao.info['erros'].append(str(e)))
    page.goto(url)
    base.preparar(page, perfil, 'nao')
    sessao.foto(page, 'tablet-768')
    folhas_visiveis(page, sessao.pasta, 'tablet-768', quantas=1)
    if clicar_se_existir(page, RECOLHER, sessao, 'tablet-768-recolhido'):
        sessao.foto(page, 'tablet-768-recolhido')
        if clicar_se_existir(page, REABRIR, sessao, 'tablet-768-reaberto'):
            sessao.foto(page, 'tablet-768-reaberto')
    if clicar_se_existir(page, '#tab-aparencia', sessao, 'tablet-768-aparencia'):
        sessao.foto(page, 'tablet-768-aparencia')
    ctx.close()


def estados_mobile(browser, url, perfil, sessao):
    ctx = browser.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2,
                              is_mobile=True, has_touch=True, reduced_motion='reduce',
                              locale='pt-BR', timezone_id='America/Sao_Paulo')
    page = ctx.new_page()
    page.on('pageerror', lambda e: sessao.info['erros'].append(str(e)))
    page.goto(url)
    base.preparar(page, perfil, 'nao')
    sessao.foto(page, 'mobile-page')
    for modo in ('edit', 'insert'):
        botao = page.locator('#mobile-editor-insert' if modo == 'insert' else f'[data-mobile-mode="{modo}"]')
        if botao.count() == 0 or not botao.first.is_visible():
            if modo == 'insert' and perfil != 'artbook':
                # `mobile-editor.mts:atualizarBreakpoint`: o "+" só existe no Artbook.
                sessao.info.setdefault('nao_aplicavel', []).append(f'mobile-{modo}')
            else:
                sessao.lacuna(f'mobile-{modo}', f'botão do modo {modo} ausente ou invisível')
            continue
        como = tocar(page, botao.first, sessao, f'mobile-{modo}')
        estado = f'mobile-{modo}' if como == 'real' else f'mobile-{modo}-sintetico'
        page.wait_for_timeout(450)
        page.mouse.move(0, 0)
        if page.evaluate('document.documentElement.dataset.mobileMode') != modo:
            sessao.lacuna(estado, 'o modo não foi aplicado ao <html>')
        sessao.foto(page, estado)
        # De volta à página antes do próximo modo (o app fecha a gaveta).
        tocar(page, page.locator('[data-mobile-mode="page"]').first, sessao, f'mobile-{modo}-voltar')
        page.wait_for_timeout(450)
    ctx.close()


def estados_desktop(browser, url, perfil, sessao):
    ctx = browser.new_context(viewport={'width': 1500, 'height': 1100}, reduced_motion='reduce',
                              locale='pt-BR', timezone_id='America/Sao_Paulo')
    page = ctx.new_page()
    page.on('pageerror', lambda e: sessao.info['erros'].append(str(e)))
    page.goto(url)
    base.preparar(page, perfil, 'nao')
    sessao.foto(page, 'desk-painel-aberto-estrutura')
    # Abas: clicar na aba já ativa recolhe o painel, por isso começamos pelas outras.
    for aba in ('inserir', 'inspetor', 'aparencia'):
        estado = f'desk-aba-{aba}'
        if clicar_se_existir(page, f'#tab-{aba}', sessao, estado):
            sessao.foto(page, estado)
    if clicar_se_existir(page, '#tab-estrutura', sessao, 'desk-aba-estrutura'):
        sessao.foto(page, 'desk-aba-estrutura')
    if clicar_se_existir(page, RECOLHER, sessao, 'desk-painel-recolhido'):
        sessao.foto(page, 'desk-painel-recolhido')
        if clicar_se_existir(page, REABRIR, sessao, 'desk-painel-reaberto'):
            sessao.foto(page, 'desk-painel-reaberto')
    # Bloco selecionado: o inspetor deixa de estar vazio.
    paragrafo = page.locator('#paginas .papel p').first
    if paragrafo.count():
        paragrafo.click(position={'x': 20, 'y': 8})
        page.wait_for_timeout(300)
        if clicar_se_existir(page, '#tab-inspetor', sessao, 'desk-inspetor-com-bloco'):
            page.evaluate('() => window.getSelection()?.removeAllRanges()')
            page.mouse.move(0, 0)
            sessao.foto(page, 'desk-inspetor-com-bloco')
    else:
        sessao.lacuna('desk-inspetor-com-bloco', 'nenhum parágrafo na folha')
    ctx.close()


def estados_pretextual(browser, url, perfil, sessao):
    if perfil not in PRETEXTUAL:
        return
    ctx = browser.new_context(viewport={'width': 1500, 'height': 1100}, reduced_motion='reduce',
                              locale='pt-BR', timezone_id='America/Sao_Paulo')
    page = ctx.new_page()
    page.on('pageerror', lambda e: sessao.info['erros'].append(str(e)))
    page.goto(url)
    preparar_doc(page, documento_estendido(perfil, True), 'nao')
    sessao.foto(page, 'pretextual-desk')
    n = page.evaluate('document.querySelectorAll("#paginas .papel-pretextual").length')
    if n == 0:
        sessao.lacuna('pretextual-desk', f'o bloco {PRETEXTUAL[perfil]} não gerou .papel-pretextual')
    sessao.info['pretextual-folhas'] = folhas_visiveis(page, sessao.pasta, 'pretextual', quantas=3)
    ctx.close()


def rasterizar(pdf, pasta, prefixo):
    """PDF → uma PNG por página (`prefixo-pNNN.png`), a 96 dpi."""
    with tempfile.TemporaryDirectory() as tmp:
        subprocess.run(['pdftoppm', '-r', '96', '-png', str(pdf), str(Path(tmp) / 'p')], check=True)
        paginas = sorted(Path(tmp).glob('p-*.png'), key=lambda p: int(p.stem.split('-')[1]))
        for i, arq in enumerate(paginas, 1):
            shutil.move(str(arq), str(pasta / f'{prefixo}-p{i:03d}.png'))
    return len(paginas)


def pdf_completo(browser, url, perfil, sessao, com_pretextual):
    nome = 'pdf-pretextual' if com_pretextual else 'pdf-completo'
    ctx = browser.new_context(viewport={'width': 1500, 'height': 1100}, reduced_motion='reduce',
                              locale='pt-BR', timezone_id='America/Sao_Paulo')
    page = ctx.new_page()
    page.on('pageerror', lambda e: sessao.info['erros'].append(str(e)))
    page.goto(url)
    preparar_doc(page, documento_estendido(perfil, com_pretextual), 'nao')
    folhas = page.evaluate('document.querySelectorAll("#paginas .papel").length')
    pdf = sessao.pasta / f'{nome}.pdf'
    page.pdf(path=str(pdf), prefer_css_page_size=True, print_background=True)  # sem page_ranges: inteiro
    ctx.close()
    paginas = rasterizar(pdf, sessao.pasta, nome)
    with fitz.open(pdf) as doc:
        tamanhos = sorted({(round(p.rect.width, 1), round(p.rect.height, 1)) for p in doc})
        texto = ''.join(p.get_text() for p in doc)
    sessao.info.setdefault('pdfs', {})[nome] = {
        'folhas_na_tela': folhas, 'paginas_pdf': paginas, 'tamanhos_pt': tamanhos,
        'sha_texto': hashlib.sha256(texto.encode()).hexdigest(),
    }
    if paginas < 2:
        sessao.lacuna(nome, f'PDF com {paginas} página(s): não exercita a quebra de código')


# --- @page dentro de @layer ------------------------------------------------

def _html_page(css_cabeca, corpo='<p>@page</p>'):
    return f'<!doctype html><meta charset="utf-8"><head>{css_cabeca}</head><body>{corpo}</body>'


# Cada caso: nome → (CSS, o que se espera do tamanho em mm, ou None = só registrar).
# Tamanhos distintos para saber QUAL regra venceu: A=100×150, B=120×170.
CASOS_PAGE = {
    'controle-sem-camada': (
        '<style>@page{size:100mm 150mm;margin:0}</style>', (100, 150)),
    'so-na-camada': (
        '<style>@layer a{@page{size:100mm 150mm;margin:0}}</style>', (100, 150)),
    'duas-sem-camada-a-ultima-vence': (
        '<style>@page{size:100mm 150mm;margin:0}</style><style>@page{size:120mm 170mm;margin:0}</style>', (120, 170)),
    # O app real: academico.css (A4) estático + style#perfil-pagina-impressao no fim do <head>.
    'camada-e-depois-sem-camada': (
        '<style>@layer a{@page{size:100mm 150mm;margin:0}}</style><style>@page{size:120mm 170mm;margin:0}</style>', (120, 170)),
    'sem-camada-e-depois-camada': (
        '<style>@page{size:100mm 150mm;margin:0}</style><style>@layer a{@page{size:120mm 170mm;margin:0}}</style>', None),
    'duas-camadas-a-ultima-vence': (
        '<style>@layer a,b;@layer a{@page{size:100mm 150mm;margin:0}}@layer b{@page{size:120mm 170mm;margin:0}}</style>', None),
    'duas-camadas-ordem-invertida': (
        '<style>@layer b,a;@layer a{@page{size:100mm 150mm;margin:0}}@layer b{@page{size:120mm 170mm;margin:0}}</style>', None),
    'camada-em-media-print': (
        '<style>@layer a{@media print{@page{size:100mm 150mm;margin:0}}}</style>', None),
    'camada-com-pagina-nomeada-first': (
        '<style>@layer a{@page{size:100mm 150mm;margin:0}@page :first{size:120mm 170mm;margin:0}}</style>',
        None),
    'camada-margem-e-tamanho': (
        '<style>@layer a{@page{size:100mm 150mm;margin:10mm}}</style><div style="height:140mm;background:#ccc"></div>',
        (100, 150)),
}


def prova_page_layer(browser, pasta):
    """Tamanho real do PDF do Chromium para cada combinação de @page × @layer."""
    pasta.mkdir(parents=True, exist_ok=True)
    resultados = {}
    ctx = browser.new_context(viewport={'width': 800, 'height': 600})
    page = ctx.new_page()
    for nome, (css, esperado) in CASOS_PAGE.items():
        page.set_content(_html_page(css))
        pdf = pasta / f'{nome}.pdf'
        page.pdf(path=str(pdf), prefer_css_page_size=True, print_background=True)
        with fitz.open(pdf) as doc:
            tamanhos = [(round(p.rect.width * 25.4 / 72, 1), round(p.rect.height * 25.4 / 72, 1)) for p in doc]
        r = {'paginas': len(tamanhos), 'mm': tamanhos[0] if tamanhos else None}
        if esperado:
            r['esperado_mm'] = list(esperado)
            r['ok'] = bool(tamanhos) and abs(tamanhos[0][0] - esperado[0]) < .3 and abs(tamanhos[0][1] - esperado[1]) < .3
        resultados[nome] = r
    # Runtime: <style> inserido DEPOIS do carregamento (como app.ts:fixarTamanhoDoPerfil),
    # sobre uma regra já presente numa camada; depois, atualizado no lugar.
    page.set_content(_html_page('<style>@layer base{@page{size:210mm 297mm;margin:0}}</style>'))
    for rotulo, css in (('runtime-sem-camada-sobre-camada', '@page{size:176mm 240mm;margin:0}'),
                        ('runtime-atualizado-no-lugar', '@page{size:100mm 150mm;margin:0}')):
        page.evaluate("""(css) => {
            let s = document.getElementById('perfil-pagina-impressao');
            if (!s) { s = document.createElement('style'); s.id = 'perfil-pagina-impressao'; document.head.append(s); }
            s.textContent = css;
        }""", css)
        pdf = pasta / f'{rotulo}.pdf'
        page.pdf(path=str(pdf), prefer_css_page_size=True, print_background=True)
        with fitz.open(pdf) as doc:
            r0 = doc[0].rect
            mm = (round(r0.width * 25.4 / 72, 1), round(r0.height * 25.4 / 72, 1))
        esperado = (176, 240) if 'sobre' in rotulo else (100, 150)
        resultados[rotulo] = {'mm': mm, 'esperado_mm': list(esperado),
                              'ok': abs(mm[0] - esperado[0]) < .3 and abs(mm[1] - esperado[1]) < .3}
    # Perfil CSS carregado sob demanda (`link[data-perfil-css]`): uma regra em camada
    # que chega DEPOIS do <style> do runtime. Se a camada ganhar aqui, o PDF muda de tamanho.
    page.set_content(_html_page('<style id="perfil-pagina-impressao">@page{size:176mm 240mm;margin:0}</style>'))
    page.evaluate("""() => { const s = document.createElement('style');
        s.textContent = '@layer perfis{@page{size:210mm 297mm;margin:0}}'; document.head.append(s); }""")
    pdf = pasta / 'runtime-sem-camada-e-camada-chega-depois.pdf'
    page.pdf(path=str(pdf), prefer_css_page_size=True, print_background=True)
    with fitz.open(pdf) as doc:
        r0 = doc[0].rect
        mm = (round(r0.width * 25.4 / 72, 1), round(r0.height * 25.4 / 72, 1))
    resultados['runtime-sem-camada-e-camada-chega-depois'] = {'mm': mm}
    ctx.close()
    return resultados


# --- orquestração ----------------------------------------------------------

def capturar(saida, perfis, so, mesclar=False):
    saida.mkdir(parents=True, exist_ok=True)
    servidor, log, url = base.abrir_servidor()
    rev = subprocess.run(['git', 'rev-parse', 'HEAD'], cwd=RAIZ, capture_output=True, text=True).stdout.strip()
    sujo = subprocess.run(['git', 'status', '--porcelain', '--', 'frontend/css', 'frontend/svelte', 'frontend/src',
                           'frontend/index.html', 'frontend/editor.html'],
                          cwd=RAIZ, capture_output=True, text=True).stdout.strip()
    arq = saida / 'manifesto.json'
    if mesclar and arq.exists():
        meta = json.loads(arq.read_text())
    else:
        meta = {'perfis': {}}
    meta.update({'rev': rev, 'arvore_suja': sujo.splitlines(), 'chrome': CHROME,
                 'mascarados': [{'selector': s, 'motivo': MOTIVOS_MASCARA[s]} for s in SELETORES_MASCARA],
                 'so': so})
    meta['falhas'] = {k: v for k, v in meta.get('falhas', {}).items() if k not in perfis}
    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=CHROME, args=['--no-sandbox', '--font-render-hinting=none'],
                                         headless=True)
            meta['versao_navegador'] = browser.version
            for perfil in perfis:
                pasta = saida / perfil
                if pasta.exists():
                    shutil.rmtree(pasta)
                pasta.mkdir(parents=True)
                info = {'erros': []}
                sessao = Sessao(pasta, info)
                print(f'▸ {perfil}', flush=True)
                try:
                    if so in ('tudo', 'estados'):
                        estados_tablet(browser, url, perfil, sessao)
                        estados_mobile(browser, url, perfil, sessao)
                        estados_desktop(browser, url, perfil, sessao)
                        estados_pretextual(browser, url, perfil, sessao)
                    if so in ('tudo', 'pdf') and perfil in PERFIS_COM_CODIGO:
                        pdf_completo(browser, url, perfil, sessao, False)
                        if perfil in PRETEXTUAL:
                            pdf_completo(browser, url, perfil, sessao, True)
                except Exception as erro:  # a rodada continua; o manifesto parcial registra a falha
                    meta['falhas'][perfil] = f'{type(erro).__name__}: {str(erro).splitlines()[0]}'
                    print(f'   ❌ FALHA em {perfil}: {meta["falhas"][perfil]}', flush=True)
                info['hashes'] = {p.name: hashlib.sha256(p.read_bytes()).hexdigest()
                                  for p in sorted(pasta.glob('*.png'))}
                meta['perfis'][perfil] = info
                if info['erros']:
                    print(f'   ⚠ erros de página: {info["erros"][:2]}', flush=True)
                arq.write_text(json.dumps(meta, indent=2, ensure_ascii=False, sort_keys=True))
            if so in ('tudo', 'page'):
                try:
                    meta['page_layer'] = prova_page_layer(browser, saida / '_page-layer')
                except Exception as erro:
                    meta['falhas']['page_layer'] = f'{type(erro).__name__}: {str(erro).splitlines()[0]}'
            browser.close()
    except BaseException as erro:
        meta['falhas']['execucao'] = f'{type(erro).__name__}: {str(erro).splitlines()[0] if str(erro) else ""}'
        raise
    finally:
        servidor.kill()
        log.close()
        arq.write_text(json.dumps(meta, indent=2, ensure_ascii=False, sort_keys=True))
    n = sum(len(i['hashes']) for i in meta['perfis'].values())
    lac = sum(len(i.get('lacunas', [])) for i in meta['perfis'].values())
    print(f'\n{n} imagens em {saida}; {lac} lacuna(s) registrada(s); {len(meta["falhas"])} falha(s)')
    for nome, r in meta.get('page_layer', {}).items():
        print(f'   @page {nome}: {r["mm"]} mm' + ('' if 'ok' not in r else (' ✅' if r['ok'] else ' ❌')))
    if meta['falhas']:
        raise SystemExit(1)


def sha_arquivo(caminho):
    return hashlib.sha256(caminho.read_bytes()).hexdigest()


def comparar(a, b):
    """Falha = divergência ou arquivo ausente/corrompido. Lacunas esperadas (estado impossível,
    toque sintético, não aplicável) são só LISTADAS; elas também precisam coincidir entre rodadas."""
    ma = json.loads((a / 'manifesto.json').read_text())
    mb = json.loads((b / 'manifesto.json').read_text())
    problemas, total = [], 0
    if ma.get('mascarados') != mb.get('mascarados'):
        problemas.append('❌ seletores/motivos de máscara diferem entre os manifestos')
    for lado, m in (('A', ma), ('B', mb)):
        for perfil, falha in m.get('falhas', {}).items():
            problemas.append(f'❌ rodada {lado} registrou falha em {perfil}: {falha}')
    if set(ma['perfis']) != set(mb['perfis']):
        problemas.append(f'❌ perfis diferentes: só A {sorted(set(ma["perfis"]) - set(mb["perfis"]))}, '
                         f'só B {sorted(set(mb["perfis"]) - set(ma["perfis"]))}')
    for perfil in sorted(set(ma['perfis']) & set(mb['perfis'])):
        info, outro = ma['perfis'][perfil], mb['perfis'][perfil]
        if set(info['hashes']) != set(outro['hashes']):
            problemas.append(f'❌ {perfil}: estados diferentes — só A {sorted(set(info["hashes"]) - set(outro["hashes"]))}, '
                             f'só B {sorted(set(outro["hashes"]) - set(info["hashes"]))}')
        for nome in sorted(set(info['hashes']) & set(outro['hashes'])):
            total += 1
            ia, ib = a / perfil / nome, b / perfil / nome
            if not ia.exists() or not ib.exists():
                problemas.append(f'❌ {perfil}/{nome}: PNG ausente em disco ({"A" if not ia.exists() else "B"})')
                continue
            # Não confia no manifesto: recalcula o SHA dos dois arquivos.
            sa, sb = sha_arquivo(ia), sha_arquivo(ib)
            if sa != info['hashes'][nome] or sb != outro['hashes'][nome]:
                problemas.append(f'❌ {perfil}/{nome}: o PNG em disco não bate com o manifesto')
                continue
            if sa == sb:
                continue
            diff = b / perfil / f'diff-{nome}'
            r = subprocess.run(['compare', '-metric', 'AE', str(ia), str(ib), str(diff)], capture_output=True, text=True)
            if r.returncode not in (0, 1):  # 2 = erro do ImageMagick (ex.: tamanhos diferentes)
                problemas.append(f'❌ {perfil}/{nome}: ImageMagick falhou (código {r.returncode}): {r.stderr.strip()[:120]}')
            else:
                problemas.append(f'❌ {perfil}/{nome}: {r.stderr.strip()} px diferentes')
        for chave in ('sondas', 'pdfs', 'lacunas', 'nao_aplicavel', 'toques', 'pretextual-folhas'):
            if info.get(chave) != outro.get(chave):
                problemas.append(f'❌ {perfil}: {chave} divergem entre as rodadas')
        if info.get('erros') or outro.get('erros'):
            problemas.append(f'❌ {perfil}: erros de página {info.get("erros")} / {outro.get("erros")}')
    if ma.get('page_layer') != mb.get('page_layer'):
        problemas.append('❌ resultados de @page × @layer divergem')
    total += len(ma.get('page_layer', {}))
    esperadas = []
    for perfil, info in ma['perfis'].items():
        esperadas += [f'{perfil}: lacuna {l["estado"]} — {l["motivo"]}' for l in info.get('lacunas', [])]
        esperadas += [f'{perfil}: não aplicável {e}' for e in info.get('nao_aplicavel', [])]
        esperadas += [f'{perfil}: {e} por clique SINTÉTICO (toque real bloqueado por {t["bloqueio"]["interceptor"]})'
                      for e, t in info.get('toques', {}).items() if t['modo'] == 'sintetico']
    if esperadas:
        print(f'ℹ {len(esperadas)} lacuna(s)/limite(s) esperados (não são falhas):')
        for e in esperadas:
            print(f'   • {e}')
    for p in problemas:
        print(p)
    if problemas:
        print(f'\n{len(problemas)} divergência(s)/falha(s) em {total} itens.')
        raise SystemExit(1)
    print(f'✅ {total} itens iguais: PNGs idênticos (SHA recalculado nos dois lados), sondas de [hidden], '
          f'contagem de páginas, medidas e texto dos PDFs e tamanhos de @page. '
          f'(PDFs binários não são comparados — a prova é a rasterização por página.) '
          f'{ma["rev"][:8]} × {mb["rev"][:8]}.')


def main():
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest='cmd', required=True)
    c = sub.add_parser('capturar')
    c.add_argument('--saida', required=True, type=Path)
    c.add_argument('--perfis', default=','.join(PERFIS))
    c.add_argument('--mesclar', action='store_true', help='acrescenta perfis a um manifesto existente')
    c.add_argument('--so', choices=['tudo', 'estados', 'pdf', 'page'], default='tudo')
    k = sub.add_parser('comparar')
    k.add_argument('a', type=Path)
    k.add_argument('b', type=Path)
    args = ap.parse_args()
    if args.cmd == 'capturar':
        perfis = [p for p in args.perfis.split(',') if p]
        desconhecidos = [p for p in perfis if p not in PERFIS]
        if desconhecidos:
            sys.exit(f'perfil fora do catálogo: {desconhecidos}')
        capturar(args.saida.resolve(), perfis, args.so, args.mesclar)
    else:
        comparar(args.a.resolve(), args.b.resolve())


if __name__ == '__main__':
    main()
