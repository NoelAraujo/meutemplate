import test from 'node:test';
import assert from 'node:assert/strict';
import { instalarDomFalso } from './test-dom.mts';
import { fonteInline, permiteFonteInline } from './fontes-inline.mts';
instalarDomFalso();
const { analisar, html, textoSimples, paraLaTeX } = await import('./inline.ts');

test('fontes do trecho só ficam disponíveis nos modelos autorais livres', () => {
  for (const p of ['artbook','pagina-limpa','pagina-duas-colunas']) assert.equal(permiteFonteInline(p), true);
  for (const p of ['tg-ita','tcc-unip','tese-unifesp','usp-ifsc',null]) assert.equal(permiteFonteInline(p), false);
  assert.equal(fonteInline('url(javascript:alert(1))'), undefined);
});
test('fonte é preservada por palavra, com negrito e chaves no trecho', () => {
  const fonte = 'Antes \\fonte{roman}{texto **marcado** e {chaves}} depois';
  const r = analisar(fonte);
  assert.equal(textoSimples(fonte), 'Antes texto marcado e {chaves} depois');
  assert.match(html(r.pedacos), /data-fonte-inline="roman"/);
  assert.match(html(r.pedacos), /<b>marcado<\/b>/);
  assert.equal(r.pedacos.find(p=>p.txt==='marcado').fonte, 'roman');
  assert.equal(r.pedacos.at(-1).fonte, undefined);
});
test('troca interna de fonte vale só no seu trecho e marcação inválida fica literal', () => {
  const r = analisar('\\fonte{roman}{um \\fonte{heros}{dois} três}');
  assert.equal(r.pedacos.find(p=>p.txt==='dois').fonte, 'heros');
  assert.equal(r.pedacos.at(-1).fonte, 'roman');
  for (const txt of ['\\fonte{naoexiste}{x}','\\fonte{roman}{sem fechamento']) {
    assert.equal(textoSimples(txt), txt);
    assert.doesNotMatch(html(analisar(txt).pedacos), /data-fonte-inline/);
  }
});
test('exportação guarda fonte local com guarda para o perfil normativo, sem repetir o texto', () => {
  const tex = paraLaTeX('\\fonte{roman}{Trecho}');
  assert.match(tex, /\\ifdefined\\meutemplateFontesLivres/);
  assert.match(tex, /lmroman12-regular\.otf/);
  assert.equal((tex.match(/Trecho/g)||[]).length, 1);
  assert.doesNotMatch(tex, /\\fonte\{/);
});
