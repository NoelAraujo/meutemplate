import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { FONTE_COMPOSICAO_PYTHON } from './composicao-python.mts';
import { FONTE_RASTERIZADOR_TIKZ_PYTHON } from './diagramas-python.mts';

const python = spawnSync('which', ['python3'], { encoding: 'utf8' }).stdout.trim();
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="80" viewBox="0 0 120 80"><rect x="5" y="5" width="110" height="70" rx="8" fill="#ddd" stroke="#111"/><circle cx="60" cy="40" r="18" fill="#555"/></svg>`;
const dados = {
  tipo: 'composicao',
  resources: [{ id: 'simbolo', imagem: 'imagens/simbolo.svg' }],
  instancias: [
    { id: 'entrada', recurso: 'simbolo', rotulo: 'Entrada', estado: 'ativo' },
    { id: 'processo', recurso: 'simbolo', rotulo: 'Processamento', estado: 'pendente' },
    { id: 'saida', recurso: 'simbolo', rotulo: 'Saída', estado: 'concluido' },
  ],
  setas: [
    { de: 'entrada', para: 'processo', rotulo: 'dados', estilo: 'solida' },
    { de: 'processo', para: 'saida', rotulo: 'resultado', estilo: 'tracejada' },
  ],
};

function montar(t, { svgTexto = svg, json = dados, pathBin = process.env.PATH } = {}) {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'artbook-composicao-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(path.join(dir, 'imagens'));
  if (svgTexto !== null) writeFileSync(path.join(dir, 'imagens', 'simbolo.svg'), svgTexto);
  const script = path.join(dir, 'teste.py');
  writeFileSync(script, `${FONTE_RASTERIZADOR_TIKZ_PYTHON}\n${FONTE_COMPOSICAO_PYTHON}
import json
from pathlib import Path

class Falha(Exception):
    def __init__(self, codigo, mensagem, **detalhes):
        super().__init__(mensagem)
        self.codigo = codigo
        self.detalhes = detalhes

def falhar(codigo, mensagem, **detalhes):
    raise Falha(codigo, mensagem, **detalhes)

def texto_do_diagrama(valor, campo):
    if not isinstance(valor, str):
        falhar('composicao_invalida', f'{campo}: esperado texto.')
    return valor

def numero_do_diagrama(valor, campo):
    if isinstance(valor, bool) or not isinstance(valor, (int, float)):
        falhar('composicao_invalida', f'{campo}: esperado número.')
    return float(valor)

def _escapar_no_tikz(texto):
    return texto.replace('\\n', ' ')

def _fonte_do_diagrama(largura, linhas):
    return 6.0 if largura < 55 or linhas > 8 else 8.0

PROJECT_DIR = Path(__file__).parent
dados = json.loads(${JSON.stringify(JSON.stringify(json))})
try:
    layout = analisar_composicao(dados, 80, PROJECT_DIR)
    tikz, _ = tikz_composicao(dados, 80, PROJECT_DIR)
    tikz_render, png, avisos = rasterizar_composicao_local(dados, 80, PROJECT_DIR, 300)
    Path(PROJECT_DIR / 'render.png').write_bytes(png)
    print(json.dumps({'ok': True, 'layout': [{'id': n['id'], 'x': n['x'], 'y': n['y'], 'w': n['largura'], 'h': n['altura']} for n in layout['instancias']], 'tikz': tikz, 'tikzRender': tikz_render, 'avisos': avisos, 'pngBytes': len(png)}))
except Falha as erro:
    print(json.dumps({'ok': False, 'erro': erro.codigo, 'mensagem': str(erro), **erro.detalhes}))
    raise SystemExit(2)
`);
  const run = (env = {}) => spawnSync(python, [script], {
    encoding: 'utf8', timeout: 120000, env: { ...process.env, ...env, PATH: pathBin },
  });
  return { dir, run };
}

const resposta = (resultado) => JSON.parse(resultado.stdout);

test('reutiliza o mesmo SVG em três instâncias com estados, rótulos e setas', (t) => {
  const { dir, run } = montar(t);
  const resultado = run();
  assert.equal(resultado.status, 0, resultado.stdout + resultado.stderr);
  const saida = resposta(resultado);
  assert.equal(saida.ok, true);
  assert.equal(saida.layout.length, 3);
  assert.equal(saida.tikz.match(/\\includegraphics/gu)?.length, 3);
  assert.match(saida.tikz, /Entrada/u);
  assert.match(saida.tikz, /Processamento/u);
  assert.match(saida.tikz, /concluido/u);
  assert.match(saida.tikz, /dados/u);
  assert.match(saida.tikz, /resultado/u);
  assert.match(saida.tikz, /fontsize\{8\}\{9\.6\}/u, 'rótulos de seta mantêm a fonte legível dos cartões');
  assert.equal(saida.tikz.match(/\\draw\[->/gu)?.length, 2);
  assert.deepEqual(readFileSync(path.join(dir, 'render.png')).subarray(0, 8),
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  assert.deepEqual(saida.avisos, []);
});

test('layout automático não sobrepõe caixas; x/y explícitos substituem coordenadas', (t) => {
  const automatica = montar(t);
  const antes = resposta(automatica.run());
  assert.equal(antes.ok, true);
  for (let i = 0; i < antes.layout.length; i += 1) {
    for (let j = i + 1; j < antes.layout.length; j += 1) {
      const a = antes.layout[i]; const b = antes.layout[j];
      const separadas = Math.abs(a.x - b.x) >= (a.w + b.w) / 2 || Math.abs(a.y - b.y) >= (a.h + b.h) / 2;
      assert.equal(separadas, true, `${a.id} e ${b.id} não se sobrepõem`);
    }
  }
  const override = montar(t, { json: { ...dados, instancias: [
    { ...dados.instancias[0], x: 22, y: 26 },
    { ...dados.instancias[1], x: 58, y: 26 },
  ], setas: [{ de: 'entrada', para: 'processo', rotulo: 'vai' }] } });
  const ajustada = resposta(override.run());
  assert.equal(ajustada.ok, true, JSON.stringify(ajustada));
  assert.equal(ajustada.layout[0].x, 22);
  assert.equal(ajustada.layout[0].y, 26);
  assert.equal(ajustada.layout[1].x, 58);
  assert.equal(ajustada.layout[1].y, 26);
});

test('recusa recurso ausente, SVG externo e conversor ausente sem gerar saída', (t) => {
  const ausente = montar(t, { svgTexto: null });
  const falhaArquivo = resposta(ausente.run());
  assert.equal(falhaArquivo.erro, 'imagem_ausente');
  assert.equal(falhaArquivo.ok, false);
  assert.equal(existsSync(path.join(ausente.dir, 'render.png')), false);

  const inseguro = montar(t, { svgTexto: '<svg xmlns="http://www.w3.org/2000/svg"><image href="https://example.invalid/x.png"/></svg>' });
  assert.equal(resposta(inseguro.run()).erro, 'svg_inseguro');

  const referenciaMista = montar(t, { svgTexto: '<svg xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="g"/></defs><rect style="fill:url(#g);filter:url(https://example.invalid/filtro.svg#x)" width="20" height="20"/></svg>' });
  assert.equal(resposta(referenciaMista.run()).erro, 'svg_inseguro');

  const referenciaIncompleta = montar(t, { svgTexto: '<svg xmlns="http://www.w3.org/2000/svg"><rect style="fill:url(#g);filter:url(https://example.invalid/filtro.svg" width="20" height="20"/></svg>' });
  assert.equal(resposta(referenciaIncompleta.run()).erro, 'svg_inseguro');

  const semConversor = montar(t, { pathBin: '' });
  const falhaConversor = resposta(semConversor.run());
  assert.equal(falhaConversor.erro, 'conversor_svg_ausente');
  assert.equal(falhaConversor.ok, false);
  assert.equal(existsSync(path.join(semConversor.dir, 'render.png')), false);
});

test('recusa coordenadas com sobreposição e corte, sem PNG final', (t) => {
  const sobreposicao = montar(t, { json: { ...dados, instancias: [
    { ...dados.instancias[0], x: 40, y: 30 },
    { ...dados.instancias[1], x: 40, y: 30 },
  ], setas: [] } });
  const falhaSobreposicao = resposta(sobreposicao.run());
  assert.equal(falhaSobreposicao.erro, 'instancias_sobrepostas');
  assert.equal(falhaSobreposicao.ok, false);
  assert.equal(existsSync(path.join(sobreposicao.dir, 'render.png')), false);
});

test('recusa diagramas altos demais para uma página antes de rasterizar', (t) => {
  const muitos = montar(t, { json: { ...dados, instancias: Array.from({ length: 80 }, (_, indice) => ({
    id: `item-${indice}`, recurso: 'simbolo', rotulo: `Item ${indice}`, estado: 'ativo',
  })), setas: [] } });
  const falha = resposta(muitos.run());
  assert.equal(falha.ok, false);
  assert.equal(falha.erro, 'composicao_alta_demais', falha.mensagem);
  assert.match(falha.mensagem, /limite é 240 mm/u);
  assert.equal(existsSync(path.join(muitos.dir, 'render.png')), false);
});
