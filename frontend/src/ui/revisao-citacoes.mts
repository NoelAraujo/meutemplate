import { trazerFolhaDe } from './folha-unica.mts';
// Revisão contínua de referências a figuras, equações e tabelas.
// Lê os alvos resolvidos pelo paginador e os spans data-ref já renderizados.

type TipoObjeto = 'figura' | 'equacao' | 'tabela';
type Objeto = { id: string; tipo: TipoObjeto; nome: string; etiqueta: string; elemento: HTMLElement; citado: boolean };

const paginas = document.getElementById('paginas');
const gatilho = document.getElementById('revisar-citacoes');
if (paginas && gatilho) {
  const estilo = document.createElement('style');
  estilo.textContent = `
    @layer componentes {
    /* O estado de revisão ganha de hover/seleção por especificidade, mas deixa
       foco do bloco e arrasto para os estados importantes do editor. */
    #paginas .revisao-citacao-ok:not(.bloco:focus-within):not([data-arrasto="1"]) { outline: 3px solid #16834a; }
    #paginas .revisao-citacao-pendente:not(.bloco:focus-within):not([data-arrasto="1"]) { outline: 3px solid #c83232; }
    #paginas .revisao-citacao-ok, #paginas .revisao-citacao-pendente { outline-offset: 3px; }
    #painel-revisao-citacoes { position: fixed; z-index: 1200; top: 110px; right: 76px; bottom: 18px; width: min(360px, calc(100vw - 32px)); display: flex; flex-direction: column; gap: 12px; padding: 18px; overflow: auto; color: var(--texto, #202124); background: var(--fundo-painel, #fff); border: 1px solid #c9cdd2; border-radius: 12px; box-shadow: 0 12px 38px #0003; font: 14px/1.45 system-ui, sans-serif; }
    #painel-revisao-citacoes[hidden] { display: none; }
    #painel-revisao-citacoes header { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
    #painel-revisao-citacoes h2 { margin: 0; font-size: 18px; }
    #painel-revisao-citacoes button, #painel-revisao-citacoes select { font: inherit; }
    #painel-revisao-citacoes .revisao-legenda { display: flex; gap: 14px; color: #555; }
    #painel-revisao-citacoes .revisao-legenda span::before { content: ''; display: inline-block; width: 10px; height: 10px; margin-right: 5px; border-radius: 50%; background: #16834a; }
    #painel-revisao-citacoes .revisao-legenda span:last-child::before { background: #c83232; }
    #painel-revisao-citacoes [data-revisao-lista] { display: grid; gap: 8px; }
    #painel-revisao-citacoes .revisao-item { display: block; width: 100%; padding: 10px 12px; text-align: left; border: 1px solid #c83232; border-radius: 8px; background: #fff7f7; color: #641c1c; cursor: pointer; }
    #painel-revisao-citacoes .revisao-item.ok { border-color: #16834a; background: #f0faf4; color: #14532d; }
    #painel-revisao-citacoes .revisao-vazio { margin: 0; color: #555; }
    @media (max-width: 640px) { #painel-revisao-citacoes { top: auto; left: 12px; right: 12px; bottom: 12px; width: auto; max-height: 62vh; } }
    }
  `;
  document.head.append(estilo);

  const painel = document.createElement('aside');
  painel.id = 'painel-revisao-citacoes';
  painel.hidden = true;
  painel.setAttribute('aria-label', 'Revisão de citações de objetos');
  painel.innerHTML = `<header><h2>Revisão de citações</h2><button type="button" data-revisao-fechar aria-label="Fechar painel">Fechar</button></header>
    <label>Revisar <select data-revisao-filtro><option value="todos">Figuras, equações e tabelas</option><option value="figura">Só figuras</option><option value="equacao">Só equações</option><option value="tabela">Só tabelas</option></select></label>
    <div class="revisao-legenda" aria-hidden="true"><span>Citados antes</span><span>Falta citar antes</span></div>
    <p data-revisao-resumo aria-live="polite"></p><div data-revisao-lista></div>`;
  document.body.append(painel);
  const filtro = painel.querySelector<HTMLSelectElement>('[data-revisao-filtro]')!;
  const lista = painel.querySelector<HTMLElement>('[data-revisao-lista]')!;
  const resumo = painel.querySelector<HTMLElement>('[data-revisao-resumo]')!;
  let aberto = false;
  let agendado = false;

  function mapearObjetos(): Objeto[] {
    const rotulos = (window as any).__artbook?.rotulos as Map<string, { id?: string; tipo?: string }> | undefined;
    const labelPorId = new Map<string, string>();
    rotulos?.forEach((alvo, etiqueta) => { if (alvo?.id) labelPorId.set(String(alvo.id), etiqueta); });
    const refs = [...paginas!.querySelectorAll<HTMLElement>('[data-ref]')];
    const candidatos = [...paginas!.querySelectorAll<HTMLElement>('[data-label-editable][data-id][data-nome]')];
    const vistos = new Set<string>();
    const objetos: Objeto[] = [];
    for (const elemento of candidatos) {
      const id = elemento.dataset.id || '';
      if (!id || vistos.has(id)) continue;
      const nome = elemento.dataset.nome || '';
      const classe = elemento.className.toString();
      let tipo: TipoObjeto | null = null;
      if (/equacao/i.test(nome) || /equacao-figura|\bmat\b/i.test(classe)) tipo = 'equacao';
      else if (/tabela|cronograma/i.test(nome) || /\btabela\b/.test(classe)) tipo = 'tabela';
      else if (/figura|subfigura|objeto 3d|desenho/i.test(nome) || /\bfigura\b/.test(classe)) tipo = 'figura';
      if (!tipo) continue;
      vistos.add(id);
      const etiqueta = labelPorId.get(id) || '';
      const citado = !!etiqueta && refs.some((ref) => {
        if (ref.dataset.ref !== etiqueta || elemento.contains(ref)) return false;
        return !!(ref.compareDocumentPosition(elemento) & Node.DOCUMENT_POSITION_FOLLOWING);
      });
      objetos.push({ id, tipo, nome, etiqueta, elemento, citado });
    }
    return objetos;
  }

  function renderizar(): void {
    agendado = false;
    if (!aberto) return;
    const objetos = mapearObjetos();
    for (const elemento of paginas!.querySelectorAll<HTMLElement>('.revisao-citacao-ok, .revisao-citacao-pendente')) {
      elemento.classList.remove('revisao-citacao-ok', 'revisao-citacao-pendente');
    }
    for (const objeto of objetos) objeto.elemento.classList.add(objeto.citado ? 'revisao-citacao-ok' : 'revisao-citacao-pendente');
    const tipo = filtro.value;
    const exibidos = objetos.filter((objeto) => tipo === 'todos' || objeto.tipo === tipo);
    const pendentes = exibidos.filter((objeto) => !objeto.citado);
    const citados = exibidos.length - pendentes.length;
    resumo.textContent = `${citados} de ${exibidos.length} objetos citados antes de aparecer.`;
    lista.replaceChildren();
    if (!exibidos.length) {
      const vazio = document.createElement('p');
      vazio.className = 'revisao-vazio';
      vazio.textContent = 'Nenhum objeto deste tipo no documento.';
      lista.append(vazio);
      return;
    }
    for (const objeto of exibidos) {
      const botao = document.createElement('button');
      botao.type = 'button';
      botao.className = `revisao-item${objeto.citado ? ' ok' : ''}`;
      const nomes: Record<TipoObjeto, string> = { figura: 'Figura', equacao: 'Equação', tabela: 'Tabela' };
      botao.textContent = `${nomes[objeto.tipo]}${objeto.etiqueta ? ` · ${objeto.etiqueta}` : ''} — ${objeto.citado ? 'citada antes' : 'falta citar antes de aparecer'}`;
      botao.addEventListener('click', () => {
        trazerFolhaDe(objeto.elemento);
        objeto.elemento.scrollIntoView({ behavior: 'smooth', block: 'center' });
      });
      lista.append(botao);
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
    if (aberto) { document.dispatchEvent(new CustomEvent('painel-flutuante:abrir', { detail: { id: 'citacoes' } })); renderizar(); }
  });
  document.addEventListener('painel-flutuante:abrir', (e) => {
    if ((e as CustomEvent).detail?.id === 'citacoes' || !aberto) return;
    aberto = false; painel.hidden = true; gatilho.setAttribute('aria-pressed', 'false');
    for (const elemento of paginas.querySelectorAll('.revisao-citacao-ok, .revisao-citacao-pendente')) elemento.classList.remove('revisao-citacao-ok', 'revisao-citacao-pendente');
  });
  painel.querySelector('[data-revisao-fechar]')!.addEventListener('click', () => {
    aberto = false;
    painel.hidden = true;
    for (const elemento of paginas!.querySelectorAll('.revisao-citacao-ok, .revisao-citacao-pendente')) {
      elemento.classList.remove('revisao-citacao-ok', 'revisao-citacao-pendente');
    }
    gatilho.focus();
  });
  filtro.addEventListener('change', renderizar);
  paginas.addEventListener('input', agendar);
  paginas.addEventListener('keyup', agendar);
  new MutationObserver(agendar).observe(paginas, { subtree: true, childList: true, characterData: true });
}
