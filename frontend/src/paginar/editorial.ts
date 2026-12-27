// ============================================================================
// COMPOSIÇÃO EDITORIAL (Livro Editorial A4 e 14 × 21 cm).
//
// O paginador comum enche colunas; o livro ilustrado também precisa de faixas de
// quadros ao pé do texto, coluna lateral, colunas equilibradas, galerias e texto
// contornando figura. Cada um desses arranjos vira uma FATIA COMPOSTA: o HTML
// que se mede é o mesmo que se desenha, e os blocos de dentro conservam
// `data-id`/`data-campo` (seleção e edição continuam iguais). Quem precisa saber
// onde um bloco caiu lê `membros`.
//
// Tudo é decidido por dados do bloco, nunca por página, ID ou texto:
//   posicaoEditorial  '' (fluxo) | 'faixa' | 'lateral'
//   quadro            blocos vizinhos com o mesmo valor formam um quadro
//   quadroPeso        largura relativa do quadro na faixa
//   figuraPosicao     'esquerda' | 'direita' (texto contorna) | 'larga'
//   galeria           figuras vizinhas com o mesmo valor formam uma fileira
//   galeriaAltura     altura da fileira, em mm
// ============================================================================

import { medir, pxDe } from './medidas.ts';
import { vaoEntre } from './espacos.ts';
import { esc } from '../esc.ts';
import type { Fatia, MedidasPagina } from './tipos.ts';

export const TIPO_COMPOSTO = 'editorial';

export function ehPerfilEditorial(perfil: string): boolean {
  return perfil === 'rose-editorial-a4' || perfil === 'rose-editorial-14x21';
}

/** Marca na fatia o que o bloco pede da composição. */
export function marcarFatiaEditorial(f: Fatia, dados: Record<string, unknown> = {}): void {
  const texto = (chave: string): string => String(dados[chave] ?? '').trim();
  const papel = texto('papelEditorial');
  f.editorial = {
    posicao: texto('posicaoEditorial'),
    quadro: texto('quadro'),
    peso: Number(texto('quadroPeso')) || 0,
    lado: texto('figuraPosicao'),
    galeria: texto('galeria'),
    galeriaAltura: Number(texto('galeriaAltura')) || 0,
    papel,
  };
  // Intertítulo feito de um parágrafo curto em negrito não fica no pé da coluna.
  const corpo = texto('texto');
  if (papel === 'titulo-oracao' || (/^\*\*[^*]+\*\*:?$/u.test(corpo) && corpo.length < 64)) f.ficaComProximo = true;
}

interface Item { f: Fatia; gap: number }

interface Coluna {
  itens: Item[];
  usado: number;
  notas: any[];
  rodape: any[];
  [chave: string]: any;
}

export type Distribuir = (opcoes: any) => Coluna[] & { resto?: Fatia[] };

export interface Contexto {
  M: MedidasPagina;
  espacos: any;
  avisos: string[];
  distribuir: Distribuir;
}

const atributoId = (f: Fatia): string => String(f.id || f.base?.id || '');

/** O HTML de um item com o vão do paginador já escrito (é o que se mede e desenha). */
function comVao(html: string, gap: number): string {
  const estilo = `margin-top:${gap.toFixed(3)}px;margin-bottom:0;`;
  const inicio = /^<([a-z0-9]+)([^>]*)>/iu.exec(html.trim());
  if (!inicio) return html;
  const [marca, nome, atributos] = inicio;
  const comEstilo = /\sstyle="/u.test(atributos)
    ? atributos.replace(/\sstyle="/u, ` style="${estilo}`)
    : `${atributos} style="${estilo}"`;
  return `<${nome}${comEstilo}>${html.trim().slice(marca.length)}`;
}

function empilhar(itens: Item[]): string {
  return itens.map(({ f, gap }) => comVao(f.html, gap)).join('');
}

function membrosDe(fatias: Fatia[]): string[] {
  return [...new Set(fatias.flatMap((f) => f.membros ?? [atributoId(f)]))];
}

function composta(html: string, fatias: Fatia[], largura: number, extra: Record<string, unknown> = {}): Fatia {
  const membros = membrosDe(fatias);
  const notas = fatias.flatMap((f) => (f.notas || []).map((n: any) => (
    { ...n, id: n.id ?? atributoId(f), campo: n.campo ?? f.campoNota })));
  return {
    tipo: TIPO_COMPOSTO, id: membros[0], nome: 'Composição', html, membros, notas,
    fatiar: null, largura, altura: medir(html, largura).altura, ...extra,
  };
}

/** Fatias empilhadas com os vãos normais entre elas. */
function itensEmSequencia(fatias: Fatia[], espacos: any): Item[] {
  return fatias.map((f, i) => ({
    f,
    gap: i ? pxDe(`${vaoEntre(espacos, fatias[i - 1], f)}pt`) : 0,
  }));
}

const mesmo = (a: Fatia, b: Fatia | undefined, chave: 'quadro' | 'galeria'): boolean =>
  !!a.editorial?.[chave] && a.editorial[chave] === b?.editorial?.[chave];

/** Vizinhas enquanto `cabe(proxima)`; devolve o grupo que começa em `i`. */
function grupoDesde(fatias: Fatia[], i: number, cabe: (proxima: Fatia, anterior: Fatia) => boolean): Fatia[] {
  const grupo = [fatias[i]];
  while (i + grupo.length < fatias.length && cabe(fatias[i + grupo.length], grupo[grupo.length - 1])) {
    grupo.push(fatias[i + grupo.length]);
  }
  return grupo;
}

/**
 * Onde o arranjo manda no tamanho da foto, o teto da moldura (relativo à
 * coluna) e a proporção do recorte saem do HTML. No contorno, a largura pedida
 * passa a ser a da própria figura.
 */
function semTeto(f: Fatia, naFigura = false): Fatia {
  if (f.tipo !== 'figura') return f;
  const largura = /<div class="figura-moldura" style="max-width:([\d.]+%)"/u.exec(f.html)?.[1];
  let html = f.html.replace(/(<div class="figura-moldura") style="[^"]*"/u, '$1')
    .replace(/(<div class="figura-imagem-wrap[^"]*") style="aspect-ratio:[^"]*"/u, naFigura ? '$&' : '$1');
  if (naFigura && largura) html = html.replace('<figure ', `<figure style="width:${largura}" `);
  return { ...f, html };
}

// --- texto contornando figura --------------------------------------------

function grupoContornado(original: Fatia, seguintes: Fatia[], largura: number, ctx: Contexto): { fatia: Fatia; usadas: number } {
  const figura = semTeto(original, true);
  const alturaFigura = medir(figura.html, largura).altura;
  const usadas: Fatia[] = [];
  const montar = (): string => `<div class="ed-contorno fluxo">${empilhar(itensEmSequencia([figura, ...usadas], ctx.espacos))}</div>`;
  let alturaTexto = 0;
  for (const f of seguintes) {
    // Só o texto corrido contorna; título, quadro e outra figura começam abaixo.
    if (f.editorial?.lado || f.editorial?.galeria || f.tipo !== 'paragrafo' || f.editorial?.posicao) break;
    if (alturaTexto >= alturaFigura) break;
    usadas.push(f);
    alturaTexto += medir(f.html, largura * 0.55).altura;
  }
  // Sem texto a seguir, a foto ainda vai para o lado pedido.
  return { fatia: composta(montar(), [figura, ...usadas], largura), usadas: usadas.length };
}

// --- fileiras de fotos ----------------------------------------------------

function fileira(fotos: Fatia[], largura: number): Fatia {
  const altura = fotos[0].editorial?.galeriaAltura;
  const estilo = altura ? ` style="--galeria-altura:${altura}mm"` : '';
  const html = `<div class="ed-galeria"${estilo}>${fotos.map((f) => semTeto(f).html).join('')}</div>`;
  return composta(html, fotos, largura, { larga: true, galeria: true });
}

// --- faixa de quadros -----------------------------------------------------

/** A faixa que não cabe por pouco reduz as fotos antes de mudar de folha. */
function reduzida(faixa: Fatia, limite: number): Fatia | null {
  if (!faixa.html.startsWith('<div class="ed-faixa"')) return null;
  // Primeiro só as fotos; depois também a letra dos quadros.
  for (const [mm, letra] of [[50, 0], [42, 0], [34, 0], [42, 9.6], [34, 9.2], [27, 9.2], [24, 9]]) {
    const html = faixa.html.replace('style="', `style="--faixa-foto:${mm}mm;${letra ? `--faixa-letra:${letra}pt;` : ''}`);
    const altura = medir(html, faixa.largura!).altura;
    if (altura <= limite) return { ...faixa, html, altura };
  }
  return null;
}

function quadros(fatias: Fatia[]): Fatia[][] {
  const saida: Fatia[][] = [];
  for (let i = 0; i < fatias.length;) {
    const grupo = grupoDesde(fatias, i, (p, a) => mesmo(p, a, 'quadro'));
    saida.push(grupo);
    i += grupo.length;
  }
  return saida;
}

/**
 * Foto no fim de um quadro não tem texto para contornar. Na variante adiantada
 * as fotos abrem o quadro, uma de cada lado.
 */
function adiantadas(cartao: Fatia[]): Fatia[] {
  const fotos = cartao.filter((f) => f.tipo === 'figura').slice(0, 2)
    .map((f, i) => (i ? { ...f, html: f.html.replace('<figure ', '<figure data-flutua="direita" ') } : f));
  const resto = cartao.filter((f) => f.tipo !== 'figura');
  return [...fotos, ...resto, ...cartao.filter((f) => f.tipo === 'figura').slice(2)];
}

/** Largura menor que a cheia foi pedida pelo autor: vale como parte do quadro. */
function noQuadro(f: Fatia): Fatia {
  const pedida = Number(/<div class="figura-moldura" style="max-width:([\d.]+)%"/u.exec(f.html)?.[1] ?? 100);
  return semTeto(f, pedida < 100);
}

function htmlDaFaixa(cartoes: Fatia[][], espacos: any, pesos: number[], adiantar = false): string {
  const colunas = pesos.map((p) => `minmax(0,${p}fr)`).join(' ');
  return `<div class="ed-faixa" style="grid-template-columns:${colunas}">${cartoes.map((cartao) => {
    const destaque = cartao.some((f) => f.editorial?.papel === 'destaque') ? ' destaque' : '';
    const comTexto = cartao.some((f) => f.tipo === 'paragrafo');
    const itens = comTexto ? (adiantar ? adiantadas(cartao) : cartao).map(noQuadro) : cartao;
    return `<div class="ed-quadro fluxo${destaque}">${empilhar(itensEmSequencia(itens, espacos))}</div>`;
  }).join('')}</div>`;
}

/**
 * Sem largura pedida pelo autor, fica a repartição que dá a faixa mais baixa;
 * o mesmo critério decide se as fotos abrem o quadro.
 */
function repartida(cartoes: Fatia[][], largura: number, espacos: any): string {
  const pedidos = cartoes.map((c) => c[0].editorial?.peso || 1);
  const fixos = cartoes.length < 2 || cartoes.some((c) => c[0].editorial?.peso);
  let opcoes: number[][] = [[]];
  for (let n = 0; n < cartoes.length; n += 1) opcoes = opcoes.flatMap((o) => [1, 1.7, 2.6].map((p) => [...o, p]));
  let melhor = htmlDaFaixa(cartoes, espacos, pedidos);
  // Só troca o arranjo pedido quando o ganho de altura compensa.
  let menor = medir(melhor, largura).altura * 0.92;
  for (const pesos of fixos ? [pedidos] : opcoes) {
    for (const adiantar of [false, true]) {
      const html = htmlDaFaixa(cartoes, espacos, pesos, adiantar);
      const altura = medir(html, largura).altura;
      if (altura < menor) { menor = altura; melhor = html; }
    }
  }
  return melhor;
}

/** Até três quadros por linha, como no modelo. */
function faixas(fatias: Fatia[], largura: number, ctx: Contexto): Fatia[] {
  const cartoes = quadros(fatias);
  const porLinha = largura < pxDe('150mm') ? 2 : 3;
  const saida: Fatia[] = [];
  for (let i = 0; i < cartoes.length; i += porLinha) {
    const linha = cartoes.slice(i, i + porLinha);
    const faixa = composta(repartida(linha, largura, ctx.espacos), linha.flat(), largura, { larga: true });
    // Quadro mais alto que meia página volta a correr como texto, para poder partir.
    if (faixa.altura! > ctx.M.manchaH * 0.62) saida.push(...linha.flat());
    else saida.push(faixa);
  }
  return saida;
}

function creditos(fatias: Fatia[], largura: number): Fatia {
  const html = `<div class="ed-creditos fluxo">${fatias.map((f) => f.html).join('')}</div>`;
  // Sob a coluna lateral os créditos tomam a página inteira.
  return composta(html, fatias, largura, { larga: true, refazer: (w: number) => creditos(fatias, w) });
}

/**
 * Troca, na fila de um capítulo, os blocos que se compõem juntos por uma fatia
 * só. Na coluna única não há faixa nem coluna lateral: quadros seguem o texto.
 */
export function agrupar(fatias: Fatia[], { larguraColuna, larguraTotal, duasColunas, ctx }: {
  larguraColuna: number; larguraTotal: number; duasColunas: boolean; ctx: Contexto;
}): Fatia[] {
  const saida: Fatia[] = [];
  for (let i = 0; i < fatias.length;) {
    const f = fatias[i];
    const e = f.editorial;
    if (e?.galeria) {
      const fotos = grupoDesde(fatias, i, (p, a) => mesmo(p, a, 'galeria'));
      saida.push(fileira(fotos, larguraTotal));
      i += fotos.length;
    } else if (duasColunas && e?.papel === 'creditos') {
      const grupo = grupoDesde(fatias, i, (p) => p.editorial?.papel === 'creditos');
      saida.push(creditos(grupo, larguraTotal));
      i += grupo.length;
    } else if (duasColunas && e?.posicao === 'faixa') {
      const grupo = grupoDesde(fatias, i, (p) => p.editorial?.posicao === 'faixa' && !p.editorial.galeria);
      saida.push(...faixas(grupo, larguraTotal, ctx));
      i += grupo.length;
    } else if (duasColunas && e?.lado === 'larga') {
      saida.push(composta(`<div class="ed-larga">${semTeto(f).html}</div>`, [f], larguraTotal, { larga: true }));
      i += 1;
    } else if (e?.lado === 'esquerda' || e?.lado === 'direita') {
      const { fatia, usadas } = grupoContornado(f, fatias.slice(i + 1), larguraColuna, ctx);
      saida.push(fatia);
      i += 1 + usadas;
    } else {
      // Na edição de uma coluna os créditos abrem folha própria.
      if (!duasColunas && e?.papel === 'creditos' && fatias[i - 1]?.editorial?.papel !== 'creditos') f.novaPagina = true;
      saida.push(f);
      i += 1;
    }
  }
  return saida;
}

// --- página de duas colunas com elementos de largura total ----------------

interface Trecho { colunas: Coluna[]; altura: number; resto: Fatia[] }

function encher(fatias: Fatia[], largura: number, altura: number, pagina: number, ctx: Contexto): Trecho {
  const saidas = ctx.distribuir({
    fatias: fatias.slice(), largura, capPrimeira: altura, M: ctx.M, espacos: ctx.espacos,
    avisos: ctx.avisos, colunasPorPagina: 2, maxColunas: 2, parcial: altura < pagina - 1,
  });
  return {
    colunas: [...saidas],
    altura: Math.max(0, ...saidas.map((c) => c.usado)),
    resto: saidas.resto ?? [],
  };
}

/** A menor altura em que o trecho cabe nas duas colunas (colunas equilibradas). */
function equilibrar(fatias: Fatia[], largura: number, cheio: Trecho, pagina: number, ctx: Contexto): Trecho {
  let melhor = cheio;
  let lo = ctx.M.linha * 2;
  let hi = cheio.altura;
  while (hi - lo > ctx.M.linha / 2) {
    const meio = (lo + hi) / 2;
    const tentativa = encher(fatias, largura, meio, pagina, ctx);
    if (!tentativa.resto.length && tentativa.altura <= meio + 0.5) { melhor = tentativa; hi = meio; } else lo = meio;
  }
  return melhor;
}

function htmlDasColunas(colunas: Coluna[]): string {
  return `<div class="ed-colunas">${[0, 1].map((i) => `<div class="ed-col fluxo">${empilhar(colunas[i]?.itens ?? [])}</div>`).join('')}</div>`;
}

function compostaDeColunas(trecho: Trecho, largura: number): Fatia {
  const fatias = trecho.colunas.flatMap((c) => c.itens.map((i) => i.f));
  return composta(htmlDasColunas(trecho.colunas), fatias, largura);
}

/** Abaixo desta fração da página as colunas sobre uma faixa viram retalho. */
const MINIMO_DE_TEXTO = 0.3;

/** Enche uma página de largura `largura` e devolve o que sobrou da fila. */
function montarPaginaDeColunas(fila: Fatia[], adiadas: Fatia[], largura: number, capacidade: number, ctx: Contexto): {
  blocos: Item[]; fila: Fatia[]; adiadas: Fatia[];
} {
  const vaoFaixa = pxDe('2.8mm');
  const larguraColuna = (largura - pxDe('5.2mm')) / 2;
  const blocos: Item[] = [];
  const pendentes: Fatia[] = [];
  let usado = 0;
  const por = (f: Fatia): void => {
    const gap = blocos.length ? vaoFaixa : 0;
    blocos.push({ f, gap });
    usado += gap + f.altura!;
  };

  // O que ficou da página anterior tem lugar garantido no pé desta.
  const reservadas: Fatia[] = [];
  let reserva = 0;
  for (const faixa of adiadas) {
    if (reservadas.length && reserva + faixa.altura! + vaoFaixa > capacidade) { pendentes.push(faixa); continue; }
    reservadas.push(faixa);
    reserva += faixa.altura! + vaoFaixa;
  }

  let resto = fila.slice();
  while (resto.length) {
    const corte = resto.findIndex((f) => f.larga);
    const texto = corte < 0 ? resto : resto.slice(0, corte);
    const depois = corte < 0 ? [] : resto.slice(corte);
    const livre = capacidade - usado - reserva - (blocos.length ? vaoFaixa : 0);

    if (!texto.length) {
      const faixa = depois[0];
      const cabe = faixa.altura! <= livre ? faixa : reduzida(faixa, livre);
      if (cabe || (!blocos.length && !reservadas.length)) { por(cabe ?? faixa); resto = depois.slice(1); continue; }
      break;
    }
    if (livre < ctx.M.linha * 3) break;
    const cheio = encher(texto, larguraColuna, livre, ctx.M.manchaH, ctx);
    if (cheio.resto.length) {
      if (cheio.colunas.some((c) => c.itens.length)) por(compostaDeColunas(cheio, largura));
      resto = [...cheio.resto, ...depois];
      break;
    }
    const igual = equilibrar(texto, larguraColuna, cheio, ctx.M.manchaH, ctx);
    const faixa = depois[0];
    const sobra = livre - igual.altura - vaoFaixa;
    const cabe = !faixa || faixa.altura! <= sobra ? faixa : reduzida(faixa, sobra);
    if (!faixa || cabe) {
      por(compostaDeColunas(igual, largura));
      resto = cabe ? [cabe, ...depois.slice(1)] : depois;
      continue;
    }
    // A faixa não cabe inteira: ela fica junto do texto a que pertence e o fim
    // desse texto passa para a página seguinte.
    const junto = faixa.altura! <= livre ? faixa : reduzida(faixa, livre - ctx.M.manchaH * MINIMO_DE_TEXTO);
    const altura = junto ? livre - vaoFaixa - junto.altura! : 0;
    if (junto && altura >= ctx.M.manchaH * MINIMO_DE_TEXTO) {
      const curto = encher(texto, larguraColuna, altura, ctx.M.manchaH, ctx);
      if (curto.colunas.some((c) => c.itens.length)) {
        por(compostaDeColunas(curto, largura));
        por(junto);
        resto = [...curto.resto, ...depois.slice(1)];
        break;
      }
    }
    // Sem lugar nem para isso: o texto que vem depois dela completa a página e
    // ela espera o pé da próxima.
    const seguintes = depois.slice(1);
    const fim = seguintes.findIndex((f) => f.larga);
    const emenda = [...texto, ...(fim < 0 ? seguintes : seguintes.slice(0, fim))];
    if (emenda.length === texto.length) {
      por(compostaDeColunas(igual, largura));
      resto = depois;
      break;
    }
    pendentes.push(faixa);
    resto = [...emenda, ...(fim < 0 ? [] : seguintes.slice(fim))];
  }
  for (const faixa of reservadas) por(faixa);
  return { blocos, fila: resto, adiadas: pendentes };
}

export interface PaginaEditorial {
  itens: Item[];
  rodape: any[];
  notas: any[];
  usado: number;
  continuacao: boolean;
  /** O título do capítulo foi desenhado dentro da composição (há coluna lateral). */
  semCabecalho?: boolean;
}

export interface LayoutDoCapitulo {
  larguraLateral?: number;
  lado?: string;
  colunas?: string;
}

/** Compõe um capítulo do A4: duas colunas, faixas e, na abertura, coluna lateral. */
export function comporCapitulo({ fatias, layout, cabecalho, alturaCabecalho, alturaContinuacao, ctx }: {
  fatias: Fatia[];
  layout: LayoutDoCapitulo;
  cabecalho: string | null;
  alturaCabecalho: number;
  alturaContinuacao: number;
  ctx: Contexto;
}): PaginaEditorial[] {
  const { M } = ctx;
  const paginas: PaginaEditorial[] = [];
  const laterais = fatias.filter((f) => f.editorial?.posicao === 'lateral');
  const temLateral = laterais.length > 0 && !!layout.larguraLateral;
  const corpo = temLateral ? fatias.filter((f) => f.editorial?.posicao !== 'lateral') : fatias;
  const vaoLateral = pxDe('3.5mm');
  const larguraLateral = temLateral ? pxDe(`${layout.larguraLateral}mm`) : 0;
  const larguraPrincipal = temLateral ? M.manchaW - larguraLateral - vaoLateral : M.manchaW;
  const opcoes = (largura: number) => ({
    larguraColuna: (largura - pxDe('5.2mm')) / 2, larguraTotal: largura, duasColunas: true, ctx,
  });

  let fila = agrupar(corpo, opcoes(larguraPrincipal));
  // Os créditos do fim passam por baixo da lateral, na largura toda.
  const aoPe: Fatia[] = [];
  while (temLateral && fila.at(-1)?.refazer) aoPe.unshift(fila.pop()!.refazer(M.manchaW));
  let adiadas: Fatia[] = [];

  if (temLateral) {
    const coluna = ctx.distribuir({
      fatias: laterais.slice(), largura: larguraLateral, capPrimeira: M.manchaH, M, espacos: ctx.espacos,
      avisos: ctx.avisos, colunasPorPagina: 1, maxColunas: 1,
    });
    const titulo = cabecalho ?? '';
    const alturaTitulo = titulo ? medir(titulo, larguraPrincipal).altura + pxDe('2mm') : 0;
    const capacidade = M.manchaH - alturaTitulo;
    let principal: Item[] = [];
    if (layout.colunas === '1') {
      const unica = ctx.distribuir({
        fatias: fila.slice(), largura: larguraPrincipal, capPrimeira: capacidade, M, espacos: ctx.espacos,
        avisos: ctx.avisos, colunasPorPagina: 1, maxColunas: 1,
      });
      principal = unica[0]?.itens ?? [];
      fila = unica.resto ?? [];
    } else {
      const pagina = montarPaginaDeColunas(fila, [], larguraPrincipal, capacidade, ctx);
      principal = pagina.blocos;
      fila = pagina.fila;
      adiadas = pagina.adiadas;
    }
    const lado = layout.lado === 'direita' ? 'direita' : 'esquerda';
    const itensLaterais = coluna[0]?.itens ?? [];
    const html = `<div class="ed-lateral ed-lateral-${lado}" style="--lateral:${layout.larguraLateral}mm">`
      + `<aside class="ed-quadro fluxo">${empilhar(itensLaterais)}</aside>`
      + `<div class="ed-principal">${titulo}<div class="fluxo">${empilhar(principal)}</div></div></div>`;
    const dentro = [...itensLaterais, ...principal].map((i) => i.f);
    const abertura: Item[] = [{ f: composta(html, dentro, M.manchaW), gap: 0 }];
    let usado = abertura[0].f.altura!;
    while (aoPe.length && !fila.length && !adiadas.length && usado + pxDe('2.8mm') + aoPe[0].altura! <= M.manchaH) {
      const f = aoPe.shift()!;
      usado += pxDe('2.8mm') + f.altura!;
      abertura.push({ f, gap: pxDe('2.8mm') });
    }
    paginas.push({ itens: abertura, rodape: [], notas: [], usado, continuacao: false, semCabecalho: true });
    fila.push(...aoPe);
    // O que não coube na lateral continua em faixa; o resto é remedido na
    // largura inteira da página seguinte.
    const sobra = (coluna.resto ?? []).flatMap((f) => faixas([f], M.manchaW, ctx));
    fila = [...sobra, ...fila];
  }

  let primeira = !temLateral;
  let guarda = 0;
  while (fila.length || adiadas.length || (primeira && cabecalho)) {
    if (++guarda > 200) { ctx.avisos.push('composição editorial interrompida (laço)'); break; }
    const capacidade = M.manchaH - (primeira ? alturaCabecalho : alturaContinuacao);
    const antes = fila.length + adiadas.length;
    const pagina = montarPaginaDeColunas(fila, adiadas, M.manchaW, capacidade, ctx);
    paginas.push({
      itens: pagina.blocos, rodape: [], notas: [], usado: capacidade, continuacao: !primeira,
    });
    fila = pagina.fila;
    adiadas = pagina.adiadas;
    primeira = false;
    if (antes && !pagina.blocos.length && fila.length + adiadas.length === antes) {
      ctx.avisos.push('um bloco do livro é mais alto que a página: diminua ou divida o conteúdo');
      const f = fila.shift() ?? adiadas.shift();
      if (f) paginas[paginas.length - 1].itens.push({ f, gap: 0 });
    }
  }
  return paginas;
}

export function tituloDeContinuacao(titulo: string): string {
  return `<div class="capitulo ed-continuacao" aria-hidden="true"><span class="tit">${esc(titulo)} — continuação</span></div>`;
}
