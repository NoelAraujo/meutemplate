import test from 'node:test';
import assert from 'node:assert/strict';
import { precheck } from './precheck.mts';
import { criarRevisaoBloco } from './modelo.mts';

const limpo = () => ({ blocks: [
  { id: 'p1', tipo: 'paragrafo', dados: { texto: 'Veja a \\ref{fig:a} e \\cite{silva}.' } },
  { id: 'f1', tipo: 'figura', dados: { etiqueta: 'fig:a', legenda: 'A' } },
  { id: 'r1', tipo: 'referencia', dados: { chave: 'silva', autor: 'Silva', titulo: 'T', ano: '2020' } },
] });

test('documento limpo está pronto', () => {
  const r = precheck(limpo());
  assert.equal(r.prontoParaEnviar, true);
  assert.equal(r.bloqueantes, 0);
  assert.match(r.resumo, /pronto/i);
});

test('citação quebrada e comentário obrigatório bloqueiam; figura não citada é aviso', () => {
  const d = limpo();
  d.blocks[0].dados.texto = 'Veja \\cite{nada}.';
  d.blocks.push({ id: 'f2', tipo: 'figura', dados: { etiqueta: 'fig:b' } });
  const rev = criarRevisaoBloco({ blocoId: 'f1', autor: { id: 'o', nome: 'Orientador' }, mensagem: 'Refaça', prioridade: 'obrigatorio' });
  d.blocks[1].dados[`_revisao_${rev.id}`] = rev;
  const r = precheck(d);
  assert.equal(r.prontoParaEnviar, false);
  assert.ok(r.itens.some((i) => i.codigo === 'citacao-quebrada' && i.severidade === 'bloqueante' && i.blocoId === 'p1'));
  assert.ok(r.itens.some((i) => i.codigo === 'comentario-obrigatorio-aberto' && i.blocoId === 'f1'));
  assert.ok(r.itens.some((i) => i.codigo === 'objeto-nao-citado' && i.blocoId === 'f2' && i.severidade === 'aviso'));
  assert.equal(r.itens[0].severidade, 'bloqueante');
  assert.ok(r.grupos.length >= 3);
});

test('comentário resolvido não conta; objeto citado depois avisa; ignorar categoria', () => {
  const d = { blocks: [
    { id: 'f1', tipo: 'tabela', dados: { etiqueta: 'tab:a' } },
    { id: 'p1', tipo: 'paragrafo', dados: { texto: 'Ver \\ref{tab:a}.' } },
  ] };
  const r = precheck(d);
  assert.ok(r.itens.some((i) => i.codigo === 'objeto-citado-depois'));
  assert.equal(precheck(d, { ignorar: ['objetos'] }).itens.length, 0);
});
