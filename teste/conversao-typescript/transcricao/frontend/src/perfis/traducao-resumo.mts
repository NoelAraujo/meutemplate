import { traduzirComBergamot } from './traducao-bergamot.mts';
import type { AoProgresso } from './traducao-bergamot.mts';

export function podeGerarAbstract({ resumo, palavrasChave, emAndamento = false }: {
  resumo?: unknown; abstract?: unknown; palavrasChave?: unknown; emAndamento?: boolean;
}) {
  return !emAndamento && Boolean(String(resumo ?? '').trim() || String(palavrasChave ?? '').trim());
}

export function extrairTraducao(resultado: { translation_text?: string } | { translation_text?: string }[] | null | undefined) {
  const texto = Array.isArray(resultado) ? resultado[0]?.translation_text : resultado?.translation_text;
  return String(texto ?? '').trim();
}

/**
 * Traduz os campos disponíveis e grava apenas se as entradas e saídas não
 * tiverem mudado enquanto o modelo trabalhava. `getDados` lê o estado atual.
 */
export async function gerarAbstract({
  resumo, abstract, palavrasChave = '', keywords = '',
  getDados = () => ({ resumo, abstract, palavrasChave, keywords }), traduzir, gravar,
}: {
  resumo?: unknown; abstract?: unknown; palavrasChave?: unknown; keywords?: unknown;
  getDados?: () => Record<string, unknown>;
  traduzir: (texto: string) => Promise<unknown>;
  gravar: (texto: string, keywords: string) => void;
}) {
  if (!podeGerarAbstract({ resumo, palavrasChave })) return { gerado: false, motivo: 'campos-inelegiveis' };
  const resumoOriginal = String(resumo ?? '').trim();
  const palavrasChaveOriginais = String(palavrasChave ?? '').trim();
  const abstractAnterior = String(abstract ?? '').trim();
  const keywordsAnteriores = String(keywords ?? '').trim();
  const texto = resumoOriginal ? String(await traduzir(resumoOriginal) ?? '').trim() : '';
  const keywordsTraduzidas = palavrasChaveOriginais
    ? String(await traduzir(palavrasChaveOriginais) ?? '').trim() : '';
  if (!texto && !keywordsTraduzidas) return { gerado: false, motivo: 'traducao-vazia' };
  const dadosAtuais = getDados();
  if (String(dadosAtuais.resumo ?? '').trim() !== resumoOriginal) {
    return { gerado: false, motivo: 'resumo-alterado' };
  }
  if (String(dadosAtuais.palavrasChave ?? '').trim() !== palavrasChaveOriginais) {
    return { gerado: false, motivo: 'palavras-chave-alteradas' };
  }
  if (String(dadosAtuais.abstract ?? '').trim() !== abstractAnterior
      || String(dadosAtuais.keywords ?? '').trim() !== keywordsAnteriores) {
    return { gerado: false, motivo: 'saida-alterada' };
  }
  gravar(texto, keywordsTraduzidas);
  return { gerado: true, texto, keywords: keywordsTraduzidas };
}

/** Carrega a biblioteca e os pesos só quando a pessoa pede a tradução. */
export async function traduzirResumoLocal(texto: string, { progresso }: { progresso?: AoProgresso } = {}) {
  return traduzirComBergamot(texto, { progresso });
}
