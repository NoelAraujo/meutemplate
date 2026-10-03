// filepath: web/src/blocks/registry.js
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
import { htmlDoQuadro, normalizarFigura } from '../math/figuras.js';
import { modeloDaTabela, gradeDaTabelaHTML, gradeDaTabelaTeX, textoQuebravelTeX } from './tabela.mjs';
import { PADRAO_CREDITO, MODELO, capacidadeDoModelo, gradeDoModelo, linhasComFigura, modeloPorId,
  novaLinhaPrancha, normalizarPrancha, recorteAtivo, repartirEmColunas, sangrarAtivo,
  vaoTeX } from './prancha.mjs';
import {
  COLUNA,
  TIPO_CAMPO,
  TIPO_BLOCO,
  TIPO_LINHA_PRANCHA,
  LINGUAGEM,
  CLASSE_CSS,
  CREDITO_PADRAO,
} from '../constants.js';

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
function comMarcas({ texto, ctx, bloco, campo, contadorMat = null }) {
  const { pedacos } = analisar(texto, ctx.contadorNotas, contadorMat || { prox: 0 });
  return html(pedacos, meio(ctx, bloco, campo));
}

/** O crédito padrão (`PADRAO_CREDITO`) e a normalização de prancha legada
 *  moram em `./prancha.mjs` (módulo puro), porque a persistência também os
 *  usa ao migrar projetos — e ela precisa rodar no Node, sem DOM.
 */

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
  const corpo = credito ? comMarcas({ texto: credito, ctx, bloco: b, campo: 'credito' }) : '';
  return `<div class="credito-programa"><span class="rotulo">${numero}</span>`
    + `<span class="travessao"> -- </span><span class="credito"${dono}>${corpo}</span></div>`;
}

/** Campo "Etiqueta" (o `\label{}` do LaTeX). Igual em figura, tabela e equação. */
const CAMPO_ETIQUETA = {
  key: 'etiqueta', label: 'Etiqueta (LaTeX)', tipo: TIPO_CAMPO.TEXTO,
  dica: 'para \\ref{} no texto — ex.: fig:curva, tab:dados, eq:energia',
};

/** Linguagens do realce (o `language=` do listings). A MESMA lista no bloco
 *  Código e na célula de código da prancha: duas listas divergiriam. */
const OPCOES_LINGUAGEM = [
  [LINGUAGEM.JULIA, 'Julia'], [LINGUAGEM.PYTHON, 'Python'], [LINGUAGEM.C, 'C'],
  [LINGUAGEM.SH, 'sh'], [LINGUAGEM.R, 'R'], [LINGUAGEM.MATLAB, 'Matlab'],
  [LINGUAGEM.SEM_REALCE, 'sem realce'],
];

// ---------------------------------------------------------------------------
// Realce de código (mesmo vocabulário de cores do listings: l.467-487)
// ---------------------------------------------------------------------------
const PALAVRAS = {
  [LINGUAGEM.JULIA]: ['function', 'end', 'for', 'in', 'if', 'else', 'elseif', 'return', 'while', 'using', 'import', 'begin', 'let', 'local', 'global', 'const', 'struct', 'mutable', 'do', 'break', 'continue', 'module', 'true', 'false', 'nothing', 'macro', 'quote', 'try', 'catch', 'finally', 'where', '@threads', '@spawn', '@time', '@elapsed', '@btime', '@benchmark', '@views', '@inbounds', '@simd', '@assert', '@sync'],
  [LINGUAGEM.PYTHON]: ['def', 'class', 'return', 'if', 'elif', 'else', 'for', 'while', 'in', 'not', 'and', 'or', 'import', 'from', 'as', 'with', 'try', 'except', 'finally', 'raise', 'pass', 'break', 'continue', 'lambda', 'yield', 'global', 'nonlocal', 'assert', 'del', 'None', 'True', 'False', 'async', 'await'],
  [LINGUAGEM.C]: ['int', 'float', 'double', 'char', 'void', 'long', 'short', 'unsigned', 'signed', 'const', 'static', 'struct', 'typedef', 'enum', 'union', 'if', 'else', 'for', 'while', 'do', 'return', 'break', 'continue', 'switch', 'case', 'default', 'sizeof', 'include', 'define', 'pragma', 'NULL', 'true', 'false', 'extern', 'register', 'volatile', 'goto'],
  [LINGUAGEM.SH]: ['if', 'then', 'else', 'elif', 'fi', 'for', 'while', 'do', 'done', 'case', 'esac', 'function', 'return', 'echo', 'export', 'local', 'set', 'unset', 'cd', 'read'],
  [LINGUAGEM.R]: ['function', 'if', 'else', 'for', 'while', 'repeat', 'break', 'next', 'return', 'in', 'TRUE', 'FALSE', 'NULL', 'NA', 'Inf', 'library', 'require'],
  [LINGUAGEM.MATLAB]: ['function', 'end', 'if', 'else', 'elseif', 'for', 'while', 'switch', 'case', 'otherwise', 'break', 'continue', 'return', 'try', 'catch', 'global', 'persistent', 'clc', 'clear', 'disp', 'zeros', 'ones', 'size', 'length'],
};
const COMENTARIO = {
  [LINGUAGEM.JULIA]: ['#'], [LINGUAGEM.PYTHON]: ['#'], [LINGUAGEM.SH]: ['#'], [LINGUAGEM.R]: ['#'],
  [LINGUAGEM.C]: ['//', '/*'], [LINGUAGEM.MATLAB]: ['%'],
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
 * Linha de legenda na convenção do .cls (l.368-378): rótulo + travessão +
 * crédito, e o texto embaixo.
 *
 * O crédito é TEXTO MARCADO: aceita `**negrito**` e, principalmente,
 * `\citeonline{chave}` — que é o que o próprio `.cls` documenta
 * ("Adaptado de \citeonline{chave}"). Vazio, o travessão some junto: quem não
 * tem crédito não fica com um " -- " órfão na legenda.
 *
 * `textoEditavel: false` é para a legenda cujo texto NÃO se escreve ali: a
 * figura da equação usa o próprio desenho da equação como legenda, e ele é
 * editado no painel do MathLive (clicando nele), não a golpes de teclado dentro
 * da legenda. O crédito continua editável na folha, como no bloco Figura.
 */
function legendaHTML({ bloco, ctx, rotulo, texto, campoLegenda = 'legenda', textoEditavel = true }) {
  const credito = creditoDe(bloco);
  const parte = credito
    ? '<span class="travessao"> -- </span>'
      + `<span class="credito"${editavel(bloco, 'credito')}>${comMarcas({ texto: credito, ctx, bloco, campo: 'credito' })}</span>`
    : `<span class="travessao"> -- </span><span class="credito"${editavel(bloco, 'credito')}></span>`;
  return `<figcaption class="legenda"><span class="rotulo">${rotulo}</span>${parte}`
    + `<span class="texto"${textoEditavel ? editavel(bloco, campoLegenda) : ''}>${texto}</span>`
    + '</figcaption>';
}

/**
 * Largura do desenho, como FRAÇÃO da coluna (0 a 1).
 *
 * Aceita `0.8`, `80%` e `80` — número acima de 1 é porcentagem, porque é assim
 * que o autor escreve ("80"). Vazio, zero ou lixo vale 1 (a coluna inteira).
 *
 * O `#4` do `\pranchacodigoAbre` é TeX livre; na prática o autor escreve
 * `\includegraphics[width=0.8\linewidth]{...}`, porque um PNG não tem tamanho
 * físico confiável (o navegador desenha 1 pixel = 1/96in, o LaTeX usa a
 * resolução declarada no arquivo). Explicitar a fração resolve os dois lados.
 */
function larguraDaFigura(dados) {
  const bruto = String(dados.figuraLargura ?? '').replace('%', '').replace(',', '.').trim();
  if (!bruto) return 1;
  const n = Number(bruto);
  if (!Number.isFinite(n) || n <= 0) return 1;
  return Math.min(n > 1 ? n / 100 : n, 1);
}

/**
 * As dimensões INTRÍNSECAS da imagem, em pixels, quando o documento as conhece.
 *
 * Sem elas o `<img>` só tem tamanho depois de carregar, e o `#medidor` mede a
 * figura com 46px (a legenda) enquanto a folha desenha 613px — a paginação
 * inteira sai errada e a última figura da página aparece cortada. Com os
 * atributos `width`/`height`, o navegador reserva a altura certa já no primeiro
 * desenho (é a mesma razão pela qual a boa prática manda escrevê-los no HTML).
 */
function medidasDaImagem(dados) {
  const largura = Math.round(Number(dados.imagemLargura) || 0);
  const altura = Math.round(Number(dados.imagemAltura) || 0);
  return largura > 0 && altura > 0 ? { largura, altura } : null;
}

/** Os atributos `width`/`height` do `<img>` (vazios em documento antigo). */
function attrMedidas(dados) {
  const m = medidasDaImagem(dados);
  return m ? ` width="${m.largura}" height="${m.altura}"` : '';
}

// (novaLinhaPrancha e normalizarPrancha estão em ./prancha.mjs — ver nota
// perto dos imports.)

const caminhoLinha = (linha, tipo, campo) => `linhas.${linha.id}.${tipo}.${campo}`;
const creditoLinha = (dados) => dados.credito === undefined ? PADRAO_CREDITO : String(dados.credito);

/** data-* que diz ao clique QUAL célula da prancha foi escolhida — é por ele
 *  que o inspetor sabe mostrar os campos daquela figura ou daquele código. */
const attrCelula = (linha, tipo) => ` data-celula-linha="${linha.id}" data-celula-tipo="${tipo}"`;

/** O desenho de uma prancha, na largura que o campo pedir. */
const mostrarTituloDaPrancha = (dados) => dados.mostrarTitulo === undefined
  ? !!String(dados.numero || dados.titulo || '').trim() : !!dados.mostrarTitulo;

function desenhoDaPrancha(imagem, largura, dados) {
  return imagem
    ? `<div class="prancha-imagem-wrap" style="width:${(largura * 100).toFixed(4)}%"><img src="${esc(imagem)}" alt=""${attrMedidas(dados || {})} onerror="this.closest('.prancha-imagem-wrap')?.classList.add('ausente')"><div class="aviso-imagem-ausente" aria-live="polite"><span class="icone-alerta">⚠</span> <span class="texto-alerta">Imagem não encontrada</span><code class="caminho-alerta">${esc(imagem)}</code></div></div>`
    : '<div class="sem-imagem">(figura)</div>';
}

/** As linhas do campo `codigo`, com o realce da linguagem e a faixa do número.
 *
 * O número da linha vive numa faixa fixa de `\pranchacodexleftmargin` (13pt)
 * com `\pranchacodenumbersep` (6pt) de respiro — ver `.codigo-escuro .ln` no
 * artbook.css. Por isso não há espaços depois do `<span>`: quem posiciona o
 * código é o `padding-left` do `pre`.
 */
function listagemDaPrancha({ bloco, ctx, linha, numero }) {
  const dados = linha.codigo;
  const campo = caminhoLinha(linha, 'codigo', 'codigo');
  const linhas = String(dados.codigo || '').replace(/\t/g, '    ').split('\n');
  while (linhas.length && linhas[linhas.length - 1].trim() === '') linhas.pop();
  return `<pre class="codigo-escuro"${editavel(bloco, campo)} data-placeholder="Digite o código aqui">`
    + linhas.map((l, k) => `<span class="ln">${k + 1}</span>`
      + (dados.linguagem ? realcar(l, dados.linguagem) : esc(l))).join('\n')
    + '</pre>'
    + `<div class="credito-programa">`
    + `<span class="rotulo">${esc(numero)}</span>`
    + `<span class="travessao"> -- </span>`
    + `<span class="credito"${editavel(bloco, caminhoLinha(linha, 'codigo', 'creditoPrograma'))}>`
    + `${dados.creditoPrograma ? comMarcas({ texto: dados.creditoPrograma, ctx, bloco, campo: caminhoLinha(linha, 'codigo', 'creditoPrograma') }) : ''}</span>`
    + '</div>';
}

// ---------------------------------------------------------------------------
// Prancha: o desenho na folha e o `.tex` correspondente
// ---------------------------------------------------------------------------

/** O `<details>` de opções de uma figura: escolher/trocar a imagem e, no modelo
 *  Livre, a largura do desenho dentro da célula. */
function opcoesDaFigura(linha, imagem, comLargura) {
  return '<details class="prancha-opcoes"><summary>imagem</summary>'
    + '<button type="button" data-prancha-act="escolher-imagem">'
    + (imagem ? 'Trocar imagem' : 'Escolher imagem') + '</button>'
    + '<input type="file" accept="image/*" hidden data-prancha-upload="'
    + esc(caminhoLinha(linha, 'figura', 'imagem')) + '">'
    + (comLargura
      ? '<label>Largura (0 a 1)<input type="text" data-prancha-key="'
        + esc(caminhoLinha(linha, 'figura', 'figuraLargura')) + '" value="'
        + esc(linha.figura.figuraLargura || '1') + '"></label>'
      : '')
    + '</details>';
}

/**
 * A célula de UMA figura da prancha.
 *
 * No modelo Livre ela leva a legenda (rótulo, crédito e texto, editáveis na
 * folha) e a largura própria; nos mockups a figura ocupa a célula inteira e a
 * legenda fica de fora — nesses modelos o que o autor quer é a disposição.
 */
function celulaDaFigura({ bloco, ctx, linha, legenda = false, largura = false }) {
  const f = linha.figura;
  const imagem = String(f.imagem || '').trim();
  const nome = esc(ctx.numeros.get(bloco.id + ':' + linha.id + ':figura') || 'Figura');
  const legendaCampo = caminhoLinha(linha, 'figura', 'legendaFigura');
  const creditoCampo = caminhoLinha(linha, 'figura', 'credito');
  const credito = creditoLinha(f);
  return '<div class="prancha-celula prancha-figura" data-id="' + bloco.id + '" data-nome="Figura"'
    + attrCelula(linha, TIPO_LINHA_PRANCHA.FIGURA) + '>'
    + '<div class="prancha-imagem">'
    + desenhoDaPrancha(imagem, legenda ? larguraDaFigura(f) : 1, f) + '</div>'
    + (legenda
      ? '<figcaption class="legenda"><span class="rotulo">' + nome + '</span>'
        + '<span class="travessao">' + (credito ? ' -- ' : '') + '</span>'
        + '<span class="credito"' + editavel(bloco, creditoCampo) + ' data-placeholder="Crédito">'
        + (credito ? comMarcas({ texto: credito, ctx, bloco, campo: creditoCampo }) : '') + '</span>'
        + '<span class="texto"' + editavel(bloco, legendaCampo) + ' data-placeholder="Digite a legenda">'
        + comMarcas({ texto: f.legendaFigura || '', ctx, bloco, campo: legendaCampo }) + '</span></figcaption>'
      : '')
    + opcoesDaFigura(linha, imagem, largura)
    + '<button type="button" class="prancha-remover" data-prancha-act="remover-figura" data-linha="'
    + linha.id + '" aria-label="Remover figura" title="Remover figura">✕</button></div>';
}

/** A célula de código da prancha — só existe no modelo Livre. */
function celulaDoCodigo(b, ctx, linha) {
  const c = linha.codigo;
  const nome = ctx.numeros.get(b.id + ':' + linha.id + ':codigo') || 'Programa';
  return '<div class="prancha-celula prancha-codigo" data-id="' + b.id + '" data-nome="Código"'
    + attrCelula(linha, TIPO_LINHA_PRANCHA.CODIGO) + '>'
    + listagemDaPrancha({ bloco: b, ctx, linha, numero: nome })
    + '<details class="prancha-opcoes"><summary>código</summary>'
    + '<label>Linguagem<select data-prancha-key="' + esc(caminhoLinha(linha, 'codigo', 'linguagem')) + '">'
    + OPCOES_LINGUAGEM
      .map(([v, rot]) => '<option value="' + v + '"' + (c.linguagem === v ? ' selected' : '') + '>'
        + rot + '</option>').join('')
    + '</select></label></details>'
    + '<button type="button" class="prancha-remover" data-prancha-act="remover-codigo" data-linha="'
    + linha.id + '" aria-label="Remover código" title="Remover código">✕</button></div>';
}

/** O corpo do modelo Livre: uma linha por vez, com figura e/ou código. */
function corpoLivreDaPrancha(b, ctx) {
  const linhas = (b.dados.linhas || []).map((linha) => {
    const figura = linha.figura ? celulaDaFigura({ bloco: b, ctx, linha, legenda: true, largura: true }) : '';
    const codigo = linha.codigo ? celulaDoCodigo(b, ctx, linha) : '';
    return '<div class="prancha-linha' + (!linha.figura || !linha.codigo ? ' prancha-linha-unica' : '')
      + '" data-id="' + b.id + '" data-nome="Linha da prancha">'
      + '<div class="prancha-linha-acoes">'
      + '<button type="button" data-prancha-act="subir" data-linha="' + linha.id + '" title="Subir linha">↑</button>'
      + '<button type="button" data-prancha-act="descer" data-linha="' + linha.id + '" title="Descer linha">↓</button>'
      + '</div>' + figura + codigo + '</div>';
  }).join('');
  return '<div class="prancha-linhas">' + linhas + '</div>';
}

/** O corpo de um modelo de grade: as figuras nos slots, na ordem de leitura.
 *  O `faixas` entra aqui com a grade que cresce (uma linha por figura). */
function corpoGradeDaPrancha(b, ctx, modelo) {
  const figuras = linhasComFigura(b.dados);
  const grade = gradeDoModelo(modelo, figuras.length);
  let k = 0;
  const linhas = grade.map((spans) => {
    const celulas = [];
    for (const span of spans) {
      const linha = figuras[k];
      if (!linha) break;
      k += 1;
      celulas.push('<div class="prancha-slot" style="grid-column: span ' + span + '">'
        + celulaDaFigura({ bloco: b, ctx, linha }) + '</div>');
    }
    return celulas.length ? '<div class="prancha-grade-linha">' + celulas.join('') + '</div>' : '';
  }).filter(Boolean).join('');
  return '<div class="prancha-grade">' + linhas + '</div>';
}

/** O corpo de um modelo de colunas: cada coluna empilha as suas figuras. */
function corpoColunasDaPrancha(b, ctx, modelo) {
  const colunas = repartirEmColunas(linhasComFigura(b.dados), modelo);
  return '<div class="prancha-colunas">' + colunas.map((linhas, i) => (
    '<div class="prancha-coluna" style="flex: ' + modelo.colunas[i] + ' 1 0">'
    + linhas.map((linha) => '<div class="prancha-slot">' + celulaDaFigura({ bloco: b, ctx, linha }) + '</div>').join('')
    + '</div>'
  )).join('') + '</div>';
}

/** O aviso das figuras que o modelo não desenha (elas continuam guardadas). */
function avisoDaCapacidade(modelo, quantas) {
  const capacidade = capacidadeDoModelo(modelo);
  if (capacidade === null || quantas <= capacidade) return '';
  return '<div class="prancha-modelo-aviso"><b>' + esc(modelo.rotulo) + '</b> desenha '
    + capacidade + ' figura(s) e a prancha tem ' + quantas + ': as que sobram ficam guardadas '
    + 'até você trocar o modelo.</div>';
}

/** O título editável na folha (opcional, em todos os modelos). */
function tituloDaPrancha(b, ctx) {
  const d = b.dados;
  if (!mostrarTituloDaPrancha(d)) return '';
  return '<div class="prancha-titulo"><span class="num"'
    + editavel(b, 'numero') + ' data-placeholder="Número">' + esc(d.numero || '') + '</span>'
    + '<span class="tit"' + editavel(b, 'titulo') + ' data-placeholder="Título da prancha">'
    + comMarcas({ texto: d.titulo || '', ctx, bloco: b, campo: 'titulo' }) + '</span>'
    + '<button type="button" class="prancha-remover-titulo" data-prancha-act="remover-titulo" aria-label="Remover título" title="Remover título">✕</button>'
    + '</div>';
}

/** Os botões de acrescentar: só o modelo Livre acrescenta código. */
function adicionarDaPrancha(modelo) {
  return modelo.tipo === 'livre'
    ? '<button type="button" data-prancha-act="adicionar-par">+ figura e código</button>'
      + '<button type="button" data-prancha-act="adicionar-figura">+ figura</button>'
      + '<button type="button" data-prancha-act="adicionar-codigo">+ código</button>'
    : '<button type="button" data-prancha-act="adicionar-figura">+ figura</button>';
}

/** O editor de UMA página de prancha — o que o paginador desenha no papel. */
function editorDaPrancha({ bloco, ctx, corpo, modelo }) {
  // O vão vira variável de CSS (as mesmas medidas do `.tex`): a grade da folha
  // usa `--prancha-vao` onde o `.cls` usa `vao`/`entrelinhas`.
  const vao = vaoTeX(bloco.dados, modelo);
  const estilo = vao && modelo.tipo !== 'livre' ? ' style="--prancha-vao:' + esc(vao) + '"' : '';
  return '<div class="prancha-editor" data-id="' + bloco.id + '" data-nome="Prancha" data-modelo="'
    + esc(modelo.id) + '"' + estilo + (recorteAtivo(bloco.dados) ? ' data-recorte="sim"' : '')
    + (sangrarAtivo(bloco.dados) ? ' data-sangrar="sim"' : '') + '>'
    + tituloDaPrancha(bloco, ctx)
    + avisoDaCapacidade(modelo, linhasComFigura(bloco.dados).length)
    + corpo
    + '<div class="prancha-adicionar">'
    + (!mostrarTituloDaPrancha(bloco.dados)
      ? '<button type="button" data-prancha-act="adicionar-titulo">+ título</button>' : '')
    + adicionarDaPrancha(modelo)
    + '</div></div>';
}

function htmlDaPrancha(b, ctx) {
  const modelo = modeloPorId(b.dados.modelo);
  const corpo = modelo.tipo === 'colunas' ? corpoColunasDaPrancha(b, ctx, modelo)
    : ['grade', 'faixas'].includes(modelo.tipo) ? corpoGradeDaPrancha(b, ctx, modelo)
      : corpoLivreDaPrancha(b, ctx);
  return editorDaPrancha({ bloco: b, ctx, corpo, modelo });
}

/**
 * UMA das metades da figura na dobra.
 *
 * A figura inteira é desenhada com o DOBRO da largura da mancha e a página
 * mostra só a sua metade (o `overflow: hidden` do CSS): a página ímpar do par
 * fica com a metade esquerda e a par com a direita — exatamente o que o `.tex`
 * recorta com `trim`+`clip`. Ver `toTeXDaDobra`.
 */
function htmlDaDobra(b, ctx, lado) {
  const linha = linhasComFigura(b.dados)[0];
  const imagem = String(linha?.figura?.imagem || '').trim();
  const desenho = imagem
    ? '<div class="prancha-dobra prancha-dobra-' + lado + '"><img src="' + esc(imagem)
      + '" alt="" onerror="this.closest(\'.prancha-dobra\')?.classList.add(\'ausente\')">'
      + '<div class="aviso-imagem-ausente" aria-live="polite"><span class="icone-alerta">⚠</span> '
      + '<span class="texto-alerta">Imagem não encontrada</span>'
      + '<code class="caminho-alerta">' + esc(imagem) + '</code></div></div>'
    : '<div class="sem-imagem">(figura)</div>';
  const celula = linha
    ? '<div class="prancha-celula prancha-figura" data-id="' + b.id + '" data-nome="Figura"'
      + attrCelula(linha, TIPO_LINHA_PRANCHA.FIGURA) + '>' + desenho
      + opcoesDaFigura(linha, imagem, false)
      + '<button type="button" class="prancha-remover" data-prancha-act="remover-figura" data-linha="'
      + linha.id + '" aria-label="Remover figura" title="Remover figura">✕</button></div>'
    : '<div class="sem-imagem">(escolha uma imagem para a dobra)</div>';
  return '<div class="prancha-editor" data-id="' + b.id + '" data-nome="Prancha" data-modelo="'
    + esc(MODELO.DOBRA) + '" data-dobra="' + lado + '">'
    + (lado === 'esquerda' ? tituloDaPrancha(b, ctx) + avisoDaCapacidade(modeloPorId(MODELO.DOBRA), linhasComFigura(b.dados).length) : '')
    + '<div class="prancha-dobra-celula">' + celula + '</div>'
    + (lado === 'esquerda'
      ? '<div class="prancha-adicionar"><button type="button" data-prancha-act="adicionar-figura">+ figura</button></div>'
      : '')
    + '</div>';
}

/** O vão entre as figuras no TeX: o literal do autor (ou do modelo) ou o
 *  `\pranchalinhasep` do livro. Vale só nos mockups — o Livre tem as proporções
 *  próprias (46%/50% com 4% de vão). */
function vaoDaPrancha(d, modelo) {
  if (modelo.tipo === 'livre') return '\\pranchalinhasep';
  return vaoTeX(d, modelo) || '\\pranchalinhasep';
}

/** O vão como fator de um `\dimexpr`: um registro entra direto, um literal
 *  precisa do `\dimexpr` para virar dimensão. */
function vaoComoFator(vao) {
  return vao.startsWith('\\') ? vao : '\\dimexpr' + vao + '\\relax';
}

/** As opções do `\begin{prancha}`: o tema, o vão e, quando a página é inteira, a
 *  sangria — que vem DEPOIS do tema, porque é ele quem define o estilo.
 *
 *  Com sangria E recorte, a altura ganha a entrelinha final: o `.cls` deixa um
 *  vão depois da última faixa, e sem essa folga as faixas fechariam a mancha
 *  (não o papel), deixando uma tira branca no pé.
 *
 *  `semEntrelinhaFinal` é da DOBRA: ela tem uma linha só e nenhuma depois, então
 *  o vão final (`\pranchalinhasep`, 18pt) não separa nada — e faz a imagem que
 *  ocupa a mancha inteira estourar a altura disponível (medido no `.tex`:
 *  570,8pt de conteúdo num quadro de 557,7pt). */
function opcoesTeXDaPrancha(d, escuro, { semEntrelinhaFinal = false } = {}) {
  const modelo = modeloPorId(d.modelo);
  const vao = vaoDaPrancha(d, modelo);
  const partes = ['tema=' + (escuro ? 'escuro' : 'claro')];
  if (vao !== '\\pranchalinhasep') partes.push('vao=' + vao, 'entrelinhas=' + vao);
  if (semEntrelinhaFinal) {
    const i = partes.findIndex((p) => p.startsWith('entrelinhas='));
    if (i >= 0) partes[i] = 'entrelinhas=0mm';
    else partes.push('entrelinhas=0mm');
  }
  if (sangrarAtivo(d)) {
    partes.push('sangrar', 'estilo=empty');
    if (recorteAtivo(d)) {
      partes.push('altura=\\dimexpr\\paperheight+' + vaoComoFator(vao) + '\\relax');
    }
  }
  return partes.join(',');
}

/** O título da prancha em TeX, sem o `center` em volta (o recorte o mede). */
function tituloTeXDaPrancha(d, escuro) {
  return escuro
    ? '\\pranchacodTitulo{' + paraLaTeX(d.numero || '') + '}{' + paraLaTeX(d.titulo || '') + '}'
    : '{\\color{mustard}\\bfseries\\small ' + paraLaTeX(d.numero || '')
      + '}\\hspace{6pt}{\\color{ink}\\bfseries\\normalsize ' + paraLaTeX(d.titulo || '') + '}';
}

/** O cabeçalho em TeX (o título da prancha), comum a todos os modelos. */
function cabecalhoTeXDaPrancha(d, escuro) {
  const temNumero = !!String(d.numero || '').trim();
  const temTitulo = !!String(d.titulo || '').trim();
  if (!mostrarTituloDaPrancha(d) || (!temNumero && !temTitulo)) return '';
  return '\\begin{center}' + tituloTeXDaPrancha(d, escuro) + '\\end{center}';
}

/** A prancha tem título para desenhar? */
function temTituloDaPrancha(d) {
  return !!cabecalhoTeXDaPrancha(d, true);
}

/**
 * As medidas do recorte, comuns à grade e às colunas.
 *
 * `\pranchagradebase` é a mancha MENOS o título (medido no `\vbox`); a altura de
 * cada faixa é `(base − n·entrelinhas)/n` — o `.cls` deixa um `\pranchalinhasep`
 * depois de CADA linha, inclusive a última. `\pranchacolunaaltura` é o que sobra
 * para a coluna (base menos a entrelinha final). O `\lineskip` do TeX some entre
 * as linhas do vbox e faria a composição passar 1pt por linha (medido).
 */
function medidasTeXDaGrade(d, escuro, n = null) {
  const partes = ['\\lineskip=0pt \\lineskiplimit=0pt'];
  const vao = vaoDaPrancha(d, modeloPorId(d.modelo));
  // Numa prancha sangrada a altura disponível é a do PAPEL, não a da mancha — e,
  // com recorte, mais o vão final (que cai fora do papel): é o que faz as faixas
  // fecharem exatamente na borda.
  const sangrar = sangrarAtivo(d);
  const disponivel = sangrar && recorteAtivo(d)
    ? '\\dimexpr\\paperheight+' + vaoComoFator(vao) + '\\relax'
    : (sangrar ? '\\paperheight' : '\\textheight');
  if (temTituloDaPrancha(d)) {
    partes.push('\\setbox\\pranchagradetitulo=\\vbox{\\begin{center}'
      + tituloTeXDaPrancha(d, escuro) + '\\end{center}}',
    '\\setlength{\\pranchagradebase}{\\dimexpr' + disponivel + '-\\ht\\pranchagradetitulo'
      + '-\\dp\\pranchagradetitulo-10pt\\relax}');
  } else {
    partes.push('\\setlength{\\pranchagradebase}{' + disponivel + '}');
  }
  partes.push('\\setlength{\\pranchacolunaaltura}{\\dimexpr\\pranchagradebase'
    + '-' + vaoComoFator(vao) + '\\relax}');
  if (n) {
    partes.push('\\setlength{\\pranchagradealtura}{\\dimexpr(\\pranchagradebase-'
      + n + vaoComoFator(vao) + ')/' + n + '\\relax}');
  }
  return partes;
}

/** O título já medido, na folha (com o mesmo vão de 10pt do `.cls`). */
function tituloMedidoTeX(d) {
  return temTituloDaPrancha(d)
    ? ['\\usebox{\\pranchagradetitulo}\\par\\vspace{10pt}'] : [];
}

/** O contador e a etiqueta da figura: é o que faz o `\ref` do texto apontar
 *  para a figura da prancha, como no bloco Figura. */
function contadorTeXDaFigura(figura) {
  const etiqueta = String(figura?.etiqueta || '').trim();
  return '\\refstepcounter{figure}' + (etiqueta ? '\\label{' + etiqueta + '}' : '');
}

/** O desenho de UMA figura nos modelos de mockup: a célula inteira, sem legenda
 *  (o autor pediu a disposição; legenda e crédito continuam guardados).
 *
 *  Com o recorte automático, a imagem COBRE a célula (`\pranchacobrir`) em vez de
 *  entrar pela largura: é o que deixa todas do mesmo tamanho. */
function celulaTeXDaFigura(linha, recorte = false) {
  const imagem = String(linha.figura?.imagem || '').trim();
  const contador = contadorTeXDaFigura(linha.figura);
  if (!imagem) return [contador];
  // A largura da célula vale no `.tex` também (antes ela só existia na folha:
  // o PDF saía sempre com `\linewidth` e o autor não tinha como diminuir).
  const largura = larguraDaFigura(linha.figura);
  const medida = largura < 1 ? `${largura}\\linewidth` : '\\linewidth';
  // Com recorte o contador vem ANTES do desenho: depois dele, o `\par` do fim da
  // célula fecharia uma segunda linha vazia e a célula ficaria 12,24pt (uma
  // entrelinha) mais alta que a faixa — medido no PDF, era o que estourava a
  // altura da linha.
  if (recorte) {
    return [contador,
      '\\centering\\pranchacobrir{' + medida + '}{\\pranchagradealtura}{' + imagem + '}'];
  }
  return ['\\centering\\includegraphics[width=' + medida + ']{' + imagem + '}', contador];
}

/** O `.tex` do modelo Livre — as linhas de figura e código de sempre. */
function toTeXDaLivre(b) {
  const d = b.dados;
  const escuro = d.tema !== 'claro';
  const partes = ['\\begin{prancha}[' + opcoesTeXDaPrancha(d, escuro) + ']'];
  const cabecalho = cabecalhoTeXDaPrancha(d, escuro);
  if (cabecalho) partes.push(cabecalho);
  for (const linha of d.linhas || []) {
    const par = !!linha.figura && !!linha.codigo;
    partes.push('\\begin{pranchalinha}[vao=' + (par ? '0.04\\linewidth' : '0pt') + ',depois=18pt]');
    if (linha.figura) {
      const f = linha.figura;
      const imagem = String(f.imagem || '').trim();
      partes.push('\\begin{pranchacelula}[largura=' + (par ? '0.46' : '1') + '\\linewidth]{'
        + (par ? 6 : 12) + '}');
      if (imagem) partes.push('\\begin{center}\\includegraphics[width=' + larguraDaFigura(f)
        + '\\linewidth]{' + imagem + '}\\end{center}');
      partes.push(contadorTeXDaFigura(f));
      const credito = creditoLinha(f).trim();
      const rotulo = 'Figura \\thefigure';
      const legenda = paraLaTeX(f.legendaFigura || '');
      if (credito === PADRAO_CREDITO) {
        partes.push(escuro
          ? '\\pranchacodLegenda{' + rotulo + '}{' + legenda + '}'
          : '\\sidecaption[' + rotulo + ']{' + legenda + '}');
      } else {
        partes.push('{\\justifying\\footnotesize\\color{' + (escuro ? 'pcmuted' : 'notegray')
          + '}\\noindent\\textbf{\\textit{\\uline{' + rotulo + '}}}'
          + (credito ? ' -- ' + paraLaTeX(credito) : '')
          + '\\par\\vspace{2pt}\\leftskip=\\captionlegendindent\\color{'
          + (escuro ? 'pctext' : 'notegray') + '}' + legenda + '\\par}');
      }
      partes.push('\\end{pranchacelula}');
    }
    if (linha.codigo) {
      const c = linha.codigo;
      partes.push('\\begin{pranchacelula}[largura=' + (par ? '0.50' : '1') + '\\linewidth]{'
        + (par ? 6 : 12) + '}');
      partes.push('\\begin{lstlisting}[style=' + (escuro ? 'pranchacode' : 'artbookcode')
        + (c.linguagem ? ',language=' + c.linguagem : '') + ']');
      partes.push(String(c.codigo || '').replace(/\t/g, '    ').replace(/\s+$/, ''));
      partes.push('\\end{lstlisting}', '\\vspace{\\pranchacodecaptionsep}', '\\refstepcounter{codigo}');
      const credito = String(c.creditoPrograma ?? PADRAO_CREDITO).trim();
      partes.push('{\\centering\\footnotesize\\color{' + (escuro ? 'pcmuted' : 'notegray')
        + '}\\textbf{\\textit{\\uline{Programa \\thecodigo}}}'
        + (credito ? ' -- ' + paraLaTeX(credito) : '') + '\\par}');
      partes.push('\\end{pranchacelula}');
    }
    partes.push('\\end{pranchalinha}');
  }
  partes.push('\\end{prancha}');
  return partes.join('\n');
}

/** O `.tex` de um modelo de grade: uma `pranchalinha` por linha do mockup.
 *  O `faixas` entra aqui com a grade que cresce (uma linha de 12 por figura). */
function toTeXDaGrade(b, modelo) {
  const d = b.dados;
  const escuro = d.tema !== 'claro';
  const figuras = linhasComFigura(d);
  const recorte = recorteAtivo(d);
  // As linhas que REALMENTE saem (sem figura não há célula) — é o `n` do
  // cálculo da altura: as que sobram ficam de fora da conta.
  const linhas = [];
  let k = 0;
  for (const spans of gradeDoModelo(modelo, figuras.length)) {
    const celulas = [];
    for (const span of spans) {
      const linha = figuras[k];
      if (!linha) break;
      k += 1;
      celulas.push({ span, linha });
    }
    if (celulas.length) linhas.push(celulas);
  }
  const partes = ['\\begin{prancha}[' + opcoesTeXDaPrancha(d, escuro) + ']'];
  if (recorte) {
    partes.push(...medidasTeXDaGrade(d, escuro, linhas.length), ...tituloMedidoTeX(d));
  } else {
    const cabecalho = cabecalhoTeXDaPrancha(d, escuro);
    if (cabecalho) partes.push(cabecalho);
  }
  for (const celulas of linhas) {
    partes.push('\\begin{pranchalinha}' + (recorte ? '[altura=\\pranchagradealtura]' : ''));
    for (const { span, linha } of celulas) {
      partes.push('\\begin{pranchacelula}{' + span + '}',
        ...celulaTeXDaFigura(linha, recorte), '\\end{pranchacelula}');
    }
    partes.push('\\end{pranchalinha}');
  }
  partes.push('\\end{prancha}');
  return partes.join('\n');
}

/**
 * O `.tex` de um modelo de colunas — as figuras empilhadas dentro de cada
 * coluna, sem alinhar as linhas entre elas (é o que o mosaico precisa e a grade
 * de linhas do `.cls` não sabe fazer sozinha).
 *
 * Sem recorte, as colunas são `minipage` lado a lado (a altura vem do conteúdo).
 * Com recorte, cada coluna é uma CÉLULA da classe com um `\vbox to` da altura da
 * mancha: o `to` é o que fixa a altura da coluna — empilhar com `\par\vspace`
 * solto somava 1pt por figura e estourava a página (medido no PDF).
 */
function toTeXDaColunas(b, modelo) {
  const d = b.dados;
  const escuro = d.tema !== 'claro';
  const colunas = repartirEmColunas(linhasComFigura(d), modelo);
  const recorte = recorteAtivo(d);
  const partes = ['\\begin{prancha}[' + opcoesTeXDaPrancha(d, escuro) + ']'];
  if (recorte) {
    partes.push(...medidasTeXDaGrade(d, escuro), ...tituloMedidoTeX(d));
    partes.push('\\begin{pranchalinha}');
    colunas.forEach((linhas, i) => {
      partes.push('\\begin{pranchacelula}{' + modelo.colunas[i] + '}');
      partes.push(...celulaTeXDaColunaRecortada(linhas, vaoDaPrancha(d, modelo)));
      partes.push('\\end{pranchacelula}');
    });
    partes.push('\\end{pranchalinha}', '\\end{prancha}');
    return partes.join('\n');
  }
  const cabecalho = cabecalhoTeXDaPrancha(d, escuro);
  if (cabecalho) partes.push(cabecalho);
  partes.push('\\begin{pranchalinha}', '\\begin{pranchacelula}{12}', '\\noindent');
  // 1,5% da mancha fica para o vão entre as colunas (o `\hfill`).
  const minipaginas = colunas.map((linhas, i) => {
    const fracao = (modelo.colunas[i] / 12 - 0.015).toFixed(3);
    const dentro = linhas.map((linha, j) => (j ? '\\par\\vspace{' + vaoDaPrancha(d, modelo) + '}\n' : '')
      + celulaTeXDaFigura(linha).join('\n')).join('\n');
    return '\\begin{minipage}[t]{' + fracao + '\\linewidth}\n' + dentro + '\n\\end{minipage}';
  });
  partes.push(minipaginas.join('\\hfill\n'));
  partes.push('\\end{pranchacelula}', '\\end{pranchalinha}', '\\end{prancha}');
  return partes.join('\n');
}

/** Uma coluna do mockup com recorte: as figuras empilhadas num `\vbox to`. */
function celulaTeXDaColunaRecortada(linhas, vao) {
  const partes = [];
  if (!linhas.length) return partes;
  const k = linhas.length;
  partes.push('\\setlength{\\pranchagradealtura}{\\dimexpr(\\pranchagradebase-'
    + k + vaoComoFator(vao) + ')/' + k + '\\relax}');
  partes.push('\\vbox to\\pranchacolunaaltura{%');
  linhas.forEach((linha, j) => {
    if (j) partes.push('\\vskip' + vao);
    partes.push('\\hbox{' + celulaTeXDaFigura(linha, true).join('') + '}%');
  });
  partes.push('\\vss}%');
  return partes;
}

/**
 * O `.tex` da figura na dobra: DUAS páginas, a ímpar com a metade esquerda da
 * imagem e a par com a direita.
 *
 * O recorte é `graphicx` puro: a imagem entra com `width=\linewidth` e o
 * `trim`+`clip` tira a metade que não é daquela página. O `trim` é medido em
 * unidades NATIVAS da imagem (bp), então a metade sai da largura natural, que o
 * `\settowidth` mede — compilado e conferido no PDF: as duas metades saem
 * exatas, sem sobra nem repetição na dobra.
 */
function toTeXDaDobra(b) {
  const d = b.dados;
  const escuro = d.tema !== 'claro';
  const figura = linhasComFigura(d)[0]?.figura;
  const imagem = String(figura?.imagem || '').trim();
  const metade = '\\the\\pranchadobrameia\\space';
  const recorte = (trim) => '\\begingroup\\edef\\pranchadobrafatiado{\\noexpand\\includegraphics'
    + '[width=\\linewidth, trim=' + trim + ', clip]{' + imagem + '}}\\pranchadobrafatiado\\endgroup';
  const partes = [];
  if (imagem) {
    // Uma medida só, compartilhada pelas duas páginas (a guarda evita
    // redefinir o comprimento quando há mais de uma prancha na dobra).
    partes.push('\\ifdefined\\pranchadobrameia\\else\\newlength{\\pranchadobrameia}\\fi',
      '\\settowidth{\\pranchadobrameia}{\\includegraphics{' + imagem + '}}',
      '\\setlength{\\pranchadobrameia}{0.5\\pranchadobrameia}');
  }
  for (const lado of ['esquerda', 'direita']) {
    const corpo = ['\\begin{prancha}[' + opcoesTeXDaPrancha(d, escuro, { semEntrelinhaFinal: true }) + ']'];
    if (lado === 'esquerda') {
      const cabecalho = cabecalhoTeXDaPrancha(d, escuro);
      if (cabecalho) corpo.push(cabecalho);
    }
    corpo.push('\\begin{pranchalinha}', '\\begin{pranchacelula}{12}');
    if (imagem) {
      corpo.push(lado === 'esquerda'
        ? recorte('0pt 0pt ' + metade + ' 0pt')     // tira a metade direita
        : recorte(metade + ' 0pt 0pt 0pt'));        // tira a metade esquerda
    }
    if (lado === 'esquerda') corpo.push(contadorTeXDaFigura(figura));
    corpo.push('\\end{pranchacelula}', '\\end{pranchalinha}', '\\end{prancha}');
    partes.push(corpo.join('\n'));
  }
  return partes.join('\n');
}

function toTeXDaPrancha(b) {
  const modelo = modeloPorId(b.dados.modelo);
  if (['grade', 'faixas'].includes(modelo.tipo)) return toTeXDaGrade(b, modelo);
  if (modelo.tipo === 'colunas') return toTeXDaColunas(b, modelo);
  if (modelo.tipo === 'dobra') return toTeXDaDobra(b);
  return toTeXDaLivre(b);
}

// ===========================================================================
// A equação COM figura (o bloco Equação quando tem `dados.figura`)
// ===========================================================================
/**
 * O gráfico toma o lugar da equação, e a EQUAÇÃO VIRA A LEGENDA da figura.
 *
 * A legenda é a MESMA das outras figuras (`legendaHTML`): rótulo "Figura N" em
 * negrito-itálico sublinhado, travessão, crédito editável na folha, e o texto
 * embaixo recuado 0,5cm. O que muda é o TEXTO: em vez de uma legenda escrita à
 * mão, é o desenho da equação — por isso ele não é editável ali (quem edita é o
 * painel do MathLive, clicando nele) e não leva o número da equação, que agora
 * é o número da figura.
 *
 * O quadro (`htmlDoQuadro`) é um espaço de altura fixa: quem desenha o Plotly
 * dentro dele é o satélite `ui/figura-plot.mjs`, DEPOIS da paginação — um
 * componente interativo não pode ser medido nem reconstruído pelo paginador.
 */
function htmlDaEquacaoComFigura({ bloco, ctx, tex, figura }) {
  const equacao = htmlMatematica(tex, {
    exibicao: true,
    bloco: false,
    atributos: `${attr(bloco, blocks.equacao)} data-campo="latex"`,
  });
  const legenda = legendaHTML({ bloco, ctx, rotulo: esc(ctx.numeros.get(bloco.id) || 'Figura'),
    texto: equacao, campoLegenda: 'latex', textoEditavel: false });
  return `<figure class="equacao-figura"${attr(bloco, blocks.equacao)}>`
    + htmlDoQuadro({ id: bloco.id, tipo: figura.tipo, tex, altura: figura.altura })
    + legenda
    + '</figure>';
}

/**
 * Ambiente de VÁRIAS LINHAS cujo irmão INTERNO é quem vive dentro de outro modo
 * matemático.
 *
 * `align*` e companhia são ambientes de EXIBIÇÃO: aninhá-los noutro ambiente de
 * equação — ou dentro de `$…$` — o amsmath recusa ("Erroneous nesting of equation
 * structures", "\begin{align*} allowed only in paragraph mode"). E é justamente
 * o que a legenda da figura (`$…$`) e o `\sideequation` (que embrulha em
 * `$\displaystyle …$`) fazem. O próprio amsmath aponta a saída: o ambiente vira
 * o seu irmão interno, `aligned`/`gathered`.
 */
const IRMAO_INTERNO = {
  align: 'aligned', 'align*': 'aligned',
  alignat: 'alignedat', 'alignat*': 'alignedat',
  flalign: 'aligned', 'flalign*': 'aligned',
  eqnarray: 'aligned', 'eqnarray*': 'aligned',
  equation: 'aligned', 'equation*': 'aligned',
  gather: 'gathered', 'gather*': 'gathered',
  multline: 'gathered', 'multline*': 'gathered',
};

/** O ambiente que envolve TODO o tex, ou null (`\begin{matrix}` NÃO conta: ele
 *  já vive em modo matemático e pode ser aninhado). */
function ambienteDeExibicao(tex) {
  const m = /^\s*\\begin\{([a-zA-Z]+\*?)\}([\s\S]*)\\end\{\1\}\s*$/.exec(tex);
  if (!m || !IRMAO_INTERNO[m[1]]) return null;
  return { nome: m[1], corpo: m[2] };
}

/**
 * O tex pronto para ir DENTRO de outro modo matemático (`$…$`, `\sideequation`).
 * Fórmula solta sai como está; ambiente de exibição vira o irmão interno.
 */
function equacaoEmModoMatematico(tex) {
  const env = ambienteDeExibicao(tex);
  if (!env) return tex;
  const interno = IRMAO_INTERNO[env.nome];
  return `\\begin{${interno}}${env.corpo}\\end{${interno}}`;
}

/**
 * O tex da equação como BLOCO (o caminho sem figura). Ambiente de várias linhas
 * já é display por si: sai como está, sem `\[ … \]` em volta (que o aninharia).
 * Se o autor numerou e o ambiente é uma variante com `*`, o `*` sai — é ele que
 * impede a numeração — e a etiqueta entra logo depois do `\begin`.
 */
function equacaoComoBloco(tex, { numerada, etiqueta }) {
  const env = ambienteDeExibicao(tex);
  if (env) {
    const nome = numerada && env.nome.endsWith('*') ? env.nome.slice(0, -1) : env.nome;
    const corpo = nome === env.nome ? tex : `\\begin{${nome}}${env.corpo}\\end{${nome}}`;
    if (!numerada || !etiqueta) return corpo;
    return corpo.replace(`\\begin{${nome}}`, `\\begin{${nome}}\\label{${etiqueta}}`);
  }
  // Numerada: ambiente `equation` do amsmath, que é quem numera e resolve o
  // `\eqref{}`. Sem número: `\[ … \]`, como o `$$…$$`.
  if (!numerada) return `\\[ ${tex} \\]`;
  return `\\begin{equation}${etiqueta ? `\\label{${etiqueta}}` : ''}\n  ${tex}\n\\end{equation}`;
}
/**
 * O `.tex` do bloco Equação COM figura: o PNG no lugar da equação, a equação na
 * legenda e o bloco na contagem das FIGURAS — a mesma convenção que a folha
 * desenha (e a mesma do bloco Figura: `sidefigure` + `\sidecaption`).
 *
 * A equação entra na legenda como `$\displaystyle …$` porque é assim que ela
 * aparece embaixo do gráfico na folha (display math, mas dentro do texto da
 * legenda). E, enquanto houver figura, `numerada` não vale: quem numera é a
 * figura — é a assimetria que existia entre a tela e o PDF que deixou de
 * existir aqui.
 */
function toTeXDaEquacaoComFigura({ bloco, tex, etiqueta, png }) {
  const credito = creditoDe(bloco);
  const legenda = `$\\displaystyle ${equacaoEmModoMatematico(tex)}$`;
  const linha = credito
    ? `  \\renewcommand{\\sidecaptioncredit}{${paraLaTeX(credito)}}\n`
      + `  \\sidecaption[Figura \\thefigure]{${legenda}}\n`
    : '  {\\justifying\\footnotesize\\color{notegray}%\n'
      + '   \\noindent\\textbf{\\textit{\\uline{Figura \\thefigure}}}\\par\n'
      + `   \\vspace{2pt}\\leftskip=\\captionlegendindent\\relax ${legenda}\\par}\n`;
  return `\\begin{sidefigure}\n`
    + '  \\refstepcounter{figure}' + (etiqueta ? `\\label{${etiqueta}}` : '') + '\n'
    + `  \\includegraphics[width=\\linewidth]{${png}}\n`
    + linha
    + '\\end{sidefigure}';
}

// ===========================================================================
// Os blocos
// ===========================================================================
export const blocks = {

  // --- \chapterhead (l.914-918) — fora do fluxo, abre página ---------------
  capitulo: {
    label: 'Cabeçalho de capítulo',
    categoria: 'abertura',
    fields: [
      { key: 'numero',  label: 'Número',  tipo: TIPO_CAMPO.TEXTO, inline: true },
      { key: 'prefixo', label: 'Prefixo das seções', tipo: TIPO_CAMPO.TEXTO,
        dica: 'vazio = número escrito no capítulo; sem número, a ordem do livro (1, 2, …)' },
      { key: 'titulo',  label: 'Título',  tipo: TIPO_CAMPO.TEXTO, inline: true },
    ],
    defaults: { numero: '', prefixo: '', titulo: 'Novo capítulo' },
    colunaPadrao: COLUNA.TEXTO,
    espacos: { antes: 0, depois: 0 },
    fatias: (b, ctx) => [{
      tipo: TIPO_BLOCO.CAPITULO, id: b.id, nome: 'Cabeçalho de capítulo',
      html: `<header class="capitulo"${attr(b, blocks.capitulo)}>`
        + `<span class="num"${editavel(b, 'numero')}>${esc(ctx.numeros.get(b.id) || b.dados.numero || '')}</span>`
        + `<span class="tit"${editavel(b, 'titulo')}>`
        + `${comMarcas({ texto: b.dados.titulo, ctx, bloco: b, campo: 'titulo' })}</span></header>`,
      notas: [], fatiar: null,
    }],
    toTeX: (b, ctx) => `\\clearpage\n\\chapterhead{${ctx.numeros.get(b.id) || b.dados.numero || ''}}`
      + `{${paraLaTeX(b.dados.titulo || '')}}`,
    resumo: (b) => b.dados.titulo,
  },

  // --- \subheading (l.936-943) --------------------------------------------
  secao: {
    categoria: 'texto',
    label: 'Seção',
    fields: [
      { key: 'titulo', label: 'Título', tipo: TIPO_CAMPO.TEXTO },
    ],
    defaults: { titulo: 'Nova seção' },
    colunaPadrao: COLUNA.TEXTO,
    // MEDIDO no PDF: última linha do parágrafo -> título = 23,05pt de linha de
    // base a linha de base (12,24 da entrelinha + 10,8 de vão). A régua fica a
    // 3,5pt da linha de base e o texto seguinte começa 17,35pt depois dela.
    espacos: { antes: 11, depois: 6.6 },
    // \needspace{10\baselineskip} (l.937): o título tem de arrastar consigo
    // as 10 linhas seguintes, senão muda de página.
    precisaDepois: 10,
    fatias: (b, ctx) => [{
      tipo: TIPO_BLOCO.SECAO, id: b.id, nome: 'Seção',
      html: `<header class="secao"${attr(b, blocks.secao)}>`
        + `<span class="num">${esc(ctx.numeros.get(b.id) || '')}</span>`
        + `<span class="tit"${editavel(b, 'titulo')}>`
        + `${comMarcas({ texto: b.dados.titulo, ctx, bloco: b, campo: 'titulo' })}</span></header>`,
      notas: [], fatiar: null,
    }],
    toTeX: (b, ctx) => `\\subheading{${ctx.numeros.get(b.id) || ''}}{${paraLaTeX(b.dados.titulo || '')}}`,
    resumo: (b, ctx) => `${ctx.numeros.get(b.id) || ''} ${b.dados.titulo}`,
  },

  // --- parágrafo do corpo: divisível entre páginas ------------------------
  paragrafo: {
    categoria: 'texto',
    label: 'Parágrafo',
    fields: [{ key: 'texto', label: 'Texto', tipo: TIPO_CAMPO.AREA, inline: true }],
    defaults: { texto: 'Escreva aqui. Uma linha em branco começa outro parágrafo.' },
    colunaPadrao: COLUNA.TEXTO,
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
          base: {
            tipo: TIPO_BLOCO.PARAGRAFO, id: b.id, nome: 'Parágrafo',
            atributos: `${attr(b, blocks.paragrafo)}${editavel(b, 'texto')}`,
            classe: ctx.literal ? 'par par-literal' : 'par',
            campoNota: 'texto', ctx: meio(ctx, b, 'texto'),
          },
          itens, de: 0, ate: itens.length, continua: false,
        });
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
      { key: 'itens', label: 'Itens', tipo: TIPO_CAMPO.AREA, inline: true },
      { key: 'marcada', label: 'Marcadores', tipo: TIPO_CAMPO.ESCOLHA, opcoes: [['sim', '• marcadores'], ['nao', '1. numerada']] },
    ],
    defaults: { itens: 'Primeiro item\nSegundo item', marcada: 'sim' },
    colunaPadrao: COLUNA.TEXTO,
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
        base: {
          tipo: TIPO_BLOCO.LISTA, id: b.id, nome: 'Lista',
          atributos: `${attr(b, blocks.lista)}${editavel(b, 'itens')}`,
          campoNota: 'itens',
          ordenada: b.dados.marcada === 'nao',
        },
        itens, de: 0, ate: itens.length,
      })];
    },
    toTeX: (b) => {
      const amb = b.dados.marcada === 'nao' ? 'enumerate' : 'itemize';
      const itens = String(b.dados.itens || '').split('\n').filter(Boolean)
        .map((i) => `  \\item ${paraLaTeX(i)}`).join('\n');
      return `\\begin{${amb}}\n${itens}\n\\end{${amb}}`;
    },
    resumo: (b) => `${String(b.dados.itens || '').split('\n').filter(Boolean).length} item(ns)`,
  },

  // --- \begin{sideblock} (l.337-350) — aceita as duas colunas ------------
  'nota-lateral': {
    label: 'Nota lateral',
    categoria: 'aparte',
    fields: [
      { key: 'titulo', label: 'Título (opcional)', tipo: TIPO_CAMPO.TEXTO, inline: true },
      { key: 'corpo', label: 'Conteúdo', tipo: TIPO_CAMPO.AREA, inline: true },
    ],
    defaults: { titulo: 'Observação', corpo: 'Conteúdo da nota lateral.' },
    colunaPadrao: COLUNA.NOTA,
    trocaColuna: true,
    // MEDIDO: nota->nota = 23,7pt de linha de base (8,74 da entrelinha + 15);
    // parágrafo->nota = 15,6pt (10,44 + 5,2) -> "antes" 6pt.
    espacos: { antes: 6, depois: 15 },
    precisaDepois: 3,          // \needspace{3\baselineskip} (l.339)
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
        tipo: TIPO_BLOCO.NOTA_LATERAL, id: b.id, nome: 'Nota lateral',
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

  // --- \begin{pullquote} + \quoteauthor (l.297-300) -----------------------
  citacao: {
    categoria: 'aparte',
    label: 'Citação destacada',
    fields: [
      { key: 'texto', label: 'Citação', tipo: TIPO_CAMPO.AREA, inline: true },
      { key: 'autor', label: 'Autor', tipo: TIPO_CAMPO.TEXTO, inline: true },
    ],
    defaults: { texto: 'A frase que merece destaque.', autor: 'Autoria Própria' },
    colunaPadrao: COLUNA.NOTA,
    trocaColuna: true,
    espacos: { antes: 6, depois: 6 },
    precisaDepois: 4,          // \needspace{4\baselineskip} (l.298)
    fatias: (b, ctx) => [{
      tipo: TIPO_BLOCO.CITACAO, id: b.id, nome: 'Citação destacada', campoNota: 'texto',
      html: `<blockquote class="citacao"${attr(b, blocks.citacao)}>`
        + `<div class="texto"${editavel(b, 'texto')}>`
        + `${comMarcas({ texto: b.dados.texto, ctx, bloco: b, campo: 'texto' })}</div>`
        + (b.dados.autor ? `<div class="autor"${editavel(b, 'autor')}>${esc(b.dados.autor)}</div>` : '')
        + '</blockquote>',
      notas: [], fatiar: null,
    }],
    toTeX: (b) => `\\begin{pullquote}\n${paraLaTeX(b.dados.texto)}\n\\end{pullquote}\n`
      + `\\quoteauthor{${paraLaTeX(b.dados.autor || '')}}`,
    resumo: (b) => textoSimples(b.dados.texto).slice(0, 50),
  },

  // --- cartão de código (l.467-527) ---------------------------------------
  codigo: {
    categoria: 'ilustracao',
    label: 'Código',
    fields: [
      { key: 'linguagem', label: 'Linguagem', tipo: TIPO_CAMPO.ESCOLHA, opcoes: OPCOES_LINGUAGEM },
      { key: 'titulo', label: 'Título (opcional)', tipo: TIPO_CAMPO.TEXTO },
      { key: 'credito', label: 'Crédito', tipo: TIPO_CAMPO.TEXTO,
        dica: 'aceita \\citeonline{chave} — ex.: Adaptado de \\citeonline{backus1978}. Vazio: sai sem crédito' },
      { key: 'quebra', label: 'Quebrar linhas longas', tipo: TIPO_CAMPO.ESCOLHA,
        opcoes: [['sim', 'sim'], ['nao', 'não (rola na horizontal)']],
        dica: 'o .cls já usa breaklines=true nas duas listagens: sim é o fiel ao PDF' },
      { key: 'codigo', label: 'Código', tipo: TIPO_CAMPO.AREA },
    ],
    defaults: { linguagem: LINGUAGEM.JULIA, titulo: '', credito: CREDITO_PADRAO, quebra: 'sim',
      codigo: 'function soma(a, b)\n    return a + b\nend' },
    colunaPadrao: COLUNA.TEXTO,
    trocaColuna: true,
    // o .cls: before = \addvspace{6pt} + \needspace{6\baselineskip}, after 6pt
    espacos: { antes: 6, depois: 6 },
    precisaDepois: 6,          // \needspace{6\baselineskip} (l.516)
    fatias: (b, ctx) => {
      const linguagem = b.dados.linguagem || '';
      const linhas = String(b.dados.codigo || '').replace(/\t/g, '    ').split('\n');
      while (linhas.length && linhas[linhas.length - 1].trim() === '') linhas.pop();
      if (!linhas.length) return [];
      const realcadas = linhas.map((l) => (linguagem ? realcar(l, linguagem) : esc(l)));
      return [fatiaDeLinhas({
        base: {
          tipo: TIPO_BLOCO.CODIGO, id: b.id, nome: 'Código',
          atributos: attr(b, blocks.codigo),
          editavel: editavel(b, 'codigo'),
          campoNota: 'codigo',
          // `breaklines=true` nas duas listagens do .cls: quebrar é o padrão fiel.
          quebra: String(b.dados.quebra || 'sim') !== 'nao',
          titulo: b.dados.titulo ? esc(b.dados.titulo) : '',
          credito: creditoDoPrograma(b, ctx),
        },
        linhas: realcadas, de: 0, ate: realcadas.length,
      })];
    },
    toTeX: (b) => {
      const lang = b.dados.linguagem ? `[${b.dados.linguagem}]` : '';
      const credito = creditoDe(b);
      // O crédito "Programa N" usa o contador `codigo` do .cls (l.452), o mesmo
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
      { key: 'latex', label: 'LaTeX', tipo: TIPO_CAMPO.AREA, inline: true },
      // A figura TOMA O LUGAR da equação na folha, e a equação vira a legenda
      // dela — por isso o campo vem logo depois do LaTeX, e não no fim.
      { key: 'figura', label: 'Figura (Plotly)', tipo: TIPO_CAMPO.FIGURA,
        dica: 'a equação vira legenda da figura; na exportação o gráfico vira imagem e o .tex o leva' },
      { key: 'numerada', label: 'Numerada', tipo: TIPO_CAMPO.ESCOLHA, opcoes: [['nao', 'não'], ['sim', 'sim']],
        dica: 'numerar é o que permite citar a equação com \\ref{}; com figura quem numera é a figura' },
      CAMPO_ETIQUETA,
    ],
    defaults: { latex: 'x = 3', numerada: 'nao', etiqueta: '' },
    colunaPadrao: COLUNA.TEXTO,
    trocaColuna: true,
    dicaInline: 'Clique na equação na folha para abrir o editor (MathLive). '
      + 'No texto do parágrafo também vale: $x=3$ na linha e $$x=3$$ em linha própria.',
    // \abovedisplayskip/\belowdisplayskip valem ~10pt no corpo de 10pt.
    espacos: { antes: 10, depois: 10 },
    fatias: (b, ctx) => {
      const tex = String(b.dados.latex || '').trim();
      const figura = normalizarFigura(b.dados.figura);
      return [{
        tipo: TIPO_BLOCO.EQUACAO, id: b.id, nome: 'Equação',
        html: figura
          ? htmlDaEquacaoComFigura({ bloco: b, ctx, tex, figura })
          : htmlMatematica(tex, {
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
      // Com figura, quem manda é a FIGURA: o PNG gerado na exportação entra no
      // lugar da equação e a equação vira a legenda — o mesmo que a folha
      // desenha. Sem o PNG (exportação sem o motor, ou uma equação que deixou de
      // ser plotável), cai no comportamento de sempre: a equação.
      const png = normalizarFigura(b.dados.figura)
        ? String(b.dados.figuraPng?.caminho || '').trim() : '';
      if (png) return toTeXDaEquacaoComFigura({ bloco: b, tex, etiqueta, png });
      if (b.coluna === COLUNA.NOTA) return `\\sideequation{${equacaoEmModoMatematico(tex)}}`;
      return equacaoComoBloco(tex, { numerada, etiqueta });
    },
    resumo: (b) => String(b.dados.latex || '').trim(),
  },

  // Prancha: a página inteira, em modelo livre (linhas de figura e código) ou
  // num dos mockups de figura (grade, colunas, figura na dobra).
  prancha: {
    label: 'Prancha (página inteira)',
    categoria: 'prancha',
    fields: [
      { key: 'modelo', label: 'Modelo da página', tipo: 'modelos',
        dica: 'o mockup distribui as figuras na mancha; "Livre" são as linhas de figura e código' },
      { key: 'recorte', label: 'Recortar para preencher a célula', tipo: 'alternancia',
        dica: 'corta o excesso de cada figura para todas ficarem do mesmo tamanho (os mockups de grade e de colunas)' },
      { key: 'vao', label: 'Vão entre as figuras', tipo: TIPO_CAMPO.TEXTO,
        dica: 'em mm (ex.: 2); vazio = o padrão do livro (4mm na horizontal, 18pt entre linhas). Vale nos mockups de figura' },
      { key: 'sangrar', label: 'Sangrar na página inteira', tipo: 'alternancia',
        dica: 'o conteúdo ocupa o papel todo (176×240mm), por baixo das margens da mancha — a página sai sem fólio' },
      { key: 'tema', label: 'Fundo da página', tipo: TIPO_CAMPO.ESCOLHA,
        opcoes: [['escuro', 'degradê escuro'], ['claro', 'branco']] },
    ],
    /**
     * Campos de UMA célula (figura ou código) da prancha. É o que o inspetor
     * mostra quando o clique cai dentro de uma célula — a `key` é relativa à
     * célula, e o inspetor monta o caminho `linhas.<id>.<tipo>.<key>`.
     */
    camposCelula: {
      [TIPO_LINHA_PRANCHA.FIGURA]: [
        { key: 'imagem', label: 'Imagem', tipo: 'arquivo', dica: 'escolha uma imagem do computador' },
        { key: 'legendaFigura', label: 'Legenda', tipo: TIPO_CAMPO.AREA, inline: true },
        { key: 'figuraLargura', label: 'Largura do desenho (% da célula)', tipo: TIPO_CAMPO.TEXTO,
          dica: 'ex.: 50 (ou 0.5) para a metade da célula. Vazio = o tamanho do arquivo, '
            + 'limitado à célula; o valor nunca aumenta a imagem' },
        { key: 'credito', label: 'Crédito', tipo: TIPO_CAMPO.TEXTO,
          dica: 'aceita \\citeonline{chave}. Vazio: sai sem crédito' },
        CAMPO_ETIQUETA,
      ],
      [TIPO_LINHA_PRANCHA.CODIGO]: [
        { key: 'linguagem', label: 'Linguagem', tipo: TIPO_CAMPO.ESCOLHA, opcoes: OPCOES_LINGUAGEM },
        { key: 'codigo', label: 'Código', tipo: TIPO_CAMPO.AREA, inline: true },
        { key: 'creditoPrograma', label: 'Crédito do programa', tipo: TIPO_CAMPO.TEXTO,
          dica: 'aceita \\citeonline{chave}. Vazio: sai sem crédito' },
      ],
    },
    dicaInline: 'Escreva legendas, créditos e código na própria página. Use + título se precisar de cabeçalho. Os outros botões acrescentam ou removem linhas; abra “imagem” para escolher um arquivo e ajustar a largura, ou “código” para escolher a linguagem. Clique numa célula para editar só ela no painel da direita. No painel, o Modelo da página troca as linhas por um mockup que distribui as figuras na mancha.',
    defaults: {
      modelo: MODELO.LIVRE,
      recorte: false,
      sangrar: false,
      vao: '',
      tema: 'escuro',
      mostrarTitulo: false,
      numero: '',
      titulo: '',
      linhas: [{
        id: 'l0',
        figura: { imagem: '', figuraLargura: '1', legendaFigura: 'O desenho à esquerda.',
          credito: CREDITO_PADRAO, etiqueta: '' },
        codigo: { linguagem: LINGUAGEM.JULIA, codigo: 'function curva(x)\n    return sin(x) / (1 + x^2)\nend',
          creditoPrograma: CREDITO_PADRAO },
      }],
    },
    colunaPadrao: COLUNA.TEXTO,
    foraDaGrade: true,
    espacos: { antes: 0, depois: 0 },
    /**
     * A prancha vira uma folha inteira (`p.prancha`). O modelo da dobra vira
     * DUAS: uma ímpar (metade esquerda da figura) e a par seguinte (a direita),
     * como o par de páginas do livro — cada uma com o seu `dobra`.
     */
    fatias: (b, ctx) => {
      const base = { tipo: TIPO_BLOCO.PRANCHA, id: b.id, nome: 'Prancha', html: '', notas: [], fatiar: null };
      const escuro = b.dados.tema !== 'claro';
      const sangrar = sangrarAtivo(b.dados);
      const modelo = modeloPorId(b.dados.modelo);
      if (modelo.tipo === 'dobra') {
        return ['esquerda', 'direita'].map((lado) => ({
          ...base,
          prancha: { escuro, raio: '0.62', sangrar, dobra: lado, html: htmlDaDobra(b, ctx, lado) },
        }));
      }
      return [{ ...base, prancha: { escuro, raio: '0.62', sangrar, html: htmlDaPrancha(b, ctx) } }];
    },
    toTeX: (b) => toTeXDaPrancha(b),
    resumo: (b) => String(b.dados.titulo || b.dados.numero || '').trim(),
  },

  // --- tabela: legenda abaixo; filetes como no exemplo do .cls) --------------
  tabela: {
    categoria: 'ilustracao',
    label: 'Tabela',
    fields: [
      { key: 'legenda', label: 'Legenda', tipo: TIPO_CAMPO.AREA, inline: true },
      { key: 'credito', label: 'Crédito', tipo: TIPO_CAMPO.TEXTO,
        dica: 'aceita \\citeonline{chave} — ex.: Adaptado de \\citeonline{backus1978}. Vazio: sai sem crédito' },
      CAMPO_ETIQUETA,
      { key: 'listrada', label: 'Linhas listradas (amarelo claro)', tipo: 'alternancia' },
    ],
    dicaInline: 'Clique numa célula para escrever. A primeira linha é o cabeçalho. Os botões acima inserem ou removem linhas e colunas junto da célula selecionada.',
    defaults: {
      legenda: 'O que a tabela mostra.',
      credito: CREDITO_PADRAO,
      etiqueta: '',
      listrada: false,
      tabela: { linhas: [['Coluna A', 'Coluna B'], ['valor 1', 'valor 2']] },
    },
    colunaPadrao: COLUNA.TEXTO,
    espacos: { antes: 10, depois: 10 },
    fatias: (b, ctx) => {
      const numero = ctx.numeros.get(b.id) || '';
      const { linhas } = modeloDaTabela(b.dados.tabela);
      const colunas = linhas[0].length;
      const grade = gradeDaTabelaHTML(b.dados.tabela,
        (celula) => comMarcas({ texto: celula, ctx, bloco: b, campo: 'tabela' }),
        (i, j) => `${editavel(b, 'tabela')} data-tabela-celula data-tabela-linha="${i}" data-tabela-coluna="${j}"`,
        !!b.dados.listrada);
      const legenda = legendaHTML({ bloco: b, ctx, rotulo: esc(`Tabela ${numero}`),
        texto: paragrafos(b.dados.legenda, ctx.literal).map((t) => comMarcas({ texto: t, ctx, bloco: b, campo: 'legenda' })).join(' ') });
      const acoes = '<div class="tabela-acoes" role="group" aria-label="Editar estrutura da tabela">'
        + '<span class="tabela-acoes-grupo">linhas '
        + '<button type="button" data-tabela-act="adicionar-linha" title="Inserir linha abaixo da célula selecionada" aria-label="Inserir linha abaixo">+</button>'
        + '<button type="button" data-tabela-act="remover-linha" title="Remover linha da célula selecionada" aria-label="Remover linha"'
        + (linhas.length > 1 ? '' : ' disabled') + '>✕</button></span>'
        + '<span class="tabela-acoes-grupo">colunas '
        + '<button type="button" data-tabela-act="adicionar-coluna" title="Inserir coluna à direita da célula selecionada" aria-label="Inserir coluna à direita">+</button>'
        + '<button type="button" data-tabela-act="remover-coluna" title="Remover coluna da célula selecionada" aria-label="Remover coluna"'
        + (colunas > 1 ? '' : ' disabled') + '>✕</button></span></div>';
      return [{
        tipo: TIPO_BLOCO.TABELA, id: b.id, nome: 'Tabela',
        html: `<figure class="tabela"${attr(b, blocks.tabela)}>${acoes}`
          + grade + `${legenda}</figure>`,
        notas: [], fatiar: null,
      }];
    },
    toTeX: (b) => {
      const etiqueta = (b.dados.etiqueta || '').trim();
      const credito = creditoDe(b);
      const { especificacao, corpo } = gradeDaTabelaTeX(b.dados.tabela,
        (celula) => paraLaTeX(celula, textoQuebravelTeX), !!b.dados.listrada);
      // `\refstepcounter{table}` + `\label{}` = número dinâmico no PDF, igual
      // ao da folha; rótulo e legenda vêm abaixo do tabular.
      const complemento = credito ? ` -- ${paraLaTeX(credito)}` : '';
      return `\\par\\refstepcounter{table}${etiqueta ? `\\label{${etiqueta}}` : ''}\n`
        + `\\begin{center}\\small\n\\begin{tabular}{${especificacao}}\n  \\hline\n`
        + `${corpo}\n  \\hline\n\\end{tabular}\\end{center}\n`
        + `{\\justifying\\footnotesize\\color{notegray}\n`
        + ` \\noindent\\textbf{\\textit{\\uline{Tabela \\thetable}}}${complemento}\\par\n`
        + ` \\vspace{2pt}\\leftskip=0.5cm\\relax ${paraLaTeX(b.dados.legenda || '')}\\par}`;
    },
    resumo: (b, ctx) => `Tabela ${ctx.numeros.get(b.id) || ''} — ${textoSimples(b.dados.legenda).slice(0, 40)}`,
  },

  // --- referência bibliográfica (a entrada; a lista é montada no fim) ------
  referencia: {
    categoria: 'referencia',
    label: 'Referência (ABNT)',
    fields: [
      { key: 'bibtex', label: 'Entrada BibTeX', tipo: TIPO_CAMPO.AREA,
        dica: 'Cole a entrada completa. A chave, autoria, título, ano e dados editoriais são reconhecidos automaticamente.' },
    ],
    defaults: {
      bibtex: '@book{chave2026,\n  author    = {SOBRENOME, Nome},\n  title     = {Título da obra},\n  year      = {2026},\n  address   = {Local},\n  publisher = {Editora}\n}',
      // Campos derivados mantêm projetos e citações antigas compatíveis.
      chave: 'chave2026',
      autor: 'SOBRENOME, Nome',
      titulo: 'Título da obra',
      ano: '2026',
      detalhes: 'Local: Editora.',
    },
    colunaPadrao: COLUNA.TEXTO,
    espacos: { antes: 0, depois: 0 },
    // Não entra no fluxo: o paginador monta a página de Referências no fim,
    // só com as entradas CITADAS e em ordem alfabética — é o que o BibTeX faz.
    fatias: () => [],
    toTeX: () => '',
    resumo: (b) => `${b.dados.autor || ''} (${b.dados.ano || 's.d.'})`.trim(),
    foraDoFluxo: true,
  },

  // --- \begin{sidefigure} + \sidecaption (l.368-389) ----------------------
  figura: {
    categoria: 'ilustracao',
    label: 'Figura',
    fields: [
      { key: 'imagem', label: 'Imagem', tipo: 'arquivo', dica: 'escolha uma imagem do computador' },
      { key: 'figuraLargura', label: 'Largura do desenho (% da coluna)', tipo: TIPO_CAMPO.TEXTO,
        dica: 'ex.: 50 (ou 0.5) para a metade da coluna. Vazio = o tamanho do arquivo, '
          + 'limitado à coluna; o valor nunca aumenta a imagem' },
      { key: 'legenda', label: 'Legenda', tipo: TIPO_CAMPO.AREA, inline: true },
      { key: 'credito', label: 'Crédito', tipo: TIPO_CAMPO.TEXTO,
        dica: 'aceita \\citeonline{chave} — ex.: Adaptado de \\citeonline{backus1978}. Vazio: sai sem crédito' },
      CAMPO_ETIQUETA,
    ],
    defaults: { imagem: '', figuraLargura: '', legenda: 'O que o desenho mostra.',
      credito: CREDITO_PADRAO, etiqueta: '' },
    colunaPadrao: COLUNA.TEXTO,
    trocaColuna: true,
    espacos: { antes: 10, depois: 10 },
    precisaDepois: 4,          // \needspace{4\baselineskip} (l.384)
    fatias: (b, ctx) => {
      const rotulo = ctx.numeros.get(b.id) || 'Figura';
      const img = (b.dados.imagem || '').trim();
      // A largura é um TETO (`max-width`), e não uma largura fixa: assim uma
      // imagem menor que a coluna não é esticada — o campo só diminui.
      const largura = larguraDaFigura(b.dados);
      const estilo = largura < 1 ? ` style="max-width:${(largura * 100).toFixed(4)}%"` : '';
      const dentro = img
        ? `<div class="figura-imagem-wrap"${estilo}><img src="${esc(img)}" alt="${esc(textoSimples(b.dados.legenda || ''))}"${attrMedidas(b.dados)} onerror="this.closest('.figura-imagem-wrap')?.classList.add('ausente')"><div class="aviso-imagem-ausente" aria-live="polite"><span class="icone-alerta">⚠</span> <span class="texto-alerta">Imagem não encontrada</span><code class="caminho-alerta">${esc(img)}</code></div></div>`
        : '<div class="sem-imagem">(figura)</div>';
      const legenda = paragrafos(b.dados.legenda, ctx.literal)
        .map((p) => comMarcas({ texto: p, ctx, bloco: b, campo: 'legenda' }))
        .join(ctx.literal ? '\n' : ' ');
      return [{
        tipo: TIPO_BLOCO.FIGURA, id: b.id, nome: 'Figura', campoNota: 'legenda',
        html: `<figure class="figura"${attr(b, blocks.figura)}>${dentro}`
          + legendaHTML({ bloco: b, ctx, rotulo: esc(rotulo), texto: legenda })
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
      // `\sidecaptioncredit` (l.367), que é o crédito oficial dele. Sem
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
      // A fração só aparece quando o autor DIMINUIU a figura: sem ela o `.tex`
      // segue com o `\includegraphics{}` de sempre (o tamanho do arquivo), e o
      // documento que já existia continua saindo igual.
      const largura = larguraDaFigura(b.dados);
      const opcao = largura < 1 ? `[width=${largura}\\linewidth]` : '';
      return `\\begin{sidefigure}\n`
        + '  \\refstepcounter{figure}'
        + (etiqueta ? `\\label{${etiqueta}}` : '') + '\n'
        + (imagem ? `  \\includegraphics${opcao}{${imagem}}\n` : '')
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
