import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { FONTE_DIAGRAMA_PASSOS_PYTHON } from './diagramas-passos-python.mts';
import { FONTE_RASTERIZADOR_TIKZ_PYTHON } from './diagramas-python.mts';

const python = spawnSync('which', ['python3'], { encoding: 'utf8' }).stdout.trim();
const dados = {
  tipo: 'passos',
  titulo: 'Troca de valores',
  elementos: [
    { id: 'a', rotulo: '$a$' },
    { id: 'temp', rotulo: 'temporária' },
  ],
  quadros: [
    {
      titulo: 'Guardar o primeiro valor',
      valores: { a: '3', temp: '3' },
      acessados: ['a'],
      alterados: ['temp'],
      etapasConcluidas: ['Ler $a$'],
      duracao: '1 etapa',
    },
    {
      valores: { a: '5', temp: '3' },
      acessados: ['a', 'temp'],
      alterados: ['a'],
      etapasConcluidas: ['Copiar o segundo valor'],
    },
  ],
};

function pasta(t) {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'artbook-passos-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function executarPython(desenho, { rasterizar = false } = {}) {
  const renderizador = `${FONTE_DIAGRAMA_PASSOS_PYTHON}

def _fonte_da_figura(largura_mm):
    if largura_mm < 55:
        return 6.0
    if largura_mm < 75:
        return 7.0
    return 8.0

def texto_do_diagrama(valor, campo):
    if valor is None:
        return ''
    if not isinstance(valor, str):
        falhar('diagrama_invalido', f'{campo}: esperado texto.')
    return valor

class Falha(Exception):
    def __init__(self, codigo, mensagem):
        super().__init__(mensagem)
        self.codigo = codigo

def falhar(codigo, mensagem):
    raise Falha(codigo, mensagem)
`;
  return `${renderizador}
import json
dados = ${JSON.stringify(desenho)}
antes = json.dumps(dados, ensure_ascii=False, sort_keys=True)
try:
    tikz, avisos = _tikz_passos(dados, 80)
except Falha as erro:
    print(json.dumps({'ok': False, 'codigo': erro.codigo, 'mensagem': str(erro)}, ensure_ascii=False))
    raise SystemExit(2)
assert json.dumps(dados, ensure_ascii=False, sort_keys=True) == antes
${rasterizar ? "saida = rasterizar_tikz_png_local(tikz)\nprint(json.dumps({'ok': True, 'tikz': tikz, 'avisos': avisos, 'png': len(saida)}))" : "print(json.dumps({'ok': True, 'tikz': tikz, 'avisos': avisos}, ensure_ascii=False))"}
`;
}

test('gera quadros verticais numerados e destaca estados explicitamente sem alterar o JSON', (t) => {
  const dir = pasta(t);
  const script = path.join(dir, 'passos.py');
  writeFileSync(script, executarPython(dados));
  const resultado = spawnSync(python, [script], { encoding: 'utf8' });
  assert.equal(resultado.status, 0, resultado.stdout + resultado.stderr);
  const saida = JSON.parse(resultado.stdout);
  assert.equal(saida.ok, true);
  assert.deepEqual(saida.avisos, []);
  assert.match(saida.tikz, /1\. Guardar o primeiro valor/u);
  assert.match(saida.tikz, /2\. Quadro 2/u);
  assert.match(saida.tikz, /acessado:/u);
  assert.match(saida.tikz, /alterado:/u);
  assert.match(saida.tikz, /Etapa concluída:/u);
  assert.match(saida.tikz, /Duração didática:\} 1 etapa/u);
  assert.match(saida.tikz, /\\fontsize\{8\}\{9\.6\}\\selectfont/u,
    'em 80 mm a fonte compartilhada com a CLI respeita 8 pt');
  assert.equal((saida.tikz.match(/\\draw\[thick\]/gu) ?? []).length, 2);
});

test('recusa referências a elementos não declarados e identificadores repetidos', (t) => {
  const dir = pasta(t);
  for (const [nome, entrada] of [
    ['referencia', { ...dados, quadros: [{ acessados: ['fantasma'] }] }],
    ['id-duplicado', { ...dados, elementos: [...dados.elementos, { id: 'a', rotulo: 'outro a' }] }],
  ]) {
    const script = path.join(dir, `${nome}.py`);
    writeFileSync(script, executarPython(entrada));
    const resultado = spawnSync(python, [script], { encoding: 'utf8' });
    assert.equal(resultado.status, 2);
    assert.equal(JSON.parse(resultado.stdout).codigo, 'diagrama_invalido');
  }
});

test('o TikZ dos quadros compila e rasteriza localmente quando TeX Live está disponível', (t) => {
  const verifica = spawnSync('kpsewhich', ['standalone.cls'], { encoding: 'utf8' });
  const tikz = spawnSync('kpsewhich', ['tikz.sty'], { encoding: 'utf8' });
  if (verifica.status !== 0 || tikz.status !== 0) {
    t.skip('TeX Live não tem standalone.cls e tikz.sty instalados.');
    return;
  }
  const dir = pasta(t);
  const script = path.join(dir, 'compilar.py');
  const fonte = `${FONTE_RASTERIZADOR_TIKZ_PYTHON}\n${executarPython(dados, { rasterizar: true })}`;
  writeFileSync(script, fonte);
  const resultado = spawnSync(python, [script], { encoding: 'utf8', timeout: 120000 });
  assert.equal(resultado.status, 0, resultado.stdout + resultado.stderr);
  const saida = JSON.parse(resultado.stdout);
  assert.equal(saida.ok, true);
  assert.ok(saida.png > 100);
  const bytes = Buffer.from(saida.tikz, 'utf8');
  assert.ok(bytes.includes(Buffer.from('2. Quadro 2')));
});
