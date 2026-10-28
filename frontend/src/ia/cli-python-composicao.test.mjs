import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { gerarCliPython } from './cli-python.mts';
import { gerarSchema } from './schema.mts';

const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="60"><rect x="4" y="4" width="72" height="52" fill="#ddd" stroke="#111"/></svg>';
const composicao = (imagem = 'imagens/simbolo.svg') => ({
  tipo: 'composicao',
  resources: [{ id: 'simbolo', imagem }],
  instancias: [
    { id: 'origem', recurso: 'simbolo', rotulo: 'Origem', estado: 'ativo' },
    { id: 'destino', recurso: 'simbolo', rotulo: 'Destino', estado: 'pendente' },
  ],
  setas: [{ de: 'origem', para: 'destino', rotulo: 'segue' }],
});

function preparar(t) {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'artbook-cli-composicao-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(path.join(dir, 'imagens'));
  writeFileSync(path.join(dir, 'imagens/simbolo.svg'), svg);
  const projeto = path.join(dir, 'projeto.ndjson');
  const cli = path.join(dir, 'artbook.py');
  writeFileSync(cli, gerarCliPython(5));
  writeFileSync(path.join(dir, 'artbook.schema.json'), JSON.stringify(gerarSchema()));
  writeFileSync(projeto, [
    { f: 'artbook/ndjson/1', v: 4, l: false, n: false, p: { id: 'artbook', versao: 1 }, m: {} },
    { i: 'cap1', T: 'c', d: { numero: '', prefixo: '', titulo: 'Aula' } },
  ].map((linha) => JSON.stringify(linha)).join('\n') + '\n');
  const executar = (...args) => spawnSync('python3', [cli, '--projeto', projeto, ...args], { encoding: 'utf8' });
  const json = (resultado) => {
    assert.equal(resultado.stderr, '', resultado.stderr);
    return JSON.parse(resultado.stdout);
  };
  const dados = (valor, nome = 'composicao.json') => {
    const arquivo = path.join(dir, nome);
    writeFileSync(arquivo, JSON.stringify(valor));
    return arquivo;
  };
  const linhas = () => readFileSync(projeto, 'utf8').trimEnd().split('\n').map((linha) => JSON.parse(linha));
  return { dir, projeto, cli, executar, json, dados, linhas };
}

test('insere e atualiza composição com PNG, preserva ID e guarda fonte canônica em d.diagrama', (t) => {
  const env = preparar(t);
  const entrada = env.dados(composicao());
  const inserido = env.json(env.executar('diagrama', '--dados', entrada, '--largura-mm', '80', '--inserir-depois', 'cap1', '--png'));
  assert.equal(inserido.ok, true, JSON.stringify(inserido));
  assert.equal(inserido.gravado, true);
  const figura = env.linhas().find((linha) => linha.T === 'f');
  const id = figura.i;
  const renderizado = figura.d.diagrama.resources[0].caminho;
  assert.deepEqual(figura.d.diagrama, {
    ...composicao(), resources: [{ ...composicao().resources[0], caminho: renderizado }], versao: 1,
  });
  assert.match(figura.d.tikz, /^% artbook-composicao: fonte canonica editavel em d\.diagrama/u);
  assert.match(figura.d.tikz, /\\detokenize\{imagens\/[a-f0-9]{24}\.png\}/u);
  assert.doesNotMatch(figura.d.tikz, /artbook-composicao-|\/tmp\//u);
  assert.equal(existsSync(path.join(env.dir, renderizado)), true, 'PNG convertido de recurso SVG é asset relativo persistente');
  assert.match(figura.d.imagem, /^imagens\/[a-f0-9]{24}\.png$/u);
  assert.deepEqual(readFileSync(path.join(env.dir, figura.d.imagem)).subarray(0, 8),
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));

  const atualizadaDados = { ...composicao(), instancias: composicao().instancias.map((item) => ({ ...item })), titulo: 'Fonte portátil' };
  atualizadaDados.instancias[0].rotulo = 'Início';
  const atualizada = env.json(env.executar('diagrama', '--dados', env.dados(atualizadaDados, 'atualizada.json'),
    '--atualizar', id, '--largura-mm', '80', '--png'));
  assert.equal(atualizada.gravado, true);
  const figuraAtualizada = env.linhas().find((linha) => linha.T === 'f');
  assert.equal(figuraAtualizada.i, id);
  assert.equal(figuraAtualizada.d.diagrama.instancias[0].rotulo, 'Início');
  assert.match(figuraAtualizada.d.imagem, /^imagens\/[a-f0-9]{24}\.png$/u);
});

test('simulação e falhas por imagem ausente ou URL SVG externa não alteram o projeto nem assets', (t) => {
  const env = preparar(t);
  const entrada = env.dados(composicao());
  const original = readFileSync(env.projeto);
  const simulacao = env.json(env.executar('diagrama', '--dados', entrada, '--inserir-depois', 'cap1', '--png', '--simular'));
  assert.equal(simulacao.simulado, true);
  assert.deepEqual(readFileSync(env.projeto), original);
  assert.equal(env.linhas().some((linha) => linha.T === 'f'), false);
  assert.deepEqual(readdirSync(path.join(env.dir, 'imagens')).filter((nome) => nome.endsWith('.png')), [],
    'simulação não grava PNG final nem render de recurso');

  const ausente = env.json(env.executar('diagrama', '--dados', env.dados(composicao('imagens/ausente.svg'), 'ausente.json'),
    '--inserir-depois', 'cap1', '--png'));
  assert.equal(ausente.ok, false);
  assert.deepEqual(readFileSync(env.projeto), original);
  assert.equal(env.linhas().some((linha) => linha.T === 'f'), false);

  writeFileSync(path.join(env.dir, 'imagens/externo.svg'), '<svg xmlns="http://www.w3.org/2000/svg"><rect style="fill:url(#interno);filter:url(https://example.invalid/filtro.svg#x)" width="20" height="20"/></svg>');
  const externo = env.json(env.executar('diagrama', '--dados', env.dados(composicao('imagens/externo.svg'), 'externo.json'),
    '--inserir-depois', 'cap1', '--png'));
  assert.equal(externo.ok, false);
  assert.equal(externo.erro, 'svg_inseguro');
  assert.deepEqual(readFileSync(env.projeto), original);
  assert.equal(env.linhas().some((linha) => linha.T === 'f'), false);
});

test('exporta composição para PNG avulso e não oferece TikZ que dependa de assets temporários', (t) => {
  const env = preparar(t);
  const entrada = env.dados(composicao());
  const original = readFileSync(env.projeto);
  const png = path.join(env.dir, 'composicao.png');
  const resultado = env.json(env.executar('diagrama', '--dados', entrada, '--png', png));
  assert.equal(resultado.ok, true, JSON.stringify(resultado));
  assert.deepEqual(readFileSync(png).subarray(0, 8), Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  assert.deepEqual(readFileSync(env.projeto), original);
  assert.deepEqual(readdirSync(path.join(env.dir, 'imagens')).filter((nome) => nome.endsWith('.png')), []);

  const tikz = env.json(env.executar('diagrama', '--dados', entrada, '--saida', path.join(env.dir, 'preview.tikz')));
  assert.equal(tikz.ok, false);
  assert.equal(tikz.erro, 'png_composicao_obrigatorio');
  assert.equal(existsSync(path.join(env.dir, 'preview.tikz')), false);
});

test('modelo portátil leva SVG e PNG renderizado e permite regenerar composição no projeto destino', (t) => {
  const env = preparar(t);
  const entrada = env.dados(composicao());
  env.json(env.executar('diagrama', '--dados', entrada, '--inserir-depois', 'cap1', '--png'));
  const figuraOrigem = env.linhas().find((linha) => linha.T === 'f');
  env.json(env.executar('agrupar', '--grupo', 'cena', '--id', figuraOrigem.i));
  const modelo = path.join(env.dir, 'cena.artbook-modelo.zip');
  env.json(env.executar('modelo', 'salvar', '--grupo', 'cena', '--nome', 'Cena', '--saida', modelo));

  const destino = path.join(env.dir, 'destino');
  mkdirSync(path.join(destino, 'imagens'), { recursive: true });
  writeFileSync(path.join(destino, 'artbook.schema.json'), JSON.stringify(gerarSchema()));
  const projetoDestino = path.join(destino, 'projeto.ndjson');
  writeFileSync(projetoDestino, [
    { f: 'artbook/ndjson/1', v: 4, l: false, n: false, p: { id: 'artbook', versao: 1 }, m: {} },
    { i: 'cap1', T: 'c', d: { numero: '', prefixo: '', titulo: 'Aula destino' } },
  ].map((linha) => JSON.stringify(linha)).join('\n') + '\n');
  const executarDestino = (...args) => spawnSync('python3', [env.cli, '--projeto', projetoDestino, ...args], { encoding: 'utf8' });
  const inserido = env.json(executarDestino('modelo', 'inserir', '--arquivo', modelo, '--depois', 'cap1'));
  assert.equal(inserido.gravado, true);
  let linhasDestino = readFileSync(projetoDestino, 'utf8').trimEnd().split('\n').map((linha) => JSON.parse(linha));
  let figura = linhasDestino.find((linha) => linha.T === 'f');
  const idImportado = figura.i;
  const imagemFonte = figura.d.diagrama.resources[0].imagem;
  const imagemRaster = figura.d.diagrama.resources[0].caminho;
  assert.match(imagemFonte, /^imagens\/(?:simbolo|[a-f0-9]{24})\.svg$/u);
  assert.match(imagemRaster, /^imagens\/[a-f0-9]{24}\.png$/u);
  assert.equal(existsSync(path.join(destino, imagemFonte)), true);
  assert.equal(existsSync(path.join(destino, imagemRaster)), true);
  assert.ok(figura.d.tikz.includes(`\\detokenize{${imagemRaster}}`));

  const fonteRegenerar = path.join(env.dir, 'importada.json');
  writeFileSync(fonteRegenerar, JSON.stringify(figura.d.diagrama));
  const atualizada = spawnSync('python3', [env.cli, '--projeto', projetoDestino, 'diagrama', '--dados', fonteRegenerar,
    '--atualizar', idImportado, '--png'], { encoding: 'utf8' });
  assert.equal(atualizada.stderr, '', atualizada.stderr);
  const resposta = JSON.parse(atualizada.stdout);
  assert.equal(resposta.gravado, true, JSON.stringify(resposta));
  linhasDestino = readFileSync(projetoDestino, 'utf8').trimEnd().split('\n').map((linha) => JSON.parse(linha));
  figura = linhasDestino.find((linha) => linha.T === 'f');
  assert.equal(figura.i, idImportado);
  assert.equal(figura.d.diagrama.resources[0].imagem, imagemFonte);
  assert.match(figura.d.diagrama.resources[0].caminho, /^imagens\/[a-f0-9]{24}\.png$/u);
  assert.equal(existsSync(path.join(destino, figura.d.diagrama.resources[0].caminho)), true);
  assert.ok(figura.d.tikz.includes(`\\detokenize{${figura.d.diagrama.resources[0].caminho}}`));
  assert.equal(existsSync(path.join(destino, figura.d.imagem)), true);
});
