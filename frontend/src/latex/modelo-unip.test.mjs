/** Monografia no modelo da UNIP (`article` + folhas escritas à mão): pré-textuais e corpo. Texto 100% sintético. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseLatex } from './parser.mts';
import { analisarProjetoLatex } from './projeto.mts';
import { blocosDoProjeto } from './blocos.mts';
import { criarZip } from './fixtures/corpus.mjs';

const MONOGRAFIA = String.raw`\documentclass[12pt]{article}
\usepackage{graphicx}
\begin{document}
\thispagestyle{empty}
\begin{center}
  {\normalsize\textbf{UNIVERSIDADE PAULISTA}}
  \vspace{2cm}
  {\linespread{1.3}\selectfont
   \normalsize{\textbf{ANA EXEMPLO DA SILVA}}\\[1pc]
   \normalsize{\textbf{BRUNO MODELO LIMA}}\\[8pc]
  }
  {\normalsize\textbf{\uppercase{Sistema de teste para o importador}}}
  \vfill
  {\normalsize\textbf{CIDADE EXEMPLO}}\\
  {\normalsize\textbf{2030}}
\end{center}
\newpage
\thispagestyle{empty}
\begin{center}
  {\normalsize ANA EXEMPLO DA SILVA\\ BRUNO MODELO LIMA}
  \vspace{8pc}
  {\normalsize\textbf{SISTEMA DE TESTE PARA O IMPORTADOR}}
\end{center}
\hspace*{\fill}
\parbox{8cm}{
  \small
  Trabalho de Conclusão de Curso apresentado à Universidade Paulista - UNIP como requisito parcial para a obtenção do título de Bacharel em Sistemas Fictícios.

  Orientadora: Profa. Dra. Carla Fictícia\\
  Coorientador: Prof. Me. Davi Teste
}
\newpage
\thispagestyle{empty}
\includepdf[pages=-]{ficha.pdf}
\newpage
\thispagestyle{empty}
\section*{AGRADECIMENTOS}
Agradecemos aos \textit{testes} automatizados.

Segundo parágrafo.
\newpage
\thispagestyle{empty}
\vspace*{\fill}
\begin{flushright}
\begin{minipage}{0.5\textwidth}
${'``'}Todo teste é uma pergunta.''
\par\vspace{0.5em}
\hfill Autora Imaginária (2020)
\end{minipage}
\end{flushright}
\nocite{imaginaria2020}
\newpage
\thispagestyle{empty}
\section*{RESUMO}
\begin{resumosemindent}
Este trabalho verifica o \textit{importador}.
\end{resumosemindent}
\par\vspace{1em}
\noindent Palavras-chave: teste; importador.
\newpage
\thispagestyle{empty}
\section*{ABSTRACT}
\begin{resumosemindent}
This work checks the importer.
\end{resumosemindent}
\par\vspace{1em}
\noindent Keywords: test; importer.
\newpage
\thispagestyle{empty}
\begin{center}\textbf{LISTA DE ABREVIATURAS E SIGLAS}\end{center}
\begin{list}{}{\setlength{\leftmargin}{3cm}}
  \item[API] \textit{Application Programming Interface}
  \item[UDP] \textit{User Datagram Protocol}
\end{list}
\newpage
\tableofcontents
\newenvironment{alineas}{\begin{list}{}{\setlength{\leftmargin}{1cm}}}{\end{list}}
\newenvironment{citacao}{\begin{quote}}{\end{quote}}
\section{Introdução}
Texto do corpo.
\begin{alineas}
  \item[a)] primeiro item;
  \item[b)] segundo item.
\end{alineas}
\begin{lstlisting}[language={[Sharp]C}, caption={Arquivo Exemplo.cs: um teste}]
int x = 1;
\end{lstlisting}
\begin{center}\footnotesize Fonte: Elaborado pelos autores.\end{center}
\begin{figure}[H]
  \centering
  \caption{Uma figura de teste.}
  \label{fig:teste}
  \includegraphics[width=0.8\textwidth]{teste.png}
  \caption*{\footnotesize Fonte: Autoria própria.}
\end{figure}
\end{document}
`;

const lido = () => parseLatex(MONOGRAFIA);

test('UNIP: reconhece o modelo pela capa e lê a capa e a folha de rosto', () => {
  const { modelo } = lido();
  assert.equal(modelo?.perfil, 'tcc-unip');
  const d = modelo.dados;
  assert.deepEqual(d.autores, ['ANA EXEMPLO DA SILVA', 'BRUNO MODELO LIMA']);
  assert.equal(d.titulo, 'Sistema de teste para o importador'.toUpperCase());
  assert.equal(d.cidade, 'CIDADE EXEMPLO');
  assert.equal(d.ano, '2030');
  assert.match(d.natureza, /^Trabalho de Conclusão de Curso apresentado/u);
  assert.equal(d.curso, 'Sistemas Fictícios');
  assert.equal(d.orientador, 'Carla Fictícia');
  assert.equal(d.orientadorGenero, 'feminino');
  assert.equal(d.orientadorTitulacao, 'doutor');
  assert.equal(d.coorientador, 'Davi Teste');
  assert.equal(d.coorientadorTitulacao, 'mestre');
  assert.equal(d.temCoorientador, true);
});

test('UNIP: agradecimentos, epígrafe, resumo, abstract e siglas vão para o bloco', () => {
  const d = lido().modelo.dados;
  assert.equal(d.temAgradecimentos, true);
  assert.equal(d.agradecimentos, 'Agradecemos aos *testes* automatizados.\n\nSegundo parágrafo.');
  assert.equal(d.temEpigrafe, true);
  assert.equal(d.epigrafe, '“Todo teste é uma pergunta.”');
  assert.equal(d.autorEpigrafe, 'Autora Imaginária (2020)');
  assert.equal(d.resumo, 'Este trabalho verifica o *importador*.');
  assert.equal(d.palavrasChave, 'teste; importador');
  assert.equal(d.abstract, 'This work checks the importer.');
  assert.equal(d.keywords, 'test; importer');
  assert.equal(d.temSiglas, true);
  assert.equal(d.siglas, 'API — Application Programming Interface\nUDP — User Datagram Protocol');
});

test('UNIP: o corpo começa na Introdução, sem as folhas lidas nem definições de ambiente', () => {
  const { blocos, avisos } = lido();
  assert.equal(blocos[0].tipo, 'titulo');
  assert.equal(blocos[0].titulo, 'Introdução');
  assert.ok(!blocos.some((b) => b.tipo === 'paragrafo' && /newenvironment|Universidade|AGRADECIMENTOS/iu.test(b.texto)));
  assert.ok(avisos.some((a) => a.codigo === 'folha_em_pdf' && /ficha\.pdf/u.test(a.mensagem)));
});

test('UNIP: alíneas viram lista alfabética; código leva título e fonte; fonte da figura vira crédito', async () => {
  const zip = criarZip({ 'main.tex': MONOGRAFIA });
  const projeto = await analisarProjetoLatex(zip);
  let n = 0;
  const { blocks } = blocosDoProjeto(projeto, () => `b${n++}`);
  assert.equal(blocks[0].tipo, 'pretextuais-unip');
  const lista = blocks.find((b) => b.tipo === 'lista');
  assert.equal(lista.dados.marcada, 'nao');
  assert.equal(lista.dados.estiloNumeracao, 'alfabetica');
  assert.equal(lista.dados.itens, 'primeiro item;\nsegundo item.');
  const codigo = blocks.find((b) => b.tipo === 'codigo');
  assert.equal(codigo.dados.linguagem, 'C');
  assert.equal(codigo.dados.titulo, 'Arquivo Exemplo.cs: um teste');
  assert.equal(codigo.dados.credito, 'Elaborado pelos autores.');
  assert.ok(!blocks.some((b) => b.tipo === 'paragrafo' && /^Fonte:/u.test(b.dados.texto)));
  const figura = blocks.find((b) => b.tipo === 'figura');
  assert.equal(figura.dados.legenda, 'Uma figura de teste.');
  assert.equal(figura.dados.credito, 'Autoria própria.');
});

test('UNIP: documento sem capa da universidade não vira modelo UNIP', () => {
  const { modelo } = parseLatex('\\documentclass{article}\\begin{document}\\section{Oi}Texto.\\end{document}');
  assert.equal(modelo, null);
});

test('importação restrita aceita o modelo UNIP baseado em article', () => {
  assert.equal(parseLatex(MONOGRAFIA, '', true).modelo?.perfil, 'tcc-unip');
});
