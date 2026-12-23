#!/usr/bin/env python3
"""filepath: web/testes/check-rodape.py
Prova do RODAPÉ DE NOTAS nas duas composições do editor — irmão do
`check-campo.py`: sobe o `serve.py` sozinho, abre o editor no Chromium de
verdade e mede a folha desenhada, sem mock de DOM.

O que ele prova, em quatro frentes:

    1. PÉ DA PÁGINA  a nota de rodapé é desenhada no PÉ DA MANCHA (dentro das
                     margens), encostada na base — e não logo abaixo da última
                     linha do texto, no meio da página. Era o defeito: na
                     composição acadêmica a coluna de leitura virava `block`,
                     o `margin-top: auto` do `.rodape` não tinha espaço livre
                     para comer e a nota saía colada no texto.
    2. MARGEM        a nota não vaza da mancha (base da nota <= base da mancha)
                     e o texto não invade o filete (o paginador reserva a
                     altura do rodapé).
    3. FILETE (ABNT) no perfil acadêmico (TG ITA) o filete tem 50 mm exatos e
                     começa na margem esquerda — o material de regras do ITA
                     não trata do assunto, então vale a NBR 14724: "separadas
                     do texto por um espaço simples de entrelinhas e por filete
                     de 5 cm, a partir da margem esquerda". No artbook (livro)
                     ele continua sendo 0,35 da coluna, como o
                     `\\footnoterulewidth` da classe.
    4. BADGE         o texto da nota começa depois do badge (8pt + 3pt, o
                     `\\footerbadgegap` da classe), sem encostar no círculo.

Uso:
    ./web/testes/check-rodape.py
    CHROME=/usr/bin/chromium ./web/testes/check-rodape.py --porta 8804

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
FLAGS = ['--no-sandbox']

# Tolerâncias em milímetros (a folha é medida em mm, já dividida pelo zoom).
TOL_PE = 0.6          # a base da nota tem de bater com a base da mancha
TOL_FILETE = 0.4      # a largura do filete da ABNT (50 mm)
TOL_MARGEM = 0.4      # onde o filete começa (a margem esquerda)
VAO_BADGE = 3.5       # pt(11) = 3,88 mm; sem o vão sobram 8pt = 2,82 mm

# O filete do artbook é 0,35 da coluna de leitura: 32,8 mm em uma folha e
# 32,2 mm no lado a lado. O valor do meio serve aos dois com TOL_FILETE.
FILETE_ARTBOOK = 32.5

# A folha, em milímetros, com o zoom do editor já desfeito. A régua do filete e
# o badge são lidos como caixas; o texto da nota é um `inline` de várias linhas,
# então a borda esquerda dele é a própria indentação pendente.
MEDIR = """() => {
  const raiz = getComputedStyle(document.documentElement);
  const papel = document.querySelector('.papel');
  if (!papel) return { erro: 'nenhuma folha desenhada' };
  const pxPorMm = papel.getBoundingClientRect().height / parseFloat(raiz.getPropertyValue('--papel-h'));
  const mm = (v) => v / pxPorMm;
  const caixa = (el) => el.getBoundingClientRect();
  const papelCaixa = caixa(papel);
  const rel = (v, base) => mm(v - base);
  const rodapes = [];
  papel.querySelectorAll('.rodape').forEach((rod) => {
    const col = rod.parentElement;
    const mancha = papel.querySelector('.mancha');
    const regua = rod.querySelector('.regua');
    const nota = rod.querySelector('.nota');
    const badge = nota && nota.querySelector('.badge');
    const texto = nota && nota.querySelector('.texto');
    const fluxo = col.querySelector('.fluxo');
    const ultimo = fluxo && fluxo.lastElementChild;
    rodapes.push({
      manchaTopo: rel(caixa(mancha).top, papelCaixa.top),
      manchaBase: rel(caixa(mancha).bottom, papelCaixa.top),
      margemEsq: rel(caixa(mancha).left, papelCaixa.left),
      colunaLargura: mm(caixa(col).width),
      rodapeTopo: rel(caixa(rod).top, papelCaixa.top),
      rodapeBase: rel(caixa(rod).bottom, papelCaixa.top),
      reguaTopo: rel(caixa(regua).top, papelCaixa.top),
      reguaEsq: rel(caixa(regua).left, papelCaixa.left),
      reguaLargura: mm(caixa(regua).width),
      notaEsq: rel(caixa(nota).left, papelCaixa.left),
      textoEsq: rel(caixa(texto).left, papelCaixa.left),
      badgeDir: rel(caixa(badge).right, papelCaixa.left),
      blocoBase: ultimo ? rel(caixa(ultimo).bottom, papelCaixa.top) : null,
      texto: (texto ? texto.innerText : '').trim().slice(0, 70),
    });
  });
  return {
    perfil: document.documentElement.dataset.perfilDocumento,
    composicao: document.documentElement.dataset.composicao,
    manchaAltura: (() => { const m = papel.querySelector('.mancha'); return m ? mm(caixa(m).height) : null; })(),
    rodapes,
  };
}"""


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
    raise SystemExit(f'check-rodape.py: o servidor não subiu na porta {porta}')


def conferir(porta: int) -> list[str]:
    from playwright.sync_api import sync_playwright

    problemas: list[str] = []
    chrome = os.environ.get('CHROME', CHROME_PADRAO)
    with sync_playwright() as p:
        navegador = p.chromium.launch(executable_path=chrome, args=FLAGS)
        pg = navegador.new_page(viewport={'width': 1700, 'height': 1100})
        erros: list[str] = []
        pg.on('pageerror', lambda e: erros.append(str(e)))
        pg.on('dialog', lambda d: d.accept())
        pg.goto(f'http://127.0.0.1:{porta}/', wait_until='load')
        pg.wait_for_selector('.papel', timeout=20000)
        # O exemplo TG ITA sobre palmeiras contém uma nota de rodapé.
        pg.evaluate("document.querySelector('#exemplo').click()")
        pg.wait_for_selector('.rodape', timeout=20000)

        for perfil, academico in (('artbook', False), ('tg-ita', True)):
            pg.evaluate(
                """(id) => {
                    const s = document.querySelector('#estilo-documento');
                    s.value = id;
                    s.dispatchEvent(new Event('change', { bubbles: true }));
                }""",
                perfil,
            )
            pg.wait_for_function(
                "(id) => document.documentElement.dataset.perfilDocumento === id "
                "&& document.querySelector('.rodape')",
                arg=perfil, timeout=20000,
            )
            pg.wait_for_timeout(600)
            dados = pg.evaluate(MEDIR)
            if dados.get('erro'):
                problemas.append(f'{perfil}: {dados["erro"]}')
                continue
            problemas += julgar(perfil, academico, dados)

        if erros:
            problemas.append(f'erros de página: {erros[:3]}')
        navegador.close()
    return problemas


def julgar(perfil: str, academico: bool, dados: dict) -> list[str]:
    """As contas da prova. Devolve a lista de problemas (vazia quando passa)."""
    problemas: list[str] = []
    rodapes = dados['rodapes']
    if not rodapes:
        return [f'{perfil}: o documento de prova não desenhou nota de rodapé — nada foi medido']
    if dados['composicao'] != ('uma-coluna' if academico else 'duas-colunas'):
        problemas.append(f'{perfil}: composição {dados["composicao"]} inesperada')

    for i, r in enumerate(rodapes, 1):
        onde = f'{perfil} (nota {i}: "{r["texto"][:40]}…")'
        # 1. Pé da página: a nota encosta na base da mancha.
        desvio = r['rodapeBase'] - r['manchaBase']
        if abs(desvio) > TOL_PE:
            problemas.append(
                f'{onde}: a nota NÃO está no pé da página — base {r["rodapeBase"]:.1f} mm, '
                f'base da mancha {r["manchaBase"]:.1f} mm (diferença {desvio:+.1f} mm)'
            )
        # 2. Dentro das margens: nem acima do topo, nem abaixo da base.
        if r['rodapeTopo'] < r['manchaTopo'] - TOL_PE:
            problemas.append(f'{onde}: a nota subiu acima do topo da mancha')
        if r['rodapeBase'] > r['manchaBase'] + TOL_PE:
            problemas.append(f'{onde}: a nota vazou para fora da margem inferior')
        # O texto não pode invadir o filete (o paginador reserva a altura do rodapé).
        if r['blocoBase'] is not None and r['blocoBase'] > r['reguaTopo'] + TOL_PE:
            problemas.append(
                f'{onde}: o texto invade a nota — último bloco em {r["blocoBase"]:.1f} mm, '
                f'filete em {r["reguaTopo"]:.1f} mm'
            )
        # 4. Badge: 8pt de círculo + 3pt de vão = os 11pt da indentação pendente.
        vao = r['textoEsq'] - r['notaEsq']
        if vao < VAO_BADGE:
            problemas.append(
                f'{onde}: o texto da nota encosta no badge — começa a {vao:.2f} mm '
                f'da borda (esperado >= {VAO_BADGE} mm = 8pt de badge + 3pt de vão)'
            )
        if r['badgeDir'] > r['textoEsq'] + 0.15:
            problemas.append(f'{onde}: o badge invade o texto da nota')

        # 3. Filete: 5 cm da ABNT no acadêmico; 0,35 da coluna no artbook.
        if academico:
            if abs(r['reguaLargura'] - 50) > TOL_FILETE:
                problemas.append(
                    f'{onde}: filete de {r["reguaLargura"]:.1f} mm — a ABNT (NBR 14724) pede 5 cm'
                )
            if abs(r['reguaEsq'] - r['margemEsq']) > TOL_MARGEM:
                problemas.append(
                    f'{onde}: o filete não começa na margem esquerda — começa a '
                    f'{r["reguaEsq"]:.1f} mm, margem em {r["margemEsq"]:.1f} mm'
                )
        else:
            esperado = 0.35 * r['colunaLargura']
            if abs(r['reguaLargura'] - esperado) > TOL_FILETE:
                problemas.append(
                    f'{onde}: filete de {r["reguaLargura"]:.1f} mm — no artbook ele é '
                    f'0,35 da coluna ({esperado:.1f} mm)'
                )
    return problemas


def main() -> int:
    ap = argparse.ArgumentParser(description='Prova do rodapé de notas no editor.')
    ap.add_argument('--porta', type=int, default=8804, help='porta do serve.py (padrão 8804)')
    args = ap.parse_args()

    servidor = subir_servidor(args.porta)
    try:
        problemas = conferir(args.porta)
    finally:
        servidor.terminate()

    if problemas:
        print('RODAPÉ DE NOTAS REPROVADO:')
        for p in problemas:
            print(f'  - {p}')
        return 1
    print('RODAPÉ DE NOTAS OK — no pé da mancha nas duas composições, filete de 5 cm '
          '(ABNT) no acadêmico e badge com o vão da classe.')
    return 0


if __name__ == '__main__':
    sys.exit(main())
