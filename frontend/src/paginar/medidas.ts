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

  /** Altura (px) de um HTML na largura de uma coluna. */
  medir(html: string, larguraPx: number): { altura: number; largura: number } {
    const chave = `${larguraPx.toFixed(3)}|${html}`;
    const guardado = this.#cache.get(chave);
    if (guardado != null) return guardado;
    const m = this.#elemento();
    m.style.width = `${larguraPx}px`;
    m.innerHTML = html;
    const el = m.firstElementChild;
    const altura = el ? el.getBoundingClientRect().height : 0;
    m.innerHTML = '';
    const medida = { altura, largura: larguraPx };
    if (this.#cache.size > 4000) this.#cache.clear();
    this.#cache.set(chave, medida);
    return medida;
  }

  /** Esquece as alturas medidas (a fonte ou o CSS mudou). */
  limpar(): void { this.#cache.clear(); }
}

const medidor = new Medidor();

/** Altura (px) de um HTML na largura de uma coluna. */
export function medir(html: string, larguraPx: number): { altura: number; largura: number } { return medidor.medir(html, larguraPx); }

/** Esquece as alturas medidas — obrigatório depois de trocar a fonte. */
export function limparCacheDeMedidas(): void { medidor.limpar(); }
