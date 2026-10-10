// A paleta é montada por TRÊS listas que precisam concordar:
//
//   1. `blocks`            — o registry, onde o tipo é declarado;
//   2. a `categoria`       — que cada bloco declara em si mesmo;
//   3. `ordemDaPaleta`     — a lista explícita de ordem, em `paleta.ts`;
//   4. `CATEGORIAS`        — os ids de categoria que existem de verdade.
//
// Um bloco pode estar perfeitamente registrado em (1), ter (2) válido, passar em
// todos os testes de render e export — e ficar **INVISÍVEL**, porque ninguém o
// pôs em (3). Sem erro, sem aviso, sem nada no console. Foi o que aconteceu com
// `objeto-3d`, e é o mesmo defeito que o `AGENTS.md` registra para a lista de
// perfis: "lista de perfis tem UMA origem, o catálogo".
//
// Enquanto as listas forem separadas, este teste é o que impede a repetição.
//
// `naPaleta: false` é a saída HONESTA para o bloco que não se cria à mão: ele
// continua no registry (o modal de nuvem precisa dele para inserir) mas declara
// que não tem botão. Sem essa marca, a única forma de escondê-lo seria dar-lhe
// categoria inexistente — e ele entraria na dívida congelada abaixo.
import test from 'node:test';
import assert from 'node:assert/strict';
import { instalarDomFalso } from '../test-dom.mts';

instalarDomFalso();
const { CATALOGO, TIPOS_CATALOGO } = await import('./catalogo.mts');
const { blocks, CATEGORIAS, ordemDaPaleta, paletaPorCategoria } = await import('./registry.ts');
const { novaFiguraComposta } = await import('./figura-composta.mts');

const categoriasValidas = new Set(CATEGORIAS.map((c) => c.id));
const comPerfis = new Set(TIPOS_CATALOGO.filter((t) => t.perfis).map((t) => t.tipo));
const foraDaPaleta = new Set(Object.keys(blocks).filter((t) => blocks[t]?.naPaleta === false));

test('todo bloco que declara categoria de paleta aparece na paleta', () => {
  // Duas exceções legítimas:
  //   - `pretextuais-*` entram pela escolha de perfil (declaram `perfis`);
  //   - `naPaleta: false` nunca teve botão (hoje só o `objeto-3d`).
  const devemAparecer = Object.keys(blocks).filter((tipo) => {
    if (comPerfis.has(tipo) || foraDaPaleta.has(tipo)) return false;
    return categoriasValidas.has(String(blocks[tipo]?.categoria ?? ''));
  });
  const naOrdem = new Set(ordemDaPaleta);
  const invisiveis = devemAparecer.filter((tipo) => !naOrdem.has(tipo));
  assert.deepEqual(invisiveis, [], `registrados e invisíveis na paleta: ${invisiveis.join(', ')}`);
});

test('todo tipo da ordem da paleta existe no registry', () => {
  // O contrário: um nome na ordem que não é bloco nenhum não desenha nada e
  // esconde um erro de digitação.
  const fantasmas = ordemDaPaleta.filter((tipo) => !blocks[tipo]);
  assert.deepEqual(fantasmas, [], `na ordem e fora do registry: ${fantasmas.join(', ')}`);
});

test('a dívida conhecida é só uma, e está nomeada', () => {
  // `indice` está em `ordemDaPaleta` (a intenção era aparecer) mas declara
  // `categoria: 'pos-textual'`, que não existe em CATEGORIAS — então
  // `agruparPorCategoria` o descarta e o bloco Índice (NBR 6034) não tem porta
  // de entrada na interface, apesar de ter teste próprio.
  //
  // Este teste não conserta: ele CONGELA a dívida. Se aparecer um segundo caso,
  // falha — e se alguém consertar o `indice`, também falha, para que a linha
  // seja removida em vez de virar lenda.
  const mortos = ordemDaPaleta
    .filter((tipo) => !categoriasValidas.has(String(blocks[tipo]?.categoria ?? '')))
    .sort();
  assert.deepEqual(mortos, ['indice'],
    'mudou o conjunto de blocos listados e invisíveis — ver o comentário acima');
});

test('a paleta não perde bloco nem duplica tipo', () => {
  const visiveis = paletaPorCategoria().flatMap((c) => c.tipos);
  assert.deepEqual(visiveis, [...new Set(visiveis)], 'tipo repetido na paleta');
  // Toda categoria com bloco tem de sair com pelo menos um — categoria vazia é
  // uma seção em branco na interface.
  for (const grupo of paletaPorCategoria()) {
    assert.ok(grupo.tipos.length > 0, `categoria vazia: ${grupo.id}`);
  }
});

test('templates acadêmicos oferecem a composição junto das figuras, sem duplicar a prancha', () => {
  for (const perfil of ['tg-ita', 'tese-ita', 'tcc-unip', 'tese-unifesp', 'usp-ifsc', 'fapesp-regular', 'fapesp-bolsa']) {
    const grupos = paletaPorCategoria(perfil);
    const figuras = grupos.find((grupo) => grupo.id === 'ilustracao').tipos;
    assert.equal(figuras[figuras.indexOf('figura') + 1], 'prancha', perfil);
    assert.equal(grupos.flatMap((grupo) => grupo.tipos).filter((tipo) => tipo === 'prancha').length, 1, perfil);
    assert.ok(!grupos.some((grupo) => grupo.id === 'prancha'), perfil);
  }
  assert.deepEqual(paletaPorCategoria('artbook'), paletaPorCategoria());
});

test('nova figura composta cria duas partes editáveis e independentes, sem código de exemplo', () => {
  const original = structuredClone(blocks.prancha.defaults);
  const primeira = novaFiguraComposta();
  const segunda = novaFiguraComposta();
  assert.equal(primeira.titulo, '');
  assert.equal(primeira.linhas.length, 2);
  assert.equal(new Set([...primeira.linhas, ...segunda.linhas].map((linha) => linha.id)).size, 4);
  for (const linha of primeira.linhas) {
    assert.equal(linha.codigo, null);
    assert.equal(linha.figura.tipo, 'imagem');
    assert.equal(linha.figura.imagem, '');
    assert.equal(linha.figura.legendaFigura, '');
  }
  primeira.linhas[0].figura.legendaFigura = 'Parte alterada';
  assert.equal(primeira.linhas[1].figura.legendaFigura, '');
  assert.equal(segunda.linhas[0].figura.legendaFigura, '');
  assert.deepEqual(blocks.prancha.defaults, original);
});

test('objeto-3d fica fora da paleta e continua sendo um bloco de verdade', () => {
  // Decisão de produto: o objeto 3D só nasce do modal de recursos de nuvem (é
  // ele que traz a geometria e o retrato). Um botão na paleta criaria um
  // `objeto-3d` sem cena e sem imagem — moldura vazia que o inspetor não
  // consegue preencher. Ao mesmo tempo, o tipo PRECISA continuar no registry:
  // é para ele que o modal insere.
  const visiveis = paletaPorCategoria().flatMap((c) => c.tipos);
  assert.ok(!visiveis.includes('objeto-3d'), 'objeto-3d voltou a ter botão na paleta');
  assert.ok(!ordemDaPaleta.includes('objeto-3d'), 'objeto-3d voltou para a ordem da paleta');
  assert.ok(blocks['objeto-3d'], 'objeto-3d sumiu do registry (o modal não teria onde inserir)');
  assert.equal(blocks['objeto-3d'].naPaleta, false, 'objeto-3d perdeu a marca `naPaleta: false`');
});

test('cada tipo do catálogo tem bloco no registry, e vice-versa', () => {
  // `CATALOGO` é a fonte dos `defaults` e dos campos que o inspetor desenha;
  // `blocks` é quem renderiza e exporta. Um sem o outro é um bloco que existe
  // pela metade.
  const doCatalogo = new Set(CATALOGO.map((t) => t.tipo));
  const doRegistry = new Set(Object.keys(blocks));
  const soNoCatalogo = [...doCatalogo].filter((t) => !doRegistry.has(t));
  const soNoRegistry = [...doRegistry].filter((t) => !doCatalogo.has(t));
  assert.deepEqual(soNoCatalogo, [], 'no catálogo e sem renderizador');
  assert.deepEqual(soNoRegistry, [], 'no registry e sem catálogo');
});
