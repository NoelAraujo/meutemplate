// filepath: web/src/paginar/capitulos.ts
// ============================================================================
// CAPÍTULOS — blocos do documento viram maços de fatias.
//
// Cada capítulo carrega dois maços (coluna de notas e coluna de texto) e o HTML
// pronto do cabeçalho. Aqui também entram as páginas que NÃO vêm de blocos
// comuns: a página de Referências (o `\referencias{}` do .cls), as pré-textuais
// UNIP e as pós-textuais/folha de registro do TG ITA — cada perfil monta as suas.
//
// Este arquivo é só o ORQUESTRADOR: as regras puras moram em
// `regras-capitulos.mts`, o percurso dos blocos em `capitulos-conteudo.mts`,
// as folhas em `folhas-ita.ts` / `folhas-pos-textuais.ts` e os contratos em
// `capitulos-tipos.mts`.
// ============================================================================

import type { CapituloMontado, ContextoDeFolha, ContextoDeMontagem } from './capitulos-tipos.mts';
import { montarCapitulosDoConteudo } from './capitulos-conteudo.mts';
import { montarFolhasPosTextuais } from './capitulos-pos-textuais.mts';
import { perfilDeCapitulos } from './regras-capitulos.mts';
import { montarPaginaDeReferencias } from './referencias-capitulos.mts';
import type { Fatia } from './tipos.ts';

export {
  PERFIS_ACADEMICOS, documentoTemConteudo, frenteVersoAtivo, linhaDaReferencia,
} from './regras-capitulos.mts';

/**
 * Blocos -> capítulos, cada um com os dois maços de fatias (coluna de notas e
 * coluna de texto). A página de Referências entra como um capítulo a mais.
 */
export function montarCapitulos({
  doc, registry, ctx, contadorNotas, refsCitadas, citacoes, numerosCitacao,
  estiloCitacao = 'autor-data', rotulos, composicao, colunaDoGrupo, fluxoEntreColunas,
}: ContextoDeMontagem): CapituloMontado[] {
  const perfil = perfilDeCapitulos(doc);
  const { capitulos, blocosPosTextuais, fatiasPretextuaisUnip } = montarCapitulosDoConteudo({
    doc, registry, ctx, perfil, composicao, colunaDoGrupo, fluxoEntreColunas,
  });

  // As páginas pré-textuais pertencem ao perfil do documento, não à sequência
  // dos blocos de conteúdo. Sempre vêm antes do fluxo e não podem se intercalar
  // com Introdução ou qualquer bloco criado pelo usuário.
  if (fatiasPretextuaisUnip.length) capitulos.unshift({
    cabecalho: null, nota: [], texto: fatiasPretextuaisUnip,
  });

  const contextoDeFolha: ContextoDeFolha = {
    literal: !!doc.literal, contadorNotas, citacoes, numerosCitacao, estiloCitacao, rotulos,
  };

  // --- página de Referências (como o `\referencias{referencias}` do .cls) -----
  // Perfis acadêmicos montam a página de Referências mesmo sem citação no
  // corpo: o modelo institucional sempre traz a lista. `tese-ita` e
  // `tese-unifesp` entram aqui pelo mesmo motivo de `tg-ita` e `tcc-unip`.
  // A referência é a única pós-textual OBRIGATÓRIA — as demais têm interruptor
  // e nascem desligadas —, e por isso ela entra sempre que houver citação, mesmo
  // que o bloco pré-textual tenha sido removido do documento.
  const mostrarReferencias = refsCitadas.length || (perfil.academico && perfil.posTextuaisAtivas);
  if (mostrarReferencias) {
    capitulos.push(montarPaginaDeReferencias({
      refsCitadas, ...contextoDeFolha, ita: perfil.ita,
    }));
  }

  capitulos.push(...montarFolhasPosTextuais({
    doc, registry, ctx, blocosPosTextuais, contexto: contextoDeFolha, perfil,
  }));

  // Uma nota reposicionada pelo inspetor pode apontar para outro capítulo.
  const capituloDoBloco = new Map<string, CapituloMontado>();
  for (const cap of capitulos) {
    if (cap.cabecalho?.id) capituloDoBloco.set(cap.cabecalho.id, cap);
    for (const f of cap.texto) {
      const id = f.id || f.base?.id;
      if (id) capituloDoBloco.set(id, cap);
    }
  }
  const transferencias: Array<{ destino: CapituloMontado; fatia: Fatia }> = [];
  for (const cap of capitulos) {
    cap.nota = cap.nota.filter((f) => {
      const destino = capituloDoBloco.get(f.blocoLateral);
      if (!destino || destino === cap) return true;
      transferencias.push({ destino, fatia: f });
      return false;
    });
  }
  for (const { destino, fatia } of transferencias) destino.nota.push(fatia);
  return capitulos;
}
