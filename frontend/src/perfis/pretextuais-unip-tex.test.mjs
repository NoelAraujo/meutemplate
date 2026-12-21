// ============================================================================
// Pré-textuais da UNIP em TeX (`pretextuais-unip-tex.mts`).
//
// A UNIP é o caso em que as folhas são NOSSAS (não há classe que as imprima),
// transcritas do CSS medido. Então o teste é mais exigente com o TEXTO: cada
// folha tem de sair com o que o modelo imprime, e as medidas citadas (82 mm da
// natureza, caixa alta da capa, rótulo das palavras-chave por folha).
// ============================================================================

import test from 'node:test';
import assert from 'node:assert/strict';

import { instalarDomFalso } from '../test-dom.mts';

instalarDomFalso();

const { texDosPretextuaisUnip } = await import('./pretextuais-unip-tex.mts');

const DADOS = {
  titulo: 'Sistema de controle de cupins',
  subtitulo: 'Uma abordagem experimental',
  autores: ['Maria das Graças Silva'],
  curso: 'Engenharia da Computação',
  cidade: 'São Paulo',
  ano: '2026',
  natureza: 'Trabalho de Conclusão de Curso apresentado à Universidade Paulista – UNIP.',
  orientador: 'Adalberto Santos Dupont',
  orientadorTitulo: 'Prof. Dr.',
  coorientador: 'Doralice Serra',
  temCoorientador: true,
  dataAprovacao: '15/12/2026',
  banca0: 'Prof. Dr. Adalberto Santos Dupont',
  banca1: 'Profa. Dra. Doralice Serra',
  banca2: 'Prof. Dr. John von Neumann',
  fichaAssuntos: 'Cupim; Concreto',
  fichaPaginas: '87',
  resumo: 'Resumo do trabalho.',
  palavrasChave: 'Cupim\nControle',
  abstract: 'Abstract of the work.',
  keywords: 'Termite\nControl',
  dedicatoria: 'Aos amigos.',
  temDedicatoria: true,
  agradecimentos: 'Ao orientador.',
  temAgradecimentos: true,
  epigrafe: 'Se vi mais longe.',
  autorEpigrafe: 'Isaac Newton',
  temEpigrafe: true,
};

test('a capa sai como o modelo: instituição, autores, título em caixa alta, cidade e ano', () => {
  const tex = texDosPretextuaisUnip(DADOS);
  assert.ok(tex.includes('UNIVERSIDADE PAULISTA -- UNIP'));
  assert.ok(tex.includes('\\MakeUppercase{Sistema de controle de cupins}'),
    'o título da capa vai em caixa alta (CSS .unip-capa-titulo l.328)');
  assert.ok(tex.includes('\\MakeUppercase{São Paulo}'), 'a cidade também (CSS l.331)');
  assert.ok(tex.includes('\\vspace{30mm}'), 'o vão dos autores é o medido (CSS l.319)');
// As folhas pré-textuais não levam fólio.
  assert.ok(tex.startsWith('% ====='));
  assert.ok((tex.match(/\\thispagestyle\{empty\}/gu) || []).length >= 8,
    'cada folha pré-textual sai sem fólio');
});

test('a folha de rosto repete a natureza no bloco de 82 mm e escreve a orientação', () => {
  const tex = texDosPretextuaisUnip(DADOS);
  assert.ok(tex.includes('\\begin{minipage}[t]{82mm}'),
    'a natureza ocupa 82 mm encostados à direita (CSS .unip-rosto-natureza l.347)');
  assert.ok(tex.includes('\\textbf{Orientador:} Prof. Dr. Adalberto Santos Dupont'),
    'a orientação sai como no modelo (02-folhaRosto.tex l.19)');
  // O papel é o da folha (`apresentacaoOrientador`): "Coorientador", com hífen.
  assert.ok(tex.includes('\\textbf{Coorientador:} Doralice Serra'));
  assert.ok(!tex.includes('Orientador: Prof. Dr.:'), 'nada de dois-pontos duplos');
});

test('a ficha catalográfica é o quadro medido e leva os assuntos numerados', () => {
  const tex = texDosPretextuaisUnip(DADOS);
  assert.ok(tex.includes('\\vspace*{148mm}'), 'o cabeçalho fica a 178 mm do topo (CSS l.379)');
  assert.ok(tex.includes('Dados Internacionais de Catalogação na Publicação (CIP)'));
  assert.ok(tex.includes('\\setlength{\\fboxsep}{5.5mm}'), 'o padding do quadro (CSS l.390)');
  assert.ok(tex.includes('\\fontsize{8.5}{11.5}'), 'o corpo do quadro (CSS l.390)');
  assert.ok(tex.includes('1. Cupim. 2. Concreto.'), 'assuntos numerados, um ponto por item');
  assert.ok(tex.includes('87 p.'), 'as páginas do trabalho');
});

test('a folha de aprovação traz a banca com as três linhas de assinatura', () => {
  const tex = texDosPretextuaisUnip(DADOS);
  assert.ok(tex.includes('BANCA EXAMINADORA'));
  assert.ok(tex.includes('Aprovado(a) em: 15/12/2026'));
  for (const nome of ['Prof. Dr. Adalberto Santos Dupont', 'Profa. Dra. Doralice Serra',
    'Prof. Dr. John von Neumann']) {
    assert.ok(tex.includes(nome), `faltou ${nome} na banca`);
  }
  assert.ok((tex.match(/\\rule\{\\linewidth\}/gu) || []).length === 3, 'três linhas de assinatura');
  // Sem banca preenchida, sai o texto de exemplo (não fica linha vazia).
  const semBanca = texDosPretextuaisUnip({ titulo: 'T' });
  assert.ok(semBanca.includes('Nome e titulação do(a) examinador(a)'));
});

test('epígrafe e dedicatória ficam no pé da metade direita, sem centralizar a folha', () => {
  const tex = texDosPretextuaisUnip(DADOS);
  const epi = tex.slice(tex.indexOf('Se vi mais longe.'));
  assert.ok(epi.startsWith('Se vi mais longe.'), 'a citação entra na minipage');
  assert.equal(epi.includes('\\vspace*{\\fill}'), false, 'o segundo fill centralizava a epígrafe');
  assert.ok(epi.includes('\\vspace*{5mm}'), 'o bloco para a 25 mm da borda');
  assert.ok(tex.includes('\\begin{minipage}{80mm}\\raggedleft Se vi mais longe.'));
  assert.ok(tex.includes('\\begin{minipage}{80mm}\\raggedleft Aos amigos.'));
});

test('o rótulo das palavras-chave é da FOLHA: Palavras-chave no resumo, Keywords no abstract', () => {
  const tex = texDosPretextuaisUnip(DADOS);
  assert.ok(tex.includes('\\textbf{Palavras-chave:} Cupim; Controle.'));
  assert.ok(tex.includes('\\textbf{Keywords:} Termite; Control.'));
  assert.ok(tex.indexOf('RESUMO') < tex.indexOf('ABSTRACT'));
});

test('folha desligada ou vazia não sai; o sumário é sempre e as listas seguem os flags', () => {
  const magro = texDosPretextuaisUnip({ titulo: 'Só o título' });
  for (const ausente of ['AGRADECIMENTOS', 'ERRATA', 'Isaac Newton']) {
    assert.ok(!magro.includes(ausente), `não deveria sair: ${ausente}`);
  }
  // O resumo vazio NÃO vira folha: uma página com o título `RESUMO` e nada
  // embaixo é pior que a ausência dela.
  assert.ok(!magro.includes('RESUMO'), 'resumo sem texto não gera folha');
  for (const sempre of ['UNIVERSIDADE PAULISTA -- UNIP', 'BANCA EXAMINADORA', '\\tableofcontents']) {
    assert.ok(magro.includes(sempre), `faltou ${sempre}`);
  }
  // As listas seguem os flags da folha (`temListaFiguras`/`temListaTabelas`).
  assert.ok(!magro.includes('\\listoffigures') && !magro.includes('\\listoftables'));
  const comListas = texDosPretextuaisUnip({ titulo: 'T', temListaFiguras: true, temListaTabelas: true });
  assert.ok(comListas.includes('\\listoffigures') && comListas.includes('\\listoftables'));
  assert.ok(magro.includes('Cidade') && magro.includes('Ano'));
});
