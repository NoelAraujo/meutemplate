#!/usr/bin/env python3
"""Compara gzip, OxiPNG e WebP (nativo/LibWebP WASM) em imagens locais."""
from __future__ import annotations

import argparse
import base64
import functools
import http.server
import json
import shutil
import socket
import threading
from datetime import datetime, timezone
from pathlib import Path

from playwright.sync_api import sync_playwright

PASTA = Path(__file__).resolve().parent
WEB = PASTA.parent.parent
CHROMIUM_PADRAO = shutil.which('chromium-browser') or shutil.which('chromium') or '/usr/bin/chromium-browser'

JS_BENCH = r'''async (items) => {
  const bytes = item => Uint8Array.from(atob(item.data), c => c.charCodeAt(0));
  const gzip = async b => new Uint8Array(await new Response(
    new Blob([b]).stream().pipeThrough(new CompressionStream('gzip'))
  ).arrayBuffer());
  const canvasBlob = (canvas, type, quality) => new Promise(resolve => canvas.toBlob(resolve, type, quality));
  const resultados = [];
  for (const item of items) {
    const original = bytes(item);
    const tGzip = performance.now();
    const gzipBytes = await gzip(original);
    const gzipMs = performance.now() - tGzip;
    const tOxi = performance.now();
    const oxiBytes = new Uint8Array(await window.optimisePng(
      original.buffer.slice(original.byteOffset, original.byteOffset + original.byteLength),
      { level: 3 }
    ));
    const oxiMs = performance.now() - tOxi;
    const image = await createImageBitmap(new Blob([original], { type: item.type }));
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(image, 0, 0);
    const pixels = ctx.getImageData(0, 0, image.width, image.height);
    const resultado = {
      name: item.name, width: image.width, height: image.height, original: original.length,
      gzip: { bytes: gzipBytes.length, ms: +gzipMs.toFixed(1) },
      oxipng_level3: { bytes: oxiBytes.length, ms: +oxiMs.toFixed(1) },
      canvas_webp: {}, libwebp_wasm: {}
    };
    for (const q of [0.9, 0.8, 0.7]) {
      const t = performance.now();
      const blob = await canvasBlob(canvas, 'image/webp', q);
      resultado.canvas_webp[`q${Math.round(q * 100)}`] = {
        mime: blob.type, bytes: blob.size, ms: +(performance.now() - t).toFixed(1)
      };
    }
    for (const [quality, method] of [[90, 0], [90, 4], [80, 4], [80, 6]]) {
      const t = performance.now();
      const buffer = await window.encodeWebpWasm(pixels, { quality, method });
      resultado.libwebp_wasm[`q${quality}_m${method}`] = {
        bytes: buffer.byteLength, ms: +(performance.now() - t).toFixed(1)
      };
    }
    resultados.push(resultado);
  }
  const aleatorio = new Uint8Array(1024 * 1024);
  for (let i = 0; i < aleatorio.length; i += 65536) crypto.getRandomValues(aleatorio.subarray(i, i + 65536));
  const [zerosZip, aleatorioZip] = await Promise.all([gzip(new Uint8Array(1024 * 1024)), gzip(aleatorio)]);
  resultados.push({
    name: 'synthetic-1MiB', original: 1024 * 1024,
    gzip_zeros: zerosZip.length, gzip_random: aleatorioZip.length
  });
  return resultados;
}'''


class Handler(http.server.SimpleHTTPRequestHandler):
    def guess_type(self, path):
        if path.endswith('.wasm'):
            return 'application/wasm'
        if path.endswith(('.js', '.mjs')):
            return 'text/javascript'
        return super().guess_type(path)

    def log_message(self, *_args):
        pass


def amostras(explicit: list[str]) -> list[Path]:
    if explicit:
        caminhos = [Path(p).resolve() for p in explicit]
    else:
        caminhos = [
            WEB / 'testes/_alta.png',
            WEB / 'testes/_prancha_fig.png',
            WEB / 'projetos/aula-02/imagens/a1ea9894dc2614ec3f8e869c.png',
            WEB / 'output/capas/01-tipografica.png',
            WEB / 'output/capas/04-modernismo-suico.png',
        ]
    presentes = [p for p in caminhos if p.is_file()]
    return presentes


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('arquivos', nargs='*', help='imagens PNG para medir (por padrão usa amostras do projeto que existirem)')
    parser.add_argument('--chromium', default=CHROMIUM_PADRAO, help='caminho do Chromium')
    parser.add_argument('--saida', default=str(PASTA / 'ultimo-resultado.json'), help='caminho do relatório JSON')
    args = parser.parse_args()
    imagens = amostras(args.arquivos)
    if not imagens:
        parser.error('nenhuma imagem de entrada encontrada')

    servidor = http.server.ThreadingHTTPServer(
        ('127.0.0.1', 0), functools.partial(Handler, directory=str(WEB))
    )
    threading.Thread(target=servidor.serve_forever, daemon=True).start()
    itens = [{
        'name': f'{p.name} [{p.relative_to(WEB) if p.is_relative_to(WEB) else p}]',
        'type': 'image/png',
        'data': base64.b64encode(p.read_bytes()).decode('ascii'),
    } for p in imagens]
    try:
        with sync_playwright() as playwright:
            browser = playwright.chromium.launch(executable_path=args.chromium, args=['--no-sandbox'])
            page = browser.new_page()
            page.goto(f'http://127.0.0.1:{servidor.server_port}/testes/compactacao-figuras/bench.html')
            page.wait_for_function('window.benchReady === true', timeout=30000)
            resultados = page.evaluate(JS_BENCH, itens)
            relatorio = {
                'medido_em': datetime.now(timezone.utc).isoformat(),
                'chromium': browser.version,
                'webp_wasm': '@jsquash/webp 1.5.0 / libwebp',
                'png_wasm': '@jsquash/oxipng 2.3.0 / level 3',
                'observacao': 'Uma rodada por configuração; tamanho em bytes, tempo de encode em ms.',
                'resultados': resultados,
            }
            browser.close()
    finally:
        servidor.shutdown()
        servidor.server_close()

    saida = Path(args.saida).resolve()
    saida.parent.mkdir(parents=True, exist_ok=True)
    saida.write_text(json.dumps(relatorio, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(json.dumps(relatorio, ensure_ascii=False, indent=2))
    print(f'\nRelatório salvo em: {saida}')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
