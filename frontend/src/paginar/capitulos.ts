// filepath: web/src/paginar/capitulos.ts
// ============================================================================
// CAPÍTULOS — blocos do documento viram maços de fatias.
//
// Cada capítulo carrega dois maços (coluna de notas e coluna de texto) e o HTML
// pronto do cabeçalho. Aqui também entram as páginas que NÃO vêm de blocos
// comuns: a página de Referências (o `\referencias{}` do .cls), as pré-textuais
// UNIP e as pós-textuais/folha de registro do TG ITA — cada perfil monta as suas.
// ============================================================================

import { COLUNA, TIPO_BLOCO } from '../constants.ts';
import { analisar, palavras } from '../inline.ts';
import { entradaABNT } from '../bibliografia.ts';
import { gerarPaginasPosTextuaisIta, paginaFolhaRegistroIta } from '../perfis/pretextuais-ita.mts';
import { gerarPaginasPosTextuaisUnip } from '../perfis/pretextuais-unip.mts';
import { fatiaDePalavras } from './fatias.ts';

function blocoTemConteudo(b: any): boolean {
  if (!b || !b.dados) return false;
  if (b.tipo === TIPO_BLOCO.PRETEXTUAIS_ITA || b.tipo === TIPO_BLOCO.PRETEXTUAIS_UNIP) return false;
  return Object.entries(b.dados).some(([k, v]) => {
    if (k === '_posTextual') return false;
    if (v == null || v === '' || (Array.isArray(v) && !v.length)) return false;
    if (typeof v === 'object') {
      if (v instanceof Date) return true;
      if (Object.keys(v).length === 0) return false;
    }
    return true;
  });
}

export function documentoTemConteudo(doc: any): boolean {
  return (doc.blocks || []).some(blocoTemConteudo);
}

/**
 * Blocos -> capítulos, cada um com os dois maços de fatias (coluna de notas e
 * coluna de texto). A página de Referências entra como um capítulo a mais.
 */
export function montarCapitulos({ doc, registry, ctx, contadorNotas, refsCitadas, citacoes, rotulos, composicao }: any): any[] {
  const capitulos: any[] = [];
  const tccUnip = doc.estilo?.id === 'tcc-unip';
  const fatiasPretextuaisUnip: any[] = [];
  const blocosPosTextuais = new Map<string, any[]>();
  let atual: any = { cabecalho: null, nota: [], texto: [] };
  for (const b of doc.blocks) {
    if (tccUnip && b.dados?._posTextual) {
      const destino = b.dados._posTextual;
      if (!destino.marcador) {
        const grupo = destino.grupo || (destino.campo === 'conteudoApendice' ? '__apendice-unip' : '__anexo-unip');
        const lista = blocosPosTextuais.get(grupo) || [];
        lista.push(b);
        blocosPosTextuais.set(grupo, lista);
      }
      continue;
    }
    if (b.tipo === TIPO_BLOCO.CAPITULO) {
      if (atual.cabecalho || atual.nota.length || atual.texto.length) capitulos.push(atual);
      // O cabeçalho já vira HTML pronto: a página de Referências usa o mesmo
      // caminho, com um título que não é bloco.
      atual = {
        cabecalho: { html: registry.capitulo.fatias(b, ctx)[0].html, id: b.id },
        nota: [],
        texto: [],
      };
      continue;
    }
    const def = registry[b.tipo];
    if (!def) continue;
    const col = composicao === 'uma-coluna' ? COLUNA.TEXTO : (b.coluna || def.colunaPadrao);
    const fatias = def.fatias(b, ctx);
    if (tccUnip && b.tipo === TIPO_BLOCO.PRETEXTUAIS_UNIP) {
      fatiasPretextuaisUnip.push(...fatias);
      continue;
    }
    (col === COLUNA.NOTA ? atual.nota : atual.texto).push(...fatias);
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
  const mostrarReferencias = refsCitadas.length || ((tgIta || tccUnip) && documentoTemConteudo(doc));
  if (mostrarReferencias) {
    const ctxRef = { origem: null, literal: false, citacoes, rotulos };
    const fatias = refsCitadas.map((r: any) => {
      const { pedacos } = analisar(entradaABNT(r), contadorNotas, { prox: 0 });
      const itens = palavras(pedacos);
      return fatiaDePalavras({
        base: {
          tipo: TIPO_BLOCO.PARAGRAFO, id: r.id, nome: 'Referência',
          atributos: ` data-id="${r.id}" data-nome="Referência" data-campo="detalhes"`,
          classe: 'par', campoNota: 'detalhes', ctx: ctxRef,
        },
        itens, de: 0, ate: itens.length, continua: false,
      });
    });
    capitulos.push({
      cabecalho: {
        id: '__referencias',
        html: '<header class="capitulo capitulo-referencias">'
          + '<span class="tit">Referências</span></header>',
      },
      nota: [],
      texto: fatias,
    });
  }
  if (tgIta) {
    const blocoPretextual = doc.blocks.find((bloco: any) => bloco.tipo === TIPO_BLOCO.PRETEXTUAIS_ITA);
    for (const pagina of gerarPaginasPosTextuaisIta({
      id: blocoPretextual?.id || '',
      dados: blocoPretextual?.dados || {},
    })) {
      const escHtml = (valor: any): string => String(valor ?? '').replace(/[&<>"]/gu, (caractere) => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;',
      }[caractere] as string));
      const tituloCampo = `<span data-id="${escHtml(pagina.blocoId)}" data-campo="${pagina.tituloCampo}" data-pretextual-direct="true" data-placeholder="${pagina.singular} A — título" contenteditable="true" spellcheck="false">${escHtml(pagina.textoTitulo)}</span>`;
      let texto: any[] = [];
      if (pagina.texto.trim()) {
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
            ctx: { origem: null, literal: !!doc.literal, citacoes, rotulos },
          },
          itens,
          de: 0,
          ate: itens.length,
          continua: false,
        })];
      } else {
        const placeholder = `Escreva aqui o conteúdo de ${pagina.titulo.toLowerCase()}.`;
        texto = [{
          id: pagina.id,
          tipo: TIPO_BLOCO.PARAGRAFO,
          nome: pagina.titulo,
          html: `<p class="par" data-id="${escHtml(pagina.blocoId)}" data-nome="${escHtml(pagina.titulo)}" data-campo="${pagina.campo}" data-placeholder="${escHtml(placeholder)}" contenteditable="true" spellcheck="false"></p>`,
          notas: [],
          fatiar: null,
        }];
      }
      capitulos.push({
        cabecalho: {
          id: pagina.id,
          html: `<header class="capitulo capitulo-pos-textual"><span class="tit">${tituloCampo}</span></header>`,
        },
        texto,
        nota: [],
      });
    }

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
  if (tccUnip) {
    const blocoPretextual = doc.blocks.find((bloco: any) => bloco.tipo === TIPO_BLOCO.PRETEXTUAIS_UNIP);
    const escHtml = (valor: any): string => String(valor ?? '').replace(/[&<>"]/gu, (caractere) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;',
    }[caractere] as string));
    for (const pagina of gerarPaginasPosTextuaisUnip({ id: blocoPretextual?.id || '', dados: blocoPretextual?.dados || {}, blocos: doc.blocks })) {
      const rotulo = pagina.titulo.split(' – ')[0];
      const tipoElemento = pagina.tipoElemento === 'apendice' ? 'apêndice' : 'anexo';
      const tituloAtributos = pagina.tituloDireto
        ? `data-id="${escHtml(pagina.blocoId)}" data-pretextual-direct="true"`
        : `data-id="${escHtml(pagina.blocoId)}"`;
      const titulo = `${escHtml(rotulo)} – <span ${tituloAtributos} data-campo="${pagina.tituloCampo}" data-placeholder="Título do ${tipoElemento}" contenteditable="true" spellcheck="false">${escHtml(pagina.textoTitulo)}</span>`;
      const posAttrs = `data-pos-textual-bloco="${escHtml(blocoPretextual?.id || '')}" data-pos-textual-campo="${pagina.campo}" data-pos-textual-grupo="${escHtml(pagina.grupo)}" data-pos-textual-letra="${escHtml(pagina.letra)}" data-pos-textual-tipo="${pagina.tipoElemento}"`;
      let texto: any[] = [];
      if (pagina.texto.trim()) {
        const { pedacos } = analisar(pagina.texto, contadorNotas, { prox: 0 });
        texto = [fatiaDePalavras({
          base: {
            tipo: TIPO_BLOCO.PARAGRAFO, id: pagina.id, nome: pagina.titulo,
            atributos: ` data-id="${escHtml(pagina.blocoId)}" data-nome="${escHtml(pagina.titulo)}" data-campo="${pagina.campo}" ${posAttrs} contenteditable="true" spellcheck="false"`,
            classe: 'par', campoNota: pagina.campo,
            ctx: { origem: null, literal: !!doc.literal, citacoes, rotulos },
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
        cabecalho: { id: pagina.id, html: `<header class="capitulo capitulo-pos-textual unip-titulo-sem-numero" data-id="${escHtml(pagina.id)}" data-nome="${escHtml(pagina.titulo)}" ${posAttrs}><span class="tit">${titulo}</span></header>` },
        texto, nota: [],
      });
    }
  }
  return capitulos;
}
