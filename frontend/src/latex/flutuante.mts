/** O que cerca a imagem ou a tabela num flutuante: legenda, etiqueta, fonte e texto avulso. */
import { descartar } from './tipos.mts';
import type { Contexto } from './tipos.mts';
import { extrairComando } from './leitura.mts';
import { unificarEtiquetas } from './equacoes.mts';
import { textoInline } from './texto.mts';

export interface Identificacao {
  legenda: string;
  etiqueta: string;
  credito: string;
  /** Texto do flutuante que não é legenda nem fonte. */
  nota: string;
}

const COMANDOS_DE_FONTE = ['fonte', 'source', 'legend', 'sourcenote'];
const PREFIXO_DE_FONTE = /^\s*(?:Fonte|Source)\s*:\s*/iu;

/** Retira todas as ocorrências de um comando de um argumento. */
function extrairTodas(texto: string, comando: string): { valores: string[]; curtas: string[]; resto: string } {
  const valores: string[] = [];
  const curtas: string[] = [];
  let resto = texto;
  for (let achado = extrairComando(resto, comando); achado; achado = extrairComando(resto, comando)) {
    valores.push(achado.argumentos[0]);
    curtas.push(...achado.opcionais);
    resto = achado.resto;
  }
  return { valores, curtas, resto };
}

export function lerIdentificacao(corpo: string, ctx: Contexto): Identificacao {
  const etiquetas = extrairTodas(corpo, 'label');
  const tipada = extrairComando(etiquetas.resto, 'captionof', 2);
  const legendas = extrairTodas(tipada?.resto ?? etiquetas.resto, 'caption');
  if (tipada) legendas.valores.push(tipada.argumentos[1]);
  for (const curta of legendas.curtas) descartar(ctx, `Legenda curta: ${curta}`);

  let resto = legendas.resto;
  const fontes: string[] = [];
  // `\caption*{\footnotesize Fonte: …}` é o crédito da figura, não uma segunda legenda.
  const TAMANHO = /^\s*(?:\\(?:tiny|scriptsize|footnotesize|small|normalsize)(?![A-Za-z])\s*)+/u;
  const legendasDeVerdade: string[] = [];
  for (const valor of legendas.valores) {
    if (PREFIXO_DE_FONTE.test(valor.replace(TAMANHO, ''))) fontes.push(valor.replace(TAMANHO, ''));
    else legendasDeVerdade.push(valor);
  }
  legendas.valores = legendasDeVerdade;
  for (const comando of COMANDOS_DE_FONTE) {
    const achadas = extrairTodas(resto, comando);
    fontes.push(...achadas.valores);
    resto = achadas.resto;
  }
  const avulso = textoInline(resto, ctx);
  const avulsoEhFonte = PREFIXO_DE_FONTE.test(avulso);
  const credito = [...fontes.map((fonte) => textoInline(fonte, ctx)), ...(avulsoEhFonte ? [avulso] : [])];
  return {
    legenda: legendas.valores.map((legenda) => textoInline(legenda, ctx)).filter(Boolean).join(' '),
    etiqueta: unificarEtiquetas(etiquetas.valores, ctx),
    credito: credito.map((fonte) => fonte.replace(PREFIXO_DE_FONTE, '')).join(' '),
    nota: avulsoEhFonte ? '' : avulso,
  };
}
