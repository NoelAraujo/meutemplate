import { CENAS, CHAVE_FUNDO, preferenciasFundo, type Fundo } from './preferencias.mts';

type Motor = ReturnType<typeof import('./motor.js').criarAmbiente>;

export function montarFundos(painel: HTMLElement, signal: AbortSignal) {
  const area = document.querySelector<HTMLElement>('.app > .area');
  const cores = painel.querySelector<HTMLElement>('#aparencia-cores')!;
  const fundos = painel.querySelector<HTMLElement>('#aparencia-fundos')!;
  const menus = painel.querySelectorAll<HTMLButtonElement>('[data-vista-aparencia]');
  for (const botao of menus) {
    botao.addEventListener('click', () => {
      const exibir = botao.dataset.vistaAparencia === 'fundos';
      cores.hidden = exibir;
      fundos.hidden = !exibir;
      for (const item of menus) item.setAttribute('aria-pressed', String(item === botao));
    }, { signal });
  }

  fundos.innerHTML = `
    <p class="aparencia-editor-intro">O fundo aparece atrás das folhas e fica fora da impressão e do PDF.</p>
    <div class="fundo-atual"><strong></strong><button type="button" data-pausa></button></div>
    <details class="aparencia-editor-ajustes fundo-opcoes">
      <summary>Ajustar fundo</summary>
      <label>Velocidade <output for="fundo-velocidade"></output></label>
      <input id="fundo-velocidade" aria-label="Velocidade" type="range" min="20" max="180" step="5">
      <label>Escurecimento <output for="fundo-veu"></output></label>
      <input id="fundo-veu" aria-label="Escurecimento" type="range" min="0" max="65">
      <label><input type="checkbox" id="fundo-mouse"> Reagir ao mouse</label>
      <label><input type="checkbox" id="fundo-digitar"> Pausar ao digitar</label>
      <button type="button" data-redefinir>Redefinir ajustes</button>
    </details>
    <div class="fundo-galeria" role="group" aria-label="Escolher fundo"></div>
    <p class="aparencia-editor-status" role="status"></p>`;

  const buscar = <T extends HTMLElement>(s: string) => fundos.querySelector<T>(s)!;
  const galeria = buscar('.fundo-galeria');
  const pausa = buscar<HTMLButtonElement>('[data-pausa]');
  const status = buscar('.aparencia-editor-status');
  const reduzir = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  let salvo = null;
  try { salvo = localStorage.getItem(CHAVE_FUNDO); } catch { /* Armazenamento opcional. */ }
  let estado = preferenciasFundo(salvo, reduzir);
  let motor: Motor | undefined;
  let camada: HTMLDivElement | undefined;
  let observador: ResizeObserver | undefined;
  let carregando = false;

  function remover() {
    motor?.destruir();
    motor = undefined;
    observador?.disconnect();
    camada?.remove();
    camada = undefined;
    area?.classList.remove('com-ambiente');
  }
  signal.addEventListener('abort', remover, { once: true });

  async function desenhar() {
    if (estado.cena === 'tema') { remover(); return; }
    if (motor) { motor.configurar(estado); return; }
    if (carregando || !area) return;
    carregando = true;
    try {
      const { criarAmbiente } = await import('./motor.js');
      if (signal.aborted || !ativo()) return;
      // Irmã da área rolável, sem participar da paginação ou do zoom.
      const fundo = document.createElement('div');
      camada = fundo;
      fundo.className = 'fundo-bancada';
      fundo.setAttribute('aria-hidden', 'true');
      const canvas = document.createElement('canvas');
      fundo.append(canvas);
      area.before(fundo);
      const ajustar = () => {
        fundo.style.left = area.offsetLeft + 'px';
        fundo.style.top = area.offsetTop + 'px';
        fundo.style.width = area.offsetWidth + 'px';
        fundo.style.height = area.offsetHeight + 'px';
      };
      ajustar();
      observador = new ResizeObserver(ajustar);
      observador.observe(area);
      observador.observe(area.parentElement!);
      motor = criarAmbiente(canvas, area, estado);
      area.classList.add('com-ambiente');
    } catch (erro) {
      remover();
      console.error(erro);
      status.textContent = 'Não foi possível exibir este fundo. Escolha outro ambiente ou o fundo do tema.';
    } finally { carregando = false; }
  }

  function ativo() { return estado.cena !== 'tema'; }
  function atualizar(salvar = true) {
    buscar('.fundo-atual strong').textContent = CENAS[estado.cena];
    pausa.hidden = !ativo();
    pausa.textContent = estado.pausado ? 'Retomar' : 'Pausar';
    buscar('.fundo-opcoes').hidden = !ativo();
    for (const item of galeria.querySelectorAll<HTMLElement>('[data-fundo]')) {
      item.setAttribute('aria-pressed', String(item.dataset.fundo === estado.cena));
    }
    for (const chave of ['velocidade', 'veu'] as const) {
      const valor = Math.round(estado[chave] * 100);
      buscar<HTMLInputElement>('#fundo-' + chave).value = String(valor);
      buscar<HTMLOutputElement>(`output[for="fundo-${chave}"]`).value =
        chave === 'veu' ? valor + '%' : (valor / 100).toLocaleString('pt-BR') + '×';
    }
    for (const chave of ['mouse','digitar'] as const) buscar<HTMLInputElement>('#fundo-' + chave).checked = estado[chave];
    if (salvar) {
      try {
        localStorage.setItem(CHAVE_FUNDO, JSON.stringify(estado));
        status.textContent = 'Fundo salvo neste navegador.';
      } catch { status.textContent = 'Fundo aplicado somente nesta sessão.'; }
    }
    void desenhar();
  }

  for (const cena of Object.keys(CENAS) as Fundo['cena'][]) {
    const item = document.createElement('button');
    item.type = 'button';
    item.className = 'fundo-item';
    item.dataset.fundo = cena;
    if (cena === 'tema') {
      const amostra = document.createElement('span');
      amostra.className = 'fundo-cor';
      item.append(amostra);
    } else {
      const imagem = document.createElement('img');
      imagem.src = new URL(`./previas/${cena}.webp`, import.meta.url).href;
      imagem.alt = '';
      imagem.loading = 'lazy';
      item.append(imagem);
    }
    const nome = document.createElement('span');
    nome.className = 'aparencia-editor-tema-nome';
    nome.textContent = CENAS[cena];
    item.append(nome);
    item.addEventListener('click', () => { estado.cena = cena; atualizar(); }, { signal });
    galeria.append(item);
  }
  for (const chave of ['velocidade','veu'] as const) {
    const input = buscar<HTMLInputElement>('#fundo-' + chave);
    input.addEventListener('input', () => { estado[chave] = Number(input.value) / 100; atualizar(); }, { signal });
  }
  for (const chave of ['mouse','digitar'] as const) {
    const input = buscar<HTMLInputElement>('#fundo-' + chave);
    input.addEventListener('change', () => { estado[chave] = input.checked; atualizar(); }, { signal });
  }
  pausa.addEventListener('click', () => { estado.pausado = !estado.pausado; atualizar(); }, { signal });
  buscar('[data-redefinir]').addEventListener('click', () => {
    estado = { ...preferenciasFundo(null, reduzir), cena: estado.cena };
    atualizar();
  }, { signal });
  atualizar(false);
}
