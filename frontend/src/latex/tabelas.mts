/** Ambientes de tabela → blocos de tabela do editor. */
import { avisar } from './tipos.mts';
import type { Contexto, DadosTabela } from './tipos.mts';
import { extrairAmbientes, extrairComando, lerArgumentos } from './leitura.mts';
import type { Ambiente } from './leitura.mts';
import { lerIdentificacao } from './flutuante.mts';
import type { Identificacao } from './flutuante.mts';
import { lerTabela, TABELA_INTERNA } from './tabular.mts';
import { textoInline } from './texto.mts';

const SEM_IDENTIFICACAO: Identificacao = { legenda: '', etiqueta: '', credito: '', nota: '' };

/** Uma célula `\multicolumn{n}` ocupa n colunas: as demais ficam vazias. */
function converterCelula(celula: string, ctx: Contexto): string[] {
  const colunas = /^\s*\\multicolumn(?![A-Za-z])/u.exec(celula);
  const quantidade = colunas ? Number.parseInt(lerArgumentos(celula, colunas[0].length, 1).obrigatorios[0] ?? '1', 10) : 1;
  const vazias = Math.max(0, Math.min(quantidade || 1, 50) - 1);
  return [textoInline(celula, ctx), ...Array.from({ length: vazias }, () => '')];
}

function converterTabular(ambiente: Ambiente, identificacao: Identificacao, quadro: boolean, ctx: Contexto): DadosTabela | null {
  const lida = lerTabela(ambiente);
  if (!lida?.linhas.length) return null;
  if (/\\multi(?:row|column)(?![A-Za-z])/u.test(ambiente.corpo)) {
    avisar(ctx, 'celulas_mescladas', 'A tabela tem células mescladas; o conteúdo ficou na primeira célula e as demais entraram vazias.');
  }
  return {
    tipo: 'tabela', quadro, ...identificacao, cabecalho: lida.cabecalho,
    linhas: lida.linhas.map((linha) => linha.flatMap((celula) => converterCelula(celula, ctx))),
  };
}

/** `longtable` traz legenda e etiqueta dentro do próprio corpo. */
function separarLongtable(ambiente: Ambiente): { ambiente: Ambiente; identificacao: string } {
  let corpo = ambiente.corpo;
  let identificacao = '';
  for (const comando of ['caption', 'label']) {
    for (let achado = extrairComando(corpo, comando); achado; achado = extrairComando(corpo, comando)) {
      if (!identificacao.includes(`\\${comando}{`)) identificacao += `\\${comando}{${achado.argumentos[0]}}`;
      corpo = achado.resto;
    }
  }
  return { ambiente: { ...ambiente, corpo }, identificacao };
}

/** Tabelas de um flutuante ou de um `tabular` solto; vazio quando não há tabela reconhecível. */
export function converterTabelas(externo: Ambiente, ctx: Contexto): DadosTabela[] {
  const solta = TABELA_INTERNA.test(externo.nome);
  const { ambientes, resto } = solta ? { ambientes: [externo], resto: '' } : extrairAmbientes(externo.corpo, TABELA_INTERNA);
  if (!ambientes.length) return [];
  const separadas = ambientes.map(separarLongtable);
  const identificacao = lerIdentificacao([resto, ...separadas.map((parte) => parte.identificacao)].join(' '), ctx);
  return separadas.flatMap((parte, indice) =>
    converterTabular(parte.ambiente, indice ? SEM_IDENTIFICACAO : identificacao, externo.nome === 'quadro', ctx) ?? []);
}
