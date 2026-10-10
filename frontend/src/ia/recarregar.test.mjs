import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultsDoTipo } from '../blocks/catalogo.mts';
import { paraNDJSON } from '../projeto.mts';
import { decidirRecarga, perfilDoArquivo } from './recarregar.mts';

let proximo = 0;
const contexto = (perfil = 'artbook') => ({ perfil, novoId: () => `b${String(++proximo).padStart(8, '0')}` });

test('arquivo válido é aberto diretamente', () => {
  const texto = paraNDJSON({ blocks: [{ id: 'p1', tipo: 'paragrafo', dados: { texto: 'texto válido' } }] });
  const resultado = decidirRecarga(texto, contexto());
  assert.equal(resultado.tipo, 'direto');
  if (resultado.tipo === 'direto') assert.equal(resultado.doc.blocks[0].id, 'p1');
});

test('arquivo recuperável repara id ausente e alias de tipo', () => {
  const texto = [
    JSON.stringify({ f: 'artbook/ndjson/1', v: 4, l: false, n: false, p: { id: 'artbook', versao: 1 }, m: {} }),
    JSON.stringify({ tipo: 'paragrafo', dados: { texto: 'novo' } }),
    JSON.stringify({ id: 'p2', tipo: 'paragraph', dados: { texto: 'existente' } }),
  ].join('\n');
  const resultado = decidirRecarga(texto, contexto());
  assert.equal(resultado.tipo, 'reparo');
  if (resultado.tipo === 'reparo') {
    assert.equal(resultado.blocos.length, 2);
    assert.ok(resultado.reparos.some(({ codigo }) => codigo === 'N4-id-ausente'));
    assert.ok(resultado.reparos.some(({ codigo }) => codigo === 'N2-alias'));
  }
});

test('arquivo cortado falha com X7 e instrução acionável', () => {
  const resultado = decidirRecarga('{"id":"p1","tipo":"paragrafo","dados":{"texto":"cortado"', contexto());
  assert.equal(resultado.tipo, 'falha');
  if (resultado.tipo === 'falha') {
    const truncado = resultado.problemas.find(({ codigo }) => codigo === 'cortada');
    assert.ok(truncado);
    assert.ok(truncado.paraIA);
  }
});

test('arquivo irrecuperável não oferece substituição e preserva o documento atual', () => {
  const documentoAtual = Object.freeze({
    literal: false,
    nocite: false,
    estilo: Object.freeze({ id: 'artbook', versao: 1 }),
    metadadosAcademicos: Object.freeze({ titulo: 'Rascunho atual' }),
    blocks: Object.freeze([
      Object.freeze({ id: 'atual-1', tipo: 'paragrafo', dados: Object.freeze({ texto: 'conteúdo salvo na tela' }) }),
    ]),
  });
  const snapshot = structuredClone(documentoAtual);
  const textoIrrecuperavel = [
    JSON.stringify({ f: 'artbook/ndjson/1', v: 4, l: false, n: false, p: { id: 'artbook', versao: 1 }, m: {} }),
    JSON.stringify({ id: 'ruim-1', tipo: 'tipo-que-nao-existe', dados: {} }),
  ].join('\n');

  const resultado = decidirRecarga(textoIrrecuperavel, contexto());

  assert.equal(resultado.tipo, 'falha');
  assert.equal('doc' in resultado, false);
  assert.equal('blocos' in resultado, false);
  assert.strictEqual(documentoAtual.blocks[0].dados.texto, 'conteúdo salvo na tela');
  assert.deepEqual(documentoAtual, snapshot);
});

test('cabeçalho de outro perfil gera N13 sem alterar o perfil do documento', () => {
  const texto = [
    JSON.stringify({ f: 'artbook/ndjson/1', v: 4, l: false, n: false, p: { id: 'tg-ita', versao: 1 }, m: {} }),
    JSON.stringify({ id: 'p1', tipo: 'paragrafo', dados: { texto: 'texto' } }),
  ].join('\n');
  const resultado = decidirRecarga(texto, contexto('artbook'));
  assert.equal(resultado.tipo, 'reparo');
  if (resultado.tipo === 'reparo') {
    assert.ok(resultado.avisos.some(({ codigo }) => codigo === 'N13-perfil-ignorado'));
    assert.equal(resultado.blocos[0].tipo, 'paragrafo');
  }
});

test('o template do arquivo vem do cabeçalho; sem cabeçalho legível, null', () => {
  const unip = paraNDJSON({ versao: 4, estilo: { id: 'tcc-unip', versao: 1 }, blocks: [] });
  assert.equal(perfilDoArquivo(unip), 'tcc-unip');
  assert.equal(perfilDoArquivo('\n\n' + unip), 'tcc-unip');
  assert.equal(perfilDoArquivo('{"f":"artbook/ndjson/1"}'), null);
  assert.equal(perfilDoArquivo('{cortado'), null);
  assert.equal(perfilDoArquivo(''), null);
});

test('projeto de outro template abre direto quando o contexto é o template do próprio arquivo', () => {
  const texto = paraNDJSON({ versao: 4, estilo: { id: 'tcc-unip', versao: 1 }, blocks: [
    { id: 'u1', tipo: 'pretextuais-unip', dados: {} },
    { id: 'p1', tipo: 'paragrafo', dados: { texto: 'olá' } },
  ] });
  assert.equal(decidirRecarga(texto, contexto(perfilDoArquivo(texto))).tipo, 'direto');
  // Recarregar o MESMO projeto com outro template na tela continua passando pela revisão.
  assert.notEqual(decidirRecarga(texto, contexto('artbook')).tipo, 'direto');
});

test('arquivo que abre mas tem LaTeX com barra comida vai para a revisão, já consertado', () => {
  const linha = JSON.stringify({ i: 'e1', T: 'e', d: { latex: '\frac{a}{b}' } });
  const texto = paraNDJSON({ versao: 4, blocks: [] }) + linha + '\n';
  const resultado = decidirRecarga(texto, contexto());
  assert.equal(resultado.tipo, 'reparo');
  if (resultado.tipo === 'reparo') {
    assert.equal(resultado.blocos[0].dados.latex, '\\frac{a}{b}');
    assert.ok(resultado.reparos.some(({ codigo }) => codigo === 'N21-barra-latex'));
  }
});

test('reparo de LaTeX preserva tabela no apêndice UNIP ao recarregar projeto inteiro', () => {
  const destino = { id: 'pre1', campo: 'conteudoApendice', grupo: '__apendice-unip', letra: 'A', tipoElemento: 'apendice' };
  const texto = paraNDJSON({ versao: 4, estilo: { id: 'tcc-unip', versao: 1 }, blocks: [
    { id: 'pre1', tipo: 'pretextuais-unip', dados: { temApendice: true, tituloApendice: 'Arquiteturas' } },
    { id: 't1', tipo: 'tabela', dados: { tabela: { linhas: [['Modelo', 'Uso'], ['RISC', 'Embarcado']] }, _posTextual: destino } },
    { id: 'e1', tipo: 'equacao', dados: { latex: '\frac{1}{2}' } },
  ] });
  const resultado = decidirRecarga(texto, contexto('tcc-unip'));
  assert.equal(resultado.tipo, 'reparo');
  assert.equal(resultado.erros.length, 0);
  assert.deepEqual(resultado.blocos.find(b => b.id === 't1').dados._posTextual, destino);
  assert.equal(resultado.blocos.find(b => b.id === 'e1').dados.latex, '\\frac{1}{2}');
});

test('recarga direta preserva UNIP no perfil Artbook e sinaliza incompatibilidade', () => {
  const dados = defaultsDoTipo('pretextuais-unip');
  const blocks = [
    { id: 'u1', tipo: 'pretextuais-unip', dados },
    { id: 'p1', tipo: 'paragrafo', dados: { texto: 'Texto editável.' } },
  ];
  const texto = paraNDJSON({ versao: 4, estilo: { id: 'artbook', versao: 1 }, metadadosAcademicos: {}, blocks });
  const r = decidirRecarga(texto, contexto());
  assert.equal(r.tipo, 'direto');
  assert.deepEqual(r.doc.blocks, blocks);
  assert.equal(r.avisos[0].codigo, 'tipo_fora_do_perfil');
  for (const invalido of [texto + '{inválido}', texto + JSON.stringify({ i: 'p1', T: 'p', d: { texto: 'Duplicado' } }), texto + JSON.stringify({ i: 'x', T: 'nao-existe', d: {} })]) {
    assert.equal(decidirRecarga(invalido, contexto()).tipo, 'falha');
  }
});
