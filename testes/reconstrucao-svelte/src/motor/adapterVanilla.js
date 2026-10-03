/**
 * Adaptador do motor Vanilla real para o protótipo Svelte.
 *
 * Responsabilidades:
 * 1. Usar `src/state.js` como única fonte de verdade do documento (não o modelo
 *    simplificado do protótipo).
 * 2. Chamar `src/paginar.js` e `src/blocks/registry.js` para obter a distribuição
 *    real das páginas.
 * 3. Renderizar a folha real dentro de um container Svelte, reproduzindo o
 *    desenho de `src/app.js` (desenharFolhas + preencherColuna) em versão mínima.
 * 4. Permitir edição de campos via `state.updateDados` e repaginar.
 *
 * Limitações desta fase:
 * - O desenho segue o layout real, mas ainda não incorpora `editar.js`,
 *   caret/undo colaborativo, notas de rodapé editáveis ou seleção de bloco.
 * - A visualização é fiel na estrutura (folhas, colunas, blocos HTML reais),
 *   mas não em efeitos visuais avançados (piscada, zoom, cursor de colaboração).
 */
import * as st from '../../../../frontend/src/state.js';
import { blocks, paletaPorCategoria } from '../../../../frontend/src/blocks/registry.js';
import { COLUNA } from '../../../../frontend/src/constants.js';
import { paginar, limparCacheDeMedidas } from '../../../../frontend/src/paginar.js';
import { esc } from '../../../../frontend/src/esc.js';
import { criarEditor } from '../../../../frontend/src/editar.js';
import { abrir, serializar, paraNDJSON } from '../../../../frontend/src/projeto.mjs';
import { catalogoPadrao, resolverPerfil, estiloDoPerfil } from '../../../../frontend/src/perfis/documento.mjs';
import '../../../../frontend/css/artbook.css';

/**
 * Converte blocos do modelo simplificado do protótipo Svelte para o formato
 * real de `src/state.js` ({ id, tipo, dados, coluna }).
 */
export function converterBlocosParaReal(blocosSvelte) {
  return blocosSvelte.map((b) => {
    const { tipo, id, ...campos } = b;
    const dados = { ...campos };
    const bloco = { id: String(id), tipo, dados };
    if (b.coluna) bloco.coluna = b.coluna;
    return bloco;
  });
}

/**
 * Projeção inversa: blocos reais → modelo simplificado do protótipo.
 * É fiel porque o modelo simples apenas "espalha" `dados` no topo; não serve
 * para compor a árvore real, mas mantém a UI Svelte mostrando o que está no doc.
 */
export function converterBlocosParaSvelte(blocosReais) {
  return blocosReais.map((b) => ({
    id: b.id,
    tipo: b.tipo,
    ...(b.dados || {}),
    ...(b.coluna ? { coluna: b.coluna } : {})
  }));
}

function folioHTML(p) {
  return `<div class="folio" aria-hidden="true"><div class="regua"></div>`
    + `<div class="numero"><span class="revista">${esc(p.folio)}</span>`
    + `<span class="simples">${esc(p.folioSimples)}</span></div></div>`;
}

/**
 * Preenche uma coluna do livro (texto ou nota) com os itens do paginador.
 * Reproduz `preencherColuna` de `src/app.js`.
 */
function preencherColuna(coluna, dados) {
  if (!dados || !dados.itens.length) return;
  const fluxo = document.createElement('div');
  fluxo.className = 'fluxo';
  for (const { f, gap } of dados.itens) {
    const tpl = document.createElement('template');
    tpl.innerHTML = f.html.trim();
    const el = tpl.content.firstElementChild;
    if (!el) continue;
    // O vão é o MESMO número que o paginador usou para decidir o encaixe.
    el.style.marginTop = `${gap}px`;
    el.style.marginBottom = '0px';
    fluxo.appendChild(el);
  }
  coluna.appendChild(fluxo);

  if (dados.rodape && dados.rodape.length) {
    const rod = document.createElement('div');
    rod.className = 'rodape';
    rod.innerHTML = '<div class="regua"></div>' + dados.rodape.map((nt) => (
      `<div class="nota"><span class="badge">${esc(nt.n)}</span>`
      + `<span class="texto" data-nota="${esc(nt.n)}" data-campo="nota"`
      + ` contenteditable="true" spellcheck="false">${nt.texto}</span></div>`
    )).join('');
    coluna.appendChild(rod);
  }
}

/**
 * Desenha as folhas paginadas no container, reproduzindo `desenharFolhas` de
 * `src/app.js` sem os efeitos colaterais globais (inserterInline, marcarSelecao,
 * pintarPiscada, etc.).
 */
function desenharFolhasNoContainer(container, paginas) {
  container.innerHTML = '';
  const frag = document.createDocumentFragment();

  const emBranco = paginas.length === 0;
  const lista = emBranco
    ? [{ numero: 1, paridade: 'impar', folio: '', folioSimples: '',
         nota: { itens: [], rodape: [] }, texto: { itens: [], rodape: [] } }]
    : paginas;

  for (const p of lista) {
    const sec = document.createElement('section');
    sec.className = 'papel';
    sec.dataset.paridade = p.paridade;
    sec.dataset.pagina = String(p.numero);
    sec.dataset.estiloDocumento = document.documentElement.dataset.perfilDocumento || 'artbook';

    if (p.paginaEspecial) {
      sec.classList.add('papel-pretextual', `papel-pretextual-${p.paginaEspecial.id}`);
      sec.innerHTML = folioHTML(p)
        + `<article class="pagina-pretextual ${p.paginaEspecial.classes || ''}" data-id="${esc(p.paginaEspecial.blocoId || '')}" data-nome="Páginas pré-textuais · TG ITA" aria-label="${p.paginaEspecial.id}">${p.paginaEspecial.html}</article>`;
      frag.appendChild(sec);
      continue;
    }

    if (p.prancha) {
      sec.classList.add('papel-prancha');
      const escura = p.prancha.escuro;
      sec.classList.add(escura ? 'papel-prancha-escura' : 'papel-prancha-clara');
      if (p.prancha.sangrar) sec.classList.add('papel-prancha-sangrada');
      const raio = Number(p.prancha.raio) || 0.62;
      const alturaPapelMm = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--papel-h')) || 240;
      sec.style.setProperty('--prancha-raio', `${(raio * alturaPapelMm).toFixed(2)}mm`);
      sec.innerHTML = (escura ? '<div class="prancha-fundo"></div>' : '')
        + (escura || p.prancha.sangrar ? '' : folioHTML(p))
        + `<div class="prancha-conteudo">${p.prancha.html}</div>`;
      frag.appendChild(sec);
      continue;
    }

    sec.innerHTML = folioHTML(p)
      + `<div class="mancha">${p.capitulo || ''}<div class="grade">`
      + `<div class="coluna coluna-nota"></div><div class="coluna coluna-texto"></div>`
      + '</div></div>';
    preencherColuna(sec.querySelector('.coluna-nota'), p.nota);
    preencherColuna(sec.querySelector('.coluna-texto'), p.texto);
    frag.appendChild(sec);
  }

  container.appendChild(frag);

  // A lupa reserva a altura do fluxo simples e das aberturas de revista.
  const vao = 8; // mm entre folhas (igual ao .paginas .papel do artbook.css)
  const alturaPapelMm = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--papel-h')) || 240;
  const altura = lista.length * alturaPapelMm + (lista.length - 1) * vao;
  document.documentElement.style.setProperty('--altura-livro', `${altura}mm`);
  const aberturas = Math.ceil(lista.length / 2);
  const alturaRevista = aberturas * alturaPapelMm + (aberturas - 1) * vao;
  document.documentElement.style.setProperty('--altura-revista', `${alturaRevista}mm`);
}

/**
 * Renderiza uma página de resumo quando não há blocos (para diagnóstico/teste).
 */
function renderizarPaginas(container, { paginas, avisos }) {
  container.innerHTML = '';

  if (!paginas.length) {
    container.innerHTML = '<p class="motor-aviso">Documento vazio.</p>';
    return;
  }

  const frag = document.createDocumentFragment();

  paginas.forEach((pag, i) => {
    const sec = document.createElement('section');
    sec.className = 'motor-pagina';
    sec.dataset.pagina = String(pag.numero || i + 1);

    const titulo = document.createElement('h4');
    titulo.className = 'motor-pagina-titulo';
    titulo.textContent = `Página ${pag.numero || i + 1}`;
    sec.appendChild(titulo);

    const grade = document.createElement('div');
    grade.className = 'motor-grade';

    const colTexto = document.createElement('div');
    colTexto.className = 'motor-coluna motor-coluna-texto';
    (pag.texto?.itens || []).forEach(({ f }) => {
      colTexto.appendChild(criarNoBloco(f));
    });

    const colNota = document.createElement('div');
    colNota.className = 'motor-coluna motor-coluna-nota';
    (pag.nota?.itens || []).forEach(({ f }) => {
      colNota.appendChild(criarNoBloco(f));
    });

    grade.appendChild(colTexto);
    grade.appendChild(colNota);
    sec.appendChild(grade);
    frag.appendChild(sec);
  });

  container.appendChild(frag);

  if (avisos.length) {
    const ul = document.createElement('ul');
    ul.className = 'motor-avisos';
    avisos.forEach((aviso) => {
      const li = document.createElement('li');
      li.textContent = aviso;
      ul.appendChild(li);
    });
    container.appendChild(ul);
  }
}

function criarNoBloco(fatia) {
  const div = document.createElement('div');
  div.className = `motor-bloco motor-bloco-${fatia.tipo}`;
  div.dataset.id = fatia.id;
  div.dataset.tipo = fatia.tipo;
  div.dataset.campo = fatia.campoNota || 'texto';
  div.textContent = `${fatia.nome || fatia.tipo} (${fatia.id})`;
  return div;
}

/**
 * Coleta as notas de rodapé das páginas, retornando Map<number, {texto,id,campo,indice}>
 * como `colherNotas` de `src/app.js`. É necessária para `criarEditor` resolver
 * qual bloco/campo receber edições vindas de notas.
 */
function colherNotas(paginas) {
  const mapa = new Map();
  const porBloco = new Map();
  for (const pag of paginas) {
    for (const coluna of [pag.nota, pag.texto]) {
      for (const { f } of coluna.itens) {
        for (const nt of f.notas || []) {
          if (mapa.has(nt.n)) continue;
          const vistos = porBloco.get(f.id) || [];
          mapa.set(nt.n, {
            texto: nt.texto,
            id: f.id,
            campo: f.campoNota || 'texto',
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
  #container = null;
  #removerObservador = null;
  #callbacks = new Set();
  #modoRender = 'folha'; // 'folha' | 'resumo'
  #editor = null;
  #notas = new Map();
  #selecionarCallback = null;
  #removerKeydown = null;

  constructor() {
    // Quando `updateDados` for chamado, notificamos quem ouve o adapter.
    this.#removerObservador = st.observarDados(({ bloco, campo }) => {
      this.#callbacks.forEach((cb) => cb({ tipo: 'dados', bloco, campo }));
      this.renderizar();
    });
  }

  /**
   * Inicializa o motor real com os blocos do protótipo.
   * Substitui o documento em memória (`state.doc.blocks`).
   */
  inicializar(blocosSvelte) {
    const blocosReais = converterBlocosParaReal(blocosSvelte);
    st.carregarDocumento({ blocks: blocosReais });
    limparCacheDeMedidas();
    this.#emitir();
  }

  /**
   * Monta o adapter num container do DOM (gerenciado pelo Svelte).
   * @param {HTMLElement} container
   * @param {{ modoRender?: 'folha'|'resumo', aoSelecionar?: (id: string) => void }} [opcoes]
   */
  montar(container, { modoRender = 'folha', aoSelecionar = null } = {}) {
    if (!container) throw new Error('Container do motor Vanilla é obrigatório');
    this.#container = container;
    this.#modoRender = modoRender;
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
      paginas: this.#container,
      redesenhar: () => this.renderizar(),
      notas: () => this.#notas,
      aoSelecionar: (id) => {
        st.selecionar(id);
        this.#selecionarCallback?.(id);
      },
      aoEditar: (id, campo, valor) => {
        // `editar.js` já aplica o updateDados; aqui só notificamos a Svelte.
        this.#callbacks.forEach((cb) => cb({ tipo: 'editar', id, campo, valor }));
      },
    });

    // Ctrl+Z / Ctrl+Y para desfazer/refazer no documento real.
    const aoKeydown = (e) => {
      const mod = e.ctrlKey || e.metaKey;
      if (!mod) return;
      if (e.key === 'z' || e.key === 'Z') {
        e.preventDefault();
        if (e.shiftKey) st.redo();
        else st.undo();
        this.renderizar();
      } else if (e.key === 'y' || e.key === 'Y') {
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
      const resultado = paginar(st.doc, blocks);
      this.#notas = colherNotas(resultado.paginas);
      if (this.#modoRender === 'folha') {
        desenharFolhasNoContainer(this.#container, resultado.paginas);
      } else {
        renderizarPaginas(this.#container, resultado);
      }
      // A edição real (editar.js) precisa re-ser ligada após redesenhar o DOM.
      if (this.#modoRender === 'folha' && !this.#editor) {
        this.#ligarEditor();
      }
    } catch (erro) {
      this.#container.innerHTML = `<p class="motor-erro">Erro na paginação: ${erro.message}</p>`;
    }
  }

  /**
   * Atualiza um campo de um bloco real e repagina.
   */
  atualizarDados(id, campo, valor) {
    return st.updateDados(String(id), campo, valor);
  }

  // ------------------------------------------------------------------
  // Operações do documento para a UI Svelte usar o motor como fonte
  // de verdade.
  // ------------------------------------------------------------------

  adicionarBloco(tipo, dados = null, coluna = '') {
    // Defaults do registry, como o `aoAdicionar` da paleta real.
    const iniciais = dados ?? structuredClone(blocks[tipo]?.defaults ?? {});
    const id = st.addBlock(tipo, iniciais, coluna || undefined);
    this.renderizar();
    this.#emitir();
    return id;
  }

  /**
   * Paleta agrupada por categoria (ordem do `paletaPorCategoria` real), com
   * rótulo e dica de coluna por bloco — a mesma informação do `#paleta` do app.
   * No perfil TG ITA, `prancha` sai da lista, como em `palette.js`.
   */
  paleta() {
    const ita = st.doc.estilo?.id === 'tg-ita';
    return paletaPorCategoria()
      .map(({ nome, tipos }) => ({
        nome,
        tipos: tipos
          .filter((tipo) => !(ita && tipo === 'prancha'))
          .map((tipo) => ({
            tipo,
            label: blocks[tipo].label,
            title: `${blocks[tipo].colunaPadrao === COLUNA.NOTA ? 'Coluna de notas' : 'Coluna de leitura'}`
              + (blocks[tipo].foraDoFluxo ? ' · fora do fluxo do livro' : ''),
          })),
      }))
      .filter((grupo) => grupo.tipos.length);
  }

  removerBloco(id) {
    st.removeBlock(String(id));
    this.renderizar();
    this.#emitir();
  }

  reordenar(ids) {
    st.reordenar(ids.map(String));
    this.renderizar();
    this.#emitir();
  }

  selecionar(id) {
    st.selecionar(String(id));
  }

  definirColuna(id, coluna) {
    st.setColuna(String(id), coluna);
    this.renderizar();
    this.#emitir();
  }

  definirPerfil(id) {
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
  sincronizarPerfilNaTela() {
    const perfil = resolverPerfil(catalogoPadrao, st.doc.estilo) || catalogoPadrao[0];
    this.#fixarPerfilNaTela(perfil);
    limparCacheDeMedidas();
    return perfil;
  }

  #fixarPerfilNaTela(perfil) {
    if (typeof document === 'undefined') return;
    document.documentElement.dataset.perfilDocumento = perfil.id;
    document.documentElement.dataset.composicao = perfil.composicao;
  }

  // ------------------------------------------------------------------
  // Persistência (Etapa E): o documento real é a única fonte de verdade.
  // ------------------------------------------------------------------

  /** Documento real em memória (`state.doc`). */
  documento() {
    return st.doc;
  }

  /** Projeção dos blocos reais para o modelo simplificado da UI Svelte. */
  blocosParaUI() {
    return converterBlocosParaSvelte(st.doc.blocks);
  }

  /**
   * Carrega um projeto NDJSON no motor real.
   * Retorna { ok, erros, migracoes }; se falhar, o doc anterior é preservado.
   */
  carregarNDJSON(texto) {
    const r = abrir(texto, blocks);
    if (!r.ok) return { ok: false, erros: r.erros };
    st.carregarDocumento(r.doc);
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
    return paginar(st.doc, blocks).numeros;
  }

  /**
   * Insere a estrutura pré-textual do TG ITA no início do documento, como o
   * `aoInserirPretextuais` do app.js. Se já existir, só seleciona o bloco.
   */
  inserirPretextuais() {
    const existente = st.doc.blocks.find((b) => b.tipo === 'pretextuais-ita');
    if (existente) {
      st.selecionar(existente.id);
      this.#selecionarCallback?.(existente.id);
      return existente.id;
    }
    const id = st.insertBlockAt(0, 'pretextuais-ita',
      structuredClone(blocks['pretextuais-ita'].defaults));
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

  /**
   * Retorna informações do documento real.
   */
  info() {
    try {
      const { paginas, avisos, numeros, rotulos, citacoes } = paginar(st.doc, blocks);
      return {
        blocos: st.doc.blocks.length,
        paginas: paginas.length,
        avisos,
        numeros: numeros instanceof Map ? Array.from(numeros.entries()) : [],
        rotulos: rotulos instanceof Map ? Array.from(rotulos.entries()) : [],
        citacoes
      };
    } catch (erro) {
      return { erro: erro.message };
    }
  }

  #emitir(extra = {}) {
    for (const cb of this.#callbacks) {
      cb({ tipo: 'mudanca', ...extra });
    }
  }

  on(evento, callback) {
    if (evento === 'change') this.#callbacks.add(callback);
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
