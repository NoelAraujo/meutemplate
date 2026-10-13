// filepath: web/src/exportar.test.mjs
// Testes da exportação (.tex e .bib).
//
// A exportação saiu do `app.js` para `exportar.js` (Fase 3 do
// CLEAN_CODE_GUIDE.md) justamente para poder ser testada: lá ela não toca no
// DOM, e o documento entra por PARÂMETRO em vez de vir de `st.doc`.
//
// O `.tex` é o que o usuário compila com o `artbook.cls`. Um erro aqui não
// aparece na tela — aparece no LaTeX de quem baixou o arquivo. Por isso o
// primeiro teste fixa a saída inteira de um documento mínimo.

import { instalarDomFalso } from './test-dom.mts';

instalarDomFalso();

import test from 'node:test';
import assert from 'node:assert/strict';

const { gerarTeX, gerarBib, referenciasCitadas } = await import('./exportar.ts');
const { COLUNA } = await import('./constants.ts');
const { pacoteDoPerfil } = await import('./perfis/exportacao-latex.mts');

const b = (id, tipo, dados, coluna) => ({ id, tipo, dados, ...(coluna ? { coluna } : {}) });
const doc = (blocks, extra = {}) => ({ blocks, nocite: false, ...extra });

// --- o arquivo inteiro -------------------------------------------------------

test('documento mínimo: o .tex sai exatamente assim', () => {
  const d = doc([
    b('c1', 'capitulo', { numero: 'Aula 01', prefixo: '01', titulo: 'Título' }),
    b('n1', 'nota-lateral', { titulo: 'Margem', corpo: 'Nota.' }),
    b('t1', 'paragrafo', { texto: 'Um parágrafo.' }),
  ]);
  assert.equal(gerarTeX(d, new Map([['c1', 'Aula 01']])),
    '% Gerado pelo editor. Perfil: artbook. Compila com xelatex (ver README.md do pacote).\n'
    + '\\documentclass{artbook}\n'
    + '\n\\begin{document}\n\n'
    + '\\clearpage\n'
    + '\\chapterhead{Aula 01}{Título}\n'
    + '\n'
    + '\\gridstart\n'
    + '\\begin{sideblock}[Margem]\nNota.\n\\end{sideblock}\n'
    + '\n'
    + '\\gridmid\n'
    + 'Um parágrafo.\n'
    + '\n'
    + '\\gridend\n'
    + '\n'
    + '\\end{document}\n');
});

// --- preâmbulo ---------------------------------------------------------------

test('preâmbulo: os pacotes de tabela só entram quando há tabela', () => {
  const semTabela = gerarTeX(doc([b('t1', 'paragrafo', { texto: 'x' })]), new Map());
  assert.ok(!semTabela.includes('\\usepackage{array}'));

  const comTabela = gerarTeX(doc([
    b('tb1', 'tabela', { legenda: 'L', credito: 'X', tabela: { linhas: [['A'], ['1']] } }),
  ]), new Map());
  assert.ok(comTabela.includes('\\usepackage{array}'));
  assert.ok(comTabela.includes('\\usepackage{seqsplit}'));
  assert.ok(!comTabela.includes('\\usepackage{colortbl}'), 'sem listrada não precisa de colortbl');

  const listrada = gerarTeX(doc([
    b('tb1', 'tabela', { legenda: 'L', credito: 'X', listrada: true, tabela: { linhas: [['A'], ['1']] } }),
  ]), new Map());
  assert.ok(listrada.includes('\\usepackage{colortbl}'));
});

test('tabela sai como supertabular com \\tablehead antes do ambiente: o PDF também parte a tabela', () => {
  const tex = gerarTeX(doc([
    b('tb1', 'tabela', { legenda: 'L', etiqueta: 'tab:x', tabela: { linhas: [['A', 'B'], ['1', '2'], ['3', '4']] } }),
  ]), new Map());
  assert.ok(tex.includes('\\usepackage{supertabular}'), 'sem o pacote o .tex nem compila');
  assert.doesNotMatch(tex, /\\begin\{tabular\}/, 'o `tabular` é uma caixa só: não parte entre páginas');
  // `\tablehead`/`\tabletail` valem para a PRÓXIMA supertabular e são globais:
  // vão todos ANTES do ambiente, senão a tabela seguinte herdava este cabeçalho.
  assert.match(tex, /\\tablefirsthead\{\\hline\n  A & B \\\\\n  \\hline\}\n\\tablehead\{\\hline\n  A & B \\\\\n  \\hline\}\n\\tabletail\{\\hline\}\n\\tablelasttail\{\\hline\}\n\\begin\{supertabular\}/);
  assert.match(tex, /\\begin\{supertabular\}\{@\{\}[^\n]*\}\n  1 & 2 \\\\\n  3 & 4 \\\\\n\\end\{supertabular\}/);
  assert.equal(tex.split('A & B').length - 1, 2, 'o cabeçalho só aparece no first-head e no head');
});

// --- estrutura da grade ------------------------------------------------------

test('a grade cerca o corpo do capítulo nas duas colunas', () => {
  // `\gridstart` abre; sem nota, sai sozinho. `\gridmid` separa, `\gridend` fecha.
  const d = doc([
    b('c1', 'capitulo', { numero: '1', prefixo: '', titulo: 'Um' }),
    b('t1', 'paragrafo', { texto: 'Corpo.' }),
  ]);
  const tex = gerarTeX(d, new Map());
  assert.match(tex, /\\gridstart\n\\gridmid\nCorpo\.\n\n\\gridend\n/);
});

test('capítulo sem conteúdo não vira grade vazia', () => {
  const d = doc([
    b('c1', 'capitulo', { numero: '1', prefixo: '', titulo: 'Vazio' }),
    b('c2', 'capitulo', { numero: '2', prefixo: '', titulo: 'Cheio' }),
    b('t1', 'paragrafo', { texto: 'Corpo.' }),
  ]);
  const tex = gerarTeX(d, new Map());
  assert.equal((tex.match(/\\gridstart/g) || []).length, 1, 'só o capítulo com corpo gera grade');
  assert.equal((tex.match(/\\gridend/g) || []).length, 1);
});

// --- referências -------------------------------------------------------------

test('página de Referências só sai quando há referência para listar', () => {
  const semRefs = gerarTeX(doc([b('t1', 'paragrafo', { texto: 'x' })]), new Map());
  assert.ok(!semRefs.includes('\\referencias{referencias}'));

  const comRefs = gerarTeX(doc([
    b('r1', 'referencia', { chave: 'silva2020', autor: 'SILVA, A', titulo: 'T', ano: '2020', detalhes: 'D.' }),
    b('t1', 'paragrafo', { texto: 'Como diz \\cite{silva2020}.' }),
  ]), new Map());
  assert.ok(comRefs.includes('\\referencias{referencias}'));
  assert.ok(comRefs.includes('referencias.bib tem de estar ao lado'), 'o aviso do .bib ao lado');
});

test('nocite marca \\nocite{*} no topo da lista', () => {
  const d = doc([
    b('r1', 'referencia', { chave: 'x', autor: 'X, Y', titulo: 'T', ano: '2001', detalhes: 'D.' }),
    b('t1', 'paragrafo', { texto: 'Sem citação.' }),
  ], { nocite: true });
  assert.match(gerarTeX(d, new Map()), /\\nocite\{\*\}/);
});

test('referenciasCitadas: só as citadas, em ordem alfabética de sobrenome', () => {
  const d = doc([
    b('r1', 'referencia', { chave: 'silva2020', autor: 'SILVA, Ana', titulo: 'T', ano: '2020', detalhes: 'D.' }),
    b('r2', 'referencia', { chave: 'costa2019', autor: 'COSTA, Bento', titulo: 'T', ano: '2019', detalhes: 'D.' }),
    b('r3', 'referencia', { chave: 'ninguem', autor: 'ZEBRA, Zeca', titulo: 'T', ano: '2000', detalhes: 'D.' }),
    b('t1', 'paragrafo', { texto: 'Veja \\cite{silva2020} e \\cite{costa2019}.' }),
  ]);
  assert.deepEqual(referenciasCitadas(d).map((r) => r.chave), ['costa2019', 'silva2020']);

  // `\nocite{*}` entra tudo, inclusive a que ninguém citou.
  const todas = referenciasCitadas({ ...d, nocite: true });
  assert.deepEqual(todas.map((r) => r.chave), ['costa2019', 'silva2020', 'ninguem']);
});

test('gerarBib traz o cabeçalho de instruções e só as citadas', () => {
  const d = doc([
    b('r1', 'referencia', { chave: 'silva2020', autor: 'SILVA, Ana', titulo: 'T', ano: '2020', detalhes: 'D.' }),
    b('t1', 'paragrafo', { texto: 'Sem citação.' }),
  ]);
  const bib = gerarBib(d);
  assert.ok(bib.includes('\\cite{chave}'), 'o cabeçalho explica como citar');
  assert.ok(!bib.includes('silva2020'), 'referência não citada não entra no .bib');
});

test('gerarBib preserva a entrada BibTeX colada para uma referência citada', () => {
  const entrada = '@article{paralelo2024,\n  author = {Ana Souza},\n  title = {Execução paralela},\n  year = {2024},\n  journal = {Revista HPC},\n  doi = {10.1234/exemplo}\n}';
  const d = doc([
    b('r1', 'referencia', { chave: 'paralelo2024', autor: 'Souza, Ana', titulo: 'Execução paralela', ano: '2024', detalhes: 'Revista HPC', bibtex: entrada }),
    b('t1', 'paragrafo', { texto: 'Veja \\cite{paralelo2024}.' }),
  ]);
  const bib = gerarBib(d);
  assert.ok(bib.includes(entrada));
  assert.ok(bib.includes('doi = {10.1234/exemplo}'));
});

test('gerarBib usa a chave que o texto cita quando o BibTeX colado traz outra', () => {
  const entrada = '@book{abnt6118,\n  author = {{Associação Brasileira de Normas Técnicas}},\n  title = {NBR 6118},\n  year = {2014}\n}';
  const d = doc([
    b('r1', 'referencia', { chave: 'nbr6118', autor: 'ABNT', titulo: 'NBR 6118', ano: '2014', detalhes: '', bibtex: entrada }),
    b('t1', 'paragrafo', { texto: 'Segundo \\citeonline{nbr6118}.' }),
  ]);
  const bib = gerarBib(d);
  assert.ok(bib.includes('@book{nbr6118,'), 'a entrada sai com a chave citada');
  assert.ok(!bib.includes('abnt6118'));
});

// --- pranchas ----------------------------------------------------------------

test('prancha descarrega a fila do .cls (senão a prancha isolada não sai)', () => {
  const semPrancha = gerarTeX(doc([b('t1', 'paragrafo', { texto: 'x' })]), new Map());
  assert.ok(!semPrancha.includes('\\prancha@pendentes'));

  const comPrancha = gerarTeX(doc([
    b('p1', 'prancha', { tema: 'claro', linhas: [] }),
  ]), new Map());
  assert.ok(comPrancha.includes('\\prancha@pendentes'));
  assert.ok(comPrancha.includes('\\prancha@emitindotrue'));
});

test('template acadêmico exporta prancha como figura composta, com referências às partes', () => {
  const perfil = pacoteDoPerfil('fapesp-regular');
  const tex = gerarTeX(doc([b('p1', 'prancha', { titulo: 'Dois métodos', linhas: [
    { id: 'l0', figura: { imagem: 'imagens/a.png', figuraLargura: '0.48', legendaFigura: 'Método A', etiqueta: 'fig:metodo-a' } },
    { id: 'l1', figura: { imagem: 'imagens/b.png', figuraLargura: '0.48', legendaFigura: 'Método B', etiqueta: 'fig:metodo-b' } },
  ] })]), new Map(), perfil);
  assert.match(tex, /\\newcounter\{mtoSubfigura\}\[figure\]/);
  assert.match(tex, /\\begin\{sidefigure\}/);
  assert.match(tex, /\\label\{fig:metodo-a\}/);
  assert.match(tex, /\\label\{fig:metodo-b\}/);
  assert.match(tex, /\\sidecaption\[Figura \\thefigure\]\{Dois métodos\}/);
  assert.doesNotMatch(tex, /prancha@pendentes/);
});

test('subfiguras de equação, TikZ e gráfico dinâmico são preservadas no LaTeX acadêmico', () => {
  const tex = gerarTeX(doc([b('p2', 'prancha', { titulo: 'Equação e desenho', linhas: [
    { id: 'eq', figura: { tipo: 'equacao', equacaoLatex: String.raw`\begin{align*}x &= y \\\\ y &= 1\end{align*}`, etiqueta: 'fig:eq', legendaFigura: 'Sistema' } },
    { id: 'tikz', figura: { tipo: 'tikz', imagem: 'imagens/diagrama.png', tikz: String.raw`\begin{tikzpicture}\draw (0,0) -- (1,1);\end{tikzpicture}`, etiqueta: 'fig:tikz', legendaFigura: 'Diagrama' } },
    { id: 'mapa', figura: { tipo: 'grafico', equacaoLatex: 'z=x^2-y^2', grafico: { tipo: 'contour_map', altura: 60, opcoes: { showGrid: false, enforce1to1: false } }, graficoPng: { assinatura: 's', caminho: 'imagens/mapa-contorno.png' }, etiqueta: 'fig:mapa', legendaFigura: 'Curvas de nível' } },
  ] })]), new Map(), pacoteDoPerfil('fapesp-regular'));
  assert.match(tex, /\\begin\{aligned\}x &= y/u, 'ambiente de exibição vira modo matemático válido dentro da subfigura');
  assert.match(tex, /\\includegraphics\[width=1\\linewidth\]\{imagens\/diagrama\.png\}/u);
  assert.match(tex, /\\label\{fig:eq\}/u);
  assert.match(tex, /\\label\{fig:tikz\}/u);
  assert.match(tex, /\\includegraphics\[width=1\\linewidth\]\{imagens\/mapa-contorno\.png\}/u);
  assert.match(tex, /\\begin\{minipage\}\[c\]\{0\.48\\linewidth\}/u, 'cada célula usa metade da composição, com alinhamento vertical central');
  assert.match(tex, /\\label\{fig:mapa\}/u);
  assert.match(tex, /Curvas de nível/u);
});

test('gráfico da prancha Artbook usa a imagem PNG compilada na exportação', () => {
  const tex = gerarTeX(doc([b('p3', 'prancha', { tema: 'claro', linhas: [
    { id: 'mapa', figura: { tipo: 'grafico', equacaoLatex: 'z=x^2-y^2', grafico: { tipo: 'contour_map' }, graficoPng: { assinatura: 's', caminho: 'imagens/mapa.png' }, legendaFigura: 'Curvas de nível', etiqueta: 'fig:mapa' } },
  ] })]), new Map(), pacoteDoPerfil('artbook'));
  assert.match(tex, /\\includegraphics\[[^\]]*\]\{imagens\/mapa\.png\}/u);
  assert.match(tex, /Curvas de nível/u);
  assert.match(tex, /fig:mapa/u);
});

test('figura de prancha com etiqueta sai com \\label (o \\ref do texto resolve)', () => {
  const tex = gerarTeX(doc([
    b('p1', 'prancha', {
      tema: 'claro',
      linhas: [{
        id: 'l1',
        figura: { imagem: 'figs/a.png', figuraLargura: '1', legendaFigura: 'A.', credito: '',
          etiqueta: 'fig:prancha' },
      }],
    }),
  ]), new Map());

  assert.ok(tex.includes('\\refstepcounter{figure}\\label{fig:prancha}'),
    'o contador e o label saem juntos, na mesma linha');
});

// --- o tamanho do desenho (bloco Figura e célula da prancha) ------------------
// A largura é a MESMA nos dois lados: o campo do inspetor diminui a figura na
// folha e no `.tex`. Aceita `0.5`, `50` e `50%`.

// --- a figura da equação no .tex (o PNG gerado na exportação) -----------------
// Sem o PNG, o bloco sai como equação (o comportamento de sempre). COM o PNG —
// que o editor gera e sobe antes de exportar —, a figura toma o lugar da
// equação, a equação vira a legenda e o bloco entra na contagem das FIGURAS,
// como na folha.

test('equação COM figura e SEM o PNG continua saindo como equação (o fallback)', () => {
  const tex = gerarTeX(doc([
    b('eq1', 'equacao', { latex: 'y = x^2', numerada: 'nao', etiqueta: '',
      figura: { tipo: 'explicit_2d', altura: 60 } }),
    b('eq2', 'equacao', { latex: 'z = x', numerada: 'sim', etiqueta: 'eq:z' }),
  ]), new Map());

  assert.ok(tex.includes('\\[ y = x^2 \\]'), 'sem PNG, a equação sai como sempre');
  assert.ok(tex.includes('\\begin{equation}\\label{eq:z}'), 'a numerada também');
  assert.ok(!tex.includes('sidefigure'), 'nenhuma figura inventada');
});

test('equação com o PNG do gráfico sai como FIGURA, com a equação na legenda', () => {
  const tex = gerarTeX(doc([
    b('eq1', 'equacao', { latex: 'y = x^2', numerada: 'nao', etiqueta: 'fig:eq',
      credito: 'Autoria Própria',
      figura: { tipo: 'explicit_2d', altura: 60 },
      figuraPng: { assinatura: 'x', caminho: 'imagens/abc123.png', largura: 1068, altura: 709, dpi: 300 } }),
  ]), new Map());

  assert.ok(tex.includes('\\begin{sidefigure}'), 'a figura usa o ambiente da classe');
  assert.ok(tex.includes('\\refstepcounter{figure}\\label{fig:eq}'),
    'o contador e a etiqueta saem juntos — a etiqueta é de FIGURA, como na folha');
  assert.ok(tex.includes('\\includegraphics[width=\\linewidth]{imagens/abc123.png}'),
    'o PNG entra na largura da coluna (a altura vem da proporção do quadro)');
  assert.ok(tex.includes('$\\displaystyle y = x^2$'), 'a equação vira o texto da legenda');
  assert.ok(!tex.includes('\\[ y = x^2 \\]'), 'e não sai como equação solta');
  assert.ok(!tex.includes('\\begin{equation}'), 'nem como equação numerada');
});

test('o PNG da equação vale na coluna de notas também', () => {
  const tex = gerarTeX(doc([
    b('eq1', 'equacao', { latex: 'y = x^2', numerada: 'nao', etiqueta: '',
      figura: { tipo: 'explicit_2d', altura: 40 },
      figuraPng: { assinatura: 'x', caminho: 'imagens/nota.png' } },
    COLUNA.NOTA),
  ]), new Map());

  assert.ok(tex.includes('\\includegraphics[width=\\linewidth]{imagens/nota.png}'),
    'na coluna estreita a figura sai com a largura da coluna dela');
  assert.ok(!tex.includes('\\sideequation'), 'e não como sideequation');
});

// --- equação que é um AMBIENTE de várias linhas -------------------------------
// `align*` e companhia são de EXIBIÇÃO: aninhá-los noutro modo matemático dá
// "Erroneous nesting of equation structures" no amsmath. O tex tem de sair como
// está no bloco (o ambiente já é display) e virar `aligned`/`gathered` quando
// precisa entrar numa legenda ou num `\sideequation`.

const ALIGN = '\\begin{align*} x &= 1 \\\\ y &= 2 \\end{align*}';

test('equação com align* sai COMO ESTÁ no bloco (nada de \\[ \\] em volta)', () => {
  const tex = gerarTeX(doc([
    b('eq1', 'equacao', { latex: ALIGN, numerada: 'nao', etiqueta: '' }),
  ]), new Map());

  assert.ok(tex.includes(ALIGN), 'o ambiente sai inteiro, como o autor escreveu');
  assert.ok(!tex.includes('\\[ \\begin{align*}'), 'e NÃO embrulhado em \\[ \\]');
  assert.ok(!tex.includes('\\begin{equation}'), 'nem dentro de um equation');
});

test('equação com align* numerada: o * sai (é ele que impede a numeração) e a etiqueta entra', () => {
  const tex = gerarTeX(doc([
    b('eq1', 'equacao', { latex: ALIGN, numerada: 'sim', etiqueta: 'eq:al' }),
  ]), new Map());

  assert.ok(tex.includes('\\begin{align}\\label{eq:al}'), 'vira `align` (numerado) com o label');
  assert.ok(tex.includes('\\end{align}'), 'e fecha no mesmo ambiente');
  assert.ok(!tex.includes('align*'), 'o asterisco não sobra');
});

test('a equação com align* vira `aligned` na legenda da figura', () => {
  const tex = gerarTeX(doc([
    b('eq1', 'equacao', { latex: ALIGN, numerada: 'nao', etiqueta: '', credito: '',
      figura: { tipo: 'explicit_2d', altura: 60 },
      figuraPng: { assinatura: 'x', caminho: 'imagens/al.png' } }),
  ]), new Map());

  assert.ok(tex.includes('$\\displaystyle \\begin{aligned} x &= 1 \\\\ y &= 2 \\end{aligned}$'),
    'a legenda leva o IRMÃO INTERNO (aligned), que vive dentro de $…$');
  assert.ok(!tex.includes('align*'), 'o ambiente de exibição não entra na legenda');
});

test('a equação com align* vira `aligned` no \\sideequation (coluna de notas)', () => {
  const tex = gerarTeX(doc([
    b('eq1', 'equacao', { latex: ALIGN, numerada: 'nao', etiqueta: '' }, COLUNA.NOTA),
  ]), new Map());

  assert.ok(tex.includes('\\sideequation{\\begin{aligned} x &= 1 \\\\ y &= 2 \\end{aligned}}'),
    'o sideequation embrulha em $…$: o ambiente tem de ser o interno');
});

test('matriz e cases (que já vivem em modo matemático) passam intactos', () => {
  const tex = gerarTeX(doc([
    b('eq1', 'equacao', { latex: 'A = \\begin{bmatrix} 1 & 2 \\\\ 3 & 4 \\end{bmatrix}',
      numerada: 'nao', etiqueta: '' }),
  ]), new Map());
  assert.ok(tex.includes('\\[ A = \\begin{bmatrix}'),
    'matriz não é ambiente de exibição: continua embrulhada normalmente');
});

test('a largura do bloco Figura vira \\includegraphics[width=...] e o padrao nao muda', () => {
  const daLargura = (v) => gerarTeX(doc([
    b('f1', 'figura', { imagem: 'figs/a.png', figuraLargura: v, legenda: 'A.', credito: '' }),
  ]), new Map());

  // Sem largura escolhida, o `.tex` sai como sempre saiu: o tamanho do arquivo.
  assert.ok(daLargura('').includes('\\includegraphics{figs/a.png}'),
    'sem largura o desenho sai sem opção');
  assert.ok(daLargura('1').includes('\\includegraphics{figs/a.png}'),
    'a coluna inteira também não escreve opção');
  for (const valor of ['0.5', '50', '50%']) {
    assert.ok(daLargura(valor).includes('\\includegraphics[width=0.5\\linewidth]{figs/a.png}'),
      `a largura ${valor} devia sair como meia coluna`);
  }
  // Valor ilegível cai na coluna inteira em vez de virar figura torta.
  assert.ok(daLargura('grande').includes('\\includegraphics{figs/a.png}'));
});

test('a largura da célula da prancha vale no .tex (antes so existia na folha)', () => {
  // O modelo Livre já levava a largura ao `.tex`; o que faltava era o caminho
  // dos MOCKUPS (grade, colunas, faixas), que saía sempre com `\linewidth`.
  const tex = gerarTeX(doc([
    b('p1', 'prancha', {
      tema: 'claro',
      linhas: [
        { id: 'l1', figura: { imagem: 'figs/a.png', figuraLargura: '50', etiqueta: '' } },
        { id: 'l2', figura: { imagem: 'figs/b.png', figuraLargura: '1', etiqueta: '' } },
      ],
    }),
  ]), new Map());

  assert.ok(tex.includes('\\includegraphics[width=0.5\\linewidth]{figs/a.png}'),
    'a célula em 50% sai com meia largura');
  assert.ok(tex.includes('\\includegraphics[width=1\\linewidth]{figs/b.png}'),
    'a célula sem largura escolhida continua saindo com a largura inteira');

  const mockup = gerarTeX(doc([
    b('p1', 'prancha', {
      modelo: 'grade-2x2', tema: 'claro',
      linhas: [
        { id: 'l1', figura: { imagem: 'figs/a.png', figuraLargura: '50', etiqueta: '' } },
        { id: 'l2', figura: { imagem: 'figs/b.png', figuraLargura: '1', etiqueta: '' } },
        { id: 'l3', figura: { imagem: 'figs/c.png', etiqueta: '' } },
        { id: 'l4', figura: { imagem: 'figs/d.png', etiqueta: '' } },
      ],
    }),
  ]), new Map());
  assert.ok(mockup.includes('\\includegraphics[width=0.5\\linewidth]{figs/a.png}'),
    'no mockup a célula em 50% também diminui');
  assert.equal((mockup.match(/\\includegraphics\[width=\\linewidth\]/g) || []).length, 3,
    'as outras células seguem com a largura inteira');
});

// --- os modelos da prancha (mockups de figura) --------------------------------

const figuraMockup = (n, extra = {}) => ({ id: 'l' + n, figura: { imagem: `f${n}.png`, etiqueta: '', ...extra } });
const pranchaMockup = (modelo, quantas, extra = {}) => b('p1', 'prancha', {
  modelo, tema: 'claro', linhas: Array.from({ length: quantas }, (_, i) => figuraMockup(i + 1)), ...extra,
});

test('modelo de grade: uma pranchalinha por linha do mockup, com os spans do modelo', () => {
  const tex = gerarTeX(doc([pranchaMockup('grade-2x2', 4)]), new Map());
  assert.equal((tex.match(/\\begin\{pranchalinha\}/g) || []).length, 2);
  assert.equal((tex.match(/\\begin\{pranchacelula\}\{6\}/g) || []).length, 4);
  assert.equal((tex.match(/\\includegraphics\[width=\\linewidth\]/g) || []).length, 4);
  // Mockup não desenha legenda: nada de sidecaption/caption.
  assert.ok(!tex.includes('\\sidecaption'), 'sem legenda nos mockups');
  assert.ok(!tex.includes('\\refstepcounter{figure}\\label'), 'sem etiqueta, sem label');
});

test('modelo de grade ignora as figuras que não cabem e não inventa célula', () => {
  // Três figuras num modelo de dois slots: a terceira fica guardada.
  const tex = gerarTeX(doc([pranchaMockup('grade-2x2', 3)]), new Map());
  assert.equal((tex.match(/\\includegraphics/g) || []).length, 3);
  assert.ok(tex.includes('f1.png') && tex.includes('f2.png') && tex.includes('f3.png'));
  assert.ok(!tex.includes('f4.png'));
});

test('modelo de colunas: uma minipage por coluna, com as figuras empilhadas', () => {
  const tex = gerarTeX(doc([pranchaMockup('mosaico', 3)]), new Map());
  assert.equal((tex.match(/\\begin\{minipage\}\[t\]\{/g) || []).length, 2);
  assert.ok(tex.includes('\\hfill'), 'as colunas ficam lado a lado');
  assert.equal((tex.match(/\\includegraphics\[width=\\linewidth\]/g) || []).length, 3);
  // Mosaico: a primeira figura sozinha na coluna da esquerda (8/12).
  assert.ok(tex.includes('\\begin{minipage}[t]{0.652\\linewidth}'));
});

test('figura na dobra: duas páginas, a ímpar com a metade esquerda e a par com a direita', () => {
  const tex = gerarTeX(doc([b('p1', 'prancha', {
    modelo: 'dobra', tema: 'claro',
    linhas: [figuraMockup(1, { imagem: 'dobra.png', etiqueta: 'fig:dobra' })],
  })]), new Map());
  assert.equal((tex.match(/\\begin\{prancha\}/g) || []).length, 2, 'duas páginas');
  assert.ok(tex.includes('\\settowidth{\\pranchadobrameia}{\\includegraphics{dobra.png}}'),
    'a metade sai da largura NATURAL da imagem (o trim do graphicx é em bp)');
  assert.ok(tex.includes('trim=0pt 0pt \\the\\pranchadobrameia\\space 0pt, clip'),
    'página ímpar: tira a metade direita');
  assert.ok(tex.includes('trim=\\the\\pranchadobrameia\\space 0pt 0pt 0pt, clip'),
    'página par: tira a metade esquerda');
  assert.equal((tex.match(/\\refstepcounter\{figure\}/g) || []).length, 1, 'é UMA figura');
  assert.equal((tex.match(/\\label\{fig:dobra\}/g) || []).length, 1);
  // A dobra tem UMA linha: o vão depois dela não separa nada e fazia a imagem
  // que ocupa a mancha inteira estourar a altura (medido no .tex: 570,8pt de
  // conteúdo num quadro de 557,7pt).
  assert.equal((tex.match(/\\begin\{prancha\}\[tema=claro,entrelinhas=0mm\]/g) || []).length, 2,
    'as duas páginas da dobra saem sem a entrelinha final');
});

test('a dobra sem imagem ainda sai como duas páginas (o autor ainda vai escolher)', () => {
  const tex = gerarTeX(doc([b('p1', 'prancha', { modelo: 'dobra', tema: 'claro', linhas: [] })]), new Map());
  assert.equal((tex.match(/\\begin\{prancha\}/g) || []).length, 2);
  assert.ok(!tex.includes('\\includegraphics'), 'sem imagem, sem includegraphics');
});

// --- o recorte automático (figuras do mesmo tamanho) ---------------------------

const comRecorte = (modelo, quantas, extra = {}) =>
  b('p1', 'prancha', { modelo, recorte: true, tema: 'claro', linhas: [], ...extra });

test('recorte: o trimclip e a macro \pranchacobrir entram no preâmbulo so quando alguem pede', () => {
  const semRecorte = gerarTeX(doc([pranchaMockup('grade-2x2', 4)]), new Map());
  assert.ok(!semRecorte.includes('trimclip'), 'sem recorte, sem pacote novo');
  assert.ok(!semRecorte.includes('\\pranchacobrir'));

  const com = gerarTeX(doc([comRecorte('grade-2x2', 4,
    { linhas: [1, 2, 3, 4].map((n) => figuraMockup(n)) })]), new Map());
  assert.ok(com.includes('\\usepackage{trimclip}'));
  assert.ok(com.includes('\\newcommand{\\pranchacobrir}[3]'));
  assert.ok(com.includes('\\clipbox{'), 'o corte centralizado e do trimclip');
});

test('recorte na grade: cada linha vira uma faixa de altura fixa e a figura cobre a celula', () => {
  const tex = gerarTeX(doc([comRecorte('grade-3x2', 6,
    { linhas: [1, 2, 3, 4, 5, 6].map((n) => figuraMockup(n)) })]), new Map());
  assert.ok(tex.includes('\\lineskip=0pt \\lineskiplimit=0pt'),
    'sem isso o TeX soma 1pt por faixa e a prancha estoura');
  assert.ok(tex.includes('\\setlength{\\pranchagradealtura}{\\dimexpr(\\pranchagradebase-2\\pranchalinhasep)/2\\relax}'),
    'duas faixas: o .cls deixa uma entrelinha depois de cada uma');
  assert.equal((tex.match(/\\begin\{pranchalinha\}\[altura=\\pranchagradealtura\]/g) || []).length, 2);
  assert.equal((tex.match(/\\pranchacobrir\{\\linewidth\}\{\\pranchagradealtura\}/g) || []).length, 6);
  assert.ok(!tex.includes('\\includegraphics[width=\\linewidth]'),
    'com recorte a imagem nao entra pela largura');
});

test('recorte nas colunas: cada coluna e uma celula com as figuras num vbox da altura da mancha', () => {
  const tex = gerarTeX(doc([comRecorte('mosaico', 3,
    { linhas: [1, 2, 3].map((n) => figuraMockup(n)) })]), new Map());
  assert.ok(tex.includes('\\setlength{\\pranchacolunaaltura}{\\dimexpr\\pranchagradebase-\\pranchalinhasep\\relax}'));
  assert.equal((tex.match(/\\vbox to\\pranchacolunaaltura\{%/g) || []).length, 2,
    'uma caixa por coluna');
  assert.equal((tex.match(/\\hbox\{\\refstepcounter\{figure\}/g) || []).length, 3,
    'uma figura por hbox, empilhadas com \\vskip');
  assert.ok(tex.includes('\\vskip\\pranchalinhasep'), 'o vao entre as figuras da coluna');
  assert.ok(!tex.includes('minipage'), 'a coluna com recorte nao usa minipage');
});

test('mosaico em faixas: uma pranchalinha de 12 colunas por figura, sem teto', () => {
  const figuras = [1, 2, 3, 4].map((n) => figuraMockup(n));
  const tex = gerarTeX(doc([pranchaMockup('faixas', 4, { linhas: figuras })]), new Map());
  assert.equal((tex.match(/\\begin\{pranchalinha\}/g) || []).length, 4, 'uma faixa por figura');
  assert.equal((tex.match(/\\begin\{pranchacelula\}\{12\}/g) || []).length, 4);
  assert.equal((tex.match(/\\includegraphics\[width=\\linewidth\]/g) || []).length, 4,
    'todas as figuras entram: o modelo nao tem teto');
  // O modelo nasce mais colado que o livro (2mm em vez de 18pt entre faixas).
  assert.ok(tex.includes('\\begin{prancha}[tema=claro,vao=2mm,entrelinhas=2mm]'));

  // Com recorte, as faixas dividem a mancha igualmente.
  const recortado = gerarTeX(doc([comRecorte('faixas', 4, { linhas: figuras })]), new Map());
  assert.ok(recortado.includes('\\setlength{\\pranchagradealtura}{\\dimexpr(\\pranchagradebase-4\\dimexpr2mm\\relax)/4\\relax}'));
  assert.equal((recortado.match(/\[altura=\\pranchagradealtura\]/g) || []).length, 4);
});

test('vao das figuras: o autor manda, valor estranho cai no padrao do livro', () => {
  const figuras = [1, 2].map((n) => figuraMockup(n));
  const comVao = (vao) => gerarTeX(doc([pranchaMockup('grade-2x2', 2, { vao, linhas: figuras })]), new Map());
  assert.ok(comVao('0').includes('[tema=claro,vao=0mm,entrelinhas=0mm]'),
    'zero = figuras coladas (o mosaico de faixas usa isso)');
  assert.ok(comVao('3,5').includes('vao=3.5mm'), 'aceita virgula e converte para ponto');
  assert.ok(comVao('6pt').includes('vao=6pt'), 'aceita outra unidade');
  const estranho = comVao('grande');
  assert.ok(estranho.includes('\\begin{prancha}[tema=claro]'), 'sem vao escrito, sem opcao');
  const estranhoRecortado = gerarTeX(
    doc([comRecorte('grade-2x2', 2, { vao: 'grande', linhas: figuras })]), new Map());
  assert.ok(estranhoRecortado.includes('\\pranchalinhasep'),
    'e a conta volta para o padrao do livro');
});

test('recorte com titulo: o titulo e medido e descontado da altura da grade', () => {
  const tex = gerarTeX(doc([comRecorte('grade-2x2', 4, {
    mostrarTitulo: true, numero: '7', titulo: 'Com título',
    linhas: [1, 2, 3, 4].map((n) => figuraMockup(n)),
  })]), new Map());
  assert.ok(tex.includes('\\setbox\\pranchagradetitulo=\\vbox{\\begin{center}'
    + '{\\color{mustard}\\bfseries\\small 7}\\hspace{6pt}'
    + '{\\color{ink}\\bfseries\\normalsize Com título}\\end{center}}'));
  assert.ok(tex.includes('-\\ht\\pranchagradetitulo-\\dp\\pranchagradetitulo-10pt'));
  assert.ok(tex.includes('\\usebox{\\pranchagradetitulo}'), 'o titulo ja medido vai para a folha');
});


test('grade 3×1 exporta três subfiguras numa linha sem reservar uma segunda linha', () => {
  const tex = gerarTeX(doc([pranchaMockup('grade-3x1', 3)]), new Map());
  assert.equal((tex.match(/\\begin\{pranchalinha\}/g) || []).length, 1);
  assert.equal((tex.match(/\\begin\{pranchacelula\}\{4\}/g) || []).length, 3);
  assert.equal((tex.match(/\\includegraphics/g) || []).length, 3);
  for (const imagem of ['f1.png', 'f2.png', 'f3.png']) assert.ok(tex.includes(imagem));
});


test('figura composta acadêmica respeita as três colunas sem quebrar na segunda linha', () => {
  const tex = gerarTeX(doc([pranchaMockup('grade-3x1', 3)]), new Map(), pacoteDoPerfil('fapesp-regular'));
  assert.equal((tex.match(/\\begin\{minipage\}\[c\]\{0\.32\\linewidth\}/g) || []).length, 3);
  assert.equal((tex.match(/\\noindent /g) || []).length, 1);
  assert.equal((tex.match(/\\includegraphics/g) || []).length, 3);
});
