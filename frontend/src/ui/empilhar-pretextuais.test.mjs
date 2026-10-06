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
const { empilhadoPorPadrao, atualizarEmpilhamentoPretextuais } = await import('./empilhar-pretextuais.mts');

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
