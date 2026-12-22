// filepath: web/src/blocks/registry/prancha-folha.ts
import { MODELO, capacidadeDoModelo, gradeDoModelo, linhasComFigura, modeloPorId, recorteAtivo, repartirEmColunas, sangrarAtivo, vaoTeX } from '../prancha.mts';
import type { CelulaCodigo, CelulaFigura, LinhaPrancha, Modelo } from '../prancha.mts';
import { TIPO_LINHA_PRANCHA } from '../../constants.ts';
import { OPCOES_LINGUAGEM, comMarcas, editavel, esc } from './comum.ts';
import type { BlocoComum, ContextoBloco } from './comum.ts';
import { attrCelula, caminhoLinha, creditoLinha, desenhoDaPrancha, larguraDaFigura, listagemDaPrancha, mostrarTituloDaPrancha } from './desenho.ts';
import { htmlDoQuadro, normalizarFigura } from '../../math/figuras.ts';
import { textoSemImagemTikz } from '../../tikz/situacao.mts';

// ---------------------------------------------------------------------------
// Prancha: o desenho na folha e o `.tex` correspondente
// ---------------------------------------------------------------------------

/** O `<details>` de opções de uma figura: escolher/trocar a imagem e, no modelo
 *  Livre, a largura do desenho dentro da célula. */
function opcoesDaFigura(linha: LinhaPrancha, imagem: unknown, comLargura: boolean): string {
  return '<details class="prancha-opcoes"><summary>imagem</summary>'
    + '<button type="button" data-prancha-act="escolher-imagem">'
    + (imagem ? 'Trocar imagem' : 'Escolher imagem') + '</button>'
    + '<input type="file" accept="image/*" hidden data-prancha-upload="'
    + esc(caminhoLinha(linha, 'figura', 'imagem')) + '">'
    + (comLargura
      ? '<label>Largura (0 a 1)<input type="text" data-prancha-key="'
        + esc(caminhoLinha(linha, 'figura', 'figuraLargura')) + '" value="'
        + esc(linha.figura?.figuraLargura || '1') + '"></label>'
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
function celulaDaFigura({ bloco, ctx, linha, legenda = false, largura = false }: {
  bloco: BlocoComum;
  ctx: ContextoBloco;
  linha: LinhaPrancha;
  legenda?: boolean;
  largura?: boolean;
}): string {
  const f: CelulaFigura = linha.figura ?? {};
  const imagem = String(f.imagem || '').trim();
  const grafico = normalizarFigura(f.grafico || { tipo: 'contour_map', altura: 60, opcoes: {} });
  const nome = esc(ctx.numeros?.get(`${bloco.id}:${linha.id}:figura`) || 'Figura');
  const legendaCampo = caminhoLinha(linha, 'figura', 'legendaFigura');
  const creditoCampo = caminhoLinha(linha, 'figura', 'credito');
  const credito = creditoLinha(f);
  return '<div class="prancha-celula prancha-figura" data-id="' + bloco.id + '" data-nome="Figura"'
    + attrCelula(linha, TIPO_LINHA_PRANCHA.FIGURA) + '>'
    + '<div class="prancha-imagem">'
    + (f.tipo === 'grafico'
      ? (String(f.equacaoLatex || '').trim()
        ? htmlDoQuadro({ id: bloco.id, linha: linha.id, tipo: grafico?.tipo || 'contour_map', tex: f.equacaoLatex, altura: grafico?.altura || 60, largura: largura ? larguraDaFigura(f) : 1 })
        : '<div class="sem-imagem">(escreva uma equação para gerar o gráfico)</div>')
      : f.tipo === 'tikz' && !imagem
        ? '<div class="sem-imagem">' + esc(textoSemImagemTikz(String(bloco.id), String(linha.id), String(f.tikz || ''))) + '</div>'
        : desenhoDaPrancha(imagem, legenda ? larguraDaFigura(f) : 1, f)) + '</div>'
    + (legenda
      ? '<figcaption class="legenda"><span class="rotulo">' + nome + '</span>'
        + '<span class="travessao">' + (credito ? ' -- ' : '') + '</span>'
        + '<span class="credito"' + editavel(bloco, creditoCampo) + ' data-placeholder="Crédito">'
        + (credito ? comMarcas({ texto: credito, ctx, bloco, campo: creditoCampo }) : '') + '</span>'
        + '<span class="texto"' + editavel(bloco, legendaCampo) + ' data-placeholder="Digite a legenda">'
        + comMarcas({ texto: f.legendaFigura || '', ctx, bloco, campo: legendaCampo }) + '</span></figcaption>'
      : '')
    + (f.tipo === 'grafico' ? '' : opcoesDaFigura(linha, imagem, largura))
    + '<button type="button" class="prancha-remover" data-prancha-act="remover-figura" data-linha="'
    + linha.id + '" aria-label="Remover figura" title="Remover figura">✕</button></div>';
}

/** A célula de código da prancha — só existe no modelo Livre. */
function celulaDoCodigo(b: BlocoComum, ctx: ContextoBloco, linha: LinhaPrancha): string {
  const c: CelulaCodigo = linha.codigo ?? {};
  const nome = ctx.numeros?.get(`${b.id}:${linha.id}:codigo`) || 'Programa';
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
function corpoLivreDaPrancha(b: BlocoComum, ctx: ContextoBloco): string {
  const linhas = ((b.dados?.linhas as LinhaPrancha[] | undefined) || []).map((linha) => {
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
function corpoGradeDaPrancha(b: BlocoComum, ctx: ContextoBloco, modelo: Modelo): string {
  const figuras = linhasComFigura(b.dados);
  const grade = gradeDoModelo(modelo, figuras.length);
  let k = 0;
  const linhas = grade.map((spans) => {
    const celulas: string[] = [];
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
function corpoColunasDaPrancha(b: BlocoComum, ctx: ContextoBloco, modelo: Modelo): string {
  const colunas = repartirEmColunas(linhasComFigura(b.dados), modelo);
  return '<div class="prancha-colunas">' + colunas.map((linhas, i) => (
    '<div class="prancha-coluna" style="flex: ' + modelo.colunas?.[i] + ' 1 0">'
    + (linhas as LinhaPrancha[]).map((linha) => '<div class="prancha-slot">' + celulaDaFigura({ bloco: b, ctx, linha }) + '</div>').join('')
    + '</div>'
  )).join('') + '</div>';
}

/** O aviso das figuras que o modelo não desenha (elas continuam guardadas). */
function avisoDaCapacidade(modelo: Modelo, quantas: number): string {
  const capacidade = capacidadeDoModelo(modelo);
  if (capacidade === null || quantas <= capacidade) return '';
  return '<div class="prancha-modelo-aviso"><b>' + esc(modelo.rotulo) + '</b> desenha '
    + capacidade + ' figura(s) e a prancha tem ' + quantas + ': as que sobram ficam guardadas '
    + 'até você trocar o modelo.</div>';
}

/** O título editável na folha (opcional, em todos os modelos). */
function tituloDaPrancha(b: BlocoComum, ctx: ContextoBloco): string {
  const d = b.dados ?? {};
  if (!mostrarTituloDaPrancha(d)) return '';
  return '<div class="prancha-titulo"><span class="num"'
    + editavel(b, 'numero') + ' data-placeholder="Número">' + esc(d.numero || '') + '</span>'
    + '<span class="tit"' + editavel(b, 'titulo') + ' data-placeholder="Título da prancha">'
    + comMarcas({ texto: d.titulo || '', ctx, bloco: b, campo: 'titulo' }) + '</span>'
    + '<button type="button" class="prancha-remover-titulo" data-prancha-act="remover-titulo" aria-label="Remover título" title="Remover título">✕</button>'
    + '</div>';
}

/** Os botões de acrescentar: só o modelo Livre acrescenta código. */
function adicionarDaPrancha(modelo: Modelo): string {
  return modelo.tipo === 'livre'
    ? '<button type="button" data-prancha-act="adicionar-par">+ figura e código</button>'
      + '<button type="button" data-prancha-act="adicionar-figura">+ figura</button>'
      + '<button type="button" data-prancha-act="adicionar-codigo">+ código</button>'
    : '<button type="button" data-prancha-act="adicionar-figura">+ figura</button>';
}

/** O editor de UMA página de prancha — o que o paginador desenha no papel. */
function editorDaPrancha({ bloco, ctx, corpo, modelo }: {
  bloco: BlocoComum;
  ctx: ContextoBloco;
  corpo: string;
  modelo: Modelo;
}): string {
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
    + (!mostrarTituloDaPrancha(bloco.dados ?? {}) ? '<button type="button" data-prancha-act="adicionar-titulo">+ título</button>' : '')
    + adicionarDaPrancha(modelo)
    + '</div></div>';
}

export function htmlDaPrancha(b: BlocoComum, ctx: ContextoBloco): string {
  const modelo = modeloPorId(b.dados?.modelo);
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
export function htmlDaDobra(b: BlocoComum, ctx: ContextoBloco, lado: string): string {
  const linha = linhasComFigura(b.dados)[0];
  const imagem = String(linha?.figura?.imagem || '').trim();
  const desenho = imagem
    ? '<div class="prancha-dobra prancha-dobra-' + lado + '"><img src="' + esc(imagem)
      + '" alt="" onerror="this.closest(\'.prancha-dobra\')?.classList.add(\'ausente\')">'
      + '<div class="aviso-imagem-ausente" aria-live="polite"><span class="icone-alerta">⚠</span> '
      + '<span class="texto-alerta">Imagem não encontrada</span>'
      + '<code class="caminho-alerta">' + esc(imagem) + '</code> '
      + '<span class="detalhe-alerta">Não está guardada neste navegador.</span> '
      + '<button type="button" class="reparar-imagens" data-reparar-imagens>Reparar imagens</button></div></div>'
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
