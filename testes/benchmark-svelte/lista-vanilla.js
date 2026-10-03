// filepath: web/testes/benchmark-svelte/lista-vanilla.js
/**
 * Implementação Vanilla JS (DOM Nativo puro, como o Artbook faz hoje)
 */

export class ListaVanilla {
  constructor(container) {
    this.container = container;
    this.blocos = [];
    this.termoBusca = '';
    this.container.innerHTML = `
      <div class="lista-container">
        <div class="stats-bar">
          <span class="stat-total">Total renderizado: 0</span>
          <span class="stat-ativos">Ativos: 0</span>
        </div>
        <div class="itens-scroll"></div>
      </div>
    `;
    this.scrollEl = this.container.querySelector('.itens-scroll');
    this.statTotalEl = this.container.querySelector('.stat-total');
    this.statAtivosEl = this.container.querySelector('.stat-ativos');

    // Event delegation para não pendurar 2000 handlers individuais
    this.scrollEl.addEventListener('click', (e) => {
      const btn = e.target.closest('button');
      if (!btn) return;
      const card = btn.closest('.bloco-item');
      if (!card) return;
      const id = Number(card.dataset.id);

      if (btn.classList.contains('editar')) {
        this.editarBloco(id);
      } else {
        this.alternarBloco(id);
      }
    });
  }

  setDados(blocos) {
    this.blocos = blocos;
    this.renderizar();
  }

  setBusca(termo) {
    this.termoBusca = termo;
    this.renderizar();
  }

  alternarBloco(id) {
    const b = this.blocos.find(item => item.id === id);
    if (!b) return;
    b.ativo = !b.ativo;

    // Atualização cirúrgica no DOM
    const card = this.scrollEl.querySelector(`[data-id="${id}"]`);
    if (card) {
      card.classList.toggle('ativo', b.ativo);
      const btn = card.querySelector('.btn-acao:not(.editar)');
      if (btn) btn.textContent = b.ativo ? 'Desativar' : 'Ativar';
    }
    this.atualizarStats();
  }

  editarBloco(id) {
    const b = this.blocos.find(item => item.id === id);
    if (!b) return;
    b.texto += ' [modificado]';
    b.revisao += 1;

    // Atualização cirúrgica no DOM
    const card = this.scrollEl.querySelector(`[data-id="${id}"]`);
    if (card) {
      const p = card.querySelector('.bloco-texto');
      if (p) p.textContent = b.texto;
      const badges = card.querySelectorAll('.badge');
      if (badges[1]) badges[1].textContent = `Revisão: ${b.revisao}`;
    }
  }

  atualizarStats(filtradosCount = null) {
    const total = filtradosCount !== null ? filtradosCount : this.scrollEl.children.length;
    const ativos = this.blocos.filter(b => b.ativo).length;
    this.statTotalEl.textContent = `Total renderizado: ${total}`;
    this.statAtivosEl.textContent = `Ativos: ${ativos}`;
  }

  renderizar() {
    const termo = this.termoBusca.toLowerCase().trim();
    const filtrados = termo === ''
      ? this.blocos
      : this.blocos.filter(b => b.texto.toLowerCase().includes(termo) || b.tipo.includes(termo));

    // Usando DocumentFragment para montagem ultra-rápida em lote
    const frag = document.createDocumentFragment();

    for (let i = 0; i < filtrados.length; i++) {
      const b = filtrados[i];
      const el = document.createElement('div');
      el.className = `bloco-item${b.ativo ? ' ativo' : ''}`;
      el.dataset.id = b.id;
      el.innerHTML = `
        <div class="bloco-cabecalho">
          <span class="bloco-tipo">${b.tipo}</span>
          <span class="bloco-num">#${b.id}</span>
        </div>
        <div class="bloco-corpo">
          <p class="bloco-texto">${b.texto}</p>
          <div class="bloco-meta">
            <span class="badge">Ordem: ${b.ordem}</span>
            <span class="badge">Revisão: ${b.revisao}</span>
          </div>
        </div>
        <div class="bloco-acoes">
          <button type="button" class="btn-acao">${b.ativo ? 'Desativar' : 'Ativar'}</button>
          <button type="button" class="btn-acao editar">Editar</button>
        </div>
      `;
      frag.appendChild(el);
    }

    this.scrollEl.replaceChildren(frag);
    this.atualizarStats(filtrados.length);
  }

  destruir() {
    this.container.innerHTML = '';
    this.blocos = [];
  }
}
