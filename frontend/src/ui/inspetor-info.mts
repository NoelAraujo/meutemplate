// Ajuda sob demanda do inspetor: o texto de explicação fica atrás de um "i", e não solto no formulário.

/**
 * Ajuda sob demanda: um `i` ao lado do rótulo que abre o texto num balão. Tira o parágrafo de
 * explicação de dentro do formulário sem perdê-lo. `<details>` não precisa de script.
 */
export function infoDe(html: string): string {
  return `<details class="insp-info"><summary aria-label="O que é isto?" title="O que é isto?">i</summary><div class="insp-info-texto">${html}</div></details>`;
}

export function rotuloComInfo(paraId: string, texto: string, info: string): string {
  return `<div class="rotulo-com-info"><label class="campo-rotulo" for="${paraId}">${texto}</label>${infoDe(info)}</div>`;
}
