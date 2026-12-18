// O empilhamento das páginas pré-textuais na bancada.
//
// O padrão é EMPILHADO: o autor que nunca mexeu na opção vê a capa e a abertura
// do primeiro capítulo em foco, com as demais pré-textuais recolhidas atrás da
// capa. O `localStorage` guarda a EXCEÇÃO — só um "nao" gravado desliga.
import test from 'node:test';
import assert from 'node:assert/strict';
import { instalarDomFalso } from '../test-dom.mts';

// O DOM falso vem ANTES: o módulo observa o DOM na importação.
instalarDomFalso({});
const { intervalosCapitulos, empilhadoPorPadrao, ancoraDaPilha, temPilha, fimDaPilha, desenhoDaPilha, atualizarEmpilhamentoPretextuais } =
  await import('./empilhar-pretextuais.mts');

test('o empilhamento nasce LIGADO; só o "nao" gravado desliga', () => {
  assert.equal(empilhadoPorPadrao(null), true, 'quem nunca mexeu vê empilhado');
  assert.equal(empilhadoPorPadrao('sim'), true, 'quem já ligou continua ligado');
  assert.equal(empilhadoPorPadrao('nao'), false, 'a exceção é o desligado');
});

test('sem as folhas na tela, atualizar o empilhamento não quebra', () => {
  // O módulo é de WIRING: ele lê `#paginas` e o botão na importação. Sem eles
  // (o caso do Node e o de uma tela ainda não desenhada) a função só sai.
  assert.doesNotThrow(() => atualizarEmpilhamentoPretextuais());
});

// As classes reais das folhas (`app/folhas.ts` escreve `papel-pretextual` em
// todas as pré-textuais, com o id no sufixo).
const CAPA = ['papel', 'papel-pretextual', 'papel-pretextual-capa'];
const ROSTO = ['papel', 'papel-pretextual', 'papel-pretextual-rosto'];
const SUMARIO = ['papel', 'papel-pretextual', 'papel-pretextual-sumario'];
const CONTEUDO = ['papel'];
const EM_BRANCO = ['papel', 'papel-em-branco-unip'];

test('a âncora é a PRIMEIRA pré-textual — a Tese ITA não tem capa', () => {
  // TG ITA / UNIP: a capa é a âncora.
  assert.equal(ancoraDaPilha([CAPA, ROSTO, SUMARIO, CONTEUDO]), 0);
  // TESE ITA: não há capa; as pré-textuais começam na folha de rosto. Era aqui
  // que o recurso sumia — o critério antigo exigia uma capa.
  assert.equal(ancoraDaPilha([ROSTO, SUMARIO, CONTEUDO]), 0);
  assert.equal(ancoraDaPilha([CONTEUDO, CONTEUDO]), -1, 'sem pré-textual não há âncora');
});

test('tem o que empilhar quando há pré-textuais depois da âncora', () => {
  assert.equal(temPilha([ROSTO, SUMARIO, CONTEUDO]), true, 'o caso da dissertação do ITA');
  assert.equal(temPilha([CAPA, ROSTO, SUMARIO, CONTEUDO]), true, 'TG ITA e UNIP');
  assert.equal(temPilha([CAPA, CONTEUDO]), false, 'uma pré-textual só não forma pilha');
  assert.equal(temPilha([CONTEUDO, CONTEUDO]), false, 'Artbook não tem pré-textual');
  // A branca de paridade também pertence à sequência pré-textual (UNIP e USP).
  assert.equal(temPilha([CAPA, EM_BRANCO, CONTEUDO]), true);
});

test('o CONTRATO: com a pilha ligada só a âncora aparece, e a próxima folha é a escrita', () => {
  // A sequência real da UNIFESP: capa, rosto, ficha, identificação, aprovação,
  // declaração, resumo, abstract, sumário — e só então a introdução.
  const unifesp = [CAPA, ROSTO, ROSTO, ROSTO, ROSTO, ROSTO, SUMARIO, SUMARIO, SUMARIO, CONTEUDO, CONTEUDO];
  const fim = fimDaPilha(unifesp);
  assert.equal(fim, 9, 'recolhe TUDO o que é pré-textual: a próxima visível é a 10.ª, a introdução');
  assert.equal(unifesp[fim], CONTEUDO, 'a folha seguinte é a primeira escrita');
  // A armadilha que quebrou este desenho: na UNIFESP o RESUMO já é um
  // `<header class="capitulo">`. O critério é a classe da FOLHA, não o
  // `.capitulo` — por isso `fimDaPilha` não olha para dentro das folhas.
  const comCapituloNoResumo = [CAPA, SUMARIO, SUMARIO, CONTEUDO];
  assert.equal(fimDaPilha(comCapituloNoResumo), 3, 'sumário (que traz .capitulo) não encerra a pilha');
  // Sem capítulo depois (documento só com pré-textuais): recolhe até o fim.
  assert.equal(fimDaPilha([CAPA, SUMARIO, SUMARIO]), 3);
  // A branca de paridade no meio da sequência também é recolhida (UNIP e USP).
  assert.equal(fimDaPilha([CAPA, EM_BRANCO, SUMARIO, CONTEUDO]), 3);
  assert.equal(fimDaPilha([CONTEUDO]), 0, 'sem pré-textual não há pilha');
});

test('folhas especiais depois do conteúdo não ativam uma pilha inexistente', () => {
  assert.equal(temPilha([ROSTO, CONTEUDO, SUMARIO]), false);
  assert.equal(fimDaPilha([ROSTO, CONTEUDO, SUMARIO]), 1);
});
test('duas ou três folhas usam sobreposição sem rotação; pilhas maiores mantêm o leque', () => {
  assert.deepEqual(desenhoDaPilha(1), {estilo:'compacta',folhas:[{angulo:0,deslocamento:4}]});
  assert.equal(desenhoDaPilha(2).folhas.every(f=>f.angulo===0),true);
  assert.equal(desenhoDaPilha(3).estilo,'leque');
  assert.equal(desenhoDaPilha(10).folhas.length,4);
});

test('pilhas terminam no capítulo seguinte ou antes dos pós-textuais', () => {
  assert.deepEqual(intervalosCapitulos([4, 7, 8], 12), [
    { inicio: 4, limite: 7 },
    { inicio: 8, limite: 12 },
  ]);
  assert.deepEqual(intervalosCapitulos([], 12), []);
  assert.deepEqual(intervalosCapitulos([4], 5), []);
});
