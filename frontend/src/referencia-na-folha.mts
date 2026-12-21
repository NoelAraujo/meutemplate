import { analisarBibTeX, bibTeXLegado, dadosDaEntradaBibTeX } from './bibtex.mts';
import type { Referencia } from './bibliografia.ts';
import { linhaDaReferencia } from './paginar/regras-capitulos.mts';
import type { EstiloCitacao } from './perfis/estilo-citacao.mts';

const visivel = (s: string): string => s.replace(/\*\*|\u200b/gu, '').replace(/\s+/gu, ' ').trim();
const letra = /[\p{L}\p{N}]/u;

/** A folha formata nomes, pontuação e numeração. Só grava uma substituição
 * que, formatada pelo mesmo estilo, reproduz a edição em um único campo. */
export function editarReferencia(ref: Referencia, valor: string, numero: number, estilo: EstiloCitacao) {
  const formatar = (r: Referencia) => visivel(linhaDaReferencia(r, numero, estilo));
  const antes = formatar(ref);
  const depois = visivel(valor);
  if (antes === depois) return 'igual';
  const fonte = ref.bibtex?.trim() || bibTeXLegado(ref);
  const campos: { nome: string; de: number; ate: number }[] = [];
  const original = analisarBibTeX(fonte, (nome, de, ate) => campos.push({ nome, de, ate }));
  if (!original) return null;

  // Inclui a palavra ao redor para também localizar inserções entre letras.
  let p = 0, s = 0;
  while (p < antes.length && antes[p] === depois[p]) p++;
  while (s < Math.min(antes.length, depois.length) - p && antes.at(-1 - s) === depois.at(-1 - s)) s++;
  while (p && letra.test(antes[p - 1])) p--;
  while (s && letra.test(antes[antes.length - s])) s--;
  const antigo = antes.slice(p, antes.length - s);
  const novo = depois.slice(p, depois.length - s);
  if (!antigo || /[{}\\]/u.test(novo)) return null;
  const esperado = depois.toLocaleLowerCase('pt-BR');
  const candidatos = new Set<string>();
  const trecho = antigo.toLocaleLowerCase('pt-BR');
  const troca = novo.replace(/[&%#$]/gu, c => '\\' + c);
  for (const { nome, de, ate } of campos) {
    const valorAtual = fonte.slice(de, ate);
    const busca = valorAtual.toLocaleLowerCase('pt-BR');
    for (let i = busca.indexOf(trecho); i >= 0; i = busca.indexOf(trecho, i + 1)) {
      const alterado = valorAtual.slice(0, i) + troca + valorAtual.slice(i + antigo.length);
      const delimitado = fonte[de - 1] === '{' || fonte[de - 1] === '"';
      // Um valor sem delimitadores pode ser uma macro. Só números são literais.
      if (!delimitado && !/^\d+$/u.test(valorAtual)) continue;
      const literal = delimitado || /^\d+$/u.test(alterado) ? alterado : '{' + alterado + '}';
      const bibtex = fonte.slice(0, de) + literal + fonte.slice(ate);
      const entrada = analisarBibTeX(bibtex);
      if (!entrada || entrada.chave !== original.chave || entrada.campos[nome] === original.campos[nome]) continue;
      if (formatar({ bibtex }).toLocaleLowerCase('pt-BR') === esperado) candidatos.add(bibtex);
    }
  }
  if (candidatos.size !== 1) return null;
  const [bibtex] = candidatos;
  return { bibtex, ...dadosDaEntradaBibTeX(analisarBibTeX(bibtex)) };
}
