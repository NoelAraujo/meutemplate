// filepath: web/src/ui/figura-gerador-campos.test.mjs
//
// A leitura dos widgets do painel de nuvem, sem DOM.
//
// O que este teste protege é a REGRA DA VÍRGULA e a forma das grades: em
// português a vírgula é separador E marca decimal, e "1,2" tanto pode ser o
// número um e meio quanto uma lista de dois itens. O mockup já tinha a resposta
// (e rodou com planilha de verdade); o que faltava era o Node poder provar que
// ela sobreviveu à migração.
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  celulaVazia,
  colunasDoCampo,
  escreverListaNumerica,
  lerBloco,
  lerListaNumerica,
  lerListaTextos,
  linhasIniciais,
  objetoDaLinha,
  opcoesDoChecklist,
  separarPares,
  valorDaCelula,
} from './figura-gerador-campos.mts';

// ---------------------------------------------------------------------------
// A lista de números: onde a vírgula é ambígua
// ---------------------------------------------------------------------------

test('ponto e vírgula separa e libera a vírgula para o decimal', () => {
  assert.deepEqual(lerListaNumerica('1,5; 2,5; 3'), [1.5, 2.5, 3]);
});

test('quebra de linha separa igual ao ponto e vírgula', () => {
  assert.deepEqual(lerListaNumerica('12\n15\n11'), [12, 15, 11]);
});

test('espaço separa itens', () => {
  assert.deepEqual(lerListaNumerica('12 15 11'), [12, 15, 11]);
});

test('token com UMA vírgula é decimal; com várias, é lista', () => {
  // É a decisão que o resumo ao lado do campo denuncia para o usuário: quem
  // queria dois números vê "1 valor(es)" e corrige o separador.
  assert.deepEqual(lerListaNumerica('2,1'), [2.1]);
  assert.deepEqual(lerListaNumerica('1,2,3'), [1, 2, 3]);
});

test('o que não é número sai da lista em vez de virar NaN', () => {
  assert.deepEqual(lerListaNumerica('12, abc; 15'), [12, 15]);
  assert.deepEqual(lerListaNumerica('   '), []);
  assert.deepEqual(lerListaNumerica(null), []);
});

test('a escrita da lista é a volta exata do que o campo mostra', () => {
  assert.equal(escreverListaNumerica([12, 15, 11]), '12, 15, 11');
  assert.equal(escreverListaNumerica(null), '');
});

// ---------------------------------------------------------------------------
// Textos e bloco colado
// ---------------------------------------------------------------------------

test('lista de textos separa por ponto e vírgula e por linha, nunca por vírgula', () => {
  // Vírgula NÃO separa texto: "Silva, João" é um autor, e não dois.
  assert.deepEqual(lerListaTextos('Silva, João; Souza, Maria'), ['Silva, João', 'Souza, Maria']);
  assert.deepEqual(lerListaTextos('um\ndois'), ['um', 'dois']);
});

test('bloco colado do Excel usa tabulação antes de vírgula', () => {
  // Com tabulação presente, "1,5" continua sendo um número decimal — e não
  // duas colunas. É a razão de a tabulação ser testada primeiro.
  assert.deepEqual(lerBloco('1,5\t2,5\n3,5\t4,5'), [['1,5', '2,5'], ['3,5', '4,5']]);
  assert.deepEqual(lerBloco('a;b\nc;d'), [['a', 'b'], ['c', 'd']]);
  assert.deepEqual(lerBloco('a,b\nc,d'), [['a', 'b'], ['c', 'd']]);
});

test('linha vazia do bloco colado não vira registro', () => {
  assert.deepEqual(lerBloco('a,b\n\n , \nc,d'), [['a', 'b'], ['c', 'd']]);
});

// ---------------------------------------------------------------------------
// As células e as grades
// ---------------------------------------------------------------------------

test('célula vazia segue o tipo da coluna', () => {
  assert.equal(celulaVazia('numero'), null);
  assert.deepEqual(celulaVazia('lista_numerica'), []);
  assert.deepEqual(celulaVazia('lista_textos'), []);
  assert.equal(celulaVazia('texto'), '');
});

test('valor de célula numérica aceita a vírgula e recusa o que não é número', () => {
  assert.equal(valorDaCelula('numero', '1,5'), 1.5);
  assert.equal(valorDaCelula('numero', ''), null);
  assert.equal(valorDaCelula('numero', null), null);
  assert.equal(valorDaCelula('numero', 'abc'), null);
  assert.equal(valorDaCelula('texto', 12), '12');
});

test('grade sem padrão nasce com UMA linha em branco', () => {
  // Uma tabela sem nenhuma linha não tem onde clicar para digitar, e o usuário
  // fica preso — é a razão de a linha existir.
  const colunas = [{ rotulo: 'x', tipo: 'numero' }, { rotulo: 'y', tipo: 'numero' }];
  assert.deepEqual(linhasIniciais(null, colunas), [[null, null]]);
  assert.deepEqual(linhasIniciais([], colunas), [[null, null]]);
});

test('as linhas iniciais seguem o tipo de cada coluna e completam o que falta', () => {
  const colunas = [{ rotulo: 'peso', tipo: 'numero' }, { rotulo: 'nota', tipo: 'numero' }];
  // Linha curta do catálogo não pode virar célula `undefined` na grade.
  assert.deepEqual(linhasIniciais([[1, 2], [3]], colunas), [[1, 2], [3, null]]);
});

test('o padrão de lista_objetos é lido pelo NOME do subcampo, não pela posição', () => {
  // `dados.grafico.series` tem `padrao: [{x: [0,1,2,3], valores: [0,1,4,9]}]`.
  // Lido pela posição, o objeto virava UMA célula vazia — e o campo obrigatório
  // acusava "não preenchido" com o padrão bem ali na tela.
  const colunas = [
    { rotulo: 'x', tipo: 'lista_numerica', nome: 'x' },
    { rotulo: 'valores', tipo: 'lista_numerica', nome: 'valores' },
  ];
  assert.deepEqual(
    linhasIniciais([{ x: [0, 1, 2, 3], valores: [0, 1, 4, 9] }], colunas),
    [[[0, 1, 2, 3], [0, 1, 4, 9]]],
  );
  // Subcampo ausente na linha vira o vazio do tipo, e não `undefined`.
  assert.deepEqual(linhasIniciais([{ x: [1] }], colunas), [[[1], []]]);
});

test('as colunas de lista_objetos saem dos subcampos, com rótulo e tipo', () => {
  const colunas = colunasDoCampo({
    widget: 'lista_objetos',
    subcampos: [{ nome: 'peso', tipo: 'numero', rotulo: 'Peso (N)' }, { nome: 'nota', tipo: 'numero' }],
    padrao: [],
  });
  assert.deepEqual(colunas, [
    { rotulo: 'Peso (N)', tipo: 'numero', nome: 'peso' },
    { rotulo: 'nota', tipo: 'numero', nome: 'nota' },
  ]);
});

test('matriz e tabela sem subcampos ganham colunas genéricas do tamanho do padrão', () => {
  const matriz = colunasDoCampo({ widget: 'matriz', padrao: [[1, 2, 3], [4, 5, 6]] });
  assert.deepEqual(matriz.map((c) => c.tipo), ['numero', 'numero', 'numero']);
  assert.deepEqual(matriz.map((c) => c.rotulo), ['C1', 'C2', 'C3']);
  const tabela = colunasDoCampo({ widget: 'tabela', padrao: [['a', 'b']] });
  assert.deepEqual(tabela.map((c) => c.tipo), ['texto', 'texto']);
});

test('a linha de lista_objetos vira objeto e deixa o vazio de fora', () => {
  // O serviço espera `{peso, nota}` e recusaria `{"peso": 1, "nota": null}`:
  // campo vazio simplesmente não entra, e o Pydantic aplica o padrão.
  const subcampos = [{ nome: 'peso', tipo: 'numero' }, { nome: 'nota', tipo: 'numero' }];
  assert.deepEqual(objetoDaLinha([1, null], subcampos), { peso: 1 });
  assert.deepEqual(objetoDaLinha(['', ''], subcampos), {});
});

test('checklist prefere `opcoes` e cai em `valores` quando não há', () => {
  assert.deepEqual(opcoesDoChecklist({ opcoes: ['capa', 'sumario'] }), ['capa', 'sumario']);
  assert.deepEqual(opcoesDoChecklist({ valores: ['a', 'b'] }), ['a', 'b']);
  assert.deepEqual(opcoesDoChecklist(null), []);
});

test('separar pares devolve as duas colunas na ordem da grade', () => {
  assert.deepEqual(separarPares([[0, 0], [1, 1], [2, 4]]), { x: [0, 1, 2], y: [0, 1, 4] });
});
