// Motor de compilação TikZ -> SVG no navegador, baseado no TikZJax.
//
// O tikzjax.js original só varre <script type="text/tikz"> uma vez (window.onload) e
// guarda o motor TeX em cache dentro da própria página. Aqui baixamos o script, trocamos
// o onload por uma função chamável e reutilizamos o mesmo motor em todas as compilações.

declare global {
  interface Window {
    __tikzRun: () => Promise<void>;
  }
}

const DEFAULT_URL = 'https://tikzjax.com/v1/tikzjax.js';
const DEFAULT_FONTS_URL = 'https://tikzjax.com/v1/fonts.css';
const ONLOAD_SIGNATURE = 'window.onload=async function(){';
const RUN_NAME = '__tikzRun';

export class TikzSupersededError extends Error {
  constructor() {
    super('Compilação substituída por uma mais recente');
    this.name = 'TikzSupersededError';
  }
}

export interface TikzEngineOptions {
  url?: string;
  fontsUrl?: string;
  timeoutMs?: number;
}

export class TikzEngine {
  private url: string;
  private fontsUrl: string;
  private timeoutMs: number;
  private _ready: Promise<void> | null = null;
  private _queue: Promise<HTMLElement | void> = Promise.resolve();
  private _token = 0;
  private _host: HTMLDivElement | null = null;
  private _failed = false;

  constructor({ url = DEFAULT_URL, fontsUrl = DEFAULT_FONTS_URL, timeoutMs = 60000 }: TikzEngineOptions = {}) {
    this.url = url;
    this.fontsUrl = fontsUrl;
    this.timeoutMs = timeoutMs;
  }

  /** Carrega o motor (idempotente). Pode ser chamado cedo para aquecer. */
  load(): Promise<void> {
    if (!this._ready) {
      this._ready = this._load().catch((err) => { this._ready = null; throw err; });
    }
    return this._ready;
  }

  private async _load(): Promise<void> {
    if (this.fontsUrl && !document.querySelector(`link[href="${this.fontsUrl}"]`)) {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = this.fontsUrl;
      document.head.appendChild(link);
    }
    const response = await fetch(this.url, { signal: AbortSignal.timeout(this.timeoutMs) });
    if (!response.ok) throw new Error('Falha ao carregar TikZJax');
    const src = await response.text();
    const patched = src.replace(ONLOAD_SIGNATURE, `window.${RUN_NAME}=async function(){`)
      .replace('Array.prototype.slice.call(r).filter', 'return Array.prototype.slice.call(r).filter');
    if (patched === src) throw new Error('tikzjax.js mudou: onload não encontrado');
    const tag = document.createElement('script');
    tag.textContent = patched;
    document.head.appendChild(tag);

    // Área oculta onde o TikZJax encontra e substitui os <script type="text/tikz">
    this._host = document.createElement('div');
    this._host.hidden = true;
    document.body.appendChild(this._host);
  }

  /** Compila código TikZ. As chamadas são serializadas. */
  async render(code: string): Promise<HTMLElement> {
    await this.load();
    const job = this._queue.then(() => this._run(code));
    this._queue = job.catch(() => {});
    return job as Promise<HTMLElement>;
  }

  /**
   * Como render(), mas descarta compilações pendentes quando chega uma nova
   * (rejeita as antigas com TikzSupersededError). Útil para editores ao vivo.
   */
  async renderLatest(code: string): Promise<HTMLElement> {
    const token = ++this._token;
    await this.load();
    const job = this._queue.then(() => {
      if (token !== this._token) throw new TikzSupersededError();
      return this._run(code);
    });
    this._queue = job.catch(() => {});
    return job as Promise<HTMLElement>;
  }

  private async _run(code: string): Promise<HTMLElement> {
    if (this._failed) throw new Error('Recarregue a página para reiniciar o compilador TikZ.');
    if (!this._host) throw new Error('Motor TikZ não foi inicializado.');
    const script = document.createElement('script');
    script.type = 'text/tikz';
    script.textContent = code;
    this._host.replaceChildren(script);
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      await Promise.race([
        window.__tikzRun(),
        new Promise<void>((_, reject) => {
          timer = setTimeout(() => {
            this._failed = true;
            reject(new Error('Tempo esgotado ao compilar TikZ. Recarregue a página para tentar novamente.'));
          }, this.timeoutMs);
        }),
      ]);
      const out = this._host.firstElementChild;
      if (out === script || !out?.querySelector('svg')) throw new Error('O código TikZ não gerou um SVG.');
      out.remove();
      return out as HTMLElement;
    } finally {
      clearTimeout(timer);
      this._host.replaceChildren();
    }
  }
}
