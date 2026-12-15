// Popover de uma lacuna JÁ existente: clicar nela abre uma caixinha ancorada
// com a resposta, Traço | Letras, a largura (só do traço) e "Desfazer lacuna".
// A lacuna é um `<span data-lacuna="resposta|letras">`; o `editar.ts` devolve
// esse atributo à marcação `{{...}}` quando o campo dispara `input`. Por isso
// a edição aqui só reescreve o atributo e avisa o campo, como a barra de formato.
import {
  LARGURA_MAX_MM, LARGURA_MIN_MM, lerMarca, montarMarca, respostaValida, type ModoLacuna,
} from './lacuna-popover.mts';

export interface OpcoesPopoverLacuna { paginas: HTMLElement }

export function criarPopoverLacuna({ paginas }: OpcoesPopoverLacuna) {
  let caixa: HTMLElement | null = null;
  let alvo: HTMLElement | null = null;
  let campo: HTMLElement | null = null;
  // O paginador pode redesenhar a folha com o popover aberto e trocar o <span>
  // por um novo: guardamos a posição dele entre todas as lacunas para achá-lo de novo.
  let origem: number | null = null;

  /** O <span> vivo da lacuna aberta (o original, ou o equivalente após um redesenho). */
  function vivo(): HTMLElement | null {
    if (alvo?.isConnected) return alvo;
    if (origem == null) return null;
    // A posição entre TODAS as lacunas da folha é estável ao redesenhar.
    const novo = paginas.querySelectorAll<HTMLElement>('[data-lacuna]')[origem] ?? null;
    const novoCampo = novo?.closest<HTMLElement>('[data-campo]') ?? null;
    if (novo && novoCampo) { alvo = novo; campo = novoCampo; }
    return novo;
  }

  const fechar = (devolverFoco = false) => {
    caixa?.remove();
    caixa = null;
    const antigo = campo;
    alvo = null; campo = null; origem = null;
    if (devolverFoco) antigo?.focus();
  };

  /** Escreve o atributo e avisa o campo (o paginador redesenha com o cursor guardado). */
  function gravar(marca: string): void {
    if (!vivo() || !alvo || !campo) return;
    alvo.setAttribute('data-lacuna', marca);
    campo.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'formatLacuna' }));
  }

  function desfazer(): void {
    if (!vivo() || !alvo || !campo) return;
    const resposta = lerMarca(alvo.getAttribute('data-lacuna') ?? '').resposta;
    alvo.replaceWith(document.createTextNode(resposta));
    const c = campo;
    c.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'formatLacuna' }));
    fechar();
    c.focus();
  }

  function abrir(lacuna: HTMLElement): void {
    fechar();
    const meuCampo = lacuna.closest<HTMLElement>('[data-campo]');
    if (!meuCampo) return;
    alvo = lacuna; campo = meuCampo;
    origem = Array.from(paginas.querySelectorAll('[data-lacuna]')).indexOf(lacuna);
    const inicial = lerMarca(lacuna.getAttribute('data-lacuna') ?? '');
    let modo: ModoLacuna = inicial.modo;

    const el = document.createElement('div');
    el.className = 'lacuna-popover';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', 'Editar lacuna');
    el.innerHTML = `
      <label class="lacuna-popover-linha"><span>Resposta</span>
        <input type="text" class="lacuna-popover-resposta" autocomplete="off"></label>
      <div class="lacuna-popover-modos" role="group" aria-label="Tipo de lacuna">
        <button type="button" data-modo="traco"><span class="fmt-lacuna-amostra fmt-lacuna-amostra-traco" aria-hidden="true"></span>Traço</button>
        <button type="button" data-modo="letras"><span class="fmt-lacuna-amostra" aria-hidden="true">▯▯▯▯</span>Letra por letra</button>
      </div>
      <label class="lacuna-popover-linha lacuna-popover-largura"><span>Largura do traço (mm)</span>
        <input type="number" class="lacuna-popover-mm" min="${LARGURA_MIN_MM}" max="${LARGURA_MAX_MM}" step="1" placeholder="auto"></label>
      <p class="lacuna-popover-erro" role="alert" hidden>A resposta não pode ficar vazia nem ter | { }.</p>
      <div class="lacuna-popover-acoes">
        <button type="button" data-acao="desfazer" class="lacuna-popover-perigo">Desfazer lacuna</button>
        <button type="button" data-acao="ok" class="lacuna-popover-ok">Aplicar</button>
      </div>`;
    const resposta = el.querySelector<HTMLInputElement>('.lacuna-popover-resposta')!;
    const mm = el.querySelector<HTMLInputElement>('.lacuna-popover-mm')!;
    const erro = el.querySelector<HTMLElement>('.lacuna-popover-erro')!;
    resposta.value = inicial.resposta;
    mm.value = inicial.largura ? String(inicial.largura) : '';

    const atualizarModo = () => {
      el.querySelectorAll<HTMLButtonElement>('[data-modo]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.modo === modo)));
      mm.disabled = modo === 'letras';   // a largura só vale no traço
      el.querySelector('.lacuna-popover-largura')?.classList.toggle('desativada', modo === 'letras');
    };
    atualizarModo();

    const aplicar = (): boolean => {
      if (!respostaValida(resposta.value)) { erro.hidden = false; resposta.focus(); return false; }
      erro.hidden = true;
      const largura = mm.value.trim() ? Number(mm.value) : null;
      gravar(montarMarca({ resposta: resposta.value, modo, largura }));
      return true;
    };

    el.addEventListener('click', (e) => {
      const b = (e.target as Element).closest<HTMLButtonElement>('button');
      if (!b) return;
      if (b.dataset.modo) { modo = b.dataset.modo === 'letras' ? 'letras' : 'traco'; atualizarModo(); return; }
      if (b.dataset.acao === 'desfazer') desfazer();
      if (b.dataset.acao === 'ok' && aplicar()) fechar(true);
    });
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.preventDefault(); fechar(true); }
      if (e.key === 'Enter' && (e.target as Element).tagName === 'INPUT') { e.preventDefault(); if (aplicar()) fechar(true); }
    });

    document.body.append(el);
    caixa = el;
    const r = lacuna.getBoundingClientRect();
    const largura = el.offsetWidth || 260;
    el.style.left = `${Math.round(Math.max(8, Math.min(r.left, window.innerWidth - largura - 8)))}px`;
    const abaixo = r.bottom + 8;
    el.style.top = `${Math.round(abaixo + el.offsetHeight > window.innerHeight ? Math.max(8, r.top - el.offsetHeight - 8) : abaixo)}px`;
    resposta.focus(); resposta.select();
  }

  paginas.addEventListener('click', (e) => {
    const lacuna = e.target instanceof Element ? e.target.closest<HTMLElement>('[data-lacuna]') : null;
    if (!lacuna || !paginas.contains(lacuna)) return;
    e.preventDefault();
    abrir(lacuna);
  });
  // Clicar fora aplica o que estiver válido e fecha (não perde a edição).
  document.addEventListener('mousedown', (e) => {
    if (!caixa || (e.target instanceof Node && (caixa.contains(e.target) || alvo?.contains(e.target)))) return;
    const r = caixa.querySelector<HTMLInputElement>('.lacuna-popover-resposta');
    const m = caixa.querySelector<HTMLInputElement>('.lacuna-popover-mm');
    const modoAtual = caixa.querySelector('[data-modo][aria-pressed="true"]')?.getAttribute('data-modo') === 'letras' ? 'letras' : 'traco';
    if (r && respostaValida(r.value)) gravar(montarMarca({ resposta: r.value, modo: modoAtual, largura: m?.value.trim() ? Number(m.value) : null }));
    fechar();
  }, true);

  return { fechar };
}
