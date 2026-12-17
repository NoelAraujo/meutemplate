import test from 'node:test';
import assert from 'node:assert/strict';

const {
  iniciosDeLinha, linhaDoOffset, janelaDeLinhas, janelaCobre, janelaPorPrefixo, htmlDasLinhas,
  indiceDeMarcadores, idNaPosicao, deslocarInicios, prefixoDeAlturas, somarPrefixo,
  fileirasDaLinha, lugarNaLinha, ALTURA_LINHA_PAINEL, FOLGA_LINHAS_PAINEL,
} = await import('./latex-janela.mts');
const { htmlDoLatex } = await import('./latex-realce.mts');

function idBruto(texto, cursor) {
  const ate = texto.slice(0, cursor);
  const marcas = [...ate.matchAll(/% meutemplate:bloco id=(\S+)/gu)];
  const fim = [...ate.matchAll(/% meutemplate:fim id=(\S+)/gu)];
  const ultima = marcas.at(-1);
  if (!ultima) return null;
  const fechou = fim.at(-1);
  if (fechou && (fechou.index ?? 0) > (ultima.index ?? 0)) return null;
  return ultima[1];
}

test('o índice de linhas acha o offset no meio e no fim', () => {
  const texto = 'aaa\nbb\n\nc';
  const inicios = iniciosDeLinha(texto);
  assert.deepEqual([...inicios], [0, 4, 7, 8, 9]);
  assert.equal(linhaDoOffset(inicios, 0), 0);
  assert.equal(linhaDoOffset(inicios, 3), 0);
  assert.equal(linhaDoOffset(inicios, 4), 1);
  assert.equal(linhaDoOffset(inicios, 7), 2);
  assert.equal(linhaDoOffset(inicios, texto.length), 3);
  assert.equal(linhaDoOffset(iniciosDeLinha(''), 0), 0);
});

test('a janela cobre a tela e a folga, sem passar do arquivo', () => {
  const total = 3000;
  const altura = ALTURA_LINHA_PAINEL * 40;
  const noMeio = janelaDeLinhas(500 * ALTURA_LINHA_PAINEL, altura, total, FOLGA_LINHAS_PAINEL);
  assert.equal(noMeio.inicio, 500 - FOLGA_LINHAS_PAINEL);
  assert.equal(noMeio.fim, 540 + FOLGA_LINHAS_PAINEL);
  assert.equal(janelaCobre(noMeio, janelaDeLinhas(500 * ALTURA_LINHA_PAINEL, altura, total, 0)), true);
  assert.equal(janelaCobre(noMeio, janelaDeLinhas(200 * ALTURA_LINHA_PAINEL, altura, total, 0)), false);
  const topo = janelaDeLinhas(0, altura, total, FOLGA_LINHAS_PAINEL);
  assert.equal(topo.inicio, 0);
  const fundo = janelaDeLinhas(total * ALTURA_LINHA_PAINEL, altura, total, FOLGA_LINHAS_PAINEL);
  assert.equal(fundo.fim, total);
});

test('deslocar o índice preserva as linhas numa edição sem quebra', () => {
  const inicios = iniciosDeLinha('abcd\n');
  deslocarInicios(inicios, 1, 1, 6);
  assert.deepEqual([...inicios], [0, 6, 6]);
  deslocarInicios(inicios, 1, -1, 5);
  assert.deepEqual([...inicios], [0, 5, 5]);
  assert.equal(linhaDoOffset(inicios, 4), 0);
  assert.equal(linhaDoOffset(inicios, 5), 1);
});

test('pintar por linha é igual a pintar o arquivo inteiro', () => {
  const texto = '% nota\n\\textbf{olá} $x<1$\n\nlinha { [com] } $\\alpha$\n% fim';
  const inicios = iniciosDeLinha(texto);
  const total = inicios.length - 1;
  assert.equal(htmlDasLinhas(texto, inicios, 0, total), htmlDoLatex(texto));
  assert.equal(htmlDasLinhas(texto, inicios, 1, 4), htmlDoLatex(texto.split('\n').slice(1, 4).join('\n')));
});

test('o índice de marcadores responde como a busca no prefixo', () => {
  const texto = [
    'preambulo',
    '% meutemplate:bloco id=a1',
    'texto do a',
    '% meutemplate:fim id=a1',
    'solto',
    '% meutemplate:bloco id=b2',
    'texto do b',
  ].join('\n');
  const passos = indiceDeMarcadores(texto);
  const cortes = [...texto.matchAll(/% meutemplate:(?:bloco|fim) id=\S+/gu)].map((marca) => ({
    de: marca.index ?? 0,
    ate: (marca.index ?? 0) + marca[0].length,
  }));
  const cortaMarcador = (cursor) => cortes.some((marca) => cursor > marca.de && cursor < marca.ate);
  for (let cursor = 0; cursor <= texto.length; cursor += 1) {
    if (cortaMarcador(cursor)) continue;
    assert.equal(idNaPosicao(passos, cursor), idBruto(texto, cursor), `cursor ${cursor}`);
  }
  const dentro = texto.indexOf('texto do a') + 2;
  assert.equal(idNaPosicao(passos, dentro), 'a1');
  const noFim = texto.indexOf('% meutemplate:fim id=a1');
  // No meio do fechamento o prefixo ainda não tem o marcador inteiro.
  assert.equal(idNaPosicao(passos, noFim + 4), 'a1');
  assert.equal(idNaPosicao(passos, noFim + '% meutemplate:fim id=a1'.length), null);
  assert.equal(idNaPosicao(passos, texto.length), 'b2');
});

test('a quebra monospace usa o espaço e parte a palavra que não cabe', () => {
  assert.equal(fileirasDaLinha('', 10), 1);
  assert.equal(fileirasDaLinha('abc', 10), 1);
  assert.equal(fileirasDaLinha('a'.repeat(10), 10), 1);
  assert.equal(fileirasDaLinha('a'.repeat(11), 10), 2);
  assert.equal(fileirasDaLinha('a'.repeat(20), 10), 2);
  assert.equal(fileirasDaLinha('hello world', 11), 1);
  assert.equal(fileirasDaLinha('hello world', 10), 2);
  assert.equal(fileirasDaLinha('abcd efgh ijkl', 6), 3);
  assert.equal(lugarNaLinha('hello world', 11, 10).fileira, 1);
  assert.equal(lugarNaLinha('hello world', 6, 10).coluna, 6);
  assert.equal(fileirasDaLinha('\t', 10), 1);
  assert.equal(lugarNaLinha('\tx', 2, 10).coluna, 3);
});

test('a janela por altura coincide com a de linha fixa', () => {
  const total = 3000;
  const alturas = new Uint16Array(total);
  alturas.fill(ALTURA_LINHA_PAINEL);
  const prefixo = prefixoDeAlturas(alturas);
  const altura = ALTURA_LINHA_PAINEL * 40;
  const scroll = 500 * ALTURA_LINHA_PAINEL;
  assert.deepEqual(
    janelaPorPrefixo(prefixo, scroll, altura, FOLGA_LINHAS_PAINEL),
    janelaDeLinhas(scroll, altura, total, FOLGA_LINHAS_PAINEL),
  );
  somarPrefixo(prefixo, 11, 19);
  assert.equal(prefixo[10], 10 * ALTURA_LINHA_PAINEL);
  assert.equal(prefixo[11], 11 * ALTURA_LINHA_PAINEL + 19);
});
