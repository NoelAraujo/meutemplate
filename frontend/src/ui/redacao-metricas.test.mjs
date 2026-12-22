import test from 'node:test';
import assert from 'node:assert/strict';
import { htmlAlertasRedacao, converterCitacaoLonga, aplicarLista, htmlMetricasPretextual, htmlResumoDoCapitulo } from './redacao-metricas.mts';

const longa = Array.from({ length: 45 }, (_, i) => `palavra${i}`).join(' ');

function estadoFalso(blocks) {
  let n = 0; const log = [];
  return {
    blocks, log,
    checkpoint: () => log.push('cp'),
    updateDados: (id, c, v) => { blocks.find((b) => b.id === id).dados[c] = v; log.push(`up:${c}`); },
    insertBlockAt: ({ indice, tipo, dados, semHistorico }) => { assert.equal(semHistorico, true); const id = `n${++n}`; blocks.splice(indice, 0, { id, tipo, dados }); return id; },
  };
}

test('alertas desligados mostram só o interruptor; ligados listam e oferecem converter', () => {
  assert.doesNotMatch(htmlAlertasRedacao(`"${longa}"`, { ligado: false, impessoal: true }), /Converter/);
  const h = htmlAlertasRedacao(`Eu fiz: "${longa}" (SILVA, 2024).`, { ligado: true, impessoal: true });
  assert.match(h, /1ª pessoa/); assert.match(h, /data-redacao-citacao="0"/);
  assert.doesNotMatch(htmlAlertasRedacao('Eu fiz.', { ligado: true, impessoal: false }), /1ª pessoa/);
});

test('converter citação longa: parágrafo, bloco de citação e sobra viram 3 blocos, 1 checkpoint', () => {
  const e = estadoFalso([{ id: 'p', tipo: 'paragrafo', dados: { texto: `Segundo Silva: "${longa}" (SILVA, 2024). Fim.\n\nOutro parágrafo.` } }]);
  const r = converterCitacaoLonga(e, 'p', 0);
  assert.equal(r.ok, true);
  assert.deepEqual(e.blocks.map((b) => b.tipo), ['paragrafo', 'citacao', 'paragrafo']);
  assert.equal(e.blocks[0].dados.texto, 'Segundo Silva Fim.');
  assert.equal(e.blocks[1].dados.autor, '(SILVA, 2024)');
  assert.equal(e.blocks[2].dados.texto, 'Outro parágrafo.');
  assert.equal(e.log.filter((x) => x === 'cp').length, 1);
});

test('lista de siglas: gera, pede confirmação sobre texto manual e preserva descrições', () => {
  const blocks = [
    { id: 'pre', tipo: 'pretextuais-ita', dados: { siglas: 'ONU — Org. das Nações Unidas', temSiglas: false } },
    { id: 'c', tipo: 'capitulo', dados: { titulo: 'Intro' } },
    { id: 'p', tipo: 'paragrafo', dados: { texto: 'A ONU e a Organização Mundial da Saúde (OMS) atuam. A ONU decide.' } },
  ];
  const e = estadoFalso(blocks);
  assert.equal(aplicarLista(e, 'pre', 'siglas', () => false).ok, false);
  assert.equal(blocks[0].dados.siglas, 'ONU — Org. das Nações Unidas');
  const r = aplicarLista(e, 'pre', 'siglas', () => true);
  assert.equal(r.ok, true);
  assert.equal(blocks[0].dados.siglas, 'OMS — Organização Mundial da Saúde\nONU — Org. das Nações Unidas');
  assert.equal(blocks[0].dados.temSiglas, true);
  assert.equal(htmlMetricasPretextual(blocks[0], blocks), '');
  assert.match(htmlMetricasPretextual({ ...blocks[0], tipo: 'pretextuais-abnt' }, blocks), /sem definição.*ONU/);
  assert.match(htmlResumoDoCapitulo(blocks[1], blocks), /palavras/);
});
