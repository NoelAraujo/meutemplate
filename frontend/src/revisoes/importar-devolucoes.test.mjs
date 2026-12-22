import test from 'node:test';
import assert from 'node:assert/strict';
import { criarRevisao, criarRevisaoBloco, listarRevisoes } from './modelo.mts';
import { mesclarDevolucoes } from './importar-devolucoes.mts';

const TEXTO = 'A introdução apresenta o problema de pesquisa. A metodologia usa entrevistas semiestruturadas com professores. Os resultados mostram melhora.';
const base = () => ({ titulo: 'tcc', blocks: [
  { id: 'b1', tipo: 'paragrafo', dados: { texto: TEXTO } },
  { id: 'b2', tipo: 'paragrafo', dados: { texto: 'Conclusão curta.' } },
  { id: 'fig', tipo: 'figura', dados: {} },
] });
const prof = (id, nome) => ({ id, nome });
function devolucao(autor, textoDoc, trecho, mensagem, extra = {}) {
  const i = textoDoc.indexOf(trecho);
  const r = { ...criarRevisao({ blocoId: 'b1', campo: 'texto', texto: textoDoc, inicio: i, fim: i + trecho.length, tipo: 'comentario', autor, mensagem }), ...extra };
  return { nome: autor.nome, blocks: [{ id: 'b1', tipo: 'paragrafo', dados: { texto: textoDoc, ['_revisao_' + r.id]: r } }] };
}

test('3 revisores: importa todos, mantém autor/prioridade e cores distintas', () => {
  const ds = [
    devolucao(prof('a', 'Ana'), TEXTO, 'problema de pesquisa', 'Delimite', { prioridade: 'obrigatorio' }),
    devolucao(prof('b', 'Bia'), TEXTO, 'entrevistas semiestruturadas', 'Roteiro?'),
    devolucao(prof('c', 'Caio'), TEXTO, 'melhora', 'Quantifique'),
  ];
  const { docMesclado, relatorio } = mesclarDevolucoes(base(), ds);
  const revs = listarRevisoes(docMesclado.blocks);
  assert.equal(revs.length, 3); assert.equal(relatorio.importadas.length, 3); assert.equal(relatorio.orfas.length, 0);
  assert.equal(revs.find((r) => r.autor.id === 'a').prioridade, 'obrigatorio');
  for (const r of revs) assert.equal(TEXTO.slice(r.inicio, r.fim), r.original);
  assert.equal(new Set(Object.values(relatorio.cores)).size, 3);
  assert.equal(relatorio.porAutor.length, 3);
});

test('trecho movido para outro bloco e texto levemente editado são reancorados', () => {
  const d = devolucao(prof('a', 'Ana'), TEXTO, 'metodologia usa entrevistas', 'Justifique');
  const b = base();
  b.blocks[0].dados.texto = 'Resumo novo. ' + TEXTO.replace('metodologia usa entrevistas', 'metodologia usa entrevistas');
  b.blocks[1].dados.texto = 'Texto movido: metodologia usa entrevistas aqui.'; // só uma ocorrência extra
  const { docMesclado, relatorio } = mesclarDevolucoes(base(), [d]);
  assert.equal(relatorio.importadas.length, 1);
  // movido: remove do b1 e deixa só no b2
  const c = base(); c.blocks[0].dados.texto = 'Outro começo.'; c.blocks[1].dados.texto = 'Antes. metodologia usa entrevistas depois.';
  const r2 = mesclarDevolucoes(c, [d]);
  assert.equal(r2.relatorio.importadas.length, 1);
  const rev = listarRevisoes(r2.docMesclado.blocks)[0];
  assert.equal(rev.blocoId, 'b2'); assert.equal(c.blocks[1].dados.texto.slice(rev.inicio, rev.fim), 'metodologia usa entrevistas');
  // pequena edição no trecho: acha pelo contexto
  const e = base(); e.blocks[0].dados.texto = TEXTO.replace('usa entrevistas semiestruturadas com', 'usa entrevistas abertas com');
  const dd = devolucao(prof('b', 'Bia'), TEXTO, 'entrevistas semiestruturadas', 'Roteiro?');
  const r3 = mesclarDevolucoes(e, [dd]);
  assert.equal(r3.relatorio.importadas.length, 1); assert.equal(r3.relatorio.importadas[0].aproximada, true);
  assert.equal(docMesclado.blocks.length, 3);
});

test('comentário sem âncora vira órfão no relatório e não entra no documento', () => {
  const d = devolucao(prof('a', 'Ana'), TEXTO, 'problema de pesquisa', 'Delimite');
  const b = base(); b.blocks[0].dados.texto = 'Texto totalmente reescrito sem nada parecido.';
  const { docMesclado, relatorio } = mesclarDevolucoes(b, [d]);
  assert.equal(relatorio.orfas.length, 1); assert.equal(relatorio.orfas[0].motivo, 'trecho-nao-encontrado');
  assert.equal(listarRevisoes(docMesclado.blocks).length, 0);
  const sem = { nome: 'x', blocks: [{ id: 'zz', dados: { _revisao_q: criarRevisaoBloco({ blocoId: 'zz', autor: prof('a', 'Ana'), mensagem: 'fig' }) } }] };
  assert.equal(mesclarDevolucoes(base(), [sem]).relatorio.orfas[0].motivo, 'bloco-ausente');
  const ok = { nome: 'x', blocks: [{ id: 'fig', dados: { _revisao_q: criarRevisaoBloco({ blocoId: 'fig', autor: prof('a', 'Ana'), mensagem: 'fig' }) } }] };
  assert.equal(mesclarDevolucoes(base(), [ok]).relatorio.importadas.length, 1);
});

test('reimportação não duplica; entrada não é mutada', () => {
  const d = devolucao(prof('a', 'Ana'), TEXTO, 'problema de pesquisa', 'Delimite');
  const b = base(), antes = JSON.stringify(b);
  const um = mesclarDevolucoes(b, [d]);
  assert.equal(JSON.stringify(b), antes);
  const dois = mesclarDevolucoes(um.docMesclado, [d]);
  assert.equal(dois.relatorio.duplicadas.length, 1); assert.equal(dois.relatorio.importadas.length, 0);
  assert.equal(listarRevisoes(dois.docMesclado.blocks).length, 1);
  // mesmo conteúdo com id novo (reexportado) também é duplicata
  const [id] = Object.keys(d.blocks[0].dados).filter((k) => k.startsWith('_revisao_'));
  const clone = JSON.parse(JSON.stringify(d)); clone.blocks[0].dados['_revisao_novo'] = { ...clone.blocks[0].dados[id], id: 'novo' }; delete clone.blocks[0].dados[id];
  assert.equal(mesclarDevolucoes(um.docMesclado, [clone]).relatorio.duplicadas.length, 1);
  assert.equal(mesclarDevolucoes(b, [d, d]).relatorio.duplicadas.length, 1);
});
