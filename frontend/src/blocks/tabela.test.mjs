import test from 'node:test';
import assert from 'node:assert/strict';
import {
  modeloDaTabela, atualizarCelulaDaTabela, alterarEstruturaDaTabela, executarAcaoDaTabela,
  gradeDaTabelaHTML, gradeDaTabelaFatiada, gradeDaTabelaTeX, textoQuebravelTeX,
} from './tabela.mts';

test('migra tabelas antigas para uma matriz retangular sem perder o cabeçalho', () => {
  assert.deepEqual(modeloDaTabela('A | B\n1\n2 | 3'), {
    linhas: [['A', 'B'], ['1', ''], ['2', '3']],
  });
  assert.deepEqual(modeloDaTabela(''), { linhas: [['']] });
});

test('edita uma célula sem afetar as outras; barras e textos longos são conteúdo literal', () => {
  const original = { linhas: [['A', 'B'], ['1', '2']] };
  const longo = 'texto '.repeat(150) + 'A | B';
  const editada = atualizarCelulaDaTabela(original, 1, 0, longo);
  assert.equal(editada.linhas[1][0], longo);
  assert.equal(editada.linhas[1][1], '2');
  assert.equal(original.linhas[1][0], '1');
  assert.deepEqual(modeloDaTabela(JSON.parse(JSON.stringify(editada))), editada);
  assert.equal(alterarEstruturaDaTabela(editada, 'adicionar-coluna', 1, 0).linhas[1][0], longo);
  assert.equal(atualizarCelulaDaTabela(original, 9, 0, 'x'), null);
});

test('insere e remove linhas e colunas na posição escolhida, preservando células vazias', () => {
  const original = { linhas: [['A', 'B'], ['1', '2'], ['3', '4']] };
  assert.deepEqual(alterarEstruturaDaTabela(original, 'adicionar-linha', 0, 0).linhas,
    [['A', 'B'], ['', ''], ['1', '2'], ['3', '4']]);
  assert.deepEqual(alterarEstruturaDaTabela(original, 'remover-linha', 1, 0).linhas,
    [['A', 'B'], ['3', '4']]);
  assert.deepEqual(alterarEstruturaDaTabela(original, 'remover-linha', 0, 0).linhas,
    [['1', '2'], ['3', '4']]);
  assert.deepEqual(alterarEstruturaDaTabela(original, 'adicionar-coluna', 0, 0).linhas,
    [['A', '', 'B'], ['1', '', '2'], ['3', '', '4']]);
  assert.deepEqual(alterarEstruturaDaTabela(original, 'remover-coluna', 0, 0).linhas,
    [['B'], ['2'], ['4']]);
  assert.deepEqual(original.linhas[1], ['1', '2']);
  assert.equal(alterarEstruturaDaTabela(original, 'acao-invalida', 0, 0), null);
  assert.equal(alterarEstruturaDaTabela(original, 'adicionar-linha', 99, 0), null);
  assert.equal(alterarEstruturaDaTabela({ linhas: [['A']] }, 'remover-linha', 0, 0), null);
  assert.equal(alterarEstruturaDaTabela({ linhas: [['A']] }, 'remover-coluna', 0, 0), null);
});

test('mantém a seleção na célula inserida ou em uma célula válida após remoção', () => {
  const original = { linhas: [['A', 'B'], ['1', '2']] };
  const inserida = executarAcaoDaTabela(original, 'adicionar-linha', { linha: 0, coluna: 1 });
  assert.deepEqual(inserida.celula, { linha: 1, coluna: 1 });
  assert.deepEqual(inserida.tabela.linhas[1], ['', '']);
  const removida = executarAcaoDaTabela(original, 'remover-coluna', { linha: 1, coluna: 1 });
  assert.deepEqual(removida.celula, { linha: 1, coluna: 0 });
  assert.deepEqual(removida.tabela.linhas, [['A'], ['1']]);
  assert.deepEqual(executarAcaoDaTabela(original, 'adicionar-coluna').celula, { linha: 1, coluna: 2 });
});

test('gera grade HTML com larguras iguais e células editáveis independentes', () => {
  const html = gradeDaTabelaHTML({ linhas: [['A', 'B'], ['texto longo | literal', '']] },
    (s) => s, (i, j) => ` data-linha="${i}" data-coluna="${j}"`);
  assert.equal((html.match(/<col style="width:50%">/g) || []).length, 2);
  assert.match(html, /<thead><tr><th data-linha="0" data-coluna="0">A<\/th>/);
  assert.match(html, /<td data-linha="1" data-coluna="0">texto longo \| literal<\/td>/);
  assert.match(html, /<td data-linha="1" data-coluna="1"><\/td>/);
});

test('listrado é opcional e colore só linhas de dados alternadas em HTML e LaTeX', () => {
  const tabela = { linhas: [['Cabeçalho'], ['primeira'], ['segunda'], ['terceira'], ['quarta']] };
  const html = gradeDaTabelaHTML(tabela, (s) => s, () => '', true);
  assert.match(html, /<table class="tabela-grade tabela-listrada">/);
  assert.match(html, /<thead><tr><th>Cabeçalho<\/th><\/tr><\/thead>/);
  assert.match(html, /<tbody><tr><td>primeira<\/td><\/tr><tr class="tabela-linha-listrada"><td>segunda<\/td><\/tr><tr><td>terceira<\/td><\/tr><tr class="tabela-linha-listrada"><td>quarta<\/td><\/tr><\/tbody>/);
  assert.doesNotMatch(gradeDaTabelaHTML(tabela, (s) => s, () => ''), /tabela-listrada/);
  assert.doesNotMatch(gradeDaTabelaHTML(tabela, (s) => s, () => ''), /tabela-linha-listrada/);

  const listras = gradeDaTabelaTeX(tabela, (s) => s, true).corpo.split('\n');
  assert.equal(listras.length, 5);
  assert.equal(listras[0].includes('\\rowcolor'), false);
  assert.equal(listras[1].includes('\\rowcolor'), false);
  assert.match(listras[2], /^  \\rowcolor\{codepapertop\} segunda /);
  assert.equal(listras[3].includes('\\rowcolor'), false);
  assert.match(listras[4], /^  \\rowcolor\{codepapertop\} quarta /);
  assert.doesNotMatch(gradeDaTabelaTeX(tabela, (s) => s).corpo, /\\rowcolor/);
});

test('fatia a grade: o cabeçalho repete, as linhas da fatia são as pedidas e o listrado não reinicia', () => {
  const celulas = [['A'], ['1'], ['2'], ['3'], ['4']];
  const atributos = (i) => ` data-linha="${i}"`;
  const parte = gradeDaTabelaFatiada({ celulas, atributos, listrada: true, de: 1, ate: 3 });
  assert.match(parte, /<thead><tr><th data-linha="0">A<\/th><\/tr><\/thead>/,
    'o cabeçalho tem de se repetir na continuação');
  // `de`/`ate` contam linhas de DADOS: a fatia 1..3 são as linhas "2" e "3".
  assert.match(parte, /<tr class="tabela-linha-listrada"><td data-linha="2">2<\/td><\/tr>/,
    'a paridade do listrado é a ABSOLUTA (linha 2 do modelo)');
  assert.match(parte, /<tr><td data-linha="3">3<\/td><\/tr>/);
  assert.doesNotMatch(parte, /data-linha="1"/);
  assert.doesNotMatch(parte, /data-linha="4"/);
  // Sem fatia, a grade é a tabela inteira — é o que os outros consumidores usam.
  assert.equal(gradeDaTabelaFatiada({ celulas, atributos, listrada: true }),
    gradeDaTabelaHTML({ linhas: celulas }, (s) => s, atributos, true));
});

test('a grade LaTeX separa o cabeçalho do resto (é ele que o \\tablehead repete)', () => {
  const { cabecalho, dados, corpo } = gradeDaTabelaTeX({ linhas: [['A', 'B'], ['1', '2'], ['3', '4']] }, (s) => s);
  assert.equal(cabecalho, '  A & B \\\\');
  assert.equal(dados, '  1 & 2 \\\\\n  3 & 4 \\\\');
  assert.equal(corpo, `${cabecalho}\n${dados}`, 'corpo continua sendo a tabela inteira, na ordem');
});

test('gera colunas de parágrafo no LaTeX e pontos de quebra para tokens longos', () => {
  const palavra = 'supercalifragilisticexpialidocious';
  const { especificacao, corpo } = gradeDaTabelaTeX(
    { linhas: [['Nome', 'Descrição'], [palavra, 'muitas palavras cabem na coluna']] },
    (s) => textoQuebravelTeX(s, (t) => t),
  );
  assert.equal((especificacao.match(/p\{\\dimexpr\\linewidth\/2-2\\tabcolsep\\relax\}/g) || []).length, 2);
  assert.match(corpo, /\\seqsplit\{supercalifragilisticexpialidocious\}/);
  assert.match(corpo, /muitas palavras cabem na coluna/);
});

test('quebra palavras longas dentro de texto formatado sem tocar nas marcas LaTeX', () => {
  const palavra = 'supercalifragilisticexpialidocious';
  const escape = (s) => s.replaceAll('&', '\\&');
  assert.equal(textoQuebravelTeX(`antes ${palavra} & depois`, escape),
    `antes \\seqsplit{${palavra}} \\& depois`);
  const { corpo } = gradeDaTabelaTeX({ linhas: [['Nome'], [palavra]] },
    (s) => `\\textbf{${textoQuebravelTeX(s, escape)}}`);
  assert.match(corpo, /\\textbf\{\\seqsplit\{supercalifragilisticexpialidocious\}\}/);
  assert.equal(textoQuebravelTeX('curto & simples', escape), 'curto \\& simples');
  assert.equal(textoQuebravelTeX('https://exemplo.org/caminho_muito_longo?x=1&y=2', escape),
    'https:\\allowbreak{}/\\allowbreak{}/\\allowbreak{}exemplo.\\allowbreak{}org/\\allowbreak{}caminho_\\allowbreak{}muito_\\allowbreak{}longo?\\allowbreak{}x=\\allowbreak{}1\\&\\allowbreak{}y=\\allowbreak{}2');
});
