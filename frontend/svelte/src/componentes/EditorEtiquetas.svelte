<script lang="ts">
  import { flushSync, onMount, tick } from 'svelte';
  import { ancoraDoEvento, caixaDoCard, reencontrarAncora, posicaoDoCard, observarLayoutEtiquetas } from '../../../src/ui/ancora-etiqueta.ts';
  import type { AncoraEtiqueta } from '../../../src/ui/ancora-etiqueta.ts';

  interface Props {
    paginas: HTMLElement;
    ler(id: string, campo: string): string | undefined;
    gravar(id: string, campo: string, valor: string, primeiraEdicao: boolean): void;
    aoAgendar(): void;
  }
  let { paginas, ler, gravar, aoAgendar }: Props = $props();
  type Modo = 'clique' | 'passagem';
  const CHAVE = 'meutemplate-editor-etiquetas-modo-v1';
  let modo = $state<Modo>('clique');
  let ancora = $state<AncoraEtiqueta | null>(null);
  let valor = $state('');
  let posicao = $state({ esquerda: 12, topo: 12, largura: 288 });
  let painel: HTMLDivElement;
  let campo: HTMLInputElement;
  let alterou = false;
  let temporizador: ReturnType<typeof setTimeout> | undefined;

  function fechar() {
    clearTimeout(temporizador);
    ancora = null;
    if (alterou) aoAgendar();
    alterou = false;
  }

  function posicionar() {
    if (!ancora || !painel) return;
    const atual = reencontrarAncora(paginas, ancora);
    if (!atual) { fechar(); return; }
    ancora = atual;
    const area = paginas.closest<HTMLElement>('.area');
    posicao = posicaoDoCard(caixaDoCard(atual.elemento), painel.offsetHeight || 92, area);
  }

  function abrir(alvo: AncoraEtiqueta, foco: boolean) {
    const texto = ler(alvo.id, alvo.campo);
    if (texto === undefined) return;
    clearTimeout(temporizador);
    ancora = alvo;
    valor = texto;
    alterou = false;
    // Medir antes do handler legado que seleciona e recompõe a folha.
    flushSync();
    posicionar();
    if (foco) tick().then(() => {
      if (ancora?.id !== alvo.id || ancora?.campo !== alvo.campo) return;
      campo.focus({ preventScroll: true });
      campo.select();
    });
  }

  function editar(evento: Event) {
    if (!ancora) return;
    valor = (evento.currentTarget as HTMLInputElement).value;
    gravar(ancora.id, ancora.campo, valor, !alterou);
    alterou = true;
    aoAgendar();
  }

  function agendarFechamento() {
    clearTimeout(temporizador);
    temporizador = setTimeout(() => {
      if (painel.matches(':hover') || painel.contains(document.activeElement)) return;
      fechar();
    }, 180);
  }

  function definirModo(proximo: Modo) {
    modo = proximo;
    try { localStorage.setItem(CHAVE, modo); } catch { /* preferência desta sessão */ }
    sincronizarMenu();
    fechar();
  }

  function sincronizarMenu() {
    for (const [id, opcao] of [['etiqueta-ao-clicar', 'clique'], ['etiqueta-ao-passar', 'passagem']]) {
      const botao = document.getElementById(id);
      const marcado = String(modo === opcao);
      botao?.setAttribute('aria-checked', marcado);
      botao?.setAttribute('aria-pressed', marcado);
    }
  }

  onMount(() => {
    const eventos = new AbortController();
    const opcoes = { signal: eventos.signal };
    try { definirModo(localStorage.getItem(CHAVE) === 'passagem' ? 'passagem' : 'clique'); }
    catch { definirModo('clique'); }
    // O shell pode recriar os botões. Delegar evita manter listeners em nós
    // antigos e também aceita cliques no texto ou no ícone de cada opção.
    document.addEventListener('click', evento => {
      if (!(evento.target instanceof Element)) return;
      const botao = evento.target.closest('#etiqueta-ao-clicar, #etiqueta-ao-passar');
      if (botao) definirModo(botao.id === 'etiqueta-ao-clicar' ? 'clique' : 'passagem');
      else if (evento.target.closest('#abrir-menu-exibicao')) sincronizarMenu();
    }, { ...opcoes, capture: true });
    paginas.addEventListener('click', evento => {
      const alvo = ancoraDoEvento(evento);
      // Um clique simples seleciona o objeto na folha. Abrir e focar o campo
      // da etiqueta aqui rouba o Delete/Ctrl+X do bloco e faz parecer que a
      // pessoa selecionou o próprio `\\label{}`.
      if (modo === 'passagem' && alvo?.elemento !== ancora?.elemento) fechar();
    }, { ...opcoes, capture: true });
    paginas.addEventListener('dblclick', evento => {
      const alvo = ancoraDoEvento(evento);
      // Duplo clique na imagem da figura abre a barra de recorte; a etiqueta fica no botão direito.
      if (!alvo || (evento.target instanceof Element && evento.target.closest('.figura-imagem-wrap'))) return;
      evento.preventDefault();
      evento.stopPropagation();
      abrir(alvo, true);
    }, { ...opcoes, capture: true });
    paginas.addEventListener('contextmenu', evento => {
      const alvo = ancoraDoEvento(evento);
      if (!alvo) return;
      evento.preventDefault();
      evento.stopPropagation();
      abrir(alvo, true);
    }, { ...opcoes, capture: true });
    paginas.addEventListener('pointerover', evento => {
      const alvo = ancoraDoEvento(evento);
      if (modo === 'passagem' && alvo && alvo.elemento !== ancora?.elemento) abrir(alvo, false);
    }, opcoes);
    paginas.addEventListener('pointerout', evento => {
      if (modo !== 'passagem' || !ancora) return;
      if (!(evento.relatedTarget instanceof Node)) { agendarFechamento(); return; }
      if (!ancora.elemento.contains(evento.relatedTarget) && !painel.contains(evento.relatedTarget)) agendarFechamento();
    }, opcoes);
    document.addEventListener('pointerdown', evento => {
      if (modo === 'clique' && ancora && !painel.contains(evento.target as Node)
          && !ancora.elemento.contains(evento.target as Node)) fechar();
    }, opcoes);
    const pararLayout = observarLayoutEtiquetas(paginas, posicionar);
    return () => { eventos.abort(); pararLayout(); clearTimeout(temporizador); };
  });
</script>

<div bind:this={painel} class="editor-etiqueta" hidden={!ancora}
  role="dialog" aria-label="Editar etiqueta LaTeX" tabindex="-1"
  style:left="{posicao.esquerda}px" style:top="{posicao.topo}px" style:width="{posicao.largura}px"
  onpointerenter={() => clearTimeout(temporizador)}
  onpointerleave={() => { if (modo === 'passagem') agendarFechamento(); }}>
  <label for="editor-etiqueta-valor">Etiqueta LaTeX</label>
  <input bind:this={campo} id="editor-etiqueta-valor" value={valor}
    type="text" autocomplete="off" spellcheck="false" placeholder="fig:resultado"
    oninput={editar} onkeydown={evento => {
      if (evento.key === 'Escape' || evento.key === 'Enter') { evento.preventDefault(); fechar(); }
    }}>
  <span class="editor-etiqueta-dica">Use esta chave em uma referência {'\\ref{…}'}.</span>
</div>
