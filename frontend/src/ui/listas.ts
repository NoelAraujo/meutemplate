// filepath: web/src/ui/listas.ts
// ============================================================================
// AS DUAS LISTAS DA BARRA — blocos do fluxo do livro e referências.
//
// As referências ficam SEPARADAS porque não caem no meio do texto: viram a
// página de Referências no fim. As duas listas respondem igual (selecionar,
// mover, duplicar, excluir, arrastar), então compartilham o mesmo código.
//
// A lista do fluxo sai AGRUPADA POR PÁGINA: um cabeçalho "Página 03" e, embaixo,
// os blocos que começam nela. As páginas são do paginador, não do usuário:
// arrastar um bloco para o grupo de outra página só muda a ordem dele no livro,
// e o próximo desenho refaz os grupos com as páginas novas.
//
// A PRANCHA mostra as CÉLULAS dela numa sublista indentada (uma linha por linha
// da prancha), e é por ali que o autor arrasta:
//   * uma Figura ou um Programa do fluxo PARA DENTRO da prancha (a célula entra
//     na posição em que foi solta e a prancha sobe a escada de mosaicos se o
//     modelo não comportar mais figuras — ver `modeloParaFiguras`);
//   * uma célula PARA FORA, que vira bloco do fluxo no lugar em que foi solta
//     (uma linha "figura e código" vira dois blocos: um de cada);
//   * uma célula de uma prancha PARA OUTRA;
//   * e as células ENTRE SI, para trocar a ordem dentro da prancha.
//
// O que este módulo NÃO faz sozinho, e por isso recebe pronto:
//   * a numeração atual dos blocos e as páginas (vêm do paginador, mudam a
//     cada desenho);
//   * quais referências estão citadas (é conta de domínio, não de tela);
//   * redesenhar e destacar na folha (são do app, não da lista).
// O estado do documento ele acessa direto pelo `state.js` — é o dono dele.
// ============================================================================

import { medir, registrar } from '../perf.mts';
import Sortable from '../../vendor/sortable/sortable.esm.js';
import * as st from '../state.ts';
import { blocks } from '../blocks/registry.ts';
import { esc } from '../esc.ts';
import { textoSimples } from '../inline.ts';
import { TIPO_BLOCO, TIPO_LINHA_PRANCHA } from '../constants.ts';
import {
  ROTULO_PAPEL, blocoVisivel, materialDoDocumento, nomeDoGrupo, papelDoBloco,
} from '../material.mts';
import {
  blocosDaLinha, linhaDoBloco, linhasComFigura, modeloParaFiguras, tipoDaLinha,
  type LinhaPrancha,
} from '../blocks/prancha.mts';
import { agruparPorPagina, idParaPaginas, type GrupoDePagina, type PaginaPaginada } from './paginas-dos-blocos.mts';
import { geradorPosTextual } from '../perfis/paginas-pos-textuais.mts';
import { esquemaPosTextual } from '../perfis/pos-textuais.mts';

/** A seta de abrir/fechar de uma linha com filhos. */
const SETA_DA_LINHA = '<button type="button" class="chev" aria-expanded="false" '
  + 'aria-label="Abrir ou fechar" title="Abrir ou fechar"></button>';

/** Os botões de ação de uma linha (bloco, capítulo ou seção — é o mesmo). */
const ACOES_DA_LINHA = '<span class="acoes">'
  + '<button class="icone" data-act="dup"  title="Duplicar">⎘</button>'
  + '<button class="icone" data-act="del"  title="Excluir">✕</button>'
  + '</span>';

/** O destino pós-textual que um bloco declara nos próprios dados. */
export interface PosTextualDoBloco {
  id?: string;
  campo?: string;
  grupo?: string;
  letra?: string;
  tipoElemento?: string;
  marcador?: boolean;
}

/** Os dados de um bloco, com os campos que a lista lê. */
export interface DadosDaLista {
  linhas?: LinhaPrancha[];
  modelo?: unknown;
  chave?: unknown;
  temApendice?: unknown;
  temAnexo?: unknown;
  _posTextual?: PosTextualDoBloco | null;
  [campo: string]: unknown;
}

/** O bloco como a lista o vê (o `state.js` ainda é JS). */
export interface BlocoDaLista {
  id: string;
  tipo: string;
  dados: DadosDaLista;
}

/** A célula escolhida no painel (prancha + linha + tipo). */
export interface CelulaEscolhida {
  id: string;
  linha: string;
  tipo: string | null;
}

/** A numeração do paginador, por chave de quadro. */
type Numeros = Map<string, unknown>;

/** O contexto que desce para os resumos dos blocos. */
interface Ctx {
  numeros: Numeros;
}

/** O que a lista lê da definição de um bloco (o catálogo é montado de módulos). */
interface DefinicaoDaLista {
  label: string;
  foraDoFluxo?: unknown;
  resumo?: (b: BlocoDaLista | undefined, ctx: Ctx) => string;
}

/** Acesso indexado ao catálogo: o tipo de cada entrada vem do módulo do bloco. */
const definicao = (tipo: string): DefinicaoDaLista | undefined =>
  (blocks as Record<string, DefinicaoDaLista | undefined>)[tipo];

/** O plano do arrasto: o documento que a árvore do DOM representa agora. */
export interface PlanoDaArvore {
  blocks: BlocoDaLista[];
  celula: CelulaEscolhida | null;
  selecao: string | null;
  seguir: string | null;
}

export interface OpcoesDasListas {
  /** Lista dos blocos do fluxo. */
  elLista: HTMLElement;
  /** Lista das referências. */
  elListaRefs: HTMLElement;
  /** Numeração atual (do paginador). */
  numeros: () => Numeros;
  /** Páginas do último desenho (do paginador). */
  paginas: () => PaginaPaginada[] | null | undefined;
  /** Referências que entram na lista. */
  referenciasCitadas: () => Array<{ chave?: unknown }>;
  /** Célula escolhida no painel (do app). */
  celulaAtual: () => CelulaEscolhida | null | undefined;
  redesenhar: (opcoes?: { inspetor?: boolean }) => void;
  /** Desenha as folhas durante o arrasto (`seguir` = o bloco que a vista acompanha). */
  previsualizarDocumento: (blocos: BlocoDaLista[], opcoes?: { seguir: string | null }) => void;
  /** Realce na folha. */
  destacar: (id: string | null) => void;
  destacarArrasto?: (id: string | null, linha?: string | null) => void;
  /** Rola a folha até a página. */
  irParaPagina: (numero: number) => void;
  /** Escolhe a célula clicada na lista (o app abre o painel dela). */
  selecionarCelula: (id: string, linha: string | null, tipo: string | null) => void;
  aoMudarEstrutura?: () => void;
}

/** O que os callbacks do Sortable (vendor) entregam. */
interface EventoDoSortable {
  item: HTMLElement;
  from: HTMLElement;
  to: HTMLElement;
  oldIndex?: number;
  newIndex?: number;
}

/** As opções comuns do arrasto, guardadas para religar as listas a cada desenho. */
interface OpcoesDeArrasto {
  onStart: (e: EventoDoSortable) => void;
  onChange: (e: EventoDoSortable) => void;
  onEnd: (e: EventoDoSortable) => void;
  [opcao: string]: unknown;
}

interface SortableCriado {
  destroy(): void;
}

export function criarListasDeBlocos({
  elLista, elListaRefs, numeros, paginas, referenciasCitadas, celulaAtual, redesenhar,
  previsualizarDocumento, destacar, destacarArrasto = () => {}, irParaPagina, selecionarCelula,
  aoMudarEstrutura = () => {},
}: OpcoesDasListas): { desenhar: () => void; atualizarSelecao: () => void; ligarArrasto: () => void; estaArrastando: () => boolean } {
  // Um arrasto termina com um clique; sem esta trava o bloco seria selecionado
  // logo depois de solto, e o clique poderia cair num botão da linha.
  let arrastouRecentemente = false;
  /** Um arrasto está em andamento (o app consulta para não redesenhar no meio). */
  let arrastando = false;
  /** As listas de cada página são recriadas a cada desenho, e o Sortable junto. */
  let opcoesDoArrasto: OpcoesDeArrasto | null = null;
  let sortablesDasListas: SortableCriado[] = [];
  let arrastoDasListasLigado = false;
  let filaArrasto: HTMLElement[] = [];
  let aquecimentoArrastoId: number | null = null;
  let aquecimentoUsaIdle = false;
  let previaArrastoTimer: number | undefined;
  let alvoArrastoAtual: Element | null = null;
  /** Os blocos do fluxo do ÚLTIMO desenho, por id (o cabeçalho consulta aqui). */
  let porIdDoFluxo = new Map<string, BlocoDaLista>();
  let selecaoCentralizada: string | null = null;

  // --- O estado do abrir/fechar da árvore -------------------------------------
  // Quatro motivos para uma linha de grupo estar aberta — e só UM deles pinta:
  //   fixados  — o autor fixou pela seta. Pinta de acento (foi escolha dele).
  //   hover    — só porque o cursor está em cima; sair de cima fecha.
  //   contexto — o caminho até o bloco que mudou ou está selecionado. NÃO
  //              pinta: o destaque é do bloco, e acender o capítulo e a seção
  //              junto embaralha a leitura de onde ele caiu.
  //   pousando — a árvore inteira aberta, enquanto um bloco está na mão (e
  //              depois de soltar, até o mouse sair do painel).
  const fixados = new Set<string>();
  const hover = new Set<string>();
  const contexto = new Set<string>();
  const pousando = new Set<string>();
  let destacadoTimer: number | undefined;
  // Toque não tem hover: com o dedo, um nível só abre e fecha pela seta, e o
  // mouse emulado depois do toque (mouseover/mouseout) não pode mexer na árvore.
  let ultimoPonteiro = 'mouse';
  const porToque = (): boolean => ultimoPonteiro === 'touch';

  /**
   * Desenha as DUAS listas: os blocos do fluxo do livro (na ordem do livro) e,
   * separadas, as referências.
   */
  /**
   * Como cada grupo de página era ao nascer (antes de qualquer estado de abrir,
   * fechar ou selecionar). Grupo novo com a mesma marcação de um que já está na
   * tela é o MESMO grupo: o nó fica, e o navegador não refaz o layout de
   * centenas de linhas a cada edição. O estado vivo (aberto, fixado, selecionado)
   * é reposto logo depois pelos mesmos passos de sempre.
   */
  let marcacaoDeNascenca = new WeakMap<Element, string>();
  /** Os grupos que o último desenho criou (os demais são os que já estavam na tela). */
  let gruposNovos: HTMLElement[] = [];

  function reconciliarGrupos(frag: DocumentFragment): void {
    const novos = [...frag.children] as HTMLElement[];
    const antigos = new Map<string, Element[]>();
    for (const filho of elLista.children) {
      const marca = marcacaoDeNascenca.get(filho);
      if (marca !== undefined) (antigos.get(marca) ?? antigos.set(marca, []).get(marca)!).push(filho);
    }
    gruposNovos = [];
    const desejados = novos.map((grupo) => {
      const marca = grupo.outerHTML;
      const velho = antigos.get(marca)?.shift();
      if (velho) return velho;
      marcacaoDeNascenca.set(grupo, marca);
      gruposNovos.push(grupo);
      return grupo;
    });
    const manter = new Set<Node>(desejados);
    for (const filho of [...elLista.children]) if (!manter.has(filho)) filho.remove();
    let cursor: Element | null = elLista.firstElementChild;
    for (const grupo of desejados) {
      if (cursor === grupo) { cursor = cursor.nextElementSibling; continue; }
      elLista.insertBefore(grupo, cursor);
    }
    atualizarSelecao();
  }

  function desenhar(): void {
    medir('lista.desenhar(total)', desenharSemMedida);
  }

  function desenharSemMedida(): void {
    // Trocar as listas no meio de um arrasto tiraria do Sortable a linha que
    // está na mão dele. Ao soltar, o `onEnd` redesenha tudo.
    if (arrastando) return;
    const ctx: Ctx = { numeros: numeros() };
    const citadas = medir('lista.referenciasCitadas', () => new Set(referenciasCitadas().map((r) => r.chave)));
    const perfilAtivo = st.doc.estilo?.id ?? '';
    const tiposPretextuais = new Set<string>([
      TIPO_BLOCO.PRETEXTUAIS_ITA, TIPO_BLOCO.PRETEXTUAIS_UNIP, TIPO_BLOCO.PRETEXTUAIS_UNIFESP,
    ]);
    const tPrep = performance.now();
    const todosDoDocumento: BlocoDaLista[] = st.doc.blocks;
    const todosPretextuais = todosDoDocumento.filter((b) => tiposPretextuais.has(b.tipo));
    const idsPretextuais = new Set(todosPretextuais.map((b) => b.id));
    const todosDoFluxo = todosDoDocumento.filter((b) => {
      const def = definicao(b.tipo);
      return !!def && !def.foraDoFluxo && !idsPretextuais.has(b.id);
    });
    const doFluxo = todosDoFluxo.filter((b) => !b.dados?._posTextual);
    const posTextuais = todosDoFluxo.filter((b) => b.dados?._posTextual && !b.dados._posTextual.marcador);
    const deFora = todosDoDocumento.filter((b) => {
      const def = definicao(b.tipo);
      return !!def && !!def.foraDoFluxo && !idsPretextuais.has(b.id);
    });

    // Os blocos pós-textuais são desenhados em grupos próprios abaixo, mas
    // usam o mesmo renderer de linha que os blocos do fluxo principal.
    porIdDoFluxo = new Map(todosDoFluxo.map((b) => [b.id, b]));
    const grupos = agruparPorPagina(doFluxo.map(b => b.id), idParaPaginas(paginas()));
    registrar('lista.preparo(filtros+grupos)', performance.now() - tPrep);
    // A árvore nasce RECOLHIDA e reabre só o que os conjuntos guardam, então o
    // documento encolhe e cresce no mesmo desenho: sem a fotografia da rolagem
    // a vista voltaria sempre ao topo.
    const scroller = elLista.closest('.painel');
    const rolagem = medir('lista.lerScrollTop(layout)', () => scroller?.scrollTop ?? 0);
    const frag = document.createDocumentFragment();
    // Os apêndices e anexos NÃO se criam daqui: quem cria é a paleta (aba
    // Inserir), onde estão todos os outros elementos. Este painel é a ÁRVORE do
    // que já existe — e os grupos abaixo (APÊNDICE A, ANEXO A…) já dizem onde
    // cada elemento está e em que página.
    let ordem = 0;
    const linhasDe = (grupo: GrupoDePagina): HTMLLIElement[] =>
      grupo.ids.map((id) => linhaDeBloco({ b: porIdDoFluxo.get(id), ordem: ++ordem, ctx, citadas }));
    const noDeSecao = (secao: { id: string; paginas: GrupoDePagina[] }): HTMLLIElement => {
      const li = linhaDeCabecalho(secao.id, 'sec', ctx);
      const ol = li.querySelector<HTMLElement>('.filhos > ol')!;
      for (const grupo of secao.paginas) ol.appendChild(grupoDePagina(grupo.pagina, linhasDe(grupo)));
      return li;
    };
    const noDeCapitulo = (cap: { id: string; avulsas: GrupoDePagina[]; secoes: { id: string; paginas: GrupoDePagina[] }[] }): HTMLLIElement => {
      const li = linhaDeCabecalho(cap.id, 'cap', ctx);
      const ol = li.querySelector<HTMLElement>('.filhos > ol')!;
      for (const grupo of cap.avulsas) ol.appendChild(grupoDePagina(grupo.pagina, linhasDe(grupo)));
      for (const secao of cap.secoes) ol.appendChild(noDeSecao(secao));
      return li;
    };
    for (const grupo of arvore.soltos) frag.appendChild(grupoDePagina(grupo.pagina, linhasDe(grupo)));
    for (const secao of arvore.secoesSoltas) frag.appendChild(noDeSecao(secao));
    for (const cap of arvore.capitulos) frag.appendChild(noDeCapitulo(cap));
    // Os grupos pós-textuais da árvore saem do ESQUEMA do perfil, e não de um
    // `if (unip)`: enquanto o gate era o perfil, o ITA (que tem apêndice) e a USP
    // não mostravam os grupos — o autor não via onde o apêndice estava nem tinha
    // onde soltar um bloco dentro dele.
    const esquemaPos = esquemaPosTextual(perfilAtivo);
    const ancoraPos = esquemaPos ? todosPretextuais.find((b) => b.tipo === esquemaPos.bloco) : undefined;
    const gerarPosTextuais = geradorPosTextual(perfilAtivo);
    if (esquemaPos && ancoraPos && gerarPosTextuais) {
      const estrutura = ancoraPos;
      const mapaPaginas = idParaPaginas(paginas());
      const elementosPosTextuais = gerarPosTextuais({
        id: estrutura.id, dados: estrutura.dados, blocos: st.doc.blocks, incluirDesativados: true,
      }) || [];
      for (const pos of elementosPosTextuais) {
        const pertencentes = posTextuais.filter((b) => {
          const destino = b.dados._posTextual!;
          return (destino.grupo || (destino.campo === 'conteudoApendice' ? esquemaPos.apendice : esquemaPos.anexo)) === pos.grupo;
        });
        const paginasDaSecao = new Map<number | null | undefined, boolean>();
        for (const pagina of paginas() || []) {
          let pertence = pagina.capituloId === pos.id;
          for (const coluna of [pagina.nota, pagina.texto]) {
            for (const item of coluna?.itens || []) {
              const id = item?.f?.base?.id ?? item?.f?.id;
              const bloco = id ? st.blocoPorId(id) as BlocoDaLista | null : null;
              if (bloco?.dados?._posTextual?.grupo === pos.grupo || id === pos.id) pertence = true;
            }
          }
          if (pertence) paginasDaSecao.set(pagina.numero, true);
        }
        const paginasDosBlocos = [...new Set(pertencentes
          .map((b) => mapaPaginas.get(b.id)).filter(Number.isFinite))];
        for (const pagina of paginasDosBlocos) paginasDaSecao.set(pagina, true);
        if (!paginasDaSecao.size) paginasDaSecao.set(null, true);
        const marker = pos.tituloDireto ? null : st.blocoPorId(pos.blocoId) as BlocoDaLista | null;
        const ativo = pos.tipoElemento === 'apendice' ? estrutura.dados.temApendice : estrutura.dados.temAnexo;
        const label = `${pos.titulo}${ativo ? '' : ' · desativado'}`;
        for (const pagina of paginasDaSecao.keys()) {
          const ids = pertencentes.filter((b) => pagina === null || mapaPaginas.get(b.id) === pagina).map((b) => b.id);
          frag.appendChild(grupoDePagina(pagina, linhasDe({ pagina: pagina ?? null, ids }), {
            // A UNIFESP identifica por NÚMERO (`numero`), os outros por `letra`.
            posTextual: { id: estrutura.id, campo: pos.campo as string | undefined, grupo: pos.grupo, letra: (pos.letra ?? pos.numero) as string | undefined,
              tipoElemento: pos.tipoElemento, marcadorId: marker?.id },
            titulo: `${label}${pagina ? ` · página ${String(pagina).padStart(2, '0')}` : ''}`,
          }));
        }
      }
    }
    medir('lista.reconciliar', () => reconciliarGrupos(frag));
    cancelarAquecimentoArrasto();
    alvoArrastoAtual = null;
    medir('lista.sortable.destroy', () => sortablesDasListas.forEach((s) => s.destroy()));
    sortablesDasListas = [];
    filaArrasto = [];
    arrastoDasListasLigado = false;

    // A árvore foi recriada recolhida; os conjuntos reabrem o que sobreviveu.
    // SEM ANIMAÇÃO: quem chamou mede posições logo em seguida (o
    // `garantirVisivel` depois de soltar cairia num documento que ainda ia
    // crescer, e a rolagem erraria por milhares de pixels).
    const semAnimar = [...gruposNovos];
    const doSelecionado = elLista.querySelector('li[aria-selected="true"]')?.closest('li.nivel');
    if (doSelecionado) semAnimar.push(doSelecionado as HTMLElement);
    for (const g of semAnimar) g.classList.add('sem-animacao');
    // As chaves que morreram no redesenho (o primeiro bloco da página mudou,
    // o grupo virou outro) não podem ficar presas nos conjuntos.
    const vivas = medir('lista.vivas', () => new Set([...elLista.querySelectorAll('li.nivel')].map((li) => chaveDe(li))));
    for (const set of [fixados, contexto, pousando]) {
      for (const chave of [...set]) if (!vivas.has(chave)) set.delete(chave);
    }
    // O que está sob o cursor não fecha no redesenho: `:hover` atravessa a
    // reconstrução do DOM, e os ancestrais do elemento sob o ponteiro casam
    // junto — é exatamente o caminho que o hover mantinha aberto.
    hover.clear();
    if (!porToque()) for (const li of medir('lista.hover', () => [...elLista.querySelectorAll('li.nivel:hover')])) {
      const chave = chaveDe(li);
      if (chave) hover.add(chave);
    }
    // E o caminho até o bloco selecionado fica sempre aberto — é o que a lista
    // plana garantia de graça.
    for (const sel of elLista.querySelectorAll('li[aria-selected="true"]')) abrirCaminho(sel, contexto);
    medir('lista.sincronizar', sincronizar);
    agendarFocoNosFilhos();
    // ORDEM IMPORTA: abrir ANTES de repor a rolagem. Com a árvore recolhida
    // não há altura para rolar e o valor se perde — depois, abrir tudo deixa a
    // vista no topo e quem chamou precisa rolar de novo: era isso que fazia a
    // tela pular.
    medir('lista.escreverScrollTop(layout)', () => { if (scroller && scroller.scrollTop !== rolagem) scroller.scrollTop = rolagem; });
    if (st.selecao && st.selecao !== selecaoCentralizada) {
      const idSelecionado = st.selecao;
      // Selecionar na folha NÃO pode mexer na lista além do necessário: abre o
      // caminho até o bloco (sem pintar) e só rola se ele estiver fora da
      // vista. Centralizar a cada seleção fazia a lista "andar" sem motivo.
      requestAnimationFrame(() => revelarNaLista(idSelecionado));
    } else if (!st.selecao) {
      selecaoCentralizada = null;
    }
    requestAnimationFrame(() => { for (const g of semAnimar) g.classList.remove('sem-animacao'); });

    elListaRefs.innerHTML = '';
    const fragRefs = document.createDocumentFragment();
    const tRefs = performance.now();
    deFora.forEach((b, i) => fragRefs.appendChild(linhaDeBloco({ b, ordem: i + 1, ctx, citadas })));
    elListaRefs.appendChild(fragRefs);
    agendarAquecimentoArrasto();
  }
    registrar('lista.refs', performance.now() - tRefs);

  /**
   * O que um id é, do ponto de vista da árvore. Os três níveis de seção andam
   * juntos: `subsecao` e `subsubsecao` compartilham o comportamento da seção
   * (ver `criarSubnivel` em blocks/registry/blocos/secao.ts), e o número que os
   * separa já vem do paginador.
   */
  function nivelDoCabecalho(id: string): 'cap' | 'sec' | null {
    const tipo = porIdDoFluxo.get(id)?.tipo;
    if (tipo === TIPO_BLOCO.CAPITULO) return 'cap';
    if (tipo === TIPO_BLOCO.SECAO || tipo === TIPO_BLOCO.SUBSECAO || tipo === TIPO_BLOCO.SUBSUBSECAO
      || tipo === TIPO_BLOCO.SUBSUBSUBSECAO) return 'sec';
    return null;
  }

  // --- Abrir e fechar a árvore ----------------------------------------------
  // As chaves são estáveis entre redesenhos: o id do bloco para capítulo e
  // seção, o id do PRIMEIRO bloco do grupo para a página (o número muda a cada
  // paginação). O prefixo separa os dois espaços de nomes.
  const chaveDe = (li: Element | null | undefined): string | null => {
    const el = li as HTMLElement | null | undefined;
    if (el?.dataset.id) return `i:${el.dataset.id}`;
    if (el?.dataset.grupo) return `g:${el.dataset.grupo}`;
    return null;
  };

  function sincronizarLinha(li: HTMLElement, sempreAberto = document.documentElement.hasAttribute('data-blocos-sempre-abertos')): void {
    const chev = li.querySelector<HTMLElement>(':scope > .chev');
    if (!chev) return;              // grupo sem cabeçalho: sempre aberto
    const chave = chaveDe(li);
    const temFilhos = !!li.querySelector(':scope > .filhos > ol')?.firstElementChild;
    const aberto = temFilhos && !!chave
      && (sempreAberto || fixados.has(chave) || hover.has(chave) || contexto.has(chave) || pousando.has(chave));
    chev.setAttribute('aria-expanded', String(aberto));
    li.classList.toggle('aberto', aberto);
    li.classList.toggle('sem-filhos', !temFilhos);   // esconde a seta (ui.css)
    if (chave) li.classList.toggle('fixado', fixados.has(chave));
  }

  let focoAgendado = false;
  /** Marca, uma vez por quadro, os níveis com o cursor ou o foco DENTRO dos filhos. */
  function agendarFocoNosFilhos(): void {
    if (focoAgendado || arrastando) return;
    focoAgendado = true;
    requestAnimationFrame(() => {
      focoAgendado = false;
      if (arrastando) return;
      const ativos = new Set([...elLista.querySelectorAll('.filhos:is(:hover, :focus-within)')].map((f) => f.parentElement));
      for (const li of elLista.querySelectorAll('.foco-nos-filhos')) if (!ativos.has(li as HTMLElement)) li.classList.remove('foco-nos-filhos');
      for (const li of ativos) li?.classList.add('foco-nos-filhos');
    });
  }

  /** Aplica os conjuntos ao DOM: `.aberto`, a seta e o `.fixado` de cada grupo. */
  function sincronizar(): void {
    const sempreAberto = document.documentElement.hasAttribute('data-blocos-sempre-abertos');
    for (const li of elLista.querySelectorAll<HTMLElement>('li.nivel')) {
      sincronizarLinha(li, sempreAberto);
    }
  }

  new MutationObserver(() => sincronizar()).observe(document.documentElement, {
    attributes: true, attributeFilter: ['data-blocos-sempre-abertos'],
  });

  /** Põe `el` (se for um nível) e todos os `.nivel` ancestrais em `destino`. */
  function abrirCaminho(el: Element | null | undefined, destino: Set<string>, alteradas?: HTMLElement[]): boolean {
    let mudou = false;
    let alvo = el?.classList.contains('nivel') ? el : el?.closest('li.nivel');
    while (alvo) {
      const chave = chaveDe(alvo);
      if (chave && !destino.has(chave)) {
        destino.add(chave);
        mudou = true;
        alteradas?.push(alvo as HTMLElement);
      }
      alvo = alvo.parentElement?.closest('li.nivel');
    }
    return mudou;
  }

  /** Tira do `hover` a linha que o cursor deixou e tudo o que está dentro dela. */
  function fecharSubarvore(li: Element, alteradas?: HTMLElement[]): boolean {
    let mudou = false;
    const propria = chaveDe(li);
    if (propria && hover.delete(propria)) {
      mudou = true;
      alteradas?.push(li as HTMLElement);
    }
    for (const d of li.querySelectorAll('li.nivel')) {
      const chave = chaveDe(d);
      if (chave && hover.delete(chave)) {
        mudou = true;
        alteradas?.push(d as HTMLElement);
      }
    }
    return mudou;
  }

  /** Centraliza o bloco selecionado na área visível da aba Estrutura. */
  function centralizarSelecao(id: string): void {
    if (st.selecao !== id) return;
    const aba = document.getElementById('tab-estrutura');
    if (aba && aba.getAttribute('aria-selected') !== 'true') return;
    if (document.documentElement.dataset.painelEsq === 'recolhido') return;
    const seletor = 'li[data-id="' + id + '"]';
    const li = elLista.querySelector<HTMLElement>(seletor)
      ?? elListaRefs.querySelector<HTMLElement>(seletor);
    const painel = elLista.closest<HTMLElement>('.painel');
    if (!li || !painel) return;
    const linha = li.getBoundingClientRect();
    const quadro = painel.getBoundingClientRect();
    const centroVisivel = quadro.top + painel.clientTop + painel.clientHeight / 2;
    const delta = linha.top + linha.height / 2 - centroVisivel;
    if (Math.abs(delta) > 1) painel.scrollTo({ top: painel.scrollTop + delta, behavior: 'smooth' });
    selecaoCentralizada = id;
  }

  /**
   * Revela o bloco selecionado na lista: abre os níveis até ele e rola o
   * mínimo para ele caber. Diferente de `centralizarSelecao` (usada quando o
   * autor CLICA na aba Estrutura), aqui nada se move se o bloco já está à vista.
   */
  function revelarNaLista(id: string): void {
    if (document.documentElement.dataset.painelEsq === 'recolhido') return;
    const seletor = 'li[data-id="' + id + '"]';
    const li = elLista.querySelector<HTMLElement>(seletor)
      ?? elListaRefs.querySelector<HTMLElement>(seletor);
    if (!li) return;
    abrirCaminho(li, contexto);
    sincronizar();
    garantirVisivel(li);
    selecaoCentralizada = id;
  }

  document.getElementById('tab-estrutura')?.addEventListener('click', () => {
    if (st.selecao) requestAnimationFrame(() => centralizarSelecao(st.selecao!));
  });

  /**
   * Só rola o painel se a linha estiver FORA da vista — e o mínimo para ela
   * entrar. Nada de centralizar: o drop acontece onde o mouse está, e rolar
   * depois tiraria o bloco debaixo do cursor. Feito na mão porque os grupos
   * animados têm `overflow: hidden`, e o `scrollIntoView` também rola ESSES
   * contêineres por dentro — o conteúdo sairia do lugar.
   */
  function garantirVisivel(li: HTMLElement): void {
    const painel = elLista.closest('.painel');
    if (!painel) return;
    const r = li.getBoundingClientRect();
    const p = painel.getBoundingClientRect();
    if (r.top < p.top + 8) painel.scrollTop += r.top - p.top - 8;
    else if (r.bottom > p.bottom - 8) painel.scrollTop += r.bottom - p.bottom + 8;
  }

  /**
   * Depois de uma mexida, abre o caminho até o bloco (em `contexto`, que não
   * pinta) e o faz piscar — o "olhe aqui" sem mover a tela.
   */
  function mostrarDepoisDeMover(id: string | null | undefined): void {
    if (!id) return;
    const li = elLista.querySelector<HTMLElement>(`li[data-id="${id}"]`);
    if (!li) return;
    abrirCaminho(li, contexto);
    sincronizar();
    garantirVisivel(li);
    window.clearTimeout(destacadoTimer);
    for (const el of elLista.querySelectorAll('.destacado')) el.classList.remove('destacado');
    void li.offsetWidth;                  // reinicia a animação se for a mesma linha
    li.classList.add('destacado');
    destacadoTimer = window.setTimeout(() => li.classList.remove('destacado'), 2500);
  }

  /**
   * Abre a árvore INTEIRA de uma vez — segurar um bloco ou começar o arrasto.
   *
   * O custo é o reflow: abrir tudo empurraria a linha que está na mão para
   * longe do cursor, e a posição que o autor mirava deixaria de valer. Duas
   * medidas resolvem: a expansão é instantânea (`.sem-animacao`, para dar para
   * medir), e o `scrollTop` é corrigido na mesma medida em que o conteúdo
   * cresceu acima dela. A linha fica PARADA na tela; só o entorno se acomoda.
   */
  function abrirTudoAte(ancora: HTMLElement | null): void {
    if (pousando.size || document.documentElement.hasAttribute('data-blocos-sempre-abertos')) return;
    const abrir: HTMLElement[] = [];
    for (const li of elLista.querySelectorAll<HTMLElement>('li.nivel')) {
      if (li.classList.contains('sem-filhos')) continue;
      const chave = chaveDe(li);
      if (!chave) continue;
      pousando.add(chave);
      if (!li.classList.contains('aberto')) abrir.push(li);
    }
    if (!abrir.length) return;
    const scroller = elLista.closest('.painel');
    elLista.classList.add('sem-animacao');
    const antes = ancora?.getBoundingClientRect().top;
    for (const li of abrir) sincronizarLinha(li, false);
    if (ancora && antes !== undefined && scroller) {
      scroller.scrollTop += ancora.getBoundingClientRect().top - antes;
    }
    requestAnimationFrame(() => elLista.classList.remove('sem-animacao'));
  }

  /** Fecha o que o arrasto abriu, mais devagar que o normal: são muitos grupos
   *  se fechando de uma vez, e no ritmo comum isso lê como solavanco. */
  function fecharPousando(): void {
    if (!pousando.size) return;
    elLista.classList.add('assentando');
    pousando.clear();
    sincronizar();
    window.setTimeout(() => elLista.classList.remove('assentando'), 620);
  }

  /** Tira a cara de "pegada" de todas as linhas (pointerup/cancel/dragend). */
  function limparPegada(): void {
    for (const el of elLista.querySelectorAll('.segurando')) el.classList.remove('segurando');
    if (!arrastando) destacarArrasto(null);
  }

  /**
   * Um grupo da lista do fluxo: o cabeçalho da página e a lista dos blocos que
   * começam nela. Sem página conhecida (paginação falhou), sai sem cabeçalho.
   */
  function grupoDePagina(
    pagina: number | null | undefined,
    linhas: HTMLLIElement[],
    { posTextual = null, titulo = null }: {
      posTextual?: { id: string; campo?: string; grupo?: string; letra?: string; tipoElemento?: string; marcadorId?: string } | null;
      titulo?: string | null;
    } = {},
  ): HTMLLIElement {
    const li = document.createElement('li');
    li.className = 'pagina-grupo nivel';
    // A chave do abrir/fechar é o PRIMEIRO bloco do grupo, e não o número da
    // página: o número muda a cada edição (o paginador refaz as páginas), e a
    // página aberta fecharia sozinha no meio do trabalho.
    li.dataset.grupo = linhas[0]?.dataset.id || `p${pagina}`;
    if (posTextual) {
      li.classList.add('pagina-grupo-pos-textual');
      li.dataset.posTextualId = posTextual.id;
      li.dataset.posTextualCampo = posTextual.campo;
      li.dataset.posTextualGrupo = posTextual.grupo;
      li.dataset.posTextualLetra = posTextual.letra;
      li.dataset.posTextualTipo = posTextual.tipoElemento;
      if (posTextual.marcadorId) li.dataset.posTextualMarcador = posTextual.marcadorId;
    }
    if (linhas.some((linha) => linha.dataset.id === st.selecao)) li.classList.add('pagina-atual');
    if (pagina !== null || posTextual?.marcadorId) {
      li.dataset.pagina = String(pagina);
      const nome = titulo || `Página ${String(pagina).padStart(2, '0')}`;
      li.innerHTML = SETA_DA_LINHA
        + `<button type="button" class="pagina-cabecalho" title="${posTextual?.marcadorId ? 'Selecionar elemento pós-textual' : 'Ir para esta página'}">`
        + `<span class="pagina-titulo">${esc(nome)}</span><span class="pagina-seta" aria-hidden="true">›</span>`
        + '</button>';
    } else if (titulo) {
      li.innerHTML = SETA_DA_LINHA
        + `<div class="pagina-cabecalho pagina-cabecalho-pos-textual"><span class="pagina-titulo">${esc(titulo)}</span></div>`;
    } else {
      // Sem cabeçalho não há como reabrir: o grupo fica aberto para sempre.
      li.classList.add('aberto');
    }
    const ol = document.createElement('ol');
    ol.className = 'pagina-blocos';
    if (pagina !== null) ol.setAttribute('aria-label', `Blocos da página ${pagina}`);
    for (const linha of linhas) ol.appendChild(linha);
    // O envelope `.filhos` é quem anima a altura ao abrir e fechar (ver ui.css).
    const filhos = document.createElement('div');
    filhos.className = 'filhos';
    filhos.appendChild(ol);
    li.appendChild(filhos);
    return li;
  }

  /**
   * A linha de um CAPÍTULO ou de uma SEÇÃO. É a linha do BLOCO — mesmo grid,
   * mesmas ações, mesma seleção, mesmo arrasto — com a seta de abrir/fechar à
   * esquerda e o envelope dos filhos. O número sai do paginador: é o mesmo que
   * aparece no PDF.
   */
  function linhaDeCabecalho(id: string, nivel: 'cap' | 'sec', ctx: Ctx): HTMLLIElement {
    const b = porIdDoFluxo.get(id);
    const li = document.createElement('li');
    li.dataset.id = id;
    li.className = `nivel ${nivel}`;
    if (b?.dados?._oculto === true) li.classList.add('bloco-oculto');
    if (b && !blocoVisivel(b, materialDoDocumento(st.doc.metadadosAcademicos))) {
      li.classList.add('bloco-fora-da-versao');
    }
    li.setAttribute('aria-selected', String(id === st.selecao));
    const numero = String(ctx.numeros.get(id) || b?.dados?.numero || '');
    const titulo = textoSimples(b?.dados?.titulo);
    li.innerHTML = SETA_DA_LINHA
      + `<span class="ord">${esc(numero)}</span>`
      + `<span class="rot">${b?.dados?._oculto === true ? '<span class="marca marca-oculto" title="Não aparece na folha nem na impressão">oculto</span> ' : ''}${b ? marcaMaterial(b) : ''}`
      + `<b>${esc(titulo)}</b></span>`
      + ACOES_DA_LINHA
      + '<div class="filhos"><ol class="nivel-filhos"></ol></div>';
    return li;
  }

  /**
   * As marcas do material na linha: o papel do bloco e o grupo a que ele
   * pertence. Sem marcação não há marca — a lista não inventa categoria.
   */
  function marcaMaterial(b: BlocoDaLista): string {
    const papel = papelDoBloco(b);
    const grupo = nomeDoGrupo(b);
    return (papel
      ? `<span class="marca marca-papel" title="Papel marcado pelo autor no material">${esc(ROTULO_PAPEL[papel])}</span> `
      : '')
      + (grupo
        ? `<span class="marca marca-grupo" title="Blocos com este nome formam um grupo (exercício)">${esc(grupo)}</span> `
        : '');
  }

  /** Uma linha da lista de blocos (serve para as duas listas). */
  function linhaDeBloco({ b, ordem, ctx, citadas }: {
    b: BlocoDaLista | undefined;
    ordem: number;
    ctx: Ctx;
    citadas: Set<unknown>;
  }): HTMLLIElement {
    const def = definicao(b!.tipo)!;
    let resumo = '';
    try { resumo = def.resumo ? def.resumo(b, ctx) : ''; } catch { resumo = ''; }
    // Na linha de uma referência, diga se ela está citada: sem citação, a entrada
    // NÃO aparece na página de Referências.
    let marca = '';
    if (b!.tipo === TIPO_BLOCO.REFERENCIA) {
      const citada = citadas.has(String(b!.dados.chave || '').trim());
      marca = citada
        ? '<span class="marca marca-citada" title="Citada: entra na página de Referências">citada</span>'
        : '<span class="marca marca-nao" title="Ninguém citou esta chave: ela não entra na página de Referências">não citada</span>';
    }
    const li = document.createElement('li');
    li.dataset.id = b!.id;
    if (b!.dados?._oculto === true) li.classList.add('bloco-oculto');
    // A versão do material pode omitir o bloco da folha sem tirá-lo do projeto:
    // a linha continua aqui, apagada, com o papel e o grupo que o autor marcou.
    if (!blocoVisivel(b!, materialDoDocumento(st.doc.metadadosAcademicos))) {
      li.classList.add('bloco-fora-da-versao');
    }
    li.setAttribute('aria-selected', String(b!.id === st.selecao));
    const nomeBloco = b!.tipo === TIPO_BLOCO.PRANCHA && st.doc.estilo?.id !== 'artbook'
      ? 'Figura composta' : def.label;
    li.innerHTML = `<span class="ord" title="Arraste para mover">${ordem}</span>`
      + `<span class="rot">${b!.dados?._oculto === true ? '<span class="marca marca-oculto" title="Não aparece na folha nem na impressão">oculto</span> ' : ''}${marcaMaterial(b!)}${marca} <b>${esc(nomeBloco)}</b> <span>${esc(resumo)}</span></span>`
      + ACOES_DA_LINHA;
    // A prancha abre a sublista das células dela embaixo do próprio nome.
    if (b!.tipo === TIPO_BLOCO.PRANCHA) li.appendChild(listaDeCelulas(b!, ctx));
    return li;
  }

  /**
   * A sublista com as LINHAS da prancha (as células dela, na ordem da página).
   * É a lista que recebe e devolve blocos no arrasto.
   */
  function listaDeCelulas(b: BlocoDaLista, ctx: Ctx): HTMLOListElement {
    const ol = document.createElement('ol');
    ol.className = 'prancha-filhos';
    ol.dataset.dona = b.id;
    ol.setAttribute('aria-label', 'Conteúdo da prancha');
    (b.dados.linhas || []).forEach((linha, i) => ol.appendChild(linhaDeCelula(b, linha, i + 1, ctx)));
    return ol;
  }

  /** Uma linha (célula) dentro da prancha, na lista da barra. */
  function linhaDeCelula(b: BlocoDaLista, linha: LinhaPrancha, ordem: number, ctx: Ctx): HTMLLIElement {
    const li = document.createElement('li');
    li.className = 'linha-filha';
    li.dataset.linha = linha.id;
    li.dataset.dona = b.id;
    // A linha do modelo Livre pode ter figura E código: o rótulo diz os dois.
    const nome = linha.figura && linha.codigo ? 'Figura + Programa'
      : (linha.figura ? 'Figura' : (linha.codigo ? 'Programa' : 'Célula'));
    const atual = celulaAtual?.();
    li.setAttribute('aria-selected', String(!!atual && atual.id === b.id && atual.linha === linha.id));
    li.innerHTML = `<span class="ord" title="Arraste para mover dentro da prancha">${ordem}</span>`
      + `<span class="rot"><b>${esc(nome)}</b> <span>${esc(resumoDaLinha(b, linha, ctx))}</span></span>`
      + '<span class="acoes">'
      + '<button class="icone" data-act="up"   title="Subir na prancha">↑</button>'
      + '<button class="icone" data-act="down" title="Descer na prancha">↓</button>'
      + '<button class="icone" data-act="out"  title="Tirar da prancha (vira bloco do fluxo)">↗</button>'
      + '<button class="icone" data-act="del"  title="Remover da prancha">✕</button>'
      + '</span>';
    return li;
  }

  /**
   * O resumo de uma linha da prancha: o número que ela tem na folha (Figura 3,
   * Programa 2 — vem do paginador, igual ao do PDF) e o começo do texto.
   */
  function resumoDaLinha(b: BlocoDaLista, linha: LinhaPrancha, ctx: Ctx): string {
    const partes: string[] = [];
    if (linha.figura) {
      const nome = String(ctx.numeros.get(`${b.id}:${linha.id}:figura`) || 'Figura');
      const texto = textoSimples(linha.figura.legendaFigura || '').slice(0, 30);
      partes.push(texto ? `${nome} · ${texto}` : nome);
    }
    if (linha.codigo) {
      const nome = String(ctx.numeros.get(`${b.id}:${linha.id}:codigo`) || 'Programa');
      const primeira = String(linha.codigo.codigo || '').split('\n')[0].slice(0, 24);
      partes.push(`${nome} · ${linha.codigo.linguagem || 'texto'}${primeira ? ` · ${primeira}` : ''}`);
    }
    return partes.join('  +  ') || 'célula vazia';
  }

  function aoClicar(e: MouseEvent): void {
    if (arrastouRecentemente) return;
    const alvo = e.target as Element | null;
    // A seta fixa o grupo aberto (desfaz no segundo clique): é o único jeito
    // de deixar um nível aberto sem manter o cursor em cima.
    const chev = alvo?.closest<HTMLElement>('.chev');
    if (chev) {
      const nivel = chev.closest('li.nivel');
      const chave = chaveDe(nivel);
      if (chave && porToque()) {
        // Sem hover, a seta é o abrir/fechar inteiro: fecha também o que o
        // caminho do bloco selecionado tinha aberto.
        if (nivel!.classList.contains('aberto')) {
          for (const set of [fixados, contexto, hover, pousando]) set.delete(chave);
        } else fixados.add(chave);
        sincronizar();
      } else if (chave) {
        if (fixados.has(chave)) fixados.delete(chave); else fixados.add(chave);
        sincronizar();
      }
      return;
    }
    const cabecalho = alvo?.closest<HTMLElement>('.pagina-cabecalho');
    if (cabecalho) {
      const grupo = cabecalho.closest<HTMLElement>('.pagina-grupo');
      if (grupo?.dataset.posTextualMarcador) {
        selecionarCelula(grupo.dataset.posTextualMarcador, null, null);
        redesenhar({ inspetor: true });
      } else if (Number.isFinite(Number(grupo?.dataset.pagina))) irParaPagina(Number(grupo!.dataset.pagina));
      return;
    }
    // Célula da prancha: tem tratamento próprio (o painel abre NA célula).
    const filha = alvo?.closest<HTMLElement>('li[data-linha]');
    if (filha) {
      const dona = filha.dataset.dona;
      const act = alvo?.closest<HTMLElement>('button[data-act]')?.dataset.act;
      if (!act) {
        selecionarCelula(dona!, filha.dataset.linha!, tipoEscolhido(filha.dataset.linha, dona));
        return;
      }
      if (act === 'up' || act === 'down') st.moverLinha(filha.dataset.linha, act === 'up' ? -1 : 1);
      if (act === 'del') st.tirarLinha(filha.dataset.linha);
      if (act === 'out') tirarDaPrancha(dona!, filha.dataset.linha);
      if (act === 'up' || act === 'down' || act === 'del' || act === 'out') aoMudarEstrutura();
      redesenhar({ inspetor: true });
      return;
    }
    const li = alvo?.closest<HTMLElement>('li[data-id]');
    if (!li) return;
    const id = li.dataset.id!;
    const act = alvo?.closest<HTMLElement>('button[data-act]')?.dataset.act;
    if (!act) {
      // A linha do BLOCO (e não uma célula): o painel volta a ser o do bloco
      // inteiro — a célula escolhida antes não manda mais. É o mesmo caminho da
      // célula, com `linha` nula.
      selecionarCelula(id, null, null);
      return;
    }
    // Antes do excluir: o grupo da página pode ganhar outra chave no redesenho
    // (o primeiro bloco dela acabou de sair), então guarda o caminho ACIMA dela
    // e o vizinho, que sobrevive — é como o lugar da ação não se fecha.
    const caminhoDoExcluido: string[] = [];
    let vizinhoDoExcluido: HTMLElement | null = null;
    if (act === 'del') {
      vizinhoDoExcluido = (li.nextElementSibling ?? li.previousElementSibling) as HTMLElement | null;
      for (let a = li.closest('li.nivel')?.parentElement?.closest('li.nivel'); a;
        a = a.parentElement?.closest('li.nivel')) {
        const chave = chaveDe(a);
        if (chave) caminhoDoExcluido.push(chave);
      }
    }
    if (act === 'up')   st.moveBlock(id, -1);
    if (act === 'down') st.moveBlock(id, +1);
    if (act === 'dup')  st.duplicateBlock(id);
    if (act === 'del')  st.removeBlock(id);
    if (act === 'up' || act === 'down' || act === 'dup' || act === 'del') aoMudarEstrutura();
    redesenhar({ inspetor: true });
    if (act === 'del') {
      for (const chave of caminhoDoExcluido) contexto.add(chave);
      const ref = vizinhoDoExcluido?.dataset.id
        ? elLista.querySelector(`li[data-id="${vizinhoDoExcluido.dataset.id}"]`)
        : vizinhoDoExcluido?.dataset.grupo
          ? elLista.querySelector(`li[data-grupo="${vizinhoDoExcluido.dataset.grupo}"]`)
          : null;
      if (ref) abrirCaminho(ref, contexto);
      sincronizar();
      return;
    }
    // mover/duplicar: mostra onde foi parar
    destacar(st.selecao);
    mostrarDepoisDeMover(st.selecao);
  }

  /** Qual célula da linha o painel deve abrir: a figura, se houver. */
  function tipoEscolhido(linhaId: string | undefined, pranchaId: string | undefined): string {
    const linhas = st.linhasDaPrancha(pranchaId) as LinhaPrancha[] | null | undefined;
    const linha = linhas?.find((l) => l.id === linhaId);
    return tipoDaLinha(linha) || TIPO_LINHA_PRANCHA.FIGURA;
  }

  /**
   * Tira a linha da prancha e põe os blocos dela no fluxo, logo DEPOIS da
   * prancha (é o mesmo que arrastar a célula para fora, sem o mouse). Um clique
   * é um passo do desfazer, então o checkpoint é UM.
   */
  function tirarDaPrancha(pranchaId: string, linhaId: string | undefined): void {
    const prancha = st.blocoPorId(pranchaId) as BlocoDaLista | null;
    if (!prancha) return;
    st.checkpoint();
    const achada = st.tirarLinha(linhaId, { semHistorico: true }) as { linha: LinhaPrancha } | null;
    if (!achada) return;
    const blocos: BlocoDaLista[] = st.doc.blocks;
    const indice = blocos.findIndex((b) => b.id === prancha.id);
    blocosDaLinha(achada.linha).forEach((conv, i) => {
      // `blocosDaLinha` só devolve conversão de célula com figura ou código.
      st.insertBlockAt({
        indice: indice + 1 + i, tipo: conv!.tipo, dados: conv!.dados, semHistorico: true,
      });
    });
  }

  // As duas listas (fluxo e referências) respondem igual.
  elLista.addEventListener('click', aoClicar);
  elListaRefs.addEventListener('click', aoClicar);

  // As ações são da linha, não dos descendentes: com o cursor (ou o foco) nos
  // filhos, as do pai somem. Era um `:has()` no CSS, que encarecia cada medida
  // do paginador (ver `#medidor` em ui.css).
  for (const tipo of ['mouseover', 'mouseout', 'focusin', 'focusout']) elLista.addEventListener(tipo, agendarFocoNosFilhos);

  // --- O HOVER abre o nível sob o cursor; sair de cima fecha. Como cada `li`
  // contém os próprios filhos, mover o cursor PARA DENTRO do que abriu mantém
  // aberto. Durante um arrasto o ponteiro dispara mouseover/mouseout à vontade
  // (o conteúdo cresce embaixo dele) — sem a guarda `arrastando` o próprio
  // gesto apagava a expansão que o arrasto tinha acabado de criar.
  elLista.addEventListener('pointerdown', (e) => { ultimoPonteiro = e.pointerType; }, true);
  elLista.addEventListener('mouseover', (e) => {
    if (arrastando || porToque()) return;
    const li = (e.target as Element | null)?.closest('li.nivel');
    const alteradas: HTMLElement[] = [];
    if (li && abrirCaminho(li, hover, alteradas)) {
      const sempreAberto = document.documentElement.hasAttribute('data-blocos-sempre-abertos');
      for (const el of alteradas) sincronizarLinha(el, sempreAberto);
    }
  });
  elLista.addEventListener('mouseout', (e) => {
    if (arrastando || porToque()) return;
    const li = (e.target as Element | null)?.closest('li.nivel');
    if (!li || (e.relatedTarget instanceof Node && li.contains(e.relatedTarget))) return;
    const alteradas: HTMLElement[] = [];
    if (fecharSubarvore(li, alteradas)) {
      const sempreAberto = document.documentElement.hasAttribute('data-blocos-sempre-abertos');
      for (const el of alteradas) sincronizarLinha(el, sempreAberto);
    }
  });
  // Tirar o mouse do painel é o gesto que fecha o que o arrasto abriu — sem
  // isto a árvore ficaria aberta para sempre depois de soltar.
  elLista.addEventListener('mouseleave', () => {
    if (arrastando || porToque() || (!hover.size && !fixados.size && !contexto.size && !pousando.size)) return;
    hover.clear(); fixados.clear(); contexto.clear();
    if (pousando.size) { fecharPousando(); return; }
    sincronizar();
  });
  // O teclado percorre a árvore pelo mesmo caminho do cursor.
  elLista.addEventListener('focusin', (e) => {
    if (arrastando || porToque()) return;
    const li = (e.target as Element | null)?.closest('li.nivel');
    const alteradas: HTMLElement[] = [];
    if (li && abrirCaminho(li, hover, alteradas)) {
      const sempreAberto = document.documentElement.hasAttribute('data-blocos-sempre-abertos');
      for (const el of alteradas) sincronizarLinha(el, sempreAberto);
    }
  });
  elLista.addEventListener('focusout', (e) => {
    if (arrastando || porToque()) return;
    const li = (e.target as Element | null)?.closest('li.nivel');
    if (!li || (e.relatedTarget instanceof Node && li.contains(e.relatedTarget))) return;
    const alteradas: HTMLElement[] = [];
    if (fecharSubarvore(li, alteradas)) {
      const sempreAberto = document.documentElement.hasAttribute('data-blocos-sempre-abertos');
      for (const el of alteradas) sincronizarLinha(el, sempreAberto);
    }
  });

  /**
   * SEGURAR já basta. Antes só o ARRASTO abria o resto do documento, então o
   * autor precisava arrastar às cegas para descobrir que a linha era pegável.
   * O `pointerdown` abre tudo na hora, com a MESMA âncora do arrasto (a linha
   * sob o cursor não se mexe), e a linha ganha a cara de "pegada" — com as
   * ações à mostra — enquanto o botão estiver pressionado.
   */
  elLista.addEventListener('pointerdown', (e) => {
    // No toque, encostar o dedo é também o começo de uma rolagem: abrir a árvore
    // inteira aqui a faria explodir a cada rolada. O arrasto (segurar) abre.
    if (e.button !== 0 || arrastando || e.pointerType === 'touch') return;
    const alvo = e.target as Element | null;
    if (alvo?.closest('.acoes, .chev, .pagina-cabecalho, button, input, select, textarea, a')) return;
    const li = alvo?.closest<HTMLElement>('li[data-id], li.linha-filha');
    if (!li) return;
    li.classList.add('segurando');
    destacarPegada(li);
  });
  window.addEventListener('pointerup', limparPegada);
  window.addEventListener('pointercancel', () => { limparPegada(); destacarArrasto(null); });
  window.addEventListener('blur', () => { limparPegada(); destacarArrasto(null); });

  function destacarPegada(li: HTMLElement): void {
    const id = li.dataset.id ?? li.dataset.dona ?? li.querySelector<HTMLElement>('[data-id]')?.dataset.id ?? null;
    destacarArrasto(id, li.dataset.linha ?? null);
  }

  /** Destaca o grupo onde a linha vai cair: a página ou o cabeçalho (ou nada). */
  function marcarAlvo(lista: Element | null | undefined): void {
    const alvo = lista?.closest('.pagina-grupo, li.nivel') || null;
    if (alvo === alvoArrastoAtual) return;
    alvoArrastoAtual?.classList.remove('pagina-alvo');
    alvo?.classList.add('pagina-alvo');
    alvoArrastoAtual = alvo;
  }

  /**
   * A ordem do livro é a das linhas no DOM, atravessando os grupos de página, e
   * as referências depois. Uma linha de CÉLULA que ficou no fluxo entra pelos
   * ids que o plano lhe deu — no DOM ela ainda é uma linha até o commit.
   */
  function ordemDaArvore(novosPorLinha: Map<string, string[]>): string[] {
    // Elementos pré-textuais ficam fora da sequência reordenável de conteúdo.
    const blocos: BlocoDaLista[] = st.doc.blocks;
    const tiposDaSequencia: string[] = [TIPO_BLOCO.PRETEXTUAIS_ITA, TIPO_BLOCO.PRETEXTUAIS_UNIP, TIPO_BLOCO.PRETEXTUAIS_UNIFESP, TIPO_BLOCO.PRETEXTUAIS_USP_IFSC, TIPO_BLOCO.PRETEXTUAIS_FAPESP];
    const ids = blocos
      .filter((b) => tiposDaSequencia.includes(b.tipo))
      .map((b) => b.id);
    for (const li of elLista.querySelectorAll<HTMLElement>('li[data-id], li[data-linha]')) {
      if (li.closest('.prancha-filhos')) continue;
      if (li.dataset.linha) ids.push(...(novosPorLinha.get(li.dataset.linha) || []));
      else ids.push(li.dataset.id!);
    }
    for (const li of elListaRefs.children) ids.push((li as HTMLElement).dataset.id!);
    return ids;
  }

  /**
   * O que pode ser solto em cada lista (o `put` do Sortable).
   *
   * Sem esta função o grupo `fluxo` deixaria passar QUALQUER coisa entre as
   * listas dele: uma Referência (que mora na lista de baixo) entraria no meio do
   * texto só por estar no mesmo grupo.
   */
  function aceitaNaLista(alvo: Element, el: HTMLElement): boolean {
    const celula = el.classList.contains('linha-filha');
    if (alvo.classList.contains('prancha-filhos')) {
      // Dentro da prancha: uma célula (reordenar ou mudar de prancha) ou um
      // bloco que vire célula (figura/programa). Um parágrafo não entra.
      if (celula) return true;
      return !!linhaDoBloco(st.blocoPorId(el.dataset.id) as BlocoDaLista | null);
    }
    // Um grupo de página inteiro só se move entre os outros grupos e os
    // cabeçalhos — nunca para dentro de uma lista de blocos ou de uma prancha.
    if (alvo === elLista || alvo.classList.contains('nivel-filhos')) {
      return celula || !!el.dataset.id || el.classList.contains('pagina-grupo');
    }
    // Nas listas do fluxo: os blocos do fluxo e as células que saem da prancha.
    if (celula) return true;
    const bloco = st.blocoPorId(el.dataset.id) as BlocoDaLista | null;
    const def = bloco ? definicao(bloco.tipo) : undefined;
    return !!def && !def.foraDoFluxo;
  }

  /**
   * Uma instância do Sortable por lista, todas no MESMO grupo: o bloco passa de
   * uma página para a outra, entra na prancha e sai dela, e os cabeçalhos e os
   * grupos de página se movem entre si nos níveis de cima (a própria
   * `elLista` e as `.nivel-filhos` são listas do grupo `fluxo`). As antigas
   * morrem junto com as listas delas.
   */
  function cancelarAquecimentoArrasto(): void {
    if (aquecimentoArrastoId === null) return;
    const w = window as Window & { cancelIdleCallback?: (id: number) => void };
    if (aquecimentoUsaIdle && typeof w.cancelIdleCallback === 'function') w.cancelIdleCallback(aquecimentoArrastoId);
    else window.clearTimeout(aquecimentoArrastoId);
    aquecimentoArrastoId = null;
    aquecimentoUsaIdle = false;
  }

  function ligarUmaLista(ol: HTMLElement, comum: OpcoesDeArrasto, animacao: number): void {
    // Nos níveis de grupo os itens pegáveis são os cabeçalhos e as páginas;
    // a linha de comandos pós-textuais e os espaços não se movem.
    const ehGrupo = ol === elLista || ol.classList.contains('nivel-filhos');
    sortablesDasListas.push(Sortable.create(ol, {
      ...comum,
      animation: animacao,
      ...(ehGrupo ? { draggable: 'li.nivel, li.pagina-grupo' } : {}),
      group: { name: 'fluxo', put: (to: { el: Element }, from: unknown, el: HTMLElement) => aceitaNaLista(to.el, el) },
      onStart: (e: EventoDoSortable) => { comum.onStart(e); marcarAlvo(e.from); },
      onMove: (e: EventoDoSortable) => { marcarAlvo(e.to); },
      onEnd: (e: EventoDoSortable) => { marcarAlvo(null); comum.onEnd(e); },
    }));
  }

  function coletarListasArrastaveis(): HTMLElement[] {
    return [
      elLista,
      ...elLista.querySelectorAll<HTMLElement>('.nivel-filhos'),
      ...elLista.querySelectorAll<HTMLElement>('.pagina-blocos'),
      ...elLista.querySelectorAll<HTMLElement>('.prancha-filhos'),
    ];
  }

  function agendarAquecimentoArrasto(): void {
    if (arrastoDasListasLigado || !opcoesDoArrasto) return;
    cancelarAquecimentoArrasto();
    if (!filaArrasto.length) filaArrasto = coletarListasArrastaveis();
    const w = window as Window & {
      requestIdleCallback?: (cb: (d: { timeRemaining: () => number }) => void, opts?: { timeout: number }) => number;
    };
    const processar = (deadline?: { timeRemaining: () => number }): void => {
      aquecimentoArrastoId = null;
      aquecimentoUsaIdle = false;
      const comum = opcoesDoArrasto;
      if (arrastoDasListasLigado || !comum) return;
      const animacao = st.doc.blocks.length > 150 ? 0 : 100;
      let processadas = 0;
      while (filaArrasto.length && processadas < 35 && (!deadline || deadline.timeRemaining() > 4)) {
        const ol = filaArrasto.shift()!;
        if (ol.isConnected) ligarUmaLista(ol, comum, animacao);
        processadas += 1;
      }
      if (!filaArrasto.length) {
        arrastoDasListasLigado = true;
      } else {
        agendarAquecimentoArrasto();
      }
    };
    if (typeof w.requestIdleCallback === 'function') {
      aquecimentoUsaIdle = true;
      aquecimentoArrastoId = w.requestIdleCallback(processar, { timeout: 600 });
    } else {
      aquecimentoUsaIdle = false;
      aquecimentoArrastoId = window.setTimeout(() => processar(), 60);
    }
  }

  function garantirArrastoDasListas(): void {
    if (arrastoDasListasLigado || !opcoesDoArrasto) return;
    cancelarAquecimentoArrasto();
    const comum = opcoesDoArrasto;
    const pendentes = filaArrasto.length ? filaArrasto : coletarListasArrastaveis();
    filaArrasto = [];
    const animacao = st.doc.blocks.length > 150 ? 0 : 100;
    for (const ol of pendentes) {
      if (ol.isConnected) ligarUmaLista(ol, comum, animacao);
    }
    arrastoDasListasLigado = true;
  }

  /** Arrastar para reordenar (SortableJS, vendorizado). */
  function ligarArrasto(): void {
        // O Sortable move linhas entre grupos: o DOM vivo deixa de ser o que nasceu.
        marcacaoDeNascenca = new WeakMap();
    const comum: OpcoesDeArrasto = {
      animation: 140,
      // `forceFallback`: o arrasto nativo do HTML5 desenha um fantasma que é uma
      // captura da tela e ignora as nossas classes de estilo. O fallback usa
      // eventos de ponteiro e desenha o clone com a cara do app.
      forceFallback: true,
      fallbackOnBody: true,      // o clone não fica preso no painel que rola
      fallbackTolerance: 3,      // tremor de clique não vira arrasto
      // No toque, arrastar pede SEGURAR: sem atraso, rolar a lista com o dedo
      // pegava a linha. O mouse continua imediato.
      delay: 300,
      delayOnTouchOnly: true,
      touchStartThreshold: 6,
      onChoose: (e: EventoDoSortable & { originalEvent?: { pointerType?: string } }) => {
        if (e.originalEvent?.pointerType === 'touch') navigator.vibrate?.(12);
        destacarPegada(e.item);
      },
      // Os botões, a seta e o cabeçalho da página (que navega) não arrastam.
      filter: '.acoes, .chev, .pagina-cabecalho',
      preventOnFilter: true,
      ghostClass: 'arrastando-fantasma',
      chosenClass: 'arrastando',
      dragClass: 'arrastando-ativo',
      onStart: (e) => {
        arrastando = true;
        elLista.classList.add('em-arrasto');
        destacarPegada(e.item);
        abrirTudoAte(e.item);
      },
      // O Sortable já moveu a linha no DOM quando emite `change`. Em vez de
      // repaginar o livro inteiro a cada pixel atravessado, a prévia da folha
      // acompanha com debounce leve (mais longo em documentos grandes) e é
      // cancelada imediatamente ao soltar, mantendo o arrasto fluido.
      onChange: (e) => {
        const itemArrastado = e.item;
        const dono = itemArrastado.closest<HTMLElement>('.prancha-filhos')?.dataset.dona;
        destacarArrasto(dono ?? itemArrastado.dataset.id ?? null, dono ? itemArrastado.dataset.linha ?? null : null);
        window.clearTimeout(previaArrastoTimer);
        const atrasoPrevia = st.doc.blocks.length > 120 ? 420 : 140;
        previaArrastoTimer = window.setTimeout(() => {
          previaArrastoTimer = undefined;
          if (!arrastando) return;
          const plano = planoDaArvore({ arrastado: itemArrastado });
          destacarArrasto(plano.seguir, itemArrastado.closest('.prancha-filhos') ? itemArrastado.dataset.linha ?? null : null);
          previsualizarDocumento(plano.blocks, { seguir: plano.seguir });
        }, atrasoPrevia);
      },
      onEnd: (e) => {
        window.clearTimeout(previaArrastoTimer);
        previaArrastoTimer = undefined;
        arrastando = false;
        elLista.classList.remove('em-arrasto');
        arrastouRecentemente = true;
        setTimeout(() => { arrastouRecentemente = false; }, 250);
        limparPegada();
        // Soltou DE VERDADE (mudou de lista ou de lugar): a árvore fica aberta
        // e o bloco pisca — quem fecha é o mouseleave do painel. Cancelou
        // (mesma posição, fora de qualquer lista): fecha na hora.
        const pousou = e.from !== e.to || e.oldIndex !== e.newIndex;
        // Em microtask: o redesenho destrói as listas e o Sortable delas, e o
        // Sortable ainda trabalha (save, limpeza) depois do `end`.
        queueMicrotask(() => {
          const resultado = aplicarArvore(e.item);
          aoMudarEstrutura();
          // Soltar numa prancha abre o painel da célula que chegou; soltar uma
          // célula no fluxo deixa o bloco novo selecionado.
          if (resultado.celula) selecionarCelula(resultado.celula.id, resultado.celula.linha, resultado.celula.tipo);
          else redesenhar({ inspetor: true });
          if (pousou) mostrarDepoisDeMover(resultado.seguir ?? resultado.celula?.id);
          else fecharPousando();
        });
      },
    };
    // Grupos diferentes: um parágrafo não pode ser solto dentro da lista de
    // referências, nem uma referência dentro do fluxo. As listas do fluxo e as
    // sublistas das pranchas são ligadas a cada desenho.
    opcoesDoArrasto = comum;
    elLista.addEventListener('pointerdown', garantirArrastoDasListas, { capture: true, passive: true });
    elLista.addEventListener('touchstart', garantirArrastoDasListas, { capture: true, passive: true });
    Sortable.create(elListaRefs, { ...comum, group: 'referencias' });
  }

  /**
   * Traduz a ÁRVORE QUE FICOU NO DOM num documento — SEM tocar no estado.
   *
   * O Sortable move a linha de verdade (inclusive entre listas), então o DOM é a
   * fonte da verdade do que o autor fez; aqui só traduzimos: uma célula que
   * ficou no fluxo vira bloco, um bloco que entrou numa sublista vira célula, as
   * células de cada prancha são refeitas na ordem do DOM e o livro é reordenado.
   *
   * O plano é calculado sobre uma CÓPIA do documento, e é isso que permite a
   * PRÉVIA: quem está arrastando desenha os blocos do plano e o joga fora; quem
   * SOLTA chama `aplicarArvore`, que grava o mesmo plano.
   *
   * A ordem das duas passagens importa, e por isso as linhas são lidas de uma
   * FOTOGRAFIA do documento tirada antes de tudo: uma linha que sai da prancha A
   * para a prancha B não está mais em A quando a sublista de B for lida, e a
   * fotografia evita que ela se perca no caminho.
   */
  function planoDaArvore({ arrastado = null }: { arrastado?: HTMLElement | null } = {}): PlanoDaArvore {
    const blocos: BlocoDaLista[] = st.doc.blocks.map((b: BlocoDaLista) => ({
      ...b,
      dados: b.tipo === TIPO_BLOCO.PRANCHA ? structuredClone(b.dados) : { ...b.dados },
    }));
    const porId = new Map<string, BlocoDaLista>(blocos.map((b) => [b.id, b]));
    const celula: { valor: CelulaEscolhida | null } = { valor: null };
    let selecao: string | null = st.selecao;
    const linhasDoDocumento = new Map<string, LinhaPrancha>();
    for (const b of blocos) {
      for (const linha of b.dados?.linhas || []) linhasDoDocumento.set(linha.id!, linha);
    }

    // 1) Uma célula que ficou no FLUXO vira bloco (uma linha "figura e código"
    //    vira dois, na ordem: a figura e depois o programa). Ela entra no FIM e
    //    a passagem 3 a coloca no lugar certo — é o que o arrasto sempre fez.
    const novosPorLinha = new Map<string, string[]>();
    for (const li of elLista.querySelectorAll<HTMLElement>('li[data-linha]')) {
      if (li.closest('.prancha-filhos')) continue;
      const linha = linhasDoDocumento.get(li.dataset.linha!);
      const conversao = linha ? blocosDaLinha(linha) : [];
      const ids = conversao.map((conv) => {
        const id = st.novoIdBloco() as string;
        // `blocosDaLinha` só devolve conversão de célula com figura ou código.
        const novoBloco: BlocoDaLista = { id, tipo: conv!.tipo, dados: conv!.dados as DadosDaLista };
        blocos.push(novoBloco);
        porId.set(id, novoBloco);
        selecao = id;      // o bloco novo nasce selecionado, como no `insertBlockAt`
        return id;
      });
      if (ids.length) novosPorLinha.set(li.dataset.linha!, ids);
    }

    // 2) Cada sublista de prancha refaz as linhas dela na ordem do DOM — é o que
    //    reordena as células, muda uma de prancha e recebe o bloco que virou
    //    célula. As linhas que não estão em nenhuma sublista ficam de fora.
    for (const ol of elLista.querySelectorAll<HTMLElement>('.prancha-filhos')) {
      const dona = ol.dataset.dona!;
      const novas: LinhaPrancha[] = [];
      for (const li of [...ol.children] as HTMLElement[]) {
        if (li.dataset.linha) {
          const linha = linhasDoDocumento.get(li.dataset.linha);
          if (linha) novas.push(linha);
        } else if (li.dataset.id) {
          const i = blocos.findIndex((b) => b.id === li.dataset.id);
          if (i < 0) continue;
          const bloco = blocos[i];
          const linha = linhaDoBloco(bloco);
          if (!linha) continue;
          blocos.splice(i, 1);
          porId.delete(bloco.id);
          if (selecao === bloco.id) selecao = blocos[Math.min(i, blocos.length - 1)]?.id ?? null;
          novas.push(linha);
          celula.valor = { id: dona, linha: linha.id!, tipo: tipoDaLinha(linha) };
        }
      }
      const prancha = porId.get(dona);
      if (!prancha) continue;
      prancha.dados.linhas = novas;
      subirEscada(prancha);
    }

    // 3) A ordem do livro são os DOIS grupos: o fluxo na ordem da lista, e as
    //    referências depois (elas não caem no meio do texto).
    const blocksOrdenados = reordenarLocal(blocos, ordemDaArvore(novosPorLinha));
    const gruposPos = elLista.querySelectorAll<HTMLElement>('.pagina-grupo[data-pos-textual-campo]');
    const temPosTextual = gruposPos.length > 0 || blocksOrdenados.some((b) => b.dados?._posTextual);
    if (temPosTextual) {
      const posTextualIds = new Set<string>();
      for (const grupo of gruposPos) {
        for (const li of grupo.querySelectorAll(':scope .pagina-blocos > li[data-id]')) {
          const id = (li as HTMLElement).dataset.id;
          if (!id) continue;
          posTextualIds.add(id);
          const bloco = porId.get(id);
          if (bloco) bloco.dados._posTextual = { id: grupo.dataset.posTextualId, campo: grupo.dataset.posTextualCampo,
            grupo: grupo.dataset.posTextualGrupo, letra: grupo.dataset.posTextualLetra, tipoElemento: grupo.dataset.posTextualTipo };
        }
      }
      for (const grupo of elLista.querySelectorAll<HTMLElement>('.pagina-grupo:not([data-pos-textual-campo])')) {
        for (const li of grupo.querySelectorAll(':scope .pagina-blocos > li[data-id]')) {
          const id = (li as HTMLElement).dataset.id;
          if (!id || posTextualIds.has(id)) continue;
          const bloco = porId.get(id);
          if (bloco?.dados?._posTextual) delete bloco.dados._posTextual;
        }
      }
    }
    return {
      blocks: blocksOrdenados,
      celula: celula.valor,
      selecao,
      seguir: idSeguido(arrastado, novosPorLinha),
    };
  }

  /**
   * O bloco que a FOLHA deve acompanhar no desenho da prévia — o que está na mão
   * do autor, já convertido para o documento do plano.
   *
   * A linha que ficou no fluxo vira bloco(s) com ids NOVOS: é o primeiro deles
   * (a figura, quando a linha é "figura e código"). A que entrou numa prancha
   * perdeu o id de bloco do fluxo — quem se acompanha é a PRANCHA que a recebeu,
   * que é onde ela vai aparecer. Sem isto a vista ficava parada na página de onde
   * o bloco saiu.
   */
  function idSeguido(arrastado: HTMLElement | null, novosPorLinha: Map<string, string[]>): string | null {
    if (!arrastado) return null;
    const dona = arrastado.closest<HTMLElement>('.prancha-filhos')?.dataset.dona;
    if (dona) return dona;
    if (arrastado.dataset.linha) return novosPorLinha.get(arrastado.dataset.linha)?.[0] ?? null;
    return arrastado.dataset.id || null;
  }

  /** Reordena blocos pelos ids, como o `st.reordenar` (o que não está na lista vai ao fim). */
  function reordenarLocal(blocos: BlocoDaLista[], ids: string[]): BlocoDaLista[] {
    const restantes = new Map(blocos.map((b) => [b.id, b]));
    const novo: BlocoDaLista[] = [];
    for (const id of ids) {
      const b = restantes.get(id);
      if (b) { novo.push(b); restantes.delete(id); }
    }
    for (const b of restantes.values()) novo.push(b);
    return novo;
  }

  /**
   * Solta o arrasto: grava o plano de uma vez. UM checkpoint no começo — um
   * arrasto é UM passo do desfazer, por mais células que ele mexa.
   */
  function aplicarArvore(arrastado: HTMLElement | null = null): { celula: CelulaEscolhida | null; seguir: string | null } {
    const plano = planoDaArvore({ arrastado });
    st.aplicarBlocos(plano.blocks, { selecao: plano.selecao });
    return { celula: plano.celula, seguir: plano.seguir };
  }

  /**
   * Sobe a escada de mosaicos quando a prancha passou a ter mais figuras do que
   * o modelo atual desenha (ver `modeloParaFiguras` em blocks/prancha.mts).
   *
   * Recebe o BLOCO, não o id: quem chama é o plano, que trabalha numa cópia — e
   * é a cópia que precisa subir a escada antes de virar documento.
   */
  function subirEscada(prancha: BlocoDaLista | undefined): void {
    if (!prancha) return;
    const modelo = modeloParaFiguras(linhasComFigura(prancha.dados).length, prancha.dados.modelo);
    if (modelo !== prancha.dados.modelo) prancha.dados.modelo = modelo;
  }

  /** Atualiza apenas a seleção visual na barra lateral sem reconstruir o DOM. */
  function atualizarSelecao(): void {
    for (const raiz of [elLista, elListaRefs]) {
      if (!raiz) continue;
      for (const li of raiz.querySelectorAll<HTMLElement>('li[aria-selected="true"]')) {
        li.setAttribute('aria-selected', 'false');
      }
    }
    for (const gp of elLista.querySelectorAll<HTMLElement>('.pagina-grupo.pagina-atual')) {
      gp.classList.remove('pagina-atual');
    }
    const sel = st.selecao;
    if (!sel) return;
    const alvo = elLista.querySelector<HTMLElement>(`li[data-id="${sel}"]`)
      || elListaRefs.querySelector<HTMLElement>(`li[data-id="${sel}"]`);
    if (!alvo) return;
    alvo.setAttribute('aria-selected', 'true');
    alvo.closest('.pagina-grupo')?.classList.add('pagina-atual');
    const cel = celulaAtual?.();
    if (cel && cel.id === sel && cel.linha) {
      elLista.querySelector<HTMLElement>(`li.linha-filha[data-dona="${cel.id}"][data-linha="${cel.linha}"]`)
        ?.setAttribute('aria-selected', 'true');
    }
    const alteradas: HTMLElement[] = [];
    if (abrirCaminho(alvo, contexto, alteradas)) {
      const sempreAberto = document.documentElement.hasAttribute('data-blocos-sempre-abertos');
      for (const el of alteradas) sincronizarLinha(el, sempreAberto);
    }
  }

  return { desenhar, atualizarSelecao, ligarArrasto, estaArrastando: () => arrastando };
}
