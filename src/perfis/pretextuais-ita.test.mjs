import test from 'node:test';
import assert from 'node:assert/strict';
import {
  gerarPaginasPretextuaisIta, normalizarAutores, adicionarAutor, removerAutor,
} from './pretextuais-ita.mjs';

const bloco = (tipo, id, dados) => ({ tipo, id, dados });

test('gera a estrutura-base do pré-textual, sem listas de figuras/tabelas vazias', () => {
  const paginas = gerarPaginasPretextuaisIta({ blocks: [] });
  assert.deepEqual(paginas.map((p) => p.id), [
    'capa', 'rosto', 'ficha', 'aprovacao', 'dedicatoria', 'agradecimentos',
    'epigrafe', 'folha-em-branco', 'resumo', 'abstract', 'sumario',
  ]);
  assert.equal(paginas.some((p) => p.id === 'lista-figuras'), false);
  assert.equal(paginas.some((p) => p.id === 'lista-tabelas'), false);
});

test('cria listas automaticamente conforme as figuras e tabelas atuais do documento', () => {
  const blocos = [
    bloco('figura', 'f1', { legenda: 'Fluxo da metodologia', imagem: 'fluxo.png' }),
    bloco('figura', 'f-vazia', { legenda: '', imagem: '' }),
    bloco('figura', 'f-placeholder', { legenda: 'O que o desenho mostra.', imagem: '' }),
    bloco('tabela', 't1', { legenda: 'Métricas dos modelos', tabela: { linhas: [['Modelo'], ['XGBoost']] } }),
  ];
  const paginas = gerarPaginasPretextuaisIta({ blocks: blocos });
  const figuras = paginas.find((p) => p.id === 'lista-figuras');
  const tabelas = paginas.find((p) => p.id === 'lista-tabelas');
  assert.ok(figuras);
  assert.ok(tabelas);
  assert.match(figuras.html, /Fluxo da metodologia/);
  assert.doesNotMatch(figuras.html, /f-vazia/);
  assert.doesNotMatch(figuras.html, /f-placeholder/);
  assert.match(tabelas.html, /Métricas dos modelos/);
  assert.ok(paginas.findIndex((p) => p.id === 'lista-figuras') < paginas.findIndex((p) => p.id === 'lista-tabelas'));
});

test('sumário segue capítulos e seções atuais, e campos do trabalho escapam HTML', () => {
  const dados = { titulo: '<Ataque>', autor: 'Ana & Beto', curso: 'Engenharia Aeronáutica', ano: '2026' };
  const paginas = gerarPaginasPretextuaisIta({
    blocks: [
      bloco('capitulo', 'c1', { titulo: 'Introdução' }),
      bloco('secao', 's1', { titulo: 'Objetivos' }),
    ],
    dados,
  });
  const sumario = paginas.find((p) => p.id === 'sumario');
  assert.match(sumario.html, /Introdução/);
  assert.match(sumario.html, /Objetivos/);
  assert.match(paginas[0].html, /&lt;Ataque&gt;/);
  assert.match(paginas[0].html, /Ana &amp; Beto/);
  assert.doesNotMatch(paginas[0].html, /<Ataque>/);
});

test('lista opcional de siglas aparece quando tem conteúdo', () => {
  const paginas = gerarPaginasPretextuaisIta({ blocks: [], dados: {
    siglas: 'ITA — Instituto Tecnológico de Aeronáutica', simbolos: 'λ — parâmetro de regularização',
  } });
  assert.match(paginas.find((p) => p.id === 'lista-siglas')?.html || '', /Instituto Tecnológico/);
  assert.match(paginas.find((p) => p.id === 'lista-simbolos')?.html || '', /parâmetro de regularização/);
});

test('autores têm uma linha por pessoa, preservam compatibilidade e param em cinco', () => {
  assert.deepEqual(normalizarAutores({ autores: ['Ana\nSilva', 'Beto', 'Cris', 'Dani', 'Eli', 'Extra'] }),
    ['Ana Silva', 'Beto', 'Cris', 'Dani', 'Eli']);
  assert.deepEqual(normalizarAutores({ autor: 'Ana', autor2: 'Beto' }), ['Ana', 'Beto']);
  assert.deepEqual(adicionarAutor(['Ana']), ['Ana', '']);
  assert.equal(adicionarAutor(['Ana', 'Beto', 'Cris', 'Dani', 'Eli']).length, 5);
  assert.deepEqual(removerAutor(['Ana', 'Beto'], 1), ['Ana']);
  assert.deepEqual(removerAutor(['Ana'], 0), ['Ana']);
});

test('páginas expõem edição inline e controles limitados de autores, sem campos de inspetor', () => {
  const pagina = gerarPaginasPretextuaisIta({ id: 'pre-1', blocks: [], dados: { autores: ['Ana'] } })[0].html;
  assert.match(pagina, /data-campo="autores\.0"[^>]*contenteditable="true"/);
  assert.match(pagina, /data-pretextual-act="adicionar-autor"/);
  assert.doesNotMatch(pagina, /data-key=/);
  const cinco = gerarPaginasPretextuaisIta({ id: 'pre-1', blocks: [], dados: { autores: ['A', 'B', 'C', 'D', 'E'] } })[0].html;
  assert.match(cinco, /data-pretextual-act="adicionar-autor"[^>]*disabled/);
});

test('indica campos em branco e deixa a data da aprovação editável na folha IV', () => {
  const paginas = gerarPaginasPretextuaisIta({ id: 'pre-1', blocks: [], dados: {} });
  const capa = paginas.find((p) => p.id === 'capa').html;
  const aprovacao = paginas.find((p) => p.id === 'aprovacao').html;
  assert.match(capa, /data-campo="titulo"[^>]*data-pretextual-pendente="true"/);
  assert.doesNotMatch(gerarPaginasPretextuaisIta({ id: 'pre-1', dados: { titulo: 'Meu TCC' } })
    .find((p) => p.id === 'capa').html, /data-campo="titulo"[^>]*data-pretextual-pendente="true"/);
  assert.match(aprovacao, /data-campo="dataAprovacao"[^>]*data-pretextual-pendente="true"/);
  assert.match(aprovacao, /data-placeholder="XX de \[mês\]"/);
});
