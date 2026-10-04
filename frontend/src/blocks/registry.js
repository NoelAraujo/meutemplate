// filepath: web/src/blocks/registry.js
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

import { capitulo } from './registry/blocos/capitulo.js';
import { secao, subsecao, subsubsecao } from './registry/blocos/secao.js';
import { paragrafo } from './registry/blocos/paragrafo.js';
import { lista } from './registry/blocos/lista.js';
import { notaLateral } from './registry/blocos/nota-lateral.js';
import { citacao } from './registry/blocos/citacao.js';
import { codigo } from './registry/blocos/codigo.js';
import { equacao } from './registry/blocos/equacao.js';
import { prancha } from './registry/blocos/prancha.js';
import { tabela } from './registry/blocos/tabela.js';
import { referencia } from './registry/blocos/referencia.js';
import { figura } from './registry/blocos/figura.js';
import { pretextuaisIta } from './registry/blocos/pretextuais-ita.js';
import { pretextuaisUnip } from './registry/blocos/pretextuais-unip.js';
import { agruparPorCategoria } from './registry/paleta.js';

// A API pública é a mesma de antes do split: `blocks`, `paletaPorCategoria`,
// `realcar`, `ordemDaPaleta` e `CATEGORIAS`.
export { realcar } from './registry/realce.js';
export { ordemDaPaleta, CATEGORIAS } from './registry/paleta.js';

export const blocks = {
  capitulo,
  secao,
  subsecao,
  subsubsecao,
  paragrafo,
  lista,
  'nota-lateral': notaLateral,
  citacao,
  codigo,
  equacao,
  prancha,
  tabela,
  referencia,
  figura,
  'pretextuais-ita': pretextuaisIta,
  'pretextuais-unip': pretextuaisUnip,
};

/** A paleta agrupada, na ordem das categorias (categoria sem bloco sai fora). */
export function paletaPorCategoria() {
  return agruparPorCategoria(blocks);
}
