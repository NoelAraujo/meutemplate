// filepath: web/src/ui/figura-controles.test.mjs
//
// O painel da figura é HTML puro + leitura de evento: dá para provar inteiro no
// Node, sem navegador. O que NÃO dá (desenhar o gráfico) é o
// `testes/check-figura.py`, no Chromium.
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  acaoDoEvento,
  figuraDaAcao,
  htmlDoControle,
  rotuloDoTipo,
  tipoEscolhido,
} from './figura-controles.mjs';

const OPCOES = [
  { id: 'explicit_2d', label: '📈 Gráfico 2D' },
  { id: 'contour_map', label: 'Mapa de Contorno' },
];

/** Um `evento` falso: `closest` responde só pelo seletor pedido. */
function evento(type, seletor, dados = {}) {
  return {
    type,
    target: {
      closest: (sel) => (sel === seletor ? { dataset: dados, value: dados.valor } : null),
    },
  };
}

// ---------------------------------------------------------------------------
// O HTML
// ---------------------------------------------------------------------------

test('carregando: a caixa já sai, com o aviso de que está procurando', () => {
  const html = htmlDoControle({ latex: 'y = x^2', carga: { estado: 'carregando' } });
  assert.match(html, /data-figura-caixa/);
  assert.match(html, /Procurando as figuras/);
  assert.ok(!html.includes('data-figura-act'), 'não pode oferecer botão antes de saber as opções');
});

test('erro do motor: vira mensagem, não exceção', () => {
  const html = htmlDoControle({ carga: { estado: 'erro', mensagem: 'sem rede' } });
  assert.match(html, /Não foi possível carregar o motor de figuras: sem rede/);
});

test('equação sem LaTeX: pede para escrever, sem falar em recusa', () => {
  const html = htmlDoControle({ latex: '   ', carga: { estado: 'pronto', opcoes: [], motivo: '' } });
  assert.match(html, /Escreva a equação na folha/);
});

test('equação recusada: mostra o motivo em texto puro e nenhum botão', () => {
  const html = htmlDoControle({
    latex: 'x = 3',
    carga: { estado: 'pronto', opcoes: [], motivo: 'O lado direito 3 <b>nao</b> serve' },
  });
  assert.match(html, /Esta equação não gera figura/);
  assert.match(html, /O lado direito 3/);
  assert.ok(!html.includes('3 <b>nao</b>'), 'o motivo não pode entrar como HTML');
  assert.match(html, /3 &lt;b&gt;nao&lt;\/b&gt; serve/);
  assert.ok(!html.includes('data-figura-act'));
});

test('sem figura: oferece o tipo e o botão "Gerar figura", sem altura', () => {
  const html = htmlDoControle({ latex: 'y = x^2', figura: null, carga: { estado: 'pronto', opcoes: OPCOES } });
  assert.match(html, /data-figura-tipo/);
  assert.match(html, /📈 Gráfico 2D/);
  assert.match(html, /data-figura-act="aplicar">Gerar figura/);
  assert.ok(!html.includes('data-figura-act="remover"'), 'sem figura não há o que remover');
  assert.ok(!html.includes('data-figura-altura'), 'a altura só existe depois de gerar');
  // O primeiro tipo vem selecionado.
  assert.match(html, /value="explicit_2d" selected/);
});

test('com figura: troca, remove, ajusta altura e avisa que é só do editor', () => {
  const html = htmlDoControle({
    latex: 'y = x^2',
    figura: { tipo: 'explicit_2d', altura: 70 },
    carga: { estado: 'pronto', opcoes: OPCOES },
  });
  assert.match(html, /data-figura-act="aplicar">Trocar figura/);
  assert.match(html, /data-figura-act="remover">Remover figura/);
  assert.match(html, /data-figura-altura/);
  assert.match(html, /value="70" selected/, 'a altura guardada é a que aparece');
  assert.match(html, /o \.tex e o \.zip continuam saindo com a equação/);
});

test('com figura: o tipo guardado é o que vem selecionado', () => {
  const html = htmlDoControle({
    figura: { tipo: 'contour_map', altura: 60 },
    carga: { estado: 'pronto', opcoes: OPCOES },
  });
  assert.match(html, /value="contour_map" selected/);
});

test('tipo que sumiu da lista: seleciona o primeiro e avisa', () => {
  const html = htmlDoControle({
    latex: 'outra coisa',
    figura: { tipo: 'polar', altura: 60 },
    carga: { estado: 'pronto', opcoes: OPCOES },
  });
  assert.match(html, /value="explicit_2d" selected/);
  assert.match(html, /ajuda-aviso/);
  assert.match(html, /não serve mais/);
});

test('rotuloDoTipo: devolve o rótulo, ou o próprio id quando sumiu', () => {
  assert.equal(rotuloDoTipo(OPCOES, 'contour_map'), 'Mapa de Contorno');
  assert.equal(rotuloDoTipo(OPCOES, 'sumiu'), 'sumiu');
  assert.equal(rotuloDoTipo(OPCOES, undefined), '');
});

// ---------------------------------------------------------------------------
// O evento
// ---------------------------------------------------------------------------

test('acaoDoEvento: clique nos botões do controle', () => {
  assert.deepEqual(acaoDoEvento(evento('click', '[data-figura-act]', { figuraAct: 'aplicar' })),
    { acao: 'aplicar' });
  assert.deepEqual(acaoDoEvento(evento('click', '[data-figura-act]', { figuraAct: 'remover' })),
    { acao: 'remover' });
});

test('acaoDoEvento: a altura só conta no change', () => {
  assert.deepEqual(acaoDoEvento(evento('change', '[data-figura-altura]', { valor: '70' })),
    { acao: 'altura', altura: 70 });
  assert.equal(acaoDoEvento(evento('click', '[data-figura-altura]', { valor: '70' })), null,
    'clicar no <select> de altura não é uma mudança');
});

test('acaoDoEvento: evento de fora do controle devolve null', () => {
  assert.equal(acaoDoEvento(evento('click', '[data-key]')), null);
  assert.equal(acaoDoEvento({ type: 'click', target: {} }), null);
  assert.equal(acaoDoEvento(null), null);
});

test('tipoEscolhido: lê o <select> do contêiner', () => {
  assert.equal(tipoEscolhido({ querySelector: () => ({ value: 'polar' }) }), 'polar');
  assert.equal(tipoEscolhido({ querySelector: () => null }), '');
  assert.equal(tipoEscolhido(null), '');
});

// ---------------------------------------------------------------------------
// A decisão
// ---------------------------------------------------------------------------

test('figuraDaAcao: gerar usa a altura padrão; trocar preserva a altura', () => {
  assert.deepEqual(figuraDaAcao({ acao: 'aplicar', tipo: 'polar', figura: null }),
    { mudou: true, figura: { tipo: 'polar', altura: 60, opcoes: {} }, repintar: true });
  assert.deepEqual(
    figuraDaAcao({ acao: 'aplicar', tipo: 'polar', figura: { tipo: 'explicit_2d', altura: 80 } }),
    { mudou: true, figura: { tipo: 'polar', altura: 80, opcoes: {} }, repintar: true });
});

test('figuraDaAcao: trocar de tipo descarta as configurações do tipo antigo', () => {
  // As chaves de um tipo não valem para o outro (a superfície tem paleta, a
  // reta não), então o tipo novo começa no padrão dele.
  const decisao = figuraDaAcao({
    acao: 'aplicar', tipo: 'polar',
    figura: { tipo: 'surface_3d', altura: 60, opcoes: { palette: 'viridis', showColorbar: false } },
  });
  assert.deepEqual(decisao.figura.opcoes, {});
});

test('figuraDaAcao: escolher o mesmo tipo não gera trabalho', () => {
  assert.deepEqual(figuraDaAcao({ acao: 'aplicar', tipo: 'polar', figura: { tipo: 'polar', altura: 60 } }),
    { mudou: false, figura: undefined, repintar: false });
  assert.deepEqual(figuraDaAcao({ acao: 'aplicar', tipo: '', figura: null }),
    { mudou: false, figura: undefined, repintar: false });
});

test('figuraDaAcao: remover apaga a chave (undefined, não null)', () => {
  const decisao = figuraDaAcao({ acao: 'remover', figura: { tipo: 'polar', altura: 60 } });
  assert.equal(decisao.mudou, true);
  assert.equal(decisao.figura, undefined);
  assert.equal(decisao.repintar, true);
  assert.equal(JSON.stringify({ figura: decisao.figura }), '{}',
    'a chave tem de sumir do documento salvo');
  assert.deepEqual(figuraDaAcao({ acao: 'remover', figura: null }),
    { mudou: false, figura: undefined, repintar: false });
});

test('figuraDaAcao: altura só muda com figura existente', () => {
  assert.deepEqual(figuraDaAcao({ acao: 'altura', altura: 80, figura: { tipo: 'polar', altura: 60 } }),
    { mudou: true, figura: { tipo: 'polar', altura: 80, opcoes: {} }, repintar: true });
  assert.deepEqual(figuraDaAcao({ acao: 'altura', altura: 80, figura: null }),
    { mudou: false, figura: undefined, repintar: false });
  // Altura não numérica não pode virar NaN no documento.
  assert.deepEqual(figuraDaAcao({ acao: 'altura', altura: NaN, figura: { tipo: 'polar', altura: 60 } }),
    { mudou: true, figura: { tipo: 'polar', altura: 60, opcoes: {} }, repintar: true });
});

test('figuraDaAcao: ação desconhecida não mexe em nada', () => {
  assert.deepEqual(figuraDaAcao({ acao: 'explodir', figura: { tipo: 'polar', altura: 60 } }),
    { mudou: false, figura: undefined, repintar: false });
});

// ---------------------------------------------------------------------------
// As configurações da figura (ação 'opcao')
// ---------------------------------------------------------------------------

test('opcao: desligar a grade grava só a diferença — e NÃO remonta o painel', () => {
  const decisao = figuraDaAcao({
    acao: 'opcao', chave: 'showGrid', valor: false,
    figura: { tipo: 'explicit_2d', altura: 60 },
  });
  assert.deepEqual(decisao.figura.opcoes, { showGrid: false });
  assert.equal(decisao.repintar, false,
    'remontar a caixa tiraria o foco de quem alterna várias caixinhas');
});

test('opcao: o 1:1 do padrão do tipo não vai para o documento', () => {
  // Na integral o padrão é desligado: LIGAR é alteração; numa superfície o
  // padrão é ligado, então ligar não é.
  const integral = figuraDaAcao({
    acao: 'opcao', chave: 'enforce1to1', valor: true,
    figura: { tipo: 'definite_integral', altura: 60 },
    candidate: { type: 'definite_integral', indepVar: 'x' },
  });
  assert.deepEqual(integral.figura.opcoes, { enforce1to1: true });
  const superficie = figuraDaAcao({
    acao: 'opcao', chave: 'enforce1to1', valor: true,
    figura: { tipo: 'surface_3d', altura: 60 },
    candidate: { type: 'surface_3d', vars: ['x', 'y'] },
  });
  assert.deepEqual(superficie.figura.opcoes, {});
});

test('opcao: desligar o 1:1 da integral é o padrão — delta vazio', () => {
  // É o defeito que a tabela do nuwell veio consertar: a integral nasce SEM 1:1.
  const decisao = figuraDaAcao({
    acao: 'opcao', chave: 'enforce1to1', valor: false,
    figura: { tipo: 'definite_integral', altura: 60 },
    candidate: { type: 'definite_integral', indepVar: 'x' },
  });
  assert.deepEqual(decisao.figura.opcoes, {});
});

test('opcao: campo numérico entra como texto, e vazio sai do documento', () => {
  const comValor = figuraDaAcao({
    acao: 'opcao', chave: 'windowXMin', valor: '-2',
    figura: { tipo: 'definite_integral', altura: 60 },
  });
  assert.deepEqual(comValor.figura.opcoes, { windowXMin: '-2' });
  const vazio = figuraDaAcao({
    acao: 'opcao', chave: 'windowXMin', valor: '',
    figura: { tipo: 'definite_integral', altura: 60, opcoes: { windowXMin: '-2' } },
  });
  assert.deepEqual(vazio.figura.opcoes, {});
});

test('opcao: sem figura (ou sem chave) não faz nada', () => {
  assert.equal(figuraDaAcao({ acao: 'opcao', chave: 'showGrid', valor: false, figura: null }).mudou, false);
  assert.equal(figuraDaAcao({
    acao: 'opcao', figura: { tipo: 'polar', altura: 60 },
  }).mudou, false);
});

test('opcao: uma configuração PRESERVA a altura e as outras configurações', () => {
  const decisao = figuraDaAcao({
    acao: 'opcao', chave: 'showLegend', valor: false,
    figura: { tipo: 'explicit_2d', altura: 70, opcoes: { showGrid: false } },
  });
  assert.equal(decisao.figura.altura, 70);
  assert.deepEqual(decisao.figura.opcoes, { showGrid: false, showLegend: false });
});
