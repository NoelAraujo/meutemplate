import test from 'node:test';
import assert from 'node:assert/strict';
import { ACOES_INLINE, calcularEstatisticasTexto, htmlBarraSintaxe } from './inspetor-stats.mts';

test('estatísticas contam o texto sem delimitadores e aceitam acentos', () => {
  assert.deepEqual(calcularEstatisticasTexto('**Árvore** e *coração*.'), {
    palavras: 3, caracteres: 17, tempoFormatado: '~1 s',
  });
  assert.deepEqual(calcularEstatisticasTexto(''), {
    palavras: 0, caracteres: 0, tempoFormatado: '0 s',
  });
});

test('tempo de leitura muda para minutos em textos longos', () => {
  const stats = calcularEstatisticasTexto(Array(200).fill('palavra').join(' '));
  assert.equal(stats.palavras, 200);
  assert.equal(stats.tempoFormatado, '~1 min');
});

test('atalhos usam a sintaxe que o editor interpreta', () => {
  const nota = ACOES_INLINE.find((acao) => acao.id === 'nota');
  const cite = ACOES_INLINE.find((acao) => acao.id === 'cite');
  assert.equal(nota!.prefixo + nota!.exemplo + nota!.sufixo, '~nota~');
  assert.equal(cite!.prefixo + cite!.exemplo + cite!.sufixo, '\\cite{chave}');
  assert.match(htmlBarraSintaxe(), /data-ins-acao="equacao"/);
});
