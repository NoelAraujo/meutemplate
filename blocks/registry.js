// filepath: web/blocks/registry.js
// ============================================================================
// CATÁLOGO DE BLOCOS — cada tipo vira um comando do artbook.cls.
//
// Interface de cada tipo:
//   label          texto da paleta
//   fields         [{ key, label, tipo: 'texto'|'area'|'escolha', opcoes, dica }]
//   defaults       dados iniciais do bloco
//   colunaPadrao   'texto' (coluna de leitura) | 'nota' (coluna estreita)
//   trocaColuna    true se o .cls aceita o componente nas duas colunas
//   foraDaGrade    true se o .cls exige a chamada FORA do \gridstart...\gridend
//                  (a prancha faz \clearpage e monta a página inteira)
//   espacos        { antes, depois } em pt — o vão ENTRE blocos é
//                  max(depois(anterior), antes(seguinte)), como o \addvspace.
//                  Valores MEDIDOS no main.pdf (linha de base a linha de base)
//                  e conferidos com as macros do .cls; ver comentário de cada um.
//   fatias(b, ctx) lista de pedaços colocáveis (o paginador corta os divisíveis)
//   toTeX(b, ctx)  comando LaTeX equivalente (para o botão "Baixar .tex")
//   resumo(b, ctx) uma linha para a lista lateral
//
// Os números em `espacos` não são chute: vêm de
//   --abaixo-capitulo / espaços internos medidos no PDF (ver artbook.css).
// ============================================================================

import { analisar, palavras, html, paragrafos, textoSimples, paraLaTeX } from '../inline.js';
import { fatiaDePalavras, fatiaDeLinhas, fatiaDeItens } from '../paginar.js';
import { htmlMatematica } from '../matematica.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]
));

/** data-* que liga o pedaço desenhado ao bloco (realce e seleção). */
function attr(b, def) {
  return ` data-id="${b.id}" data-nome="${esc(def.label)}"`;
}

/**
 * data-* de um trecho editável na própria folha. O `editar.js` acha o campo
 * por `data-id` + `data-campo` e converte o HTML de volta para marcação ao
 * sair do campo. `spellcheck=false` porque a folha é o livro, não um editor
 * de texto com rabiscos vermelhos.
 */
function editavel(b, campo) {
  return ` data-id="${b.id}" data-campo="${campo}" contenteditable="true" spellcheck="false"`;
}

/**
 * Contexto de render de um campo. Leva:
 *   origem   { id, campo } — carimba cada equação com o dono dela;
 *   literal  preserva espaços e quebras como digitados;
 *   citacoes chave -> referência, para resolver `\cite{}`;
 *   rotulos  etiqueta -> { tipo, nome, numero }, para resolver `\ref{}`.
 */
function meio(ctx, b, campo) {
  return {
    origem: { id: b.id, campo },
    literal: !!ctx.literal,
    citacoes: ctx.citacoes,
    rotulos: ctx.rotulos,
  };
}

/**
 * HTML a partir de um texto marcado (aplica a sintaxe de inline.js).
 */
function comMarcas(texto, ctx, b, campo, contadorMat = null) {
  const { pedacos } = analisar(texto, ctx.contadorNotas, contadorMat || { prox: 0 });
  return html(pedacos, meio(ctx, b, campo));
}

/** O crédito padrão do `.cls` (`\sidecaptioncredit` l.376, `\codigocredit`
 *  l.462): é este texto que o autor troca ou apaga. */
const PADRAO_CREDITO = 'Autoria Própria';

/**
 * Crédito de um bloco.
 *
 * Vazio quer dizer SEM crédito (o travessão some) — é o que permite removê-lo.
 * Ausente é outra coisa: documento salvo antes de o campo existir, que fica com
 * o padrão do `.cls` ("Autoria Própria").
 */
function creditoDe(b) {
  return b.dados.credito === undefined ? PADRAO_CREDITO : String(b.dados.credito).trim();
}

/**
 * Crédito do cartão de código: "Programa N -- crédito", com o crédito vazio
 * significando "sem crédito". Mesma convenção da legenda.
 */
function creditoDoPrograma(b, ctx) {
  const numero = esc(ctx.numeros.get(b.id) || 'Programa');
  const credito = creditoDe(b);
  const dono = editavel(b, 'credito');
  const corpo = credito ? comMarcas(credito, ctx, b, 'credito') : '';
  return `<div class="credito-programa"><span class="rotulo">${numero}</span>`
    + `<span class="travessao"> -- </span><span class="credito"${dono}>${corpo}</span></div>`;
}

/**
 * Lê o campo `tabela`: uma linha por linha da tabela, células separadas por
 * `|`. A primeira linha é o cabeçalho. Devolve também o número de colunas.
 */
function linhasDaTabela(texto) {
  const linhas = String(texto ?? '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => l.split('|').map((c) => c.trim()));
  const cabecalho = linhas.length ? linhas.shift() : [];
  const colunas = Math.max(cabecalho.length, ...linhas.map((l) => l.length), 1);
  return { cabecalho, linhas, colunas };
}

/** Campo "Etiqueta" (o `\label{}` do LaTeX). Igual em figura, tabela e equação. */
const CAMPO_ETIQUETA = {
  key: 'etiqueta', label: 'Etiqueta (LaTeX)', tipo: 'texto',
  dica: 'para \\ref{} no texto — ex.: fig:curva, tab:dados, eq:energia',
};

// ---------------------------------------------------------------------------
// Realce de código (mesmo vocabulário de cores do listings: l.476-496)
// ---------------------------------------------------------------------------
const PALAVRAS = {
  Julia: ['function', 'end', 'for', 'in', 'if', 'else', 'elseif', 'return', 'while', 'using', 'import', 'begin', 'let', 'local', 'global', 'const', 'struct', 'mutable', 'do', 'break', 'continue', 'module', 'true', 'false', 'nothing', 'macro', 'quote', 'try', 'catch', 'finally', 'where', '@threads', '@spawn', '@time', '@elapsed', '@btime', '@benchmark', '@views', '@inbounds', '@simd', '@assert', '@sync'],
  Python: ['def', 'class', 'return', 'if', 'elif', 'else', 'for', 'while', 'in', 'not', 'and', 'or', 'import', 'from', 'as', 'with', 'try', 'except', 'finally', 'raise', 'pass', 'break', 'continue', 'lambda', 'yield', 'global', 'nonlocal', 'assert', 'del', 'None', 'True', 'False', 'async', 'await'],
  C: ['int', 'float', 'double', 'char', 'void', 'long', 'short', 'unsigned', 'signed', 'const', 'static', 'struct', 'typedef', 'enum', 'union', 'if', 'else', 'for', 'while', 'do', 'return', 'break', 'continue', 'switch', 'case', 'default', 'sizeof', 'include', 'define', 'pragma', 'NULL', 'true', 'false', 'extern', 'register', 'volatile', 'goto'],
  sh: ['if', 'then', 'else', 'elif', 'fi', 'for', 'while', 'do', 'done', 'case', 'esac', 'function', 'return', 'echo', 'export', 'local', 'set', 'unset', 'cd', 'read'],
  R: ['function', 'if', 'else', 'for', 'while', 'repeat', 'break', 'next', 'return', 'in', 'TRUE', 'FALSE', 'NULL', 'NA', 'Inf', 'library', 'require'],
  Matlab: ['function', 'end', 'if', 'else', 'elseif', 'for', 'while', 'switch', 'case', 'otherwise', 'break', 'continue', 'return', 'try', 'catch', 'global', 'persistent', 'clc', 'clear', 'disp', 'zeros', 'ones', 'size', 'length'],
};
const COMENTARIO = {
  Julia: ['#'], Python: ['#'], sh: ['#'], R: ['#'],
  C: ['//', '/*'], Matlab: ['%'],
};

/** Realça UMA linha de código e devolve HTML escapado. */
export function realcar(linha, linguagem) {
  const palavrasChave = new Set(PALAVRAS[linguagem] || []);
  const comentarios = COMENTARIO[linguagem] || ['#'];
  let saida = '';
  let i = 0;
  const resto = () => linha.slice(i);
  while (i < linha.length) {
    const c = linha[i];
    // comentário até o fim da linha
    const marca = comentarios.find((m) => linha.startsWith(m, i));
    if (marca) { saida += `<span class="cm">${esc(resto())}</span>`; break; }
    // string
    if (c === '"' || c === "'") {
      let j = i + 1;
      while (j < linha.length) {
        if (linha[j] === '\\') { j += 2; continue; }
        if (linha[j] === c) { j += 1; break; }
        j += 1;
      }
      saida += `<span class="st">${esc(linha.slice(i, j))}</span>`;
      i = j;
      continue;
    }
    // palavra (o @ faz parte do nome em Julia: @threads)
    if (/[A-Za-z_@]/.test(c)) {
      let j = i + 1;
      while (j < linha.length && /[A-Za-z0-9_!@]/.test(linha[j])) j += 1;
      const p = linha.slice(i, j);
      saida += palavrasChave.has(p) ? `<span class="kw">${esc(p)}</span>` : esc(p);
      i = j;
      continue;
    }
    saida += esc(c);
    i += 1;
  }
  return saida;
}

/**
 * Linha de legenda na convenção do .cls (l.377-387): rótulo + travessão +
 * crédito, e o texto embaixo.
 *
 * O crédito é TEXTO MARCADO: aceita `**negrito**` e, principalmente,
 * `\citeonline{chave}` — que é o que o próprio `.cls` documenta
 * ("Adaptado de \citeonline{chave}"). Vazio, o travessão some junto: quem não
 * tem crédito não fica com um " -- " órfão na legenda.
 */
function legendaHTML(b, ctx, rotulo, texto, campoLegenda = 'legenda') {
  const credito = creditoDe(b);
  const parte = credito
    ? '<span class="travessao"> -- </span>'
      + `<span class="credito"${editavel(b, 'credito')}>${comMarcas(credito, ctx, b, 'credito')}</span>`
    : `<span class="travessao"> -- </span><span class="credito"${editavel(b, 'credito')}></span>`;
  return `<figcaption class="legenda"><span class="rotulo">${rotulo}</span>${parte}`
    + `<span class="texto"${editavel(b, campoLegenda)}>${texto}</span>`
    + '</figcaption>';
}

/**
 * Largura do desenho da prancha, como FRAÇÃO da coluna.
 *
 * O `#4` do `\pranchacodigoAbre` é TeX livre; na prática o autor escreve
 * `\includegraphics[width=0.8\linewidth]{...}`, porque um PNG não tem tamanho
 * físico confiável (o navegador desenha 1 pixel = 1/96in, o LaTeX usa a
 * resolução declarada no arquivo). Explicitar a fração resolve os dois lados.
 */
function larguraDaFigura(b) {
  const n = Number(String(b.dados.figuraLargura ?? '1').replace(',', '.').replace('%', '').trim());
  if (!Number.isFinite(n) || n <= 0) return 1;
  return Math.min(n, 1);
}

/** A prancha tem listagem? É o que decide a composição (`\pranchacodigoAbre`
 *  contra `\pranchafig`) e, com ela, a cor e o fólio da página. */
function temCodigo(b) {
  return String(b.dados.codigo || '').trim() !== '';
}

/** O desenho de uma prancha, na largura que o campo pedir. */
function desenhoDaPrancha(b, imagem, largura) {
  return imagem
    ? `<img src="${esc(imagem)}" alt="" style="width:${(largura * 100).toFixed(4)}%">`
    : '<div class="sem-imagem">(figura)</div>';
}

/** As linhas do campo `codigo`, com o realce da linguagem e a faixa do número.
 *
 * O número da linha vive numa faixa fixa de `\pranchacodexleftmargin` (13pt)
 * com `\pranchacodenumbersep` (6pt) de respiro — ver `.codigo-escuro .ln` no
 * artbook.css. Por isso não há espaços depois do `<span>`: quem posiciona o
 * código é o `padding-left` do `pre`.
 */
function listagemDaPrancha(b, ctx, linguagem, creditoPrograma) {
  const linhas = String(b.dados.codigo || '').replace(/\t/g, '    ').split('\n');
  while (linhas.length && linhas[linhas.length - 1].trim() === '') linhas.pop();
  if (!linhas.length) return '';
  return `<pre class="codigo-escuro"${editavel(b, 'codigo')}>`
    + linhas.map((l, k) => `<span class="ln">${k + 1}</span>`
      + (linguagem ? realcar(l, linguagem) : esc(l))).join('\n')
    + '</pre>'
    + `<div class="credito-programa">`
    + `<span class="rotulo">Programa 1</span>`
    + `<span class="travessao"> -- </span>`
    + `<span class="credito"${editavel(b, 'creditoPrograma')}>${creditoPrograma ? comMarcas(creditoPrograma, ctx, b, 'creditoPrograma') : ''}</span>`
    + '</div>';
}

/**
 * Conteúdo de uma prancha. São DUAS composições no `.cls`, e qual delas sai
 * depende de haver código:
 *
 * - **com código** — `\pranchacodigoAbre/Fecha` (l.697-715): degradê radial,
 *   `\thispagestyle{empty}` (sem fólio), figura em 46% da mancha à esquerda
 *   (título + desenho + legenda) e listagem em 50% à direita. Os dois minipages
 *   são `[c][\textheight][c]`: conteúdo centrado na vertical.
 * - **sem código** — `\pranchafig` (l.619-637): página de papel normal, COM
 *   fólio, desenho centrado na mancha inteira, 10pt e a legenda embaixo, tudo
 *   centrado na vertical. É a prancha de um desenho só.
 *
 * O campo `tema` não existe: a cor e o fólio são consequência do código, como
 * no `.cls`. Quem desenha o fundo e decide o fólio é o `app.js`.
 */
function htmlDaPrancha(b, ctx) {
  const numero = String(b.dados.numero || '').trim();
  const titulo = String(b.dados.titulo || '').trim();
  const linguagem = String(b.dados.linguagem || '');
  const imagem = String(b.dados.imagem || '').trim();
  const largura = larguraDaFigura(b);
  const legenda = String(b.dados.legendaFigura || '').trim();
  const creditoPrograma = String(b.dados.creditoPrograma ?? '').trim();

  // O campo da legenda da prancha é `legendaFigura`, não `legenda`: sem passar
  // o nome, o texto era editável mas gravava na chave errada e sumia no
  // redesenho seguinte.
  const legendaHTMLfig = legenda
    ? legendaHTML(b, ctx, 'Figura 1', comMarcas(legenda, ctx, b, 'legendaFigura'), 'legendaFigura')
    : '';

  if (!temCodigo(b)) {
    // \pranchafig: desenho centrado na mancha, depois a legenda.
    return `<div class="pranchafig">`
      + `<div class="pranchafig-desenho">${desenhoDaPrancha(b, imagem, largura)}</div>`
      + legendaHTMLfig + '</div>';
  }

  const tituloHTML = (numero || titulo)
    ? `<div class="prancha-titulo">`
      + (numero ? `<span class="num">${esc(numero)}</span>` : '')
      + (titulo
        ? `<span class="tit"${editavel(b, 'titulo')}>${comMarcas(titulo, ctx, b, 'titulo')}</span>`
        : '')
      + '</div>'
    : '';
  const figura = (imagem || legenda)
    ? `<div class="prancha-desenho">${desenhoDaPrancha(b, imagem, largura)}`
      + legendaHTMLfig + '</div>'
    : '';

  return `<div class="prancha-coluna prancha-esquerda">${tituloHTML}${figura}</div>`
    + `<div class="prancha-coluna prancha-direita">`
    + listagemDaPrancha(b, ctx, linguagem, creditoPrograma) + '</div>';
}

/**
 * O `.tex` da prancha: `\pranchacodigoAbre/Fecha` ou `\pranchafig`.
 *
 * Fora da grade: o `\pranchacodigoAbre` faz `\clearpage` e monta a página em
 * dois minipages, e o `\pranchafig` entra na fila de pranchas — os dois exigem
 * ser chamados FORA do `\gridstart...\gridend` (PRANCHAS.md). Quem fecha e
 * reabre a grade é o `gerarTeX`, no app.js.
 *
 * O crédito da legenda: o `\pranchacodLegenda` do `.cls` não tem parâmetro de
 * crédito — ele imprime o `\sidecaptioncredit` do preâmbulo. Por isso, quando o
 * crédito desta prancha não é o padrão, o bloco inteiro sai dentro de um grupo
 * que redefine `\sidecaptioncredit`.
 */
function toTeXDaPrancha(b) {
  const numero = String(b.dados.numero || '').trim();
  const titulo = String(b.dados.titulo || '').trim();
  const imagem = String(b.dados.imagem || '').trim();
  const legenda = String(b.dados.legendaFigura || '').trim();
  const credito = creditoDe(b);
  const linguagem = String(b.dados.linguagem || '');
  const creditoPrograma = String(b.dados.creditoPrograma ?? '').trim();
  const raio = String(b.dados.raio || '0.62').trim() || '0.62';
  const fracao = larguraDaFigura(b);
  const desenho = imagem
    ? `\\includegraphics[width=${fracao === 1 ? '\\linewidth' : `${fracao}\\linewidth`}]{${imagem}}`
    : '';
  // `\pranchacodLegenda{rótulo}{legenda}`: mesma convenção de legenda das figuras.
  const legendaTeX = (legenda || desenho)
    ? `  ${desenho}\n  \\pranchacodLegenda{Figura 1}{${paraLaTeX(legenda)}}%\n`
    : '';
  const linhas = String(b.dados.codigo || '').replace(/\t/g, '    ').replace(/\s+$/, '');

  if (!temCodigo(b)) {
    // Sem código, é a prancha de figura do .cls: \pranchafig[crédito]{desenho}{rótulo}{legenda}
    // Sem o opcional, o `.cls` usa `\sidecaptioncredit`; `[]` é o "sem crédito".
    const opcional = credito === PADRAO_CREDITO ? '' : `[${paraLaTeX(credito)}]`;
    return `\\pranchafig${opcional}{${desenho ? `\n  ${desenho}\n` : ''}}`
      + `{Figura 1}{${paraLaTeX(legenda)}}`;
  }
  const creditoFecha = creditoPrograma === PADRAO_CREDITO || !creditoPrograma
    ? '' : `[${paraLaTeX(creditoPrograma)}]`;
  const corpo = `\\pranchacodigoAbre[${raio}\\paperheight]{${esc(numero)}}{${paraLaTeX(titulo)}}{%\n`
    + legendaTeX
    + `}{${linguagem}}\n`
    + `\\begin{lstlisting}\n${linhas}\n\\end{lstlisting}\n`
    + `\\pranchacodigoFecha${creditoFecha}`;
  // Sem crédito (`''`) o grupo também é preciso: é ele que esvazia o
  // `\sidecaptioncredit` para a legenda sair sem nome nenhum.
  if (credito === PADRAO_CREDITO) return corpo;
  return `{\\renewcommand{\\sidecaptioncredit}{${paraLaTeX(credito)}}%\n${corpo}\n}`;
}

// ===========================================================================
// Os blocos
// ===========================================================================
export const blocks = {

  // --- \chapterhead (l.923-927) — fora do fluxo, abre página ---------------
  capitulo: {
    label: 'Cabeçalho de capítulo',
    categoria: 'abertura',
    fields: [
      { key: 'numero',  label: 'Número',  tipo: 'texto', inline: true },
      { key: 'prefixo', label: 'Prefixo das seções', tipo: 'texto', dica: 'vazio = número do capítulo na ordem' },
      { key: 'titulo',  label: 'Título',  tipo: 'texto', inline: true },
    ],
    defaults: { numero: '', prefixo: '', titulo: 'Novo capítulo' },
    colunaPadrao: 'texto',
    espacos: { antes: 0, depois: 0 },
    fatias: (b, ctx) => [{
      tipo: 'capitulo', id: b.id, nome: 'Cabeçalho de capítulo',
      html: `<header class="capitulo"${attr(b, blocks.capitulo)}>`
        + `<span class="num"${editavel(b, 'numero')}>${esc(ctx.numeros.get(b.id) || b.dados.numero || '')}</span>`
        + `<span class="tit"${editavel(b, 'titulo')}>`
        + `${comMarcas(b.dados.titulo, ctx, b, 'titulo')}</span></header>`,
      notas: [], fatiar: null,
    }],
    toTeX: (b, ctx) => `\\clearpage\n\\chapterhead{${ctx.numeros.get(b.id) || b.dados.numero || ''}}`
      + `{${paraLaTeX(b.dados.titulo || '')}}`,
    resumo: (b) => b.dados.titulo,
  },

  // --- \subheading (l.945-952) --------------------------------------------
  secao: {
    categoria: 'texto',
    label: 'Seção',
    fields: [
      { key: 'titulo', label: 'Título', tipo: 'texto' },
    ],
    defaults: { titulo: 'Nova seção' },
    colunaPadrao: 'texto',
    // MEDIDO no PDF: última linha do parágrafo -> título = 23,05pt de linha de
    // base a linha de base (12,24 da entrelinha + 10,8 de vão). A régua fica a
    // 3,5pt da linha de base e o texto seguinte começa 17,35pt depois dela.
    espacos: { antes: 11, depois: 6.6 },
    // \needspace{10\baselineskip} (l.946): o título tem de arrastar consigo
    // as 10 linhas seguintes, senão muda de página.
    precisaDepois: 10,
    fatias: (b, ctx) => [{
      tipo: 'secao', id: b.id, nome: 'Seção',
      html: `<header class="secao"${attr(b, blocks.secao)}>`
        + `<span class="num">${esc(ctx.numeros.get(b.id) || '')}</span>`
        + `<span class="tit"${editavel(b, 'titulo')}>`
        + `${comMarcas(b.dados.titulo, ctx, b, 'titulo')}</span></header>`,
      notas: [], fatiar: null,
    }],
    toTeX: (b, ctx) => `\\subheading{${ctx.numeros.get(b.id) || ''}}{${paraLaTeX(b.dados.titulo || '')}}`,
    resumo: (b, ctx) => `${ctx.numeros.get(b.id) || ''} ${b.dados.titulo}`,
  },

  // --- parágrafo do corpo: divisível entre páginas ------------------------
  paragrafo: {
    categoria: 'texto',
    label: 'Parágrafo',
    fields: [{ key: 'texto', label: 'Texto', tipo: 'area', inline: true }],
    defaults: { texto: 'Escreva aqui. Uma linha em branco começa outro parágrafo.' },
    colunaPadrao: 'texto',
    // MEDIDO: 6,01mm de linha de base a linha de base entre parágrafos
    // (12,24pt de entrelinha + 5pt de \parskip).
    espacos: { antes: 0, depois: 5 },
    fatias: (b, ctx) => {
      // Bloco vazio continua tendo um parágrafo: sem isso ele sumiria da folha
      // e não haveria onde clicar para digitar.
      const textos = paragrafos(b.dados.texto, ctx.literal);
      if (!textos.length) textos.push('');
      // Um contador de equações para o BLOCO inteiro: os parágrafos são
      // parseados um a um, e o índice da equação tem de valer no campo todo.
      const contadorMat = { prox: 0 };
      const origem = { id: b.id, campo: 'texto' };
      return textos.map((texto) => {
        const { pedacos } = analisar(texto, ctx.contadorNotas, contadorMat);
        const itens = palavras(pedacos);
        return fatiaDePalavras({
          tipo: 'paragrafo', id: b.id, nome: 'Parágrafo',
          atributos: `${attr(b, blocks.paragrafo)}${editavel(b, 'texto')}`,
          classe: ctx.literal ? 'par par-literal' : 'par',
          campoNota: 'texto', ctx: meio(ctx, b, 'texto'),
        }, itens, 0, itens.length, false, null);
      });
    },
    // `paraLaTeX`: a marcação inline vira comando (`**x**` -> `\textbf{x}`).
    // Sem isso o .tex levaria asteriscos literais.
    toTeX: (b) => paragrafos(b.dados.texto).map(paraLaTeX).join('\n\n'),
    resumo: (b) => textoSimples(paragrafos(b.dados.texto)[0] || '').slice(0, 60),
  },

  // --- lista (itemize/enumerate) ------------------------------------------
  lista: {
    categoria: 'texto',
    label: 'Lista',
    fields: [
      { key: 'itens', label: 'Itens', tipo: 'area', inline: true },
      { key: 'marcada', label: 'Marcadores', tipo: 'escolha', opcoes: [['sim', '• marcadores'], ['nao', '1. numerada']] },
    ],
    defaults: { itens: 'Primeiro item\nSegundo item', marcada: 'sim' },
    colunaPadrao: 'texto',
    espacos: { antes: 5, depois: 5 },
    fatias: (b, ctx) => {
      const contadorMat = { prox: 0 };
      const contexto = meio(ctx, b, 'itens');
      const itens = String(b.dados.itens || '').split('\n').map((l) => l.trim()).filter(Boolean)
        .map((linha) => {
          const { pedacos } = analisar(linha, ctx.contadorNotas, contadorMat);
          return {
            html: html(pedacos, contexto),
            notas: pedacos.filter((p) => p.fn != null).map((p) => ({ n: p.fn, texto: p.nota })),
          };
        });
      // Lista vazia continua com um item vazio, pelo mesmo motivo do parágrafo.
      if (!itens.length) itens.push({ html: '', notas: [] });
      return [fatiaDeItens({
        tipo: 'lista', id: b.id, nome: 'Lista',
        atributos: `${attr(b, blocks.lista)}${editavel(b, 'itens')}`,
        campoNota: 'itens',
        ordenada: b.dados.marcada === 'nao',
      }, itens, 0, itens.length, null)];
    },
    toTeX: (b) => {
      const amb = b.dados.marcada === 'nao' ? 'enumerate' : 'itemize';
      const itens = String(b.dados.itens || '').split('\n').filter(Boolean)
        .map((i) => `  \\item ${paraLaTeX(i)}`).join('\n');
      return `\\begin{${amb}}\n${itens}\n\\end{${amb}}`;
    },
    resumo: (b) => `${String(b.dados.itens || '').split('\n').filter(Boolean).length} item(ns)`,
  },

  // --- \begin{sideblock} (l.346-359) — aceita as duas colunas ------------
  'nota-lateral': {
    label: 'Nota lateral',
    categoria: 'aparte',
    fields: [
      { key: 'titulo', label: 'Título (opcional)', tipo: 'texto', inline: true },
      { key: 'corpo', label: 'Conteúdo', tipo: 'area', inline: true },
    ],
    defaults: { titulo: 'Observação', corpo: 'Conteúdo da nota lateral.' },
    colunaPadrao: 'nota',
    trocaColuna: true,
    // MEDIDO: nota->nota = 23,7pt de linha de base (8,74 da entrelinha + 15);
    // parágrafo->nota = 15,6pt (10,44 + 5,2) -> "antes" 6pt.
    espacos: { antes: 6, depois: 15 },
    precisaDepois: 3,          // \needspace{3\baselineskip} (l.348)
    fatias: (b, ctx) => {
      const titulo = (b.dados.titulo || '').trim();
      const contadorMat = { prox: 0 };
      const contexto = meio(ctx, b, 'corpo');
      const classe = ctx.literal ? ' class="par-literal"' : '';
      const corpo = paragrafos(b.dados.corpo, ctx.literal).map((p) => {
        const { pedacos } = analisar(p, ctx.contadorNotas, contadorMat);
        return `<p${classe}>${html(pedacos, contexto)}</p>`;
      }).join('');
      return [{
        tipo: 'nota-lateral', id: b.id, nome: 'Nota lateral',
        atributos: attr(b, blocks['nota-lateral']), campoNota: 'corpo',
        html: `<aside class="nota-lateral"${attr(b, blocks['nota-lateral'])}>`
          + (titulo ? `<div class="titulo"${editavel(b, 'titulo')}>${esc(titulo)}</div>` : '')
          + `<div class="conteudo"${editavel(b, 'corpo')}>${corpo}</div></aside>`,
        notas: [], fatiar: null,
      }];
    },
    toTeX: (b) => `\\begin{sideblock}[${paraLaTeX((b.dados.titulo || '').trim())}]\n`
      + `${paragrafos(b.dados.corpo).map(paraLaTeX).join('\n\n')}\n\\end{sideblock}`,
    resumo: (b) => `${b.dados.titulo || ''} ${textoSimples(b.dados.corpo || '').slice(0, 40)}`.trim(),
  },

  // --- \begin{pullquote} + \quoteauthor (l.306-309) -----------------------
  citacao: {
    categoria: 'aparte',
    label: 'Citação destacada',
    fields: [
      { key: 'texto', label: 'Citação', tipo: 'area', inline: true },
      { key: 'autor', label: 'Autor', tipo: 'texto', inline: true },
    ],
    defaults: { texto: 'A frase que merece destaque.', autor: 'Autoria Própria' },
    colunaPadrao: 'nota',
    trocaColuna: true,
    espacos: { antes: 6, depois: 6 },
    precisaDepois: 4,          // \needspace{4\baselineskip} (l.307)
    fatias: (b, ctx) => [{
      tipo: 'citacao', id: b.id, nome: 'Citação destacada', campoNota: 'texto',
      html: `<blockquote class="citacao"${attr(b, blocks.citacao)}>`
        + `<div class="texto"${editavel(b, 'texto')}>`
        + `${comMarcas(b.dados.texto, ctx, b, 'texto')}</div>`
        + (b.dados.autor ? `<div class="autor"${editavel(b, 'autor')}>${esc(b.dados.autor)}</div>` : '')
        + '</blockquote>',
      notas: [], fatiar: null,
    }],
    toTeX: (b) => `\\begin{pullquote}\n${paraLaTeX(b.dados.texto)}\n\\end{pullquote}\n`
      + `\\quoteauthor{${paraLaTeX(b.dados.autor || '')}}`,
    resumo: (b) => textoSimples(b.dados.texto).slice(0, 50),
  },

  // --- cartão de código (l.476-536) ---------------------------------------
  codigo: {
    categoria: 'ilustracao',
    label: 'Código',
    fields: [
      { key: 'linguagem', label: 'Linguagem', tipo: 'escolha', opcoes: [['Julia', 'Julia'], ['Python', 'Python'], ['C', 'C'], ['sh', 'sh'], ['R', 'R'], ['Matlab', 'Matlab'], ['', 'sem realce']] },
      { key: 'titulo', label: 'Título (opcional)', tipo: 'texto' },
      { key: 'credito', label: 'Crédito', tipo: 'texto',
        dica: 'aceita \\citeonline{chave} — ex.: Adaptado de \\citeonline{backus1978}. Vazio: sai sem crédito' },
      { key: 'quebra', label: 'Quebrar linhas longas', tipo: 'escolha',
        opcoes: [['sim', 'sim'], ['nao', 'não (rola na horizontal)']],
        dica: 'o .cls já usa breaklines=true nas duas listagens: sim é o fiel ao PDF' },
      { key: 'codigo', label: 'Código', tipo: 'area' },
    ],
    defaults: { linguagem: 'Julia', titulo: '', credito: 'Autoria Própria', quebra: 'sim',
      codigo: 'function soma(a, b)\n    return a + b\nend' },
    colunaPadrao: 'texto',
    trocaColuna: true,
    // o .cls: before = \addvspace{6pt} + \needspace{6\baselineskip}, after 6pt
    espacos: { antes: 6, depois: 6 },
    precisaDepois: 6,          // \needspace{6\baselineskip} (l.525)
    fatias: (b, ctx) => {
      const linguagem = b.dados.linguagem || '';
      const linhas = String(b.dados.codigo || '').replace(/\t/g, '    ').split('\n');
      while (linhas.length && linhas[linhas.length - 1].trim() === '') linhas.pop();
      if (!linhas.length) return [];
      const realcadas = linhas.map((l) => (linguagem ? realcar(l, linguagem) : esc(l)));
      return [fatiaDeLinhas({
        tipo: 'codigo', id: b.id, nome: 'Código',
        atributos: attr(b, blocks.codigo),
        editavel: editavel(b, 'codigo'),
        campoNota: 'codigo',
        // `breaklines=true` nas duas listagens do .cls: quebrar é o padrão fiel.
        quebra: String(b.dados.quebra || 'sim') !== 'nao',
        titulo: b.dados.titulo ? esc(b.dados.titulo) : '',
        credito: creditoDoPrograma(b, ctx),
      }, realcadas, 0, realcadas.length, null)];
    },
    toTeX: (b) => {
      const lang = b.dados.linguagem ? `[${b.dados.linguagem}]` : '';
      const credito = creditoDe(b);
      // O crédito "Programa N" usa o contador `codigo` do .cls (l.461), o mesmo
      // que o `codepage` usa: o número é dinâmico no PDF, igual ao da folha.
      const complemento = credito ? ` -- ${paraLaTeX(credito)}` : '';
      return `\\begin{codigo}${lang}\n${b.dados.codigo}\n\\end{codigo}\n`
        + `\\par\\vspace{3pt}\\refstepcounter{codigo}\n`
        + `{\\justifying\\footnotesize\\color{notegray}%\n`
        + ` \\noindent\\textbf{\\textit{\\uline{Programa \\thecodigo}}}${complemento}\\par}`;
    },
    resumo: (b) => `${b.dados.linguagem || 'texto'} · ${String(b.dados.codigo || '').split('\n')[0].slice(0, 34)}`,
  },

  // --- equação em linha própria -------------------------------------------
  // O .cls carrega amsmath; no corpo a equação sai como \[ ... \] e, na coluna
  // estreita, como \sideequation (que encolhe se não couber nos 38,76mm).
  // O desenho é estático (MathLive); a edição abre o <math-field> num painel.
  equacao: {
    categoria: 'ilustracao',
    label: 'Equação',
    fields: [
      { key: 'latex', label: 'LaTeX', tipo: 'area', inline: true },
      { key: 'numerada', label: 'Numerada', tipo: 'escolha', opcoes: [['nao', 'não'], ['sim', 'sim']],
        dica: 'numerar é o que permite citar a equação com \\ref{}' },
      CAMPO_ETIQUETA,
    ],
    defaults: { latex: 'x = 3', numerada: 'nao', etiqueta: '' },
    colunaPadrao: 'texto',
    trocaColuna: true,
    dicaInline: 'Clique na equação na folha para abrir o editor (MathLive). '
      + 'No texto do parágrafo também vale: $x=3$ na linha e $$x=3$$ em linha própria.',
    // \abovedisplayskip/\belowdisplayskip valem ~10pt no corpo de 10pt.
    espacos: { antes: 10, depois: 10 },
    fatias: (b, ctx) => {
      const tex = String(b.dados.latex || '').trim();
      return [{
        tipo: 'equacao', id: b.id, nome: 'Equação',
        html: htmlMatematica(tex, {
          exibicao: true,
          bloco: true,
          numero: ctx.numeros.get(b.id) || '',
          atributos: `${attr(b, blocks.equacao)} data-campo="latex"`,
        }),
        notas: [], fatiar: null,
      }];
    },
    toTeX: (b, ctx) => {
      const tex = String(b.dados.latex || '').trim();
      const etiqueta = (b.dados.etiqueta || '').trim();
      const numerada = String(b.dados.numerada || 'nao') === 'sim' || !!etiqueta;
      if (b.coluna === 'nota') return `\\sideequation{${tex}}`;
      // Numerada: ambiente `equation` do amsmath, que é quem numera e resolve
      // o `\\eqref{}`. Sem número: `\\[ \\]`, como o `$$...$$`.
      if (!numerada) return `\\[ ${tex} \\]`;
      return `\\begin{equation}${etiqueta ? `\\label{${etiqueta}}` : ''}\n  ${tex}\n\\end{equation}`;
    },
    resumo: (b) => String(b.dados.latex || '').trim(),
  },

  // --- prancha: página inteira (\pranchacodigoAbre/Fecha e \pranchafig) -----
  //
  // São DUAS páginas no `.cls`, e o campo `codigo` decide qual:
  //
  //   com código  \pranchacodigoAbre/Fecha (l.697-715) — degradê radial,
  //               \thispagestyle{empty} (sem fólio), figura em 46% da mancha à
  //               esquerda e listagem em 50% à direita; os dois minipages são
  //               [c][\textheight][c], então o conteúdo é centrado na vertical.
  //   sem código  \pranchafig (l.619-637) — papel normal, COM fólio, desenho
  //               centrado na mancha inteira, 10pt e a legenda embaixo.
  //
  // Geometria medida no PDF do próprio .cls (150 dpi), na prancha de código:
  //   coluna da figura 19,97..82,4mm  (= \pranchafigratio 0,46 da mancha, 62,56mm)
  //   vão              82,4..89,4mm   (= \hfill, 5,44mm)
  //   coluna do código 89,4..156mm    (= \pranchacoderatio 0,50, 68mm)
  //   código em \scriptsize 7pt/8,16pt, número \tiny a 6pt do texto
  //   centro da tinta: 120,06mm (figura) e 122,18mm (código) de 24..220mm
  prancha: {
    label: 'Prancha (página inteira)',
    categoria: 'prancha',
    fields: [
      { key: 'codigo', label: 'Código', tipo: 'area',
        dica: 'com código: página escura sem fólio, figura em 46% da mancha e '
          + 'listagem em 50%. Vazio: \\pranchafig — papel normal, COM fólio e o '
          + 'desenho centrado' },
      { key: 'raio', label: 'Raio do degradê', tipo: 'texto',
        dica: 'fração da ALTURA do papel — o .cls usa 0,62 (só com código)' },
      { key: 'numero', label: 'Número', tipo: 'texto',
        dica: 'ex.: 1.11 — sai em âmbar antes do título (só com código)' },
      { key: 'titulo', label: 'Título', tipo: 'texto', dica: 'só com código' },
      { key: 'imagem', label: 'Figura (URL)', tipo: 'texto' },
      { key: 'figuraLargura', label: 'Largura da figura', tipo: 'texto',
        dica: 'fração da largura disponível (0 a 1) — vira width=0.57\\linewidth no .tex' },
      { key: 'legendaFigura', label: 'Legenda da figura', tipo: 'area' },
      { key: 'credito', label: 'Crédito da figura', tipo: 'texto',
        dica: 'vazio: a legenda sai sem crédito' },
      { key: 'linguagem', label: 'Linguagem do código', tipo: 'escolha',
        opcoes: [['Julia', 'Julia'], ['Python', 'Python'], ['C', 'C'], ['sh', 'sh'],
                 ['R', 'R'], ['Matlab', 'Matlab'], ['', 'sem realce']] },
      { key: 'creditoPrograma', label: 'Crédito do programa', tipo: 'texto',
        dica: 'só com código' },
    ],
    defaults: {
      raio: '0.62',
      numero: '1.1',
      titulo: 'O que a prancha mostra',
      imagem: '',
      figuraLargura: '1',
      legendaFigura: 'O desenho à esquerda.',
      credito: 'Autoria Própria',
      linguagem: 'Julia',
      codigo: 'function curva(x)\n    return sin(x) / (1 + x^2)\nend',
      creditoPrograma: 'Autoria Própria',
    },
    colunaPadrao: 'texto',
    foraDaGrade: true,
    espacos: { antes: 0, depois: 0 },
    fatias: (b, ctx) => [{
      tipo: 'prancha', id: b.id, nome: 'Prancha',
      html: '',                    // não é desenhada em coluna: é página inteira
      prancha: {
        // \pranchacodigoAbre faz \thispagestyle{empty}: sem código é
        // \pranchafig, e aí a página é a de sempre — com fólio e papel branco.
        escuro: temCodigo(b),
        raio: String(b.dados.raio || '0.62').trim() || '0.62',
        html: htmlDaPrancha(b, ctx),
      },
      notas: [], fatiar: null,
    }],
    toTeX: (b) => toTeXDaPrancha(b),
    resumo: (b) => String(b.dados.titulo || b.dados.numero || '').trim(),
  },

  // --- tabela (NBR 14724: título acima; filetes como no exemplo do .cls) ----
  tabela: {
    categoria: 'ilustracao',
    label: 'Tabela',
    fields: [
      { key: 'legenda', label: 'Título', tipo: 'area', inline: true },
      { key: 'credito', label: 'Crédito', tipo: 'texto',
        dica: 'aceita \\citeonline{chave} — ex.: Adaptado de \\citeonline{backus1978}. Vazio: sai sem crédito' },
      CAMPO_ETIQUETA,
      { key: 'tabela', label: 'Células', tipo: 'area', inline: true,
        dica: 'uma linha por linha; células separadas por | (a primeira é o cabeçalho)' },
    ],
    defaults: {
      legenda: 'O que a tabela mostra.',
      credito: 'Autoria Própria',
      etiqueta: '',
      tabela: 'Coluna A | Coluna B\nvalor 1 | valor 2',
    },
    colunaPadrao: 'texto',
    espacos: { antes: 10, depois: 10 },
    fatias: (b, ctx) => {
      const numero = ctx.numeros.get(b.id) || '';
      const { cabecalho, linhas } = linhasDaTabela(b.dados.tabela);
      const th = cabecalho.length
        ? `<tr>${cabecalho.map((c) => `<th>${comMarcas(c, ctx, b, 'tabela')}</th>`).join('')}</tr>`
        : '';
      const corpo = linhas
        .map((l) => `<tr>${l.map((c) => `<td>${comMarcas(c, ctx, b, 'tabela')}</td>`).join('')}</tr>`)
        .join('');
      const titulo = legendaHTML(b, ctx, esc(`Tabela ${numero}`),
        paragrafos(b.dados.legenda, ctx.literal).map((t) => comMarcas(t, ctx, b, 'legenda')).join(' '));
      return [{
        tipo: 'tabela', id: b.id, nome: 'Tabela',
        html: `<figure class="tabela"${attr(b, blocks.tabela)}>${titulo}`
          + `<table class="tabela-grade"${editavel(b, 'tabela')}><thead>${th}</thead>`
          + `<tbody>${corpo}</tbody></table></figure>`,
        notas: [], fatiar: null,
      }];
    },
    toTeX: (b) => {
      const etiqueta = (b.dados.etiqueta || '').trim();
      const credito = creditoDe(b);
      const { cabecalho, linhas, colunas } = linhasDaTabela(b.dados.tabela);
      const spec = `@{}${'l'.repeat(colunas)}@{}`;
      const corpo = [cabecalho, ...linhas].filter((l) => l.length)
        .map((l) => `  ${l.map(paraLaTeX).join(' & ')} \\\\`).join('\n');
      // `\refstepcounter{table}` + `\label{}` = número dinâmico no PDF, igual
      // ao da folha; o título usa `\thetable` e vai ACIMA, como pede a ABNT.
      const complemento = credito ? ` -- ${paraLaTeX(credito)}` : '';
      return `\\par\\refstepcounter{table}${etiqueta ? `\\label{${etiqueta}}` : ''}\n`
        + `{\\justifying\\footnotesize\\color{notegray}\n`
        + ` \\noindent\\textbf{\\textit{\\uline{Tabela \\thetable}}}${complemento}\\par\n`
        + ` \\vspace{2pt}\\leftskip=0.5cm\\relax ${paraLaTeX(b.dados.legenda || '')}\\par}\n`
        + `\\begin{center}\\small\n\\begin{tabular}{${spec}}\n  \\hline\n`
        + `${corpo}\n  \\hline\n\\end{tabular}\\end{center}`;
    },
    resumo: (b, ctx) => `Tabela ${ctx.numeros.get(b.id) || ''} — ${textoSimples(b.dados.legenda).slice(0, 40)}`,
  },

  // --- referência bibliográfica (a entrada; a lista é montada no fim) ------
  referencia: {
    categoria: 'referencia',
    label: 'Referência (ABNT)',
    fields: [
      { key: 'chave', label: 'Chave', tipo: 'texto', dica: 'usada no \\cite{chave} — ex.: silva2020' },
      { key: 'autor', label: 'Autor(es)', tipo: 'texto', dica: 'SOBRENOME, Nome; outro autor depois de ;' },
      { key: 'titulo', label: 'Título', tipo: 'texto' },
      { key: 'ano', label: 'Ano', tipo: 'texto' },
      { key: 'detalhes', label: 'Local, editora, páginas, URL…', tipo: 'area' },
    ],
    defaults: {
      chave: 'chave2026',
      autor: 'SOBRENOME, Nome',
      titulo: 'Título da obra',
      ano: '2026',
      detalhes: 'Local: Editora.',
    },
    colunaPadrao: 'texto',
    espacos: { antes: 0, depois: 0 },
    // Não entra no fluxo: o paginador monta a página de Referências no fim,
    // só com as entradas CITADAS e em ordem alfabética — é o que o BibTeX faz.
    fatias: () => [],
    toTeX: () => '',
    resumo: (b) => `${b.dados.autor || ''} (${b.dados.ano || 's.d.'})`.trim(),
    foraDoFluxo: true,
  },

  // --- \begin{sidefigure} + \sidecaption (l.377-398) ----------------------
  figura: {
    categoria: 'ilustracao',
    label: 'Figura',
    fields: [
      { key: 'imagem', label: 'Imagem (URL)', tipo: 'texto', dica: 'endereço de uma imagem; vazio mostra a caixa de espera' },
      { key: 'legenda', label: 'Legenda', tipo: 'area', inline: true },
      { key: 'credito', label: 'Crédito', tipo: 'texto',
        dica: 'aceita \\citeonline{chave} — ex.: Adaptado de \\citeonline{backus1978}. Vazio: sai sem crédito' },
      CAMPO_ETIQUETA,
    ],
    defaults: { imagem: '', legenda: 'O que o desenho mostra.', credito: 'Autoria Própria', etiqueta: '' },
    colunaPadrao: 'texto',
    trocaColuna: true,
    espacos: { antes: 10, depois: 10 },
    precisaDepois: 4,          // \needspace{4\baselineskip} (l.393)
    fatias: (b, ctx) => {
      const rotulo = ctx.numeros.get(b.id) || 'Figura';
      const img = (b.dados.imagem || '').trim();
      const dentro = img
        ? `<img src="${esc(img)}" alt="${esc(textoSimples(b.dados.legenda || ''))}">`
        : '<div class="sem-imagem">(figura)</div>';
      const legenda = paragrafos(b.dados.legenda, ctx.literal)
        .map((p) => comMarcas(p, ctx, b, 'legenda'))
        .join(ctx.literal ? '\n' : ' ');
      return [{
        tipo: 'figura', id: b.id, nome: 'Figura', campoNota: 'legenda',
        html: `<figure class="figura"${attr(b, blocks.figura)}>${dentro}`
          + legendaHTML(b, ctx, esc(rotulo), legenda)
          + '</figure>',
        notas: [], fatiar: null,
      }];
    },
    toTeX: (b) => {
      const etiqueta = (b.dados.etiqueta || '').trim();
      const credito = creditoDe(b);
      const legenda = paraLaTeX(b.dados.legenda || '');
      // `\refstepcounter{figure}` + `\label{}`: é o que faz o número da figura
      // ser dinâmico no PDF, como é na folha. A legenda usa `\thefigure`.
      // Com crédito, usa o `\sidecaption` do .cls e redefine
      // `\sidecaptioncredit` (l.376), que é o crédito oficial dele. Sem
      // crédito, escreve a linha à mão para não sobrar o travessão.
      const linha = credito
        ? `  \\renewcommand{\\sidecaptioncredit}{${paraLaTeX(credito)}}\n`
          + `  \\sidecaption[Figura \\thefigure]{${legenda}}\n`
        : '  {\\justifying\\footnotesize\\color{notegray}%\n'
          + '   \\noindent\\textbf{\\textit{\\uline{Figura \\thefigure}}}\\par\n'
          + `   \\vspace{2pt}\\leftskip=\\captionlegendindent\\relax ${legenda}\\par}\n`;
      // Figura sem imagem não gera `\includegraphics{}` (que o LaTeX recusa):
      // sai só a legenda, para o documento continuar compilando.
      const imagem = String(b.dados.imagem || '').trim();
      return `\\begin{sidefigure}\n`
        + '  \\refstepcounter{figure}'
        + (etiqueta ? `\\label{${etiqueta}}` : '') + '\n'
        + (imagem ? `  \\includegraphics{${imagem}}\n` : '')
        + linha
        + '\\end{sidefigure}';
    },
    resumo: (b, ctx) => `${ctx.numeros.get(b.id) || ''} ${textoSimples(b.dados.legenda).slice(0, 40)}`,
  },
};

// A ordem da paleta é a ordem de leitura do livro (o .cls documenta nessa
// ordem): primeiro o que abre página, depois o corpo, depois os apartes.
export const ordemDaPaleta = ['capitulo', 'secao', 'paragrafo', 'lista', 'codigo', 'equacao',
  'tabela', 'figura', 'prancha', 'nota-lateral', 'citacao', 'referencia'];

/**
 * Categorias do menu lateral. A ordem aqui é a ordem das seções na paleta.
 *
 * `referencia` fica separada de propósito: não é bloco do fluxo do livro — é
 * uma entrada de bibliografia, que o paginador usa para montar a página de
 * Referências no fim. Misturá-la com parágrafo e figura faz parecer que ela
 * cai no meio do texto, e ela não cai.
 */
export const CATEGORIAS = [
  { id: 'abertura',   nome: 'Abertura' },
  { id: 'texto',      nome: 'Texto principal' },
  { id: 'ilustracao', nome: 'Figuras, tabelas e código' },
  { id: 'aparte',     nome: 'Apartes na margem' },
  { id: 'prancha',    nome: 'Pranchas (página inteira)' },
  { id: 'referencia', nome: 'Referências' },
];

/** A paleta agrupada, na ordem das categorias (categoria sem bloco sai fora). */
export function paletaPorCategoria() {
  return CATEGORIAS
    .map((cat) => ({
      ...cat,
      tipos: ordemDaPaleta.filter((t) => blocks[t] && blocks[t].categoria === cat.id),
    }))
    .filter((cat) => cat.tipos.length > 0);
}
