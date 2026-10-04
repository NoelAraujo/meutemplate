// Entrada de compatibilidade da persistência.
// A implementação (tipada) vive em persistencia.mts; mantenha este specifier
// porque o app.js o importa por nome e a migração de app.js é o último item do
// checklist (A1). Quando o app.js apontar para o .mts, este arquivo sai.
export * from './persistencia.mts';
