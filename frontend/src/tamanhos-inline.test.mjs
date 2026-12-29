import test from 'node:test';
import assert from 'node:assert/strict';
import { instalarDomFalso } from './test-dom.mts';
import { permiteTamanhoInline, tamanhoInline } from './tamanhos-inline.mts';
import { parseLatex } from './latex/parser.mts';
import { pacoteDoPerfil } from './perfis/exportacao-latex.mts';

instalarDomFalso();
const { analisar, html, textoSimples, paraLaTeX, semTipografia } = await import('./inline.ts');
const { gerarTeX } = await import('./exportar.ts');
const { paragrafo } = await import('./blocks/registry/blocos/paragrafo.ts');

const ler = (tex) => parseLatex(`\\documentclass{article}\n\\begin{document}\n${tex}\n\\end{document}\n`).blocos.map((b) => b.texto);

test('o tamanho do trecho vale nos modelos autorais e no Livro Editorial, não nos normativos', () => {
  for (const p of ['artbook', 'pagina-limpa', 'rose-editorial-a4', 'rose-editorial-14x21']) assert.equal(permiteTamanhoInline(p), true, p);
  for (const p of ['tg-ita', 'tcc-unip', 'tese-unifesp', 'usp-ifsc', null]) assert.equal(permiteTamanhoInline(p), false, String(p));
  assert.deepEqual(['14', '10.5', '4', '97', '1e3', '14pt;color:red', ''].map(tamanhoInline), [14, 10.5, undefined, undefined, undefined, undefined, undefined]);
});

test('tamanho, fonte e negrito convivem no mesmo trecho', () => {
  const texto = 'Antes \\tamanho{18}{\\fonte{roman}{uma **palavra**}} depois';
  const { pedacos } = analisar(texto);
  assert.equal(textoSimples(texto), 'Antes uma palavra depois');
  assert.equal(semTipografia(texto, 'tamanho'), 'Antes \\fonte{roman}{uma **palavra**} depois');
  assert.match(html(pedacos), /data-tamanho-inline="18" style="--tamanho-inline:18pt"/u);
  assert.equal(pedacos.at(-1).tamanho, undefined);
  assert.equal(textoSimples('\\tamanho{999}{x}'), '\\tamanho{999}{x}', 'valor inválido fica literal');
});

test('o tamanho vai para o LaTeX e volta', () => {
  assert.equal(paraLaTeX('a \\tamanho{14}{b} c'), 'a {\\fontsize{14}{17.78}\\selectfont b} c');
  for (const texto of ['a \\tamanho{14}{b} c', '\\tamanho{24}{Parágrafo inteiro.}', '\\tamanho{10.5}{x} y']) {
    const tex = paragrafo.toTeX({ id: 'p', tipo: 'paragrafo', dados: { texto } });
    assert.deepEqual(ler(tex), [texto], tex);
  }
  assert.match(paragrafo.toTeX({ dados: { texto: '\\tamanho{24}{a **b** c}' } }), /^\{\\fontsize\{24\}\{30\.48\}\\selectfont a \\textbf\{b\} c\\par\}$/u);
});

test('num modelo normativo o texto exportado fica no tamanho da norma', () => {
  const doc = { blocks: [{ id: 'p', tipo: 'paragrafo', dados: { texto: 'a \\tamanho{30}{grande} b' } }] };
  const tex = (perfil) => gerarTeX(doc, new Map(), pacoteDoPerfil(perfil));
  assert.match(tex('tg-ita'), /a grande b/u);
  assert.match(tex('rose-editorial-a4'), /\\fontsize\{30\}/u);
});
