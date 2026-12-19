import { mmDe } from '../paginar/medidas.ts';
// filepath: web/src/app/folhas.ts
// ============================================================================
// AS FOLHAS DE PAPEL — o desenho do que o paginador decidiu.
//
// `desenharFolhas` monta as `<section class="papel">` (comum, pré-textual,
// prancha, em branco), `preencherColuna` distribui as fatias na coluna, e
// `colherNotas` monta o mapa das notas de rodapé desenhadas. É fábrica só por
// causa de `desenharPainelReferencias`, que pede um redesenho ao orquestrador.
// ============================================================================

import { $, elPaginas, elVazio } from './dom.ts';
import { estado } from './estado.ts';
import * as st from '../state.ts';
import { esc } from '../esc.ts';
import { folioHTML } from './folio-html.mts';
import { referenciasCitadas } from '../exportar.ts';
import { atualizarEmpilhamentoPretextuais } from '../ui/empilhar-pretextuais.mts';
import { marcarSelecao, pintarPiscada } from './selecao.ts';
import { COLUNA, TIPO_BLOCO } from '../constants.ts';
import { medir as medirPerf, perfAtivo, registrar } from '../perf.mts';
import type { Fatia, Nota, PaginaFinal } from '../paginar.ts';
import type { MapaNotas } from '../editar.ts';

/** O que o desenho das folhas precisa do ponto de entrada. */
export interface DepsDasFolhas {
  renderizar(opcoes?: { inspetor?: boolean }): boolean | undefined;
}

export function criarFolhas(deps: DepsDasFolhas) {
/**
 * Folhas que sobrevivem de um desenho para o outro. A chave é a assinatura do
 * que a folha mostra (o objeto da página + o contexto que o desenho lê); folha
 * com a mesma assinatura é a MESMA marcação, então o nó fica onde está — sem
 * reconstruir, sem perder foco, cursor nem rolagem. Quem muda o DOM da folha
 * sem passar pelo documento (digitação direta) invalida a assinatura abaixo.
 */
const assinaturas = new WeakMap<Element, string>();
elPaginas.addEventListener('input', (e) => {
  const folha = (e.target as Element | null)?.closest?.('.papel');
  if (folha) assinaturas.delete(folha);
}, true);

/** Qualquer parte pode pedir o desenho do zero (e os testes comparam os dois caminhos). */
let geracao = 0;
document.addEventListener('artbook:invalidar-folhas', () => { geracao += 1; });

/** O que, fora da página, entra na marcação da folha. */
function contextoDoDesenho(alturaPapelMm: number): string {
  const raiz = document.documentElement.dataset;
  const capa = st.doc.blocks.find((b) => b.tipo === TIPO_BLOCO.CAPA);
  return [geracao, alturaPapelMm, raiz.perfilDocumento, raiz.familiaTemplate, raiz.composicao, raiz.revista,
    raiz.perfilDocumento === 'nuwell-report' ? JSON.stringify([capa?.dados, st.doc.metadadosAcademicos?.titulo]) : ''].join('|');
}

function assinaturaDaFolha(p: PaginaFinal, contexto: string): string | null {
  try { return `${contexto}#${JSON.stringify(p)}`; } catch { return null; }
}
/**
 * O cabeçalho corrente da UNIFESP: "Nome da seção | página", no alto à direita,
 * nas folhas de CONTINUAÇÃO (norma 2.6 — "se quiser poderá colocar o título de
 * cada seção primária no cabeçalho antes do número da página"). A folha que abre
 * a seção não leva: ela já traz o próprio título.
 */
function cabecalhoCorrenteHTML(p: Pick<PaginaFinal, "cabecalhoCorrente" | "numeroCorrente">) {
  if (!p.cabecalhoCorrente || !p.numeroCorrente) return "";
  return `<div class="cabecalho-corrente" aria-hidden="true">`
    + `<span class="secao">${esc(p.cabecalhoCorrente)}</span>`
    + `<span class="separador">|</span>`
    + `<span class="pagina">${esc(p.numeroCorrente)}</span></div>`;
}

function nuwellCabecalhoRodapeHTML(p: PaginaFinal, perfil: string): string | null {
  if (perfil !== 'nuwell-report') return null;
  if (p.semFolio || p.paginaEspecial?.semFolio) return '';
  const capa = st.doc.blocks.find((b) => b.tipo === TIPO_BLOCO.CAPA);
  const cabEsq = String(capa?.dados?.cabecalho || capa?.dados?.etiqueta || 'NUWELL / REPORT').trim();
  const rodEsq = String(capa?.dados?.titulo || st.doc.metadadosAcademicos?.titulo || 'Nuwell-Report').trim();
  const num = p.folioSimples || p.numeroCorrente || String(p.numero || '');
  const topo = p.cabecalhoCorrente
    ? `<header class="nr-cabecalho" aria-hidden="true">`
      + `<span class="nr-cab-esq">${esc(cabEsq)}</span>`
      + `<span class="nr-cab-dir">${esc(p.cabecalhoCorrente)}</span></header>`
    : '';
  const rodape = num
    ? `<footer class="nr-rodape" aria-hidden="true">`
      + `<span class="nr-rod-esq">${esc(rodEsq)}</span>`
      + `<span class="nr-rod-dir">${esc(num)}</span></footer>`
    : '';
  return topo + rodape;
}

/**
 * Deixa em `#paginas` exatamente `desejadas`, na ordem, sem mexer nos nós que
 * já estão no lugar certo (mover um nó focado o faria perder o foco).
 * O que não está na lista (folhas velhas, leques de pilha) sai.
 */
function reconciliar(desejadas: readonly HTMLElement[]) {
  const manter = new Set<Node>(desejadas);
  for (const filho of [...elPaginas.children]) if (!manter.has(filho)) filho.remove();
  let cursor: Element | null = elPaginas.firstElementChild;
  for (const folha of desejadas) {
    if (cursor === folha) { cursor = cursor.nextElementSibling; continue; }
    elPaginas.insertBefore(folha, cursor);
  }
}

function ajustarLinhasLatex(folhas: ReadonlySet<HTMLElement>) {
  const linhas = [...folhas].flatMap(folha => [...folha.querySelectorAll<HTMLElement>('.linha-latex')])
    .filter((linha) => !linha.closest('.par-latex'));
  if (!linhas.length) return;
  // Solicita o layout antes de esperar pelas fontes usadas nessas folhas.
  elPaginas.getBoundingClientRect();
  void document.fonts.ready.then(() => {
    const medidas = linhas.flatMap(linha => {
      const paragrafo = linha.querySelector('.par');
      if (!linha.isConnected || !paragrafo) return [];
      const marca = document.createElement('span');
      marca.className = 'base-latex';
      paragrafo.append(marca);
      return [{ linha, marca }];
    }).map(({ linha, marca }) => ({
      linha, marca, base: marca.offsetTop,
    }));
    for (const { marca } of medidas) marca.remove();
    const larguras = medidas.map(({ linha }) => parseFloat(getComputedStyle(linha).width));
    for (const [indice, { linha, base }] of medidas.entries()) {
      const largura = larguras[indice];
      if (!(largura > 0)) continue;
      linha.style.setProperty('--altura-base-latex', base + 'px');
      const alvo = Number(linha.dataset.larguraLatex) * 96 / 72;
      if (alvo > 0) linha.style.setProperty('--escala-latex', String(alvo / largura));
    }
    for (const folha of folhas) acomodarEditados(folha);
  });
}

/** Parágrafos editados correm na largura da coluna; o que vem abaixo na mesma coluna desce junto. */
function acomodarEditados(folha: HTMLElement) {
  const paragrafos = [...folha.querySelectorAll<HTMLElement>('.par-latex')]
    .sort((a, b) => Number(a.dataset.fimLatex) - Number(b.dataset.fimLatex));
  if (!paragrafos.length) return;
  for (const paragrafo of paragrafos) {
    // A largura do PDF é a do texto original: a diferença da fonte vira espaço entre letras, sem espremer o texto novo.
    const partes = [...paragrafo.querySelectorAll<HTMLElement>('.linha-latex')];
    const moldes = partes.map((parte) => {
      const molde = parte.cloneNode(true) as HTMLElement;
      molde.style.visibility = 'hidden';
      const par = molde.querySelector('.par')!;
      if (parte.dataset.originalLatex) par.textContent = parte.dataset.originalLatex;
      paragrafo.after(molde);
      return { molde, letras: [...(par.textContent ?? '')].length };
    });
    const larguras = moldes.map(({ molde }) => parseFloat(getComputedStyle(molde).width));
    partes.forEach((parte, i) => {
      const alvo = Number(parte.dataset.larguraLatex) * 96 / 72;
      const folga = (alvo - larguras[i]) / Math.max(1, moldes[i].letras);
      if (alvo > 0 && larguras[i] > 0 && Math.abs(folga) > 0.02) parte.style.letterSpacing = `${folga}px`;
    });
    for (const { molde } of moldes) molde.remove();
    const marca = document.createElement('span');
    marca.className = 'base-latex';
    paragrafo.prepend(marca);
    paragrafo.style.setProperty('--altura-base-latex', marca.offsetTop + 'px');
    marca.remove();
  }
  const pt = (valor: string): number => parseFloat(valor) || 0;
  const raiz = getComputedStyle(document.documentElement);
  // Fólio e rodapé ficam abaixo da mancha e não descem.
  const rodape = (mmDe(raiz.getPropertyValue('--m-topo')) + mmDe(raiz.getPropertyValue('--mancha-h'))) * 72 / 25.4 + 4 || Infinity;
  const postos = [...folha.querySelectorAll<HTMLElement>('.linha-latex, .par-latex, figure.figura, span[aria-hidden]')]
    .filter((el) => el.style.left && !el.parentElement!.closest('.par-latex'))
    .map((el) => {
      const x = pt(el.style.left);
      return { el, x, direita: x + (Number(el.dataset.larguraLatex) || pt(el.style.width)),
        y: pt(el.style.getPropertyValue('--base-latex') || el.style.top), empurra: 0 };
    }).sort((a, b) => a.y - b.y);
  // Células lado a lado crescem juntas: a linha da tabela desce o que a maior delas pedir.
  const faixas: Array<{ y: number; fim: number; partes: HTMLElement[] }> = [];
  for (const paragrafo of [...paragrafos].sort((a, b) => pt(a.style.getPropertyValue('--base-latex')) - pt(b.style.getPropertyValue('--base-latex')))) {
    const y = pt(paragrafo.style.getPropertyValue('--base-latex'));
    const fim = Number(paragrafo.dataset.fimLatex);
    const atual = faixas.at(-1);
    if (atual && y <= atual.fim + 1) { atual.partes.push(paragrafo); atual.fim = Math.max(atual.fim, fim); } else faixas.push({ y, fim, partes: [paragrafo] });
  }
  for (const { partes } of faixas) {
    const pedidos = new Map<HTMLElement, number>();
    for (const paragrafo of partes) {
      const cresceu = paragrafo.offsetHeight - Number(paragrafo.dataset.alturaLatex) * 96 / 72;
      if (Math.abs(cresceu) < 1) continue;
      let esquerda = pt(paragrafo.style.left);
      let direita = esquerda + pt(paragrafo.style.width);
      for (const posto of postos) {
        if (posto.el === paragrafo || posto.y <= Number(paragrafo.dataset.fimLatex) + 1 || posto.y >= rodape
          || posto.x >= direita || posto.direita <= esquerda) continue;
        // O que desce leva junto o que está embaixo dele: o filete da tabela arrasta a linha inteira seguinte.
        esquerda = Math.min(esquerda, posto.x);
        direita = Math.max(direita, posto.direita);
        const pedido = pedidos.get(posto.el) ?? 0;
        pedidos.set(posto.el, Math.abs(cresceu) > Math.abs(pedido) ? cresceu : pedido);
      }
    }
    for (const posto of postos) posto.empurra += pedidos.get(posto.el) ?? 0;
  }
  for (const { el, empurra } of postos) el.style.marginTop = empurra ? `${empurra}px` : '';
}

function desenharFolhas(paginas: PaginaFinal[]) {
  estado.inserterInline?.fechar();
  const alturaPapelMm = mmDe(getComputedStyle(document.documentElement).getPropertyValue('--papel-h')) || 240;
  // Documento sem bloco nenhum: o papel aparece assim mesmo, em branco. É o
  // chão onde o usuário vai começar, e o aviso de "folha em branco" mora
  // DENTRO dele (o `#vazio` é movido para a mancha no fim do laço).
  const emBranco = paginas.length === 0;
  const contexto = contextoDoDesenho(alturaPapelMm);
  const lista = emBranco
    ? [{ numero: 1, paridade: 'impar', folio: '', folioSimples: '',
         nota: { itens: [], rodape: [] }, texto: { itens: [], rodape: [] } }]
    : paginas;
  const tMontar = performance.now();
  // Folhas do desenho anterior, por assinatura (várias podem repetir a mesma).
  const antigas = new Map<string, HTMLElement[]>();
  if (!emBranco) {
    for (const filho of elPaginas.children) {
      const chave = assinaturas.get(filho);
      if (chave) (antigas.get(chave) ?? antigas.set(chave, []).get(chave)!).push(filho as HTMLElement);
    }
  }
  const sequencia: HTMLElement[] = [];
  const novas = new Set<HTMLElement>();
  let reaproveitadas = 0;
  for (const p of lista) {
    const assinatura = emBranco ? null : assinaturaDaFolha(p, contexto);
    const guardada = assinatura ? antigas.get(assinatura)?.shift() : undefined;
    if (guardada) {
      sequencia.push(guardada);
      reaproveitadas += 1;
      continue;
    }
    const sec = document.createElement('section');
    const adicionar = (): void => {
      sequencia.push(sec);
      novas.add(sec);
      if (assinatura) assinaturas.set(sec, assinatura);
    };
    sec.className = 'papel';
    sec.dataset.paridade = p.paridade;
    sec.dataset.pagina = String(p.numero);
    sec.dataset.estiloDocumento = document.documentElement.dataset.perfilDocumento || 'artbook';
    // Folha que o paginador marcou como sem fólio (capa, rosto, ficha, folhas
    // pré-textuais, prancha escura): o CSS dos perfis já sabe esconder o número
    // com `[data-estilo-pagina="empty"]`, e sem o atributo a regra nunca casava
    // — o número saía vazio por acaso, não por decisão. `semFolio` é decisão.
    // O `semFolio` mora nos dois lugares: a folha comum o carrega direto, e a
    // pré-textual o traz dentro de `paginaEspecial`.
    if (p.semFolio || p.paginaEspecial?.semFolio) sec.dataset.estiloPagina = 'empty';
    // Pré-textual QUE EXIBE fólio: a numeração é romana (`numerarFolios` já a
    // converte para `paginaEspecial`) e a UNIFESP a imprime CENTRADA NO PÉ,
    // a 1,5 cm da borda inferior. O perfil usa este gancho para posicioná-la.
    else if (p.paginaEspecial) sec.dataset.estiloPagina = 'pretextual';

    if (typeof p.htmlLatex === 'string') {
      sec.innerHTML = p.htmlLatex;
      adicionar();
      continue;
    }
    if (p.paginaEmBrancoUnip) {
      sec.classList.add('papel-em-branco-unip');
      adicionar();
      continue;
    }

    if (p.paginaEspecial) {
      sec.classList.add('papel-pretextual', `papel-pretextual-${p.paginaEspecial.id}`);
      sec.innerHTML = folioHTML(p)
        + `<article class="pagina-pretextual ${p.paginaEspecial.classes || ''}" data-id="${esc(p.paginaEspecial.blocoId || '')}" data-nome="${esc(p.paginaEspecial.titulo || 'Páginas pré-textuais · TG ITA')}" aria-label="${p.paginaEspecial.id}">${p.paginaEspecial.html}</article>`;
      adicionar();
      continue;
    }

    // O tema da prancha define o fundo e a presença do fólio.
    if (p.prancha) {
      sec.classList.add('papel-prancha');
      const escura = p.prancha.escuro;
      sec.classList.add(escura ? 'papel-prancha-escura' : 'papel-prancha-clara');
      // Sangrada: o conteúdo ocupa o papel todo, por baixo das margens da mancha
      // (é o `sangrar` do `.cls`), e a página não leva fólio.
      if (p.prancha.sangrar) sec.classList.add('papel-prancha-sangrada');
      const raio = Number(p.prancha.raio) || 0.62;
      sec.style.setProperty('--prancha-raio', `${(raio * alturaPapelMm).toFixed(2)}mm`);
      sec.innerHTML = (escura ? '<div class="prancha-fundo"></div>' : '')
        + (escura || p.prancha.sangrar ? '' : folioHTML(p))
        + `<div class="prancha-conteudo">${p.prancha.html}</div>`;
      adicionar();
      continue;
    }

    // Numa folha com cabeçalho corrente o número vive nele — o fólio do canto
    // sairia repetido. No Nuwell-Report o cabeçalho e o rodapé são próprios.
    const perfilFolha = document.documentElement.dataset.perfilDocumento || 'artbook';
    const adornoFolha = nuwellCabecalhoRodapeHTML(p, perfilFolha) ?? (cabecalhoCorrenteHTML(p) || folioHTML(p));
    sec.innerHTML = adornoFolha
      + `<div class="mancha">${p.capitulo || ''}<div class="grade">`
      + `<div class="coluna coluna-nota"></div><div class="coluna coluna-texto"></div>`
      + '</div></div>';
    preencherColuna(sec.querySelector('.coluna-nota'), p.nota);
    preencherColuna(sec.querySelector('.coluna-texto'), p.texto);
    if (emBranco) sec.querySelector('.mancha')?.prepend(elVazio);
    adicionar();
  }
  if (perfAtivo) registrar('folhas.montar(js+parse)', performance.now() - tMontar);
  if (perfAtivo) { registrar('folhas.reaproveitadas(contagem)', reaproveitadas); registrar('folhas.novas(contagem)', novas.size); }
  const foco = document.activeElement;
  const figura = foco instanceof HTMLElement && elPaginas.contains(foco)
    && foco.matches('figure.figura, [data-celula-tipo="figura"]') ? foco : null;
  medirPerf('folhas.inserir', () => reconciliar(sequencia));
  ajustarLinhasLatex(novas);
  for (const papel of elPaginas.querySelectorAll<HTMLElement>('.papel-prancha')) {
    if (!novas.has(papel)) continue;
    const area = papel.querySelector('.prancha-conteudo');
    const conteudo = papel.querySelector('.prancha-editor');
    if (conteudo && area && conteudo.getBoundingClientRect().height > area.getBoundingClientRect().height) {
      const aviso = document.createElement('div');
      aviso.className = 'prancha-aviso';
      aviso.textContent = 'O conteúdo excede esta página. Divida as linhas em outra prancha.';
      papel.appendChild(aviso);
    }
  }
  medirPerf('folhas.colherNotas', () => { estado.tela.notas = colherNotas(lista); });
  medirPerf('folhas.marcarSelecao', () => marcarSelecao());
  if (figura && document.activeElement === document.body && figura.dataset.id === st.selecao) {
    const nova = elPaginas.querySelector<HTMLElement>(
      'figure.figura[data-sel], [data-celula-tipo="figura"][data-celula-sel]');
    if (nova && nova.dataset.id === figura.dataset.id && nova.dataset.celulaLinha === figura.dataset.celulaLinha) {
      nova.tabIndex = -1;
      nova.focus({ preventScroll: true });
    }
  }

  // A lupa reserva a altura do fluxo simples e das aberturas de revista.
  const vao = 8; // mm entre folhas (igual ao .paginas .papel do artbook.css)
  const altura = lista.length * alturaPapelMm + (lista.length - 1) * vao;
  document.documentElement.style.setProperty('--altura-livro', `${altura}mm`);
  const aberturas = Math.ceil(lista.length / 2);
  const alturaRevista = aberturas * alturaPapelMm + (aberturas - 1) * vao;
  document.documentElement.style.setProperty('--altura-revista', `${alturaRevista}mm`);
  // As coordenadas usadas pela inserção precisam refletir a bancada final.
  // Esperar o MutationObserver deixava as páginas iniciais abertas durante
  // revelarBloco(), que então rolava milhares de pixels além do destino.
  medirPerf('folhas.empilharPretextuais', () => atualizarEmpilhamentoPretextuais());
  medirPerf('folhas.piscada', () => pintarPiscada());          // reaplica o destaque com as páginas já recolhidas
}

/**
 * Mapa das notas de rodapé desenhadas: número -> onde ela mora na marcação.
 * O índice é a ordem de aparição dentro do CAMPO (o `~...~` de ordem `indice`),
 * que é o que o `editar.js` precisa para trocar só aquela nota.
 */
function colherNotas(paginas: PaginaFinal[]): MapaNotas {
  const mapa = new Map();
  const porBloco = new Map();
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

/**
 * Caixinha das referências: diz quantas entram na lista e oferece o
 * `\nocite{*}`. Ela existe para responder "por que não apareceu a página de
 * Referências?" sem o usuário ter de adivinhar.
 */
function desenharPainelReferencias() {
  const painel = $('#painel-referencias');
  const total = st.doc.blocks.filter((b) => b.tipo === TIPO_BLOCO.REFERENCIA).length;
  painel.hidden = total === 0;
  if (!total) return;
  $<HTMLInputElement>('#refs-todas').checked = !!st.doc.nocite;
  const citadas = referenciasCitadas(st.doc).length;
  let texto;
  if (st.doc.nocite) {
    texto = `${total} referência(s), todas listadas (<code>\\nocite{*}</code>).`;
  } else if (citadas === 0) {
    texto = `${total} referência(s), nenhuma citada — a página de Referências aparece `
      + `quando alguém cita. Escreva <code>\\cite{chave}</code> no texto.`;
  } else {
    texto = `${citadas} de ${total} citada(s). Só as citadas entram na página de Referências.`;
  }
  $('#refs-resumo').innerHTML = texto;
}

$('#refs-todas').addEventListener('change', () => {
  st.alternarNocite();
  deps.renderizar({ inspetor: true });
});

/** O elemento da célula escolhida da prancha, ou null. */
function preencherColuna(coluna: Element | null, dados: { itens: { f: Fatia; gap: number }[]; rodape?: Nota[]; colunasPoster?: any[] } | undefined) {
  if (!coluna || !dados) return;
  if (!dados.colunasPoster && coluna.classList.contains('coluna-texto')
      && document.documentElement.dataset.familiaTemplate === 'poster') {
    preencherColuna(coluna, { ...dados, colunasPoster: [dados, { itens: [] }, { itens: [] }] });
    return;
  }
  if (dados.colunasPoster) {
    const grade = document.createElement('div');
    grade.className = 'poster-grade';
    dados.colunasPoster.forEach((conteudo, indice) => {
      const el = document.createElement('div');
      el.className = 'coluna poster-coluna';
      el.dataset.posterColuna = String(indice + 1);
      preencherColuna(el, conteudo);
      grade.append(el);
    });
    coluna.append(grade);
    return;
  }
  if (!dados.itens.length && !coluna.classList.contains('poster-coluna')) return;
  const fluxo = document.createElement('div');
  fluxo.className = 'fluxo';
  for (const { f, gap } of dados.itens) {
    const tpl = document.createElement('template');
    tpl.innerHTML = f.html.trim();
    const el = tpl.content.firstElementChild;
    if (!el) continue;
    // O vão é o MESMO número que o paginador usou para decidir o encaixe.
(el as HTMLElement).style.marginTop = `${gap}px`;
    (el as HTMLElement).style.marginBottom = '0px';
    fluxo.appendChild(el);
  }
  coluna.appendChild(fluxo);

  if (dados.rodape && dados.rodape.length) {
    const rod = document.createElement('div');
    rod.className = 'rodape';
    rod.innerHTML = '<div class="regua"></div>' + dados.rodape.map((nt) => (
      `<div class="nota"><span class="badge">${esc(nt.n)}</span>`
      + `<span class="texto" data-nota="${esc(nt.n)}" data-campo="nota"`
      + ` contenteditable="true" spellcheck="false">${nt.html ?? esc(nt.texto)}</span></div>`
    )).join('');
    coluna.appendChild(rod);
  }
}

  return {
    desenharFolhas,
    desenharPainelReferencias,
  };
}
