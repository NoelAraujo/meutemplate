// Qual bloco pré-textual cada perfil usa. Fonte única para o app (que semeia e
// converte o bloco ao trocar de template) e para a exportação LaTeX (que deixa
// de fora o bloco de OUTRO perfil, como a folha já deixa).
import { TIPO_BLOCO } from '../constants.ts';

export const PRETEXTUAL_POR_PERFIL: Record<string, string> = {
  'fapesp-regular': 'pretextuais-fapesp',
  'fapesp-bolsas': 'pretextuais-fapesp',
  'tg-ita': TIPO_BLOCO.PRETEXTUAIS_ITA,
  'tese-ita': TIPO_BLOCO.PRETEXTUAIS_ITA,
  'tcc-unip': TIPO_BLOCO.PRETEXTUAIS_UNIP,
  'tese-unifesp': TIPO_BLOCO.PRETEXTUAIS_UNIFESP,
  'usp-ifsc': TIPO_BLOCO.PRETEXTUAIS_USP_IFSC,
  'usp-ifsc-en': TIPO_BLOCO.PRETEXTUAIS_USP_IFSC,
};

export const tipoPretextualDoPerfil = (perfil: unknown): string | null => PRETEXTUAL_POR_PERFIL[String(perfil)] || null;
export const TIPOS_PRETEXTUAIS = new Set(Object.values(PRETEXTUAL_POR_PERFIL));
