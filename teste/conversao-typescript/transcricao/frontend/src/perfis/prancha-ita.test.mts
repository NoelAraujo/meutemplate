import test from 'node:test';
import assert from 'node:assert/strict';
import { instalarDomFalso, variaveisDoCss } from '../test-dom.mts';
import { MODELOS } from '../blocks/prancha.mts';
import { letraDaSubfigura } from './figura-composta-ita.mts';

instalarDomFalso(variaveisDoCss());
const { paginar, limparCacheDeMedidas, medir } = await import('../paginar.ts');
const { blocks } = await import('../blocks/registry.ts');
const { fatiasDaPranchaIta } = await import('../blocks/registry/prancha-ita.ts');
const bloco = (id: string, tipo: string, dados: { numero?: string; titulo?: string; modelo?: string; tema?: string; recorte?: boolean; sangrar?: boolean; mostrarTitulo?: boolean; linhas?: { id: string; figura: { imagem: string; legendaFigura: string; credito: string; etiqueta: string; }; codigo: { linguagem: string; codigo: string; creditoPrograma: string; }; }[] | { id: string; figura: { imagem: string; legendaFigura: string; credito: string; etiqueta: string; }; codigo: { linguagem: string; codigo: string; creditoPrograma: string; }; }[] | { id: string; codigo: { linguagem: string; codigo: string; creditoPrograma: string; }; }[]; imagem?: string; legenda?: string; codigo?: string; }) => ({ id, tipo, dados });
const linhas = Array.from({ length: 5 }, (_, i) => ({
  id: `l${i}`,
  figura: { imagem: `img${i}.png`, legendaFigura: `Descrição ${i}`, credito: i ? 'Autoria Própria' : 'Autor (2024)', etiqueta: `fig:parte${i}` },
  codigo: { linguagem: 'Python', codigo: `print(${i})`, creditoPrograma: 'Autor do código' },
}));
const htmlDoResultado = (r: ReturnType<typeof paginar>) => r.paginas.flatMap((p) => p.texto?.itens || []).map(({ f }) => f.html).join('');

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
    assert.equal(r.rotulos.get('fig:parte4')!.numero, '4.1(e)');
    const html = htmlDoResultado(r);
    assert.equal((html.match(/class="subfigura-ita"/g) || []).length, 5);
    for (let i = 0; i < 5; i++) {
      assert.ok(html.includes(`Descrição ${i}`));
      assert.ok(html.includes(`data-campo="linhas.l${i}.codigo.codigo"`));
    }
    assert.ok(html.includes('Autor (2024)'));
    assert.ok(html.includes('Comparação'));
    assert.ok(!html.includes('prancha-editor'));
    assert.equal(JSON.stringify(doc), antes);
    const especiais = blocks['pretextuais-ita'].fatias;
    const ctx = { documento: doc, numeros: r.numeros, refsCitadas: [] };
    const listas = especiais(bloco('pre', 'pretextuais-ita', {}), ctx).map((f) => f.paginaEspecial.html).join('');
    assert.ok(listas.includes('Figura 4.1 - Comparação'));
    assert.ok(!listas.includes('Figura 4.1(e)'));
  }
});

test('composição quebra entre fileiras com letras e identificação preservadas', () => {
  const b = bloco('pr', 'prancha', { titulo: 'Conjunto', linhas });
  const ctx = { numeros: new Map([['pr', 'Figura 1.1']]), contadorNotas: { prox: 0 } };
  const f = fatiasDaPranchaIta(b, ctx)[0];
  f.largura = 300;
  // A medida falsa mantém o teste independente de fontes: limite entre as
// alturas das primeiras duas imagens e do conjunto de cinco.
const altura = medir(f.html, f.largura!).altura;
  const corte = f.fatiar!(altura - 1);
  assert.ok(corte);
  assert.ok(corte.parte.html.includes('(a)'));
  assert.ok(corte.resto!.html.includes('Figura 1.1 (continuação)'));
  assert.ok(corte.resto!.html.includes('(e)'));
  assert.equal((`${corte.parte.html}${corte.resto!.html}`.match(/class="subfigura-ita"/g) || []).length, 5);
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
