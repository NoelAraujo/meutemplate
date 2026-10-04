// filepath: web/src/app/dom.ts
// ============================================================================
// REFERÊNCIAS DE DOM do ponto de entrada.
//
// Ficam num módulo só para que os módulos extraídos do `app.ts` não precisem
// importar o orquestrador (o que fecharia um ciclo de imports). O `$` devolve o
// elemento já estreitado: o `editor.html` é fixo, então um destes faltando é
// bug de marcação, e falhar cedo é melhor que um `null` silencioso.
// ============================================================================

export const $ = <T extends Element = HTMLElement>(sel: string) => document.querySelector<T>(sel)!;

export const elStatus = $('#status');
export const elEstilo = $<HTMLSelectElement>('#estilo-documento');
export const elBanner = $('#erro-modulo');
export const elPaleta = $('#paleta');
export const elLista = $('#lista-blocos');
export const elPainelPretextuais = $('#painel-pretextuais');
export const elListaPretextuais = $('#lista-pretextuais');
export const elListaRefs = $('#lista-referencias');
export const elContagem = $('#contagem');
export const elInspetor = $('#inspetor');
export const elPaginas = $('#paginas');
export const elVazio = $('#vazio');
export const elArea = $('.area');
export const elLiteral = $('#literal');
