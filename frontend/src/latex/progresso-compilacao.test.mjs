import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatarTempoDecorrido,
  normalizarProgressoEstruturado,
  percentualDoProgresso,
  progressoDaMensagem,
} from './progresso-compilacao.mts';

test('progresso estruturado é normalizado e o texto legado continua aceito', () => {
  const estruturado = progressoDaMensagem({
    progresso: 'Compondo as páginas · passagem 2',
    progressoEstruturado: {
      etapa: 'passagem', fase: 'compilacao', texto: 'Passagem 2 de até 4',
      passagem: 2, limitePassagens: 4, porcentagem: 40, tempo: 1200,
    },
    pages: [],
  });
  assert.deepEqual(estruturado, {
    etapa: 'passagem', fase: 'compilacao', texto: 'Passagem 2 de até 4',
    passagem: 2, limitePassagens: 4, porcentagem: 40, tempo: 1200,
  });
  assert.deepEqual(progressoDaMensagem({ progresso: 'Preparando o compilador' }), {
    etapa: 'preparacao', fase: 'preparacao', texto: 'Preparando o compilador',
  });
  assert.deepEqual(progressoDaMensagem({ progresso: 'Compondo as páginas · passagem 3' }), {
    etapa: 'passagem', fase: 'compilacao', texto: 'Compondo as páginas · passagem 3', passagem: 3,
  });
  assert.equal(progressoDaMensagem({ progresso: 'Recompilando com as referências anteriores…' }).limitePassagens, 1);
  assert.equal(progressoDaMensagem({ pages: [] }), null);
  assert.equal(progressoDaMensagem({}), null);
  assert.equal(progressoDaMensagem(null), null);
});

test('progresso estruturado inválido cai para o texto legado', () => {
  const progresso = progressoDaMensagem({
    progresso: 'Compilando LaTeX',
    progressoEstruturado: { etapa: 'passagem', fase: 'compilacao', texto: '' },
  });
  assert.equal(progresso.texto, 'Compilando LaTeX');
  assert.deepEqual(normalizarProgressoEstruturado({ texto: 'Passagem 1 de até 4', passagem: 0, limitePassagens: -1, porcentagem: 150 }),
    { etapa: 'compilacao', fase: 'compilacao', texto: 'Passagem 1 de até 4', porcentagem: 100 });
});

test('percentual avança por marcos e pelas passagens sem recuar', () => {
  const p = (etapa, extra = {}) => ({ etapa, fase: 'compilacao', texto: '', ...extra });
  assert.equal(percentualDoProgresso(p('preparacao')), 5);
  assert.equal(percentualDoProgresso(p('motor')), 10);
  assert.equal(percentualDoProgresso(p('passagem', { passagem: 1, limitePassagens: 4 })), 15);
  assert.equal(percentualDoProgresso(p('biber')), 25);
  assert.equal(percentualDoProgresso(p('indice')), 31);
  const p2 = percentualDoProgresso(p('passagem', { passagem: 2, limitePassagens: 4 }));
  const p3 = percentualDoProgresso(p('passagem', { passagem: 3, limitePassagens: 4 }));
  const p4 = percentualDoProgresso(p('passagem', { passagem: 4, limitePassagens: 4 }));
  assert.ok(p2 > 31 && p2 < p3 && p3 < p4 && p4 < percentualDoProgresso(p('captura')));
  assert.equal(percentualDoProgresso(p('passagem', { passagem: 10, limitePassagens: 4 })), p4);
  assert.equal(percentualDoProgresso(p('passagem', { passagem: 2 })), p2, 'sem limite usa o máximo do pipeline');
  assert.equal(percentualDoProgresso(p('passagem', { passagem: 1, limitePassagens: 1 })), 15);
  assert.equal(percentualDoProgresso(p('passagem', { passagem: 2, limitePassagens: 4, porcentagem: 40 })), 40);
  assert.equal(percentualDoProgresso(p('finalizacao')), 97);
});

test('tempo decorrido aparece no formato min:seg', () => {
  assert.equal(formatarTempoDecorrido(0), '0:00');
  assert.equal(formatarTempoDecorrido(999), '0:00');
  assert.equal(formatarTempoDecorrido(12000), '0:12');
  assert.equal(formatarTempoDecorrido(61000), '1:01');
  assert.equal(formatarTempoDecorrido(-5), '0:00');
  assert.equal(formatarTempoDecorrido(Number.NaN), '0:00');
});
