import test from 'node:test';
import assert from 'node:assert/strict';
import * as st from './state.ts';

function montar(blocks) {
  st.carregarDocumento({ blocks, literal: false, nocite: false });
}
const bloco = (id, tipo, dados) => ({ id, tipo, dados });
const chamadas = (e) => `\\ref{${e}} \\eqref{${e}} \\autoref{${e}} \\pageref{${e}}`;

for (const [tipo, etiqueta] of [['figura', 'fig-a'], ['equacao', 'eq-a'], ['tabela', 'tab-a']]) {
  test(`renomear etiqueta de ${tipo} atualiza os 4 comandos`, () => {
    montar([
      bloco('b1', tipo, { etiqueta }),
      bloco('b2', 'paragrafo', {
        texto: chamadas(etiqueta) + ' \\ref{outra}',
        legenda: `ver ${chamadas(etiqueta)}`,
        aninhado: { lista: [`\\ref{${etiqueta}}`], x: 1 },
        _revisao_texto: `\\ref{${etiqueta}}`,
        _revisaoResposta_texto: `\\ref{${etiqueta}}`,
        outro: 'sem chamada',
      }),
    ]);
    st.updateDados('b1', 'etiqueta', 'novo');
    const d = st.doc.blocks[1].dados;
    assert.equal(d.texto, chamadas('novo') + ' \\ref{outra}');
    assert.equal(d.legenda, `ver ${chamadas('novo')}`);
    assert.equal(d.aninhado.lista[0], '\\ref{novo}');
    assert.equal(d.aninhado.x, 1);
    assert.equal(d.outro, 'sem chamada');
    assert.equal(d._revisao_texto, `\\ref{${etiqueta}}`);
    assert.equal(d._revisaoResposta_texto, `\\ref{${etiqueta}}`);
  });
}

test('subfigura de prancha atualiza chamadas', () => {
  montar([
    bloco('p1', 'prancha', { linhas: [{ id: 'l1', figura: { etiqueta: 'fig-s', imagem: '' } }] }),
    bloco('t1', 'paragrafo', { texto: '\\autoref{fig-s} e \\ref{fig-z}' }),
  ]);
  st.updateDados('p1', 'linhas.l1.figura.etiqueta', 'fig-n');
  assert.equal(st.doc.blocks[1].dados.texto, '\\autoref{fig-n} e \\ref{fig-z}');
});
