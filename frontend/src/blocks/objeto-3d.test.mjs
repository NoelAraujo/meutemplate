// O bloco `objeto-3d` é o ÚNICO tipo que os recursos de nuvem acrescentam à
// paleta, e existe por um motivo específico: LaTeX não tem WebGL.
//
// O bloco guarda duas coisas ao mesmo tempo — a geometria (`cena`), que permite
// reabrir e continuar editando, e um retrato PNG (`imagem`), que é o que vai
// para o PDF. O que este teste prende é que o PDF receba o retrato e que o
// paginador trate o bloco como figura: no papel, um objeto 3D É uma figura
// (mesma moldura, mesma legenda, mesmos espaços medidos), e é por isso que este
// bloco delega para `figura` em vez de duplicar a lógica — duplicar significaria
// corrigir o vão da legenda em dois lugares.
import test from 'node:test';
import assert from 'node:assert/strict';
import { instalarDomFalso } from '../test-dom.mts';

instalarDomFalso();
const { objeto3d } = await import('./registry/blocos/objeto-3d.ts');
const { figura } = await import('./registry/blocos/figura.ts');
const { blocks } = await import('./registry.ts');

const contexto = { documento: { estilo: { id: 'tg-ita' } }, numeros: new Map(), rotulos: {} };
const bloco = (dados) => ({ id: 'o1', tipo: 'objeto-3d', dados });

test('o tipo está registrado e se apresenta na paleta', () => {
  assert.ok(blocks['objeto-3d'], 'objeto-3d fora do registry');
  assert.equal(objeto3d.label, 'Objeto 3D');
  assert.equal(objeto3d.categoria, 'ilustracao');
  const largura = objeto3d.fields(bloco({})).find(({ key }) => key === 'figuraLargura');
  assert.deepEqual([largura.tipo, largura.min, largura.max, largura.passo], ['faixa', 1, 100, 1]);
});

test('o retrato vai para o PDF, com a mesma moldura da figura', () => {
  const tex = objeto3d.toTeX(bloco({
    imagem: 'imagens/abc123.png',
    legenda: 'Orbital 2p.',
    credito: 'Gerado pelo editor',
  }), contexto);
  // O retrato, não a cena: é o que o LaTeX consegue imprimir.
  assert.match(tex, /\\includegraphics\{imagens\/abc123\.png\}/);
  assert.match(tex, /\\begin\{sidefigure\}/);
  assert.match(tex, /Orbital 2p\./);
  // Sem retrato não sai `\includegraphics{}` vazio, que o LaTeX recusa.
  const semRetrato = objeto3d.toTeX(bloco({ legenda: 'Só legenda.' }), contexto);
  assert.equal(/includegraphics/u.test(semRetrato), false);
});

test('o ToTeX é o mesmo da figura — a delegação é o contrato, não um detalhe', () => {
  // Se alguém reimplementar a legenda aqui em vez de delegar, os dois divergem
  // e o vão medido no PDF deixa de valer para um dos dois lados.
  const dados = { imagem: 'imagens/x.png', legenda: 'Cena qualquer.', credito: 'Autoria Própria' };
  assert.equal(
    objeto3d.toTeX(bloco(dados), contexto),
    figura.toTeX({ id: 'f1', tipo: 'figura', dados }, contexto),
  );
});

test('a cena é preservada em `dados`, e o paginador não a lê', () => {
  const cena = { nos: [1, 2], faces: [[1, 2]] };
  const dados = { imagem: 'imagens/x.png', cena, nuvem: { capacidade: '3d.orbital' }, legenda: 'Orbital.' };
  const fatias = objeto3d.fatias(bloco(dados), contexto);
  assert.ok(fatias.length >= 1);
  // O paginador desenha o retrato; a geometria viaja junto no bloco e não vira HTML.
  assert.equal(/nos|faces/u.test(JSON.stringify(fatias)), false, 'a geometria vazou para a folha');
  assert.deepEqual(dados.cena, cena, 'a cena foi mutada ao desenhar');
});

test('sem retrato o bloco avisa em vez de mostrar imagem quebrada', () => {
  const html = objeto3d.fatias(bloco({ legenda: 'Sem retrato.' }), contexto)[0].html;
  assert.match(html, /sem-imagem|objeto-3d-wrap/u);
  assert.equal(/<img/u.test(html), false, 'desenhou <img> sem arquivo');
});

test('a procedência chega ao documento e não traz plano nem preço', () => {
  const dados = {
    imagem: 'imagens/x.png',
    legenda: 'Cena.',
    nuvem: { capacidade: '3d.superficie', titulo: 'Superfície', entradas: { expressao: 'sin(x)' }, geradoEm: '2026-10-06' },
  };
  const tex = objeto3d.toTeX(bloco(dados), contexto);
  // A fronteira: nada de plano/preço no que é exportado.
  for (const proibido of ['plano', 'preco', 'preço', 'quota']) {
    assert.ok(!tex.toLowerCase().includes(proibido), `o .tex vazou "${proibido}"`);
  }
  // E a procedência está no bloco, que é de onde o painel a lê para regerar.
  assert.equal(dados.nuvem.capacidade, '3d.superficie');
  assert.equal(objeto3d.fields(bloco(dados)).some(({ key }) => key === 'nuvem'), false,
    'a procedência técnica não deve aparecer como campo editável no inspetor');
});
