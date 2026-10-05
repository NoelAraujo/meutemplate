// Motor de compilação TikZ -> SVG no navegador, baseado no TikZJax.
//
// O tikzjax.js original só varre <script type="text/tikz"> uma vez (window.onload) e
// guarda o motor TeX em cache dentro da própria página. Aqui baixamos o script, trocamos
// o onload por uma função chamável e reutilizamos o mesmo motor em todas as compilações.

const DEFAULT_URL = 'https://tikzjax.com/v1/tikzjax.js';
const DEFAULT_FONTS_URL = 'https://tikzjax.com/v1/fonts.css';
const ONLOAD_SIGNATURE = 'window.onload=async function(){';
const RUN_NAME = '__tikzRun';

export class TikzSupersededError extends Error {
  constructor() { super('Compilação substituída por uma mais recente'); this.name = 'TikzSupersededError'; }
}

export class TikzEngine {
  /**
   * @param {{url?: string, fontsUrl?: string, timeoutMs?: number}} [options]
   */
  constructor({ url = DEFAULT_URL, fontsUrl = DEFAULT_FONTS_URL, timeoutMs = 60000 } = {}) {
    this.url = url;
    this.fontsUrl = fontsUrl;
    this.timeoutMs = timeoutMs;
    this._ready = null;
    this._queue = Promise.resolve();
    this._token = 0;
    this._host = null;
  }

  /** Carrega o motor (idempotente). Pode ser chamado cedo para aquecer. */
  load() {
    if (!this._ready) {
      this._ready = this._load().catch((err) => { this._ready = null; throw err; });
    }
    return this._ready;
  }

  async _load() {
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

  /**
   * Compila código TikZ. As chamadas são serializadas.
   * @param {string} code  \begin{tikzpicture}...\end{tikzpicture}
   * @returns {Promise<HTMLElement>}  <div> solto do DOM contendo o <svg>; o chamador o insere onde quiser
   */
  async render(code) {
    await this.load();
    const job = this._queue.then(() => this._run(code));
    this._queue = job.catch(() => {});
    return job;
  }

  /**
   * Como render(), mas descarta compilações pendentes quando chega uma nova
   * (rejeita as antigas com TikzSupersededError). Útil para editores ao vivo.
   */
  async renderLatest(code) {
    const token = ++this._token;
    await this.load();
    const job = this._queue.then(() => {
      if (token !== this._token) throw new TikzSupersededError();
      return this._run(code);
    });
    this._queue = job.catch(() => {});
    return job;
  }

  async _run(code) {
    if (this._failed) throw new Error('Recarregue a página para reiniciar o compilador TikZ.');
    const script = document.createElement('script');
    script.type = 'text/tikz';
    script.textContent = code;
    this._host.replaceChildren(script);
    let timer;
    try {
      await Promise.race([
        window[RUN_NAME](),
        new Promise((_, reject) => {
          timer = setTimeout(() => {
            this._failed = true;
            reject(new Error('Tempo esgotado ao compilar TikZ. Recarregue a página para tentar novamente.'));
          }, this.timeoutMs);
        }),
      ]);
      const out = this._host.firstElementChild;
      if (out === script || !out?.querySelector('svg')) throw new Error('O código TikZ não gerou um SVG.');
      out.remove();
      return out;
    } finally {
      clearTimeout(timer);
      this._host.replaceChildren();
    }
  }
}
