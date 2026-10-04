// filepath: web/src/esc.js
// ============================================================================
// Escapar texto para interpolar em HTML.
//
// Estava copiado, byte a byte, em `app.js`, `inline.js` e `matematica.js`. Como
// a Fase 3b trouxe um quarto consumidor (`ui/listas.js`), a cópia virou módulo.
//
// Não escapa `'` de propósito: a marcação do projeto usa aspas duplas em todos
// os atributos, e mudar isso alteraria o HTML gerado (e o .tex derivado dele).
// ============================================================================

const ENTIDADES: Record<string, string> = {
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;',
};

export const esc = (s: unknown): string => String(s ?? '').replace(/[&<>"]/g, (c) => ENTIDADES[c]);
