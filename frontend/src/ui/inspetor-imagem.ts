import { esc } from '../esc.ts';

interface DependenciasDoCartaoDeImagem {
  elInspetor: HTMLElement;
  baseURI: () => string;
  buscar?: (input: string, init: RequestInit) => Promise<Response>;
}

export interface CartaoDeImagem {
  html(caminho: string, campo: string): string;
  carregarMetadados(caminho: string, versao: number, versaoAtual: () => number): void;
}

/** Constrói o preview e carrega suas dimensões sem depender do estado do documento. */
export function criarCartaoDeImagem({
  elInspetor,
  baseURI,
  buscar = (input, init) => fetch(input, init),
}: DependenciasDoCartaoDeImagem): CartaoDeImagem {
  function urlSegura(caminho: string): string | null {
    try {
      const url = new URL(caminho, baseURI());
      return ['http:', 'https:'].includes(url.protocol) ? url.href : null;
    } catch {
      return null;
    }
  }

  function html(caminho: string, campo: string): string {
    const url = urlSegura(caminho);
    const preview = url
      ? `<img class="inspetor-imagem-preview" src="${esc(url)}" alt="Prévia da figura">`
      : '<div class="ajuda">Caminho da imagem inválido.</div>';
    const original = url
      ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">Ver original</a>` : '';
    return `<div class="inspetor-imagem" data-imagem-cartao>`
      + preview
      + '<div class="inspetor-imagem-meta" aria-live="polite">Carregando dimensões e tamanho…</div>'
      + '<div class="inspetor-imagem-acoes">'
      + `<button type="button" data-upload-select="${esc(campo)}">Trocar imagem</button>`
      + original + '</div></div>';
  }

  function carregarMetadados(caminho: string, versao: number, versaoAtual: () => number): void {
    const cartao = elInspetor.querySelector<HTMLElement>('[data-imagem-cartao]');
    if (!cartao) return;
    const meta = cartao.querySelector<HTMLElement>('.inspetor-imagem-meta');
    const preview = cartao.querySelector<HTMLImageElement>('img');
    const url = urlSegura(caminho);
    if (!url || !preview || !meta) {
      if (meta) meta.textContent = 'Imagem indisponível';
      return;
    }

    let dimensoes = 'dimensões indisponíveis';
    let tamanho = 'tamanho indisponível';
    const atual = () => versao === versaoAtual() && cartao.isConnected;
    const mostrar = () => { if (atual()) meta.textContent = `${dimensoes} · ${tamanho}`; };
    const pronta = () => {
      dimensoes = preview.naturalWidth && preview.naturalHeight
        ? `${preview.naturalWidth} × ${preview.naturalHeight} px` : 'imagem não encontrada';
      mostrar();
    };
    preview.addEventListener('load', pronta, { once: true });
    preview.addEventListener('error', pronta, { once: true });
    if (preview.complete) pronta();
    buscar(url, { method: 'HEAD' }).then((resposta) => {
      const bytes = Number(resposta.headers.get('Content-Length'));
      if (resposta.ok && Number.isFinite(bytes) && bytes > 0) {
        tamanho = `${(bytes / 1024).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} KB`;
      }
      mostrar();
    }).catch(mostrar);
  }

  return { html, carregarMetadados };
}
