import test from 'node:test';
import assert from 'node:assert/strict';
import {
  filtrarSiglas, htmlSubtelaSiglas, htmlRevisarSigla, htmlSubtelaSimbolos, htmlTrechoSigla, filtrarSimbolos,
} from './inspetor-siglas.mts';

const loc = (capitulo, trecho) => ({ blocoId: 'p1', campo: 'texto', inicio: 10, fim: 14, capitulo, trecho });
const S = (sigla, status, significado = null, extra = {}) => ({
  sigla, significado, fonte: significado ? 'usuario' : null, status, ocorrencias: 4, primeira: loc(2, 'o algoritmo constrói um HDAG em que'),
  definicaoEm: null, naLista: status !== 'sem-significado' && status !== 'ignorada', ...extra,
});
const lista = [
  S('GL', 'sem-significado'), S('GRASP', 'nao-definida', 'Greedy Randomized'),
  S('HDAG', 'definida-depois', 'Hierarchical DAG', { definicaoEm: loc(3, 'um Hierarchical DAG (HDAG)') }),
  S('NP', 'nao-definida', 'Não determinístico', { fonte: 'dicionario' }),
  S('UML', 'manual', 'Unified Modeling Language'), S('ONU', 'definida', 'Organização das Nações Unidas'), S('XX', 'ignorada'),
];
const aRevisar = lista.filter((s) => ['sem-significado', 'nao-definida', 'definida-depois'].includes(s.status));

test('tela 1: contagens, chips e ações por status', () => {
  const h = htmlSubtelaSiglas({ lista, aRevisar, filtro: 'revisar', busca: '' });
  assert.match(h, /5 entram na lista impressa/);
  assert.match(h, /data-sig-filtro="todas"[^>]*>Todas · 7/);
  assert.match(h, /data-sig-filtro="revisar" aria-pressed="true">A revisar · 4/);
  assert.match(h, /Manuais · 1/); assert.match(h, /Ignoradas · 1/);
  assert.match(h, /data-sig-acao="definir-primeira" data-sigla="GRASP"/);
  assert.match(h, /data-sig-acao="trazer" data-sigla="HDAG"/);
  assert.match(h, /definida só no <b>cap\. 3<\/b>/);
  assert.match(h, /data-sig-acao="ignorar" data-sigla="GL"/);
  assert.match(h, /do dicionário · não definida/);
  assert.match(h, /class="sub-vazio" placeholder="Qual o significado\?"/);
  assert.match(h, /Revisar as 4, uma a uma/);
  assert.match(h, /data-voltar-subtela/); assert.match(h, /‹ Páginas pré-textuais/);
  assert.doesNotMatch(h, /data-sigla="UML"/);
  assert.doesNotMatch(h, /data-sigla="ONU"/);
});

test('filtros e busca', () => {
  const nomes = (f, b = '') => filtrarSiglas(lista, aRevisar, f, b).map((s) => s.sigla);
  assert.deepEqual(nomes('todas'), lista.map((s) => s.sigla));
  assert.deepEqual(nomes('manuais'), ['UML']);
  assert.deepEqual(nomes('ignoradas'), ['XX']);
  assert.deepEqual(nomes('todas', 'hierarch'), ['HDAG']);
  assert.deepEqual(nomes('todas', 'nao determ'), ['NP']);
  const h = htmlSubtelaSiglas({ lista, aRevisar, filtro: 'ignoradas', busca: '', manualAberto: true });
  assert.match(h, /data-sig-acao="restaurar"/); assert.match(h, /data-sig-manual-add/);
});

test('tela 2: progresso, prévia e checkbox da definição repetida', () => {
  const h = htmlRevisarSigla({ item: lista[2], k: 3, total: 5, feitas: 2 });
  assert.match(h, /3 de 5/);
  assert.match(h, /<i class="d"><\/i><i class="d"><\/i><i class="c"><\/i><i class=""><\/i><i class=""><\/i>/);
  assert.match(h, /definida só depois/);
  assert.match(h, /<mark>HDAG<\/mark>/);
  assert.match(h, /<ins>Hierarchical DAG \(<\/ins>HDAG<ins>\)<\/ins>/);
  assert.match(h, /data-rev-tirar checked/); assert.match(h, /cap\. 3/);
  for (const a of ['definir', 'pular', 'ignorar']) assert.match(h, new RegExp(`data-rev-acao="${a}"`));
  assert.match(h, /‹ Lista de siglas/);
  assert.doesNotMatch(htmlRevisarSigla({ item: lista[1], k: 1, total: 5, feitas: 0 }), /data-rev-tirar/);
  assert.equal(htmlTrechoSigla('a <b> HDAG', 'HDAG'), 'a &lt;b&gt; <mark>HDAG</mark>');
});

const conflito = {
  simbolo: 'Z', variantes: ['Z_S'], descricoesDiferentes: false,
  usos: [
    { capitulo: 2, capituloTitulo: 'Modelo', descricao: 'impedância', blocoIds: ['e1'], equacoes: 1, mencoes: 0, exemploLatex: 'Z = V / I' },
    { capitulo: 4, capituloTitulo: 'Resultados', descricao: null, blocoIds: ['e9'], equacoes: 6, mencoes: 2, exemploLatex: 'Z = \\sum z_k' },
  ],
};
const outro = { ...conflito, simbolo: 'L', variantes: [] };
const linhas = [
  { simbolo: 'Z', descricao: '', fonte: null, capitulos: [2, 4], ocorrencias: 8, naLista: true },
  { simbolo: 'x', descricao: 'posição', fonte: 'usuario', capitulos: [1], ocorrencias: 3, naLista: true },
];

test('tela 3: cartão de conflito, renomear e filtros', () => {
  const h = htmlSubtelaSimbolos({ linhas, conflitos: [conflito, outro], filtro: 'confirmar', renomear: { aberto: true, novo: 'Z_4', capitulo: 4, edicoes: 8 } });
  assert.match(h, /2 entram na lista/);
  assert.match(h, /Confirmar · 2/); assert.match(h, /Sem descrição · 1/);
  assert.match(h, /1 de 2/);
  assert.match(h, /data-sim-mesma="Z"/); assert.match(h, /data-sim-renomear="Z"/);
  assert.match(h, /sem descrição no cap\. 4/); assert.match(h, /data-sim-ir="e9"/);
  assert.match(h, /Renomear 8/); assert.match(h, /value="Z_4"/); assert.match(h, /no <b>cap\. 4<\/b>/);
  assert.match(h, /Z_S é variante de Z/); assert.match(h, /Faltam L\./);
  const fechado = htmlSubtelaSimbolos({ linhas, conflitos: [conflito], filtro: 'confirmar', renomear: null });
  assert.doesNotMatch(fechado, /data-sim-ren>/);
  assert.match(htmlSubtelaSimbolos({ linhas, conflitos: [], filtro: 'confirmar', renomear: null }), /Nada a confirmar/);
  const sem = htmlSubtelaSimbolos({ linhas, conflitos: [], filtro: 'sem-descricao', renomear: null });
  assert.match(sem, /data-sim-desc="Z"/); assert.doesNotMatch(sem, /data-sim-desc="x"/);
  assert.equal(filtrarSimbolos(linhas, 'todos').length, 2);
});
