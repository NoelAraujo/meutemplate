import { instalarDomFalso } from './test-dom.mts';
import test from 'node:test';
import assert from 'node:assert/strict';

instalarDomFalso();
const { paginar } = await import('./paginar.ts');
const { blocks } = await import('./blocks/registry.ts');
const par = (id, texto = 'Texto do bloco. '.repeat(12)) => ({ id, tipo: 'paragrafo', dados: { texto } });
const nota = (id, blocoLateral, corpo = 'Observação.') => ({ id, tipo: 'nota-lateral', dados: { titulo: '', corpo, blocoLateral } });
function posicao(paginas, id, coluna) {
  for (let pagina = 0; pagina < paginas.length; pagina++) {
    let y = 0;
    for (const { f, gap } of paginas[pagina][coluna]?.itens || []) {
      y += gap;
      if (f.id === id) return { pagina, y, altura: f.altura };
      y += f.altura;
    }
  }
  assert.fail(`Bloco ${id} ausente`);
}
const render = lista => paginar({ blocks: lista, estilo: { id: 'artbook' } }, blocks).paginas;

test('nota se alinha ao bloco e acompanha a repaginação do texto', () => {
  for (const quantidade of [2, 28]) {
    const lista = Array.from({ length: quantidade }, (_, i) => par(`antes-${i}`));
    const paginas = render([...lista, par('alvo'), nota('nota', 'alvo')]);
    const alvo = posicao(paginas, 'alvo', 'texto');
    const lateral = posicao(paginas, 'nota', 'nota');
    assert.equal(lateral.pagina, alvo.pagina);
    assert.equal(lateral.y, alvo.y);
    if (quantidade === 28) assert.ok(alvo.pagina > 0);
  }
});

test('notas seguem seus alvos mesmo criadas em ordem inversa e não se sobrepõem', () => {
  const paginas = render([par('a'), par('b'), nota('n-b', 'b'), nota('n-a', 'a'), nota('n-a2', 'a')]);
  const a = posicao(paginas, 'n-a', 'nota');
  const a2 = posicao(paginas, 'n-a2', 'nota');
  const b = posicao(paginas, 'n-b', 'nota');
  assert.equal(a.y, posicao(paginas, 'a', 'texto').y);
  assert.ok(a2.y >= a.y + a.altura);
  assert.ok(b.y >= a2.y + a2.altura);
});

test('nota permanece visível quando o bloco vinculado é excluído', () => {
  const paginas = render([par('outro'), nota('n', 'excluido')]);
  assert.equal(posicao(paginas, 'n', 'nota').pagina, 0);
});

test('nota reposicionada acompanha um bloco de outro capítulo', () => {
  const cap = id => ({ id, tipo: 'capitulo', dados: { titulo: id } });
  const paginas = render([cap('cap-a'), par('a'), nota('n', 'b'), cap('cap-b'), par('b')]);
  assert.equal(posicao(paginas, 'n', 'nota').pagina, posicao(paginas, 'b', 'texto').pagina);
});

test('composição de uma coluna mantém a nota no fluxo principal', () => {
  const paginas = paginar({ blocks: [par('a'), nota('n', 'a')] }, blocks, { composicao: 'uma-coluna' }).paginas;
  assert.ok(posicao(paginas, 'n', 'texto'));
  assert.equal(paginas.flatMap(p => p.nota.itens).length, 0);
});

test('prancha inicial não desloca a nota para depois da página do alvo', () => {
  const prancha = { id: 'prancha', tipo: 'prancha', dados: structuredClone(blocks.prancha.defaults) };
  const paginas = render([prancha, par('alvo'), nota('n', 'alvo')]);
  assert.equal(posicao(paginas, 'n', 'nota').pagina, posicao(paginas, 'alvo', 'texto').pagina);
});

test('nota longa continua entre folhas sem perder texto nem vínculo com o alvo', () => {
  const lista = Array.from({ length: 7 }, (_, i) => par(`antes-${i}`));
  const corpo = `Introdução da nota.\n\n${Array.from({ length: 360 }, (_, i) => `palavra${String(i).padStart(3, '0')}`).join(' ')}`;
  const paginas = render([...lista, par('alvo'), nota('n', 'alvo', corpo)]);
  const partes = paginas.flatMap((pagina, indice) => (pagina.nota?.itens || [])
    .filter(({ f }) => f.id === 'n')
    .map(({ f }) => ({ pagina: indice, f })));
  const lateral = partes[0];
  const alvo = posicao(paginas, 'alvo', 'texto');
  assert.equal(lateral.pagina, alvo.pagina);
  assert.ok(partes.length > 1, 'a nota precisa continuar em mais de uma parte');
  assert.ok(partes.some(({ pagina }) => pagina > alvo.pagina), 'a continuação chega à folha seguinte');
  assert.ok(partes.every(({ f }) => f.blocoLateral === 'alvo'));
  assert.deepEqual(partes.map(({ pagina }) => pagina), partes.map(({ pagina }) => pagina).slice().sort((a, b) => a - b));
  const html = partes.map(({ f }) => f.html).join(' ');
  const encontradas = [...html.matchAll(/palavra\d{3}/g)].map(([palavra]) => palavra);
  assert.deepEqual(encontradas, Array.from({ length: 360 }, (_, i) => `palavra${String(i).padStart(3, '0')}`));
});
