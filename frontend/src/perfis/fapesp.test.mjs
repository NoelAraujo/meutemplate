import test from 'node:test';
import assert from 'node:assert/strict';
import { instalarDomFalso } from '../test-dom.mts';
instalarDomFalso();
const { pretextuaisFapesp } = await import('../blocks/registry/blocos/pretextuais-fapesp.ts');
const { catalogoPadrao } = await import('./documento.mts');

const b = { id: 'fapesp1', tipo: 'pretextuais-fapesp', dados: { ...pretextuaisFapesp.defaults, titulo: '<script>Teste</script>', tituloIngles: 'Research', resumo: 'Resumo', abstract: 'Abstract' } };
test('Regular gera duas folhas, bolsas uma, e conteúdo é escapado', () => {
  const regular = pretextuaisFapesp.fatias(b, { documento: { estilo: { id: 'fapesp-regular' } } });
  assert.equal(regular.length, 2);
  assert.match(regular[0].paginaEspecial.html, /&lt;script&gt;/);
  assert.match(regular[1].paginaEspecial.html, /Research/);
  assert.equal(pretextuaisFapesp.fatias(b, { documento: { estilo: { id: 'fapesp-bolsas' } } }).length, 1);
  assert.equal(pretextuaisFapesp.fatias(b, { documento: { estilo: { id: 'artbook' } } }).length, 0);
});
test('exportação Regular inclui os dois resumos; bolsas inclui candidato', () => {
  assert.match(pretextuaisFapesp.toTeX(b, { perfil: 'fapesp-regular' }), /section\*\{Abstract\}/);
  assert.doesNotMatch(pretextuaisFapesp.toTeX(b, { perfil: 'fapesp-bolsas' }), /section\*\{Abstract\}/);
  // Rótulo da folha, sem dois-pontos, e o valor na linha de baixo.
  assert.match(pretextuaisFapesp.toTeX(b, { perfil: 'fapesp-bolsas' }), /\{\\bfseries Candidato\\par\}/);
  assert.equal(catalogoPadrao.filter(p => p.grupo === 'FAPESP').length, 2);
});
