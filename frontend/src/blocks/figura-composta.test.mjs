import test from 'node:test';
import assert from 'node:assert/strict';
import { instalarDomFalso, variaveisDoCss } from '../test-dom.mts';
import { lerRotuloDaSubfigura } from './figura-composta.mts';

instalarDomFalso(variaveisDoCss());
const { fatiasDaPranchaComposta } = await import('./registry/prancha-composta.ts');
const { capa } = await import('./registry/blocos/capa.ts');
const { toTeXDaFiguraComposta } = await import('./registry/prancha-tex.ts');

const bloco = { id: 'pr', tipo: 'prancha', dados: { modelo: 'duas', noTexto: true, titulo: 'Legenda geral', linhas: [
  { id: 'a', figura: { tipo: 'imagem', imagem: 'a.png', legendaFigura: '**A. Antes: um item longo** **37 · atenção**', credito: '' } },
  { id: 'b', figura: { tipo: 'imagem', imagem: 'b.png', legendaFigura: 'Sem letra', credito: 'Autor (2024)' } },
] } };
// O `alt` repete o rótulo: fora dele, sobra só o que se lê na folha.
const html = (perfil) => fatiasDaPranchaComposta(bloco, { documento: { estilo: { id: perfil } }, numeros: new Map([['pr', 'Figura 3.2']]) })[0].html.replace(/ alt="[^"]*"/gu, '');

test('rótulo de subfigura: letra própria e pontuação com a faixa', () => {
  assert.deepEqual(lerRotuloDaSubfigura('**A. Antes** **37 · atenção**'), {
    temLetra: true, pontuacao: { rotulo: '**A. Antes**', nota: '**37 · atenção**', faixa: 'atencao' },
  });
  // Como o editor grava depois de uma edição na folha.
  const editado = lerRotuloDaSubfigura('**A.** **Antes** **37** **·** **atenção**');
  assert.equal(editado.temLetra, true);
  assert.deepEqual(editado.pontuacao, { rotulo: '**A.** **Antes**', nota: '**37** **·** **atenção**', faixa: 'atencao' });
  assert.deepEqual(lerRotuloDaSubfigura('Uma descrição · comum'), { temLetra: false, pontuacao: null });
  assert.deepEqual(lerRotuloDaSubfigura(undefined), { temLetra: false, pontuacao: null });
});

test('Nuwell-Report: rótulo acima da imagem, uma vez só e editável', () => {
  const h = html('nuwell-report');
  const visivel = h.replace(/<[^>]+>/gu, (tag) => (tag.startsWith('<img') ? '[img]' : ''));
  assert.match(visivel, /^A\. Antes: um item longo 37 · atenção\[img\]/u);
  assert.ok(h.indexOf('Sem letra') < h.indexOf('src="b.png"'));
  assert.equal(h.split('data-campo="linhas.a.figura.legendaFigura"').length, 2);
  assert.match(h, /subfigura-pontuacao faixa-atencao"><b>37<\/b>/u);
  assert.doesNotMatch(h, /\(a\)/u, '"A." já identifica a parte');
  assert.match(h, /\(b\)/u);
  assert.match(h, /Autor \(2024\)/u);
  assert.doesNotMatch(h, /subfiguras-legenda/u);
});

test('os outros templates seguem com a letra e a descrição embaixo', () => {
  for (const perfil of ['artbook', 'tcc-unip', 'pagina-limpa']) {
    const h = html(perfil);
    assert.ok(h.indexOf('src="b.png"') < h.indexOf('subfiguras-legenda'), perfil);
    assert.ok(h.indexOf('subfiguras-legenda') < h.indexOf('atenção'), perfil);
    assert.doesNotMatch(h, /subfigura-rotulo|subfigura-pontuacao/u, perfil);
  }
});

test('ITA: cada descrição fica sob a sua imagem e a legenda geral vem por último', () => {
  for (const perfil of ['tg-ita', 'tese-ita']) {
    const h = html(perfil);
    const ordem = ['src="a.png"', '(a)', 'atenção', 'src="b.png"', '(b)', 'Sem letra', 'Autor (2024)', '<figcaption', 'Legenda geral'];
    const posicoes = ordem.map((trecho) => h.indexOf(trecho));
    assert.deepEqual(posicoes, [...posicoes].sort((a, b) => a - b), perfil);
    assert.ok(!posicoes.includes(-1), perfil);
    assert.equal(h.split('class="credito"').length, 2, 'só a parte com crédito o mostra');
    assert.doesNotMatch(h, /subfiguras-legenda/u, perfil);
  }
});

test('LaTeX: o rótulo acompanha a folha', () => {
  const nuwell = toTeXDaFiguraComposta(bloco, 'nuwell-report');
  assert.ok(nuwell.indexOf('um item longo') < nuwell.indexOf('{a.png}'));
  assert.match(nuwell, /\\hfill\{\\color\{faixa-atencao\}/u);
  assert.match(nuwell, /begin\{minipage\}\[t\]/u);
  const ita = toTeXDaFiguraComposta(bloco, 'tg-ita');
  assert.ok(ita.indexOf('{a.png}') < ita.indexOf('um item longo'));
  assert.match(ita, /mtoLegendaDaParte\{\(a\) /u);
  assert.doesNotMatch(ita, /faixa-/u);
});

test('capa do Nuwell-Report define o título e o cabeçalho que o adaptador repete nas páginas', () => {
  const b = { id: 'c', tipo: 'capa', dados: { etiqueta: 'WHITE PAPER', titulo: 'Custo & carga' } };
  const tex = capa.toTeX(b, { perfil: 'nuwell-report' });
  assert.ok(tex.startsWith('\\title{Custo \\& carga}\n\\renewcommand{\\mtoNuwellCabecalho}{WHITE PAPER}\n\\begin{titlepage}'), tex.slice(0, 120));
  assert.match(capa.toTeX({ ...b, dados: { ...b.dados, cabecalho: 'Topo' } }, { perfil: 'nuwell-report' }), /mtoNuwellCabecalho\}\{Topo\}/u);
  const noArtbook = capa.toTeX(b, { perfil: 'artbook' });
  assert.doesNotMatch(noArtbook, /mtoNuwellCabecalho/u, 'os outros não têm a macro');
  assert.match(noArtbook, /^\\providecolor\{mar\}/u, 'nem as cores');
});
