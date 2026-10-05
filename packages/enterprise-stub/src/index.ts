/**
 * O lado aberto conhece a nuvem por ESTES dois pontos de extensão, e por nenhum
 * outro. Em self-host ambos vêm daqui e não renderizam nada; o produto hospedado
 * aponta `MEUTEMPLATE_ENTERPRISE_UI` para o `enterprise-ui` (repo privado), que implementa
 * os mesmos nomes.
 *
 * Quem troca o que é o alias `@app/enterprise` do `vite.config.js` — o único lugar
 * que sabe da existência de um lado fechado.
 */
export { default as ContaNaBarra } from './ContaNaBarra.svelte';
export { default as ContaModais } from './ContaModais.svelte';
