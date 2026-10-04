import test from 'node:test';
import assert from 'node:assert/strict';

import { CONFIGURACAO_WEBP_FIGURA, comprimirFiguraWebp } from './compressao-figura.ts';

function substituirGlobais(substituicoes) {
    const originais = new Map();
    for (const [nome, valor] of Object.entries(substituicoes)) {
        originais.set(nome, Object.getOwnPropertyDescriptor(globalThis, nome));
        Object.defineProperty(globalThis, nome, { configurable: true, writable: true, value: valor });
    }
    return () => {
        for (const [nome, descritor] of originais) {
            if (descritor) Object.defineProperty(globalThis, nome, descritor);
            else delete globalThis[nome];
        }
    };
}

function prepararNavegador({ contextoDisponivel = true } = {}) {
    const bitmap = { width: 2, height: 3, close() { this.fechado = true; }, fechado: false };
    const canvas = {
        width: 0,
        height: 0,
        getContext() {
            return contextoDisponivel ? {
                drawImage() {},
                getImageData() { return { data: new Uint8ClampedArray(24) }; },
            } : null;
        },
    };
    const restaurar = substituirGlobais({
        createImageBitmap: async () => bitmap,
        document: { createElement: () => canvas },
    });
    return { bitmap, canvas, restaurar };
}

test('comprime a imagem, aplica opções e libera bitmap e canvas', async () => {
    const navegador = prepararNavegador();
    try {
        const entrada = new File(['imagem original'], 'grafico.png', {
            type: 'image/png', lastModified: 123,
        });
        let opcoesRecebidas;
        const resultado = await comprimirFiguraWebp(entrada, async (_pixels, opcoes) => {
            opcoesRecebidas = opcoes;
            return new Uint8Array([1, 2, 3]);
        });

        assert.equal(resultado.arquivo.name, 'grafico.webp');
        assert.equal(resultado.arquivo.type, 'image/webp');
        assert.equal(resultado.arquivo.lastModified, 123);
        assert.equal(resultado.arquivo.size, 3);
        assert.equal(resultado.largura, 2);
        assert.equal(resultado.altura, 3);
        assert.equal(resultado.bytesOriginais, entrada.size);
        assert.deepEqual(opcoesRecebidas, {
            quality: CONFIGURACAO_WEBP_FIGURA.qualidade,
            method: CONFIGURACAO_WEBP_FIGURA.metodo,
        });
        assert.equal(navegador.bitmap.fechado, true);
        assert.equal(navegador.canvas.width, 0);
        assert.equal(navegador.canvas.height, 0);
    } finally {
        navegador.restaurar();
    }
});

test('libera recursos se o codec falha', async () => {
    const navegador = prepararNavegador();
    try {
        const entrada = new Blob(['imagem'], { type: 'image/png' });
        await assert.rejects(
            comprimirFiguraWebp(entrada, async () => { throw new Error('codec falhou'); }),
            /codec falhou/,
        );
        assert.equal(navegador.bitmap.fechado, true);
        assert.equal(navegador.canvas.width, 0);
        assert.equal(navegador.canvas.height, 0);
    } finally {
        navegador.restaurar();
    }
});

test('rejeita arquivo que não é imagem antes de chamar o codec', async () => {
    let codecChamado = false;
    await assert.rejects(
        comprimirFiguraWebp(new Blob(['texto'], { type: 'text/plain' }), async () => {
            codecChamado = true;
            return new Uint8Array([1]);
        }),
        { name: 'TypeError', message: 'Escolha um arquivo de imagem válido.' },
    );
    assert.equal(codecChamado, false);
});
