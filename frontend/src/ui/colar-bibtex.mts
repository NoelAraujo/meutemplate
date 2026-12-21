/**
 * BibTeX colado dentro de um `\cite{…}`: vira obra da bibliografia, como se
 * tivesse sido colado no campo "Colar BibTeX", e o que fica entre as chaves
 * são as chaves dela. Vale na folha e no painel LaTeX.
 */
import * as st from '../state.ts';
import { dadosDaEntradaBibTeX } from '../bibtex.mts';
import { entradasBibtex, serializar } from './foco-inserir-referencias.ts';
import { encontrarReferenciaExistente } from './referencia-web.mts';

const PARECE_BIBTEX = /^\s*@[a-z]+\s*[({]/iu;
/** Antes do cursor: um comando de citação com a chave ainda aberta. */
export const CITACAO_ABERTA = /\\(citeonline|cite)\{([^{}\\]*)$/u;

/**
 * Cadastra as entradas do texto e devolve as chaves, na ordem em que vieram.
 * `null` quando o texto não é BibTeX (ou está quebrado): quem chamou cola como texto.
 * Uma chave que já existe na bibliografia só é citada, sem duplicar a obra.
 */
export function adicionarReferenciasDoBibtex(texto: string): string[] | null {
  if (!PARECE_BIBTEX.test(texto)) return null;
  let entradas;
  try { entradas = entradasBibtex(texto); } catch { return null; }
  const existentes = new Set(st.doc.blocks.filter((b) => b.tipo === 'referencia').map((b) => String(b.dados.chave ?? '')));
  const selecionado = st.selecao;
  const chaves: string[] = [];
  let novas = 0;
  for (const entrada of entradas) {
    const dados = dadosDaEntradaBibTeX(entrada);
    if (!dados) continue;
    const reaproveitada = encontrarReferenciaExistente(st.doc.blocks, {
      chave: entrada.chave,
      url: entrada.campos.url,
      doi: entrada.campos.doi,
      titulo: entrada.campos.title,
      ano: entrada.campos.year ?? entrada.campos.date,
    });
    if (reaproveitada) {
      chaves.push(reaproveitada);
      continue;
    }
    chaves.push(entrada.chave);
    if (existentes.has(entrada.chave)) continue;
    existentes.add(entrada.chave);
    st.insertBlockAt({
      indice: st.doc.blocks.length, tipo: 'referencia',
      dados: { ...dados, bibtex: serializar(entrada), modoReferencia: 'bibtex' }, semHistorico: true,
    });
    novas++;
  }
  if (!chaves.length) return null;
  st.selecionar(selecionado);
  if (novas) st.salvar();
  return chaves;
}
