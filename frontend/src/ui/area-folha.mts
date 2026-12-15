// Parte pura do "+ Adicionar aqui" de cada área da folha.
import { areaDoBloco, conteudoDepoisDaFolha, modeloDaFolha, type BlocoComFolha } from '../blocks/folha-atividade.mts';
import { MODELOS_DE_QUESTAO } from '../blocks/questao.mts';

/**
 * Em que posição do documento inserir um bloco novo para ele cair no FIM da
 * área `areaId` da folha que está em `indiceFolha`: logo depois do último
 * bloco que já pertence à área; se a área está vazia, no fim do conteúdo da
 * folha (a ordem entre áreas diferentes não aparece na tela).
 */
export function posicaoNoFimDaArea(
  blocos: readonly BlocoComFolha[], indiceFolha: number, areaId: string,
): number {
  const folha = blocos[indiceFolha];
  const modelo = modeloDaFolha(folha?.dados?.modelo);
  const { inicio, fim, blocos: conteudo } = conteudoDepoisDaFolha(blocos, indiceFolha);
  let ultimo = -1;
  conteudo.forEach((b, i) => { if (areaDoBloco(b, modelo) === areaId) ultimo = i; });
  return ultimo < 0 ? fim : inicio + ultimo + 1;
}

/** O que o menu oferece: só o que o perfil do documento permite. */
export const ITENS_DO_MENU_DE_AREA = [
  { id: 'paragrafo', rotulo: 'Parágrafo' },
  { id: 'espaco-resposta', rotulo: 'Espaço de resposta' },
  { id: 'tabela', rotulo: 'Tabela' },
  { id: 'lista', rotulo: 'Lista' },
  { id: 'figura', rotulo: 'Figura' },
  { id: 'paragrafo', rotulo: 'Lacuna no texto', dados: { texto: 'Complete: a água {{evapora}} e forma nuvens.' } },
  { id: 'exercicio-titulo', rotulo: 'Título de questão (numerado)', dados: { titulo: 'Título da questão', pontos: '1' } },
  ...MODELOS_DE_QUESTAO.map((m) => ({ id: 'questao', rotulo: m.rotulo, dados: m.dados as Record<string, unknown> })),
] as ReadonlyArray<{ id: string; rotulo: string; dados?: Record<string, unknown> }>;

export function itensPermitidos(tiposDoPerfil: ReadonlySet<string>) {
  return ITENS_DO_MENU_DE_AREA.filter((i) => tiposDoPerfil.has(i.id));
}
