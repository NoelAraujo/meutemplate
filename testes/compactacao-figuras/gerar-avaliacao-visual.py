#!/usr/bin/env python3
"""Gera originais e WebP q50–q100 para comparação visual humana."""
from __future__ import annotations

import base64
import functools
import hashlib
import http.server
import json
import shutil
import threading
from datetime import datetime, timezone
from pathlib import Path

from playwright.sync_api import sync_playwright

PASTA = Path(__file__).resolve().parent
WEB = PASTA.parent.parent
DESTINO = PASTA / 'avaliacao-visual'
CHROMIUM = shutil.which('chromium-browser') or shutil.which('chromium') or '/usr/bin/chromium-browser'
QUALIDADES = [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100]
AMOSTRAS = [
    (WEB / 'testes/_alta.png', 'cores-planas'),
    (WEB / 'testes/_prancha_fig.png', 'grafico-curva'),
    (WEB / 'projetos/aula-02/imagens/a1ea9894dc2614ec3f8e869c.png', 'imagem-projeto-aula-02'),
    (WEB / 'output/capas/01-tipografica.png', 'capa-tipografica'),
    (WEB / 'output/capas/04-modernismo-suico.png', 'capa-modernismo-suico'),
]

ENCODAR = r'''async ({url, qualidades}) => {
  const resposta = await fetch(url, {cache: 'no-store'});
  if (!resposta.ok) throw new Error(`Não carregou ${url}: HTTP ${resposta.status}`);
  const original = await resposta.blob();
  const imagem = await createImageBitmap(original);
  const canvas = document.createElement('canvas');
  canvas.width = imagem.width;
  canvas.height = imagem.height;
  const contexto = canvas.getContext('2d', {willReadFrequently: true});
  contexto.drawImage(imagem, 0, 0);
  const pixels = contexto.getImageData(0, 0, imagem.width, imagem.height);
  imagem.close();
  const variantes = {};
  for (const quality of qualidades) {
    const dados = new Uint8Array(await window.encodeWebpWasm(pixels, {quality, method: 4}));
    let binario = '';
    for (let offset = 0; offset < dados.length; offset += 0x8000) {
      binario += String.fromCharCode(...dados.subarray(offset, offset + 0x8000));
    }
    variantes[quality] = btoa(binario);
  }
  return {width: canvas.width, height: canvas.height, variantes};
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


def html_da_galeria(amostras: list[dict]) -> str:
    dados = json.dumps(amostras, ensure_ascii=False).replace('</', '<\\/')
    return f'''<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Avaliação visual de WebP</title>
  <style>
    :root {{ color-scheme: light; font: 16px/1.45 system-ui, sans-serif; }}
    body {{ margin: 0 auto; max-width: 1500px; padding: 1.25rem; color: #18212b; background: #f5f7fa; }}
    h1 {{ margin-bottom: .25rem; }}
    .intro {{ max-width: 80ch; color: #4b5563; }}
    .amostra {{ margin: 1.5rem 0; padding: 1rem; border: 1px solid #d3d9e0; border-radius: 12px; background: white; }}
    .subtitulo {{ color: #596579; font-size: .9rem; overflow-wrap: anywhere; }}
    .controles {{ display: flex; flex-wrap: wrap; align-items: center; gap: .75rem; margin: .8rem 0; }}
    select {{ font: inherit; padding: .4rem .6rem; }}
    .medidas {{ color: #334155; font-variant-numeric: tabular-nums; }}
    .dupla {{ display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .8rem; }}
    figure {{ min-width: 0; margin: 0; padding: .6rem; background: #eef1f5; border-radius: 8px; }}
    figcaption {{ margin-bottom: .4rem; font-size: .9rem; font-weight: 650; }}
    .viewport {{ height: min(68vh, 680px); overflow: auto; background-color: #fff; background-image: linear-gradient(45deg, #e5e7eb 25%, transparent 25%), linear-gradient(-45deg, #e5e7eb 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #e5e7eb 75%), linear-gradient(-45deg, transparent 75%, #e5e7eb 75%); background-size: 24px 24px; background-position: 0 0, 0 12px, 12px -12px, -12px 0; }}
    .viewport a {{ display: block; width: 100%; }}
    figure img {{ display: block; width: 100%; max-width: none; height: auto; }}
    .aviso {{ margin: .75rem 0 0; color: #596579; font-size: .88rem; }}
    @media (max-width: 720px) {{ .dupla {{ grid-template-columns: 1fr; }} figure img {{ height: 55vh; }} }}
  </style>
</head>
<body>
  <h1>Avaliação visual de compactação WebP</h1>
  <p class="intro">Compare cada PNG original com versões codificadas pelo libwebp WASM 1.5.0, método 4. As variantes mantêm a resolução original; só muda a qualidade de compressão. Q0 é a qualidade mais baixa deste ensaio. Escolha um nível e ajuste o zoom para enxergar os detalhes lado a lado.</p>
  <p class="intro">A porcentagem mostra redução de bytes em relação ao PNG. Ela não mede qualidade visual: observe texto pequeno, bordas, gradientes, ruído e artefatos. Q100 ainda é WebP com perda.</p>
  <main id="galeria"></main>
  <script>
  const amostras = {dados};
  const raiz = 'imagens/';
  const galeria = document.querySelector('#galeria');
  for (const amostra of amostras) {{
    const secao = document.createElement('section');
    secao.className = 'amostra';
    secao.innerHTML = `<h2>${{amostra.titulo}}</h2><div class="subtitulo">Original: ${{amostra.arquivo}} · ${{amostra.width}}×${{amostra.height}} · ${{amostra.original_bytes.toLocaleString('pt-BR')}} bytes</div>`;
    const controles = document.createElement('div');
    controles.className = 'controles';
    const label = document.createElement('label');
    label.textContent = 'Qualidade WebP: ';
    const select = document.createElement('select');
    for (const variante of amostra.variantes) {{
      const option = document.createElement('option');
      option.value = variante.qualidade;
      option.textContent = `Q${{variante.qualidade}}`;
      if (variante.qualidade === 40) option.selected = true;
      select.append(option);
    }}
    label.append(select);
    const medidas = document.createElement('strong');
    medidas.className = 'medidas';
    const zoomLabel = document.createElement('label');
    zoomLabel.textContent = 'Zoom: ';
    const zoom = document.createElement('input');
    zoom.type = 'range'; zoom.min = '50'; zoom.max = '300'; zoom.step = '25'; zoom.value = '100';
    const zoomValor = document.createElement('output'); zoomValor.textContent = '100%';
    zoomLabel.append(zoom, zoomValor);
    controles.append(label, zoomLabel, medidas);
    const dupla = document.createElement('div');
    dupla.className = 'dupla';
    dupla.innerHTML = `<figure><figcaption>Original PNG</figcaption><div class="viewport"><a target="_blank" rel="noreferrer"><img alt="${{amostra.titulo}} original"></a></div></figure><figure><figcaption class="versao">WebP</figcaption><div class="viewport"><a target="_blank" rel="noreferrer"><img alt="${{amostra.titulo}} compactada"></a></div></figure>`;
    const originalLink = dupla.querySelector('figure:first-child a');
    const originalImg = originalLink.querySelector('img');
    originalLink.href = raiz + amostra.original;
    originalImg.src = originalLink.href;
    const varianteLink = dupla.querySelector('figure:last-child a');
    const varianteImg = varianteLink.querySelector('img');
    const legenda = dupla.querySelector('.versao');
    function atualizar() {{
      const variante = amostra.variantes.find(item => item.qualidade === Number(select.value));
      varianteLink.href = raiz + variante.arquivo;
      varianteImg.src = varianteLink.href;
      legenda.textContent = `WebP q${{variante.qualidade}} · ${{variante.bytes.toLocaleString('pt-BR')}} bytes`;
      const diferenca = amostra.original_bytes - variante.bytes;
      const reducaoValor = 100 * diferenca / amostra.original_bytes;
      const reducao = reducaoValor.toFixed(1).replace('.', ',');
      medidas.textContent = diferenca >= 0
        ? `${{variante.bytes.toLocaleString('pt-BR')}} bytes · ${{reducao}}% menor (${{diferenca.toLocaleString('pt-BR')}} bytes economizados)`
        : `${{variante.bytes.toLocaleString('pt-BR')}} bytes · ${{Math.abs(reducaoValor).toFixed(1).replace('.', ',')}}% maior (${{Math.abs(diferenca).toLocaleString('pt-BR')}} bytes a mais)`;
    }}
    function atualizarZoom() {{
      zoomValor.textContent = `${{zoom.value}}%`;
      for (const imagem of dupla.querySelectorAll('img')) imagem.style.width = `${{zoom.value}}%`;
    }}
    select.addEventListener('change', atualizar);
    zoom.addEventListener('input', atualizarZoom);
    atualizarZoom();
    atualizar();
    secao.append(controles, dupla);
    galeria.append(secao);
  }}
  </script>
</body>
</html>
'''


def main() -> int:
    amostras = [(origem, nome) for origem, nome in AMOSTRAS if origem.is_file()]
    if not amostras:
        raise SystemExit('Nenhuma das imagens de benchmark está disponível.')
    originais = DESTINO / 'imagens'
    originais.mkdir(parents=True, exist_ok=True)
    servidor = http.server.ThreadingHTTPServer(
        ('127.0.0.1', 0), functools.partial(Handler, directory=str(WEB))
    )
    threading.Thread(target=servidor.serve_forever, daemon=True).start()
    amostras_saida: list[dict] = []
    versao_chromium = ''
    try:
        with sync_playwright() as playwright:
            browser = playwright.chromium.launch(executable_path=CHROMIUM, args=['--no-sandbox'])
            versao_chromium = browser.version
            page = browser.new_page()
            page.goto(f'http://127.0.0.1:{servidor.server_port}/testes/compactacao-figuras/bench.html')
            page.wait_for_function('window.benchReady === true', timeout=30000)
            for origem, slug in amostras:
                nome_original = f'{slug}.original.png'
                shutil.copyfile(origem, originais / nome_original)
                url_relativa = '/' + origem.relative_to(WEB).as_posix()
                codificados = page.evaluate(ENCODAR, {'url': url_relativa, 'qualidades': QUALIDADES})
                registro = {
                    'slug': slug,
                    'titulo': origem.name,
                    'arquivo': origem.relative_to(WEB).as_posix(),
                    'original': nome_original,
                    'width': codificados['width'],
                    'height': codificados['height'],
                    'original_bytes': origem.stat().st_size,
                    'original_sha256': hashlib.sha256(origem.read_bytes()).hexdigest(),
                    'variantes': [],
                }
                for q in QUALIDADES:
                    conteudo = base64.b64decode(codificados['variantes'][str(q)])
                    nome = f'{slug}.q{q}.webp'
                    (originais / nome).write_bytes(conteudo)
                    registro['variantes'].append({
                        'qualidade': q,
                        'arquivo': nome,
                        'bytes': len(conteudo),
                        'reducao_percentual': round(100 * (1 - len(conteudo) / origem.stat().st_size), 2),
                        'sha256': hashlib.sha256(conteudo).hexdigest(),
                    })
                amostras_saida.append(registro)
                print(f"OK: {origem.name} — {codificados['width']}x{codificados['height']}; "
                      + ', '.join(f"q{v['qualidade']} {v['bytes']:,} B" for v in registro['variantes']))
            browser.close()
    finally:
        servidor.shutdown()
        servidor.server_close()

    relatorio = {
        'gerado_em': datetime.now(timezone.utc).isoformat(),
        'chromium': versao_chromium,
        'codec': '@jsquash/webp 1.5.0 / libwebp WASM, método 4',
        'nota': 'Q100 também é lossy; avaliação visual humana necessária.',
        'preferencia_visual_inicial': 'Q40 parece ideal para as amostras avaliadas pelo usuário; não generalizar sem testar outros tipos de imagem.',
        'amostras': amostras_saida,
    }
    (DESTINO / 'manifest.json').write_text(json.dumps(relatorio, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    (DESTINO / 'index.html').write_text(html_da_galeria(amostras_saida), encoding='utf-8')
    (DESTINO / 'README.md').write_text(
        '# Avaliação visual WebP\n\n'
        'Abra `index.html` no navegador. Para reproduzir as imagens e o relatório, rode da raiz do workspace:\n\n'
        '```sh\npython3 testes/compactacao-figuras/gerar-avaliacao-visual.py\n```\n\n'
        'A página compara cada PNG original com WebP q0, q10, q20, q30, q40, q50, q60, q70, q80, q90 e q100. '
        'Q40 abre selecionado como preferência visual inicial para estas amostras. '
        'As variantes mantêm as dimensões. O tamanho e a redução são informados; '
        'a qualidade precisa ser avaliada visualmente. Q100 ainda é compressão com perda.\n',
        encoding='utf-8',
    )
    print(f"\nGaleria criada em {DESTINO / 'index.html'}")
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
