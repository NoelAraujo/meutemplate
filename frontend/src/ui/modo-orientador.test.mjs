import test from 'node:test';
import assert from 'node:assert/strict';
import { modoOrientador, aplicarModoOrientador, montarBarraOrientador, SELETORES_OCULTOS } from './modo-orientador.mts';
import { criarRodada } from '../revisoes/rodada.mts';
import { CARIMBOS_PADRAO } from '../revisoes/carimbos.mts';

const rodada = criarRodada({ numero: 2, autor: { id: 'a', nome: 'Ana' }, recado: 'Veja o cap. 3', alvos: [{ tipo: 'capitulo', id: 'c3' }] });

test('inativo: nada oculto', () => {
  const e = modoOrientador({ ativo: false });
  assert.equal(e.atributo, 'nao'); assert.deepEqual(e.ocultar, []); assert.equal(e.css, '');
  assert.equal(e.visivel.devolver, false);
});
test('ativo: oculta paleta/latex/config/régua e mostra carimbos e devolver', () => {
  const e = modoOrientador({ ativo: true, rodada });
  assert.equal(e.atributo, 'sim'); assert.ok(e.ocultar.includes('#paleta'));
  assert.deepEqual(e.visivel, { texto: true, comentarios: true, carimbos: true, devolver: true, recado: true });
  assert.equal(e.numeroRodada, 2); assert.equal(e.carimbos.length, CARIMBOS_PADRAO.length);
  assert.match(e.css, /body\[data-modo-orientador="sim"\] #paleta/);
  assert.equal(modoOrientador(null).ativo, false);
  assert.equal(modoOrientador({ ativo: true }).visivel.recado, false);
});
test('aplicarModoOrientador grava o atributo', () => {
  const m = new Map(); aplicarModoOrientador({ setAttribute: (k, v) => m.set(k, v) }, { ativo: true });
  assert.equal(m.get('data-modo-orientador'), 'sim');
  assert.ok(SELETORES_OCULTOS.length > 3);
});

// DOM mínimo
function el(tag) {
  return { tag, className: '', textContent: '', children: [], attrs: {}, listeners: {}, hidden: false,
    setAttribute(k, v) { this.attrs[k] = v; }, appendChild(c) { this.children.push(c); return c; },
    append(...c) { this.children.push(...c); }, addEventListener(t, f) { this.listeners[t] = f; },
    click() { this.listeners.click?.(); } };
}
const achar = (n, f, acc = []) => { if (f(n)) acc.push(n); n.children.forEach(c => achar(c, f, acc)); return acc; };
test('barra: carimbo 1 clique, devolver, aprovar, recado e foco', () => {
  const container = el('div'); container.ownerDocument = { createElement: el };
  const log = [];
  const b = montarBarraOrientador(container, { rodada, aoCarimbar: id => log.push(id), aoDevolver: () => log.push('dev'), aoAprovarCapitulo: () => log.push('apr') });
  const botoes = achar(container, n => n.tag === 'button');
  assert.equal(botoes.length, CARIMBOS_PADRAO.length + 2);
  achar(container, n => n.attrs['data-carimbo'] === 'fonte')[0].click();
  botoes.find(x => x.textContent === 'Devolver').click();
  botoes.find(x => x.textContent === 'Aprovar capítulo').click();
  assert.deepEqual(log, ['fonte', 'dev', 'apr']);
  const rec = achar(container, n => n.className === 'barra-orientador-recado')[0];
  assert.match(rec.textContent, /Rodada 2: Veja o cap. 3/);
  assert.equal(b.emFoco('x', 'c3'), true); assert.equal(b.emFoco('x', 'c1'), false);
  b.atualizar({ rodada: undefined }); assert.equal(rec.hidden, true); assert.equal(b.emFoco('x', 'c1'), true);
});
