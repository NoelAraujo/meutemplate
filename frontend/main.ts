import './svelte/src/estilos/modal.css';
import { mount } from 'svelte';
import { prepararAparenciaInicial } from './src/ui/aparencia-inicial.ts';
import App from './svelte/src/App.svelte';

if (import.meta.hot) {
  const registrar = ({ detail }: CustomEventInit<{ area?: string }>): void => {
    if (detail?.area === 'insercao') import.meta.hot?.send('artbook:insercao', detail);
  };
  window.addEventListener('artbook:diagnostico', registrar as EventListener);
  import.meta.hot.dispose(() => window.removeEventListener('artbook:diagnostico', registrar as EventListener));
}

prepararAparenciaInicial();

const alvo = document.getElementById('app');
if (!alvo) throw new Error('index.html sem o elemento #app');
alvo.replaceChildren(); // sai a casca de index.html
const app = mount(App, { target: alvo });

export default app;
