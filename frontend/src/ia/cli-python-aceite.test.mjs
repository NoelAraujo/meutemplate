import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { instalarDomFalso } from '../test-dom.mts';
import { gerarCliPython } from './cli-python.mts';
import { gerarSchema } from './schema.mts';
import { CATALOGO, defaultsDoTipo } from '../blocks/catalogo.mts';
import { parsear } from '../projeto.mts';
import { blocosVisiveis, normalizarMaterial } from '../material.mts';

instalarDomFalso();
const { gerarTeX } = await import('../exportar.ts');
const { numerarBlocos } = await import('../paginar/numeracao.ts');

test('um exercício completo atravessa agrupamento, movimento, cópia, edição e versões sem perder vínculos', (t) => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'artbook-aceite-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const projeto = path.join(dir, 'projeto.ndjson');
  const cli = path.join(dir, 'artbook.py');
  writeFileSync(cli, gerarCliPython(5));
  writeFileSync(path.join(dir, 'artbook.schema.json'), JSON.stringify(gerarSchema()));
  mkdirSync(path.join(dir, 'imagens'));
  const imagem = path.join(dir, 'imagens', 'figura.png');
  writeFileSync(imagem, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aN1sAAAAASUVORK5CYII=', 'base64'));
  const bloco = (id, tipo, dados) => ({
    i: id, T: CATALOGO.find((item) => item.tipo === tipo).chaveCurta ?? tipo,
    d: { ...defaultsDoTipo(tipo), ...dados },
  });
  const documento = [
    { f: 'meutemplate/ndjson/1', v: 4, l: false, n: false, p: { id: 'artbook', versao: 1 }, m: {} },
    bloco('cap1', 'capitulo', { titulo: 'Primeiro capítulo' }),
    bloco('enunciado', 'paragrafo', { texto: 'ENUNCIADO ORIGINAL. Veja a \\ref{fig:exercicio}.', _papel: 'enunciado' }),
    bloco('codigo', 'codigo', { codigo: 'print(2 + 3)', _papel: 'enunciado' }),
    bloco('figura', 'figura', { imagem: 'imagens/figura.png', legenda: 'Figura didática', etiqueta: 'fig:exercicio', _papel: 'enunciado' }),
    bloco('nota', 'nota-lateral', { corpo: 'NOTA DO EXERCÍCIO.', blocoLateral: 'enunciado', _papel: 'enunciado' }),
    bloco('resolucao', 'paragrafo', { texto: 'RESOLUCAO RESERVADA AO PROFESSOR.', _papel: 'resolucao' }),
    bloco('cap2', 'capitulo', { titulo: 'Segundo capítulo' }),
    bloco('texto', 'paragrafo', { texto: 'Texto corrido de apoio.' }),
  ];
  const original = documento.map((item) => JSON.stringify(item)).join('\n') + '\n';
  writeFileSync(projeto, original);
  const run = (...args) => {
    const resultado = spawnSync('python3', [cli, '--projeto', projeto, ...args], { encoding: 'utf8' });
    assert.equal(resultado.status, 0, resultado.stdout + resultado.stderr);
    return JSON.parse(resultado.stdout);
  };
  const ler = () => readFileSync(projeto, 'utf8').trimEnd().split('\n').map((linha) => JSON.parse(linha));
  const simular = (...args) => {
    const antes = readFileSync(projeto);
    const resultado = run(...args, '--simular');
    assert.equal(resultado.simulado, true);
    assert.deepEqual(readFileSync(projeto), antes, 'simulação nunca grava o projeto');
    return resultado;
  };

  const selecao = ['enunciado', 'codigo', 'figura', 'nota', 'resolucao'];
  const agrupamento = ['agrupar', '--grupo', 'atividade', '--de', 'enunciado', '--ate', 'resolucao'];
  assert.deepEqual(simular(...agrupamento).operacoes[0].blocos, selecao);
  run(...agrupamento);
  const mover = ['mover-grupo', '--grupo', 'atividade', '--depois', 'cap2'];
  assert.deepEqual(simular(...mover).operacoes[0].blocos, selecao);
  run(...mover);
  assert.deepEqual(ler().slice(1).map((item) => item.i), ['cap1', 'cap2', ...selecao, 'texto']);
  simular('duplicar', '--grupo', 'atividade');
  const copia = run('duplicar', '--grupo', 'atividade').operacoes[0];
  const duplicados = ler().filter((item) => copia.ids.includes(item.i));
  assert.equal(duplicados.length, selecao.length);
  const novoEnunciado = duplicados.find((item) => item.T === 'p' && item.d._papel === 'enunciado');
  const novaFigura = duplicados.find((item) => item.T === 'f');
  assert.equal(duplicados.find((item) => item.T === 'n').d.blocoLateral, novoEnunciado.i);
  assert.notEqual(novaFigura.d.etiqueta, 'fig:exercicio');
  assert.ok(novoEnunciado.d.texto.includes(`\\ref{${novaFigura.d.etiqueta}}`));
  assert.equal(readFileSync(imagem).length > 0, true);

  const arquivoTexto = path.join(dir, 'atividade.txt');
  run('exportar-texto', '--grupo', copia.grupo, '--saida', arquivoTexto);
  writeFileSync(arquivoTexto, readFileSync(arquivoTexto, 'utf8').replace('ENUNCIADO ORIGINAL.', 'ENUNCIADO REVISADO com $x=5$.'));
  simular('importar-texto', '--arquivo', arquivoTexto);
  const antesImportacao = readFileSync(projeto);
  run('importar-texto', '--arquivo', arquivoTexto);
  assert.deepEqual(readFileSync(projeto + '.backup'), antesImportacao, 'backup recupera o estado anterior à edição');
  const final = ler();
  assert.match(final.find((item) => item.i === novoEnunciado.i).d.texto, /ENUNCIADO REVISADO com \$x=5\$/u);
  for (const id of selecao) {
    const antes = documento.find((item) => item.i === id);
    const depois = final.find((item) => item.i === id);
    assert.deepEqual(depois.d, { ...antes.d, _grupo: 'atividade' }, 'a cópia não altera o conteúdo original');
  }
  const ids = final.slice(1).map((item) => item.i);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(run('conferir').ok, true);

  const aberto = parsear(readFileSync(projeto, 'utf8'));
  assert.equal(aberto.ok, true);
  const salvo = readFileSync(projeto);
  for (const versao of ['aluno', 'professor']) {
    const material = normalizarMaterial({ versao });
    const doc = { ...aberto.projeto, metadadosAcademicos: { ...aberto.projeto.metadadosAcademicos, material } };
    const visiveis = blocosVisiveis(doc.blocks, material);
    const { numeros } = numerarBlocos({ ...doc, blocks: visiveis });
    const tex = gerarTeX(doc, numeros);
    const impresso = tex.replace(/\\begin\{comment\}[\s\S]*?\\end\{comment\}/gu, '');
    assert.match(impresso, /ENUNCIADO ORIGINAL/u);
    assert.match(impresso, /ENUNCIADO REVISADO/u);
    assert.match(impresso, /imagens\/figura\.png/u);
    if (versao === 'aluno') assert.doesNotMatch(impresso, /RESOLUCAO RESERVADA/u);
    else assert.match(impresso, /RESOLUCAO RESERVADA/u);
    writeFileSync(path.join(dir, `${versao}.tex`), tex);
  }
  assert.deepEqual(readFileSync(projeto), salvo, 'gerar versões nunca modifica o projeto');
});
