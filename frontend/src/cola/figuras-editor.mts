export const PREFIXO_FIGURA_P2P = 'artbook-p2p:';

type BlocoPreparavel = {
  tipo: string;
  dados?: Record<string, unknown>;
};

export type ResolutorFigurasP2P = {
  definir(hash: string, blob: Blob): boolean;
  resolver(caminho: string): string;
  prepararBlocos<T extends BlocoPreparavel>(blocos: readonly T[]): T[];
  fechar(): void;
};

export const caminhoFiguraP2P = (hash: string): string => `${PREFIXO_FIGURA_P2P}${hash}`;

export function hashDaFiguraP2P(caminho: unknown): string | null {
  const match = /^artbook-p2p:([\da-f]{64})$/i.exec(String(caminho || ''));
  return match?.[1]?.toLowerCase() || null;
}

/** Resolve referências persistidas para URLs locais sem alterar o documento. */
export function criarResolutorFigurasP2P({
  criarUrl = URL.createObjectURL,
  revogarUrl = URL.revokeObjectURL,
}: {
  criarUrl?: (blob: Blob) => string;
  revogarUrl?: (url: string) => void;
} = {}): ResolutorFigurasP2P {
  const urls = new Map<string, string>();
  const resolver = (caminho: string): string => {
    const hash = hashDaFiguraP2P(caminho);
    return hash ? urls.get(hash) || '' : caminho;
  };

  return {
    definir(hash, blob) {
      if (!hashDaFiguraP2P(caminhoFiguraP2P(hash)) || !(blob instanceof Blob)) return false;
      const antiga = urls.get(hash);
      if (antiga) revogarUrl(antiga);
      urls.set(hash, criarUrl(blob));
      return true;
    },
    resolver,
    prepararBlocos<T extends BlocoPreparavel>(blocos: readonly T[]): T[] {
      const copia = structuredClone([...blocos]);
      for (const bloco of copia) {
        const dados = bloco.dados;
        if (!dados) continue;
        if (bloco.tipo === 'figura' && typeof dados.imagem === 'string') {
          dados.imagem = resolver(dados.imagem);
        }
        if (bloco.tipo === 'prancha') {
          const linhas = dados.linhas;
          if (!Array.isArray(linhas)) continue;
          for (const linha of linhas) {
            const figura = (linha as { figura?: { imagem?: unknown } } | null)?.figura;
            if (figura && typeof figura.imagem === 'string') figura.imagem = resolver(figura.imagem);
          }
        }
      }
      return copia;
    },
    fechar() {
      urls.forEach((url) => revogarUrl(url));
      urls.clear();
    },
  };
}
