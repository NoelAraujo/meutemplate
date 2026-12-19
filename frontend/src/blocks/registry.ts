// filepath: web/src/blocks/registry.ts
// ============================================================================
// CATÁLOGO DE BLOCOS — cada tipo vira um comando do artbook.cls.
//
// Interface de cada tipo:
//   label          texto da paleta
//   fields         [{ key, label, tipo: 'texto'|'area'|'escolha', opcoes, dica }]
//   defaults       dados iniciais do bloco
//   colunaPadrao   'texto' (coluna de leitura) | 'nota' (coluna estreita)
//   trocaColuna    true se o .cls aceita o componente nas duas colunas
//   foraDaGrade    true se o .cls exige a chamada FORA do \gridstart...\gridend
//                  (a prancha faz \clearpage e monta a página inteira)
//   espacos        { antes, depois } em pt — o vão ENTRE blocos é
//                  max(depois(anterior), antes(seguinte)), como o \addvspace.
//                  Valores MEDIDOS no main.pdf (linha de base a linha de base)
//                  e conferidos com as macros do .cls; ver comentário de cada um.
//   fatias(b, ctx) lista de pedaços colocáveis (o paginador corta os divisíveis)
//   toTeX(b, ctx)  comando LaTeX equivalente (para o botão "Baixar .tex")
//   resumo(b, ctx) uma linha para a lista lateral
//
// Os números em `espacos` não são chute: vêm de
//   --abaixo-capitulo / espaços internos medidos no PDF (ver artbook.css).
//
// Este arquivo é só a MONTAGEM. Os helpers comuns estão em `registry/`
// (`comum`, `realce`, `desenho`, `prancha-folha`, `prancha-tex`,
// `equacao-figura`, `paleta`) e cada tipo de bloco tem o seu arquivo em
// `registry/blocos/` — quem importa daqui não precisa saber disso.
// ============================================================================

import { capitulo } from './registry/blocos/capitulo.ts';
import { secao, subsecao, subsubsecao, subsubsubsecao } from './registry/blocos/secao.ts';
import { paragrafo } from './registry/blocos/paragrafo.ts';
import { lista } from './registry/blocos/lista.ts';
import { notaLateral } from './registry/blocos/nota-lateral.ts';
import { citacao } from './registry/blocos/citacao.ts';
import { codigo } from './registry/blocos/codigo.ts';
import { equacao } from './registry/blocos/equacao.ts';
import { prancha } from './registry/blocos/prancha.ts';
import { folhaAtividade } from './registry/blocos/folha-atividade.ts';
import { cronograma } from './registry/blocos/cronograma.ts';
import { linhaDoTempo } from './registry/blocos/linha-do-tempo.ts';
import { tabela } from './registry/blocos/tabela.ts';
import { referencia } from './registry/blocos/referencia.ts';
import { indice } from './registry/blocos/indice.ts';
import { espacoResposta } from './registry/blocos/espaco-resposta.ts';
import { questao } from './registry/blocos/questao.ts';
import { exercicioTitulo } from './registry/blocos/exercicio-titulo.ts';
import { figura } from './registry/blocos/figura.ts';
import { capa } from './registry/blocos/capa.ts';
import { objeto3d } from './registry/blocos/objeto-3d.ts';
import { pretextuaisIta } from './registry/blocos/pretextuais-ita.ts';
import { pretextuaisFapesp } from './registry/blocos/pretextuais-fapesp.ts';
import { pretextuaisUnip } from './registry/blocos/pretextuais-unip.ts';
import { pretextuaisUnifesp } from './registry/blocos/pretextuais-unifesp.ts';
import { pretextuaisUspIfsc } from './registry/blocos/pretextuais-usp-ifsc.ts';
import { arquivoDoProjeto, pastaDoProjeto } from './registry/blocos/arquivos-projeto.ts';
import { agruparPorCategoria, type CategoriaAgrupada } from './registry/paleta.ts';
import { defaultsDoTipo } from './catalogo.mts';
import type { DefinicaoBloco } from './registry/comum.ts';

// A API pública é a mesma de antes do split: `blocks`, `paletaPorCategoria`,
// `realcar`, `ordemDaPaleta` e `CATEGORIAS`.
export { realcar } from './registry/realce.ts';
export { ordemDaPaleta, CATEGORIAS } from './registry/paleta.ts';

// Mensagem única do renderer que ainda não chegou (ver o stub abaixo).
export const PACOTE_CUDA_PENDENTE = 'O pacote do diagrama CUDA ainda não foi carregado.';

// O tipo de cada entrada vem do próprio módulo do bloco; o contrato completo de
// bloco (união de dados, renderizadores) é a tarefa B1 do checklist.
export const blocks: Record<string, DefinicaoBloco> = {
  capitulo,
  secao,
  subsecao,
  subsubsecao,
  subsubsubsecao,
  paragrafo,
  lista,
  'nota-lateral': notaLateral,
  citacao,
  codigo,
  equacao,
  prancha,
  folha: folhaAtividade,
  tabela,
  cronograma,
  'linha-do-tempo': linhaDoTempo,
  // Stub leve: mantém a ação disponível na paleta sem carregar modelo, SVG,
  // TikZ nem helpers do renderer até o usuário importar/inserir o recurso.
  // Até o chunk chegar, `fatias` falha com mensagem NOMEADA (o app mostra no
  // lugar de um `TypeError` opaco) e `toTeX` sai como comentário, para uma
  // exportação feita sem o pacote não gerar LaTeX inválido.
  'diagrama-cuda': {
    label: 'Diagrama CUDA', categoria: 'ilustracao', colunaPadrao: 'texto', trocaColuna: true,
    defaults: defaultsDoTipo('diagrama-cuda'),
    fatias: () => { throw new Error(PACOTE_CUDA_PENDENTE); },
    toTeX: () => `% ${PACOTE_CUDA_PENDENTE}\n`,
    resumo: () => 'Diagrama CUDA',
  },
  referencia,
  indice,
  'espaco-resposta': espacoResposta,
  questao,
  'exercicio-titulo': exercicioTitulo,
  figura,
  capa,
  'objeto-3d': objeto3d,
  'pretextuais-ita': pretextuaisIta,
  'pretextuais-fapesp': pretextuaisFapesp,
  'pretextuais-unip': pretextuaisUnip,
  'pretextuais-unifesp': pretextuaisUnifesp,
  'pretextuais-usp-ifsc': pretextuaisUspIfsc,
  arquivo: arquivoDoProjeto,
  pasta: pastaDoProjeto,
};

/** Instala um renderer opcional depois que seu chunk e seus assets carregam. */
export function registrarBlocoOpcional(tipo: string, definicao: DefinicaoBloco): void {
  blocks[tipo] = definicao;
}

/** A paleta agrupada, na ordem das categorias (categoria sem bloco sai fora). */
export function paletaPorCategoria(perfil?: string): CategoriaAgrupada[] {
  return agruparPorCategoria(blocks, perfil);
}
