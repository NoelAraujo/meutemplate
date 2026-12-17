// filepath: frontend/src/perfis/espacos-academico.mts
// ============================================================================
// VÃOS ENTRE BLOCOS da composição acadêmica (uma coluna), em pt.
//
// A tabela de `blocks/registry.js` é a do LIVRO do artbook: foi medida no
// `main.pdf` do `.cls`, com corpo de 10pt e entrelinha de 12,24pt. Na composição
// acadêmica o corpo é 12pt/20,7pt (o "1,5 linhas" do modelo do ITA, ver
// `academico.css`) e os vãos de título são outros — com a tabela do livro os
// títulos saíam quase colados no texto.
//
// MEDIDO no `mockup-tcc/Trabalhos_de_graduacao/4.Modelo_TG.pdf`, página 24
// (documento gerado pelo Word), de TINTA a TINTA nas faixas de texto — PNG,
// medindo a faixa de cada linha no mesmo texto do modelo:
//
//   última linha do texto -> título de seção .... 14,72 mm
//   título de seção -> primeira linha do texto .. 15,73 mm
//   título de capítulo -> título de seção ....... 17,77 mm
//
// O paginador aplica o `margin-top` da CAIXA do bloco, e a caixa é maior que a
// tinta (meia-entrelinha + ombro da fonte): os valores abaixo são os que fazem a
// distância de tinta a tinta bater com a do modelo — conferido medindo o editor
// com o MESMO texto e o mesmo método, dentro de ±0,07 mm nos três vãos.
// Quem prova é `testes/retrato-app.py --conferir-espacos`.
//
// O vão depois do título de CAPÍTULO não mora aqui: ele é o `--abaixo-capitulo`
// de `academico.css`, que o paginador RESERVA e a folha DESENHA (o capítulo não
// é uma fatia da coluna, então não passa pela tabela).
interface EspacosBlocoAcademico {
  antes: number;
  depois: number;
  /** `\needspace` em linhas; sem ele vale o do registry. */
  precisaDepois?: number;
}

type TipoBlocoAcademico = 'secao' | 'subsecao' | 'subsubsecao' | 'subsubsubsecao';

export const ESPACOS_ACADEMICO: Record<TipoBlocoAcademico, EspacosBlocoAcademico> = {
  // `antes`: o texto -> título. `depois`: o título -> texto.
  secao: { antes: 24.2, depois: 24.8 },
  subsecao: { antes: 24.2, depois: 24.8 },
  subsubsecao: { antes: 24.2, depois: 24.8 },
  // MEDIDO no `Template_2` da UNIFESP (p.24): o vão depois do título quinário é
  // 15,22 mm, e o do quaternário 15,23 mm — o MESMO. O vão antes varia com a
  // última linha do parágrafo (13,4 a 14,6 mm), como nos outros níveis.
  subsubsubsecao: { antes: 24.2, depois: 24.8 },
};

/**
 * Vãos da `ita.cls` (TG e tese). MEDIDOS no PDF compilado do TG (`TG_relatório.pdf`),
 * de linha-base a linha-base: texto -> seção 52 pt, seção -> texto 36 pt,
 * texto -> subseção 46 pt, subseção -> texto 31,5 pt (book.cls: `-3,5ex`/`2,3ex` e
 * `-3,25ex`/`1,5ex`, com `\parskip` de 6 pt). Os números abaixo são os que fazem o
 * editor reproduzir essas distâncias com as caixas dos títulos da ita.cls.
 */
// `precisaDepois: 3`: a ita.cls (book) só impede o título no pé da página; o
// registry pede 10 linhas e deixava até ~200 pt em branco antes de cada seção.
export const ESPACOS_ITA: Record<TipoBlocoAcademico | 'tabela', EspacosBlocoAcademico> = {
  secao: { antes: 30.2, depois: 17.8, precisaDepois: 3 },
  subsecao: { antes: 27.2, depois: 14.3, precisaDepois: 3 },
  subsubsecao: { antes: 27.2, depois: 14.3, precisaDepois: 3 },
  subsubsubsecao: { antes: 27.2, depois: 14.3, precisaDepois: 3 },
  // Tabela (legenda em cima): texto -> legenda 29 pt de linha-base a linha-base,
  // tabela -> legenda 38,6 pt e tabela -> texto 55 pt. O vão é o MAIOR dos dois
  // lados; 31 pt é o meio-termo entre o que vem depois (legenda, 25; texto, 37).
  tabela: { antes: 16, depois: 31 },
};
