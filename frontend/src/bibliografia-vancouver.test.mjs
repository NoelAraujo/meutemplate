// Estilo Vancouver — UNIFESP (Normas 6.ª ed., 2026, seções 5.1 e 5.3).
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  autorVancouver, autoresVancouver, entradaVancouver, textoDaCitacaoNumerica,
} from './bibliografia-vancouver.mts';

test('autor: sobrenome + iniciais sem ponto e sem espaço', () => {
  assert.equal(autorVancouver('Faylona, Juan M'), 'Faylona JM');
  assert.equal(autorVancouver('van Steensel, S'), 'van Steensel S');
  assert.equal(autorVancouver('Hu, Ming'), 'Hu M');
});

test('autor: partículas ficam minúsculas entre as iniciais (norma 5.1.1.2.5)', () => {
  assert.equal(autorVancouver('Freitas, Maria do Carmo'), 'Freitas M do C');
  assert.equal(autorVancouver('Gomes, Almerio de Castro'), 'Gomes A de C');
  assert.equal(autorVancouver('Santo, Maria Dalila Espirito'), 'Santo MDE');
});

test('autor: entrada sem vírgula (institucional) sai como está', () => {
  assert.equal(autorVancouver('IBGE'), 'IBGE');
  assert.equal(autorVancouver('Ministério da Saúde'), 'Ministério da Saúde');
});

test('mais de seis autores: seis e "et al." (norma 5.1.1.1.2, como o .docx)', () => {
  const sete = 'A, A; B, B; C, C; D, D; E, E; F, F; G, G';
  assert.equal(autoresVancouver(sete), 'A A, B B, C C, D D, E E, F F, et al.');
  assert.equal(autoresVancouver('A, A; B, B'), 'A A, B B.');
});

test('chamada numérica com vírgula e intervalo (ICMJE)', () => {
  const numeros = new Map([['a', 1], ['b', 2], ['c', 3], ['d', 7], ['e', 4]]);
  assert.equal(textoDaCitacaoNumerica(['a'], numeros), '(1)');
  assert.equal(textoDaCitacaoNumerica(['a', 'd'], numeros), '(1,7)');
  assert.equal(textoDaCitacaoNumerica(['a', 'b', 'c'], numeros), '(1-3)');
  assert.equal(textoDaCitacaoNumerica(['a', 'b', 'c', 'd'], numeros), '(1-3,7)');
  // Fora de ordem e com repetição: ordena e tira a duplicata. 1 e 3 NÃO são
  // consecutivos, então viram "(1,3)" e não "(1-3)" — o intervalo é só para
  // números seguidos.
  assert.equal(textoDaCitacaoNumerica(['c', 'a', 'a'], numeros), '(1,3)');
  assert.equal(textoDaCitacaoNumerica(['a', 'b', 'c', 'e'], numeros), '(1-4)');
  assert.equal(textoDaCitacaoNumerica(['nao-existe'], numeros), '(?)');
});

test('artigo: Autores. Título. Periódico. Ano;Vol(Núm):Páginas.', () => {
  const ref = {
    bibtex: '@article{faylona2017,\n  author = {Faylona, Juan M},\n  title = {Evolution of ventral hernia repair},\n'
      + '  journal = {Asian J Endosc Surg},\n  year = {2017},\n  volume = {10},\n  number = {3},\n'
      + '  pages = {252--258},\n  doi = {10.1111/ases.12392}\n}',
  };
  assert.equal(entradaVancouver(ref),
    'Faylona JM. Evolution of ventral hernia repair. Asian J Endosc Surg. 2017;10(3):252-8. doi: 10.1111/ases.12392.');
});

test('tese: título, tipo entre colchetes, local: instituição; ano', () => {
  const ref = {
    bibtex: '@phdthesis{silva2020,\n  author = {Silva, Ana Paula},\n  title = {Um estudo},\n'
      + '  school = {Universidade Federal de São Paulo},\n  address = {São Paulo},\n  year = {2020}\n}',
  };
  assert.equal(entradaVancouver(ref), 'Silva AP. Um estudo. [tese]. São Paulo: Universidade Federal de São Paulo; 2020.');
});

test('livro: Local: Editora; Ano', () => {
  const ref = {
    bibtex: '@book{livro,\n  author = {Souza, João},\n  title = {Manual},\n  publisher = {Editora X},\n'
      + '  address = {Rio de Janeiro},\n  year = {2019}\n}',
  };
  assert.equal(entradaVancouver(ref), 'Souza J. Manual. Rio de Janeiro: Editora X; 2019.');
});

test('referência sem BibTeX: campos na ordem Vancouver, sem inventar tipo', () => {
  const ref = { autor: 'Silva, Ana', titulo: 'Um estudo', detalhes: 'São Paulo, 2020', ano: '2020' };
  assert.equal(entradaVancouver(ref), 'Silva A. Um estudo. São Paulo, 2020.');
});
