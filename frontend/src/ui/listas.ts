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

import Sortable from '../../vendor/sortable/sortable.esm.js';
import * as st from '../state.ts';
import { blocks } from '../blocks/registry.ts';
import { esc } from '../esc.ts';
import { textoSimples } from '../inline.ts';
import { TIPO_BLOCO, TIPO_LINHA_PRANCHA } from '../constants.ts';
import {
  blocosDaLinha, linhaDoBloco, linhasComFigura, modeloParaFiguras, tipoDaLinha,
  type LinhaPrancha,
} from '../blocks/prancha.mts';
import { agruparPorPagina, idParaPaginas, type PaginaPaginada } from './paginas-dos-blocos.mts';
import { gerarPaginasPosTextuaisUnip } from '../perfis/pretextuais-unip.mts';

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
  elListaPretextuais?: HTMLElement | null;
  elPainelPretextuais?: HTMLElement | null;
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
  /** Rola a folha até a página. */
  irParaPagina: (numero: number) => void;
  /** Escolhe a célula clicada na lista (o app abre o painel dela). */
  selecionarCelula: (id: string, linha: string | null, tipo: string | null) => void;
  aoMudarEstrutura?: () => void;
  aoAdicionarPosTextual?: (tipo: string | undefined) => void;
}

/** O que os callbacks do Sortable (vendor) entregam. */
interface EventoDoSortable {
  item: HTMLElement;
  from: HTMLElement;
  to: HTMLElement;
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
  elLista, elListaPretextuais = null, elPainelPretextuais = null, elListaRefs, numeros, paginas, referenciasCitadas, celulaAtual, redesenhar,
  previsualizarDocumento, destacar, irParaPagina, selecionarCelula,
  aoMudarEstrutura = () => {}, aoAdicionarPosTextual = () => {},
}: OpcoesDasListas): { desenhar: () => void; ligarArrasto: () => void; estaArrastando: () => boolean } {
  // Um arrasto termina com um clique; sem esta trava o bloco seria selecionado
  // logo depois de solto, e o clique poderia cair num botão da linha.
  let arrastouRecentemente = false;
  /** Um arrasto está em andamento (o app consulta para não redesenhar no meio). */
  let arrastando = false;
  /** As listas de cada página são recriadas a cada desenho, e o Sortable junto. */
  let opcoesDoArrasto: OpcoesDeArrasto | null = null;
  let sortablesDasListas: SortableCriado[] = [];

  /**
   * Desenha as DUAS listas: os blocos do fluxo do livro (na ordem do livro) e,
   * separadas, as referências.
   */
  function desenhar(): void {
    // Trocar as listas no meio de um arrasto tiraria do Sortable a linha que
    // está na mão dele. Ao soltar, o `onEnd` redesenha tudo.
    if (arrastando) return;
    const ctx: Ctx = { numeros: numeros() };
    const citadas = new Set(referenciasCitadas().map((r) => r.chave));
    const unipAtivo = st.doc.estilo?.id === 'tcc-unip';
    const tipoPretextualAtivo = unipAtivo ? TIPO_BLOCO.PRETEXTUAIS_UNIP
      : st.doc.estilo?.id === 'tg-ita' ? TIPO_BLOCO.PRETEXTUAIS_ITA : null;
    const tiposPretextuais = new Set<string>([TIPO_BLOCO.PRETEXTUAIS_ITA, TIPO_BLOCO.PRETEXTUAIS_UNIP]);
    const todosDoDocumento: BlocoDaLista[] = st.doc.blocks;
    const todosPretextuais = todosDoDocumento.filter((b) => tiposPretextuais.has(b.tipo));
    const pretextuais = tipoPretextualAtivo
      ? todosPretextuais.filter((b) => b.tipo === tipoPretextualAtivo) : [];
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

    if (elPainelPretextuais) {
      elPainelPretextuais.hidden = pretextuais.length === 0;
      const paginasIniciais = contarPaginasPretextuais(paginas());
      const titulo = elPainelPretextuais.querySelector('#titulo-painel-pretextuais');
      if (titulo && paginasIniciais > 0) {
        const perfil = unipAtivo ? 'TCC UNIP' : 'TG ITA';
        titulo.textContent = `Pré-textuais · ${perfil} · páginas 01–${String(paginasIniciais).padStart(2, '0')}`;
      }
    }
    if (elListaPretextuais) {
      elListaPretextuais.innerHTML = '';
      for (const b of pretextuais) {
        const def = definicao(b.tipo)!;
        const li = document.createElement('li');
        li.dataset.id = b.id;
        li.className = 'bloco-pretextual-fixo';
        li.setAttribute('aria-selected', String(b.id === st.selecao));
        li.innerHTML = '<span class="ord" aria-hidden="true">•</span>'
          + `<span class="rot"><b>${esc(def.label)}</b> <span>${esc(def.resumo?.(b, ctx) || '')}</span></span>`
          + '<span class="acoes"><button class="icone" data-act="del" title="Remover elementos pré-textuais" aria-label="Remover elementos pré-textuais">✕</button></span>';
        elListaPretextuais.appendChild(li);
      }
    }

    // Os blocos pós-textuais são desenhados em grupos próprios abaixo, mas
    // usam o mesmo renderer de linha que os blocos do fluxo principal.
    const porId = new Map(todosDoFluxo.map((b) => [b.id, b]));
    const grupos = agruparPorPagina(doFluxo.map((b) => b.id), idParaPaginas(paginas()));
    elLista.innerHTML = '';
    const frag = document.createDocumentFragment();
    let ordem = 0;
    if (unipAtivo) {
      const comandos = document.createElement('li');
      comandos.className = 'comandos-pos-textuais';
      comandos.innerHTML = '<span>Apêndices e anexos</span>'
        + '<div><button type="button" data-adicionar-pos-textual="apendice">+ Novo apêndice</button>'
        + '<button type="button" data-adicionar-pos-textual="anexo">+ Novo anexo</button></div>';
      frag.appendChild(comandos);
    }
    for (const grupo of grupos) {
      const linhas = grupo.ids.map((id) => linhaDeBloco({ b: porId.get(id), ordem: ++ordem, ctx, citadas }));
      frag.appendChild(grupoDePagina(grupo.pagina, linhas));
    }
    if (unipAtivo && pretextuais.length) {
      const estrutura = pretextuais[0];
      const mapaPaginas = idParaPaginas(paginas());
      const elementosPosTextuais = gerarPaginasPosTextuaisUnip({
        id: estrutura.id, dados: estrutura.dados, blocos: st.doc.blocks, incluirDesativados: true,
      });
      for (const pos of elementosPosTextuais) {
        const pertencentes = posTextuais.filter((b) => {
          const destino = b.dados._posTextual!;
          return (destino.grupo || (destino.campo === 'conteudoApendice' ? '__apendice-unip' : '__anexo-unip')) === pos.grupo;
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
          const linhas = ids.map((id) => linhaDeBloco({ b: porId.get(id), ordem: ++ordem, ctx, citadas }));
          frag.appendChild(grupoDePagina(pagina, linhas, {
            posTextual: { id: estrutura.id, campo: pos.campo, grupo: pos.grupo, letra: pos.letra,
              tipoElemento: pos.tipoElemento, marcadorId: marker?.id },
            titulo: `${label}${pagina ? ` · página ${String(pagina).padStart(2, '0')}` : ''}`,
          }));
        }
      }
    }
    elLista.appendChild(frag);
    ligarArrastoDasListas();

    elListaRefs.innerHTML = '';
    const fragRefs = document.createDocumentFragment();
    deFora.forEach((b, i) => fragRefs.appendChild(linhaDeBloco({ b, ordem: i + 1, ctx, citadas })));
    elListaRefs.appendChild(fragRefs);
  }

  /** Conta as folhas iniciais do documento, inclusive versos em branco UNIP. */
  function contarPaginasPretextuais(listaPaginas: readonly PaginaPaginada[] | null | undefined): number {
    if (!Array.isArray(listaPaginas)) return 0;
    let total = 0;
    for (const pagina of listaPaginas) {
      if (pagina.paginaEspecial && !pagina.paginaEspecial.id?.startsWith('__')) total += 1;
      else if (pagina.paginaEmBrancoUnip) total += 1;
      else break;
    }
    return total;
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
    li.className = 'pagina-grupo';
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
      li.innerHTML = `<button type="button" class="pagina-cabecalho" title="${posTextual?.marcadorId ? 'Selecionar elemento pós-textual' : 'Ir para esta página'}">`
        + `<span class="pagina-titulo">${esc(nome)}</span><span class="pagina-seta" aria-hidden="true">›</span>`
        + '</button>';
    } else if (titulo) {
      li.innerHTML = `<div class="pagina-cabecalho pagina-cabecalho-pos-textual"><span class="pagina-titulo">${esc(titulo)}</span></div>`;
    }
    const ol = document.createElement('ol');
    ol.className = 'pagina-blocos';
    if (pagina !== null) ol.setAttribute('aria-label', `Blocos da página ${pagina}`);
    for (const linha of linhas) ol.appendChild(linha);
    li.appendChild(ol);
    return li;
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
    li.setAttribute('aria-selected', String(b!.id === st.selecao));
    const nomeBloco = b!.tipo === TIPO_BLOCO.PRANCHA && st.doc.estilo?.id === 'tg-ita'
      ? 'Figura composta' : def.label;
    li.innerHTML = `<span class="ord" title="Arraste para mover">${ordem}</span>`
      + `<span class="rot">${marca} <b>${esc(nomeBloco)}</b> <span>${esc(resumo)}</span></span>`
      + '<span class="acoes">'
      + '<button class="icone" data-act="up"   title="Subir">↑</button>'
      + '<button class="icone" data-act="down" title="Descer">↓</button>'
      + '<button class="icone" data-act="dup"  title="Duplicar">⎘</button>'
      + '<button class="icone" data-act="del"  title="Excluir">✕</button>'
      + '</span>';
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
    const adicionarPosTextual = alvo?.closest<HTMLElement>('[data-adicionar-pos-textual]');
    if (adicionarPosTextual) {
      aoAdicionarPosTextual(adicionarPosTextual.dataset.adicionarPosTextual);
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
    if (act === 'up')   st.moveBlock(id, -1);
    if (act === 'down') st.moveBlock(id, +1);
    if (act === 'dup')  st.duplicateBlock(id);
    if (act === 'del')  st.removeBlock(id);
    if (act === 'up' || act === 'down' || act === 'dup' || act === 'del') aoMudarEstrutura();
    redesenhar({ inspetor: true });
    // mover/duplicar: mostra onde foi parar
    if (act !== 'del') destacar(st.selecao);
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
  elListaPretextuais?.addEventListener('click', aoClicar);
  elListaRefs.addEventListener('click', aoClicar);

  /** Destaca o grupo da página onde o bloco vai cair (ou nenhum, com `null`). */
  function marcarAlvo(lista: Element | null | undefined): void {
    const alvo = lista?.closest('.pagina-grupo') || null;
    for (const grupo of elLista.querySelectorAll('.pagina-grupo.pagina-alvo')) {
      if (grupo !== alvo) grupo.classList.remove('pagina-alvo');
    }
    alvo?.classList.add('pagina-alvo');
  }

  /**
   * A ordem do livro é a das linhas no DOM, atravessando os grupos de página, e
   * as referências depois. Uma linha de CÉLULA que ficou no fluxo entra pelos
   * ids que o plano lhe deu — no DOM ela ainda é uma linha até o commit.
   */
  function ordemDaArvore(novosPorLinha: Map<string, string[]>): string[] {
    // Elementos pré-textuais ficam fora da sequência reordenável de conteúdo.
    const blocos: BlocoDaLista[] = st.doc.blocks;
    const tiposDaSequencia: string[] = [TIPO_BLOCO.PRETEXTUAIS_ITA, TIPO_BLOCO.PRETEXTUAIS_UNIP];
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
    // Nas listas do fluxo: os blocos do fluxo e as células que saem da prancha.
    if (celula) return true;
    const bloco = st.blocoPorId(el.dataset.id) as BlocoDaLista | null;
    const def = bloco ? definicao(bloco.tipo) : undefined;
    return !!def && !def.foraDoFluxo;
  }

  /**
   * Uma instância do Sortable por lista, todas no MESMO grupo: o bloco passa de
   * uma página para a outra, entra na prancha e sai dela. As antigas morrem
   * junto com as listas delas.
   */
  function ligarArrastoDasListas(): void {
    sortablesDasListas.forEach((s) => s.destroy());
    sortablesDasListas = [];
    const comum = opcoesDoArrasto;
    if (!comum) return;
    const listas = [
      ...elLista.querySelectorAll<HTMLElement>('.pagina-blocos'),
      ...elLista.querySelectorAll<HTMLElement>('.prancha-filhos'),
    ];
    for (const ol of listas) {
      sortablesDasListas.push(Sortable.create(ol, {
        ...comum,
        group: { name: 'fluxo', put: (to: { el: Element }, from: unknown, el: HTMLElement) => aceitaNaLista(to.el, el) },
        onStart: (e: EventoDoSortable) => { comum.onStart(e); marcarAlvo(e.from); },
        onMove: (e: EventoDoSortable) => { marcarAlvo(e.to); },
        onEnd: (e: EventoDoSortable) => { marcarAlvo(null); comum.onEnd(e); },
      }));
    }
  }

  /** Arrastar para reordenar (SortableJS, vendorizado). */
  function ligarArrasto(): void {
    const comum: OpcoesDeArrasto = {
      animation: 140,
      // `forceFallback`: o arrasto nativo do HTML5 desenha um fantasma que é uma
      // captura da tela e ignora as nossas classes de estilo. O fallback usa
      // eventos de ponteiro e desenha o clone com a cara do app.
      forceFallback: true,
      fallbackOnBody: true,      // o clone não fica preso no painel que rola
      fallbackTolerance: 3,      // tremor de clique não vira arrasto
      filter: '.acoes',          // os botões da linha não iniciam arrasto
      preventOnFilter: true,
      ghostClass: 'arrastando-fantasma',
      chosenClass: 'arrastando',
      dragClass: 'arrastando-ativo',
      onStart: () => { arrastando = true; },
      // O Sortable já moveu a linha no DOM quando emite `change`. A folha passa
      // a acompanhar o documento que a ÁRVORE representa AGORA — inclusive
      // quando o que mudou foi a ESTRUTURA (célula saindo da prancha, bloco
      // entrando nela), e não só a ordem. A lista sob o ponteiro não é
      // reconstruída: só as folhas.
      //
      // `seguir` é o bloco que está NA MÃO: o app rola até ele quando ele cai
      // fora da vista (é o que faz a TELA acompanhar, e não só o desenho).
      onChange: (e) => {
        const plano = planoDaArvore({ arrastado: e.item });
        previsualizarDocumento(plano.blocks, { seguir: plano.seguir });
      },
      onEnd: () => {
        arrastando = false;
        arrastouRecentemente = true;
        setTimeout(() => { arrastouRecentemente = false; }, 250);
        // Em microtask: o redesenho destrói as listas e o Sortable delas, e o
        // Sortable ainda trabalha (save, limpeza) depois do `end`.
        queueMicrotask(() => {
          const resultado = aplicarArvore();
          aoMudarEstrutura();
          // Soltar numa prancha abre o painel da célula que chegou; soltar uma
          // célula no fluxo deixa o bloco novo selecionado.
          if (resultado.celula) selecionarCelula(resultado.celula.id, resultado.celula.linha, resultado.celula.tipo);
          else redesenhar({ inspetor: true });
        });
      },
    };
    // Grupos diferentes: um parágrafo não pode ser solto dentro da lista de
    // referências, nem uma referência dentro do fluxo. As listas do fluxo e as
    // sublistas das pranchas são ligadas a cada desenho.
    opcoesDoArrasto = comum;
    ligarArrastoDasListas();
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
    const blocos: BlocoDaLista[] = structuredClone(st.doc.blocks);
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
        blocos.push({ id, tipo: conv!.tipo, dados: conv!.dados as DadosDaLista });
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
          if (selecao === bloco.id) selecao = blocos[Math.min(i, blocos.length - 1)]?.id ?? null;
          novas.push(linha);
          celula.valor = { id: dona, linha: linha.id!, tipo: tipoDaLinha(linha) };
        }
      }
      const prancha = blocos.find((b) => b.id === dona);
      if (!prancha) continue;
      prancha.dados.linhas = novas;
      subirEscada(prancha);
    }

    // 3) A ordem do livro são os DOIS grupos: o fluxo na ordem da lista, e as
    //    referências depois (elas não caem no meio do texto).
    const blocksOrdenados = reordenarLocal(blocos, ordemDaArvore(novosPorLinha));
    for (const grupo of elLista.querySelectorAll<HTMLElement>('.pagina-grupo[data-pos-textual-campo]')) {
      for (const li of grupo.querySelector(':scope > .pagina-blocos')?.children || []) {
        const bloco = blocksOrdenados.find((b) => b.id === (li as HTMLElement).dataset.id);
        if (bloco) bloco.dados._posTextual = { id: grupo.dataset.posTextualId, campo: grupo.dataset.posTextualCampo,
          grupo: grupo.dataset.posTextualGrupo, letra: grupo.dataset.posTextualLetra, tipoElemento: grupo.dataset.posTextualTipo };
      }
    }
    const posTextualIds = new Set([...elLista.querySelectorAll<HTMLElement>('.pagina-grupo[data-pos-textual-campo] > .pagina-blocos > li[data-id]')]
      .map((li) => li.dataset.id));
    for (const grupo of elLista.querySelectorAll<HTMLElement>('.pagina-grupo:not([data-pos-textual-campo])')) {
      for (const li of grupo.querySelector(':scope > .pagina-blocos')?.children || []) {
        const bloco = blocksOrdenados.find((b) => b.id === (li as HTMLElement).dataset.id);
        if (bloco && !posTextualIds.has(bloco.id)) delete bloco.dados._posTextual;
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
  function aplicarArvore(): { celula: CelulaEscolhida | null } {
    const plano = planoDaArvore();
    st.aplicarBlocos(plano.blocks, { selecao: plano.selecao });
    return { celula: plano.celula };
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

  return { desenhar, ligarArrasto, estaArrastando: () => arrastando };
}
