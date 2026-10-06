// FRENTE E VERSO: um interruptor, a mesma regra nos quatro perfis.
//
// Ligado, cada elemento pré-textual e cada seção primária começa no ANVERSO e o
// paginador insere a folha em branco de paridade que faltar. É o que o manual da
// UNIP exige ("TODA SEÇÃO PRIMÁRIA DEVE SER INICIADA NO ANVERSO DA FOLHA, PÁGINA
// ÍMPAR" e "ELEMENTOS PRÉ-TEXTUAIS ... NO ANVERSO, COM EXCEÇÃO DA FICHA
// CATALOGRÁFICA") e o que a NBR 14724:2024 §5.2.2 admite.
//
// Desligado, cada um começa em página nova e nenhuma folha em branco é inserida.
// O PADRÃO vem da instituição: a UNIP nasce ligada; TG ITA, Tese ITA e UNIFESP
// nascem desligados, porque os modelos deles são só frente.
import test from 'node:test';
import assert from 'node:assert/strict';
import { instalarDomFalso, definirEscalaDeLinha } from './test-dom.mts';

instalarDomFalso({
  '--papel-w': '210mm', '--papel-h': '297mm', '--mancha-w': '160mm', '--mancha-h': '238mm',
  '--col-nota': '0mm', '--col-texto': '160mm', '--entrelinha': '20.7pt', '--nota-ent': '13.8pt',
});
definirEscalaDeLinha(1);
const { paginar, limparCacheDeMedidas } = await import('./paginar.ts');
const { blocks } = await import('./blocks/registry.ts');

const bloco = (id, tipo, dados) => ({ id, tipo, dados });
const pre = (tipo, dados = {}) => bloco('pre', tipo, { ...structuredClone(blocks[tipo].defaults), ...dados });
// Dois capítulos: é o que faz a paridade da SEGUNDA seção primária ser testada.
const conteudo = () => [
  bloco('c1', 'capitulo', { numero: '1', prefixo: '', titulo: 'Introdução' }),
  bloco('p1', 'paragrafo', { texto: 'Um parágrafo.' }),
  bloco('c2', 'capitulo', { numero: '2', prefixo: '', titulo: 'Métodos' }),
  bloco('p2', 'paragrafo', { texto: 'Outro parágrafo.' }),
];

function paginarDoc(perfil, tipoPre, dadosPre = {}) {
  limparCacheDeMedidas();
  return paginar({
    literal: false, nocite: false, estilo: { id: perfil, versao: 1 },
    blocks: [pre(tipoPre, dadosPre), ...conteudo()],
  }, blocks, { composicao: 'uma-coluna' });
}

/** As folhas em branco de paridade que o paginador inseriu. */
const brancas = (r) => r.paginas.filter((p) => p.paginaEmBrancoUnip === true).length;
/** O número da folha que ABRE a seção primária de id dado. */
const folhaDaSecao = (r, id) => Number(r.paginas.find((p) => p.capituloId === id)?.numero);

test('o padrão do catálogo vem da instituição', () => {
  assert.equal(blocks['pretextuais-unip'].defaults.frenteVerso, true,
    'o manual da UNIP exige o anverso');
  assert.equal(blocks['pretextuais-ita'].defaults.frenteVerso, false, 'o modelo do ITA é frente só');
  assert.equal(blocks['pretextuais-unifesp'].defaults.frenteVerso, false, 'o .docx é frente só');
});

test('UNIP ligado (o padrão dela): seção primária no anverso, com a branca no meio', () => {
  const r = paginarDoc('tcc-unip', 'pretextuais-unip');
  assert.ok(brancas(r) > 0, 'a UNIP insere as folhas em branco de paridade');
  assert.equal(folhaDaSecao(r, 'c1') % 2, 1, 'a 1.ª seção abre no anverso');
  assert.equal(folhaDaSecao(r, 'c2') % 2, 1, 'a 2.ª também, e é a branca que a empurra');
});

test('UNIP desligado: nenhuma folha em branco, e as seções seguem em página nova', () => {
  const r = paginarDoc('tcc-unip', 'pretextuais-unip', { frenteVerso: false });
  assert.equal(brancas(r), 0, 'sem frente e verso não há branca nenhuma');
  // A seção continua começando em página nova — o que muda é não forçar o anverso.
  assert.ok(folhaDaSecao(r, 'c2') > folhaDaSecao(r, 'c1'));
});

for (const [perfil, tipoPre] of [['tg-ita', 'pretextuais-ita'], ['tese-ita', 'pretextuais-ita'], ['tese-unifesp', 'pretextuais-unifesp']]) {
  test(`${perfil} desligado (o padrão dele): nenhuma folha em branco`, () => {
    assert.equal(brancas(paginarDoc(perfil, tipoPre)), 0);
  });

  test(`${perfil} ligado: passa a pôr a seção primária no anverso`, () => {
    const r = paginarDoc(perfil, tipoPre, { frenteVerso: true });
    assert.ok(brancas(r) > 0, 'agora as brancas aparecem');
    assert.equal(folhaDaSecao(r, 'c1') % 2, 1);
    assert.equal(folhaDaSecao(r, 'c2') % 2, 1);
  });
}

test('a ficha catalográfica da UNIP continua no VERSO da folha de rosto', () => {
  // A exceção é do manual ("COM EXCEÇÃO DA FICHA CATALOGRÁFICA"): o alvo dela é
  // o verso, e não o anverso como os outros pré-textuais.
  const r = paginarDoc('tcc-unip', 'pretextuais-unip');
  const ficha = r.paginas.find((p) => p.paginaEspecial?.id === 'ficha-catalografica');
  assert.ok(ficha, 'a ficha sai');
  assert.equal(Number(ficha.numero) % 2, 0, 'a ficha fica no verso');
});

test('a folha em branco de paridade NAO conta na numeracao', () => {
  // O manual da UNIP ("contar a partir da folha de rosto e nao contar o verso") e
  // o modelo da USP (o folio "29" da p.31 so fecha a conta sem as brancas) dizem
  // o mesmo: a folha inserida para por a secao no anverso nao entra na conta.
  const r = paginarDoc('tcc-unip', 'pretextuais-unip');
  const brancas = r.paginas.filter((p) => p.paginaEmBrancoUnip === true);
  assert.ok(brancas.length > 0, 'a UNIP insere brancas');
  for (const b of brancas) assert.equal(b.contaFolha, false, 'a branca nao conta');
  const cap = r.paginas.find((p) => p.capituloId === 'c1');
  // A MESMA regra do `numerarFolios`: a flag da FOLHA (a branca) e a da pagina
  // especial (a capa e a ficha da UNIP nao contam).
  const antes = r.paginas.slice(0, r.paginas.indexOf(cap)).filter((p) => p.contaFolha !== false
    && !(p.paginaEspecial && p.paginaEspecial.contaFolha === false)).length;
  assert.equal(Number(cap.numeroImpresso), antes + 1, 'o folio do corpo pula as brancas');
});
