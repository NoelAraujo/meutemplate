import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { FONTE_RASTERIZADOR_TIKZ_PYTHON } from './diagramas-python.mts';

const python = spawnSync('which', ['python3'], { encoding: 'utf8' }).stdout.trim();
const tikz = String.raw`% artbook-diagrama: {}
\begin{tikzpicture}[x=1mm,y=1mm]
  \draw[->] (0,0) -- (35,0);
  \draw[fill=black!15] (3,4) rectangle (19,9);
  \node at (11,6.5) {Coleta};
  \node at (29,5) {Fim};
\end{tikzpicture}`;

function harness(destino, desenho, dpi = 300) {
  const destinoPython = destino === null ? 'None' : JSON.stringify(destino);
  return `${FONTE_RASTERIZADOR_TIKZ_PYTHON}\n
import json

class Falha(Exception):
    def __init__(self, codigo, mensagem, **detalhes):
        super().__init__(mensagem)
        self.codigo = codigo
        self.detalhes = detalhes

def falhar(codigo, mensagem, **detalhes):
    raise Falha(codigo, mensagem, **detalhes)

try:
    saida = rasterizar_tikz_png_local(${JSON.stringify(desenho)}, ${dpi})
    if ${destinoPython} is not None:
        saida = gravar_png_local_atomico(saida, ${destinoPython})
        print(json.dumps({'ok': True, **saida, 'dpi': ${dpi}}))
    else:
        print(json.dumps({'ok': True, 'bytes': len(saida), 'assinatura': saida[:8].hex()}))
except Falha as erro:
    print(json.dumps({'ok': False, 'erro': erro.codigo, 'mensagem': str(erro), **erro.detalhes}))
    raise SystemExit(2)
`;
}

function pasta(t) {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'artbook-diagramas-local-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test('rasteriza TikZ em PNG local via TeX Live e publica um PNG íntegro', (t) => {
  const dir = pasta(t);
  const script = path.join(dir, 'rasterizar.py');
  const png = path.join(dir, 'linha-do-tempo.png');
  writeFileSync(script, harness(png, tikz));
  const resultado = spawnSync(python, [script], { encoding: 'utf8', timeout: 120000 });
  assert.equal(resultado.status, 0, resultado.stdout + resultado.stderr);
  const saida = JSON.parse(resultado.stdout);
  assert.equal(saida.ok, true);
  assert.equal(saida.arquivo, png);
  assert.equal(saida.dpi, 300);
  const bytes = readFileSync(png);
  assert.deepEqual(bytes.subarray(0, 8), Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  assert.ok(bytes.readUInt32BE(16) > 100, 'largura em pixels proporcional ao desenho e dpi');
  assert.ok(bytes.readUInt32BE(20) > 20, 'altura em pixels proporcional ao desenho e dpi');
  assert.equal(readdirSync(dir).filter((nome) => nome.startsWith('.artbook-diagrama-')).length, 0,
    'artefatos auxiliares são removidos após rasterizar');
});

test('dependência ausente falha antes de criar ou substituir o PNG', (t) => {
  const dir = pasta(t);
  const script = path.join(dir, 'rasterizar.py');
  const png = path.join(dir, 'preexistente.png');
  const anterior = Buffer.from('png anterior intacto');
  writeFileSync(png, anterior);
  writeFileSync(script, harness(png, tikz));
  const resultado = spawnSync(python, [script], { encoding: 'utf8', env: { ...process.env, PATH: '' } });
  assert.equal(resultado.status, 2);
  const erro = JSON.parse(resultado.stdout);
  assert.equal(erro.erro, 'dependencia_ausente');
  assert.match(erro.mensagem, /xelatex, pdftoppm e kpsewhich/u);
  assert.deepEqual(readFileSync(png), anterior);
  assert.equal(readdirSync(dir).filter((nome) => nome.startsWith('.artbook-diagrama-')).length, 0);
});

test('pode compilar para bytes sem escrever arquivo de saída', (t) => {
  const dir = pasta(t);
  const script = path.join(dir, 'rasterizar.py');
  writeFileSync(script, harness(null, tikz));
  const resultado = spawnSync(python, [script], { encoding: 'utf8', timeout: 120000 });
  assert.equal(resultado.status, 0, resultado.stdout + resultado.stderr);
  const saida = JSON.parse(resultado.stdout);
  assert.equal(saida.ok, true);
  assert.match(saida.assinatura, /^89504e470d0a1a0a$/u);
  assert.ok(saida.bytes > 100);
  assert.deepEqual(readdirSync(dir), ['rasterizar.py']);
});

test('erro no TikZ mantém PNG anterior e remove arquivos temporários', (t) => {
  const dir = pasta(t);
  const script = path.join(dir, 'rasterizar.py');
  const png = path.join(dir, 'preexistente.png');
  const anterior = Buffer.from('png anterior intacto');
  writeFileSync(png, anterior);
  writeFileSync(script, harness(png, String.raw`\begin{tikzpicture}\artbookComandoInexistente\end{tikzpicture}`));
  const resultado = spawnSync(python, [script], { encoding: 'utf8', timeout: 120000 });
  assert.equal(resultado.status, 2);
  const erro = JSON.parse(resultado.stdout);
  assert.equal(erro.erro, 'compilacao_tikz_falhou');
  assert.match(erro.mensagem, /xelatex não conseguiu compilar/u);
  assert.deepEqual(readFileSync(png), anterior);
  assert.equal(readdirSync(dir).filter((nome) => nome.startsWith('.artbook-diagrama-')).length, 0);
});

test('recusa resolução fora da faixa sem escrever arquivo', (t) => {
  const dir = pasta(t);
  const script = path.join(dir, 'rasterizar.py');
  const png = path.join(dir, 'invalido.png');
  writeFileSync(script, harness(png, tikz, 10));
  const resultado = spawnSync(python, [script], { encoding: 'utf8' });
  assert.equal(resultado.status, 2);
  assert.equal(JSON.parse(resultado.stdout).erro, 'diagrama_invalido');
  assert.equal(readdirSync(dir).includes('invalido.png'), false);
});
