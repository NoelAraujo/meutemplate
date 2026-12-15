// filepath: web/src/blocks/registry/blocos/folha-atividade.ts
import { paraLaTeX, textoSimples } from '../../../inline.ts';
import { COLUNA, TIPO_CAMPO, TIPO_BLOCO } from '../../../constants.ts';
import { comMarcas, editavel, esc } from '../comum.ts';
import type { ContextoBloco, DefinicaoBloco } from '../comum.ts';
import { defaultsDoTipo } from '../../catalogo.mts';
import {
  MODELOS_FOLHA, TEXTO_AREA_VAZIA, areaDoBloco, densidadeDaFolha, modeloDaFolha, papelDaFolha,
  rotuloAcessivelDaArea, rotuloAcessivelDaFolha, textoEstadoDaFolha, transbordou,
  agruparTeXDaFolha, opcoesTeXDaFolha, type ItemTeXDaFolha,
} from '../../folha-atividade.mts';
import { medir, pxDe } from '../../../paginar/medidas.ts';

/** Um bloco de conteúdo já renderizado pelo paginador (o HTML vem de `fatias`). */
interface ItemDeConteudo {
  id?: string;
  tipo?: string;
  dados?: Record<string, unknown>;
  html: string;
}

/**
 * O conteúdo renderizado chega pelo paginador num callback (e não pré-montado)
 * para que os contadores de inline — notas de rodapé, lacunas — andem na ordem
 * do documento: cabeçalho primeiro, conteúdo depois.
 */
function conteudoDaFolha(ctx: ContextoBloco): ItemDeConteudo[] {
  const bruto = ctx.folhaConteudo;
  if (typeof bruto === 'function') return (bruto as () => ItemDeConteudo[])();
  if (Array.isArray(bruto)) return bruto as ItemDeConteudo[];
  return [];
}

/** As medidas da mancha em px, lidas do próprio CSS (a mesma fonte do paginador). */
function medidasDaMancha(): { largura: number; altura: number } {
  const cs = getComputedStyle(document.documentElement);
  const largura = pxDe(cs.getPropertyValue('--mancha-w')) || pxDe(cs.getPropertyValue('--papel-w'));
  const altura = pxDe(cs.getPropertyValue('--mancha-h')) || pxDe(cs.getPropertyValue('--papel-h'));
  return { largura, altura };
}

/**
 * O aviso de transbordo é VISÍVEL na própria folha: o paginador não divide a
 * folha e o `.papel` tem `overflow: hidden`, então cortar em silêncio esconderia
 * conteúdo do autor. A altura é medida antes de fechar o HTML.
 */
const AVISO_TRANSBORDO = '<div class="folha-atividade-aviso" role="status" aria-live="polite">'
  + 'Conteúdo maior que a página</div>';

function htmlDaFolha({
  bloco, cabecalho, areas, rodape, estourou,
}: {
  bloco: { id?: string; dados?: Record<string, unknown> };
  cabecalho: string;
  areas: string;
  rodape: string;
  estourou: boolean;
}): string {
  const d = bloco.dados ?? {};
  const modelo = modeloDaFolha(d.modelo);
  const rotulo = rotuloAcessivelDaFolha(textoSimples(d.titulo || ''));
  return `<section class="folha-atividade" role="group" aria-label="${esc(rotulo)}"`
    + ` data-id="${esc(bloco.id)}" data-nome="Folha de atividade"`
    + ` data-modelo="${esc(modelo.id)}" data-papel="${esc(papelDaFolha(d.papel))}"`
    + ` data-densidade="${esc(densidadeDaFolha(d.densidade))}"`
    + (d.cabecalho === false ? ' data-sem-identificacao="sim"' : '')
    + (estourou ? ' data-transbordou="sim"' : '') + '>'
    + cabecalho
    + (estourou ? AVISO_TRANSBORDO : '')
    + `<div class="folha-atividade-areas">${areas}</div>`
    + rodape
    + '</section>';
}

/**
 * Altura (px) de UMA parte da folha, medida no `#medidor` dentro do próprio
 * `<article>`: é o article que resolve as variáveis (`--folha-vao` etc.) e as
 * margens do flex (o cabeçalho e o rodapé as têm). Medir o pedaço solto
 * perderia esse contexto e a conta sairia menor que a folha desenhada.
 */
function alturaDaParte(
  bloco: { id?: string; dados?: Record<string, unknown> },
  ctx: ContextoBloco,
  partes: { cabecalho?: string; areas?: string; rodape?: string },
  largura: number,
): number {
  return medir(htmlDaFolha({
    bloco,
    cabecalho: partes.cabecalho ?? '',
    areas: partes.areas ?? '',
    rodape: partes.rodape ?? '',
    estourou: false,
  }), largura).altura;
}

/** O cabeçalho: linha Nome/Turma/Data (opcional), título serifado e subtítulo. */
function htmlDoCabecalho(bloco: { id?: string; dados?: Record<string, unknown> }, ctx: ContextoBloco): string {
  const d = bloco.dados ?? {};
  const identificacao = d.cabecalho === false ? '' : '<div class="folha-atividade-identificacao">'
    + '<span class="folha-atividade-campo"><b>Nome:</b><span class="folha-atividade-linha"></span></span>'
    + '<span class="folha-atividade-campo"><b>Turma:</b><span class="folha-atividade-linha"></span></span>'
    + '<span class="folha-atividade-campo"><b>Data:</b><span class="folha-atividade-linha"></span></span>'
    + '</div>';
  return '<header class="folha-atividade-cabecalho">'
    + identificacao
    + `<h2 class="folha-atividade-titulo"${editavel(bloco, 'titulo')} data-placeholder="Título da atividade">`
    + comMarcas({ texto: d.titulo || '', ctx, bloco, campo: 'titulo' }) + '</h2>'
    + `<p class="folha-atividade-subtitulo"${editavel(bloco, 'subtitulo')} data-placeholder="Subtítulo ou orientação">`
    + comMarcas({ texto: d.subtitulo || '', ctx, bloco, campo: 'subtitulo' }) + '</p>'
    + '</header>';
}

/** As áreas do modelo, cada uma com os blocos de conteúdo que escolheram `_area`. */
function htmlDasAreas(bloco: { id?: string; dados?: Record<string, unknown> }, itens: ItemDeConteudo[]): string {
  const modelo = modeloDaFolha(bloco.dados?.modelo);
  const porArea = new Map<string, string[]>();
  for (const area of modelo.areas) porArea.set(area.id, []);
  for (const item of itens) {
    const area = areaDoBloco(item, modelo);
    const destino = porArea.get(area) || porArea.get(modelo.areas[0]?.id ?? 'a')!;
    destino.push(`<div class="folha-atividade-item" data-folha-bloco="${esc(item.id || '')}"`
      + ` data-area="${esc(area)}">${item.html}</div>`);
  }
  return modelo.areas.map((area) => {
    const conteudo = porArea.get(area.id) || [];
    const vazia = conteudo.length === 0;
    return `<section class="folha-atividade-area" data-area="${esc(area.id)}" role="group"`
      // `data-rotulo` guarda só o rótulo visível; o aria-label leva "Área: " para
      // o leitor de tela, sem mudar o texto que o CSS desenha (attr(data-rotulo)).
      + ` aria-label="${esc(rotuloAcessivelDaArea(area.rotulo))}" data-rotulo="${esc(area.rotulo)}"`
      + (vazia ? ' data-vazia="sim"' : '') + '>'
      + conteudo.join('')
      // A dica só aparece na tela: o @media print esconde pela classe.
      + (vazia ? `<p class="folha-atividade-area-vazia">${esc(TEXTO_AREA_VAZIA)}</p>` : '')
      + '</section>';
  }).join('');
}

/**
 * O rodapé: identificação do modelo, estado da folha e número da página (via
 * contador CSS). O número é só repetição visual e fica `aria-hidden`; o rodapé
 * inteiro NÃO fica, porque carrega o estado ao vivo (`aria-live="polite"`).
 */
function htmlDoRodape(bloco: { dados?: Record<string, unknown> }, estourou: boolean): string {
  const modelo = modeloDaFolha(bloco.dados?.modelo);
  return '<footer class="folha-atividade-rodape">'
    + `<span class="folha-atividade-rodape-rotulo">Folha de atividade · ${esc(modelo.rotulo)}</span>`
    + `<span class="folha-atividade-estado" aria-live="polite">${esc(textoEstadoDaFolha(estourou))}</span>`
    + '<span class="folha-atividade-numero" aria-hidden="true"></span>'
    + '</footer>';
}

export const folhaAtividade: DefinicaoBloco = {
  label: 'Folha de atividade',
  categoria: 'exercicios',
  fields: [
    { key: 'titulo', label: 'Título', tipo: TIPO_CAMPO.TEXTO, inline: true },
    { key: 'subtitulo', label: 'Subtítulo', tipo: TIPO_CAMPO.TEXTO, inline: true },
    { key: 'modelo', label: 'Modelo da folha', tipo: TIPO_CAMPO.ESCOLHA,
      opcoes: MODELOS_FOLHA.map((modelo) => [modelo.id, modelo.rotulo]),
      dica: 'o modelo define as áreas; use “Área” no bloco de conteúdo para escolher onde ele entra' },
    { key: 'papel', label: 'Fundo das áreas', tipo: TIPO_CAMPO.ESCOLHA,
      opcoes: [['branco', 'Em branco'], ['pautado', 'Pautado'], ['quadriculado', 'Quadriculado']] },
    { key: 'densidade', label: 'Densidade', tipo: TIPO_CAMPO.ESCOLHA,
      opcoes: [['normal', 'Normal'], ['compacta', 'Compacta']] },
    { key: 'cabecalho', label: 'Linha Nome / Turma / Data', tipo: 'alternancia',
      dica: 'imprime a identificação acima do título' },
  ],
  defaults: defaultsDoTipo(TIPO_BLOCO.FOLHA),
  colunaPadrao: COLUNA.TEXTO,
  espacos: { antes: 0, depois: 0 },
  dicaInline: 'O título e o subtítulo são escritos na própria folha. Os blocos comuns seguintes (até o próximo Folha ou Capítulo) são o conteúdo da folha; use “Área” no bloco para escolher uma área do modelo.',
  fatias: (b, ctx) => {
    // Cada folha numera as lacunas do começo (1, 2, 3…), como cada exercício.
    if (ctx.contadorLacunas) ctx.contadorLacunas.prox = 1;
    // Cabeçalho primeiro: ele pode conter nota de rodapé/lacuna, e a ordem dos
    // contadores tem de ser a ordem em que o texto aparece na folha.
    const cabecalho = htmlDoCabecalho(b, ctx);
    const itens = conteudoDaFolha(ctx);
    const areas = htmlDasAreas(b, itens);
    // Mede o rodapé com o texto do estado normal; se estourar, o estado final
    // muda o texto, mas o transbordo já está decidido (e só cresce, nunca some).
    const rodapeBase = htmlDoRodape(b, false);
    const { largura, altura: alturaDaMancha } = medidasDaMancha();
    // A altura REAL disponível para o conteúdo é a mancha menos o cabeçalho e o
    // rodapé — cada parte medida com o mesmo layout da folha, para as margens
    // do flex entrarem na conta. É a sobra (não a mancha cheia) que se compara
    // com o conteúdo, e a decisão fica na função pura `transbordou`.
    const alturaCabecalho = alturaDaParte(b, ctx, { cabecalho }, largura);
    const alturaRodape = alturaDaParte(b, ctx, { rodape: rodapeBase }, largura);
    const alturaConteudo = alturaDaParte(b, ctx, { areas }, largura);
    const alturaDisponivel = alturaDaMancha - alturaCabecalho - alturaRodape;
    const estourou = alturaDaMancha > 0 && transbordou(alturaConteudo, alturaDisponivel);
    const rodape = htmlDoRodape(b, estourou);
    const html = htmlDaFolha({ bloco: b, cabecalho, areas, rodape, estourou });
    return [{
      tipo: TIPO_BLOCO.FOLHA, id: b.id, nome: 'Folha de atividade',
      html: '', notas: [], fatiar: null,
      // Reusa o mesmo campo `prancha` da Prancha: `paginas.ts` o transforma em
      // uma folha inteira e o app o desenha em `section.papel`.
      prancha: { escuro: false, sangrar: false, raio: 0, html },
    }];
  },
  toTeX: (b, ctx) => {
    // O ambiente `folhaatividade` (referencia/atividade-folha.sty) abre e fecha
    // a página; o exportador entrega aqui o TeX dos blocos seguintes em
    // `ctx.folhaTeX`, já filtrado pela versão do material. A folha agrupa por
    // `_area` com a MESMA regra do paginador (`areaDoBloco`).
    const d = b.dados ?? {};
    const modelo = modeloDaFolha(d.modelo);
    const bruto = (ctx as { folhaTeX?: unknown } | undefined)?.folhaTeX;
    const itens = Array.isArray(bruto) ? bruto as ItemTeXDaFolha[] : [];
    const porArea = agruparTeXDaFolha(itens, modelo);
    const titulo = paraLaTeX(String(d.titulo ?? '').trim());
    const subtitulo = paraLaTeX(String(d.subtitulo ?? '').trim());
    const linhas: string[] = [
      `\\begin{folhaatividade}[${opcoesTeXDaFolha(d)}]{${titulo}}{${subtitulo}}`,
    ];
    for (const { area, tex } of porArea) {
      linhas.push(`\\begin{folhaarea}{${area}}`);
      if (tex.length) linhas.push(tex.join('\n\n'));
      linhas.push('\\end{folhaarea}');
    }
    linhas.push('\\end{folhaatividade}');
    return linhas.join('\n');
  },
  resumo: (b) => String(b.dados?.titulo || 'Folha de atividade').trim() || 'Folha de atividade',
};
