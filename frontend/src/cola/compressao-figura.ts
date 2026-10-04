/** Parâmetros do WebP compartilhado; ajuste-os aqui após uma nova avaliação. */
export interface ConfiguracaoWebpFigura {
    qualidade: number;
    metodo: number;
    tipo: string;
}

export const CONFIGURACAO_WEBP_FIGURA: Readonly<ConfiguracaoWebpFigura> = Object.freeze({
    qualidade: 40,
    metodo: 4,
    tipo: 'image/webp',
});

export interface ResultadoCompressaoFigura {
    arquivo: File;
    largura: number;
    altura: number;
    bytesOriginais: number;
    bytesCompactados: number;
    qualidade: number;
    metodo: number;
    duracaoMs: number;
}

export type CodificadorWebp = (
    pixels: ImageData,
    opcoes: { quality: number; method: number },
) => Promise<ArrayBuffer | Uint8Array>;

type ArquivoImagem = Blob & {
    name?: string;
    lastModified?: number;
};

type ConfiguracaoCompressao = Partial<ConfiguracaoWebpFigura>;

const nomeWebp = (nome: string | undefined): string => {
    const base = String(nome || 'figura').replace(/\.[^.]*$/, '') || 'figura';
    return `${base}.webp`;
};

/**
 * Converte uma imagem para WebP com o codificador injetado pelo chamador.
 * A injeção mantém o transporte desacoplado da versão/implementação do codec.
 */
export async function comprimirFiguraWebp(
    arquivo: ArquivoImagem,
    codificar: CodificadorWebp,
    configuracao: ConfiguracaoCompressao = CONFIGURACAO_WEBP_FIGURA,
): Promise<ResultadoCompressaoFigura> {
    if (!(arquivo instanceof Blob) || !arquivo.type.startsWith('image/')) {
        throw new TypeError('Escolha um arquivo de imagem válido.');
    }
    if (typeof codificar !== 'function') {
        throw new Error('Codificador WebP indisponível; confira o carregamento do codec.');
    }

    const qualidade = configuracao.qualidade ?? CONFIGURACAO_WEBP_FIGURA.qualidade;
    const metodo = configuracao.metodo ?? CONFIGURACAO_WEBP_FIGURA.metodo;
    const tipo = configuracao.tipo ?? CONFIGURACAO_WEBP_FIGURA.tipo;
    let bitmap: ImageBitmap | undefined;
    let canvas: HTMLCanvasElement | undefined;
    const inicio = performance.now();
    try {
        bitmap = await createImageBitmap(arquivo);
        canvas = document.createElement('canvas');
        canvas.width = bitmap.width;
        canvas.height = bitmap.height;
        const contexto = canvas.getContext('2d', { willReadFrequently: true });
        if (!contexto) throw new Error('Não foi possível preparar os pixels para o WebP.');
        contexto.drawImage(bitmap, 0, 0);
        const pixels = contexto.getImageData(0, 0, bitmap.width, bitmap.height);
        const bytes = await codificar(pixels, { quality: qualidade, method: metodo });
        if (!bytes.byteLength) throw new Error('O codificador WebP retornou um arquivo vazio.');

        const nome = nomeWebp(arquivo.name);
        // Copy typed arrays into an ArrayBuffer because codec buffers may be
        // backed by SharedArrayBuffer, which is not accepted by the File API.
        const dados: BlobPart = bytes instanceof Uint8Array ? Uint8Array.from(bytes).buffer : bytes;
        const webp = new File([dados], nome, {
            type: tipo,
            lastModified: arquivo.lastModified || Date.now(),
        });
        return {
            arquivo: webp,
            largura: bitmap.width,
            altura: bitmap.height,
            bytesOriginais: arquivo.size,
            bytesCompactados: webp.size,
            qualidade,
            metodo,
            duracaoMs: Math.round(performance.now() - inicio),
        };
    } finally {
        bitmap?.close();
        if (canvas) {
            canvas.width = 0;
            canvas.height = 0;
        }
    }
}
