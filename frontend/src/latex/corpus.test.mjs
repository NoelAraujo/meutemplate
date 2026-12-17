/** Importação do corpus de ponta a ponta: ZIP → blocos → `.tex` exportado → PDF. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { instalarDomFalso } from '../test-dom.mts';
import { analisarProjetoLatex } from './projeto.mts';
import { apontarImagens, blocosDoProjeto } from './blocos.mts';
import { montarRelatorio, relatorioEmTexto } from './relatorio.mts';
import { lerBancoBib } from './banco-bib.mts';
import { zipDoCorpus, criarZip } from './fixtures/corpus.mjs';

instalarDomFalso();
const { gerarBib, gerarTeX } = await import('../exportar.ts');
const { pacoteDoPerfil } = await import('../perfis/exportacao-latex.mts');
const { numerarBlocos } = await import('../paginar/numeracao.ts');

async function importar(nome) {
  const projeto = await analisarProjetoLatex(zipDoCorpus(nome));
  let n = 0;
  return { projeto, convertido: blocosDoProjeto(projeto, () => `b${n++}`) };
}
const codigos = (convertido) => convertido.avisos.map((aviso) => aviso.codigo);

test('corpus simples: ordem, marcação e nenhum aviso', async () => {
  const { projeto, convertido } = await importar('simples');
  assert.deepEqual(convertido.blocks.map((b) => b.tipo),
    ['capitulo', 'paragrafo', 'capitulo', 'paragrafo', 'paragrafo', 'secao', 'lista', 'citacao', 'codigo']);
  assert.equal(convertido.blocks[1].dados.texto, 'Ana Silva, Bruno Reis');
  assert.equal(convertido.blocks[3].dados.texto, 'Primeiro parágrafo com *ênfase* e **negrito**. Continuação da mesma frase.');
  assert.equal(convertido.blocks[6].dados.itens, 'Um\n\tUm ponto um\nDois');
  assert.equal(convertido.blocks[7].dados.autor, 'Autoria Citada');
  assert.match(convertido.blocks[8].dados.codigo, /\\input\{nao-existe\} % texto literal/);
  assert.deepEqual(projeto.includes, []);
  assert.deepEqual(convertido.avisos, []);
});

test('corpus multiarquivo: cada include entra uma vez, na posição e com a origem certas', async () => {
  const { projeto, convertido } = await importar('multiarquivo');
  assert.deepEqual(projeto.candidatos, ['main.tex']);
  assert.deepEqual(projeto.includes,
    ['capitulos/um.tex', 'capitulos/dois.tex', 'anexos/anexo.tex', 'secoes/metodo.tex', 'secoes/detalhe/passo.tex']);
  assert.deepEqual(projeto.blocos.map((b) => b.titulo ?? b.texto ?? b.legenda), [
    'Um', 'Texto do capítulo um.', 'Dois', 'Texto do capítulo dois, depois do Capítulo \\ref{cap:um}.',
    'Anexo', 'Imagem ao lado do anexo', 'Método', 'Texto do método. Passo detalhado.', 'Fim do documento.',
  ]);
  assert.deepEqual(projeto.blocos[5].fonte, { arquivo: 'anexos/anexo.tex', linha: 4 });
  assert.deepEqual(Object.keys(projeto.assets), ['anexos/img/ponto.png']);
  assert.deepEqual(convertido.avisos, []);
});

test('corpus artigo: imagens, tabelas, equações, macros e bibliografia', async () => {
  const { projeto, convertido } = await importar('artigo');
  const doTipo = (tipo) => convertido.blocks.filter((b) => b.tipo === tipo).map((b) => b.dados);
  assert.deepEqual(Object.entries(projeto.assets).map(([nome, { mime }]) => [nome, mime]),
    [['figuras/ponto.png', 'image/png'], ['figuras/foto.jpg', 'image/jpeg'], ['figuras/traco.svg', 'image/svg+xml'], ['figuras/grafico.pdf', 'application/pdf'], ['tikz/figura-1.tikz', 'text/x-tikz']]);
  assert.deepEqual(Buffer.from(projeto.assets['figuras/ponto.png'].dados),
    readFileSync(join(import.meta.dirname, 'fixtures/artigo/figuras/ponto.png')), 'a imagem tem de entrar byte a byte');
  assert.deepEqual(doTipo('figura').map((d) => [d.etiqueta, d.imagem, d.credito]), [
    ['fig:png', 'figuras/ponto.png', 'Dados do corpus'], ['fig:jpeg', 'figuras/foto.jpg', ''],
    ['fig:svg', 'figuras/traco.svg', ''], ['fig:pdf', 'figuras/grafico.pdf', ''], ['fig:tikz', 'tikz/figura-1.tikz', ''],
  ]);
  assert.equal(doTipo('figura').some((d) => 'tikz' in d), false, 'código do ZIP não pode entrar no campo que compila sozinho');
  assert.deepEqual(doTipo('tabela').map((d) => [d.etiqueta, d.tabela.linhas.length, d.cabecalho]),
    [['tab:simples', 3, true], ['tab:larga', 2, true], ['tab:longa', 3, true]]);
  assert.equal(doTipo('equacao').length, 2);
  assert.match(doTipo('paragrafo')[0].texto, /^O \*\*Projeto Corpus\*\* usa \*macros\* locais/);
  assert.deepEqual(doTipo('referencia').map((d) => [d.chave, d.ano]), [['silva2020', '2020'], ['reis2021', '2021']]);
  assert.match(doTipo('referencia')[0].bibtex, /publisher = \{Editora Corpus Ltda\.\}/);
  assert.deepEqual([...new Set(codigos(convertido))].sort(), ['ambiente_nao_convertido', 'estilo_bibliografico',
    'estilo_local', 'latex_literal_inline']);
});

test('relatório: conteúdo sem equivalente continua literal e com a origem', async () => {
  const { projeto, convertido } = await importar('artigo');
  const relatorio = montarRelatorio(projeto, convertido);
  const preservado = relatorio.preservados.map((item) => item.conteudo).join('\n');
  assert.match(preservado, /Conteúdo que precisa continuar existindo\./);
  assert.match(preservado, /\\semequivalente\{conteúdo mantido\}/);
  assert.ok(relatorio.preservados.every((item) => /^main\.tex:\d+$/.test(item.origem)));
  assert.ok(!relatorio.ignorados.some((item) => item.conteudo === 'figuras/grafico.pdf'));
  assert.match(relatorioEmTexto(relatorio, 'main.tex'), /PRESERVADO COMO LATEX \(2\)/);
});

test('imagem fora do ZIP, com extensão falsa ou só com a caixa diferente', async () => {
  const figura = (nome) => `\\begin{figure}\\includegraphics{${nome}}\\caption{x}\\end{figure}`;
  const png = readFileSync(join(import.meta.dirname, 'fixtures/artigo/figuras/ponto.png'));
  const projeto = await analisarProjetoLatex(criarZip({
    'tese/main.tex': `\\documentclass{article}\\begin{document}${figura('../figs/a')}${figura('../../fora')}${figura('falsa.png')}${figura('FOTO.PNG')}\\end{document}`,
    'figs/a.png': png, 'tese/falsa.png': 'isto não é um PNG', 'tese/foto.png': png,
  }));
  assert.deepEqual(projeto.blocos.map((b) => b.imagem), ['figs/a.png', '', '', 'tese/foto.png']);
  assert.deepEqual(projeto.avisos.map((a) => a.codigo), ['imagem_ausente', 'imagem_formato_nao_suportado']);
});

test('include que sai do ZIP interrompe a importação', async () => {
  const zip = criarZip({ 'main.tex': '\\documentclass{article}\\begin{document}\\input{../../etc/passwd}\\end{document}' });
  await assert.rejects(analisarProjetoLatex(zip), /fora do ZIP/);
});

test('entrada BibTeX incompleta não derruba as outras', () => {
  const banco = lerBancoBib('@book{a, title={A}}\n@book{b, title={B\n@misc{c, title="C {"} aspas"}\n');
  assert.deepEqual(banco.entradas.map((e) => [e.bibtex.slice(0, 7), e.linha]), [['@book{a', 1], ['@misc{c', 3]]);
  assert.deepEqual(banco.incompletas.map((e) => e.linha), [2]);
});

// ---------------------------------------------------------------------------
// Exportação e compilação
// ---------------------------------------------------------------------------

const RAIZ = resolve(import.meta.dirname, '../../..');
/** A classe do editor, a de tese e o perfil cujos títulos são numerados por nós. */
const PERFIS_COMPILADOS = ['artbook', 'tese-ita', 'fapesp-regular'];
const PERFIS = JSON.parse(readFileSync(join(RAIZ, 'frontend/exportacao-latex.json'), 'utf8')).perfis;
const temPrograma = (nome) => !spawnSync(nome, ['-v']).error;
const temPacote = (arquivo) => spawnSync('kpsewhich', [arquivo]).stdout?.length > 0;

/** Motivo para pular a compilação do perfil nesta máquina, ou `false`. */
function faltaParaCompilar(perfil) {
  const programas = [PERFIS[perfil].motor, 'bibtex', 'kpsewhich', 'pdftotext'].filter((nome) => !temPrograma(nome));
  // Só a classe do editor sabe compilar sem o abnTeX2 e sem o babel em português.
  const pacotes = perfil === 'artbook' ? [] : ['abntex2cite.sty', 'brazil.ldf'].filter((nome) => !temPacote(nome));
  const faltam = [...programas, ...pacotes];
  return faltam.length > 0 && `faltam nesta máquina: ${faltam.join(', ')}`;
}

/** Importa o artigo e o exporta pelo exportador do editor, com as imagens na pasta do `.tex`. */
async function exportarArtigo(perfil) {
  const { projeto, convertido } = await importar('artigo');
  const urls = new Map(Object.entries(projeto.assets)
    .filter(([, { mime }]) => mime !== 'image/svg+xml' && mime !== 'application/pdf' && mime !== 'text/x-tikz')
    .map(([caminho], i) => [caminho, `uploads/${String(i).repeat(32)}${caminho.slice(-4)}`]));
  const doc = { blocks: apontarImagens(convertido.blocks, urls), estilo: { id: perfil } };
  const { numeros, rotulos } = numerarBlocos(doc);
  return { projeto, urls, rotulos, tex: gerarTeX(doc, numeros, pacoteDoPerfil(perfil)), bib: gerarBib(doc) };
}

test('exportação: chaves, etiquetas e referências continuam casadas', async () => {
  const { tex, bib, rotulos } = await exportarArtigo('artbook');
  const chaves = (texto, padrao) => [...texto.matchAll(padrao)].flatMap((m) => m[1].split(',')).sort();
  const etiquetas = new Set(chaves(tex, /\\label\{([^}]+)\}/gu));
  assert.deepEqual(chaves(tex, /\\cite(?:online)?\{([^}]+)\}/gu), chaves(bib, /^@\w+\{([^,]+),/gmu));
  for (const etiqueta of ['sec:dados', 'fig:png', 'tab:simples', 'eq:energia']) assert.ok(etiquetas.has(etiqueta), etiqueta);
  for (const citada of chaves(tex, /\\(?:eq)?ref\{([^}]+)\}/gu)) assert.ok(etiquetas.has(citada), `\\ref sem \\label: ${citada}`);
  assert.equal(rotulos.get('sec:dados').numero, '1', 'o título precisa de número para o \\ref da folha');
  assert.doesNotMatch(tex, /textbackslash\{\}(?:emph|textbf|ref|cite)/);
});

/** Monta a pasta que o pacote do perfil traria, sem as classes (elas vêm pelo TEXINPUTS). */
async function montarPacote(pasta, perfil) {
  const { projeto, urls, tex, bib } = await exportarArtigo(perfil);
  writeFileSync(join(pasta, 'capitulo.tex'), tex);
  writeFileSync(join(pasta, 'referencias.bib'), bib);
  for (const [caminho, url] of urls) {
    mkdirSync(dirname(join(pasta, url)), { recursive: true });
    writeFileSync(join(pasta, url), projeto.assets[caminho].dados);
  }
  if (PERFIS[perfil].fontes) cpSync(join(RAIZ, 'frontend/fonts'), join(pasta, 'fonts'), { recursive: true });
  // Sem o abnTeX2 instalado, o estilo `plain` no lugar dele ainda prova que as chaves casam.
  if (!temPacote('abntex2-alf.bst')) {
    const plain = execFileSync('kpsewhich', ['plain.bst'], { encoding: 'utf8' }).trim();
    for (const estilo of ['alf', 'num']) copyFileSync(plain, join(pasta, `abntex2-${estilo}.bst`));
  }
}

for (const perfil of PERFIS_COMPILADOS) {
  test(`o .tex exportado compila e resolve referências e citações (${perfil})`, { skip: faltaParaCompilar(perfil) }, async (t) => {
    const pasta = mkdtempSync(join(tmpdir(), 'mto-latex-'));
    t.after(() => rmSync(pasta, { recursive: true, force: true }));
    await montarPacote(pasta, perfil);
    const { motor, arquivosDeClasse } = PERFIS[perfil];
    const buscas = [arquivosDeClasse.pasta, 'referencia', 'referencia/adaptadores'].map((nome) => join(RAIZ, nome)).join(':');
    const env = { ...process.env, TEXINPUTS: `${buscas}:`, BSTINPUTS: `${buscas}:` };
    const rodar = (comando, ...args) => spawnSync(comando, args, { cwd: pasta, env, encoding: 'latin1' });
    const compilar = () => rodar(motor, '-interaction=nonstopmode', '-no-shell-escape', 'capitulo.tex');
    compilar();
    const bibtex = rodar('bibtex', 'capitulo');
    compilar(); compilar();

    const avisosDoLog = readFileSync(join(pasta, 'capitulo.log'), 'latin1').split('\n')
      .filter((linha) => /^!|There were undefined|(?:Reference|Citation) `.*undefined/u.test(linha));
    assert.deepEqual(avisosDoLog, []);
    assert.doesNotMatch(bibtex.stdout, /didn't find a database entry|couldn't open/iu);
    const pdf = execFileSync('pdftotext', ['-layout', join(pasta, 'capitulo.pdf'), '-'], { encoding: 'utf8' }).normalize('NFC').replace(/\s+/gu, ' ');
    assert.doesNotMatch(pdf, /\?\?/u);
    assert.match(pdf, /Seção 1\b/u);
  });
}
