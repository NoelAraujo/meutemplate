// As folhas pré-textuais da USP (IFSC) nos DOIS templates.
//
// A ordem é a do modelo oficial (`USPSC-modelo-IFSCp.tex`) e a língua decide
// três coisas: os rótulos, o título da capa/rosto e a ORDEM do resumo/abstract
// (em inglês o abstract vem ANTES — o próprio modelo avisa em maiúsculas).
// As medidas de fólio saíram do exemplo oficial compilado: nenhuma folha
// pré-textual imprime número e a CAPA é a única que não conta.
import test from 'node:test';
import assert from 'node:assert/strict';
import { instalarDomFalso } from '../test-dom.mts';

instalarDomFalso({
  '--papel-w': '210mm', '--papel-h': '297mm', '--mancha-w': '160mm', '--mancha-h': '247mm',
  '--col-nota': '0mm', '--col-texto': '160mm', '--entrelinha': '17.9327pt', '--nota-ent': '11.9552pt',
});
const { gerarPaginasPretextuaisUspIfsc } = await import('./pretextuais-usp-ifsc.mts');

const DADOS = {
  autores: ['José da Silva'],
  titulo: 'Modelo em português',
  tituloIngles: 'Model in English',
  ano: '2023',
  tipoTrabalho: 'Dissertação',
  tipoTrabalhoIngles: 'Dissertation',
  resumo: 'Resumo do trabalho.',
  abstract: 'Abstract of the work.',
  palavrasChave: 'Física.',
  keywords: 'Physics.',
  // Todas as opcionais ligadas: é o que faz a ORDEM ser comparável.
  temErrata: true, errata: 'Onde se lê X, leia-se Y.',
  temDedicatoria: true, dedicatoria: 'Dedico.',
  temAgradecimentos: true, agradecimentos: 'Agradeço.',
  temEpigrafe: true, epigrafe: '"Uma frase."', autorEpigrafe: 'Autor',
};

const gerar = (opcoes = {}) => gerarPaginasPretextuaisUspIfsc({ dados: DADOS, ...opcoes });
const ids = (paginas) => paginas.map((p) => p.id);

test('a ordem das folhas em português é a do modelo do IFSC', () => {
  assert.deepEqual(ids(gerar()), [
    'capa', 'rosto', 'ficha', 'errata', 'aprovacao',
    'dedicatoria', 'agradecimentos', 'epigrafe', 'resumo', 'abstract',
  ]);
});

test('em inglês o abstract PRECEDE o resumo, e só isso muda de ordem', () => {
  const pt = ids(gerar());
  const en = ids(gerar({ ingles: true }));
  assert.deepEqual(en, [
    'capa', 'rosto', 'ficha', 'errata', 'aprovacao',
    'dedicatoria', 'agradecimentos', 'epigrafe', 'abstract', 'resumo',
  ]);
  // A troca é só entre os dois: o resto da sequência é idêntico.
  assert.deepEqual(en.filter((i) => i !== 'resumo' && i !== 'abstract'),
    pt.filter((i) => i !== 'resumo' && i !== 'abstract'));
});

test('os rótulos mudam de língua', () => {
  const pt = gerar().map((p) => p.html).join('');
  assert.match(pt, /RESUMO/);
  assert.match(pt, /ABSTRACT/);
  assert.match(pt, /Palavras-chave:/);
  const en = gerar({ ingles: true }).map((p) => p.html).join('');
  assert.match(en, /Keywords:/);
});

test('o título da capa e da folha de rosto segue o idioma do template', () => {
  const pt = gerar().find((p) => p.id === 'capa').html;
  assert.match(pt, /Modelo em português/);
  assert.doesNotMatch(pt, /Model in English/);
  const en = gerar({ ingles: true }).find((p) => p.id === 'capa').html;
  assert.match(en, /Model in English/);
  const enRosto = gerar({ ingles: true }).find((p) => p.id === 'rosto').html;
  assert.match(enRosto, /Model in English/);
});

test('só a CAPA não conta, e nenhuma folha pré-textual imprime número', () => {
  const paginas = gerar();
  const semConta = paginas.filter((p) => p.paginaEspecial.contaFolha === false).map((p) => p.id);
  assert.deepEqual(semConta, ['capa'], 'medido no exemplo oficial: capa e o verso dela ficam fora da conta');
  for (const p of paginas) {
    assert.equal(p.paginaEspecial.semFolio, true, `${p.id} não imprime número`);
  }
});

test('a ficha catalográfica vai no VERSO da folha de rosto', () => {
  const ficha = gerar().find((p) => p.id === 'ficha');
  assert.equal(ficha.paginaEspecial.paridadeAlvo, 'par');
  const rosto = gerar().find((p) => p.id === 'rosto');
  assert.equal(rosto.paginaEspecial.paridadeAlvo, 'impar');
});

test('as folhas opcionais desligadas não saem', () => {
  const magro = gerar({ dados: { ...DADOS, temErrata: false, temDedicatoria: false, temAgradecimentos: false, temEpigrafe: false } });
  assert.deepEqual(ids(magro), ['capa', 'rosto', 'ficha', 'aprovacao', 'resumo', 'abstract']);
});

test('o sumário entra com os capítulos do documento e o gancho que o paginador preenche', () => {
  const paginas = gerarPaginasPretextuaisUspIfsc({
    dados: DADOS,
    blocks: [
      { id: 'c1', tipo: 'capitulo', dados: { titulo: 'Introdução' } },
      { id: 's1', tipo: 'secao', dados: { titulo: 'Objetivo' } },
    ],
    numeros: new Map([['c1', '1'], ['s1', '1.1']]),
  });
  const sumario = paginas.find((p) => p.id === 'sumario');
  assert.ok(sumario, 'o sumário sai quando há capítulos');
  assert.match(sumario.html, /data-ref-id="c1"/);
  assert.match(sumario.html, /data-ref-page="c1"/, 'o paginador preenche a página por este gancho');
  assert.match(sumario.html, /1\.1/, 'o indicativo da seção entra');
  assert.equal(ids(paginas).at(-1), 'sumario', 'o sumário fecha as pré-textuais');
});
