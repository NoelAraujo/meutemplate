#!/usr/bin/env python3
"""Sondas de cascata para componentes UI da Fase 5.

Não congela CSS, não captura pixels nem executa o gesto de arrastar. A fixture
fora da tela reproduz hierarquias verificadas em editor.html e editar-com-ia.mts.
Os estados de foco vêm de campos reais paginados; data-arrasto=1, menu de fonte,
estados de citação e classes de revisão são aplicados para sondar a cascata. A
tabela é alvo real; o bloco de código serve só para sondar colisões de
foco/arrasto e não é candidato da ferramenta de revisão.

Uso:
  python3 frontend/tests/css-componentes.browser.py capturar --saida testes/css-camadas/componentes-antes-fase5
  python3 frontend/tests/css-componentes.browser.py comparar A B
"""
import argparse
import hashlib
import importlib.util
import json
import os
import subprocess
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

AQUI = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('css_camadas_base', AQUI / 'css-camadas.browser.py')
base = importlib.util.module_from_spec(spec)
spec.loader.exec_module(base)
RAIZ, CHROME = base.RAIZ, base.CHROME

FIXTURE = r'''
<div id="css-componentes-fixture" aria-hidden="true" style="position:fixed;left:-20000px;top:0;width:760px;z-index:-1;pointer-events:none">
  <section class="modal modal-projetos">
    <div class="modal-conteudo">
      <div class="modal-topo"><div><h2>Fixture de componentes</h2>
        <p class="modal-sub">Subtítulo usado para provar a margem no contexto real de modal.</p>
        <p class="modal-dica">Dica auxiliar.</p>
        <p class="projetos-onde-linha"><span>Salvando em</span><code>projetos/</code><span class="projetos-onde-nota">autosave</span></p>
      </div></div>
      <p class="modal-aviso">Aviso de validação.</p>
      <p class="nome-previa">prévia-de-arquivo.artbook</p>
      <p class="nome-erro">Nome inválido.</p>
      <div class="ia-modal"><section class="modal-conteudo"><div class="ia-corpo">
        <p class="ia-medida ia-contexto-alto">Estimativa de tokens alta.</p>
        <p class="ia-passo">Passos de uso do pacote.</p>
        <label class="ia-confirmacao"><input type="checkbox"> Confirmo a alteração.</label>
        <article class="ia-mudanca ia-antes"><p>Texto que será alterado.</p></article>
      </div></section></div>
    </div>
  </section>
  <aside class="rv-popover"><button type="button">Fechar revisão</button></aside>
  <div class="sugerir-barra"><button type="button">Sugerir</button></div>
  <span class="rv-mark">Marca de revisão para sonda de movimento.</span>
</div>'''

PROPS = ['display', 'marginTop', 'marginRight', 'marginBottom', 'marginLeft',
         'color', 'backgroundColor', 'alignItems', 'textAlign', 'fontFamily',
         'fontSize', 'fontWeight', 'fontStyle', 'lineHeight', 'zIndex', 'transitionProperty',
         'transitionDuration', 'outlineStyle', 'outlineWidth', 'outlineColor',
         'outlineOffset', 'borderColor']
TARGETS = {
    'modal-sub': '#css-componentes-fixture .modal-sub',
    'modal-dica': '#css-componentes-fixture .modal-dica',
    'projetos-onde-linha': '#css-componentes-fixture .projetos-onde-linha',
    'modal-aviso': '#css-componentes-fixture .modal-aviso',
    'nome-previa': '#css-componentes-fixture .nome-previa',
    'nome-erro': '#css-componentes-fixture .nome-erro',
    'ia-medida': '#css-componentes-fixture .ia-medida',
    'ia-passo': '#css-componentes-fixture .ia-passo',
    'ia-confirmacao': '#css-componentes-fixture .ia-confirmacao',
    'ia-mudanca-p': '#css-componentes-fixture .ia-mudanca p',
}

MOTION_PROPS = ['animationName', 'animationDuration', 'transitionProperty',
                'transitionDuration', 'scrollBehavior']

JS_CAPTURE = r'''(tema) => {
  const props = %s;
  const css = (el) => {
    if (!el) return null;
    const s = getComputedStyle(el), o = {};
    for (const p of props) o[p] = s[p];
    return o;
  };
  const pick = (sel) => css(document.querySelector(sel));
  const campo = document.querySelector('#paginas .bloco [data-campo]') || document.querySelector('#paginas [data-campo]');
  const bloco = campo?.closest('.bloco');
  const paragrafo = document.querySelector('#paginas .par[data-campo]');
  const after = bloco ? getComputedStyle(bloco, '::after') : null;
  const fontes = document.querySelector('#fmt-barra [aria-controls="fmt-fontes"]');
  const menuFontes = document.querySelector('#fmt-fontes');
  const probe = document.querySelector('#css-componente-fonte-probe');
  const root = document.documentElement;
  return {
    tema,
    components: Object.fromEntries(Object.entries(%s).map(([k, sel]) => [k, pick(sel)])),
    paginated: {
      campo: css(campo), bloco: css(bloco), blocoAfterDisplay: after?.display ?? null,
      paragrafo: css(paragrafo), paragrafoFocado: document.activeElement === paragrafo,
      blocoFocado: !!bloco?.matches(':focus-within'),
      arrasto: css(document.querySelector('#css-arrasto-probe')),
    },
    overlays: {
      sugestaoSelecaoDisplay: pick('#css-sugerir-probe')?.display ?? null,
      sugestaoHidden: document.querySelector('#css-sugerir-probe')?.hidden ?? null,
      fonteMenuSeletorAtivo: root.matches(':has(#fmt-barra [aria-controls=\"fmt-fontes\"][aria-expanded=\"true\"])'),
      fmtBarraZIndex: pick('#fmt-barra')?.zIndex ?? null,
    },
    movimentoReducido: Object.fromEntries(['.rv-popover', '.rv-mark', '.sugerir-barra button'].map(sel => {
      const el = document.querySelector('#css-componentes-fixture ' + sel);
      if (!el) return [sel, null];
      const s = getComputedStyle(el), o = {};
      for (const p of %s) o[p] = s[p];
      return [sel, o];
    })),
    fontes: {
      attr: root.dataset.fontesInline || '',
      heros: css(probe?.querySelector('[data-fonte-inline="heros"]')),
      roman: css(probe?.querySelector('[data-fonte-inline="roman"]')),
      sans: css(probe?.querySelector('[data-fonte-inline="sans"]')),
      seletorDisplay: css(fontes)?.display ?? null,
      menuDisplay: css(menuFontes)?.display ?? null,
    },
    fixture: 'hierarquia DOM em fixture isolada; estados foco/menu/arrasto descritos no manifesto',
  };
}''' % (json.dumps(PROPS), json.dumps(TARGETS), json.dumps(MOTION_PROPS))

CITACAO_JS = r'''(id) => {
  const el = document.getElementById(id);
  if (!el) return null;
  const s = getComputedStyle(el);
  return {
    classe: el.className.toString(), status: el.classList.contains('revisao-citacao-ok') ? 'ok' : 'pendente',
    outlineStyle: s.outlineStyle, outlineWidth: s.outlineWidth,
    outlineColor: s.outlineColor, outlineOffset: s.outlineOffset,
    focusWithin: el.matches(':focus-within'), hover: el.matches(':hover'),
    arrasto: el.getAttribute('data-arrasto') || '',
  };
}'''


def preparar_sem_congelar(page, perfil='artbook'):
    page.evaluate("""doc => localStorage.setItem('artbook-doc-v2', JSON.stringify(doc))""", base.documento(perfil))
    page.reload()
    base.esperar_estavel(page)
    page.evaluate('() => { document.activeElement?.blur?.(); window.getSelection()?.removeAllRanges(); }')
    page.wait_for_timeout(150)


def configurar_fixture(page):
    page.evaluate("""html => {
      document.body.insertAdjacentHTML('beforeend', html);
      const probe = document.createElement('div'); probe.id = 'css-componente-fonte-probe';
      probe.innerHTML = '<span data-fonte-inline="heros">Heros</span> <span data-fonte-inline="roman">Roman</span> <span data-fonte-inline="sans">Sans</span>';
      document.querySelector('#css-componentes-fixture').append(probe);
      const bar = document.querySelector('#fmt-barra');
      if (bar) {
        const button = document.createElement('button'); button.type = 'button';
        button.setAttribute('aria-controls', 'fmt-fontes'); button.setAttribute('aria-expanded', 'true'); button.textContent = 'Fonte';
        bar.append(button);
        const menu = document.createElement('div'); menu.id = 'fmt-fontes'; menu.className = 'fmt-fontes'; menu.setAttribute('role', 'group');
        menu.innerHTML = '<button type="button">Roman</button>'; bar.append(menu);
      }
      const selecao = document.createElement('div'); selecao.className = 'sugerir-selecao'; selecao.id = 'css-sugerir-probe';
      selecao.textContent = 'seleção simulada'; document.body.append(selecao);
    }""", FIXTURE)


def sondar(page, tema):
    page.evaluate("""tema => {
      const root = document.documentElement;
      if (tema === 'escuro') root.dataset.tema = 'escuro'; else delete root.dataset.tema;
      root.dataset.fontesInline = 'sim';
      const bar = document.querySelector('#fmt-barra'); if (bar) bar.hidden = false;
      const menu = document.querySelector('#fmt-fontes'); if (menu) menu.hidden = false;
      document.querySelectorAll('#fmt-barra [aria-controls="fmt-fontes"]').forEach(btn => btn.setAttribute('aria-expanded', 'true'));
      const campo = document.querySelector('#paginas .bloco [data-campo]') || document.querySelector('#paginas [data-campo]');
      const bloco = campo?.closest('.bloco');
      const paragrafo = document.querySelector('#paginas .par[data-campo]');
      const anterior = document.querySelector('#css-arrasto-probe');
      anterior?.removeAttribute('id'); anterior?.removeAttribute('data-arrasto');
      if (bloco) { bloco.id = 'css-arrasto-probe'; bloco.dataset.arrasto = '1'; }
      campo?.blur(); paragrafo?.blur();
    }""", tema)
    estados = {'arrasto-simulado': page.evaluate(JS_CAPTURE, tema)}
    page.evaluate("""() => {
      document.querySelector('#css-arrasto-probe')?.removeAttribute('data-arrasto');
      document.querySelector('#paginas .par[data-campo]')?.focus();
    }""")
    estados['paragrafo-focado'] = page.evaluate(JS_CAPTURE, tema)
    page.evaluate("""() => document.querySelector('#paginas .bloco [data-campo]')?.focus()""")
    estados['bloco-focado'] = page.evaluate(JS_CAPTURE, tema)
    for fonte in ('sim', 'nao'):
        page.evaluate("""fonte => {
          document.documentElement.dataset.fontesInline = fonte;
          const menu = document.querySelector('#fmt-fontes');
          if (menu) menu.hidden = false;
          const bar = document.querySelector('#fmt-barra'); if (bar) bar.hidden = false;
          document.querySelector('#fmt-barra [aria-controls="fmt-fontes"]')?.setAttribute('aria-expanded', 'true');
        }""", fonte)
        estados[f'fontes-{fonte}'] = page.evaluate(JS_CAPTURE, tema)
    page.evaluate("""() => {
      const btn = document.querySelector('#fmt-barra [aria-controls="fmt-fontes"]');
      btn?.setAttribute('aria-expanded', 'false');
      document.querySelectorAll('#fmt-barra #fmt-fontes').forEach(menu => { menu.hidden = true; });
      document.querySelectorAll('#fmt-barra [aria-controls=\"fmt-fontes\"]').forEach(btn => btn.setAttribute('aria-expanded', 'false'));
      const bar = document.querySelector('#fmt-barra'); if (bar) bar.hidden = true;
      document.documentElement.dataset.fontesInline = 'sim';
    }""")
    estados['fontes-sim-menu-fechado'] = page.evaluate(JS_CAPTURE, tema)
    return estados


def sondar_citacoes(page):
    """Sinaliza dois nós reais; o estado de citação é aplicado só para medir a cascata."""
    alvos = {
        # Alvo aceito pelo mapa real de revisão de citações.
        'objeto-tabela-real': '#paginas figure.tabela[data-label-editable][data-id][data-nome]',
        # Bloco de código real: status de citação artificial para testar colisões
        # com .bloco:focus-within e [data-arrasto], não é candidato da ferramenta.
        'bloco-codigo-colisao': '#paginas .bloco-codigo.bloco',
    }
    ids = {}
    for nome, seletor in alvos.items():
        ids[nome] = f'css-revisao-{nome}'
        page.evaluate("""([seletor, id]) => {
          const el = document.querySelector(seletor);
          if (!el) return;
          el.id = id;
        }""", [seletor, ids[nome]])

    estados = {}
    for nome, id in ids.items():
        if not page.locator(f'#{id}').count():
            estados[nome] = {'ausente': True}
            continue
        for status in ('revisao-citacao-ok', 'revisao-citacao-pendente'):
            for estado in ('sem-foco', 'foco-campo', 'hover', 'arrasto'):
                page.evaluate("""([id, status, estado]) => {
                  const el = document.getElementById(id);
                  el.classList.remove('revisao-citacao-ok', 'revisao-citacao-pendente');
                  el.classList.add(status);
                  el.removeAttribute('data-arrasto');
                  document.activeElement?.blur?.();
                  if (estado === 'arrasto') el.setAttribute('data-arrasto', '1');
                  if (estado === 'foco-campo') el.querySelector('[data-campo], [contenteditable="true"]')?.focus();
                }""", [id, status, estado])
                if estado in ('sem-foco', 'foco-campo', 'arrasto'):
                    page.mouse.move(0, 0)
                if estado == 'hover':
                    page.locator(f'#{id}').hover()
                estados[f'{nome}/{status}/{estado}'] = page.evaluate(CITACAO_JS, id)
        page.evaluate("""id => {
          const el = document.getElementById(id);
          el?.classList.remove('revisao-citacao-ok', 'revisao-citacao-pendente');
          el?.removeAttribute('data-arrasto');
          el?.removeAttribute('id');
          document.activeElement?.blur?.();
        }""", id)
    page.mouse.move(0, 0)
    return estados


def sondar_movimento_reduzido(page):
    # Preferência emulada pelo navegador; nenhum CSS é injetado para congelar animações.
    page.emulate_media(reduced_motion='reduce')
    resultado = page.evaluate("""() => {
      const props = %s;
      return Object.fromEntries(['.rv-popover', '.rv-mark', '.sugerir-barra button'].map(sel => {
        const el = document.querySelector('#css-componentes-fixture ' + sel);
        if (!el) return [sel, null];
        const s = getComputedStyle(el), o = {};
        for (const p of props) o[p] = s[p];
        return [sel, o];
      }));
    }""" % json.dumps(MOTION_PROPS))
    page.emulate_media(reduced_motion='no-preference')
    return resultado


def capturar(saida):
    saida.mkdir(parents=True, exist_ok=True)
    servidor, log, url = base.abrir_servidor()
    rev = subprocess.run(['git', 'rev-parse', 'HEAD'], cwd=RAIZ, capture_output=True, text=True).stdout.strip()
    sujo = subprocess.run(['git', 'status', '--porcelain', '--', 'frontend/css', 'frontend/svelte', 'frontend/src', 'frontend/index.html'], cwd=RAIZ, capture_output=True, text=True).stdout.strip()
    meta = {
        'rev': rev, 'arvore_suja': sujo.splitlines(), 'chrome': CHROME,
        'medicao': 'getComputedStyle sem congelamento CSS global; sem PNG',
        'fixture': 'modal baseado em editor.html e editar-com-ia.mts, fora da tela; o fluxo de modal/interação não foi aberto',
        'estados': {'paragrafo-focado': 'parágrafo contenteditable real focado', 'bloco-focado': 'campo de código contenteditable real focado dentro de .bloco', 'arrasto-simulado': 'data-arrasto=1 em bloco real, sem foco e sem gesto de arrastar', 'fontes-sim': 'menu de fonte simulado aberto e data-fontes-inline=sim', 'fontes-nao': 'menu de fonte simulado aberto e data-fontes-inline=nao', 'fontes-sim-menu-fechado': 'menu simulado fechado, permissão mantida'},
        'citacoes': {
            'objeto-tabela-real': 'figure.tabela com data-label-editable real; classes ok/pendente atribuídas apenas para medir estilos, não derivadas de avaliação de citações',
            'bloco-codigo-colisao': 'bloco .bloco-codigo real; classes artificiais para medir colisões com foco/arrasto, não é candidato da ferramenta de revisão',
            'estados': 'sem-foco, foco-campo, hover real via mouse e data-arrasto=1 aplicado sem executar gesto',
        },
        'movimento_reduzido': 'page.emulate_media(reduced_motion=reduce) mede rv-popover, rv-mark e botão sugerir-barra em fixture; sem stylesheet de congelamento',
    }
    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=CHROME, args=['--no-sandbox', '--font-render-hinting=none'], headless=True)
            meta['versao_navegador'] = browser.version
            context = browser.new_context(viewport={'width': 1500, 'height': 1100}, reduced_motion='no-preference', locale='pt-BR', timezone_id='America/Sao_Paulo')
            page = context.new_page()
            erros = []
            page.on('pageerror', lambda e: erros.append(str(e)))
            page.goto(url)
            preparar_sem_congelar(page)
            configurar_fixture(page)
            meta['perfis'] = {}
            for tema in ('claro', 'escuro'):
                meta['perfis'][tema] = sondar(page, tema)
                meta['perfis'][tema]['citacoes'] = sondar_citacoes(page)
            meta['movimento_reduzido'] = sondar_movimento_reduzido(page)
            meta['erros_pagina'] = erros
            context.close()
            browser.close()
    finally:
        servidor.kill(); log.close()
    (saida / 'manifesto.json').write_text(json.dumps(meta, indent=2, ensure_ascii=False, sort_keys=True))
    total_citacoes = sum(len(i.get('citacoes', {})) for i in meta['perfis'].values())
    print(f"Manifesto gravado: {saida / 'manifesto.json'}; 12 estados base/tema; {total_citacoes} sondas de revisão; movimento reduzido")


def comparar(a, b):
    ma = json.loads((a / 'manifesto.json').read_text())
    mb = json.loads((b / 'manifesto.json').read_text())
    if ma['perfis'] == mb['perfis']:
        print(f"✅ estilos computados iguais ({ma['rev'][:8]} × {mb['rev'][:8]})")
        return
    paths = []
    def walk(x, y, path=''):
        if isinstance(x, dict) and isinstance(y, dict):
            for k in sorted(set(x) | set(y)):
                if k not in x or k not in y: paths.append(f'{path}/{k}: campo ausente'); continue
                walk(x[k], y[k], f'{path}/{k}')
        elif x != y:
            paths.append(f'{path}: {x!r} → {y!r}')
    walk(ma['perfis'], mb['perfis'])
    print('\n'.join('❌ ' + p for p in paths))
    print(f"\n{len(paths)} divergência(s) de estilo computado")
    raise SystemExit(1)


def main():
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest='cmd', required=True)
    c = sub.add_parser('capturar'); c.add_argument('--saida', required=True, type=Path)
    k = sub.add_parser('comparar'); k.add_argument('a', type=Path); k.add_argument('b', type=Path)
    args = ap.parse_args()
    if args.cmd == 'capturar': capturar(args.saida.resolve())
    else: comparar(args.a.resolve(), args.b.resolve())

if __name__ == '__main__': main()
