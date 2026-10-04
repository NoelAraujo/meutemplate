import './svelte/src/estilos/modal.css';
import { mount } from 'svelte';
import App from './svelte/src/App.svelte';

const meta = import.meta as ImportMeta & {
  hot?: { send(evento: string, dados: unknown): void; dispose(cb: () => void): void };
};
if (meta.hot) {
  const registrar = (({ detail }: CustomEvent<{ area?: string }>) => {
    if (detail?.area === 'insercao') meta.hot!.send('artbook:insercao', detail);
  }) as EventListener;
  window.addEventListener('artbook:diagnostico', registrar);
  meta.hot.dispose(() => window.removeEventListener('artbook:diagnostico', registrar));
}

const app = mount(App, {
  target: document.getElementById('app')!
});

export default app;
