import test from 'node:test';
import assert from 'node:assert/strict';
import {
  significadosDeDados, revisarSiglas, siglasARevisar, listaDeSiglasViva, textoComDefinicao, textoSemDefinicao,
  descricoesDeSimbolos, conflitosPendentes, simbolosRevisados, listaDeSimbolosViva, renomearSimboloNoCapitulo, larguraColunaSimbolosMm,
} from './siglas-revisao.mts';

const par = (id, texto) => ({ id, tipo: 'paragrafo', dados: { texto } });
const cap = (id, titulo) => ({ id, tipo: 'capitulo', dados: { titulo } });
const eq = (id, latex) => ({ id, tipo: 'equacao', dados: { latex } });
const por = (r, s) => r.find((x) => x.sigla === s);

const DOC = [
  cap('c1', 'Introdução'),
  par('p1', 'O Global Navigation Satellite System (GNSS) é usado. Também a CPU roda. Veja o UXQ aqui e o ZZZ.'),
  par('p2', 'Mais tarde, o sistema de Zeta Alfa Beta (ZAB) aparece, mas ZAB já foi citado antes? Sim: ZAB.'),
];

test('status: definida, nao-definida (dicionário), sem-significado, ignorada, manual', () => {
  const r = revisarSiglas(DOC, { siglasSignificados: { MANUAL: 'Só na tabela' }, siglasIgnoradas: ['ZZZ'] });
  assert.equal(por(r, 'GNSS').status, 'definida');
  assert.equal(por(r, 'GNSS').fonte, 'texto');
  assert.equal(por(r, 'CPU').status, 'nao-definida');
  assert.equal(por(r, 'CPU').fonte, 'dicionario');
  assert.equal(por(r, 'CPU').significado, 'Central Processing Unit');
  assert.equal(por(r, 'UXQ').status, 'sem-significado');
  assert.equal(por(r, 'UXQ').naLista, false);
  assert.equal(por(r, 'ZZZ').status, 'ignorada');
  assert.equal(por(r, 'ZZZ').naLista, false);
  assert.equal(por(r, 'MANUAL').status, 'manual');
  assert.equal(por(r, 'MANUAL').ocorrencias, 0);
  assert.equal(por(r, 'MANUAL').primeira, null);
  assert.equal(por(r, 'MANUAL').naLista, true);
  assert.deepEqual(siglasARevisar(r).map((s) => s.sigla).sort(), ['CPU', 'UXQ'].sort());
});

test('definida na 1ª ocorrência, com localização; primeira ocorrência com campo e posição', () => {
  const r = revisarSiglas(DOC, {});
  const z = por(r, 'ZAB');
  assert.equal(z.status, 'definida');
  assert.equal(z.fonte, 'texto');
  const texto = DOC[2].dados.texto;
  assert.equal(texto.slice(z.primeira.inicio, z.primeira.fim), 'ZAB');
  assert.equal(z.primeira.blocoId, 'p2');
  assert.equal(z.primeira.campo, 'texto');
  assert.equal(z.primeira.capitulo, 1);
  // a 1ª ocorrência é a própria definição "Zeta Alfa Beta (ZAB)"; a sigla já aparece antes? não — ela é a def.
  assert.ok(z.ocorrencias >= 2);
});

test('definida-depois: expansão depois do primeiro uso', () => {
  const blocos = [cap('c', 'A'), par('a', 'Usamos o MPS cedo.'), par('b', 'Mais adiante, Modelo de Passo Simples (MPS) é definido.')];
  const m = por(revisarSiglas(blocos, {}), 'MPS');
  assert.equal(m.status, 'definida-depois');
  assert.equal(m.definicaoEm.blocoId, 'b');
  assert.equal(blocos[2].dados.texto.slice(m.definicaoEm.inicio, m.definicaoEm.fim), 'Modelo de Passo Simples (MPS)');
  assert.equal(m.primeira.blocoId, 'a');
});

test('usuário tem precedência sobre texto e dicionário', () => {
  const r = revisarSiglas(DOC, { siglasSignificados: { CPU: 'Unidade central', GNSS: 'Outro nome' } });
  assert.equal(por(r, 'CPU').fonte, 'usuario');
  assert.equal(por(r, 'CPU').significado, 'Unidade central');
  assert.equal(por(r, 'GNSS').significado, 'Outro nome');
  assert.equal(por(r, 'GNSS').status, 'definida');
});

test('migração do texto legado e lista viva', () => {
  assert.deepEqual(significadosDeDados({ siglas: 'ABNT — Associação X\nITA - Instituto Y\nvazia —' }), { ABNT: 'Associação X', ITA: 'Instituto Y' });
  assert.deepEqual(significadosDeDados({ siglasSignificados: { A: 'b' }, siglas: 'X — y' }), { A: 'b' });
  const lista = listaDeSiglasViva(DOC, { siglas: 'ZZZ — zeta zeta', siglasIgnoradas: ['CPU'] });
  const nomes = lista.map((l) => l.sigla);
  assert.ok(nomes.includes('GNSS') && nomes.includes('ZZZ') && nomes.includes('ZAB'));
  assert.ok(!nomes.includes('CPU') && !nomes.includes('UXQ'));
  assert.equal(lista.find((l) => l.sigla === 'ZZZ').significado, 'Zeta zeta');
  assert.deepEqual(nomes, [...nomes].sort((a, b) => a.localeCompare(b, 'pt-BR')));
});

test('textoComDefinicao / textoSemDefinicao', () => {
  const t = 'Usamos o MPS agora.';
  const novo = textoComDefinicao(t, t.indexOf('MPS'), 'MPS', 'Modelo de Passo Simples');
  assert.equal(novo, 'Usamos o Modelo de Passo Simples (MPS) agora.');
  const ini = novo.indexOf('Modelo');
  const fim = novo.indexOf(')') + 1;
  assert.equal(textoSemDefinicao(novo, ini, fim, 'MPS'), t);
});

// ---------------- símbolos
const SIM = [
  cap('c1', 'Modelo'),
  par('p1', 'Seja $Z$ a impedância e $Z_S$ a impedância da fonte.'),
  eq('e1', 'Z = Z_S + R'),
  cap('c2', 'Meio'), par('m', 'nada'),
  cap('c3', 'Resultados'),
  par('p3', 'Agora $Z$ é o número de zeros.'),
  eq('e3', 'Z + \\Zeta = 1'),
];

test('migração de símbolos legados e confirmados', () => {
  assert.deepEqual(descricoesDeSimbolos({ simbolos: '$\\alpha$ — ângulo\n$x_{i}$ — posição' }), { '\\alpha': 'ângulo', x_i: 'posição' });
  assert.deepEqual(descricoesDeSimbolos({ simbolosDescricoes: { k: 'número de onda' }, simbolos: '$a$ — b' }), { k: 'número de onda' });
});

test('conflitos agrupam variantes e somem quando confirmados', () => {
  const c = conflitosPendentes(SIM, {});
  const z = c.find((x) => x.simbolo === 'Z');
  assert.ok(z, JSON.stringify(c));
  assert.ok(z.usos.length >= 2);
  assert.deepEqual(z.usos.map((u) => u.capitulo).slice(0, 1), [1]);
  assert.equal(z.usos[0].capituloTitulo, 'Modelo');
  assert.ok(z.usos[0].equacoes >= 1);
  assert.deepEqual(conflitosPendentes(SIM, { simbolosConfirmados: ['Z'] }).filter((x) => x.simbolo === 'Z'), []);
});

test('renomear não pega Z_S nem \\Zeta; só o capítulo pedido', () => {
  const e3 = renomearSimboloNoCapitulo(SIM, 'Z', 'N', 3);
  assert.deepEqual(e3.find((e) => e.blocoId === 'e3'), { blocoId: 'e3', campo: 'latex', valor: 'N + \\Zeta = 1' });
  assert.equal(e3.find((e) => e.blocoId === 'p3').valor, 'Agora $N$ é o número de zeros.');
  const e1 = renomearSimboloNoCapitulo(SIM, 'Z', 'W', 1);
  assert.equal(e1.find((e) => e.blocoId === 'e1').valor, 'W = Z_S + R');
  assert.equal(e1.find((e) => e.blocoId === 'p1').valor, 'Seja $W$ a impedância e $Z_S$ a impedância da fonte.');
  assert.equal(e1.some((e) => e.blocoId === 'e3'), false);
  const zs = renomearSimboloNoCapitulo(SIM, 'Z_S', 'V', 1);
  assert.equal(zs.find((e) => e.blocoId === 'e1').valor, 'Z = V + R');
  assert.deepEqual(renomearSimboloNoCapitulo(SIM, 'Z', 'N', 2), []);
});

test('lista viva de símbolos: descrição do usuário, manual e revisados', () => {
  const blocos = [cap('c', 'A'), par('p', 'Onde $k$ é o número de onda.'), eq('e', 'E = k x + k y')];
  const lista = listaDeSimbolosViva(blocos, { simbolosDescricoes: { '\\theta': 'ângulo' } });
  assert.ok(lista.some((l) => l.simbolo === 'k' && /número de onda/i.test(l.descricao)));
  assert.ok(lista.some((l) => l.simbolo === '\\theta' && l.descricao === 'ângulo'));
  const rev = simbolosRevisados(blocos, { simbolosDescricoes: { k: 'minha desc' } });
  const k = rev.find((r) => r.simbolo === 'k');
  assert.equal(k.fonte, 'usuario'); assert.equal(k.descricao, 'minha desc'); assert.equal(k.naLista, true);
});

test('largura da coluna de símbolos: dentro de 8..50 e cresce com o símbolo', () => {
  const a = larguraColunaSimbolosMm(['k']);
  const b = larguraColunaSimbolosMm(['k', '\\lambda_{max}']);
  assert.ok(a >= 8 && b <= 50 && b > a);
  assert.equal(larguraColunaSimbolosMm(['x'.repeat(100)]), 50);
  assert.ok(larguraColunaSimbolosMm([]) >= 8);
});
