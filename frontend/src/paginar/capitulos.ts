// filepath: web/src/paginar/capitulos.ts
// ============================================================================
// CAPÍTULOS — blocos do documento viram maços de fatias.
//
// Cada capítulo carrega dois maços (coluna de notas e coluna de texto) e o HTML
// pronto do cabeçalho. Aqui também entram as páginas que NÃO vêm de blocos
// comuns: a página de Referências (o `\referencias{}` do .cls), as pré-textuais
// UNIP e as pós-textuais/folha de registro do TG ITA — cada perfil monta as suas.
// ============================================================================

import { ehMetadadoRevisao } from '../revisoes/conteudo.mts';
import { COLUNA, TIPO_BLOCO } from '../constants.ts';
import { analisar, palavras } from '../inline.ts';
import { entradaABNT } from '../bibliografia.ts';
import { entradaVancouver } from '../bibliografia-vancouver.mts';
import { chamadaEhNumerica, entradaEhVancouver } from '../perfis/estilo-citacao.mts';
import { gerarPaginasPosTextuaisIta, paginaFolhaRegistroIta, paginaGlossarioIta } from '../perfis/pretextuais-ita.mts';
import { gerarPaginasPosTextuaisUnip } from '../perfis/pretextuais-unip.mts';
import { gerarPaginasPosTextuaisUnifesp } from '../perfis/pretextuais-tese-unifesp.mts';
import { gerarPaginasPosTextuaisUspIfsc } from '../perfis/pretextuais-usp-ifsc.mts';
import { paginaFolhaRegistroTeseIta } from '../perfis/pretextuais-tese-ita.mts';
import { fatiaDePalavras } from './fatias.ts';
import { ehGrupoDeExercicio, grupoDoMaterial, materialDoDocumento, nomeDoGrupo } from '../material.mts';
import { conteudoDepoisDaFolha } from '../blocks/folha-atividade.mts';

function blocoTemConteudo(b: any): boolean {
  if (!b || !b.dados) return false;
  if (b.tipo === TIPO_BLOCO.PRETEXTUAIS_FAPESP || b.tipo === TIPO_BLOCO.PRETEXTUAIS_ITA || b.tipo === TIPO_BLOCO.PRETEXTUAIS_UNIP
    || b.tipo === TIPO_BLOCO.PRETEXTUAIS_UNIFESP
    || b.tipo === TIPO_BLOCO.PRETEXTUAIS_USP_IFSC) return false;
  return Object.entries(b.dados).some(([k, v]) => {
    if (k === '_posTextual' || ehMetadadoRevisao(k)) return false;
    if (v == null || v === '' || (Array.isArray(v) && !v.length)) return false;
    if (typeof v === 'object') {
      if (v instanceof Date) return true;
      if (Object.keys(v).length === 0) return false;
    }
    return true;
  });
}

/** O texto puro de um campo (título de seção, título do índice). */
function texto(valor: unknown): string {
  return String(valor ?? '').replace(/\s+/gu, ' ').trim();
}

/** Escapa o texto que vai virar HTML (título de seção na divisória). */
function escapar(valor: string): string {
  return valor.replace(/[&<>"]/gu, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] as string));
}

export function documentoTemConteudo(doc: any): boolean {
  return (doc.blocks || []).some(blocoTemConteudo);
}

/**
 * A linha da lista de Referências, no formato do estilo do perfil.
 *
 * São QUATRO formatos:
 *   - autor-data (ITA, UNIP, Artbook) — sem número, com o autor no formato ABNT;
 *   - numérico NLM/Vancouver (UNIFESP) — "1. SILVA A. Título." (norma 5.3);
 *   - numérico com colchetes (autorais, à escolha; `abntex2-num`) — "[1] SILVA, Ana. Título.";
 *   - numérico ABNT (USP/IFSC, `abntex2-num-USPSC`) — "1 SILVA, Ana. Título.",
 *     que é o que o exemplo oficial da biblioteca imprime (medido na p.39).
 *
 * Está exportada porque a DISTINÇÃO entre os dois numéricos é justamente a que
 * se perde fácil: os dois mostram número na chamada e só a entrada difere.
 */
export function linhaDaReferencia(r: any, numero: number, estiloCitacao: any): string {
  if (entradaEhVancouver(estiloCitacao)) return `${numero}. ${entradaVancouver(r)}`;
  if (estiloCitacao === 'numerico-colchetes') return `[${numero}] ${entradaABNT(r)}`;
  if (chamadaEhNumerica(estiloCitacao)) return `${numero} ${entradaABNT(r)}`;
  return entradaABNT(r);
}

/**
 * O trabalho é impresso em FRENTE E VERSO?
 *
 * Quem responde é o interruptor `frenteVerso` do bloco pré-textual. Ligado, o
 * paginador põe cada elemento pré-textual e cada seção primária no ANVERSO,
 * inserindo a folha em branco de paridade que faltar — é o que o manual da UNIP
 * exige ("TODA SEÇÃO PRIMÁRIA DEVE SER INICIADA NO ANVERSO DA FOLHA, PÁGINA
 * ÍMPAR" e "ELEMENTOS PRÉ-TEXTUAIS ... NO ANVERSO, COM EXCEÇÃO DA FICHA
 * CATALOGRÁFICA"), e o que a NBR 14724:2024 §5.2.2 admite ("nova página ou
 * página ímpar, no frente/verso"). Desligado, cada um começa em página nova e
 * nenhuma folha em branco é inserida.
 *
 * O PADRÃO vem da instituição (catálogo): a UNIP nasce LIGADA porque o manual
 * dela exige; o TG ITA, a Tese ITA e a UNIFESP nascem desligados, porque os
 * modelos deles são só frente.
 */
export function frenteVersoAtivo(doc: any): boolean {
  const bloco = (doc?.blocks || []).find((b: any) =>
    b.tipo === TIPO_BLOCO.PRETEXTUAIS_FAPESP
    || b.tipo === TIPO_BLOCO.PRETEXTUAIS_ITA
    || b.tipo === TIPO_BLOCO.PRETEXTUAIS_UNIP
    || b.tipo === TIPO_BLOCO.PRETEXTUAIS_UNIFESP
    || b.tipo === TIPO_BLOCO.PRETEXTUAIS_USP_IFSC);
  return bloco?.dados?.frenteVerso === true;
}

/**
 * Os perfis ACADÊMICOS: os que montam folhas pré-textuais e, por isso, têm
 * páginas pós-textuais (referências obrigatória, listas, apêndices).
 *
 * A lista é explícita de propósito — o Artbook é editorial, não é trabalho
 * acadêmico —, mas ela NÃO pode ficar para trás quando um perfil novo entra: o
 * `paginar.perfis-academicos.test.mjs` cobra que todo perfil de composição
 * `uma-coluna` com bloco pré-textual esteja aqui. Foi assim que o esquecimento
 * do perfil da USP apareceria: sem esta lista, a página de Referências de uma
 * tese da USP só sairia se houvesse citação no texto.
 */
export const PERFIS_ACADEMICOS: readonly string[] = Object.freeze([
  'fapesp-regular', 'fapesp-bolsas', 'tg-ita', 'tcc-unip', 'tese-ita', 'tese-unifesp', 'usp-ifsc', 'usp-ifsc-en',
]);

/**
 * Blocos -> capítulos, cada um com os dois maços de fatias (coluna de notas e
 * coluna de texto). A página de Referências entra como um capítulo a mais.
 */
/** O `\leftmark` do cabeçalho `fancy` da ita.cls, sem marcação. */
function marcaCorrenteIta(numero: string, titulo: string): string | undefined {
  // `*itálico*` e `**negrito**` do título viram texto simples no cabeçalho.
  const t = titulo.replace(/<[^>]*>/g, '').replace(/\*+/g, '').replace(/\s+/g, ' ').trim();
  const m = numero ? `CAPÍTULO ${numero}. ${t}` : t;
  return m.trim() ? m.toLocaleUpperCase('pt-BR') : undefined;
}

export function montarCapitulos({ doc, registry, ctx, contadorNotas, refsCitadas, citacoes, numerosCitacao, estiloCitacao = 'autor-data', rotulos, composicao, colunaDoGrupo, fluxoEntreColunas }: any): any[] {
  const capitulos: any[] = [];
  const tccUnip = doc.estilo?.id === 'tcc-unip';
  const unifesp = doc.estilo?.id === 'tese-unifesp';
  const teseIta = doc.estilo?.id === 'tese-ita';
  // O TG e a TESE do ITA compartilham o bloco pré-textual e, desde que entraram
  // no mecanismo compartilhado, também o esquema de LETRAS (APÊNDICE A, B…).
  // `tgIta` só é calculado mais abaixo; aqui a pergunta é "é um perfil ITA?".
  const ita = doc.estilo?.id === 'tg-ita' || teseIta;
  // Os DOIS templates da USP compartilham o mecanismo da UNIP: apêndice e anexo
  // identificados por LETRA, com os elementos extras vindo de `_posTextual`.
  const usp = doc.estilo?.id === 'usp-ifsc' || doc.estilo?.id === 'usp-ifsc-en';
  // Os três perfis usam o MESMO mecanismo de elementos pós-textuais com blocos
  // dentro (`_posTextual`); muda o rótulo (letra na UNIP e na USP, número na
  // UNIFESP) e o nome do grupo, que fica gravado no projeto.
  const posTextual = tccUnip || unifesp || usp || ita;
  const sufixoPosTextual = tccUnip ? 'unip' : (unifesp ? 'unifesp' : (ita ? 'ita' : 'usp'));
  // Perfis que montam pré-textuais (e por isso têm folhas pós-textuais).
  const academico = PERFIS_ACADEMICOS.includes(doc.estilo?.id);
  // As folhas PÓS-TEXTUAIS só existem depois de o trabalho começar.
  //
  // Um template recém-inserido não mostra referências, apêndice, anexo,
  // glossário, índice nem folha de registro: elas entram quando o documento tem
  // CONTEÚDO — a pré-textual NÃO conta (ver `blocoTemConteudo`) — e o bloco
  // pré-textual está no documento. Antes disto o comportamento mudava de perfil
  // para perfil: a última folha do TG ITA (folha de registro) e da Tese ITA
  // aparecia num documento em branco, porque o `temFolhaRegistro` nascia ligado.
  //
  // No Artbook não existe pré-textual: lá a pós-textual (o índice) depende só do
  // conteúdo, senão o bloco ficaria inalcançável no perfil.
  const temBlocoPretextual = (doc.blocks || []).some((b: any) =>
    b.tipo === TIPO_BLOCO.PRETEXTUAIS_FAPESP
    || b.tipo === TIPO_BLOCO.PRETEXTUAIS_ITA
    || b.tipo === TIPO_BLOCO.PRETEXTUAIS_UNIP
    || b.tipo === TIPO_BLOCO.PRETEXTUAIS_UNIFESP
    || b.tipo === TIPO_BLOCO.PRETEXTUAIS_USP_IFSC);
  const posTextuaisAtivas = documentoTemConteudo(doc) && (!academico || temBlocoPretextual);
  // Página divisória (norma UNIFESP 2.4.3, exemplo 2): uma folha antes de cada
  // seção primária, com o título na parte inferior alinhado à direita. É opção
  // do Template 1, ligada no bloco pré-textual da UNIFESP.
  const blocoPretextualUnifesp = doc.blocks.find(
    (bloco: any) => bloco.tipo === TIPO_BLOCO.PRETEXTUAIS_UNIFESP,
  );
  const divisorias = doc.estilo?.id === 'tese-unifesp'
    && blocoPretextualUnifesp?.dados?.temDivisorias === true;
  const fatiasPretextuaisUnip: any[] = [];
  const blocosPosTextuais = new Map<string, any[]>();
  let atual: any = { cabecalho: null, nota: [], texto: [] };
  const material = materialDoDocumento(doc.metadadosAcademicos);
  for (let indiceBloco = 0; indiceBloco < doc.blocks.length; indiceBloco += 1) {
    const b = doc.blocks[indiceBloco];
    if (posTextual && b.dados?._posTextual) {
      const destino = b.dados._posTextual;
      if (!destino.marcador) {
        const grupo = destino.grupo
          || (destino.campo === 'conteudoApendice' ? `__apendice-${sufixoPosTextual}` : `__anexo-${sufixoPosTextual}`);
        const lista = blocosPosTextuais.get(grupo) || [];
        lista.push(b);
        blocosPosTextuais.set(grupo, lista);
      }
      continue;
    }
    // O ÍNDICE é o último elemento pós-textual e sai em folha própria, como as
    // Referências: vira um capítulo com o título dele. As páginas de cada termo
    // entram depois, no `preencherIndice`, quando a numeração já existe.
    if (b.tipo === TIPO_BLOCO.INDICE) {
      // Pós-textual: documento em branco não mostra índice (nem template novo).
      if (!posTextuaisAtivas) continue;
      if (atual.cabecalho || atual.nota.length || atual.texto.length) capitulos.push(atual);
      capitulos.push({
        cabecalho: {
          id: b.id,
          tituloSecao: texto(b.dados?.titulo) || 'Índice',
          html: `<header class="capitulo capitulo-pos-textual" data-id="${b.id}" data-nome="${texto(b.dados?.titulo) || 'Índice'}">`
            + `<span class="tit">${texto(b.dados?.titulo) || 'Índice'}</span></header>`,
        },
        nota: [],
        texto: registry[b.tipo].fatias(b, ctx),
      });
      atual = { cabecalho: null, nota: [], texto: [] };
      continue;
    }
    if (b.tipo === TIPO_BLOCO.CAPITULO) {
      if (atual.cabecalho || atual.nota.length || atual.texto.length) capitulos.push(atual);
      // O cabeçalho já vira HTML pronto: a página de Referências usa o mesmo
      // caminho, com um título que não é bloco.
      const numero = escapar(String(ctx.numeros?.get(b.id) || ''));
      const titulo = escapar(String(b.dados?.titulo || ''));
      atual = {
        // `tituloSecao` é o texto PURO do título: o cabeçalho corrente da UNIFESP
        // imprime o nome da seção nas folhas de continuação.
        cabecalho: {
          html: registry.capitulo.fatias(b, ctx)[0].html, id: b.id, tituloSecao: titulo,
          // `\leftmark` da ita.cls (fancyhdr): "CAPÍTULO N. TÍTULO" em caixa alta
          // (capítulo sem número: só o título). Texto cru — quem desenha escapa.
          marcaCorrente: ita ? marcaCorrenteIta(String(ctx.numeros?.get(b.id) || ''), String(b.dados?.titulo || '')) : undefined,
        },
        nota: [],
        texto: [],
        // O título NÃO se repete na página seguinte (a norma diz que não é
        // preciso), e a folha é contada sem número.
        divisoria: divisorias
          ? `<div class="unifesp-divisoria"><span class="unifesp-divisoria-titulo">`
            + `${numero ? `${numero} ` : ''}${titulo}</span></div>`
          : null,
      };
      continue;
    }
    const def = registry[b.tipo];
    if (!def) continue;
    const nomeGrupo = typeof b.dados?._grupo === 'string' ? b.dados._grupo.trim() : '';
    const configGrupo = nomeGrupo ? grupoDoMaterial(material, nomeGrupo) : null;
    const grupoAnterior = nomeDoGrupo(doc.blocks[indiceBloco - 1]);
    if (configGrupo?.paginaPropria && nomeGrupo && grupoAnterior !== nomeGrupo
      && (atual.cabecalho || atual.nota.length || atual.texto.length)) {
      capitulos.push(atual);
      atual = { cabecalho: null, nota: [], texto: [] };
    }
    const col = composicao === 'uma-coluna' || composicao === 'poster' || fluxoEntreColunas
      ? COLUNA.TEXTO : (b.coluna || colunaDoGrupo?.get(nomeGrupo) || def.colunaPadrao);
    // A FOLHA DE ATIVIDADE consome, como conteúdo dela, os blocos seguintes até
    // o próximo `folha`/`capitulo`. Eles são renderizados pelo MESMO `fatias` de
    // sempre (e já passaram pelo filtro do `material.mts` em `docVisivel`), mas
    // o HTML entra dentro da página inteira da folha em vez de virar fatias
    // soltas no fluxo. O callback adia a renderização até depois do cabeçalho,
    // para notas de rodapé e lacunas seguirem a ordem do texto na folha.
    let fatias: any[];
    if (b.tipo === TIPO_BLOCO.FOLHA) {
      const faixa = conteudoDepoisDaFolha(doc.blocks, indiceBloco);
      let conteudo: Array<{ id?: string; tipo?: string; dados?: Record<string, unknown>; html: string }> | null = null;
      const renderizarConteudo = () => {
        if (conteudo) return conteudo;
        conteudo = [];
        for (const filho of faixa.blocos) {
          const defFilho = registry[filho.tipo ?? ''];
          if (!defFilho?.fatias) continue;
          // O filho precisa saber a folha dona e a versão da prova: é o que
          // embaralha as alternativas da questão (e o gabarito acompanha).
          const fatiasFilho = defFilho.fatias(filho, { ...ctx, folhaId: b.id, folhaVersao: b.dados?.versao ?? '' }) as any[];
          const html = fatiasFilho
            .map((fatia) => String(fatia?.html || fatia?.prancha?.html || ''))
            .join('');
          if (html) conteudo.push({ id: filho.id, tipo: filho.tipo, dados: filho.dados, html });
        }
        return conteudo;
      };
      fatias = def.fatias(b, { ...ctx, folhaConteudo: renderizarConteudo }) as any[];
      // Pula os blocos que já foram consumidos pela folha.
      indiceBloco = faixa.fim - 1;
    } else {
      fatias = def.fatias(b, ctx) as any[];
    }
    // No fluxo entre colunas, o exercício tenta ficar inteiro na mesma coluna.
    if (fluxoEntreColunas && nomeGrupo && configGrupo && ehGrupoDeExercicio(configGrupo)) {
      for (const fatia of fatias) fatia.grupoNaColuna = nomeGrupo;
    }
    if (composicao === 'poster' && fatias.length && b.dados?._posterPosicao) {
      const p = b.dados._posterPosicao;
      if (Number.isInteger(p.coluna) && p.coluna >= 1 && p.coluna <= 3
          && Number.isInteger(p.pagina) && p.pagina >= 1 && Number.isFinite(p.topo) && p.topo >= 0) {
        fatias[0].posicaoPoster = { pagina: p.pagina, coluna: p.coluna, topo: p.topo };
      }
    }
    if (tccUnip && b.tipo === TIPO_BLOCO.PRETEXTUAIS_UNIP) {
      fatiasPretextuaisUnip.push(...fatias);
      continue;
    }
    (col === COLUNA.NOTA ? atual.nota : atual.texto).push(...fatias);
    const proximoMesmoGrupo = nomeGrupo && nomeDoGrupo(doc.blocks[indiceBloco + 1]) === nomeGrupo;
    if (configGrupo?.paginaPropria && nomeGrupo && !proximoMesmoGrupo) {
      capitulos.push(atual);
      atual = { cabecalho: null, nota: [], texto: [] };
    }
  }
  if (atual.cabecalho || atual.nota.length || atual.texto.length) capitulos.push(atual);

  // As páginas pré-textuais pertencem ao perfil do documento, não à sequência
  // dos blocos de conteúdo. Sempre vêm antes do fluxo e não podem se intercalar
  // com Introdução ou qualquer bloco criado pelo usuário.
  if (fatiasPretextuaisUnip.length) capitulos.unshift({
    cabecalho: null, nota: [], texto: fatiasPretextuaisUnip,
  });

  // --- página de Referências (como o \referencias{referencias} do .cls) -----
  const tgIta = doc.estilo?.id === 'tg-ita';
  // Perfis acadêmicos montam a página de Referências mesmo sem citação no
  // corpo: o modelo institucional sempre traz a lista. `tese-ita` e
  // `tese-unifesp` entram aqui pelo mesmo motivo de `tg-ita` e `tcc-unip`.
  // A referência é a única pós-textual OBRIGATÓRIA — as demais têm interruptor
  // e nascem desligadas —, e por isso ela entra sempre que houver citação, mesmo
  // que o bloco pré-textual tenha sido removido do documento.
  const mostrarReferencias = refsCitadas.length || (academico && posTextuaisAtivas);
  if (mostrarReferencias) {
    const ctxRef = { origem: null, literal: false, citacoes, numerosCitacao, estiloCitacao, rotulos };
    const fatias = refsCitadas.map((r: any, indice: number) => {
      // O número sai de `numerosCitacao` para bater exatamente com a chamada no
      // texto; o FORMATO da entrada depende do estilo (ver `linhaDaReferencia`).
      const numero = numerosCitacao?.get(String(r.chave || '').trim()) ?? indice + 1;
      const textoEntrada = linhaDaReferencia(r, numero, estiloCitacao);
      const { pedacos } = analisar(textoEntrada, contadorNotas, { prox: 0 });
      const itens = palavras(pedacos);
      return fatiaDePalavras({
        base: {
          tipo: TIPO_BLOCO.PARAGRAFO, id: r.id, nome: 'Referência',
          atributos: ` data-id="${r.id}" data-nome="Referência" data-campo="detalhes"`,
          // `referencia` é o gancho do perfil: a lista tem entrelinha própria
          // (simples) e, no perfil UNIFESP, recuo pendurado. Sem a classe o
          // perfil não teria como distinguir a entrada de um parágrafo comum.
          classe: 'par referencia', campoNota: 'detalhes', ctx: ctxRef,
        },
        itens, de: 0, ate: itens.length, continua: false,
      });
    });
    capitulos.push({
      cabecalho: {
        id: '__referencias',
        tituloSecao: 'Referências',
        marcaCorrente: ita ? 'REFERÊNCIAS' : undefined,
        html: '<header class="capitulo capitulo-referencias">'
          + '<span class="tit">Referências</span></header>',
      },
      nota: [],
      texto: fatias,
    });
  }
  /**
   * Uma folha pós-textual de TEXTO LIVRE: título editável na própria folha e um
   * campo de texto corrido, sem letra e sem blocos dentro.
   *
   * É o formato do GLOSSÁRIO do ITA — o único pós-textual que não entra no
   * mecanismo compartilhado (o glossário não é apêndice nem anexo). O apêndice e
   * o anexo do ITA saem do `montarFolhaPosTextual`, com os outros perfis.
   */
  const montarFolhaTextoIta = (pagina: any): any => {
    const escHtml = (valor: any): string => String(valor ?? '').replace(/[&<>"]/gu, (caractere) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;',
    }[caractere] as string));
    const tituloCampo = `<span data-id="${escHtml(pagina.blocoId)}" data-campo="${pagina.tituloCampo}" data-pretextual-direct="true" data-placeholder="${pagina.singular} — título" contenteditable="true" spellcheck="false">${escHtml(pagina.textoTitulo)}</span>`;
    let texto: any[] = [];
    if (String(pagina.texto ?? '').trim()) {
      const { pedacos } = analisar(pagina.texto, contadorNotas, { prox: 0 });
      const itens = palavras(pedacos);
      texto = [fatiaDePalavras({
        base: {
          tipo: TIPO_BLOCO.PARAGRAFO,
          id: pagina.id,
          nome: pagina.titulo,
          atributos: ` data-id="${escHtml(pagina.blocoId)}" data-nome="${escHtml(pagina.titulo)}" data-campo="${pagina.campo}" contenteditable="true" spellcheck="false"`,
          classe: 'par',
          campoNota: pagina.campo,
          ctx: { origem: null, literal: !!doc.literal, citacoes, numerosCitacao, estiloCitacao, rotulos },
        },
        itens,
        de: 0,
        ate: itens.length,
        continua: false,
      })];
    } else {
      const placeholder = `Escreva aqui o conteúdo de ${String(pagina.titulo).toLowerCase()}.`;
      texto = [{
        id: pagina.id,
        tipo: TIPO_BLOCO.PARAGRAFO,
        nome: pagina.titulo,
        html: `<p class="par" data-id="${escHtml(pagina.blocoId)}" data-nome="${escHtml(pagina.titulo)}" data-campo="${pagina.campo}" data-placeholder="${escHtml(placeholder)}" contenteditable="true" spellcheck="false"></p>`,
        notas: [],
        fatiar: null,
      }];
    }
    return {
      cabecalho: {
        id: pagina.id,
        html: `<header class="capitulo capitulo-pos-textual"><span class="tit">${tituloCampo}</span></header>`,
      },
      texto,
      nota: [],
    };
  };

  /**
   * Uma folha pós-textual (APÊNDICE/ANEXO) a partir do que o gerador do perfil
   * devolve. A UNIP, a USP e o ITA compartilham o formato INTEIRO — identificação
   * por LETRA, grupo, blocos dentro; o que muda entre eles é só a classe do
   * cabeçalho, e por isso ela entra por parâmetro.
   */
  const montarFolhaPosTextual = ({ pagina, blocoPretextual, classeTitulo }: any): any => {
    const escHtml = (valor: any): string => String(valor ?? '').replace(/[&<>"]/gu, (caractere) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;',
    }[caractere] as string));
    const rotulo = pagina.titulo.split(' – ')[0];
    const tipoElemento = pagina.tipoElemento === 'apendice' ? 'apêndice' : 'anexo';
    const tituloAtributos = pagina.tituloDireto
      ? `data-id="${escHtml(pagina.blocoId)}" data-pretextual-direct="true"`
      : `data-id="${escHtml(pagina.blocoId)}"`;
    const titulo = `${escHtml(rotulo)} – <span ${tituloAtributos} data-campo="${pagina.tituloCampo}" data-placeholder="Título do ${tipoElemento}" contenteditable="true" spellcheck="false">${escHtml(pagina.textoTitulo)}</span>`;
    const posAttrs = `data-pos-textual-bloco="${escHtml(blocoPretextual?.id || '')}" data-pos-textual-campo="${pagina.campo}" data-pos-textual-grupo="${escHtml(pagina.grupo)}" data-pos-textual-letra="${escHtml(pagina.letra)}" data-pos-textual-tipo="${pagina.tipoElemento}"`;
    let texto: any[] = [];
    const blocosDentro = blocosPosTextuais.get(pagina.grupo) || [];
    if (String(pagina.texto ?? '').trim()) {
      const { pedacos } = analisar(pagina.texto, contadorNotas, { prox: 0 });
      texto = [fatiaDePalavras({
        base: {
          tipo: TIPO_BLOCO.PARAGRAFO, id: pagina.id, nome: pagina.titulo,
          atributos: ` data-id="${escHtml(pagina.blocoId)}" data-nome="${escHtml(pagina.titulo)}" data-campo="${pagina.campo}" ${posAttrs} contenteditable="true" spellcheck="false"`,
          classe: 'par', campoNota: pagina.campo,
          ctx: { origem: null, literal: !!doc.literal, citacoes, numerosCitacao, estiloCitacao, rotulos },
        },
        itens: palavras(pedacos), de: 0, ate: palavras(pedacos).length, continua: false,
      })];
    } else if (!blocosDentro.length) {
      // Com blocos dentro, o convite para escrever seria uma linha em branco antes deles.
      texto = [{
        id: pagina.id, tipo: TIPO_BLOCO.PARAGRAFO, nome: pagina.titulo,
        html: `<p class="par" data-id="${escHtml(pagina.blocoId)}" data-nome="${escHtml(pagina.titulo)}" data-campo="${pagina.campo}" ${posAttrs} data-placeholder="Escreva o conteúdo deste elemento." contenteditable="true" spellcheck="false"></p>`,
        notas: [], fatiar: null,
      }];
    }
    for (const blocoPosTextual of blocosDentro) {
      const definicao = registry[blocoPosTextual.tipo];
      if (definicao) texto.push(...definicao.fatias(blocoPosTextual, ctx));
    }
    return {
      capituloId: pagina.id,
      cabecalho: {
        id: pagina.id,
        html: `<header class="capitulo capitulo-pos-textual${classeTitulo ? ` ${classeTitulo}` : ''}" data-id="${escHtml(pagina.id)}" data-nome="${escHtml(pagina.titulo)}" ${posAttrs}><span class="tit">${titulo}</span></header>`,
      },
      texto, nota: [],
    };
  };
  if (tccUnip && posTextuaisAtivas) {
    const blocoPretextual = doc.blocks.find((bloco: any) => bloco.tipo === TIPO_BLOCO.PRETEXTUAIS_UNIP);
    for (const pagina of gerarPaginasPosTextuaisUnip({ id: blocoPretextual?.id || '', dados: blocoPretextual?.dados || {}, blocos: doc.blocks })) {
      capitulos.push(montarFolhaPosTextual({ pagina, blocoPretextual, classeTitulo: 'unip-titulo-sem-numero' }));
    }
  }
  if (ita && posTextuaisAtivas) {
    const blocoPretextual = doc.blocks.find((bloco: any) => bloco.tipo === TIPO_BLOCO.PRETEXTUAIS_ITA);
    // Sem classe própria: o `.capitulo-pos-textual` do perfil (tg-ita.css,
    // tese-ita.css) já centra o título e zera o recuo.
    for (const pagina of gerarPaginasPosTextuaisIta({
      id: blocoPretextual?.id || '', dados: blocoPretextual?.dados || {}, blocos: doc.blocks,
    })) {
      capitulos.push(montarFolhaPosTextual({ pagina, blocoPretextual, classeTitulo: '' }));
    }
  }
  if (usp && posTextuaisAtivas) {
    const blocoPretextual = doc.blocks.find((bloco: any) => bloco.tipo === TIPO_BLOCO.PRETEXTUAIS_USP_IFSC);
    // Sem classe própria: o `.capitulo-pos-textual` do perfil já centra o título
    // e zera o recuo do `.tit` — a classe extra só viraria CSS morto.
    for (const pagina of gerarPaginasPosTextuaisUspIfsc({ id: blocoPretextual?.id || '', dados: blocoPretextual?.dados || {}, blocos: doc.blocks })) {
      capitulos.push(montarFolhaPosTextual({ pagina, blocoPretextual, classeTitulo: '' }));
    }
  }
  if (unifesp && posTextuaisAtivas) {
    const blocoPretextual = doc.blocks.find((bloco: any) => bloco.tipo === TIPO_BLOCO.PRETEXTUAIS_UNIFESP);
    const escHtml = (valor: any): string => String(valor ?? '').replace(/[&<>"]/gu, (caractere) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;',
    }[caractere] as string));
    for (const pagina of gerarPaginasPosTextuaisUnifesp({
      id: blocoPretextual?.id || '', dados: blocoPretextual?.dados || {}, blocos: doc.blocks,
    })) {
      // "Apêndice 1" / "Anexo 1" — o rótulo já vem montado pelo gerador.
      const rotulo = pagina.titulo.split(' – ')[0];
      const tipoElemento = pagina.tipoElemento;
      const tituloAtributos = pagina.tituloDireto
        ? `data-id="${escHtml(pagina.blocoId)}" data-pretextual-direct="true"`
        : `data-id="${escHtml(pagina.blocoId)}"`;
      const titulo = `${escHtml(rotulo)} – <span ${tituloAtributos} data-campo="${pagina.tituloCampo}" data-placeholder="Título do ${tipoElemento}" contenteditable="true" spellcheck="false">${escHtml(pagina.textoTitulo)}</span>`;
      const posAttrs = `data-pos-textual-bloco="${escHtml(blocoPretextual?.id || '')}" data-pos-textual-campo="${pagina.campo}" data-pos-textual-grupo="${escHtml(pagina.grupo)}" data-pos-textual-letra="${escHtml(pagina.numero)}" data-pos-textual-tipo="${tipoElemento}"`;
      let texto: any[] = [];
      if (pagina.texto.trim()) {
        const { pedacos } = analisar(pagina.texto, contadorNotas, { prox: 0 });
        texto = [fatiaDePalavras({
          base: {
            tipo: TIPO_BLOCO.PARAGRAFO, id: pagina.id, nome: pagina.titulo,
            atributos: ` data-id="${escHtml(pagina.blocoId)}" data-nome="${escHtml(pagina.titulo)}" data-campo="${pagina.campo}" ${posAttrs} contenteditable="true" spellcheck="false"`,
            classe: 'par', campoNota: pagina.campo,
            ctx: { origem: null, literal: !!doc.literal, citacoes, numerosCitacao, estiloCitacao, rotulos },
          },
          itens: palavras(pedacos), de: 0, ate: palavras(pedacos).length, continua: false,
        })];
      } else {
        texto = [{
          id: pagina.id, tipo: TIPO_BLOCO.PARAGRAFO, nome: pagina.titulo,
          html: `<p class="par" data-id="${escHtml(pagina.blocoId)}" data-nome="${escHtml(pagina.titulo)}" data-campo="${pagina.campo}" ${posAttrs} data-placeholder="Escreva o conteúdo deste elemento." contenteditable="true" spellcheck="false"></p>`,
          notas: [], fatiar: null,
        }];
      }
      for (const blocoPosTextual of blocosPosTextuais.get(pagina.grupo) || []) {
        const definicao = registry[blocoPosTextual.tipo];
        if (definicao) texto.push(...definicao.fatias(blocoPosTextual, ctx));
      }
      capitulos.push({
        capituloId: pagina.id,
        cabecalho: { id: pagina.id, tituloSecao: rotulo, html: `<header class="capitulo capitulo-pos-textual unifesp-titulo-sem-numero" data-id="${escHtml(pagina.id)}" data-nome="${escHtml(pagina.titulo)}" ${posAttrs}><span class="tit">${titulo}</span></header>` },
        texto, nota: [],
      });
    }
  }
  if ((tgIta || teseIta) && posTextuaisAtivas) {
    // O Glossário é folha de texto livre. Apêndice e anexo NÃO se montam aqui:
    // eles passam pelo caminho compartilhado (`montarFolhaPosTextual`), que é
    // quem dá letra (A, B, C…) e deixa blocos dentro — no TG e na Tese.
    const blocoPretextual = doc.blocks.find((bloco: any) => bloco.tipo === TIPO_BLOCO.PRETEXTUAIS_ITA);
    const glossario = paginaGlossarioIta({ id: blocoPretextual?.id || '', dados: blocoPretextual?.dados || {} });
    if (glossario) capitulos.push(montarFolhaTextoIta(glossario));
  }
  if (tgIta && posTextuaisAtivas) {
    const blocoPretextual = doc.blocks.find((bloco: any) => bloco.tipo === TIPO_BLOCO.PRETEXTUAIS_ITA);

    // --- Folha de Registro do Documento: a ÚLTIMA folha do TG --------------
    // Não é capítulo (não entra no sumário) nem texto: é uma folha de
    // formulário, como as pré-textuais, e sem fólio. Ver
    // `perfis/pretextuais-ita-folhas.mts` (o formulário) e o `tg-ita.css`.
    const registro = paginaFolhaRegistroIta({
      id: blocoPretextual?.id || '',
      dados: blocoPretextual?.dados || {},
    });
    if (registro) {
      const idBloco = blocoPretextual?.id || '';
      capitulos.push({
        cabecalho: null,
        nota: [],
        texto: [{
          id: registro.id,
          tipo: TIPO_BLOCO.PRETEXTUAIS_ITA,
          nome: registro.titulo,
          html: `<div data-id="${idBloco}" data-nome="${registro.titulo}"></div>`,
          notas: [],
          fatiar: null,
          paginaEspecial: { ...registro.paginaEspecial, blocoId: idBloco },
        }],
      });
    }
  }
  if (teseIta && posTextuaisAtivas) {
    // A Folha de Registro do Documento fecha o `tese.tex` (o `\itaFRD` é a
    // última linha antes do `\end{document}`): fora da numeração e do sumário.
    const blocoPretextual = doc.blocks.find((bloco: any) => bloco.tipo === TIPO_BLOCO.PRETEXTUAIS_ITA);
    const registro = paginaFolhaRegistroTeseIta({
      id: blocoPretextual?.id || '', dados: blocoPretextual?.dados || {},
    });
    if (registro) {
      const idBloco = registro.blocoId || '';
      capitulos.push({
        cabecalho: null,
        nota: [],
        texto: [{
          id: registro.id,
          tipo: TIPO_BLOCO.PRETEXTUAIS_ITA,
          nome: registro.titulo,
          html: `<div data-id="${idBloco}" data-nome="${registro.titulo}"></div>`,
          notas: [],
          fatiar: null,
          paginaEspecial: { ...registro.paginaEspecial, blocoId: idBloco },
        }],
      });
    }
  }
  // Uma nota reposicionada pelo inspetor pode apontar para outro capítulo.
  const capituloDoBloco = new Map<string, any>();
  for (const cap of capitulos) {
    if (cap.cabecalho?.id) capituloDoBloco.set(cap.cabecalho.id, cap);
    for (const f of cap.texto) {
      const id = f.id || f.base?.id;
      if (id) capituloDoBloco.set(id, cap);
    }
  }
  const transferencias: Array<{ destino: any; fatia: any }> = [];
  for (const cap of capitulos) {
    cap.nota = cap.nota.filter((f: any) => {
      const destino = capituloDoBloco.get(f.blocoLateral);
      if (!destino || destino === cap) return true;
      transferencias.push({ destino, fatia: f });
      return false;
    });
  }
  for (const { destino, fatia } of transferencias) destino.nota.push(fatia);
  return capitulos;
}
