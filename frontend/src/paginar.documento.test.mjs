// filepath: web/src/paginar.documento.test.mjs
// Testes de `paginar()` ponta a ponta: um documento entra, páginas saem.
//
// A Fase 3 do CLEAN_CODE_GUIDE.md quebrou a função de 327 linhas em sete etapas
// com nome (numerarBlocos, montarCitacoes, montarCapitulos, distribuirColuna,
// montarPaginas, numerarFolios). Estes testes fixam o que a quebra tinha de
// preservar: a MESMA saída para o mesmo documento.
//
// A medida é falsa (ver test-dom.mts), então o golden aqui não é o layout do
// navegador — é a ESTRUTURA da paginação: quantas páginas, com que fólio, e qual
// bloco caiu em cada uma. É o que pega regressão em corte, em prancha e em nota.

import { instalarDomFalso, definirEscalaDeLinha, variaveisDoCss } from './test-dom.mts';

/**
 * Medidas do livro FIXADAS para os testes de layout.
 *
 * De propósito não leem o `artbook.css` ao vivo: o retrato de paginação mede
 * estrutura (quantas páginas, qual bloco em qual), e um ajuste de CSS mudaria o
 * retrato sem que nada tivesse regredido em `paginar()`. O contrato com o CSS de
 * verdade é verificado no teste "artbook.css ainda define as medidas" abaixo —
 * assim a divergência aparece como um teste específico, não como um golden
 * quebrado.
 */
const MEDIDAS_DO_LIVRO = {
  '--papel-w': '176mm',
  '--papel-h': '240mm',
  '--mancha-w': '141mm',
  '--mancha-h': '205mm',
  '--col-nota': '40.185mm',
  '--col-texto': '93.765mm',
  '--entrelinha': '12.24pt',
  '--nota-ent': '8.74pt',
  '--abaixo-capitulo': '11.5pt',
};

instalarDomFalso(MEDIDAS_DO_LIVRO);

import test from 'node:test';
import assert from 'node:assert/strict';

const { paginar, limparCacheDeMedidas } = await import('./paginar.ts');
const { blocks } = await import('./blocks/registry.ts');
const { exemploAula01 } = await import('./exemplo-aula01.ts');

test('artbook.css ainda define as medidas que o paginador lê', () => {
  // Este é o único teste do arquivo que olha o CSS de verdade: se uma variável
  // sumir ou virar um valor que `pxDe` não entende, o paginador mediria 0 e o
  // livro sairia numa página só — sem erro nenhum. Melhor falhar aqui.
  const vars = variaveisDoCss();
  for (const [nome, esperado] of Object.entries(MEDIDAS_DO_LIVRO)) {
    const valor = vars.get(nome);
    assert.ok(valor, `o :root do artbook.css não define ${nome}`);
    assert.match(valor, /^-?[\d.]+(mm|cm|in|pt|pc|px|em|rem)$/,
      `${nome} = "${valor}" não é uma medida que pxDe entenda`);
    assert.equal(valor, esperado,
      `${nome} mudou de "${esperado}" para "${valor}": atualize MEDIDAS_DO_LIVRO e o golden`);
  }
});

test('composição acadêmica reúne todos os blocos no fluxo textual de uma coluna A4', () => {
  instalarDomFalso({
    '--papel-w': '210mm', '--papel-h': '297mm',
    '--mancha-w': '165mm', '--mancha-h': '247mm',
    '--col-nota': '0mm', '--col-texto': '165mm',
    '--entrelinha': '20.7pt', '--nota-ent': '13.8pt',
  });
  const r = paginar({
    literal: false,
    nocite: false,
    blocks: [
      bloco('cap-a', 'capitulo', { numero: '', prefixo: '', titulo: 'Resultados' }),
      bloco('not-a', 'nota-lateral', { titulo: 'Observação', corpo: 'Esta nota continua visível.' }, 'nota'),
      bloco('par-a', 'paragrafo', { texto: 'Texto principal.' }),
    ],
  }, blocks, { composicao: 'uma-coluna' });
  instalarDomFalso(MEDIDAS_DO_LIVRO);
  assert.ok(r.paginas.length > 0);
  for (const pagina of r.paginas) {
    assert.equal(idsDosItens(pagina.nota).length, 0, 'o perfil acadêmico não deve criar coluna lateral');
  }
  const ids = r.paginas.flatMap((pagina) => idsDosItens(pagina.texto));
  assert.ok(ids.includes('not-a'), 'nota convertida para conteúdo de fluxo');
  assert.ok(ids.includes('par-a'));
  const largura = r.paginas.flatMap((pagina) => pagina.texto.itens.map((item) => item.f.largura)).find(Boolean);
  assert.ok(Math.abs(largura - (165 / 25.4) * 96) < 1e-9, 'a largura de medida é a mancha A4 de 165 mm');
});

test('páginas pré-textuais TG ITA viram folhas A4 inteiras com fólio romano e listas condicionais', async () => {
  instalarDomFalso({
    '--papel-w': '210mm', '--papel-h': '297mm', '--mancha-w': '165mm', '--mancha-h': '247mm',
    '--col-nota': '0mm', '--col-texto': '165mm', '--entrelinha': '20.7pt', '--nota-ent': '13.8pt',
  });
  const { defaultsPretextuaisIta } = await import('./perfis/pretextuais-ita.mts');
  const r = paginar({ literal: false, nocite: false, blocks: [
    bloco('pre', 'pretextuais-ita', structuredClone(defaultsPretextuaisIta)),
    bloco('cap-ita', 'capitulo', { numero: '1', prefixo: '', titulo: 'Introdução' }),
    bloco('f1', 'figura', { legenda: 'Diagrama do sistema', imagem: 'diagrama.png' }),
    bloco('t1', 'tabela', { legenda: 'Dados comparativos', tabela: { linhas: [['A'], ['B']] } }),
  ], estilo: { id: 'tg-ita', versao: 1 } }, blocks, { composicao: 'uma-coluna' });
  const especiais = r.paginas.map((pagina) => pagina.paginaEspecial).filter(Boolean);
  // 10 folhas base (capa, rosto, ficha, aprovação, dedicatória, agradecimentos,
  // epígrafe, resumo, abstract, sumário) + as duas listas que têm entradas.
  // A folha em branco de paridade NÃO entra: frente e verso nasce desligado no
  // TG ITA (é o interruptor "Frente e verso (anverso)" do bloco pré-textual).
  assert.equal(especiais.length, 12, '10 folhas base, mais as listas reais de figuras e tabelas');
  assert.equal(especiais[0].id, 'capa');
  assert.equal(r.paginas[0].folioSimples, '', 'a capa não mostra fólio');
  assert.equal(r.paginas[1].folioSimples, '', 'folha de rosto não exibe fólio');
  assert.equal(r.paginas[2].folioSimples, '', 'verso da folha de rosto não exibe fólio');
  assert.equal(r.paginas[3].folioSimples, 'iv');
  // Sem folha em branco, o resumo ocupa o fólio viii — a contagem romana segue
  // a mesma do modelo, só não pula a folha.
  assert.equal(r.paginas[7].folioSimples, 'viii', 'o resumo recebe o fólio viii');
  assert.ok(especiais.some((pagina) => pagina.id === 'lista-figuras'));
  assert.ok(especiais.some((pagina) => pagina.id === 'lista-tabelas'));
  // As referências das listas e do sumário apontam para a página REAL do corpo
  // (o número muda com o layout; o que importa é apontar para onde o bloco caiu).
  const paginaDaFigura = r.paginas.find((pagina) => idsDosItens(pagina.texto).includes('f1')).numero;
  const paginaDaTabela = r.paginas.find((pagina) => idsDosItens(pagina.texto).includes('t1')).numero;
  const paginaDoCapitulo = r.paginas.find((pagina) => pagina.capituloId === 'cap-ita').numero;
  assert.match(especiais.find((pagina) => pagina.id === 'lista-figuras').html,
    new RegExp(`data-ref-page="f1">${paginaDaFigura}<`, 'u'));
  assert.match(especiais.find((pagina) => pagina.id === 'lista-tabelas').html,
    new RegExp(`data-ref-page="t1">${paginaDaTabela}<`, 'u'));
  assert.match(especiais.find((pagina) => pagina.id === 'sumario').html,
    new RegExp(`data-ref-page="cap-ita">${paginaDoCapitulo}<`, 'u'),
    'capítulo entra no sumário com a página do cabeçalho');
  assert.ok(r.paginas.some((pagina) => idsDosItens(pagina.texto).includes('f1')));
  const artbook = paginar({ literal: false, nocite: false, estilo: { id: 'artbook', versao: 1 }, blocks: [
    bloco('pre', 'pretextuais-ita', structuredClone(defaultsPretextuaisIta)),
    bloco('body', 'paragrafo', { texto: 'Corpo preservado.' }),
  ] }, blocks);
  assert.equal(artbook.paginas.some((pagina) => pagina.paginaEspecial), false,
    'o atalho permanece invisível na apresentação Artbook');
  instalarDomFalso(MEDIDAS_DO_LIVRO);
});

test('sumário TG ITA aponta para a página da bibliografia produzida', async () => {
  const { defaultsPretextuaisIta } = await import('./perfis/pretextuais-ita.mts');
  const resultado = paginar({ estilo: { id: 'tg-ita', versao: 1 }, nocite: true, blocks: [
    bloco('pre', 'pretextuais-ita', structuredClone(defaultsPretextuaisIta)),
    bloco('cap', 'capitulo', { numero: '1', titulo: 'Introdução' }),
    bloco('ref', 'referencia', { chave: 'silva2026', autor: 'SILVA, Ana', titulo: 'Obra consultada', ano: '2026' }),
  ] }, blocks, { composicao: 'uma-coluna' });
  const bibliografia = resultado.paginas.find((pagina) => pagina.capituloId === '__referencias');
  const sumario = resultado.paginas.find((pagina) => pagina.paginaEspecial?.id === 'sumario');
  assert.ok(bibliografia, 'bibliografia foi produzida');
  assert.ok(sumario.paginaEspecial.html.includes(`data-ref-page="__referencias">${bibliografia.numero}</b>`));
});

// --- utilidades ------------------------------------------------------------

const bloco = (id, tipo, dados, coluna) => ({ id, tipo, dados, ...(coluna ? { coluna } : {}) });

/** Ids dos blocos presentes numa página, na ordem em que aparecem. */
const idsDosItens = (col) => (col?.itens || [])
  .map((it) => (it.f?.html.match(/data-id="([^"]+)"/) || [])[1])
  .filter(Boolean);

function idsDaPagina(p) {
  const doCabecalho = (p.capitulo?.match(/data-id="([^"]+)"/) || [])[1];
  return [doCabecalho, ...idsDosItens(p.nota), ...idsDosItens(p.texto)].filter(Boolean);
}

/** Retrato estável da paginação — é o que o golden compara. */
function resumo(r) {
  return {
    paginas: r.paginas.length,
    avisos: r.avisos,
    porPagina: r.paginas.map((p) => ({
      numero: p.numero,
      folio: p.folio,
      prancha: p.prancha ? (p.prancha.escuro ? 'escura' : 'clara') : null,
      capitulo: !!p.capitulo,
      nota: idsDosItens(p.nota),
      texto: idsDosItens(p.texto),
    })),
  };
}

/** Pagina o exemplo da aula 01 na escala de entrelinha pedida. */
function paginarExemplo(escala = 1) {
  // Medidas do livro reinstaladas: um teste anterior pode ter trocado o `:root`
  // para A4, e o golden de páginas depende da geometria do Artbook.
  instalarDomFalso(MEDIDAS_DO_LIVRO);
  definirEscalaDeLinha(escala);
  limparCacheDeMedidas();
  return paginar({ blocks: exemploAula01(), literal: false, nocite: false }, blocks);
}

// --- golden ----------------------------------------------------------------

test('exemplo da aula 01: 4 páginas, com o capítulo abrindo a primeira', () => {
  const r = paginarExemplo(1);
  assert.deepEqual(resumo(r), {
    paginas: 4,
    avisos: [],
    porPagina: [
      {
        numero: 1, folio: '', prancha: null, capitulo: true,
        nota: ['ex002', 'ex003', 'ex004'],
        texto: ['ex005', 'ex006', 'ex007', 'ex008', 'ex009', 'ex010', 'ex011'],
      },
      {
        numero: 2, folio: '1–2', prancha: null, capitulo: false, nota: [],
        texto: ['ex012', 'ex013', 'ex014', 'ex015', 'ex016', 'ex017', 'ex018', 'ex019', 'ex020', 'ex021'],
      },
      {
        numero: 3, folio: '', prancha: null, capitulo: false, nota: [],
        texto: ['ex021', 'ex022', 'ex023', 'ex024', 'ex025', 'ex026', 'ex027', 'ex028'],
      },
      {
        numero: 4, folio: '3–4', prancha: null, capitulo: false, nota: [],
        texto: ['ex029', 'ex030', 'ex031', 'ex032', 'ex033', 'ex034', 'ex035'],
      },
    ],
  });
});

test('entrelinha maior fatia os parágrafos: o bloco cortado reaparece na página seguinte', () => {
  const r = paginarExemplo(4);
  assert.ok(r.paginas.length > 4, `esperava mais páginas que na escala 1, obtive ${r.paginas.length}`);

  const cortados = [];
  for (let i = 1; i < r.paginas.length; i += 1) {
    const anterior = new Set(idsDosItens(r.paginas[i - 1].texto));
    for (const id of idsDosItens(r.paginas[i].texto)) if (anterior.has(id)) cortados.push(id);
  }
  assert.ok(cortados.length > 0, 'nenhum parágrafo foi cortado entre páginas');
});

// --- tabela comprida ---------------------------------------------------------

test('tabela comprida PARTE entre páginas: cabeçalho repetido, legenda e texto depois', () => {
  // As medidas do livro, fixadas: os testes de perfil A4 deixam as deles
  // instaladas quando falham, e aqui a conta é a da coluna de 90mm.
  instalarDomFalso(MEDIDAS_DO_LIVRO);
  definirEscalaDeLinha(1);
  limparCacheDeMedidas();
  // 120 linhas de três colunas: passa de uma coluna inteira (205mm), que é
  // exatamente o caso que antes estourava a mancha e virava aviso.
  const linhas = [['A', 'B', 'C']];
  for (let i = 1; i <= 120; i += 1) linhas.push([`linha ${i}`, `valor ${i}`, `outro ${i}`]);
  const r = paginar({ literal: false, nocite: false, blocks: [
    bloco('cap-t', 'capitulo', { numero: '1', prefixo: '', titulo: 'Tabela' }),
    bloco('tab', 'tabela', { legenda: 'Dados medidos', tabela: { linhas } }),
    bloco('depois', 'paragrafo', { texto: 'Texto que continua depois da tabela.' }),
  ] }, blocks);

  assert.deepEqual(r.avisos, [], 'a tabela que parte entre páginas não é mais um bloco que estoura');
  const paginasComTabela = r.paginas.filter((p) => idsDosItens(p.texto).includes('tab'));
  assert.ok(paginasComTabela.length > 1,
    `esperava a tabela em mais de uma página, ela saiu em ${paginasComTabela.length}`);

  // As partes são contíguas, sem perder nem repetir linha — e cada uma repete o
  // cabeçalho (é o `\tablehead` do .tex), que é o que dá sentido à continuação.
  const indices = [];
  let primeiraParte = true;
  for (const p of paginasComTabela) {
    for (const item of p.texto.itens) {
      if (!/data-id="tab"/.test(item.f.html)) continue;
      const doItem = [...item.f.html.matchAll(/data-tabela-linha="(\d+)"/g)].map((m) => Number(m[1]));
      assert.ok(doItem.length, 'a parte da tabela não trouxe célula nenhuma');
      assert.match(item.f.html, /<thead><tr>/, 'a parte da tabela saiu sem o cabeçalho');
      // A marca da continuação é o que diz que a tabela é UMA só, partida — e
      // só a primeira parte carrega a linha de cabeçalho com os botões.
      const classes = (item.f.html.match(/class="(tabela[^"]*)"/) || [])[1] || '';
      const naUltimaParte = item.f.html.includes(`data-tabela-linha="120"`);
      assert.equal(classes.split(' ').includes('tabela-continuacao'), !primeiraParte,
        'só as continuações é que levam a classe `tabela-continuacao`');
      // E só a parte com a ÚLTIMA linha leva `tabela-ultima`: é o gancho do
      // traço de fechamento (IBGE 1993 §8.3 d) e da fonte (§8.3 e).
      assert.equal(classes.split(' ').includes('tabela-ultima'), naUltimaParte,
        `a classe tabela-ultima tem de acompanhar a última linha: ${classes}`);
      primeiraParte = false;
      for (const i of doItem) if (!indices.includes(i)) indices.push(i);
    }
  }
  assert.deepEqual(indices, Array.from({ length: 121 }, (_, i) => i),
    'as linhas da tabela (cabeçalho + 120) têm de aparecer em ordem, uma vez cada');

  // A legenda é da tabela inteira: sai uma vez, na ÚLTIMA parte.
  const comLegenda = paginasComTabela.filter((p) => p.texto.itens
    .some((it) => /data-id="tab"/.test(it.f.html) && /class="legenda"/.test(it.f.html)));
  assert.equal(comLegenda.length, 1, 'a legenda tem de sair uma vez só');
  assert.equal(comLegenda[0].numero, paginasComTabela[paginasComTabela.length - 1].numero,
    'a legenda pertence à última parte da tabela');

  // O texto seguinte continua na MESMA página em que a tabela termina: é o
  // fluxo contínuo que a tabela indivisível não deixava acontecer.
  const ultima = paginasComTabela[paginasComTabela.length - 1];
  assert.ok(idsDosItens(ultima.texto).includes('depois'),
    'o parágrafo seguinte tem de continuar na página em que a tabela acaba');
});

// --- numeração ---------------------------------------------------------------

test('numeração: cada tipo conta na sua ordem, e a prancha numera o que está dentro', () => {
  definirEscalaDeLinha(1);
  limparCacheDeMedidas();
  const r = paginar({
    blocks: [
      bloco('c1', 'capitulo', { numero: '', prefixo: 'A', titulo: 'Um' }),
      bloco('s1', 'secao', { titulo: 'Primeira' }),
      bloco('f1', 'figura', { imagem: 'a.png', legenda: 'A', credito: 'X', etiqueta: 'fig:a' }),
      bloco('p1', 'codigo', { linguagem: 'C', codigo: 'x = 1', quebra: 'sim', titulo: '', credito: 'X' }),
      bloco('t1', 'tabela', { legenda: 'T', credito: 'X', etiqueta: 'tab:t', tabela: { linhas: [['A'], ['1']] } }),
      bloco('e1', 'equacao', { latex: 'x=1', numerada: 'sim', etiqueta: 'eq:e' }),
      bloco('e2', 'equacao', { latex: 'y=2', numerada: 'nao', etiqueta: '' }),
      bloco('pr1', 'prancha', {
        tema: 'claro', linhas: [
          { id: 'l1', figura: { imagem: 'b.png', figuraLargura: '1', legendaFigura: 'B', credito: 'X',
            etiqueta: 'fig:prancha' } },
          { id: 'l2', codigo: { linguagem: 'C', codigo: 'y = 2', creditoPrograma: 'Y' } },
        ],
      }),
      bloco('f2', 'figura', { imagem: 'c.png', legenda: 'C', credito: 'X', etiqueta: '' }),
      bloco('c2', 'capitulo', { numero: '', prefixo: '', titulo: 'Dois' }),
      bloco('s2', 'secao', { titulo: 'Segunda' }),
    ],
    literal: false, nocite: false,
  }, blocks);

  // O número do capítulo é o `dados.numero` quando preenchido; aqui vazio, então
  // vale a contagem. O prefixo da seção é o do capítulo, não a contagem.
  assert.equal(r.numeros.get('c1'), '1');
  assert.equal(r.numeros.get('c2'), '2');
  assert.equal(r.numeros.get('s1'), 'A.1', 'a seção usa o prefixo escrito no capítulo');
  assert.equal(r.numeros.get('s2'), '2.1', 'sem prefixo, a seção usa o número do capítulo');

  // Flutuantes contam numa sequência só, atravessando os capítulos.
  assert.equal(r.numeros.get('f1'), 'Figura 1');
  assert.equal(r.numeros.get('pr1:l1:figura'), 'Figura 2', 'figura dentro da prancha entra na mesma conta');
  assert.equal(r.numeros.get('f2'), 'Figura 3');
  assert.equal(r.numeros.get('p1'), 'Programa 1');
  assert.equal(r.numeros.get('pr1:l2:codigo'), 'Programa 2');
  assert.equal(r.numeros.get('t1'), 'Tabela 1');
  assert.equal(r.numeros.get('e1'), '1');
  assert.equal(r.numeros.get('e2'), '', 'equação não numerada fica sem número');

  // Rótulos: só os que têm etiqueta, e é o que o `\ref{}` resolve.
  assert.deepEqual([...r.rotulos.keys()].sort(), ['eq:e', 'fig:a', 'fig:prancha', 'tab:t']);
  assert.equal(r.rotulos.get('fig:a').numero, '1');
  assert.equal(r.rotulos.get('fig:a').id, 'f1');
  // A figura dentro da prancha também vira rótulo (o `\ref{}` do texto).
  assert.equal(r.rotulos.get('fig:prancha').numero, '2');
  assert.equal(r.rotulos.get('fig:prancha').id, 'pr1');
  assert.equal(r.rotulos.get('fig:prancha').tipo, 'figura');
});

test('template acadêmico dá um número único à prancha e numera as subfiguras com letras', async () => {
  const { numerarBlocos } = await import('./paginar/numeracao.ts');
  const { numeros, rotulos } = numerarBlocos({ estilo: { id: 'fapesp-regular' }, blocks: [
    bloco('fig1', 'figura', { etiqueta: 'fig:anterior' }),
    bloco('pr1', 'prancha', { linhas: [
      { id: 'l1', figura: { etiqueta: 'fig:parte-a' } },
      { id: 'l2', figura: { etiqueta: 'fig:parte-b' } },
    ] }),
    bloco('fig2', 'figura', { etiqueta: 'fig:posterior' }),
  ] });
  assert.equal(numeros.get('pr1'), 'Figura 2');
  assert.equal(numeros.get('pr1:l1:figura'), 'Figura 2(a)');
  assert.equal(numeros.get('pr1:l2:figura'), 'Figura 2(b)');
  assert.equal(numeros.get('fig2'), 'Figura 3');
  assert.equal(rotulos.get('fig:parte-a').numero, '2(a)');
  assert.equal(rotulos.get('fig:parte-b').numero, '2(b)');
});

test('figura na dobra: as duas metades saem em páginas vizinhas, sem página no meio', () => {
  definirEscalaDeLinha(1);
  limparCacheDeMedidas();
  const dobra = (id = 'p1') => bloco(id, 'prancha', {
    modelo: 'dobra', tema: 'claro',
    linhas: [{ id: 'l1', figura: { imagem: 'dobra.png', figuraLargura: '1', legendaFigura: '',
      credito: '', etiqueta: 'fig:dobra' } }],
  });
  const r = paginar({
    blocks: [
      bloco('c1', 'capitulo', { numero: '4', prefixo: '', titulo: 'Dobra' }),
      bloco('t1', 'paragrafo', { texto: 'Antes da dobra. '.repeat(30) }),
      dobra(),
      bloco('t2', 'paragrafo', { texto: 'Depois da dobra. '.repeat(30) }),
    ],
    literal: false, nocite: false,
  }, blocks);

  const indices = r.paginas.map((p, i) => (p.prancha ? i : -1)).filter((i) => i >= 0);
  assert.equal(indices.length, 2, 'a dobra ocupa DUAS páginas de prancha');
  assert.equal(indices[1], indices[0] + 1, 'as duas metades têm de ficar vizinhas');
  assert.equal(r.paginas[indices[0]].prancha.dobra, 'esquerda');
  assert.equal(r.paginas[indices[1]].prancha.dobra, 'direita');
  // O contador da figura anda UMA vez: a imagem é uma só, partida ao meio.
  assert.equal(r.numeros.get('p1:l1:figura'), 'Figura 1');
  assert.equal(r.rotulos.get('fig:dobra').numero, '1');
});

test('figura na dobra que começa em página par avisa que as metades saem trocadas', () => {
  definirEscalaDeLinha(1);
  limparCacheDeMedidas();
  const r = paginar({
    blocks: [
      bloco('c1', 'capitulo', { numero: '1', prefixo: '', titulo: 'Abre' }),
      bloco('t1', 'paragrafo', { texto: 'Uma página curta. ' }),
      bloco('p1', 'prancha', {
        modelo: 'dobra', tema: 'claro',
        linhas: [{ id: 'l1', figura: { imagem: 'dobra.png', figuraLargura: '1', legendaFigura: '',
          credito: '', etiqueta: '' } }],
      }),
    ],
    literal: false, nocite: false,
  }, blocks);

  const primeira = r.paginas.findIndex((p) => p.prancha?.dobra === 'esquerda');
  assert.equal(primeira, 1, 'a dobra começa na página 2 (par)');
  assert.ok(r.avisos.some((a) => /dobra começa numa página par/.test(a)),
    `esperava o aviso da dobra; veio: ${JSON.stringify(r.avisos)}`);
});

test('numeração: número escrito no capítulo vira prefixo das seções', () => {
  definirEscalaDeLinha(1);
  limparCacheDeMedidas();
  const r = paginar({
    blocks: [
      bloco('c1', 'capitulo', { numero: '4', prefixo: '', titulo: 'Capítulo renumerado' }),
      bloco('s1', 'secao', { titulo: 'Primeira' }),
      bloco('s2', 'secao', { titulo: 'Segunda' }),
      // O campo "Prefixo" continua mandando quando preenchido.
      bloco('c2', 'capitulo', { numero: 'Aula 01', prefixo: '01', titulo: 'Com prefixo' }),
      bloco('s3', 'secao', { titulo: 'Terceira' }),
      // Sem número e sem prefixo, vale a ordem do livro.
      bloco('c3', 'capitulo', { numero: '', prefixo: '', titulo: 'Sem número' }),
      bloco('s4', 'secao', { titulo: 'Quarta' }),
    ],
    literal: false, nocite: false,
  }, blocks);

  assert.equal(r.numeros.get('c1'), '4', 'o cabeçalho mostra o número escrito à mão');
  assert.equal(r.numeros.get('s1'), '4.1', 'a seção segue o número do capítulo');
  assert.equal(r.numeros.get('s2'), '4.2', 'e continua a contagem dentro dele');
  assert.equal(r.numeros.get('s3'), '01.1', 'o prefixo explícito continua vencendo o número');
  assert.equal(r.numeros.get('s4'), '3.1', 'sem número nem prefixo, vale a ordem do livro');
});

const DOCS = {
  'exemplo da aula 01': () => ({ blocks: exemploAula01(), literal: false, nocite: false }),
  'vazio': () => ({ blocks: [], literal: false, nocite: false }),
  'só capítulo': () => ({
    blocks: [bloco('c1', 'capitulo', { numero: 'Cap 1', prefixo: '1', titulo: 'Começo' })],
    literal: false, nocite: false,
  }),
  'capítulo com prancha imediata': () => ({
    blocks: [
      bloco('c1', 'capitulo', { numero: 'Cap 1', prefixo: '1', titulo: 'Abre com prancha' }),
      bloco('p1', 'prancha', {
        tema: 'escuro', mostrarTitulo: true, numero: '1', titulo: 'Prancha',
        linhas: [{ id: 'l1', figura: { imagem: 'figs/a.png', figuraLargura: '0.8', legendaFigura: 'A', credito: 'X' } }],
      }),
      bloco('t1', 'paragrafo', { texto: 'Depois da prancha. '.repeat(40) }),
    ],
    literal: false, nocite: false,
  }),
  'prancha no meio do capítulo': () => ({
    blocks: [
      bloco('c1', 'capitulo', { numero: 'Cap 1', prefixo: '1', titulo: 'Com prancha' }),
      bloco('t1', 'paragrafo', { texto: 'Antes da prancha. '.repeat(40) }),
      bloco('p1', 'prancha', {
        tema: 'claro', mostrarTitulo: false, numero: '', titulo: '', linhas: [
          { id: 'l1', figura: { imagem: 'figs/b.png', figuraLargura: '1', legendaFigura: 'B', credito: 'X' } },
          { id: 'l2', codigo: { linguagem: 'Julia', codigo: 'y = 2', creditoPrograma: 'Y' } },
        ],
      }),
      bloco('t2', 'paragrafo', { texto: 'Depois da prancha. '.repeat(40) }),
    ],
    literal: false, nocite: false,
  }),
  'referências citadas': () => ({
    blocks: [
      bloco('c1', 'capitulo', { numero: 'Cap 1', prefixo: '1', titulo: 'Bibliografia' }),
      bloco('r1', 'referencia', {
        chave: 'silva2020', autor: 'SILVA, Ana', titulo: 'Um livro', ano: '2020', detalhes: 'Local: Editora.',
      }),
      bloco('r2', 'referencia', {
        chave: 'costa2019', autor: 'COSTA, Bento', titulo: 'Outro', ano: '2019', detalhes: 'Local: Editora.',
      }),
      bloco('t1', 'paragrafo', { texto: 'Como diz \\cite{silva2020} e também \\cite{costa2019}.' }),
    ],
    literal: false, nocite: false,
  }),
  'flutuantes e equações': () => ({
    blocks: [
      bloco('c1', 'capitulo', { numero: 'Cap 1', prefixo: '1', titulo: 'Flutuantes' }),
      bloco('f1', 'figura', { imagem: 'figs/c.png', legenda: 'A curva.', credito: 'X', etiqueta: 'fig:c' }),
      bloco('tb1', 'tabela', {
        legenda: 'Medidas.', credito: 'X', etiqueta: 'tab:m', listrada: true,
        tabela: { linhas: [['A', 'B'], ['1', '2'], ['3', '4']] },
      }),
      bloco('eq1', 'equacao', { latex: 'E = mc^2', numerada: 'sim', etiqueta: 'eq:e' }),
      bloco('t1', 'paragrafo', {
        texto: `Veja \\ref{fig:c}, a Tabela~\\ref{tab:m} e a eq.~\\ref{eq:e}. ${'Enche. '.repeat(40)}`,
      }),
    ],
    literal: false, nocite: false,
  }),
};

for (const [nome, montar] of Object.entries(DOCS)) {
  test(`${nome}: paginação é coerente (numeração, fólio, página não vazia)`, () => {
    definirEscalaDeLinha(1);
    limparCacheDeMedidas();
    const doc = montar();
    const r = paginar(structuredClone(doc), blocks);

    assert.deepEqual(
      r.paginas.map((p) => p.numero),
      r.paginas.map((_, i) => i + 1),
      'os fólios precisam ser 1..N, na ordem',
    );

    for (const [idx, p] of r.paginas.entries()) {
      const n = idx + 1;
      const total = r.paginas.length;
      if (p.semFolio) {
        // Prancha escura (`\thispagestyle{empty}`): não leva régua nem número.
        assert.equal(p.folio, '', `página ${n}: prancha escura não leva fólio`);
        assert.equal(p.folioSimples, '', `página ${n}: prancha escura não leva número`);
      } else {
        // O modo página simples numera TODA página com o próprio número.
        assert.equal(p.folioSimples, `${n}`, `página ${n}: modo simples usa o próprio número`);
        // O `folio` é o de abertura do .cls, que o modo revista mostra.
        if (n % 2 === 0) assert.equal(p.folio, `${n - 1}–${n}`, `página ${n} (par)`);
        else if (n === total) assert.equal(p.folio, `${n}`, `página ${n} (última ímpar)`);
        else if (r.paginas[idx + 1]?.semFolio) assert.equal(p.folio, `${n}–${n + 1}`, `página ${n} (seguida de sem fólio)`);
        else assert.equal(p.folio, '', `página ${n} (ímpar sem par)`);
      }

      const temConteudo = p.prancha || p.capitulo
        || p.nota?.itens?.length || p.texto?.itens?.length
        || p.nota?.rodape?.length || p.texto?.rodape?.length;
      assert.ok(temConteudo, `página ${n} saiu vazia`);
    }
  });

  test(`${nome}: nenhum bloco do documento desaparece da paginação`, () => {
    definirEscalaDeLinha(1);
    limparCacheDeMedidas();
    const doc = montar();
    const r = paginar(structuredClone(doc), blocks);

    const esperados = new Set(doc.blocks.map((b) => b.id));
    const vistos = new Set(r.paginas.flatMap(idsDaPagina));
    // A prancha vira folha inteira (`p.prancha`), não item de coluna.
    for (const b of doc.blocks) if (b.tipo === 'prancha') vistos.add(b.id);
    const faltando = [...esperados].filter((id) => !vistos.has(id));
    assert.deepEqual(faltando, [], 'blocos que sumiram na paginação');
  });

  test(`${nome}: toda nota de rodapé chega a alguma página`, () => {
    definirEscalaDeLinha(1);
    limparCacheDeMedidas();
    const r = paginar(structuredClone(montar()), blocks);
    const notas = new Set();
    for (const p of r.paginas) {
      for (const col of [p.nota, p.texto]) {
        for (const it of col?.itens || []) for (const nt of it.f?.notas || []) notas.add(nt.n);
      }
    }
    // Não há como prever o número exato sem repetir a conta do paginador; o que
    // importa é que a numeração de notas não fique vazia quando o texto tem nota.
    const temNotaNoTexto = /<sup class="fnmark">/.test(JSON.stringify(r.paginas));
    if (temNotaNoTexto) assert.ok(notas.size > 0, 'há notas no texto mas nenhuma página recebeu rodapé');
  });
}

// --- avisos -----------------------------------------------------------------

test('bloco maior que a coluna não some: entra mesmo assim e vira aviso', () => {
  definirEscalaDeLinha(1);
  limparCacheDeMedidas();
  // Uma lista de UM item é o caso que não se deixa cortar: `fatiar` exige 1 item
  // de cada lado, então ela estoura a coluna em vez de partir.
  const r = paginar({
    blocks: [
      bloco('c1', 'capitulo', { numero: 'Cap 1', prefixo: '1', titulo: 'Estouro' }),
      bloco('lst1', 'lista', { marcada: 'nao', itens: 'Item único bem longo. '.repeat(120) }),
      bloco('t1', 'paragrafo', { texto: 'Depois do estouro.' }),
    ],
    literal: false, nocite: false,
  }, blocks);

  assert.ok(r.avisos.some((a) => /mais alto que a coluna/.test(a)), 'faltou o aviso de estouro');
  assert.ok(r.paginas.flatMap(idsDaPagina).includes('lst1'), 'o bloco estourado sumiu');
  assert.ok(r.paginas.flatMap(idsDaPagina).includes('t1'), 'o texto depois do estouro sumiu');
});

test('parágrafo com uma linha a mais que a folha é cortado, sem estourar nem perder texto', () => {
  definirEscalaDeLinha(1);
  const cabe = 205 * 96 / 25.4; // --mancha-h do livro
  let passaramPorPouco = 0;
  for (let n = 300; n <= 900; n += 1) {
    limparCacheDeMedidas();
    const r = paginar({
      blocks: [bloco('t1', 'paragrafo', { texto: Array.from({ length: n }, (_, i) => `p${i}`).join(' ') })],
      literal: false, nocite: false,
    }, blocks);
    const alturas = r.paginas.map((p) => p.texto.itens.reduce((t, { f, gap }) => t + gap + f.altura, 0));
    assert.ok(alturas.every((a) => a <= cabe + 0.01), `${n} palavras: folha com ${Math.max(...alturas)}px de ${cabe}px`);
    assert.deepEqual(r.avisos, [], `${n} palavras`);
    const html = r.paginas.flatMap((p) => p.texto.itens.map(({ f }) => f.html)).join(' ');
    assert.equal(new Set(html.match(/\bp\d+\b/gu)?.filter((x) => x !== 't1')).size, n, `${n} palavras: texto perdido`);
    if (alturas.length === 2 && alturas[1] < 2.5 * 16.32) passaramPorPouco += 1;
  }
  assert.ok(passaramPorPouco > 0, 'o caso de uma linha a mais não foi exercitado');
});

test('documento sem capítulo ainda pagina; documento vazio não inventa página', () => {
  definirEscalaDeLinha(1);
  limparCacheDeMedidas();

  // Sem `capitulo` o texto não tem onde se pendurar, mas o paginador monta um
  // capítulo implícito — é o que permite um documento começar direto no texto.
  const semCapitulo = paginar({
    blocks: [bloco('t1', 'paragrafo', { texto: 'Só texto. '.repeat(60) })],
    literal: false, nocite: false,
  }, blocks);
  assert.ok(semCapitulo.paginas.length >= 1, 'documento sem capítulo não pode ficar sem páginas');
  assert.ok(semCapitulo.paginas.flatMap(idsDaPagina).includes('t1'));

  // Vazio de verdade: nenhum capítulo é montado, então nenhuma página nasce.
  const vazio = paginar({ blocks: [], literal: false, nocite: false }, blocks);
  assert.equal(vazio.paginas.length, 0);
  assert.deepEqual(vazio.avisos, []);
});

for (const [formato, composicao] of [['a4', 'duas-colunas'], ['14x21', 'uma-coluna']]) {
  test(`Livro Editorial ${formato} conta a capa e usa o fólio impresso no sumário e conserva a largura da figura`, () => {
    instalarDomFalso(MEDIDAS_DO_LIVRO);
    limparCacheDeMedidas();
    const { paginas } = paginar({
      estilo: { id: 'rose-editorial-' + formato, versao: 1 },
      blocks: [
        bloco('capa', 'capa', { titulo: 'Livro', imagem: 'imagens/capa.jpg' }),
        bloco('indice', 'capitulo', { titulo: 'Índice' }),
        bloco('entrada', 'paragrafo', { texto: 'Abertura', destinoSumario: 'inicio' }),
        bloco('inicio', 'capitulo', { titulo: 'Abertura' }),
        bloco('foto', 'figura', { imagem: 'imagens/foto.jpg', figuraLargura: '45%', legenda: 'Vista' }),
      ],
    }, blocks, { composicao });
    assert.match(paginas[0].paginaEspecial.html, /imagens\/capa.jpg/u);
    const htmlDe = (pagina) => pagina.texto.itens.map(({ f }) => f.html).join('');
    assert.match(htmlDe(paginas[1]), /data-pagina-sumario="3"/u);
    assert.equal(paginas[2].folioSimples, '3');
    assert.match(htmlDe(paginas[2]), /max-width:45.0000%/u);
    assert.deepEqual(paginas[2].cabecalhoLivro, { livro: 'Livro', secao: 'Abertura', continuacao: false });
  });
}
