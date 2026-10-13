// ============================================================================
// Apêndice, anexo e glossário do bloco pré-textual no `.tex`.
//
// Os quatro perfis acadêmicos guardam esses elementos no próprio bloco
// pré-textual (`temApendice`/`tituloApendice`/`conteudoApendice`, `temAnexo`…,
// `temGlossario`…) e a folha os desenha DEPOIS das referências. O `.tex` não os
// emitia: o PDF terminava nas referências. A forma do título ("APÊNDICE A –",
// "Apêndice 1 –") é do adaptador de cada perfil (`\mtoFormatoPos`).
// ============================================================================
import { paraLaTeX, paragrafos } from '../inline.ts';

type DadosPos = Record<string, unknown>;

const texto = (valor: unknown): string => (valor == null ? '' : String(valor).trim());

function corpo(valor: unknown): string {
  return paragrafos(texto(valor)).map((p) => paraLaTeX(p)).join('\n\n');
}

/** Os pós-textuais na ordem da folha: apêndice, anexo e glossário. */
export function texDosPosTextuais(dados: DadosPos = {}, { glossario = true }: { glossario?: boolean } = {}): string {
  const partes: string[] = [];
  if (dados.temApendice && (texto(dados.tituloApendice) || texto(dados.conteudoApendice))) {
    partes.push(`\\mtoapendice{${paraLaTeX(texto(dados.tituloApendice))}}\n${corpo(dados.conteudoApendice)}\n`);
  }
  if (dados.temAnexo && (texto(dados.tituloAnexo) || texto(dados.conteudoAnexo))) {
    partes.push(`\\mtoanexo{${paraLaTeX(texto(dados.tituloAnexo))}}\n${corpo(dados.conteudoAnexo)}\n`);
  }
  // O glossário só existe na folha do ITA; nos outros perfis o campo fica
  // guardado (o bloco é convertido entre perfis) mas não é desenhado.
  if (glossario && dados.temGlossario && texto(dados.glossario)) {
    partes.push(`\\mtoglossario{${paraLaTeX(texto(dados.tituloGlossario) || 'Glossário')}}\n${corpo(dados.glossario)}\n`);
  }
  return partes.length ? `\n% ===== pós-textuais =====\n${partes.join('\n')}` : '';
}
