import * as st from '../state.ts';
import { modeloLinhaDoTempo } from '../blocks/linha-do-tempo.mts';
import { htmlDasFerramentas } from '../blocks/registry/blocos/linha-do-tempo.ts';

/**
 * O CARD FLUTUANTE da linha do tempo.
 *
 * A barra (escala, orientação, datas, novo evento) e a lista de eventos moravam
 * DENTRO da figura: na impressão elas sumiam, mas durante a edição ocupavam o
 * espaço do texto. Aqui elas vivem num card `position: absolute` dentro de
 * `.area` — ancorado na figura, rolando junto com a folha, e fora do fluxo.
 *
 * Regras de ancoragem (as mesmas do `#mat-painel` e do `.editor-etiqueta`):
 *   - coordenadas de CONTEÚDO de `.area` (rect + scroll), nunca da viewport;
 *   - sem clamp na janela: o card pode sair da tela e volta ao rolar;
 *   - lado preferido: à DIREITA da figura; sem espaço, à esquerda.
 */
export function criarPainelLinhaDoTempo({ paginas, area }: { paginas: HTMLElement; area: HTMLElement }) {
  const painel = document.createElement('div');
  painel.id = 'lt-painel';
  painel.className = 'lt-painel';
  painel.hidden = true;
  painel.setAttribute('role', 'dialog');
  painel.setAttribute('aria-label', 'Editar linha do tempo');
  area.append(painel);

  let assinatura = '';
  let blocoAtual: string | null = null;

  const blocoSelecionado = () => {
    const id = st.selecao;
    if (!id) return null;
    const bloco = st.blocoPorId(id);
    return bloco?.tipo === 'linha-do-tempo' ? bloco : null;
  };

  /** Coloca o card ao lado da figura, em coordenadas de conteúdo de `.area`. */
  function posicionar() {
    if (painel.hidden || !blocoAtual) return;
    const figura = paginas.querySelector<HTMLElement>(`.linha-do-tempo[data-id="${blocoAtual}"]`);
    if (!figura) return;
    const caixaArea = area.getBoundingClientRect();
    const alvo = figura.getBoundingClientRect();
    const esquerdaConteudo = alvo.left - caixaArea.left + area.scrollLeft;
    const topoConteudo = alvo.top - caixaArea.top + area.scrollTop;
    const larguraCard = painel.offsetWidth || 260;
    const espacoDireita = area.clientWidth - (esquerdaConteudo - area.scrollLeft) - alvo.width;
    // À direita quando cabe; senão à esquerda; senão sobre a figura, no topo.
    const esquerda = espacoDireita > larguraCard + 16
      ? esquerdaConteudo + alvo.width + 12
      : esquerdaConteudo - larguraCard - 12 >= 0
        ? esquerdaConteudo - larguraCard - 12
        : Math.max(0, esquerdaConteudo);
    painel.style.left = `${Math.round(esquerda)}px`;
    painel.style.top = `${Math.round(Math.max(0, topoConteudo - 4))}px`;
    painel.style.maxHeight = `${Math.max(160, area.clientHeight - 24)}px`;
  }

  /** Redesenha o card só quando o BLOCO ou os DADOS mudam. */
  function atualizar() {
    const bloco = blocoSelecionado();
    if (!bloco) {
      painel.hidden = true;
      assinatura = '';
      blocoAtual = null;
      return;
    }
    const modelo = modeloLinhaDoTempo(bloco.dados ?? {});
    const nova = `${bloco.id}\u0000${JSON.stringify(bloco.dados ?? {})}`;
    if (nova !== assinatura) {
      painel.innerHTML = htmlDasFerramentas(bloco, modelo);
      assinatura = nova;
      blocoAtual = bloco.id;
    }
    painel.hidden = false;
    posicionar();
  }

  // Depois de cada clique/tecla o editor já redesenhou (o `renderizar` é
  // síncrono no handler). O `setTimeout(0)` — e não `queueMicrotask` — é de
  // propósito: microtarefas rodam ENTRE os listeners do mesmo evento, então o
  // card leria o estado ANTES do handler do editor.
  const agendar = () => { setTimeout(atualizar, 0); };
  document.addEventListener('click', (evento) => {
    const alvo = evento.target as Element | null;
    // Clique num BOTÃO do card muda os dados: o card precisa se redesenhar.
    if (alvo?.closest('#lt-painel [data-lt-act]')) { agendar(); return; }
    // Clique no rótulo (ou em qualquer área de texto) do card: nada de
    // reconstruir, senão o cursor de quem está digitando se perde.
    if (painel.contains(evento.target as Node)) { posicionar(); return; }
    agendar();
  }, true);
  document.addEventListener('keyup', (evento) => {
    if (painel.contains(evento.target as Node)) return;
    agendar();
  });
  painel.addEventListener('change', agendar);
  area.addEventListener('scroll', posicionar, { passive: true });
  window.addEventListener('resize', posicionar);

  atualizar();
  return {
    atualizar,
    posicionar,
    elemento: painel,
    destruir() {
      painel.remove();
    },
  };
}
