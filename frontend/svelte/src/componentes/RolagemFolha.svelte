<script lang="ts">
  import { onMount } from 'svelte';
  import { passoDoQuadro, polegar } from '../../../src/ui/rolagem-folha-aceleracao.mts';

  interface Props { area: HTMLElement; paginas: HTMLElement }
  let { area, paginas }: Props = $props();

  const SETA = 16;       // altura/largura de cada seta quando a faixa está aberta
  let caixa = $state({ topo: 0, esquerda: 0, direita: 0, baixo: 0, largura: 0, altura: 0 });
  let alca = $state({ visivel: false, topo: 0, altura: 0 });
  let alcaH = $state({ visivel: false, topo: 0, altura: 0 });
  let aberta = $state(false);    // mouse em cima ou arrastando (vertical)
  let arrastando = $state(false);
  let abertaH = $state(false);   // mouse em cima ou arrastando (horizontal)
  let arrastandoH = $state(false);
  let trilha = $state<HTMLDivElement | undefined>(undefined);
  let trilhaH = $state<HTMLDivElement | undefined>(undefined);
  let segurando = 0;             // 0 = nenhuma seta apertada, 1/-1 = direção vertical
  let segurandoH = 0;            // 0 = nenhuma seta apertada, 1/-1 = direção horizontal
  let quadro = 0;
  let quadroH = 0;

  function medir() {
    const r = area.getBoundingClientRect();
    caixa = {
      topo: r.top,
      esquerda: r.left,
      direita: window.innerWidth - r.right,
      baixo: window.innerHeight - r.bottom,
      largura: r.width,
      altura: r.height,
    };
    // A trilha ocupa a altura toda menos as duas setas, que só existem com a faixa aberta.
    alca = polegar(area.scrollTop, area.scrollHeight, area.clientHeight, Math.max(0, r.height - 2 * SETA), 36);
    const folgaH = (alca.visivel ? 22 : 16) + 2 * SETA;
    alcaH = polegar(area.scrollLeft, area.scrollWidth, area.clientWidth, Math.max(0, r.width - folgaH), 36);
  }

  function irPara(y: number) {
    if (!trilha) return;
    const t = trilha.getBoundingClientRect();
    const livre = Math.max(1, t.height - alca.altura);
    const f = Math.min(1, Math.max(0, (y - t.top - alca.altura / 2) / livre));
    area.scrollTop = f * (area.scrollHeight - area.clientHeight);
  }

  function irParaH(x: number) {
    if (!trilhaH) return;
    const t = trilhaH.getBoundingClientRect();
    const livre = Math.max(1, t.width - alcaH.altura);
    const f = Math.min(1, Math.max(0, (x - t.left - alcaH.altura / 2) / livre));
    area.scrollLeft = f * (area.scrollWidth - area.clientWidth);
  }

  function aoApertarTrilha(e: PointerEvent) {
    if (e.button !== 0) return;
    e.preventDefault();
    arrastando = true;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    irPara(e.clientY);
  }
  const aoArrastar = (e: PointerEvent) => { if (arrastando) irPara(e.clientY); };
  const aoSoltarTrilha = () => { arrastando = false; };

  function aoApertarTrilhaH(e: PointerEvent) {
    if (e.button !== 0) return;
    e.preventDefault();
    arrastandoH = true;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    irParaH(e.clientX);
  }
  const aoArrastarH = (e: PointerEvent) => { if (arrastandoH) irParaH(e.clientX); };
  const aoSoltarTrilhaH = () => { arrastandoH = false; };

  const reduzir = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  function andar(inicio: number, anterior: number, agora: number) {
    if (!segurando) return;
    area.scrollTop += segurando * passoDoQuadro(agora - inicio, agora - anterior, reduzir());
    quadro = requestAnimationFrame((t) => andar(inicio, agora, t));
  }
  function apertar(direcao: 1 | -1, e: PointerEvent) {
    if (e.button !== 0) return;
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); // soltar fora do botão também para
    segurando = direcao;
    const t0 = performance.now();
    area.scrollTop += direcao * 40;                                   // toque curto = um passo
    quadro = requestAnimationFrame((t) => andar(t0, t, t));
  }
  function soltar() { segurando = 0; cancelAnimationFrame(quadro); }

  function andarH(inicio: number, anterior: number, agora: number) {
    if (!segurandoH) return;
    area.scrollLeft += segurandoH * passoDoQuadro(agora - inicio, agora - anterior, reduzir());
    quadroH = requestAnimationFrame((t) => andarH(inicio, agora, t));
  }
  function apertarH(direcao: 1 | -1, e: PointerEvent) {
    if (e.button !== 0) return;
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    segurandoH = direcao;
    const t0 = performance.now();
    area.scrollLeft += direcao * 40;
    quadroH = requestAnimationFrame((t) => andarH(t0, t, t));
  }
  function soltarH() { segurandoH = 0; cancelAnimationFrame(quadroH); }

  function aoTeclar(e: KeyboardEvent) {
    const pagina = Math.round(area.clientHeight * 0.9);
    const passo: Record<string, number> = { ArrowDown: 60, ArrowUp: -60, PageDown: pagina, PageUp: -pagina };
    if (e.key in passo) area.scrollBy({ top: passo[e.key] });
    else if (e.key === 'Home') area.scrollTo({ top: 0 });
    else if (e.key === 'End') area.scrollTo({ top: area.scrollHeight });
    else return;
    e.preventDefault();
  }

  function aoTeclarH(e: KeyboardEvent) {
    const passo: Record<string, number> = { ArrowRight: 60, ArrowLeft: -60 };
    if (e.key in passo) area.scrollBy({ left: passo[e.key] });
    else if (e.key === 'Home') area.scrollTo({ left: 0 });
    else if (e.key === 'End') area.scrollTo({ left: area.scrollWidth });
    else return;
    e.preventDefault();
  }

  onMount(() => {
    const anterior = area.style.scrollbarWidth;
    area.style.scrollbarWidth = 'none'; // a barra nativa some; a faixa a substitui
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(area);
    ro.observe(paginas); // a folha cresce ao ganhar páginas, sem a .area mudar de tamanho
    // Página nova/removida nem sempre muda o tamanho do #paginas (a altura vem do conteúdo que transborda).
    let agendado = 0;
    const mo = new MutationObserver(() => { cancelAnimationFrame(agendado); agendado = requestAnimationFrame(medir); });
    mo.observe(paginas, { childList: true });
    area.addEventListener('scroll', medir, { passive: true });
    window.addEventListener('resize', medir);
    return () => {
      soltar();
      soltarH();
      ro.disconnect();
      mo.disconnect();
      cancelAnimationFrame(agendado);
      area.removeEventListener('scroll', medir);
      window.removeEventListener('resize', medir);
      area.style.scrollbarWidth = anterior;
    };
  });
</script>

{#if alca.visivel}
  <div class="faixa" class:aberta={aberta || arrastando} role="presentation"
    style="top:{caixa.topo}px;right:{caixa.direita}px;height:{caixa.altura}px"
    onpointerenter={() => (aberta = true)} onpointerleave={() => (aberta = false)}>
    <button type="button" class="seta" aria-label="Rolar para cima (segure para acelerar)" tabindex="-1"
      onpointerdown={(e) => apertar(-1, e)} onpointerup={soltar} onpointercancel={soltar}
      onlostpointercapture={soltar}><svg viewBox="0 0 10 10" width="8" height="8" aria-hidden="true"><path d="M2 6.5 5 3.5l3 3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <div class="trilha" bind:this={trilha} role="scrollbar" tabindex="0" aria-orientation="vertical"
      aria-controls="paginas" aria-label="Rolagem da folha" aria-valuemin="0" aria-valuemax="100"
      aria-valuenow={Math.round((area.scrollTop / Math.max(1, area.scrollHeight - area.clientHeight)) * 100)}
      onpointerdown={aoApertarTrilha} onpointermove={aoArrastar} onpointerup={aoSoltarTrilha}
      onpointercancel={aoSoltarTrilha} onkeydown={aoTeclar}>
      <div class="polegar" style="top:{alca.topo}px;height:{alca.altura}px"></div>
    </div>
    <button type="button" class="seta" aria-label="Rolar para baixo (segure para acelerar)" tabindex="-1"
      onpointerdown={(e) => apertar(1, e)} onpointerup={soltar} onpointercancel={soltar}
      onlostpointercapture={soltar}><svg viewBox="0 0 10 10" width="8" height="8" aria-hidden="true"><path d="M2 3.5 5 6.5l3-3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
  </div>
{/if}

{#if alcaH.visivel}
  <div class="faixa-h" class:aberta={abertaH || arrastandoH} role="presentation"
    style="left:{caixa.esquerda + 8}px;bottom:{caixa.baixo + 2}px;width:{Math.max(0, caixa.largura - (alca.visivel ? 22 : 16))}px"
    onpointerenter={() => (abertaH = true)} onpointerleave={() => (abertaH = false)}>
    <button type="button" class="seta-h" aria-label="Rolar para a esquerda (segure para acelerar)" tabindex="-1"
      onpointerdown={(e) => apertarH(-1, e)} onpointerup={soltarH} onpointercancel={soltarH}
      onlostpointercapture={soltarH}><svg viewBox="0 0 10 10" width="8" height="8" aria-hidden="true"><path d="M6.5 2 3.5 5l3 3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <div class="trilha" bind:this={trilhaH} role="scrollbar" tabindex="0" aria-orientation="horizontal"
      aria-controls="paginas" aria-label="Rolagem horizontal da folha" aria-valuemin="0" aria-valuemax="100"
      aria-valuenow={Math.round((area.scrollLeft / Math.max(1, area.scrollWidth - area.clientWidth)) * 100)}
      onpointerdown={aoApertarTrilhaH} onpointermove={aoArrastarH} onpointerup={aoSoltarTrilhaH}
      onpointercancel={aoSoltarTrilhaH} onkeydown={aoTeclarH}>
      <div class="polegar-h" style="left:{alcaH.topo}px;width:{alcaH.altura}px"></div>
    </div>
    <button type="button" class="seta-h" aria-label="Rolar para a direita (segure para acelerar)" tabindex="-1"
      onpointerdown={(e) => apertarH(1, e)} onpointerup={soltarH} onpointercancel={soltarH}
      onlostpointercapture={soltarH}><svg viewBox="0 0 10 10" width="8" height="8" aria-hidden="true"><path d="M3.5 2 6.5 5l-3 3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
  </div>
{/if}

<style>
  @layer componentes {
    /* Em repouso só o polegar fino aparece; com o mouse, a faixa se abre sem pesar. */
    .faixa {
      position: fixed; z-index: 30; width: 8px; display: flex; flex-direction: column;
      padding-block: 2px; box-sizing: border-box; border-radius: 8px 0 0 8px;
      background: transparent; transition: width .14s ease, background-color .14s ease;
    }
    .faixa.aberta {
      width: 14px;
      background: color-mix(in srgb, var(--editor-muted, #5c697a) 9%, transparent);
    }
    .trilha { position: relative; flex: 1; touch-action: none; cursor: default; }
    .trilha:focus-visible { outline: 1.5px solid var(--editor-text, #24364b); outline-offset: -1px; border-radius: 6px; }
    .polegar {
      position: absolute; left: 50%; width: 4px; margin-left: -2px; border-radius: 99px; cursor: grab;
      background: color-mix(in srgb, var(--editor-muted, #5c697a) 38%, transparent);
      transition: width .14s ease, margin-left .14s ease, background-color .14s ease;
    }
    .aberta .polegar { width: 6px; margin-left: -3px; background: color-mix(in srgb, var(--editor-muted, #5c697a) 62%, transparent); }
    .aberta .trilha:hover .polegar, .trilha:active .polegar { background: var(--editor-muted, #5c697a); }
    .trilha:active .polegar { cursor: grabbing; }
    .seta {
      flex: none; height: 0; padding: 0; border: 0; overflow: hidden; display: grid; place-items: center;
      background: transparent; color: var(--editor-muted, #5c697a); cursor: default;
      touch-action: none; user-select: none; opacity: 0; transition: opacity .14s ease;
    }
    .aberta .seta { height: 16px; opacity: .85; }
    .seta:hover, .seta:active { opacity: 1; color: var(--editor-text, #24364b); background: color-mix(in srgb, var(--editor-muted, #5c697a) 14%, transparent); }
    .faixa-h {
      position: fixed; z-index: 30; height: 8px; display: flex; flex-direction: row;
      padding-inline: 2px; box-sizing: border-box; border-radius: 8px;
      background: transparent; transition: height .14s ease, background-color .14s ease;
    }
    .faixa-h.aberta {
      height: 14px;
      background: color-mix(in srgb, var(--editor-muted, #5c697a) 9%, transparent);
    }
    .polegar-h {
      position: absolute; top: 50%; height: 4px; margin-top: -2px; border-radius: 99px; cursor: grab;
      background: color-mix(in srgb, var(--editor-muted, #5c697a) 38%, transparent);
      transition: height .14s ease, margin-top .14s ease, background-color .14s ease;
    }
    .aberta .polegar-h { height: 6px; margin-top: -3px; background: color-mix(in srgb, var(--editor-muted, #5c697a) 62%, transparent); }
    .aberta .trilha:hover .polegar-h, .trilha:active .polegar-h { background: var(--editor-muted, #5c697a); }
    .seta-h {
      flex: none; width: 0; padding: 0; border: 0; overflow: hidden; display: grid; place-items: center;
      background: transparent; color: var(--editor-muted, #5c697a); cursor: default;
      touch-action: none; user-select: none; opacity: 0; transition: opacity .14s ease;
    }
    .aberta .seta-h { width: 16px; opacity: .85; }
    .seta-h:hover, .seta-h:active { opacity: 1; color: var(--editor-text, #24364b); background: color-mix(in srgb, var(--editor-muted, #5c697a) 14%, transparent); }
    @media (prefers-reduced-motion: reduce) { .faixa, .faixa-h, .polegar, .polegar-h, .seta, .seta-h { transition: none; } }
  }
</style>
