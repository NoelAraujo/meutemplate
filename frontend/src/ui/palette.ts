// A paleta é uma apresentação do mesmo serviço usado pelo ribbon. Ela não tem mais botão;
// continua aqui porque este módulo é quem configura os comandos de inserção.
// Nenhum consumidor depende dos botões ou da existência deste contêiner.
import { configurarComandosInsercao, type OpcoesComandosInsercao } from './comandos-insercao.ts';
import { conteudoDoItemInserir, palavrasDaInsercao } from './foco-inserir.ts';
export interface OpcoesDaPaleta extends OpcoesComandosInsercao { elPaleta: HTMLElement; }
export function criarPaleta({ elPaleta, ...opcoes }: OpcoesDaPaleta): { desenhar(): void } {
  const comandos = configurarComandosInsercao(opcoes);
  let busca = '';
  return {
    desenhar() {
      elPaleta.replaceChildren(); elPaleta.classList.add('foco-inserir');
      const buscador = document.createElement('label'); buscador.className = 'insert-search';
      const input = document.createElement('input'); input.type = 'search'; input.id = 'insert-filter'; input.placeholder = 'Buscar tipo de bloco'; input.setAttribute('aria-label', 'Buscar tipo de bloco'); input.value = busca; buscador.append(input);
      const lista = document.createElement('div'); lista.className = 'insert-cats';
      const vazio = document.createElement('p'); vazio.className = 'insert-empty'; vazio.textContent = 'Nenhum bloco encontrado.'; vazio.setAttribute('role', 'status'); vazio.hidden = true;
      elPaleta.append(buscador, lista, vazio);
      let grupoAtual = '';
      for (const item of comandos.listar()) {
        if (grupoAtual !== item.grupo) { const h = document.createElement('p'); h.className = 'insert-cat'; h.textContent = item.grupo; lista.append(h); grupoAtual = item.grupo; }
        const b = document.createElement('button'); b.type = 'button'; b.className = 'insert-item'; b.dataset.tipo = item.id; b.title = item.descricao; b.innerHTML = conteudoDoItemInserir(item.id, item.rotulo, item.descricao, item.submenu);
        if (item.submenu) { b.setAttribute('aria-haspopup', 'dialog'); b.setAttribute('aria-expanded', 'false'); }
        b.disabled = !comandos.permitido();
        b.addEventListener('click', () => { void comandos.executar(item.id, b); }); lista.append(b);
      }
      function filtrar(): void {
        const normalizar = (texto: string) => texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR');
        for (const b of lista.querySelectorAll<HTMLButtonElement>('button')) b.hidden = !!busca && !normalizar(b.textContent + ' ' + b.title + ' ' + (palavrasDaInsercao[b.dataset.tipo ?? ''] ?? '')).includes(normalizar(busca));
        for (const h of lista.querySelectorAll<HTMLElement>('.insert-cat')) { let n = h.nextElementSibling, visivel = false; while (n && !n.classList.contains('insert-cat')) { if (!n.hasAttribute('hidden')) visivel = true; n = n.nextElementSibling; } h.hidden = !visivel; }
        vazio.hidden = !!lista.querySelector('button:not([hidden])');
      }
      input.addEventListener('input', () => { busca = input.value; filtrar(); }); filtrar();
      comandos.atualizar();
    },
  };
}
