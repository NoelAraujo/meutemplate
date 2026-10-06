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
const { empilhadoPorPadrao, ancoraDaPilha, temPilha, atualizarEmpilhamentoPretextuais } =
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
