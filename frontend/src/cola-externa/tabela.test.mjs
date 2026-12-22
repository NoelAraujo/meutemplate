import test from 'node:test';
import assert from 'node:assert/strict';
import { parsearColagemTabela, dadosDeTabelaColada, detectarDelimitador, formatoDoNumero } from './tabela.mts';

test('TSV do Excel com vírgula decimal e cabeçalho', () => {
  const c = parsearColagemTabela('Região\tPIB\tVar\nSul\t1.234,56\t2,5%\nNorte\t987,10\t-1,0%\n');
  assert.equal(c.formato, 'tsv');
  assert.equal(c.cabecalho, true);
  assert.deepEqual(c.linhas[1], ['Sul', '1.234,56', '2,5%']);
  assert.deepEqual(c.numeros, [null, 'pt', 'pt']);
});

test('CSV com ; e aspas (delimitador e quebra dentro da célula)', () => {
  const c = parsearColagemTabela('Nome;Obs\n"Silva; J.";"disse ""oi""\nlinha 2"\nLima;ok');
  assert.equal(c.delimitador, ';');
  assert.deepEqual(c.linhas, [['Nome', 'Obs'], ['Silva; J.', 'disse "oi" linha 2'], ['Lima', 'ok']]);
});

test('CSV en com vírgula: números 1,234.50 viram pt-BR', () => {
  const c = parsearColagemTabela('item,valor\na,"1,234.50"\nb,"20.25"');
  assert.equal(detectarDelimitador('item,valor\na,"1,234.50"'), ',');
  assert.deepEqual(c.numeros, [null, 'en']);
  assert.deepEqual(c.linhas.slice(1), [['a', '1.234,50'], ['b', '20,25']]);
  const m = parsearColagemTabela('item,valor\na,"1,234.50"', { numeros: 'manter' });
  assert.equal(m.linhas[1][1], '1,234.50');
});

test('ambíguo 1,234 numa planilha pt é decimal (mantido)', () => {
  assert.equal(formatoDoNumero('1,234'), 'ambiguo');
  assert.equal(parsearColagemTabela('a\tb\nx\t1,234').linhas[1][1], '1,234');
});

test('linhas irregulares são completadas; bordas vazias removidas', () => {
  const c = parsearColagemTabela('\nA\tB\tC\n1\t2\n3\t4\t5\t\n\n');
  assert.deepEqual(c.linhas, [['A', 'B', 'C'], ['1', '2', ''], ['3', '4', '5']]);
  assert.ok(c.avisos.length);
  assert.deepEqual(c.vazias, [{ linha: 1, coluna: 2 }]);
});

test('sem cabeçalho quando a primeira linha é numérica', () => {
  assert.equal(parsearColagemTabela('1\t2\n3\t4').cabecalho, false);
});

test('HTML do Excel/Sheets: entidades, br, colspan/rowspan', () => {
  const html = '<table><tr><th colspan=2>Total &amp; resto</th><th>Q</th></tr>'
    + '<tr><td rowspan="2">A<br>B</td><td>1,5</td><td>x&nbsp;y</td></tr><tr><td>2,5</td><td></td></tr></table>';
  const c = parsearColagemTabela({ html, texto: 'ignorado' });
  assert.equal(c.formato, 'html');
  assert.deepEqual(c.linhas, [['Total & resto', '', 'Q'], ['A B', '1,5', 'x y'], ['', '2,5', '']]);
  assert.equal(c.mescladas.length, 2);
  assert.deepEqual(c.vazias, [{ linha: 2, coluna: 2 }]);
});

test('dados do bloco Tabela e Tabela IBGE (sinal + nota)', () => {
  const c = parsearColagemTabela('A\tB\n1\t\n2\t3');
  const d = dadosDeTabelaColada(c, { legenda: 'Teste', etiqueta: 'tab:t' });
  assert.deepEqual(d.tabela.linhas, [['A', 'B'], ['1', ''], ['2', '3']]);
  assert.equal(d.cabecalho, true);
  assert.equal(d.etiqueta, 'tab:t');
  const i = dadosDeTabelaColada(c, { ibge: true });
  assert.equal(i.tabela.linhas[1][1], '..');
  assert.match(i.nota, /\.\. dado não disponível/);
  assert.equal(c.linhas[1][1], '');
});

test('vazio', () => {
  assert.deepEqual(parsearColagemTabela('  \n ').linhas, [['']]);
});
