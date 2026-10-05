import test from 'node:test';
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { extrair } from './extrair.mts';

const codigos = (saida) => saida.problemas.map(({ codigo }) => codigo);

test('X1: extrai NDJSON limpo, na ordem, sem problemas e com linhas originais', () => {
  const saida = extrair('{"id":"a"}\n{"id":"b"}\n{"id":"c"}');
  assert.deepEqual(saida.objetos.map(({ valor, linha }) => [valor.id, linha]), [['a', 1], ['b', 2], ['c', 3]]);
  assert.deepEqual(saida.problemas, []);
});

test('X2: ignora texto e cercas json, ndjson e sem linguagem e informa o reparo', () => {
  for (const cerca of ['```json', '```ndjson', '```']) {
    const saida = extrair(`Aqui está o trecho:\n${cerca}\n{"id":"a"}\n{"id":"b"}\n\`\`\`\nObservações: pronto.`);
    assert.deepEqual(saida.objetos.map(({ valor }) => valor.id), ['a', 'b']);
    assert.ok(codigos(saida).includes('texto-extra'));
  }
});

test('X3: varre objetos multilinha intercalados, respeitando chaves e escapes em strings', () => {
  const texto = '{"id":"a"}\n{\n "id":"b",\n "texto":"use {chaves}, \\\"aspas\\\" e \\n literal"\n}\n{"id":"c"}';
  const saida = extrair(texto);
  assert.deepEqual(saida.objetos.map(({ valor, linha }) => [valor.id, linha]), [['a', 1], ['b', 2], ['c', 6]]);
  assert.equal(saida.objetos[1].valor.texto, 'use {chaves}, "aspas" e \n literal');
});

test('X4: cada item-objeto de um array vira bloco com sua própria linha', () => {
  const saida = extrair('[\n {"id":"a"},\n {"id":"b"}\n]');
  assert.deepEqual(saida.objetos.map(({ valor, linha }) => [valor.id, linha]), [['a', 2], ['b', 3]]);
});

test('X5: expande wrapper blocks e extrai cabeçalho do formato do projeto', () => {
  const saida = extrair('{\n "f":"artbook/ndjson/1",\n "blocks":[\n  {"id":"a"},\n  {"id":"b"}\n ]\n}');
  assert.equal(saida.cabecalho.f, 'artbook/ndjson/1');
  assert.deepEqual(saida.objetos.map(({ valor, linha }) => [valor.id, linha]), [['a', 4], ['b', 5]]);
  const cabecalhoSeparado = extrair('{"f":"artbook/ndjson/1","versao":1}\n{"id":"a"}');
  assert.equal(cabecalhoSeparado.cabecalho.versao, 1);
  assert.deepEqual(cabecalhoSeparado.objetos.map(({ valor }) => valor.id), ['a']);
});

test('X6: remove vírgulas finais apenas após falha de parse e preserva vírgulas em strings', () => {
  const saida = extrair('{"id":"a",}\n[{"id":"b",}, {"id":"c"}]\n{"id":"d","texto":"vírgula ,} e ,]"}');
  assert.deepEqual(saida.objetos.map(({ valor }) => valor.id), ['a', 'b', 'c', 'd']);
  assert.equal(codigos(saida).filter((codigo) => codigo === 'virgula-sobrando').length, 2);
  assert.equal(saida.objetos[3].valor.texto, 'vírgula ,} e ,]');
});

test('X7: mantém blocos completos e informa o número/linha do bloco cortado', () => {
  const saida = extrair('{"id":"1"}\n{"id":"2"}\n{"id":"3"}\n{\n "id":"4",\n "texto":"cortado');
  assert.deepEqual(saida.objetos.map(({ valor }) => valor.id), ['1', '2', '3']);
  const problema = saida.problemas.find(({ codigo }) => codigo === 'cortada');
  assert.match(problema.mensagem, /bloco 4/);
  assert.match(problema.paraIA, /continuar de onde parou/);
  assert.equal(problema.linha, 4);
});

test('X8: texto sem JSON e entrada vazia têm erro acionável', () => {
  for (const texto of ['A resposta é apenas texto.', '', '   \n\t']) {
    const saida = extrair(texto);
    assert.deepEqual(saida.objetos, []);
    assert.ok(codigos(saida).includes('vazia'));
    assert.ok(saida.problemas[0].paraIA.length > 0);
  }
});

test('X9: rejeita texto acima de 4 MiB antes de percorrer o conteúdo', () => {
  const grande = 'x'.repeat(4 * 1024 * 1024 + 1);
  const inicio = performance.now();
  const saida = extrair(grande);
  const duracao = performance.now() - inicio;
  assert.deepEqual(codigos(saida), ['grande-demais']);
  assert.ok(duracao < 50, `demorou ${duracao.toFixed(1)} ms`);
});

test('rejeita resposta UTF-8 acima do limite mesmo quando length é menor', () => {
  const texto = 'é'.repeat(2 * 1024 * 1024 + 1);
  assert.deepEqual(codigos(extrair(texto)), ['grande-demais']);
});

test('recusa mais de 3.000 objetos sem manter resultado parcial', () => {
  const texto = Array.from({ length: 3001 }, (_, id) => `{"id":${id}}`).join('\n');
  const saida = extrair(texto);
  assert.deepEqual(saida.objetos, []);
  assert.deepEqual(codigos(saida), ['grande-demais']);
});

test('barra solitária de comando LaTeX é dobrada em vez de descartar o bloco', () => {
  const resposta = '{"i":"p1","T":"p","d":{"texto":"Segundo \\citeonline{nbr6118} e \\eqref{eq:1}"}}';
  const saida = extrair(resposta);
  assert.equal(saida.objetos.length, 1);
  assert.equal(saida.objetos[0].valor.d.texto, 'Segundo \\citeonline{nbr6118} e \\eqref{eq:1}');
  assert.ok(saida.problemas.some(({ codigo }) => codigo === 'escape-invalido'));
});
