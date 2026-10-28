// filepath: web/src/ia/cli-python-diagrama.test.mjs
// O gerador de diagramas da CLI: JSON declarativo -> TikZ, sem rede e sem IA.
// Cobre linha do tempo, cronograma (trabalho/espera, barreira, dependência),
// a distinção sequência x proporcional, PNG local opcional, inserção/atualização
// da Figura (com o ID preservado) e JSON de origem dentro do próprio TikZ.

import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { gerarCliPython } from './cli-python.mts';
import { gerarSchema } from './schema.mts';

const montar = (t) => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'artbook-cli-diagrama-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const projeto = path.join(dir, 'projeto.ndjson');
  const cli = path.join(dir, 'artbook.py');
  writeFileSync(cli, gerarCliPython(5));
  writeFileSync(path.join(dir, 'artbook.schema.json'), JSON.stringify(gerarSchema()));
  writeFileSync(projeto, [
    { f: 'artbook/ndjson/1', v: 4, l: false, n: false, p: { id: 'artbook', versao: 1 }, m: {} },
    { i: 'cap1', T: 'c', d: { numero: '', prefixo: '', titulo: 'Aula' } },
  ].map((linha) => JSON.stringify(linha)).join('\n') + '\n');
  const run = (...args) => spawnSync('python3', [cli, '--projeto', projeto, ...args], { encoding: 'utf8' });
  const runComAmbiente = (ambiente, ...args) => {
    const python = spawnSync('which', ['python3'], { encoding: 'utf8' }).stdout.trim();
    return spawnSync(python, [cli, '--projeto', projeto, ...args], {
      encoding: 'utf8', env: { ...process.env, ...ambiente },
    });
  };
  const json = (resultado) => {
    assert.equal(resultado.stderr, '', resultado.stderr);
    return JSON.parse(resultado.stdout);
  };
  const diagrama = (dados, nome = 'diagrama.json') => {
    const caminho = path.join(dir, nome);
    writeFileSync(caminho, JSON.stringify(dados));
    return caminho;
  };
  const blocos = () => readFileSync(projeto, 'utf8').trimEnd().split('\n')
    .map((linha) => JSON.parse(linha)).slice(1);
  return { dir, run, runComAmbiente, json, diagrama, blocos, projeto, cli };
};

const cronograma = {
  tipo: 'cronograma',
  escala: 'proporcional',
  titulo: 'Execução paralela',
  inicio: 0,
  fim: 10,
  faixas: [
    { rotulo: 'Ana', tarefas: [
      { rotulo: 'Coleta', de: 0, ate: 3 },
      { rotulo: 'Espera', de: 3, ate: 4, tipo: 'espera' },
    ] },
    { rotulo: 'Bruno', tarefas: [{ rotulo: 'Modelo', de: 2, ate: 8 }] },
  ],
  eventos: [{ rotulo: 'Entrega', em: 8, tipo: 'marco' }],
  barreiras: [{ rotulo: 'Sincronizar', em: 5 }],
  dependencias: [{ de: 'Coleta', para: 'Modelo' }],
};

const execucaoPassos = {
  tipo: 'passos',
  titulo: 'Troca de valores',
  elementos: [
    { id: 'a', rotulo: '$a$' },
    { id: 'temporaria', rotulo: 'variável temporária' },
  ],
  quadros: [
    {
      titulo: 'Guardar o primeiro valor',
      valores: { a: '3', temporaria: '3' },
      acessados: ['a'],
      alterados: ['temporaria'],
      etapasConcluidas: ['Ler $a$'],
      duracao: 'uma etapa didática',
    },
    {
      valores: { a: '5', temporaria: '3' },
      acessados: ['a', 'temporaria'],
      alterados: ['a'],
      etapasConcluidas: ['Copiar o segundo valor'],
    },
  ],
};

test('passos usa o comando diagrama, mantém dados de origem e insere PNG local', (t) => {
  const { dir, run, json, diagrama, blocos } = montar(t);
  const origem = diagrama(execucaoPassos, 'passos.json');
  const resultado = json(run('diagrama', '--dados', origem, '--tipo', 'passos',
    '--largura-mm', '80', '--inserir-depois', 'cap1', '--png'));
  assert.equal(resultado.ok, true, JSON.stringify(resultado));
  const figura = blocos().find((bloco) => bloco['T'] === 'f');
  assert.match(figura['d']['imagem'], /^imagens\/[a-f0-9]{24}\.png$/u);
  assert.deepEqual(readFileSync(path.join(dir, figura['d']['imagem'])).subarray(0, 8),
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  assert.match(figura['d']['tikz'], /1\. Guardar o primeiro valor/u);
  assert.match(figura['d']['tikz'], /2\. Quadro 2/u);
  assert.match(figura['d']['tikz'], /acessado:/u);
  assert.match(figura['d']['tikz'], /alterado:/u);
  assert.match(figura['d']['tikz'], /Etapa concluída:/u);
  assert.match(figura['d']['tikz'], /Duração didática/u);
  const linhaOrigem = figura['d']['tikz'].split('\n')[0].replace('% artbook-diagrama: ', '');
  const jsonOrigem = JSON.parse(linhaOrigem);
  const { versao, ...jsonSemVersao } = jsonOrigem;
  assert.equal(versao, 1);
  assert.deepEqual(jsonSemVersao, execucaoPassos,
    'a fonte embutida preserva elementos, estados, destaques e duração informados');
});

test('cronograma vira TikZ com faixas, trabalho, espera, barreira e dependência', (t) => {
  const { dir, run, json, diagrama } = montar(t);
  const saida = path.join(dir, 'saida.tikz');
  const resultado = json(run('diagrama', '--dados', diagrama(cronograma), '--largura-mm', '80', '--saida', saida));
  assert.equal(resultado.ok, true, JSON.stringify(resultado));
  assert.deepEqual(resultado.avisos, []);
  const tikz = readFileSync(saida, 'utf8');
  assert.match(tikz, /\\begin\{tikzpicture\}\[x=1mm,y=1mm/u);
  assert.match(tikz, /\{Ana\}/u);
  assert.match(tikz, /\{Coleta\}/u);
  // Trabalho preenchido; espera tracejada — a diferença sobrevive ao P&B.
  assert.match(tikz, /fill=black!15/u);
  assert.match(tikz, /dashed/u);
  assert.match(tikz, /\{Sincronizar\}/u);
  assert.match(tikz, /\\draw\[->, semithick\]/u);
  assert.match(tikz, /\\end\{tikzpicture\}/u);
});

test('inserir cria Figura com PNG local, TikZ editável, origem JSON e legenda', (t) => {
  const { dir, run, json, diagrama, blocos } = montar(t);
  const inserido = json(run('diagrama', '--dados', diagrama(cronograma),
    '--inserir-depois', 'cap1', '--png', '--legenda', 'Execução das tarefas', '--etiqueta', 'fig:execucao'));
  assert.equal(inserido.ok, true, JSON.stringify(inserido));
  const figura = blocos().find((b) => b['T'] === 'f');
  assert.match(figura['d']['imagem'], /^imagens\/[a-f0-9]{24}\.png$/u);
  const caminhoPng = path.join(dir, figura['d']['imagem']);
  const png = readFileSync(caminhoPng);
  assert.deepEqual(png.subarray(0, 8), Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  assert.equal(figura['d']['legenda'], 'Execução das tarefas');
  assert.equal(figura['d']['etiqueta'], 'fig:execucao');
  assert.match(figura['d']['tikz'], /^% artbook-diagrama: \{"tipo":"cronograma"/u);
  // O JSON de origem fica no arquivo: dá para regerar o desenho.
  const linha = figura['d']['tikz'].split('\n')[0].replace('% artbook-diagrama: ', '');
  const origem = JSON.parse(linha);
  assert.equal(origem['faixas'][0]['rotulo'], 'Ana');
  assert.equal(json(run('conferir')).ok, true);
});

test('atualizar preserva o ID e troca desenho e PNG local', (t) => {
  const { dir, run, json, diagrama, blocos } = montar(t);
  json(run('diagrama', '--dados', diagrama(cronograma), '--inserir-depois', 'cap1', '--png'));
  const antes = blocos().find((b) => b['T'] === 'f');
  const outro = { ...cronograma, faixas: [{ rotulo: 'Carla', tarefas: [{ rotulo: 'Revisão', de: 1, ate: 6 }] }] };
  const atualizado = json(run('diagrama', '--dados', diagrama(outro, 'outro.json'), '--atualizar', antes['i'], '--png'));
  assert.equal(atualizado.ok, true, JSON.stringify(atualizado));
  const depois = blocos().find((b) => b['T'] === 'f');
  assert.equal(depois['i'], antes['i'], 'o ID do bloco não muda');
  assert.match(depois['d']['imagem'], /^imagens\/[a-f0-9]{24}\.png$/u);
  assert.ok(existsSync(path.join(dir, depois['d']['imagem'])));
  assert.match(depois['d']['tikz'], /\{Carla\}/u);
  assert.doesNotMatch(depois['d']['tikz'], /\{Ana\}/u);
});

test('exporta PNG local sem rede e simular não grava nenhum arquivo', (t) => {
  const { dir, run, json, diagrama, projeto } = montar(t);
  const dados = diagrama(cronograma);
  const png = path.join(dir, 'cronograma.png');
  const antes = readFileSync(projeto);
  const simulacao = json(run('diagrama', '--dados', dados, '--png', png, '--simular'));
  assert.equal(simulacao.simulado, true);
  assert.equal(existsSync(png), false);
  assert.deepEqual(readFileSync(projeto), antes);
  const exportado = json(run('diagrama', '--dados', dados, '--png', png));
  assert.equal(exportado.png.arquivo, png);
  assert.deepEqual(readFileSync(png).subarray(0, 8), Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  assert.deepEqual(readFileSync(projeto), antes, 'exportar PNG sozinho não altera o projeto');
});

test('simular inserção valida e rasteriza, mas não instala PNG nem altera projeto', (t) => {
  const { dir, run, json, diagrama, projeto } = montar(t);
  const antes = readFileSync(projeto);
  const resultado = json(run('diagrama', '--dados', diagrama(cronograma), '--inserir-depois', 'cap1', '--png', '--simular'));
  assert.equal(resultado.simulado, true);
  assert.match(resultado.png.arquivo, /^imagens\/[a-f0-9]{24}\.png$/u);
  assert.deepEqual(readFileSync(projeto), antes);
  assert.equal(existsSync(path.join(dir, 'imagens')), false);
});

test('dependências TeX ausentes impedem inserção antes de gravar projeto ou asset', (t) => {
  const { dir, runComAmbiente, json, diagrama, projeto } = montar(t);
  const antes = readFileSync(projeto);
  const resultado = json(runComAmbiente({ PATH: '' }, 'diagrama', '--dados', diagrama(cronograma), '--inserir-depois', 'cap1', '--png'));
  assert.equal(resultado.erro, 'dependencia_ausente');
  assert.match(resultado.mensagem, /xelatex, pdftoppm e kpsewhich/u);
  assert.deepEqual(readFileSync(projeto), antes);
  assert.equal(existsSync(path.join(dir, 'imagens')), false);
  const semPng = json(runComAmbiente({ PATH: '' }, 'diagrama', '--dados', diagrama(cronograma), '--inserir-depois', 'cap1'));
  assert.equal(semPng.ok, true, JSON.stringify(semPng));
  assert.equal(json(runComAmbiente({ PATH: '' }, 'conferir')).ok, true);
  assert.equal(existsSync(path.join(dir, 'imagens')), false,
    'a geração padrão TikZ e os outros comandos continuam sem depender de TeX Live');
});

test('a ajuda documenta as dependências locais do PNG', (t) => {
  const { cli } = montar(t);
  const ajuda = spawnSync('python3', [cli, '--help'], { encoding: 'utf8' });
  assert.equal(ajuda.status, 0);
  assert.match(ajuda.stdout, /demais comandos usam\s+só a biblioteca padrão Python/u);
  const ajudaDiagrama = spawnSync('python3', [cli, 'diagrama', '--help'], { encoding: 'utf8' });
  assert.equal(ajudaDiagrama.status, 0);
  assert.match(ajudaDiagrama.stdout, /TeX Live:\s+xelatex, pdftoppm, standalone e TikZ/u);
});

test('linha do tempo sem escala avisa e a proporcional não', (t) => {
  const { run, json, diagrama } = montar(t);
  const linha = {
    tipo: 'linha-do-tempo', escala: 'sequencia',
    eventos: [
      { rotulo: 'Abertura', em: 0 },
      { rotulo: 'Meio', em: 3 },
      { rotulo: 'Fim', em: 10, tipo: 'marco' },
    ],
  };
  const sequencia = json(run('diagrama', '--dados', diagrama(linha), '--saida', path.join('/tmp', 'x.tikz')));
  assert.equal(sequencia.ok, true, JSON.stringify(sequencia));
  assert.deepEqual(sequencia.avisos.map((a) => a['codigo']), ['escala_de_sequencia']);

  const proporcional = json(run('diagrama', '--dados', diagrama({ ...linha, escala: 'proporcional' }),
    '--saida', path.join('/tmp', 'y.tikz')));
  assert.deepEqual(proporcional.avisos, []);
});

test('dados inválidos falham com mensagem clara, sem gravar', (t) => {
  const { run, json, diagrama, blocos } = montar(t);
  const antes = blocos();
  assert.equal(json(run('diagrama', '--dados', diagrama({ tipo: 'pizza' })))['erro'], 'diagrama_tipo_desconhecido');
  assert.equal(json(run('diagrama', '--dados', diagrama({ tipo: 'cronograma', faixas: [
    { rotulo: 'A', tarefas: [{ de: 3, ate: 1 }] },
  ] })))['erro'], 'diagrama_invalido');
  assert.equal(json(run('diagrama', '--dados', diagrama({ tipo: 'cronograma' })))['erro'], 'diagrama_invalido');
  assert.deepEqual(blocos(), antes);
});

test('dependência que cita tarefa inexistente vira aviso, não erro', (t) => {
  const { run, json, diagrama } = montar(t);
  const resultado = json(run('diagrama', '--dados', diagrama({
    ...cronograma, dependencias: [{ de: 'Coleta', para: 'Inexistente' }],
  }), '--saida', path.join('/tmp', 'z.tikz')));
  assert.equal(resultado.ok, true);
  assert.deepEqual(resultado.avisos.map((a) => a['codigo']), ['dependencia_sem_tarefa']);
});

test('vetores: setas a partir da origem, eixos e rótulo LaTeX na ponta', (t) => {
  const { run, json, diagrama } = montar(t);
  const resultado = json(run('diagrama', '--dados', diagrama({
    tipo: 'vetores',
    vetores: [{ rotulo: '$\\vec v$', x: 3, y: 2 }, { x: -1, y: 2 }],
  }), '--saida', '/tmp/vetores.tikz'));
  assert.equal(resultado.ok, true, JSON.stringify(resultado));
  const tikz = readFileSync('/tmp/vetores.tikz', 'utf8');
  assert.match(tikz, /\\draw\[->, semithick\]/u);
  assert.match(tikz, /\$\\vec v\$/u);
  // Dois eixos com seta.
  assert.equal((tikz.match(/\\draw\[->, thin\]/gu) || []).length, 2);
  // Três dimensões é recusado com mensagem clara.
  assert.equal(json(run('diagrama', '--dados', diagrama({ tipo: 'vetores', dimensoes: 3,
    vetores: [{ x: 1, y: 1 }] }, 'v3.json')))['erro'], 'diagrama_invalido');
});

test('matriz: grade, destaque em cinza, colchetes e rótulos', (t) => {
  const { run, json, diagrama } = montar(t);
  const resultado = json(run('diagrama', '--dados', diagrama({
    tipo: 'matriz', rotulo: '$A$', linhas: [['1', '2'], ['3', '4']],
    destaques: [{ linha: 0, coluna: 1 }],
    rotulosColunas: ['j=0', 'j=1'], rotulosLinhas: ['i=0', 'i=1'],
  }), '--saida', '/tmp/matriz.tikz'));
  assert.equal(resultado.ok, true, JSON.stringify(resultado));
  const tikz = readFileSync('/tmp/matriz.tikz', 'utf8');
  assert.equal((tikz.match(/rectangle/gu) || []).length, 4, 'quatro células');
  assert.match(tikz, /fill=black!20/u, 'o destaque é preenchimento, não cor');
  assert.match(tikz, /\{j=1\}/u);
  assert.match(tikz, /\{i=1\}/u);
  assert.match(tikz, /\{\$A\$\}/u);
  // Linha com número diferente de células é erro.
  assert.equal(json(run('diagrama', '--dados', diagrama({ tipo: 'matriz', linhas: [['1', '2'], ['3']] }, 'm2.json')))['erro'],
    'diagrama_invalido');
});

test('distribuição de trabalho: cabeçalhos, marca com texto e marca cheia', (t) => {
  const { run, json, diagrama } = montar(t);
  const resultado = json(run('diagrama', '--dados', diagrama({
    tipo: 'distribuicao-trabalho',
    colunas: ['Ana', 'Bruno'], linhas: ['Coleta', 'Análise'],
    celulas: [{ linha: 0, coluna: 0, rotulo: 'X' }, { linha: 1, coluna: 1 }],
  }), '--saida', '/tmp/dist.tikz'));
  assert.equal(resultado.ok, true, JSON.stringify(resultado));
  const tikz = readFileSync('/tmp/dist.tikz', 'utf8');
  assert.match(tikz, /\{Ana\}/u);
  assert.match(tikz, /\{Coleta\}/u);
  assert.match(tikz, /\{X\}/u);
  assert.match(tikz, /\\fill\[black!45\]/u);
  assert.equal((tikz.match(/rectangle/gu) || []).length, 4, 'uma célula por par linha/coluna');
});

test('fluxograma: níveis, formas, rótulo de aresta e nó inalcançável', (t) => {
  const { run, json, diagrama } = montar(t);
  const resultado = json(run('diagrama', '--dados', diagrama({
    tipo: 'fluxograma',
    nos: [
      { id: 'a', rotulo: 'Início', forma: 'inicio' },
      { id: 'b', rotulo: 'Tem dados?', forma: 'decisao' },
      { id: 'c', rotulo: 'Coletar', forma: 'processo' },
      { id: 'd', rotulo: 'Fim', forma: 'fim' },
      // Ciclo solto: ninguém aponta para ele a partir do início.
      { id: 'x', rotulo: 'Ciclo X' },
      { id: 'y', rotulo: 'Ciclo Y' },
    ],
    arestas: [
      { de: 'a', para: 'b' },
      { de: 'b', para: 'c', rotulo: 'não' },
      { de: 'b', para: 'd', rotulo: 'sim' },
      { de: 'x', para: 'y' },
      { de: 'y', para: 'x' },
    ],
  }), '--saida', '/tmp/fluxo.tikz'));
  assert.equal(resultado.ok, true, JSON.stringify(resultado));
  const tikz = readFileSync('/tmp/fluxo.tikz', 'utf8');
  assert.match(tikz, /rounded corners=3mm/u, 'início e fim arredondados');
  assert.match(tikz, /-- cycle;/u, 'decisão é losango desenhado à mão');
  assert.match(tikz, /\{não\}/u);
  assert.match(tikz, /\{sim\}/u);
  assert.ok(resultado.avisos.some((a) => a['codigo'] === 'no_fora_do_fluxo'),
    JSON.stringify(resultado.avisos));
  // Aresta que cita nó inexistente é erro.
  assert.equal(json(run('diagrama', '--dados', diagrama({ tipo: 'fluxograma',
    nos: [{ id: 'a', rotulo: 'A' }], arestas: [{ de: 'a', para: 'x' }] }, 'f2.json')))['erro'],
  'diagrama_invalido');
});

test('--tipo aceita TODOS os tipos que o gerador desenha, e o JSON manda quando omitido', (t) => {
  const { run, json, diagrama } = montar(t);
  const exemplos = {
    'cronograma': { faixas: [{ rotulo: 'A', tarefas: [{ de: 0, ate: 1 }] }] },
    'linha-do-tempo': { eventos: [{ rotulo: 'Marco', em: 1, tipo: 'marco' }] },
    'vetores': { vetores: [{ x: 1, y: 1 }] },
    'matriz': { linhas: [['1', '2'], ['3', '4']] },
    'distribuicao-trabalho': { colunas: ['A'], linhas: ['T'], celulas: [] },
    'fluxograma': { nos: [{ id: 'a', rotulo: 'A' }], arestas: [] },
    'passos': { elementos: [{ id: 'x', rotulo: '$x$' }], quadros: [{ valores: { x: '1' } }] },
  };
  for (const [tipo, corpo] of Object.entries(exemplos)) {
    const resultado = json(run('diagrama', '--dados', diagrama({ tipo, ...corpo }, `${tipo}.json`),
      '--tipo', tipo, '--saida', `/tmp/tipo-${tipo}.tikz`));
    assert.equal(resultado.ok, true, `${tipo}: ${JSON.stringify(resultado)}`);
    assert.equal(resultado.tipo, tipo);
  }
  // Sem --tipo, o campo "tipo" do JSON decide.
  const semFlag = json(run('diagrama', '--dados', diagrama({ tipo: 'vetores', vetores: [{ x: 2, y: 1 }] }, 'v.json'),
    '--saida', '/tmp/sem-tipo.tikz'));
  assert.equal(semFlag.ok, true, JSON.stringify(semFlag));
  assert.equal(semFlag.tipo, 'vetores');
  // Tipo inventado é recusado com a lista completa.
  const invalido = run('diagrama', '--dados', diagrama({ tipo: 'pizza' }, 'p.json'));
  assert.equal(invalido.status, 2);
  assert.match(invalido.stderr + invalido.stdout, /invalid choice|diagrama_tipo_desconhecido/u);
});
