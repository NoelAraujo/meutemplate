import * as st from '../state.ts';
import { estado } from './estado.ts';
import { noModoColaborativo } from '../cola/modo.ts';
import { agendarAutoSalvar } from '../ui/persistencia.mts';
import {
  adicionarEvento, alternarMarco, moverEvento, removerEvento, renomearEvento,
  lerEventos, serializarEventos,
} from '../blocks/linha-do-tempo.mts';
import { escaparSeletor } from '../ui/seletores.mts';

/**
 * Edição da linha do tempo NA FOLHA: a barra (escala, orientação, datas, novo
 * evento) e os botões de cada evento (marco, subir, descer, remover).
 *
 * Toda mudança passa pelo estado, para o Ctrl+Z e o autosave valerem como nos
 * outros blocos.
 */
export function criarEdicaoLinhaDoTempo(paginas: HTMLElement, renderizar: () => unknown): void {
  const podeEditar = () => !noModoColaborativo() || !!estado.salaColaborativa?.editavel;
  const blocoDe = (el: HTMLElement) => st.blocoPorId(el.closest<HTMLElement>('[data-id]')?.dataset.id);
  const salvar = (id: string, campo: string, valor: unknown, outros: Record<string, unknown> = {}) => {
    st.checkpoint();
    st.updateDados(id, campo, valor);
    for (const [chave, conteudo] of Object.entries(outros)) st.updateDados(id, chave, conteudo);
    st.selecionar(id);
    st.salvar();
    agendarAutoSalvar();
    renderizar();
  };

  document.addEventListener('change', (evento) => {
    const campo = evento.target;
    if (!(campo instanceof HTMLTextAreaElement) || !campo.matches('#lt-painel [data-lt-data]') || !podeEditar()) return;
    const bloco = blocoDe(campo);
    if (bloco?.tipo !== 'linha-do-tempo') return;
    const indice = Number(campo.dataset.ltData);
    const eventos = lerEventos(bloco.dados.eventos);
    if (!Number.isInteger(indice) || !eventos[indice]) return;
    const data = campo.value.replace(/\s*\n\s*/gu, ' ').trim();
    if (eventos[indice].data === data) return;
    eventos[indice].data = data;
    salvar(bloco.id, 'eventos', serializarEventos(eventos));
  });

  // O rótulo mora no card, fora de `#paginas`, onde os listeners de texto do `editar.ts`
  // não chegam. Enter grava e Esc desiste, como nos outros campos de uma linha.
  const rotuloDoCard = (alvo: EventTarget | null) => (alvo instanceof HTMLElement
    && alvo.matches('#lt-painel [data-evento-rotulo]') ? alvo : null);
  const rotuloSalvo = (campo: HTMLElement) => lerEventos(blocoDe(campo)?.dados?.eventos)[Number(campo.dataset.eventoRotulo)]?.rotulo;

  document.addEventListener('keydown', (evento) => {
    const campo = rotuloDoCard(evento.target);
    if (!campo || (evento.key !== 'Enter' && evento.key !== 'Escape')) return;
    evento.preventDefault();
    if (evento.key === 'Escape') campo.textContent = rotuloSalvo(campo) ?? '';
    campo.blur();
  });
  document.addEventListener('focusout', (evento) => {
    const campo = rotuloDoCard(evento.target);
    const bloco = campo && blocoDe(campo);
    if (!campo || bloco?.tipo !== 'linha-do-tempo') return;
    const eventos = podeEditar() ? renomearEvento(bloco.dados ?? {}, Number(campo.dataset.eventoRotulo), campo.textContent ?? '') : null;
    // Sem texto (ou sem permissão) não há o que gravar: o campo volta a mostrar o nome salvo.
    if (eventos === null) { campo.textContent = rotuloSalvo(campo) ?? ''; return; }
    if (eventos !== serializarEventos(lerEventos(bloco.dados?.eventos))) salvar(bloco.id, 'eventos', eventos);
  });

  // Delegação no DOCUMENTO: os botões vivem no card flutuante (`#lt-painel`),
  // fora de `#paginas` — e continuam funcionando se o card for remontado.
  document.addEventListener('click', (evento) => {
    const alvo = (evento.target as Element).closest<HTMLButtonElement>('[data-lt-act]');
    if (!alvo || alvo.disabled || !podeEditar()) return;
    const bloco = blocoDe(alvo);
    if (bloco?.tipo !== 'linha-do-tempo') return;
    const acao = alvo.dataset.ltAct!;
    const indice = Number(alvo.dataset.ltIndice ?? -1);
    const dados = bloco.dados ?? {};

    if (acao === 'escala') {
      salvar(bloco.id, 'escala', dados.escala === 'proporcional' ? 'sequencia' : 'proporcional');
      return;
    }
    if (acao === 'orientacao') {
      salvar(bloco.id, 'orientacao', dados.orientacao === 'vertical' ? 'horizontal' : 'vertical');
      return;
    }
    if (acao === 'datas') {
      salvar(bloco.id, 'mostrarDatas', dados.mostrarDatas === false);
      return;
    }
    if (acao === 'adicionar') {
      const eventos = adicionarEvento(dados);
      if (!eventos) return;
      salvar(bloco.id, 'eventos', eventos);
      // O evento novo nasce com o rótulo "Novo evento": o cursor vai para ele,
      // selecionado, para o autor digitar por cima (como no cronograma).
      const campo = document.querySelector<HTMLElement>(
        `[data-id="${escaparSeletor(bloco.id)}"][data-evento-rotulo="${escaparSeletor((eventos.match(/\n/gu) || []).length)}"]`);
      campo?.focus({ preventScroll: true });
      if (campo) {
        campo.scrollIntoView({ block: 'nearest' });
        const faixa = document.createRange();
        faixa.selectNodeContents(campo);
        const selecao = window.getSelection();
        selecao?.removeAllRanges();
        selecao?.addRange(faixa);
      }
      return;
    }

    if (!Number.isInteger(indice) || indice < 0) return;
    const novo = acao === 'marco' ? alternarMarco(dados, indice)
      : acao === 'subir' || acao === 'descer' ? moverEvento(dados, indice, acao)
        : acao === 'remover' ? removerEvento(dados, indice)
          : null;
    if (novo === null) return;
    salvar(bloco.id, 'eventos', novo);
    const foco = document.querySelector<HTMLElement>(
      `[data-id="${escaparSeletor(bloco.id)}"][data-lt-indice="${escaparSeletor(Math.min(indice, novo.split('\n').length - 1))}"] [data-lt-act]`);
    foco?.focus({ preventScroll: true });
  });
}
