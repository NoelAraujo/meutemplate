import test from 'node:test';
import assert from 'node:assert/strict';
import { CATALOGO } from '../blocks/catalogo.mts';
import { TIPO_BLOCO } from '../constants.ts';
import { validar } from '../projeto.mts';
import { normalizar } from './normalizar.mts';

const registry = Object.fromEntries(CATALOGO.map(({ tipo, defaults }) => [tipo, { defaults }]));
const fixture = (objetos, cabecalho = null) => ({ objetos: objetos.map((valor) => ({ valor, linha: 1 })), cabecalho, problemas: [] });
const contexto = (extra = {}) => {
  let proximo = 0;
  return { perfil: 'artbook', novoId: () => `b${String(++proximo).padStart(8, '0')}`, ...extra };
};

test('N1: aceita chaves legíveis e curtas e relata mistura', () => {
  const saida = normalizar(fixture([
    { id: 'a', tipo: 'paragrafo', dados: { texto: 'um' } },
    { i: 'b', T: 'p', d: { texto: 'dois' } },
    { id: 'c', T: 'p', d: { texto: 'três' } },
  ]), contexto());
  assert.deepEqual(saida.blocos.map(({ tipo, dados }) => [tipo, dados.texto]), [
    ['paragrafo', 'um'], ['paragrafo', 'dois'], ['paragrafo', 'três'],
  ]);
  assert.ok(saida.reparos.some(({ codigo }) => codigo === 'N1-chaves-misturadas'));
});

test('N2/N3: resolve nomes, chaves e aliases; descarta tipos desconhecidos com instrução', () => {
  const saida = normalizar(fixture([
    { tipo: 'paragraph', dados: { texto: 'alias' } },
    { tipo: 'titulo', dados: {} },
  ]), contexto());
  assert.equal(saida.blocos[0].tipo, 'paragrafo');
  assert.equal(saida.blocos[0].id, 'b00000001');
  assert.equal(saida.erros[0].codigo, 'N3-tipo-desconhecido');
  assert.match(saida.erros[0].paraIA, /paragrafo/);
});

test('N2: cada alias em inglês no catálogo aponta para o tipo correspondente', () => {
  const universais = CATALOGO.filter(({ perfis }) => !perfis);
  const entradas = universais.flatMap(({ tipo, aliases }) => aliases.map((alias) => ({ tipo: alias, dados: {} })));
  const saida = normalizar(fixture(entradas), contexto());
  assert.deepEqual(saida.blocos.map(({ tipo }) => tipo), universais.flatMap(({ tipo, aliases }) => aliases.map(() => tipo)));
  assert.equal(saida.erros.length, 0);
});

test('N4/N5/N6: cria ids ausentes e repara duplicados ou ids fora do trecho', () => {
  const saida = normalizar(fixture([
    { tipo: 'paragrafo', dados: { texto: 'sem id' } },
    { id: 'repete', tipo: 'paragrafo', dados: { texto: 'um' } },
    { id: 'repete', tipo: 'paragrafo', dados: { texto: 'dois' } },
    { id: 'externo', tipo: 'paragrafo', dados: { texto: 'fora' } },
  ]), contexto({ idsForaDoTrecho: ['externo'] }));
  assert.deepEqual(saida.blocos.map(({ id }) => id), ['b00000001', 'repete', 'b00000002', 'b00000003']);
  assert.deepEqual(saida.reparos.map(({ codigo }) => codigo), ['N4-id-ausente', 'N5-id-duplicado']);
  assert.equal(saida.avisos[0].codigo, 'N6-id-fora-do-trecho');
});

test('N18: avisa quando a resposta curta omite blocos originais do trecho', () => {
  const saida = normalizar(fixture([
    { id: 'p1', tipo: 'paragrafo', dados: { texto: 'Só o parágrafo foi devolvido.' } },
  ]), contexto({ idsDoTrecho: ['c1', 's1', 'p1'] }));
  assert.ok(saida.avisos.some(({ codigo, mensagem }) => codigo === 'N18-blocos-omitidos'
    && mensagem.includes('c1, s1')));
  assert.equal(saida.erros.length, 0);
});

test('N18: não duplica o diagnóstico quando a extração detectou resposta cortada', () => {
  const extraido = { objetos: [], cabecalho: null, problemas: [{
    codigo: 'cortada', mensagem: 'resposta cortada', paraIA: 'continue',
  }] };
  const saida = normalizar(extraido, contexto({ idsDoTrecho: ['c1', 's1', 'p1'] }));
  assert.equal(saida.avisos.some(({ codigo }) => codigo === 'N18-blocos-omitidos'), false);
});

test('N15: bloqueia conteúdo existente antes de capítulo recém-adicionado', () => {
  const saida = normalizar(fixture([
    { id: 'p1', tipo: 'paragrafo', dados: { texto: 'Texto do trecho.' } },
    { tipo: 'capitulo', dados: { titulo: 'Observação e manutenção' } },
    { tipo: 'secao', dados: { titulo: 'Irrigação' } },
  ]), contexto({ idsDoTrecho: ['p1'] }));
  assert.ok(saida.erros.some(({ codigo, id, posicao }) => codigo === 'N15-ordem-estrutura' && id === 'p1' && posicao === 2));
});

test('N15: aceita uma seção nova depois do conteúdo sob um capítulo já aberto', () => {
  const saida = normalizar(fixture([
    { tipo: 'capitulo', dados: { titulo: 'Observação e manutenção' } },
    { tipo: 'secao', dados: { titulo: 'Irrigação' } },
    { id: 'p1', tipo: 'paragrafo', dados: { texto: 'Texto sobre irrigação.' } },
    { tipo: 'secao', dados: { titulo: 'Inspeção' } },
    { tipo: 'paragrafo', dados: { texto: 'Texto sobre inspeção.' } },
  ]), contexto({ idsDoTrecho: ['p1'] }));
  assert.equal(saida.erros.some(({ codigo }) => codigo === 'N15-ordem-estrutura'), false);
});

test('N16: substitui ids inventados em blocos novos quando conhece o trecho original', () => {
  const saida = normalizar(fixture([
    { id: 'c1', tipo: 'capitulo', dados: { titulo: 'Observação' } },
    { id: 'p1', tipo: 'paragrafo', dados: { texto: 'Texto do trecho.' } },
  ]), contexto({ idsDoTrecho: ['p1'] }));
  assert.equal(saida.blocos[0].id, 'b00000001');
  assert.ok(saida.reparos.some(({ codigo }) => codigo === 'N16-id-inventado'));
});

test('N7/N8/N9: usa defaults, remove campos desconhecidos e corrige coerções seguras', () => {
  const saida = normalizar(fixture([{ id: 'a', tipo: 'lista', dados: {
    itens: ['um', 'dois'], marcada: true, campoInventado: 'ignorar',
  } }]), contexto());
  assert.deepEqual(saida.blocos[0].dados, { itens: 'um\n\ndois', marcada: 'sim' });
  assert.ok(saida.reparos.some(({ codigo }) => codigo === 'N8-campo-desconhecido'));
  assert.equal(saida.reparos.filter(({ codigo }) => codigo === 'N9-coercao').length, 2);
});

test('N7/N8: completa dados de capítulo e remove campo desconhecido', () => {
  const saida = normalizar(fixture([{ id: 'a', tipo: 'capitulo', dados: { titulo: 'Introdução', subtitulo: 'não existe' } }]), contexto());
  assert.deepEqual(saida.blocos[0].dados, { numero: '', prefixo: '', titulo: 'Introdução' });
  assert.deepEqual(saida.reparos.map(({ codigo }) => codigo), ['N7-default', 'N7-default', 'N8-campo-desconhecido']);
});

test('N17: interpreta texto como título em capítulo e seção sem descartar o conteúdo', () => {
  const saida = normalizar(fixture([
    { id: 'a', tipo: 'capitulo', dados: { texto: 'Observação e manutenção' } },
    { id: 'b', tipo: 'secao', dados: { texto: 'Irrigação' } },
  ]), contexto());
  assert.deepEqual(saida.blocos.map(({ dados }) => dados.titulo), ['Observação e manutenção', 'Irrigação']);
  assert.ok(saida.reparos.every(({ codigo }) => codigo !== 'N8-campo-desconhecido'));
  assert.equal(saida.reparos.filter(({ codigo }) => codigo === 'N17-texto-como-titulo').length, 2);
});

test('N19: recupera bloco válido embrulhado por uma chave externa de tipo', () => {
  const saida = normalizar(fixture([
    { capitulo: { tipo: 'paragrafo', dados: { texto: 'Página recuperada.' } } },
  ]), contexto());
  assert.deepEqual(saida.blocos.map(({ tipo, dados }) => [tipo, dados.texto]), [['paragrafo', 'Página recuperada.']]);
  assert.ok(saida.reparos.some(({ codigo }) => codigo === 'N19-bloco-embrulhado'));
  assert.equal(saida.erros.length, 0);
});

test('N9: preenche células curtas da tabela e recusa objetos sem coerção', () => {
  const saida = normalizar(fixture([
    { id: 'a', tipo: 'tabela', dados: { tabela: { linhas: [['a', 'b'], ['c']] } } },
    { id: 'b', tipo: 'paragrafo', dados: { texto: { inventado: true } } },
  ]), contexto());
  assert.deepEqual(saida.blocos[0].dados.tabela.linhas, [['a', 'b'], ['c', '']]);
  assert.ok(saida.reparos.some(({ codigo }) => codigo === 'N9-coercao'));
  assert.ok(saida.erros.some(({ codigo }) => codigo === 'N9-campo-invalido'));
});

test('N9: envolve matriz direta de tabela e converte células numéricas em texto', () => {
  const saida = normalizar(fixture([{ id: 'a', tipo: 'tabela', dados: {
    legenda: 'Resultados', tabela: [['Lote', 'Caixas'], ['X', 3]],
  } }]), contexto());
  assert.deepEqual(saida.blocos[0].dados.tabela, { linhas: [['Lote', 'Caixas'], ['X', '3']] });
  assert.ok(saida.reparos.some(({ codigo }) => codigo === 'N9-coercao'));
  assert.equal(saida.erros.length, 0);
});

test('N9: converte ano numérico e os valores de simnao e booleano', () => {
  const saida = normalizar(fixture([
    { id: 'a', tipo: 'equacao', dados: { anoFonte: 2024, numerada: true } },
    { id: 'b', tipo: 'tabela', dados: { listrada: 'sim' } },
  ]), contexto());
  assert.equal(saida.blocos[0].dados.anoFonte, '2024');
  assert.equal(saida.blocos[0].dados.numerada, 'sim');
  assert.equal(saida.blocos[1].dados.listrada, true);
});

test('N10: coluna inválida volta ao padrão do tipo', () => {
  const saida = normalizar(fixture([{ id: 'a', tipo: 'paragrafo', coluna: 'lateral', dados: { texto: 'x' } }]), contexto());
  assert.equal(saida.blocos[0].coluna, undefined);
  assert.ok(saida.reparos.some(({ codigo }) => codigo === 'N10-coluna'));
});

test('N11: elimina imagem que não está no projeto nem é caminho relativo seguro', () => {
  const saida = normalizar(fixture([
    { id: 'a', tipo: 'figura', dados: { imagem: 'imagens/inventada.png' } },
    { id: 'b', tipo: 'figura', dados: { imagem: '../fora.png' } },
    { id: 'c', tipo: 'figura', dados: { imagem: 'imagens/ok.png' } },
    { id: 'd', tipo: 'figura', dados: { imagem: 'https://artbook.example/imagens/empacotada.svg' } },
  ]), contexto({ imagensDoProjeto: ['imagens/ok.png', '../fora.png', 'https://artbook.example/imagens/empacotada.svg'] }));
  assert.equal(saida.blocos[0].dados.imagem, '');
  assert.equal(saida.blocos[1].dados.imagem, '');
  assert.equal(saida.blocos[2].dados.imagem, 'imagens/ok.png');
  assert.equal(saida.blocos[3].dados.imagem, 'https://artbook.example/imagens/empacotada.svg');
  assert.equal(saida.avisos.filter(({ codigo }) => codigo === 'N11-imagem-ausente').length, 2);
  const prancha = normalizar(fixture([{ id: 'd', tipo: 'prancha', dados: {
    linhas: [{ id: 'l1', figura: { imagem: 'imagens/inventada.png' }, codigo: null }],
  } }]), contexto());
  assert.equal(prancha.blocos[0].dados.linhas[0].figura.imagem, '');
  assert.ok(prancha.avisos.some(({ codigo }) => codigo === 'N11-imagem-ausente'));
});

test('N12/N13: restringe blocos ao perfil e ignora perfil divergente no cabeçalho', () => {
  const saida = normalizar(fixture([
    { id: 'a', tipo: 'pretextuais-ita', dados: {} },
    { id: 'b', tipo: 'paragrafo', dados: { texto: 'continua' } },
  ], { f: 'artbook/ndjson/1', p: { id: 'tg-ita' } }), contexto());
  assert.deepEqual(saida.blocos.map(({ id }) => id), ['b']);
  assert.ok(saida.erros.some(({ codigo }) => codigo === 'N12-perfil'));
  assert.ok(saida.avisos.some(({ codigo }) => codigo === 'N13-perfil-ignorado'));
});

test('N14: normaliza prancha legada e rejeita linhas malformadas', () => {
  const saida = normalizar(fixture([
    { id: 'a', tipo: 'prancha', dados: { titulo: 'Legada', imagem: 'imagens/a.png' } },
    { id: 'b', tipo: 'prancha', dados: { linhas: [null] } },
  ]), contexto({ imagensDoProjeto: ['imagens/a.png'] }));
  assert.equal(Array.isArray(saida.blocos[0].dados.linhas), true);
  assert.ok(saida.blocos[0].dados.linhas[0].id);
  assert.ok(saida.erros.some(({ codigo }) => codigo === 'N14-prancha'));
});

test('cada bloco normalizado válido satisfaz validar com defaults do catálogo', () => {
  const tipos = Object.values(TIPO_BLOCO).filter((tipo) => !tipo.startsWith('pretextuais-'));
  const saida = normalizar(fixture(tipos.map((tipo, indice) => ({ tipo, id: `b${String(indice).padStart(8, '0')}`, dados: {} }))), contexto());
  assert.equal(saida.erros.length, 0);
  for (const bloco of saida.blocos) {
    assert.deepEqual(validar({ blocks: [bloco] }, registry).erros, []);
  }
});

test('avisos e erros não repetem o texto privado do aluno', () => {
  const segredo = 'conteudo-privado-7d82';
  const saida = normalizar(fixture([
    { id: 'a', tipo: 'titulo', dados: { texto: segredo } },
    { tipo: 'paragrafo', dados: { texto: segredo } },
  ]), contexto());
  for (const item of [...saida.erros, ...saida.reparos, ...saida.avisos]) {
    assert.ok(item.mensagem);
    assert.ok(item.paraIA);
    assert.ok(!item.paraIA.includes(segredo));
  }
});
