// Galeria de modelos da Folha de atividade: cartões com a miniatura das áreas
// e uma frase curta. Serve para inserir a folha já no modelo certo e para
// "Trocar modelo" (o conteúdo fica; só muda `dados.modelo`).
import { MODELOS_FOLHA, modeloDaFolha } from '../blocks/folha-atividade.mts';
import { svgDoModeloDaFolha } from './inspetor-folha.mts';

const esc = (t: string): string => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] as string));

export interface OpcoesGaleria {
  /** Modelo marcado de partida (ao trocar). */
  atual?: string | null;
  /** Título da janela. */
  titulo?: string;
}

/** Abre a galeria e resolve com o id do modelo escolhido, ou null se fechar. */
export function escolherModeloDaFolha({ atual = null, titulo = 'Escolha o modelo da folha' }: OpcoesGaleria = {}): Promise<string | null> {
  return new Promise((resolver) => {
    const anterior = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const fundo = document.createElement('div');
    fundo.className = 'galeria-folha-fundo';
    const marcado = atual ? modeloDaFolha(atual).id : MODELOS_FOLHA[0].id;
    fundo.innerHTML = `<div class="galeria-folha" role="dialog" aria-modal="true" aria-label="${esc(titulo)}">
      <header><h2>${esc(titulo)}</h2><button type="button" class="galeria-folha-fechar" aria-label="Fechar">×</button></header>
      <div class="galeria-folha-cartoes" role="radiogroup" aria-label="Modelos">
        ${MODELOS_FOLHA.map((m) => `<button type="button" role="radio" class="galeria-folha-cartao"
          data-modelo="${esc(m.id)}" aria-checked="${m.id === marcado}" tabindex="${m.id === marcado ? 0 : -1}">
          ${svgDoModeloDaFolha(m)}<strong>${esc(m.rotulo)}</strong><span>${esc(m.descricao || '')}</span></button>`).join('')}
      </div>
      <p class="galeria-folha-dica">Setas escolhem, Enter confirma, Esc fecha.${atual ? ' O conteúdo da folha é mantido.' : ''}</p>
    </div>`;
    const cartoes = [...fundo.querySelectorAll<HTMLButtonElement>('.galeria-folha-cartao')];
    let indice = Math.max(0, cartoes.findIndex((c) => c.dataset.modelo === marcado));

    const encerrar = (id: string | null) => {
      fundo.remove();
      document.removeEventListener('keydown', teclas, true);
      anterior?.focus?.();
      resolver(id);
    };
    const foco = (i: number) => {
      indice = (i + cartoes.length) % cartoes.length;
      cartoes.forEach((c, k) => { c.setAttribute('aria-checked', String(k === indice)); c.tabIndex = k === indice ? 0 : -1; });
      cartoes[indice].focus();
    };
    function teclas(e: KeyboardEvent): void {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); encerrar(null); }
      else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); foco(indice + 1); }
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); foco(indice - 1); }
      else if (e.key === 'Enter' && cartoes.includes(document.activeElement as HTMLButtonElement)) {
        e.preventDefault(); encerrar(cartoes[indice].dataset.modelo ?? null);
      }
    }
    fundo.addEventListener('click', (e) => {
      const alvo = e.target as Element;
      if (alvo === fundo || alvo.closest('.galeria-folha-fechar')) return encerrar(null);
      const cartao = alvo.closest<HTMLButtonElement>('.galeria-folha-cartao');
      if (cartao) encerrar(cartao.dataset.modelo ?? null);
    });
    document.addEventListener('keydown', teclas, true);
    document.body.append(fundo);
    cartoes[indice].focus();
  });
}
