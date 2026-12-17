// A identificação da figura tem de ACOMPANHAR AS MARGENS DA ILUSTRAÇÃO
// (NBR 14724:2024 §5.8): os dois modelos oficiais medidos — o TG do ITA
// (`4.Modelo_TG.pdf` p.26/40/42) e o `.docx` da UNIFESP (p.24/26/27/28) —
// começam a legenda no MESMO x da imagem, e não na mancha.
//
// No ITA vale a `ita.cls`: a moldura é só da imagem e a legenda usa a mancha.
//
// O que este teste prende é a ESTRUTURA que faz isso valer: imagem e legenda
// dentro de uma moldura que carrega o teto de largura da figura. Sem ela a
// legenda vira uma caixa de 165 mm e atravessa a mancha — foi o estado antigo,
// e o `conferir-conformidade.py` mede as duas caixas no navegador para provar.
import test from 'node:test';
import assert from 'node:assert/strict';
import { instalarDomFalso } from '../test-dom.mts';

// O bloco da figura alcança o MathLive (pelo desenho da equação), que exige DOM
// no momento do import — daí o import dinâmico depois de instalar o DOM falso.
instalarDomFalso();
const { figura } = await import('./registry/blocos/figura.ts');

const contextoDe = (perfil) => ({ documento: { estilo: { id: perfil } }, numeros: new Map(), rotulos: {} });
const bloco = (dados) => ({ id: 'f1', tipo: 'figura', dados });

const htmlDe = (dados, perfil = 'tese-unifesp') => figura.fatias(bloco(dados), contextoDe(perfil))[0].html;

test('imagem e legenda ficam na mesma moldura, com o teto de largura da figura', () => {
  const html = htmlDe({
    imagem: 'diagrama.png', figuraLargura: '60', legenda: 'O que o desenho mostra.', credito: 'Autoria Própria',
  });
  assert.match(html, /<div class="figura-moldura" style="max-width:60\.0000%">/);
  // A ordem é imagem e depois a legenda, as duas DENTRO da moldura.
  const abre = html.indexOf('<div class="figura-moldura"');
  const imagem = html.indexOf('figura-imagem-wrap');
  const legenda = html.indexOf('class="legenda');
  const fecha = html.lastIndexOf('</div></figure>');
  assert.ok(abre < imagem && imagem < legenda && legenda < fecha,
    `ordem inesperada: moldura ${abre}, imagem ${imagem}, legenda ${legenda}, fim ${fecha}`);
  assert.equal((html.match(/figura-moldura/gu) || []).length, 1, 'a moldura aparece mais de uma vez');
});

test('no ITA a legenda fica fora da moldura e ocupa a mancha', () => {
  for (const perfil of ['tg-ita', 'tese-ita']) {
    const html = htmlDe({ imagem: 'diagrama.png', figuraLargura: '60', legenda: 'Uma legenda.', credito: '' }, perfil);
    assert.match(html, /<div class="figura-moldura" style="max-width:60\.0000%"><div class="figura-imagem-wrap">.*<\/div><\/div><\/div><figcaption class="legenda/u, perfil);
    assert.match(html, /<span class="travessao"> – <\/span>/u, perfil);
    const tex = figura.toTeX(bloco({ imagem: 'diagrama.png', figuraLargura: '60', legenda: 'Uma legenda.' }), { perfil });
    assert.match(tex, /includegraphics\[width=0\.6\\linewidth\]/u, perfil);
    assert.doesNotMatch(tex, /minipage/u, perfil);
  }
});

test('sem largura declarada a moldura não inventa teto', () => {
  const html = htmlDe({ imagem: 'diagrama.png', legenda: 'Legenda.', credito: 'Autoria Própria' });
  assert.match(html, /<div class="figura-moldura">/);
  assert.equal(/figura-moldura" style/.test(html), false);
});

test('a largura da figura usa o controle genérico de slider e número', () => {
  const campo = figura.fields(bloco({})).find(({ key }) => key === 'figuraLargura');
  assert.deepEqual([campo.tipo, campo.min, campo.max, campo.passo], ['faixa', 1, 100, 1]);
});

// Na UNIP a figura é um FLUTUANTE do LaTeX: o mockup medido marca `unip-float`,
// que o CSS usa para o vão de `--unip-float-gap` (7,9701 pt) acima e abaixo.
test('a figura da UNIP leva a classe do flutuante, e só ela', async () => {
  const { instalarDomFalso } = await import('../test-dom.mts');
  instalarDomFalso();
  const { figura } = await import('./registry/blocos/figura.ts');
  const bloco = { id: 'f1', tipo: 'figura', dados: { imagem: 'x.png', legenda: 'Desenho.', credito: 'Autoria Própria' } };
  const htmlDe = (perfil) => figura.fatias(bloco, {
    documento: { estilo: { id: perfil } }, numeros: new Map(), rotulos: {},
  })[0].html;
  assert.match(htmlDe('tcc-unip'), /<figure class="figura unip-float"/);
  for (const perfil of ['tg-ita', 'tese-ita', 'tese-unifesp']) {
    assert.equal(/unip-float/.test(htmlDe(perfil)), false, `${perfil} não é flutuante`);
  }
});
