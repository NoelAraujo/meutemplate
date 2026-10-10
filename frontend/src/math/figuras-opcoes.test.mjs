// filepath: web/src/math/figuras-opcoes.test.mjs
//
// A tabela de configurações é DADO copiado do nuwell: o risco não é ela
// "quebrar", é divergir do motor em silêncio (um campo que a UI mostra e o
// motor ignora, um padrão trocado). Este teste prende as duas pontas:
//
//   * as chaves oferecidas são exatamente as que o motor lê em `settings`;
//   * o padrão do `enforce1to1` segue o candidato (o defeito da integral);
//   * o delta gravado no documento não guarda o que é padrão.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import {
  AUTO, CAMPOS, CAMPOS_DO_CAMPO_VETORIAL, CAMPOS_POR_TIPO, ESQUEMAS_ESPECIALIZADOS,
  PALETAS, camposDoTipo, candidatoPedeEscalaIgual, normalizarOpcoes, numeroDaFaixa,
  opcoesAlteradas, opcoesEfetivas, paletaValida, tituloDasConfiguracoes, TIPOS_DE_FIGURA,
} from './figuras-opcoes.mts';

const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = join(AQUI, '..', '..');

/** Os tipos que o nosso registry registra (os que podem virar figura). */
const TIPOS = [
  'explicit_2d', 'polar', 'surface_3d', 'surface_3d_pm', 'contour_map',
  'parametric_2d', 'parametric_3d', 'parametric_surface_3d', 'linear_constraint',
  'vector_field_2d', 'vector_field_3d', 'ode_1st', 'ode_2nd', 'pde_heat',
  'definite_integral', 'indefinite_integral',
];

// ---------------------------------------------------------------------------
// O contrato com o MOTOR
// ---------------------------------------------------------------------------

test('TIPOS_DE_FIGURA é exatamente o registry do motor (é o enum que a IA recebe)', () => {
  // Tipo a menos: o artbook.py recusa uma figura que o editor desenha. Tipo a
  // mais: a IA grava uma figura que nunca aparece.
  const motor = readFileSync(join(RAIZ, 'vendor', 'nuwell-plot', 'motor.mjs'), 'utf8');
  const doMotor = [...new Set([...motor.matchAll(/get id\(\)\{return"([a-z0-9_]+)"\}/g)].map((m) => m[1]))].sort();
  assert.ok(doMotor.length > 0, 'o padrão dos ids não casou com o bundle');
  assert.deepEqual([...TIPOS_DE_FIGURA].sort(), doMotor);
  assert.deepEqual([...TIPOS_DE_FIGURA].sort(), [...TIPOS].sort());
});

test('toda chave oferecida é lida pelo motor (settings.<chave>)', () => {
  // Varre a árvore vendorizada procurando `settings.<chave>`: se a UI mostra um
  // campo que o motor nunca lê, é o "digitei e não mudou nada".
  const fontes = [
    'vendor/nuwell-plot/origem/lib/math/math-engine/plot-engine-core.js',
    'vendor/nuwell-plot/origem/lib/math/math-engine/plots/basic-plots.js',
    'vendor/nuwell-plot/origem/lib/math/math-engine/plots/vector-plots.js',
    'vendor/nuwell-plot/origem/lib/math/math-engine/plots/pde-plots.js',
    'vendor/nuwell-plot/origem/lib/math/math-engine/plots/integral-plots.js',
  ].map((rel) => readFileSync(join(RAIZ, rel), 'utf8')).join('\n');
  for (const chave of Object.keys(CAMPOS)) {
    if (chave === 'palette') {
      assert.match(fontes, /settings\.palette/, 'o motor tem de ler settings.palette');
      continue;
    }
    assert.ok(new RegExp(`settings\\.${chave}\\b`).test(fontes),
      `o motor não lê settings.${chave} — não ofereça esse campo`);
  }
});

test('toda chave de CAMPOS_POR_TIPO existe em CAMPOS', () => {
  for (const [tipo, chaves] of Object.entries(CAMPOS_POR_TIPO)) {
    for (const chave of chaves) {
      assert.ok(CAMPOS[chave], `${tipo}: chave desconhecida ${chave}`);
    }
  }
});

test('tipo com esquema especializado não volta para o recorte genérico', () => {
  // A entrada genérica de um tipo especializado é dado MORTO: `camposDoTipo`
  // sai antes de olhar a tabela, e a lista divergia do painel sem ninguém
  // perceber (foi o caso do `vector_field_2d`).
  for (const tipo of Object.keys(ESQUEMAS_ESPECIALIZADOS)) {
    assert.ok(!(tipo in CAMPOS_POR_TIPO),
      `${tipo}: tem esquema especializado, então a entrada em CAMPOS_POR_TIPO é dado morto`);
  }
});

test('todo tipo registrado tem campos, e nenhum fica com lista vazia', () => {
  for (const tipo of TIPOS) {
    const campos = camposDoTipo(tipo, null);
    assert.ok(campos.length > 0, `${tipo} ficou sem nenhuma configuração`);
  }
});

test('tipo fora do mapa recebe TODOS os campos (como no nuwell)', () => {
  const campos = camposDoTipo('linear_constraint', null).map((c) => c.chave);
  for (const chave of Object.keys(CAMPOS)) {
    assert.ok(campos.includes(chave), `faltou ${chave} no tipo fora do mapa`);
  }
});

test('showTitle NÃO é oferecido: o motor não lê, e aqui a equação é a legenda', () => {
  for (const tipo of TIPOS) {
    assert.ok(!camposDoTipo(tipo, null).some((c) => c.chave === 'showTitle'),
      `${tipo} ofereceu showTitle`);
  }
});

// ---------------------------------------------------------------------------
// O padrão do enforce1to1 (o defeito da integral)
// ---------------------------------------------------------------------------

test('a integral definida NÃO força 1:1 por padrão', () => {
  // Forçar 1:1 num `\int_0^1 x^2 dx` estoura o X para caber a altura e a curva
  // vira um risco no centro — foi o defeito relatado na figura da integral.
  const campos = camposDoTipo('definite_integral', { type: 'definite_integral', indepVar: 'x' });
  const um = campos.find((c) => c.chave === 'enforce1to1');
  assert.equal(um.padrao, false);
  assert.equal(opcoesEfetivas({ tipo: 'definite_integral' }).enforce1to1, false);
});

test('função explícita também não; cônica e 3D sim (a política do nuwell)', () => {
  assert.equal(opcoesEfetivas({ tipo: 'explicit_2d' }).enforce1to1, false);
  assert.equal(opcoesEfetivas({ tipo: 'polar' }).enforce1to1, false);
  assert.equal(opcoesEfetivas({ tipo: 'surface_3d' }).enforce1to1, true);
  assert.equal(opcoesEfetivas({ tipo: 'contour_map' }).enforce1to1, true);
  assert.equal(opcoesEfetivas({ tipo: 'pde_heat' }).enforce1to1, true);
  assert.equal(opcoesEfetivas({ tipo: 'parametric_2d' }).enforce1to1, true);
  assert.equal(opcoesEfetivas({ tipo: 'vector_field_2d' }).enforce1to1, false);
});

test('candidato com equalScale: true vence o tipo', () => {
  // É como o solver de cônicas do nuwell pede escala igual.
  assert.equal(candidatoPedeEscalaIgual({ type: 'line_2d', equalScale: true }), true);
  assert.equal(candidatoPedeEscalaIgual({ type: 'line_2d' }), false);
  assert.equal(candidatoPedeEscalaIgual(null), false);
  assert.equal(opcoesEfetivas({ tipo: 'explicit_2d', candidate: { type: 'line_2d', equalScale: true } })
    .enforce1to1, true);
});

test('o que o usuário escolheu vence o padrão do tipo', () => {
  assert.equal(opcoesEfetivas({ tipo: 'surface_3d', opcoes: { enforce1to1: false } }).enforce1to1, false);
  assert.equal(opcoesEfetivas({ tipo: 'definite_integral', opcoes: { enforce1to1: true } }).enforce1to1, true);
  assert.equal(opcoesEfetivas({ tipo: 'contour_map', opcoes: { enforce1to1: false } }).enforce1to1, false);
  assert.deepEqual(normalizarOpcoes('contour_map', { enforce1to1: false }), { enforce1to1: false });
});

test('o enforce1to1 padrão de mapa de contorno continua 1:1 e pode ser sobrescrito', () => {
  assert.ok(camposDoTipo('contour_map', null).some((c) => c.chave === 'enforce1to1'));
  assert.equal(opcoesEfetivas({ tipo: 'contour_map' }).enforce1to1, true);
  assert.equal(opcoesEfetivas({ tipo: 'contour_map', opcoes: { enforce1to1: false } }).enforce1to1, false);
});

// ---------------------------------------------------------------------------
// O 3D troca o rótulo
// ---------------------------------------------------------------------------

test('em 3D o rótulo do 1:1 fala em 1:1:1 (esfera redonda)', () => {
  const campo = camposDoTipo('surface_3d', null).find((c) => c.chave === 'enforce1to1');
  assert.match(campo.label, /1:1:1/);
  assert.match(campo.label, /esfera redonda/);
  const plano = camposDoTipo('explicit_2d', null).find((c) => c.chave === 'enforce1to1');
  assert.equal(plano.label, 'Manter Proporção 1:1 dos Eixos');
});

// ---------------------------------------------------------------------------
// Janela (enquadrar) x domínio (recortar)
// ---------------------------------------------------------------------------

test('2D ganha os quatro campos de JANELA, com o nome da variável', () => {
  const campos = camposDoTipo('definite_integral', { type: 'definite_integral', indepVar: 'x' });
  const numericos = campos.filter((c) => c.tipo === 'numero');
  assert.deepEqual(numericos.map((c) => c.chave),
    ['windowXMin', 'windowXMax', 'windowYMin', 'windowYMax']);
  assert.ok(numericos.every((c) => c.semantics === 'window'));
  assert.equal(numericos[0].label, 'x mínimo');
  assert.equal(numericos[0].placeholder, AUTO);
});

test('superfície ganha os campos de DOMÍNIO da malha, com u/v do candidato', () => {
  const campos = camposDoTipo('surface_3d', { vars: ['u', 'v'] });
  const numericos = campos.filter((c) => c.tipo === 'numero');
  assert.deepEqual(numericos.map((c) => c.chave),
    ['domainXMin', 'domainXMax', 'domainYMin', 'domainYMax']);
  assert.ok(numericos.every((c) => c.semantics === 'domain'));
  assert.equal(numericos[0].label, 'u mínimo');
  assert.equal(numericos[2].label, 'v mínimo');
});

test('o campo vetorial 3D ganha também o par de Z', () => {
  const chaves = camposDoTipo('vector_field_3d', { vars: ['x', 'y', 'z'] })
    .filter((c) => c.tipo === 'numero').map((c) => c.chave);
  assert.deepEqual(chaves,
    ['domainXMin', 'domainXMax', 'domainYMin', 'domainYMax', 'domainZMin', 'domainZMax']);
});

test('quem não é janela nem malha não ganha campo numérico', () => {
  // Ex.: a restrição linear é janela (está em WINDOW_2D), mas a polar também é;
  // quem não está em nenhum dos dois conjuntos fica sem numéricos.
  const semNumericos = TIPOS.filter((t) => camposDoTipo(t, null).every((c) => c.tipo !== 'numero'));
  assert.deepEqual(semNumericos, []);
});

// ---------------------------------------------------------------------------
// O que vai para o motor e o que vai para o documento
// ---------------------------------------------------------------------------

test('opcoesEfetivas: todo campo oferecido sai com valor definido', () => {
  for (const tipo of TIPOS) {
    const efetivas = opcoesEfetivas({ tipo, candidate: { vars: ['x', 'y'] } });
    for (const campo of camposDoTipo(tipo, { vars: ['x', 'y'] })) {
      if (campo.tipo === 'numero') continue;
      assert.notEqual(efetivas[campo.chave], undefined,
        `${tipo}: ${campo.chave} saiu indefinido para o motor`);
    }
  }
});

test('campo numérico vazio não entra (vazio é "automático", quem decide é o motor)', () => {
  const efetivas = opcoesEfetivas({ tipo: 'definite_integral', opcoes: { windowXMin: '' } });
  assert.ok(!('windowXMin' in efetivas));
  const comValor = opcoesEfetivas({ tipo: 'definite_integral', opcoes: { windowXMin: '-2' } });
  assert.equal(comValor.windowXMin, '-2');
});

test('opcoesAlteradas guarda só o que difere do padrão', () => {
  // Nada mexido: delta vazio.
  assert.deepEqual(opcoesAlteradas({ tipo: 'explicit_2d', opcoes: {} }), {});
  // Mexido: só a chave mexida.
  assert.deepEqual(
    opcoesAlteradas({ tipo: 'explicit_2d', opcoes: { showGrid: false, showLegend: true } }),
    { showGrid: false });
  // Igual ao padrão do TIPO (e não ao global): `enforce1to1: true` numa
  // superfície é padrão, então não vai para o documento.
  assert.deepEqual(opcoesAlteradas({ tipo: 'surface_3d', opcoes: { enforce1to1: true } }), {});
  // E na integral o mesmo `true` É alteração (lá o padrão é desligado).
  assert.deepEqual(opcoesAlteradas({ tipo: 'definite_integral', opcoes: { enforce1to1: true } }),
    { enforce1to1: true });
  // Número preenchido entra; vazio não.
  assert.deepEqual(opcoesAlteradas({ tipo: 'definite_integral', opcoes: { windowXMin: ' 2 ', windowXMax: '' } }),
    { windowXMin: '2' });
});

test('volta-e-volta: o delta guardado reconstrói as efetivas', () => {
  const escolhidas = { showGrid: false, showLegend: false, enforce1to1: true, windowXMin: '-3' };
  const delta = opcoesAlteradas({ tipo: 'definite_integral', opcoes: escolhidas });
  const efetivas = opcoesEfetivas({ tipo: 'definite_integral', opcoes: delta });
  for (const [chave, valor] of Object.entries(escolhidas)) {
    assert.equal(efetivas[chave], valor, `${chave} não voltou`);
  }
});

// ---------------------------------------------------------------------------
// Saneamento e paletas
// ---------------------------------------------------------------------------

test('normalizarOpcoes: descarta o que o TIPO não oferece, e converte número', () => {
  // A superfície usa `domain*` (recorte) e não `window*` (enquadrar), não tem
  // legenda, e tem paleta.
  const limpo = normalizarOpcoes('surface_3d', {
    showGrid: false,          // fica
    domainYMax: 5,            // fica, virando texto
    windowXMin: '3',          // a superfície não tem janela
    showLegend: true,         // a superfície não oferece legenda
    showTitle: true,          // ninguém oferece (o motor não lê)
    paletteInvalida: 'x',     // chave desconhecida
  });
  assert.deepEqual(limpo, { showGrid: false, domainYMax: '5' });
});

test('normalizarOpcoes: valor com tipo errado não entra', () => {
  assert.deepEqual(normalizarOpcoes('explicit_2d', {
    showGrid: 'sim',          // alternância exige booleano
    enforce1to1: 1,           // idem
  }), {});
  assert.deepEqual(normalizarOpcoes('surface_3d', { palette: 42 }), {});
});

test('normalizarOpcoes: paleta só entra se for oferecida', () => {
  assert.deepEqual(normalizarOpcoes('surface_3d', { palette: 'viridis' }), { palette: 'viridis' });
  assert.deepEqual(normalizarOpcoes('surface_3d', { palette: 'turbo' }), {});
  assert.deepEqual(normalizarOpcoes('surface_3d', { palette: 'viridis_reversed' }),
    { palette: 'viridis_reversed' });
});

test('normalizarOpcoes: número vira texto, e lixo não entra', () => {
  assert.deepEqual(normalizarOpcoes('definite_integral', { windowXMin: -2, windowXMax: 'abc' }),
    { windowXMin: '-2' });
});

test('paletaValida cobre a lista do nuwell', () => {
  assert.ok(PALETAS.length >= 20, 'a lista de paletas veio curta demais');
  for (const p of PALETAS) {
    assert.ok(paletaValida(p.valor), `${p.valor} devia ser válida`);
    assert.ok(p.label && p.label !== p.valor, `${p.valor} ficou sem rótulo`);
  }
  assert.ok(!paletaValida('turbo'));
});

// ---------------------------------------------------------------------------
// O esquema ESPECIALIZADO do campo vetorial 2D
// ---------------------------------------------------------------------------
// Ele não passa pelo `getPlotSchemaForType` do nuwell: quem desenha é o motor de
// CANVAS (`vector-field-engine.js`), e as chaves são as propriedades DAQUELE
// motor. O teste varre o fonte vendorizado pelo mesmo motivo do contrato do
// topo: um campo que a UI mostra e o desenho ignora é "mexi e não mudou nada".

/** Chaves que o desenho não lê — quem as lê é o APP (com a razão de cada uma). */
const CHAVES_DO_APP = new Map([
  ['showLegend', 'a legenda é montada pelo editor, a partir do `legendModel()` do motor'],
  ['domainXMin', 'vira `xMin` no `setViewBounds` — quem traduz é a fiação do app'],
  ['domainXMax', 'vira `xMax` no `setViewBounds`'],
  ['domainYMin', 'vira `yMin` no `setViewBounds`'],
  ['domainYMax', 'vira `yMax` no `setViewBounds`'],
]);

test('campo vetorial 2D usa o esquema da VIEW, e não o recorte genérico', () => {
  const chaves = camposDoTipo('vector_field_2d', { vars: ['x', 'y'] }).map((c) => c.chave);
  assert.deepEqual(chaves, [
    'showFieldLines', 'fieldDensity', 'useStreamlines', 'showGrid', 'palette',
    'particleCount', 'particleSpeed', 'trailLength', 'domain', 'showLegend',
    'powerSaveMode',
    // Os quatro `domain*` continuam vindo do esquema por tipo: é o `concat` que
    // o próprio `getVectorFieldSchema` faz.
    'domainXMin', 'domainXMax', 'domainYMin', 'domainYMax',
  ]);
  assert.equal(tituloDasConfiguracoes('vector_field_2d'), 'Configurações do Campo Vetorial');
  assert.equal(tituloDasConfiguracoes('explicit_2d'), null);
});

test('campo vetorial 2D: cada chave da UI é lida pelo motor de canvas (ou pelo app)', () => {
  const fonte = readFileSync(join(RAIZ,
    'vendor/nuwell-plot/origem/lib/math/vector-field/vector-field-engine.js'), 'utf8');
  for (const campo of CAMPOS_DO_CAMPO_VETORIAL) {
    if (CHAVES_DO_APP.has(campo.chave)) continue;
    assert.ok(new RegExp(`\\b${campo.chave}\\b`).test(fonte),
      `o motor do campo vetorial não lê ${campo.chave} — não ofereça esse campo`);
  }
  // A lista de exceções não pode envelhecer: se a chave passar a ser lida pelo
  // motor, ela sai daqui. (`showLegend` é a única que o motor DECLARA sem usar.)
  for (const chave of CHAVES_DO_APP.keys()) {
    const lida = new RegExp(`\\bthis\\.${chave}\\b`).test(fonte);
    assert.ok(!lida || chave === 'showLegend',
      `${chave} agora é lida pelo motor: tire da lista de chaves do app`);
  }
});

test('campo vetorial 2D: os padrões são os do nuwell, menos a animação', () => {
  const efetivas = opcoesEfetivas({ tipo: 'vector_field_2d' });
  assert.equal(efetivas.showFieldLines, true);
  assert.equal(efetivas.fieldDensity, 18);
  // A única diferença de propósito: no editor o campo nasce PARADO.
  assert.equal(efetivas.useStreamlines, true, 'o campo nasce sem animação');
  assert.equal(efetivas.showGrid, true);
  assert.equal(efetivas.palette, 'bicolor');
  assert.equal(efetivas.particleCount, 1400);
  assert.equal(efetivas.particleSpeed, 1);
  assert.equal(efetivas.trailLength, 0.92);
  assert.equal(efetivas.domain, 4);
  assert.equal(efetivas.showLegend, true);
  assert.equal(efetivas.powerSaveMode, true);
});

test('campo vetorial 2D NÃO oferece o que o nuwell não oferece nele', () => {
  // O esquema da view substitui o recorte por tipo: `showAxisLabels` e
  // `enforce1to1` não existem no campo vetorial do nuwell.
  const chaves = camposDoTipo('vector_field_2d', null).map((c) => c.chave);
  for (const fora of ['showTitle', 'showAxisLabels', 'enforce1to1', 'showColorbar', 'windowXMin']) {
    assert.ok(!chaves.includes(fora), `${fora} não é do esquema do campo vetorial`);
  }
  // O 3D continua no recorte genérico (lá quem desenha ainda é o Plotly).
  const tresD = camposDoTipo('vector_field_3d', null).map((c) => c.chave);
  assert.ok(tresD.includes('showAxisLabels') && tresD.includes('showColorbar'));
});

test('faixa: o valor vai ao motor como NÚMERO, aparado na faixa', () => {
  const campo = CAMPOS_DO_CAMPO_VETORIAL.find((c) => c.chave === 'particleCount');
  assert.equal(numeroDaFaixa(campo, '3000'), 3000);
  assert.equal(numeroDaFaixa(campo, 3000), 3000);
  assert.equal(numeroDaFaixa(campo, '99999'), 4000, 'acima do teto apara no teto');
  assert.equal(numeroDaFaixa(campo, '1'), 100, 'abaixo do piso apara no piso');
  assert.equal(numeroDaFaixa(campo, 'abc'), campo.padrao, 'lixo cai no padrão');
  assert.equal(numeroDaFaixa(campo, ''), campo.padrao, 'vazio cai no padrão');
  const efetivas = opcoesEfetivas({ tipo: 'vector_field_2d', opcoes: { particleCount: '2000' } });
  assert.equal(efetivas.particleCount, 2000);
  assert.equal(typeof efetivas.particleCount, 'number');
});

test('faixa: o documento guarda o NÚMERO mexido, e o padrão não ocupa espaço', () => {
  assert.deepEqual(opcoesAlteradas({ tipo: 'vector_field_2d', opcoes: { particleCount: '2000' } }),
    { particleCount: 2000 });
  assert.deepEqual(opcoesAlteradas({ tipo: 'vector_field_2d', opcoes: { particleCount: 1400 } }), {},
    'voltar ao padrão tira a chave do projeto.ndjson');
  // Animar é o que se MEXE: só o `false` vai para o documento.
  assert.deepEqual(opcoesAlteradas({ tipo: 'vector_field_2d', opcoes: { useStreamlines: false } }),
    { useStreamlines: false });
  assert.deepEqual(opcoesAlteradas({ tipo: 'vector_field_2d', opcoes: { useStreamlines: true } }), {});
});

test('faixa: o documento carregado é saneado (número, faixa e chave do tipo)', () => {
  assert.deepEqual(normalizarOpcoes('vector_field_2d', {
    particleCount: '2000',   // fica, como número
    trailLength: 9,          // apara no teto (0.99)
    domain: 'abc',           // lixo
    showAxisLabels: true,    // o tipo não oferece mais
    palette: 'turbo',        // paleta fora da lista
  }), { particleCount: 2000, trailLength: 0.99 });
});

test('a configuração do campo vetorial volta-e-volta pelo delta', () => {
  const escolhidas = {
    showFieldLines: false, fieldDensity: 24, useStreamlines: true, showGrid: false,
    palette: 'viridis', particleCount: 800, particleSpeed: 2.5, trailLength: 0.8,
    domain: 6, showLegend: false, powerSaveMode: false, domainXMin: '-3',
  };
  const delta = opcoesAlteradas({ tipo: 'vector_field_2d', opcoes: escolhidas });
  const efetivas = opcoesEfetivas({ tipo: 'vector_field_2d', opcoes: delta });
  for (const [chave, valor] of Object.entries(escolhidas)) {
    assert.equal(efetivas[chave], valor, `${chave} não voltou`);
  }
});
