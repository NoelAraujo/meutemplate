// Testes de caracterização dos renderizadores extraídos: folhas ITA, folhas
// pós-textuais compartilhadas/UNIFESP e a página de Referências.
import test from 'node:test';
import assert from 'node:assert/strict';

const { instalarDomFalso } = await import('../test-dom.mts');
instalarDomFalso();

const { marcaCorrenteIta, montarFolhaTextoIta } = await import('./folhas-ita.ts');
const { montarFolhaPosTextual, montarFolhaPosTextualUnifesp } = await import('./folhas-pos-textuais.ts');
const { montarPaginaDeReferencias } = await import('./referencias-capitulos.mts');

const contexto = (extra = {}) => ({
  literal: false,
  contadorNotas: { prox: 1 },
  citacoes: new Map(),
  numerosCitacao: new Map(),
  estiloCitacao: 'autor-data',
  rotulos: new Map(),
  ...extra,
});

const fatia = (id, html = `<p id="${id}">texto</p>`) => ({ id, html, notas: [], fatiar: null });

const deps = (extra = {}) => ({
  ...contexto(),
  ctx: { numeros: new Map() },
  registry: {
    paragrafo: { fatias: () => [fatia('dentro')] },
  },
  blocosPosTextuais: new Map(),
  ...extra,
});

test('marcaCorrenteIta tira marcação e monta o \\leftmark', () => {
  assert.equal(marcaCorrenteIta('1', 'Título *itálico* **forte**'), 'CAPÍTULO 1. TÍTULO ITÁLICO FORTE');
  assert.equal(marcaCorrenteIta('', 'Apêndice'), 'APÊNDICE');
  assert.equal(marcaCorrenteIta('', '   '), undefined);
});

test('montarFolhaTextoIta usa o placeholder no texto vazio', () => {
  const cap = montarFolhaTextoIta({
    id: '__glossario', titulo: 'Glossário', singular: 'Glossário',
    tituloCampo: 'tituloGlossario', textoTitulo: '& Glossário', campo: 'glossario',
    texto: '', blocoId: 'pre',
  }, contexto());
  assert.equal(cap.cabecalho.id, '__glossario');
  assert.match(cap.cabecalho.html, /capitulo-pos-textual/);
  assert.match(cap.cabecalho.html, /data-id="pre" data-campo="tituloGlossario" data-pretextual-direct="true"/);
  assert.match(cap.cabecalho.html, /&amp; Glossário/);
  assert.equal(cap.texto.length, 1);
  assert.equal(cap.texto[0].fatiar, null);
  assert.match(cap.texto[0].html, /data-placeholder="Escreva aqui o conteúdo de glossário\."/);
  assert.deepEqual(cap.nota, []);
});

test('montarFolhaTextoIta fatia o texto preenchido', () => {
  const cap = montarFolhaTextoIta({
    id: '__glossario', titulo: 'Glossário', singular: 'Glossário',
    tituloCampo: 'tituloGlossario', textoTitulo: 'Glossário', campo: 'glossario',
    texto: 'Um verbete.', blocoId: 'pre',
  }, contexto());
  assert.equal(cap.texto.length, 1);
  assert.notEqual(cap.texto[0].fatiar, null);
  assert.match(cap.texto[0].html, /Um verbete\./);
});

test('montarFolhaPosTextual monta o apêndice compartilhado', () => {
  const pagina = {
    id: '__apendice-unip', grupo: '__apendice-unip', letra: 'A', tipoElemento: 'apendice',
    titulo: 'APÊNDICE A – Meu apêndice', tituloCampo: 'tituloApendice',
    campo: 'conteudoApendice', textoTitulo: 'Meu apêndice', texto: '',
    blocoId: 'pre', tituloDireto: true,
  };
  const semBlocos = montarFolhaPosTextual(
    { pagina, blocoPretextual: { id: 'pre' }, classeTitulo: 'unip-titulo-sem-numero' },
    deps(),
  );
  assert.equal(semBlocos.capituloId, '__apendice-unip');
  assert.match(semBlocos.cabecalho.html, /capitulo-pos-textual unip-titulo-sem-numero/);
  assert.match(semBlocos.cabecalho.html, /data-pos-textual-bloco="pre"/);
  assert.match(semBlocos.cabecalho.html, /data-pos-textual-letra="A"/);
  assert.match(semBlocos.cabecalho.html, /data-pos-textual-tipo="apendice"/);
  assert.match(semBlocos.cabecalho.html, /data-pretextual-direct="true"/);
  assert.match(semBlocos.cabecalho.html, /APÊNDICE A/);
  assert.equal(semBlocos.texto.length, 1, 'sem blocos dentro, o convite para escrever entra');
  assert.match(semBlocos.texto[0].html, /data-placeholder="Escreva o conteúdo deste elemento\."/);

  const comBloco = montarFolhaPosTextual(
    { pagina: { ...pagina, tituloDireto: false }, blocoPretextual: { id: 'pre' }, classeTitulo: '' },
    deps({
      blocosPosTextuais: new Map([['__apendice-unip', [{ id: 'b1', tipo: 'paragrafo', dados: {} }]]]),
    }),
  );
  assert.equal(comBloco.texto.length, 1, 'com blocos dentro não há convite em branco');
  assert.equal(comBloco.texto[0].id, 'dentro');
  assert.doesNotMatch(comBloco.cabecalho.html, /data-pretextual-direct/,
    'o extra (título direto falso) não carrega o atributo do primeiro elemento');

  const anexo = montarFolhaPosTextual(
    { pagina: { ...pagina, titulo: 'ANEXO A – Outro', tipoElemento: 'anexo' }, blocoPretextual: { id: 'pre' }, classeTitulo: '' },
    deps(),
  );
  assert.match(anexo.cabecalho.html, /data-placeholder="Título do anexo"/);
});

test('montarFolhaPosTextualUnifesp usa número e mantém o convite com blocos', () => {
  const pagina = {
    id: '__apendice-unifesp', grupo: '__apendice-unifesp', numero: '1', tipoElemento: 'apendice',
    titulo: 'Apêndice 1 – Meu apêndice', tituloCampo: 'tituloApendice',
    campo: 'conteudoApendice', textoTitulo: 'Meu apêndice', texto: '',
    blocoId: 'pre', tituloDireto: true,
  };
  const cap = montarFolhaPosTextualUnifesp(
    { pagina, blocoPretextual: { id: 'pre' } },
    deps({
      blocosPosTextuais: new Map([['__apendice-unifesp', [{ id: 'b1', tipo: 'paragrafo', dados: {} }]]]),
    }),
  );
  assert.equal(cap.capituloId, '__apendice-unifesp');
  assert.equal(cap.cabecalho.tituloSecao, 'Apêndice 1');
  assert.match(cap.cabecalho.html, /unifesp-titulo-sem-numero/);
  assert.match(cap.cabecalho.html, /data-pos-textual-letra="1"/);
  assert.equal(cap.texto.length, 2, 'na UNIFESP o convite fica ANTES dos blocos');
  assert.equal(cap.texto[0].fatiar, null);
  assert.equal(cap.texto[1].id, 'dentro');
});

test('montarPaginaDeReferencias lista as entradas no estilo pedido', () => {
  const refsCitadas = [{
    id: 'r1', chave: 'silva2020', autor: 'Silva, Ana', titulo: 'Obra consultada',
    ano: '2020', detalhes: 'São Paulo: Editora Exemplo',
  }];
  const autorData = montarPaginaDeReferencias({
    ...contexto(), refsCitadas, ita: false,
  });
  assert.equal(autorData.cabecalho.id, '__referencias');
  assert.equal(autorData.cabecalho.marcaCorrente, undefined);
  assert.equal(autorData.texto.length, 1);
  assert.match(autorData.texto[0].html, /Silva, Ana/);

  const vancouver = montarPaginaDeReferencias({
    ...contexto({ estiloCitacao: 'numerico', numerosCitacao: new Map([['silva2020', 5]]) }),
    refsCitadas, ita: true,
  });
  assert.equal(vancouver.cabecalho.marcaCorrente, 'REFERÊNCIAS');
  assert.match(vancouver.texto[0].html, /5\. Silva A\./);
  assert.match(vancouver.texto[0].html, /contenteditable="true"/);
  assert.match(vancouver.texto[0].html, /data-campo="textoManual"/);

  const editada = montarPaginaDeReferencias({
    ...contexto(),
    refsCitadas: [{ ...refsCitadas[0], textoManual: 'SILVA, Ana. Texto ajustado na folha. 2020.' }],
    ita: false,
  });
  assert.match(editada.texto[0].html, /Texto ajustado na folha/);
});
