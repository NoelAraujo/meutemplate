#!/usr/bin/env python3
"""Translação dos painéis laterais (painel esquerdo e Editor LaTeX).

Confere os dois sentidos de abrir/fechar: no meio da transição o painel ainda
está visível e a folha acompanha a coluna; no fim o painel fica de fato oculto
(visibility: hidden e/ou [hidden], coluna 0) e a transform volta ao repouso.
Também cobre toggles rápidos e prefers-reduced-motion (instantâneo).

Usa o Vite em MEUTEMPLATE_TEST_URL (padrão http://127.0.0.1:5200).
"""
import os
from playwright.sync_api import sync_playwright

URL = os.environ.get('MEUTEMPLATE_TEST_URL', 'http://127.0.0.1:5200')
CHROME = os.environ.get('CHROMIUM', '/usr/bin/chromium-browser')

MEDIR = r"""() => {
  const d = document.documentElement.dataset;
  const app = document.querySelector('.app');
  const p = document.querySelector('.painel-esq');
  const l = document.querySelector('.painel-latex');
  const b = document.querySelector('.barra-folha-latex');
  const a = document.querySelector('.area');
  const rp = p?.getBoundingClientRect();
  const rl = l?.getBoundingClientRect();
  const ra = a?.getBoundingClientRect();
  const rb = b?.getBoundingClientRect();
  const cp = p ? getComputedStyle(p) : null;
  const cl = l ? getComputedStyle(l) : null;
  const appStyle = app ? getComputedStyle(app) : null;
  const tx = (valor) => {
    if (!valor || valor === 'none') return null;
    const m = /matrix\(([^)]+)\)/.exec(valor);
    if (!m) return null;
    const partes = m[1].split(',').map(Number);
    return partes.length >= 6 ? partes[4] : null;
  };
  const animacoes = document.getAnimations()
    .filter((x) => x.transitionProperty)
    .map((x) => {
      const alvo = x.effect?.target;
      return { prop: x.transitionProperty, estado: x.playState,
        alvo: alvo ? (alvo.className || alvo.id || alvo.tagName) : '' };
    });
  const tem = (prop, alvoContem) => animacoes.some(
    (x) => x.prop === prop && x.alvo.includes(alvoContem) && x.estado === 'running');
  return {
    painelEsq: d.painelEsq || '', modoLatex: d.modoLatex || '',
    duracao: getComputedStyle(document.documentElement).getPropertyValue('--painel-anim-dur').trim(),
    areaX: ra.x, areaW: ra.width,
    colunas: appStyle ? appStyle.gridTemplateColumns : '',
    linhas: appStyle ? appStyle.gridTemplateRows : '',
    esq: p ? {
      visivel: cp.visibility, transform: cp.transform, tx: tx(cp.transform),
      x: rp.x, w: rp.width, gapArea: ra.x - (rp.x + rp.width),
    } : null,
    latex: l ? {
      hidden: l.hidden, visivel: cl.visibility, transform: cl.transform, tx: tx(cl.transform),
      x: rl.x, w: rl.width, top: rl.y, h: rl.height, gapArea: ra.x - (rl.x + rl.width),
    } : null,
    barra: b ? { hidden: b.hidden, y: rb.y, h: rb.height } : null,
    animacoes,
    temTransicao: tem('transform', 'painel-esq'),
    temColuna: tem('grid-template-columns', 'app'),
    temLinha: tem('grid-template-rows', 'app'),
    temLatexTransform: tem('transform', 'painel-latex'),
    temLatexLeft: tem('left', 'painel-latex'),
  };
}"""


def instalar_medidor(pagina):
    pagina.evaluate("(fonte) => { window.__medirPaineis = (0, eval)('(' + fonte + ')'); }", MEDIR)


def medir(pagina):
    return pagina.evaluate("() => window.__medirPaineis()")


def clicar_e_medir(pagina, seletor):
    return pagina.evaluate("""(sel) => {
      document.querySelector(sel).click();
      return window.__medirPaineis();
    }""", seletor)


def perto(a, b, tolerancia=1.5):
    return abs(a - b) <= tolerancia


def preparar(navegador, reduced_motion='no-preference'):
    contexto = navegador.new_context(
        viewport={'width': 1500, 'height': 1000}, reduced_motion=reduced_motion,
        locale='pt-BR', timezone_id='America/Sao_Paulo',
    )
    pagina = contexto.new_page()
    erros = []
    pagina.on('pageerror', lambda erro: erros.append(str(erro)))
    pagina.route('**/api/status', lambda rota: rota.fulfill(
        status=200, content_type='application/json', body='{"projetos": false}'))
    pagina.goto(URL, wait_until='domcontentloaded')
    pagina.wait_for_selector('#ribbon-editor', timeout=60000)
    pagina.wait_for_selector('#paginas .papel', timeout=60000)
    pagina.wait_for_timeout(1400)
    instalar_medidor(pagina)
    return contexto, pagina, erros


def garantir_painel_esquerdo(pagina, aberto=True):
    estado = medir(pagina)
    if aberto and estado['painelEsq'] == 'recolhido':
        pagina.evaluate("document.querySelector('#abrir-painel-esq').click()")
    elif not aberto and estado['painelEsq'] != 'recolhido':
        pagina.evaluate("document.querySelector('#recolher-painel-esq').click()")
    pagina.wait_for_timeout(320)


def testo_desktop(navegador):
    contexto, pagina, erros = preparar(navegador)
    garantir_painel_esquerdo(pagina, True)
    inicial = medir(pagina)
    assert inicial['esq']['visivel'] == 'visible', inicial
    assert perto(inicial['esq']['tx'], 0), inicial['esq']
    assert perto(inicial['esq']['gapArea'], 0, 0.5), inicial['esq']
    assert inicial['latex']['hidden'] is True, inicial['latex']

    # --- painel esquerdo: recolher anima, termina oculto e a folha acompanha ---- 
    saida = clicar_e_medir(pagina, '#recolher-painel-esq')
    assert saida['painelEsq'] == 'recolhido', saida
    assert saida['temTransicao'] and saida['temColuna'], saida['animacoes']
    assert saida['esq']['visivel'] == 'visible', 'o painel sumiu antes da saída'
    pagina.wait_for_timeout(70)
    meio = medir(pagina)
    assert meio['esq']['visivel'] == 'visible', meio['esq']
    assert meio['esq']['tx'] is not None and meio['esq']['tx'] < -1, meio['esq']
    assert perto(meio['esq']['gapArea'], 0, 2), meio['esq']
    assert 52 < meio['areaX'] < inicial['areaX'] - 1, (meio['areaX'], inicial['areaX'])
    pagina.wait_for_function(
        "getComputedStyle(document.querySelector('.painel-esq')).visibility === 'hidden'", timeout=3000)
    fechado = medir(pagina)
    assert fechado['esq']['visivel'] == 'hidden', fechado['esq']
    assert perto(fechado['areaX'], 52, 0.5), fechado
    assert fechado['colunas'].startswith('52px 0px'), fechado['colunas']

    # --- painel esquerdo: abrir também anima e volta ao repouso -----------------
    abertura = clicar_e_medir(pagina, '#abrir-painel-esq')
    assert abertura['painelEsq'] != 'recolhido', abertura
    assert abertura['temTransicao'] and abertura['temColuna'], abertura['animacoes']
    assert abertura['esq']['visivel'] == 'visible', abertura['esq']
    pagina.wait_for_timeout(70)
    meio = medir(pagina)
    assert meio['esq']['tx'] is not None and meio['esq']['tx'] < -1, meio['esq']
    assert perto(meio['esq']['gapArea'], 0, 2), meio['esq']
    assert 52 < meio['areaX'] < inicial['areaX'] - 1, (meio['areaX'], inicial['areaX'])
    pagina.wait_for_function(
        "getComputedStyle(document.querySelector('.painel-esq')).transform === 'matrix(1, 0, 0, 1, 0, 0)'",
        timeout=3000)
    aberto = medir(pagina)
    assert aberto['esq']['visivel'] == 'visible', aberto['esq']
    assert perto(aberto['areaX'], inicial['areaX'], 0.5), aberto
    assert perto(aberto['esq']['gapArea'], 0, 0.5), aberto['esq']

    # --- toggles rápidos terminam no último estado ------------------------------
    for _ in range(4):
        pagina.evaluate("document.querySelector('#recolher-painel-esq').click()")
        pagina.wait_for_timeout(25)
        pagina.evaluate("document.querySelector('#abrir-painel-esq').click()")
        pagina.wait_for_timeout(25)
    pagina.evaluate("document.querySelector('#recolher-painel-esq').click()")
    pagina.wait_for_function(
        "getComputedStyle(document.querySelector('.painel-esq')).visibility === 'hidden'", timeout=3000)
    rapido = medir(pagina)
    assert rapido['painelEsq'] == 'recolhido', rapido
    assert rapido['esq']['visivel'] == 'hidden', rapido['esq']
    assert perto(rapido['areaX'], 52, 0.5), rapido
    garantir_painel_esquerdo(pagina, True)

    # --- LaTeX: abrir desliza o painel e a folha acompanha ----------------------
    latex = clicar_e_medir(pagina, '#modo-latex')
    assert latex['modoLatex'] == 'sim', latex
    assert latex['latex']['hidden'] is False and latex['latex']['visivel'] == 'visible', latex['latex']
    assert latex['barra']['hidden'] is False, latex['barra']
    assert latex['temLatexTransform'] and latex['temLatexLeft'], latex['animacoes']
    assert latex['temColuna'] and latex['temLinha'], latex['animacoes']
    pagina.wait_for_timeout(70)
    meio = medir(pagina)
    assert meio['latex']['hidden'] is False and meio['latex']['visivel'] == 'visible', meio['latex']
    assert meio['latex']['tx'] is not None and meio['latex']['tx'] < -1, meio['latex']
    assert perto(meio['latex']['gapArea'], 0, 2), meio['latex']
    altura_barra = float(meio['linhas'].split()[0].replace('px', ''))
    assert 0 < altura_barra < 44, meio['linhas']
    assert meio['painelEsq'] == 'recolhido', 'o modo LaTeX deve recolher o painel esquerdo'
    pagina.wait_for_function(
        """() => {
          const l = document.querySelector('.painel-latex');
          return !l.hidden && getComputedStyle(l).visibility === 'visible'
            && getComputedStyle(l).transform === 'matrix(1, 0, 0, 1, 0, 0)'
            && document.querySelector('.barra-folha-latex').getBoundingClientRect().height === 44;
        }""", timeout=3000)
    aberto = medir(pagina)
    assert aberto['latex']['w'] >= 280, aberto['latex']
    assert perto(aberto['latex']['gapArea'], 0, 0.5), aberto['latex']
    assert aberto['linhas'].startswith('44px'), aberto['linhas']
    assert perto(aberto['barra']['h'], 44, 0.5), aberto['barra']

    # --- LaTeX: fechar só esconde depois da transição ---------------------------
    fechando = clicar_e_medir(pagina, '#modo-latex')
    assert fechando['modoLatex'] == 'nao', fechando
    assert fechando['latex']['hidden'] is False, 'o [hidden] veio antes da saída'
    assert fechando['latex']['visivel'] == 'visible', fechando['latex']
    assert fechando['temLatexTransform'], fechando['animacoes']
    pagina.wait_for_timeout(70)
    meio = medir(pagina)
    assert meio['latex']['hidden'] is False and meio['latex']['visivel'] == 'visible', meio['latex']
    assert meio['latex']['tx'] is not None and meio['latex']['tx'] < -1, meio['latex']
    assert perto(meio['latex']['gapArea'], 0, 2), meio['latex']
    pagina.wait_for_function("document.querySelector('.painel-latex').hidden === true", timeout=3000)
    pagina.wait_for_timeout(320)
    fechado = medir(pagina)
    assert fechado['latex']['hidden'] is True, fechado['latex']
    assert fechado['latex']['visivel'] == 'hidden', fechado['latex']
    assert fechado['barra']['hidden'] is True, fechado['barra']
    assert perfis_ok(fechado, inicial), fechado

    # --- toggles rápidos do LaTeX -------------------------------------------------
    for _ in range(4):
        pagina.evaluate("document.querySelector('#modo-latex').click()")
        pagina.wait_for_timeout(25)
        pagina.evaluate("document.querySelector('#modo-latex').click()")
        pagina.wait_for_timeout(25)
    pagina.wait_for_timeout(400)
    rapido = medir(pagina)
    assert rapido['modoLatex'] == 'nao', rapido
    assert rapido['latex']['hidden'] is True and rapido['latex']['visivel'] == 'hidden', rapido['latex']
    assert rapido['painelEsq'] != 'recolhido', rapido
    assert perto(rapido['areaX'], inicial['areaX'], 1), rapido
    assert not erros, erros
    contexto.close()
    print('OK: painel esquerdo e Editor LaTeX deslizam ao abrir/fechar, folha acompanha e toggles rápidos fecham')


def perfis_ok(fechado, inicial):
    largura_esq = float(fechado['colunas'].split()[1].replace('px', ''))
    return (fechado['painelEsq'] != 'recolhido'
            and perto(fechado['areaX'], inicial['areaX'], 1)
            and perto(largura_esq, 280, 0.5))


def testo_reduced_motion(navegador):
    contexto, pagina, erros = preparar(navegador, reduced_motion='reduce')
    inicial = medir(pagina)
    assert inicial['duracao'] == '0ms', inicial['duracao']
    assert perto(inicial['areaX'], 332, 0.5), inicial

    fechado = clicar_e_medir(pagina, '#recolher-painel-esq')
    assert fechado['painelEsq'] == 'recolhido', fechado
    assert fechado['esq']['visivel'] == 'hidden', fechado['esq']
    assert perto(fechado['areaX'], 52, 0.5), fechado
    assert not fechado['temTransicao'] and not fechado['temColuna'], fechado['animacoes']

    aberto = clicar_e_medir(pagina, '#abrir-painel-esq')
    assert aberto['esq']['visivel'] == 'visible', aberto['esq']
    assert perto(aberto['esq']['tx'], 0), aberto['esq']

    latex = clicar_e_medir(pagina, '#modo-latex')
    assert latex['modoLatex'] == 'sim', latex
    assert latex['latex']['hidden'] is False and latex['latex']['visivel'] == 'visible', latex['latex']
    assert perto(latex['latex']['tx'], 0), latex['latex']
    assert perto(latex['barra']['h'], 44, 0.5), latex['barra']
    assert latex['linhas'].startswith('44px'), latex['linhas']
    assert not latex['temLatexTransform'], latex['animacoes']

    fechado = clicar_e_medir(pagina, '#modo-latex')
    assert fechado['modoLatex'] == 'nao', fechado
    assert fechado['latex']['hidden'] is True and fechado['latex']['visivel'] == 'hidden', fechado['latex']
    assert fechado['barra']['hidden'] is True, fechado['barra']
    assert not fechado['temLatexTransform'], fechado['animacoes']
    assert not erros, erros
    contexto.close()
    print('OK: prefers-reduced-motion fecha/abre instantaneamente, sem transições')


def main():
    with sync_playwright() as pw:
        navegador = pw.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
        testo_desktop(navegador)
        testo_reduced_motion(navegador)
        navegador.close()


main()
