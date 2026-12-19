// filepath: web/src/paginar/capitulos-pos-textuais.mts
// ============================================================================
// AS FOLHAS PÓS-TEXTUAIS DE CADA PERFIL: apêndices, anexos, glossário, índice
// já tratado no conteúdo e as folhas de registro do TG e da Tese ITA. A ordem
// dos blocos aqui é a ordem das folhas no trabalho.
// ============================================================================

import type { ContextoBloco } from '../blocks/registry/comum.ts';
import { TIPO_BLOCO } from '../constants.ts';
import { gerarPaginasPosTextuaisIta, paginaFolhaRegistroIta, paginaGlossarioIta } from '../perfis/pretextuais-ita.mts';
import { gerarPaginasPosTextuaisUnip } from '../perfis/pretextuais-unip.mts';
import { gerarPaginasPosTextuaisUnifesp } from '../perfis/pretextuais-tese-unifesp.mts';
import { gerarPaginasPosTextuaisUspIfsc } from '../perfis/pretextuais-usp-ifsc.mts';
import { paginaFolhaRegistroTeseIta } from '../perfis/pretextuais-tese-ita.mts';
import type {
  BlocoDeCapitulo, CapituloMontado, ContextoDeFolha, DocumentoDeCapitulo, RegistroDeBlocos,
} from './capitulos-tipos.mts';
import { montarFolhaTextoIta } from './folhas-ita.ts';
import { montarFolhaPosTextual, montarFolhaPosTextualUnifesp } from './folhas-pos-textuais.ts';
import type { DependenciasFolhaPosTextual } from './folhas-pos-textuais.ts';
import type { PerfilDeCapitulos } from './regras-capitulos.mts';

export interface DependenciasPosTextuais {
  doc: DocumentoDeCapitulo;
  registry: RegistroDeBlocos;
  ctx: ContextoBloco;
  blocosPosTextuais: ReadonlyMap<string, BlocoDeCapitulo[]>;
  contexto: ContextoDeFolha;
  perfil: PerfilDeCapitulos;
}

export function montarFolhasPosTextuais({
  doc, registry, ctx, blocosPosTextuais, contexto, perfil,
}: DependenciasPosTextuais): CapituloMontado[] {
  const { tccUnip, ita, usp, unifesp, tgIta, teseIta, posTextuaisAtivas } = perfil;
  const capitulos: CapituloMontado[] = [];
  const deps: DependenciasFolhaPosTextual = { ...contexto, ctx, registry, blocosPosTextuais };
  if (tccUnip && posTextuaisAtivas) {
    const blocoPretextual = doc.blocks.find((bloco) => bloco.tipo === TIPO_BLOCO.PRETEXTUAIS_UNIP);
    for (const pagina of gerarPaginasPosTextuaisUnip({ id: blocoPretextual?.id || '', dados: blocoPretextual?.dados || {}, blocos: doc.blocks })) {
      capitulos.push(montarFolhaPosTextual({ pagina, blocoPretextual, classeTitulo: 'unip-titulo-sem-numero' }, deps));
    }
  }
  if (ita && posTextuaisAtivas) {
    const blocoPretextual = doc.blocks.find((bloco) => bloco.tipo === TIPO_BLOCO.PRETEXTUAIS_ITA);
    // Sem classe própria: o `.capitulo-pos-textual` do perfil (tg-ita.css,
    // tese-ita.css) já centra o título e zera o recuo.
    for (const pagina of gerarPaginasPosTextuaisIta({
      id: blocoPretextual?.id || '', dados: blocoPretextual?.dados || {}, blocos: doc.blocks,
    })) {
      capitulos.push(montarFolhaPosTextual({ pagina, blocoPretextual, classeTitulo: '' }, deps));
    }
  }
  if (usp && posTextuaisAtivas) {
    const blocoPretextual = doc.blocks.find((bloco) => bloco.tipo === TIPO_BLOCO.PRETEXTUAIS_USP_IFSC);
    // Sem classe própria: o `.capitulo-pos-textual` do perfil já centra o título
    // e zera o recuo do `.tit` — a classe extra só viraria CSS morto.
    for (const pagina of gerarPaginasPosTextuaisUspIfsc({ id: blocoPretextual?.id || '', dados: blocoPretextual?.dados || {}, blocos: doc.blocks })) {
      capitulos.push(montarFolhaPosTextual({ pagina, blocoPretextual, classeTitulo: '' }, deps));
    }
  }
  if (unifesp && posTextuaisAtivas) {
    const blocoPretextual = doc.blocks.find((bloco) => bloco.tipo === TIPO_BLOCO.PRETEXTUAIS_UNIFESP);
    for (const pagina of gerarPaginasPosTextuaisUnifesp({
      id: blocoPretextual?.id || '', dados: blocoPretextual?.dados || {}, blocos: doc.blocks,
    })) {
      capitulos.push(montarFolhaPosTextualUnifesp({ pagina, blocoPretextual }, deps));
    }
  }
  if ((tgIta || teseIta) && posTextuaisAtivas) {
    // O Glossário é folha de texto livre. Apêndice e anexo NÃO se montam aqui:
    // eles passam pelo caminho compartilhado (`montarFolhaPosTextual`), que é
    // quem dá letra (A, B, C…) e deixa blocos dentro — no TG e na Tese.
    const blocoPretextual = doc.blocks.find((bloco) => bloco.tipo === TIPO_BLOCO.PRETEXTUAIS_ITA);
    const glossario = paginaGlossarioIta({ id: blocoPretextual?.id || '', dados: blocoPretextual?.dados || {} });
    if (glossario) capitulos.push(montarFolhaTextoIta(glossario, contexto));
  }
  if (tgIta && posTextuaisAtivas) {
    const blocoPretextual = doc.blocks.find((bloco) => bloco.tipo === TIPO_BLOCO.PRETEXTUAIS_ITA);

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
    const blocoPretextual = doc.blocks.find((bloco) => bloco.tipo === TIPO_BLOCO.PRETEXTUAIS_ITA);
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
  return capitulos;
}
