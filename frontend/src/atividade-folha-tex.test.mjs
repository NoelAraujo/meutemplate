// Folha de atividade no `.tex`: o ambiente `folhaatividade` envolve os blocos
// seguintes (até o próximo folha/capítulo), agrupados por `_area`; a versão do
// material continua decidindo o que aparece; documento sem folha não muda.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { instalarDomFalso } from './test-dom.mts';

instalarDomFalso();

const { gerarTeX } = await import('./exportar.ts');
const { pacoteDoPerfil } = await import('./perfis/exportacao-latex.mts');
const {
  agruparTeXDaFolha, opcoesTeXDaFolha,
} = await import('./blocks/folha-atividade.mts');
const { MODELOS_FOLHA } = await import('./blocks/folha-atividade.mts');

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const LER = (rel) => readFileSync(path.join(RAIZ, rel), 'utf8');

const folha = (id, dados = {}) => ({
  id,
  tipo: 'folha',
  dados: { titulo: 'Título', subtitulo: 'Subtítulo', modelo: 'caixas', papel: 'branco', densidade: 'normal', cabecalho: true, ...dados },
});
const par = (id, texto, extra = {}) => ({ id, tipo: 'paragrafo', dados: { texto, ...extra } });
const capitulo = (id, titulo = 'Aula') => ({ id, tipo: 'capitulo', dados: { numero: '', prefixo: '', titulo } });
const texDe = (blocks, extra = {}) => gerarTeX({ estilo: { id: 'artbook', versao: 1 }, blocks, ...extra }, new Map());
const posicao = (tex, trecho) => {
  const indice = tex.indexOf(trecho);
  assert.ok(indice >= 0, `trecho ausente: ${trecho}`);
  return indice;
};
const contar = (tex, trecho) => tex.split(trecho).length - 1;
const areaDe = (tex, area) => {
  const abre = posicao(tex, `\\begin{folhaarea}{${area}}`);
  const inicio = tex.indexOf('\n', abre) + 1;
  const fim = tex.indexOf('\\end{folhaarea}', abre);
  assert.ok(fim >= 0, `fim da área ${area} ausente`);
  return tex.slice(inicio, fim);
};

test('opções do ambiente: modelo, densidade, papel e cabeçalho', () => {
  assert.equal(opcoesTeXDaFolha({ modelo: 'mista', densidade: 'compacta', papel: 'quadriculado', cabecalho: false }),
    'modelo=mista,densidade=compacta,papel=quadriculado,cabecalho=false');
  // Valores inválidos caem nos padrões seguros, como na tela.
  assert.equal(opcoesTeXDaFolha({ modelo: 'não-existe', densidade: 'x', papel: 'y' }),
    'modelo=caixas,densidade=normal,papel=branco,cabecalho=true');
  assert.equal(opcoesTeXDaFolha(undefined), 'modelo=caixas,densidade=normal,papel=branco,cabecalho=true');
});

test('agruparTeXDaFolha reparte por área na ordem do modelo e ignora tex vazio', () => {
  const modelo = MODELOS_FOLHA.find((item) => item.id === 'mista');
  const itens = [
    { bloco: par('p1', 'um', { _area: 'b' }), tex: 'UM' },
    { bloco: par('p2', 'dois', { _area: 'c' }), tex: 'DOIS' },
    { bloco: par('p3', 'três', { _area: 'a' }), tex: 'TRÊS' },
    { bloco: par('p4', 'quatro', { _area: 'a' }), tex: 'QUATRO' },
    { bloco: par('p5', 'vazio', { _area: 'b' }), tex: '   ' },
    { bloco: par('p6', 'invalida', { _area: 'd' }), tex: 'FALLBACK' },
  ];
  assert.deepEqual(agruparTeXDaFolha(itens, modelo), [
    { area: 'a', tex: ['TRÊS', 'QUATRO', 'FALLBACK'] },
    { area: 'b', tex: ['UM'] },
    { area: 'c', tex: ['DOIS'] },
  ]);
});

test('o toTeX da folha emite o ambiente e uma folhaarea por área do modelo', () => {
  const areasPorModelo = {
    caixas: ['a'], colunas: ['a', 'b'], leitura: ['a', 'b'],
    investigacao: ['a', 'b', 'c', 'd'], mista: ['a', 'b', 'c'],
  };
  for (const [modelo, areas] of Object.entries(areasPorModelo)) {
    const blocos = areas.map((area) => par(`p-${area}`, `Conteúdo da área ${area}`, { _area: area }));
    const tex = texDe([folha('f1', { titulo: `Título ${modelo}`, subtitulo: `Subtítulo ${modelo}`, modelo }), ...blocos]);
    assert.ok(tex.includes(`\\begin{folhaatividade}[modelo=${modelo},densidade=normal,papel=branco,cabecalho=true]{Título ${modelo}}{Subtítulo ${modelo}}`),
      `${modelo}: abertura do ambiente`);
    assert.ok(tex.includes('\\end{folhaatividade}'), `${modelo}: fechamento`);
    assert.deepEqual([...tex.matchAll(/\\begin\{folhaarea\}\{([a-z])\}/g)].map((m) => m[1]), areas, `${modelo}: ordem das áreas`);
    for (const area of areas) {
      assert.ok(tex.includes(`Conteúdo da área ${area}`), `${modelo}: perdeu a área ${area}`);
    }
  }
});

test('a opção densidade/cabecalho chega ao ambiente e o texto é escapado', () => {
  const tex = texDe([
    folha('f1', {
      titulo: 'A *água* & o 100%', subtitulo: 'Resolva com atenção.',
      modelo: 'colunas', densidade: 'compacta', papel: 'pautado', cabecalho: false,
    }),
    par('p1', 'Na área a.', { _area: 'a' }),
    par('p2', 'Na área b.', { _area: 'b' }),
  ]);
  assert.match(tex, /\\begin\{folhaatividade\}\[modelo=colunas,densidade=compacta,papel=pautado,cabecalho=false\]\{A \\emph\{água\} \\& o 100\\%\}\{/);
});

test('os blocos vão para a área de `_area` e mantêm a ordem do documento', () => {
  const tex = texDe([
    folha('f1', { modelo: 'colunas' }),
    par('p1', 'PRIMEIRO-A', { _area: 'a' }),
    par('p2', 'PRIMEIRO-B', { _area: 'b' }),
    par('p3', 'SEGUNDO-A', { _area: 'a' }),
    par('p4', 'SEM-AREA'),
    par('p5', 'INVALIDA-C', { _area: 'c' }),
  ]);
  const a = areaDe(tex, 'a');
  const b = areaDe(tex, 'b');
  assert.ok(posicao(a, 'PRIMEIRO-A') < posicao(a, 'SEGUNDO-A'), 'ordem dentro da área a');
  assert.ok(posicao(a, 'SEGUNDO-A') < posicao(a, 'SEM-AREA'), 'sem _area vai para a primeira área');
  assert.ok(posicao(a, 'SEM-AREA') < posicao(a, 'INVALIDA-C'), 'área fora do modelo cai na primeira');
  assert.ok(!a.includes('PRIMEIRO-B'));
  assert.ok(b.includes('PRIMEIRO-B'));
  // Nenhum bloco perdido nem duplicado no documento inteiro.
  for (const marca of ['PRIMEIRO-A', 'PRIMEIRO-B', 'SEGUNDO-A', 'SEM-AREA', 'INVALIDA-C']) {
    assert.equal(contar(tex, marca), 1, `${marca} aparece ${contar(tex, marca)} vez(es)`);
  }
});

test('o conteúdo para no próximo folha ou capítulo e nada fica duplicado', () => {
  const tex = texDe([
    capitulo('c1', 'Abertura'),
    folha('f1', { titulo: 'Primeira', modelo: 'caixas' }),
    par('p1', 'PRIMEIRA-A', { _area: 'a' }),
    folha('f2', { titulo: 'Segunda', modelo: 'colunas' }),
    par('p2', 'SEGUNDA-B', { _area: 'b' }),
    par('p3', 'SEGUNDA-A2', { _area: 'a' }),
    capitulo('c2', 'Fim'),
    par('p4', 'FORA-DAS-FOLHAS'),
  ]);
  const primeira = areaDe(tex, 'a');
  assert.ok(primeira.includes('PRIMEIRA-A'));
  assert.ok(!primeira.includes('SEGUNDA-B'));
  const segunda = tex.slice(posicao(tex, 'modelo=colunas'), posicao(tex, '\\chapterhead{}{Fim}'));
  assert.ok(areaDe(segunda, 'b').includes('SEGUNDA-B'), 'área b da segunda folha');
  assert.ok(areaDe(segunda, 'a').includes('SEGUNDA-A2'), 'área a da segunda folha');
  assert.ok(tex.slice(posicao(tex, '\\chapterhead{}{Fim}')).includes('FORA-DAS-FOLHAS'));
  for (const marca of ['PRIMEIRA-A', 'SEGUNDA-B', 'SEGUNDA-A2', 'FORA-DAS-FOLHAS']) {
    assert.equal(contar(tex, marca), 1, `${marca} duplicado ou perdido`);
  }
});

test('aluno e professor geram .tex distintos; o oculto continua dentro de comment', () => {
  const blocos = [
    folha('f1', { titulo: 'Versão', modelo: 'caixas' }),
    par('p1', 'Enunciado visível.', { _area: 'a' }),
    par('p2', 'Resolução secreta.', { _area: 'a', _papel: 'resolucao' }),
    { id: 'r1', tipo: 'espaco-resposta', dados: { rotulo: 'Resposta', linhas: '2', estilo: 'linhas', resposta: 'Gabarito do professor', _area: 'a' } },
  ];
  const aluno = texDe(blocos, { metadadosAcademicos: { material: { versao: 'aluno' } } });
  const professor = texDe(blocos, { metadadosAcademicos: { material: { versao: 'professor' } } });
  assert.notEqual(aluno, professor);
  assert.match(professor, /Resolução secreta\./);
  assert.doesNotMatch(professor, /\\begin\{comment\}[\s\S]*Resolução secreta/);
  assert.match(aluno, /\\begin\{comment\}\nResolução secreta\.\n\\end\{comment\}/);
  assert.match(aluno, /Enunciado visível\./);
  // O comentário fica DENTRO da área a; o bloco não foi duplicado nem sumiu.
  assert.equal(contar(aluno, 'Resolução secreta.'), 1);
  assert.equal(contar(professor, 'Resolução secreta.'), 1);
  // Gabarito do espaço de resposta: no professor sai impresso; no aluno, em comentário `%`.
  assert.ok(professor.includes('Gabarito do professor'));
  assert.match(aluno, /% Gabarito do professor/);
  assert.equal(contar(aluno, 'Gabarito do professor'), 1);
});

test('folha oculta não engole os blocos seguintes', () => {
  const tex = texDe([
    { ...folha('f1', { titulo: 'Oculta' }), dados: { ...folha('f1', { titulo: 'Oculta' }).dados, _oculto: true } },
    par('p1', 'TEXTO-QUE-CONTINUA'),
  ]);
  assert.match(tex, /\\begin\{comment\}[\s\S]*\\begin\{folhaatividade\}[\s\S]*\\end\{comment\}/);
  assert.ok(posicao(tex, 'TEXTO-QUE-CONTINUA') > posicao(tex, '\\end{comment}'));
  assert.equal(contar(tex, 'TEXTO-QUE-CONTINUA'), 1);
});

test('documento sem folha continua gerando exatamente o mesmo .tex', () => {
  const d = {
    blocks: [
      capitulo('c1', 'Título'),
      { id: 'n1', tipo: 'nota-lateral', dados: { titulo: 'Margem', corpo: 'Nota.' } },
      par('t1', 'Um parágrafo.'),
    ],
  };
  assert.equal(gerarTeX(d, new Map()), [
    '% Gerado pelo editor. Perfil: artbook. Compila com xelatex (ver README.md do pacote).',
    '\\documentclass{artbook}',
    '',
    '\\begin{document}',
    '',
    '\\clearpage',
    '\\chapterhead{}{Título}',
    '',
    '\\gridstart',
    '\\begin{sideblock}[Margem]',
    'Nota.',
    '\\end{sideblock}',
    '',
    '\\gridmid',
    'Um parágrafo.',
    '',
    '\\gridend',
    '',
    '\\end{document}',
    '',
  ].join('\n'));
  assert.doesNotMatch(gerarTeX(d, new Map()), /folhaatividade|folhaarea/);
});

test('o pacote atividade-folha.sty cobre os cinco modelos, densidade e aviso de transbordo', () => {
  const sty = LER('referencia/atividade-folha.sty');
  assert.match(sty, /\\newenvironment\{folhaatividade\}\[3\]\[\]/);
  assert.match(sty, /\\newenvironment\{folhaarea\}\[1\]/);
  assert.match(sty, /\\clearpage/);
  assert.match(sty, /\\PackageWarning\{atividade-folha\}/);
  for (const modelo of ['caixas', 'colunas', 'leitura', 'investigacao', 'mista']) {
    assert.ok(sty.includes(`\\folha@id@${modelo}{${modelo}}`), `falta o modelo ${modelo}`);
  }
  // Medidas do CSS/HTML de referência: vão das colunas (27 mm) e razões.
  assert.match(sty, /\\setlength\{\\folha@gapColunas\}\{27mm\}/);
  assert.match(sty, /\\setlength\{\\folha@gapColunas\}\{6mm\}/);
  assert.match(sty, /\*9\/21/);
  assert.match(sty, /\*12\/21/);
  assert.match(sty, /\*12\/20/);
  assert.match(sty, /\*8\/20/);
  assert.match(sty, /\\setlength\{\\folha@fioGrosso\}\{2\.25pt\}/);
  assert.match(sty, /\\iffolha@compacta\\footnotesize/);
});

test('artbook e página limpa carregam o pacote, e o manifesto o copia para os perfis com folha', () => {
  for (const arquivo of ['referencia/artbook.cls', 'referencia/adaptadores/meutemplate-limpo.sty']) {
    const fonte = LER(arquivo);
    assert.equal(contar(fonte, '\\RequirePackage{atividade-folha}'), 1, `${arquivo}: uma única linha de carga`);
  }
  for (const perfil of ['artbook', 'pagina-limpa', 'pagina-duas-colunas']) {
    const pacote = pacoteDoPerfil(perfil);
    const arquivos = pacote.arquivosDeClasse.arquivos || [];
    assert.ok(arquivos.includes('atividade-folha.sty'), `${perfil}: atividade-folha.sty fora do pacote`);
    const caminho = path.join(RAIZ, pacote.arquivosDeClasse.pasta, 'atividade-folha.sty');
    assert.ok(existsSync(caminho), `${perfil}: falta ${caminho}`);
  }
});
