#!/usr/bin/env python3
"""Compila o .tex de TODOS os tipos de bloco com o artbook.cls de verdade.

O que ele prova, e que nenhum outro teste do projeto prova: o que o editor
exporta é LaTeX que o `xelatex` aceita com a classe que vai junto no pacote. O
`exportar.test.mjs` confere o TEXTO gerado; aqui o texto vira PDF.

    ./web/testes/check-latex.py            # compila e julga
    ./web/testes/check-latex.py --manter   # deixa a pasta para inspecionar

O documento é gerado pelo exportador real (`testes/gerar-auditoria.mjs`) com
todos os tipos de bloco, todos os modelos de prancha e as duas páginas da dobra.

Critérios (o `aviso` do fim explica cada um):

  * zero erro do xelatex (`^!` no log);
  * nenhuma classe de aviso da CLASSE sobre prancha mais alta que a coluna — com
    o corpus bem formado, nada estoura;
  * a citação do exemplo resolve depois do bibtex (nenhum `undefined`);
  * o PDF sai com as páginas esperadas (as pranchas são páginas inteiras).
"""

from __future__ import annotations

import argparse
import re
import shutil
import struct
import subprocess
import sys
import tempfile
import zlib
from pathlib import Path

WEB = Path(__file__).resolve().parent.parent
RAIZ = WEB.parent

# A imagem de prova: uma PAISAGEM de 1,392:1, a 96 dpi (a mesma geometria de uma
# dobra: o dobro da mancha fica com a altura da mancha). O `pHYs` importa — sem
# ele o TeX lê 1 px = 1 bp e a figura sai 4x maior, o que estoura a altura.
LARGURA_PX, ALTURA_PX, DPI = 1392, 1000, 96


def escrever_png(caminho: Path) -> None:
    """PNG de três faixas (mostarda/azul/verde) com o pHYs declarado."""

    def bloco(tipo: bytes, dados: bytes) -> bytes:
        corpo = tipo + dados
        return struct.pack(">I", len(dados)) + corpo + struct.pack(">I", zlib.crc32(corpo) & 0xFFFFFFFF)

    faixas = [(0xC8, 0x5A, 0x28), (0x2B, 0x6B, 0x8A), (0x6A, 0x8A, 0x3C)]
    linhas = b""
    for y in range(ALTURA_PX):
        cor = faixas[min(2, y * 3 // ALTURA_PX)]
        linhas += b"\x00" + bytes(cor) * LARGURA_PX
    ppm = round(DPI / 0.0254)
    ihdr = struct.pack(">IIBBBBB", LARGURA_PX, ALTURA_PX, 8, 2, 0, 0, 0)
    phys = struct.pack(">IIB", ppm, ppm, 1)
    caminho.write_bytes(
        b"\x89PNG\r\n\x1a\n"
        + bloco(b"IHDR", ihdr)
        + bloco(b"pHYs", phys)
        + bloco(b"IDAT", zlib.compress(linhas))
        + bloco(b"IEND", b"")
    )


def rodar(cmd: list[str], cwd: Path) -> subprocess.CompletedProcess:
    return subprocess.run(cmd, cwd=cwd, capture_output=True, text=True, timeout=600)


def conferir(montagem: Path) -> list[str]:
    problemas: list[str] = []

    def latex(etapa: str, *cmd: str) -> str:
        feito = rodar(list(cmd), montagem)
        (montagem / f"{etapa}.log").write_text(feito.stdout + feito.stderr, encoding="utf-8")
        return feito.stdout + feito.stderr

    # 1) compila (três passadas, com bibtex no meio: é o que o pacote manda)
    log = latex("1", "xelatex", "-interaction=nonstopmode", "capitulo.tex")
    if shutil.which("bibtex"):
        latex("bibtex", "bibtex", "capitulo")
        log += latex("2", "xelatex", "-interaction=nonstopmode", "capitulo.tex")
    log = latex("3", "xelatex", "-interaction=nonstopmode", "capitulo.tex")

    erros = [ln for ln in log.splitlines() if ln.startswith("!")]
    if erros:
        problemas.append("o xelatex deu erro: " + " | ".join(erros[:4]))

    # 2) a classe não pode reclamar de prancha mais alta que a coluna: o corpus
    #    usa o número de figuras que CABE em cada modelo.
    estouros = re.findall(r"excede a altura disponivel \(([\d.]+)", log)
    if estouros:
        problemas.append(
            "prancha mais alta que a coluna no .tex (conteúdo "
            + ", ".join(f"{e}pt" for e in estouros)
            + "): confira o modelo e o número de figuras do corpus"
        )

    if "Overfull \\vbox" in log:
        problemas.append("Overfull \\vbox: conteúdo maior que a caixa em algum lugar do corpo")

    # 3) a citação tem de resolver (o .bib vai ao lado, e o bibtex roda)
    if re.search(r"Citation .* undefined", log):
        problemas.append("citação não resolvida: o .bib do pacote não bate com o \\cite do texto")

    # 4) o PDF existe e as pranchas entram como páginas inteiras
    pdf = montagem / "capitulo.pdf"
    if not pdf.exists():
        problemas.append("não saiu capitulo.pdf")
    else:
        info = rodar(["pdfinfo", "capitulo.pdf"], montagem).stdout if shutil.which("pdfinfo") else ""
        paginas = re.search(r"Pages:\s+(\d+)", info)
        if paginas and int(paginas.group(1)) < 11:
            problemas.append(
                f"o PDF saiu com {paginas.group(1)} páginas: as 11 pranchas do corpus "
                "(com a dobra valendo 2) já pedem isso"
            )
    return problemas


def main() -> int:
    ap = argparse.ArgumentParser(description="Compila o .tex de todos os blocos com o artbook.cls.")
    ap.add_argument("--manter", action="store_true", help="não apaga a pasta de compilação")
    ap.add_argument("--pasta", type=Path, help="compila nesta pasta (implica --manter)")
    args = ap.parse_args()

    if not shutil.which("xelatex"):
        print("check-latex.py: xelatex não está instalado — prova PULADA.")
        return 0

    pasta = args.pasta or Path(tempfile.mkdtemp(prefix="artbook-latex-"))
    pasta.mkdir(parents=True, exist_ok=True)
    (pasta / "imagens").mkdir(exist_ok=True)
    shutil.copy(RAIZ / "artbook.cls", pasta / "artbook.cls")
    shutil.copytree(WEB / "fonts", pasta / "fonts", dirs_exist_ok=True)
    escrever_png(pasta / "imagens" / "fig.png")

    gerou = rodar(["node", str(WEB / "testes" / "gerar-auditoria.mjs"), str(pasta)], WEB)
    if gerou.returncode != 0 or not (pasta / "capitulo.tex").exists():
        print("check-latex.py: não consegui gerar o .tex do corpus")
        print(gerou.stdout[-2000:], gerou.stderr[-2000:])
        return 1

    print(f"check-latex.py: compilando em {pasta}")
    problemas = conferir(pasta)

    if problemas:
        print("LATEX REPROVADO:")
        for p in problemas:
            print(f"  - {p}")
        for nome in ("1", "3"):
            arq = pasta / f"{nome}.log"
            if arq.exists():
                print(f"  (log completo em {arq})")
        return 1

    if not (args.manter or args.pasta):
        shutil.rmtree(pasta, ignore_errors=True)
    print("check-latex.py: LaTeX OK — todos os tipos de bloco e todos os modelos de "
          "prancha compilam com o artbook.cls, sem erro e sem estouro de prancha.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
