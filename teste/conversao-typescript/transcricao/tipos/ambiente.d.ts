/// <reference types="vite/client" />

// O `vite/client` resolve no app real; no espelho declaramos o que o código lê.
interface ImportMeta {
  env?: Record<string, string | undefined>;
}

// Alvos fora do espelho de transcrição (o shell Svelte não é transcrito).
declare module '*.css';
declare module '*.svelte';

// Extensão não-padrão (Chrome/Edge) usada pelo canal de figuras para
// telemetria de heap. Ausente no lib.dom padrão.
interface Performance {
  memory?: {
    usedJSHeapSize: number;
    totalJSHeapSize: number;
    jsHeapSizeLimit: number;
  };
}
