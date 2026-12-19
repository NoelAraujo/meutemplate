import test from 'node:test';
import assert from 'node:assert/strict';
import { instalarDomFalso } from '../test-dom.mts';

instalarDomFalso();

const { gerarTeX } = await import('../exportar.ts');
const { htmlDoLatex } = await import('../ui/latex-realce.mts');
const {
  organizarExemploEmPastas, nosDoProjeto, montarArvore, ordenarArvore, texDoArquivo, arquivoDoBloco,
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

const desenho = (nos, nivel = 0) => nos.flatMap((no) => [
  `${'  '.repeat(nivel)}${no.nome}${no.tipo === 'pasta' ? '/' : ''}${no.principal ? ' *' : ''}${no.fixo ? ' !' : ''}`, ...desenho(no.filhos, nivel + 1)]);

test('a árvore cria as pastas dos caminhos, põe pastas antes e ordena números como gente', () => {
  const nos = montarArvore(['tese.tex', 'cap/10.tex', 'cap/2.tex', 'cap/fig/a.png', 'Álbum.bib'], ['vazia', 'cap/rascunho'],
    'tese.tex', new Set(['Álbum.bib']));
  assert.deepEqual(desenho(nos), ['cap/', '  fig/', '    a.png', '  rascunho/', '  2.tex', '  10.tex', 'vazia/', 'Álbum.bib !', 'tese.tex *']);
  assert.equal(nos[0].filhos[0].filhos[0].classe, 'imagem');
  assert.equal(nos[0].filhos[0].caminho, 'cap/fig');
});

test('o projeto do editor mostra as imagens usadas e não se confunde com arquivos importados', () => {
  const nos = nosDoProjeto([
    { id: 'f', tipo: 'figura', dados: { imagem: 'imagens/ab12.png', etiqueta: 'fig:arranjo' } },
    { id: 'g', tipo: 'figura', dados: { imagem: 'data:image/svg+xml;base64,PHN2Zz4=', etiqueta: 'fig:arranjo' } },
    { id: 'p', tipo: 'prancha', dados: { linhas: [{ id: 'l', figura: { imagem: 'imagens/cd34.jpg' } }] } },
    { id: 'r', tipo: 'referencia', dados: { chave: 'x' } },
    { id: 'a', tipo: 'arquivo', dados: { caminho: 'outro.pdf', asset: 'imagens/ef56.pdf' } },
    { id: 'd', tipo: 'pasta', dados: { caminho: 'vazia' } },
  ], { latexPastas: ['notas'] });
  assert.deepEqual(desenho(nos), ['imagens/ !', '  arranjo.png !', '  arranjo.svg !', '  figura-3.jpg !', 'notas/', 'main.tex * !', 'referencias.bib !']);
});

test('ordenação por tipo e nome mantém pastas primeiro e a árvore original intacta', () => {
  const raiz = montarArvore(['z.bib', 'a.tex', 'cap/10.tex', 'cap/2.tex', 'cap/z.BIB'], [], 'a.tex');
  const nomes = (nos) => nos.map((no) => no.nome);
  const tipos = ordenarArvore(raiz, 'tipo');
  assert.deepEqual(nomes(tipos), ['cap', 'z.bib', 'a.tex']);
  assert.deepEqual(nomes(tipos[0].filhos), ['z.BIB', '2.tex', '10.tex']);
  assert.deepEqual(nomes(ordenarArvore(raiz, 'tipo', true)[0].filhos), ['10.tex', '2.tex', 'z.BIB']);
  assert.deepEqual(nomes(ordenarArvore(raiz, 'nome', true)), ['cap', 'z.bib', 'a.tex']);
  assert.deepEqual(nomes(raiz[0].filhos), ['2.tex', '10.tex', 'z.BIB']);
});
