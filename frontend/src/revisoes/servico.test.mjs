import test from 'node:test';
import assert from 'node:assert/strict';
import { criarServicoRevisoes } from './servico.ts';
import { criarDoc, inserirBloco, lerBlocks, sincronizar, textoDe } from '../cola/doc.ts';
import { publicarCampo } from '../cola/dados.ts';
import * as st from '../state.ts';
import { paraNDJSON, parsear, serializar } from '../projeto.mts';
import { Y } from '../../vendor/cola/cola.mjs';

function par(doc) {
  const observadores = new Set();
  const historico = [];
  const estado = {
    doc: { blocks: lerBlocks(doc) },
    blocoPorId(id) { return this.doc.blocks.find(b => b.id === id); },
    checkpoint() { historico.push(structuredClone(this.doc.blocks)); },
    updateDados(id, campo, valor) {
      const bloco = this.blocoPorId(id);
      if (!bloco) return false;
      bloco.dados[campo] = valor;
      publicarCampo(doc, bloco, campo);
      for (const cb of observadores) cb({ bloco, campo });
      return true;
    },
    observarDados(cb) { observadores.add(cb); return () => observadores.delete(cb); },
  };
  const servico = criarServicoRevisoes({ estado, docCompartilhado: () => doc, autor: () => ({ id: String(doc.clientID), nome: 'Pessoa' }) });
  return { estado, servico, historico, hidratar() { estado.doc.blocks = lerBlocks(doc); servico.sincronizar(); } };
}

test('dois pares mantêm sugestões e respostas independentes, aceitam usando âncoras depois de edição concorrente', () => {
  const a = criarDoc(), b = criarDoc();
  inserirBloco(a, { id: 'b1', tipo: 'texto', dados: { texto: 'Um exemplo de texto.' } });
  sincronizar(a, b);
  const pa = par(a), pb = par(b);
  const r = pa.servico.criar({ blocoId: 'b1', campo: 'texto', inicio: 3, fim: 10, tipo: 'substituicao', novo: 'modelo' });
  assert.equal(textoDe(a, 'b1').toString(), 'Um exemplo de texto.');
  sincronizar(a, b); pb.hidratar();
  const outra = pb.servico.criar({ blocoId: 'b1', campo: 'texto', inicio: 14, fim: 19, tipo: 'comentario', mensagem: 'Conferir.' });
  pa.servico.responder(r.id, 'Primeira resposta');
  pb.servico.responder(r.id, 'Segunda resposta');
  textoDe(b, 'b1').insert(0, 'Veja: ');
  sincronizar(a, b); pa.hidratar(); pb.hidratar();
  assert.equal(pa.servico.listar().length, 2);
  assert.equal(pa.servico.listar().find(x => x.id === r.id).respostas.length, 2);
  assert.equal(pa.servico.listar().find(x => x.id === r.id).inicio, 9);
  const undo = new Y.UndoManager(a.getMap('blocos'), { trackedOrigins: new Set(['artbook-cola']), captureTimeout: 0 });
  assert.equal(pa.servico.decidir(r.id, 'aceitar'), true);
  assert.equal(textoDe(a, 'b1').toString(), 'Veja: Um modelo de texto.');
  sincronizar(a, b); pb.hidratar();
  assert.equal(pb.servico.listar().find(x => x.id === r.id).status, 'aceita');
  assert.equal(pb.servico.decidir(outra.id, 'resolver'), true);
  sincronizar(a, b); pa.hidratar();
  assert.equal(pa.servico.listar().find(x => x.id === outra.id).status, 'resolvida');
  undo.undo();
  assert.equal(textoDe(a, 'b1').toString(), 'Veja: Um exemplo de texto.');
  assert.equal(lerBlocks(a)[0].dados['_revisao_' + r.id].status, 'pendente');
  undo.redo();
  assert.equal(textoDe(a, 'b1').toString(), 'Veja: Um modelo de texto.');
  assert.equal(lerBlocks(a)[0].dados['_revisao_' + r.id].status, 'aceita');
  undo.destroy(); a.destroy(); b.destroy();
});

test('alteração do trecho original impede aceitar sugestão obsoleta', () => {
  const doc = criarDoc();
  inserirBloco(doc, { id: 'b1', tipo: 'texto', dados: { texto: 'O texto original.' } });
  const p = par(doc);
  const r = p.servico.criar({ blocoId: 'b1', campo: 'texto', inicio: 2, fim: 7, tipo: 'remocao' });
  textoDe(doc, 'b1').delete(2, 5);
  textoDe(doc, 'b1').insert(2, 'novo');
  p.hidratar();
  assert.equal(p.servico.decidir(r.id, 'aceitar'), false);
  assert.equal(textoDe(doc, 'b1').toString(), 'O novo original.');
  doc.destroy();
});

test('projeto NDJSON preserva revisões e respostas; desfazer restaura decisão e conteúdo juntos', () => {
  st.doc.blocks = [{ id: 'local', tipo: 'texto', dados: { texto: 'Bom texto.' } }];
  const servico = criarServicoRevisoes();
  const r = servico.criar({ blocoId: 'local', campo: 'texto', inicio: 0, fim: 3, tipo: 'substituicao', novo: 'Ótimo' });
  servico.responder(r.id, 'Concordo');
  const projeto = serializar(st.doc);
  const reaberto = parsear(paraNDJSON(projeto));
  assert.equal(reaberto.ok, true);
  assert.deepEqual(reaberto.projeto.blocks[0].dados, st.doc.blocks[0].dados);
  assert.equal(servico.decidir(r.id, 'aceitar'), true);
  assert.equal(st.doc.blocks[0].dados.texto, 'Ótimo texto.');
  st.undo();
  assert.equal(st.doc.blocks[0].dados.texto, 'Bom texto.');
  assert.equal(servico.listar()[0].status, 'pendente');
  st.redo();
  assert.equal(st.doc.blocks[0].dados.texto, 'Ótimo texto.');
  assert.equal(servico.listar()[0].status, 'aceita');
  servico.destruir();
});

for (const tipo of ['adicao', 'substituicao', 'remocao']) test(`mesmo update preparado impede duplicação em aceite simultâneo: ${tipo}`, () => {
  const a = criarDoc(), b = criarDoc();
  inserirBloco(a, { id: 'b1', tipo: 'texto', dados: { texto: 'ABC' } });
  const pa = par(a);
  const r = pa.servico.criar({ blocoId: 'b1', campo: 'texto', inicio: 1, fim: tipo === 'adicao' ? 1 : 2, tipo, novo: '!' });
  assert.ok(r.atualizacaoAceite.length);
  sincronizar(a, b);
  const pb = par(b);
  assert.equal(pa.servico.decidir(r.id, 'aceitar'), true);
  assert.equal(pb.servico.decidir(r.id, 'aceitar'), true);
  sincronizar(a, b); pa.hidratar(); pb.hidratar();
  const esperado = tipo === 'adicao' ? 'A!BC' : tipo === 'substituicao' ? 'A!C' : 'AC';
  assert.equal(textoDe(a, 'b1').toString(), esperado);
  assert.equal(textoDe(b, 'b1').toString(), esperado);
  assert.equal(pa.servico.listar()[0].status, 'aceita');
  assert.equal(pb.servico.listar()[0].status, 'aceita');
  a.destroy(); b.destroy();
});

test('aceite e recusa concorrentes convergem para aceita, sem texto aplicado em revisão recusada', () => {
  const a = criarDoc(), b = criarDoc();
  inserirBloco(a, { id: 'b1', tipo: 'texto', dados: { texto: 'ABC' } });
  const pa = par(a);
  const r = pa.servico.criar({ blocoId: 'b1', campo: 'texto', inicio: 1, fim: 2, tipo: 'substituicao', novo: '!' });
  sincronizar(a, b); const pb = par(b);
  assert.equal(pa.servico.decidir(r.id, 'aceitar'), true);
  assert.equal(pb.servico.decidir(r.id, 'recusar'), true);
  sincronizar(a, b); pa.hidratar(); pb.hidratar();
  assert.equal(pa.servico.listar()[0].status, 'aceita');
  assert.equal(pb.servico.listar()[0].status, 'aceita');
  assert.equal(textoDe(a, 'b1').toString(), 'A!C');
  assert.equal(textoDe(b, 'b1').toString(), 'A!C');
  a.destroy(); b.destroy();
});

test('revisão local ao entrar em sala é preparada uma vez pelo peer autorizado, qualquer editor aceita', () => {
  const revisoesEstado = { blocks: [{ id: 'b1', tipo: 'texto', dados: { texto: 'ABC' } }] };
  st.doc.blocks = structuredClone(revisoesEstado.blocks);
  const local = criarServicoRevisoes();
  const r = local.criar({ blocoId: 'b1', campo: 'texto', inicio: 1, fim: 2, tipo: 'substituicao', novo: '!' });
  local.destruir();
  const a = criarDoc(), b = criarDoc(); inserirBloco(a, st.doc.blocks[0]); sincronizar(a, b);
  const pa = par(a), pb = par(b);
  assert.equal(pb.servico.decidir(r.id, 'aceitar'), false);
  const preparador = criarServicoRevisoes({ estado: pa.estado, docCompartilhado: () => a, podePrepararCompartilhadas: () => true });
  preparador.sincronizar(); sincronizar(a, b); pb.hidratar();
  assert.equal(pb.servico.decidir(r.id, 'aceitar'), true);
  assert.equal(textoDe(b, 'b1').toString(), 'A!C');
  preparador.destruir(); a.destroy(); b.destroy();
});

test('bloco inteiro, carimbo, prioridade, áudio, selo de capítulo e rodada persistem nos blocos', () => {
  const doc = criarDoc();
  inserirBloco(doc, { id: 'c1', tipo: 'capitulo', dados: { texto: 'Cap' } });
  inserirBloco(doc, { id: 'f1', tipo: 'figura', dados: { legenda: 'x' } });
  const { servico, estado, hidratar } = par(doc);
  hidratar();
  const r = servico.criarBloco({ blocoId: 'f1', mensagem: 'Sem fonte', prioridade: 'obrigatorio' });
  assert.equal(r.alvo, 'bloco');
  let l = servico.listar().find(x => x.id === r.id);
  assert.equal(l.conflito, false); assert.equal(l.prioridade, 'obrigatorio');
  assert.ok(servico.definirPrioridade(r.id, 'sugestao'));
  assert.equal(servico.listar().find(x => x.id === r.id).prioridade, 'sugestao');
  assert.ok(servico.anexarAudio(r.id, { url: 'data:audio/webm;base64,AAAA', mime: 'audio/webm', duracaoSeg: 3 }));
  assert.equal(servico.listar().find(x => x.id === r.id).audio.duracaoSeg, 3);
  assert.ok(servico.removerAudio(r.id));
  const c = servico.carimbar('fonte', { blocoId: 'f1' });
  assert.equal(c.carimbo, 'fonte');
  assert.equal(servico.estadosCapitulos().c1, 'nao-aprovado');
  assert.ok(servico.aprovarCapitulo('c1'));
  assert.equal(servico.estadosCapitulos().c1, 'aprovado');
  estado.updateDados('f1', 'legenda', 'y');
  assert.equal(servico.estadosCapitulos().c1, 'editado-apos-aprovacao');
  assert.ok(servico.removerAprovacao('c1'));
  assert.equal(servico.estadosCapitulos().c1, 'nao-aprovado');
  const rod = servico.registrarRodada({ recado: 'Veja o cap 1', alvos: [{ tipo: 'capitulo', id: 'c1' }] });
  assert.equal(rod.numero, 1);
  assert.equal(servico.registrarRodada({ recado: 'de novo' }).numero, 2);
  assert.equal(servico.rodadas().length, 2);
});
