// Painel de auditoria da bibliografia: referências não citadas, chaves quebradas
// (com "quis dizer X?" aplicável em 1 clique) e campos faltando. A análise é pura
// (`citacoes/auditoria.mts`); aqui só há DOM. Irmão de `revisao-citacoes.mts`.

import * as st from '../state.ts';
import { auditarBibliografia, aplicarChaveSugerida, type Achado, type TipoAchado } from '../citacoes/auditoria.mts';
import { atualizarInterfaceDoEditor } from './aplicar-resposta-ia.mts';
import { escaparSeletor } from './seletores.mts';
import { trazerFolhaDe } from './folha-unica.mts';

const paginas = document.getElementById('paginas');
const gatilho = document.getElementById('auditar-bibliografia');
if (paginas && gatilho) {
  const estilo = document.createElement('style');
  estilo.textContent = `
    @layer componentes {
    #painel-auditoria-bibliografia { position: fixed; z-index: 1200; top: 110px; right: 76px; bottom: 18px; width: min(380px, calc(100vw - 32px)); display: flex; flex-direction: column; gap: 12px; padding: 18px; overflow: auto; color: var(--texto, #202124); background: var(--fundo-painel, #fff); border: 1px solid #c9cdd2; border-radius: 12px; box-shadow: 0 12px 38px #0003; font: 14px/1.45 system-ui, sans-serif; }
    #painel-auditoria-bibliografia[hidden] { display: none; }
    #painel-auditoria-bibliografia header { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
    #painel-auditoria-bibliografia h2 { margin: 0; font-size: 18px; }
    #painel-auditoria-bibliografia h3 { margin: 4px 0 0; font-size: 13px; color: #555; }
    #painel-auditoria-bibliografia button { font: inherit; }
    #painel-auditoria-bibliografia [data-auditoria-lista] { display: grid; gap: 8px; }
    #painel-auditoria-bibliografia .auditoria-item { display: grid; gap: 6px; padding: 10px 12px; border: 1px solid #b7791f; border-radius: 8px; background: #fffaf0; color: #5f370e; }
    #painel-auditoria-bibliografia .auditoria-item.erro { border-color: #c83232; background: #fff7f7; color: #641c1c; }
    #painel-auditoria-bibliografia .auditoria-ir { padding: 0; text-align: left; border: 0; background: none; color: inherit; cursor: pointer; }
    #painel-auditoria-bibliografia .auditoria-aplicar { justify-self: start; padding: 4px 10px; border: 1px solid currentColor; border-radius: 6px; background: #fff; color: inherit; cursor: pointer; }
    #painel-auditoria-bibliografia .auditoria-vazio { margin: 0; color: #555; }
    @media (max-width: 640px) { #painel-auditoria-bibliografia { top: auto; left: 12px; right: 12px; bottom: 12px; width: auto; max-height: 62vh; } }
    }
  `;
  document.head.append(estilo);

  const painel = document.createElement('aside');
  painel.id = 'painel-auditoria-bibliografia';
  painel.hidden = true;
  painel.setAttribute('aria-label', 'Auditoria da bibliografia');
  painel.innerHTML = `<header><h2>Auditoria da bibliografia</h2><button type="button" data-auditoria-fechar aria-label="Fechar painel">Fechar</button></header>
    <p data-auditoria-resumo aria-live="polite"></p><div data-auditoria-lista></div>`;
  document.body.append(painel);
  const lista = painel.querySelector<HTMLElement>('[data-auditoria-lista]')!;
  const resumo = painel.querySelector<HTMLElement>('[data-auditoria-resumo]')!;
  let aberto = false;
  let agendado = false;

  const GRUPOS: [TipoAchado[], string][] = [
    [['citacao-quebrada', 'referencia-cruzada-quebrada'], 'Chaves quebradas'],
    [['referencia-nao-citada'], 'Referências não citadas'],
    [['campo-faltando'], 'Campos faltando'],
  ];

  function saltar(a: Achado): void {
    st.selecionar(a.blocoId);
    const alvo = paginas!.querySelector<HTMLElement>(`[data-id="${escaparSeletor(a.blocoId)}"]`);
    trazerFolhaDe(alvo);
    alvo?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  function aplicarSugestao(a: Achado): void {
    const nova = a.sugestao;
    if (!nova) return;
    const texto = aplicarChaveSugerida(st.doc, a, nova);
    if (texto === null) return;
    st.checkpoint();
    st.aplicarBlocos(st.doc.blocks.map((b) => (b.id === a.blocoId ? { ...b, dados: { ...b.dados, [a.campo]: texto } } : b)),
      { semHistorico: true });
    st.agendarSalvar();
    atualizarInterfaceDoEditor();
    renderizar();
  }

  function renderizar(): void {
    agendado = false;
    if (!aberto) return;
    const achados = auditarBibliografia(st.doc as never);
    resumo.textContent = achados.length ? `${achados.length} ponto(s) para conferir.` : 'Nenhum problema encontrado na bibliografia.';
    lista.replaceChildren();
    for (const [tipos, titulo] of GRUPOS) {
      const grupo = achados.filter((a) => tipos.includes(a.tipo));
      if (!grupo.length) continue;
      const h = document.createElement('h3');
      h.textContent = `${titulo} (${grupo.length})`;
      lista.append(h);
      for (const a of grupo) {
        const item = document.createElement('div');
        item.className = `auditoria-item ${a.gravidade}`;
        const ir = document.createElement('button');
        ir.type = 'button';
        ir.className = 'auditoria-ir';
        ir.textContent = a.mensagem;
        ir.addEventListener('click', () => saltar(a));
        item.append(ir);
        if (a.sugestao && aplicarChaveSugerida(st.doc, a, a.sugestao) !== null) {
          const ok = document.createElement('button');
          ok.type = 'button';
          ok.className = 'auditoria-aplicar';
          ok.textContent = `Trocar por "${a.sugestao}"`;
          ok.addEventListener('click', () => aplicarSugestao(a));
          item.append(ok);
        }
        lista.append(item);
      }
    }
    if (!achados.length) {
      const vazio = document.createElement('p');
      vazio.className = 'auditoria-vazio';
      vazio.textContent = 'Todas as referências são citadas, as chaves existem e os campos essenciais estão preenchidos.';
      lista.append(vazio);
    }
  }

  function agendar(): void {
    if (!aberto || agendado) return;
    agendado = true;
    requestAnimationFrame(renderizar);
  }

  gatilho.addEventListener('click', () => {
    aberto = !aberto;
    painel.hidden = !aberto;
    gatilho.setAttribute('aria-pressed', String(aberto));
    if (aberto) { document.dispatchEvent(new CustomEvent('painel-flutuante:abrir', { detail: { id: 'auditoria' } })); renderizar(); }
  });
  document.addEventListener('painel-flutuante:abrir', (e) => {
    if ((e as CustomEvent).detail?.id === 'auditoria' || !aberto) return;
    aberto = false; painel.hidden = true; gatilho.setAttribute('aria-pressed', 'false');
  });
  painel.querySelector('[data-auditoria-fechar]')!.addEventListener('click', () => {
    aberto = false;
    painel.hidden = true;
    gatilho.setAttribute('aria-pressed', 'false');
    gatilho.focus();
  });
  paginas.addEventListener('input', agendar);
  new MutationObserver(agendar).observe(paginas, { subtree: true, childList: true, characterData: true });
}
