import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { CATALOGO } from '../blocks/catalogo.mts';
import { gerarSchema } from './schema.mts';
import { gerarCliPython } from './cli-python.mts';

const defaults = Object.fromEntries(CATALOGO.map(({ tipo, defaults }) => [tipo, defaults]));

function montar(t) {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'artbook-modelos-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const cli = path.join(dir, 'artbook.py');
  writeFileSync(cli, gerarCliPython(22));
  const origem = path.join(dir, 'origem');
  const destino = path.join(dir, 'destino');
  const destinoRuim = path.join(dir, 'destino-schema-incompativel');
  for (const pasta of [origem, destino, destinoRuim]) {
    mkdirSync(path.join(pasta, 'imagens'), { recursive: true });
    writeFileSync(path.join(pasta, 'artbook.schema.json'), JSON.stringify(gerarSchema()));
  }
  const modelo = path.join(dir, 'atividade.artbook-modelo.zip');
  const imagem = Buffer.from('imagem original');
  writeFileSync(path.join(origem, 'imagens', 'curva.png'), imagem);
  writeFileSync(path.join(destino, 'imagens', 'curva.png'), Buffer.from('imagem diferente'));

  const header = (material = {}) => ({
    f: 'meutemplate/ndjson/1', v: 4, l: false, n: false,
    p: { id: 'artbook', versao: 1 }, m: material,
  });
  const figura = {
    ...defaults.figura, imagem: 'imagens/curva.png', legenda: 'Curva', credito: 'Autoria Própria',
    etiqueta: 'fig:curva', _grupo: 'g',
  };
  const blocosOrigem = [
    { i: 'p1', T: 'p', d: { texto: 'Veja a \\ref{fig:curva}.', _grupo: 'g', campoDesconhecido: { preservar: true } } },
    { i: 'n1', T: 'n', d: { ...defaults['nota-lateral'], titulo: 'Nota', corpo: 'Explicação.', blocoLateral: 'p1', _grupo: 'g' } },
    { i: 'f1', T: 'f', d: figura },
    { i: 'fora', T: 'p', d: { texto: 'Texto fora do grupo.' } },
  ];
  const cabOrigem = header({ material: {
    layout: 'duas-colunas',
    grupos: { g: { tipo: 'proposto', papel: 'enunciado', campoFuturo: { chave: 1 } } },
    campoFuturo: 'manter',
  } });
  const projetoOrigem = path.join(origem, 'projeto.ndjson');
  writeFileSync(projetoOrigem, [cabOrigem, ...blocosOrigem].map((linha) => JSON.stringify(linha)).join('\n') + '\n');

  const figuraDestino = {
    ...defaults.figura, imagem: '', legenda: 'Existente', credito: 'Autoria Própria',
    etiqueta: 'fig:curva-modelo',
  };
  const projetoDestino = path.join(destino, 'projeto.ndjson');
  const cabDestino = header({ material: {
    layout: 'duas-colunas', grupos: { g: { tipo: 'outro' } }, configAdicional: { manter: true },
  } });
  const blocosDestino = [
    { i: 'base', T: 'p', d: { texto: 'Base' } },
    { i: 'f-existente', T: 'f', d: figuraDestino },
  ];
  const textoDestinoOriginal = [cabDestino, ...blocosDestino].map((linha) => JSON.stringify(linha)).join('\n') + '\n';
  writeFileSync(projetoDestino, textoDestinoOriginal);

  const projetoDestinoRuim = path.join(destinoRuim, 'projeto.ndjson');
  const textoDestinoRuim = [header({ material: { layout: 'uma-coluna' } }),
    { i: 'base', T: 'p', d: { texto: 'Base' } }]
    .map((linha) => JSON.stringify(linha)).join('\n') + '\n';
  writeFileSync(projetoDestinoRuim, textoDestinoRuim);
  const schemaRuim = gerarSchema();
  schemaRuim.oneOf = schemaRuim.oneOf.filter((ramo) => ramo.properties?.T?.const !== 'f');
  writeFileSync(path.join(destinoRuim, 'artbook.schema.json'), JSON.stringify(schemaRuim));

  const executar = (projeto, ...args) => spawnSync('python3', [cli, '--projeto', projeto, ...args], { encoding: 'utf8' });
  const json = (resultado) => {
    assert.equal(resultado.stderr, '', resultado.stderr);
    return JSON.parse(resultado.stdout);
  };
  return {
    origem, destino, destinoRuim, modelo, projetoOrigem, projetoDestino, projetoDestinoRuim,
    textoDestinoOriginal, textoDestinoRuim, imagem, executar, json,
  };
}

test('salva grupo com config/imagens e insere cópia compatível sem apagar metadados', (t) => {
  const env = montar(t);
  const simulacaoSalvar = env.json(env.executar(env.projetoOrigem, 'modelo', 'salvar',
    '--grupo', 'g', '--nome', 'Atividade', '--saida', env.modelo, '--simular'));
  assert.equal(simulacaoSalvar.simulado, true);
  assert.equal(simulacaoSalvar.imagens, 1);
  assert.equal(existsSync(env.modelo), false, 'salvar --simular não grava o ZIP');

  const salvo = env.json(env.executar(env.projetoOrigem, 'modelo', 'salvar',
    '--grupo', 'g', '--nome', 'Atividade', '--saida', env.modelo));
  assert.equal(salvo.gravado, true);
  assert.equal(existsSync(env.modelo), true);

  const simulado = env.json(env.executar(env.projetoDestino, 'modelo', 'inserir',
    '--arquivo', env.modelo, '--depois', 'base', '--simular'));
  assert.equal(simulado.simulado, true);
  assert.equal(simulado.grupo, 'g-copia');
  assert.equal(readFileSync(env.projetoDestino, 'utf8'), env.textoDestinoOriginal, 'inserir --simular não muda o projeto');
  assert.equal(existsSync(path.join(env.destino, simulado.imagensNovas[0])), false,
    'inserir --simular não grava imagens');

  const inserido = env.json(env.executar(env.projetoDestino, 'modelo', 'inserir',
    '--arquivo', env.modelo, '--depois', 'base'));
  assert.equal(inserido.gravado, true);
  assert.equal(inserido.grupo, 'g-copia');
  const linhas = readFileSync(env.projetoDestino, 'utf8').trimEnd().split('\n').map((linha) => JSON.parse(linha));
  const cabecalho = linhas[0];
  assert.equal(cabecalho.m.material.layout, 'duas-colunas');
  assert.equal(cabecalho.m.material.configAdicional.manter, true);
  assert.equal(cabecalho.m.material.grupos.g.tipo, 'outro');
  assert.deepEqual(cabecalho.m.material.grupos['g-copia'], {
    tipo: 'proposto', papel: 'enunciado', campoFuturo: { chave: 1 },
  });
  const novos = linhas.slice(1).filter((bloco) => bloco.d?._grupo === 'g-copia');
  assert.equal(novos.length, 3);
  assert.equal(new Set(linhas.slice(1).map((bloco) => bloco.i)).size, linhas.length - 1);
  const nota = novos.find((bloco) => bloco.T === 'n');
  assert.equal(nota.d.blocoLateral, novos.find((bloco) => bloco.T === 'p').i);
  assert.deepEqual(novos.find((bloco) => bloco.T === 'p').d.campoDesconhecido, { preservar: true });
  const figura = novos.find((bloco) => bloco.T === 'f');
  assert.equal(figura.d.etiqueta, 'fig:curva-modelo-2');
  assert.match(novos.find((bloco) => bloco.T === 'p').d.texto, /\\ref\{fig:curva-modelo-2\}/);
  assert.notEqual(figura.d.imagem, 'imagens/curva.png', 'colisão não sobrescreve imagem do destino');
  assert.deepEqual(readFileSync(path.join(env.destino, 'imagens', 'curva.png')), Buffer.from('imagem diferente'));
  assert.deepEqual(readFileSync(path.join(env.destino, figura.d.imagem)), env.imagem);
  assert.equal(readFileSync(env.projetoDestino + '.backup', 'utf8'), env.textoDestinoOriginal);
});

test('vínculo lateral para ID externo recusa salvar modelo; schema de destino recusa inserção sem arquivos parciais', (t) => {
  const env = montar(t);
  const linhas = readFileSync(env.projetoOrigem, 'utf8').trimEnd().split('\n').map((linha) => JSON.parse(linha));
  linhas.find((bloco) => bloco.i === 'n1').d.blocoLateral = 'fora';
  writeFileSync(env.projetoOrigem, linhas.map((linha) => JSON.stringify(linha)).join('\n') + '\n');
  const linkExterno = env.json(env.executar(env.projetoOrigem, 'modelo', 'salvar',
    '--grupo', 'g', '--nome', 'Invalido', '--saida', env.modelo));
  assert.equal(linkExterno.ok, false);
  assert.equal(linkExterno.erro, 'vinculo_externo_modelo');
  assert.equal(existsSync(env.modelo), false);

  linhas.find((bloco) => bloco.i === 'n1').d.blocoLateral = 'p1';
  writeFileSync(env.projetoOrigem, linhas.map((linha) => JSON.stringify(linha)).join('\n') + '\n');
  env.json(env.executar(env.projetoOrigem, 'modelo', 'salvar',
    '--grupo', 'g', '--nome', 'Valido', '--saida', env.modelo));
  const falha = env.json(env.executar(env.projetoDestinoRuim, 'modelo', 'inserir',
    '--arquivo', env.modelo));
  assert.equal(falha.ok, false);
  assert.equal(falha.erro, 'modelo_incompativel');
  assert.equal(readFileSync(env.projetoDestinoRuim, 'utf8'), env.textoDestinoRuim);
  assert.equal(existsSync(path.join(env.destinoRuim, 'imagens', 'curva.png')), false);
  assert.equal(existsSync(env.projetoDestinoRuim + '.backup'), false);
});
