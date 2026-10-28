import test from 'node:test';
import assert from 'node:assert/strict';
import { CATALOGO } from '../blocks/catalogo.mts';
import { gerarSchema } from './schema.mts';

const schema = gerarSchema();
const ramosDeBloco = schema.oneOf.filter((ramo) => ramo.properties?.T);

test('schema tem um ramo NDJSON por tipo, com a chave T correta', () => {
  assert.equal(ramosDeBloco.length, CATALOGO.length);
  for (const tipo of CATALOGO) {
    const ramo = ramosDeBloco.find(({ properties }) => properties.T.const === (tipo.chaveCurta ?? tipo.tipo));
    assert.ok(ramo, tipo.tipo);
  }
  const cabecalho = schema.oneOf.find((ramo) => ramo.properties?.f);
  assert.ok(cabecalho);
  assert.deepEqual(cabecalho.required, ['f', 'v', 'l', 'n', 'p', 'm']);
  // Aceita o cabeçalho novo e o antigo (projetos salvos antes da renomeação).
  assert.deepEqual(cabecalho.properties.f.enum, ['meutemplate/ndjson/1', 'artbook/ndjson/1']);
});

test('required de cada ramo de dados corresponde aos campos obrigatórios do catálogo', () => {
  for (const tipo of CATALOGO) {
    const ramo = ramosDeBloco.find(({ properties }) => properties.T.const === (tipo.chaveCurta ?? tipo.tipo));
    assert.deepEqual(ramo.properties.d.required,
      tipo.campos.filter(({ obrigatorio }) => obrigatorio).map(({ chave }) => chave), tipo.tipo);
  }
});

function validar(valor, esquema) {
  if (esquema.oneOf) return esquema.oneOf.filter((ramo) => validar(valor, ramo)).length === 1;
  if (esquema.const !== undefined && valor !== esquema.const) return false;
  if (esquema.anyOf) return esquema.anyOf.some((ramo) => validar(valor, ramo));
  if (esquema.enum && !esquema.enum.includes(valor)) return false;
  if (esquema.type === 'object') {
    if (!valor || typeof valor !== 'object' || Array.isArray(valor)) return false;
    if ((esquema.required ?? []).some((chave) => !Object.hasOwn(valor, chave))) return false;
    const propriedades = esquema.properties ?? {};
    if (esquema.additionalProperties === false && Object.keys(valor).some((chave) => !Object.hasOwn(propriedades, chave))) return false;
    return Object.entries(propriedades).every(([chave, sub]) => !Object.hasOwn(valor, chave) || validar(valor[chave], sub));
  }
  if (esquema.type === 'array') return Array.isArray(valor) && valor.every((item) => validar(item, esquema.items));
  if (esquema.type === 'string') return typeof valor === 'string' && (esquema.minLength === undefined || valor.length >= esquema.minLength);
  if (esquema.type === 'boolean') return typeof valor === 'boolean';
  if (esquema.type === 'integer') return Number.isInteger(valor);
  if (esquema.type === 'number') return typeof valor === 'number' && Number.isFinite(valor);
  if (esquema.type === 'null') return valor === null;
  return true;
}

test('blocos montados com defaults passam no schema mínimo', () => {
  for (const tipo of CATALOGO) {
    const linha = { i: 'b12345678', T: tipo.chaveCurta ?? tipo.tipo, d: structuredClone(tipo.defaults) };
    assert.equal(validar(linha, schema), true, tipo.tipo);
  }
});

test('estilo do espaço de resposta usa as opções declaradas no catálogo', () => {
  const ramo = ramosDeBloco.find(({ properties }) => properties.T.const === 'R');
  const estilo = ramo.properties.d.properties.estilo;
  assert.deepEqual(estilo.enum, ['linhas', 'quadriculado', 'caixa']);
  assert.equal(ramo.properties.d.required.includes('estilo'), false, 'projetos antigos não tinham este campo');
  assert.equal(validar({ i: 'b12345678', T: 'R', d: { rotulo: 'Resposta', linhas: '6' } }, ramo), true);
  for (const valor of estilo.enum) {
    assert.equal(validar({ i: 'b12345678', T: 'R', d: { rotulo: 'Resposta', linhas: '6', estilo: valor } }, ramo), true);
  }
  assert.equal(validar({ i: 'b12345678', T: 'R', d: { rotulo: 'Resposta', linhas: '6', estilo: 'fantasma' } }, ramo), false);
});

test('schema mínimo rejeita campo inventado e tipo de dado incorreto', () => {
  const ramo = ramosDeBloco.find(({ properties }) => properties.T.const === 'p');
  assert.equal(validar({ i: 'b12345678', T: 'p', d: { texto: 'ok', estilo: 'inventado' } }, ramo), false);
  assert.equal(validar({ i: 'b12345678', T: 'p', d: { texto: { x: 1 } } }, ramo), false);
});

test('schema aceita as marcações do material em todo bloco comum', () => {
  const paragrafo = ramosDeBloco.find(({ properties }) => properties.T.const === 'p');
  assert.deepEqual(validar({
    i: 'b12345678', T: 'p',
    d: { texto: 'ok', _papel: 'resolucao', _grupo: 'exercicio-banquete', _oculto: false },
  }, paragrafo), true);
  assert.equal(validar({ i: 'b12345678', T: 'p', d: { texto: 'ok', _papel: 'resposta' } }, paragrafo), false);
  assert.equal(validar({ i: 'b12345678', T: 'p', d: { texto: 'ok', _oculto: 'sim' } }, paragrafo), false);
  assert.equal(validar({ i: 'b12345678', T: 'p', d: { texto: 'ok', _grupo: 3 } }, paragrafo), false);
  // O pré-textual é estrutural: não é peça de exercício nem se oculta.
  const ita = ramosDeBloco.find(({ properties }) => properties.T.const === 'I');
  assert.equal(Object.hasOwn(ita.properties.d.properties, '_papel'), false);
  assert.equal(Object.hasOwn(ita.properties.d.properties, '_grupo'), false);
  assert.equal(Object.hasOwn(ita.properties.d.properties, '_oculto'), false);
});

test('schema da prancha valida os formatos imagem, equação, TikZ e gráfico', () => {
  const ramo = ramosDeBloco.find(({ properties }) => properties.T.const === 'P');
  const figura = ramo.properties.d.properties.linhas.items.properties.figura;
  const parte = (tipo, extras = {}) => {
    const d = structuredClone(CATALOGO.find((item) => item.tipo === 'prancha').defaults);
    d.linhas = [{ id: 'l1', codigo: null, figura: { tipo, legendaFigura: 'Parte', credito: 'Autoria Própria', etiqueta: 'fig:parte', ...extras } }];
    return { i: 'b12345678', T: 'P', d };
  };
  for (const linha of [
    parte('imagem', { imagem: 'imagens/parte.png' }),
    parte('equacao', { equacaoLatex: 'x^2+y^2=1' }),
    parte('tikz', { imagem: 'imagens/tikz.png', tikz: String.raw`\begin{tikzpicture}\end{tikzpicture}` }),
    parte('grafico', { equacaoLatex: 'z=x^2-y^2', grafico: { tipo: 'contour_map', altura: 60, opcoes: { showGrid: true } } }),
  ]) assert.equal(validar(linha, ramo), true, linha.d.linhas[0].figura.tipo);
  assert.equal(validar(parte('grafico', { equacaoLatex: 'z=x^2-y^2', grafico: { tipo: 'inventado' } }), ramo), false);
  assert.equal(validar(parte('grafico', { equacaoLatex: 'z=x^2-y^2', grafico: { tipo: 'contour_map', opcoes: { enforce1to1: false } } }), ramo), true);
  assert.equal(validar(parte('grafico', { equacaoLatex: 'z=x^2-y^2', grafico: { tipo: 'contour_map', opcoes: { enforce1to1: 'false' } } }), ramo), false);
  assert.equal(validar({ id: 'l1', figura: null, codigo: {} }, ramo.properties.d.properties.linhas.items), true);
  assert.equal(validar({}, figura), true);
});
