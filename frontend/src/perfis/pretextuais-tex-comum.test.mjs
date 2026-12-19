// ============================================================================
// Peças comuns de TeX dos pré-textuais (`pretextuais-tex-comum.mts`).
//
// A extração da etapa separada do item 3 da auditoria (seção 4.3, passo 4):
// só entrou aqui o que era IDENTICO byte a byte entre os perfis. O teste trava
// a SAÍDA EXATA dessas peças, para a migração não mudar uma vírgula do TeX,
// e confirma que a UNIP e a UNIFESP imprimem as mesmas folhas comuns.
// ============================================================================

import test from 'node:test';
import assert from 'node:assert/strict';

import { instalarDomFalso } from '../test-dom.mts';

instalarDomFalso();

const {
  autoresDe,
  blocoDireita,
  folhaDeAgradecimentos,
  folhaDeDedicatoria,
  folhaDeEpigrafe,
  folhaDeErrata,
  linhas,
  SEM_FOLIO,
  texto,
  tituloDeFolha,
} = await import('./pretextuais-tex-comum.mts');
const { texDosPretextuaisUnip } = await import('./pretextuais-unip-tex.mts');
const { texDosPretextuaisUnifesp } = await import('./pretextuais-unifesp-tex.mts');

test('texto e linhas normalizam entrada como antes', () => {
  assert.equal(texto(null), '');
  assert.equal(texto(undefined), '');
  assert.equal(texto('  Maria  '), 'Maria');
  assert.equal(texto(0), '0');
  assert.deepEqual(linhas(' a \n\n b \r\nc '), ['a', 'b', 'c']);
  assert.deepEqual(linhas([' a ', '', 2]), ['a', '2']);
  assert.deepEqual(linhas(null), []);
});

test('autoresDe usa a mesma normalização de autores da folha do ITA', () => {
  assert.deepEqual(autoresDe({ autores: [' Ana ', '', ' Bia '] }), ['Ana', 'Bia']);
  assert.deepEqual(autoresDe({ autor: 'João', autor2: 'Maria' }), ['João', 'Maria']);
  assert.deepEqual(autoresDe({}), []);
});

test('SEM_FOLIO e tituloDeFolha saem exatamente como antes', () => {
  assert.equal(SEM_FOLIO, String.raw`\thispagestyle{empty}` + '\n');
  assert.equal(tituloDeFolha('RESUMO'), [
    String.raw`\thispagestyle{empty}`,
    String.raw`\begin{center}{\bfseries RESUMO\par}\end{center}`,
    String.raw`\vspace{6mm}`,
    '',
  ].join('\n'));
});

test('blocoDireita: as medidas e o comentário são opção explícita do perfil', () => {
  assert.equal(blocoDireita('Natureza', {
    comentario: 'CSS .unip-rosto-natureza l.347: width 82mm, margin-left auto',
  }), [
    String.raw`\vspace{1em}`,
    String.raw`\noindent\hfill`,
    String.raw`\begin{minipage}[t]{82mm}% CSS .unip-rosto-natureza l.347: width 82mm, margin-left auto`,
    String.raw`\justifying`,
    'Natureza',
    String.raw`\end{minipage}\par`,
    '',
  ].join('\n'));
  assert.equal(blocoDireita('Natureza', {
    vao: '53.15mm',
    justificado: false,
    comentario: 'CSS .unifesp-*-natureza: width 82mm, margin-left auto',
  }), [
    String.raw`\vspace{53.15mm}`,
    String.raw`\noindent\hfill`,
    String.raw`\begin{minipage}[t]{82mm}% CSS .unifesp-*-natureza: width 82mm, margin-left auto`,
    String.raw`\raggedright`,
    'Natureza',
    String.raw`\end{minipage}\par`,
    '',
  ].join('\n'));
});

test('folhaDeErrata: vazia sem flag/texto; senão a folha sem fólio', () => {
  assert.equal(folhaDeErrata({}), '');
  assert.equal(folhaDeErrata({ errata: 'Texto.' }), '');
  assert.equal(folhaDeErrata({ temErrata: true, errata: 'Onde se le X.' }), [
    String.raw`\thispagestyle{empty}`,
    String.raw`\begin{center}{\bfseries ERRATA\par}\end{center}`,
    String.raw`\vspace{6mm}`,
    String.raw`Onde se le X.\par`,
    String.raw`\clearpage`,
    '',
  ].join('\n'));
});

test('as folhas opcionais comuns saem byte a byte', () => {
  assert.equal(folhaDeDedicatoria({ dedicatoria: 'Aos amigos.' }), [
    String.raw`\thispagestyle{empty}`,
    String.raw`\vspace*{\fill}`,
    String.raw`\begin{flushright}`,
    String.raw`\begin{minipage}{82mm}\itshape Aos amigos.\end{minipage}\par`,
    String.raw`\end{flushright}`,
    String.raw`\vspace*{\fill}`,
    String.raw`\clearpage`,
    '',
  ].join('\n'));
  assert.equal(folhaDeAgradecimentos({ agradecimentos: 'Ao orientador.' }), [
    String.raw`\thispagestyle{empty}`,
    String.raw`\begin{center}{\bfseries AGRADECIMENTOS\par}\end{center}`,
    String.raw`\vspace{6mm}`,
    String.raw`\justifying Ao orientador.\par`,
    String.raw`\clearpage`,
    '',
  ].join('\n'));
  assert.equal(folhaDeEpigrafe({ epigrafe: 'Se vi mais longe.', autorEpigrafe: 'Newton' }), [
    String.raw`\thispagestyle{empty}`,
    String.raw`\vspace*{\fill}`,
    String.raw`\begin{flushright}`,
    String.raw`\begin{minipage}{82mm}\itshape Se vi mais longe.\\[2mm]\upshape Newton\end{minipage}\par`,
    String.raw`\end{flushright}`,
    String.raw`\vspace*{\fill}`,
    String.raw`\clearpage`,
    '',
  ].join('\n'));
  assert.equal(folhaDeEpigrafe({ epigrafe: 'X' }), [
    String.raw`\thispagestyle{empty}`,
    String.raw`\vspace*{\fill}`,
    String.raw`\begin{flushright}`,
    String.raw`\begin{minipage}{82mm}\itshape X\end{minipage}\par`,
    String.raw`\end{flushright}`,
    String.raw`\vspace*{\fill}`,
    String.raw`\clearpage`,
    '',
  ].join('\n'));
});

test('UNIP e UNIFESP imprimem as folhas comuns com os mesmos bytes', () => {
  const dados = {
    temDedicatoria: true, dedicatoria: 'Aos amigos.',
    temAgradecimentos: true, agradecimentos: 'Ao orientador.',
    temEpigrafe: true, epigrafe: 'Se vi mais longe.', autorEpigrafe: 'Newton',
    temErrata: true, errata: 'Onde se le X.',
  };
  // A UNIP viraria `\clearpage` em `\cleardoublepage` com frente e verso;
  // desligado, o bloco comum sai exatamente como o helper o escreve.
  const unip = texDosPretextuaisUnip({ ...dados, frenteVerso: false });
  const unifesp = texDosPretextuaisUnifesp(dados);
  for (const tex of [unip, unifesp]) {
    assert.ok(tex.includes(folhaDeDedicatoria(dados)), 'dedicatoria');
    assert.ok(tex.includes(folhaDeAgradecimentos(dados)), 'agradecimentos');
    assert.ok(tex.includes(folhaDeEpigrafe(dados)), 'epigrafe');
    assert.ok(tex.includes(folhaDeErrata(dados)), 'errata');
  }
});
