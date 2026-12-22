// filepath: web/src/ui/inspetor-pretextuais.mts
// ============================================================================
// PRÉ-TEXTUAIS NO INSPETOR — despacho para o mapa do perfil (inspetor-mapas.mts)
// ou, sem mapa, o formulário genérico com os catálogos (inspetor-catalogos.mts).
//
// O perfil do documento, os destaques e as seções abertas chegam no contexto.
// Nada aqui lê o DOM, `state` ou o perfil por conta própria.
// ============================================================================

import { catalogosDoPerfil } from '../perfis/cursos.mts';
import { htmlDoCatalogoDeCursos } from './inspetor-catalogos.mts';
import type { BlocoInspetor } from './inspetor-campos.mts';
import { mapaDoPerfil } from './inspetor-mapas.mts';

export {
  itensDoCursoUnip, catalogoCursoUnip, catalogoCidadeUnip, opcoesUnip, opcoesDoCatalogo, htmlDoCatalogoDeCursos,
} from './inspetor-catalogos.mts';

export interface ContextoDosPretextuais {
  abertos: ReadonlySet<string>;
  perfilDocumento: string;
  destaques: string | undefined;
  blocos: BlocoInspetor[];
  numeros: () => Map<string, string>;
}

/** O painel de catálogos e opções dos blocos pré-textuais. */
export function htmlDosPretextuais(
  b: BlocoInspetor, contexto: ContextoDosPretextuais,
): string {
  const { abertos, perfilDocumento } = contexto;
  // Perfil com "mapa das páginas" (inspetor-mapas.mts): o mapa é o painel inteiro.
  const mapa = mapaDoPerfil(perfilDocumento);
  if (mapa) return mapa.html(b, contexto);
  const destacado = contexto.destaques === 'todos';
  let html = `<div class="campo pretextual-destaques"><button type="button" class="pretextual-destaque-toggle" data-pretextual-destacar aria-pressed="${destacado}">${destacado ? 'Ocultar realce adicional' : 'Realçar campos editáveis'}</button>`
    + '<button type="button" class="pretextual-destaque-toggle" data-pretextual-remover>Remover páginas pré-textuais</button></div>';
  // Seletor dos campos que têm CATÁLOGO OFICIAL (curso, programa, área,
  // opção, unidade) — vale para TODO template com lista em
  // `perfis/cursos.mts`. A UNIP e o ITA ficam de fora porque já têm um grupo
  // próprio mais completo, que lê a MESMA lista (e mostra a procedência).
  if (!['tcc-unip', 'tg-ita', 'tese-ita'].includes(perfilDocumento)) {
    for (const { campo, catalogo } of catalogosDoPerfil(perfilDocumento)) {
      html += htmlDoCatalogoDeCursos({
        bloco: b, campo, catalogo, aberto: abertos.has(`catalogo-${campo}`),
      });
    }
  }
  return html;
}
