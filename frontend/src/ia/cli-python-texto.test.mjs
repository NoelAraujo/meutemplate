// filepath: web/src/ia/cli-python-texto.test.mjs
// Exportar/importar TEXTO: o autor edita os campos em um editor comum, e a
// importação preserva IDs, tipos, ordem e os campos que não foram tocados.
// Bloco ausente do arquivo NÃO é exclusão; projeto alterado desde a exportação
// recusa a importação.

import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { gerarCliPython } from './cli-python.mts';
import { gerarSchema } from './schema.mts';
import { defaultsDoTipo } from '../blocks/catalogo.mts';

const montar = (t) => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'artbook-cli-texto-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const projeto = path.join(dir, 'projeto.ndjson');
  const cli = path.join(dir, 'artbook.py');
  writeFileSync(cli, gerarCliPython(5));
  writeFileSync(path.join(dir, 'artbook.schema.json'), JSON.stringify(gerarSchema()));
  const documento = [
    { f: 'artbook/ndjson/1', v: 4, l: false, n: false, p: { id: 'artbook', versao: 1 }, m: {} },
    { i: 'cap1', T: 'c', d: { numero: '', prefixo: '', titulo: 'Introdução' } },
    { i: 's1', T: 's', d: { ...defaultsDoTipo('secao'), titulo: 'Base' } },
    { i: 'p1', T: 'p', d: { texto: 'Primeiro parágrafo com \\cite{silva2020} e $x=3$.' } },
    { i: 'p2', T: 'p', d: { texto: 'Segundo parágrafo.', _papel: 'enunciado', _grupo: 'g1' } },
    { i: 'p3', T: 'p', d: { texto: 'Terceiro parágrafo.', _grupo: 'g1' } },
    { i: 'k1', T: 'k', d: { linguagem: 'Python', titulo: 'Soma', credito: 'Autoria Própria',
      quebra: 'sim', codigo: 'a = 1\nb = 2' } },
    { i: 'cap2', T: 'c', d: { numero: '', prefixo: '', titulo: 'Resultados' } },
    { i: 'p4', T: 'p', d: { texto: 'Texto do segundo capítulo.' } },
  ];
  writeFileSync(projeto, documento.map((linha) => JSON.stringify(linha)).join('\n') + '\n');
  const run = (...args) => spawnSync('python3', [cli, '--projeto', projeto, ...args], { encoding: 'utf8' });
  const json = (resultado) => {
    assert.equal(resultado.stderr, '', resultado.stderr);
    return JSON.parse(resultado.stdout);
  };
  const blocos = () => readFileSync(projeto, 'utf8').trimEnd().split('\n')
    .map((linha) => JSON.parse(linha)).slice(1);
  return { dir, projeto, run, json, blocos };
};

test('exportar um capítulo escreve os campos entre marcadores, com o SHA do projeto', (t) => {
  const { dir, projeto, run, json } = montar(t);
  const saida = path.join(dir, 'capitulo.txt');
  const exportado = json(run('exportar-texto', '--capitulo', '1', '--saida', saida));
  assert.equal(exportado.ok, true, JSON.stringify(exportado));
  assert.equal(exportado.blocos, 6);
  const texto = readFileSync(saida, 'utf8');
  assert.match(texto, /<!-- artbook:texto versao="1" projeto="[a-f0-9]{64}" -->/u);
  assert.match(texto, /<!-- artbook:campo id="p1" campo="texto" -->/u);
  assert.match(texto, /Primeiro parágrafo com \\cite\{silva2020\} e \$x=3\$\./u);
  // O código entra literal, com as quebras dele.
  assert.match(texto, /a = 1\nb = 2/u);
  // Campos identificadores e marcações do material ficam de fora.
  assert.doesNotMatch(texto, /campo="_grupo"/u);
  assert.doesNotMatch(texto, /campo="_papel"/u);
  assert.doesNotMatch(texto, /campo="etiqueta"/u);
  // O capítulo 2 não entra.
  assert.doesNotMatch(texto, /Texto do segundo capítulo/u);

  const secao = path.join(dir, 'secao.txt');
  json(run('exportar-texto', '--secao', 's1', '--saida', secao));
  const textoSecao = readFileSync(secao, 'utf8');
  assert.match(textoSecao, /<!-- artbook:bloco id="s1" tipo="s" -->/u);
  assert.match(textoSecao, /Primeiro parágrafo com/u);
  assert.doesNotMatch(textoSecao, /Introdução/u);
  assert.doesNotMatch(textoSecao, /Texto do segundo capítulo/u);

  const antes = readFileSync(projeto);
  const sobrescrita = json(run('exportar-texto', '--capitulo', '1', '--saida', projeto));
  assert.equal(sobrescrita.erro, 'destino_protegido');
  assert.deepEqual(readFileSync(projeto), antes);
});

test('importar aplica só o que mudou, preserva IDs/tipos/marcações e não apaga ausentes', (t) => {
  const { dir, run, json, blocos } = montar(t);
  const saida = path.join(dir, 'grupo.txt');
  json(run('exportar-texto', '--grupo', 'g1', '--saida', saida));
  let texto = readFileSync(saida, 'utf8');
  texto = texto.replace('Segundo parágrafo.', 'Segundo parágrafo revisado, com \\textbf{ênfase}.');
  texto = texto.replace('Terceiro parágrafo.', 'Terceiro parágrafo também revisado.');
  writeFileSync(saida, texto);

  const simulado = json(run('importar-texto', '--arquivo', saida, '--simular'));
  assert.equal(simulado.ok, true, JSON.stringify(simulado));
  assert.equal(simulado.simulado, true);
  assert.equal(simulado.gravado, undefined);
  assert.equal(blocos().find((b) => b['i'] === 'p2')['d']['texto'], 'Segundo parágrafo.');

  const antesImportacao = readFileSync(path.join(dir, 'projeto.ndjson'));
  const importado = json(run('importar-texto', '--arquivo', saida));
  assert.equal(importado.ok, true, JSON.stringify(importado));
  assert.equal(importado.gravado, true);
  assert.equal(importado.backup, path.join(dir, 'projeto.ndjson.backup'));
  assert.match(importado.recuperacao.comando, /conferir/u);
  const recuperacao = spawnSync('sh', ['-c', importado.recuperacao.comando], { encoding: 'utf8' });
  assert.equal(recuperacao.status, 0, recuperacao.stdout + recuperacao.stderr);
  assert.equal(readFileSync(importado.recuperacao.arquivo).equals(antesImportacao), true,
    'a recuperação copia e confere uma saída separada');
  assert.equal(readFileSync(path.join(dir, 'projeto.ndjson')).equals(antesImportacao), false,
    'a recuperação não sobrescreve o projeto atual');
  const depois = blocos();
  assert.equal(depois.find((b) => b['i'] === 'p2')['d']['texto'],
    'Segundo parágrafo revisado, com \\textbf{ênfase}.');
  assert.equal(depois.find((b) => b['i'] === 'p3')['d']['texto'], 'Terceiro parágrafo também revisado.');
  // Marcações do material continuam intactas.
  assert.equal(depois.find((b) => b['i'] === 'p2')['d']['_papel'], 'enunciado');
  assert.equal(depois.find((b) => b['i'] === 'p2')['d']['_grupo'], 'g1');
  // O bloco de fora do grupo (p1) não foi tocado.
  assert.equal(depois.find((b) => b['i'] === 'p1')['d']['texto'],
    'Primeiro parágrafo com \\cite{silva2020} e $x=3$.');
  // Nada foi apagado.
  assert.equal(depois.length, 8);

  // Importar de novo sem mexer no arquivo não grava nada.
  const repetido = json(run('importar-texto', '--arquivo', saida));
  assert.equal(repetido.ok, true);
  assert.equal(repetido.gravado, false);
  assert.deepEqual(repetido.semAlteracao.sort(), ['p2', 'p3']);
});

test('bloco ausente do arquivo não é pedido de exclusão', (t) => {
  const { dir, run, json, blocos } = montar(t);
  const saida = path.join(dir, 'grupo.txt');
  json(run('exportar-texto', '--grupo', 'g1', '--saida', saida));
  // Remove o bloco do p3 do arquivo inteiro.
  const texto = readFileSync(saida, 'utf8')
    .replace(/<!-- artbook:bloco id="p3"[^]*?<!-- \/artbook:bloco -->\n/u, '');
  writeFileSync(saida, texto);
  const importado = json(run('importar-texto', '--arquivo', saida));
  assert.equal(importado.ok, true, JSON.stringify(importado));
  assert.equal(blocos().some((b) => b['i'] === 'p3'), true, 'p3 continua no projeto');
});

test('projeto alterado desde a exportação recusa a importação', (t) => {
  const { dir, run, json, blocos } = montar(t);
  const saida = path.join(dir, 'grupo.txt');
  json(run('exportar-texto', '--grupo', 'g1', '--saida', saida));
  // Alguém mexe no projeto por outro caminho (outra CLI, o site…).
  json(run('alterar', '--id', 'p1', '--set', 'texto=Mexido fora do arquivo.'));
  const texto = readFileSync(saida, 'utf8').replace('Segundo parágrafo.', 'Segundo parágrafo novo.');
  writeFileSync(saida, texto);
  const antes = blocos();
  const falha = json(run('importar-texto', '--arquivo', saida));
  assert.equal(falha.ok, false);
  assert.equal(falha['erro'], 'projeto_alterado');
  assert.deepEqual(blocos(), antes, 'nada pode ser gravado');
});

test('marcador inválido, campo não editável e bloco inexistente dão erro claro', (t) => {
  const { dir, run, json } = montar(t);
  const saida = path.join(dir, 'grupo.txt');
  json(run('exportar-texto', '--grupo', 'g1', '--saida', saida));
  const original = readFileSync(saida, 'utf8');

  // Sem fechamento.
  writeFileSync(saida, original.replace('<!-- /artbook:campo -->\n', '', 1));
  assert.equal(json(run('importar-texto', '--arquivo', saida))['erro'], 'marcador_sem_fechamento');

  // Campo que não é texto editável (identificador).
  writeFileSync(saida, original.replace('campo="texto" -->', 'campo="i" -->', 1));
  assert.equal(json(run('importar-texto', '--arquivo', saida))['erro'], 'campo_nao_editavel');

  // Bloco que não existe mais.
  writeFileSync(saida, original.replaceAll('id="p2"', 'id="fantasma"'));
  assert.equal(json(run('importar-texto', '--arquivo', saida))['erro'], 'id_ausente');

  // Cabeçalho ausente (arquivo qualquer).
  writeFileSync(saida, 'texto solto, sem marcadores');
  assert.equal(json(run('importar-texto', '--arquivo', saida))['erro'], 'cabecalho_texto_ausente');
});

test('texto do replacement é literal mesmo quando a busca usa regex, e a ajuda explica isso', (t) => {
  const { run } = montar(t);
  const ajudaGeral = run('--help');
  assert.equal(ajudaGeral.status, 0, ajudaGeral.stderr);
  assert.match(ajudaGeral.stdout.replace(/\s+/gu, ' '), /texto novo é sempre literal/u);
  const ajuda = run('substituir', '--help');
  assert.equal(ajuda.status, 0, ajuda.stderr);
  const ajudaCompacta = ajuda.stdout.replace(/\s+/gu, ' ');
  assert.match(ajudaCompacta, /texto novo continua literal/u);
  assert.match(ajudaCompacta, /barras invertidas não são grupos/u);
});

test('marcador de bloco ausente ou tipo alterado falha sem tocar o projeto', (t) => {
  const { dir, projeto, run, json } = montar(t);
  const saida = path.join(dir, 'capitulo.txt');
  json(run('exportar-texto', '--capitulo', '1', '--saida', saida));
  const original = readFileSync(saida, 'utf8');
  const projetoAntes = readFileSync(projeto);

  writeFileSync(saida, original.replace('<!-- /artbook:bloco -->', '', 1));
  assert.equal(json(run('importar-texto', '--arquivo', saida)).erro, 'marcador_aninhado');
  assert.deepEqual(readFileSync(projeto), projetoAntes);

  writeFileSync(saida, original.replace('id="p1" tipo="p"', 'id="p1" tipo="s"'));
  assert.equal(json(run('importar-texto', '--arquivo', saida)).erro, 'tipo_divergente');
  assert.deepEqual(readFileSync(projeto), projetoAntes);
});

test('importação preserva literalmente barras, citações e quebras nas bordas dos campos', (t) => {
  const { dir, projeto, run, json, blocos } = montar(t);
  const saida = path.join(dir, 'capitulo.txt');
  json(run('exportar-texto', '--capitulo', '1', '--saida', saida));
  let texto = readFileSync(saida, 'utf8');
  const codigo = String.raw`
print(r'\frac{a}{b}')
`;
  texto = texto.replace('a = 1\nb = 2', codigo);
  writeFileSync(saida, texto);

  const importado = json(run('importar-texto', '--arquivo', saida));
  assert.equal(importado.gravado, true, JSON.stringify(importado));
  const codigoGravado = blocos().find((bloco) => bloco.i === 'k1').d.codigo;
  assert.equal(codigoGravado, codigo);
  assert.equal(blocos().find((bloco) => bloco.i === 'p1').d.texto,
    'Primeiro parágrafo com \\cite{silva2020} e $x=3$.');
});

test('falha ao criar backup informa que nada mudou e não sugere backup antigo como atual', (t) => {
  const { dir, projeto, run, json } = montar(t);
  const antes = readFileSync(projeto);
  mkdirSync(projeto + '.backup'); // Impede substituir o backup por um arquivo.
  const falha = json(run('alterar', '--id', 'p1', '--set', 'texto=Não gravar.'));
  assert.equal(falha.erro, 'backup_falhou');
  assert.equal(falha.backupAtualizado, false);
  assert.match(falha.mensagem, /projeto não foi alterado/u);
  assert.match(falha.mensagem, /backup anterior.*não deve ser usado/u);
  assert.deepEqual(readFileSync(projeto), antes);
});

test('concatenar exportações de versões diferentes não sobrescreve texto novo', (t) => {
  const { dir, projeto, run, json } = montar(t);
  const antigo = path.join(dir, 'antigo.txt');
  const atual = path.join(dir, 'atual.txt');
  json(run('exportar-texto', '--id', 'p2', '--saida', antigo));
  writeFileSync(projeto, readFileSync(projeto, 'utf8').replace('Segundo parágrafo.', 'Revisado.'));
  const antes = readFileSync(projeto);
  json(run('exportar-texto', '--id', 'p1', '--saida', atual));
  writeFileSync(atual, readFileSync(atual, 'utf8') + readFileSync(antigo, 'utf8'));

  const resultado = json(run('importar-texto', '--arquivo', atual));
  assert.equal(resultado.erro, 'marcador_duplicado');
  assert.deepEqual(readFileSync(projeto), antes);
});
