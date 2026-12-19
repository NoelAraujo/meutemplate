// Testes de caracterização das regras puras extraídas de capitulos.ts.
import test from 'node:test';
import assert from 'node:assert/strict';

const { instalarDomFalso } = await import('../test-dom.mts');
instalarDomFalso();

const {
  PERFIS_ACADEMICOS, blocoTemConteudo, documentoTemConteudo, ehBlocoPretextual,
  frenteVersoAtivo, linhaDaReferencia, perfilDeCapitulos,
} = await import('./regras-capitulos.mts');
const { entradaABNT } = await import('../bibliografia.ts');
const { entradaVancouver } = await import('../bibliografia-vancouver.mts');

const bloco = (id, tipo, dados = {}) => ({ id, tipo, dados });

test('blocoTemConteudo ignora vazios, metadados e pré-textuais', () => {
  assert.equal(blocoTemConteudo(null), false);
  assert.equal(blocoTemConteudo(undefined), false);
  assert.equal(blocoTemConteudo({ id: 'p', tipo: 'paragrafo' }), false);
  assert.equal(blocoTemConteudo(bloco('p', 'paragrafo', {})), false);
  assert.equal(blocoTemConteudo(bloco('p', 'paragrafo', { texto: '' })), false);
  assert.equal(blocoTemConteudo(bloco('p', 'paragrafo', { itens: [] })), false);
  assert.equal(blocoTemConteudo(bloco('p', 'paragrafo', { figura: {} })), false);
  assert.equal(blocoTemConteudo(bloco('p', 'paragrafo', {
    _posTextual: { campo: 'conteudoAnexo' },
    _revisao_r: { original: '', novo: 'proposta' },
  })), false, 'marcadores _posTextual e revisões não são conteúdo');
  assert.equal(blocoTemConteudo(bloco('p', 'paragrafo', { texto: 'oi' })), true);
  assert.equal(blocoTemConteudo(bloco('p', 'paragrafo', { data: new Date(0) })), true);
  assert.equal(blocoTemConteudo(bloco('p', 'paragrafo', { texto: 0 })), true);
  for (const tipo of ['pretextuais-fapesp', 'pretextuais-ita', 'pretextuais-unip', 'pretextuais-unifesp', 'pretextuais-usp-ifsc']) {
    assert.equal(blocoTemConteudo(bloco('pre', tipo, { titulo: 'x' })), false, tipo);
    assert.equal(ehBlocoPretextual({ tipo }), true, tipo);
  }
  assert.equal(ehBlocoPretextual({ tipo: 'paragrafo' }), false);
  assert.equal(ehBlocoPretextual(null), false);
});

test('documentoTemConteudo só olha blocos de conteúdo', () => {
  assert.equal(documentoTemConteudo({ blocks: [] }), false);
  assert.equal(documentoTemConteudo({ blocks: [bloco('pre', 'pretextuais-ita', { titulo: 'x' })] }), false);
  assert.equal(documentoTemConteudo({ blocks: [bloco('p', 'paragrafo', { texto: 'oi' })] }), true);
  assert.equal(documentoTemConteudo({ blocks: [bloco('p', 'paragrafo', { texto: '' })] }), false);
  assert.equal(documentoTemConteudo(undefined), false);
});

test('linhaDaReferencia cobre os quatro estilos', () => {
  const referencia = {
    id: 'r1', chave: 'silva2020', autor: 'Silva, Ana', titulo: 'Obra consultada',
    ano: '2020', detalhes: 'São Paulo: Editora Exemplo',
  };
  const abnt = entradaABNT(referencia);
  assert.equal(linhaDaReferencia(referencia, 1, undefined), abnt);
  assert.equal(linhaDaReferencia(referencia, 1, 'autor-data'), abnt);
  assert.equal(linhaDaReferencia(referencia, 2, 'numerico'), `2. ${entradaVancouver(referencia)}`);
  assert.equal(linhaDaReferencia(referencia, 3, 'numerico-colchetes'), `[3] ${abnt}`);
  assert.equal(linhaDaReferencia(referencia, 4, 'numerico-abnt'), `4 ${abnt}`);
  assert.match(linhaDaReferencia(referencia, 1, 'autor-data'), /^Silva, Ana\./);
  assert.match(linhaDaReferencia(referencia, 1, 'numerico'), /^1\. Silva A\./);
});

test('frenteVersoAtivo lê o interruptor do bloco pré-textual', () => {
  const comPre = (dados, tipo = 'pretextuais-ita') => ({
    blocks: [bloco('pre', tipo, dados), bloco('p', 'paragrafo', { texto: 'x' })],
  });
  assert.equal(frenteVersoAtivo(comPre({ frenteVerso: true })), true);
  assert.equal(frenteVersoAtivo(comPre({ frenteVerso: true }, 'pretextuais-unip')), true);
  assert.equal(frenteVersoAtivo(comPre({ frenteVerso: false })), false);
  assert.equal(frenteVersoAtivo(comPre({})), false);
  assert.equal(frenteVersoAtivo({ blocks: [bloco('p', 'paragrafo', { texto: 'x' })] }), false);
  assert.equal(frenteVersoAtivo(undefined), false);
});

test('perfilDeCapitulos deriva os interruptores do perfil e do conteúdo', () => {
  const unip = perfilDeCapitulos({
    estilo: { id: 'tcc-unip', versao: 1 },
    blocks: [
      bloco('pre', 'pretextuais-unip', { frenteVerso: false }),
      bloco('p', 'paragrafo', { texto: 'oi' }),
    ],
  });
  assert.deepEqual({
    tccUnip: unip.tccUnip, academico: unip.academico, posTextual: unip.posTextual,
    sufixo: unip.sufixoPosTextual, posTextuaisAtivas: unip.posTextuaisAtivas,
    temPre: unip.temBlocoPretextual, divisorias: unip.divisorias,
  }, {
    tccUnip: true, academico: true, posTextual: true, sufixo: 'unip',
    posTextuaisAtivas: true, temPre: true, divisorias: false,
  });

  const soPre = perfilDeCapitulos({
    estilo: { id: 'tcc-unip', versao: 1 },
    blocks: [bloco('pre', 'pretextuais-unip', {})],
  });
  assert.equal(soPre.posTextuaisAtivas, false, 'só o template não abre as pós-textuais');
  assert.equal(soPre.temBlocoPretextual, true);

  const artbook = perfilDeCapitulos({
    estilo: { id: 'artbook', versao: 1 },
    blocks: [bloco('p', 'paragrafo', { texto: 'oi' })],
  });
  assert.equal(artbook.academico, false);
  assert.equal(artbook.posTextual, false);
  assert.equal(artbook.sufixoPosTextual, 'usp');
  assert.equal(artbook.posTextuaisAtivas, true, 'no Artbook basta o conteúdo');
  assert.equal(PERFIS_ACADEMICOS.includes('artbook'), false);

  const unifesp = perfilDeCapitulos({
    estilo: { id: 'tese-unifesp', versao: 1 },
    blocks: [
      bloco('pre', 'pretextuais-unifesp', { temDivisorias: true }),
      bloco('p', 'paragrafo', { texto: 'oi' }),
    ],
  });
  assert.equal(unifesp.unifesp, true);
  assert.equal(unifesp.sufixoPosTextual, 'unifesp');
  assert.equal(unifesp.divisorias, true);

  const usp = perfilDeCapitulos({
    estilo: { id: 'usp-ifsc-en', versao: 1 },
    blocks: [
      bloco('pre', 'pretextuais-usp-ifsc', {}),
      bloco('p', 'paragrafo', { texto: 'oi' }),
    ],
  });
  assert.equal(usp.usp, true);
  assert.equal(usp.academico, true);
  assert.equal(usp.sufixoPosTextual, 'usp');
});
