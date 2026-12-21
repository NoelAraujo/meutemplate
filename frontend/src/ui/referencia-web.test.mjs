import test from 'node:test';
import assert from 'node:assert/strict';
import { encontrarReferenciaExistente, normalizarUrlReferencia } from './referencia-web.mts';

test('normalizarUrlReferencia ignora barra final, fragmento, utm e escapes LaTeX', () => {
  const a = normalizarUrlReferencia('https://G1.Globo.com/mundo/noticia/2026/12/21/reforma.ghtml/?utm_source=x#topo');
  const b = normalizarUrlReferencia('https://g1.globo.com/mundo/noticia/2026/12/21/reforma.ghtml');
  assert.equal(a, b);

  const c = normalizarUrlReferencia('https://exemplo.org/artigo\\_1?a=1\\&b=2');
  const d = normalizarUrlReferencia('https://exemplo.org/artigo_1?b=2&a=1');
  assert.equal(c, d);
});

test('encontrarReferenciaExistente reaproveita por URL, DOI, chave ou título+ano', () => {
  const blocos = [
    {
      tipo: 'referencia',
      dados: {
        chave: 'Richard2026',
        bibtex: '@misc{Richard2026, author={Richard Kim}, title={O que a reforma revela}, year={2026}, url={https://g1.globo.com/mundo/reforma\\_kim.ghtml}}',
      },
    },
    {
      tipo: 'referencia',
      dados: {
        chave: 'Silva2025',
        titulo: 'Análise de Grafos Hierárquicos',
        ano: '2025',
        doi: '10.1234/grafos.2025',
      },
    },
  ];

  // Mesmo link (com utm e barra final) reaproveita Richard2026
  assert.equal(
    encontrarReferenciaExistente(blocos, { url: 'https://g1.globo.com/mundo/reforma_kim.ghtml/?utm_medium=social' }),
    'Richard2026',
  );
  // Mesmo DOI com prefixo https://doi.org/ reaproveita Silva2025
  assert.equal(
    encontrarReferenciaExistente(blocos, { doi: 'https://doi.org/10.1234/GRAFOS.2025' }),
    'Silva2025',
  );
  // Mesmo título + ano (sem acentos, com chave diferente) reaproveita Silva2025
  assert.equal(
    encontrarReferenciaExistente(blocos, { chave: 'outra2025', titulo: 'Analise de Grafos Hierarquicos', ano: '2025' }),
    'Silva2025',
  );
  // Obra diferente retorna null
  assert.equal(
    encontrarReferenciaExistente(blocos, { chave: 'Nova2026', url: 'https://outro.org/x', titulo: 'Outro estudo completo', ano: '2026' }),
    null,
  );
});
