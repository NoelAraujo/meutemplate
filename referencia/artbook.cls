% ============================================================
% artbook.cls --- art-book layout: narrow note column + wide
% reading column, numbered headings, folio rule, styled footnotes.
%
% O estilo visual desta classe deriva diretamente do livro:
%   HILLNER, Matthias. Basics Typography 01: Virtual Typography.
%   Lausanne: AVA Publishing, 2009.
%
% Usage (see main.tex for a full example):
%
%   \documentclass{artbook}
%   \begin{document}
%   \chapterhead{1.1}{Section title}      % opening page, uses the `opener` style
%   \gridstart
%     \bio{Name}{Side note text.}      % coluna estreita, à DIREITA (pode ficar vazia)
%   \gridmid
%     Main text, with \keyterm{highlighted terms}.   % coluna larga, à ESQUERDA
%   \gridend
%   \subheading{1.2}{Next section}
%   ...
%
% Componentes de apoio ao leitor (ver a seção "Componentes" mais abaixo):
% valem nas duas colunas e aceitam qualquer conteúdo.
%
%   \begin{sideblock}[Observação] ... \end{sideblock}   % qualquer coisa
%   \sidecomment[Nota]{texto}                          % comentário de 1 linha
%   \begin{sidefigure} ... \sidecaption{legenda} \end{sidefigure}
%   \sideequation{\Delta z\,\Delta p \ge \hbar/2}
%
% Antes do \gridmid eles vão para a coluna estreita da direita (junto do \bio);
% depois, ficam ancorados no ponto do texto em que foram escritos.
%
% Compiles with pdfLaTeX, XeLaTeX or LuaLaTeX. With XeLaTeX/LuaLaTeX
% the font is loaded from the fonts/ folder next to the document
% ============================================================
\NeedsTeXFormat{LaTeX2e}
\ProvidesClass{artbook}[2026/09/27 Art-book layout]

% citnum: referências NUMÉRICAS (abntex2-num) no lugar do autor-data. O editor só
% gera esta opção quando o autor a escolhe num template autoral.
\newif\ifartbook@citnum
\DeclareOption{citnum}{\artbook@citnumtrue}
\DeclareOption*{\PassOptionsToClass{\CurrentOption}{extarticle}}
\ProcessOptions\relax
\LoadClass[10pt]{extarticle}

% ------------------------------------------------------------
% Page geometry: art-book format.
% ------------------------------------------------------------
% --- papel e margens (o geometry lê estes valores na hora de carregar, por
% isso são macros com o literal: o resultado é o mesmo texto de antes) --------
\def\bookpaperwidth{176mm}
\def\bookpaperheight{240mm}
\def\booktop{17.5mm}
\def\bookbottom{17.5mm}
\def\bookmargin{17.5mm}
\def\bookheadheight{20pt}
\def\bookheadsep{4mm}
\def\bookfootskip{14mm}

\RequirePackage[paperwidth=\bookpaperwidth,paperheight=\bookpaperheight,%
                top=\booktop,bottom=\bookbottom,left=\bookmargin,right=\bookmargin,%
                headheight=\bookheadheight,headsep=\bookheadsep,footskip=\bookfootskip]{geometry}

% Font: TeX Gyre Heros, a free Helvetica clone (the reference uses
% Helvetica Neue). XeLaTeX/LuaLaTeX load the .otf files in fonts/;
% pdfLaTeX falls back to the same design bundled with TeX Live.
\RequirePackage{iftex}
\ifPDFTeX
  \RequirePackage[T1]{fontenc}
  \RequirePackage{tgheros}
  \renewcommand{\familydefault}{\sfdefault}
\else
  \RequirePackage{fontspec}
  \setmainfont{texgyreheros}[
    Path           = fonts/,
    Extension      = .otf,
    UprightFont    = *-regular,
    BoldFont       = *-bold,
    ItalicFont     = *-italic,
    BoldItalicFont = *-bolditalic
  ]
\fi

\RequirePackage{xcolor}
\definecolor{mustard}{HTML}{C68A1E}
\definecolor{ink}{HTML}{2B2B2B}
\definecolor{rulegray}{HTML}{9A9A9A}
\definecolor{notegray}{HTML}{5A5A5A}
\RequirePackage{atividade-lacunas}


% ============================================================
% PARÂMETROS VISUAIS
% Todo número e toda cor do arquivo saem daqui. Nada abaixo repete valor
% solto, para o desenho do livro poder ser ajustado só neste bloco.
% ============================================================
% --- espessura de fio ------------------------------------------------------
\newlength{\rulehair}\setlength{\rulehair}{0.3pt}     % fios (fólio, seções, componentes, código)
% --- fólio -----------------------------------------------------------------
\newlength{\foliorulesep}\setlength{\foliorulesep}{2pt}   % fio -> número
% --- legendas de figura/tabela ---------------------------------------------
\newlength{\captionlegendindent}\setlength{\captionlegendindent}{0.5cm}  % recuo da legenda
\newlength{\captionlabelsep}\setlength{\captionlabelsep}{2pt}           % rótulo -> legenda
% --- notas de rodapé -------------------------------------------------------
\newlength{\footnotegap}\setlength{\footnotegap}{20pt plus 5pt}  % texto -> nota (era \skip\footins)
\def\footnoterulewidth{.35\textwidth}
% --- coluna estreita (notas laterais) --------------------------------------
\newlength{\sideblockskip}\setlength{\sideblockskip}{10pt}        % vão entre componentes
\newlength{\sideblocktitlegap}\setlength{\sideblocktitlegap}{2pt} % título -> conteúdo
\def\sideblocspread{0.92}          % entrelinha da coluna estreita
\newcommand{\sideblocleading}{\linespread{\sideblocspread}\selectfont}
% --- cabeçalhos ------------------------------------------------------------
\newlength{\chapterheadbelow}\setlength{\chapterheadbelow}{10pt}   % título de capítulo -> texto
\newlength{\subheadingabove}\setlength{\subheadingabove}{6pt}      % texto -> cabeçalho de seção
\newlength{\subheadingrulegap}\setlength{\subheadingrulegap}{1pt}  % título -> régua
\newlength{\subheadingbelow}\setlength{\subheadingbelow}{5pt}      % régua -> texto
% --- grade de duas colunas -------------------------------------------------
% A coluna LARGA de leitura é a PRIMEIRA (à esquerda) e a ESTREITA de notas a
% SEGUNDA (à direita): é o desenho da página par, que o editor chama de modo
% página simples. `\gridratio` é a fração da coluna de NOTAS; `\gridratiotexto`
% a da leitura. Somam 1 (o paracol recebe a da PRIMEIRA coluna).
\def\gridratio{0.3}
\def\gridratiotexto{0.7}
\def\gridsep{0.05\textwidth}
% --- corpo do texto --------------------------------------------------------
\newlength{\bodyparskip}\setlength{\bodyparskip}{5pt}
\def\bodylinespread{1.02}
\def\bodyemergencystretch{2.5em}
% --- prancha de código (degradê) -------------------------------------------
\def\pranchableed{3mm}            % transbordo do fundo além do papel
\def\pranchacodradius{0.62\paperheight}
\def\pranchafigratio{0.46\textwidth}   % largura da coluna dos desenhos
\def\pranchacoderatio{0.50\textwidth}  % largura da coluna do código
\newlength{\pranchafigsep}\setlength{\pranchafigsep}{10pt}   % título -> desenhos
\newlength{\pranchacodecaptionsep}\setlength{\pranchacodecaptionsep}{8pt} % código -> crédito
\newlength{\pranchalinhasep}\setlength{\pranchalinhasep}{18pt} % entre linhas da prancha
% --- listagens de código ---------------------------------------------------
\def\codenumbersep{8pt}
\def\codeboxleft{12pt}           % borda do cartão -> código (os números ficam nessa faixa)
\def\pranchacodenumbersep{6pt}
\def\pranchacodexleftmargin{13pt}

\RequirePackage{tikz}
\usetikzlibrary{decorations.pathmorphing} % borda rugosa (zigzag) das figuras
\RequirePackage{fancyhdr}
\RequirePackage{paracol}
\RequirePackage{needspace}
\RequirePackage{ragged2e}
\RequirePackage{microtype}
\RequirePackage{graphicx}
\RequirePackage{amsmath}
\RequirePackage{amssymb}
\RequirePackage[normalem]{ulem}
\RequirePackage{atividade-folha}

\AtBeginDocument{\color{ink}}

% ------------------------------------------------------------
% Fólio: TODA página leva o PRÓPRIO número, alinhado à direita, com a régua
% sangrando até a borda esquerda do papel e terminando no fim da mancha. É o
% desenho da página par aplicado a todas — o mesmo que o editor web faz no modo
% página simples, que é o modo que o PDF segue.
%
% A página pode ficar SEM fólio (prancha escura, `\thispagestyle{empty}`): aí não
% sai régua nem número. Quem controla isso é o `\artbook@foliopresente`, e a
% presença por página vai para o .aux para avisar quando mover uma prancha muda
% a posição dos fólios: recompilar, como já é necessário para referências e
% citações.
% ------------------------------------------------------------
\newif\ifartbook@foliopresente
\newif\ifartbook@foliomudou
% Interface escrita no .aux (sem @ para poder ser relida normalmente).
\newcommand{\artbookpagefolio}[2]{%
  \expandafter\gdef\csname artbook@folio@#1\endcsname{#2}}
\newcommand{\artbook@prepararpagina}{%
  % paracol pode restaurar um número guardado antes da inserção da prancha.
  % Sincronizar ANTES de compor o cabeçalho e executar os writes da página.
  % O livro usa numeração arábica contínua, incluindo todas as pranchas.
  \global\c@page=\numexpr\ReadonlyShipoutCounter+1\relax
  \global\artbook@foliopresentefalse}
\AddToHook{shipout/before}[artbook/folio]{%
  \begingroup
    \edef\artbook@paginafisica{\number\numexpr\ReadonlyShipoutCounter+1\relax}%
    \edef\artbook@temfolio{\ifartbook@foliopresente1\else0\fi}%
    \if@filesw
      \ifcsname artbook@folio@\artbook@paginafisica\endcsname
        \ifnum\csname artbook@folio@\artbook@paginafisica\endcsname=\artbook@temfolio\relax
        \else\global\artbook@foliomudoutrue\fi
      \else\global\artbook@foliomudoutrue\fi
      \immediate\write\@auxout{%
        \string\artbookpagefolio{\artbook@paginafisica}{\artbook@temfolio}}%
    \fi
  \endgroup}
\AddToHook{enddocument/afterlastpage}[artbook/folio]{%
  \ifartbook@foliomudou
    \ClassWarningNoLine{artbook}{Posicao dos folios alterada. Recompile o documento}%
  \fi}
% Número do fólio. O nome ficou do tempo do fólio de abertura ("1--2" na par,
% nada na ímpar); agora toda página mostra o próprio número.
\newcommand{\spreadfolio}{\thepage}
\pagestyle{fancy}
\fancyhf{}
\renewcommand{\headrulewidth}{0pt}
\renewcommand{\footrulewidth}{0pt}
\renewcommand{\headrule}{}% a régua é desenhada aqui dentro, acima do número
% A régua do fólio sangra até a BORDA ESQUERDA do papel (x=0) e vai até o fim da
% mancha, com o número alinhado à direita: a geometria da página par em todas.
% \foliobleed é a margem horizontal, derivada da geometria.
\newlength{\foliobleed}\setlength{\foliobleed}{\dimexpr(\paperwidth-\textwidth)/2\relax}
\fancyheadoffset{\foliobleed}
\fancyhead[L]{%
  \global\artbook@foliopresentetrue
  \parbox[b]{\headwidth}{%
    {\color{rulegray}\rule{\dimexpr\linewidth-\foliobleed\relax}{\rulehair}}\par
    \vspace{\foliorulesep}%
    \hspace*{\foliobleed}\makebox[\dimexpr\linewidth-2\foliobleed\relax][r]{\footnotesize\color{notegray}\strut\spreadfolio}\par}}

% ------------------------------------------------------------
% Rodapé das páginas de abertura: VAZIO, e assim deve ficar. Ele já existiu (badge
% + título + seções vizinhas) e foi removido em definitivo a pedido --- com a nota
% de rodapé estilizada ficou redundante. Não recriar. O estilo `opener` abaixo só
% serve para trocar o rodapé por nada.
% ------------------------------------------------------------
% Badge numerado: o círculo mostarda. Usado pelas NOTAS DE RODAPÉ (ver abaixo).
% Estes dois comprimentos são os únicos números a mexer.
\newlength{\footerbadgesize}\setlength{\footerbadgesize}{8pt}
\newlength{\footerbadgegap}\setlength{\footerbadgegap}{3pt}
\newcommand{\footerbadge}[1]{%
  \tikz[baseline=-0.6ex]{\node[circle,fill=mustard,text=white,font=\bfseries\tiny,%
    inner sep=0pt,minimum size=\footerbadgesize]{#1};}%
}

\fancypagestyle{opener}{%
  \fancyfoot[L]{}%
}

% ------------------------------------------------------------
% Legendas de figura e tabela. A linha 1 é o rótulo: nome em negrito-itálico e
% sublinhado, travessão e autoria ("Figura 1 -- Autoria Própria"), começando na
% margem normal da coluna. A linha 2 é o texto da legenda, justificado como o
% corpo e recuado \captionlegendindent (0,5cm) em relação ao rótulo.
% O objeto (desenho/tabela) continua centralizado na coluna.
% ------------------------------------------------------------

% ------------------------------------------------------------
% Notas de rodapé. É \footnote comum --- nada de comando novo no texto:
%
%   Este resultado exige uma hipótese adicional\footnote{A explicação dela.}
%
% O marcador no texto e o número da nota usam a cor de destaque, e no pé da página
% o número veste o badge mostarda. O texto fica com indentação pendente (badge +
% vão) para as linhas seguintes alinharem com o texto depois do badge.
% ------------------------------------------------------------
\renewcommand{\footnoterule}{%
  \kern-3\p@\artbook@footnoterule\kern 2.6\p@}%
% paracol põe nota no fim da COLUNA por padrão (e reinicia a numeração a cada
% coluna). 'p' = no pé da PÁGINA, com numeração contínua, que é o esperado.
\footnoteplacement{p}
% Vão entre a última linha do texto e a nota no pé: o padrão (~9pt) deixa a nota
% colada na legenda quando a página enche. A nota continua no pé do bloco de texto
% --- o que cresce é o espaço acima dela, e o texto sobe.
\setlength{\skip\footins}{\footnotegap}
% A régua da nota precisa ser trocada em DOIS lugares: o paracol redefine
% \footnoterule por dentro de \pcol@footnoterule, então mudar só \footnoterule não
% surte efeito (as notas nascem dentro do paracol). \artbook@footnoterule é a régua
% em si, usada pelos dois.
\def\artbook@footnoterule{{\color{mustard}\hrule\@width \footnoterulewidth}}%
\def\pcol@footnoterule{\kern-3\p@\artbook@footnoterule\kern 2.6\p@}%
\renewcommand{\@makefnmark}{%
  \hbox{\@textsuperscript{\normalfont\bfseries\color{mustard}\@thefnmark}}}
\long\def\@makefntext#1{%
  \parindent\z@
  \noindent
  \setbox\@tempboxa\hbox{\footerbadge{\@thefnmark}\hspace{\footerbadgegap}}%
  \hangindent\wd\@tempboxa
  \hangafter\@ne
  \box\@tempboxa#1\par
}

% ------------------------------------------------------------
% Text helpers
% ------------------------------------------------------------
% Highlighted term inside the main text: bold + underline.
\newcommand{\keyterm}[1]{\textbf{\uline{#1}}}

% Entrelinha da COLUNA ESTREITA (notas laterais, e os títulos delas: o \par
% do título fica DENTRO do grupo, senão vale a entrelinha do texto normal). O
% \footnotesize desta classe (extarticle 10pt) ja da 8pt, e o \linespread de
% 0,92 leva a entrelinha a 8,83pt -- e o unico numero a mexer ---
% vale para \bio, sideblock, pullquote e para a legenda de margem.

% Side note for the RIGHT column: bold title, small text (sem régua: removida
% a pedido do usuário, 2026-09-27 -- não recolocar).
\newcommand{\bio}[2]{%
  \par\needspace{3\baselineskip}%
  {\footnotesize\sideblocleading\bfseries\noindent #1\par}\vspace{2pt}
  \noindent{\justifying\footnotesize\sideblocleading\color{notegray}#2\par}\vspace{10pt}%
}

% Citação destacada para a coluna direita, seguida de \quoteauthor{Nome}.
% O \needspace mantém citação e assinatura juntas (4 linhas de folga): sem ele a
% assinatura pode ficar sozinha na página seguinte.
\newenvironment{pullquote}
  {\par\needspace{4\baselineskip}\vspace{4pt}\begin{justify}\itshape\footnotesize\sideblocleading\color{ink}}
  {\end{justify}\par\vspace{4pt}}
\newcommand{\quoteauthor}[1]{\par\noindent\textit{\footnotesize\underline{#1}}\par}

% ------------------------------------------------------------
% Componentes de apoio ao leitor.
%
% Até aqui a coluna estreita só aceitava \bio e pullquote --- quem quisesse
% pôr uma imagem, um comentário ou uma equação para esclarecer um ponto não
% tinha onde. Estes comandos abrem o conteúdo: o que estiver entre
% \begin{sideblock} e \end{sideblock} é aceito, seja texto, desenho, tabela
% ou fórmula. Servem nas DUAS colunas, e é isso que dá a flexibilidade:
%
%   \begin{sideblock}[Título]   ... qualquer coisa ...   \end{sideblock}
%   \sidecomment[Título]{texto}             % atalho de uma linha
%   \begin{sidefigure} ... \sidecaption[Rótulo]{legenda} \end{sidefigure}
%   \sideequation{...}                      % encolhe se não couber
%
% Duas decisões que valem saber:
%
% * Nada aqui é flutuante. Um \figure/\table dentro do paracol não teria
%   para onde flutuar (a coluna é uma caixa) e o LaTeX o empurraria para o
%   fim da coluna ou o perderia. Sem float, o aparte fica exatamente onde
%   foi escrito --- que é justamente o que permite ancorá-lo no ponto que
%   ele esclarece.
% * O corpo é JUSTIFICADO, como o texto principal e as legendas (pedido do
%   usuário, 2026-09-27; antes era ragged-right). A coluna tem ~41mm: numa
%   linha com poucas palavras longas o justificado pode abrir espaços largos
%   -- se aparecer, reescrever a frase ou pôr \- no ponto de hifenização.
% ------------------------------------------------------------
\newlength{\artbook@measure}

% Os apartes NÃO têm régua de topo (removida a pedido do usuário, 2026-09-27,
% junto com a pontilhada do \bio -- não recolocar). O título em negrito é que
% marca o início de cada um.

% Caixa genérica. O título é opcional: \begin{sideblock}[Observação]
% O \needspace evita título órfão no pé da coluna --- funciona dentro do paracol
% (verificado: \needspace{\textheight} empurra o conteúdo para a página seguinte).
\newenvironment{sideblock}[1][]{%
  \par\addvspace{\sideblockskip}%
  \needspace{3\baselineskip}%
  \def\artbook@sideblocktitle{#1}%
  \ifx\artbook@sideblocktitle\@empty\else
    {\footnotesize\sideblocleading\bfseries\noindent #1\par}\vspace{2pt}%
  \fi
  \begingroup
    \footnotesize\sideblocleading\color{notegray}\justifying
    \setlength{\parindent}{0pt}\setlength{\parskip}{3pt}%
  }{%
  \par\endgroup
  \addvspace{\sideblockskip}%
}

% Comentário curto: \sidecomment[Nota]{O texto.} (título opcional).
%
% ATENÇÃO: o texto é argumento de macro, então vai SEMPRE entre chaves. Escrito
% solto depois do comando ("\sidecomment[Nota] O texto"), o LaTeX pega só o
% primeiro token como argumento e o resto vaza para fora do bloco --- o sintoma
% é um erro de "Missing $" sem relação aparente com o que se escreveu. Para
% texto longo ou com \par, use o ambiente \begin{sideblock}. A definição é
% \long para aceitar parágrafos mesmo assim.
\long\def\sidecomment{\@ifnextchar[{\artbook@sidecomment}{\artbook@sidecomment[]}}
\long\def\artbook@sidecomment[#1]#2{\begin{sideblock}[#1]#2\end{sideblock}}

% Legenda de um componente. Segue a convenção do documento: rótulo em
% negrito-itálico-sublinhado, travessão, crédito, e o texto justificado e
% recuado \captionlegendindent em relação ao rótulo. O crédito é ajustável
% no preâmbulo: \renewcommand{\sidecaptioncredit}{...}
\newcommand{\sidecaptioncredit}{Autoria Própria}
\newcommand{\sidecaption}[2][]{%
  \par\vspace{3pt}%
  {\justifying\footnotesize\sideblocleading\color{notegray}%
   \setlength{\parindent}{0pt}\setlength{\parskip}{0pt}%
   \def\artbook@sidecaptionlabel{#1}%
   \ifx\artbook@sidecaptionlabel\@empty\else
     \noindent\textbf{\textit{\uline{#1}}} -- \sidecaptioncredit\par\vspace{2pt}%
   \fi
   \leftskip=\captionlegendindent\relax
   #2\par}%
}

% Figura: o desenho/imagem vai centralizado, a legenda é escrita dentro com
% \sidecaption. Aceita qualquer coisa que o graphicx ou o tikz produzam.
\newenvironment{sidefigure}{%
  \par\addvspace{\sideblockskip}%
  \needspace{4\baselineskip}%
  \begingroup\centering
  }{%
  \par\endgroup
  \addvspace{\sideblockskip}%
}

% Equação: centralizada na largura disponível e reduzida se não couber
% (uma fórmula larga é o defeito mais provável numa coluna de 41mm).
\newcommand{\sideequation}[1]{%
  \par\addvspace{4pt}%
  \settowidth{\artbook@measure}{$\displaystyle #1$}%
  \noindent
  \ifdim\artbook@measure>\linewidth
    \resizebox{\linewidth}{!}{$\displaystyle #1$}%
  \else
    \makebox[\linewidth][c]{$\displaystyle #1$}%
  \fi
  \par\addvspace{4pt}%
}

% ------------------------------------------------------------
% Código. Os dois ambientes usam o mesmo cartão (a "Variação 3" do
% teste-codigo-estilos.tex, escolhida pelo usuário em 2026-09-27): degradê
% claro e quente no tom do papel, cantos arredondados, filete cinza de 0,3pt.
%
% Trecho no meio do texto (a linguagem é opcional; sem ela não há realce):
%
%   \begin{codigo}[Julia]
%     ... código ...
%   \end{codigo}
%
% Página de código: começa em página nova, leva o mesmo cabeçalho dos
% subsections (número + título + régua), a legenda "Programa N" e termina com
% quebra de página, para o texto seguinte não subir para o meio do código.
%
%   \begin{codepage}{1.11}{Como a curva foi calculada}{Python}
%     ... código ...
%   \end{codepage}
%
% O 3º argumento é a linguagem do listings (Python, C, C++, Java, Matlab, R,
% Fortran, sh, Julia -- esta definida abaixo); com {} não há realce.
%
% Armadilhas já resolvidas aqui, para não serem redescobertas:
%
% * Os ambientes são criados com \newtcblisting, então o corpo é capturado
%   como verbatim -- não se pode pôr um \begin{lstlisting} dentro deles, e o
%   \end{codigo} tem de estar sozinho na linha, sem espaços antes.
% * As cores do degradê têm de ser NOMEADAS (\definecolor): o parser do
%   tcolorbox não aceita {HTML}{......} dentro de `top color='.
% * O cartão é `breakable': um programa maior que o resto da coluna continua
%   na página seguinte em vez de estourar o pé da página.
% * O listings não entende UTF-8 sozinho e o documento é em português: daí a
%   lista \literate. Acento que não esteja nela faz o pdfLaTeX reclamar de
%   "Invalid UTF-8 byte sequence".
% * O padrão do listings troca aspas retas por curvas (' vira ’), o que
%   corrompe qualquer string em Python. O pacote upquote e a opção
%   upquote=true devolvem a aspa reta. Sem isso a listagem mente.
%
% O fundo é quase branco de propósito: as palavras-chave são mostarda, e um
% fundo mostarda tiraria o contraste delas.
% ------------------------------------------------------------
\RequirePackage{listings}
\RequirePackage{upquote}
\RequirePackage[listings,skins,breakable]{tcolorbox}
\definecolor{codepapertop}{HTML}{FCF6EA}   % topo do degradê do cartão
\definecolor{codepaperbottom}{HTML}{EFE7DA} % base do degradê do cartão
\definecolor{codestring}{HTML}{4A6B32}      % strings (oliva)
\newcounter{codigo}
\newcommand{\codigocredit}{Autoria Própria}

% listings não lê UTF-8 multibyte: cada acento vira o comando do LaTeX.
% Usado pelos dois estilos de código (página branca e prancha).
\lstdefinestyle{acentos}{%
  literate={á}{{\'a}}1 {à}{{\`a}}1 {â}{{\^a}}1 {ã}{{\~a}}1
           {é}{{\'e}}1 {ê}{{\^e}}1 {í}{{\'i}}1 {ó}{{\'o}}1 {ô}{{\^o}}1
           {õ}{{\~o}}1 {ú}{{\'u}}1 {ü}{{\"u}}1 {ç}{{\c c}}1
           {Á}{{\'A}}1 {À}{{\`A}}1 {Â}{{\^A}}1 {Ã}{{\~A}}1
           {É}{{\'E}}1 {Ê}{{\^E}}1 {Í}{{\'I}}1 {Ó}{{\'O}}1 {Ô}{{\^O}}1
           {Õ}{{\~O}}1 {Ú}{{\'U}}1 {Ç}{{\c C}}1,
}

% Sem fundo nem moldura: quem desenha o cartão é o tcolorbox (artbookcodebox).
\lstdefinestyle{artbookcode}{%
  upquote=true,
  basicstyle=\ttfamily\footnotesize\color{ink},
  numbers=left, numberstyle=\tiny\color{rulegray}, numbersep=\codenumbersep,
  keywordstyle=\color{mustard}\bfseries,
  commentstyle=\color{notegray}\itshape,
  stringstyle=\color{codestring},
  showstringspaces=false,
  columns=fullflexible, keepspaces=true,
  breaklines=true, breakatwhitespace=true,
  aboveskip=0pt, belowskip=0pt,
  style=acentos,
}

% O cartão: o mesmo nos trechos e na página de código.
\tcbset{artbookcodebox/.style={%
  enhanced, breakable, listing only, arc=4pt,
  boxrule=0.3pt, colframe=rulegray,
  interior style={top color=codepapertop, bottom color=codepaperbottom},
  left=\codeboxleft, right=10pt, top=9pt, bottom=9pt,
  listing options={style=artbookcode}}}

% Julia não vem com o listings. Definição mínima: palavras reservadas, as
% macros de paralelismo/medição usadas nas aulas, comentários com # e strings.
% `@' e `!' contam como letra para @threads e sequencial! virarem uma palavra só.
\lstdefinelanguage{Julia}{%
  alsoletter={@,!},
  morekeywords={function,end,for,in,if,else,elseif,return,while,using,
    import,begin,let,local,global,const,struct,mutable,do,break,continue,
    module,true,false,nothing,@threads,@spawn,@time,@elapsed,@btime,
    @benchmark,@views,@inbounds,@simd,@assert},
  sensitive=true,
  morecomment=[l]{\#},
  morestring=[b]",
}

% Liga a linguagem só quando foi dada (language={} daria erro no listings).
% \lstset direto, e não `listing options app': essa chave não existe no
% tcolorbox do TeX Live 2025 do servidor (conferido). O \lstset vale dentro
% do grupo da caixa, que é onde a listagem é composta.
\tcbset{artbookcodelang/.code={%
  \ifx\relax#1\relax\else\lstset{language=#1}\fi}}

% Trecho de código no meio do texto: \begin{codigo}[Julia] ... \end{codigo}
% O \needspace muda de página quando sobram menos de 6 linhas: sem ele um
% trecho de 3 linhas partia no pé da página e deixava um `end' sozinho no topo
% da seguinte (visto na Aula 01). Programas longos continuam partindo.
% Título do programa DENTRO do cartão, acima do código, como na folha:
% \codigotitulo{Média em Python} antes do ambiente (vale só para o próximo).
\def\artbook@codigotitulo{}
\newcommand{\codigotitulo}[1]{\gdef\artbook@codigotitulo{#1}}
\newtcblisting{codigo}[1][]{%
  artbookcodebox, artbookcodelang={#1},
  before upper={\ifx\artbook@codigotitulo\@empty\else
    {\normalfont\footnotesize\color{ink}\artbook@codigotitulo\par}\vspace{3pt}\fi},
  before={\par\needspace{6\baselineskip}\addvspace{6pt}\noindent},
  after={\gdef\artbook@codigotitulo{}},
  after skip=6pt}

\newtcblisting{codepage}[3]{%
  artbookcodebox, artbookcodelang={#3},
  before={\clearpage\subheading{#1}{#2}},
  after={\par\vspace{3pt}%
    \refstepcounter{codigo}%
    {\justifying\footnotesize\color{notegray}%
     \setlength{\parindent}{0pt}\setlength{\parskip}{0pt}%
     \noindent\textbf{\textit{\uline{Programa \thecodigo}}} -- \codigocredit\par}%
    \clearpage}}

% ------------------------------------------------------------
% Fila de pranchas: página inteira inserida LOGO DEPOIS da página corrente.
%
% Não é float. Com o `paracol' de cada seção, floats de página inteira se
% acumulam e o paracol chegou a montar DUAS pranchas lado a lado numa mesma
% página (medido). Aqui a prancha é composta numa caixa no ponto da chamada e
% enviada como página própria pelo gancho `shipout/after', logo depois da
% página em que a chamada cai; o texto segue corrido antes e depois dela.
% Duas pranchas na mesma página saem uma depois da outra, na ordem da chamada.
%
% Regra de uso: chame FORA do paracol (antes do \gridstart da seção). Dentro
% dele o paracol segura as páginas até sincronizar as colunas, e a prancha
% poderia sair uma página antes.
% ------------------------------------------------------------
\newbox\prancha@caixa      % a prancha em composição
\newcount\prancha@n        % quantas pranchas já foram registradas
\newif\ifprancha@emitindo
\gdef\prancha@pendentes{}  % \prancha@pagina{<caixa>}{<ajustes>} ...
% Guarda \prancha@caixa na fila. #1 = ajustes da página (estilo, fundo),
% executados só na hora de enviá-la.
\newcommand{\prancha@registrar}[1]{%
  \global\advance\prancha@n\@ne
  \expandafter\newbox\csname prancha@c@\the\prancha@n\endcsname
  \global\expandafter\setbox\csname prancha@c@\the\prancha@n\endcsname
    \box\prancha@caixa
  % Ao acrescentar outra prancha, não executar/expandir a fila já registrada.
  \xdef\prancha@pendentes{\unexpanded\expandafter{\prancha@pendentes}%
    \noexpand\prancha@pagina
      {\expandafter\noexpand\csname prancha@c@\the\prancha@n\endcsname}%
      {\unexpanded{#1}}}}
% Envia uma prancha pelo \@outputpage do LaTeX (cabeçalho, fólio e fundo como
% em qualquer página). artbook@prepararpagina sincroniza o contador na entrada
% da rotina. Ao voltar da prancha, descontamos o avanço que a rotina externa
% ainda fará ao terminar: cada página física deve contar exatamente uma vez.
\newcommand{\prancha@pagina}[2]{%
  \begingroup
    #2%
    \global\setbox\@outputbox\box#1%
    \prancha@saida
  \endgroup
  \global\advance\c@page\m@ne}
% O \@outputpage original: o paracol o embrulha para pintar as colunas.
\AtBeginDocument{%
  \ifdefined\pcol@@outputpage
    \AddToHook{cmd/pcol@@outputpage/before}[artbook/pagina]{\artbook@prepararpagina}%
    % Chamada dinâmica: uma cópia por \let perderia hooks instalados depois.
    \def\prancha@saida{\pcol@@outputpage}%
  \else
    \AddToHook{cmd/@outputpage/before}[artbook/pagina]{\artbook@prepararpagina}%
    \def\prancha@saida{\@outputpage}%
  \fi}
\AddToHook{shipout/after}{%
  \ifprancha@emitindo\else\ifx\prancha@pendentes\@empty\else
    \global\prancha@emitindotrue
    \let\reserved@a\prancha@pendentes
    \global\let\prancha@pendentes\@empty
    \reserved@a
    \global\prancha@emitindofalse
  \fi\fi}

% ------------------------------------------------------------
% Prancha de figura: uma página inteira para um desenho.
%
%   \pranchafig{<desenho>}{Figura 1}{<legenda>}
%   \pranchafig[Adaptado de \citeonline{chave}]{...}{...}{...}   % outro crédito
%
% A prancha entra na FILA (ver acima): sai logo depois da página em que a
% chamada cai, e o texto segue corrido. Chame-a antes do \gridstart da seção
% que a cita.
%
% LADO: não há opção. Quem decide se a prancha fica à esquerda (página ímpar,
% no visualizador do usuário) ou à direita (par) é a POSIÇÃO DA CHAMADA: para
% trocar de lado, mova a chamada uma página.
%
% A prancha MANTÉM o fólio (é página do livro, não prancha artística): o
% desenho vai centrado no bloco de texto e a legenda segue a convenção das
% figuras -- rótulo sublinhado, travessão, crédito e legenda justificada
% recuada. O desenho deve ser feito com peso VERTICAL: um desenho largo e baixo
% (bom no corpo do texto) fica perdido numa página inteira.
%
% ------------------------------------------------------------
\newcommand{\pranchafig}[4][\sidecaptioncredit]{%
  % \vskip\topskip: numa página o TeX põe o \topskip antes da 1a caixa; numa
  % \vbox, não -- sem ele o desenho subiria.
  \global\setbox\prancha@caixa\vbox to\textheight{%
    \vskip\topskip\prancha@corpo{#2}{#3}{#4}{#1}}%
  \prancha@registrar{}}
% O conteúdo da página: desenho centrado e legenda na convenção das figuras.
% #4 = crédito (padrão \sidecaptioncredit; ex.: Adaptado de \citeonline{chave}).
\newcommand{\prancha@corpo}[4]{%
  \null\vfill
  \begin{center}#1\end{center}%
  \vspace{10pt}%
  {\justifying\footnotesize\color{notegray}%
   \setlength{\parindent}{0pt}\setlength{\parskip}{0pt}%
   \noindent\textbf{\textit{\uline{#2}}} -- #4\par
   \vspace{\captionlabelsep}\leftskip=\captionlegendindent\relax
   #3\par}%
  \vfill\null
}

% ------------------------------------------------------------
% Prancha de código: página com degradê radial, figuras à esquerda e código
% à direita (o código ao lado do resultado dele).
%
%   \pranchacodigoAbre[<raio>]{<num>}{<título>}{<figuras>}{Python}
%   \begin{lstlisting}
%     ... código ...
%   \end{lstlisting}
%   \pranchacodigoFecha
%
% O `raio' é uma dimensão (padrão 0,62 da altura do papel, escolhido pelo
% usuário). O fundo TRANSBORDA 3mm: sem isso o pixel-limite da borda fica meio
% coberto e o visualizador mostra fios claros na direita e embaixo.
%
% A listagem é escrita EXPLICITAMENTE: um `\lstnewenvironment' que abrisse o
% `minipage' no código de início quebra a captura verbatim ("job aborted, no
% legal \end found") -- conferido.
% ------------------------------------------------------------
\RequirePackage{eso-pic}
\definecolor{pcin}{HTML}{59506E}
\definecolor{pcout}{HTML}{1C1A22}
\definecolor{pctext}{HTML}{EDE7DD}
\definecolor{pcamber}{HTML}{E9B44C}
\definecolor{pcblue}{HTML}{9FB4CC}
\definecolor{pcgreen}{HTML}{B7CE93}
\definecolor{pcmuted}{HTML}{8E8798}
\newcommand{\pranchabg}[1]{%
  \begin{tikzpicture}[remember picture, overlay]
    \fill[pcout]
      ([xshift=-\pranchableed,yshift=-\pranchableed]current page.south west) rectangle
      ([xshift=\pranchableed,yshift=\pranchableed]current page.north east);
    \shade[inner color=pcin, outer color=pcout]
      (current page.center) circle (#1);
  \end{tikzpicture}}
% ATENÇÃO: redefinir `basicstyle' APAGA o \color do estilo base -- repetir a cor.
\lstdefinestyle{pranchacode}{%
  style=acentos,
  basicstyle=\ttfamily\scriptsize\color{pctext},
  keywordstyle=\color{pcamber}\bfseries,
  commentstyle=\color{pcblue}\itshape,
  stringstyle=\color{pcgreen},
  numbers=left, numberstyle=\tiny\color{pcmuted}, numbersep=\pranchacodenumbersep, xleftmargin=\pranchacodexleftmargin,
  showstringspaces=false, columns=flexible, keepspaces=true,
  breaklines=true, breakatwhitespace=true, aboveskip=0pt, belowskip=0pt,
  upquote=true,
}
\newcommand{\pranchacodTitulo}[2]{%
  {\color{pcamber}\bfseries\small #1}\hspace{6pt}{\color{pctext}\bfseries\normalsize #2}\par}
% legenda de figura sobre o degradê: mesma convenção, em cores claras
\newcommand{\pranchacodLegenda}[2]{%
  \par\vspace{5pt}%
  {\justifying\footnotesize\color{pcmuted}%
   \setlength{\parindent}{0pt}\setlength{\parskip}{0pt}%
   \noindent\textbf{\textit{\uline{#1}}} -- \sidecaptioncredit\par
   \vspace{2pt}\leftskip=\captionlegendindent\relax
   \color{pctext}#2\par}%
  \vspace{10pt}}
\newcommand{\pranchacodCredito}[1]{%
  {\centering\footnotesize\color{pcmuted}\textbf{\textit{\uline{Programa 1}}} -- #1\endgraf}}
\newcommand{\pranchacodigoAbre}[5][\pranchacodradius]{%
  \clearpage
  \thispagestyle{empty}%
  \AddToShipoutPictureBG*{\pranchabg{#1}}%
  \noindent
  \begin{minipage}[c][\textheight][c]{\pranchafigratio}\centering
    \pranchacodTitulo{#2}{#3}
    \vspace{\pranchafigsep}\par
    #4
  \end{minipage}%
  \hfill%
  \begin{minipage}[c][\textheight][c]{\pranchacoderatio}%
  \lstset{style=pranchacode,language=#5}%
}
\newcommand{\pranchacodigoFecha}[1][\codigocredit]{%
  \vspace{\pranchacodecaptionsep}%
  \pranchacodCredito{#1}%
  \end{minipage}%
  \clearpage}

% ------------------------------------------------------------
% Composição de pranchas. A fila acima decide QUANDO emitir; estes ambientes
% decidem COMO distribuir o conteúdo. Ver PRANCHAS.md e exemplo-prancha-grid.tex.
% Não capturamos o corpo como argumento: lstlisting/verbatim continuam válidos.
% Chamar fora de paracol. Pranchas, linhas e células não podem ser aninhadas.
% ------------------------------------------------------------
\newbox\prancha@conteudo
\newbox\prancha@linha
\newlength{\prancha@largura}
\newlength{\prancha@altura}
\newlength{\prancha@vao}
\newlength{\prancha@entrelinhas}
\newlength{\prancha@coluna}
\newlength{\prancha@linhalargura}
\newlength{\prancha@linhaaltura}
\newlength{\prancha@celulalargura}
\newlength{\prancha@figlargura}
\newlength{\prancha@codlargura}
\newcount\prancha@colunas
\newcount\prancha@usadas
\newif\ifprancha@ativa
\newif\ifprancha@emlinha
\newif\ifprancha@emcelula
% `sangrar': a prancha ocupa o PAPEL inteiro, por baixo das margens da mancha.
\newif\ifprancha@sangrar
% Impede que um valor como 2.5 vire duas colunas e imprima ".5" na página.
\ExplSyntaxOn
\cs_new_protected:Npn \prancha@inteiro #1#2
  {
    \tl_set:Nx \l_tmpa_tl {#2}
    \exp_args:NnV \regex_match:nnTF {\A\s*[0-9]+\s*\Z} \l_tmpa_tl
      { #1 = \l_tmpa_tl \scan_stop: }
      { \prancha@erro{Use~um~numero~inteiro~de~colunas} #1 = 1\scan_stop: }
  }
\ExplSyntaxOff
\pgfkeys{/artbook/prancha/.is family, /artbook/prancha,
  largura/.code=\setlength{\prancha@largura}{#1},
  altura/.code=\setlength{\prancha@altura}{#1},
  colunas/.code=\prancha@inteiro\prancha@colunas{#1},
  vao/.code=\setlength{\prancha@vao}{#1},
  entrelinhas/.code=\setlength{\prancha@entrelinhas}{#1},
  raio/.store in=\prancha@raio,
  cor/.store in=\prancha@cor,
  estilo/.store in=\prancha@estilo,
  tema/.is choice,
  tema/claro/.style={cor=ink,estilo=fancy},
  tema/claro/.append code=\def\prancha@fundo{},
  tema/escuro/.style={cor=pctext,estilo=empty},
  tema/escuro/.append code=\def\prancha@fundo{escuro},
  alinhamento/.is choice,
  alinhamento/t/.code=\def\prancha@alinhamento{t},
  alinhamento/c/.code=\def\prancha@alinhamento{c},
  alinhamento/b/.code=\def\prancha@alinhamento{b},
  sangrar/.is if=prancha@sangrar}
\pgfkeys{/artbook/linha/.is family, /artbook/linha,
  altura/.code=\setlength{\prancha@linhaaltura}{#1},
  vao/.code=\setlength{\prancha@vao}{#1},
  depois/.code=\setlength{\prancha@entrelinhas}{#1},
  alinhamento/.is choice,
  alinhamento/t/.code=\def\prancha@linhaalinhamento{t},
  alinhamento/c/.code=\def\prancha@linhaalinhamento{c},
  alinhamento/b/.code=\def\prancha@linhaalinhamento{b}}
\pgfkeys{/artbook/celula/.is family, /artbook/celula,
  largura/.code=\setlength{\prancha@celulalargura}{#1}}
\newcommand{\prancha@erro}[1]{%
  \ClassError{artbook}{#1}{Consulte PRANCHAS.md para os limites do grid.}}
\newcommand{\prancha@verificaaltura}[2]{%
  \ifdim\dimexpr\ht#1+\dp#1\relax>\dimexpr#2+0.1pt\relax
    \ClassWarning{artbook}{Conteudo da prancha excede a altura disponivel
      (\the\dimexpr\ht#1+\dp#1\relax\space > \the\dimexpr#2\relax).
      Reduza o conteudo ou ajuste o grid}%
  \fi}
\newenvironment{prancha}[1][]{%
  \ifprancha@ativa\prancha@erro{Pranchas aninhadas nao sao permitidas}\fi
  \ifartbook@grid\prancha@erro{Chame a prancha fora de gridstart/gridend}\fi
  \prancha@ativatrue
  \prancha@sangrarfalse
  \pgfkeys{/artbook/prancha/.cd,largura=\textwidth,altura=\textheight,
    colunas=12,vao=4mm,entrelinhas=\pranchalinhasep,
    raio=\pranchacodradius,tema=claro,alinhamento=c,sangrar=false,#1}%
  % SANGRA: o padrão da largura e da altura passa a ser o PAPEL inteiro (o que
  % o autor escrever à mão continua valendo).
  \ifprancha@sangrar
    \ifdim\prancha@largura=\textwidth \setlength{\prancha@largura}{\paperwidth}\fi
    \ifdim\prancha@altura=\textheight \setlength{\prancha@altura}{\paperheight}\fi
  \fi
  \ifnum\prancha@colunas<1 \prancha@erro{O grid precisa de ao menos uma coluna}\fi
  \ifdim\prancha@largura>0pt\else\prancha@erro{Largura deve ser positiva}\fi
  \ifdim\prancha@altura>0pt\else\prancha@erro{Altura deve ser positiva}\fi
  \ifprancha@sangrar\else
    \ifdim\prancha@largura>\textwidth
      \prancha@erro{A largura da prancha excede a mancha de texto}\fi
    \ifdim\prancha@altura>\textheight
      \prancha@erro{A altura da prancha excede a mancha de texto}\fi
  \fi
  % Congela as opções de cada página ANTES de entrar na fila.
  \edef\prancha@ajustes{\noexpand\thispagestyle{\prancha@estilo}}%
  \ifx\prancha@fundo\@empty\else
    \edef\prancha@ajustes{\noexpand\thispagestyle{\prancha@estilo}%
      \noexpand\AddToShipoutPictureBG*{\noexpand\pranchabg{\the\dimexpr\prancha@raio\relax}}}%
  \fi
  \ifprancha@sangrar
    % A caixa do `\@outputpage` começa na mancha (17,5mm do topo e da
    % esquerda): os saltos negativos ancoram o conteúdo no canto do PAPEL, por
    % baixo das margens. O `\vbox to\paperheight` de dentro fixa a ALTURA da
    % caixa — sem ele o TeX ancora pela linha de base do primeiro pedaço e o
    % conteúdo desce ~1,7mm (medido no PDF). O `\hss` absorve a largura do papel;
    % sem ele seria um `Overfull \hbox` do tamanho da sangria.
    \global\setbox\prancha@caixa\vbox to\paperheight\bgroup
      \parskip=0pt
      % A `minipage` abre um parágrafo com o `\hsize` de FORA (a mancha): sem
      % isto a linha do papel (176mm) estoura os 141mm em 35mm de `Overfull
      % \hbox` — medido. O `\textwidth` acompanha porque é ele que a `minipage`
      % copia para dentro.
      \hsize=\paperwidth \linewidth=\paperwidth \textwidth=\paperwidth
      \noindent\hbox to0pt\bgroup\hskip-\dimexpr\bookmargin\relax
        \vbox to\paperheight\bgroup
          \vskip-\dimexpr\booktop\relax
          \begin{minipage}[t][\prancha@altura][\prancha@alinhamento]{\prancha@largura}%
            \color{\prancha@cor}%
            \setbox\prancha@conteudo\vbox\bgroup
              \ignorespaces
  \else
    \global\setbox\prancha@caixa\vbox to\textheight\bgroup
      \noindent
      \begin{minipage}[c][\prancha@altura][\prancha@alinhamento]{\prancha@largura}%
        \color{\prancha@cor}%
        \setbox\prancha@conteudo\vbox\bgroup
          \ignorespaces
  \fi
}{%
        \par\egroup
      \prancha@verificaaltura\prancha@conteudo\prancha@altura
      \unvbox\prancha@conteudo
    \end{minipage}%
  \ifprancha@sangrar
          \vss
        \egroup
      \hss\egroup
  \fi
    \par\vss
  \egroup
  \expandafter\prancha@registrar\expandafter{\prancha@ajustes}%
  \ignorespacesafterend
}
\newenvironment{pranchalinha}[1][]{%
  \ifprancha@ativa\else\prancha@erro{Linha fora de uma prancha}\fi
  \ifprancha@emlinha\prancha@erro{Linhas aninhadas nao sao permitidas}\fi
  \prancha@emlinhatrue
  \par
  \setlength{\prancha@linhalargura}{\linewidth}%
  \pgfkeys{/artbook/linha/.cd,altura=0pt,alinhamento=t,#1}%
  \ifdim\prancha@linhaaltura<0pt\prancha@erro{Altura da linha nao pode ser negativa}\fi
  \ifdim\prancha@vao<0pt\prancha@erro{Vao nao pode ser negativo}\fi
  \setlength{\prancha@coluna}{\dimexpr
    (\prancha@linhalargura-\prancha@vao*(\prancha@colunas-1))/\prancha@colunas\relax}%
  \ifdim\prancha@coluna>0pt\else\prancha@erro{Os vaos ocupam toda a largura}\fi
  % As células têm grupos próprios; o total precisa sobreviver a eles.
  % Não há linhas aninhadas, portanto só uma contagem fica ativa por vez.
  \global\prancha@usadas=0
  \setbox\prancha@linha\hbox\bgroup\ignorespaces
}{%
  \unskip\egroup
  \ifdim\wd\prancha@linha>\dimexpr\prancha@linhalargura+0.1pt\relax
    \prancha@erro{As celulas e os vaos excedem a largura da linha}%
  \fi
  \noindent
  \ifdim\prancha@linhaaltura>0pt
    \prancha@verificaaltura\prancha@linha\prancha@linhaaltura
    \vbox to\prancha@linhaaltura{%
      \if t\prancha@linhaalinhamento\else\vfil\fi
      \box\prancha@linha
      \if b\prancha@linhaalinhamento\else\vfil\fi}%
  \else
    \box\prancha@linha
  \fi
  \par\vspace{\prancha@entrelinhas}%
  \ignorespacesafterend
}
\newenvironment{pranchacelula}[2][]{%
  \ifprancha@emlinha\else\prancha@erro{Celula fora de uma linha}\fi
  \ifprancha@emcelula\prancha@erro{Celulas aninhadas nao sao permitidas}\fi
  \prancha@emcelulatrue
  \prancha@inteiro\@tempcnta{#2}%
  \ifnum\@tempcnta<1 \prancha@erro{Uma celula precisa ocupar ao menos uma coluna}\fi
  \ifnum\prancha@usadas>0 \hskip\prancha@vao\relax\fi
  \global\advance\prancha@usadas\@tempcnta
  \ifnum\prancha@usadas>\prancha@colunas
    \prancha@erro{A soma das celulas excede o numero de colunas}%
  \fi
  \setlength{\prancha@celulalargura}{\dimexpr
    \prancha@coluna*\@tempcnta+\prancha@vao*(\@tempcnta-1)\relax}%
  \pgfkeys{/artbook/celula/.cd,#1}%
  \ifdim\prancha@celulalargura>0pt\else\prancha@erro{Largura da celula deve ser positiva}\fi
  \begin{minipage}[t]{\prancha@celulalargura}\vspace{0pt}\ignorespaces
}{%
  \end{minipage}\ignorespacesafterend
}

% Variante em LINHAS: cada figura com o SEU código ao lado, uma linha abaixo
% da outra. O código é lido do ARQUIVO que gera a figura (codigos/*.py), então
% o que a página mostra é exatamente o que roda. Os programas são numerados
% pelo contador `codigo'.
%
%   \pranchacodigoLinhasAbre[<raio>]{<num>}{<título>}   % título vazio: sem título
%   \pranchacodLinha{<desenho>}{Figura 2}{<legenda>}{codigos/fig2_airy.py}
%   \pranchacodLinha[<linguagem>]{...}{...}{...}{...}    % padrão: Python
%   \pranchacodigoLinhasFecha
\newcommand{\pranchacodigoLinhasAbre}[3][\pranchacodradius]{%
  % Cor corrente histórica: preserva os desenhos que misturam com essa cor.
  \begin{prancha}[tema=escuro,cor=ink,raio=#1]%
    \ifx\relax#3\relax\else
      \pranchacodTitulo{#2}{#3}%
      \vspace{14pt}\par
    \fi}
\newcommand{\pranchacodLinha}[5][Python]{%
  \begingroup
  % Este atalho tem duas células de larguras explícitas, independentemente
  % do número de colunas escolhido para as demais linhas da página.
  \prancha@colunas=2
  \setlength{\prancha@figlargura}{\pranchafigratio}%
  \setlength{\prancha@codlargura}{\pranchacoderatio}%
  \begin{pranchalinha}[vao=\dimexpr\linewidth-\prancha@figlargura-\prancha@codlargura\relax]%
  \begin{pranchacelula}[largura=\prancha@figlargura]{1}\centering
    #2%
    \pranchacodLegenda{#3}{#4}%
  \end{pranchacelula}%
  \begin{pranchacelula}[largura=\prancha@codlargura]{1}%
    \lstinputlisting[style=pranchacode,language=#1]{#5}%
    \vspace{\pranchacodecaptionsep}%
    \refstepcounter{codigo}%
    {\centering\footnotesize\color{pcmuted}%
     \textbf{\textit{\uline{Programa \thecodigo}}} -- \codigocredit\endgraf}%
  \end{pranchacelula}%
  \end{pranchalinha}%
  \endgroup}
\newcommand{\pranchacodigoLinhasFecha}{%
  \end{prancha}}

% ------------------------------------------------------------
% Headings
% ------------------------------------------------------------
% Chapter-opening heading: large number + title. Sem régua horizontal: ela
% foi removida a pedido (o \rule que existia aqui não deve voltar). Só os
% cabeçalhos de seção (\subheading, abaixo) levam régua.
%
% `#1` é o número que a folha mostra; vira o \@currentlabel para que um \label
% logo depois do título faça o \ref imprimir esse número.
\newcommand{\chapterhead}[2]{%
  \gdef\@currentlabel{#1}%
  \thispagestyle{opener}%
  \noindent\ifx\relax#1\relax\else{\color{mustard}\bfseries\LARGE #1}\hspace{10pt}\fi{\bfseries\LARGE #2}\par
  \vspace{\chapterheadbelow}
}

% Section heading inside a chapter.
%
% A régua é \hrule em MODO VERTICAL, não \rule dentro de uma linha própria: uma
% linha própria nasce um \baselineskip (~12pt) abaixo do título, e a régua fica
% flutuando no meio sem que nenhum \vspace a mova. Em modo vertical é item do fluxo e
% obedece aos \vspace:
%
%   título  --\vspace{1pt}-->  régua  --(folga do paracol)-->  texto
%
% Medido no PDF: 3,1pt do título até a régua; 10,1pt da régua até o texto (5pt do
% \vspace mais ~5pt que o paracol já põe: \parskip 5pt + \topskip 10pt menos ~7pt de
% altura das letras). Para afastar ou aproximar o texto, mexa SÓ no \vspace de baixo.
%
% ATENÇÃO: a contagem de páginas NÃO é monótona aqui --- com este valor em 4pt o
% documento vai para 10 páginas e volta a 9 com 3pt ou 5pt. Confira o total depois de
% mexer; não presuma que mais espaço significa mais páginas.
\newcommand{\subheading}[2]{%
  \gdef\@currentlabel{#1}%
  \needspace{10\baselineskip}% keep the heading with the first lines of its text
  \vspace{\subheadingabove}
  \noindent\ifx\relax#1\relax\else{\color{mustard}\bfseries\small #1}\hspace{6pt}\fi{\bfseries\normalsize #2}\par
  \vspace{\subheadingrulegap}%             título -> régua: a régua encosta no título
  {\color{rulegray}\hrule height 0.3pt}% régua em modo vertical (sem caixa de linha)
  \vspace{\subheadingbelow}%               régua -> texto
}

% ------------------------------------------------------------
% Two-column grid: the wide reading column on the LEFT and the
% narrow note column on the RIGHT (it may stay empty to just hold
% the margin). paracol, so both columns can break across pages.
%   \gridstart <notes> \gridmid <main text> \gridend
%
% O autor continua escrevendo as NOTAS primeiro: o `\gridstart` já entra na
% coluna 2 (notas, à direita) e o `\gridmid` volta para a 1 (texto, à esquerda).
% Mudou a ordem das COLUNAS, não a ordem de escrita.
% ------------------------------------------------------------
\columnratio{\gridratiotexto}
\setlength{\columnsep}{\gridsep}
\newif\ifartbook@grid
\newcommand{\gridstart}{\begin{paracol}{2}\switchcolumn\artbook@gridtrue}
\newcommand{\gridmid}{\switchcolumn\justifying}
\newcommand{\gridend}{\end{paracol}}

% ------------------------------------------------------------
% Paragraphs
% ------------------------------------------------------------
\setlength{\parindent}{0pt}
\setlength{\parskip}{\bodyparskip}
\linespread{\bodylinespread}
\widowpenalty=10000
\clubpenalty=10000
\setlength{\emergencystretch}{\bodyemergencystretch}

% ------------------------------------------------------------
% Referências (ABNT NBR 6023/10520, sistema autor-data): abntex2cite com o
% estilo abntex2-alf. As entradas ficam em referencias.bib. Com a opção
% `citnum`, o sistema é numérico (abntex2cite[num] e abntex2-num): \cite sai
% como [1] e a lista é numerada na ordem de citação.
%
%   \cite{chave}          -> (SOBRENOME, ano)    entre parênteses
%   \citeonline{chave}    -> Sobrenome (ano)     como parte da frase
%   \referencias{referencias}                    no fim do main.tex
%
% Crédito de figura/tabela com fonte: no lugar de "Autoria Própria", escreva
% "Adaptado de \citeonline{chave}" (ou "Autoria própria, com base em ...").
% ------------------------------------------------------------
\IfFileExists{abntex2cite.sty}{%
  \ifartbook@citnum\RequirePackage[num]{abntex2cite}\else\RequirePackage[alf]{abntex2cite}\fi%
}{%
  \newcommand{\citeonline}[1]{\cite{##1}}%
}
\RequirePackage{xurl}
\renewcommand{\refname}{Referências}
% Página própria, com título no estilo do \chapterhead (sem número).
\newcommand{\referencias}[1]{%
  \clearpage
  \thispagestyle{opener}%
  \noindent{\bfseries\LARGE\refname}\par
  \vspace{\chapterheadbelow}%
  \ifartbook@citnum\bibliographystyle{abntex2-num}\else\bibliographystyle{abntex2-alf}\fi%
  \begingroup
    % O thebibliography do extarticle abre com \section*{\refname}; o título
    % já foi escrito acima, então esse \section* é engolido aqui.
    \renewcommand{\section}[2]{}%
    \bibliography{#1}%
  \endgroup}

\endinput
