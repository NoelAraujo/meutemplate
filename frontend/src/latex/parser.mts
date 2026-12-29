/**
 * Parser estrutural de LaTeX para article/report/book — roda no navegador.
 *
 * Não compila TeX nem executa macros: reconhece a estrutura (títulos, parágrafos,
 * listas, tabelas, figuras, matemática, citações) e devolve blocos neutros que
 * `blocos.mts` converte para os blocos do editor. O que não tem equivalente é
 * preservado como LaTeX editável, com aviso — nada some em silêncio.
 *
 * Leitura de grupos balanceados, expansão limitada de macros textuais e
 * reconhecimento de listas/tabelas adaptam técnicas do parser Beamer do NuWell
 * (AGPL-3.0); ver docs/third-party/NUWELL-PARSER-ATTRIBUTION.md.
 */
import { lerTipografiaDaCapaTeX, semFonteDaCapaTeX, TITULO_DA_CAPA_TEX } from '../blocks/capa-tipografia.mts';
import { avisar, criarContexto, descartar } from './tipos.mts';
import type { BlocoLatex, Contexto, DadosBloco, DadosTitulo, DocumentoLatex } from './tipos.mts';
import {
  encontrarAmbiente, extrairAmbientes, extrairComando, lerArgumentos, lerGrupo, pularEspacos, removerComentarios,
} from './leitura.mts';
import type { Ambiente } from './leitura.mts';
import { converterEquacao, ehAmbienteDeEquacao, unificarEtiquetas } from './equacoes.mts';
import { converterFigura } from './figuras.mts';
import { ESPACO_DE_COMENTARIO, expandirTrechosComComandos, prepararMacros } from './macros.mts';
import { expandirCorpo } from './ambientes.mts';
import { finalizarMarcacao, negrito } from './marcacao.mts';
import { ErroImportacaoLatex } from './zip.mts';
import { lerModeloIta } from './modelo-ita.mts';
import { lerModeloUnip } from './modelo-unip.mts';
import { ajustarReferencias } from './referencias.mts';
import { converterTabelas } from './tabelas.mts';
import { TABELA_INTERNA } from './tabular.mts';
import { converterInline, textoInline } from './texto.mts';

type Convertido = Array<DadosBloco & { origem?: number }>;

// ---------------------------------------------------------------------------
// Listas e citações em bloco
// ---------------------------------------------------------------------------

const AMBIENTE_DE_LISTA = /^(?:itemize|enumerate|description|alineas)$/u;
/** Alíneas da ABNT: itens `a)`, `b)`… — o editor numera sozinho, em letras. */
const ehAlinea = (lista: Ambiente): boolean => lista.nome === 'alineas' || (lista.nome === 'enumerate' && /\\alph\*?/u.test(lista.opcoes ?? ''));

interface ItemBruto { termo: string; corpo: string }

/** Corta o corpo da lista em itens, respeitando chaves e ambientes aninhados. */
function dividirItens(texto: string): ItemBruto[] {
  const itens: Array<ItemBruto & { inicio: number }> = [];
  const marcador = /\\(?:(begin|end)\s*\{[^{}]*\}|(item)(?![A-Za-z])|[\s\S])/uy;
  let nivel = 0;
  const fecharItem = (fim: number): void => {
    const ultimo = itens[itens.length - 1];
    if (ultimo) ultimo.corpo = texto.slice(ultimo.inicio, fim).trim();
  };
  for (let i = 0; i < texto.length;) {
    if (texto[i] !== '\\') {
      if (texto[i] === '{') nivel++;
      else if (texto[i] === '}') nivel = Math.max(0, nivel - 1);
      i++;
      continue;
    }
    marcador.lastIndex = i;
    const achado = marcador.exec(texto);
    if (!achado) break;
    const fim = marcador.lastIndex;
    if (achado[1]) nivel += achado[1] === 'begin' ? 1 : -1;
    if (achado[2] && nivel === 0) {
      fecharItem(i);
      const termo = lerGrupo(texto, pularEspacos(texto, fim), '[', ']');
      itens.push({ termo: termo?.conteudo ?? '', corpo: '', inicio: termo?.fim ?? fim });
      i = termo?.fim ?? fim;
    } else i = fim;
  }
  fecharItem(texto.length);
  return itens;
}

/** Itens de uma lista como linhas de texto; cada nível abaixo ganha uma tabulação, como no editor. */
function linhasDaLista(lista: Ambiente, nivel: number, ctx: Contexto): string[] {
  return dividirItens(lista.corpo).flatMap(({ termo, corpo }) => {
    const { ambientes: sublistas, resto } = extrairAmbientes(corpo, AMBIENTE_DE_LISTA);
    if (sublistas.some((sublista) => (sublista.nome === 'enumerate') !== (lista.nome === 'enumerate'))) {
      avisar(ctx, 'lista_mista', 'A lista mistura itens numerados e com marcador; no editor todos os níveis usam o tipo da lista externa.');
    }
    // A etiqueta de um item numera o item, e o editor não tem referência a item de lista.
    const texto = textoInline(resto.replace(/\\label\s*\{[^{}]*\}/gu, ' '), ctx);
    const rotulo = termo && lista.nome !== 'alineas' ? `${lista.nome === 'description' ? negrito(textoInline(termo, ctx)) : textoInline(termo, ctx)} ` : '';
    const linha = `${rotulo}${texto}`.trim();
    return [
      ...(linha ? [`${'\t'.repeat(nivel)}${linha}`] : []),
      ...sublistas.flatMap((sublista) => linhasDaLista(sublista, nivel + 1, ctx)),
    ];
  });
}

const AMBIENTE_DE_CITACAO = /^(?:quote|quotation|displayquote|citacao|verse)$/u;
const AUTORIA_NO_FIM = /(?:\\\\(?:\[[^\]]*\])?|\n)\s*(?:(?:\\hfill|\\raggedleft|\\hspace\*?\{[^{}]*\})\s*(?:---?|—|–)?|---?|—|–)\s*([^\n]+?)\s*$/u;

/** Separa a autoria escrita no fim da citação (`--- Autor`, `\hfill Autor`, `flushright`). */
function separarAutoria(corpo: string): { texto: string; autor: string } {
  const alinhado = extrairAmbientes(corpo, /^flushright$/u);
  if (alinhado.ambientes.length === 1) {
    return { texto: alinhado.resto, autor: alinhado.ambientes[0].corpo.trim().replace(/^(?:---?|—|–)\s*/u, '') };
  }
  const achado = AUTORIA_NO_FIM.exec(corpo);
  return achado ? { texto: corpo.slice(0, achado.index), autor: achado[1] } : { texto: corpo, autor: '' };
}

function converterCitacaoEmBloco({ nome, corpo, opcoes }: Ambiente, ctx: Contexto): Convertido {
  const separada = separarAutoria(corpo);
  const texto = separada.texto.split(/\n\s*\n/u).map((paragrafo) => textoInline(paragrafo, ctx)).filter(Boolean).join('\n\n');
  const autor = separada.autor || (nome === 'displayquote' ? opcoes : '');
  return texto ? [{ tipo: 'citacao', texto, autor: textoInline(autor, ctx) }] : [];
}

// ---------------------------------------------------------------------------
// Ambientes
// ---------------------------------------------------------------------------

/** Ambientes só de aparência: o conteúdo segue como texto. O número é a quantidade de argumentos a pular. */
const AMBIENTES_TRANSPARENTES = new Map([
  ['fullwidth', 0], ['doublespace', 0], ['center', 0], ['flushleft', 0], ['flushright', 0], ['document', 0], ['subequations', 0],
  ['landscape', 0], ['threeparttable', 0], ['appendices', 0], ['abstract', 0], ['spacing', 1], ['minipage', 1], ['multicols', 1],
]);

/**
 * Converte `\begin{tcolorbox}...\end{tcolorbox}` (incluindo macros como `\ideia{título}{texto}`)
 * em bloco de destaque (`nota` com título opcional), preservando o quadro visual.
 */
function converterTcolorbox({ corpo, opcoes }: Ambiente, ctx: Contexto): Convertido {
  let titulo = '';
  let resto = corpo.trim();
  const tituloOpcao = /(?:^|,)\s*title\s*=\s*(?:\{([^{}]*)\}|([^,\]]*))/u.exec(opcoes);
  if (tituloOpcao) {
    titulo = textoInline((tituloOpcao[1] ?? tituloOpcao[2] ?? '').trim(), ctx);
  }
  if (!titulo) {
    // Padrão `\textbf{\color{mar}Título}\quad Texto` (como `\ideia{...}{...}`).
    const destaque = /^\\(?:textbf|emph)\s*\{/u.exec(resto);
    if (destaque) {
      const grupo = lerGrupo(resto, destaque[0].length - 1);
      if (grupo) {
        const apos = resto.slice(grupo.fim);
        const sep = /^\s*(?:\\(?:q?quad|hfill|par|newline)(?![A-Za-z])|\\\\|\n\s*\n)\s*/u.exec(apos);
        if (sep) {
          titulo = textoInline(grupo.conteudo, ctx);
          resto = apos.slice(sep[0].length);
        }
      }
    }
  }
  const texto = resto
    .split(/\n\s*\n|\\par(?![A-Za-z])/u)
    .map((p) => textoInline(p, ctx))
    .filter(Boolean)
    .join('\n\n');
  if (!titulo && !texto) return [];
  return [{ tipo: 'nota', titulo, texto }];
}

function converterCodigo({ nome, corpo, opcoes }: Ambiente): DadosBloco {
  const minted = nome === 'minted' ? lerGrupo(corpo, pularEspacos(corpo, 0)) : null;
  const dialeto = /language\s*=\s*\{?(?:\[([^\]]*)\])?([A-Za-z+#]+)\}?/u.exec(opcoes);
  // `language={[Sharp]C}` é C#, que o editor não realça: o mais próximo é o C.
  const linguagem = minted?.conteudo ?? (dialeto ? (dialeto[1]?.toLowerCase() === 'sharp' ? 'C' : dialeto[2]) : '');
  const legenda = /(?:^|,)\s*caption\s*=\s*(\{(?:[^{}]|\{[^{}]*\})*\}|[^,\]]*)/u.exec(opcoes)?.[1] ?? '';
  const titulo = legenda.replace(/^\{|\}$/gu, '').replace(/\\_/gu, '_').trim();
  return { tipo: 'codigo', codigo: corpo.slice(minted?.fim ?? 0).replace(/^\s*\n|\s+$/gu, ''), linguagem, ...(titulo ? { titulo } : {}) };
}

const TAMANHO_TITULO_CAPA = /\\(?:Huge|huge|LARGE)(?![A-Za-z])|\\fontsize\s*\{\s*(\d+(?:\.\d+)?)\s*\}/u;

function pontuacaoTituloCapa(trecho: string): number {
  if (TITULO_DA_CAPA_TEX.test(trecho)) return 1000;
  const m = TAMANHO_TITULO_CAPA.exec(trecho);
  if (m) {
    if (m[1]) {
      const pt = Number(m[1]);
      return pt >= 20 ? 100 + pt : pt;
    }
    if (m[0] === '\\Huge') return 125;
    if (m[0] === '\\huge') return 120;
    return 115;
  }
  if (/\\Large(?![A-Za-z])/u.test(trecho)) return 40;
  return 0;
}

function limparLinhaCapa(texto: string): string {
  const plano = texto.replace(/\s*\n+\s*/gu, ' ').replace(/\s{2,}/gu, ' ').trim();
  return /^\*\*[^*]+\*\*$/u.test(plano) ? plano.slice(2, -2).trim() : plano;
}

/**
 * Converte `\begin{titlepage}...\end{titlepage}` em bloco `capa` estruturado
 * (selo/categoria, título, subtítulo, descrição/autoria e data), preservando
 * eventuais imagens reais e omitindo decorações TikZ puras.
 */
function converterTitlepage(ambiente: Ambiente, ctx: Contexto): Convertido {
  const { ambientes: decoracoes, resto } = extrairAmbientes(ambiente.corpo, /^(?:tikzpicture|pgfpicture)$/u);
  if (decoracoes.length) {
    avisar(ctx, 'capa_decoracao_ignorada', 'Elementos gráficos decorativos da capa foram omitidos; os dados da capa foram importados.');
  }
  // `\par` no fim de um grupo (`{\Large Texto\par}`) precisa encerrar o parágrafo fora das chaves.
  const normalizado = semFonteDaCapaTeX(resto)
    .replace(/\\par(?![A-Za-z])(\s*\})/gu, '$1\n\n')
    .replace(/\\(?:par|vfill)(?![A-Za-z])/gu, '\n\n');

  const fatias = normalizado.split(/\n[^\S\n]*\n+/u).map((s) => s.trim()).filter(Boolean);
  const textos: Array<{ texto: string; pontos: number }> = [];
  const extras: DadosBloco[] = [];

  for (const fatia of fatias) {
    const pontos = pontuacaoTituloCapa(fatia);
    for (const bloco of parseBlocos(fatia, ambiente.inicioCorpo, ctx)) {
      if (bloco.tipo === 'paragrafo') textos.push({ texto: limparLinhaCapa(bloco.texto), pontos });
      else extras.push(bloco);
    }
  }
  if (!textos.length) return extras;

  let indiceTitulo = 0;
  let melhor = 0;
  textos.forEach(({ pontos }, i) => {
    if (pontos > melhor) {
      melhor = pontos;
      indiceTitulo = i;
    }
  });

  const antes = textos.slice(0, indiceTitulo).map((t) => t.texto).filter(Boolean);
  const depois = textos.slice(indiceTitulo + 1).map((t) => t.texto).filter(Boolean);
  const pareceData = (s: string): boolean => /\b(?:19|20)\d{2}\b/u.test(s);

  const etiqueta = antes.join(' · ');
  const titulo = textos[indiceTitulo].texto;
  let subtitulo = '';
  let descricao = '';
  let data = '';

  if (depois.length >= 3) {
    subtitulo = depois[0];
    data = depois[depois.length - 1];
    descricao = depois.slice(1, -1).join(' · ');
  } else if (depois.length === 2) {
    if (pareceData(depois[1])) {
      subtitulo = depois[0];
      data = depois[1];
    } else {
      subtitulo = depois[0];
      descricao = depois[1];
    }
  } else if (depois.length === 1) {
    if (pareceData(depois[0])) data = depois[0];
    else subtitulo = depois[0];
  }

  const tipografia = lerTipografiaDaCapaTeX(resto);
  return [
    { tipo: 'capa', etiqueta, titulo, subtitulo, descricao, data, ...(Object.keys(tipografia).length ? { tipografia } : {}) },
    ...extras,
  ];
}

function converterAmbiente(ambiente: Ambiente, fonte: string, ctx: Contexto): Convertido {
  const { nome, corpo } = ambiente;
  if (nome === 'comment') return [];
  if (nome === 'titlepage') return converterTitlepage(ambiente, ctx);
  if (nome === 'tcolorbox') return converterTcolorbox(ambiente, ctx);
  if (AMBIENTE_DE_LISTA.test(nome)) {
    return [{ tipo: 'lista', itens: linhasDaLista(ambiente, 0, ctx).join('\n'), ordenada: nome === 'enumerate' || nome === 'alineas', ...(ehAlinea(ambiente) ? { alfabetica: true } : {}) }];
  }
  if (ehAmbienteDeEquacao(nome)) return [converterEquacao(ambiente, ctx)];
  if (/^(?:verbatim\*?|Verbatim|lstlisting|minted)$/u.test(nome)) return [converterCodigo(ambiente)];
  if (AMBIENTE_DE_CITACAO.test(nome)) return converterCitacaoEmBloco(ambiente, ctx);
  const argumentos = AMBIENTES_TRANSPARENTES.get(nome);
  if (argumentos !== undefined) {
    if (nome === 'abstract') {
      avisar(ctx, 'resumo_como_texto', 'O resumo (abstract) entrou como parágrafos comuns; se o modelo tiver uma folha de resumo, mova o texto para lá.');
    }
    const inicio = lerArgumentos(corpo, 0, argumentos).fim;
    return parseBlocos(corpo.slice(inicio), ambiente.inicioCorpo + inicio, ctx);
  }
  if (nome === 'marginfigure') {
    return converterFigura(corpo, fonte, ctx).map(bloco => bloco.tipo === 'figura' ? { ...bloco, lateral: true } : bloco);
  }
  if (/^(?:figure|wrapfigure|SCfigure)\*?$/u.test(nome)) return converterFigura(corpo, fonte, ctx);
  if (TABELA_INTERNA.test(nome) || /^(?:table|quadro|sidewaystable)\*?$/u.test(nome)) {
    const tabelas = converterTabelas(ambiente, ctx);
    if (tabelas.length) return tabelas;
    if (/\\includegraphics/u.test(corpo)) return converterFigura(corpo, fonte, ctx);
  }
  avisar(ctx, 'ambiente_nao_convertido',
    `O ambiente “${nome}” não tem bloco equivalente; foi mantido como LaTeX editável e não será executado.`);
  return [{ tipo: 'latex', latex: fonte, ambiente: nome }];
}

// ---------------------------------------------------------------------------
// Títulos e parágrafos
// ---------------------------------------------------------------------------

const TITULO = /\\(part|chapter|section|subsection|subsubsection|paragraph|subparagraph)(\*?)(?:\s*\[([^\]]*)\])?\s*\{/uy;

/** Nível do editor (1 = capítulo) para cada comando de seção; em documentos com `\chapter` tudo desce um nível. */
function nivelDoTitulo(comando: string, temCapitulo: boolean): number {
  const base: Record<string, number> = {
    part: 1, chapter: 1, section: 1, subsection: 2, subsubsection: 3, paragraph: 4, subparagraph: 4,
  };
  const deslocamento = temCapitulo && ['section', 'subsection', 'subsubsection'].includes(comando) ? 1 : 0;
  return base[comando] + deslocamento;
}

function lerTitulo(texto: string, indice: number, ctx: Contexto): { bloco: DadosTitulo; fim: number } | null {
  TITULO.lastIndex = indice;
  const achado = TITULO.exec(texto);
  if (!achado) return null;
  const grupo = lerGrupo(texto, TITULO.lastIndex - 1);
  if (!grupo) return null;
  if (achado[3]) descartar(ctx, `Título curto: ${achado[3]}`);
  const rotulo = extrairComando(grupo.conteudo, 'label');
  const bloco: DadosTitulo = {
    tipo: 'titulo', nivel: nivelDoTitulo(achado[1], ctx.temCapitulo),
    titulo: textoInline(rotulo?.resto ?? grupo.conteudo, ctx),
    etiqueta: unificarEtiquetas(rotulo?.argumentos ?? [], ctx),
    ...(achado[2] === '*' ? { semNumero: true } : {}),
    ...(achado[1] === 'part' ? { parte: ctx.palavraDaParte } : {}),
    ...(achado[2] === '*' && /^(?:sub)?paragraph$/u.test(achado[1]) ? { emLinha: true } : {}),
  };
  // O `\label` depois do título é lido como texto e se liga ao título em vigor.
  ctx.tituloAtual = bloco;
  return { bloco, fim: grupo.fim };
}

/** Parágrafo: o texto vira um ou mais blocos (equações e imagens soltas saem como blocos próprios). */
function converterParagrafo(texto: string, ctx: Contexto): Convertido {
  const blocos: Convertido = [];
  const notas: Convertido = [];
  let corrente = '';
  const descarregar = (): void => {
    const limpo = finalizarMarcacao(corrente);
    if (limpo) blocos.push({ tipo: 'paragrafo', texto: limpo });
    corrente = '';
  };
  for (const segmento of converterInline(texto, ctx)) {
    if (typeof segmento === 'string') corrente += segmento;
    else if (segmento.tipo === 'nota') notas.push(segmento);
    else { descarregar(); blocos.push(segmento); }
  }
  descarregar();
  return [...blocos, ...notas];
}

const LIMITE_DE_PARAGRAFO = /\n[^\S\n]*\n|\\par(?![A-Za-z])|\\(?:part|chapter|section|subsection|subsubsection|paragraph|subparagraph)\*?\s*[[{]|\\begin\s*\{/uy;

/** Fim do parágrafo: linha em branco ou começo de outra estrutura, fora de chaves. */
function proximoLimiteDeParagrafo(texto: string, desde: number): number {
  let nivel = 0;
  let dentroDeChaves = -1;
  for (let i = desde; i < texto.length; i++) {
    LIMITE_DE_PARAGRAFO.lastIndex = i;
    if (i > desde && LIMITE_DE_PARAGRAFO.test(texto)) {
      if (nivel <= 0) return i;
      if (dentroDeChaves < 0) dentroDeChaves = i;
    }
    if (texto[i] === '\\') i++;
    else if (texto[i] === '{') nivel++;
    else if (texto[i] === '}') nivel--;
  }
  // Chave que nunca fecha não pode engolir o resto do documento.
  return nivel > 0 && dentroDeChaves >= 0 ? dentroDeChaves : texto.length;
}

/** Grupo que cerca blocos inteiros (`{\small … }`): o conteúdo é lido como se não houvesse chaves. */
function lerGrupoDeBlocos(texto: string, indice: number): string | null {
  const grupo = lerGrupo(texto, indice);
  return grupo && /\n\s*\n|\\begin\s*\{/u.test(grupo.conteudo) ? grupo.conteudo : null;
}

/** `base` é a posição de `texto` dentro do texto expandido, para que a origem dos blocos aninhados fique correta. */
function parseBlocos(texto: string, base: number, ctx: Contexto): BlocoLatex[] {
  const saida: BlocoLatex[] = [];
  const adicionar = (convertidos: Convertido, origem: number): void => {
    for (const bloco of [...convertidos, ...ctx.sobras.splice(0)]) {
      // O título em vigor ainda pode receber uma etiqueta: o bloco é o mesmo objeto.
      saida.push(Object.assign(bloco, { origem: (bloco as BlocoLatex).origem ?? origem }));
    }
  };
  for (let indice = pularEspacos(texto, 0); indice < texto.length; indice = pularEspacos(texto, indice)) {
    const origem = base + indice;
    ctx.origemAtual = origem;

    const titulo = lerTitulo(texto, indice, ctx);
    if (titulo) { adicionar([titulo.bloco], origem); indice = titulo.fim; continue; }

    const ambiente = texto.startsWith('\\begin', indice) ? encontrarAmbiente(texto, indice) : null;
    if (ambiente) {
      adicionar(converterAmbiente(ambiente, texto.slice(indice, ambiente.fim), ctx), origem);
      indice = ambiente.fim;
      continue;
    }
    const grupo = lerGrupoDeBlocos(texto, indice);
    if (grupo !== null) {
      adicionar(parseBlocos(grupo, origem + 1, ctx), origem);
      indice += grupo.length + 2;
      continue;
    }
    const fim = proximoLimiteDeParagrafo(texto, indice);
    adicionar(converterParagrafo(texto.slice(indice, fim), ctx), origem);
    indice = fim;
  }
  return saida;
}

// ---------------------------------------------------------------------------
// Documento
// ---------------------------------------------------------------------------

/** Metadados do preâmbulo; os avisos daqui não interessam ao relatório. */
function lerMetadados(texto: string, capa: boolean): DocumentoLatex['meta'] {
  const ler = (comando: string): string | undefined => {
    // Classe institucional parte o valor: `\author{Nome}{Sobrenome}` e `\date{11}{Junho}{2026}` na ita.cls.
    const achado = new RegExp(`\\\\${comando}(?![A-Za-z@])\\s*(?:\\[[^\\]]*\\]\\s*)?`, 'u').exec(texto);
    const grupos: string[] = [];
    for (let grupo = achado && lerGrupo(texto, achado.index + achado[0].length); grupo; grupo = lerGrupo(texto, grupo.fim)) {
      grupos.push(grupo.conteudo);
    }
    const valor = grupos.join(' ').trim();
    return (valor && textoInline(valor.replace(/\s*\\and(?![A-Za-z])/gu, ', '), criarContexto(false))) || undefined;
  };
  const data = ler('date');
  return { ...(capa ? { capa, editora: ler('publisher') } : {}), titulo: ler('title'), autores: ler('author'), data: data === '\\today' ? undefined : data };
}

const INICIO_DE_POS_TEXTUAL = /\\(appendix|annex|backmatter)(?![A-Za-z@])|\\begin\s*\{appendices\}/gu;

/**
 * `\paragraph*{NPI e tempo.} Texto…` é um título que CORRE dentro do parágrafo, em negrito. Como
 * título de linha própria ficaria diferente do PDF; vira a abertura do parágrafo: `**NPI e tempo.** Texto…`.
 * Com `\label` ou sem parágrafo logo depois, continua título (não há onde embutir).
 */
/** "Fonte: …" logo depois de um código é o crédito dele (listagem), não um parágrafo solto. */
function juntarFonteDoCodigo(blocos: BlocoLatex[]): void {
  for (let i = blocos.length - 2; i >= 0; i--) {
    const codigo = blocos[i];
    const seguinte = blocos[i + 1];
    if (codigo.tipo !== 'codigo' || seguinte.tipo !== 'paragrafo') continue;
    const fonte = /^\s*(?:Fonte|Source)\s*:\s*([^\n]+?)\s*$/iu.exec(seguinte.texto);
    if (!fonte) continue;
    codigo.credito = fonte[1];
    blocos.splice(i + 1, 1);
  }
}

function juntarTitulosEmLinha(blocos: BlocoLatex[]): void {
  for (let i = blocos.length - 2; i >= 0; i -= 1) {
    const titulo = blocos[i];
    const seguinte = blocos[i + 1];
    if (titulo.tipo !== 'titulo' || !titulo.emLinha) continue;
    if (titulo.etiqueta || seguinte.tipo !== 'paragrafo' || !titulo.titulo.trim()) {
      delete titulo.emLinha;
      continue;
    }
    blocos.splice(i, 2, { ...seguinte, texto: `**${titulo.titulo.trim()}** ${seguinte.texto}`, origem: titulo.origem });
  }
  for (const bloco of blocos) if (bloco.tipo === 'titulo') delete bloco.emLinha;
}

/** Marca os capítulos que o autor pôs depois de `\appendix` ou `\annex`. */
function marcarPosTextuais(texto: string, blocos: BlocoLatex[]): void {
  const inicios = [...texto.matchAll(INICIO_DE_POS_TEXTUAL)].map((achado) => ({
    posicao: achado.index,
    elemento: achado[1] === 'backmatter' ? null : achado[1] === 'annex' ? 'anexo' as const : 'apendice' as const,
  }));
  if (!inicios.length) return;
  for (const bloco of blocos) {
    if (bloco.tipo !== 'titulo' || bloco.nivel !== 1 || bloco.semNumero || bloco.parte) continue;
    const elemento = inicios.findLast(({ posicao }) => posicao <= bloco.origem)?.elemento;
    if (elemento) bloco.elemento = elemento;
  }
}

/** `\newenvironment{x}[n]{início}{fim}` no corpo é definição, não texto: vira espaço (posições intactas). */
function semDefinicoesDeAmbiente(corpo: string): string {
  let saida = corpo;
  for (const achado of corpo.matchAll(/\\(?:new|renew|provide)environment\*?(?![A-Za-z])/gu)) {
    const fim = lerArgumentos(corpo, achado.index + achado[0].length, 3).fim;
    if (fim > achado.index + achado[0].length) saida = saida.slice(0, achado.index) + saida.slice(achado.index, fim).replace(/[^\n]/gu, ' ') + saida.slice(fim);
  }
  return saida;
}

/**
 * Converte um documento LaTeX (já com `\input`/`\include` expandidos) em blocos neutros.
 * `definicoes` são fontes extras de macros textuais, como os `.sty` do projeto.
 */
export function parseLatex(textoOriginal: string, definicoes = '', somenteModelos = false): DocumentoLatex {
  const original = removerComentarios(textoOriginal);
  const inicio = /\\begin\s*\{document\}/u.exec(original);
  const inicioCorpo = inicio ? inicio.index + inicio[0].length : 0;
  const fimDocumento = inicio ? /\\end\s*\{document\}/u.exec(original.slice(inicioCorpo)) : null;
  const fimCorpo = fimDocumento ? inicioCorpo + fimDocumento.index : original.length;
  const preambulo = inicio ? original.slice(0, inicio.index) : '';
  const macros = `${removerComentarios(definicoes)}\n${preambulo}`;

  // As mesmas posições de `macros`, com o lugar dos comentários marcado para as definições.
  const definicoesMarcadas = `${removerComentarios(definicoes, ESPACO_DE_COMENTARIO)}\n`
    + (inicio ? removerComentarios(textoOriginal, ESPACO_DE_COMENTARIO).slice(0, inicio.index) : '');

  const reconhecido = lerModeloIta(original, inicioCorpo, fimCorpo, macros)
    ?? lerModeloUnip(original, inicioCorpo, fimCorpo, macros);
  if (somenteModelos && !reconhecido) {
    throw new ErroImportacaoLatex('O MeuTemplate importa apenas modelos reconhecidos do ITA e da UNIP. Escolha um arquivo .tex ou .zip de um desses modelos.');
  }
  const corpo = reconhecido?.corpo ?? original.slice(inicioCorpo, fimCorpo);

  const classe = /\\documentclass(?:\s*\[[^\]]*\])?\s*\{([^}]+)\}/u.exec(preambulo);
  const ctx = criarContexto(/\\chapter(?![A-Za-z])/u.test(corpo) || (!!classe && /\b(?:book|report|memoir)\b/u.test(classe[1])));

  if (/\b(?:brazil|brazilian|portugu[eê]s|portuguese|portuges)\b/iu.test(preambulo)) ctx.palavraDaParte = 'Parte';

  const capa = /\\maketitle\b/u.test(corpo) && /\\(?:chapter|begin\{titlepage\})/u.test(corpo);
  const preparacao = prepararMacros(original, definicoesMarcadas);
  ctx.meta = lerMetadados(expandirTrechosComComandos(preparacao, ['title', 'author', 'date', 'publisher']), capa);
  const { texto, mapa } = expandirCorpo(semDefinicoesDeAmbiente(corpo), definicoesMarcadas);
  const blocos = parseBlocos(texto, 0, ctx);
  ajustarReferencias(blocos, ctx);
  juntarTitulosEmLinha(blocos);
  juntarFonteDoCodigo(blocos);
  marcarPosTextuais(texto, blocos);

  const paraOriginal = (posicao: number): number =>
    inicioCorpo + (mapa ? mapa[Math.min(Math.max(posicao, 0), mapa.length - 1)] ?? 0 : posicao);
  for (const item of [...blocos, ...ctx.avisos, ...ctx.descartes]) item.origem = paraOriginal(item.origem);

  return {
    meta: ctx.meta, modelo: reconhecido?.modelo ?? null,
    blocos, avisos: [...(reconhecido?.avisos ?? []), ...ctx.avisos], descartes: ctx.descartes,
    citacoes: [...new Set([...(reconhecido?.citacoes ?? []), ...ctx.citacoes])],
  };
}
