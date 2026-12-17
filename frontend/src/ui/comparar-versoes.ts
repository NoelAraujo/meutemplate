// ============================================================================
// COMPARAR VERSÕES — a prévia lado a lado do aluno e do professor.
//
// O editor continua sendo o dono da coluna principal (a versão que está no
// documento). A segunda coluna é uma cópia SOMENTE LEITURA: chama o MESMO
// paginador com uma cópia rasa do documento e `material.versao` trocada em
// memória, e redesenha as folhas num painel `inert`/`aria-hidden`. O documento
// salvo (`st.doc` e `m.material`) não muda, e o modo não vai para o arquivo.
//
// ATENÇÃO — DUAS CÓPIAS: o desenhista de folhas do app (`app/folhas.ts`) é um
// singleton preso a `#paginas` e ao estado global, então não dá para criar uma
// segunda instância. Este módulo repete, só para leitura, a montagem da folha
// (cabeçalho corrente, fólio, prancha, pôster). Mudou a aparência da página lá?
// Confira aqui também, ou a comparação deixa de refletir o que sai de verdade.
//
// A rolagem das duas colunas é proporcional; a coluna da esquerda é sempre a do
// aluno e a da direita a do professor. Quando a versão em edição é a do
// professor, a coluna principal vai para a direita por `row-reverse` — o
// editor real continua sendo ela.
// ============================================================================

import * as st from '../state.ts';
import { esc } from '../esc.ts';
import { folioHTML } from '../app/folio-html.mts';
import { pxDe } from '../paginar/medidas.ts';
import { gruposDoDocumento, materialDoDocumento } from '../material.mts';
import type { Fatia, Nota, PaginaFinal } from '../paginar/tipos.ts';
import {
  documentoDaOutraVersao,
  escalaDaComparacao,
  outraVersao,
  preferenciaArmazenada,
  rolagemProporcional,
  rotuloDaVersao,
  valorDaPreferencia,
  versaoDoDocumento,
} from './comparar-versoes.mts';

const CHAVE_SESSAO = 'artbook-comparar-versoes-v1';
const CONSULTA_ESTREITA = '(max-width: 899px)';
const DICA_ESTREITA = 'Comparar versões precisa de uma tela com pelo menos 900px de largura.';
const VAO_ENTRE_FOLHAS_MM = 8;
const ALTURA_PAPEL_PADRAO_MM = 240;
/** Faixa reservada para a barra de rolagem do painel da outra versão. */
const RESERVA_SCROLLBAR_PX = 18;

/** O que o orquestrador empresta para a prévia paginar como o editor pagina. */
export interface DepsDaCompararVersoes {
  /** Página a cópia do documento pelo mesmo caminho do `renderizar()`. */
  paginarOutra(doc: typeof st.doc): { paginas: PaginaFinal[] };
}

interface ItensDaColuna {
  itens: Array<{ f: Fatia; gap: number }>;
  rodape?: Nota[];
  colunasPoster?: Array<ItensDaColuna | undefined>;
}

interface Estrutura {
  wrapper: HTMLElement;
  colunaPrincipal: HTMLElement;
  rotuloPrincipal: HTMLElement;
  colunaOutra: HTMLElement;
  rotuloOutra: HTMLElement;
  rolagemOutra: HTMLElement;
  conteudoOutra: HTMLElement;
  lupaOutra: HTMLElement;
  paginasOutra: HTMLElement;
  quantidadePaginas: number;
  desconectar(): void;
}

/** Cabeçalho corrente da UNIFESP: mesma marcação de `app/folhas.ts`. */
function cabecalhoCorrenteHTML(p: Pick<PaginaFinal, 'cabecalhoCorrente' | 'numeroCorrente'>): string {
  if (!p.cabecalhoCorrente || !p.numeroCorrente) return '';
  return `<div class="cabecalho-corrente" aria-hidden="true">`
    + `<span class="secao">${esc(p.cabecalhoCorrente)}</span>`
    + `<span class="separador">|</span>`
    + `<span class="pagina">${esc(p.numeroCorrente)}</span></div>`;
}

/** Preenche a coluna com as fatias do paginador (sem listeners: a prévia é inerte). */
function preencherColunaDeLeitura(coluna: Element | null, dados: ItensDaColuna | undefined): void {
  if (!coluna || !dados) return;
  if (!dados.colunasPoster && coluna.classList.contains('coluna-texto')
      && document.documentElement.dataset.familiaTemplate === 'poster') {
    preencherColunaDeLeitura(coluna, { ...dados, colunasPoster: [dados, { itens: [] }, { itens: [] }] });
    return;
  }
  if (dados.colunasPoster) {
    const grade = document.createElement('div');
    grade.className = 'poster-grade';
    dados.colunasPoster.forEach((conteudo, indice) => {
      const el = document.createElement('div');
      el.className = 'coluna poster-coluna';
      el.dataset.posterColuna = String(indice + 1);
      preencherColunaDeLeitura(el, conteudo);
      grade.append(el);
    });
    coluna.append(grade);
    return;
  }
  const itens = dados.itens || [];
  if (!itens.length && !coluna.classList.contains('poster-coluna')) return;
  const fluxo = document.createElement('div');
  fluxo.className = 'fluxo';
  for (const { f, gap } of itens) {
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

  const rodape = dados.rodape || [];
  if (rodape.length) {
    const rod = document.createElement('div');
    rod.className = 'rodape';
    rod.innerHTML = '<div class="regua"></div>' + rodape.map((nt) => (
      `<div class="nota"><span class="badge">${esc(nt.n)}</span>`
      + `<span class="texto" data-nota="${esc(nt.n)}" data-campo="nota"`
      + ` contenteditable="true" spellcheck="false">${nt.html ?? esc(nt.texto)}</span></div>`
    )).join('');
    coluna.appendChild(rod);
  }
}

/**
 * Desenha as folhas da outra versão num contêiner qualquer.
 *
 * Reproduz o desenho de `app/folhas.ts` sem os efeitos colaterais globais
 * (seleção, piscada, `#vazio`, variáveis de altura do livro): a prévia só
 * precisa mostrar o MESMO HTML e as mesmas classes de folha.
 */
function desenharFolhasSomenteLeitura(container: HTMLElement, paginas: PaginaFinal[]): void {
  container.innerHTML = '';
  const frag = document.createDocumentFragment();
  const lista: Array<PaginaFinal | null> = paginas.length ? paginas : [null];
  const perfil = document.documentElement.dataset.perfilDocumento || 'artbook';

  for (const p of lista) {
    const sec = document.createElement('section');
    sec.className = 'papel';
    sec.dataset.estiloDocumento = perfil;
    if (!p) {
      sec.dataset.paridade = 'impar';
      sec.dataset.pagina = '1';
      sec.innerHTML = '<div class="mancha"><div class="grade">'
        + '<div class="coluna coluna-nota"></div><div class="coluna coluna-texto"></div></div></div>';
      frag.appendChild(sec);
      continue;
    }

    sec.dataset.paridade = p.paridade;
    sec.dataset.pagina = String(p.numero);
    if (p.semFolio || p.paginaEspecial?.semFolio) sec.dataset.estiloPagina = 'empty';
    else if (p.paginaEspecial) sec.dataset.estiloPagina = 'pretextual';

    if (p.paginaEmBrancoUnip) {
      sec.classList.add('papel-em-branco-unip');
      frag.appendChild(sec);
      continue;
    }

    if (p.paginaEspecial) {
      sec.classList.add('papel-pretextual', `papel-pretextual-${p.paginaEspecial.id}`);
      sec.innerHTML = folioHTML(p)
        + `<article class="pagina-pretextual ${p.paginaEspecial.classes || ''}" data-id="${esc(p.paginaEspecial.blocoId || '')}" data-nome="${esc(p.paginaEspecial.titulo || 'Páginas pré-textuais')}" aria-label="${esc(p.paginaEspecial.id || '')}">${p.paginaEspecial.html}</article>`;
      frag.appendChild(sec);
      continue;
    }

    if (p.prancha) {
      sec.classList.add('papel-prancha', p.prancha.escuro ? 'papel-prancha-escura' : 'papel-prancha-clara');
      if (p.prancha.sangrar) sec.classList.add('papel-prancha-sangrada');
      const raio = Number(p.prancha.raio) || 0.62;
      const alturaPapelMm = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--papel-h'))
        || ALTURA_PAPEL_PADRAO_MM;
      sec.style.setProperty('--prancha-raio', `${(raio * alturaPapelMm).toFixed(2)}mm`);
      sec.innerHTML = (p.prancha.escuro ? '<div class="prancha-fundo"></div>' : '')
        + (p.prancha.escuro || p.prancha.sangrar ? '' : folioHTML(p))
        + `<div class="prancha-conteudo">${p.prancha.html}</div>`;
      frag.appendChild(sec);
      continue;
    }

    sec.innerHTML = (cabecalhoCorrenteHTML(p) || folioHTML(p))
      + `<div class="mancha">${p.capitulo || ''}<div class="grade">`
      + `<div class="coluna coluna-nota"></div><div class="coluna coluna-texto"></div>`
      + '</div></div>';
    preencherColunaDeLeitura(sec.querySelector('.coluna-nota'), p.nota as ItensDaColuna | undefined);
    preencherColunaDeLeitura(sec.querySelector('.coluna-texto'), p.texto as ItensDaColuna | undefined);
    frag.appendChild(sec);
  }

  container.appendChild(frag);
}

export function criarCompararVersoes(deps: DepsDaCompararVersoes) {
  const botao = document.getElementById('comparar-versoes') as HTMLButtonElement | null;
  const valor = document.getElementById('valor-comparar-versoes');
  const consultaEstreita = window.matchMedia(CONSULTA_ESTREITA);

  let preferido = (() => {
    try { return preferenciaArmazenada(window.sessionStorage.getItem(CHAVE_SESSAO)); }
    catch { return false; }
  })();
  let estrutura: Estrutura | null = null;
  let sincronizando = false;

  const temExercicios = (): boolean => {
    const material = materialDoDocumento(st.doc.metadadosAcademicos);
    return gruposDoDocumento(st.doc.blocks, material).length > 0;
  };

  function atualizarBotao(ativo: boolean, estreita: boolean, visivel: boolean): void {
    if (botao) {
      botao.hidden = !visivel;
      botao.dataset.dica ??= botao.title || '';
      botao.disabled = estreita;
      botao.title = estreita ? DICA_ESTREITA : (botao.dataset.dica || '');
      botao.setAttribute('aria-checked', String(ativo));
      botao.setAttribute('aria-pressed', String(ativo));
    }
    if (valor) valor.textContent = ativo ? 'Ligado' : 'Desligado';
  }

  function atualizarRotulos(e: Estrutura): void {
    const versaoPrincipal = versaoDoDocumento(st.doc);
    const versaoOutra = outraVersao(versaoPrincipal);
    e.wrapper.dataset.versaoAtual = versaoPrincipal;
    e.colunaPrincipal.dataset.versao = versaoPrincipal;
    e.colunaOutra.dataset.versao = versaoOutra;
    e.rotuloPrincipal.textContent = rotuloDaVersao(versaoPrincipal);
    e.rotuloOutra.textContent = rotuloDaVersao(versaoOutra);
    e.colunaOutra.setAttribute('aria-label', `${rotuloDaVersao(versaoOutra)} (somente leitura)`);
  }

  function renderizarOutra(e: Estrutura): void {
    const docOutra = documentoDaOutraVersao(st.doc as unknown as Record<string, unknown>) as unknown as typeof st.doc;
    let paginas: PaginaFinal[];
    try {
      paginas = deps.paginarOutra(docOutra).paginas || [];
    } catch (erro) {
      const mensagem = (erro as Error | null)?.message || String(erro);
      e.paginasOutra.innerHTML = `<p class="comparar-erro">Não foi possível gerar a prévia desta versão: ${esc(mensagem)}</p>`;
      e.quantidadePaginas = 1;
      return;
    }
    desenharFolhasSomenteLeitura(e.paginasOutra, paginas);
    e.quantidadePaginas = Math.max(1, paginas.length);
  }

  function ajustarLayout(e: Estrutura): void {
    const area = e.wrapper.parentElement;
    if (!area) return;
    const estilosArea = getComputedStyle(area);
    const paddingL = parseFloat(estilosArea.paddingLeft) || 0;
    const paddingR = parseFloat(estilosArea.paddingRight) || 0;
    const paddingT = parseFloat(estilosArea.paddingTop) || 0;
    const paddingB = parseFloat(estilosArea.paddingBottom) || 0;
    const estilosWrapper = getComputedStyle(e.wrapper);
    const gap = parseFloat(estilosWrapper.columnGap) || parseFloat(estilosWrapper.gap) || 0;
    const larguraDisponivel = Math.max(0, area.clientWidth - paddingL - paddingR);
    const larguraColuna = Math.max(0, (larguraDisponivel - gap) / 2);
    const estilosRaiz = getComputedStyle(document.documentElement);
    const papelW = pxDe(estilosRaiz.getPropertyValue('--papel-w'));
    const spreadGap = pxDe(estilosRaiz.getPropertyValue('--spread-gap'));
    const pares = document.documentElement.dataset.paginasPares === 'sim'
      || document.documentElement.dataset.revista === 'sim';
    const larguraFolha = pares ? papelW * 2 + spreadGap : papelW;
    const zoomEditor = parseFloat(estilosRaiz.getPropertyValue('--zoom')) || 1;
    // A folha cabe na coluna JÁ descontando a barra de rolagem da direita; as
    // duas colunas continuam ocupando a metade da área (a folha fica centrada).
    const escala = escalaDaComparacao(zoomEditor, Math.max(0, larguraColuna - RESERVA_SCROLLBAR_PX), larguraFolha);
    e.wrapper.style.setProperty('--zoom', String(escala));
    e.wrapper.style.setProperty('--comparar-largura-coluna', `${larguraColuna}px`);

    // A altura da outra versão é dela, não do documento em edição: a `.lupa`
    // da direita usa as variáveis locais, enquanto a principal herda o `:root`.
    const papelH = parseFloat(estilosRaiz.getPropertyValue('--papel-h')) || ALTURA_PAPEL_PADRAO_MM;
    const quantidade = Math.max(1, e.quantidadePaginas);
    const alturaLivro = quantidade * papelH + (quantidade - 1) * VAO_ENTRE_FOLHAS_MM;
    const aberturas = Math.ceil(quantidade / 2);
    const alturaRevista = aberturas * papelH + (aberturas - 1) * VAO_ENTRE_FOLHAS_MM;
    e.lupaOutra.style.setProperty('--altura-livro', `${alturaLivro}mm`);
    e.lupaOutra.style.setProperty('--altura-revista', `${alturaRevista}mm`);

    // O painel da direita fica preso à área visível; a altura acompanha a área.
    const alturaVisivel = Math.max(160, area.clientHeight - paddingT - paddingB);
    e.colunaOutra.style.height = `${alturaVisivel}px`;
  }

  function montarEstrutura(): Estrutura | null {
    const area = document.querySelector<HTMLElement>('.app > .area') ?? document.querySelector<HTMLElement>('.area');
    const lupa = area?.querySelector<HTMLElement>(':scope > .lupa') ?? null;
    if (!area || !lupa || lupa.parentElement !== area) return null;

    const wrapper = document.createElement('div');
    wrapper.className = 'comparar-versoes';

    const colunaPrincipal = document.createElement('div');
    colunaPrincipal.className = 'comparar-coluna comparar-coluna-principal';
    const rotuloPrincipal = document.createElement('div');
    rotuloPrincipal.className = 'comparar-rotulo';
    rotuloPrincipal.textContent = rotuloDaVersao(versaoDoDocumento(st.doc));

    const colunaOutra = document.createElement('section');
    colunaOutra.className = 'comparar-coluna comparar-coluna-outra';
    colunaOutra.setAttribute('role', 'region');
    const rotuloOutra = document.createElement('div');
    rotuloOutra.className = 'comparar-rotulo';
    rotuloOutra.textContent = rotuloDaVersao(outraVersao(versaoDoDocumento(st.doc)));

    const rolagemOutra = document.createElement('div');
    rolagemOutra.className = 'comparar-rolagem';
    const conteudoOutra = document.createElement('div');
    conteudoOutra.className = 'comparar-conteudo';
    conteudoOutra.setAttribute('inert', '');
    conteudoOutra.setAttribute('aria-hidden', 'true');
    const lupaOutra = document.createElement('div');
    lupaOutra.className = 'lupa comparar-lupa';
    const paginasOutra = document.createElement('div');
    paginasOutra.className = 'paginas comparar-paginas';
    lupaOutra.append(paginasOutra);
    conteudoOutra.append(lupaOutra);
    rolagemOutra.append(conteudoOutra);
    colunaOutra.append(rotuloOutra, rolagemOutra);

    area.insertBefore(wrapper, lupa);
    wrapper.append(colunaPrincipal, colunaOutra);
    colunaPrincipal.append(rotuloPrincipal, lupa);
    document.documentElement.dataset.compararVersoes = 'sim';

    let quadroLocal: number | undefined;
    const agendarReset = (): void => {
      if (quadroLocal !== undefined) cancelAnimationFrame(quadroLocal);
      quadroLocal = requestAnimationFrame(() => {
        quadroLocal = undefined;
        sincronizando = false;
      });
    };

    const aoRolarArea = (): void => {
      if (sincronizando) return;
      sincronizando = true;
      const alvo = rolagemProporcional(
        area.scrollTop, area.scrollHeight, area.clientHeight,
        rolagemOutra.scrollHeight, rolagemOutra.clientHeight,
      );
      if (Math.abs(rolagemOutra.scrollTop - alvo) >= 1) rolagemOutra.scrollTop = alvo;
      agendarReset();
    };
    const aoRolarOutra = (): void => {
      if (sincronizando) return;
      sincronizando = true;
      const alvo = rolagemProporcional(
        rolagemOutra.scrollTop, rolagemOutra.scrollHeight, rolagemOutra.clientHeight,
        area.scrollHeight, area.clientHeight,
      );
      if (Math.abs(area.scrollTop - alvo) >= 1) area.scrollTop = alvo;
      agendarReset();
    };
    const aoMudarLayout = (): void => {
      if (estrutura) ajustarLayout(estrutura);
    };

    area.addEventListener('scroll', aoRolarArea, { passive: true });
    rolagemOutra.addEventListener('scroll', aoRolarOutra, { passive: true });
    window.addEventListener('resize', aoMudarLayout);
    window.addEventListener('artbook:zoom', aoMudarLayout);
    window.addEventListener('artbook:paginas-pares', aoMudarLayout);
    window.addEventListener('artbook:revista', aoMudarLayout);
    const observador = new ResizeObserver(aoMudarLayout);
    observador.observe(area);

    const nova: Estrutura = {
      wrapper, colunaPrincipal, rotuloPrincipal, colunaOutra, rotuloOutra,
      rolagemOutra, conteudoOutra, lupaOutra, paginasOutra,
      quantidadePaginas: 1,
      desconectar() {
        if (quadroLocal !== undefined) cancelAnimationFrame(quadroLocal);
        observador.disconnect();
        area.removeEventListener('scroll', aoRolarArea);
        rolagemOutra.removeEventListener('scroll', aoRolarOutra);
        window.removeEventListener('resize', aoMudarLayout);
        window.removeEventListener('artbook:zoom', aoMudarLayout);
        window.removeEventListener('artbook:paginas-pares', aoMudarLayout);
        window.removeEventListener('artbook:revista', aoMudarLayout);
        sincronizando = false;
        area.insertBefore(lupa, wrapper);
        wrapper.remove();
        delete document.documentElement.dataset.compararVersoes;
      },
    };
    return nova;
  }

  function sincronizarRolagemDoPrincipal(e: Estrutura): void {
    const area = e.wrapper.parentElement;
    if (!area) return;
    sincronizando = true;
    const alvo = rolagemProporcional(
      area.scrollTop, area.scrollHeight, area.clientHeight,
      e.rolagemOutra.scrollHeight, e.rolagemOutra.clientHeight,
    );
    if (Math.abs(e.rolagemOutra.scrollTop - alvo) >= 1) e.rolagemOutra.scrollTop = alvo;
    requestAnimationFrame(() => { sincronizando = false; });
  }

  /** Reflete o documento na tela e no menu. Chamado pelo `renderizar()` do app. */
  function sincronizar(): void {
    const estreita = consultaEstreita.matches;
    const visivel = temExercicios();
    const ativo = preferido && !estreita && visivel;

    if (ativo) {
      if (!estrutura) estrutura = montarEstrutura();
      if (estrutura) {
        atualizarRotulos(estrutura);
        renderizarOutra(estrutura);
        ajustarLayout(estrutura);
        sincronizarRolagemDoPrincipal(estrutura);
      }
    } else if (estrutura) {
      const antiga = estrutura;
      estrutura = null;
      antiga.desconectar();
    }

    atualizarBotao(!!estrutura, estreita, visivel);
  }

  botao?.addEventListener('click', () => {
    if (consultaEstreita.matches || !temExercicios()) return;
    preferido = !preferido;
    try { window.sessionStorage.setItem(CHAVE_SESSAO, valorDaPreferencia(preferido)); }
    catch { /* sessão sem storage: a escolha vale até recarregar */ }
    sincronizar();
  });
  consultaEstreita.addEventListener('change', () => sincronizar());

  sincronizar();
  return { sincronizar };
}
