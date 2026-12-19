import test from 'node:test';
import assert from 'node:assert/strict';
import { instalarDomFalso } from '../test-dom.mts';
import { resolverFigurasCompiladas } from './imagens.mts';

instalarDomFalso();
const { paginar } = await import('../paginar.ts');
const { blocks } = await import('../blocks/registry.ts');

test('uma figura expandida por macro respeita a pasta e a página do PDF', () => {
  const pdf = new TextEncoder().encode('%PDF-1.5');
  const arquivos = new Map([['a/img.pdf', pdf], ['b/img.pdf', pdf.slice()]]);
  const assets = {};
  const resolver = resolverFigurasCompiladas(arquivos, 'a/main.tex', assets);
  assert.equal(resolver('img.pdf'), 'a/img.pdf');
  const segunda = resolver('img.pdf', 2);
  assert.notEqual(segunda, 'a/img.pdf');
  assert.equal(assets[segunda].paginaPdf, 2);
  assert.equal(assets[segunda].dados, pdf);
  assert.equal(resolverFigurasCompiladas(arquivos, 'main.tex', assets)('img.pdf'), null);
});

test('inserir bloco preserva folhas vazias e coordenadas da compilação', () => {
  const resultado = paginar({
    metadadosAcademicos: { folhasLatex: '3' },
    blocks: [
      { id: 'a', tipo: 'paragrafo', dados: { texto: 'Original', posLatex: { pagina: 2, x: 54, y: 70, size: 10 } } },
      { id: 'b', tipo: 'paragrafo', dados: { texto: 'Novo' } },
    ],
  }, blocks, { composicao: 'pagina-limpa' });
  assert.equal(resultado.paginas.length, 4);
  assert.equal(resultado.paginas[0].htmlLatex, '');
  assert.match(resultado.paginas[2].htmlLatex, /left:54pt.*Original/);
  assert.equal(resultado.paginas[3].numero, 4);
});
