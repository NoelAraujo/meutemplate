// ============================================================================
// Pré-textuais da USP em TeX (`pretextuais-usp-ifsc-tex.mts`).
//
// Vale o mesmo do ITA: quem imprime as folhas é a `USPSC.cls`
// (`\imprimircapa`/`\imprimirfolhaderosto*` + os ambientes dela); aqui se prova
// que os METADADOS e as folhas saem certos, e que o inglês inverte resumo e
// abstract (aviso do próprio pacote oficial).
// ============================================================================

import test from 'node:test';
import assert from 'node:assert/strict';

import { instalarDomFalso } from '../test-dom.mts';

instalarDomFalso();

const { caixaDeTitulo, texDosPretextuaisUsp } = await import('./pretextuais-usp-ifsc-tex.mts');

const DADOS = {
  titulo: 'Modelo para teses e dissertações',
  tituloIngles: 'Model for thesis and dissertations',
  tituloObtido: 'Doutor em Ciências',
  autores: ['José da Silva'],
  autorFicha: 'Silva, José da',
  autorAbreviado: 'SILVA, J.',
  cutter: 'S856m',
  unidade: 'INSTITUTO DE FÍSICA DE SÃO CARLOS',
  universidade: 'UNIVERSIDADE DE SÃO PAULO',
  local: 'São Carlos',
  ano: '2026',
  orientador: 'Elisa Gonçalves Rodrigues',
  orientadorGenero: 'fem',
  orientadorCorpoFicha: 'orientadora Elisa Gonçalves Rodrigues',
  orientadorFicha: 'Rodrigues, Elisa Gonçalves, orient',
  coorientador: 'João Alves Serqueira',
  coorientadorGenero: 'masc',
  temCoorientador: true,
  tipoTrabalho: 'Tese',
  tipoTrabalhoIngles: 'Thesis',
  preambulo: 'Tese apresentada ao Programa de Pós-Graduação em Física.',
  notaFolhaRosto: 'Versão original',
  notaAutorizacao: 'AUTORIZO A REPRODUÇÃO',
  notaBiblioteca: 'Ficha catalográfica revisada',
  notaFicha: 'Tese (Doutorado - Programa de Pós-Graduação em Física)',
  fichaAssuntos: '1. Física. 2. LaTeX.',
  fichaPaginas: '120',
  resumo: 'Resumo em português.',
  palavrasChave: 'LaTeX\nTese',
  abstract: 'Abstract in English.',
  keywords: 'LaTeX\nThesis',
  dedicatoria: 'Aos alunos.',
  temDedicatoria: true,
  agradecimentos: 'Aos alunos da USP.',
  temAgradecimentos: true,
  epigrafe: 'O estudo é um domínio.',
  autorEpigrafe: 'Albert Einstein',
  temEpigrafe: true,
  siglas: 'ABNT - Associação Brasileira de Normas Técnicas',
  simbolos: 'E - energia',
  temAbreviaturas: true,
  temSimbolos: true,
};

test('a caixa do nome da unidade: a classe tem dois campos, o editor tem um', () => {
  assert.equal(caixaDeTitulo('INSTITUTO DE FÍSICA DE SÃO CARLOS'),
    'Instituto de Física de São Carlos');
  assert.equal(caixaDeTitulo('UNIVERSIDADE DE SÃO PAULO'), 'Universidade de São Paulo');
  assert.equal(caixaDeTitulo(''), '');
  // Uma palavra que não é preposição no meio continua maiúscula.
  assert.equal(caixaDeTitulo('ESCOLA DE ENGENHARIA E COMPUTACAO'), 'Escola de Engenharia e Computacao');
});

test('os metadados saem com os comandos da USPSC, não com folhas nossas', () => {
  const tex = texDosPretextuaisUsp(DADOS, false);
  for (const comando of ['\\universidade{UNIVERSIDADE DE SÃO PAULO}',
    '\\universidademin{Universidade de São Paulo}',
    '\\unidade{INSTITUTO DE FÍSICA DE SÃO CARLOS}',
    '\\unidademin{Instituto de Física de São Carlos}',
    '\\instituicao{Instituto de Física de São Carlos, Universidade de São Paulo}',
    '\\autor{José da Silva}', '\\autorficha{Silva, José da}', '\\autorabr{SILVA, J.}',
    '\\cutter{S856m}', '\\local{São Carlos}', '\\data{2026}',
    '\\titulo{Modelo para teses e dissertações}',
    '\\titleabstract{Model for thesis and dissertations}',
    '\\tipotrabalho{Tese}', '\\tipotrabalhoabs{Thesis}',
    '\\notafolharosto{Versão original}', '\\preambulo{Tese apresentada',
    '\\orientador{Elisa Gonçalves Rodrigues}', '\\coorientador{João Alves Serqueira}',
    '\\imprimircapa', '\\imprimirfolhaderosto*']) {
    assert.ok(tex.includes(comando), `faltou ${comando}`);
  }
  // O grau NÃO é o título do resumo (o editor tem os dois campos).
  assert.ok(tex.includes('\\tituloresumo{Modelo para teses e dissertações}'));
  assert.ok(!tex.includes('\\tituloresumo{Doutor'),
    'tituloObtido é o GRAU; o título da referência é o título do trabalho');
  // O rótulo do orientador vem do gênero que o autor escolheu.
  assert.ok(tex.includes('\\renewcommand{\\orientadorname}{Orientadora:}'));
  assert.ok(tex.includes('\\renewcommand{\\coorientadorname}{Coorientador:}'));
});

test('as folhas saem nos ambientes da USPSC, com os títulos do modelo', () => {
  const tex = texDosPretextuaisUsp(DADOS, false);
  for (const folha of ['fichacatalografica', 'dedicatoria', 'agradecimentos', 'epigrafe',
    'resumo', 'siglas', 'simbolos']) {
    assert.ok(tex.includes(`\\begin{${folha}}`), `faltou a folha ${folha}`);
  }
  assert.ok(tex.includes('\\listoffigures*') && tex.includes('\\listoftables*'));
  assert.ok(tex.includes('\\tableofcontents*'));
  // As siglas e os símbolos usam o `\item[SIGLA]` do modelo.
  assert.ok(tex.includes('\\item[ABNT] Associação Brasileira de Normas Técnicas'));
  assert.ok(tex.includes('\\item[$E$] Energia') || tex.includes('\\item[$E$] energia'));
  // A errata só sai quando o autor liga (e o campo está preenchido).
  assert.ok(!tex.includes('\\begin{errata}'));
  assert.ok(texDosPretextuaisUsp({ ...DADOS, temErrata: true, errata: 'Onde se lê X, leia-se Y.' }, false)
    .includes('\\begin{errata}'));
});

test('em inglês o abstract vem ANTES do resumo (aviso do pacote oficial)', () => {
  const pt = texDosPretextuaisUsp(DADOS, false);
  const en = texDosPretextuaisUsp(DADOS, true);
  assert.ok(pt.indexOf('\\begin{resumo}') < pt.indexOf('\\begin{resumo}[Abstract]'));
  assert.ok(en.indexOf('\\begin{resumo}[Abstract]') < en.indexOf('\\begin{resumo}\n'),
    'no perfil em inglês o abstract precede o resumo');
  // A folha do abstract fala "Keywords" nos DOIS perfis; a do resumo, "Palavras-chave".
  assert.ok(pt.includes('\\textbf{Keywords}:') && pt.includes('\\textbf{Palavras-chave}:'));
  assert.ok(en.includes('\\textbf{Keywords}:') && en.includes('\\textbf{Palavras-chave}:'));
  // E o tipo do trabalho muda por folha: português no resumo, inglês no abstract.
  assert.ok(pt.includes('\\imprimirtipotrabalho~-~') && pt.includes('\\imprimirtipotrabalhoabs~-~'));
});

test('folha desligada ou vazia não sai, e a ficha não inventa campo', () => {
  const magro = texDosPretextuaisUsp({ titulo: 'Só o título' }, false);
  for (const ausente of ['dedicatoria', 'agradecimentos', 'epigrafe', 'siglas', 'simbolos']) {
    assert.ok(!magro.includes(`\\begin{${ausente}}`), `não deveria sair: ${ausente}`);
  }
  assert.ok(magro.includes('\\imprimircapa') && magro.includes('fichacatalografica'),
    'capa, rosto e ficha são sempre');
  // A unidade e a universidade caem no padrão do IFSC quando o campo está vazio.
  assert.ok(magro.includes('\\universidade{UNIVERSIDADE DE SÃO PAULO}'));
  assert.ok(magro.includes('\\unidade{INSTITUTO DE FÍSICA DE SÃO CARLOS}'));
  // Assunto que já termina em ponto não ganha outro.
  const ficha = texDeFicha({ fichaAssuntos: '1. Física.' });
  assert.ok(ficha.includes('1. Física.\\\\'), 'um ponto só');
  assert.ok(!ficha.includes('1. Física..'), 'nada de ponto duplo');
});

/** Só a ficha catalográfica, para ler o texto dela. */
function texDeFicha(dados) {
  const tex = texDosPretextuaisUsp({ titulo: 'T', ...dados }, false);
  const inicio = tex.indexOf('\\begin{fichacatalografica}');
  return tex.slice(inicio, tex.indexOf('\\end{fichacatalografica}'));
}
