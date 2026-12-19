// filepath: web/src/ui/seletores.mts
// ============================================================================
// SELETORES CSS — escape de valores interpolados.
//
// IDs de bloco vêm de projeto importado e podem conter aspas, colchetes ou
// barra invertida. Interpolar isso cru num seletor faz `querySelector` lançar
// `SyntaxError` e derruba seleção/rolagem. Aqui fica o único ponto de escape.
//
// O valor entra sempre entre aspas de atributo (`[data-id="…"]`); o escape do
// navegador (`CSS.escape`) é válido nesse contexto e é o que vale na tela. O
// caminho sem `CSS` existe só para os testes no Node.
// ============================================================================

type ApiCss = { escape?: (valor: string) => string };

/** Escapa um valor para interpolar entre aspas num seletor CSS. */
export function escaparSeletor(valor: unknown): string {
  const texto = String(valor ?? '');
  const api = (globalThis as { CSS?: ApiCss }).CSS;
  if (api && typeof api.escape === 'function') return api.escape(texto);
  return escaparSemNavegador(texto);
}

/** Mesma regra de `CSS.escape`, para rodar fora do navegador (testes Node). */
function escaparSemNavegador(texto: string): string {
  let saida = '';
  for (let i = 0; i < texto.length; i += 1) {
    const codigo = texto.charCodeAt(i);
    if (codigo === 0) {
      saida += '\uFFFD';
      continue;
    }
    const primeiro = i === 0;
    const segundoDigito = i === 1 && codigo >= 0x30 && codigo <= 0x39
      && texto.charCodeAt(0) === 0x2d;
    if (
      (codigo >= 0x01 && codigo <= 0x1f) || codigo === 0x7f
      || (primeiro && codigo >= 0x30 && codigo <= 0x39)
      || segundoDigito
    ) {
      saida += `\\${codigo.toString(16)} `;
      continue;
    }
    if (primeiro && texto.length === 1 && codigo === 0x2d) {
      saida += `\\${texto[i]}`;
      continue;
    }
    if (
      codigo >= 0x80 || codigo === 0x2d || codigo === 0x5f
      || (codigo >= 0x30 && codigo <= 0x39)
      || (codigo >= 0x41 && codigo <= 0x5a)
      || (codigo >= 0x61 && codigo <= 0x7a)
    ) {
      saida += texto[i];
      continue;
    }
    saida += `\\${texto[i]}`;
  }
  return saida;
}
