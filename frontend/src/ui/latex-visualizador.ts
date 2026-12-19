/** Imagem, PDF ou aviso no lugar do código, quando o arquivo aberto no painel LaTeX não é texto. */
import { extensaoDe } from '../latex/caminhos.mts';
import { rasterizarPdf } from '../rasterizar-pdf.mts';

interface Dependencias {
  ler(asset: string): Promise<Uint8Array | null>;
  baixar(caminho: string): void;
}

export interface Visualizador {
  mostrar(caminho: string, asset: string): void;
  esconder(): void;
}

const MIME: Record<string, string> = {
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp',
  '.svg': 'image/svg+xml', '.bmp': 'image/bmp', '.avif': 'image/avif', '.pdf': 'application/pdf',
};

export function criarVisualizador(host: HTMLElement, { ler, baixar }: Dependencias): Visualizador {
  /** Muda a cada arquivo: o que chegar de um pedido anterior é descartado. */
  let pedido = 0;
  let urls: string[] = [];

  const limpar = (): void => {
    for (const url of urls) URL.revokeObjectURL(url);
    urls = [];
    host.replaceChildren();
  };

  const botao = (rotulo: string, acao: () => void): HTMLButtonElement => {
    const el = document.createElement('button');
    el.type = 'button';
    el.textContent = rotulo;
    el.addEventListener('click', acao);
    return el;
  };

  const avisar = (texto: string, caminho?: string): void => {
    limpar();
    const aviso = document.createElement('p');
    aviso.setAttribute('role', 'status');
    aviso.textContent = texto;
    host.append(aviso, ...(caminho ? [botao('Baixar', () => baixar(caminho))] : []));
  };

  const imagemDe = (blob: Blob, caminho: string, aoFalhar: () => void): HTMLImageElement => {
    const url = URL.createObjectURL(blob);
    urls.push(url);
    const img = document.createElement('img');
    img.alt = caminho;
    img.addEventListener('error', aoFalhar, { once: true });
    img.src = url;
    return img;
  };

  async function mostrarPdf(pdf: Blob, caminho: string, meu: number): Promise<void> {
    const paginas = new Map<number, Promise<Blob | null>>();
    // `rasterizarPdf` não informa o total: passar da última página rejeita, e isso marca o fim.
    const pagina = (n: number): Promise<Blob | null> => {
      const pronta = paginas.get(n) ?? rasterizarPdf(pdf, n).catch(() => null);
      paginas.set(n, pronta);
      return pronta;
    };
    const semPrevia = (): void => { if (meu === pedido) avisar('Não consegui mostrar este PDF.', caminho); };
    const primeira = await pagina(1);
    if (meu !== pedido) return;
    if (!primeira) { semPrevia(); return; }

    let atual = 1;
    let vez = 0;
    const quadro = document.createElement('div');
    quadro.className = 'latex-visualizador-quadro';
    const numero = document.createElement('span');
    numero.setAttribute('role', 'status');
    const anterior = botao('Anterior', () => void ir(atual - 1));
    const proxima = botao('Próxima', () => void ir(atual + 1));
    const barra = document.createElement('div');
    barra.className = 'latex-visualizador-barra';
    barra.hidden = true;
    barra.append(anterior, numero, proxima);

    const ir = async (n: number): Promise<void> => {
      const minha = ++vez;
      anterior.disabled = proxima.disabled = true;
      const blob = await pagina(n);
      if (meu !== pedido || minha !== vez) return;
      if (blob) {
        atual = n;
        for (const url of urls) URL.revokeObjectURL(url);
        urls = [];
        quadro.replaceChildren(imagemDe(blob, `${caminho}, página ${n}`, semPrevia));
        numero.textContent = `Página ${n}`;
      }
      anterior.disabled = atual === 1;
      const temProxima = !!(await pagina(atual + 1));
      if (meu !== pedido || minha !== vez) return;
      proxima.disabled = !temProxima;
      if (temProxima) barra.hidden = false;
    };
    limpar();
    host.append(quadro, barra);
    await ir(1);
  }

  return {
    mostrar(caminho, asset) {
      const meu = ++pedido;
      host.hidden = false;
      const mime = MIME[extensaoDe(caminho)];
      if (!mime) { avisar('Este arquivo não tem prévia.', caminho); return; }
      avisar('Abrindo…');
      void ler(asset).catch(() => null).then(async (bytes) => {
        if (meu !== pedido) return;
        if (!bytes) { avisar('Este arquivo não está no armazenamento do projeto. Envie-o de novo pela lista de arquivos.'); return; }
        const blob = new Blob([bytes as BlobPart], { type: mime });
        if (mime === 'application/pdf') { await mostrarPdf(blob, caminho, meu); return; }
        limpar();
        const quadro = document.createElement('div');
        quadro.className = 'latex-visualizador-quadro';
        quadro.append(imagemDe(blob, caminho, () => { if (meu === pedido) avisar('Não consegui mostrar esta imagem.', caminho); }));
        host.append(quadro);
      });
    },
    esconder() {
      pedido += 1;
      host.hidden = true;
      limpar();
    },
  };
}
