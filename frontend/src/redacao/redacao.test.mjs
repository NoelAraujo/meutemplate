import test from 'node:test';
import assert from 'node:assert/strict';
import { analisarVicios, perfilEhImpessoal } from './vicios.mts';
import { detectarCitacoesLongas, converterEmBlocoCitacao } from './citacao-longa.mts';
import { detectarConectivos, sugerirConectivos, sugerirTrocas, CATEGORIAS_CONECTIVOS } from './conectivos.mts';

test('eco de palavras em frases vizinhas, com offsets', () => {
  const t = 'O modelo treina rápido. O modelo mede erro. O modelo converge bem.';
  const a = analisarVicios(t).filter((x) => x.tipo === 'eco');
  assert.equal(a.length, 1);
  assert.equal(a[0].termo, 'modelo');
  assert.equal(a[0].ocorrencias.length, 3);
  assert.equal(t.slice(a[0].ocorrencias[0].inicio, a[0].ocorrencias[0].fim), 'modelo');
});

test('eco ignora stopwords e LaTeX', () => {
  const t = 'A rede usa \\cite{rede2020}. A rede usa $rede$. Uma base \\ref{rede}.';
  assert.equal(analisarVicios(t).filter((x) => x.tipo === 'eco' && x.termo === 'rede').length, 0);
  assert.equal(analisarVicios('Para o da de em. Para o da de em. Para o da de em.').filter((x) => x.tipo === 'eco').length, 0);
});

test('frase longa e parágrafo-muro com limites configuráveis', () => {
  const frase = Array(45).fill('x1').join(' ') + '.';
  assert.equal(analisarVicios(frase).filter((x) => x.tipo === 'frase-longa')[0].palavras, 45);
  assert.equal(analisarVicios(frase, { maxPalavrasFrase: 50 }).filter((x) => x.tipo === 'frase-longa').length, 0);
  const muro = analisarVicios('Curta um. Curta dois. Curta três.', { maxPalavrasParagrafo: 4 });
  assert.equal(muro.filter((x) => x.tipo === 'paragrafo-muro').length, 1);
  assert.equal(analisarVicios('Dr. Silva fez isto. Outra.').filter((x) => x.tipo === 'frase-longa').length, 0);
});

test('1ª pessoa só no perfil impessoal', () => {
  const t = 'Eu fiz o experimento e nosso trabalho mostra.';
  assert.equal(analisarVicios(t).length, 0);
  const a = analisarVicios(t, { impessoal: true }).filter((x) => x.tipo === 'primeira-pessoa');
  assert.deepEqual(a.map((x) => x.termo), ['Eu', 'fiz', 'nosso']);
  assert.equal(t.slice(a[0].inicio, a[0].fim), 'Eu');
  assert.equal(perfilEhImpessoal({ familia: 'documento', id: 'tg-ita', grupo: 'ITA' }), true);
  assert.equal(perfilEhImpessoal({ familia: 'poster', id: 'p', grupo: 'x' }), false);
});

const longa = Array.from({ length: 45 }, (_, i) => `palavra${i}`).join(' ');

test('citação direta longa detectada e convertida em bloco', () => {
  const t = `Antes.\n\nSegundo Silva: "${longa}" (SILVA, 2024). Depois disso segue.\n\nOutro.`;
  const a = detectarCitacoesLongas(t);
  assert.equal(a.length, 1);
  assert.equal(t.slice(a[0].inicio, a[0].fim), `"${longa}"`);
  const c = converterEmBlocoCitacao(t, a[0]);
  assert.equal(c.bloco.tipo, 'citacao');
  assert.equal(c.bloco.dados.texto, longa);
  assert.equal(c.bloco.dados.autor, '(SILVA, 2024)');
  assert.equal(c.restante, 'Segundo Silva Depois disso segue.');
});

test('citação curta não é achado; limite configurável', () => {
  assert.equal(detectarCitacoesLongas('Ele disse "oi mundo" ontem.').length, 0);
  assert.equal(detectarCitacoesLongas('Ele disse "um dois três quatro" ontem.', { maxPalavras: 3 }).length, 1);
});

test('conectivos: dados, detecção e sugestão', () => {
  for (const c of ['adicao', 'contraste', 'causa', 'consequencia', 'conclusao', 'exemplificacao']) assert.ok(CATEGORIAS_CONECTIVOS[c].conectivos.length > 3);
  const d = detectarConectivos('Fez isso. No entanto, falhou. Por outro lado, evoluiu.');
  assert.deepEqual(d.map((x) => x.conectivo), ['no entanto', 'por outro lado']);
  assert.ok(!sugerirConectivos('contraste', { usados: ['no entanto'] }).includes('no entanto'));
  const tr = sugerirTrocas('A. No entanto, b. C. No entanto, d.');
  assert.equal(tr[0].vezes, 2);
  assert.ok(tr[0].alternativas.length > 0);
});

test('perfilEhImpessoal confere com o catálogo real', async () => {
  const { catalogoPadrao } = await import('../perfis/documento.mts');
  const imp = catalogoPadrao.filter((p) => perfilEhImpessoal(p)).map((p) => p.id);
  assert.deepEqual(imp.sort(), ['fapesp-bolsas', 'fapesp-regular', 'tcc-unip', 'tese-ita', 'tese-unifesp', 'tg-ita', 'usp-ifsc'].sort());
  for (const id of ['artbook', 'pagina-limpa', 'pagina-duas-colunas', 'nuwell-report', 'usp-ifsc-en', 'poster-classico']) {
    assert.equal(perfilEhImpessoal(catalogoPadrao.find((p) => p.id === id)), false, id);
  }
});
