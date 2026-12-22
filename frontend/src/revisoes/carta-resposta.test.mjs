import test from 'node:test';
import assert from 'node:assert/strict';
import { gerarCartaResposta, toMarkdown, toLatexTabela, toDadosBlocoTabela, escaparLatex } from './carta-resposta.mts';
import { criarRevisao, criarRevisaoBloco } from './modelo.mts';
const ana = { id: 'ana', nome: 'Ana' }, bia = { id: 'bia', nome: 'Bia' }, aluno = { id: 'al', nome: 'Aluno' };
const rev = (b, a, texto, i, f, extra = {}) => ({ ...criarRevisao({ blocoId: b, campo: 'texto', texto, inicio: i, fim: f, tipo: 'comentario', autor: a, mensagem: 'Citar fonte & 50%' }), ...extra });
function doc() {
  const r1 = rev('p1', ana, 'Texto base', 0, 5, { prioridade: 'obrigatorio', criadaEm: '2026-01-01' });
  const r2 = { ...criarRevisaoBloco({ blocoId: 't1', autor: bia, mensagem: 'Falta unidade' }), criadaEm: '2026-01-02' };
  const r3 = rev('p1', bia, 'Texto base', 6, 10, { criadaEm: '2026-01-03' });
  const resp = { id: 'x', revisaoId: r3.id, autor: aluno, mensagem: 'Mantido: _já_ citado', criadaEm: '2026-02-01' };
  return { blocks: [
    { id: 'c1', tipo: 'capitulo', dados: { numero: '1', titulo: 'Introdução' } },
    { id: 'p1', tipo: 'paragrafo', dados: { texto: 'Texto base', ['_revisao_' + r1.id]: r1, ['_revisao_' + r3.id]: r3, ['_revisaoResposta_x']: resp, ['_revisaoRecusada_' + r3.id]: { id: r3.id } } },
    { id: 't1', tipo: 'tabela', dados: { legenda: 'Dados', ['_revisao_' + r2.id]: r2, ['_revisaoAceita_' + r2.id]: { id: r2.id } } },
  ] };
}
test('situações, local e bloco inteiro', () => {
  const c = gerarCartaResposta(doc());
  const por = Object.fromEntries(c.linhas.map(l => [l.revisor + l.alvo, l]));
  assert.equal(por['Anatrecho'].situacao, 'pendente');
  assert.equal(por['Biabloco'].situacao, 'aceito');
  assert.match(por['Biabloco'].local, /^1 Introdução › Tabela/);
  assert.equal(c.linhas.find(l => l.revisor === 'Bia' && l.alvo === 'trecho').situacao, 'justificado');
  assert.equal(c.pendentes, 1);
});
test('agrupamentos', () => {
  assert.deepEqual(gerarCartaResposta(doc(), { agruparPor: 'revisor' }).grupos.map(g => g.titulo), ['Ana', 'Bia']);
  assert.equal(gerarCartaResposta(doc(), { agruparPor: 'prioridade' }).grupos[0].titulo, 'Obrigatórios');
  assert.equal(gerarCartaResposta(doc()).grupos.length, 1);
});
test('renderizadores', () => {
  const c = gerarCartaResposta(doc());
  assert.match(toMarkdown(c), /\*\*⚠ PENDENTE\*\*/);
  const tex = toLatexTabela(c);
  assert.match(tex, /Citar fonte \\& 50\\%/); assert.match(tex, /\\textbf\{/); assert.match(tex, /\\_já\\_/);
  assert.equal(escaparLatex('a_b$c'), 'a\\_b\\$c');
  const d = toDadosBlocoTabela(c);
  assert.equal(d.tabela.linhas.length, 4); assert.deepEqual(d.tabela.linhas[0].length, 4);
});
test('documento sem revisões', () => {
  const c = gerarCartaResposta({ blocks: [] });
  assert.equal(c.linhas.length, 0); assert.ok(toMarkdown(c));
});
