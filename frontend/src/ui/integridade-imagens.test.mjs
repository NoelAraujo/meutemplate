import test from 'node:test';
import assert from 'node:assert/strict';
import { resumirAuditoria, planejarReparo, nomeDaUrlImagem, mensagemDoReparo } from './integridade-imagens.mts';

test('nomeDaUrlImagem', () => {
  assert.equal(nomeDaUrlImagem('imagens/a1.png'), 'a1.png');
  assert.equal(nomeDaUrlImagem('a1.png'), 'a1.png');
  assert.equal(nomeDaUrlImagem('imagens/../x.png'), null);
  assert.equal(nomeDaUrlImagem(5), null);
});

test('resumirAuditoria: íntegro, vazio e com problemas', () => {
  assert.deepEqual(resumirAuditoria({ ok: ['a'], ausentes: [], vazias: [] }).problemas, 0);
  assert.match(resumirAuditoria({ ok: [], ausentes: [], vazias: [] }).mensagem, /não cita/);
  assert.equal(resumirAuditoria(null).total, 0);
  const r = resumirAuditoria({ ok: ['a.png'], ausentes: ['b.png', 'c.png'], vazias: ['d.png', 'b.png'] });
  assert.equal(r.total, 4);
  assert.equal(r.problemas, 3);
  assert.deepEqual(r.nomes, ['b.png', 'c.png', 'd.png']);
  assert.match(r.mensagem, /3 de 4/);
  assert.match(r.mensagem, /2 ausentes/);
});

test('planejarReparo casa por chave, por nome e lista o resto', () => {
  const plano = planejarReparo({
    ausentes: ['old1.png', 'same.png', 'nada.png', 'old1.png'],
    mapaDoc: { 'fig/a.png': { url: 'imagens/old1.png' }, 'fig/b.png': { url: 'imagens/old2.png' } },
    itens: [{ chave: 'fig/a.png', nomeNovo: 'new1.png' }, { chave: 'fig/b.png', nomeNovo: 'new2.png' }],
    nomesDisponiveis: ['new1.png', 'new2.png', 'same.png'],
  });
  assert.deepEqual(plano.gravar, [{ alvo: 'old1.png', origem: 'new1.png' }, { alvo: 'same.png', origem: 'same.png' }]);
  assert.deepEqual(plano.semOrigem, ['nada.png']);
});

test('planejarReparo ignora conversão que não gerou blob', () => {
  const plano = planejarReparo({
    ausentes: ['x.png'], mapaDoc: { k: { url: 'imagens/x.png' } },
    itens: [{ chave: 'k', nomeNovo: 'y.png' }], nomesDisponiveis: [],
  });
  assert.deepEqual(plano, { gravar: [], semOrigem: ['x.png'] });
});

test('mensagemDoReparo', () => {
  assert.equal(mensagemDoReparo(0, 0, []), 'Nenhuma imagem precisava de reparo.');
  assert.equal(mensagemDoReparo(3, 3, []), '3 de 3 imagens restauradas.');
  assert.match(mensagemDoReparo(1, 3, ['a', 'b']), /Faltam: a, b\./);
});
