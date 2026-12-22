// filepath: web/src/blocks/registry/desenho.ts
import { PADRAO_CREDITO } from '../prancha.mts';
import { comMarcas, creditoDe, editavel, esc } from './comum.ts';
import { realcar } from './realce.ts';

/** Bloco, como os renderizadores o recebem. */
export interface BlocoDesenho {
  id?: string;
  dados?: Record<string, unknown>;
}

/** Contexto de render (documento, tabelas de citação/referência etc.). */
export interface ContextoDesenho {
  documento?: { estilo?: { id?: string } | null } | null;
  [chave: string]: unknown;
}

/** Uma linha da prancha, vista pelos helpers de desenho. */
export interface LinhaDesenho {
  id?: unknown;
  codigo?: { codigo?: unknown; linguagem?: unknown; creditoPrograma?: unknown } | null;
}

export function legendaHTML({ bloco, ctx, rotulo, texto, campoLegenda = 'legenda', textoEditavel = true, incluirCredito = true, classeExtra = '' }: {
  bloco: BlocoDesenho;
  ctx: ContextoDesenho;
  rotulo: string;
  texto: string;
  campoLegenda?: string;
  textoEditavel?: boolean;
  /** `false` deixa a fonte de fora: a TABELA a desenha sozinha, no rodapé. */
  incluirCredito?: boolean;
  /** Classe a mais no `<figcaption>` — a identificação da tabela de cada perfil. */
  classeExtra?: string;
}): string {
  const credito = incluirCredito ? creditoDe(bloco) : '';
  const perfil = ctx.documento?.estilo?.id;
  if (perfil === 'nuwell-report') {
    const autoriaPropria = credito.toLocaleLowerCase('pt-BR') === 'autoria própria';
    const fonte = incluirCredito && credito && !autoriaPropria
      ? ` <span class="credito"${editavel(bloco, 'credito')}>(${comMarcas({ texto: credito, ctx, bloco, campo: 'credito' })})</span>`
      : '';
    return `<figcaption class="legenda nr-legenda${classeExtra ? ' ' + classeExtra : ''}">`
      + `<span class="rotulo">${rotulo}.</span> `
      + `<span class="texto"${textoEditavel ? editavel(bloco, campoLegenda) : ''}>${texto}</span>${fonte}</figcaption>`;
  }
  if (perfil === 'tese-unifesp') {
    // Norma 3 da UNIFESP: "Figura 1 – título" e a fonte na linha de baixo. O
    // formato genérico (rótulo -- crédito + texto) colava os dois na mesma
    // linha: "Figura 1 -- Autoria PrópriaEstruturas…".
    return `<figcaption class="legenda unifesp-legenda-figura${classeExtra ? ' ' + classeExtra : ''}">`
      + `<span class="rotulo">${rotulo}</span><span class="travessao"> – </span>`
      + `<span class="texto"${textoEditavel ? editavel(bloco, campoLegenda) : ''}>${texto}</span>`
      + (incluirCredito ? `<span class="unifesp-fonte"><span class="credito"${editavel(bloco, 'credito')}>`
        + `${comMarcas({ texto: credito, ctx, bloco, campo: 'credito' })}</span></span>` : '')
      + '</figcaption>';
  }
  if (perfil === 'tg-ita' || perfil === 'tese-ita') {
    // O modelo ITA (TG e tese) coloca título e fonte depois da identificação.
    // Produção própria não recebe autocitação, embora o campo continue editável.
    const autoriaPropria = credito.toLocaleLowerCase('pt-BR') === 'autoria própria';
    const creditoVisivel = credito && !autoriaPropria;
    const creditoHTML = creditoVisivel
      ? ` (${comMarcas({ texto: credito, ctx, bloco, campo: 'credito' })})` : '';
    // `legenda-ita` é a classe do TG (tg-ita.css); a tese tem as suas regras.
    return `<figcaption class="legenda${perfil === 'tg-ita' ? ' legenda-ita' : ''}${classeExtra ? ' ' + classeExtra : ''}">`
      + `<span class="rotulo">${rotulo}</span>`
      // Travessão nos dois modelos: `4.Modelo_TG.pdf` e `caption[labelsep=endash]` da ita.cls.
      + '<span class="travessao"> – </span>'
      + `<span class="texto"${textoEditavel ? editavel(bloco, campoLegenda) : ''}>${texto}</span>`
      + `<span class="credito"${editavel(bloco, 'credito')}>${creditoHTML}</span>`
      + '</figcaption>';
  }
  const parte = credito
    ? '<span class="travessao"> -- </span>'
      + `<span class="credito"${editavel(bloco, 'credito')}>${comMarcas({ texto: credito, ctx, bloco, campo: 'credito' })}</span>`
    : `<span class="travessao"> -- </span><span class="credito"${editavel(bloco, 'credito')}></span>`;
  return `<figcaption class="legenda${classeExtra ? ' ' + classeExtra : ''}"><span class="rotulo">${rotulo}</span>${parte}`
    + `<span class="texto"${textoEditavel ? editavel(bloco, campoLegenda) : ''}>${texto}</span>`
    + '</figcaption>';
}

/** Identificação acima e fonte abaixo da ilustração, conforme o guia UNIP. */
export function identificacaoIlustracaoUnipHTML({ bloco, rotulo, texto, campoLegenda = 'legenda', textoEditavel = true }: {
  bloco: BlocoDesenho;
  ctx: ContextoDesenho;
  rotulo: string;
  texto: string;
  campoLegenda?: string;
  textoEditavel?: boolean;
}): string {
  return '<figcaption class="legenda legenda-unip-identificacao">'
    + `<span class="rotulo">${rotulo}</span><span class="travessao"> – </span>`
    + `<span class="texto"${textoEditavel ? editavel(bloco, campoLegenda) : ''}>${texto}</span>`
    + '</figcaption>';
}

/**
 * A identificação da TABELA no template da UNIFESP: vai ACIMA da grade, em
 * negrito, com o vão de 9,08 mm medido no `.docx` oficial (p.30). O CSS do
 * perfil já estilizava `.unifesp-identificacao-tabela` — o gerador é que não
 * emitia a classe, então a regra medida nunca valia no editor.
 *
 * O IBGE 1993 §8.3 a) manda repetir "o conteúdo do topo e o cabeçalho" em cada
 * página da tabela: a identificação acompanha TODAS as partes.
 */
export function identificacaoTabelaUnifespHTML({ bloco, rotulo, texto }: {
  bloco: BlocoDesenho;
  rotulo: string;
  texto: string;
}): string {
  return '<span class="unifesp-identificacao-tabela">'
    + `<span class="rotulo">${rotulo}</span><span class="travessao"> – </span>`
    + `<span class="texto"${editavel(bloco, 'legenda')}>${texto}</span></span>`;
}

/**
 * A fonte/nota da tabela da UNIFESP: vai ABAIXO da grade e SÓ na última parte
 * (IBGE 1993 §8.3 e) — "o conteúdo do rodapé aparece somente na página de
 * conclusão").
 */
export function fonteTabelaUnifespHTML({ bloco, ctx }: { bloco: BlocoDesenho; ctx: ContextoDesenho }): string {
  const credito = creditoDe(bloco);
  return '<span class="unifesp-fonte"><span class="credito">'
    + comMarcas({ texto: credito, ctx, bloco, campo: 'credito' })
    + '</span></span>';
}

export function fonteIlustracaoUnipHTML({ bloco, ctx }: { bloco: BlocoDesenho; ctx: ContextoDesenho }): string {
  const credito = creditoDe(bloco);
  if (ehFonteAutoriaPropria(credito)) {
    const ano = String(bloco.dados?.anoFonte || new Date().getFullYear());
    return '<figcaption class="legenda legenda-unip-fonte"><span class="unip-fonte-rotulo">Fonte: Elaborado pelo autor (</span>'
      + `<span class="unip-ano-fonte"${editavel(bloco, 'anoFonte')}>${esc(ano)}</span>).`
      + '</figcaption>';
  }
  const ponto = credito && !/[.!?]$/u.test(credito) ? '.' : '';
  const conteudo = credito
    ? comMarcas({ texto: credito, ctx, bloco, campo: 'credito' })
    : '';
  return '<figcaption class="legenda legenda-unip-fonte"><span class="unip-fonte-rotulo">Fonte: </span>'
    + `<span class="credito"${editavel(bloco, 'credito')}>${conteudo}</span>${ponto}</figcaption>`;
}

export function ehFonteAutoriaPropria(credito: unknown): boolean {
  const chave = String(credito ?? '').normalize('NFD').replace(/[\u0300-\u036f]/gu, '').toLocaleLowerCase('pt-BR').trim();
  return ['autoria propria', 'elaborado pelo autor', 'elaborada pelo autor'].includes(chave);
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
export function larguraDaFigura(dados: { figuraLargura?: unknown }): number {
  const bruto = String(dados.figuraLargura ?? '').replace('%', '').replace(',', '.').trim();
  if (!bruto) return 1;
  const n = Number(bruto);
  if (!Number.isFinite(n) || n <= 0) return 1;
  return Math.min(n > 1 ? n / 100 : n, 1);
}

/** O recorte de uma figura, em FRAÇÕES da imagem inteira: esquerda, topo, direita, base. */
export interface RecorteFigura { e: number; c: number; d: number; b: number }

/**
 * `dados.figuraRecorte` guarda o recorte em % da imagem original, na ordem
 * `esquerda;topo;direita;base` (ex.: `10;0;10;5`). Vazio, ilegível ou que não
 * deixe ao menos 5% de cada eixo: sem recorte.
 */
export function recorteDaFigura(dados: { figuraRecorte?: unknown }): RecorteFigura | null {
  const partes = String(dados.figuraRecorte ?? '').split(';').map((p) => Number(p.trim().replace(',', '.')));
  if (partes.length !== 4 || partes.some((n) => !Number.isFinite(n) || n < 0 || n >= 100)) return null;
  const [e, c, d, b] = partes.map((n) => n / 100);
  if (e + d > 0.95 || c + b > 0.95 || (!e && !c && !d && !b)) return null;
  return { e, c, d, b };
}

/** O contrário de `recorteDaFigura`: frações viram o texto guardado ('' quando não há recorte). */
export function textoDoRecorte(r: RecorteFigura | null): string {
  if (!r || (!r.e && !r.c && !r.d && !r.b)) return '';
  return [r.e, r.c, r.d, r.b].map((n) => String(Math.round(n * 10000) / 100)).join(';');
}

/**
 * O `[...]` do `\includegraphics`: o recorte (`trim`, relativo à imagem — é o
 * pacote adjustbox com `export` quem entende `\width`/`\height`) e a largura.
 * `largura` vazia deixa o tamanho original, a menos que haja recorte.
 */
export function opcoesDaImagem(recorte: RecorteFigura | null, largura: string): string {
  const num = (n: number) => String(Math.round(n * 10000) / 10000);
  const trim = recorte
    ? [`trim={${num(recorte.e)}\\width ${num(recorte.b)}\\height ${num(recorte.d)}\\width ${num(recorte.c)}\\height}`, 'clip'] : [];
  const partes = [...trim, ...(largura ? [`width=${largura}`] : [])];
  return partes.length ? `[${partes.join(',')}]` : '';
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
function medidasDaImagem(dados: { imagemLargura?: unknown; imagemAltura?: unknown }): { largura: number; altura: number } | null {
  const largura = Math.round(Number(dados.imagemLargura) || 0);
  const altura = Math.round(Number(dados.imagemAltura) || 0);
  return largura > 0 && altura > 0 ? { largura, altura } : null;
}

/** Os atributos `width`/`height` do `<img>` (vazios em documento antigo). */
export function attrMedidas(dados: { imagemLargura?: unknown; imagemAltura?: unknown }): string {
  const m = medidasDaImagem(dados);
  return m ? ` width="${m.largura}" height="${m.altura}"` : '';
}

// (novaLinhaPrancha e normalizarPrancha estão em ../prancha.mts — ver nota
// perto dos imports.)

export const caminhoLinha = (linha: { id?: unknown }, tipo: string, campo: string): string => `linhas.${linha.id}.${tipo}.${campo}`;
export const creditoLinha = (dados: { credito?: unknown }): string => dados.credito === undefined ? PADRAO_CREDITO : String(dados.credito);

/** data-* que diz ao clique QUAL célula da prancha foi escolhida — é por ele
 *  que o inspetor sabe mostrar os campos daquela figura ou daquele código. */
export const attrCelula = (linha: { id?: unknown }, tipo: string): string => ` data-celula-linha="${linha.id}" data-celula-tipo="${tipo}"`;

/** O desenho de uma prancha, na largura que o campo pedir. */
export const mostrarTituloDaPrancha = (dados: { mostrarTitulo?: unknown; numero?: unknown; titulo?: unknown }): boolean => dados.mostrarTitulo === undefined
  ? !!String(dados.numero || dados.titulo || '').trim() : !!dados.mostrarTitulo;

export function desenhoDaPrancha(imagem: unknown, largura: number, dados: { imagemLargura?: unknown; imagemAltura?: unknown }): string {
  return imagem
    ? `<div class="prancha-imagem-wrap" style="width:${(largura * 100).toFixed(4)}%"><img src="${esc(imagem)}" alt=""${attrMedidas(dados || {})} onerror="this.closest('.prancha-imagem-wrap')?.classList.add('ausente')"><div class="aviso-imagem-ausente" aria-live="polite"><span class="icone-alerta">⚠</span> <span class="texto-alerta">Imagem não encontrada</span><code class="caminho-alerta">${esc(imagem)}</code> <span class="detalhe-alerta">Não está guardada neste navegador.</span> <button type="button" class="reparar-imagens" data-reparar-imagens>Reparar imagens</button></div></div>`
    : '<div class="sem-imagem">(figura)</div>';
}

/** As linhas do campo `codigo`, com o realce da linguagem e a faixa do número.
 *
 * O número da linha vive numa faixa fixa de `\pranchacodexleftmargin` (13pt)
 * com `\pranchacodenumbersep` (6pt) de respiro — ver `.codigo-escuro .ln` no
 * artbook.css. Por isso não há espaços depois do `<span>`: quem posiciona o
 * código é o `padding-left` do `pre`.
 */
export function listagemDaPrancha({ bloco, ctx, linha, numero }: {
  bloco: BlocoDesenho;
  ctx: ContextoDesenho;
  linha: LinhaDesenho;
  numero: unknown;
}): string {
  const dados = linha.codigo ?? {};
  const campo = caminhoLinha(linha, 'codigo', 'codigo');
  const linhas = String(dados.codigo || '').replace(/\t/g, '    ').split('\n');
  while (linhas.length && linhas[linhas.length - 1].trim() === '') linhas.pop();
  return `<pre class="codigo-escuro"${editavel(bloco, campo)} data-placeholder="Digite o código aqui">`
    + linhas.map((l, k) => `<span class="ln">${k + 1}</span>`
      + (dados.linguagem ? realcar(l, String(dados.linguagem)) : esc(l))).join('\n')
    + '</pre>'
    + `<div class="credito-programa">`
    + `<span class="rotulo">${esc(numero)}</span>`
    + `<span class="travessao"> -- </span>`
    + `<span class="credito"${editavel(bloco, caminhoLinha(linha, 'codigo', 'creditoPrograma'))}>`
    + `${dados.creditoPrograma ? comMarcas({ texto: dados.creditoPrograma, ctx, bloco, campo: caminhoLinha(linha, 'codigo', 'creditoPrograma') }) : ''}</span>`
    + '</div>';
}
