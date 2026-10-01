#!/usr/bin/env python3
"""filepath: web/testes/comparar.py
Compara a folha desenhada pelo editor com as páginas do `main.pdf` (gerado
pelo artbook.cls). É a verificação que responde "ficou igual?" com imagem, em
vez de opinião.

O que ele faz:
  1. renderiza as páginas do PDF a 300 dpi (2079x2835 px para 176x240mm);
  2. abre o editor num Chromium headless, carrega o exemplo, força zoom 1
     (o zoom é um `transform`, então tiraria a escala da comparação) e tira o
     retrato de cada `.papel` na MESMA resolução;
  3. escreve, para cada página, um lado a lado (editor | PDF) e uma
     sobreposição (editor em ciano, PDF em magenta, coincidência em preto);
  4. imprime a diferença média da sobreposição, para acompanhar a evolução.

Uso:
    python3 web/servidor/serve.py 8801 &          # o script NÃO sobe servidor
    python3 web/testes/comparar.py --porta 8801
    python3 web/testes/comparar.py --paginas 1,2,3 --saida /tmp/artbook-cmp

Requer: chromium (ou CHROME=...), playwright, pillow e pdftoppm.
"""
from __future__ import annotations

import argparse
import os
import subprocess
import sys
import tempfile
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent.parent   # web/testes/ -> raiz do livro
PDF = RAIZ / 'main.pdf'
DPI = 300


def render_pdf(destino: Path, paginas: list[int]) -> dict[int, Path]:
    """Páginas do PDF como PNG, uma por página pedida."""
    if not PDF.exists():
        sys.exit(f'comparar.py: {PDF} não existe (compile o main.tex primeiro)')
    destino.mkdir(parents=True, exist_ok=True)
    saidas: dict[int, Path] = {}
    for n in paginas:
        alvo = destino / f'pdf-{n:02d}'
        subprocess.run(
            ['pdftoppm', '-png', '-r', str(DPI), '-f', str(n), '-l', str(n), str(PDF), str(alvo)],
            check=True,
        )
        achado = sorted(destino.glob(f'pdf-{n:02d}*.png'))
        if achado:
            saidas[n] = achado[0]
    return saidas


def render_web(porta: int, destino: Path, paginas: list[int]) -> dict[int, Path]:
    """Cada `.papel` do editor como PNG, na mesma escala do PDF."""
    from playwright.sync_api import sync_playwright

    chrome = os.environ.get('CHROME', '/usr/bin/chromium-browser')
    destino.mkdir(parents=True, exist_ok=True)
    saidas: dict[int, Path] = {}
    with sync_playwright() as p:
        navegador = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
        # 96 css px/in * (300/96) = 300 dpi: a folha de 176mm sai com 2079 px,
        # exatamente o tamanho do PNG do pdftoppm.
        pg = navegador.new_page(viewport={'width': 1500, 'height': 1200},
                                device_scale_factor=DPI / 96)
        erros: list[str] = []
        pg.on('pageerror', lambda e: erros.append(str(e)))
        pg.on('console', lambda m: erros.append(f'{m.type}: {m.text}') if m.type == 'error' else None)
        pg.goto(f'http://127.0.0.1:{porta}/', wait_until='networkidle')
        pg.evaluate('localStorage.clear()')
        pg.reload(wait_until='networkidle')
        pg.click('#exemplo')
        pg.wait_for_timeout(900)
        # sem zoom e sem realce de seleção: é o papel, não o editor
        pg.evaluate("""() => {
            document.documentElement.style.setProperty('--zoom', '1');
            const s = document.createElement('style');
            s.textContent = '.bloco[data-sel="1"]{outline:none!important}'
                          + '.bloco[data-sel="1"]::after{display:none!important}'
                          + '.bloco:hover{outline:none!important}';
            document.head.appendChild(s);
        }""")
        pg.wait_for_timeout(200)
        total = pg.eval_on_selector_all('.papel', 'els => els.length')
        for n in paginas:
            if n > total:
                continue
            alvo = destino / f'web-{n:02d}.png'
            pg.locator('.papel').nth(n - 1).screenshot(path=str(alvo))
            saidas[n] = alvo
        print(f'comparar.py: editor com {total} página(s)')
        for e in erros[:8]:
            print(f'  [console] {e}')
        navegador.close()
    return saidas


def lado_a_lado(a: Path, b: Path, saida: Path) -> None:
    from PIL import Image
    ia, ib = Image.open(a).convert('RGB'), Image.open(b).convert('RGB')
    alt = max(ia.height, ib.height)
    tela = Image.new('RGB', (ia.width + ib.width + 24, alt), 'white')
    tela.paste(ia, (0, 0))
    tela.paste(ib, (ia.width + 24, 0))
    tela.save(saida)


def sobrepor(a: Path, b: Path, saida: Path) -> float:
    """Editor em ciano, PDF em magenta; onde os dois caem, fica preto."""
    from PIL import Image
    import numpy as np
    ia = Image.open(a).convert('L').resize(Image.open(b).size)
    ib = Image.open(b).convert('L')
    na = np.asarray(ia, dtype=float) / 255.0
    nb = np.asarray(ib, dtype=float) / 255.0
    tinta_a = 1.0 - na      # 1 onde o editor pintou
    tinta_b = 1.0 - nb
    rgb = np.stack([
        1.0 - tinta_b,                  # R: só o PDF pinta -> magenta/vermelho
        1.0 - np.maximum(tinta_a, tinta_b) * 0,  # G
        1.0 - tinta_a,                  # B: só o editor pinta -> ciano/azul
    ], axis=-1)
    rgb[..., 1] = 1.0 - np.maximum(tinta_a, tinta_b)
    Image.fromarray((rgb.clip(0, 1) * 255).astype('uint8')).save(saida)
    # diferença média de tinta na área comum (0 = idêntico)
    return float(np.abs(tinta_a - tinta_b).mean())


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--porta', type=int, default=8801, help='porta do web/servidor/serve.py (padrão 8801)')
    ap.add_argument('--paginas', default='1,2,3', help='páginas a comparar (padrão 1,2,3)')
    ap.add_argument('--saida', default=str(RAIZ / 'web' / 'comparacao'), help='pasta das imagens')
    args = ap.parse_args()

    paginas = [int(x) for x in args.paginas.split(',') if x.strip()]
    destino = Path(args.saida)
    print(f'comparar.py: PDF={PDF.name} port={args.porta} páginas={paginas}')

    pdf = render_pdf(destino, paginas)
    web = render_web(args.porta, destino, paginas)

    for n in paginas:
        if n not in pdf or n not in web:
            print(f'  página {n}: faltou {"PDF" if n not in pdf else "editor"}')
            continue
        lado_a_lado(web[n], pdf[n], destino / f'lado-a-lado-{n:02d}.png')
        dif = sobrepor(web[n], pdf[n], destino / f'sobreposicao-{n:02d}.png')
        print(f'  página {n}: diferença média de tinta = {dif:.4f}  '
              f'(lado-a-lado-{n:02d}.png, sobreposicao-{n:02d}.png)')
    print(f'comparar.py: imagens em {destino}')
    return 0


if __name__ == '__main__':
    sys.exit(main())
