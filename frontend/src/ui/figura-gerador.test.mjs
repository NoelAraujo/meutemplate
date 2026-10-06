// filepath: web/src/ui/figura-gerador.test.mjs
//
// O gerador de figuras é HTML puro + leitura de formulário: dá para provar
// inteiro no Node, sem navegador. O que NÃO dá (buscar o catálogo, rasterizar o
// SVG, salvar a imagem) é do wiring e do teste de navegador.
//
// As fixtures copiam a forma REAL do `catalogo()` do backend — inclusive a
// `rota` já prefixada com `/api/cloud/v1`, o `widget` por campo e o
// `subcampos_por_tipo` das citações. Fixture inventada esconderia justamente o
// que quebrou na integração.
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  PREFIXO_NUVEM,
  classificarResposta,
  corpoDaRequisicao,
  filtrarCatalogo,
  htmlDoFormulario,
  lerValores,
  mensagemDeErro,
  urlDaCapacidade,
  validarValores,
} from './figura-gerador.mts';

// ---------------------------------------------------------------------------
// O catálogo de mentira, com a forma do de verdade
// ---------------------------------------------------------------------------

const ITENS = [
  {
    id: 'dados.estatistica', area: 'Dados', titulo: 'Estatística descritiva',
    rota: '/api/cloud/v1/dados/estatistica', figura: false,
    campos: [{
      nome: 'valores', tipo: 'array', widget: 'lista_numerica', descricao: '',
      padrao: [12, 15, 11, 18, 22, 15, 9, 27, 15, 20],
      exemplo: [12, 15, 11, 18, 22, 15, 9, 27, 15, 20],
      formato: 'ex.: [12, 15, 11, 18, 22, 15, 9, 27, 15, 20]', valores: null,
      minimo: null, maximo: null, obrigatorio: true,
    }],
  },
  {
    id: 'dados.lttb', area: 'Dados', titulo: 'Redução de série (LTTB)',
    rota: '/api/cloud/v1/dados/lttb', figura: false,
    campos: [
      {
        nome: 'pontos', tipo: 'array', widget: 'pares', descricao: '',
        padrao: [[0, 0], [1, 1], [2, 4]], exemplo: [[0, 0], [1, 1], [2, 4]],
        formato: 'ex.: [[0, 0], [1, 1], [2, 4]]', valores: null,
        minimo: null, maximo: null, obrigatorio: true,
      },
      {
        nome: 'limite', tipo: 'integer', widget: 'numero', descricao: '',
        padrao: 3, exemplo: 3, formato: 'ex.: 3', valores: null,
        minimo: 3, maximo: 5000, obrigatorio: true,
      },
    ],
  },
  {
    id: 'dados.grafico', area: 'Dados', titulo: 'Gráfico (figura)',
    rota: '/api/cloud/v1/dados/grafico', figura: true,
    campos: [
      {
        nome: 'tipo', tipo: 'string', widget: 'selecao', descricao: '',
        padrao: 'linha', exemplo: 'linha',
        formato: 'opções: linha, barras, dispersao, histograma, pizza',
        valores: ['linha', 'barras', 'dispersao', 'histograma', 'pizza'],
        minimo: null, maximo: null, obrigatorio: true,
      },
      {
        nome: 'series', tipo: 'array', widget: 'lista_objetos', descricao: '',
        padrao: [{ x: [0, 1, 2, 3], valores: [0, 1, 4, 9] }],
        exemplo: [{ x: [0, 1, 2, 3], valores: [0, 1, 4, 9] }],
        formato: 'ex.: [{"x": [0, 1], "valores": [0, 1]}]', valores: null,
        minimo: null, maximo: null, obrigatorio: true,
        subcampos: [{ nome: 'x', tipo: 'lista_numerica' }, { nome: 'valores', tipo: 'lista_numerica' }],
      },
      {
        nome: 'titulo', tipo: 'string', widget: 'texto', descricao: '',
        padrao: 'Crescimento', exemplo: 'Crescimento', formato: 'ex.: "Crescimento"',
        valores: null, minimo: null, maximo: null, obrigatorio: false,
      },
    ],
  },
  {
    id: 'dados.mapa_calor', area: 'Dados', titulo: 'Mapa de calor (figura)',
    rota: '/api/cloud/v1/dados/mapa-calor', figura: true,
    campos: [{
      nome: 'matriz', tipo: 'array', widget: 'matriz', descricao: '',
      padrao: [[1, 0.8], [0.8, 1]], exemplo: [[1, 0.8], [0.8, 1]],
      formato: 'ex.: [[1, 0.8], [0.8, 1]]', valores: null,
      minimo: null, maximo: null, obrigatorio: true,
    }],
  },
  {
    id: 'jur.prazo', area: 'Direito', titulo: 'Prazo processual',
    rota: '/api/cloud/v1/jur/prazo', figura: false,
    campos: [
      {
        nome: 'data_inicio', tipo: 'string', widget: 'texto', descricao: '',
        padrao: '2026-01-09', exemplo: '2026-01-09', formato: 'ex.: "2026-01-09"',
        valores: null, minimo: null, maximo: null, obrigatorio: true,
      },
      {
        nome: 'dias', tipo: 'integer', widget: 'numero', descricao: '',
        padrao: 15, exemplo: 15, formato: 'ex.: 15', valores: null,
        minimo: null, maximo: 3650, obrigatorio: true,
      },
      {
        nome: 'uteis', tipo: 'boolean', widget: 'booleano', descricao: '',
        padrao: true, exemplo: true, formato: 'ex.: true', valores: null,
        minimo: null, maximo: null, obrigatorio: false,
      },
      {
        nome: 'incluir_inicio', tipo: 'boolean', widget: 'booleano', descricao: '',
        padrao: false, exemplo: null, formato: 'sim ou não', valores: null,
        minimo: null, maximo: null, obrigatorio: false,
      },
    ],
  },
  {
    id: 'jur.citacao', area: 'Direito', titulo: 'Citação jurídica',
    rota: '/api/cloud/v1/jur/citacao', figura: false,
    campos: [
      {
        nome: 'tipo', tipo: 'string', widget: 'selecao', descricao: '',
        padrao: 'jurisprudencia', exemplo: 'jurisprudencia',
        formato: 'opções: lei, jurisprudencia, doutrina',
        valores: ['lei', 'jurisprudencia', 'doutrina'],
        minimo: null, maximo: null, obrigatorio: true,
      },
      {
        nome: 'dados', tipo: 'object', widget: 'dicionario', descricao: '',
        padrao: { tribunal: 'BRASIL. Superior Tribunal de Justiça' },
        exemplo: { tribunal: 'BRASIL. Superior Tribunal de Justiça' },
        formato: 'ex.: {"tribunal": "BRASIL. Superior Tribunal de Justiça"}',
        valores: null, minimo: null, maximo: null, obrigatorio: true,
        subcampos_por_tipo: {
          jurisprudencia: [{ nome: 'tribunal', tipo: 'texto' }, { nome: 'relator', tipo: 'texto' }],
          lei: [{ nome: 'numero', tipo: 'texto' }, { nome: 'ementa', tipo: 'texto' }],
        },
      },
    ],
  },
  {
    id: 'abnt.validar', area: 'ABNT', titulo: 'Validar NBR 14724',
    rota: '/api/cloud/v1/abnt/validar', figura: false,
    campos: [{
      nome: 'elementos', tipo: 'array', widget: 'checklist', descricao: '',
      padrao: ['capa', 'resumo'], exemplo: ['capa', 'resumo'],
      formato: 'ex.: ["capa", "resumo"]', valores: null,
      minimo: null, maximo: null, obrigatorio: true,
      opcoes: ['capa', 'folha_de_rosto', 'folha_de_aprovacao', 'resumo', 'abstract', 'sumario', 'introducao', 'referencias'],
    }],
  },
  {
    id: 'abnt.tabela_ibge', area: 'ABNT', titulo: 'Tabela padrão IBGE',
    rota: '/api/cloud/v1/abnt/tabela-ibge', figura: false,
    campos: [
      {
        nome: 'legenda', tipo: 'string', widget: 'texto', descricao: '',
        padrao: 'População por região', exemplo: 'População por região',
        formato: 'ex.: "População por região"', valores: null,
        minimo: null, maximo: null, obrigatorio: true,
      },
      {
        nome: 'cabecalho', tipo: 'array', widget: 'lista_textos', descricao: '',
        padrao: ['Região', 'População'], exemplo: ['Região', 'População'],
        formato: 'ex.: ["Região", "População"]', valores: null,
        minimo: null, maximo: null, obrigatorio: true,
      },
      {
        nome: 'linhas', tipo: 'array', widget: 'tabela', descricao: '',
        padrao: [['Sudeste', '89000000']], exemplo: [['Sudeste', '89000000']],
        formato: 'ex.: [["Sudeste", "89000000"]]', valores: null,
        minimo: null, maximo: null, obrigatorio: true,
      },
    ],
  },
  {
    id: 'matematica.calculo', area: 'Matemática', titulo: 'Derivada e integral',
    rota: '/api/cloud/v1/matematica/calculo', figura: false,
    campos: [
      {
        nome: 'expressao', tipo: 'string', widget: 'texto', descricao: '',
        padrao: 'x^2 + 3*x', exemplo: 'x^2 + 3*x', formato: 'ex.: "x^2 + 3*x"',
        valores: null, minimo: null, maximo: null, obrigatorio: false,
      },
      {
        nome: 'ponto', tipo: 'number', widget: 'numero', descricao: '',
        padrao: 2, exemplo: 2, formato: 'ex.: 2', valores: null,
        minimo: null, maximo: null, obrigatorio: false,
      },
      {
        nome: 'intervalo', tipo: 'array', widget: 'intervalo', descricao: '',
        padrao: [0, 4], exemplo: [0, 4], formato: 'ex.: [0, 4]', valores: null,
        minimo: null, maximo: null, obrigatorio: false,
      },
      {
        nome: 'n', tipo: 'integer', widget: 'numero', descricao: '',
        padrao: 100, exemplo: 100, formato: 'ex.: 100', valores: null,
        minimo: 2, maximo: 2000, obrigatorio: false,
      },
    ],
  },
  {
    id: 'design.contraste', area: 'Design', titulo: 'Contraste WCAG',
    rota: '/api/cloud/v1/design/contraste', figura: false,
    campos: [
      {
        nome: 'cor_texto', tipo: 'string', widget: 'cor', descricao: '',
        padrao: '#1f2937', exemplo: '#1f2937', formato: 'ex.: "#1f2937"',
        valores: null, minimo: null, maximo: null, obrigatorio: true,
      },
      {
        nome: 'cor_fundo', tipo: 'string', widget: 'cor', descricao: '',
        padrao: '#ffffff', exemplo: '#ffffff', formato: 'ex.: "#ffffff"',
        valores: null, minimo: null, maximo: null, obrigatorio: false,
      },
    ],
  },
];

/** O item do catálogo pelo id — as fixtures são fiéis, mas ninguém decora índice. */
function item(id) {
  const achado = ITENS.find((candidato) => candidato.id === id);
  assert.ok(achado, `fixture ausente: ${id}`);
  return achado;
}

// ---------------------------------------------------------------------------
// O formulário de mentira
// ---------------------------------------------------------------------------

/** Um formulário de mentira: só o que a leitura usa — `querySelector` e o controle. */
function formulario(controles = {}) {
  return {
    querySelector(seletor) {
      const nome = /"([^"]+)"/u.exec(seletor)?.[1];
      return Object.hasOwn(controles, nome) ? controles[nome] : null;
    },
  };
}

const texto = (valor) => ({ value: valor });
const caixa = (marcado) => ({ type: 'checkbox', checked: marcado });
const multiplo = (...valores) => ({ selectedOptions: valores.map((value) => ({ value })) });

// ---------------------------------------------------------------------------
// A busca
// ---------------------------------------------------------------------------

test('a busca casa id, área e título sem acento e sem caixa', () => {
  assert.deepEqual(filtrarCatalogo(ITENS, 'ESTATISTICA').map((i) => i.id), ['dados.estatistica']);
  assert.deepEqual(filtrarCatalogo(ITENS, 'reducao serie').map((i) => i.id), ['dados.lttb']);
  assert.deepEqual(filtrarCatalogo(ITENS, 'direito').map((i) => i.id), ['jur.prazo', 'jur.citacao']);
  assert.deepEqual(filtrarCatalogo(ITENS, 'abnt').map((i) => i.id), ['abnt.validar', 'abnt.tabela_ibge']);
  // Casa pelo id também (o usuário que conhece a capacidade digita o id); o
  // hífen e o underscore são separadores de palavra na comparação.
  assert.deepEqual(filtrarCatalogo(ITENS, 'mapa-calor').map((i) => i.id), ['dados.mapa_calor']);
  assert.deepEqual(filtrarCatalogo(ITENS, 'dados.mapa').map((i) => i.id), ['dados.mapa_calor']);
});

test('busca vazia (ou só espaço) devolve o catálogo inteiro, e nada casando devolve vazio', () => {
  assert.equal(filtrarCatalogo(ITENS).length, ITENS.length);
  assert.equal(filtrarCatalogo(ITENS, '   ').length, ITENS.length);
  assert.deepEqual(filtrarCatalogo(ITENS, 'inexistente'), []);
  // Catálogo remoto que ainda não chegou não pode derrubar a busca.
  assert.deepEqual(filtrarCatalogo(null, 'x'), []);
  assert.deepEqual(filtrarCatalogo(undefined, ''), []);
});

// ---------------------------------------------------------------------------
// O HTML do formulário
// ---------------------------------------------------------------------------

test('cada campo do catálogo vira exatamente um controle com data-campo', () => {
  for (const entrada of ITENS) {
    const html = htmlDoFormulario(entrada);
    for (const campo of entrada.campos) {
      const marca = `data-campo="${campo.nome}"`;
      assert.equal(html.split(marca).length - 1, 1, `${entrada.id}/${campo.nome}`);
    }
    assert.match(html, new RegExp(`data-capacidade="${entrada.id.replace('.', '\\.')}"`));
  }
});

test('o controle carrega o widget e o valor do catálogo (padrão pré-preenche)', () => {
  const html = htmlDoFormulario(item('dados.lttb'));
  assert.match(html, /data-campo="pontos" data-widget="pares"/);
  assert.match(html, /data-rota="\/api\/cloud\/v1\/dados\/lttb"/);
  assert.match(html, /data-campo="limite" data-widget="numero"[^>]*value="3"/);
  // Widget estrutural é textarea com o JSON indentado, não input de uma linha.
  assert.match(html, /data-campo="pontos" data-widget="pares">\s*\[\s*\n\s*\[\s*0,/);
  assert.match(htmlDoFormulario(item('dados.estatistica')), /\[12,15,11,18,22,15,9,27,15,20\]/);
});

test('o valor que o painel já tem manda sobre o padrão do catálogo', () => {
  const html = htmlDoFormulario(item('dados.estatistica'), { valores: [1, 2, 3] });
  assert.match(html, /data-campo="valores"[^>]*>\[1,2,3\]<\/textarea>/);
  // `null` é limpeza de propósito: o padrão não volta por cima.
  const limpo = htmlDoFormulario(item('jur.prazo'), { data_inicio: null });
  assert.match(limpo, /data-campo="data_inicio"[^>]*value=""/);
});

test('enum sai em select com o valor escolhido; opcional ganha a opção vazia', () => {
  const html = htmlDoFormulario(item('dados.grafico'), { tipo: 'dispersao' });
  assert.match(html, /<select data-campo="tipo"[\s\S]*?<option value="dispersao" selected>/);
  assert.match(html, /<option value="linha">linha<\/option>/);
  // `tipo` é obrigatório: sem a opção vazia, não dá para "não escolher".
  assert.ok(!/<select data-campo="tipo"[\s\S]*?<option value=""[^>]*>\s*<\/option>/.test(html));
});

test('booleano sai como caixinha, marcada só quando o padrão é true', () => {
  const html = htmlDoFormulario(item('jur.prazo'));
  assert.match(html, /data-campo="uteis"[^>]*checked/);
  assert.ok(!/data-campo="incluir_inicio"[^>]*checked/.test(html),
    'padrão false tem de nascer desmarcado');
});

test('checklist é um select múltiplo com as opções do catálogo', () => {
  const html = htmlDoFormulario(item('abnt.validar'), { elementos: ['capa', 'sumario'] });
  assert.match(html, /<select multiple size="8" data-campo="elementos"/);
  assert.match(html, /<option value="capa" selected>/);
  assert.match(html, /<option value="sumario" selected>/);
  assert.match(html, /<option value="abstract">/);
});

test('cor sai em input=color e dicionário em textarea com as chaves na ajuda', () => {
  const contraste = htmlDoFormulario(item('design.contraste'));
  assert.match(contraste, /<input type="color" data-campo="cor_texto" data-widget="cor" value="#1f2937">/);
  const citacao = htmlDoFormulario(item('jur.citacao'));
  assert.match(citacao, /data-campo="dados" data-widget="dicionario">\s*\{/);
  assert.match(citacao, /chaves possíveis: tribunal, relator, numero, ementa/);
});

test('formato, descrição e subcampos viram ajuda ao lado do campo', () => {
  const html = htmlDoFormulario(item('dados.grafico'));
  assert.match(html, /data-ajuda="tipo">opções: linha, barras, dispersao, histograma, pizza/);
  assert.match(html, /cada item: x \(lista_numerica\), valores \(lista_numerica\)/);
  // O obrigatório é marcado para o usuário saber onde vai levar erro.
  assert.match(html, /<span class="obrigatorio"/);
});

test('tudo que vem do catálogo entra escapado', () => {
  const entrada = {
    id: 'teste.escape',
    campos: [{
      nome: 'campo', tipo: 'string', widget: 'texto', obrigatorio: false,
      descricao: '<b>não</b> é HTML',
      formato: 'ex.: "a" & "b"',
      padrao: '<img src=x onerror=alert(1)>',
    }],
  };
  const html = htmlDoFormulario(entrada);
  assert.ok(!html.includes('<b>não</b>'), 'a descrição não pode virar marcação');
  assert.ok(!html.includes('<img'), 'o padrão não pode virar marcação');
  assert.match(html, /&lt;b&gt;não&lt;\/b&gt; é HTML/);
  assert.match(html, /&lt;img src=x onerror=alert\(1\)&gt;/);
  assert.match(html, /ex\.: &quot;a&quot; &amp; &quot;b&quot;/);
});

test('capacidade sem campo nenhum não gera formulário vazio', () => {
  assert.match(htmlDoFormulario({ id: 'x', campos: [] }), /não pede nenhum dado/);
  assert.match(htmlDoFormulario(null), /não pede nenhum dado/);
});

// ---------------------------------------------------------------------------
// A leitura do formulário (tipos)
// ---------------------------------------------------------------------------

test('lerValores tipa inteiro, par [x, y] e lista de números', () => {
  const lttb = lerValores(formulario({
    pontos: texto('[[0, 0], [1, 1], [2, 4]]'),
    limite: texto('250'),
  }), item('dados.lttb'));
  assert.deepEqual(lttb.erros, []);
  assert.deepEqual(lttb.valores, { pontos: [[0, 0], [1, 1], [2, 4]], limite: 250 });
  assert.equal(typeof lttb.valores.limite, 'number');

  const estatistica = lerValores(formulario({ valores: texto('12, 15; 11') }), item('dados.estatistica'));
  assert.deepEqual(estatistica.erros, []);
  assert.deepEqual(estatistica.valores.valores, [12, 15, 11], 'sem JSON, o separador é o que se digita');
});

test('lerValores aceita a vírgula decimal do português', () => {
  const { valores, erros } = lerValores(formulario({ ponto: texto('2,5') }), item('matematica.calculo'));
  assert.deepEqual(erros, []);
  assert.deepEqual(valores, { ponto: 2.5 });
});

test('lerValores tipa matriz, tabela, lista de textos, intervalo e rotação', () => {
  const mapa = lerValores(formulario({ matriz: texto('[[1, 0.8], [0.8, 1]]') }), item('dados.mapa_calor'));
  assert.deepEqual(mapa.valores.matriz, [[1, 0.8], [0.8, 1]]);

  const ibge = lerValores(formulario({
    legenda: texto('População por região'),
    cabecalho: texto('["Região", "População"]'),
    linhas: texto('[["Sudeste", "89000000"], ["Nordeste", "57000000"]]'),
  }), item('abnt.tabela_ibge'));
  assert.deepEqual(ibge.erros, []);
  assert.deepEqual(ibge.valores.cabecalho, ['Região', 'População']);
  assert.deepEqual(ibge.valores.linhas, [['Sudeste', '89000000'], ['Nordeste', '57000000']]);

  const calculo = lerValores(formulario({ intervalo: texto('[0, 4]') }), item('matematica.calculo'));
  assert.deepEqual(calculo.valores.intervalo, [0, 4]);

  const lista = lerValores(formulario({ cabecalho: texto('Região\nPopulação') }), item('abnt.tabela_ibge'));
  assert.deepEqual(lista.valores.cabecalho, ['Região', 'População'], 'uma por linha também vale');
});

test('lerValores tipa enum, booleano, cor, checklist e dicionário', () => {
  const grafico = lerValores(formulario({
    tipo: texto('dispersao'),
    series: texto('[{"x": [0, 1], "valores": [0, 1]}]'),
  }), item('dados.grafico'));
  assert.deepEqual(grafico.erros, []);
  assert.equal(grafico.valores.tipo, 'dispersao');
  assert.deepEqual(grafico.valores.series, [{ x: [0, 1], valores: [0, 1] }]);

  const prazo = lerValores(formulario({
    data_inicio: texto('2026-01-09'), dias: texto('15'), uteis: caixa(false),
  }), item('jur.prazo'));
  assert.deepEqual(prazo.erros, []);
  assert.equal(prazo.valores.uteis, false, 'desmarcado é resposta, não ausência');
  assert.equal(typeof prazo.valores.dias, 'number');

  const contraste = lerValores(formulario({
    cor_texto: texto('#1f2937'), cor_fundo: texto('#ffffff'),
  }), item('design.contraste'));
  assert.deepEqual(contraste.erros, []);
  assert.equal(contraste.valores.cor_texto, '#1f2937');

  const abnt = lerValores(formulario({ elementos: multiplo('capa', 'resumo', 'sumario') }), item('abnt.validar'));
  assert.deepEqual(abnt.erros, []);
  assert.deepEqual(abnt.valores.elementos, ['capa', 'resumo', 'sumario']);

  const citacao = lerValores(formulario({
    tipo: texto('doutrina'),
    dados: texto('{"autores": ["Maria Silva"], "titulo": "Frutos do Brasil"}'),
  }), item('jur.citacao'));
  assert.deepEqual(citacao.erros, []);
  assert.deepEqual(citacao.valores.dados, { autores: ['Maria Silva'], titulo: 'Frutos do Brasil' });
});

// ---------------------------------------------------------------------------
// A conferência (mensagens, não exceções)
// ---------------------------------------------------------------------------

test('obrigatório vazio vira mensagem com a dica do formato, não exceção', () => {
  const { valores, erros } = lerValores(formulario({ pontos: texto('[[0, 0], [1, 1]]') }), item('dados.lttb'));
  assert.deepEqual(valores, { pontos: [[0, 0], [1, 1]] });
  assert.equal(erros.length, 1);
  assert.match(erros[0], /O campo "limite" é obrigatório/);
  assert.match(erros[0], /ex\.: 3/);

  // Formulário que nem existe: todos os obrigatórios são cobrados de uma vez.
  const semFormulario = lerValores(null, item('dados.lttb'));
  assert.equal(semFormulario.erros.length, 2);
  assert.deepEqual(semFormulario.valores, {});
});

test('opcional vazio não é erro', () => {
  const { valores, erros } = lerValores(formulario({
    data_inicio: texto('2026-01-09'), dias: texto('15'), incluir_inicio: caixa(false),
  }), item('jur.prazo'));
  assert.deepEqual(erros, []);
  assert.deepEqual(valores, { data_inicio: '2026-01-09', dias: 15, incluir_inicio: false });
});

test('fora de faixa, enum inválido, inteiro quebrado e lista torta viram mensagem', () => {
  const faixa = lerValores(formulario({
    pontos: texto('[[0, 0], [1, 1]]'), limite: texto('9000'),
  }), item('dados.lttb'));
  assert.equal(faixa.erros.length, 1);
  assert.match(faixa.erros[0], /menor ou igual a 5000/);
  assert.deepEqual(faixa.valores, { pontos: [[0, 0], [1, 1]] }, 'o valor inválido não entra');

  const minimo = lerValores(formulario({ n: texto('1') }), item('matematica.calculo'));
  assert.match(minimo.erros[0], /maior ou igual a 2/);

  const enumRuim = lerValores(formulario({
    tipo: texto('pizza2'), series: texto('[{"x": [0], "valores": [0]}]'),
  }), item('dados.grafico'));
  assert.match(enumRuim.erros[0], /aceita: linha, barras, dispersao, histograma, pizza/);

  const quebrado = lerValores(formulario({
    pontos: texto('[[0, 0], [1, 1]]'), limite: texto('3,5'),
  }), item('dados.lttb'));
  assert.match(quebrado.erros[0], /número inteiro/);

  const naoNumero = lerValores(formulario({ valores: texto('[12, "abc"]') }), item('dados.estatistica'));
  assert.match(naoNumero.erros[0], /lista de números/);

  const parTorto = lerValores(formulario({
    pontos: texto('[[0, 0], [1]]'), limite: texto('3'),
  }), item('dados.lttb'));
  assert.match(parTorto.erros[0], /pares \[x, y\]/);

  const corRuim = lerValores(formulario({ cor_texto: texto('azul') }), item('design.contraste'));
  assert.match(corRuim.erros[0], /#rrggbb/);
});

test('validarValores confere um objeto já tipado (wiring com controle próprio)', () => {
  assert.deepEqual(validarValores(item('dados.lttb'), { pontos: [[0, 0], [1, 1]], limite: 3 }), []);
  const erros = validarValores(item('dados.lttb'), { pontos: [], limite: 1 });
  assert.equal(erros.length, 2);
});

// ---------------------------------------------------------------------------
// O pedido
// ---------------------------------------------------------------------------

test('urlDaCapacidade prefixa a rota crua e NÃO duplica a que já vem prefixada', () => {
  // O `catalogo()` do backend já devolve a rota com o prefixo...
  assert.equal(urlDaCapacidade(item('dados.estatistica')), '/api/cloud/v1/dados/estatistica');
  // ...e a forma crua continua valendo (cliente antigo, rota digitada à mão).
  assert.equal(urlDaCapacidade({ rota: '/dados/estatistica' }), '/api/cloud/v1/dados/estatistica');
  assert.equal(urlDaCapacidade({ rota: 'dados/estatistica' }), '/api/cloud/v1/dados/estatistica');
  assert.equal(PREFIXO_NUVEM, '/api/cloud/v1');
  assert.equal(urlDaCapacidade({}), '', 'sem rota não há para onde chamar');
  assert.equal(urlDaCapacidade(null), '');
});

test('corpoDaRequisicao manda os campos declarados e some com o vazio', () => {
  assert.deepEqual(
    corpoDaRequisicao(item('dados.lttb'), { pontos: [[0, 0], [1, 1]], limite: 3, extra: 'ignorado' }),
    { pontos: [[0, 0], [1, 1]], limite: 3 },
  );
  // `0` é resposta e fica; `""` e `[]` saem para o Pydantic aplicar o padrão do
  // modelo em vez de recusar um vazio que não casa com o `pattern`.
  assert.deepEqual(
    corpoDaRequisicao(item('matematica.calculo'), { expressao: '   ', ponto: 0, intervalo: [], n: 100 }),
    { ponto: 0, n: 100 },
  );
});

// ---------------------------------------------------------------------------
// A resposta
// ---------------------------------------------------------------------------

test('classificarResposta: o Content-Type real decide o que o painel faz', () => {
  const figura = item('dados.grafico');
  const calculo = item('dados.estatistica');

  assert.equal(classificarResposta(figura, 'image/svg+xml'), 'imagem-svg');
  // O SVG precisa ser rasterizado antes de salvar: o cabeçalho vem com charset.
  assert.equal(classificarResposta(figura, 'image/svg+xml; charset=utf-8'), 'imagem-svg');
  assert.equal(classificarResposta(figura, 'image/png'), 'imagem-png');
  assert.equal(classificarResposta(figura, 'image/jpeg'), 'imagem-png');

  assert.equal(classificarResposta(calculo, 'application/json; charset=utf-8'), 'json');
  assert.equal(classificarResposta(calculo, 'application/problem+json'), 'json');

  // A capacidade prometeu imagem e veio JSON: o corpo é a falha, não o desenho.
  assert.equal(classificarResposta(figura, 'application/json'), 'erro');

  // Sem Content-Type não dá para decidir — adivinhar por `item.figura`
  // transformaria um 502 do proxy em imagem quebrada.
  assert.equal(classificarResposta(figura, ''), 'erro');
  assert.equal(classificarResposta(figura, null), 'erro');
  assert.equal(classificarResposta(figura, 'text/html'), 'erro');
  assert.equal(classificarResposta(null, 'image/png'), 'imagem-png');
});

test('capacidade fora de `figura` que devolve SVG continua sendo imagem', () => {
  // As ilustrações de biologia não estão em CAPACIDADES_FIGURA, mas devolvem
  // image/svg+xml: o tipo real é quem sabe.
  const celula = { id: 'bio.celula', figura: false };
  assert.equal(classificarResposta(celula, 'image/svg+xml'), 'imagem-svg');
});

test('mensagemDeErro cobre os status que o painel precisa explicar', () => {
  assert.match(mensagemDeErro(401), /sessão expirou/i);
  assert.match(mensagemDeErro(403), /Sem permissão/);
  assert.match(mensagemDeErro(404), /não existe/);
  assert.match(mensagemDeErro(413), /grande demais/);
  assert.match(mensagemDeErro(415), /formato enviado/);
  assert.match(mensagemDeErro(422), /não foram aceitos/);
  assert.match(mensagemDeErro(500), /instantes/);
  assert.match(mensagemDeErro(502), /serviço de contas/);
  // Status fora da lista ainda diz qual foi.
  assert.match(mensagemDeErro(418), /418/);
  assert.match(mensagemDeErro(undefined), /não conseguiu atender/);
});

test('mensagemDeErro junta o detalhe de `{"detail"}` e de `{"erro"}`', () => {
  assert.match(mensagemDeErro(422, { detail: 'valores precisa ter ao menos 2 números' }),
    /ao menos 2 números/);
  assert.match(mensagemDeErro(403, { erro: 'Contas não disponíveis no modo self-host.' }),
    /Contas não disponíveis/);

  // A validação do FastAPI vem como lista de {loc, msg}: o campo tem de aparecer.
  const validacao = mensagemDeErro(422, {
    detail: [{ loc: ['body', 'valores'], msg: 'Input should be a valid list' }],
  });
  assert.match(validacao, /Os dados enviados não foram aceitos/);
  assert.match(validacao, /valores: Input should be a valid list/);

  // Quem leu com `resposta.text()` entrega o JSON como string.
  assert.match(mensagemDeErro(502, '{"erro": "sem rede"}'), /sem rede/);
  // Página de erro do proxy não vira HTML dentro da mensagem.
  const pagina = mensagemDeErro(502, '<html><body>502 Bad Gateway</body></html>');
  assert.match(pagina, /página de erro/);
  assert.ok(!pagina.includes('<html>'));
  // Corpo de erro comprido não vira um romance no painel.
  const longo = mensagemDeErro(500, 'x'.repeat(500));
  assert.ok(longo.length < 300);
  assert.ok(longo.endsWith('…'));
  // Sem corpo, a mensagem fica só na frase do status (e sem "undefined").
  assert.ok(!mensagemDeErro(500).includes('undefined'));
  assert.ok(!mensagemDeErro(500, {}).includes('undefined'));
});
