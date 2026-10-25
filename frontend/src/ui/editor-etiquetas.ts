import { mount, unmount } from 'svelte';
import EditorEtiquetas from '../../svelte/src/componentes/EditorEtiquetas.svelte';
import * as st from '../state.ts';

/** Adaptador entre o estado legado do documento e a interface em Svelte. */
export function criarEditorEtiquetas({ paginas, aoAgendar }: { paginas: HTMLElement; aoAgendar(): void }) {
  // Dentro de .area (e não no body): o card usa position:absolute e rola com a
  // folha, ancorado na etiqueta — igual ao #mat-painel.
  const alvo = paginas.closest<HTMLElement>('.area') ?? document.body;
  const componente = mount(EditorEtiquetas, {
    target: alvo,
    props: {
      paginas,
      aoAgendar,
      ler(id: string, campo: string) {
        const bloco = st.blocoPorId(id);
        return bloco ? String(st.lerDados(bloco, campo) ?? '') : undefined;
      },
      gravar(id: string, campo: string, valor: string, primeiraEdicao: boolean) {
        if (primeiraEdicao) st.checkpoint();
        st.updateDados(id, campo, valor);
      },
    },
  });
  return { destruir: () => unmount(componente) };
}
