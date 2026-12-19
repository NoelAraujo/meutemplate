// filepath: web/src/ui/listas-plano.test.mjs
//
// O núcleo do plano da árvore da lista é puro: dá para provar inteiro no Node,
// sem DOM. Os dados são sintéticos — blocos, linhas de prancha e a árvore que
// `coletarArvore` montaria a partir do DOM.
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  idSeguido, planejarArvore, reordenarLocal, subirEscada,
} from './listas-plano.mts';
import { TIPO_BLOCO } from '../constants.ts';
import { MODELO } from '../blocks/prancha.mts';

// ---------------------------------------------------------------------------
// Helpers de dados sintéticos
// ---------------------------------------------------------------------------

const bloco = (id, tipo = TIPO_BLOCO.PARAGRAFO, dados = {}) => ({ id, tipo, dados });

/** Uma árvore vazia, com os campos que o teste não usa nos default. */
const arvore = (extra = {}) => ({
  fluxo: [], pranchas: [], referencias: [], gruposPosTextuais: [], gruposDoFluxo: [],
  ...extra,
});

const contador = (prefixo = 'novo') => {
  let n = 0;
  return () => `${prefixo}${++n}`;
};

const linhaFigura = (id, legenda = '') => ({
  id,
  figura: { tipo: 'imagem', imagem: 'imagens/a.png', legendaFigura: legenda, credito: '', etiqueta: '' },
  codigo: null,
});

const linhaCodigo = (id, codigo = 'x = 1') => ({
  id,
  figura: null,
  codigo: { linguagem: 'julia', codigo, creditoPrograma: '' },
});

const linhaDupla = (id) => ({
  id,
  figura: { tipo: 'imagem', imagem: 'imagens/a.png', legendaFigura: 'Figura e código', credito: '', etiqueta: '' },
  codigo: { linguagem: 'julia', codigo: 'println(1)', creditoPrograma: '' },
});

const prancha = (id, linhas = [], modelo = MODELO.LIVRE) =>
  bloco(id, TIPO_BLOCO.PRANCHA, { modelo, linhas });

const idsDe = (blocos) => blocos.map((b) => b.id);

const linhasDaPrancha = (b) => (b.dados.linhas || []).map((l) => l.id);

// ---------------------------------------------------------------------------
// Reordenação
// ---------------------------------------------------------------------------

test('reordenação simples: a ordem do fluxo manda e a seleção não muda', () => {
  const blocos = [bloco('a'), bloco('b'), bloco('c')];
  const plano = planejarArvore({
    blocos,
    arvore: arvore({ fluxo: [{ id: 'c' }, { id: 'a' }, { id: 'b' }] }),
    selecao: 'b',
    novosIds: contador(),
  });
  assert.deepEqual(idsDe(plano.blocks), ['c', 'a', 'b']);
  assert.equal(plano.selecao, 'b');
  assert.equal(plano.celula, null);
  assert.equal(plano.seguir, null);
  // O documento de entrada não é mutado.
  assert.deepEqual(idsDe(blocos), ['a', 'b', 'c']);
});

test('reordenação com referências no fim: referências não caem no meio do texto', () => {
  const blocos = [bloco('ref1', TIPO_BLOCO.REFERENCIA), bloco('a'), bloco('ref2', TIPO_BLOCO.REFERENCIA), bloco('b')];
  const plano = planejarArvore({
    blocos,
    arvore: arvore({
      fluxo: [{ id: 'b' }, { id: 'a' }],
      referencias: ['ref2', 'ref1'],
    }),
    selecao: null,
    novosIds: contador(),
  });
  assert.deepEqual(idsDe(plano.blocks), ['b', 'a', 'ref2', 'ref1']);
});

test('pré-textuais ficam na frente e o que não está na árvore vai ao fim', () => {
  const blocos = [bloco('a'), bloco('pre', TIPO_BLOCO.PRETEXTUAIS_ITA), bloco('b')];
  const plano = planejarArvore({
    blocos,
    arvore: arvore({ fluxo: [{ id: 'b' }, { id: 'a' }] }),
    selecao: null,
    novosIds: contador(),
  });
  assert.deepEqual(idsDe(plano.blocks), ['pre', 'b', 'a']);
});

test('reordenarLocal: ids repetidos/desconhecidos são ignorados e o resto vai ao fim', () => {
  const blocos = [bloco('a'), bloco('b'), bloco('c')];
  assert.deepEqual(idsDe(reordenarLocal(blocos, ['c', 'x', 'a', 'c'])), ['c', 'a', 'b']);
});

// ---------------------------------------------------------------------------
// Conversão de célula em bloco(s)
// ---------------------------------------------------------------------------

test('célula solta no fluxo vira bloco(s): figura e código viram dois blocos na ordem', () => {
  const dupla = linhaDupla('ldupla');
  const pr = prancha('pr', [dupla]);
  const blocos = [bloco('a'), pr, bloco('b')];
  const plano = planejarArvore({
    blocos,
    arvore: arvore({
      fluxo: [{ id: 'a' }, { id: 'pr' }, { linha: 'ldupla' }, { id: 'b' }],
      pranchas: [{ dona: 'pr', itens: [] }],
    }),
    selecao: 'a',
    novosIds: contador(),
    arrastado: { linha: 'ldupla' },
  });
  assert.deepEqual(idsDe(plano.blocks), ['a', 'pr', 'novo1', 'novo2', 'b']);
  const figura = plano.blocks.find((b) => b.id === 'novo1');
  const codigo = plano.blocks.find((b) => b.id === 'novo2');
  assert.equal(figura.tipo, TIPO_BLOCO.FIGURA);
  assert.equal(codigo.tipo, TIPO_BLOCO.CODIGO);
  // A linha saiu da prancha; a cópia do plano mudou, a entrada não.
  assert.deepEqual(plano.blocks.find((b) => b.id === 'pr').dados.linhas, []);
  assert.deepEqual(linhasDaPrancha(pr), ['ldupla']);
  // O bloco novo (o último) nasce selecionado, como no insertBlockAt.
  assert.equal(plano.selecao, 'novo2');
  assert.equal(plano.celula, null);
  // A folha acompanha o primeiro bloco novo da linha.
  assert.equal(plano.seguir, 'novo1');
});

test('célula de figura solta no fluxo vira um bloco de figura com os dados da célula', () => {
  const pr = prancha('pr', [linhaFigura('lf', 'Legenda da figura')]);
  const plano = planejarArvore({
    blocos: [pr, bloco('a')],
    arvore: arvore({
      fluxo: [{ id: 'pr' }, { id: 'a' }, { linha: 'lf' }],
      pranchas: [{ dona: 'pr', itens: [] }],
    }),
    selecao: 'a',
    novosIds: contador(),
  });
  assert.deepEqual(idsDe(plano.blocks), ['pr', 'a', 'novo1']);
  const novo = plano.blocks[2];
  assert.equal(novo.tipo, TIPO_BLOCO.FIGURA);
  assert.equal(novo.dados.legenda, 'Legenda da figura');
  assert.equal(novo.dados.imagem, 'imagens/a.png');
});

// ---------------------------------------------------------------------------
// Movimento e remoção de linhas nas pranchas
// ---------------------------------------------------------------------------

test('movimento de célula entre pranchas: cada sublista refaz as linhas na ordem do DOM', () => {
  const l1 = linhaFigura('l1');
  const l2 = linhaFigura('l2');
  const prA = prancha('prA', [l1, l2]);
  const prB = prancha('prB', []);
  const plano = planejarArvore({
    blocos: [bloco('a'), prA, prB, bloco('b')],
    arvore: arvore({
      fluxo: [{ id: 'a' }, { id: 'prA' }, { id: 'prB' }, { id: 'b' }],
      pranchas: [
        { dona: 'prA', itens: [{ linha: 'l2' }] },
        { dona: 'prB', itens: [{ linha: 'l1' }] },
      ],
    }),
    selecao: 'a',
    novosIds: contador(),
  });
  assert.deepEqual(linhasDaPrancha(plano.blocks.find((b) => b.id === 'prA')), ['l2']);
  assert.deepEqual(linhasDaPrancha(plano.blocks.find((b) => b.id === 'prB')), ['l1']);
  // Mover uma linha entre pranchas não é bloco que virou célula: sem painel novo.
  assert.equal(plano.celula, null);
  // As entradas originais não foram alteradas.
  assert.deepEqual(linhasDaPrancha(prA), ['l1', 'l2']);
  assert.deepEqual(linhasDaPrancha(prB), []);
});

test('remoção de linha da prancha: quem não está na sublista fica de fora', () => {
  const pr = prancha('pr', [linhaFigura('l1'), linhaFigura('l2')]);
  const plano = planejarArvore({
    blocos: [pr],
    arvore: arvore({
      fluxo: [{ id: 'pr' }],
      pranchas: [{ dona: 'pr', itens: [{ linha: 'l1' }] }],
    }),
    selecao: null,
    novosIds: contador(),
  });
  assert.deepEqual(linhasDaPrancha(plano.blocks[0]), ['l1']);

  const vazia = planejarArvore({
    blocos: [prancha('pr', [linhaFigura('l1')])],
    arvore: arvore({ fluxo: [{ id: 'pr' }], pranchas: [{ dona: 'pr', itens: [] }] }),
    selecao: null,
    novosIds: contador(),
  });
  assert.deepEqual(linhasDaPrancha(vazia.blocks[0]), []);
});

// ---------------------------------------------------------------------------
// Subida de escada de modelo
// ---------------------------------------------------------------------------

test('subida de escada: prancha com mais figuras sobe até o primeiro modelo que comporta', () => {
  const pr = prancha('pr', [linhaFigura('l1'), linhaFigura('l2')], MODELO.UNICA);
  const plano = planejarArvore({
    blocos: [pr],
    arvore: arvore({
      fluxo: [{ id: 'pr' }],
      pranchas: [{ dona: 'pr', itens: [{ linha: 'l1' }, { linha: 'l2' }] }],
    }),
    selecao: null,
    novosIds: contador(),
  });
  assert.equal(plano.blocks[0].dados.modelo, MODELO.DUAS);
  assert.equal(pr.dados.modelo, MODELO.UNICA, 'a entrada não muda');
});

test('subida de escada: modelo que já comporta ou não tem limite não muda', () => {
  const duas = prancha('p1', [linhaFigura('l1'), linhaFigura('l2')], MODELO.DUAS);
  const livre = prancha('p2', [linhaFigura('l1'), linhaFigura('l2')], MODELO.LIVRE);
  const plano = planejarArvore({
    blocos: [duas, livre],
    arvore: arvore({
      fluxo: [{ id: 'p1' }, { id: 'p2' }],
      pranchas: [
        { dona: 'p1', itens: [{ linha: 'l1' }, { linha: 'l2' }] },
        { dona: 'p2', itens: [{ linha: 'l1' }, { linha: 'l2' }] },
      ],
    }),
    selecao: null,
    novosIds: contador(),
  });
  assert.equal(plano.blocks.find((b) => b.id === 'p1').dados.modelo, MODELO.DUAS);
  assert.equal(plano.blocks.find((b) => b.id === 'p2').dados.modelo, MODELO.LIVRE);

  // A função pura isolada também não mexe no que já comporta.
  const p3 = prancha('p3', [linhaFigura('l1'), linhaFigura('l2')], MODELO.UNICA);
  subirEscada(p3);
  assert.equal(p3.dados.modelo, MODELO.DUAS);
  subirEscada(p3);
  assert.equal(p3.dados.modelo, MODELO.DUAS);
});

// ---------------------------------------------------------------------------
// Seleção final
// ---------------------------------------------------------------------------

test('seleção final: bloco que vira célula passa a seleção ao vizinho que sobrou', () => {
  const fig = bloco('fig', TIPO_BLOCO.FIGURA, { imagem: 'imagens/a.png', legenda: '', credito: '', etiqueta: '' });
  const plano = planejarArvore({
    blocos: [bloco('a'), fig, bloco('b'), prancha('pr')],
    arvore: arvore({
      fluxo: [{ id: 'a' }, { id: 'pr' }, { id: 'b' }],
      pranchas: [{ dona: 'pr', itens: [{ id: 'fig' }] }],
    }),
    selecao: 'fig',
    novosIds: contador(),
  });
  assert.deepEqual(idsDe(plano.blocks), ['a', 'pr', 'b']);
  assert.equal(plano.selecao, 'b');
  assert.equal(plano.celula.id, 'pr');
  assert.equal(plano.celula.tipo, 'figura');

  // Quando o bloco era o último, a seleção cai no anterior.
  const ultimo = planejarArvore({
    blocos: [prancha('pr'), bloco('a'), fig],
    arvore: arvore({
      fluxo: [{ id: 'pr' }, { id: 'a' }],
      pranchas: [{ dona: 'pr', itens: [{ id: 'fig' }] }],
    }),
    selecao: 'fig',
    novosIds: contador(),
  });
  assert.equal(ultimo.selecao, 'a');
});

// ---------------------------------------------------------------------------
// idSeguido
// ---------------------------------------------------------------------------

test('idSeguido: prancha dona, primeiro bloco novo da linha ou o próprio id', () => {
  const novos = new Map([['linha', ['novo1', 'novo2']]]);
  assert.equal(idSeguido(null, novos), null);
  assert.equal(idSeguido({ dona: 'pr', linha: 'linha', id: 'b1' }, novos), 'pr');
  assert.equal(idSeguido({ linha: 'linha', id: 'b1' }, novos), 'novo1');
  assert.equal(idSeguido({ linha: 'outra' }, novos), null);
  assert.equal(idSeguido({ id: 'b1' }, novos), 'b1');
  assert.equal(idSeguido({}, novos), null);
  // O arrastado que entra na prancha faz a folha seguir a prancha dona.
  assert.equal(idSeguido({ dona: 'prB', id: 'b1' }, novos), 'prB');
});

// ---------------------------------------------------------------------------
// Destino pós-textual
// ---------------------------------------------------------------------------

test('destino pós-textual: grupo pós-textual marca, grupo comum limpa o destino antigo', () => {
  const destino = { id: 'pt1', campo: 'conteudoApendice', grupo: 'apendice', letra: 'A', tipoElemento: 'apendice' };
  const antigo = { id: 'velho', campo: 'conteudoAnexo', grupo: 'anexo', letra: 'B', tipoElemento: 'anexo' };
  const r1 = bloco('r1');
  const r2 = bloco('r2', TIPO_BLOCO.PARAGRAFO, { _posTextual: antigo });
  const plano = planejarArvore({
    blocos: [r2, r1],
    arvore: arvore({
      fluxo: [{ id: 'r2' }, { id: 'r1' }],
      gruposPosTextuais: [{ destino, ids: ['r1'] }],
      gruposDoFluxo: [['r2']],
    }),
    selecao: null,
    novosIds: contador(),
  });
  assert.deepEqual(plano.blocks.find((b) => b.id === 'r1').dados._posTextual, {
    id: 'pt1', campo: 'conteudoApendice', grupo: 'apendice', letra: 'A', tipoElemento: 'apendice',
  });
  assert.equal(plano.blocks.find((b) => b.id === 'r2').dados._posTextual, undefined);
  // A cópia do plano limpou; o documento de entrada continua com o destino antigo.
  assert.deepEqual(r2.dados._posTextual, antigo);
});
