import { instalarDomFalso } from '../test-dom.mts';

instalarDomFalso();

import test from 'node:test';
import assert from 'node:assert/strict';

const { separarMarcadores, refazerFaixas, partirEstrutura, trechosDasFaixas, linhasEntreBlocos, faixaEm, faixaAte } = await import('./faixas.mts');
const { aplicarFonte } = await import('../ui/modo-latex.mts');
const { gerarTeX } = await import('../exportar.ts');

let seq = 0;
const novoId = () => `n${++seq}`;
const bloco = (id, tipo, dados) => ({ id, tipo, dados });
const documento = () => [
  bloco('c1', 'capitulo', { numero: '1', titulo: 'Título' }),
  bloco('p1', 'paragrafo', { texto: 'Um parágrafo.' }),
  bloco('p2', 'paragrafo', { texto: 'Outro parágrafo.' }),
  bloco('l1', 'lista', { itens: 'A\nB', marcada: 'sim' }),
  bloco('k1', 'codigo', { codigo: 'x = 1\n\ny = 2', linguagem: 'Python', titulo: 'Soma', credito: 'Eu' }),
  bloco('r1', 'referencia', { tipo: 'livro', titulo: 'Obra' }),
];

/** Faz o papel do painel: aplica edições sucessivas no mesmo texto, com as faixas acompanhando. */
function painel(blocks = documento()) {
  const gerado = separarMarcadores(gerarTeX({ blocks, nocite: false }, new Map(), null, { marcarBlocos: true }));
  let { texto, faixas } = gerado;
  let base = new Map(trechosDasFaixas(texto, faixas).filter((t) => t.texto).map((t) => [t.id, t.texto]));
  const fora = linhasEntreBlocos(texto, faixas);
  return {
    get texto() { return texto; },
    get blocks() { return blocks; },
    avisos: [],
    trocar(de, ate, novo) {
      const mapa = (p, lado) => (p < de || (p === de && lado < 0) ? p : p > ate || (p === ate && de !== ate) ? p + novo.length - (ate - de)
        : lado < 0 ? de : de + novo.length);
      faixas = faixas.map((f) => ({ ...f, de: mapa(f.de, -1), ate: mapa(f.ate, 1) })).filter((f) => f.ate > f.de);
      texto = texto.slice(0, de) + novo + texto.slice(ate);
      faixas = refazerFaixas(texto, faixas, base, fora, novoId);
      const agora = trechosDasFaixas(texto, faixas);
      const r = aplicarFonte(blocks, [...base].map(([id, t]) => ({ tipo: 'bloco', id, texto: t })), agora, novoId);
      this.avisos = r.avisos;
      blocks = r.blocks;
      const vivos = new Set(blocks.map((b) => b.id));
      base = new Map(agora.filter((t) => vivos.has(t.id)).map((t) => [t.id, t.texto]));
      return blocks;
    },
    digitar(pos, novo) { for (const [i, letra] of [...novo].entries()) this.trocar(pos + i, pos + i, letra); return blocks; },
  };
}
const resumo = (blocks) => blocks.map((b) => `${b.tipo}:${b.dados.titulo ?? b.dados.texto ?? b.dados.itens ?? ''}`.slice(0, 40));

test('o texto do editor não tem marcador e as faixas apontam o bloco certo', () => {
  const { texto, faixas } = separarMarcadores(gerarTeX({ blocks: documento(), nocite: false }, new Map(), null, { marcarBlocos: true }));
  assert.equal(texto.includes('meutemplate:'), false);
  const p2 = faixas.find((f) => f.id === 'p2');
  assert.equal(texto.slice(p2.de, p2.ate), 'Outro parágrafo.');
  assert.equal(faixaEm(faixas, p2.de + 3).id, 'p2');
  assert.equal(faixaEm(faixas, p2.ate + 1), null);
  assert.equal(faixaAte(faixas, p2.ate + 1).id, 'p2');
});

test('digitar dentro de um parágrafo atualiza só ele', () => {
  const p = painel();
  p.digitar(p.texto.indexOf('Outro') + 5, ' belo');
  assert.equal(p.blocks.find((b) => b.id === 'p2').dados.texto, 'Outro belo parágrafo.');
  assert.equal(p.blocks.length, documento().length);
});

test('seção e parágrafo digitados letra a letra entram uma vez só e no lugar', () => {
  const p = painel();
  p.digitar(p.texto.indexOf('Um parágrafo.') + 13, '\n\n\\section{Nova}\n\nTexto novo.');
  assert.deepEqual(resumo(p.blocks).slice(0, 6), ['capitulo:Título', 'paragrafo:Um parágrafo.', p.blocks[2].tipo + ':Nova', 'paragrafo:Texto novo.', 'paragrafo:Outro parágrafo.', 'lista:A\nB']);
  assert.equal(p.blocks.length, documento().length + 2);
});

test('texto numa linha vazia entre blocos vira um bloco, e continuar digitando não duplica', () => {
  const p = painel();
  const pos = p.texto.indexOf('Um parágrafo.') + 14;
  p.trocar(pos, pos, '\n\n');
  p.digitar(pos + 1, 'No meio.');
  assert.deepEqual(resumo(p.blocks).slice(1, 4), ['paragrafo:Um parágrafo.', 'paragrafo:No meio.', 'paragrafo:Outro parágrafo.']);
});

test('apagar o texto de um bloco tira o bloco; juntar dois parágrafos vira um', () => {
  const p = painel();
  const de = p.texto.indexOf('\\begin{itemize}');
  p.trocar(de, p.texto.indexOf('\\end{itemize}') + 13, '');
  assert.equal(p.blocks.some((b) => b.id === 'l1'), false);
  const a = p.texto.indexOf('Um parágrafo.') + 13;
  p.trocar(a, p.texto.indexOf('Outro'), ' ');
  assert.equal(p.blocks.find((b) => b.id === 'p1').dados.texto, 'Um parágrafo. Outro parágrafo.');
  assert.equal(p.blocks.some((b) => b.id === 'p2'), false);
  assert.equal(p.blocks.some((b) => b.id === 'r1'), true);
});

test('um bloco sem texto continua na folha quando se edita outro trecho', () => {
  const blocks = documento();
  blocks.splice(2, 0, bloco('vazio', 'paragrafo', { texto: '' }), bloco('fig', 'figura', { imagem: '', legenda: '' }));
  const p = painel(blocks);
  p.digitar(p.texto.indexOf('Outro') + 5, ' novo');
  assert.deepEqual(p.blocks.map((b) => b.id), blocks.map((b) => b.id));
  assert.equal(p.blocks.find((b) => b.id === 'p2').dados.texto, 'Outro novo parágrafo.');
});

test('apagar a seção letra a letra não deixa bloco sobrando', () => {
  const p = painel();
  const pos = p.texto.indexOf('Um parágrafo.') + 13;
  const trecho = '\n\n\\section{Nova}\n\nTexto novo.';
  p.digitar(pos, trecho);
  for (let i = trecho.length; i > 0; i -= 1) p.trocar(pos + i - 1, pos + i, '');
  assert.deepEqual(resumo(p.blocks), resumo(documento()));
  assert.deepEqual(p.blocks.map((b) => b.id), documento().map((b) => b.id));
});

test('editar um programa com título não o divide em pedaços', () => {
  const p = painel();
  p.digitar(p.texto.indexOf('y = 2') + 5, '0');
  assert.equal(p.blocks.length, documento().length);
  assert.equal(p.blocks.find((b) => b.id === 'k1').dados.codigo, 'x = 1\n\ny = 20');
});

test('partir estrutura respeita aninhamento e mantém parágrafos juntos', () => {
  const corta = (t) => partirEstrutura(t).map((x) => t.slice(x.de, x.ate));
  assert.deepEqual(corta('a\n\nb'), ['a\n\nb']);
  assert.deepEqual(corta('a\n\\section{S}\nb'), ['a', '\\section{S}', 'b']);
  assert.deepEqual(corta('\\clearpage\n\\chapterhead{}{X}'), ['\\clearpage\n\\chapterhead{}{X}']);
  const lista = '\\begin{itemize}\n\\item \\begin{itemize}\\item x\\end{itemize}\n\\end{itemize}';
  assert.deepEqual(corta(`${lista}\nfim`), [lista, 'fim']);
  assert.deepEqual(corta('\\[\nx\n\\]'), ['\\[\nx\n\\]']);
});

test('sem edição, as fronteiras dos documentos de exemplo não mudam', async () => {
  const { readdirSync } = await import('node:fs');
  const pasta = new URL('../exemplos/', import.meta.url);
  let conferidos = 0;
  for (const nome of readdirSync(pasta).filter((n) => /\.m?ts$/u.test(n) && !/montar|index|test/u.test(n))) {
    const modulo = await import(new URL(nome, pasta)).catch(() => ({}));
    for (const valor of Object.values(modulo)) {
      let doc = valor;
      if (typeof valor === 'function') { try { doc = valor(); } catch { continue; } }
      if (!Array.isArray(doc?.blocks)) continue;
      const { texto, faixas } = separarMarcadores(gerarTeX(doc, new Map(), null, { marcarBlocos: true }));
      const base = new Map(trechosDasFaixas(texto, faixas).map((t) => [t.id, t.texto]));
      const refeitas = refazerFaixas(texto, faixas, base, linhasEntreBlocos(texto, faixas), novoId);
      assert.deepEqual(trechosDasFaixas(texto, refeitas), trechosDasFaixas(texto, faixas).filter((t) => t.texto), nome);
      conferidos += 1;
    }
  }
  assert.ok(conferidos > 1, `só ${conferidos} exemplos conferidos`);
});
