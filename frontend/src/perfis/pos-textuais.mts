// ============================================================================
// QUEM TEM APÊNDICE/ANEXO COM BLOCOS DENTRO — E COMO CADA UM IDENTIFICA.
//
// Esta tabela é a FONTE ÚNICA de três lugares que já divergiram entre si:
//
//   1. as regras que a skill do template ensina ao agente
//      (`ia/instrucoes.mts`, que também gera as skills da pasta);
//   2. a validação do `artbook.py` que o editor grava na pasta do projeto
//      (`ia/cli-python.mts`, por injeção em `POS_TEXTUAIS`);
//   3. o ramo do paginador que monta as folhas (`paginar/capitulos.ts`).
//
// A divergência que originou isto: o `artbook.py` conhecia só a UNIP e RECUSAVA
// o `_posTextual` que a skill da UNIFESP mandava usar — o agente seguia a
// instrução entregue ao lado do script e o script negava a edição.
//
// REGRA PARA TEMPLATE NOVO: se o modelo oficial da instituição traz apêndice ou
// anexo, o template só está completo quando tiver (a) os campos
// `temApendice`/`tituloApendice`/`conteudoApendice` (e o par de anexo) no bloco
// pré-textual de `blocks/catalogo.mts`; (b) uma entrada AQUI; (c) o
// `gerarPaginasPosTextuais<Perfil>` no módulo do perfil; (d) o ramo em
// `paginar/capitulos.ts`; (e) o CSS das folhas. Até lá, a seção de apêndices da
// skill tem de dizer, com todas as letras, que o template não os gera — e não
// deixar o agente inventar `_posTextual`. O teste
// `instrucoes-apendices.test.mjs` cobra essa coerência.
// ============================================================================

export interface EsquemaPosTextual {
  /**
   * O `T` do bloco pré-textual NO ARQUIVO — é a chave que a skill manda usar no
   * `_posTextual.id` e a que o validador procura no `projeto.ndjson`. Não é o
   * mesmo que o tipo do bloco no editor: a UNIFESP grava `"T":"U"` e o ITA grava
   * `"T":"I"` (`chaveCurta`, em `blocks/catalogo.mts`), enquanto a UNIP e a USP
   * gravam o nome inteiro.
   */
  readonly tipo: string;
  /**
   * O tipo do bloco como o EDITOR o chama (`TIPO_BLOCO.*`) — é por ele que o
   * app procura, insere e troca o bloco pré-textual.
   */
  readonly bloco: string;
  /**
   * Identificação do PRIMEIRO elemento, que mora no próprio bloco pré-textual:
   * `'A'` na UNIP e na USP (letra maiúscula, ABNT NBR 14724), `'1'` na UNIFESP
   * (número consecutivo, norma 4.3.1/4.3.2).
   */
  readonly primeira: string;
  /**
   * O perfil usa um CAPÍTULO com `_posTextual.marcador` para abrir apêndice ou
   * anexo EXTRA (a UNIP e a USP usam; a UNIFESP numera os extras pela `letra`).
   */
  readonly marcador: boolean;
  /** Grupo gravado no `_posTextual` do primeiro apêndice. */
  readonly apendice: string;
  /** Grupo gravado no `_posTextual` do primeiro anexo. */
  readonly anexo: string;
  /** Como a identificação se chama, para o texto das regras. */
  readonly identificacao: 'letra' | 'número';
}

export const POS_TEXTUAIS_POR_PERFIL: Readonly<Record<string, EsquemaPosTextual>> = Object.freeze({
  'tcc-unip': Object.freeze({
    tipo: 'pretextuais-unip', bloco: 'pretextuais-unip', primeira: 'A', marcador: true,
    apendice: '__apendice-unip', anexo: '__anexo-unip', identificacao: 'letra',
  }),
  'tese-unifesp': Object.freeze({
    tipo: 'U', bloco: 'pretextuais-unifesp', primeira: '1', marcador: false,
    apendice: '__apendice-unifesp', anexo: '__anexo-unifesp', identificacao: 'número',
  }),
  // Os DOIS templates da USP compartilham o bloco pré-textual e o esquema de
  // letras do modelo do USPSC (`\partapendices` + `\chapter` por apêndice).
  'usp-ifsc': Object.freeze({
    tipo: 'pretextuais-usp-ifsc', bloco: 'pretextuais-usp-ifsc', primeira: 'A', marcador: true,
    apendice: '__apendice-usp', anexo: '__anexo-usp', identificacao: 'letra',
  }),
  'usp-ifsc-en': Object.freeze({
    tipo: 'pretextuais-usp-ifsc', bloco: 'pretextuais-usp-ifsc', primeira: 'A', marcador: true,
    apendice: '__apendice-usp', anexo: '__anexo-usp', identificacao: 'letra',
  }),
  // O TG e a TESE do ITA compartilham o bloco pré-textual, como os dois da USP.
  // Eles entraram DEPOIS: até então o apêndice do ITA era uma folha única de
  // texto livre (`temApendices`/`apendices`), sem letra e sem blocos dentro —
  // enquanto a própria classe do ITA (`ita.cls`: `\appendix` com
  // `\thechapter = \@Alph\c@chapter`) já imprime "APÊNDICE A". O editor é que
  // tinha ficado atrás do modelo; os campos antigos migram em `projeto.mts`.
  'tg-ita': Object.freeze({
    tipo: 'I', bloco: 'pretextuais-ita', primeira: 'A', marcador: true,
    apendice: '__apendice-ita', anexo: '__anexo-ita', identificacao: 'letra',
  }),
  'tese-ita': Object.freeze({
    tipo: 'I', bloco: 'pretextuais-ita', primeira: 'A', marcador: true,
    apendice: '__apendice-ita', anexo: '__anexo-ita', identificacao: 'letra',
  }),
});

/** O esquema do perfil, ou `null` quando ele não tem apêndice/anexo com blocos. */
export function esquemaPosTextual(perfil: unknown): EsquemaPosTextual | null {
  return POS_TEXTUAIS_POR_PERFIL[String(perfil ?? '')] ?? null;
}
