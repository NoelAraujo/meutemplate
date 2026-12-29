import test from 'node:test';
import assert from 'node:assert/strict';
import { parseLatex } from './parser.mts';
import { analisarProjetoLatex, ErroImportacaoLatex } from './projeto.mts';
import { apontarImagens, blocosDoProjeto } from './blocos.mts';
import { criarZip } from './fixtures/corpus.mjs';

const doc = (corpo, preambulo = '\\documentclass{article}') =>
  `${preambulo}\n\\begin{document}\n${corpo}\n\\end{document}\n`;
const blocos = (corpo, preambulo) => parseLatex(doc(corpo, preambulo)).blocos;

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');

// ---------------------------------------------------------------------------
// Parser
// ---------------------------------------------------------------------------
test('títulos e parágrafos com ênfase, links e matemática inline', () => {
  const [titulo, paragrafo] = blocos('\\section{Intro}\\label{sec:intro}\nTexto \\emph{forte} e \\textbf{negrito} com $x^2$ e \\url{http://a.b}.');
  assert.deepEqual({ ...titulo, origem: 0 }, { tipo: 'titulo', nivel: 1, titulo: 'Intro', etiqueta: 'sec:intro', origem: 0 });
  assert.equal(paragrafo.texto, 'Texto *forte* e **negrito** com $x^2$ e http://a.b.');
});

test('com \\chapter, as seções descem um nível', () => {
  const lista = blocos('\\chapter{A}\n\\section{B}\n\\subsection{C}', '\\documentclass{book}');
  assert.deepEqual(lista.map((b) => b.nivel), [1, 2, 3]);
});

test('equação em display separa o parágrafo; ambientes mantêm etiqueta e numeração', () => {
  const lista = blocos('Antes $$a=b$$ depois.\n\n\\begin{equation}\n E=mc^2 \\label{eq:e}\n\\end{equation}\n\\begin{align*}a&=b\\\\c&=d\\end{align*}');
  assert.deepEqual(lista.map((b) => b.tipo), ['paragrafo', 'equacao', 'paragrafo', 'equacao', 'equacao']);
  assert.deepEqual([lista[3].latex, lista[3].numerada, lista[3].etiqueta], ['E=mc^2', true, 'eq:e']);
  assert.equal(lista[4].numerada, false);
  assert.match(lista[4].latex, /^\\begin\{aligned\}/);
});

test('listas aninhadas viram linhas indentadas', () => {
  const [lista] = blocos('\\begin{itemize}\\item A\\begin{enumerate}\\item A1\\item A2\\end{enumerate}\\item B\\end{itemize}');
  assert.equal(lista.itens, 'A\n\tA1\n\tA2\nB');
  assert.equal(lista.ordenada, false);
});

test('tabela com cabeçalho, legenda e etiqueta', () => {
  const [tabela] = blocos('\\begin{table}\\caption{Dados}\\label{tab:d}\\begin{tabular}{ll}\\toprule A & B \\\\ \\midrule 1 & $2$ \\\\ \\bottomrule\\end{tabular}\\end{table}');
  assert.deepEqual(tabela.linhas, [['A', 'B'], ['1', '$2$']]);
  assert.equal(tabela.cabecalho, true);
  assert.equal(tabela.legenda, 'Dados');
  assert.equal(tabela.etiqueta, 'tab:d');
});

test('figura com imagem; desenho não compilável preserva o LaTeX e avisa', () => {
  const { blocos: lista, avisos } = parseLatex(doc(
    '\\begin{figure}\\includegraphics[width=3cm]{img/a}\\caption{Legenda}\\label{fig:a}\\end{figure}\n'
    + '\\begin{figure}\\begin{pspicture}(0,0)(1,1)\\end{pspicture}\\end{figure}'));
  assert.deepEqual([lista[0].tipo, lista[0].imagem, lista[0].legenda, lista[0].etiqueta], ['figura', 'img/a', 'Legenda', 'fig:a']);
  assert.equal(lista[1].tipo, 'latex');
  assert.ok(avisos.some((a) => a.codigo === 'figura_sem_arquivo'));
});

test('\\includegraphics solto no texto vira figura em vez de sumir', () => {
  const lista = blocos('Veja:\n\n\\includegraphics{x.png}');
  assert.deepEqual(lista.map((b) => b.tipo), ['paragrafo', 'figura']);
  assert.equal(lista[1].imagem, 'x.png');
});

test('verbatim preserva % e a linguagem do lstlisting', () => {
  const lista = blocos('\\begin{lstlisting}[language=Python]\nprint("100%")  # ok\n\\end{lstlisting}\n\\begin{verbatim}\na % b\n\\end{verbatim}');
  assert.deepEqual([lista[0].codigo, lista[0].linguagem], ['print("100%")  # ok', 'Python']);
  assert.equal(lista[1].codigo, 'a % b');
});

test('citações são coletadas; comentários e nocite são ignorados', () => {
  const resultado = parseLatex(doc('Ver \\cite{a,b} e \\textcite{c}. % \\cite{fantasma}\n\\nocite{d}'));
  assert.deepEqual(resultado.citacoes, ['a', 'b', 'c']);
  assert.equal(resultado.blocos[0].texto, 'Ver \\cite{a,b} e \\citeonline{c}.');
});

test('macros do preâmbulo são expandidas e a origem aponta para o texto original', () => {
  const fonte = doc('Linha um.\n\n\\negrito{ola}', '\\documentclass{article}\n\\newcommand{\\negrito}[1]{\\textbf{#1}}');
  const { blocos: lista } = parseLatex(fonte);
  assert.equal(lista[1].texto, '**ola**');
  assert.equal(fonte.slice(lista[1].origem).startsWith('\\negrito{ola}'), true);
});

test('macros com argumento opcional, sem argumento e definidas com \\def', () => {
  const preambulo = [
    '\\documentclass{article}',
    '\\newcommand{\\marca}[2][padrao]{#1/#2}',
    '\\newcommand{\\sinal}{OK}',
    '\\def\\enfase#1{\\emph{#1}}',
    '\\DeclareMathOperator*{\\argmax}{arg\\,max}',
  ].join('\n');
  const [paragrafo] = parseLatex(doc('\\marca{A}; \\marca[opcao]{B}; \\sinal; \\enfase{C}; $\\argmax_x f(x)$.', preambulo)).blocos;
  assert.equal(paragrafo.texto, 'padrao/A; opcao/B; OK; *C*; $\\operatorname*{arg\\,max}_x f(x)$.');
});

test('macro com condicional TeX não é parcialmente expandida', () => {
  const preambulo = '\\documentclass{article}\n\\newcommand{\\estado}[1]{\\ifnum#1>0 OK\\else não\\fi}';
  const resultado = parseLatex(doc('Resultado: \\estado{1}.', preambulo));
  assert.match(resultado.blocos[0].texto, /\\estado\{1\}/u);
  assert.ok(resultado.avisos.some((aviso) => aviso.codigo === 'latex_literal_inline'));
  assert.doesNotMatch(resultado.blocos[0].texto, /\\ifnum/u);
});

test('\\cite redefinido por pacote do projeto continua citação, e não vira o código do pacote', () => {
  const pacote = [
    '\\DeclareRobustCommand\\cite{%', '  \\let\\@cite\\ABCI@cite%',
    '  \\@ifnextchar[{\\@tempswatrue\\@citex}{\\@tempswafalse\\@citex[]}}',
    '\\renewcommand{\\author}[2]{\\gdef\\@authorfirst{#1}\\gdef\\@authorlast{#2}}',
    '\\newcommand{\\nome@interno}{Projeto}', '\\newcommand{\\projeto}{\\nome@interno{} Alfa}',
    '\\newcommand{\\rodape}{\\outra@coisa}',
  ].join('\n');
  const preambulo = '\\documentclass{article}\n\\title{T}\n\\author{Ana}{Maria Silva}\n\\date{11}{Junho}{2026}';
  const resultado = parseLatex(doc('Ver \\cite{a}, do \\projeto.', preambulo), pacote);
  assert.equal(resultado.blocos[0].texto, 'Ver \\cite{a}, do Projeto Alfa.');
  assert.deepEqual(resultado.citacoes, ['a']);
  assert.deepEqual([resultado.meta.autores, resultado.meta.data], ['Ana Maria Silva', '11 Junho 2026']);
});

test('metadados usam macros do preâmbulo/.sty, mesmo gerados por macro, e a capa lê a editora', () => {
  const pacote = '\\newcommand{\\meutitulo}{Título Local}\n\\newcommand{\\meuautor}{Ana \\and Bia}\n\\newcommand{\\meudia}{2026}';
  const preambulo = '\\documentclass{article}\n\\newcommand{\\falacapa}{\\title{\\meutitulo}\\author{\\meuautor}}\\falacapa\n\\date{\\meudia}\n\\publisher{Editora Local}';
  const { meta } = parseLatex(doc('\\maketitle\n\\begin{titlepage}Capa\\end{titlepage}', preambulo), pacote);
  assert.deepEqual(
    { titulo: meta.titulo, autores: meta.autores, data: meta.data, capa: meta.capa, editora: meta.editora },
    { titulo: 'Título Local', autores: 'Ana, Bia', data: '2026', capa: true, editora: 'Editora Local' },
  );
});

test('metadados ignoram definição local não usada e leem a macro única do corpo', () => {
  const fonte = doc('\\newcommand{\\naouso}{\\title{Falso}}\n\\newcommand{\\meutitulo}{\\title{Do corpo}}\n\\meutitulo', '\\documentclass{article}\n\\title{Real}');
  assert.equal(parseLatex(fonte).meta.titulo, 'Real');
  const semPreambulo = doc('\\newcommand{\\meutitulo}{\\title{Do corpo}}\n\\meutitulo', '\\documentclass{article}');
  assert.equal(parseLatex(semPreambulo).meta.titulo, 'Do corpo');
});

test('macro definida no corpo do documento é expandida, e a definição não vira conteúdo', () => {
  const fonte = doc([
    '\\newcommand{\\perfil}[2]{%', '\\begin{figure}', '\\subfloat[Um]{\\includegraphics{#1_a.png}}',
    '\\subfloat[Dois]{\\includegraphics{#1_b.png}}', '\\caption{#2}', '\\label{fig:#1}', '\\end{figure}}',
    '', 'Texto.', '', '\\perfil{exp}{Legenda}',
  ].join('\n'));
  const { blocos: lista } = parseLatex(fonte);
  assert.deepEqual(lista.map((b) => b.tipo), ['paragrafo', 'prancha']);
  assert.deepEqual([lista[1].titulo, lista[1].etiqueta], ['Legenda', 'fig:exp']);
  assert.deepEqual(lista[1].subfiguras.map((f) => f.imagem), ['exp_a.png', 'exp_b.png']);
  assert.ok(fonte.slice(lista[1].origem).startsWith('\\perfil{exp}'), 'a origem aponta para a chamada');
});

test('macro redefinida no meio do corpo não é expandida com o valor errado', () => {
  const { blocos: lista } = parseLatex(doc('\\newcommand{\\fase}{um}A \\fase.\n\n\\renewcommand{\\fase}{dois}B \\fase.'));
  assert.doesNotMatch(lista.map((b) => b.texto).join(' '), /A dois|B um/u);
});

test('expansão de macros não altera código literal ou comandos verbatim inline', () => {
  const preambulo = [
    '\\documentclass{article}',
    '\\newcommand{\\raw}{\\verb|\\acao{literalmacro}|}',
    '\\newcommand{\\acao}[1]{EXPANDIDO:#1}',
  ].join('\n');
  const fonte = [
    '\\begin{verbatim}\\acao{verbatim}\\end{verbatim}',
    '\\begin{lstlisting}\\acao{listing}\\end{lstlisting}',
    '\\begin{minted}{tex}\\acao{minted}\\end{minted}',
    'Inline: \\verb|\\acao{verb}| e \\lstinline[language=TeX]!\\acao{lstinline}!, macro: \\raw.',
  ].join('\n\n');
  const { blocos: lista } = parseLatex(doc(fonte, preambulo));
  assert.equal(lista[0].codigo, '\\acao{verbatim}');
  assert.equal(lista[1].codigo, '\\acao{listing}');
  assert.equal(lista[2].codigo, '\\acao{minted}');
  assert.match(lista[3].texto, /`\\acao\{verb\}`/u);
  assert.match(lista[3].texto, /`\\acao\{lstinline\}`/u);
  assert.match(lista[3].texto, /`\\acao\{literalmacro\}`/u);
  assert.doesNotMatch(JSON.stringify(lista), /EXPANDIDO/u);
});

test('comando desconhecido e ambiente desconhecido não somem: ficam como LaTeX com aviso', () => {
  const { blocos: lista, avisos } = parseLatex(doc('Texto \\foo{bar} fim.\n\n\\begin{caixaestranha}Conteúdo\\end{caixaestranha}'));
  assert.match(lista[0].texto, /\\foo\{bar\}/);
  assert.equal(lista[1].tipo, 'latex');
  assert.deepEqual(avisos.map((a) => a.codigo), ['latex_literal_inline', 'ambiente_nao_convertido']);
});

test('fragmento sem \\begin{document} não quebra e mantém as origens', () => {
  const { blocos: lista } = parseLatex('\\section{Solto}\n\nTexto.');
  assert.deepEqual(lista.map((b) => b.origem), [0, 17]);
});

test('\\noindent não engole o grupo seguinte', () => {
  assert.equal(blocos('\\noindent {importante}')[0].texto, 'importante');
});

test('caracteres que o editor leria como marca continuam literais', () => {
  assert.equal(blocos('De R\\$ 5 a R\\$ 9, 2*3*4')[0].texto,
    'De R$\\text{\\textdollar}$ 5 a R$\\text{\\textdollar}$ 9, 2$\\ast$3$\\ast$4');   // fronteira-ok: o cifrão é o assunto do teste
  assert.equal(blocos('Custa R\\$ 5.')[0].texto, 'Custa R$ 5.');   // fronteira-ok
});

test('til vira espaço, acentos por comando viram letras e comentário não parte o parágrafo', () => {
  const lista = blocos("a~b e c~d, informa\\c{c}\\~{a}o\n% nota\nfim");
  assert.deepEqual(lista.map((b) => b.texto), ['a b e c d, informação fim']);
});

test('\\ref não repete o nome que o editor já escreve', () => {
  const lista = blocos('A Figura~\\ref{f} e (\\ref{e}).\n\\begin{figure}\\includegraphics{a}\\label{f}\\end{figure}\n\\begin{equation}x\\label{e}\\end{equation}');
  assert.equal(lista[0].texto, 'A \\ref{f} e \\eqref{e}.');
});

test('subfiguras em TikZ viram uma prancha, com um desenho e uma legenda para cada', () => {
  const lista = blocos('\\begin{figure}\\subfloat[Antes]{\\begin{tikzpicture}\\draw (0,0);\\end{tikzpicture}\\label{a}}\\hspace{1cm}\\subfloat[Depois]{\\begin{tikzpicture}\\draw (1,1);\\end{tikzpicture}\\label{b}}\\caption{Conjunto}\\label{c}\\end{figure}');
  assert.deepEqual(lista.map((b) => b.tipo), ['prancha']);
  assert.equal(lista[0].titulo, 'Conjunto');
  assert.equal(lista[0].etiqueta, 'c');
  assert.deepEqual(lista[0].subfiguras.map((f) => [f.legenda, f.etiqueta]), [['Antes', 'a'], ['Depois', 'b']]);
  assert.match(lista[0].subfiguras[1].tikzFonte, /\\draw \(1,1\)/);
});

test('figura em TikZ mantém legenda, etiqueta e fonte para compilação sanitizada', () => {
  const lista = blocos('\\begin{figure}\\begin{tikzpicture}\\draw (0,0);\\end{tikzpicture}\\caption{L}\\label{f}\\end{figure}');
  assert.deepEqual(lista.map((b) => b.tipo), ['figura']);
  assert.deepEqual([lista[0].imagem, lista[0].legenda, lista[0].etiqueta], ['', 'L', 'f']);
  assert.match(lista[0].tikzFonte, /\\draw/);
});

test('figura com várias subfiguras vira prancha composta com legendas individuais', () => {
  const tex = '\\begin{figure}'
    + '\\begin{minipage}{.48\\linewidth}\\textbf{A. Um}\\includegraphics{a.png}\\end{minipage}'
    + '\\begin{minipage}{.48\\linewidth}\\textbf{B. Dois}\\includegraphics{b.png}\\end{minipage}'
    + '\\caption{Legenda geral}\\label{fig:par}\\end{figure}';
  const lista = blocos(tex);
  assert.equal(lista.length, 1);
  assert.equal(lista[0].tipo, 'prancha');
  assert.equal(lista[0].titulo, 'Legenda geral');
  assert.equal(lista[0].etiqueta, 'fig:par');
  assert.deepEqual(lista[0].subfiguras.map((s) => [s.imagem, s.legenda]), [
    ['a.png', '**A. Um**'],
    ['b.png', '**B. Dois**'],
  ]);
});

test('largura das subfiguras: a do LaTeX é da página, a do bloco é da célula', async () => {
  const importar = async (corpo) => {
    const projeto = await analisarProjetoLatex(criarZip({ 'main.tex': doc(corpo), 'a.png': PNG, 'b.png': PNG, 'c.png': PNG }));
    return blocosDoProjeto(projeto, () => 'id').blocks.find((b) => b.tipo === 'prancha').dados;
  };
  const larguras = (dados) => dados.linhas.map((l) => l.figura.figuraLargura);
  const par = await importar('\\begin{figure}\\subfloat[A]{\\includegraphics[width=0.45\\textwidth]{a.png}}\\subfloat[B]{\\includegraphics[width=0.24\\textwidth]{b.png}}\\caption{C}\\end{figure}');
  assert.deepEqual([par.modelo, larguras(par)], ['duas', ['94', '50']]);
  // `\\linewidth` dentro da minipage é a largura da minipage.
  const caixas = await importar('\\begin{figure}\\begin{minipage}{.48\\linewidth}\\includegraphics[width=\\linewidth]{a.png}\\end{minipage}\\begin{minipage}{.48\\linewidth}\\includegraphics[width=.5\\linewidth]{b.png}\\end{minipage}\\caption{C}\\end{figure}');
  assert.deepEqual(larguras(caixas), ['', '50']);
  const empilhadas = await importar('\\begin{figure}\\subfloat[A]{\\includegraphics[width=0.8\\textwidth]{a.png}}\\subfloat[B]{\\includegraphics[width=8cm]{b.png}}\\caption{C}\\end{figure}');
  assert.deepEqual([empilhadas.modelo, larguras(empilhadas)], ['faixas', ['80', '50']]);
  const trio = await importar('\\begin{figure}' + ['a', 'b', 'c'].map((n) => `\\subfloat[${n}]{\\includegraphics[width=0.32\\textwidth]{${n}.png}}`).join('') + '\\caption{C}\\end{figure}');
  assert.deepEqual([trio.modelo, larguras(trio)], ['grade-3x1', ['', '', '']]);
});

test('desenho em TikZ sem largura declarada entra no tamanho natural', () => {
  const figura = (largura) => ({ id: 'f', tipo: 'figura', dados: { imagem: 'tikz/figura-1.tikz', figuraLargura: largura } });
  const apontar = (bloco, largura) => apontarImagens([bloco],
    new Map([['tikz/figura-1.tikz', 'imagens/x.png']]), new Map([['tikz/figura-1.tikz', { largura, altura: 10 }]]))[0].dados;
  // 945 px a 300 dpi são 8 cm, metade dos 16 cm do texto.
  assert.equal(apontar(figura(''), 945).figuraLargura, '50');
  assert.equal(apontar(figura(''), 2500).figuraLargura, '');
  assert.equal(apontar(figura('100'), 945).figuraLargura, '100', 'a largura do \\resizebox prevalece');
  const prancha = { id: 'p', tipo: 'prancha', dados: { modelo: 'duas', linhas: ['a', 'b'].map((id) => ({ id, figura: { imagem: 'tikz/figura-1.tikz', figuraLargura: '' } })) } };
  assert.equal(apontar(prancha, 454).linhas[0].figura.figuraLargura, '50');
});

test('macro com \\ifstrequal expande o ramo correspondente', () => {
  const tex = '\\documentclass{article}\n'
    + '\\newcommand{\\nomefaixa}[1]{\\ifstrequal{#1}{ok}{OK}{\\ifstrequal{#1}{atencao}{atenção}{#1}}}\n'
    + '\\begin{document}\\nomefaixa{simples}, \\nomefaixa{ok}, \\nomefaixa{atencao}\\end{document}';
  const res = parseLatex(tex);
  assert.equal(res.blocos[0].texto, 'simples, OK, atenção');
});

test('citação em bloco traz a autoria e nota de margem vira nota', () => {
  const lista = blocos('\\begin{quote}Frase.\\\\ --- Ana\\end{quote}\nTexto\\marginpar{lado} segue.');
  assert.deepEqual([lista[0].texto, lista[0].autor], ['Frase.', 'Ana']);
  assert.deepEqual(lista.slice(1).map((b) => b.texto), ['Texto segue.', 'lado']);
});

test('rótulo de item, título curto e legenda curta não somem', () => {
  const { blocos: lista, descartes } = parseLatex(doc(
    '\\section[Curto]{Longo}\n\\begin{itemize}\\item[a)] Um\\end{itemize}\n\\begin{figure}\\includegraphics{x}\\caption[Breve]{Inteira}\\end{figure}'));
  assert.deepEqual([lista[0].titulo, lista[1].itens, lista[2].legenda], ['Longo', 'a) Um', 'Inteira']);
  assert.deepEqual(descartes.map((d) => d.trecho), ['Título curto: Curto', 'Legenda curta: Breve']);
});

test('abstract, minipage e multicols viram texto editável', () => {
  const { blocos: lista, avisos } = parseLatex(doc(
    '\\begin{abstract}Resumo.\\end{abstract}\n\\begin{minipage}[t]{0.5\\textwidth}Caixa.\\end{minipage}\n\\begin{multicols}{2}Colunas.\\end{multicols}'));
  assert.deepEqual(lista.map((b) => [b.tipo, b.texto]), [['paragrafo', 'Resumo.'], ['paragrafo', 'Caixa.'], ['paragrafo', 'Colunas.']]);
  assert.deepEqual(avisos.map((a) => a.codigo), ['resumo_como_texto']);
});

test('\\nocite{*} chega ao projeto; em comentário não conta', async () => {
  const importar = (corpo) => analisarProjetoLatex(criarZip({ 'main.tex': doc(corpo) }));
  assert.equal((await importar('a \\nocite{*}')).nociteTodos, true);
  assert.equal((await importar('a % \\nocite{*}')).nociteTodos, false);
});

// ---------------------------------------------------------------------------
// Projeto ZIP
// ---------------------------------------------------------------------------
test('importa ZIP com include, imagem, bibliografia e origem arquivo:linha', async () => {
  const zip = criarZip({
    'main.tex': doc('\\input{cap/um}\nVeja \\cite{k}.\n\\begin{figure}\\includegraphics{fig}\\caption{F}\\end{figure}\n\\input{falta}'),
    'cap/um.tex': '\\section{Um}\nTexto do capítulo.',
    'fig.png': PNG,
    'refs.bib': '@book{k, author={Ana Silva}, title={Livro}, year={2020}, publisher={Ed}}',
    'sobra.txt': 'x',
  }, { comprimir: true });
  const projeto = await analisarProjetoLatex(zip);
  assert.equal(projeto.arquivoPrincipal, 'main.tex');
  assert.deepEqual(projeto.includes, ['cap/um.tex']);
  assert.deepEqual(Object.keys(projeto.assets), ['fig.png']);
  assert.equal(projeto.blocos.find((b) => b.tipo === 'figura').imagem, 'fig.png');
  assert.deepEqual(projeto.arquivosIgnorados, ['sobra.txt']);
  assert.equal(projeto.blocos[0].fonte.arquivo, 'cap/um.tex');
  assert.equal(projeto.blocos[1].fonte.linha, 2);
  assert.ok(projeto.avisos.some((a) => a.codigo === 'include_ausente'));

  let n = 0;
  const convertido = blocosDoProjeto(projeto, () => `id${n++}`);
  assert.deepEqual(convertido.blocks.map((b) => b.tipo).slice(0, 4), ['capitulo', 'paragrafo', 'figura', 'referencia']);
  assert.equal(convertido.blocks.at(-1).tipo, 'referencia');
  assert.equal(convertido.avisos.some((a) => a.codigo === 'citacao_sem_referencia'), false);
});

test('vários documentos completos exigem escolha, a menos que haja um main.tex', async () => {
  const completo = doc('x');
  const ambiguo = criarZip({ 'a.tex': completo, 'b.tex': completo });
  assert.deepEqual((await analisarProjetoLatex(ambiguo)).candidatos, ['a.tex', 'b.tex']);
  assert.equal((await analisarProjetoLatex(ambiguo, 'b.tex')).arquivoPrincipal, 'b.tex');
  assert.equal((await analisarProjetoLatex(criarZip({ 'a.tex': completo, 'main.tex': completo }))).arquivoPrincipal, 'main.tex');
});

test('ciclos de include falham com mensagem clara', async () => {
  const zip = criarZip({ 'main.tex': doc('\\input{a}'), 'a.tex': '\\input{main}' });
  await assert.rejects(analisarProjetoLatex(zip), /Ciclo de includes/);
});

test('ZIP com path traversal ou inválido é rejeitado', async () => {
  await assert.rejects(analisarProjetoLatex(criarZip({ '../fora.tex': 'x' })), ErroImportacaoLatex);
  await assert.rejects(analisarProjetoLatex(new Uint8Array([1, 2, 3, 4])), /não é um ZIP válido/);
});

test('ZIP com razão de compressão absurda é rejeitado antes de descompactar', async () => {
  const bomba = criarZip({ 'main.tex': 'a'.repeat(2_000_000) }, { comprimir: true });
  await assert.rejects(analisarProjetoLatex(bomba), /razão de compressão/);
});

test('ZIP sem documento principal explica o problema', async () => {
  await assert.rejects(analisarProjetoLatex(criarZip({ 'x.tex': 'so texto' })), /documentclass/);
});

test('titlepage resiliente: extrai bloco capa estruturado sem virar bloco de código', () => {
  const tex = [
    '\\begin{document}',
    '\\begin{titlepage}',
    '\\begin{tikzpicture}[remember picture,overlay]\\fill[blue] (0,0) rectangle (1,1);\\end{tikzpicture}',
    '\\color{blue}{\\bfseries\\large WHITE PAPER\\par}',
    '\\vspace{8mm}',
    '{\\bfseries\\fontsize{32}{38}\\selectfont Título Principal\\\\ da Obra\\par}',
    '{\\Large Subtítulo descritivo\\par}',
    '\\vfill',
    '{\\large Monografia técnica ilustrada\\par}',
    '{16 de dezembro de 2026\\par}',
    '\\end{titlepage}',
    '\\end{document}',
  ].join('\n');
  const res = parseLatex(tex);
  assert.equal(res.blocos.length, 1);
  assert.deepEqual({ ...res.blocos[0], origem: 0 }, {
    tipo: 'capa',
    etiqueta: 'WHITE PAPER',
    titulo: 'Título Principal da Obra',
    subtitulo: 'Subtítulo descritivo',
    descricao: 'Monografia técnica ilustrada',
    data: '16 de dezembro de 2026',
    origem: 0,
  });
  assert.ok(res.avisos.some((a) => a.codigo === 'capa_decoracao_ignorada'));
});

test('comandos de preâmbulo da supertabular do exportador não viram texto', () => {
  const lista = blocos('\\par\\refstepcounter{table}\n\\tablefirsthead{\\hline A & B \\\\ \\hline}\n\\tablehead{\\hline A & B \\\\ \\hline}\n\\tabletail{\\hline}\n\\tablelasttail{\\hline}\nTexto depois.');
  const texto = lista.map((b) => b.texto ?? '').join(' ');
  assert.ok(!/refstepcounter|tablefirsthead|tablehead|tabletail|tablelasttail/.test(texto), texto);
  assert.match(texto, /Texto depois\./);
});
