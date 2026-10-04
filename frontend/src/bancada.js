// Entrada de compatibilidade do wiring da bancada.
// Os listeners e a integração DOM vivem em bancada.ts; mantenha este specifier
// porque os pontos de entrada Vanilla e Svelte carregam o módulo com efeitos.
import './bancada.ts';
