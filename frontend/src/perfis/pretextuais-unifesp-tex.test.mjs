// ============================================================================
// Pré-textuais da UNIFESP em TeX (`pretextuais-unifesp-tex.mts`).
//
// É o perfil APROXIMADO: a norma 4.1 não tem classe LaTeX, então as folhas são
// nossas. O que se prova aqui: a ORDEM da norma, o resumo ESTRUTURADO
// (Objetivo/Métodos/Resultados/Conclusões), a declaração de IA (que a norma
// torna obrigatória) e as medidas citadas do CSS.
// ============================================================================

import test from 'node:test';
import assert from 'node:assert/strict';

import { instalarDomFalso } from '../test-dom.mts';

instalarDomFalso();

const { texDosPretextuaisUnifesp } = await import('./pretextuais-unifesp-tex.mts');

const DADOS = {
  titulo: 'Efeito do exercício na plasticidade neural',
  subtitulo: 'Um estudo experimental',
  autores: ['Maria das Graças Silva'],
  cidade: 'São Paulo',
  ano: '2026',
  natureza: 'Tese apresentada à Universidade Federal de São Paulo.',
  orientador: 'Adalberto Santos Dupont',
  orientadorInstituicao: 'Unifesp',
  coorientador: 'Doralice Serra',
  temCoorientador: true,
  unidade: 'Escola Paulista de Medicina',
  programa: 'Programa de Pós-Graduação em Neurologia',
  chefe: 'Prof. Dr. John von Neumann',
  chefeCargo: 'Chefe do Departamento',
  dataAprovacao: '15/12/2026',
  banca0: 'Prof. Dr. Alan Turing',
  banca0Instituicao: 'USP',
  fichaPaginas: '120',
  fichaNatureza: 'Tese (doutorado) -- Universidade Federal de São Paulo.',
  fichaAssuntos: '1. Neurociência.',
  resumoObjetivo: 'Avaliar o efeito do exercício.',
  resumoMetodos: 'Ensaio clínico com 40 participantes.',
  resumoResultados: 'Houve aumento da plasticidade.',
  resumoConclusao: 'O exercício modula a plasticidade.',
  palavrasChave: 'Neurociência\nExercício',
  abstractObjective: 'To evaluate the effect.',
  abstractMethods: 'Clinical trial.',
  abstractResults: 'Plasticity increased.',
  abstractConclusion: 'Exercise modulates plasticity.',
  keywords: 'Neuroscience\nExercise',
  dedicatoria: 'Aos pacientes.',
  temDedicatoria: true,
  agradecimentos: 'Ao orientador.',
  temAgradecimentos: true,
  epigrafe: 'Se vi mais longe.',
  autorEpigrafe: 'Isaac Newton',
  temEpigrafe: true,
};

test('a capa não conta fólio e sai com as medidas do CSS', () => {
  const tex = texDosPretextuaisUnifesp(DADOS);
  assert.ok(tex.includes('\\fontsize{14}{20.7}'),
    'o autor e o título da capa são 14 pt (CSS .unifesp-capa-autor l.370)');
  assert.ok(tex.includes('\\vspace{44.82mm}'),
    'o título fica a 44,82 mm do autor (CSS .unifesp-capa-titulo l.376)');
  assert.ok(tex.includes('\\vspace{53.15mm}'),
    'a natureza fica a 53,15 mm do título (CSS l.386)');
  assert.ok(tex.includes('\\begin{minipage}[t]{82mm}'), 'a natureza ocupa 82 mm à direita');
  assert.ok(tex.includes('não conta fólio'), 'a capa é a parte externa (norma 2.6)');
});

test('a ordem é a da norma 4.1: capa, rosto, ficha, errata, identificação, aprovação…', () => {
  const tex = texDosPretextuaisUnifesp(DADOS);
  const posicao = (marca) => tex.indexOf(marca);
  assert.ok(posicao('Efeito do exercício') < posicao('Universidade Federal de São Paulo'));
  assert.ok(posicao('Universidade Federal de São Paulo') < posicao('Presidente da Banca:'));
  assert.ok(posicao('Presidente da Banca:') < posicao('Objetivo:'));
  assert.ok(posicao('Objetivo:') < posicao('Objective:'), 'o resumo vem antes do abstract');
  // A folha de identificação traz universidade, unidade, programa e a chefia.
  for (const campo of ['Escola Paulista de Medicina', 'Programa de Pós-Graduação em Neurologia',
    'Prof. Dr. John von Neumann']) {
    assert.ok(tex.includes(campo), `faltou ${campo} na identificação`);
  }
  assert.ok(tex.includes('\\vspace{9.08mm}'), 'o vão da tabela de identificação (CSS l.260)');
});

test('o resumo é ESTRUTURADO e a declaração de IA sai sempre', () => {
  const tex = texDosPretextuaisUnifesp(DADOS);
  for (const rotulo of ['Objetivo:', 'Métodos:', 'Resultados:', 'Conclusões:']) {
    assert.ok(tex.includes(`\\textbf{${rotulo}}`), `faltou a seção ${rotulo} do resumo`);
  }
  for (const rotulo of ['Objective:', 'Methods:', 'Results:', 'Conclusions:']) {
    assert.ok(tex.includes(`\\textbf{${rotulo}}`), `faltou a seção ${rotulo} do abstract`);
  }
  assert.ok(tex.includes('\\textbf{Palavras-chave:}') && tex.includes('\\textbf{Keywords:}'));
  // A declaração de uso de IAG é obrigatória na norma 4.1.10: sai mesmo sem
  // texto do autor (com o modelo da norma).
  const semDeclaracao = texDosPretextuaisUnifesp({ titulo: 'Só o título' });
  assert.ok(semDeclaracao.includes('Declaração sobre o uso de Inteligência Artificial Generativa'));
  assert.ok(semDeclaracao.includes('Os autores declaram que não utilizaram'));
  // O resumo estruturado, porém, só sai quando há conteúdo.
  assert.ok(!semDeclaracao.includes('\\textbf{Objetivo:}'), 'resumo vazio não vira folha');
});

test('as folhas opcionais seguem o autor, e as listas e o sumário são sempre', () => {
  const magro = texDosPretextuaisUnifesp({ titulo: 'T' });
  for (const ausente of ['AGRADECIMENTOS', 'Isaac Newton', 'ERRATA']) {
    assert.ok(!magro.includes(ausente), `não deveria sair: ${ausente}`);
  }
  for (const sempre of ['Universidade Federal de São Paulo', 'Banca Examinadora:',
    '\\listoffigures', '\\listoftables', '\\tableofcontents']) {
    assert.ok(magro.includes(sempre), `faltou ${sempre}`);
  }
  assert.ok(magro.includes('APROXIMACAO DECLARADA'),
    'o .tex avisa, no cabeçalho, que é aproximação da norma');
});
