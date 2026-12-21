/**
 * Compilador TikZ 100% local no navegador usando o runtime WebAssembly vendored
 * em `/vendor/tikzjax/` (sem chamadas externas), com sanitização do SVG e
 * rasterização para PNG a 300 dpi.
 */
import { rasterizarSvg } from '../rasterizar-svg.mts';
import type { FonteTikzSanitizada } from './sanitizar.mts';

const RENDER_TIMEOUT_MS = 45_000;
let runtimePromessa: Promise<void> | undefined;
let fontesCssCache: Promise<string> | undefined;
const fonteDataUrlCache = new Map<string, Promise<string>>();

declare global {
  interface Window {
    TikzJax?: boolean;
    TikzJaxOptions?: Record<string, unknown>;
  }
}

let maxWorkersPool = 1;

/** Ajusta dinamicamente o teto do pool de workers WASM do TikZJax (1..4). */
export function configurarPoolTikz(maxWorkers: number): void {
  const limitado = Math.min(4, Math.max(1, Math.floor(maxWorkers)));
  maxWorkersPool = limitado;
  if (typeof window === 'undefined') return;
  window.TikzJaxOptions = {
    ...(window.TikzJaxOptions ?? {}),
    workerPool: {
      enabled: true,
      maxWorkers: limitado,
      reserveCpuCores: 0,
      useDeviceMemory: false,
    },
  };
}

function assetUrl(caminho: string): string {
  const base = import.meta.env.BASE_URL || '/';
  return `${base.replace(/\/$/u, '')}/vendor/tikzjax/${caminho}`;
}

function carregarRuntime(): Promise<void> {
  if (runtimePromessa) return runtimePromessa;
  runtimePromessa = new Promise<void>((resolve, reject) => {
    const href = assetUrl('tikzjax.min.js');
    const existente = document.querySelector<HTMLScriptElement>(`script[src="${href}"]`);
    if (existente) {
      if (window.TikzJax) { resolve(); return; }
      existente.addEventListener('load', () => resolve(), { once: true });
      existente.addEventListener('error', () => reject(new Error('Não foi possível carregar o compilador TikZ local.')), { once: true });
      return;
    }

    const estilo = document.createElement('link');
    estilo.rel = 'stylesheet';
    estilo.href = assetUrl('fonts.min.css');
    document.head.append(estilo);

    window.TikzJaxOptions = {
      ...(window.TikzJaxOptions ?? {}),
      assetBaseUrl: assetUrl(''),
      workerMode: 'direct',
      renderTimeout: RENDER_TIMEOUT_MS,
      maxRetries: 1,
      restartWorkerOnFail: true,
      workerPool: { enabled: true, maxWorkers: maxWorkersPool, reserveCpuCores: 0, useDeviceMemory: false },
    };

    const script = document.createElement('script');
    script.src = href;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      script.remove();
      estilo.remove();
      reject(new Error('Não foi possível carregar o compilador TikZ local.'));
    };
    document.head.append(script);
  }).catch((erro) => {
    runtimePromessa = undefined;
    throw erro;
  });
  return runtimePromessa;
}

/** Elementos que nunca têm lugar num SVG de figura. */
const TAGS_PROIBIDAS =
  'script, foreignObject, iframe, object, embed, style, link, meta, animate, animateMotion, animateTransform, set, discard, handler, listener';

function urlSvgPermitida(valor: string, tipo: 'link' | 'imagem'): boolean {
  const limpo = valor.trim();
  if (!limpo) return false;
  for (const caractere of limpo) if ((caractere.codePointAt(0) ?? 0) < 0x20) return false;
  if (/^#/u.test(limpo)) return tipo === 'link' || tipo === 'imagem';
  if (/^https?:\/\//iu.test(limpo)) return true;
  if (tipo !== 'imagem') return false;
  if (/^data:image\/(?:png|jpe?g|gif|webp|avif|svg\+xml)(?:;[a-z0-9=+./-]+)*,/iu.test(limpo)) return true;
  return /^[a-z0-9][a-z0-9._/-]*$/iu.test(limpo);
}

/** Remove do SVG qualquer elemento/atributo ativo, preservando apenas a geometria. */
export function sanitizarSvgTikz(markup: string): string {
  const doc = new DOMParser().parseFromString(markup, 'image/svg+xml');
  const root = doc.documentElement;
  if (root.localName !== 'svg' || doc.querySelector('parsererror')) {
    throw new Error('O compilador TikZ retornou um SVG inválido.');
  }

  root.querySelectorAll(TAGS_PROIBIDAS).forEach((node) => node.remove());
  [root, ...root.querySelectorAll('*')].forEach((node) => {
    for (const atributo of [...node.attributes]) {
      const nome = atributo.name.toLowerCase();
      const valor = atributo.value;
      if (nome.startsWith('on')) {
        node.removeAttribute(atributo.name);
        continue;
      }
      if (nome === 'href' || nome.endsWith(':href') || nome === 'src') {
        const tipo = node.localName === 'a' ? 'link' : 'imagem';
        if (!urlSvgPermitida(valor, tipo)) node.removeAttribute(atributo.name);
        continue;
      }
      if (
        nome === 'style'
        && /(?:url\s*\(\s*['"]?\s*(?:javascript|vbscript|data:text|file|blob)\s*:)|expression\s*\(|@import|behavior\s*:|-moz-binding/iu.test(valor)
      ) {
        node.removeAttribute(atributo.name);
      }
    }
  });
  return new XMLSerializer().serializeToString(root);
}

async function compilarParaSvg(dados: FonteTikzSanitizada): Promise<string> {
  await carregarRuntime();
  const palco = document.createElement('div');
  palco.setAttribute('aria-hidden', 'true');
  palco.style.cssText = 'position:fixed;left:-100000px;top:0;width:800px;visibility:hidden;pointer-events:none';
  document.body.append(palco);

  try {
    const script = document.createElement('script');
    script.type = 'text/tikz';
    if (dados.bibliotecas.length) script.dataset.tikzLibraries = dados.bibliotecas.join(',');
    if (dados.pacotes.length) script.dataset.texPackages = dados.pacotes.join(',');
    script.textContent = dados.fonte;

    return await new Promise<string>((resolve, reject) => {
      let concluido = false;
      const finalizar = (cb: () => void) => {
        if (concluido) return;
        concluido = true;
        clearTimeout(timeout);
        observer.disconnect();
        document.removeEventListener('tikzjax-load-finished', aoTerminar);
        cb();
      };
      const aoTerminar = (evento: Event) => {
        if (!palco.contains(evento.target as Node)) return;
        const svg = (evento.target as Element).closest('svg');
        if (!svg) return;
        finalizar(() => {
          try { resolve(sanitizarSvgTikz(svg.outerHTML)); }
          catch (erro) { reject(erro); }
        });
      };
      const observer = new MutationObserver(() => {
        if (palco.querySelector('.tikzjax-broken-wrapper')) {
          finalizar(() => reject(new Error('O diagrama TikZ não compilou no navegador.')));
        }
      });
      const timeout = window.setTimeout(
        () => finalizar(() => reject(new Error('A compilação do TikZ excedeu o tempo limite.'))),
        RENDER_TIMEOUT_MS,
      );
      document.addEventListener('tikzjax-load-finished', aoTerminar);
      observer.observe(palco, { childList: true, subtree: true });
      palco.append(script);
    });
  } finally {
    palco.remove();
  }
}

async function cssFontesLocais(): Promise<string> {
  if (!fontesCssCache) {
    fontesCssCache = fetch(assetUrl('fonts.min.css')).then(async (r) => {
      if (!r.ok) throw new Error('Não foi possível carregar as fontes locais do TikZ.');
      return await r.text();
    }).catch((erro) => {
      fontesCssCache = undefined;
      throw erro;
    });
  }
  return await fontesCssCache;
}

async function fonteEmDataUrl(urlRelativa: string): Promise<string> {
  let promessa = fonteDataUrlCache.get(urlRelativa);
  if (!promessa) {
    const absoluta = new URL(urlRelativa, new URL(assetUrl('fonts.min.css'), window.location.href)).href;
    promessa = fetch(absoluta).then(async (r) => {
      if (!r.ok) throw new Error(`Falha ao carregar fonte TikZ: ${urlRelativa}`);
      const blob = await r.blob();
      return await new Promise<string>((resolve, reject) => {
        const leitor = new FileReader();
        leitor.onload = () => resolve(String(leitor.result));
        leitor.onerror = () => reject(new Error('Falha ao ler fonte local do TikZ.'));
        leitor.readAsDataURL(blob);
      });
    });
    fonteDataUrlCache.set(urlRelativa, promessa);
  }
  return await promessa;
}

/** Embute as fontes locais usadas pelo SVG e rasteriza em PNG a 300 dpi. */
async function svgSanitizadoParaPng(svgMarkup: string): Promise<Blob> {
  const doc = new DOMParser().parseFromString(svgMarkup, 'image/svg+xml');
  const svg = doc.documentElement;
  svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');

  const cssBruto = await cssFontesLocais();
  const blocos = cssBruto.match(/@font-face\s*\{[^}]*\}/gu) ?? [];
  const usadas = blocos.filter((bloco) => {
    const familia = /font-family:\s*['"]?([^;'"]+)/u.exec(bloco)?.[1]?.trim();
    return !!familia && svgMarkup.includes(familia);
  });

  if (usadas.length) {
    let cssFinal = usadas.join('\n');
    const urls = [...new Set([...cssFinal.matchAll(/url\(['"]?([^)'"\s]+)['"]?\)/gu)].map((m) => m[1]))];
    for (const url of urls) {
      const dataUrl = await fonteEmDataUrl(url);
      cssFinal = cssFinal.split(url).join(dataUrl);
    }
    const estilo = doc.createElementNS('http://www.w3.org/2000/svg', 'style');
    estilo.textContent = cssFinal;
    svg.prepend(estilo);
  }

  const serializado = new XMLSerializer().serializeToString(svg);
  return await rasterizarSvg(new Blob([serializado], { type: 'image/svg+xml' }));
}

/** Recebe o payload JSON (`text/x-tikz`), compila no WebAssembly local e devolve PNG a 300 dpi. */
export async function rasterizarTikz(blob: Blob): Promise<Blob> {
  const dados = JSON.parse(await blob.text()) as FonteTikzSanitizada;
  const svg = await compilarParaSvg(dados);
  return await svgSanitizadoParaPng(svg);
}
