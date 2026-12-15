// filepath: web/src/blocks/espaco-resposta.test.mjs
// O espaço para resposta é IMPRESSO: linhas pautadas na folha, altura exata e
// nenhum campo de digitação. As atividades são resolvidas no papel.

import test from 'node:test';
import assert from 'node:assert/strict';
import { instalarDomFalso } from '../test-dom.mts';

instalarDomFalso();
const { blocks } = await import('./registry.ts');
const { linhasDaResposta, estiloDaResposta } = await import('./registry/blocos/espaco-resposta.ts');
const { CATALOGO, defaultsDoTipo } = await import('./catalogo.mts');

const def = blocks['espaco-resposta'];

test('o tipo existe no registry, no catálogo e na paleta', () => {
  assert.ok(def, 'espaco-resposta precisa estar no registry');
  assert.ok(CATALOGO.some((tipo) => tipo.tipo === 'espaco-resposta'));
  assert.equal(def.categoria, 'exercicios');
  assert.equal(def.label, 'Espaço para resposta');
});

test('as linhas são limitadas a 1..30 e o padrão é 6', () => {
  assert.equal(linhasDaResposta({ linhas: '6' }), 6);
  assert.equal(linhasDaResposta({ linhas: '0' }), 1);
  assert.equal(linhasDaResposta({ linhas: '99' }), 30);
  assert.equal(linhasDaResposta({ linhas: 'abc' }), 6);
  assert.equal(linhasDaResposta({}), 6);
  assert.equal(linhasDaResposta(undefined), 6);
  assert.equal(linhasDaResposta({ linhas: '4.7' }), 4);
});

test('a aparência aceita linhas, quadriculado e caixa; blocos antigos usam linhas', () => {
  assert.equal(estiloDaResposta({ estilo: 'linhas' }), 'linhas');
  assert.equal(estiloDaResposta({ estilo: 'quadriculado' }), 'quadriculado');
  assert.equal(estiloDaResposta({ estilo: 'caixa' }), 'caixa');
  assert.equal(estiloDaResposta({ estilo: 'inventado' }), 'linhas');
  assert.equal(estiloDaResposta({}), 'linhas');
});

test('a folha recebe o rótulo e as linhas, sem campo editável de resposta', () => {
  const b = { id: 'r1', dados: { rotulo: 'Cálculo', linhas: '8' } };
  const fatias = def.fatias(b, {});
  assert.equal(fatias.length, 1);
  const fatia = fatias[0];
  assert.equal(fatia.fatiar, null, 'o espaço não pode ser cortado no meio');
  assert.match(fatia.html, /class="espaco-resposta"/u);
  assert.match(fatia.html, /--linhas-resposta:8/u);
  assert.match(fatia.html, />Cálculo</u);
  assert.match(fatia.html, /class="linhas"/u);
  assert.match(fatia.html, /data-estilo="linhas"/u);
  // Não há campo de resposta no site: nada de contenteditable no miolo.
  assert.doesNotMatch(fatia.html.split('class="linhas"')[1], /contenteditable/u);
});

test('sem rótulo o espaço sai só com as linhas', () => {
  const fatias = def.fatias({ id: 'r2', dados: { rotulo: '  ', linhas: '3' } }, {});
  assert.doesNotMatch(fatias[0].html, /class="rotulo"/u);
  assert.match(fatias[0].html, /--linhas-resposta:3/u);
});

test('o LaTeX imprime uma pauta por linha, com LaTeX puro', () => {
  const tex = def.toTeX({ id: 'r3', dados: { rotulo: 'Resposta', linhas: '4' } });
  assert.equal((tex.match(/\\rule\{\\linewidth\}\{0\.4pt\}/gu) || []).length, 4);
  assert.match(tex, /Resposta/u);
  // Nada de pacote novo: só \par, \noindent, \vspace e \rule.
  assert.doesNotMatch(tex, /\\(?:usepackage|begin|end)\{/u);
});

test('LaTeX preserva caixa e quadriculado sem pacote externo', () => {
  const caixa = def.toTeX({ id: 'rc', dados: { linhas: '4', estilo: 'caixa' } });
  assert.match(caixa, /\\fbox\{\\parbox\[t\]\[36mm\]/u);
  const grade = def.toTeX({ id: 'rg', dados: { linhas: '3', estilo: 'quadriculado' } });
  assert.match(grade, /\\begin\{tabular\*\}\{\\linewidth\}/u);
  assert.equal((grade.match(/\\hline/gu) || []).length, 4);
  assert.doesNotMatch(grade, /\\(?:usepackage|begin\{tikzpicture\})/u);
});

test('o resumo da lista lateral diz o rótulo e a quantidade de linhas', () => {
  assert.equal(def.resumo({ dados: { rotulo: 'Resposta', linhas: '6' } }), 'Resposta · 6 linha(s)');
  assert.equal(def.resumo({ dados: { linhas: '2' } }), 'Resposta · 2 linha(s)');
});

test('os defaults do catálogo alimentam um bloco válido', () => {
  const dados = defaultsDoTipo('espaco-resposta');
  // `estilo` é opcional: sem ele o bloco usa "linhas" (ver `estiloDaResposta`).
  assert.deepEqual(dados, { rotulo: 'Resposta', linhas: '6' });
  // 4 campos de antes + 7 opcionais (rótulo flutuante, altura, papel, lado e desenho).
  assert.equal(def.fields.length, 11);
});

const VERSAO_ALUNO = { documento: { metadadosAcademicos: { material: { versao: 'aluno' } } } };
const VERSAO_PROFESSOR = { documento: { metadadosAcademicos: { material: { versao: 'professor' } } } };

test('o gabarito sai dentro das linhas na versão do professor, com as marcações', () => {
  const b = { id: 'g1', dados: { rotulo: '', linhas: '3', resposta: '6 ÷ 2 = **3 porções**.' } };
  const miolo = def.fatias(b, VERSAO_PROFESSOR)[0].html.split('class="linhas"')[1];
  assert.match(miolo, /class="gabarito"/u);
  assert.match(miolo, /data-campo="resposta"/u);
  assert.match(miolo, /<b>3<\/b> <b>porções<\/b>/u);
});

test('a versão do aluno não leva o gabarito, nem editável, e mantém as mesmas linhas', () => {
  const b = { id: 'g2', dados: { rotulo: '', linhas: '3', resposta: 'Segredo do professor' } };
  const html = def.fatias(b, VERSAO_ALUNO)[0].html;
  assert.doesNotMatch(html, /Segredo|class="gabarito"|contenteditable/u);
  assert.match(html, /--linhas-resposta:3/u);
});

test('quem mantém as resoluções na versão do aluno mantém também o gabarito', () => {
  const ctx = { documento: { metadadosAcademicos: { material: { versao: 'aluno', ocultosNoAluno: ['dica'] } } } };
  const b = { id: 'g3', dados: { linhas: '2', resposta: 'Visível' } };
  assert.match(def.fatias(b, ctx)[0].html, /Visível/u);
});

test('o LaTeX imprime o gabarito na do professor e só comenta na do aluno, sem mudar a altura', () => {
  const material = (versao) => ({ versao, ocultosNoAluno: ['dica', 'resolucao', 'orientacao'] });
  for (const estilo of ['caixa', 'linhas', 'quadriculado']) {
    const b = { id: 'g4', dados: { linhas: '2', estilo, resposta: 'Linha um **forte**\n\nLinha dois' } };
    const prof = def.toTeX(b, { material: material('professor') });
    assert.match(prof, /\\textbf\{forte\}/u, estilo);
    assert.doesNotMatch(prof, /^%/mu, estilo);
    const aluno = def.toTeX(b, { material: material('aluno') });
    assert.doesNotMatch(aluno, /^[^%\n]*Linha um/mu, estilo);
    assert.match(aluno, /^% Linha um/mu, estilo);
    assert.doesNotMatch(aluno, /\\(?:begin|end)\{comment\}/u, estilo);
  }
});

test('a caixa vazia do LaTeX tem conteúdo para não sair estreita', () => {
  const tex = def.toTeX({ id: 'rv', dados: { linhas: '2', estilo: 'caixa' } });
  assert.match(tex, /\\parbox\[t\]\[18mm\]\[t\]\{\.98\\linewidth\}\{\\small\\strut/u);
});
