import test from 'node:test';
import assert from 'node:assert/strict';
import { instalarDomFalso, variaveisDoCss } from '../test-dom.mts';
import { MODELOS } from '../blocks/prancha.mts';
import { letraDaSubfigura } from './figura-composta-ita.mts';

instalarDomFalso(variaveisDoCss());
const { paginar, limparCacheDeMedidas, medir } = await import('../paginar.ts');
const { blocks } = await import('../blocks/registry.ts');
const { fatiasDaPranchaComposta } = await import('../blocks/registry/prancha-composta.ts');
const bloco = (id, tipo, dados) => ({ id, tipo, dados });
const linhas = Array.from({ length: 5 }, (_, i) => ({
  id: `l${i}`,
  figura: { imagem: `img${i}.png`, legendaFigura: `Descrição ${i}`, credito: i ? 'Autoria Própria' : 'Autor (2024)', etiqueta: `fig:parte${i}` },
  codigo: { linguagem: 'Python', codigo: `print(${i})`, creditoPrograma: 'Autor do código' },
}));
const htmlDoResultado = (r) => r.paginas.flatMap((p) => p.texto?.itens || []).map(({ f }) => f.html).join('');

test('todos os layouts viram uma composição com todas as partes e códigos no fluxo', () => {
  for (const modelo of MODELOS) {
    limparCacheDeMedidas();
    const doc = { estilo: { id: 'tg-ita', versao: 1 }, blocks: [
      bloco('cap', 'capitulo', { numero: '4', titulo: 'Resultados' }),
      bloco('pr', 'prancha', { modelo: modelo.id, tema: 'escuro', recorte: true, sangrar: true, mostrarTitulo: false, titulo: 'Comparação', linhas }),
      bloco('fig', 'figura', { imagem: 'extra.png', legenda: 'Próxima figura' }),
      bloco('codigo', 'codigo', { codigo: 'x = 1' }),
    ] };
    const antes = JSON.stringify(doc);
    const r = paginar(doc, blocks);
    assert.ok(r.paginas.every((p) => !p.prancha), modelo.id);
    assert.equal(r.numeros.get('pr'), 'Figura 4.1');
    assert.equal(r.numeros.get('fig'), 'Figura 4.2');
    assert.equal(r.numeros.get('codigo'), 'Programa 6');
    assert.equal(r.rotulos.get('fig:parte4').numero, '4.1(e)');
    const html = htmlDoResultado(r);
    assert.equal((html.match(/class="subfigura subfigura-imagem"/g) || []).length, 5);
    for (let i = 0; i < 5; i++) {
      assert.ok(html.includes(`Descrição ${i}`));
      assert.ok(html.includes(`data-campo="linhas.l${i}.codigo.codigo"`));
    }
    assert.ok(html.includes('Autor (2024)'));
    assert.ok(html.includes('Comparação'));
    assert.ok(html.includes('figura-composta-editor'));
    assert.equal(JSON.stringify(doc), antes);
    const especiais = blocks['pretextuais-ita'].fatias;
    const ctx = { documento: doc, numeros: r.numeros, refsCitadas: [] };
    const listas = especiais(bloco('pre', 'pretextuais-ita', {}), ctx).map((f) => f.paginaEspecial.html).join('').replace(/<span class="lista-rotulo">(.*?)<\/span>/g, '$1');
    assert.ok(listas.includes('Figura 4.1 – Comparação'));
    assert.ok(!listas.includes('Figura 4.1(e)'));
  }
});

test('composição quebra entre fileiras com letras e identificação preservadas', () => {
  const b = bloco('pr', 'prancha', { titulo: 'Conjunto', linhas });
  const ctx = { numeros: new Map([['pr', 'Figura 1.1']]), contadorNotas: { prox: 0 } };
  const f = fatiasDaPranchaComposta(b, ctx)[0];
  f.largura = 300;
  // A medida falsa mantém o teste independente de fontes: limite entre as
  // alturas das primeiras duas imagens e do conjunto de cinco.
  const altura = medir(f.html, f.largura).altura;
  const corte = f.fatiar(altura - 1);
  assert.ok(corte);
  assert.ok(corte.parte.html.includes('(a)'));
  assert.ok(corte.resto.html.includes('Figura 1.1 (continuação)'));
  assert.ok(corte.resto.html.includes('(e)'));
  assert.equal((`${corte.parte.html}${corte.resto.html}`.match(/class="subfigura subfigura-imagem"/g) || []).length, 5);
});

test('uma imagem usa uma identificação sem subletras; prancha só de código não conta figura', () => {
  limparCacheDeMedidas();
  const r = paginar({ estilo: { id: 'tg-ita' }, blocks: [
    bloco('uma', 'prancha', { modelo: 'dobra', linhas: [linhas[0]] }),
    bloco('so-codigo', 'prancha', { modelo: 'grade-3x3', linhas: [{ id: 'c', codigo: linhas[1].codigo }] }),
  ] }, blocks);
  assert.equal(r.numeros.get('uma:l0:figura'), 'Figura 1.1');
  assert.equal(r.numeros.has('so-codigo'), false);
  assert.ok(!htmlDoResultado(r).includes('(a)'));
  assert.equal(letraDaSubfigura(26), 'aa');
});

test('subfiguras acadêmicas renderizam equação e desenho TikZ além de imagens', () => {
  const f = fatiasDaPranchaComposta(bloco('pr', 'prancha', { titulo: 'Composição', linhas: [
    { id: 'eq', figura: { tipo: 'equacao', equacaoLatex: 'x^2 + y^2 = 1', legendaFigura: 'Circunferência' } },
    { id: 'tikz', figura: { tipo: 'tikz', imagem: 'imagens/tikz.png', tikz: String.raw`\begin{tikzpicture}\draw (0,0) circle (1);\end{tikzpicture}`, legendaFigura: 'Desenho vetorial' } },
  ] }), { documento: { estilo: { id: 'fapesp-regular' } }, numeros: new Map([['pr', 'Figura 3']]) })[0].html;
  assert.match(f, /subfigura-equacao/u);
  assert.match(f, /x\^2 \+ y\^2 = 1/u);
  assert.match(f, /subfigura-tikz/u);
  assert.match(f, /imagens\/tikz\.png/u);
});

test('gráfico dinâmico é uma subfigura da prancha, com etiqueta e legenda próprias', () => {
  const html = fatiasDaPranchaComposta(bloco('pr-grafico', 'prancha', { titulo: 'Mapas', linhas: [
    { id: 'mapa', figura: { tipo: 'grafico', equacaoLatex: 'z=x^2-y^2', grafico: { tipo: 'contour_map', altura: 70, opcoes: { showColorbar: false } }, legendaFigura: 'Curvas de nível', credito: 'Autoria própria', etiqueta: 'fig:mapa' } },
    { id: 'eq', figura: { tipo: 'equacao', equacaoLatex: 'x+y=1', legendaFigura: 'Equação simples' } },
  ] }), { documento: { estilo: { id: 'artbook' } }, numeros: new Map([['pr-grafico', 'Figura 2']]) })[0].html;
  assert.match(html, /class="subfigura subfigura-grafico"/u);
  assert.match(html, /data-plot-id="pr-grafico" data-plot-linha="mapa"/u);
  assert.match(html, /data-plot-tipo="contour_map"/u);
  assert.match(html, /data-plot-tex="z=x\^2-y\^2"/u);
  assert.match(html, /\(a\)/u);
  assert.match(html, /Curvas de nível/u);
  assert.match(html, /data-campo="linhas\.mapa\.figura\.legendaFigura"/u);
  assert.match(html, /data-campo="linhas\.mapa\.figura\.credito"/u);
  assert.match(html, /subfigura-equacao/u, 'a fórmula estática continua suportada na mesma composição');
});

test('composição acadêmica mostra as colunas escolhidas no catálogo Inserir', () => {
  const ctx = { numeros: new Map([['pr', 'Figura 1.1']]), contadorNotas: { prox: 0 } };
  for (const [modelo, colunas] of [['grade-3x1', 3], ['faixas', 1], ['duas', 2], ['grade-2x2', 2], ['livre', 2]]) {
    const f = fatiasDaPranchaComposta(bloco('pr', 'prancha', { modelo, linhas: linhas.slice(0, 3) }), ctx)[0];
    assert.ok(f.html.includes(`grid-template-columns:repeat(${colunas},minmax(0,1fr))`), modelo);
    assert.equal((f.html.match(/class="subfigura subfigura-imagem"/g) || []).length, 3);
  }
});

test('três subfiguras lado a lado nunca são separadas na paginação', () => {
  const ctx = { numeros: new Map([['pr', 'Figura 1.1']]), contadorNotas: { prox: 0 } };
  const f = fatiasDaPranchaComposta(bloco('pr', 'prancha', { modelo: 'grade-3x1', linhas: linhas.slice(0, 3) }), ctx)[0];
  assert.equal(f.fatiar(Infinity), null, 'a fileira única deve continuar inteira');
  const seis = [...linhas, { ...linhas[0], id: 'l5' }];
  const grande = fatiasDaPranchaComposta(bloco('pr', 'prancha', { modelo: 'grade-3x1', linhas: seis }), ctx)[0];
  const corte = grande.fatiar(Infinity);
  assert.ok(corte);
  assert.equal((corte.parte.html.match(/class="subfigura subfigura-imagem"/g) || []).length, 3);
  assert.equal((corte.resto.html.match(/class="subfigura subfigura-imagem"/g) || []).length, 3);
  assert.ok(corte.resto.html.includes('Figura 1.1 (continuação)'));
  assert.ok(corte.resto.html.includes('(d)'));
});
