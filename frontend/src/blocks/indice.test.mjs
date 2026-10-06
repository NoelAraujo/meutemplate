// O índice da NBR 6034:2004: ordem alfabética que ignora acento e caixa, faixas
// de páginas consecutivas com hífen (§6.12 a)) e remissivas `ver` / `ver também`.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  chaveDeIndice, interpretarLinha, entradasDoIndice, paginasDoIndice, textoContemTermo,
  paginasPorTermo, paginasPorAlvos, textoDeHTML,
} from './indice.mts';

test('a chave de ordenação ignora acento, caixa e espaço das pontas', () => {
  assert.equal(chaveDeIndice('  Ácido  '), 'acido');
  assert.equal(chaveDeIndice('CUPIM'), 'cupim');
  // "Ácido" ordena junto de "acido", e não depois de "z".
  const ordem = entradasDoIndice('Zinco\nÁcido cítrico\nacido butírico\nCupim').map((e) => e.termo);
  assert.deepEqual(ordem, ['acido butírico', 'Ácido cítrico', 'Cupim', 'Zinco']);
});

test('a remissiva sai depois da vírgula, e o cabeçalho repetido é descartado', () => {
  const cupim = interpretarLinha('cupim, ver também térmita');
  assert.deepEqual(cupim.remissiva, { tipo: 'ver também', alvo: 'térmita' });
  assert.deepEqual(interpretarLinha('térmita, ver Cupim').remissiva, { tipo: 'ver', alvo: 'Cupim' });
  assert.equal(interpretarLinha('cupim').remissiva, undefined);
  assert.equal(interpretarLinha('   '), null);
  // Linha vazia no meio do campo não vira entrada.
  assert.deepEqual(entradasDoIndice('cupim\n\n\ntérmita').map((e) => e.termo), ['cupim', 'térmita']);
  assert.deepEqual(entradasDoIndice('cupim\nCUPIM').map((e) => e.termo), ['cupim'], 'o repetido sai');
});

test('páginas consecutivas viram faixa com hífen, como no §6.12 a)', () => {
  assert.deepEqual(paginasDoIndice([12]), ['12']);
  assert.deepEqual(paginasDoIndice([12, 13, 14, 15]), ['12-15']);
  assert.deepEqual(paginasDoIndice([3, 7, 12, 13, 14, 15]), ['3', '7', '12-15']);
  // Fora de ordem, repetida ou inválida: ordena, tira a repetida e descarta o lixo.
  assert.deepEqual(paginasDoIndice(['15', 12, 14, 13, 13, '', 'x', 0, -2]), ['12-15']);
  assert.deepEqual(paginasDoIndice([]), []);
});

test('o termo casa a palavra inteira, sem acento e sem caixa', () => {
  assert.equal(textoContemTermo('O cupim ataca a madeira.', 'cupim'), true);
  assert.equal(textoContemTermo('O CUPIM ataca.', 'cupim'), true);
  assert.equal(textoContemTermo('Ácido cítrico.', 'acido'), true);
  assert.equal(textoContemTermo('O cupinzeiro cresceu.', 'cupim'), false, 'não casa dentro da palavra');
  assert.equal(textoContemTermo('cupins atacam', 'cupim'), false, 'plural não casa o singular');
  assert.equal(textoContemTermo('o cupim.', 'cupim '), true, 'espaço das pontas não atrapalha');
  assert.equal(textoContemTermo('nada aqui', ''), false);
});

test('cada termo recebe as páginas em que aparece, fora das folhas do índice', () => {
  const folhas = [
    { numero: 3, texto: 'O cupim ataca a madeira, e só ele.' },
    { numero: 4, texto: 'Os cupins voltam.' },
    { numero: 5, texto: 'O cupim e a térmita juntos.' },
    { numero: 9, texto: 'cupim', indice: true },
  ];
  const mapa = paginasPorTermo(folhas, ['cupim', 'térmita']);
  // A chave do mapa é o termo NORMALIZADO (sem acento) — é ela que vai no
  // `data-indice-termo` da entrada, e é assim que o gancho casa com o mapa.
  assert.deepEqual([...mapa.keys()], ['cupim', 'termita']);
  assert.deepEqual(mapa.get('cupim'), [3, 5], 'a folha do índice não conta');
  assert.deepEqual(mapa.get('termita'), [5]);
  assert.deepEqual(paginasDoIndice(mapa.get('cupim') ?? []), ['3', '5']);
});

test('o texto da folha sai do HTML, sem tags nem entidades', () => {
  assert.equal(textoDeHTML('<p class="par">O <b>cupim</b> &amp; a madeira.</p>'),
    'O cupim & a madeira.');
  assert.equal(textoDeHTML('<style>p{}</style><script>x()</script>Texto'), 'Texto');
});

test('o subcabeçalho (traço) sai sob o cabeçalho, na ordem do autor — §6.7', () => {
  const e = entradasDoIndice('Zinco\nCupim\n- Combate\n- Espécies\n-- Aladas\nCimento');
  assert.deepEqual(e.map((x) => [x.nivel, x.termo]), [
    [0, 'Cimento'],
    [0, 'Cupim'], [1, 'Combate'], [1, 'Espécies'], [2, 'Aladas'],
    [0, 'Zinco'],
  ], 'a ordem alfabética é dos CABEÇALHOS; o subcabeçalho segue o seu');
  const combate = e.find((x) => x.termo === 'Combate');
  assert.equal(combate.gancho, 'cupim>combate');
  assert.deepEqual(combate.termosBuscados, ['cupim', 'combate']);
  const aladas = e.find((x) => x.termo === 'Aladas');
  assert.equal(aladas.nivel, 2);
  assert.equal(aladas.gancho, 'cupim>especies>aladas');
  assert.deepEqual(aladas.termosBuscados, ['cupim', 'especies', 'aladas'], 'a busca leva a linhagem toda');
  // O MESMO subcabeçalho sob dois cabeçalhos: ganchos distintos, páginas distintas.
  const dois = entradasDoIndice('Cupim\n- Combate\nTérmita\n- Combate');
  assert.deepEqual(dois.filter((x) => x.termo === 'Combate').map((x) => x.gancho),
    ['cupim>combate', 'termita>combate']);
});

test('o subcabeçalho sem pai, o traço colado e o remissivo não quebram a lista', () => {
  // Sem cabeçalho antes, o subcabeçalho vira cabeçalho: o termo não some.
  assert.deepEqual(entradasDoIndice('- Combate\nCupim').map((x) => [x.nivel, x.termo]),
    [[0, 'Combate'], [0, 'Cupim']]);
  // Traço COLADO na palavra é parte do termo, não hierarquia.
  assert.deepEqual(entradasDoIndice('-cupim').map((x) => [x.nivel, x.termo]), [[0, '-cupim']]);
  // Nível além do teto é achatado no teto, e sem ancestral do nível acima ele
  // pendura no mais fundo que existe (o recuo não come a mancha).
  assert.deepEqual(entradasDoIndice('Cupim\n---- Fundo').map((x) => [x.nivel, x.termo]),
    [[0, 'Cupim'], [1, 'Fundo']]);
  assert.deepEqual(entradasDoIndice('Cupim\n- Espécies\n-- Aladas\n---- Fundo').map((x) => [x.nivel, x.termo]),
    [[0, 'Cupim'], [1, 'Espécies'], [2, 'Aladas'], [3, 'Fundo']], 'o teto são três níveis');
  // Remissiva: a §3.7.1 diz que ela ELIMINA a forma de cabeçalho — fica no nível 0.
  const remissivo = entradasDoIndice('Cupim\n- Térmita, ver cupim');
  assert.deepEqual(remissivo.map((x) => [x.nivel, x.termo]), [[0, 'Cupim'], [0, 'Térmita']]);
  assert.deepEqual(remissivo[1].remissiva, { tipo: 'ver', alvo: 'cupim' });
  // O subcabeçalho repetido sob o mesmo pai sai uma vez só.
  assert.deepEqual(entradasDoIndice('Cupim\n- Combate\n- combate').map((x) => x.termo), ['Cupim', 'Combate']);
});

test('o subcabeçalho só aponta para a folha que traz o assunto E o aspecto', () => {
  const folhas = [
    { numero: 3, texto: 'O cupim ataca a madeira.' },
    { numero: 4, texto: 'O combate ao cupim usa inseticida.' },
    { numero: 5, texto: 'O combate ao zinco é outro assunto.' },
    { numero: 6, texto: 'Cupim e cupinzeiro.' },
  ];
  const alvos = entradasDoIndice('Cupim\n- Combate').filter((e) => !e.remissiva);
  const mapa = paginasPorAlvos(folhas, alvos);
  assert.deepEqual(mapa.get('cupim'), [3, 4, 6], 'o cabeçalho acha as folhas dele');
  assert.deepEqual(mapa.get('cupim>combate'), [4],
    'a folha 5 tem "combate" mas não tem "cupim", e a 6 tem "cupim" mas não "combate"');
});
