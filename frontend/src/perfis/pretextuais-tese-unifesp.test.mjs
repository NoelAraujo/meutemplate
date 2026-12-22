// Páginas pré-textuais da tese/dissertação da UNIFESP.
//
// Ordem da norma 4.1 e a numeração romana são conferidas aqui; a medida de tinta
// de cada folha é do `conferir-pretextuais-gerados.py`, que roda ESTE gerador e
// compara com o `.docx` oficial convertido.
import test from 'node:test';
import assert from 'node:assert/strict';
import { instalarDomFalso } from '../test-dom.mts';
instalarDomFalso();
const { gerarPaginasPretextuaisTeseUnifesp } = await import('./pretextuais-tese-unifesp.mts');

const gerar = (dados = {}, extras = {}) => gerarPaginasPretextuaisTeseUnifesp({
  id: 'b1',
  blocks: [
    { tipo: 'capitulo', id: 'c1', dados: { titulo: 'Introdução' } },
    { tipo: 'secao', id: 's1', dados: { titulo: 'Objetivo' } },
  ],
  numeros: new Map([['c1', '1'], ['s1', '1.1']]),
  dados,
  temReferencias: true,
  ...extras,
});
const pag = (dados, id) => gerar(dados).find((p) => p.id === id).paginaEspecial;

test('ordem obrigatória da norma 4.1', () => {
  const ids = gerar().map((p) => p.id);
  assert.deepEqual(ids, [
    'capa', 'folha-de-rosto', 'ficha-catalografica', 'folha-de-identificacao',
    'folha-de-aprovacao', 'declaracao-ia', 'resumo', 'abstract', 'sumario',
  ]);
});

test('a capa é a parte externa: não conta para a numeração', () => {
  assert.equal(pag({}, 'capa').contaFolha, false);
  // A ficha fica no VERSO da folha de rosto e conta (norma 2.6).
  assert.equal(pag({}, 'ficha-catalografica').contaFolha, true);
});

test('só a folha de identificação em diante imprime fólio', () => {
  const semFolio = ['capa', 'folha-de-rosto', 'ficha-catalografica'];
  for (const id of semFolio) assert.equal(pag({}, id).semFolio, true, `${id} com fólio`);
  for (const id of ['folha-de-identificacao', 'folha-de-aprovacao', 'resumo', 'sumario']) {
    assert.equal(pag({}, id).semFolio, false, `${id} sem fólio`);
  }
});

test('nenhum autor vai dentro de <p>: um <div> ali fecha o parágrafo', () => {
  // Regressão: o mesmo defeito que derrubou a folha de rosto do ITA ~10 mm.
  for (const id of ['capa', 'folha-de-rosto', 'folha-de-aprovacao']) {
    assert.equal(/<p class="[^"]*-autor"/.test(pag({ autores: ['Nome do Autor'] }, id).html), false, id);
    assert.match(pag({ autores: ['Nome do Autor'] }, id).html, /<div class="[^"]*-autor">/, id);
  }
});

test('a capa não leva o cabeçalho de instituição; a folha de identificação leva', () => {
  // O nome da universidade APARECE na capa dentro da natureza do trabalho — o
  // que a capa não tem é a linha de instituição/escola/programa do cabeçalho.
  assert.equal(/class="instituicao"/.test(pag({}, 'capa').html), false);
  assert.match(pag({}, 'capa').html, /Universidade Federal de São Paulo/);
  const ident = pag({}, 'folha-de-identificacao').html;
  assert.match(ident, /Universidade Federal de São Paulo/);
  assert.match(ident, /Chefe do Departamento:/);
  assert.match(ident, /Coordenador\(a\) do Curso de Pós-graduação:/);
});

test('a folha de rosto traz orientador e, quando houver, coorientador', () => {
  const sem = pag({ orientador: 'Prof. Dr. A' }, 'folha-de-rosto').html;
  assert.match(sem, /data-campo="orientador"/);
  assert.equal(/data-campo="coorientador"/.test(sem), false);
  const com = pag({ orientador: 'Prof. Dr. A', temCoorientador: true, coorientador: 'Profa. Dra. B' }, 'folha-de-rosto').html;
  assert.match(com, /data-campo="coorientador"/);
});

test('a declaração de uso de IA sai por padrão, com as duas declarações', () => {
  const declaracao = pag({}, 'declaracao-ia').html;
  assert.match(declaracao, /Inteligência Artificial Generativa/);
  assert.match(declaracao, /não utilizaram ferramentas de IAG/);
  assert.equal(gerar({ temDeclaracaoIA: false }).some((p) => p.id === 'declaracao-ia'), false);
});

test('o resumo é ESTRUTURADO: objetivo, métodos, resultados e conclusões', () => {
  const resumo = pag({}, 'resumo').html;
  // "Conclusões" no PLURAL: a norma 4.1.12 lista no singular, mas o exemplo dela
  // e os DOIS templates oficiais imprimem "Conclusões:" — e o inglês acompanha.
  for (const secao of ['Objetivo:', 'Métodos:', 'Resultados:', 'Conclusões:']) {
    assert.match(resumo, new RegExp(secao), secao);
  }
  assert.equal(/Conclusão:/.test(resumo), false, 'o singular da lista não é o que o modelo imprime');
  assert.equal(/<p class="par">[^<]*<b>Objetivo/.test(pag({ resumoObjetivo: 'X' }, 'resumo').html), true);
  const abstract = pag({}, 'abstract').html;
  for (const secao of ['Objective:', 'Methods:', 'Results:', 'Conclusions:']) {
    assert.match(abstract, new RegExp(secao), secao);
  }
});

test('listas de figuras e tabelas só aparecem a partir de cinco (norma 4.1.15)', () => {
  const comDuas = [
    { tipo: 'figura', id: 'f1', dados: { legenda: 'A', imagem: 'a.png' } },
    { tipo: 'figura', id: 'f2', dados: { legenda: 'B', imagem: 'b.png' } },
  ];
  const numeros = new Map([['f1', 'Figura 1'], ['f2', 'Figura 2']]);
  assert.equal(gerar({}, { blocks: comDuas, numeros }).some((p) => p.id === 'lista-de-figuras'), false);
  const comCinco = Array.from({ length: 5 }, (_, i) => ({ tipo: 'figura', id: `f${i}`, dados: { legenda: `F${i}`, imagem: `${i}.png` } }));
  const numerosCinco = new Map(comCinco.map((b, i) => [b.id, `Figura ${i + 1}`]));
  assert.equal(gerar({}, { blocks: comCinco, numeros: numerosCinco }).some((p) => p.id === 'lista-de-figuras'), true);
  // Marcado à mão, aparece mesmo com menos de cinco.
  assert.equal(gerar({ temListaFiguras: true }, { blocks: comDuas, numeros }).some((p) => p.id === 'lista-de-figuras'), true);
});

test('errata, dedicatória, agradecimentos e epígrafe nascem desligadas', () => {
  const ids = gerar().map((p) => p.id);
  for (const id of ['errata', 'dedicatoria', 'agradecimentos', 'epigrafe']) assert.equal(ids.includes(id), false, id);
  const ligadas = gerar({ temErrata: true, errata: 'Folha 12 — leia-se assim', temDedicatoria: true, temAgradecimentos: true, temEpigrafe: true }).map((p) => p.id);
  for (const id of ['errata', 'dedicatoria', 'agradecimentos', 'epigrafe']) assert.ok(ligadas.includes(id), id);
});

test('a errata entra logo depois da ficha, como a norma 4.1.5 pede', () => {
  const ids = gerar({ temErrata: true, errata: 'Folha 12 — leia-se assim' }).map((p) => p.id);
  assert.equal(ids[ids.indexOf('ficha-catalografica') + 1], 'errata');
});

test('sumário com o gancho que o paginador preenche, e sem pré-textuais', () => {
  const sumario = pag({}, 'sumario').html;
  // `indicativo` é o gancho que o CSS usa para o negrito, a caixa alta e o vão
  // de 2,11 mm da seção primária — e ele NÃO pode aparecer na entrada sem
  // número (REFERÊNCIAS), senão o vão extra entra em toda linha sem indicativo.
  assert.match(sumario, /class="nivel-1 indicativo"/);
  assert.match(sumario, /<span class="num">1<\/span>/);
  assert.match(sumario, /<b data-ref-page="c1"><\/b>/);
  assert.match(sumario, /REFERÊNCIAS/);
  assert.equal(/sem-numero[^"]*indicativo/.test(sumario), false,
    'entrada sem número não pode carregar o gancho do indicativo');
  for (const [, classes] of sumario.matchAll(/<li class="([^"]*)"/gu)) {
    if (classes.includes('sem-numero')) {
      assert.equal(classes.includes('indicativo'), false, `classe indevida: ${classes}`);
    }
  }
  assert.equal(/Resumo/.test(sumario), false); // NBR 6027:2012 §6.3
});

// Apêndice e anexo da UNIFESP (norma 4.3.1/4.3.2): a palavra + NÚMEROS
// consecutivos + travessão + título. A ABNT usa letras; aqui é "Apêndice 1".
test('o apêndice e o anexo saem numerados em arábico, como a norma da UNIFESP', async () => {
  const { gerarPaginasPosTextuaisUnifesp } = await import('./pretextuais-tese-unifesp.mts');
  const paginas = gerarPaginasPosTextuaisUnifesp({
    id: 'b1',
    dados: {
      temApendice: true, tituloApendice: 'Questionário inicial (maternidade)', conteudoApendice: 'Texto do apêndice.',
      temAnexo: true, tituloAnexo: 'Aprovação do Comitê de Ética', conteudoAnexo: '',
    },
    blocos: [
      { id: 'x2', tipo: 'paragrafo', dados: { texto: 'Segundo apêndice.', titulo: 'Entrevistas', _posTextual: { tipoElemento: 'apendice', letra: '2', campo: 'conteudoApendice' } } },
    ],
  });
  assert.deepEqual(paginas.map((p) => p.titulo), [
    'Apêndice 1 – Questionário inicial (maternidade)',
    'Anexo 1 – Aprovação do Comitê de Ética',
    'Apêndice 2 – Entrevistas',
  ]);
  assert.deepEqual(paginas.map((p) => p.numero), ['1', '1', '2']);
  assert.deepEqual(paginas.map((p) => p.tipoElemento), ['apendice', 'anexo', 'apendice']);
  // O primeiro de cada tipo sai do BLOCO pré-textual; o extra, do `_posTextual`.
  assert.equal(paginas[0].tituloDireto, true);
  assert.equal(paginas[2].tituloDireto, false);
  assert.equal(paginas[2].grupo, 'x2');
  // Sem título escrito, o placeholder do editor entra no lugar.
  assert.match(gerarPaginasPosTextuaisUnifesp({ id: 'b', dados: { temAnexo: true } })[0].titulo,
    /^Anexo 1 – Título do anexo$/);
  // Desligados, não geram página nenhuma.
  assert.deepEqual(gerarPaginasPosTextuaisUnifesp({ id: 'b', dados: {} }), []);
});

test('a lista de abreviaturas, siglas e símbolos é viva, só leitura e sem "(opcional)"', () => {
  const blocks = [{ id: 'p1', tipo: 'paragrafo', dados: { texto: 'A Agência Nacional de Águas (ANA) publicou.' } }];
  const paginas = gerarPaginasPretextuaisTeseUnifesp({ id: 'b', blocks, dados: { temAbreviaturas: true, temDedicatoria: true, temEpigrafe: true } });
  const lista = paginas.find((p) => p.id === 'lista-de-abreviaturas');
  assert.ok(lista);
  assert.doesNotMatch(lista.paginaEspecial.html, /contenteditable/);
  const todas = paginas.map((p) => p.paginaEspecial.html).join('');
  assert.doesNotMatch(todas, /opcional/i);
});

test('itálico em markdown vira <em> nos textos corridos (resumo, abstract, agradecimentos)', () => {
  const dados = { resumoObjetivo: 'Avaliar o *software* X', abstractMethods: 'Used *R*', agradecimentos: 'Ao *grupo*', temAgradecimentos: true };
  const html = (id) => gerar(dados).find((p) => p.id === id).paginaEspecial.html;
  assert.match(html('resumo'), /<em>software<\/em>/);
  assert.match(html('abstract'), /<em>R<\/em>/);
  assert.match(html('agradecimentos'), /<em>grupo<\/em>/);
});

test('sem navegador o resumo fica numa folha só, sem atributos de parte', () => {
  const ids = gerar({ resumoObjetivo: 'x'.repeat(5000) }).map((p) => p.id);
  assert.equal(ids.filter((i) => i.startsWith('resumo')).length, 1);
  assert.equal(/data-parte-pretextual/.test(gerar({}).find((p) => p.id === 'resumo').paginaEspecial.html), false);
});
