#!/usr/bin/env python3
"""Capturas de referência da migração para `@layer` (PLANO-CAMADAS-CSS.md).

A migração não pode mudar pixel: este script fotografa cada perfil do catálogo
nos mesmos cenários antes e depois, e compara as duas rodadas.

Cenários por perfil:
  • desktop-uma   — 1500 × 1100, uma página por vez (viewport + 3 primeiras folhas)
  • desktop-duas  — 1500 × 1100, duas páginas lado a lado (idem)
  • mobile        — 390 × 844, toque, DPR 2 (viewport)
  • impressao     — PDF da 1ª página (`page.pdf`), rasterizado com `pdftoppm`

Uso (da raiz do repo; sobe o próprio Vite numa porta livre):
    python3 frontend/tests/css-camadas.browser.py capturar --saida testes/css-camadas/fase0
    python3 frontend/tests/css-camadas.browser.py comparar testes/css-camadas/fase0 testes/css-camadas/fase1

`capturar` também aceita `--perfis artbook,tese-ita` para rodar só alguns.
`comparar` sai com 1 se alguma imagem divergir e grava `diff-*.png` ao lado.
"""
import argparse
import hashlib
import json
import os
import shutil
import socket
import subprocess
import sys
import tempfile
import time
import urllib.request
from pathlib import Path

from playwright.sync_api import sync_playwright

FRONTEND = Path(__file__).resolve().parents[1]
RAIZ = FRONTEND.parent
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')

# Ordem do catálogo (`perfis/documento.mts`). `academico` não é perfil: é a folha
# que USP, pôsteres e página limpa carregam por baixo da própria.
PERFIS = [
    'artbook', 'pagina-limpa', 'pagina-duas-colunas',
    'tg-ita', 'tese-ita', 'tcc-unip', 'tese-unifesp',
    'usp-ifsc', 'usp-ifsc-en', 'fapesp-regular', 'fapesp-bolsas',
    'poster-classico', 'poster-modular', 'poster-editorial', 'poster-dados',
]

PARAGRAFO = ('A camada decide quem vence antes da especificidade: por isso a '
             'migração começa por fotografar o resultado e só depois mexe na '
             'ordem. Este parágrafo é longo o bastante para quebrar em várias '
             'linhas, hifenizar e justificar na coluna de leitura. ')

CODIGO = ('def soma(a, b):\n'
          '    # linha longa para cobrir a quebra de código na impressão\n'
          '    return a + b\n')


def bloco(i, tipo, dados, coluna=None):
    b = {'id': f'css-{i}', 'tipo': tipo, 'dados': dados}
    if coluna:
        b['coluna'] = coluna
    return b


def documento(perfil):
    """Um documento fixo que passa pelos blocos com CSS próprio."""
    blocos = [
        bloco(1, 'capitulo', {'numero': '', 'prefixo': '', 'titulo': 'Camadas de estilo'}),
        bloco(2, 'paragrafo', {'texto': PARAGRAFO * 2}),
        bloco(3, 'secao', {'titulo': 'Ordem da cascata'}),
        bloco(4, 'paragrafo', {'texto': PARAGRAFO + 'Com *ênfase*, **negrito** e $k = 2\\pi/\\lambda$ em linha.'}),
        bloco(5, 'lista', {'marcada': 'sim', 'itens': 'Base\nTema\nComponentes\nBancada\nPerfis\nUtilidades'}),
        bloco(6, 'citacao', {'texto': 'Regras sem camada vencem as regras em camadas.', 'autor': 'CSS Cascade 5'}),
        bloco(7, 'nota-lateral', {'titulo': 'Nota', 'corpo': 'Com !important a ordem das camadas se inverte.'}, 'nota'),
        bloco(8, 'subsecao', {'titulo': 'Código e equação'}),
        bloco(9, 'codigo', {'linguagem': 'python', 'titulo': 'Soma', 'codigo': CODIGO,
                            'credito': 'Fonte: o autor.', 'quebra': 'sim'}),
        bloco(10, 'equacao', {'latex': 'E = mc^2', 'numerada': 'sim', 'etiqueta': 'eq:energia'}),
        bloco(11, 'tabela', {'legenda': 'Camadas propostas', 'credito': 'Fonte: o autor.',
                             'etiqueta': 'tab:camadas', 'listrada': True,
                             'tabela': {'linhas': [['Camada', 'Conteúdo'],
                                                   ['base', 'artbook.css'],
                                                   ['perfis', 'tese-ita.css, tcc-unip.css'],
                                                   ['utilidades', '@media print']]}}),
        bloco(12, 'secao', {'titulo': 'Fechamento'}),
        bloco(13, 'paragrafo', {'texto': PARAGRAFO * 3}),
    ]
    return {
        'blocks': blocos,
        'literal': False, 'nocite': False,
        'estilo': {'id': perfil, 'versao': 1},
        'metadadosAcademicos': {},
    }


# Estilo só da captura: some com o cursor piscando e com transições que o
# `reduced_motion` não alcança. Igual nas duas rodadas, então não mascara nada.
CONGELAR = """
*, *::before, *::after { caret-color: transparent !important;
  transition: none !important; animation: none !important; }
"""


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
    for _ in range(200):
        try:
            urllib.request.urlopen(url, timeout=.3).close()
            return servidor, log, url
        except OSError:
            time.sleep(.1)
    log.seek(0)
    servidor.kill()
    raise RuntimeError(log.read().decode())


def esperar_estavel(page, janela_ms=900, limite_ms=20000):
    """Espera fontes e paginação pararem de mexer na folha."""
    page.wait_for_function('window.__artbook && document.querySelector("#paginas .papel")',
                           timeout=limite_ms)
    page.evaluate('document.fonts.ready.then(() => true)')
    inicio = time.monotonic()
    anterior, desde = None, time.monotonic()
    while (time.monotonic() - inicio) * 1000 < limite_ms:
        atual = page.evaluate("""() => {
            const p = document.querySelector('#paginas');
            return [document.querySelectorAll('#paginas .papel').length,
                    p ? p.innerHTML.length : 0, document.fonts.status];
        }""")
        if atual != anterior:
            anterior, desde = atual, time.monotonic()
        elif (time.monotonic() - desde) * 1000 >= janela_ms:
            return
        page.wait_for_timeout(150)
    raise TimeoutError('a folha não estabilizou')


def preparar(page, perfil, pares):
    page.evaluate("""([doc, pares]) => {
        localStorage.setItem('artbook-doc-v2', JSON.stringify(doc));
        localStorage.setItem('meutemplate-paginas-pares-v1', pares);
    }""", [documento(perfil), pares])
    page.reload()
    page.add_style_tag(content=CONGELAR)
    esperar_estavel(page)
    page.evaluate('() => { document.activeElement?.blur?.(); window.getSelection()?.removeAllRanges(); }')
    page.mouse.move(0, 0)
    page.wait_for_timeout(200)


# O ícone da marca recebe `--grupo-fundo` de forma assíncrona e varia na
# suavização entre rodadas (21 × 15 px). Fica mascarado nas capturas de tela
# inteira; a cor dele não é decidida por camada nenhuma desta migração.
INSTAVEIS = ['.barra-marca-icone']


def tela(page, caminho):
    page.screenshot(path=str(caminho), animations='disabled',
                    mask=[page.locator(s) for s in INSTAVEIS], mask_color='#ff00ff')


def fotografar_folhas(page, pasta, prefixo, quantas=3):
    folhas = page.locator('#paginas .papel')
    total = min(folhas.count(), quantas)
    for i in range(total):
        folhas.nth(i).screenshot(path=str(pasta / f'{prefixo}-folha-{i + 1}.png'), animations='disabled')
    return folhas.count()


def capturar(saida, perfis):
    saida.mkdir(parents=True, exist_ok=True)
    servidor, log, url = abrir_servidor()
    rev = subprocess.run(['git', 'rev-parse', 'HEAD'], cwd=RAIZ, capture_output=True, text=True).stdout.strip()
    sujo = subprocess.run(['git', 'status', '--porcelain', '--', 'frontend/css', 'frontend/svelte', 'frontend/src',
                           'frontend/index.html'], cwd=RAIZ, capture_output=True, text=True).stdout.strip()
    meta = {'rev': rev, 'arvore_suja': sujo.splitlines(), 'chrome': CHROME, 'mascarados': INSTAVEIS, 'perfis': {}}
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
                print(f'▸ {perfil}', flush=True)

                ctx = browser.new_context(viewport={'width': 1500, 'height': 1100}, reduced_motion='reduce',
                                          locale='pt-BR', timezone_id='America/Sao_Paulo')
                page = ctx.new_page()
                page.on('pageerror', lambda e, info=info: info['erros'].append(str(e)))
                page.goto(url)
                for modo, pares in (('desktop-uma', 'nao'), ('desktop-duas', 'sim')):
                    preparar(page, perfil, pares)
                    info[f'{modo}-pares'] = page.evaluate('document.documentElement.dataset.paginasPares')
                    tela(page, pasta / f'{modo}.png')
                    info[f'{modo}-folhas'] = fotografar_folhas(page, pasta, modo)
                info['composicao'] = page.evaluate('document.documentElement.dataset.composicao || ""')
                info['perfil_aplicado'] = page.evaluate('document.documentElement.dataset.perfilDocumento || ""')
                info['css_perfil'] = page.evaluate(
                    '[...document.querySelectorAll("link[data-perfil-css]")].map(l => l.dataset.perfilCss)')

                # Impressão: só a 1ª página, no tamanho que o perfil declara.
                preparar(page, perfil, 'nao')
                pdf = pasta / 'impressao.pdf'
                page.pdf(path=str(pdf), prefer_css_page_size=True, print_background=True, page_ranges='1')
                subprocess.run(['pdftoppm', '-r', '96', '-png', '-singlefile', str(pdf),
                                str(pasta / 'impressao')], check=True)
                ctx.close()

                ctx = browser.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2,
                                          is_mobile=True, has_touch=True, reduced_motion='reduce',
                                          locale='pt-BR', timezone_id='America/Sao_Paulo')
                page = ctx.new_page()
                page.on('pageerror', lambda e, info=info: info['erros'].append(str(e)))
                page.goto(url)
                preparar(page, perfil, 'nao')
                tela(page, pasta / 'mobile.png')
                info['mobile-modo'] = page.evaluate('document.documentElement.dataset.mobileMode || ""')
                ctx.close()

                info['hashes'] = {p.name: hashlib.sha256(p.read_bytes()).hexdigest()
                                  for p in sorted(pasta.glob('*.png'))}
                meta['perfis'][perfil] = info
                if info['erros']:
                    print(f'   ⚠ erros de página: {info["erros"][:2]}', flush=True)
            browser.close()
    finally:
        servidor.kill()
        log.close()
    (saida / 'manifesto.json').write_text(json.dumps(meta, indent=2, ensure_ascii=False))
    print(f'\n{sum(len(i["hashes"]) for i in meta["perfis"].values())} imagens em {saida}')


def comparar(a, b):
    ma = json.loads((a / 'manifesto.json').read_text())
    mb = json.loads((b / 'manifesto.json').read_text())
    divergentes, faltando = [], []
    for perfil, info in ma['perfis'].items():
        outro = mb['perfis'].get(perfil)
        if not outro:
            faltando.append(perfil)
            continue
        for nome, h in info['hashes'].items():
            if outro['hashes'].get(nome) == h:
                continue
            ia, ib = a / perfil / nome, b / perfil / nome
            if not ib.exists():
                faltando.append(f'{perfil}/{nome}')
                continue
            diff = b / perfil / f'diff-{nome}'
            r = subprocess.run(['compare', '-metric', 'AE', str(ia), str(ib), str(diff)],
                               capture_output=True, text=True)
            divergentes.append((f'{perfil}/{nome}', r.stderr.strip()))
    for nome, px in divergentes:
        print(f'❌ {nome}: {px} px diferentes')
    for nome in faltando:
        print(f'❌ ausente na 2ª rodada: {nome}')
    total = sum(len(i['hashes']) for i in ma['perfis'].values())
    if divergentes or faltando:
        print(f'\n{len(divergentes) + len(faltando)} de {total} divergem.')
        raise SystemExit(1)
    print(f'✅ {total} imagens idênticas ({ma["rev"][:8]} × {mb["rev"][:8]}).')


def main():
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest='cmd', required=True)
    c = sub.add_parser('capturar')
    c.add_argument('--saida', required=True, type=Path)
    c.add_argument('--perfis', default=','.join(PERFIS))
    k = sub.add_parser('comparar')
    k.add_argument('a', type=Path)
    k.add_argument('b', type=Path)
    args = ap.parse_args()
    if args.cmd == 'capturar':
        perfis = [p for p in args.perfis.split(',') if p]
        desconhecidos = [p for p in perfis if p not in PERFIS]
        if desconhecidos:
            sys.exit(f'perfil fora do catálogo: {desconhecidos}')
        capturar(args.saida.resolve(), perfis)
    else:
        comparar(args.a.resolve(), args.b.resolve())


if __name__ == '__main__':
    main()
