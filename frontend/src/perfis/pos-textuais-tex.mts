// ============================================================================
// Apêndice, anexo e glossário do bloco pré-textual no `.tex`.
//
// Os quatro perfis acadêmicos guardam esses elementos no próprio bloco
// pré-textual (`temApendice`/`tituloApendice`/`conteudoApendice`, `temAnexo`…,
// `temGlossario`…) e a folha os desenha DEPOIS das referências, com os blocos que
// o autor pôs dentro (`_posTextual`). A forma do título ("APÊNDICE A –",
// "Apêndice 1 –") é do adaptador de cada perfil (`\mtoFormatoPos`).
// ============================================================================
import { paraLaTeX, paragrafos } from '../inline.ts';

type DadosPos = Record<string, unknown>;

const texto = (valor: unknown): string => (valor == null ? '' : String(valor).trim());

function corpo(valor: unknown): string {
  return paragrafos(texto(valor)).map((p) => paraLaTeX(p)).join('\n\n');
}

/** Um apêndice ou anexo já resolvido: o texto do campo e os blocos de dentro, em TeX. */
export interface ElementoPosTextualTeX {
  tipoElemento: 'apendice' | 'anexo';
  titulo: string;
  /** Etiqueta LaTeX já normalizada, para o `\ref` do texto. */
  etiqueta: string;
  texto: string;
  blocos: string;
}

/** Os pós-textuais na ordem da folha: apêndices, anexos e glossário. */
export function texDosPosTextuais(
  elementos: readonly ElementoPosTextualTeX[], dados: DadosPos = {}, { glossario = true }: { glossario?: boolean } = {},
): string {
  const partes = elementos
    .filter(({ titulo, texto: escrito, blocos }) => texto(titulo) || texto(escrito) || blocos)
    .map(({ tipoElemento, titulo, etiqueta, texto: escrito, blocos }) => (
      `\\mto${tipoElemento}{${paraLaTeX(texto(titulo))}}${etiqueta ? `\\label{${etiqueta}}` : ''}\n`
      + [corpo(escrito), blocos].filter(Boolean).join('\n\n') + '\n'));
  // O glossário só existe na folha do ITA; nos outros perfis o campo fica
  // guardado (o bloco é convertido entre perfis) mas não é desenhado.
  if (glossario && dados.temGlossario && texto(dados.glossario)) {
    partes.push(`\\mtoglossario{${paraLaTeX(texto(dados.tituloGlossario) || 'Glossário')}}\n${corpo(dados.glossario)}\n`);
  }
  return partes.length ? `\n% ===== pós-textuais =====\n${partes.join('\n')}` : '';
}
