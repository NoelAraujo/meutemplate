import assert from 'node:assert/strict';
import test from 'node:test';
import { codigoNaLinha, deslocarMapa, mapearLinhas } from './linhas-impressas.mts';

for (const titulo of ['A Primeira Parte', 'Parte', 'A Primeira Parte!']) {
  test(`editar o título “${titulo}” preserva a numeração gerada pelo LaTeX`, () => {
    const arquivo = 'main.tex';
    const fonte = [arquivo, 1, 1];
    const linhas = [
      { id: 'numero', texto: 'Parte I', par: 1, fonte },
      { id: 'titulo', texto: titulo, par: 2, fonte },
    ];
    const impressas = new Map(linhas.map(({ id, texto }) => [id, texto]));
    let antes = '\\part{' + titulo + '}';
    let mapa = mapearLinhas(linhas, new Map([[arquivo, antes]]), arquivo);
    for (const palavra of ['Part', 'Parte', 'Etapa']) {
      const texto = titulo.replace('Parte', palavra);
      const depois = '\\part{' + texto + '}';
      const linha = codigoNaLinha(antes, depois, arquivo, mapa, impressas);
      assert.deepEqual(linha, { id: 'titulo', texto });
      impressas.set(linha.id, linha.texto);
      mapa = deslocarMapa(mapa, arquivo, antes, depois);
      antes = depois;
    }
  });
}

for (const comando of ['part', 'chapter*', 'section[Curto]', 'subsection', 'caption']) {
  test(comando + ': o argumento tem um único destino mesmo ao apagar e redigitar', () => {
    const arquivo = 'main.tex';
    const fonte = [arquivo, 1, 1];
    const linhas = [
      { id: 'numero', texto: 'Part I', par: 106, fonte },
      { id: 'titulo', texto: 'The First Part', par: 107, fonte },
    ];
    const impressas = new Map(linhas.map(({ id, texto }) => [id, texto]));
    const codigo = (texto) => '\\' + comando + '{' + texto + '}';
    let antes = codigo('The First Part');
    let mapa = mapearLinhas(linhas, new Map([[arquivo, antes]]), arquivo);
    assert.equal(mapa.has('numero'), false);
    for (const texto of ['The First ', 'The ', '', 'Colocando ', 'Colocando um texto aqui']) {
      const depois = codigo(texto);
      const linha = codigoNaLinha(antes, depois, arquivo, mapa, impressas);
      assert.equal(linha?.id, 'titulo');
      assert.equal(linha.texto, texto);
      impressas.set(linha.id, linha.texto);
      mapa = deslocarMapa(mapa, arquivo, antes, depois);
      antes = depois;
    }
  });
}

test('um comando inserido no título não vira texto literal na edição seguinte', () => {
  const arquivo = 'main.tex';
  const antes = '\\chapter{Uma frase}';
  const depois = '\\chapter{Uma \\emph{frase}}';
  const linhas = [{ id: 'titulo', texto: 'Uma frase', fonte: [arquivo, 1, 1] }];
  const mapa = mapearLinhas(linhas, new Map([[arquivo, antes]]), arquivo);
  const impressas = new Map([['titulo', 'Uma frase']]);
  const atualizado = deslocarMapa(mapa, arquivo, antes, depois);
  assert.equal(codigoNaLinha(depois, depois.replace('Uma', 'Outra'), arquivo, atualizado, impressas), null);
});
