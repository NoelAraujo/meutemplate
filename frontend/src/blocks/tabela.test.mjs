import test from 'node:test';
import assert from 'node:assert/strict';
import {
  modeloDaTabela, atualizarCelulaDaTabela, alterarEstruturaDaTabela, executarAcaoDaTabela,
  gradeDaTabelaHTML, gradeDaTabelaFatiada, gradeDaTabelaTeX, indicacaoDaParte,
  textoQuebravelTeX,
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

// IBGE 1993 §8.3 b): "cada página deve trazer uma das indicações: `continua`
// (primeira), `conclusão` (última) e `continuação` (demais)". Tabela de uma
// página só não leva nenhuma — a indicação avisa que a tabela segue adiante.
test('a indicação de continuidade segue a parte da tabela (IBGE 8.3 b)', () => {
  const total = 9;                       // linhas de DADOS, sem o cabeçalho
  assert.equal(indicacaoDaParte(0, total, total), '', 'tabela de uma parte só não leva indicação');
  assert.equal(indicacaoDaParte(0, 3, total), '(continua)', 'a primeira parte avisa que continua');
  assert.equal(indicacaoDaParte(4, 6, total), '(continuação)', 'as do meio continuam');
  assert.equal(indicacaoDaParte(7, total, total), '(conclusão)', 'a última conclui');
  // Duas partes: a primeira continua, a segunda conclui.
  assert.equal(indicacaoDaParte(0, 4, total), '(continua)');
  assert.equal(indicacaoDaParte(5, total, total), '(conclusão)');
});

// O contrato entre o bloco e o CSS: `tabela-ultima` é o gancho que faz o traço
// de fechamento aparecer SÓ na última parte (IBGE 1993 §8.3 d). Uma tabela que
// cabe numa página é, ela mesma, a última parte — e não leva indicação nenhuma.
test('a tabela de uma página sai com a classe da última parte e sem indicação', async () => {
  const { instalarDomFalso } = await import('../test-dom.mts');
  instalarDomFalso();
  const { tabela } = await import('./registry/blocos/tabela.ts');
  const bloco = {
    id: 't1', tipo: 'tabela',
    dados: { legenda: 'Dados', credito: 'Autoria Própria', etiqueta: '', listrada: false,
      tabela: { linhas: [['Coluna'], ['valor']] } },
  };
  const html = tabela.fatias(bloco, { numeros: new Map(), literal: false })[0].html;
  assert.match(html, /class="tabela tabela-ultima"/);
  assert.equal(/tabela-indicacao/.test(html), false, 'tabela inteira não tem indicação de continuidade');
});

// A UNIFESP desenha a tabela com a identificação ACIMA e a fonte ABAIXO, e o
// CSS do perfil já estilizava as três classes — o gerador é que não as emitia,
// então a medida do `.docx` (p.30) nunca valia no editor. O ITA faz o mesmo
// pelo `order` do CSS, então ali a identificação continua sendo o `legenda`.
test('a tabela da UNIFESP sai com as classes medidas e na ordem do .docx', async () => {
  const { instalarDomFalso } = await import('../test-dom.mts');
  instalarDomFalso();
  const { tabela } = await import('./registry/blocos/tabela.ts');
  const bloco = {
    id: 't1', tipo: 'tabela',
    dados: { legenda: 'Características do dataset', credito: 'Notas: DP: desvio padrão.', etiqueta: '',
      listrada: false, tabela: { linhas: [['Coluna'], ['valor']] } },
  };
  const ctxDe = (id) => ({
    numeros: new Map([['t1', 'Tabela 1']]), literal: false,
    documento: { estilo: { id } }, rotulos: {},
  });
  const html = tabela.fatias(bloco, ctxDe('tese-unifesp'))[0].html;
  const posicao = (alvo) => html.indexOf(alvo);
  assert.ok(posicao('unifesp-identificacao-tabela') > 0, 'falta a identificação da UNIFESP');
  assert.ok(posicao('class="tabela-grade') > posicao('unifesp-identificacao-tabela'),
    'a identificação tem de vir ACIMA da grade');
  assert.ok(posicao('unifesp-fonte') > posicao('class="tabela-grade'),
    'a fonte tem de vir ABAIXO da grade');
  assert.match(html, /class="tabela-grade unifesp-tabela"/);
  assert.equal(/class="legenda/.test(html), false, 'a UNIFESP não usa o legenda genérico na tabela');
  // Nos outros perfis nada disso aparece: o caminho é o `legenda` de sempre.
  for (const outro of ['tg-ita', 'tcc-unip', 'tese-ita']) {
    const outra = tabela.fatias(bloco, ctxDe(outro))[0].html;
    assert.equal(/unifesp-/.test(outra), false, `${outro} não pode emitir as classes da UNIFESP`);
    assert.match(outra, /class="legenda/, `${outro} usa o legenda genérico`);
  }
});

// A Tese ITA é o terceiro desenho de tabela: o `tese.pdf` (p.19) traz a
// identificação ACIMA da grade — centrada, com o rótulo em caixa alta — e a
// fonte ABAIXO (NBR 14724:2024 §5.8). O `.tese-ita.css` já estilizava
// `.legenda-ita-tabela`; o gerador é que não a emitia, e a legenda saía abaixo.
test('a tabela da Tese ITA sai com a identificação acima e a fonte abaixo', async () => {
  const { instalarDomFalso } = await import('../test-dom.mts');
  instalarDomFalso();
  const { tabela } = await import('./registry/blocos/tabela.ts');
  const bloco = {
    id: 't1', tipo: 'tabela',
    dados: { legenda: 'Exemplo de uma Tabela', credito: 'Autoria Própria', etiqueta: '',
      listrada: false, tabela: { linhas: [['Coluna'], ['valor']] } },
  };
  const ctxDe = (id) => ({
    numeros: new Map([['t1', 'Tabela 2.1']]), literal: false,
    documento: { estilo: { id } }, rotulos: {},
  });
  const html = tabela.fatias(bloco, ctxDe('tese-ita'))[0].html;
  const pos = (alvo) => html.indexOf(alvo);
  assert.match(html, /<figcaption class="legenda legenda-ita-tabela">/);
  assert.match(html, /<figcaption class="legenda legenda-ita-fonte">/);
  assert.ok(pos('legenda-ita-tabela') < pos('class="tabela-grade'), 'a identificação tem de vir acima');
  assert.ok(pos('legenda-ita-fonte') > pos('class="tabela-grade'), 'a fonte tem de vir abaixo');
  // O rótulo vai em caixa alta (o CSS da pós faz o `text-transform`), e a fonte
  // NÃO repete a identificação.
  assert.match(html, /legenda-ita-tabela"><span class="rotulo">Tabela 2\.1<\/span>/);
  assert.equal((html.match(/class="rotulo"/gu) || []).length, 1, 'o rótulo aparece uma vez só');
  // Nos outros perfis seguem o desenho deles.
  assert.match(tabela.fatias(bloco, ctxDe('tg-ita'))[0].html, /class="legenda legenda-ita"/);
  assert.match(tabela.fatias(bloco, ctxDe('tese-unifesp'))[0].html, /unifesp-identificacao-tabela/);
});

// IBGE 1993 §4.10 (que a NBR 14724:2024 §5.9 manda seguir): a FONTE fica no
// rodapé da tabela, depois da grade — e a identificação, acima. Vale nos QUATRO
// perfis, cada um com as classes que o seu CSS já estilizava. O TG do ITA subia
// a legenda inteira (identificação + fonte) com `order`, e a fonte saía ACIMA.
test('nos quatro perfis a fonte da tabela fica no rodapé, depois da grade', async () => {
  const { instalarDomFalso } = await import('../test-dom.mts');
  instalarDomFalso();
  const { tabela } = await import('./registry/blocos/tabela.ts');
  const bloco = {
    id: 't1', tipo: 'tabela',
    dados: { legenda: 'Características do dataset', credito: 'Dal Pozzolo et al. (2015)', etiqueta: '',
      listrada: false, tabela: { linhas: [['Coluna'], ['valor']] } },
  };
  const esperado = {
    'tg-ita': ['legenda legenda-ita', 'legenda legenda-ita-fonte'],
    'tcc-unip': ['legenda legenda-unip-identificacao', 'legenda legenda-unip-fonte'],
    'tese-ita': ['legenda legenda-ita-tabela', 'legenda legenda-ita-fonte'],
    'tese-unifesp': ['unifesp-identificacao-tabela', 'unifesp-fonte'],
  };
  for (const [perfil, [classeIdentificacao, classeFonte]] of Object.entries(esperado)) {
    const html = tabela.fatias(bloco, {
      numeros: new Map([['t1', 'Tabela 1']]), literal: false,
      documento: { estilo: { id: perfil } }, rotulos: {},
    })[0].html;
    const pos = (alvo) => html.indexOf(alvo);
    assert.ok(pos(classeIdentificacao) > 0, `${perfil}: falta a identificação (${classeIdentificacao})`);
    assert.ok(pos(classeFonte) > 0, `${perfil}: falta a fonte (${classeFonte})`);
    assert.ok(pos(classeIdentificacao) < pos('class="tabela-grade'), `${perfil}: a identificação tem de vir acima`);
    assert.ok(pos(classeFonte) > pos('class="tabela-grade'), `${perfil}: a fonte tem de vir abaixo`);
    // A fonte é o crédito de verdade, não uma caixa vazia.
    assert.match(html, /Dal Pozzolo/);
  }
});

// IBGE 1993 §4.10 a §4.12: a ordem do rodapé é FONTE → NOTA GERAL. A nota geral
// (§4.8.2) é o que explica os sinais convencionais usados nas células.
test('a nota geral sai depois da fonte, na ordem do IBGE', async () => {
  const { instalarDomFalso } = await import('../test-dom.mts');
  instalarDomFalso();
  const { tabela } = await import('./registry/blocos/tabela.ts');
  const bloco = {
    id: 't1', tipo: 'tabela',
    dados: { legenda: 'Dados', credito: 'Autoria Própria', nota: 'Nota: .. dado não disponível.',
      etiqueta: '', listrada: false, tabela: { linhas: [['A'], ['..']] } },
  };
  for (const perfil of ['tg-ita', 'tcc-unip', 'tese-ita', 'tese-unifesp']) {
    const html = tabela.fatias(bloco, {
      numeros: new Map([['t1', 'Tabela 1']]), literal: false,
      documento: { estilo: { id: perfil } }, rotulos: {},
    })[0].html;
    assert.match(html, /<div class="tabela-nota-geral"[^>]*>Nota: \.\. dado não disponível\.<\/div>/, perfil);
    assert.ok(html.indexOf('tabela-nota-geral') > html.indexOf('tabela-grade'), `${perfil}: a nota vem depois da grade`);
    // E depois da FONTE, que é o que o §4.10 manda.
    const posFonte = Math.max(html.indexOf('legenda-ita-fonte'), html.indexOf('legenda-unip-fonte'),
      html.indexOf('unifesp-fonte'));
    assert.ok(posFonte > 0, `${perfil}: a fonte tem de existir`);
    assert.ok(html.indexOf('tabela-nota-geral') > posFonte, `${perfil}: a nota geral vem DEPOIS da fonte`);
  }
  // Sem nota escrita, nenhum bloco é emitido.
  const semNota = tabela.fatias({ ...bloco, dados: { ...bloco.dados, nota: '' } }, {
    numeros: new Map([['t1', 'Tabela 1']]), literal: false,
    documento: { estilo: { id: 'tg-ita' } }, rotulos: {},
  })[0].html;
  assert.equal(/tabela-nota-geral/.test(semNota), false);
});
