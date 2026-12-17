/** Relatório da importação, trecho a trecho: o que virou bloco, o que ficou literal e o que saiu. */
import type { ResultadoImportacaoLatex } from './blocos.mts';
import type { AvisoImportacaoLatex, FonteLinha, ProjetoLatex } from './projeto.mts';

export interface ItemDoRelatorio { descricao: string; conteudo: string; origem: string }

export interface RelatorioImportacao {
  /** Quantos blocos de cada tipo foram criados. */
  convertidos: Array<[tipo: string, quantidade: number]>;
  /** Trechos sem bloco equivalente, mantidos como código LaTeX no documento. */
  preservados: ItemDoRelatorio[];
  /** Comandos de aparência e arquivos do ZIP que não entraram no documento. */
  ignorados: ItemDoRelatorio[];
  avisos: ItemDoRelatorio[];
}

const PRESERVADO_NO_TEXTO = 'latex_literal_inline';

const descreverOrigem = (fonte: Partial<FonteLinha> | null | undefined): string =>
  (fonte?.arquivo ? `${fonte.arquivo}:${fonte.linha ?? '?'}` : '');

const itemDoAviso = (aviso: AvisoImportacaoLatex): ItemDoRelatorio =>
  ({ descricao: aviso.mensagem, conteudo: aviso.trecho ?? '', origem: descreverOrigem(aviso) });

export function montarRelatorio(projeto: ProjetoLatex, convertido: ResultadoImportacaoLatex): RelatorioImportacao {
  const porTipo = new Map<string, number>();
  for (const { tipo } of convertido.blocks) porTipo.set(tipo, (porTipo.get(tipo) ?? 0) + 1);

  return {
    convertidos: [...porTipo],
    preservados: [
      ...projeto.blocos.flatMap((bloco) => (bloco.tipo === 'latex'
        ? [{ descricao: `Ambiente ${bloco.ambiente}, em bloco de código`, conteudo: bloco.latex, origem: descreverOrigem(bloco.fonte) }] : [])),
      ...convertido.avisos.filter((aviso) => aviso.codigo === PRESERVADO_NO_TEXTO).map(itemDoAviso),
    ],
    ignorados: [
      ...projeto.descartes.map((descarte) =>
        ({ descricao: 'Comando de aparência ou controle', conteudo: descarte.trecho, origem: descreverOrigem(descarte) })),
      ...projeto.arquivosIgnorados.map((nome) => ({ descricao: 'Arquivo do ZIP não importado', conteudo: nome, origem: '' })),
    ],
    avisos: convertido.avisos.filter((aviso) => aviso.codigo !== PRESERVADO_NO_TEXTO).map(itemDoAviso),
  };
}

function secao(titulo: string, itens: readonly ItemDoRelatorio[]): string {
  const linhas = itens.map(({ descricao, conteudo, origem }) => {
    const cabecalho = `- ${origem ? `${origem} — ` : ''}${descricao}`;
    return conteudo ? `${cabecalho}\n${conteudo.split('\n').map((linha) => `    ${linha}`).join('\n')}` : cabecalho;
  });
  return `${titulo} (${itens.length})\n${linhas.join('\n') || '- nada'}`;
}

/** Versão em texto, para a pessoa guardar junto do ZIP original. */
export function relatorioEmTexto(relatorio: RelatorioImportacao, arquivoPrincipal: string): string {
  return [
    `Relatório da importação de ${arquivoPrincipal}`,
    `CONVERTIDO\n${relatorio.convertidos.map(([tipo, quantidade]) => `- ${quantidade} ${tipo}`).join('\n')}`,
    secao('PRESERVADO COMO LATEX', relatorio.preservados),
    secao('AVISOS', relatorio.avisos),
    secao('NÃO IMPORTADO', relatorio.ignorados),
  ].join('\n\n') + '\n';
}
