import type { MapaNotas } from '../editar.ts';
import { paraMarcacao } from '../editar.ts';

export interface ContextoFonte {
  el: HTMLElement;
  blocoId: string;
  campo: string;
  inicio: number;
  fim: number;
  texto: string;
}
interface Trecho { no: Text; inicio: number; fim: number; }
interface Atomo { el: HTMLElement; inicio: number; fim: number; }
interface Mapa { fonte: string; partes: HTMLElement[]; trechos: Trecho[]; atomos: Atomo[]; valido: boolean; }
interface Opcoes {
  paginas: HTMLElement;
  lerCampo(blocoId: string, campo: string): string | null;
  notas(): MapaNotas;
}

/** Localiza caracteres na fonte sem contar delimitadores, números de citações
 * ou propostas de revisão como texto digitado. Também funciona entre páginas:
 * as tags de formatação repetidas pelo paginador não duplicam delimitadores. */
export function criarMapeamentoRevisoes({ paginas, lerCampo, notas }: Opcoes) {
  const ignorado = '[data-revisao-novo],[data-revisao-ui]';
  const atomico = '[data-cite],[data-ref],[data-tex],.fnmark';
  function mapear(blocoId: string, campo: string): Mapa | null {
    const lido = lerCampo(blocoId, campo);
    if (lido === null) return null;
    // Constante não anulável: a narrowing não atravessa a função `visitar`.
    const fonte: string = lido;
    const seletor = `[data-id="${CSS.escape(blocoId)}"][data-campo="${CSS.escape(campo)}"]`;
    const partes = Array.from(paginas.querySelectorAll<HTMLElement>(seletor))
      .filter(el => !el.parentElement?.closest(seletor));
    const mapa: Mapa = { fonte, partes, trechos: [], atomos: [], valido: true };
    let cursor = 0;
    function visitar(no: Node): void {
      if (!mapa.valido) return;
      if (no instanceof Text) {
        const texto = no.data.replace(/\u00a0/g, ' ').replace(/\u200b/g, '');
        if (!texto) return;
        const inicio = fonte.indexOf(texto, cursor);
        if (inicio < 0) { mapa.valido = false; return; }
        mapa.trechos.push({ no, inicio, fim: inicio + texto.length });
        cursor = inicio + texto.length;
        return;
      }
      if (!(no instanceof HTMLElement)) return;
      if (no.matches(ignorado)) return;
      if (no.matches(atomico)) {
        const recipiente = document.createElement('span');
        recipiente.append(no.cloneNode(true));
        const marcado = paraMarcacao(recipiente, notas(), true);
        let inicio = fonte.indexOf(marcado, cursor);
        let fim = inicio + marcado.length;
        // O parser aceita duas grafias para nota; preserve a grafia original.
        if (inicio < 0 && no.classList.contains('fnmark')) {
          inicio = fonte.indexOf('\\footnote{', cursor);
          if (inicio >= 0) {
            let nivel = 1;
            fim = inicio + '\\footnote{'.length;
            for (; fim < fonte.length && nivel; fim++) {
              if (fonte[fim] === '{') nivel++;
              else if (fonte[fim] === '}') nivel--;
            }
            if (nivel) inicio = -1;
          }
        }
        if (inicio < 0) { mapa.valido = false; return; }
        mapa.atomos.push({ el: no, inicio, fim }); cursor = fim;
        return;
      }
      for (const filho of no.childNodes) visitar(filho);
    }
    for (const parte of partes) visitar(parte);
    return mapa;
  }
  function campoDoNo(no: Node): HTMLElement | null {
    const el = no instanceof HTMLElement ? no : no.parentElement;
    if (el?.closest(ignorado + ',' + atomico)) return null;
    return el?.closest<HTMLElement>('[data-campo][data-id]') ?? null;
  }
  function indice(mapa: Mapa, no: Node, offset: number, fim: boolean): number | null {
    const trecho = mapa.trechos.find(t => t.no === no);
    if (trecho) return Math.min(trecho.fim, trecho.inicio + offset);
    if (!(no instanceof HTMLElement)) return null;
    const probe = document.createRange();
    try { probe.setStart(no, offset); probe.collapse(true); } catch { return null; }
    const seguinte = mapa.trechos.find(t => {
      const r = document.createRange(); r.setStart(t.no, 0); r.collapse(true);
      return probe.compareBoundaryPoints(Range.START_TO_START, r) <= 0;
    });
    const anteriores = mapa.trechos.filter(t => {
      const r = document.createRange(); r.setStart(t.no, t.no.length); r.collapse(true);
      return probe.compareBoundaryPoints(Range.START_TO_START, r) >= 0;
    });
    if (fim && anteriores.length) return anteriores.at(-1)!.fim;
    return seguinte?.inicio ?? anteriores.at(-1)?.fim ?? (mapa.fonte === '' ? 0 : null);
  }
  function contexto(range?: Range): ContextoFonte | null {
    const selecao = window.getSelection();
    if (!range && !selecao?.rangeCount) return null;
    const r = range ?? selecao!.getRangeAt(0);
    const el = campoDoNo(r.startContainer), outro = campoDoNo(r.endContainer);
    if (!el || !outro || !paginas.contains(el) || el.dataset.id !== outro.dataset.id || el.dataset.campo !== outro.dataset.campo) return null;
    const blocoId = el.dataset.id!, campo = el.dataset.campo!;
    const mapa = mapear(blocoId, campo);
    if (!mapa?.valido) return null;
    const inicio = indice(mapa, r.startContainer, r.startOffset, false);
    const fim = r.collapsed ? inicio : indice(mapa, r.endContainer, r.endOffset, true);
    return inicio === null || fim === null || fim < inicio ? null : { el, blocoId, campo, inicio, fim, texto: mapa.fonte };
  }
  function ranges(blocoId: string, campo: string, inicio: number, fim: number, alvo?: 'trecho' | 'bloco'): Range[] {
    // Comentário de bloco inteiro não tem trecho para ancorar.
    if (alvo === 'bloco' || campo === '') return [];
    const mapa = mapear(blocoId, campo);
    if (!mapa?.valido) return [];
    if (inicio === fim) {
      const t = mapa.trechos.find(t => t.inicio <= inicio && t.fim >= inicio)
        ?? mapa.trechos.find(t => t.inicio > inicio) ?? mapa.trechos.at(-1);
      const r = document.createRange();
      if (t) r.setStart(t.no, Math.max(0, Math.min(t.no.length, inicio - t.inicio)));
      else if (mapa.partes[0]) { r.selectNodeContents(mapa.partes[0]); r.collapse(false); }
      else return [];
      r.collapse(true); return [r];
    }
    const resultado: Range[] = [];
    for (const t of mapa.trechos) {
      const a = Math.max(inicio, t.inicio), b = Math.min(fim, t.fim);
      if (b <= a) continue;
      const r = document.createRange(); r.setStart(t.no, a - t.inicio); r.setEnd(t.no, b - t.inicio); resultado.push(r);
    }
    for (const a of mapa.atomos) if (inicio <= a.inicio && fim >= a.fim) {
      const r = document.createRange(); r.selectNode(a.el); resultado.push(r);
    }
    return resultado.sort((a, b) => a.compareBoundaryPoints(Range.START_TO_START, b));
  }
  function caret(blocoId: string, campo: string, pos: number): void {
    const r = ranges(blocoId, campo, pos, pos)[0];
    if (!r) return;
    const el = campoDoNo(r.startContainer);
    el?.focus({ preventScroll: true });
    const selecao = window.getSelection(); selecao?.removeAllRanges(); selecao?.addRange(r);
  }
  return { contexto, ranges, caret };
}
