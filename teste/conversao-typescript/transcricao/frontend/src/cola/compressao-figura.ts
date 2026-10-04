/** Parâmetros do WebP compartilhado; ajuste-os aqui após uma nova avaliação. */
export const CONFIGURACAO_WEBP_FIGURA = Object.freeze({
    qualidade: 40,
    metodo: 4,
    tipo: 'image/webp',
});

const nomeWebp = (nome: string | undefined) => {
    const base = String(nome || 'figura').replace(/\.[^.]*$/, '') || 'figura';
    return `${base}.webp`;
};

/**
 * Converte uma imagem para WebP com o codificador injetado pelo chamador.
 * A injeção mantém o transporte desacoplado da versão/implementação do codec.
 *
 * @param {Blob & {name?: string, lastModified?: number}} arquivo
 * @param {(pixels: ImageData, opcoes: {quality: number, method: number}) => Promise<ArrayBuffer|Uint8Array>} codificar
 * @param {{qualidade?: number, metodo?: number, tipo?: string}} configuracao
 */
export async function comprimirFiguraWebp(arquivo: Blob & { name?: string; lastModified?: number; }, codificar: (pixels: ImageData, opcoes: { quality: number | undefined; method: number | undefined; }) => Promise<ArrayBuffer | Uint8Array>, configuracao: { qualidade?: number; metodo?: number; tipo?: string; } = CONFIGURACAO_WEBP_FIGURA) {
    if (!(arquivo instanceof Blob) || !arquivo.type.startsWith('image/')) {
        throw new TypeError('Escolha um arquivo de imagem válido.');
    }
    if (typeof codificar !== 'function') {
        throw new Error('Codificador WebP indisponível; confira o carregamento do codec.');
    }

    let bitmap;
    let canvas;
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
        const bytes = await codificar(pixels, {
            quality: configuracao.qualidade,
            method: configuracao.metodo,
        });
        if (!bytes?.byteLength) throw new Error('O codificador WebP retornou um arquivo vazio.');

        const nome = nomeWebp(arquivo.name);
        const webp = new File([bytes as Uint8Array<ArrayBuffer>], nome, {
            type: configuracao.tipo,
            lastModified: arquivo.lastModified || Date.now(),
        });
        return {
            arquivo: webp,
            largura: bitmap.width,
            altura: bitmap.height,
            bytesOriginais: arquivo.size,
            bytesCompactados: webp.size,
            qualidade: configuracao.qualidade,
            metodo: configuracao.metodo,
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
