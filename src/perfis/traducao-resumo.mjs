export const MODELO_TRADUCAO_RESUMO = 'onnx-community/opus-mt-ROMANCE-en';
export const URL_TRANSFORMERS_JS = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1';

export function podeGerarAbstract({ resumo, abstract, emAndamento = false }) {
  return !emAndamento && Boolean(String(resumo ?? '').trim())
    && !String(abstract ?? '').trim();
}

export function extrairTraducao(resultado) {
  const texto = Array.isArray(resultado) ? resultado[0]?.translation_text : resultado?.translation_text;
  return String(texto ?? '').trim();
}

/**
 * Traduz o resumo e grava apenas se os campos não tiverem mudado enquanto o
 * modelo trabalhava. `getDados` permite comparar com o estado mais recente.
 */
export async function gerarAbstract({
  resumo, abstract, getDados = () => ({ resumo, abstract }), traduzir, gravar,
}) {
  if (!podeGerarAbstract({ resumo, abstract })) return { gerado: false, motivo: 'campos-inelegiveis' };
  const resumoOriginal = String(resumo).trim();
  const texto = String(await traduzir(resumoOriginal) ?? '').trim();
  if (!texto) return { gerado: false, motivo: 'traducao-vazia' };
  const dadosAtuais = getDados();
  if (String(dadosAtuais.abstract ?? '').trim()) return { gerado: false, motivo: 'abstract-preenchido' };
  if (String(dadosAtuais.resumo ?? '').trim() !== resumoOriginal) {
    return { gerado: false, motivo: 'resumo-alterado' };
  }
  gravar(texto);
  return { gerado: true, texto };
}

let pipelinePendente;

/** Carrega a biblioteca e os pesos só quando a pessoa pede a tradução. */
export async function traduzirResumoLocal(texto, { progresso } = {}) {
  pipelinePendente ||= import(URL_TRANSFORMERS_JS)
    .then(({ pipeline }) => pipeline('translation', MODELO_TRADUCAO_RESUMO, {
      dtype: 'q8',
      progress_callback: progresso,
    }))
    .catch((erro) => {
      pipelinePendente = null;
      throw erro;
    });
  const tradutor = await pipelinePendente;
  return extrairTraducao(await tradutor(texto));
}
