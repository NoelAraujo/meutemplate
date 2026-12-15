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
  FORMATOS_FOLHA, ROTULO_FORMATO_FOLHA, caixaDoFormato, camposDoCabecalho, formatoDaFolha,
  ordemDeExibicaoDaFolha, textoDePontos, totalDePontos, versaoDaFolha, versaoEmbaralha,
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
  bloco, cabecalho, areas, rodape, estourou, copia = false, par = false,
}: {
  bloco: { id?: string; dados?: Record<string, unknown> };
  cabecalho: string;
  areas: string;
  rodape: string;
  estourou: boolean;
  /** A segunda via do formato "duas por página": só leitura, sem ids nem campos. */
  copia?: boolean;
  /** Envolve a folha e a cópia com a linha de corte (só no HTML final, não na medição). */
  par?: boolean;
}): string {
  const d = bloco.dados ?? {};
  const modelo = modeloDaFolha(d.modelo);
  const formato = formatoDaFolha(d.formato);
  const rotulo = rotuloAcessivelDaFolha(textoSimples(d.titulo || ''));
  const secao = `<section class="folha-atividade${copia ? ' folha-atividade-copia' : ''}" role="group" aria-label="${esc(rotulo)}"`
    + ` data-id="${esc(bloco.id)}" data-nome="Folha de atividade"`
    + ` data-modelo="${esc(modelo.id)}" data-papel="${esc(papelDaFolha(d.papel))}"`
    + ` data-densidade="${esc(densidadeDaFolha(d.densidade))}" data-formato="${formato}"`
    + (versaoDaFolha(d.versao) ? ` data-versao="${versaoDaFolha(d.versao)}"` : '')
    + (d.cabecalho === false ? ' data-sem-identificacao="sim"' : '')
    + (estourou ? ' data-transbordou="sim"' : '') + '>'
    + cabecalho
    + (estourou ? AVISO_TRANSBORDO : '')
    + `<div class="folha-atividade-areas">${areas}</div>`
    + rodape
    + '</section>';
  if (copia) return somenteLeitura(secao);
  if (!par || formato !== FORMATOS_FOLHA.DUAS) return secao;
  return '<div class="folha-atividade-par">' + secao
    + '<div class="folha-atividade-corte" aria-hidden="true"><span>✂ recorte aqui</span></div>'
    + htmlDaFolha({ bloco, cabecalho, areas, rodape, estourou, copia: true }) + '</div>';
}

/**
 * A segunda via é um retrato: sai sem ids, campos editáveis e botões, para o
 * editor e o leitor de tela enxergarem UMA folha só.
 */
function somenteLeitura(html: string): string {
  return html
    .replace(/<button\b[^>]*data-adicionar-area[\s\S]*?<\/button>/g, '')
    .replace(/ (?:data-id|data-nome|data-campo|data-folha-bloco|contenteditable|spellcheck|data-lacuna)="[^"]*"/g, '')
    .replace(/<section class="folha-atividade folha-atividade-copia" role="group"/, '<section class="folha-atividade folha-atividade-copia" aria-hidden="true"');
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

/** O cabeçalho: escola, linha de identificação, título serifado e subtítulo. */
function htmlDoCabecalho(
  bloco: { id?: string; dados?: Record<string, unknown> }, ctx: ContextoBloco, totalPontos: number,
): string {
  const d = bloco.dados ?? {};
  const campos = camposDoCabecalho(d).map((nome) =>
    `<span class="folha-atividade-campo"><b>${esc(nome)}:</b><span class="folha-atividade-linha"></span></span>`);
  if (d.nota === true && totalPontos > 0) {
    campos.push(`<span class="folha-atividade-campo folha-atividade-campo-nota"><b>Nota:</b>`
      + `<span class="folha-atividade-linha"></span><span class="folha-atividade-total">/ ${esc(String(totalPontos).replace('.', ','))}</span></span>`);
  } else if (d.nota === true) {
    campos.push('<span class="folha-atividade-campo folha-atividade-campo-nota"><b>Nota:</b><span class="folha-atividade-linha"></span></span>');
  }
  const identificacao = d.cabecalho === false ? ''
    : `<div class="folha-atividade-identificacao">${campos.join('')}</div>`;
  const escola = String(d.escola ?? '').trim();
  const versao = versaoDaFolha(d.versao);
  const faixa = escola || versao
    ? '<div class="folha-atividade-escola">'
      + (escola ? `<span>${esc(escola)}</span>` : '')
      + (versao ? `<span class="folha-atividade-versao">Versão ${versao}</span>` : '') + '</div>' : '';
  return '<header class="folha-atividade-cabecalho">'
    + faixa
    + identificacao
    + `<h2 class="folha-atividade-titulo"${editavel(bloco, 'titulo')} data-placeholder="Título da atividade">`
    + comMarcas({ texto: d.titulo || '', ctx, bloco, campo: 'titulo' }) + '</h2>'
    + `<p class="folha-atividade-subtitulo"${editavel(bloco, 'subtitulo')} data-placeholder="Subtítulo ou orientação">`
    + comMarcas({ texto: d.subtitulo || '', ctx, bloco, campo: 'subtitulo' }) + '</p>'
    + '</header>';
}

/**
 * Embaralhando as questões, o número impresso (01 /, 02 /…) acompanha a ordem
 * NOVA: as questões trocam de lugar, mas a prova continua contando 1, 2, 3.
 */
function renumerarTitulos(originais: ItemDeConteudo[], exibidos: ItemDeConteudo[]): ItemDeConteudo[] {
  const padrao = /<span class="num">([^<]*) \/<\/span>/;
  const numeros = originais.filter((i) => i.tipo === 'exercicio-titulo').map((i) => padrao.exec(i.html)?.[1] ?? '');
  if (numeros.every((n) => !n)) return exibidos;
  let proximo = 0;
  return exibidos.map((item) => (item.tipo !== 'exercicio-titulo' ? item
    : { ...item, html: item.html.replace(padrao, `<span class="num">${numeros[proximo++] ?? ''} /</span>`) }));
}

/** As áreas do modelo, cada uma com os blocos de conteúdo que escolheram `_area`. */
function htmlDasAreas(bloco: { id?: string; dados?: Record<string, unknown> }, original: ItemDeConteudo[]): string {
  const modelo = modeloDaFolha(bloco.dados?.modelo);
  // Versão B/C: as questões trocam de lugar dentro de cada área.
  const itens = versaoEmbaralha(bloco.dados?.versao)
    ? renumerarTitulos(original, ordemDeExibicaoDaFolha(original, modelo, bloco.id, bloco.dados?.versao))
    : original;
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
      // Botão da tela: "+ Adicionar aqui" (some na impressão e fica fora do .tex).
      + `<button type="button" class="folha-atividade-adicionar" data-adicionar-area="${esc(area.id)}"`
      + ` contenteditable="false" aria-label="Adicionar bloco na área ${esc(area.rotulo)}">`
      + '+ Adicionar aqui</button>'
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
function htmlDoRodape(bloco: { dados?: Record<string, unknown> }, estourou: boolean, totalPontos = 0): string {
  const modelo = modeloDaFolha(bloco.dados?.modelo);
  const formato = formatoDaFolha(bloco.dados?.formato);
  const sufixo = formato === FORMATOS_FOLHA.PAGINA ? '' : ` · ${ROTULO_FORMATO_FOLHA[formato]}`;
  return '<footer class="folha-atividade-rodape">'
    + `<span class="folha-atividade-rodape-rotulo">Folha de atividade · ${esc(modelo.rotulo)}${esc(sufixo)}`
    + (totalPontos > 0 ? ` · Total: ${esc(textoDePontos(totalPontos))}` : '') + '</span>'
    + `<span class="folha-atividade-estado" aria-live="polite">${esc(textoEstadoDaFolha(estourou))}</span>`
    + '<span class="folha-atividade-numero" aria-hidden="true"></span>'
    + '</footer>';
}

/** O TeX dos filhos na ordem da versão; o número "01 /" dos títulos é refeito em sequência. */
function ordenarTeXPelaVersao(
  itens: ItemTeXDaFolha[], modelo: ReturnType<typeof modeloDaFolha>, folhaId: unknown, versao: unknown,
): ItemTeXDaFolha[] {
  const ordem = ordemDeExibicaoDaFolha(itens.map((i) => i.bloco), modelo, folhaId, versao);
  const exibidos = ordem.map((bloco) => itens.find((i) => i.bloco === bloco)!).filter(Boolean);
  const padrao = /\\textbf\{(\d+) \//;
  const numeros = itens.filter((i) => i.bloco.tipo === 'exercicio-titulo').map((i) => padrao.exec(i.tex)?.[1] ?? '');
  let proximo = 0;
  return exibidos.map((i) => (i.bloco.tipo !== 'exercicio-titulo' || !numeros[proximo] ? i
    : { ...i, tex: i.tex.replace(padrao, `\\textbf{${numeros[proximo++]} /`) }));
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
      opcoes: [['branco', 'Em branco'], ['pautado', 'Pautado'], ['quadriculado', 'Quadriculado'],
        ['caligrafia', 'Caligrafia'], ['milimetrado', 'Milimetrado'], ['pontilhado', 'Pontilhado']] },
    { key: 'formato', label: 'Formato da folha', tipo: TIPO_CAMPO.ESCOLHA,
      opcoes: [['pagina', ROTULO_FORMATO_FOLHA.pagina], ['duas', ROTULO_FORMATO_FOLHA.duas], ['a5', ROTULO_FORMATO_FOLHA.a5]],
      dica: 'Duas por página repete a atividade com uma linha de corte; A5 reserva um quarto do papel A4.' },
    { key: 'versao', label: 'Versão da prova', tipo: TIPO_CAMPO.ESCOLHA,
      opcoes: [['', 'Sem versão'], ['A', 'Versão A (ordem do autor)'], ['B', 'Versão B (embaralhada)'], ['C', 'Versão C (embaralhada)']],
      dica: 'B e C embaralham as questões e as alternativas; o gabarito acompanha a ordem.' },
    { key: 'densidade', label: 'Densidade', tipo: TIPO_CAMPO.ESCOLHA,
      opcoes: [['normal', 'Normal'], ['compacta', 'Compacta']] },
    { key: 'cabecalho', label: 'Linha de identificação', tipo: 'alternancia',
      dica: 'imprime a identificação acima do título' },
    { key: 'camposCabecalho', label: 'Campos da identificação', tipo: TIPO_CAMPO.TEXTO,
      dica: 'Separados por vírgula, até 6. Vazio = Nome, Turma, Data.' },
    { key: 'escola', label: 'Escola ou disciplina', tipo: TIPO_CAMPO.TEXTO,
      dica: 'Aparece em letras pequenas acima da identificação.' },
    { key: 'nota', label: 'Campo “Nota: ___ / total”', tipo: 'alternancia',
      dica: 'O total é a soma dos pontos das questões da folha.' },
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
    const itens = conteudoDaFolha(ctx);
    const totalPontos = totalDePontos(itens);
    const cabecalho = htmlDoCabecalho(b, ctx, totalPontos);
    const areas = htmlDasAreas(b, itens);
    // Mede o rodapé com o texto do estado normal; se estourar, o estado final
    // muda o texto, mas o transbordo já está decidido (e só cresce, nunca some).
    const rodapeBase = htmlDoRodape(b, false, totalPontos);
    // O formato (duas por página, A5) diminui a caixa que o conteúdo pode ocupar.
    const { largura, altura: alturaDaMancha } = caixaDoFormato(formatoDaFolha(b.dados?.formato), medidasDaMancha());
    // A altura REAL disponível para o conteúdo é a mancha menos o cabeçalho e o
    // rodapé — cada parte medida com o mesmo layout da folha, para as margens
    // do flex entrarem na conta. É a sobra (não a mancha cheia) que se compara
    // com o conteúdo, e a decisão fica na função pura `transbordou`.
    const alturaCabecalho = alturaDaParte(b, ctx, { cabecalho }, largura);
    const alturaRodape = alturaDaParte(b, ctx, { rodape: rodapeBase }, largura);
    const alturaConteudo = alturaDaParte(b, ctx, { areas }, largura);
    const alturaDisponivel = alturaDaMancha - alturaCabecalho - alturaRodape;
    const estourou = alturaDaMancha > 0 && transbordou(alturaConteudo, alturaDisponivel);
    const rodape = htmlDoRodape(b, estourou, totalPontos);
    const html = htmlDaFolha({ bloco: b, cabecalho, areas, rodape, estourou, par: true });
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
    const originais = Array.isArray(bruto) ? bruto as ItemTeXDaFolha[] : [];
    // Versão B/C: mesma ordem da tela, e os números dos títulos seguem a ordem nova.
    const itens = versaoEmbaralha(d.versao) ? ordenarTeXPelaVersao(originais, modelo, b.id, d.versao) : originais;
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
