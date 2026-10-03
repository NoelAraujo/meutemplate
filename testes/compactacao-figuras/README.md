# Benchmark de compactação de figuras

Ensaio local para comparar o WebP do navegador e do libwebp em WebAssembly com
gzip e OxiPNG lossless. Os codecs compilados e suas licenças ficam em `codec/`;
não é necessário npm nem rede para repetir o benchmark.

## Rodar

Requisitos: Python com Playwright e Chromium disponível.

```sh
python3 testes/compactacao-figuras/bench.py
```

Por padrão, o script usa `_alta.png`, `_prancha_fig.png` e, se estiverem
presentes, três imagens de `projetos/` e `output/`. Também aceita arquivos
explícitos:

```sh
python3 testes/compactacao-figuras/bench.py caminho/figura.png
```

O relatório detalhado é impresso no terminal e salvo em
`ultimo-resultado.json`. Uma rodada mede tamanho e tempo; tempos variam com a
máquina. `canvas.toBlob()` usa o codificador WebP do navegador. A segunda opção
é `@jsquash/webp` 1.5.0 com libwebp WASM, variando qualidade e método. A
ferramenta CLI `cwebp` não estava instalada durante a medição original; não se
deve tratar estes números como uma execução do binário `cwebp`, embora ambos
usem libwebp. O OxiPNG WASM está em nível 3. Gzip é lossless e precisa ser
desfeito no receptor; ele não converte o tipo da figura.

## Resultado registrado

Medição de 2026-10-03, Chromium 154.0.8037.57, em cinco PNGs do workspace. WebP
libwebp WASM, qualidade 80, método 4:

| Original | WebP | Redução | Encode |
|---:|---:|---:|---:|
| 8.784 B | 2.262 B | 74,3% | 38,7 ms |
| 34.273 B | 7.120 B | 79,2% | 27,0 ms |
| 122.017 B | 6.688 B | 94,5% | 8,8 ms |
| 1.689.140 B | 21.708 B | 98,7% | 90,3 ms |
| 1.347.702 B | 15.162 B | 98,9% | 95,2 ms |

O método mais rápido medido (qualidade 90, método 0) levou 29–36 ms nas duas
capas grandes e produziu WebP de 39–44 KB. O método 6, qualidade 80, economizou
só mais 4–5% no tamanho em relação ao método 4, com encode de 119–123 ms. A
qualidade visual não foi pontuada por métrica nem em avaliação humana; q80 é
somente um ponto de comparação.

OxiPNG levou aproximadamente 0,34–5,56 s. Gzip variou de excelente em uma
imagem sintética de cores planas a ligeiramente maior que o PNG em imagens já
comprimidas. Veja os números completos em `ultimo-resultado.json`.

## Proveniência

- `@jsquash/webp` 1.5.0: libwebp compilado para WebAssembly; licença em
  `codec/LICENSE-webp.txt`.
- `@jsquash/oxipng` 2.3.0: OxiPNG compilado para WebAssembly; licença em
  `codec/LICENSE-oxipng.txt`.
- Projeto: [jSquash](https://github.com/jamsinclair/jSquash).
- Opções `-q` e `-m` do `cwebp`: [documentação oficial](https://developers.google.com/speed/webp/docs/cwebp).
