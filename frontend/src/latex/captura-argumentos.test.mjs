import assert from 'node:assert/strict';
import test from 'node:test';
import { codigoNaLinha, linhaNoCodigo, mapearLinhas } from './linhas-impressas.mts';
import { trechoImpresso } from './captura-argumentos.mts';

const arquivo = 'cap/um.tex';
const linha = (id, texto, par, ...glifos) => ({ id, texto, par, glifos, fonte: ['./' + arquivo, 1, 1] });
function vincular(fonte, linhas) {
  const textos = new Map([[arquivo, fonte]]);
  const mapa = mapearLinhas(linhas, textos, arquivo);
  const impressas = new Map(linhas.map(({ id, texto }) => [id, texto]));
  return {
    mapa,
    mudar: (novo) => codigoNaLinha(fonte, novo, arquivo, mapa, impressas),
    editar: (id, novo) => linhaNoCodigo(textos, impressas.get(id), novo, trechoImpresso(id, mapa, impressas, textos)),
  };
}

test('duas linhas idênticas em ordem visual inversa têm origens distintas na folha', () => {
  const fonte = '\\part{Parte Parte}';
  const { mapa, mudar, editar } = vincular(fonte, [
    linha('numero', 'Parte I', 1, 1, 6, 6),
    linha('fim', 'Parte', 2, 6, 10, 10),
    linha('inicio', 'Parte', 2, 1, 5, 10),
  ]);
  assert.equal(mapa.has('numero'), false);
  assert.deepEqual(mudar('\\part{Novo}'), { id: 'inicio', texto: 'Novo', limpar: ['fim'] });
  assert.equal(editar('fim', 'Final').de, fonte.lastIndexOf('Parte'));
  assert.equal(editar('inicio', 'Primeira').de, fonte.indexOf('Parte'));
});

test('estilos aninhados preservam a ocorrência e os delimitadores', () => {
  const fonte = '\\chapter*{Parte \\textbf{\\emph{Parte}} Parte}';
  const { mudar, editar } = vincular(fonte, [
    linha('a', 'Parte', 3, 1, 5, 15), linha('b', 'Parte', 3, 6, 10, 15), linha('c', 'Parte', 3, 11, 15, 15),
  ]);
  assert.deepEqual(mudar(fonte.replace('{Parte}}', '{Meio}}')), { id: 'b', texto: 'Meio' });
  assert.equal(editar('b', 'Meio').de, fonte.indexOf('Parte}}'));
  assert.equal(editar('c', 'Fim').de, fonte.lastIndexOf('Parte'));
});

test('parágrafos indistinguíveis não autorizam alterar o primeiro', () => {
  const { mudar } = vincular('\\part{Part I}', [
    linha('numero', 'Part I', 1, 1, 5, 5), linha('titulo', 'Part I', 2, 1, 5, 5),
  ]);
  assert.equal(mudar('\\part{Novo}'), null);
});

test('um glifo de ligadura pode representar várias letras', () => {
  const { mudar } = vincular('\\section{Office hours}', [
    linha('a', 'Oﬃce', 4, 1, 4, 9), linha('b', 'hours', 4, 5, 9, 9),
  ]);
  assert.deepEqual(mudar('\\section{Horários}'), { id: 'a', texto: 'Horários', limpar: ['b'] });
});
