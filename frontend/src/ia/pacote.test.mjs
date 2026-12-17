import test from 'node:test';
import assert from 'node:assert/strict';
import { CATALOGO, tiposDoPerfil } from '../blocks/catalogo.mts';
import { comparar } from './comparar.mts';
import { extrair } from './extrair.mts';
import { normalizar } from './normalizar.mts';
import { montarPacote, resumoTamanho, tamanhoEstimado } from './pacote.mts';

const referencias = [
  { id: 'ref-local', tipo: 'referencia', coluna: 'texto', dados: { chave: 'local2020', autor: 'Ana Local', ano: '2020', titulo: 'Obra local' } },
  { id: 'ref-fora', tipo: 'referencia', coluna: 'texto', dados: { chave: 'fora2021', autor: 'Beto Externo', ano: '2021', titulo: 'Obra fora do trecho' } },
];

test('monta as seções do pacote na ordem definida e termina com o pedido', () => {
  const pacote = montarPacote({
    doc: { blocks: [
      { id: 'cap1', tipo: 'capitulo', dados: { titulo: 'Capítulo' } },
      { id: 'p1', tipo: 'paragrafo', dados: { texto: 'Texto' } },
    ] },
    perfil: 'artbook',
  });
  const secoes = ['INSTRUÇÕES', 'TIPOS DE BLOCO', 'REGRAS DO PERFIL', 'REFERÊNCIAS DO PROJETO', 'TRECHO', 'SEU PEDIDO:'];
  assert.deepEqual(secoes.map((secao) => pacote.indexOf(secao)), [...secoes.map((secao) => pacote.indexOf(secao))].sort((a, b) => a - b));
  assert.ok(pacote.endsWith('SEU PEDIDO:\n'));
});

test('descreve campos dos tipos no trecho e lista os demais tipos sem expandir campos', () => {
  const pacote = montarPacote({
    doc: { blocks: [{ id: 'p1', tipo: 'paragrafo', dados: { texto: 'Trecho' } }] },
    perfil: 'artbook',
  });
  assert.match(pacote, /- paragrafo \(Parágrafo\): Contém texto corrido do trabalho\./u);
  assert.match(pacote, /  - texto \(area, obrigatório\): Texto corrido/u);
  assert.match(pacote, /- codigo \(Código\): Apresenta código-fonte/u);
  assert.doesNotMatch(pacote, /  - codigo \(area/u);
});

test('inclui regras do perfil e todas as referências, inclusive fora do trecho', () => {
  const doc = { blocks: [
    { id: 'p1', tipo: 'paragrafo', dados: { texto: '\\cite{local2020}' } },
    ...referencias,
  ] };
  const artbook = montarPacote({ doc, idsDoTrecho: ['p1'], perfil: 'artbook' });
  assert.match(artbook, /Artbook: escreva conteúdo/u);
  assert.match(artbook, /- local2020 \| Ana Local \| 2020 \| Obra local/u);
  assert.match(artbook, /- fora2021 \| Beto Externo \| 2021 \| Obra fora do trecho/u);
  const ita = montarPacote({ doc: { blocks: [{ id: 'p1', tipo: 'paragrafo', dados: { texto: 'Texto' } }] }, perfil: 'tg-ita' });
  assert.match(ita, /figura primeiro; identificação e título abaixo/u);
  assert.match(ita, /identificação e título da tabela acima/u);
  assert.doesNotMatch(artbook, /TG ITA:/u);
});

test('serializa somente o trecho com chaves legíveis e exige seleção contígua', () => {
  const doc = { blocks: [
    { id: 'p1', tipo: 'paragrafo', coluna: 'texto', dados: { texto: 'primeiro' } },
    { id: 'p2', tipo: 'paragrafo', coluna: 'nota', dados: { texto: 'segundo' } },
    { id: 'p3', tipo: 'paragrafo', dados: { texto: 'terceiro' } },
  ] };
  const pacote = montarPacote({ doc, idsDoTrecho: ['p1', 'p2'], perfil: 'artbook' });
  const trecho = pacote.slice(pacote.indexOf('TRECHO\n') + 'TRECHO\n'.length, pacote.indexOf('\n\nSEU PEDIDO:'));
  assert.deepEqual(trecho.split('\n').map(JSON.parse), [doc.blocks[0], doc.blocks[1]]);
  assert.throws(() => montarPacote({ doc, idsDoTrecho: ['p1', 'p3'], perfil: 'artbook' }), /contíguos/u);
});

test('estime tokens como um quarto dos caracteres, arredondado para cima', () => {
  assert.equal(tamanhoEstimado('a'.repeat(400)), 100);
  assert.equal(tamanhoEstimado('a'.repeat(401)), 101);
});

test('resume caracteres e identifica tokens como estimativa, respeitando o limite', () => {
  assert.equal(resumoTamanho('a'.repeat(400), 100), '400 caracteres · estimativa aproximada de 100 tokens');
  assert.equal(resumoTamanho('a'.repeat(404), 100), '404 caracteres · estimativa aproximada de 101 tokens · considere escolher um trecho menor; você ainda pode copiar');
  assert.match(resumoTamanho('a'.repeat(8), 0), /estimativa aproximada de 2 tokens/u);
});

test('pacote dos defaults de todos os tipos do perfil volta sem diferenças', () => {
  const defaults = tiposDoPerfil('artbook').map((tipo, indice) => ({
    id: `bloco-${indice}`,
    tipo: tipo.tipo,
    dados: structuredClone(tipo.defaults),
  }));
  let proximo = 0;
  const normalizarTrecho = (blocos) => normalizar(extrair(montarPacote({
    doc: { blocks: blocos }, perfil: 'artbook',
  })), {
    perfil: 'artbook',
    novoId: () => `novo-${++proximo}`,
    chavesDeReferencia: blocos.filter(({ tipo }) => tipo === 'referencia').map(({ dados }) => String(dados.chave)),
  });
  const primeiro = normalizarTrecho(defaults);
  assert.deepEqual(primeiro.erros, []);
  const blocosCanonicos = primeiro.blocos;
  const extraido = extrair(montarPacote({ doc: { blocks: blocosCanonicos }, perfil: 'artbook' }));
  const reparado = normalizar(extraido, {
    perfil: 'artbook',
    novoId: () => `novo-${++proximo}`,
    idsDoTrecho: blocosCanonicos.map(({ id }) => id),
    chavesDeReferencia: blocosCanonicos.filter(({ tipo }) => tipo === 'referencia').map(({ dados }) => String(dados.chave)),
  });
  assert.deepEqual(extraido.problemas.map(({ codigo }) => codigo), ['texto-extra']);
  assert.deepEqual(reparado.erros, []);
  assert.deepEqual(reparado.reparos, []);
  assert.deepEqual(comparar(blocosCanonicos, reparado.blocos).iguais, blocosCanonicos.map(({ id }) => id));
});

test('campos opcionais da capa, dos títulos e da figura composta não se perdem na IA', () => {
  const blocos = [
    { id: 'capa', tipo: 'capa', dados: { etiqueta: 'WHITE PAPER', titulo: 'Título', subtitulo: 'Sub', descricao: 'Autoria', data: '2026', cabecalho: 'Topo' } },
    { id: 'cap', tipo: 'capitulo', dados: { numero: '', prefixo: '', titulo: 'Resumo', semNumero: true } },
    { id: 'sec', tipo: 'secao', dados: { titulo: 'Seção', semNumero: true } },
    { id: 'pr', tipo: 'prancha', dados: { ...structuredClone(CATALOGO.find(({ tipo }) => tipo === 'prancha').defaults), noTexto: true, etiqueta: 'fig:par', credito: '' } },
  ];
  const volta = normalizar(extrair(montarPacote({ doc: { blocks: blocos }, perfil: 'nuwell-report' })), {
    perfil: 'nuwell-report', novoId: () => 'novo', idsDoTrecho: blocos.map(({ id }) => id), chavesDeReferencia: [],
  });
  assert.deepEqual(volta.erros, []);
  assert.deepEqual(volta.reparos, []);
  for (const [i, campos] of [[0, ['titulo', 'subtitulo', 'data', 'cabecalho']], [1, ['semNumero']], [2, ['semNumero']], [3, ['noTexto', 'etiqueta', 'credito']]]) {
    for (const c of campos) assert.equal(volta.blocos[i].dados[c], blocos[i].dados[c], `${blocos[i].tipo}.${c}`);
  }
});

test('todos os tipos listados no pacote pertencem ao catálogo', () => {
  const pacote = montarPacote({
    doc: { blocks: [{ id: 'p1', tipo: 'paragrafo', dados: { texto: 'Texto' } }] },
    perfil: 'artbook',
  });
  const catalogo = new Set(CATALOGO.map(({ tipo }) => tipo));
  const tiposListados = [...pacote.matchAll(/^- ([\w-]+) \(/gmu)].map(([, tipo]) => tipo);
  assert.ok(tiposListados.length > 0);
  assert.ok(tiposListados.every((tipo) => catalogo.has(tipo)));
});
