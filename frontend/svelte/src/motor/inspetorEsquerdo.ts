/** Abas do painel esquerdo, na ordem em que aparecem. */
const ABAS = [
  { id: 'estrutura', rotulo: 'Estrutura' },
  { id: 'inserir', rotulo: '+ Inserir' },
  { id: 'inspetor', rotulo: 'Inspetor' }
];

const TECLAS_DE_ABA = ['ArrowLeft', 'ArrowRight', 'Home', 'End'];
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
  ativar(ABAS[0].id);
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
  paineis.inserir.append(paleta.previousElementSibling!, paleta);

  const lista = esquerda.querySelector<HTMLElement>('#lista-blocos')!;
  paineis.estrutura.append(lista.previousElementSibling!, lista, esquerda.querySelector('#painel-referencias')!);

  // Os botões de recolher o painel direito continuam presentes para o runtime,
  // mas a aba passa a controlar a visibilidade do conteúdo completo.
  paineis.inspetor.append(...direita.childNodes);
  direita.remove();

  esquerda.append(paineis.estrutura, paineis.inserir, paineis.inspetor);
  return paineis;
}

function criarBarraDeAbas(topo: HTMLElement, paineis: Paineis): HTMLDivElement {
  const tabs = document.createElement('div');
  tabs.className = 'painel-tabs';
  tabs.setAttribute('role', 'tablist');

  for (const { id, rotulo } of ABAS) {
    const painel = paineis[id];
    painel.setAttribute('role', 'tabpanel');
    painel.setAttribute('aria-labelledby', `tab-${id}`);

    const botao = document.createElement('button');
    botao.type = 'button';
    botao.className = 'painel-tab';
    botao.id = `tab-${id}`;
    botao.dataset.tab = id;
    botao.setAttribute('role', 'tab');
    botao.setAttribute('aria-controls', painel.id);
    botao.textContent = rotulo;
    tabs.append(botao);
  }

  topo.prepend(tabs);
  return tabs;
}

/** Devolve a função que mostra um painel e sincroniza o estado ARIA das abas. */
function criarAtivador(tabs: HTMLElement, paineis: Paineis): (id: IdAba) => void {
  return function ativar(id: IdAba) {
    for (const [nome, painel] of Object.entries(paineis)) {
      painel.hidden = nome !== id;
      const botao = tabs.querySelector<HTMLButtonElement>(`[data-tab="${nome}"]`);
      if (!botao) continue;
      botao.setAttribute('aria-selected', String(nome === id));
      botao.tabIndex = nome === id ? 0 : -1;
    }
  };
}

function ligarNavegacao(tabs: HTMLElement, ativar: (id: IdAba) => void): void {
  tabs.addEventListener('click', (e) => {
    const alvo = e.target;
    if (!(alvo instanceof Element)) return;
    const tab = alvo.closest<HTMLButtonElement>('[data-tab]');
    if (tab) ativar(tab.dataset.tab as IdAba);
  });

  tabs.addEventListener('keydown', (e) => {
    const botoes = Array.from(tabs.children) as HTMLButtonElement[];
    const destino = indiceDaTecla(e.key, botoes.indexOf(document.activeElement as HTMLButtonElement), botoes.length);
    if (destino === -1) return;
    e.preventDefault();
    ativar(botoes[destino].dataset.tab as IdAba);
    botoes[destino].focus();
  });
}

/** Índice da aba de destino para a tecla pressionada; -1 se a tecla não navega. */
function indiceDaTecla(tecla: string, atual: number, total: number): number {
  if (!TECLAS_DE_ABA.includes(tecla)) return -1;
  if (tecla === 'Home') return 0;
  if (tecla === 'End') return total - 1;
  const passo = tecla === 'ArrowRight' ? 1 : total - 1;
  return (atual + passo) % total;
}
