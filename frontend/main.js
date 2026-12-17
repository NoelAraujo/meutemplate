import './svelte/src/estilos/modal.css';
import { mount } from 'svelte';
import { prepararAparenciaInicial } from './src/ui/aparencia-inicial.ts';
import App from './svelte/src/App.svelte';

if (import.meta.hot) {
  const registrar = ({ detail }) => {
    if (detail?.area === 'insercao') import.meta.hot.send('artbook:insercao', detail);
  };
  window.addEventListener('artbook:diagnostico', registrar);
  import.meta.hot.dispose(() => window.removeEventListener('artbook:diagnostico', registrar));
}

prepararAparenciaInicial();

document.getElementById('app').replaceChildren(); // sai a casca de index.html
const app = mount(App, {
  target: document.getElementById('app')
});

export default app;
