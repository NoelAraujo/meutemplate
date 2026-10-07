// filepath: web/src/ui/figura-gerador.test.mjs
//
// O gerador de figuras é lógica pura: filtrar o catálogo, conferir os valores
// contra o modelo da capacidade, montar o corpo do pedido, ler a resposta e
// traduzir a apresentação do serviço no bloco do documento. Dá para provar tudo
// no Node, sem navegador. O que NÃO dá — buscar o catálogo, desenhar os widgets,
// rasterizar o SVG, salvar a imagem — é do wiring e do teste de navegador
// (`testes/nuvem/modal-recursos.py`).
//
// As fixtures copiam a forma REAL do `catalogo()` do backend — inclusive a
// `rota` já prefixada com `/api/cloud/v1`, o `widget` por campo e o
// `subcampos_por_tipo` das citações. Fixture inventada esconderia justamente o
// que quebrou na integração.
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  PREFIXO_NUVEM,
  blocoDaApresentacao,
  classificarResposta,
  precisaDeImagem,
  procedenciaNuvem,
  corpoDaRequisicao,
  filtrarCatalogo,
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
// A conferência (mensagens, não exceções)
// ---------------------------------------------------------------------------

test('obrigatório vazio vira mensagem com a dica do formato, não exceção', () => {
  // `validarValores` recebe o valor JÁ TIPADO — é o contrato novo: quem lê o
  // `<input>` é o widget (`figura-gerador-campos.ts`), e o que sobra para a
  // lógica pura é conferir forma e faixa. A regra do obrigatório não mudou.
  const faltando = validarValores(item('dados.lttb'), { pontos: [[0, 0], [1, 1]] });
  assert.equal(faltando.length, 1);
  assert.match(faltando[0], /O campo "limite" é obrigatório/);
  assert.match(faltando[0], /ex\.: 3/);

  // Nada preenchido: todos os obrigatórios são cobrados de uma vez.
  assert.equal(validarValores(item('dados.lttb'), {}).length, 2);
});

test('opcional vazio não é erro', () => {
  // `feriados` e demais campos opcionais ficam de fora sem reclamar.
  assert.deepEqual(validarValores(item('jur.prazo'), {
    data_inicio: '2026-01-09', dias: 15, incluir_inicio: false,
  }), []);
});

test('fora de faixa, enum inválido, inteiro quebrado e lista torta viram mensagem', () => {
  const faixa = validarValores(item('dados.lttb'), { pontos: [[0, 0], [1, 1]], limite: 9000 });
  assert.equal(faixa.length, 1);
  assert.match(faixa[0], /menor ou igual a 5000/);

  assert.match(
    validarValores(item('matematica.calculo'), { n: 1 })[0],
    /maior ou igual a 2/,
  );

  const enumRuim = validarValores(item('dados.grafico'), {
    tipo: 'pizza2', series: [{ x: [0], valores: [0] }],
  });
  assert.match(enumRuim[0], /aceita: linha, barras, dispersao, histograma, pizza/);

  const quebrado = validarValores(item('dados.lttb'), { pontos: [[0, 0], [1, 1]], limite: 3.5 });
  assert.match(quebrado[0], /número inteiro/);

  const naoNumero = validarValores(item('dados.estatistica'), { valores: [12, 'abc'] });
  assert.match(naoNumero[0], /lista de números/);

  const parTorto = validarValores(item('dados.lttb'), { pontos: [[0, 0], [1]], limite: 3 });
  assert.match(parTorto[0], /pares \[x, y\]/);

  const corRuim = validarValores(item('design.contraste'), { cor_texto: 'azul' });
  assert.match(corRuim[0], /#rrggbb/);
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

test('a procedência guarda capacidade, entradas e data — e nada de plano', () => {
  const p = procedenciaNuvem(
    { id: 'quimica.molecula', titulo: 'Molécula' },
    { smiles: 'CCO' },
    '2026-10-06T12:00:00Z',
  );
  assert.equal(p.capacidade, 'quimica.molecula');
  assert.equal(p.titulo, 'Molécula');
  assert.deepEqual(p.entradas, { smiles: 'CCO' });
  assert.equal(p.geradoEm, '2026-10-06T12:00:00Z');
  // A fronteira: nada de plano, preço ou limite no que vai para o documento.
  const texto = JSON.stringify(p);
  for (const proibido of ['plano', 'preco', 'preço', 'quota', 'limit', 'assinatura']) {
    assert.ok(!texto.toLowerCase().includes(proibido), `procedência vazou "${proibido}"`);
  }
});

// ---------------------------------------------------------------------------
// A apresentação do serviço → o bloco do documento
// ---------------------------------------------------------------------------
//
// Esta é a virada da migração do mockup: o painel NÃO decide mais o tipo do
// bloco pelo formato do JSON. Quem conhece a forma do resultado de cada
// capacidade é o `POST /apresentar` do plano de controle, e ele devolve o bloco
// pronto (`T` + `d`). O painel só traduz a letra para o tipo do registry.
//
// A consequência prática é que `destinoDoResultado` — a heurística que adivinhava
// o tipo por prefixo de id e por chaves do corpo — deixou de existir. Duas
// fontes de verdade para "que bloco é este" divergem, e a que erra é sempre a
// que não produziu o resultado.

test('a letra do serviço vira o tipo do registry', () => {
  const item = { id: 'dados.estatistica', titulo: 'Estatística descritiva' };
  const casos = {
    p: 'paragrafo', t: 'tabela', f: 'figura', e: 'equacao', l: 'lista', q: 'citacao',
  };
  for (const [codigo, tipo] of Object.entries(casos)) {
    const bloco = blocoDaApresentacao(item, { bloco: { T: codigo, d: { marca: codigo } } }, {}, 'agora');
    assert.equal(bloco?.tipo, tipo, `código ${codigo}`);
    assert.equal(bloco?.dados.marca, codigo, 'os dados do bloco têm de passar inteiros');
  }
});

test('código desconhecido cai em parágrafo em vez de perder o bloco', () => {
  // Uma capacidade nova com um código que este painel ainda não conhece deve
  // continuar inserindo alguma coisa legível — perder a forma é melhor do que
  // perder o conteúdo.
  const bloco = blocoDaApresentacao({ id: 'x.y' }, { bloco: { T: 'z', d: { texto: 'oi' } } }, {}, 'agora');
  assert.equal(bloco?.tipo, 'paragrafo');
  assert.equal(bloco?.dados.texto, 'oi');
});

test('o parágrafo sem texto no bloco herda o texto que o serviço escreveu ao lado', () => {
  const bloco = blocoDaApresentacao(
    { id: 'x.y' },
    { texto: 'A amostra tem n = 10.', bloco: { T: 'p', d: {} } },
    {},
    'agora',
  );
  assert.equal(bloco?.dados.texto, 'A amostra tem n = 10.');
});

test('o `i` do serviço é descartado: quem gera id é o documento', () => {
  // O serviço manda `bxxxxxxxx` como placeholder. Dois recursos inseridos na
  // mesma sessão nasceriam com o mesmo id, e o paginador numeraria duas figuras
  // como uma.
  const bloco = blocoDaApresentacao({ id: 'x.y' }, { bloco: { T: 't', d: { tabela: { linhas: [] } } } }, {}, 'a');
  assert.ok(!('i' in (bloco?.dados ?? {})), 'o placeholder de id vazou para os dados');
  assert.ok(!('i' in (bloco ?? {})), 'o placeholder de id vazou para o bloco');
});

test('a procedência entra em `dados` e o bloco fica manipulável como qualquer outro', () => {
  const bloco = blocoDaApresentacao(
    { id: 'dados.estatistica', titulo: 'Estatística descritiva' },
    { bloco: { T: 't', d: { tabela: { linhas: [['Medida', 'Valor']] }, legenda: 'x' } } },
    { valores: [1, 2, 3] },
    '2026-10-06T12:00:00Z',
  );
  assert.equal(bloco?.tipo, 'tabela');
  assert.deepEqual(bloco?.dados.tabela.linhas, [['Medida', 'Valor']]);
  assert.equal(bloco?.dados.legenda, 'x');
  const nuvem = bloco?.dados.nuvem;
  assert.equal(nuvem.capacidade, 'dados.estatistica');
  assert.deepEqual(nuvem.entradas, { valores: [1, 2, 3] });
  // A fronteira do open core: nada de plano, preço ou cota no documento.
  const texto = JSON.stringify(bloco).toLowerCase();
  for (const proibido of ['plano', 'preco', 'preço', 'quota', 'assinatura']) {
    assert.ok(!texto.includes(proibido), `o bloco vazou "${proibido}"`);
  }
});

test('sem bloco na resposta devolve null — não é "inserir vazio", é falha do serviço', () => {
  assert.equal(blocoDaApresentacao({ id: 'x' }, { bloco: null }, {}, 'a'), null);
  assert.equal(blocoDaApresentacao({ id: 'x' }, null, {}, 'a'), null);
  assert.equal(blocoDaApresentacao({ id: 'x' }, { bloco: [] }, {}, 'a'), null);
});

test('só figura e objeto 3D precisam de imagem', () => {
  assert.equal(precisaDeImagem('figura'), true);
  assert.equal(precisaDeImagem('objeto-3d'), true);
  assert.equal(precisaDeImagem('tabela'), false);
  assert.equal(precisaDeImagem('paragrafo'), false);
  assert.equal(precisaDeImagem(null), false);
});
