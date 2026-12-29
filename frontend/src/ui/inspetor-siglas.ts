// Fiação das subtelas de siglas e símbolos do bloco pré-textual do TG ITA.
// HTML puro em `inspetor-siglas.mts`; contas em `analise/siglas-revisao.mts`.
// A subtela é estado local atrelado ao id do bloco: trocar de bloco zera.
import { trazerFolhaDe } from './folha-unica.mts';
import * as st from '../state.ts';
import { htmlMatematica } from '../matematica.ts';
import type { BlocoAnalise } from '../analise/comum.mts';
import {
  conflitosPendentes, descricoesDeSimbolos, renomearSimboloNoCapitulo, revisarSiglas, significadosDeDados,
  siglasARevisar, simbolosRevisados, textoComDefinicao, textoSemDefinicao,
  type LocalTexto, type SiglaRevisada,
} from '../analise/siglas-revisao.mts';
import {
  htmlLinhasSiglas, htmlRevisarSigla, htmlTrechoSigla, htmlSubtelaSiglas, htmlSubtelaSimbolos,
  type EstadoRenomear, type FiltroSiglas, type FiltroSimbolos,
  definirDesenhoMatematico,
} from './inspetor-siglas.mts';

type Subtela = null | 'siglas' | 'revisar-siglas' | 'simbolos';
type Dados = Record<string, unknown>;
interface BlocoMin { id: string; tipo: string; dados: Dados }

export function criarSubtelas({ elInspetor, paginas, redesenhar }: {
  elInspetor: HTMLElement; paginas: HTMLElement; redesenhar: (o?: { inspetor?: boolean }) => void;
}): { html(b: BlocoMin): string | null } {
  // Símbolos e equações saem desenhados como na folha (MathLive), não em LaTeX cru.
  definirDesenhoMatematico((tex, exibicao) => htmlMatematica(tex, { exibicao }));
  let subtela: Subtela = null;
  let blocoId: string | null = null;
  let filtroSig: FiltroSiglas | null = null;
  let busca = '';
  let manualAberto = false;
  let fila: string[] = [];
  let posicao = 0;
  let filtroSim: FiltroSimbolos | null = null;
  let renomear: { simbolo: string; novo: string } | null = null;

  const blocos = () => st.doc.blocks as unknown as BlocoAnalise[];
  const bloco = (): BlocoMin | null => {
    const b = st.blocoPorId(blocoId) as unknown as BlocoMin | null;
    return b && b.id === st.selecao ? b : null;
  };
  const refazer = () => { st.salvar(); redesenhar({ inspetor: true }); };
  const abrir = (t: Subtela) => { subtela = t; redesenhar({ inspetor: true }); };

  // ---------- gravação: sempre parte do que já valia (migra o texto legado na 1ª vez)
  const mapaSignificados = (b: BlocoMin): Record<string, string> => ({ ...(
    b.dados.siglasSignificados && typeof b.dados.siglasSignificados === 'object'
      ? b.dados.siglasSignificados as Record<string, string> : significadosDeDados(b.dados)) });
  const mapaDescricoes = (b: BlocoMin): Record<string, string> => ({ ...(
    b.dados.simbolosDescricoes && typeof b.dados.simbolosDescricoes === 'object'
      ? b.dados.simbolosDescricoes as Record<string, string> : descricoesDeSimbolos(b.dados)) });
  const lista = (b: BlocoMin) => revisarSiglas(blocos(), b.dados);

  function gravarSignificado(b: BlocoMin, sigla: string, valor: string): void {
    const m = mapaSignificados(b);
    const v = valor.replace(/\s+/g, ' ').trim();
    if (v) m[sigla] = v; else delete m[sigla];
    st.updateDados(b.id, 'siglasSignificados', m);
  }
  function ignorar(b: BlocoMin, sigla: string, ligar: boolean): void {
    const atual = Array.isArray(b.dados.siglasIgnoradas) ? (b.dados.siglasIgnoradas as string[]) : [];
    const novo = ligar ? [...new Set([...atual, sigla])] : atual.filter((x) => x !== sigla);
    st.updateDados(b.id, 'siglasIgnoradas', novo);
  }

  /** Edita o texto de outros blocos; na mesma posição de campo, a de maior `inicio` vai primeiro. */
  function editarTextos(ops: { loc: LocalTexto; f: (t: string) => string }[]): boolean {
    const validas = ops.filter((o) => o.loc.blocoId);
    if (validas.length !== ops.length) return false;
    validas.sort((a, c) => c.loc.inicio - a.loc.inicio);
    for (const o of validas) {
      const alvo = st.blocoPorId(o.loc.blocoId) as unknown as BlocoMin | null;
      if (!alvo) return false;
      const atual = String(alvo.dados[o.loc.campo] ?? '');
      const novo = o.f(atual);
      if (novo !== atual) st.updateDados(alvo.id, o.loc.campo, novo);
    }
    return true;
  }
  const pOps = (s: SiglaRevisada, significado: string, tirar: boolean) => {
    const ops: { loc: LocalTexto; f: (t: string) => string }[] = [];
    if (s.primeira) { const p = s.primeira; ops.push({ loc: p, f: (t) => textoComDefinicao(t, p.inicio, s.sigla, significado) }); }
    if (tirar && s.definicaoEm) { const d = s.definicaoEm; ops.push({ loc: d, f: (t) => textoSemDefinicao(t, d.inicio, d.fim, s.sigla) }); }
    return ops;
  };

  // ---------- rolagem da folha (sem selecionar: a subtela é atrelada ao bloco)
  function rolarPara(loc: { blocoId?: string; campo?: string } | null | undefined): void {
    if (!loc?.blocoId) return;
    const id = CSS.escape(loc.blocoId);
    const el = (loc.campo ? paginas.querySelector<HTMLElement>(`[data-id="${id}"][data-campo="${CSS.escape(loc.campo)}"]`) : null)
      ?? paginas.querySelector<HTMLElement>(`[data-id="${id}"]`);
    trazerFolhaDe(el);
    el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }

  // ---------- desenho
  const renomearEstado = (): EstadoRenomear | null => {
    if (!renomear) return null;
    return { aberto: true, novo: renomear.novo, capitulo: 0, edicoes: 0 };
  };

  function htmlRenomear(b: BlocoMin): EstadoRenomear | null {
    const base = renomearEstado();
    if (!base || !renomear) return null;
    const c = conflitosPendentes(blocos(), b.dados).find((x) => x.simbolo === renomear!.simbolo);
    if (!c) return null;
    const capitulo = c.usos.reduce((m, u) => Math.max(m, u.capitulo), 0);
    const edicoes = renomear.novo.trim() && renomear.novo !== c.simbolo
      ? renomearSimboloNoCapitulo(blocos(), c.simbolo, renomear.novo.trim(), capitulo).length : 0;
    return { aberto: true, novo: renomear.novo, capitulo, edicoes };
  }

  function html(b: BlocoMin): string | null {
    if (b.id !== blocoId) { subtela = null; blocoId = b.id; }
    if (!subtela) return null;
    if (subtela === 'simbolos') {
      const linhas = simbolosRevisados(blocos(), b.dados);
      const conflitos = conflitosPendentes(blocos(), b.dados);
      filtroSim ??= conflitos.length ? 'confirmar' : 'todos';
      if (filtroSim === 'confirmar' && !conflitos.length && !renomear) filtroSim = 'todos';
      return htmlSubtelaSimbolos({ linhas, conflitos, filtro: filtroSim, renomear: htmlRenomear(b) });
    }
    const todas = lista(b); const rev = siglasARevisar(todas);
    if (subtela === 'siglas') {
      filtroSig ??= rev.length ? 'revisar' : 'todas';
      return htmlSubtelaSiglas({ lista: todas, aRevisar: rev, filtro: filtroSig, busca, manualAberto });
    }
    // revisar-siglas: avança sobre a fila congelada, pulando o que já saiu de "a revisar"
    const pend = new Set(rev.map((s) => s.sigla));
    while (posicao < fila.length && !pend.has(fila[posicao])) posicao++;
    const atual = posicao < fila.length ? todas.find((s) => s.sigla === fila[posicao]) : null;
    if (!atual) { subtela = 'siglas'; filtroSig = rev.length ? 'revisar' : 'todas'; return htmlSubtelaSiglas({ lista: todas, aRevisar: rev, filtro: filtroSig, busca, manualAberto: false }); }
    return htmlRevisarSigla({ item: atual, k: posicao + 1, total: fila.length, feitas: posicao });
  }

  /** Depois de pintar: foca o campo do passo e rola a folha até a ocorrência. */
  const aposPintar = new MutationObserver(() => {
    const tela = elInspetor.querySelector<HTMLElement>('[data-subtela="revisar-siglas"]');
    if (!tela || tela.dataset.visto) return;
    tela.dataset.visto = '1';
    const b = bloco(); if (!b) return;
    const s = lista(b).find((x) => x.sigla === tela.dataset.siglaAtual);
    tela.querySelector<HTMLInputElement>('[data-rev-significado]')?.focus({ preventScroll: true });
    rolarPara(s?.primeira);
  });
  aposPintar.observe(elInspetor, { childList: true });

  function avancar(): void { posicao++; redesenhar({ inspetor: true }); }

  // ---------- ações da tela 2
  function acaoRevisar(acao: string): void {
    const b = bloco(); if (!b) return;
    const sigla = elInspetor.querySelector<HTMLElement>('[data-subtela="revisar-siglas"]')?.dataset.siglaAtual;
    const s = lista(b).find((x) => x.sigla === sigla);
    if (!s) return;
    if (acao === 'pular') { avancar(); return; }
    st.checkpoint();
    if (acao === 'ignorar') { ignorar(b, s.sigla, true); st.salvar(); avancar(); return; }
    const campo = elInspetor.querySelector<HTMLInputElement>('[data-rev-significado]');
    const sig = (campo?.value ?? '').replace(/\s+/g, ' ').trim();
    if (!sig) { campo?.focus(); return; }
    if (sig !== (s.significado ?? '') || s.fonte !== 'usuario') gravarSignificado(b, s.sigla, sig);
    if (s.status === 'nao-definida' || s.status === 'definida-depois') {
      const tirar = !!elInspetor.querySelector<HTMLInputElement>('[data-rev-tirar]')?.checked;
      editarTextos(pOps(s, sig, tirar));
    }
    st.salvar(); avancar();
  }

  // ---------- ações da tela 1
  function acaoSigla(acao: string, sigla: string): void {
    const b = bloco(); if (!b) return;
    const s = lista(b).find((x) => x.sigla === sigla);
    if (!s) return;
    if (acao === 'ignorar') { st.checkpoint(); ignorar(b, sigla, true); refazer(); return; }
    if (acao === 'restaurar') { st.checkpoint(); ignorar(b, sigla, false); refazer(); return; }
    const sig = s.significado ?? '';
    if (!sig) return;
    st.checkpoint();
    if (s.fonte !== 'usuario') gravarSignificado(b, sigla, sig);
    if (acao === 'definir-primeira') editarTextos(pOps(s, sig, false));
    else if (acao === 'trazer') editarTextos(pOps(s, sig, true));
    refazer();
  }

  // ---------- eventos
  elInspetor.addEventListener('click', (e) => {
    const alvo = e.target instanceof Element ? e.target : null;
    if (!alvo) return;
    const abrirEl = alvo.closest<HTMLElement>('[data-abrir-subtela]');
    if (abrirEl && st.selecao) {
      const t = abrirEl.dataset.abrirSubtela;
      blocoId = st.selecao; busca = ''; manualAberto = false; filtroSig = null; filtroSim = null; renomear = null;
      abrir(t === 'simbolos' ? 'simbolos' : t === 'siglas' ? 'siglas' : null);
      return;
    }
    if (!subtela) return;
    if (alvo.closest('[data-voltar-subtela]')) {
      e.preventDefault();
      if (subtela === 'revisar-siglas') { subtela = 'siglas'; filtroSig = null; } else { subtela = null; renomear = null; }
      redesenhar({ inspetor: true });
      return;
    }
    const b = bloco(); if (!b) return;
    const link = alvo.closest<HTMLElement>('[data-sig-acao]');
    if (link) { e.preventDefault(); acaoSigla(link.dataset.sigAcao ?? '', link.dataset.sigla ?? ''); return; }
    const ir = alvo.closest<HTMLElement>('[data-sig-ir]');
    if (ir) { rolarPara(lista(b).find((x) => x.sigla === ir.dataset.sigIr)?.primeira); return; }
    const fSig = alvo.closest<HTMLElement>('[data-sig-filtro]');
    if (fSig) { filtroSig = fSig.dataset.sigFiltro as FiltroSiglas; redesenhar({ inspetor: true }); return; }
    if (alvo.closest('[data-sig-revisar]')) {
      fila = siglasARevisar(lista(b)).map((s) => s.sigla); posicao = 0;
      if (fila.length) abrir('revisar-siglas');
      return;
    }
    if (alvo.closest('[data-sig-manual-abrir]')) { manualAberto = true; redesenhar({ inspetor: true }); return; }
    if (alvo.closest('[data-sig-manual-cancelar]')) { manualAberto = false; redesenhar({ inspetor: true }); return; }
    if (alvo.closest('[data-sig-manual-add]')) {
      const sigla = elInspetor.querySelector<HTMLInputElement>('[data-sig-manual-sigla]')?.value.trim() ?? '';
      const sig = elInspetor.querySelector<HTMLInputElement>('[data-sig-manual-significado]')?.value.trim() ?? '';
      if (!sigla || !sig) return;
      st.checkpoint(); gravarSignificado(b, sigla, sig); ignorar(b, sigla, false);
      manualAberto = false; refazer(); return;
    }
    const rev = alvo.closest<HTMLElement>('[data-rev-acao]');
    if (rev) { acaoRevisar(rev.dataset.revAcao ?? ''); return; }
    // símbolos
    const fSim = alvo.closest<HTMLElement>('[data-sim-filtro]');
    if (fSim) { filtroSim = fSim.dataset.simFiltro as FiltroSimbolos; renomear = null; redesenhar({ inspetor: true }); return; }
    const irSim = alvo.closest<HTMLElement>('[data-sim-ir]');
    if (irSim) { e.preventDefault(); rolarPara({ blocoId: irSim.dataset.simIr }); return; }
    const mesma = alvo.closest<HTMLElement>('[data-sim-mesma]');
    if (mesma) {
      const c = Array.isArray(b.dados.simbolosConfirmados) ? (b.dados.simbolosConfirmados as string[]) : [];
      st.checkpoint();
      st.updateDados(b.id, 'simbolosConfirmados', [...new Set([...c, mesma.dataset.simMesma ?? ''])]);
      renomear = null; refazer(); return;
    }
    const ren = alvo.closest<HTMLElement>('[data-sim-renomear]');
    if (ren) { const s = ren.dataset.simRenomear ?? ''; renomear = { simbolo: s, novo: `${s}_${altoCap(b, s)}` }; redesenhar({ inspetor: true }); return; }
    if (alvo.closest('[data-sim-cancelar]')) { renomear = null; redesenhar({ inspetor: true }); return; }
    const aplicar = alvo.closest<HTMLElement>('[data-sim-aplicar]');
    if (aplicar && renomear) {
      const c = conflitosPendentes(blocos(), b.dados).find((x) => x.simbolo === renomear!.simbolo);
      if (!c) return;
      const cap = c.usos.reduce((m, u) => Math.max(m, u.capitulo), 0);
      const edicoes = renomearSimboloNoCapitulo(blocos(), c.simbolo, renomear.novo.trim(), cap);
      if (!edicoes.length) return;
      st.checkpoint();
      for (const ed of edicoes) st.updateDados(ed.blocoId, ed.campo, ed.valor);
      renomear = null; refazer();
    }
  });

  function altoCap(b: BlocoMin, simbolo: string): number {
    const c = conflitosPendentes(blocos(), b.dados).find((x) => x.simbolo === simbolo);
    return c ? c.usos.reduce((m, u) => Math.max(m, u.capitulo), 0) : 0;
  }

  elInspetor.addEventListener('change', (e) => {
    const alvo = e.target instanceof Element ? e.target : null;
    if (!alvo || !subtela) return;
    const b = bloco(); if (!b) return;
    const sig = alvo.closest<HTMLInputElement>('[data-sig-significado]');
    if (sig) {
      st.checkpoint(); gravarSignificado(b, sig.dataset.sigSignificado ?? '', sig.value); refazer(); return;
    }
    const desc = alvo.closest<HTMLInputElement>('[data-sim-desc]');
    if (desc) {
      const m = mapaDescricoes(b); const v = desc.value.replace(/\s+/g, ' ').trim();
      const k = desc.dataset.simDesc ?? '';
      if (v) m[k] = v; else delete m[k];
      st.checkpoint(); st.updateDados(b.id, 'simbolosDescricoes', m); refazer();
    }
  });

  elInspetor.addEventListener('input', (e) => {
    const alvo = e.target instanceof Element ? e.target : null;
    if (!alvo || !subtela) return;
    const b = bloco(); if (!b) return;
    const q = alvo.closest<HTMLInputElement>('[data-sig-busca]');
    if (q) {
      busca = q.value;
      const todas = lista(b);
      const el = elInspetor.querySelector('[data-sig-lista]');
      if (el) el.innerHTML = htmlLinhasSiglas(todas, siglasARevisar(todas), filtroSig ?? 'todas', busca);
      return;
    }
    const novo = alvo.closest<HTMLInputElement>('[data-sim-novo]');
    if (novo && renomear) {
      renomear.novo = novo.value;
      const est = htmlRenomear(b);
      const n = est?.edicoes ?? 0;
      const cont = elInspetor.querySelector('[data-sim-contagem]');
      if (cont) cont.textContent = `${n} edição(ões) no texto`;
      const btn = elInspetor.querySelector<HTMLButtonElement>('[data-sim-aplicar]');
      if (btn) { btn.textContent = `Renomear ${n}`; btn.disabled = !n; }
      return;
    }
    const rs = alvo.closest<HTMLInputElement>('[data-rev-significado]');
    if (rs) {
      const s = lista(b).find((x) => x.sigla === elInspetor.querySelector<HTMLElement>('[data-subtela]')?.dataset.siglaAtual);
      const el = elInspetor.querySelector('[data-sig-previa]');
      if (s?.primeira && el) {
        const v = rs.value.replace(/\s+/g, ' ').trim();
        el.innerHTML = v ? htmlTrechoSigla(s.primeira.trecho, s.sigla, v) : '';
      }
    }
  });

  // Atalhos da revisão: só com o foco dentro da subtela.
  elInspetor.addEventListener('keydown', (e) => {
    if (subtela !== 'revisar-siglas' || e.ctrlKey || e.metaKey || e.altKey) return;
    const alvo = e.target instanceof HTMLElement ? e.target : null;
    const noCampo = !!alvo?.matches('input[type="text"], input[type="search"], textarea');
    const noBotao = !!alvo?.closest('button, a');
    if (e.key === 'Escape') { e.preventDefault(); subtela = 'siglas'; filtroSig = null; redesenhar({ inspetor: true }); }
    else if (e.key === 'Enter' && !noBotao) { e.preventDefault(); acaoRevisar('definir'); }
    else if (!noCampo && !noBotao && e.key === 'ArrowRight') { e.preventDefault(); acaoRevisar('pular'); }
    else if (!noCampo && !noBotao && (e.key === 'i' || e.key === 'I')) { e.preventDefault(); acaoRevisar('ignorar'); }
  });

  return { html };
}
