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
} from './figura-controles.mts';

const OPCOES = [
  { id: 'explicit_2d', label: '📈 Gráfico 2D' },
  { id: 'contour_map', label: 'Mapa de Contorno' },
];

/** Um `evento` falso: `closest` responde só pelo seletor pedido. */
function evento(type: string, seletor: string, dados: Record<string, any> = {}) {
  return {
    type,
    target: {
        closest: (sel: string) => (sel === seletor ? { dataset: dados, value: dados.valor } : null),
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

test('com figura: troca, remove, ajusta altura e diz que a figura vai para o .tex', () => {
  const html = htmlDoControle({
    latex: 'y = x^2',
    figura: { tipo: 'explicit_2d', altura: 70 },
    carga: { estado: 'pronto', opcoes: OPCOES },
  });
  assert.match(html, /data-figura-act="aplicar">Trocar figura/);
  assert.match(html, /data-figura-act="remover">Remover figura/);
  assert.match(html, /data-figura-altura/);
  assert.match(html, /value="70" selected/, 'a altura guardada é a que aparece');
  assert.match(html, /vai para o \.tex como imagem/);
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
  assert.deepEqual(decisao.figura!.opcoes, {});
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
  assert.deepEqual(decisao.figura!.opcoes, { showGrid: false });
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
  assert.deepEqual(integral.figura!.opcoes, { enforce1to1: true });
  const superficie = figuraDaAcao({
    acao: 'opcao', chave: 'enforce1to1', valor: true,
    figura: { tipo: 'surface_3d', altura: 60 },
    candidate: { type: 'surface_3d', vars: ['x', 'y'] },
  });
  assert.deepEqual(superficie.figura!.opcoes, {});
});

test('opcao: desligar o 1:1 da integral é o padrão — delta vazio', () => {
  // É o defeito que a tabela do nuwell veio consertar: a integral nasce SEM 1:1.
  const decisao = figuraDaAcao({
    acao: 'opcao', chave: 'enforce1to1', valor: false,
    figura: { tipo: 'definite_integral', altura: 60 },
    candidate: { type: 'definite_integral', indepVar: 'x' },
  });
  assert.deepEqual(decisao.figura!.opcoes, {});
});

test('opcao: campo numérico entra como texto, e vazio sai do documento', () => {
  const comValor = figuraDaAcao({
    acao: 'opcao', chave: 'windowXMin', valor: '-2',
    figura: { tipo: 'definite_integral', altura: 60 },
  });
  assert.deepEqual(comValor.figura!.opcoes, { windowXMin: '-2' });
  const vazio = figuraDaAcao({
    acao: 'opcao', chave: 'windowXMin', valor: '',
    figura: { tipo: 'definite_integral', altura: 60, opcoes: { windowXMin: '-2' } },
  });
  assert.deepEqual(vazio.figura!.opcoes, {});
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
  assert.equal(decisao.figura!.altura, 70);
  assert.deepEqual(decisao.figura!.opcoes, { showGrid: false, showLegend: false });
});

// ---------------------------------------------------------------------------
// O esquema ESPECIALIZADO (campo vetorial 2D) no painel
// ---------------------------------------------------------------------------
// O tipo deixa de usar o recorte genérico e passa a mostrar o esquema da VIEW do
// nuwell — com título próprio e as barras (`range`) que só ele tem.

const OPCOES_CAMPO = [{
  id: 'vector_field_2d',
  label: 'Campo Vetorial 2D',
  candidate: { type: 'vector_field_2d', exprs: ['y', '-x'], vars: ['x', 'y'] },
}];

/** O HTML do painel para um campo vetorial já gerado. */
function painelDoCampoVetorial(figura = { tipo: 'vector_field_2d', altura: 70 }) {
  return htmlDoControle({
    latex: '\\vec{F}(x,y) = (y, -x)',
    figura,
    carga: { estado: 'pronto', opcoes: OPCOES_CAMPO },
  });
}

test('campo vetorial 2D: o título do bloco é o do nuwell', () => {
  assert.match(painelDoCampoVetorial(), /Configurações do Campo Vetorial/);
  // O genérico continua genérico.
  const generico = htmlDoControle({
    latex: 'y = x^2',
    figura: { tipo: 'explicit_2d', altura: 70 },
    carga: { estado: 'pronto', opcoes: OPCOES },
  });
  assert.match(generico, /Configurações da figura/);
});

test('campo vetorial 2D: as barras saem com faixa, passo e o valor que vale', () => {
  const html = painelDoCampoVetorial();
  assert.match(html, /data-figura-opcao="particleCount" min="100" max="4000" step="100" value="1400"/);
  assert.match(html, /data-figura-opcao="fieldDensity" min="8" max="32" step="1" value="18"/);
  assert.match(html, /data-figura-opcao="trailLength" min="0.5" max="0.99" step="0.01" value="0.92"/);
  assert.match(html, /data-figura-opcao="domain" min="0.3" max="30" step="0.1" value="4"/);
  // A unidade acompanha o número, no rótulo e no `oninput` que o mantém vivo.
  assert.match(html, /data-figura-opcao="particleSpeed"[^>]*value="1"[^>]*oninput=/);
  assert.match(html, /<output class="figura-opcao-valor">1x<\/output>/);
  // Um valor guardado é o que aparece, e não o padrão.
  // @ts-expect-error TS(2353): Object literal may only specify known properties, ... Remove this comment to see the full error message
  assert.match(painelDoCampoVetorial({ tipo: 'vector_field_2d', altura: 70, opcoes: { particleCount: 2600 } }),
    /data-figura-opcao="particleCount"[^>]*value="2600"/);
});

test('campo vetorial 2D: as caixinhas e a paleta dele, e SÓ ele', () => {
  const html = painelDoCampoVetorial();
  assert.match(html, /data-figura-opcao="showFieldLines" checked/);
  assert.match(html, /data-figura-opcao="showGrid" checked/);
  assert.match(html, /data-figura-opcao="powerSaveMode" checked/);
  assert.match(html, /data-figura-opcao="useStreamlines">/, 'as linhas de corrente nascem desligadas');
  assert.match(html, /data-figura-opcao="palette"[^>]*>[\s\S]*?value="bicolor" selected/);
  // O que o nuwell NÃO oferece no campo vetorial não pode aparecer.
  assert.ok(!html.includes('data-figura-opcao="enforce1to1"'));
  assert.ok(!html.includes('data-figura-opcao="showAxisLabels"'));
  assert.ok(!html.includes('data-figura-opcao="windowXMin"'));
  // E o domínio da amostra continua oferecido (vem do esquema por tipo).
  assert.match(html, /data-figura-opcao="domainXMin"/);
});

test('campo vetorial 2D: mexer na barra grava NÚMERO, não texto', () => {
  const acao = acaoDoEvento(evento('change', '[data-figura-opcao]',
    { figuraOpcao: 'particleCount', valor: '2600' }));
  assert.deepEqual(acao, { acao: 'opcao', chave: 'particleCount', valor: '2600' });

  const decisao = figuraDaAcao({
    acao: 'opcao', chave: 'particleCount', valor: '2600',
    figura: { tipo: 'vector_field_2d', altura: 70 },
    candidate: OPCOES_CAMPO[0].candidate,
  });
  assert.equal(decisao.repintar, false, 'mexer numa barra não remonta o painel');
  assert.deepEqual(decisao.figura!.opcoes, { particleCount: 2600 });
  assert.equal(typeof decisao.figura!.opcoes.particleCount, 'number');

  // Voltar ao padrão tira a chave do documento.
  const padrao = figuraDaAcao({
    acao: 'opcao', chave: 'particleCount', valor: '1400',
    figura: { tipo: 'vector_field_2d', altura: 70 },
    candidate: OPCOES_CAMPO[0].candidate,
  });
  assert.deepEqual(padrao.figura!.opcoes, {});
});
