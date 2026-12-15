// A CLI Python gerada precisa validar o bloco F, os campos novos do R, o
// `_area` e as lacunas no texto — o schema é a única fonte de validação dela.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { gerarCliPython } from './cli-python.mts';
import { gerarSchema } from './schema.mts';

test('artbook.py aceita folha, áreas, espaço de resposta novo e lacunas', (t) => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'artbook-cli-folha-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const projeto = path.join(dir, 'projeto.ndjson');
  const cli = path.join(dir, 'artbook.py');
  writeFileSync(cli, gerarCliPython(5));
  writeFileSync(path.join(dir, 'artbook.schema.json'), JSON.stringify(gerarSchema()));
  const linhas = [
    { f: 'meutemplate/ndjson/1', v: 4, l: false, n: false, p: { id: 'artbook', versao: 1 }, m: {} },
    {
      i: 'bfolha01', T: 'F',
      d: {
        titulo: 'Ciclo da água', subtitulo: 'Leia e responda.', modelo: 'mista',
        papel: 'pautado', densidade: 'compacta', cabecalho: true,
      },
    },
    {
      i: 'bp1', T: 'p',
      d: {
        texto: 'A água {{evapora}} e forma {{nuvens|letras|30}}.',
        _papel: 'enunciado', _grupo: 'exercicio-agua', _area: 'a',
      },
    },
    {
      i: 'br1', T: 'R',
      d: {
        rotulo: 'Resposta', linhas: '4', estilo: 'linhas', rotuloFlutuante: true,
        alturaMm: 45, papel: 'pautado', lado: 'sim', rotuloLado: 'Cálculo',
        resposta: 'Vapor de água.', respostaLado: 'Q = m·L', desenho: false, _area: 'a',
      },
    },
  ];
  writeFileSync(projeto, linhas.map((linha) => JSON.stringify(linha)).join('\n') + '\n');
  const rodar = (...args) => {
    const resultado = spawnSync('python3', [cli, '--projeto', projeto, ...args], { encoding: 'utf8' });
    assert.equal(resultado.stderr, '', resultado.stderr);
    return { status: resultado.status, saida: JSON.parse(resultado.stdout) };
  };

  const conferido = rodar('conferir');
  assert.equal(conferido.status, 0, JSON.stringify(conferido.saida));
  assert.equal(conferido.saida.ok, true);
  assert.deepEqual(conferido.saida.avisos, []);

  const tipo = rodar('tipos', '--tipo', 'folha');
  assert.equal(tipo.status, 0, JSON.stringify(tipo.saida));
  assert.equal(tipo.saida.T, 'F');

  // Um valor fora do enum do modelo continua sendo recusado.
  const modeloInvalido = path.join(dir, 'invalido.json');
  writeFileSync(modeloInvalido, JSON.stringify({ modelo: 'inexistente' }));
  const antes = readFileSync(projeto, 'utf8');
  const alterado = spawnSync('python3', [cli, '--projeto', projeto, 'alterar', '--id', 'bfolha01', '--dados-arquivo', modeloInvalido], { encoding: 'utf8' });
  assert.equal(alterado.status, 2);
  assert.equal(readFileSync(projeto, 'utf8'), antes);
});
