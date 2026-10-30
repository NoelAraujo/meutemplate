/**
 * Adaptador do motor Vanilla real para o protótipo Svelte.
 *
 * Responsabilidades:
 * 1. Usar `frontend/src/state.js` como única fonte de verdade do documento
 *    (não o modelo simplificado do protótipo).
 * 2. Chamar `frontend/src/paginar.js` e `frontend/src/blocks/registry.js` para
 *    obter a distribuição real das páginas.
 * 3. Renderizar a folha real dentro de um container Svelte, reproduzindo o
 *    desenho de `frontend/src/app.js` (desenharFolhas + preencherColuna).
 * 4. Permitir edição de campos via `state.updateDados` e repaginar.
 *
 * Limitações desta fase:
 * - O desenho segue o layout real, mas ainda não incorpora efeitos visuais
 *   avançados (piscada, zoom, cursor de colaboração).
 */
import * as st from '../../../src/state.ts';
import { blocks, paletaPorCategoria } from '../../../src/blocks/registry.ts';
import { COLUNA, TIPO_BLOCO } from '../../../src/constants.js';
import { paginar, limparCacheDeMedidas } from '../../../src/paginar.ts';
import { esc } from '../../../src/esc.ts';
import { criarEditor } from '../../../src/editar.ts';
import { abrir, serializar, paraNDJSON } from '../../../src/projeto.mts';
import { catalogoPadrao, resolverPerfil, estiloDoPerfil } from '../../../src/perfis/documento.mts';
import { FORMATO_PAGINA } from '../constants.ts';
import '../../../css/artbook.css';

/** Vão entre folhas, igual ao `.paginas .papel` do artbook.css. */
const VAO_ENTRE_FOLHAS_MM = 8;
/** Altura usada quando `--papel-h` não está no CSS (mm). */
const ALTURA_PAPEL_PADRAO_MM = 240;
/** Raio padrão de recorte da prancha, em fração da altura do papel. */
const RAIO_PRANCHA_PADRAO = 0.62;
export type BlocoUI = { id: string | number; tipo: string; coluna?: string; [campo: string]: any };
type BlocoReal = { id: string; tipo: string; dados?: Record<string, any>; coluna?: string };
type Pagina = Record<string, any>;
type EventoMotor = Record<string, any>;
const registry = blocks as Record<string, any>;

/**
 * Converte blocos do modelo simplificado do protótipo Svelte para o formato
 * real de `state.js` ({ id, tipo, dados, coluna }).
 */
export function converterBlocosParaReal(blocosSvelte: BlocoUI[]): BlocoReal[] {
  return blocosSvelte.map((b) => {
    const { tipo, id, ...campos } = b;
    const bloco: BlocoReal = { id: String(id), tipo, dados: { ...campos } };
    if (b.coluna) bloco.coluna = b.coluna;
    return bloco;
  });
}

/**
 * Projeção inversa: blocos reais → modelo simplificado do protótipo.
 * O modelo simples apenas "espalha" `dados` no topo; não serve para compor a
 * árvore real, mas mantém a UI Svelte mostrando o que está no documento.
 */
export function converterBlocosParaSvelte(blocosReais: BlocoReal[]): BlocoUI[] {
  return blocosReais.map((b) => ({
    id: b.id,
    tipo: b.tipo,
    ...(b.dados || {}),
    ...(b.coluna ? { coluna: b.coluna } : {})
  }));
}

/** Altura do papel em mm, lida do tema com um padrão seguro. */
function alturaPapelMm(): number {
  const valor = parseFloat(
    getComputedStyle(document.documentElement).getPropertyValue('--papel-h')
  );
  return valor || ALTURA_PAPEL_PADRAO_MM;
}

function folioHTML(p: Pagina): string {
  return `<div class="folio" aria-hidden="true"><div class="regua"></div>`
    + `<div class="numero"><span class="revista">${esc(p.folio)}</span>`
    + `<span class="simples">${esc(p.folioSimples)}</span></div></div>`;
}

/**
 * Preenche uma coluna do livro (texto ou nota) com os itens do paginador.
 * Reproduz `preencherColuna` de `frontend/src/app.js`.
 */
function preencherColuna(coluna: Element, dados: Pagina | null | undefined): void {
  if (!dados || !dados.itens.length) return;
  const fluxo = document.createElement('div');
  fluxo.className = 'fluxo';
  for (const { f, gap } of dados.itens) {
    const tpl = document.createElement('template');
    tpl.innerHTML = f.html.trim();
    const el = tpl.content.firstElementChild as HTMLElement | null;
    if (!el) continue;
    // O vão é o MESMO número que o paginador usou para decidir o encaixe.
    el.style.marginTop = `${gap}px`;
    el.style.marginBottom = '0px';
    fluxo.appendChild(el);
  }
  coluna.appendChild(fluxo);

  if (dados.rodape?.length) {
    const rod = document.createElement('div');
    rod.className = 'rodape';
    rod.innerHTML = '<div class="regua"></div>' + dados.rodape.map((nt: any) => (
      `<div class="nota"><span class="badge">${esc(nt.n)}</span>`
      + `<span class="texto" data-nota="${esc(nt.n)}" data-campo="nota"`
      + ` contenteditable="true" spellcheck="false">${nt.texto}</span></div>`
    )).join('');
    coluna.appendChild(rod);
  }
}

/** `<section class="papel">` com os data-attributes comuns a toda folha. */
function novaFolha(p: Pagina): HTMLElement {
  const sec = document.createElement('section');
  sec.className = 'papel';
  sec.dataset.paridade = p.paridade;
  sec.dataset.pagina = String(p.numero);
  sec.dataset.estiloDocumento = document.documentElement.dataset.perfilDocumento || FORMATO_PAGINA.ARTBOOK;
  return sec;
}

/** Folha de página pré-textual (capa, rosto, ficha…), que traz o próprio HTML. */
function folhaPretextual(p: Pagina): HTMLElement {
  const especial = p.paginaEspecial;
  const sec = novaFolha(p);
  sec.classList.add('papel-pretextual', `papel-pretextual-${especial.id}`);
  sec.innerHTML = folioHTML(p)
    + `<article class="pagina-pretextual ${especial.classes || ''}" data-id="${esc(especial.blocoId || '')}" data-nome="Páginas pré-textuais · TG ITA" aria-label="${especial.id}">${especial.html}</article>`;
  return sec;
}

/** Folha de prancha: fundo opcional, sangria e recorte por raio. */
function folhaPrancha(p: Pagina): HTMLElement {
  const { escuro, sangrar, raio, html } = p.prancha;
  const sec = novaFolha(p);
  sec.classList.add('papel-prancha', escuro ? 'papel-prancha-escura' : 'papel-prancha-clara');
  if (sangrar) sec.classList.add('papel-prancha-sangrada');
  const proporcao = Number(raio) || RAIO_PRANCHA_PADRAO;
  sec.style.setProperty('--prancha-raio', `${(proporcao * alturaPapelMm()).toFixed(2)}mm`);
  sec.innerHTML = (escuro ? '<div class="prancha-fundo"></div>' : '')
    + (escuro || sangrar ? '' : folioHTML(p))
    + `<div class="prancha-conteudo">${html}</div>`;
  return sec;
}

/** Folha comum: fólio, mancha, capítulo e as duas colunas da grade. */
function folhaComum(p: Pagina): HTMLElement {
  const sec = novaFolha(p);
  sec.innerHTML = folioHTML(p)
    + `<div class="mancha">${p.capitulo || ''}<div class="grade">`
    + `<div class="coluna coluna-nota"></div><div class="coluna coluna-texto"></div>`
    + '</div></div>';
  preencherColuna(sec.querySelector('.coluna-nota')!, p.nota);
  preencherColuna(sec.querySelector('.coluna-texto')!, p.texto);
  return sec;
}

function folhaEmBranco(): HTMLElement {
  return folhaComum({
    numero: 1,
    paridade: 'impar',
    folio: '',
    folioSimples: '',
    nota: { itens: [], rodape: [] },
    texto: { itens: [], rodape: [] }
  });
}

/** Reserva a altura da bancada (fluxo simples e aberturas de revista), em mm. */
function reservarAlturasDaBancada(quantidade: number): void {
  const papel = alturaPapelMm();
  const altura = quantidade * papel + (quantidade - 1) * VAO_ENTRE_FOLHAS_MM;
  document.documentElement.style.setProperty('--altura-livro', `${altura}mm`);
  const aberturas = Math.ceil(quantidade / 2);
  const alturaRevista = aberturas * papel + (aberturas - 1) * VAO_ENTRE_FOLHAS_MM;
  document.documentElement.style.setProperty('--altura-revista', `${alturaRevista}mm`);
}

/**
 * Desenha as folhas paginadas no container, reproduzindo `desenharFolhas` de
 * `frontend/src/app.js` sem os efeitos colaterais globais (inserterInline,
 * marcarSelecao, pintarPiscada, etc.).
 */
function desenharFolhasNoContainer(container: HTMLElement, paginas: Pagina[]): void {
  container.innerHTML = '';
  const lista = paginas.length ? paginas : [null];
  const frag = document.createDocumentFragment();

  for (const p of lista) {
    if (!p) frag.appendChild(folhaEmBranco());
    else if (p.paginaEspecial) frag.appendChild(folhaPretextual(p));
    else if (p.prancha) frag.appendChild(folhaPrancha(p));
    else frag.appendChild(folhaComum(p));
  }

  container.appendChild(frag);
  reservarAlturasDaBancada(lista.length);
}

/**
 * Coleta as notas de rodapé das páginas, retornando Map<number, {texto,id,campo,indice}>
 * como `colherNotas` de `frontend/src/app.js`. É necessária para `criarEditor`
 * resolver qual bloco/campo receber edições vindas de notas.
 */
function colherNotas(paginas: Pagina[]): Map<number, any> {
  const mapa = new Map<number, any>();
  const porBloco = new Map<string, number[]>();
  for (const pag of paginas) {
    for (const coluna of [pag.nota, pag.texto]) {
      for (const { f } of coluna?.itens || []) {
        for (const nt of f.notas || []) {
          if (mapa.has(nt.n)) continue;
          const vistos = porBloco.get(f.id) || [];
          mapa.set(nt.n, {
            texto: nt.texto,
            id: f.id,
            campo: f.campoNota || COLUNA.TEXTO,
            indice: vistos.length,
          });
          vistos.push(nt.n);
          porBloco.set(f.id, vistos);
        }
      }
    }
  }
  return mapa;
}

export class MotorVanillaAdapter {
  #container: HTMLElement | null = null;
  #removerObservador: (() => unknown) | null = null;
  #callbacks = new Set<(evento: EventoMotor) => void>();
  #editor: { redesenharComCaret?: Function; executarRedesenho?: (callback: () => void) => void } | null = null;
  #notas = new Map<number, any>();
  #selecionarCallback: ((id: string) => void) | null = null;
  #removerKeydown: (() => void) | null = null;

  constructor() {
    // Quando `updateDados` for chamado, notificamos quem ouve o adapter.
    this.#removerObservador = st.observarDados(({ bloco, campo }) => {
      this.#callbacks.forEach((cb) => cb({ tipo: 'dados', bloco: bloco?.id ?? '', campo }));
      this.renderizar();
    });
  }

  /**
   * Inicializa o motor real com os blocos do protótipo.
   * Substitui o documento em memória (`state.doc.blocks`).
   */
  inicializar(blocosSvelte: BlocoUI[]): void {
    st.carregarDocumento({ blocks: converterBlocosParaReal(blocosSvelte) } as Parameters<typeof st.carregarDocumento>[0]);
    limparCacheDeMedidas();
    this.#emitir();
  }

  /**
   * Monta o adapter num container do DOM (gerenciado pelo Svelte).
   * @param {HTMLElement} container
   * @param {{ aoSelecionar?: (id: string) => void }} [opcoes]
   */
  montar(container: HTMLElement, { aoSelecionar = null }: { aoSelecionar?: ((id: string) => void) | null } = {}): this {
    if (!container) throw new Error('Container do motor Vanilla é obrigatório');
    this.#container = container;
    this.#selecionarCallback = aoSelecionar;
    this.sincronizarPerfilNaTela();
    this.renderizar();
    return this;
  }

  /**
   * Liga `editar.js` no container: faz o texto da folha ser editável de verdade,
   * com caret/undo preservados.
   */
  #ligarEditor() {
    this.#editor = criarEditor({
      paginas: this.#container!,
      redesenhar: () => this.renderizar(),
      notas: () => this.#notas,
      aoSelecionar: ((id: string) => {
        st.selecionar(id);
        this.#selecionarCallback?.(id);
      }) as () => void,
      aoEditar: (id: string, campo: string, valor: string) => {
        // `editar.js` já aplica o updateDados; aqui só notificamos a Svelte.
        this.#callbacks.forEach((cb) => cb({ tipo: 'editar', id, campo, valor }));
      },
    } as Parameters<typeof criarEditor>[0] & { aoEditar: (id: string, campo: string, valor: string) => void });
    this.#ligarAtalhosUndoRedo();
  }

  /** Ctrl+Z / Ctrl+Shift+Z e Ctrl+Y para desfazer/refazer no documento real. */
  #ligarAtalhosUndoRedo(): void {
    const aoKeydown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || !(e.ctrlKey || e.metaKey)) return;
      const tecla = e.key.toLowerCase();
      if (tecla === 'z' || e.code === 'KeyZ') {
        e.preventDefault();
        if (e.shiftKey) st.redo();
        else st.undo();
        this.renderizar();
      } else if (tecla === 'y' || e.code === 'KeyY') {
        e.preventDefault();
        st.redo();
        this.renderizar();
      }
    };
    document.addEventListener('keydown', aoKeydown);
    this.#removerKeydown = () => document.removeEventListener('keydown', aoKeydown);
  }

  /**
   * Desenha as páginas paginadas no container.
   */
  renderizar() {
    if (!this.#container) return;

    try {
      const resultado = paginar(st.doc, blocks) as Pagina;
      this.#notas = colherNotas(resultado.paginas);
      const desenhar = () => desenharFolhasNoContainer(this.#container!, resultado.paginas);
      if (this.#editor?.executarRedesenho) this.#editor.executarRedesenho(desenhar);
      else desenhar();
      // A edição real (editar.js) precisa re-ser ligada após redesenhar o DOM.
      if (!this.#editor) this.#ligarEditor();
    } catch (erro) {
      const mensagem = erro instanceof Error ? erro.message : String(erro);
      this.#container.innerHTML = `<p class="motor-erro">Erro na paginação: ${mensagem}</p>`;
    }
  }

  /**
   * Atualiza um campo de um bloco real e repagina.
   */
  atualizarDados(id: string | number, campo: string, valor: unknown) {
    return st.updateDados(String(id), campo, valor);
  }

  // ------------------------------------------------------------------
  // Operações do documento para a UI Svelte usar o motor como fonte
  // de verdade.
  // ------------------------------------------------------------------

  adicionarBloco(tipo: string, dados: Record<string, any> | null = null, coluna = '') {
    // Defaults do registry, como o `aoAdicionar` da paleta real.
    const iniciais = dados ?? structuredClone(registry[tipo]?.defaults ?? {});
    const id = st.addBlock(tipo, iniciais, coluna || undefined);
    this.renderizar();
    this.#emitir();
    return id;
  }

  /**
   * Paleta agrupada por categoria (ordem do `paletaPorCategoria` real), com
   * rótulo e dica de coluna por bloco — a mesma informação do `#paleta` do app.
   * No perfil TG ITA, `prancha` sai da lista, como em `ui/palette.ts`.
   */
  paleta() {
    const academico = ['tg-ita', 'tcc-unip', 'tese-ita', 'tese-unifesp'].includes(st.doc.estilo?.id);
    return paletaPorCategoria()
      .map(({ nome, tipos }) => ({
        nome,
        tipos: tipos
          .filter((tipo) => !(academico && ['prancha', 'nota-lateral'].includes(tipo)))
          .map((tipo) => ({
            tipo,
            label: registry[tipo].label,
            title: `${registry[tipo].colunaPadrao === COLUNA.NOTA ? 'Coluna de notas' : 'Coluna de leitura'}`
              + (registry[tipo].foraDoFluxo ? ' · fora do fluxo do livro' : ''),
          })),
      }))
      .filter((grupo) => grupo.tipos.length);
  }

  removerBloco(id: string | number): void {
    st.removeBlock(String(id));
    this.renderizar();
    this.#emitir();
  }

  reordenar(ids: Array<string | number>): void {
    st.reordenar(ids.map(String));
    this.renderizar();
    this.#emitir();
  }

  selecionar(id: string | number): void {
    st.selecionar(String(id));
  }

  definirColuna(id: string | number, coluna: string): void {
    st.setColuna(String(id), coluna);
    this.renderizar();
    this.#emitir();
  }

  definirPerfil(id: string): any {
    const perfil = resolverPerfil(catalogoPadrao, { id }) || catalogoPadrao[0];
    st.definirEstilo(estiloDoPerfil(perfil));
    this.#fixarPerfilNaTela(perfil);
    limparCacheDeMedidas();
    this.renderizar();
    this.#emitir();
  }

  /**
   * Replica `sincronizarPerfilDoDocumento` do app.js: resolve o `doc.estilo`
   * atual e fixa `data-perfil-documento`/`data-composicao` no <html>.
   * Necessário após montar o contêiner e após `carregarNDJSON`.
   */
  sincronizarPerfilNaTela(): any {
    const perfil = resolverPerfil(catalogoPadrao, st.doc.estilo) || catalogoPadrao[0];
    this.#fixarPerfilNaTela(perfil);
    limparCacheDeMedidas();
    return perfil;
  }

  #fixarPerfilNaTela(perfil: { id: string; composicao: string }): void {
    if (typeof document === 'undefined') return;
    document.documentElement.dataset.perfilDocumento = perfil.id;
    document.documentElement.dataset.composicao = perfil.composicao;
  }

  // ------------------------------------------------------------------
  // Persistência: o documento real é a única fonte de verdade.
  // ------------------------------------------------------------------

  /** Documento real em memória (`state.doc`). */
  documento(): typeof st.doc {
    return st.doc;
  }

  /** Projeção dos blocos reais para o modelo simplificado da UI Svelte. */
  blocosParaUI(): BlocoUI[] {
    return converterBlocosParaSvelte(st.doc.blocks as BlocoReal[]);
  }

  /**
   * Carrega um projeto NDJSON no motor real.
   * Retorna { ok, erros, migracoes }; se falhar, o doc anterior é preservado.
   */
  carregarNDJSON(texto: string): { ok: boolean; erros?: any[]; migracoes?: any } {
    const r = abrir(texto, blocks);
    if (!r.ok) return { ok: false, erros: r.erros };
    st.carregarDocumento(r.doc!);
    this.sincronizarPerfilNaTela();
    limparCacheDeMedidas();
    this.renderizar();
    this.#emitir();
    return { ok: true, migracoes: r.migracoes };
  }

  /** NDJSON canônico do documento atual (mesmo formato de persistencia.mjs). */
  serializarNDJSON() {
    return paraNDJSON(serializar(st.doc));
  }

  /**
   * Contexto de numeração (Map id → número de capítulo) exigido por gerarTeX.
   */
  ctxNumeros() {
    return (paginar(st.doc, blocks) as Pagina).numeros;
  }

  /**
   * Cria a configuração pré-textual do TG ITA, mantida separada do fluxo
   * editável pela lista. Se já existir, só seleciona a estrutura.
   */
  inserirPretextuais() {
    const existente = (st.doc.blocks as BlocoReal[]).find((b) => b.tipo === TIPO_BLOCO.PRETEXTUAIS_ITA);
    if (existente) {
      st.selecionar(existente.id);
      this.#selecionarCallback?.(existente.id);
      return existente.id;
    }
    const id = st.insertBlockAt(0, TIPO_BLOCO.PRETEXTUAIS_ITA,
      structuredClone(registry[TIPO_BLOCO.PRETEXTUAIS_ITA].defaults));
    this.renderizar();
    this.#emitir();
    return id;
  }

  /** Desmonta o container sem matar a instância compartilhada. */
  desmontar() {
    this.#container = null;
    this.#editor = null;
    this.#removerKeydown?.();
    this.#removerKeydown = null;
  }

  /** Informações do documento real (blocos, páginas, avisos, numeração). */
  info() {
    try {
      const { paginas, avisos, numeros, rotulos, citacoes } = paginar(st.doc, blocks) as Pagina;
      return {
        blocos: st.doc.blocks.length,
        paginas: paginas.length,
        avisos,
        numeros: numeros instanceof Map ? Array.from(numeros.entries()) : [],
        rotulos: rotulos instanceof Map ? Array.from(rotulos.entries()) : [],
        citacoes
      };
    } catch (erro) {
      return { erro: erro instanceof Error ? erro.message : String(erro) };
    }
  }

  #emitir() {
    for (const cb of this.#callbacks) {
      cb({ tipo: 'mudanca' });
    }
  }

  on(evento: string, callback: (evento: EventoMotor) => void): () => void {
    if (evento !== 'change') return () => {};
    this.#callbacks.add(callback);
    return () => this.#callbacks.delete(callback);
  }

  destruir() {
    this.#removerObservador?.();
    this.#removerKeydown?.();
    this.#callbacks.clear();
    this.#container = null;
    this.#editor = null;
  }
}
