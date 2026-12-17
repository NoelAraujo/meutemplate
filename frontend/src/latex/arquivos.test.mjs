import test from 'node:test';
import assert from 'node:assert/strict';
import { instalarDomFalso } from '../test-dom.mts';

instalarDomFalso();

const { gerarTeX } = await import('../exportar.ts');
const { htmlDoLatex } = await import('../ui/latex-realce.mts');
const {
  organizarExemploEmPastas, nosDoProjeto, texDoArquivo, arquivoDoBloco,
} = await import('./arquivos.mts');
const { exemploRadar } = await import('../exemplo.ts');

test('o realce escapa HTML e pinta comando, comentário e matemática', () => {
  const html = htmlDoLatex('% nota\n\\textbf{olá} $x<1$');
  assert.match(html, /class="lt-com"/);
  assert.match(html, /class="lt-cmd"/);
  assert.match(html, /class="lt-mat"/);
  assert.equal(html.includes('<script'), false);
  assert.match(html, /x&lt;1/);
});

test('caminho inseguro não sai de main.tex', () => {
  assert.equal(arquivoDoBloco({ arquivo: '../segredo.tex' }), 'main.tex');
  assert.equal(arquivoDoBloco({ arquivo: 'capitulos/01-intro.tex' }), 'capitulos/01-intro.tex');
});

test('o exemplo de radar guarda capítulos em pastas', () => {
  const doc = exemploRadar();
  assert.deepEqual(doc.extrasCabecalho.latexPastas, ['pretextuais', 'capitulos', 'figuras']);
  assert.equal(doc.blocks[0].arquivo, 'pretextuais/capa.tex');
  assert.ok(doc.blocks.some((bloco) => bloco.arquivo === 'capitulos/01-introducao.tex'));
  assert.ok(doc.blocks.filter((bloco) => bloco.tipo === 'referencia').every((bloco) => bloco.arquivo === 'referencias.bib'));
  const nos = nosDoProjeto(doc.blocks, doc.extrasCabecalho);
  assert.equal(nos.some((no) => no.tipo === 'pasta' && no.nome === 'figuras'), true);
  assert.equal(nos.some((no) => no.caminho === 'main.tex'), true);
});

test('main.tex aponta para o capítulo e o capítulo não repete o preâmbulo', () => {
  const blocks = organizarExemploEmPastas([
    { id: 'c1', tipo: 'capitulo', dados: { numero: '1', prefixo: '', titulo: 'Introdução' } },
    { id: 't1', tipo: 'paragrafo', dados: { texto: 'Texto do capítulo.' } },
    { id: 't2', tipo: 'paragrafo', dados: { texto: 'Texto solto no principal.' } },
  ]);
  blocks[2].arquivo = undefined;
  const tex = gerarTeX({ blocks, nocite: false }, new Map([['c1', '1']]), null, { marcarBlocos: true });
  const principal = texDoArquivo('main.tex', tex, blocks, '');
  const capitulo = texDoArquivo('capitulos/01-introducao.tex', tex, blocks, '');
  assert.match(principal, /\\input\{capitulos\/01-introducao\}/);
  assert.equal(principal.includes('Texto do capítulo.'), false);
  assert.match(principal, /Texto solto no principal/);
  assert.match(capitulo, /Texto do capítulo/);
  assert.equal(capitulo.includes('\\begin{document}'), false);
  assert.match(capitulo, /% meutemplate:bloco id=t1/);
});
