import { mount, unmount } from 'svelte';
import RolagemFolha from '../../svelte/src/componentes/RolagemFolha.svelte';

/** Faixa de borda que cresce, com setas e polegar, sobre a `.area`, que é quem rola a folha. */
export function criarRolagemFolha(paginas: HTMLElement) {
  const area = paginas.closest<HTMLElement>('.area');
  if (!area) throw new Error('rolagem-folha: #paginas precisa estar dentro de .area');
  // Fora da .area: o que mora dentro dela rola junto com a folha.
  const componente = mount(RolagemFolha, { target: document.body, props: { area, paginas } });
  return { destruir: () => unmount(componente) };
}
