import test from 'node:test';
import assert from 'node:assert/strict';
import { instalarDomFalso } from '../test-dom.mts';
import { escalaDaCapa, estiloDaCapa } from './capa-tipografia.mts';
import { parseLatex } from '../latex/parser.mts';

instalarDomFalso();
const { capa } = await import('./registry/blocos/capa.ts');

const TEXTOS = { etiqueta: 'SELO', titulo: 'Meu livro', subtitulo: 'Um subtítulo', descricao: 'Autora Fulana', data: 'dezembro de 2026' };
const bloco = (dados) => ({ id: 'k', tipo: 'capa', dados: { ...TEXTOS, ...dados } });
const html = (dados) => capa.fatias(bloco(dados), {})[0].paginaEspecial.html;
const tex = (dados) => capa.toTeX(bloco(dados), { perfil: 'rose-editorial-a4' });
const ler = (codigo) => parseLatex(`\\documentclass{article}\n\\begin{document}\n${codigo}\n\\end{document}\n`).blocos.filter((b) => b.tipo === 'capa');

test('capa sem escolha de fonte nem tamanho sai como o modelo', () => {
  assert.match(html({}), /^<div class="capa-folha">/u);
  assert.equal(tex({ tituloTamanho: '100', fonte: '' }), tex({}));
  assert.match(tex({}), /\\fontsize\{32\}\{38\}\\selectfont Meu livro/u);
});

test('a escala aceita vírgula e %, e fica entre 50 e 200', () => {
  const de = (v) => escalaDaCapa({ tituloTamanho: v }, 'tituloTamanho');
  assert.deepEqual(['', 'x', '-5', '125', '125 %', '112,5', '1', '900'].map(de), [1, 1, 1, 1.25, 1.25, 1.125, 0.5, 2]);
});

test('fonte e tamanhos vão para a folha como variáveis', () => {
  assert.equal(estiloDaCapa({ fonte: 'roman', tituloTamanho: '130', textosTamanho: '80' }),
    "--nr-sans:'MT Roman';--rose-sans:'MT Roman';--capa-escala-titulo:1.3;--capa-escala-textos:0.8");
  assert.equal(estiloDaCapa({ fonte: '"><script>' }), '', 'fonte desconhecida não chega ao HTML');
});

test('a capa exportada volta do LaTeX com os textos, a fonte e os tamanhos', () => {
  for (const escolha of [
    {},
    { fonte: 'heros' },
    { fonte: 'roman', tituloTamanho: '130', subtituloTamanho: '150', textosTamanho: '120' },
    // Título menor que o subtítulo: o leitor não pode trocar um pelo outro.
    { fonte: 'sans', tituloTamanho: '50', subtituloTamanho: '200' },
    { tituloTamanho: '200', textosTamanho: '200' },
  ]) {
    const lidos = ler(tex(escolha));
    assert.equal(lidos.length, 1);
    const { tipo, origem, tipografia = {}, ...textos } = lidos[0];
    assert.equal(tipo, 'capa');
    assert.deepEqual(textos, TEXTOS);
    assert.deepEqual(tipografia, escolha);
  }
});
test('os tamanhos sobrevivem quando a capa não tem selo nem autoria', () => {
  const codigo = tex({ etiqueta: '', descricao: '', textosTamanho: '140' });
  assert.deepEqual(ler(codigo)[0].tipografia, { textosTamanho: '140' });
});
