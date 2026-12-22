import test from 'node:test';
import assert from 'node:assert/strict';
import { auditarBibliografia, camposFaltando, sugerirChave, distanciaEdicao } from './auditoria.mts';

const ref = (id, chave, extra = {}) => ({ id, tipo: 'referencia', dados: { chave, autor: 'SILVA, Ana', titulo: 'T', ano: '2020', ...extra } });
const par = (id, texto, extra = {}) => ({ id, tipo: 'paragrafo', dados: { texto, ...extra } });

test('referência nunca citada', () => {
  const a = auditarBibliografia({ blocks: [par('p', 'Veja \\cite{silva20}.'), ref('r1', 'silva20'), ref('r2', 'souza21')] });
  const nc = a.filter((x) => x.tipo === 'referencia-nao-citada');
  assert.equal(nc.length, 1);
  assert.equal(nc[0].blocoId, 'r2');
  assert.equal(auditarBibliografia({ blocks: [ref('r2', 'x')], nocite: true }).some((x) => x.tipo === 'referencia-nao-citada'), false);
});

test('cite quebrado com posição, sugestão, opcional e lista de chaves', () => {
  const texto = 'Ver \\cite[p.~3]{silva20, siva21} e \\citeonline{silva20}.';
  const [q] = auditarBibliografia({ blocks: [par('p', texto), ref('r', 'silva20'), ref('r2', 'silva21')] })
    .filter((x) => x.tipo === 'citacao-quebrada');
  assert.equal(q.chave, 'siva21');
  assert.equal(texto.slice(q.inicio, q.fim), 'siva21');
  assert.equal(q.sugestao, 'silva21');
  assert.equal(q.campo, 'texto');
});

test('ref/eqref/autoref quebrados; etiqueta de bloco e \\label no texto valem; campos aninhados', () => {
  const doc = { blocks: [
    { id: 'f', tipo: 'figura', dados: { etiqueta: 'fig:modelo' } },
    par('p', 'A \\ref{fig:modelo}, \\eqref{eq:x}, \\autoref{fig:modelo2} e \\ref{eq:y}. \\label{eq:y}'),
    { id: 't', tipo: 'tabela', dados: { celulas: [['\\ref{fig:nada}']], _revisao_x: '\\ref{ignora}' } },
  ] };
  const q = auditarBibliografia(doc).filter((x) => x.tipo === 'referencia-cruzada-quebrada');
  assert.deepEqual(q.map((x) => x.chave), ['eq:x', 'fig:modelo2', 'fig:nada']);
  assert.equal(q[1].sugestao, 'fig:modelo');
  assert.equal(q[2].caminho, '0.0');
});

test('campos obrigatórios: livro sem editora/local, ano, URL sem acesso', () => {
  assert.deepEqual(camposFaltando({ bibtex: '@book{k, author={A B}, title={T}, year={2020}}' }), ['editora', 'local']);
  assert.deepEqual(camposFaltando({ bibtex: '@book{k, author={A B}, title={T}, publisher={P}, address={X}}' }), ['ano']);
  assert.deepEqual(camposFaltando({ bibtex: '@misc{k, author={A}, title={T}, year={2020}, url={https://a.b}}' }), ['data de acesso']);
  assert.deepEqual(camposFaltando({ bibtex: '@misc{k, author={A}, title={T}, year={2020}, url={https://a.b}, urldate={2024-01-02}}' }), []);
  assert.deepEqual(camposFaltando({ autor: 'A', titulo: 'T', detalhes: 'Disponível em: https://a.b.' }), ['ano', 'data de acesso']);
  assert.deepEqual(camposFaltando({ autor: 'A', titulo: 'T', ano: '2020', detalhes: 'Disponível em: https://a.b. Acesso em: 1 jan. 2024.' }), []);
});

test('achado de campo aponta para o bloco da referência', () => {
  const a = auditarBibliografia({ blocks: [par('p', '\\cite{k}'), ref('r', 'k', { ano: '' })] });
  const f = a.find((x) => x.tipo === 'campo-faltando');
  assert.equal(f.blocoId, 'r');
  assert.equal(f.faltando, 'ano');
});

test('distância de edição e sugestão', () => {
  assert.equal(distanciaEdicao('Silva', 'silva'), 0);
  assert.equal(distanciaEdicao('abc', 'abd'), 1);
  assert.equal(sugerirChave('zzzzzz', ['silva20']), undefined);
});

test('aplicarChaveSugerida troca só a chave, mantendo opcional e vizinhas', async () => {
  const { aplicarChaveSugerida } = await import('./auditoria.mts');
  const doc = { blocks: [par('p', 'Ver \\cite[p.~3]{silva20, siva21}.'), ref('r', 'silva20'), ref('r2', 'silva21')] };
  const [q] = auditarBibliografia(doc).filter((x) => x.tipo === 'citacao-quebrada');
  assert.equal(aplicarChaveSugerida(doc, q, q.sugestao), 'Ver \\cite[p.~3]{silva20, silva21}.');
  assert.equal(aplicarChaveSugerida(doc, { ...q, inicio: 0, fim: 3 }, 'x'), null);
});
