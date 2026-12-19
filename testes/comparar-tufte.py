#!/usr/bin/env python3
"""Compara o projeto Tufte existente com o PDF local, sem editar o projeto.

Requer Chrome, Playwright, PyMuPDF e Pillow.
Exemplo: PYTHONPATH=/tmp/unipdeps python testes/comparar-tufte.py
"""

import argparse
import csv
from io import BytesIO
import json
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageOps
from playwright.sync_api import expect, sync_playwright
import pymupdf


def capturar(url, projeto, total):
    with sync_playwright() as playwright:
        navegador = playwright.chromium.launch(channel="chrome")
        pagina = navegador.new_page(
            viewport={"width": 1500, "height": 1150}, device_scale_factor=2
        )
        estado = json.dumps({"id": projeto, "onde": "servidor"})
        pagina.add_init_script(
            f"localStorage.setItem('artbook-projeto-atual', {json.dumps(estado)})"
        )
        pagina.goto(url)
        folhas = pagina.locator("#paginas .papel")
        expect(pagina.locator("#projeto-nome")).to_have_text(projeto, timeout=30000)
        expect(folhas).to_have_count(total, timeout=30000)
        pagina.locator("#paginas .linha-latex").first.wait_for()
        pagina.evaluate(r"""async () => {
            await document.fonts.ready;
            await Promise.allSettled([...document.querySelectorAll('#paginas img')].map(img => img.decode()));
        }""")
        pagina.add_style_tag(content=".nav-paginas { visibility: hidden }")
        pagina.mouse.move(0, 0)
        for folha in folhas.all():
            dados = folha.evaluate(r"""folha => ({
                pagina_css: folha.dataset.pagina,
                css_imagens: folha.querySelectorAll('img').length,
                css_imagens_quebradas: [...folha.querySelectorAll('img')]
                    .filter(img => img.naturalWidth === 0).length,
                css_caracteres: folha.innerText.replace(/\u200b/g, '').trim().length,
                css_proporcao: folha.getBoundingClientRect().width / folha.getBoundingClientRect().height
            })""")
            imagem = Image.open(BytesIO(folha.screenshot(animations="disabled"))).convert("RGB")
            yield imagem, dados


def comparar(pdf, destino, url, projeto):
    destino.mkdir(parents=True, exist_ok=True)
    registros = []
    with pymupdf.open(pdf) as documento:
        montagem = Image.new("RGB", (4 * 306, ((len(documento) + 3) // 4) * 227), "#eee")
        legenda = ImageDraw.Draw(montagem)
        for numero, ((css, dados), pagina) in enumerate(
            zip(capturar(url, projeto, len(documento)), documento, strict=True), start=1
        ):
            pixmap = pagina.get_pixmap(alpha=False)
            referencia = Image.frombytes("RGB", (pixmap.width, pixmap.height), pixmap.samples)
            css = css.resize(referencia.size, Image.Resampling.LANCZOS)
            diferenca = ImageChops.difference(css, referencia).convert("L")
            pixels_diferentes = sum(diferenca.histogram()[32:])
            dados.update(
                pagina_pdf=numero,
                pdf_imagens=len(pagina.get_image_info()),
                pdf_caracteres=len(pagina.get_text().strip()),
                pdf_proporcao=pagina.rect.width / pagina.rect.height,
                pixels_diferentes_pct=round(100 * pixels_diferentes / (css.width * css.height), 2),
            )
            registros.append(dados)
            painel = Image.new("RGB", (3 * css.width + 4 * 8, css.height + 40), "#eee")
            desenho = ImageDraw.Draw(painel)
            for coluna, (titulo, imagem) in enumerate(
                (("CSS", css), ("PDF", referencia), ("Diferença", ImageOps.invert(diferenca)))
            ):
                x = 8 + coluna * (css.width + 8)
                painel.paste(imagem, (x, 33))
                desenho.text((x, 10), f"{numero:02d} · {titulo}", fill="#222")
            painel.save(destino / f"pagina-{numero:02d}.png")
            x = ((numero - 1) % 4) * 306
            y = ((numero - 1) // 4) * 227
            legenda.text((x + 7, y + 5), f"{numero:02d}   CSS / PDF   {dados['pixels_diferentes_pct']:.2f}%", fill="#222")
            for deslocamento, imagem in ((7, css), (157, referencia)):
                miniatura = ImageOps.contain(imagem, (142, 195), Image.Resampling.LANCZOS)
                montagem.paste(miniatura, (x + deslocamento, y + 24))
        montagem.save(destino / "montagem.png")
    with (destino / "relatorio.csv").open("w", encoding="utf-8", newline="") as arquivo:
        escritor = csv.DictWriter(arquivo, fieldnames=registros[0].keys())
        escritor.writeheader()
        escritor.writerows(registros)
    print(f"{len(registros)} páginas comparadas em {destino}")


if __name__ == "__main__":
    argumentos = argparse.ArgumentParser(description=__doc__)
    argumentos.add_argument("--url", default="http://localhost:5273/")
    argumentos.add_argument("--projeto", default="Tufte-40-com-figuras")
    argumentos.add_argument("--pdf", type=Path, default=Path(__file__).resolve().parents[2] / "tufte/main.pdf")
    argumentos.add_argument("--destino", type=Path, default=Path("/tmp/tufte-comparacao"))
    opcoes = argumentos.parse_args()
    comparar(opcoes.pdf, opcoes.destino, opcoes.url, opcoes.projeto)
