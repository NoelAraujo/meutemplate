/** Acerta as referências cruzadas depois que todos os blocos e etiquetas são conhecidos. */
import { avisar } from './tipos.mts';
import type { BlocoLatex, Contexto } from './tipos.mts';

/**
 * O editor escreve o nome junto do número ("Figura 2"); o LaTeX, só o número. O nome que
 * o texto já trazia antes do `\ref` sai, para não ficar "Figura Figura 2".
 */
const NOME_ANTES = String.raw`(?:(?:Figuras?|Figures?|Figs?\.|Tabelas?|Tables?|Tabs?\.|Quadros?)\s+)?`;
const REFERENCIA = new RegExp(String.raw`(?<![\p{L}])(${NOME_ANTES})(\(?)\\(ref|eqref|autoref)\{([^}]*)\}(\)?)`, 'giu');

type Alvo = 'figura' | 'tabela' | 'equacao' | 'titulo';

function alvosDe(blocos: readonly BlocoLatex[], ctx: Contexto): Map<string, Alvo> {
  const alvos = new Map<string, Alvo>();
  const registrar = (etiqueta: string, tipo: Alvo, origem: number): void => {
    if (!etiqueta) return;
    if (alvos.has(etiqueta)) {
      ctx.origemAtual = origem;
      avisar(ctx, 'etiqueta_repetida', 'A mesma etiqueta aparece em mais de um elemento; as referências podem apontar para o errado.', etiqueta);
    }
    alvos.set(etiqueta, tipo);
  };
  for (const bloco of blocos) {
    if (bloco.tipo === 'prancha') {
      registrar(bloco.etiqueta, 'figura', bloco.origem);
      for (const sub of bloco.subfiguras) registrar(sub.etiqueta, 'figura', bloco.origem);
      continue;
    }
    if (bloco.tipo === 'capa') continue;
    if (!('etiqueta' in bloco) || !bloco.etiqueta) continue;
    registrar(bloco.etiqueta, bloco.tipo, bloco.origem);
  }
  return alvos;
}

/** Aplica `trocar` a cada campo de texto do bloco. */
function trocarTextos(bloco: BlocoLatex, trocar: (texto: string) => string): void {
  switch (bloco.tipo) {
    case 'titulo': bloco.titulo = trocar(bloco.titulo); break;
    case 'paragrafo': case 'nota': bloco.texto = trocar(bloco.texto); break;
    case 'citacao': bloco.texto = trocar(bloco.texto); bloco.autor = trocar(bloco.autor); break;
    case 'lista': bloco.itens = trocar(bloco.itens); break;
    case 'figura': bloco.legenda = trocar(bloco.legenda); bloco.credito = trocar(bloco.credito); break;
    case 'prancha':
      bloco.titulo = trocar(bloco.titulo);
      bloco.credito = trocar(bloco.credito);
      for (const sub of bloco.subfiguras) {
        sub.legenda = trocar(sub.legenda);
        sub.credito = trocar(sub.credito);
      }
      break;
    case 'tabela':
      bloco.legenda = trocar(bloco.legenda);
      bloco.credito = trocar(bloco.credito);
      bloco.nota = trocar(bloco.nota);
      bloco.linhas = bloco.linhas.map((linha) => linha.map(trocar));
      break;
    default:
  }
}

export function ajustarReferencias(blocos: BlocoLatex[], ctx: Contexto): void {
  const alvos = alvosDe(blocos, ctx);
  const resolver = (chave: string): string => {
    let atual = chave;
    for (let i = 0; i < ctx.etiquetasEquivalentes.size && !alvos.has(atual); i++) {
      atual = ctx.etiquetasEquivalentes.get(atual) ?? atual;
    }
    return atual;
  };

  for (const bloco of blocos) {
    trocarTextos(bloco, (texto) => texto.replace(REFERENCIA,
      (inteiro, nome: string, abre: string, comando: string, citada: string, fecha: string) => {
        const chave = resolver(citada);
        const alvo = alvos.get(chave);
        if (!alvo) {
          ctx.origemAtual = bloco.origem;
          avisar(ctx, 'referencia_sem_alvo', 'A referência aponta para uma etiqueta que não existe no conteúdo importado.', citada);
          return inteiro.replace('\\autoref', '\\ref');
        }
        if (alvo === 'equacao') return `${nome}${abre && fecha ? '' : abre}\\eqref{${chave}}${abre && fecha ? '' : fecha}`;
        const nomeDoTitulo = alvo === 'titulo' && comando === 'autoref' ? 'Seção ' : '';
        return `${alvo === 'titulo' ? nome : ''}${abre}${nomeDoTitulo}\\ref{${chave}}${fecha}`;
      }));
  }
}
