// A escolha do sistema de citação (autor-data ou numérico [1]) existe SÓ nos
// templates autorais. Os institucionais seguem a norma da instituição: nem a
// tela oferece a opção, nem o arquivo consegue forçá-la.
import test from 'node:test';
import assert from 'node:assert/strict';
import { instalarDomFalso } from './test-dom.mts';
instalarDomFalso();

const { escolhaDeCitacao, estiloDeCitacao, perfilEscolheCitacao } = await import('./perfis/estilo-citacao.mts');
const { catalogoPadrao } = await import('./perfis/documento.mts');
const { montarCitacoes } = await import('./paginar/numeracao.ts');
const { linhaDaReferencia } = await import('./paginar/capitulos.ts');
const { html, analisar } = await import('./inline.ts');
const { gerarTeX } = await import('./exportar.ts');
const { pacoteDoPerfil } = await import('./perfis/exportacao-latex.mts');
const { serializar, paraNDJSON, parsear } = await import('./projeto.mts');

// Autoral com fontes livres: os livros editoriais têm composição fixa e ficam de fora.
const escolhe = (p) => p.grupo === 'Autoral' && p.fontesLivres;
const AUTORAIS = catalogoPadrao.filter(escolhe).map((p) => p.id);
const INSTITUCIONAIS = catalogoPadrao.filter((p) => !escolhe(p)).map((p) => p.id);

test('a lista de perfis com escolha é exatamente o grupo autoral do catálogo', () => {
  assert.ok(AUTORAIS.length >= 3 && INSTITUCIONAIS.length >= 8);
  assert.deepEqual(catalogoPadrao.filter((p) => perfilEscolheCitacao(p.id)).map((p) => p.id).sort(), [...AUTORAIS].sort());
});

test('autoral: o padrão é autor-data e a escolha numérica vira [1]', () => {
  for (const id of AUTORAIS) {
    assert.equal(estiloDeCitacao(id), 'autor-data', id);
    assert.equal(estiloDeCitacao(id, 'autor-data'), 'autor-data', id);
    assert.equal(estiloDeCitacao(id, 'numerico'), 'numerico-colchetes', id);
  }
});

test('institucional: a escolha gravada no arquivo é IGNORADA', () => {
  for (const id of INSTITUCIONAIS) {
    assert.equal(estiloDeCitacao(id, 'numerico'), estiloDeCitacao(id), id);
    assert.equal(perfilEscolheCitacao(id), false, id);
  }
  assert.equal(estiloDeCitacao('tese-ita', 'numerico'), 'autor-data');
  assert.equal(estiloDeCitacao('tcc-unip', 'numerico'), 'autor-data');
  assert.equal(estiloDeCitacao('tese-unifesp', 'autor-data'), 'numerico', 'a norma manda, mesmo com autor-data gravado');
});

test('a escolha mora em m.citacao; qualquer outro valor é autor-data', () => {
  assert.equal(escolhaDeCitacao({ citacao: 'numerico' }), 'numerico');
  for (const v of [undefined, null, [], {}, { citacao: 'x' }, { citacao: 'autor-data' }, 'numerico']) {
    assert.equal(escolhaDeCitacao(v), 'autor-data', JSON.stringify(v));
  }
});

const documento = (perfil, m) => ({
  estilo: { id: perfil, versao: 1 },
  metadadosAcademicos: m,
  blocks: [
    { tipo: 'capitulo', id: 'c1', dados: { titulo: 'Introdução' } },
    { tipo: 'paragrafo', id: 'p1', dados: { texto: 'Primeiro \\cite{chaveB}. Depois \\cite{chaveA}.' } },
    { tipo: 'referencia', id: 'r1', dados: { chave: 'chaveA', autor: 'Silva, Ana', titulo: 'Estudo A', ano: '2020', detalhes: 'São Paulo' } },
    { tipo: 'referencia', id: 'r2', dados: { chave: 'chaveB', autor: 'Souza, João', titulo: 'Estudo B', ano: '2019', detalhes: 'Rio de Janeiro' } },
  ],
});

const chamadas = (doc) => {
  const estilo = estiloDeCitacao(doc.estilo.id, escolhaDeCitacao(doc.metadadosAcademicos));
  const { citacoes, numerosCitacao, refsCitadas } = montarCitacoes(doc, estilo);
  const { pedacos } = analisar(doc.blocks[1].dados.texto, { prox: 1 }, { prox: 0 });
  return {
    texto: html(pedacos, { origem: null, literal: false, citacoes, numerosCitacao, estiloCitacao: estilo, rotulos: null }),
    lista: refsCitadas.map((r, i) => linhaDaReferencia(r, i + 1, estilo)),
  };
};

test('folha: autoral numérico mostra [1] [2] e lista numerada na ordem de citação', () => {
  const { texto, lista } = chamadas(documento('artbook', { citacao: 'numerico' }));
  assert.match(texto, />\[1\]<\/span>/);
  assert.match(texto, />\[2\]<\/span>/);
  assert.equal(/Silva|Souza/.test(texto), false);
  assert.match(lista[0], /^\[1\] Souza, João/);
  assert.match(lista[1], /^\[2\] Silva, Ana/);
});

test('folha: autoral sem escolha continua autor-data', () => {
  const { texto } = chamadas(documento('artbook', {}));
  assert.match(texto, /\(Souza, 2019\)/);
});

test('folha: institucional com m.citacao numérico gravado continua com a norma dele', () => {
  const ita = chamadas(documento('tg-ita', { citacao: 'numerico' }));
  assert.match(ita.texto, /\(Souza, 2019\)/, 'ITA segue autor-data');
  const unifesp = chamadas(documento('tese-unifesp', { citacao: 'numerico' }));
  assert.match(unifesp.texto, />\(1\)<\/span>/, 'UNIFESP segue o Vancouver, com parênteses');
});

test('.tex: o artbook numérico leva a opção citnum; o autor-data e o ITA não', () => {
  const tex = (perfil, m) => gerarTeX(documento(perfil, m), new Map(), pacoteDoPerfil(perfil));
  assert.match(tex('artbook', { citacao: 'numerico' }), /\\documentclass\[[^\]]*citnum[^\]]*\]\{artbook\}/);
  assert.doesNotMatch(tex('artbook', {}), /citnum/);
  assert.doesNotMatch(tex('tg-ita', { citacao: 'numerico' }), /citnum|mtoCitacaoNumerica/);
});

test('.tex: a página limpa numérica define a macro ANTES do adaptador; as demais não', () => {
  const tex = gerarTeX(documento('pagina-limpa', { citacao: 'numerico' }), new Map(), pacoteDoPerfil('pagina-limpa'));
  const macro = tex.indexOf('\\newcommand{\\mtoCitacaoNumerica}{}');
  const adaptador = tex.indexOf('\\usepackage{meutemplate-limpo}');
  assert.ok(macro > 0 && adaptador > macro, 'a macro precisa vir antes do \\usepackage do adaptador');
  const sem = gerarTeX(documento('pagina-limpa', {}), new Map(), pacoteDoPerfil('pagina-limpa'));
  assert.doesNotMatch(sem, /mtoCitacaoNumerica/);
  const usp = gerarTeX(documento('usp-ifsc', { citacao: 'numerico' }), new Map(), pacoteDoPerfil('usp-ifsc'));
  assert.doesNotMatch(usp, /mtoCitacaoNumerica/);
});

test('projeto: a escolha vai no cabeçalho do arquivo e volta na leitura', () => {
  const doc = { ...documento('artbook', { citacao: 'numerico' }), literal: false, nocite: false };
  const texto = paraNDJSON(serializar(doc));
  assert.match(texto.split('\n')[0], /"citacao":"numerico"/, 'a escolha está na linha 1 (m)');
  const lido = parsear(texto);
  assert.equal(lido.ok, true);
  assert.equal(escolhaDeCitacao(lido.projeto.metadadosAcademicos), 'numerico');
});

test('instruções da IA: a escolha de citação é descrita só nos templates autorais', async () => {
  const { montarRegrasDoTemplate } = await import('./ia/instrucoes.mts');
  const { montarPacote } = await import('./ia/pacote.mts');
  for (const id of AUTORAIS) {
    assert.match(montarRegrasDoTemplate(id), /m\.citacao/, `regras de ${id}`);
    const pacote = montarPacote({ doc: { blocks: [] }, idsDoTrecho: [], perfil: id });
    assert.match(pacote, /m\.citacao/, `pacote de ${id}`);
  }
  for (const id of INSTITUCIONAIS) {
    assert.doesNotMatch(montarRegrasDoTemplate(id), /m\.citacao/, `regras de ${id}`);
    const pacote = montarPacote({ doc: { blocks: [] }, idsDoTrecho: [], perfil: id });
    assert.doesNotMatch(pacote, /m\.citacao/, `pacote de ${id}`);
  }
});
