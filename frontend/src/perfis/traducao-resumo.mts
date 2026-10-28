import { traduzirComBergamot, type OpcoesProgressoBergamot } from './traducao-bergamot.mts';

/** Os campos crus do resumo/abstract, como o formulário os entrega. */
export interface DadosDoResumo {
  resumo?: unknown;
  abstract?: unknown;
  palavrasChave?: unknown;
  keywords?: unknown;
}

export interface EntradaPodeGerar {
  resumo?: unknown;
  palavrasChave?: unknown;
  emAndamento?: boolean;
}

export interface EntradaGeracaoAbstract extends DadosDoResumo {
  /** Lê o estado atual — evita sobrescrever o que mudou durante a tradução. */
  getDados?: () => DadosDoResumo;
  traduzir: (texto: string) => unknown;
  gravar: (texto: string, keywords: string) => void;
}

export type ResultadoGeracaoAbstract =
  | { gerado: false; motivo: string }
  | { gerado: true; texto: string; keywords: string };

/** A resposta da pipeline de tradução (formato do Transformers.js). */
interface RespostaDeTraducao {
  translation_text?: unknown;
}

export function podeGerarAbstract({ resumo, palavrasChave, emAndamento = false }: EntradaPodeGerar): boolean {
  return !emAndamento && Boolean(String(resumo ?? '').trim() || String(palavrasChave ?? '').trim());
}

export function extrairTraducao(resultado: RespostaDeTraducao | RespostaDeTraducao[] | null | undefined): string {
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
}: EntradaGeracaoAbstract): Promise<ResultadoGeracaoAbstract> {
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
  // A saída pode mudar durante a tradução (o autor digitou no Abstract). O
  // motivo diz QUAL campo mudou: a tela explica o que aconteceu em vez de um
  // "saida-alterada" genérico.
  if (String(dadosAtuais.abstract ?? '').trim() !== abstractAnterior) {
    return { gerado: false, motivo: 'abstract-preenchido' };
  }
  if (String(dadosAtuais.keywords ?? '').trim() !== keywordsAnteriores) {
    return { gerado: false, motivo: 'keywords-preenchidos' };
  }
  gravar(texto, keywordsTraduzidas);
  return { gerado: true, texto, keywords: keywordsTraduzidas };
}

/** Carrega a biblioteca e os pesos só quando a pessoa pede a tradução. */
export async function traduzirResumoLocal(texto: string, { progresso }: OpcoesProgressoBergamot = {}): Promise<string> {
  return traduzirComBergamot(texto, { progresso });
}
