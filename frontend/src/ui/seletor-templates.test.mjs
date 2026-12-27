// Testes da busca/filtro do seletor de templates. Só o módulo puro: o modal
// consome estas funções e não decide nada sozinho.
//
//   node --test frontend/src/ui/seletor-templates.test.mjs

import test from 'node:test';
import assert from 'node:assert/strict';

import { GRUPO_PADRAO, catalogoPadrao, criarCatalogoPerfis } from '../perfis/documento.mts';
import {
  PLACA_PADRAO_DO_LOGO,
  combinaBusca,
  contagemPorGrupo,
  contrasteDoLogo,
  dobrarTexto,
  filtrarTemplates,
  gruposDoCatalogo,
  instituicoesDoCatalogo,
  razaoDeContraste,
  totalDeTemplates,
} from './seletor-templates.mts';

/** Um perfil pelo id: o catálogo é reordenado por grupo, o teste não depende da posição. */
const perfil = (id) => catalogoPadrao.find((p) => p.id === id);

test('a busca ignora acento e caixa', () => {
  assert.equal(dobrarTexto('Pós-Graduação'), 'pos-graduacao');
  assert.equal(combinaBusca(perfil('tese-ita'), 'POS'), true);
  assert.equal(combinaBusca(perfil('tese-ita'), 'pos graduacao'), true);
  assert.equal(combinaBusca(perfil('tese-ita'), 'dissertacao'), true);
});

test('a busca casa por pedaços em nome, grupo, descrição e termos', () => {
  const artbook = perfil('artbook');
  const tgIta = perfil('tg-ita');
  assert.equal(combinaBusca(artbook, 'livro'), true);
  assert.equal(combinaBusca(artbook, 'apostila'), true);
  assert.equal(combinaBusca(artbook, 'tese'), false);
  assert.equal(combinaBusca(tgIta, 'ita'), true);
  assert.equal(combinaBusca(tgIta, 'tg'), true);
  assert.equal(combinaBusca(tgIta, 'unifesp'), false);
  // Duas palavras: todas precisam casar.
  assert.equal(combinaBusca(tgIta, 'tg ita'), true);
  assert.equal(combinaBusca(tgIta, 'tg unifesp'), false);
});

test('busca vazia não filtra nada', () => {
  assert.equal(combinaBusca(perfil('artbook'), ''), true);
  assert.equal(combinaBusca(perfil('artbook'), '   '), true);
  assert.equal(totalDeTemplates(filtrarTemplates(catalogoPadrao, { busca: '' })), catalogoPadrao.length);
});

test('o catálogo agrupa por instituição, sem repetir e na ordem de registro', () => {
  assert.deepEqual(gruposDoCatalogo(catalogoPadrao), ['Autoral', 'ITA', 'UNIP', 'UNIFESP', 'USP', 'FAPESP', 'Pôsteres acadêmicos']);
  assert.deepEqual(contagemPorGrupo(catalogoPadrao), [
    // Autoral: Artbook, dois Rose, Nuwell-Report e as duas páginas limpas (1 e 2 colunas).
    { grupo: 'Autoral', total: 6 },
    { grupo: 'ITA', total: 2 },
    { grupo: 'UNIP', total: 1 },
    { grupo: 'UNIFESP', total: 1 },
    { grupo: 'USP', total: 2 },
    { grupo: 'FAPESP', total: 2 },
    { grupo: 'Pôsteres acadêmicos', total: 4 },
  ]);
});

test('o filtro de grupo isola um grupo e mantém a ordem do catálogo', () => {
  const grupos = filtrarTemplates(catalogoPadrao, { grupo: 'ITA' });
  assert.equal(grupos.length, 1);
  assert.equal(grupos[0].grupo, 'ITA');
  assert.deepEqual(grupos[0].templates.map(({ id }) => id), ['tg-ita', 'tese-ita']);
  assert.equal(totalDeTemplates(filtrarTemplates(catalogoPadrao, { grupo: null })), catalogoPadrao.length);
});

test('busca e grupo se combinam, e o resultado vazio volta sem grupo fantasma', () => {
  const grupos = filtrarTemplates(catalogoPadrao, { busca: 'tese', grupo: 'ITA' });
  assert.deepEqual(grupos.map((g) => g.grupo), ['ITA']);
  assert.deepEqual(grupos[0].templates.map(({ id }) => id), ['tese-ita']);

  const vazio = filtrarTemplates(catalogoPadrao, { busca: 'mestrado', grupo: 'UNIP' });
  assert.deepEqual(vazio, []);
  assert.equal(totalDeTemplates(vazio), 0);
});

test('busca sem resultado não inventa grupo', () => {
  const grupos = filtrarTemplates(catalogoPadrao, { busca: 'nao-existe-999' });
  assert.deepEqual(grupos, []);
});

test('um template sem grupo cai em Geral, e o grupo pode ser textual', () => {
  const catalogo = criarCatalogoPerfis([
    { id: 'a', nome: 'A', css: ['css/a.css'], composicao: 'uma-coluna' },
    { id: 'b', nome: 'B', css: ['css/b.css'], composicao: 'uma-coluna', grupo: '  ' },
    { id: 'c', nome: 'C', css: ['css/c.css'], composicao: 'uma-coluna', grupo: 'ITA' },
  ]);
  assert.deepEqual(catalogo.map(({ grupo }) => grupo), [GRUPO_PADRAO, GRUPO_PADRAO, 'ITA']);
  assert.deepEqual(filtrarTemplates(catalogo, { grupo: GRUPO_PADRAO }).map((g) => g.grupo), [GRUPO_PADRAO]);
  assert.equal(filtrarTemplates(catalogo, { grupo: GRUPO_PADRAO })[0].templates.length, 2);
});

test('os termos do catálogo são opcionais e viram lista congelada', () => {
  const [comTermos, semTermos] = [catalogoPadrao[0], criarCatalogoPerfis([
    { id: 'x', nome: 'X', css: ['css/x.css'], composicao: 'uma-coluna' },
  ])[0]];
  assert.ok(comTermos.termos.length > 0);
  assert.deepEqual(semTermos.termos, []);
  assert.ok(Object.isFrozen(semTermos.termos));
  // Um termo em branco não vira agulha vazia (que casaria com tudo).
  const comBranco = criarCatalogoPerfis([
    { id: 'y', nome: 'Y', css: ['css/y.css'], composicao: 'uma-coluna', termos: ['  ', 'ok'] },
  ])[0];
  assert.deepEqual(comBranco.termos, ['ok']);
});

test('cada grupo vira um cartão de entrada, com identidade, contagem e o ativo marcado', () => {
  const instituicoes = instituicoesDoCatalogo(catalogoPadrao, 'tese-unifesp');
  assert.deepEqual(instituicoes.map((i) => [i.grupo, i.total, i.contemAtivo]), [
    ['Autoral', 6, false],
    ['ITA', 2, false],
    ['UNIP', 1, false],
    ['UNIFESP', 1, true],
    ['USP', 2, false],
    ['FAPESP', 2, false],
    ['Pôsteres acadêmicos', 4, false],
  ]);
  // O cartão quadrado desenha o logo oficial quando existe; o desenho de
  // reserva cobre quem não tem (o grupo Autoral, que não é instituição).
  for (const { identidade } of instituicoes) {
    assert.match(identidade.cor, /^#[0-9a-fA-F]{6}$/);
    assert.ok(identidade.logo || identidade.icone, `sem marca em ${identidade.cor}`);
    if (identidade.logo) assert.match(identidade.logo, /^imagens\/instituicoes\//);
  }
  // As três faculdades usam o ARQUIVO do logo oficial.
  const porGrupo = new Map(instituicoes.map((i) => [i.grupo, i.identidade]));
  assert.equal(porGrupo.get('ITA').logo, 'imagens/instituicoes/ita.svg');
  assert.equal(porGrupo.get('UNIP').logo, 'imagens/instituicoes/unip.svg');
  assert.equal(porGrupo.get('UNIFESP').logo, 'imagens/instituicoes/unifesp.png');
  assert.equal(porGrupo.get('USP').logo, 'imagens/instituicoes/usp.svg');
  assert.equal(porGrupo.get('Autoral').logo, null);
  // Sem ativo informado, nenhum cartão fica marcado.
  assert.equal(instituicoesDoCatalogo(catalogoPadrao).some((i) => i.contemAtivo), false);
});

test('a cor do grupo é a mesma em todos os perfis dele', () => {
  const porGrupo = new Map();
  for (const p of catalogoPadrao) {
    const anterior = porGrupo.get(p.grupo);
    if (anterior) assert.equal(p.identidade.cor, anterior);
    else porGrupo.set(p.grupo, p.identidade.cor);
  }
  assert.equal(porGrupo.size, 7);
});

test('grupo sem identidade declarada ganha monograma e cor neutra', () => {
  const [perfil] = criarCatalogoPerfis([
    { id: 'x', nome: 'X', css: ['css/x.css'], composicao: 'uma-coluna', grupo: 'Faculdade Nova' },
  ]);
  assert.match(perfil.identidade.icone, /^<svg /);
  assert.match(perfil.identidade.icone, />FA</);
  assert.equal(perfil.identidade.cor, '#6B6459');
});

test('logo com caminho inválido não entra; sobra o desenho de reserva', () => {
  const [foraDaPasta, comTravessia, externo, semExtensao] = criarCatalogoPerfis([
    { id: 'a', nome: 'A', css: ['css/a.css'], composicao: 'uma-coluna', grupo: 'A',
      identidade: { logo: 'logo.png' } },
    { id: 'b', nome: 'B', css: ['css/b.css'], composicao: 'uma-coluna', grupo: 'B',
      identidade: { logo: 'imagens/../fora.png' } },
    { id: 'c', nome: 'C', css: ['css/c.css'], composicao: 'uma-coluna', grupo: 'C',
      identidade: { logo: 'https://exemplo.com/logo.png' } },
    { id: 'd', nome: 'D', css: ['css/d.css'], composicao: 'uma-coluna', grupo: 'D',
      identidade: { logo: 'imagens/instituicoes/logo' } },
  ]);
  for (const perfil of [foraDaPasta, comTravessia, externo, semExtensao]) {
    assert.equal(perfil.identidade.logo, null);
    assert.match(perfil.identidade.icone, /^<svg /);
  }
});

test('ícone com script ou sem ser svg não entra; cor inválida cai na neutra', () => {
  const [comScript, semSvg, corRuim] = criarCatalogoPerfis([
    { id: 'a', nome: 'A', css: ['css/a.css'], composicao: 'uma-coluna', grupo: 'A',
      identidade: { icone: '<svg onload="alert(1)"></svg>', cor: '#123456' } },
    { id: 'b', nome: 'B', css: ['css/b.css'], composicao: 'uma-coluna', grupo: 'B',
      identidade: { icone: '<img src=x>', cor: 'vermelho' } },
    { id: 'c', nome: 'C', css: ['css/c.css'], composicao: 'uma-coluna', grupo: 'C',
      identidade: { icone: '<svg viewBox="0 0 1 1"></svg>', cor: 'azul' } },
  ]);
  assert.equal(comScript.identidade.cor, '#123456');
  assert.doesNotMatch(comScript.identidade.icone, /onload/);
  assert.match(semSvg.identidade.icone, />B</);
  assert.equal(semSvg.identidade.cor, '#6B6459');
  assert.equal(corRuim.identidade.cor, '#6B6459');
  assert.match(corRuim.identidade.icone, /^<svg viewBox="0 0 1 1">/);
});

test('todo logo colorido tem contraste suficiente na superfície do cartão', () => {
  // Este teste existe por um defeito real: o logo oficial do UNIP é amarelo
  // (#FFED00) e, sobre o papel claro do modal, ficava em 1,2:1 — ilegível.
  // A WCAG pede 3:1 para elemento gráfico.
  const MINIMO = 3;
  const vistas = new Set();
  for (const perfil of catalogoPadrao) {
    if (vistas.has(perfil.grupo)) continue;
    vistas.add(perfil.grupo);
    const { identidade } = perfil;
    if (!identidade.logoCor) continue;
    const razao = contrasteDoLogo(identidade);
    assert.ok(razao >= MINIMO,
      `${perfil.grupo}: logo ${identidade.logoCor} sobre ${identidade.fundo ?? PLACA_PADRAO_DO_LOGO} = ${razao.toFixed(2)}:1 (mínimo ${MINIMO}:1)`);
  }
});

test('a razão de contraste segue a WCAG e a placa padrão é clara', () => {
  assert.equal(Math.round(razaoDeContraste('#FFFFFF', '#000000')), 21);
  assert.equal(Math.round(razaoDeContraste('#000000', '#000000')), 1);
  // Amarelo do UNIP: ilegível na placa clara, legível no azul institucional.
  assert.ok(razaoDeContraste('#FFED00', PLACA_PADRAO_DO_LOGO) < 1.5);
  assert.ok(razaoDeContraste('#FFED00', '#0B4C8C') > 5);
  // O amarelo contra a placa PADRÃO (clara) é o caso que exige `fundo`
  // declarado: se alguém remover o fundo do UNIP, este número cai e o teste de
  // contraste acima falha.
  assert.ok(razaoDeContraste('#FFED00', PLACA_PADRAO_DO_LOGO) < 3);
});

test('o grupo sem cor de logo declarada não tem contraste a conferir', () => {
  const ita = catalogoPadrao.find((p) => p.id === 'tg-ita');
  assert.equal(ita.identidade.logoCor, null);
  assert.equal(contrasteDoLogo(ita.identidade), null);
  // E o UNIP declara fundo e cor, para o teste acima ter o que medir.
  const unip = catalogoPadrao.find((p) => p.id === 'tcc-unip');
  assert.equal(unip.identidade.logoCor, '#FFED00');
  assert.equal(unip.identidade.fundo, '#0B4C8C');
  assert.ok(contrasteDoLogo(unip.identidade) > 7);
});
