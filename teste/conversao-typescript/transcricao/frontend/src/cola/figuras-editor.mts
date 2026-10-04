export const PREFIXO_FIGURA_P2P = 'artbook-p2p:';

export const caminhoFiguraP2P = (hash: string) => `${PREFIXO_FIGURA_P2P}${hash}`;

export function hashDaFiguraP2P(caminho: string | null | undefined) {
  const match = /^artbook-p2p:([\da-f]{64})$/i.exec(String(caminho || ''));
  return match?.[1]?.toLowerCase() || null;
}

/** Resolve referências persistidas para URLs locais sem alterar o documento. */
export function criarResolutorFigurasP2P({ criarUrl = URL.createObjectURL, revogarUrl = URL.revokeObjectURL } = {}) {
  const urls = new Map<string, string>();
  const resolver = (caminho: string) => {
    const hash = hashDaFiguraP2P(caminho);
    return hash ? urls.get(hash) || '' : caminho;
  };

  return {
    definir(hash: string, blob: Blob | MediaSource) {
      if (!hashDaFiguraP2P(caminhoFiguraP2P(hash)) || !(blob instanceof Blob)) return false;
      const antiga = urls.get(hash);
      if (antiga) revogarUrl(antiga);
      urls.set(hash, criarUrl(blob));
      return true;
    },
    resolver,
    prepararBlocos(blocos: ReadonlyArray<{ id: string; tipo: string; dados: Record<string, any> }>) {
      const copia = structuredClone(blocos || []);
      for (const bloco of copia) {
        if (bloco.tipo === 'figura' && bloco.dados?.imagem) {
          bloco.dados.imagem = resolver(bloco.dados.imagem);
        }
        if (bloco.tipo === 'prancha') {
          for (const linha of bloco.dados?.linhas || []) {
            if (linha?.figura?.imagem) linha.figura.imagem = resolver(linha.figura.imagem);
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
