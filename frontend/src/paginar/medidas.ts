// filepath: web/src/paginar/medidas.ts
// ============================================================================
// MEDIDAS — de "12.24pt" a px e do HTML à altura real.
//
// `pxDe`/`medidas()` traduzem o que o artbook.css declara no `:root` para px;
// é a única fonte de verdade das dimensões (nada de número mágico espalhado).
//
// O `#medidor` invisível recebe o HTML do bloco com a largura exata da coluna e
// devolve offsetHeight/getBoundingClientRect. Como o medidor NUNCA é escalado (o
// zoom do editor é um `transform`, que não mexe no layout), a medida que o
// paginador usa é a mesma que o navegador desenha. Medir é a operação mais cara
// do paginador, então o cache por `largura|html` é o que torna viável paginar um
// documento grande.
// ============================================================================

import { MEDICAO } from '../constants.ts';
import type { MedidasPagina } from './tipos.ts';
import { medir as medirPerf, perfAtivo, registrar } from '../perf.mts';

const PX_POR_MM = MEDICAO.PX_POR_MM;

/** "12.24pt" | "38.76mm" -> px (96 dpi). */
export function pxDe(valor: unknown): number {
  const m = /^\s*(-?[\d.]+)\s*(mm|cm|in|pt|pc|px|em|rem)?/.exec(String(valor));
  if (!m) return 0;
  const n = parseFloat(m[1]);
  switch (m[2]) {
    case 'mm': return n * PX_POR_MM;
    case 'cm': return n * PX_POR_MM * 10;
    case 'in': return n * 96;
    case 'pt': return n * 96 / 72;
    case 'pc': return n * 16;
    case 'em':
    case 'rem': return n * 16;
    default: return n;
  }
}

// Os perfis usam mm e as folhas capturadas pelo LuaLaTeX usam pt.
export function mmDe(valor: unknown): number {
  return pxDe(valor) / PX_POR_MM;
}

/** Lê as medidas do :root do artbook.css — uma verdade só para JS e CSS. */
export function medidas(): MedidasPagina {
  const cs = getComputedStyle(document.documentElement);
  const v = (nome: string): string => cs.getPropertyValue(nome).trim();
  return {
    papelW:   pxDe(v('--papel-w')),
    papelH:   pxDe(v('--papel-h')),
    manchaW:  pxDe(v('--mancha-w')),
    manchaH:  pxDe(v('--mancha-h')),
    colNota:  pxDe(v('--col-nota')),
    colTexto: pxDe(v('--col-texto')),
    linha:    pxDe(v('--entrelinha')),
    linhaNota: pxDe(v('--nota-ent')),
    linhaCodigo: pxDe('9.69pt'),
  };
}

/**
 * O `#medidor` invisível e o cache de alturas — uma coisa só.
 *
 * Elemento e cache andam juntos: o cache descreve o que foi medido COM A FONTE
 * ATUAL, e é por isso que trocar de fonte exige esquecê-lo (`limpar`).
 *
 * Era um par de variáveis soltas no módulo (`_medidor`, `_cacheMedidas`); virou
 * instância para que o estado e as operações sobre ele fiquem no mesmo lugar.
 */
class Medidor {
  #el: HTMLElement | null = null;
  #cache = new Map<string, { altura: number; largura: number }>();

  #elemento(): HTMLElement {
    if (this.#el) return this.#el;
    this.#el = document.getElementById('medidor');
    if (!this.#el) {
      this.#el = document.createElement('div');
      this.#el.id = 'medidor';
      document.body.appendChild(this.#el);
    }
    return this.#el;
  }

  #evictarSeCheio(): void {
    if (this.#cache.size <= 6000) return;
    let removidos = 0;
    for (const chave of this.#cache.keys()) {
      this.#cache.delete(chave);
      if (++removidos >= 500) break;
    }
  }

  /** Altura (px) de um HTML na largura de uma coluna. */
  medir(html: string, larguraPx: number): { altura: number; largura: number } {
    const chave = `${larguraPx.toFixed(3)}|${html}`;
    const guardado = this.#cache.get(chave);
    if (guardado != null) { if (perfAtivo) registrar('medidor.acertos(contagem)', 1); return guardado; }
    if (perfAtivo) registrar('medidor.erros(contagem)', 1);
    const m = this.#elemento();
    m.style.width = `${larguraPx}px`;
    const altura = medirPerf('medidor.dom(unitario)', () => {
      m.innerHTML = html;
      const el = m.firstElementChild;
      const h = el ? el.getBoundingClientRect().height : 0;
      m.innerHTML = '';
      return h;
    });
    const medida = { altura, largura: larguraPx };
    this.#evictarSeCheio();
    this.#cache.set(chave, medida);
    return medida;
  }

  /** Mede vários HTMLs na mesma largura em uma única passagem de layout. */
  medirLote(htmls: readonly string[], larguraPx: number): number[] {
    const prefixo = `${larguraPx.toFixed(3)}|`;
    const alturas = new Array<number>(htmls.length);
    const pendentes: Array<{ indice: number; chave: string; html: string }> = [];
    const vistos = new Map<string, number[]>();

    for (let i = 0; i < htmls.length; i++) {
      const chave = prefixo + htmls[i];
      const guardado = this.#cache.get(chave);
      if (guardado != null) {
        alturas[i] = guardado.altura;
      } else {
        const lista = vistos.get(chave);
        if (lista) lista.push(i);
        else {
          vistos.set(chave, [i]);
          pendentes.push({ indice: i, chave, html: htmls[i] });
        }
      }
    }
    if (perfAtivo) {
      registrar('medidor.acertos(contagem)', htmls.length - pendentes.length);
      registrar('medidor.erros(contagem)', pendentes.length);
    }
    if (!pendentes.length) return alturas;

    const m = this.#elemento();
    m.style.width = `${larguraPx}px`;
    // Cada item entra num envelope neutro (`display: flow-root`) para evitar
    // colapso de margens entre irmãos e medir cada bloco como filho único.
    m.innerHTML = pendentes.map((p) => `<div style="display:flow-root">${p.html}</div>`).join('');
    const filhos = m.children;
    const t0 = perfAtivo ? performance.now() : 0;
    for (let j = 0; j < pendentes.length; j++) {
      const wrap = filhos[j];
      const el = wrap?.firstElementChild;
      const altura = el ? el.getBoundingClientRect().height : 0;
      const { chave } = pendentes[j];
      this.#evictarSeCheio();
      this.#cache.set(chave, { altura, largura: larguraPx });
      for (const idx of vistos.get(chave)!) alturas[idx] = altura;
    }
    m.innerHTML = '';
    if (perfAtivo) registrar('medidor.dom(lote)', performance.now() - t0);
    return alturas;
  }

  /** Esquece as alturas medidas (a fonte ou o CSS mudou). */
  limpar(): void { this.#cache.clear(); }
}

const medidor = new Medidor();

/** Altura (px) de um HTML na largura de uma coluna. */
export function medir(html: string, larguraPx: number): { altura: number; largura: number } { return medidor.medir(html, larguraPx); }

/** Mede vários HTMLs na mesma largura em uma única passagem de layout. */
export function medirLote(htmls: readonly string[], larguraPx: number): number[] { return medidor.medirLote(htmls, larguraPx); }

/** Esquece as alturas medidas — obrigatório depois de trocar a fonte. */
export function limparCacheDeMedidas(): void { medidor.limpar(); }
