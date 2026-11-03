/** Abas do painel esquerdo, na ordem em que aparecem. */
// `inserir` não tem botão visível: inserir é sempre pelo ribbon. O painel fica no DOM
// porque `criarPaleta` monta nele e é quem registra os comandos de inserção do ribbon.
const ABA_SEM_BOTAO = 'inserir';

const ABAS = [
  { id: 'estrutura', rotulo: 'Estrutura', icone: '<path d="M6 3h8l4 4v14H6zM14 3v5h4M9 12h6M9 16h6"/>' },
  { id: 'inserir', rotulo: 'Inserir', icone: '<path d="M12 5v14M5 12h14"/>' },
  { id: 'inspetor', rotulo: 'Inspetor', icone: '<path d="M4 6h16M4 12h16M4 18h16"/><circle cx="9" cy="6" r="2"/><circle cx="15" cy="12" r="2"/><circle cx="8" cy="18" r="2"/>' },
  { id: 'aparencia', rotulo: 'Suas cores', icone: '<path d="M12 3a9 9 0 1 0 0 18h1a2 2 0 0 0 1.4-3.4 1.5 1.5 0 0 1 1.1-2.6H17a4 4 0 0 0 4-4c0-4.4-4-8-9-8Z"/><circle cx="7" cy="10" r=".8"/><circle cx="10" cy="6.5" r=".8"/><circle cx="15" cy="7" r=".8"/>' },
] as const;

const CHAVE_ABA_ATIVA = 'meutemplate-aba-editor-v1';

const TECLAS_DE_ABA = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'];
type IdAba = (typeof ABAS)[number]['id'];
type Paineis = Record<IdAba, HTMLDivElement>;

/**
 * Reorganiza os nós originais em três painéis com abas, sem duplicar campos,
 * handlers ou IDs do editor Vanilla.
 */
export function montarAbasEditor(raiz: HTMLElement): void {
  const esquerda = raiz.querySelector<HTMLElement>('.painel-esq')!;
  const direita = raiz.querySelector<HTMLElement>('.painel-dir')!;
  const topo = esquerda.querySelector<HTMLElement>('.painel-esq-topo')!;

  const paineis = moverPaineisOriginais(esquerda, direita);
  const tabs = criarBarraDeAbas(topo, paineis);
  const ativar = criarAtivador(tabs, paineis);
  ligarNavegacao(tabs, ativar);
  ativar(lerAbaSalva());
}

/** Preferência da interface, independente do projeto aberto. */
function lerAbaSalva(): IdAba {
  try {
    const salva = localStorage.getItem(CHAVE_ABA_ATIVA);
    return ABAS.find(aba => aba.id === salva && aba.id !== ABA_SEM_BOTAO)?.id ?? ABAS[0].id;
  } catch {
    // Armazenamento bloqueado não impede a montagem do editor.
    return ABAS[0].id;
  }
}

/** Move os blocos originais para os novos painéis e remove o painel direito. */
function moverPaineisOriginais(esquerda: HTMLElement, direita: HTMLElement): Paineis {
  const paineis = {} as Paineis;
  for (const { id } of ABAS) {
    const painel = document.createElement('div');
    painel.id = `aba-${id}`;
    paineis[id] = painel;
  }
  paineis.inspetor.className = 'painel-dir inspetor-esquerdo';

  const paleta = esquerda.querySelector<HTMLElement>('#paleta')!;
  paleta.previousElementSibling!.textContent = 'Inserir';
  paineis.inserir.append(paleta.previousElementSibling!, paleta);

  const lista = esquerda.querySelector<HTMLElement>('#lista-blocos')!;
  const tituloEstrutura = lista.previousElementSibling?.firstChild;
  if (tituloEstrutura?.nodeType === Node.TEXT_NODE) tituloEstrutura.textContent = 'Estrutura ';
  paineis.estrutura.append(lista.previousElementSibling!, lista, esquerda.querySelector('#painel-referencias')!);

  // Os botões de recolher o painel direito continuam presentes para o runtime,
  // mas a aba passa a controlar a visibilidade do conteúdo completo.
  paineis.inspetor.append(...direita.childNodes);
  direita.remove();

  esquerda.append(paineis.estrutura, paineis.inserir, paineis.inspetor, paineis.aparencia);
  return paineis;
}

function criarBarraDeAbas(topo: HTMLElement, paineis: Paineis): HTMLDivElement {
  const tabs = document.createElement('div');
  tabs.className = 'painel-tabs trilho-abas-esq';
  tabs.setAttribute('role', 'tablist');
  tabs.setAttribute('aria-label', 'Painéis do documento');
  tabs.setAttribute('aria-orientation', 'vertical');

  for (const { id, rotulo, icone } of ABAS) {
    const painel = paineis[id];
    painel.setAttribute('role', 'tabpanel');
    painel.setAttribute('aria-labelledby', `tab-${id}`);

    const botao = document.createElement('button');
    botao.type = 'button';
    botao.className = id === 'aparencia' ? 'painel-tab dock-aparencia' : 'painel-tab';
    botao.id = `tab-${id}`;
    botao.dataset.tab = id;
    botao.hidden = id === ABA_SEM_BOTAO;
    botao.setAttribute('role', 'tab');
    botao.setAttribute('aria-controls', painel.id);
    botao.setAttribute('aria-label', rotulo);
    botao.title = rotulo;
    botao.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">${icone}</svg><span class="painel-tab-rotulo">${rotulo}</span>`;
    tabs.append(botao);
  }

  const trilho = document.createElement('nav');
  trilho.className = 'trilho-foco';
  trilho.setAttribute('aria-label', 'Ferramentas do documento');
  const modelo = document.createElement('button');
  modelo.type = 'button';
  modelo.className = 'trilho-foco-modelo';
  modelo.title = 'Modelo do documento';
  modelo.setAttribute('aria-label', modelo.title);
  modelo.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 3h7a3 3 0 0 1 3 3v15a4 4 0 0 0-4-2H4z"/><path d="M14 6a3 3 0 0 1 3-3h3v16h-2a4 4 0 0 0-4 2"/></svg>';
  modelo.addEventListener('click', () => document.getElementById('abrir-templates')?.click());
  trilho.append(tabs, modelo);
  topo.closest('.app')!.prepend(trilho);
  return tabs;
}

/** Devolve a função que mostra um painel e sincroniza o estado ARIA das abas. */
function criarAtivador(tabs: HTMLElement, paineis: Paineis): (id: IdAba) => void {
  let atual: IdAba = ABAS[0].id;
  const sincronizar = (): void => {
    const aberto = document.documentElement.dataset.painelEsq !== 'recolhido';
    for (const [nome, painel] of Object.entries(paineis)) {
      painel.hidden = nome !== atual;
      const botao = tabs.querySelector<HTMLButtonElement>(`[data-tab="${nome}"]`);
      if (!botao) continue;
      botao.setAttribute('aria-selected', String(aberto && nome === atual));
      botao.setAttribute('aria-expanded', String(aberto && nome === atual));
      botao.tabIndex = nome === atual ? 0 : -1;
    }
  };
  new MutationObserver(sincronizar).observe(document.documentElement, {
    attributes: true, attributeFilter: ['data-painel-esq']
  });
  return function ativar(id: IdAba) {
    atual = id;
    try {
      localStorage.setItem(CHAVE_ABA_ATIVA, id);
    } catch {
      // A navegação continua funcionando quando o armazenamento é bloqueado.
    }
    sincronizar();
  };
}

function ligarNavegacao(tabs: HTMLElement, ativar: (id: IdAba) => void): void {
  const mostrar = (id: IdAba): void => {
    if (document.documentElement.dataset.painelEsq === 'recolhido') {
      document.getElementById('abrir-painel-esq')?.click();
    }
    ativar(id);
  };
  tabs.addEventListener('click', (e) => {
    const alvo = e.target;
    if (!(alvo instanceof Element)) return;
    const tab = alvo.closest<HTMLButtonElement>('[data-tab]');
    if (!tab) return;
    // A navegação móvel aciona as abas por código para abrir suas gavetas.
    // Na faixa desktop, repetir o ícone ativo recolhe o painel como no Foco.
    if (!document.documentElement.dataset.mobileMode
      && tab.getAttribute('aria-selected') === 'true') {
      document.getElementById('recolher-painel-esq')?.click();
    } else {
      mostrar(tab.dataset.tab as IdAba);
    }
  });

  tabs.addEventListener('keydown', (e) => {
    const botoes = (Array.from(tabs.children) as HTMLButtonElement[]).filter(botao => !botao.hidden);
    const destino = indiceDaTecla(e.key, botoes.indexOf(document.activeElement as HTMLButtonElement), botoes.length);
    if (destino === -1) return;
    e.preventDefault();
    mostrar(botoes[destino].dataset.tab as IdAba);
    botoes[destino].focus();
  });
}

/** Índice da aba de destino para a tecla pressionada; -1 se a tecla não navega. */
function indiceDaTecla(tecla: string, atual: number, total: number): number {
  if (!TECLAS_DE_ABA.includes(tecla)) return -1;
  if (tecla === 'Home') return 0;
  if (tecla === 'End') return total - 1;
  const passo = tecla === 'ArrowRight' || tecla === 'ArrowDown' ? 1 : total - 1;
  return (atual + passo) % total;
}
