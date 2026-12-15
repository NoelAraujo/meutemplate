// Recursos de montagem da folha: formato, versão A/B, cabeçalho, pontos, papéis
// e questões prontas — desenhados pelo paginador de verdade (DOM falso).
import test from 'node:test';
import assert from 'node:assert/strict';
import { instalarDomFalso } from './test-dom.mts';

instalarDomFalso({
  '--papel-w': '176mm', '--papel-h': '240mm', '--mancha-w': '136mm', '--mancha-h': '196mm',
  '--col-nota': '38.76mm', '--col-texto': '90.44mm', '--entrelinha': '12.24pt', '--nota-ent': '8.74pt', '--abaixo-capitulo': '11.5pt',
});

const { blocks } = await import('./blocks/registry.ts');
const { paginar } = await import('./paginar.ts');
const { gerarTeX } = await import('./exportar.ts');

const folha = (dados = {}) => ({
  id: 'f1', tipo: 'folha',
  dados: { titulo: 'Prova', subtitulo: '', modelo: 'caixas', papel: 'branco', densidade: 'normal', cabecalho: true, ...dados },
});
const titulo = (id, texto, pontos) => ({ id, tipo: 'exercicio-titulo', dados: { titulo: texto, ...(pontos ? { pontos } : {}) } });
const quest = (id, dados) => ({ id, tipo: 'questao', dados: { forma: 'multipla', enunciado: `Enunciado ${id}`, itens: 'um\ndois\ntrês\nquatro', resposta: 'B', ...dados } });
const htmlDaFolha = (blocos) => {
  const { paginas } = paginar({ blocks: blocos, estilo: null }, blocks);
  return paginas.find((p) => p.prancha?.origemId === 'f1')?.prancha.html || '';
};

test('formato "duas por página" repete a folha com corte e sem ids na cópia', () => {
  const html = htmlDaFolha([folha({ formato: 'duas' }), titulo('t1', 'Um')]);
  assert.match(html, /class="folha-atividade-par"/);
  assert.match(html, /class="folha-atividade-corte"/);
  assert.equal((html.match(/<section class="folha-atividade[ "]/g) || []).length, 2);
  const copia = html.slice(html.indexOf('folha-atividade-copia'));
  assert.doesNotMatch(copia, /data-id=|contenteditable|data-campo|data-adicionar-area/);
  assert.match(copia, /aria-hidden="true"/);
  assert.doesNotMatch(htmlDaFolha([folha({ formato: 'pagina' }), titulo('t1', 'Um')]), /folha-atividade-par/);
  assert.match(htmlDaFolha([folha({ formato: 'a5' })]), /data-formato="a5"/);
});

test('cabeçalho: campos escolhidos, escola, versão e nota com o total de pontos', () => {
  const html = htmlDaFolha([
    folha({ camposCabecalho: 'Aluno, RA', escola: 'Escola Modelo', versao: 'B', nota: true }),
    titulo('t1', 'Um', '2'), quest('q1', { pontos: '1,5' }),
  ]);
  assert.match(html, /<b>Aluno:<\/b>/);
  assert.match(html, /<b>RA:<\/b>/);
  assert.doesNotMatch(html, /<b>Turma:<\/b>/);
  assert.match(html, /Escola Modelo/);
  assert.match(html, /Versão B/);
  assert.match(html, /<b>Nota:<\/b>/);
  assert.match(html, /\/ 3,5/);
  assert.match(html, /Total: 3,5 pontos/);
  assert.match(html, /<span class="pts">2 pts<\/span>/);
  assert.match(html, /<span class="questao-pontos">1,5 pts<\/span>/);
  assert.match(htmlDaFolha([folha({}), titulo('t1', 'Um')]), /<b>Nome:<\/b>.*<b>Turma:<\/b>.*<b>Data:<\/b>/s);
  assert.doesNotMatch(htmlDaFolha([folha({ cabecalho: false, escola: '' }), titulo('t1', 'Um')]), /folha-atividade-identificacao/);
});

test('questão desenhada: alternativas, letras e gabarito só para o professor', () => {
  const html = htmlDaFolha([folha(), quest('q1', {})]);
  for (const letra of ['A)', 'B)', 'C)', 'D)']) assert.ok(html.includes(letra), letra);
  assert.match(html, /data-forma="multipla"/);
  const professor = htmlDaFolha([folha(), quest('q1', {})]);
  assert.match(professor, /Resposta: B/);
  for (const forma of ['vf', 'ligar', 'banco', 'ordenar']) {
    const h = htmlDaFolha([folha(), quest('q2', { forma, itens: forma === 'ligar' ? 'a = 1\nb = 2' : 'x\ny\nz', resposta: 'V F V' })]);
    assert.match(h, new RegExp(`data-forma="${forma}"`));
  }
});

test('versão B embaralha questões e alternativas e renumera os títulos', () => {
  const conteudo = [
    titulo('t1', 'Primeira'), quest('q1', {}),
    titulo('t2', 'Segunda'), quest('q2', {}),
    titulo('t3', 'Terceira'), quest('q3', {}),
    titulo('t4', 'Quarta'), quest('q4', {}),
  ];
  const ordem = (html) => [...html.matchAll(/<span class="tit"[^>]*>([^<]*)<\/span>/g)].map((m) => m[1]);
  const numeros = (html) => [...html.matchAll(/<span class="num">([^<]*) \/<\/span>/g)].map((m) => m[1]);
  const a = htmlDaFolha([folha({ versao: 'A' }), ...conteudo]);
  assert.deepEqual(ordem(a), ['Primeira', 'Segunda', 'Terceira', 'Quarta']);
  const b = htmlDaFolha([folha({ versao: 'B' }), ...conteudo]);
  assert.deepEqual([...ordem(b)].sort(), ['Primeira', 'Quarta', 'Segunda', 'Terceira']);
  assert.notDeepEqual(ordem(b), ordem(a));
  assert.deepEqual(numeros(b), ['01', '02', '03', '04']);
  assert.equal(htmlDaFolha([folha({ versao: 'B' }), ...conteudo]), b);
});

test('cada folha recomeça a numeração dos exercícios em 01', () => {
  const { paginas } = paginar({ blocks: [
    folha(), titulo('t1', 'A'), titulo('t2', 'B'),
    { ...folha(), id: 'f2' }, titulo('t3', 'C'),
  ], estilo: null }, blocks);
  const numeros = paginas.flatMap((p) => [...(p.prancha?.html || '').matchAll(/<span class="num">([^<]*) \/<\/span>/g)].map((m) => m[1]));
  assert.deepEqual(numeros, ['01', '02', '01']);
});

test('o .tex leva a questão, os pontos e não quebra com os campos novos', () => {
  const tex = gerarTeX({ blocks: [
    folha({ formato: 'duas', versao: 'B', escola: 'E' }), titulo('t1', 'Um', '2'), quest('q1', { pontos: '1' }),
    quest('q2', { forma: 'ligar', itens: 'a = 1\nb = 2' }), quest('q3', { forma: 'banco', itens: 'x\ny' }),
  ], estilo: null, literal: false, nocite: false }, new Map());
  assert.match(tex, /textit\{\(2 pts\)\}/);
  assert.match(tex, /\(1 pt\)/);
  assert.match(tex, /Banco de palavras/);
  assert.match(tex, /\\begin\{tabular\}\{@\{\}p\{\.40/);
});

test('o .tex da versão B segue a ordem embaralhada e renumera os títulos', () => {
  const conteudo = [titulo('t1', 'Primeira'), quest('q1', {}), titulo('t2', 'Segunda'), quest('q2', {}), titulo('t3', 'Terceira'), quest('q3', {}), titulo('t4', 'Quarta'), quest('q4', {})];
  const tex = (versao) => gerarTeX({ blocks: [folha({ versao }), ...conteudo], estilo: { id: 'artbook', versao: 1 }, literal: false, nocite: false }, new Map(conteudo.filter((c) => c.tipo === 'exercicio-titulo').map((c, n) => [c.id, String(n + 1).padStart(2, '0')])));
  const ordem = (t) => [...t.matchAll(/\\textbf\{(\d+) \/ ([^}]*)\}/g)].map((m) => `${m[1]}:${m[2]}`);
  assert.deepEqual(ordem(tex('A')), ['01:Primeira', '02:Segunda', '03:Terceira', '04:Quarta']);
  const b = ordem(tex('B'));
  assert.deepEqual(b.map((x) => x.split(':')[0]), ['01', '02', '03', '04']);
  assert.notDeepEqual(b.map((x) => x.split(':')[1]), ['Primeira', 'Segunda', 'Terceira', 'Quarta']);
});
