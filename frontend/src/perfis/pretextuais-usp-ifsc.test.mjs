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
const { gerarPaginasPretextuaisUspIfsc, gerarPaginasPosTextuaisUspIfsc } = await import('./pretextuais-usp-ifsc.mts');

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

// --- Os campos do bloco chegam à folha ------------------------------------
//
// O bloco declara ~50 campos e o inspetor e a skill os mostram; o gerador lia só
// uma parte. Os campos abaixo chegavam à página e não faziam NADA — a skill
// ensinava uma edição sem efeito. Cada teste aqui é um deles.
const { defaultsDoTipo } = await import('../blocks/catalogo.mts');
const cheio = (extra = {}, opcoes = {}) => gerarPaginasPretextuaisUspIfsc({
  dados: { ...structuredClone(defaultsDoTipo('pretextuais-usp-ifsc')), autores: ['Ana Prado'], titulo: 'Título', ...extra },
  ...opcoes,
});
const htmlDa = (paginas, id) => {
  const pagina = paginas.find((p) => p.id === id);
  assert.ok(pagina, `a folha ${id} não saiu; vieram: ${ids(paginas).join(', ')}`);
  return pagina.html;
};
/** O TEXTO da folha, sem as tags: os campos editáveis saem dentro de `<span>`. */
const semTags = (html) => html.replace(/<[^>]*>/gu, '');

test('a folha de rosto usa preâmbulo, área, opção, orientação e nota dos campos', () => {
  const rosto = semTags(htmlDa(cheio({
    preambulo: 'PREÂMBULO ESCRITO PELO AUTOR.',
    area: 'Física Teórica e Experimental',
    opcao: 'Física Computacional',
    orientador: 'Profa. Dra. Helena Duarte',
    orientadorGenero: 'feminino',
    temCoorientador: true,
    coorientador: 'Prof. Dr. João Souza',
    coorientadorGenero: 'masculino',
    notaFolhaRosto: 'Versão corrigida',
  }), 'rosto'));
  assert.match(rosto, /PREÂMBULO ESCRITO PELO AUTOR\./u);
  assert.match(rosto, /Área de concentração: Física Teórica e Experimental/u);
  assert.match(rosto, /Opção: Física Computacional/u);
  // O rótulo segue o GÊNERO do campo, como no `\orientadorname` do modelo.
  assert.match(rosto, /Orientadora: Profa\. Dra\. Helena Duarte/u);
  assert.match(rosto, /Coorientador: Prof\. Dr\. João Souza/u);
  assert.match(rosto, /Versão corrigida/u);
  assert.doesNotMatch(rosto, /Versão original/u, 'a nota do campo venceu o padrão do idioma');
});

test('sem os campos, a folha de rosto cai no texto do idioma do template', () => {
  const pt = semTags(htmlDa(cheio(), 'rosto'));
  const en = semTags(htmlDa(cheio({}, { ingles: true }), 'rosto'));
  assert.match(pt, /apresentada ao Programa de Pós-Graduação em Física/u);
  assert.match(pt, /Área de concentração: Física Aplicada/u);
  assert.match(en, /presented to the Graduate Program in Physics/u);
  assert.match(en, /Concentration area: Applied Physics/u);
  assert.match(en, /Original version/u);
});

test('a ficha catalográfica usa cutter, autorização, nota da Biblioteca e orientador', () => {
  const ficha = semTags(htmlDa(cheio({
    autorFicha: 'Prado, Ana', cutter: 'P896t', fichaPaginas: '99', fichaAssuntos: '1. Física.',
    notaAutorizacao: 'AUTORIZO A REPRODUÇÃO', notaBiblioteca: 'Ficha revisada pela Biblioteca',
    orientadorCorpoFicha: 'orientadora Helena Duarte', orientadorFicha: 'Duarte, Helena, orient',
  }), 'ficha'));
  assert.match(ficha, /Prado, Ana/u);
  assert.match(ficha, /P896t/u);
  assert.match(ficha, /99 p\./u);
  assert.match(ficha, /AUTORIZO A REPRODUÇÃO/u);
  assert.match(ficha, /Ficha revisada pela Biblioteca/u);
  assert.match(ficha, /orientadora Helena Duarte/u);
  assert.match(ficha, /Duarte, Helena, orient/u);
});

test('os campos da folha são editáveis na própria folha, como nos outros perfis', () => {
  const rosto = htmlDa(cheio(), 'rosto');
  // Sem `data-pretextual-direct` o `editar.ts` não grava nada: o bloco nasceria
  // preenchido e sem nenhum jeito de editar no editor.
  assert.match(rosto, /data-pretextual-direct="true"/u);
  assert.match(rosto, /data-campo="preambulo"/u);
  assert.match(rosto, /data-campo="area"/u);
  assert.match(rosto, /data-campo="notaFolhaRosto"/u);
  assert.match(rosto, /contenteditable="true"/u);
  assert.match(htmlDa(cheio(), 'ficha'), /data-campo="cutter"/u);
  assert.match(htmlDa(cheio({ temErrata: true }), 'errata'), /data-campo="errata"/u);
  assert.match(htmlDa(cheio({ temDedicatoria: true }), 'dedicatoria'), /data-campo="dedicatoria"/u);
  assert.match(htmlDa(cheio({ temAgradecimentos: true }), 'agradecimentos'), /data-campo="agradecimentos"/u);
  assert.match(htmlDa(cheio({ temEpigrafe: true }), 'epigrafe'), /data-campo="epigrafe"/u);
});

test('a lista de abreviaturas lê `abreviaturas`, e não o `siglas` do ITA', () => {
  const paginas = cheio({
    temAbreviaturas: true,
    abreviaturas: 'ABNT — Associação Brasileira de Normas Técnicas\nUSP — Universidade de São Paulo',
  });
  const lista = htmlDa(paginas, 'lista-siglas');
  assert.match(lista, /ABNT/u);
  assert.match(lista, /Associação Brasileira de Normas Técnicas/u);
  assert.match(lista, /Universidade de São Paulo/u);
  assert.equal(cheio({ temAbreviaturas: false }).some((p) => p.id === 'lista-siglas'), false,
    'desligada, a folha não sai');
});

test('a lista de figuras usa o travessão do modelo, e não o hífen do ITA', () => {
  const paginas = gerarPaginasPretextuaisUspIfsc({
    dados: { ...structuredClone(defaultsDoTipo('pretextuais-usp-ifsc')), autores: ['Ana'], titulo: 'T' },
    blocks: [{ id: 'f1', tipo: 'figura', dados: { imagem: 'imagens/a.png', legenda: 'A delimitação do espaço' } }],
    numeros: new Map([['f1', 'Figura 1']]),
  });
  assert.match(htmlDa(paginas, 'lista-figuras'), /Figura 1 – A delimitação do espaço/u);
});

test('a referência do resumo e a do abstract usam os campos de cada língua', () => {
  const paginas = cheio({
    titulo: 'Título em português',
    tituloIngles: 'English title',
    tipoTrabalho: 'Dissertação (Mestrado)',
    tipoTrabalhoIngles: 'Dissertation (Master)',
    autorAbreviado: 'PRADO, A.',
    fichaPaginas: '99',
  });
  const resumo = htmlDa(paginas, 'resumo');
  const abstract = htmlDa(paginas, 'abstract');
  assert.match(resumo, /PRADO, A\. Título em português\./u);
  assert.match(resumo, /Dissertação \(Mestrado\)/u);
  assert.match(abstract, /PRADO, A\. English title\./u);
  assert.match(abstract, /Dissertation \(Master\)/u);
});

// --- Apêndice e anexo (pós-textuais) --------------------------------------
//
// O modelo do USPSC identifica cada um por LETRA maiúscula consecutiva
// ("APÊNDICE A – Título") e aceita qualquer bloco dentro — o mesmo mecanismo da
// UNIP. O primeiro elemento mora no bloco pré-textual; os extras (B, C…) vêm de
// um capítulo com `_posTextual.marcador`.
const posUsp = (extra = {}, blocos = []) => gerarPaginasPosTextuaisUspIfsc({
  id: 'pre',
  dados: { ...structuredClone(defaultsDoTipo('pretextuais-usp-ifsc')), ...extra },
  blocos,
});

test('o apêndice A e o anexo A saem do bloco pré-textual, com o rótulo em letra', () => {
  const paginas = posUsp({ temApendice: true, tituloApendice: 'Questionário inicial', temAnexo: true, tituloAnexo: 'Norma técnica' });
  assert.deepEqual(paginas.map((p) => p.titulo), [
    'APÊNDICE A – Questionário inicial',
    'ANEXO A – Norma técnica',
  ]);
  assert.deepEqual(paginas.map((p) => p.grupo), ['__apendice-usp', '__anexo-usp']);
  assert.deepEqual(paginas.map((p) => p.campo), ['conteudoApendice', 'conteudoAnexo']);
  // O primeiro elemento edita o TÍTULO no próprio bloco pré-textual.
  assert.equal(paginas[0].tituloDireto, true);
  assert.equal(paginas[0].tituloCampo, 'tituloApendice');
  assert.equal(paginas[0].texto, '');
});

test('desligado, o elemento não sai; e o título vazio cai no provisório', () => {
  assert.deepEqual(posUsp(), []);
  const [apendice] = posUsp({ temApendice: true });
  assert.equal(apendice.titulo, 'APÊNDICE A – Título do apêndice');
});

test('um capítulo com marcador abre o apêndice B, e os blocos apontam para o grupo dele', () => {
  const paginas = posUsp({ temApendice: true, tituloApendice: 'Primeiro' }, [
    {
      id: 'capB', tipo: 'capitulo',
      dados: {
        titulo: 'Segundo questionário',
        _posTextual: { letra: 'B', grupo: 'capB', tipoElemento: 'apendice', marcador: true },
      },
    },
  ]);
  assert.deepEqual(paginas.map((p) => p.titulo), [
    'APÊNDICE A – Primeiro',
    'APÊNDICE B – Segundo questionário',
  ]);
  // O extra NÃO é "direto": o título dele é editado no próprio capítulo.
  assert.equal(paginas[1].tituloDireto, false);
  assert.equal(paginas[1].grupo, 'capB');
  assert.equal(paginas[1].blocoId, 'capB');
});

test('resumo e agradecimentos renderizam *itálico*; sem navegador ficam numa folha só', () => {
  const dados = { ...DADOS, temAgradecimentos: true, resumo: 'Um *software* novo.', agradecimentos: 'Obrigado ao *grupo*.', dedicatoria: 'Para *todos*', temDedicatoria: true };
  const paginas = gerarPaginasPretextuaisUspIfsc({ id: 'b1', dados, blocks: [], numeros: new Map(), ingles: false });
  const html = (id) => paginas.filter((p) => p.id === id || p.id.startsWith(`${id}-`)).map((p) => p.html).join('');
  assert.equal(paginas.filter((p) => p.id.startsWith('resumo')).length, 1);
  assert.match(html('resumo'), /<(i|em)\b[^>]*>software<\/(i|em)>/);
  assert.doesNotMatch(html('resumo'), /\*software\*/);
  assert.match(html('agradecimentos'), /<(i|em)\b[^>]*>grupo<\/(i|em)>/);
  assert.match(html('dedicatoria'), /<(i|em)\b[^>]*>todos<\/(i|em)>/);
  assert.doesNotMatch(html('resumo'), /data-parte-pretextual/);
});
