// Ganchos globais do editor: nomes que o codec WebP e os testes de navegador
// penduram em `window` fora do sistema de módulos.
export {};

import type { CodificadorWebp } from './cola/compressao-figura.ts';

declare global {
    interface Window {
        /** Codec WebP, publicado por `cola/codec/webp-entry.js` ao ser importado. */
        encodeWebpWasm: CodificadorWebp;
        /** Fila de eventos do diagnóstico de perfil (`app.ts`). */
        __artbookPerfisDiagnostico?: Array<Record<string, unknown>>;
        /** API de teste da colaboração, publicada por `app.ts`. */
        __artbookCollab?: unknown;
        /** Resultado da última paginação, para inspeção nos testes (`app.ts`). */
        __artbook?: unknown;
    }
}
