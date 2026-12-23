import test from 'node:test';
import assert from 'node:assert/strict';

const {
  ESPESSURA_REGUA,
  PX_POR_CM_CSS,
  caixaDoArraste,
  chaveSvgDaFolha,
  dimensoesDoPapel,
  dimensoesUteis,
  formatarMarca,
  formatarMargem,
  formatarMedida,
  ladoDaFolha,
  limitarAoPapel,
  margensEmCm,
  margensEmPx,
  marcasDaRegua,
  porcentagemDaMancha,
  posicaoDoBadge,
  pxPorCmDaEscala,
  recortarNoPapel,
} = await import('./reguas-metricas.mts');

const perto = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);

test('constantes do padrão CSS', () => {
  perto(PX_POR_CM_CSS, 37.79527559055118);
  assert.equal(ESPESSURA_REGUA, 24);
});

test('formata medidas em cm e mm, com e sem unidade', () => {
  assert.equal(formatarMedida(2.54, 'cm'), '2,5 cm');
  assert.equal(formatarMedida(2.54, 'cm', false), '2,5');
  assert.equal(formatarMedida(29.7, 'cm'), '29,7 cm');
  assert.equal(formatarMedida(2.54, 'mm'), '25 mm');
  assert.equal(formatarMedida(2.54, 'mm', false), '25');
  assert.equal(formatarMedida(3, 'mm'), '30 mm');
});

test('formata marcas: inteiro sem decimal em cm, arredondado em mm', () => {
  assert.equal(formatarMarca(3, 'cm'), '3');
  assert.equal(formatarMarca(3.5, 'cm'), '3,5');
  assert.equal(formatarMarca(29.7, 'cm'), '29,7');
  assert.equal(formatarMarca(0.5, 'cm'), '0,5');
  assert.equal(formatarMarca(3.5, 'mm'), '35');
  assert.equal(formatarMarca(29.7, 'mm'), '297');
});

test('marcas horizontais curtas: início, meio, fim e rótulos', () => {
  const marcas = marcasDaRegua(1, 37.8, 'cm', 'h');
  assert.equal(marcas.length, 11);
  assert.deepEqual(marcas[0], {
    posicao: 0.5, tamanho: 8, forte: true, opacidade: 0.92,
    tipoRotulo: 'inicio', rotulo: '0',
  });
  assert.deepEqual(marcas[5], {
    posicao: 18.9, tamanho: 5, forte: false, opacidade: 0.65,
    tipoRotulo: null, rotulo: null,
  });
  assert.deepEqual(marcas[10], {
    posicao: 37.3, tamanho: 8, forte: true, opacidade: 0.92,
    tipoRotulo: 'fim', rotulo: '1',
  });
});

test('régua horizontal de 21 cm: rótulos internos e o rótulo do fim', () => {
  const marcas = marcasDaRegua(21, 37.8, 'cm', 'h');
  assert.equal(marcas.length, 211);
  const internos = marcas.filter((m) => m.tipoRotulo === 'interior');
  assert.equal(internos.length, 20);
  assert.equal(internos[0].rotulo, '1');
  assert.equal(internos.at(-1).rotulo, '20');
  assert.equal(internos.at(-1).posicao, 756);
  assert.equal(marcas.at(-1).tipoRotulo, 'fim');
  assert.equal(marcas.at(-1).rotulo, '21');
  assert.equal(marcas.at(-1).posicao, 793.3);
  assert.equal(marcas[1].posicao, 3.78);
});

test('régua em mm sem traços de 1 mm: meio centímetro continua marcado', () => {
  const marcas = marcasDaRegua(30, 20, 'mm', 'h');
  // 31 inteiros + 30 meios (os décimos somem) = 61 marcas
  assert.equal(marcas.length, 61);
  const meios = marcas.filter((m) => !m.forte && m.tamanho === 5);
  assert.equal(meios.length, 30);
  assert.equal(meios[0].posicao, 10);
  const internos = marcas.filter((m) => m.tipoRotulo === 'interior');
  assert.equal(internos.length, 14);
  assert.equal(internos[0].rotulo, '20');
  assert.equal(internos.at(-1).rotulo, '280');
  assert.equal(marcas.at(-1).tipoRotulo, 'fim');
  assert.equal(marcas.at(-1).rotulo, '300');
});

test('régua longa (>45 cm): só centímetros e passo de 5 cm', () => {
  const marcas = marcasDaRegua(50, 10, 'cm', 'h');
  assert.equal(marcas.length, 51);
  const internos = marcas.filter((m) => m.tipoRotulo === 'interior');
  assert.equal(internos.length, 9);
  assert.deepEqual(internos.map((m) => m.rotulo), ['5', '10', '15', '20', '25', '30', '35', '40', '45']);
  assert.equal(marcas.at(-1).tipoRotulo, 'fim');
  assert.equal(marcas.at(-1).rotulo, '50');
});

test('régua vertical: o fim não recebe rótulo e o 0 é o início', () => {
  const marcas = marcasDaRegua(29.7, 37.8, 'cm', 'v');
  assert.equal(marcas[0].tipoRotulo, 'inicio');
  assert.equal(marcas[0].rotulo, '0');
  const ultima = marcas.at(-1);
  assert.equal(ultima.forte, true);
  assert.equal(ultima.tamanho, 8);
  assert.equal(ultima.opacidade, 0.92);
  assert.equal(ultima.tipoRotulo, null);
  assert.equal(ultima.rotulo, null);
  assert.equal(ultima.posicao, 1122.16);
  assert.equal(marcas.filter((m) => m.tipoRotulo === 'interior').length, 29);
  assert.equal(marcas.filter((m) => m.tipoRotulo === 'fim').length, 0);

  const inteira = marcasDaRegua(5, 37.8, 'cm', 'v');
  assert.equal(inteira.at(-1).tipoRotulo, null);
  assert.equal(inteira.at(-1).rotulo, null);
});

test('limitarAoPapel prende nas bordas', () => {
  assert.equal(limitarAoPapel(-5, 100), 0);
  assert.equal(limitarAoPapel(50, 100), 50);
  assert.equal(limitarAoPapel(150, 100), 100);
});

test('recortarNoPapel projeta o objeto relativo ao papel e corta o excesso', () => {
  const papel = { left: 100, top: 50, width: 200, height: 300 };
  assert.deepEqual(
    recortarNoPapel({ left: 120, top: 80, right: 220, bottom: 180 }, papel),
    { x1: 20, x2: 120, y1: 30, y2: 130, largura: 100, altura: 100 },
  );
  assert.deepEqual(
    recortarNoPapel({ left: 80, top: 20, right: 150, bottom: 100 }, papel),
    { x1: 0, x2: 50, y1: 0, y2: 50, largura: 50, altura: 50 },
  );
  assert.deepEqual(
    recortarNoPapel({ left: 400, top: 400, right: 500, bottom: 500 }, papel),
    { x1: 300, x2: 200, y1: 350, y2: 300, largura: 0, altura: 0 },
  );
});

test('caixaDoArraste normaliza o retângulo em qualquer direção', () => {
  assert.deepEqual(caixaDoArraste(10, 20, 4, 30), { left: 4, top: 20, largura: 6, altura: 10 });
  assert.deepEqual(caixaDoArraste(4, 30, 10, 20), { left: 4, top: 20, largura: 6, altura: 10 });
  assert.deepEqual(caixaDoArraste(10, 20, 10, 20), { left: 10, top: 20, largura: 0, altura: 0 });
});

test('posicaoDoBadge mantém o selo dentro da folha com margem mínima', () => {
  assert.deepEqual(posicaoDoBadge(-10, 5, 500), { left: 6, top: 6 });
  assert.deepEqual(posicaoDoBadge(400, 100, 500), { left: 320, top: 74 });
  assert.deepEqual(posicaoDoBadge(100, 100, 300), { left: 100, top: 74 });
  assert.deepEqual(posicaoDoBadge(50, 100, 100), { left: 6, top: 74 });
});

test('dimensões úteis da mancha e porcentagem', () => {
  const margens = { topo: 3, base: 2, esq: 3, dir: 2, temMancha: true };
  assert.deepEqual(dimensoesUteis(21, 29.7, margens), { largura: 16, altura: 24.7 });
  assert.deepEqual(
    dimensoesUteis(1, 1, { topo: 2, base: 2, esq: 2, dir: 2, temMancha: true }),
    { largura: 0, altura: 0 },
  );
  assert.equal(porcentagemDaMancha(8, 21, margens), 50);
  assert.equal(porcentagemDaMancha(8, 21, { topo: 0, base: 0, esq: 3, dir: 2, temMancha: false }), 38);
  assert.equal(porcentagemDaMancha(30, 21, margens), 100);
  assert.equal(porcentagemDaMancha(0, 21, margens), 0);
  assert.equal(
    porcentagemDaMancha(1, 21, { topo: 0, base: 0, esq: 11, dir: 11, temMancha: true }),
    100,
  );
});

test('margens em cm a partir dos offsets e em px a partir do escala', () => {
  const m = margensEmCm(
    PX_POR_CM_CSS * 21, PX_POR_CM_CSS * 29.7,
    PX_POR_CM_CSS * 3, PX_POR_CM_CSS * 2,
    PX_POR_CM_CSS * 16, PX_POR_CM_CSS * 24.7,
  );
  assert.equal(m.temMancha, true);
  perto(m.topo, 2);
  perto(m.esq, 3);
  perto(m.dir, 2);
  perto(m.base, 3);

  const semNegativo = margensEmCm(100, 100, -10, -10, 200, 200);
  assert.deepEqual(semNegativo, { topo: 0, esq: 0, dir: 0, base: 0, temMancha: true });

  assert.deepEqual(
    margensEmPx({ topo: 2, base: 3, esq: 1.5, dir: 2.5, temMancha: true }, 10),
    { topo: 20, base: 30, esq: 15, dir: 25 },
  );
});

test('dimensões do papel e escala do px por cm', () => {
  const d = dimensoesDoPapel(PX_POR_CM_CSS * 21, PX_POR_CM_CSS * 29.7);
  perto(d.larguraCm, 21);
  perto(d.alturaCm, 29.7);
  assert.deepEqual(dimensoesDoPapel(0, 0), { larguraCm: 1, alturaCm: 1 });
  assert.equal(pxPorCmDaEscala(378, 21), 18);
});

test('ladoDaFolha só vai para a direita em página dupla à direita do centro', () => {
  const base = { modoLadoALado: true, larguraPaginas: 400, larguraFolha: 200, centroFolha: 300, centroPaginas: 200 };
  assert.equal(ladoDaFolha(base), 'dir');
  assert.equal(ladoDaFolha({ ...base, modoLadoALado: false }), 'esq');
  assert.equal(ladoDaFolha({ ...base, centroFolha: 100 }), 'esq');
  assert.equal(ladoDaFolha({ ...base, larguraPaginas: 250 }), 'esq');
});

test('chaveSvgDaFolha codifica o que força o redesenho', () => {
  assert.equal(chaveSvgDaFolha(21, 29.7, 37.8, 'esq', 'cm'), '21.00|29.70|37.80|esq|cm');
  assert.equal(chaveSvgDaFolha(21, 29.7, 37.8, 'dir', 'mm'), '21.00|29.70|37.80|dir|mm');
});

test('formatarMargem mostra o valor exato da margem, sem zeros sobrando', () => {
  assert.equal(formatarMargem(1.75, 'cm'), '1,75 cm');
  assert.equal(formatarMargem(2.5, 'cm'), '2,5 cm');
  assert.equal(formatarMargem(3, 'cm'), '3,0 cm');
  assert.equal(formatarMargem(1.75, 'mm'), '17,5 mm');
  assert.equal(formatarMargem(2.5, 'mm'), '25 mm');
});
