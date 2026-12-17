// ============================================================================
// Pré-textuais do ITA em TeX (`pretextuais-ita-tex.mts`).
//
// Quem imprime as folhas é a `ita.cls`; o que este módulo emite são os
// METADADOS e as folhas que dependem do texto do autor. O que se prova aqui:
//
//   * o nome vira `\author{nome}{sobrenome}`, como a classe pede;
//   * cada folha sai pelo comando da CLASSE (não reinventamos a folha);
//   * o que o autor desligou não sai, e o que está vazio não vira folha em branco;
//   * o `\frontmatter`/`\mainmatter` fecha os pré-textuais (senão o capítulo
//     seguiria com fólio romano);
//   * o grau NÃO é decidido aqui (vem do manifesto, por `opcoesDaClasse`).
// ============================================================================

import test from 'node:test';
import assert from 'node:assert/strict';

import { instalarDomFalso } from '../test-dom.mts';

instalarDomFalso();

const { nomeESobrenome, texDosPretextuaisIta } = await import('./pretextuais-ita-tex.mts');

const TESE = {
  tipoTrabalho: 'Tese',
  titulo: 'Uma Abordagem Sobre o Cupim & o Concreto',
  autores: ['Maria das Graças Silva'],
  curso: 'Engenharia Aeronáutica e Mecânica',
  area: 'Sistemas Aeroespaciais',
  orientador: 'Adalberto Santos Dupont',
  orientadorVinculo: 'Orientador',
  coorientador: 'Doralice Serra',
  coorientadorVinculo: 'Coorientadora',
  reitor: 'John von Neumann',
  reitorVinculo: 'Pró-Reitor de Pós-Graduação e Pesquisa',
  local: 'São José dos Campos',
  ano: '2026',
  resumo: 'Resumo do trabalho.',
  palavrasChave: 'Cupim\nConcreto',
  abstract: 'Abstract of the work.',
  keywords: 'Termite\nConcrete',
  dedicatoria: 'Aos amigos.',
  temDedicatoria: true,
  agradecimentos: 'Ao orientador.',
  temAgradecimentos: true,
  epigrafe: 'Se vi mais longe, foi por estar sobre ombros de gigantes.',
  autorEpigrafe: 'Isaac Newton',
  temEpigrafe: true,
  siglas: 'ABNT - Associação Brasileira de Normas Técnicas',
  simbolos: 'E - energia',
  fichaAssuntos: 'Cupim\nConcreto',
};

test('nome completo vira (nome, sobrenome), como a ita.cls pede em \\author', () => {
  assert.deepEqual(nomeESobrenome('Maria das Graças Silva'), ['Maria das Graças', 'Silva']);
  assert.deepEqual(nomeESobrenome('  Silva  '), ['Silva', '']);
  assert.deepEqual(nomeESobrenome(''), ['', '']);
  assert.deepEqual(nomeESobrenome(null), ['', '']);
});

test('os metadados saem com os comandos da CLASSE, não com folhas nossas', () => {
  const tex = texDosPretextuaisIta(TESE, 'tese-ita');
  // Metadados que a `\maketitle` consome.
  assert.ok(tex.includes('\\course{Engenharia Aeronáutica e Mecânica}'), tex.split('\n').slice(0, 8).join('\n'));
  assert.ok(tex.includes('\\author{Maria das Graças}{Silva}'));
  assert.ok(tex.includes('\\title{Uma Abordagem Sobre o Cupim \\& o Concreto}'), 'o & tem de sair escapado');
  assert.ok(tex.includes('\\frontmatter'));
  assert.ok(tex.includes('\\maketitle'), 'quem monta capa/rosto/ficha é a classe');
  assert.ok(tex.includes('\\mainmatter'), 'os pré-textuais têm de fechar antes do primeiro capítulo');
  assert.ok(tex.indexOf('\\frontmatter') < tex.indexOf('\\maketitle'));
  assert.ok(tex.indexOf('\\maketitle') < tex.indexOf('\\mainmatter'));
  // As folhas, nas macros da classe.
  for (const comando of ['\\begin{itadedication}', '\\begin{itathanks}', '\\begin{abstract}',
    '\\begin{englishabstract}', '\\keywords{', '\\englishkeywords{',
    '\\listoffigures', '\\listoftables', '\\listofabbreviations', '\\listofsymbols',
    '\\tableofcontents']) {
    assert.ok(tex.includes(comando), `faltou ${comando}`);
  }
  // A banca: orientador/coorientador e a linha que a classe imprime SEMPRE
  // (`\@boss`), que sem `\boss` quebra o `\maketitle`.
  assert.ok(tex.includes('\\advisor[Orientador]{}{Adalberto Santos Dupont}{}'),
    'a palavra do vínculo é a que o autor escreveu, não o default de gênero da classe');
  assert.ok(tex.includes('\\coadvisor[Coorientadora]{}{Doralice Serra}{}'));
  assert.ok(tex.includes('\\boss[Pró-Reitor de Pós-Graduação e Pesquisa]{}{John von Neumann}'));
  assert.ok(tex.includes('\\bosscourse{}{}'), 'a classe imprime \\@bosscourse na folha do TG');
});

test('o que o autor desligou (ou deixou vazio) não vira folha', () => {
  const semOpcionais = texDosPretextuaisIta({
    ...TESE, temDedicatoria: false, temAgradecimentos: false, temEpigrafe: false,
    siglas: '', simbolos: '', resumo: '', abstract: '',
  }, 'tese-ita');
  for (const ausente of ['itadedication', 'itathanks', 'flushright', '\\begin{abstract}',
    'englishabstract', 'listofabbreviations', 'listofsymbols']) {
    assert.ok(!semOpcionais.includes(ausente), `não deveria sair: ${ausente}`);
  }
  // O resto continua: capa/rosto/ficha e o sumário são sempre.
  assert.ok(semOpcionais.includes('\\maketitle'));
  assert.ok(semOpcionais.includes('\\tableofcontents'));
  // Documento sem NADA de pré-textual ainda gera um TeX válido (a classe é quem
  // decide o que sai: capa e rosto sem dados saem em branco, mas não quebram).
  const vazio = texDosPretextuaisIta({}, 'tg-ita');
  assert.ok(vazio.includes('\\maketitle') && vazio.includes('\\frontmatter'));
  // `\\authorgender` sai sempre; o que não pode sair é `\\author{}` sem nome.
  assert.ok(!vazio.includes('\\author{'), 'sem autor não sai \\author vazio');
});

test('o grau não é decidido aqui: quem manda é o manifesto (opcoesDaClasse)', () => {
  // O mesmo bloco serve TG e tese; o que muda é a opção da classe, e ela vem do
  // documento pelo manifesto — este módulo não menciona `\documentclass`.
  for (const perfil of ['tg-ita', 'tese-ita']) {
    const tex = texDosPretextuaisIta(TESE, perfil);
    assert.ok(!tex.includes('\\documentclass'));
    assert.ok(!tex.includes('\\usepackage{meutemplate'));
  }
});

test('TG com vários autores: cada assinatura da cessão leva o próprio endereço', () => {
  const tex = texDosPretextuaisIta({
    autores: ['Ana Souza', '', 'Bia Lima', 'Caio Reis'],
    enderecoAutor1: 'Rua A, 1', localAutor1: '12228-900, Taubaté - SP',
    enderecoAutor3: 'Rua B, 2', localAutor3: '12.228-460, Jacareí - SP',
  }, 'tg-ita');
  assert.match(tex, /Ana Souza\\mtoenderecoautor\{Rua A, 1\}\{12228-900\}\{Taubaté - SP\}/u);
  assert.match(tex, /Bia Lima\\mtoenderecoautor\{Rua B, 2\}\{12\.228-460\}\{Jacareí - SP\}/u);
  assert.match(tex, /\{\\normalsize Caio Reis\}/u, 'sem endereço, só o nome');
});

test('TG: coordenação, CDU e instituição do orientador voltam para o .tex', () => {
  const tex = texDosPretextuaisIta({
    ...TESE, orientadorInstituicao: 'ITA', coordenador: 'Prof. Dr. Davi Nunes', cdu: '681.3',
  }, 'tg-ita');
  assert.ok(tex.includes('\\bosscourse{Prof.~Dr.}{Davi Nunes}'));
  assert.ok(tex.includes('\\cdu{681.3}'));
  assert.ok(/\\advisor\[[^\]]*\]\{[^}]*\}\{Adalberto Santos Dupont\}\{ITA\}/u.test(tex));
});
