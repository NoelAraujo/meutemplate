// filepath: web/src/blocks/linha-do-tempo.test.mjs
// O bloco Linha do tempo: modelo puro (posições, escala, marcos), o desenho SVG
// da folha e o TikZ do `.tex` — os três têm de contar a MESMA história.

import test from 'node:test';
import assert from 'node:assert/strict';
import { instalarDomFalso } from '../test-dom.mts';

instalarDomFalso();
const {
  anoDaData, emOrdemDeData, lerEventos, lerEventosLivres, MAXIMO_DE_EVENTOS, MINIMO_DE_EVENTOS,
  modeloLinhaDoTempo, partesDaLinha, posicoesDosEventos, serializarEventos, instanteDaData, posicoesLegiveis,
  textoDosEventos,
} = await import('./linha-do-tempo.mts');
const { blocks } = await import('./registry.ts');
const { quebrarRotulo } = await import('./registry/blocos/linha-do-tempo.ts');
const { CATALOGO } = await import('./catalogo.mts');

const def = blocks['linha-do-tempo'];
const dados = (extra = {}) => ({ ...CATALOGO.find((t) => t.tipo === 'linha-do-tempo').defaults, ...extra });

test('horizontal continua em linhas abaixo com até quatro eventos por linha', () => {
  for (const quantidade of [4,5,8,12]) {
    const b = { id: 'lt', dados: dados({ eventos: Array.from({ length: quantidade }, (_,i) => `Evento ${i + 1} | ${2020 + i}`).join('\n') }) };
    const html = def.fatias(b, { numeros: new Map() })[0].html;
    const linhas = Math.ceil(quantidade / 4);
    assert.equal((html.match(/data-lt-linha="/gu) || []).length, linhas);
    assert.equal((html.match(/class="lt-ponto"/gu) || []).length, quantidade);
    assert.equal((html.match(/data-lt-continuacao=/gu) || []).length, linhas - 1);
    assert.match(html, new RegExp(`viewBox="0 0 160 ${46 + 34 * (linhas - 1)}"`, 'u'));
    const tex = def.toTeX(b, {});
    assert.equal((tex.match(/continuação alinhada à reta/gu) || []).length, linhas - 1);
    for (let i = 1; i <= quantidade; i += 1) assert.ok(tex.includes(`{Evento ${i}}`));
  }
});

// --- modelo ----------------------------------------------------------------

test('lê "Rótulo | data | marco" e devolve o mesmo texto', () => {
  assert.deepEqual(partesDaLinha('Entrega | 2026 | marco'), { rotulo: 'Entrega', data: '2026', marco: true });
  assert.deepEqual(partesDaLinha('Protótipo | 2025'), { rotulo: 'Protótipo', data: '2025', marco: false });
  assert.deepEqual(partesDaLinha('Só o nome'), { rotulo: 'Só o nome', data: '', marco: false });
  assert.deepEqual(partesDaLinha('Defesa | 12/2026 | marco'), { rotulo: 'Defesa', data: '12/2026', marco: true });
  const eventos = lerEventos('A | 2024\nB | 2025 | marco\n\n');
  assert.equal(eventos.length, 2);
  assert.equal(serializarEventos(eventos), 'A | 2024\nB | 2025 | marco');
});

test('o ano sai de qualquer data escrita por extenso', () => {
  assert.equal(anoDaData('2024'), 2024);
  assert.equal(anoDaData('mar/2025'), 2025);
  assert.equal(anoDaData('2026-03-10'), 2026);
  assert.equal(anoDaData('sem data'), null);
  assert.equal(anoDaData(''), null);
});

test('sequência distribui por igual; proporcional usa o ANO', () => {
  const eventos = [
    { rotulo: 'A', data: '2020', marco: false },
    { rotulo: 'B', data: '2021', marco: false },
    { rotulo: 'C', data: '2025', marco: false },
  ];
  assert.deepEqual(posicoesDosEventos(eventos, 'sequencia').posicoes, [0, 0.5, 1]);
  const proporcional = posicoesDosEventos(eventos, 'proporcional');
  assert.deepEqual(proporcional.posicoes, [0, 0.2, 1]);
  assert.equal(proporcional.aviso, '');
});

test('proporcional sem ano legível cai na sequência COM aviso (nunca inventa)', () => {
  const eventos = [
    { rotulo: 'A', data: '2020', marco: false },
    { rotulo: 'B', data: 'sem data', marco: false },
    { rotulo: 'C', data: '2025', marco: false },
  ];
  const resultado = posicoesDosEventos(eventos, 'proporcional');
  assert.deepEqual(resultado.posicoes, [0, 0.5, 1]);
  assert.match(resultado.aviso, /não tem data reconhecível/u);
  const mesmoAno = posicoesDosEventos(eventos.map((e) => ({ ...e, data: '2025' })), 'proporcional');
  assert.match(mesmoAno.aviso, /mesma data/u);
  assert.deepEqual(mesmoAno.posicoes, [0, 0.5, 1]);
});

test('reconhece ano, mês e dia sem descartar a precisão da data', () => {
  assert.equal(instanteDaData('2025-1'), 2025);
  assert.equal(instanteDaData('2025-2'), 2025 + 1 / 12);
  assert.equal(instanteDaData('2025-02'), instanteDaData('02/2025'));
  assert.equal(instanteDaData('2025-02-15'), instanteDaData('15/02/2025'));
  assert.equal(instanteDaData('mar/2025'), instanteDaData('2025-03'));
  assert.equal(instanteDaData('março de 2025'), instanteDaData('2025-03'));
  for (const invalida of ['2025-13', '2025-0', '2025-02-29', '31/04/2025', '2025-01-00', '2025-1 lixo', 'sem data']) {
    assert.equal(instanteDaData(invalida), null, invalida);
  }
  assert.notEqual(instanteDaData('2024-02-29'), null, 'ano bissexto');
  assert.equal(instanteDaData('1900-02-29'), null);
  assert.notEqual(instanteDaData('2000-02-29'), null);
});

test('semestres explícitos ocupam o início e o meio do ano', () => {
  assert.equal(instanteDaData('2025-S1'), 2025);
  assert.equal(instanteDaData('2025-S2'), 2025.5);
  assert.equal(instanteDaData('2025-s2'), instanteDaData('2025-07'));
  assert.equal(instanteDaData('2025-S0'), null);
  assert.equal(instanteDaData('2025-S3'), null);
  const modelo = modeloLinhaDoTempo(dados({
    eventos: 'Início | 2025-S1\nRevisão | 2025-S2\nEntrega | 2026-S1', escala: 'proporcional',
  }));
  assert.equal(modelo.aviso, '');
  assert.deepEqual(modelo.eventos.map(e => e.posicao), [0, 0.5, 1]);
});

test('horários e datas com horas preservam minutos, segundos, fuso e passagem de dia', () => {
  assert.equal(instanteDaData('08:30'), 8.5 / 24);
  assert.ok(instanteDaData('08:30:01') > instanteDaData('08:30'));
  assert.equal(anoDaData('08:30'), null);
  assert.equal(instanteDaData('2025-02-10T08:30'), instanteDaData('2025-02-10 08:30'));
  assert.equal(instanteDaData('2025-02-10T08:30-03:00'), instanteDaData('2025-02-10T11:30Z'));
  assert.equal(instanteDaData('2025-12-31T23:30-03:00'), instanteDaData('2026-01-01T02:30Z'));
  for (const invalida of ['24:00','08:60','08:30:60','2025-02-29 08:00','2025-02-10 25:00','2025-02-10T08:30+14:01']) {
    assert.equal(instanteDaData(invalida), null, invalida);
  }
  const modelo = modeloLinhaDoTempo(dados({ eventos: 'A | 08:00\nB | 08:30\nC | 10:00', escala: 'proporcional' }));
  assert.match(modelo.aviso, /sem escala temporal/u);
  assert.ok(Math.abs(modelo.eventos[1].posicao - 0.3) < 1e-9);
  const virada = modeloLinhaDoTempo(dados({ eventos: 'A | 2025-02-10 23:00\nB | 2025-02-11 01:00', escala: 'proporcional' }));
  assert.equal(virada.aviso, '');
  assert.deepEqual(virada.eventos.map(e => e.posicao), [0,1]);
  const misto = modeloLinhaDoTempo(dados({ eventos: 'A | 08:00\nB | 2025-02-10 10:00', escala: 'proporcional' }));
  assert.match(misto.aviso, /horários sem data/u);
});

test('exemplo do autor diferencia os dois protótipos e preserva os textos', () => {
  const eventos = 'Início deu bom | 2024\nProtótipo falhou | 2025-1\nProtótipo falhou novamen | 2025-2\nEntrega acabou | 2026';
  const modelo = modeloLinhaDoTempo(dados({ eventos, escala: 'proporcional' }));
  assert.match(modelo.aviso, /sem escala temporal/u);
  assert.equal(modelo.erro, '');
  assert.deepEqual(modelo.eventos.map(e => e.data), ['2024','2025-1','2025-2','2026']);
  const posicoes = modelo.eventos.map(e => e.posicao);
  assert.equal(posicoes[0], 0);
  assert.ok(posicoes[2] - posicoes[1] >= 0.2 - 1e-9);
  assert.equal(posicoes[3], 1);
  const mesmosAnos = modeloLinhaDoTempo(dados({ eventos: 'A | 2025-1\nB | 2025-2', escala: 'proporcional' }));
  assert.deepEqual(mesmosAnos.eventos.map(e => e.posicao), [0,1]);
  assert.equal(mesmosAnos.aviso, '');
});

test('eventos próximos e um evento distante recebem espaço para leitura', () => {
  const modelo = modeloLinhaDoTempo(dados({
    eventos: 'Início | 2025-02-10 23:00\nConclusão | 2025-02-11 01:00\nNovo evento | 2026',
    escala: 'proporcional',
  }));
  assert.match(modelo.aviso, /sem escala temporal/u);
  assert.ok(modelo.eventos[1].posicao - modelo.eventos[0].posicao >= 0.3 - 1e-9);
  assert.equal(modelo.eventos[2].posicao, 1);
  assert.deepEqual(posicoesLegiveis([0,0.5,1]), { posicoes: [0,0.5,1], ajustadas: false });
  const invertidos = posicoesLegiveis([1,0,0]);
  assert.deepEqual(invertidos.posicoes, [1,0,0.3]);
});

test('o modelo recusa menos de 2 e mais de 12 eventos, com mensagem objetiva', () => {
  const um = modeloLinhaDoTempo(dados({ eventos: 'Só um | 2024' }));
  assert.match(um.erro, new RegExp(`pelo menos ${MINIMO_DE_EVENTOS}`, 'u'));
  const muitos = modeloLinhaDoTempo(dados({
    eventos: Array.from({ length: MAXIMO_DE_EVENTOS + 1 }, (_, i) => `Evento ${i} | 20${20 + i}`).join('\n'),
  }));
  assert.match(muitos.erro, new RegExp(`até ${MAXIMO_DE_EVENTOS}`, 'u'));
  assert.equal(modeloLinhaDoTempo(dados()).eventos.length, 4);
});

test('os rótulos alternam de lado e o marco é por evento', () => {
  const modelo = modeloLinhaDoTempo(dados({
    eventos: 'A | 2024\nB | 2024 | marco\nC | 2025',
  }));
  assert.deepEqual(modelo.eventos.map((e) => e.acima), [false, true, false]);
  assert.deepEqual(modelo.eventos.map((e) => e.marco), [false, true, false]);
});

test('colar aceita o formato do documento, planilha e data solta', () => {
  const evento = (rotulo, data, marco = false) => ({ rotulo, data, marco });
  assert.deepEqual(lerEventosLivres([
    'Entrega | 2026 | marco', '25/02/1991\tFalha', 'Defesa\t12/2026\tmarco', '25/02/1991 Falha', '2025-02-10 08:30 — Ensaio',
    'Protótipo: mar/2025', 'Reunião às pressas', '31/02/1991 Data impossível', '',
  ].join('\n')), [
    evento('Entrega', '2026', true), evento('Falha', '25/02/1991'), evento('Defesa', '12/2026', true), evento('Falha', '25/02/1991'),
    evento('Ensaio', '2025-02-10 08:30'), evento('Protótipo', 'mar/2025'), evento('Reunião às pressas', ''),
    evento('31/02/1991 Data impossível', ''),
  ]);
});

test('o modo texto devolve os mesmos eventos, mesmo com ano no nome', () => {
  const eventos = lerEventos('Copa 2014\nEntrega | 2026 | marco\nDefesa | marco\n| 2020\n2001 no cinema');
  assert.deepEqual(lerEventosLivres(textoDosEventos(eventos)), eventos);
});

test('ordenar pelas datas só quando todas são reconhecidas e estão fora de ordem', () => {
  assert.deepEqual(emOrdemDeData(lerEventos('B | 2025\nA | mar/2024')).map((e) => e.rotulo), ['A', 'B']);
  assert.equal(emOrdemDeData(lerEventos('A | 2024\nB | 2025')), null);
  assert.equal(emOrdemDeData(lerEventos('B | 2025\nA | xx')), null);
});

test('o aviso de espaçamento pode sair da figura; o de data não reconhecida, não', () => {
  const perto = { eventos: 'A | 2020\nB | 2021\nC | 2030', escala: 'proporcional' };
  const folha = (d) => def.fatias({ id: 'lt', dados: d }, { numeros: new Map() })[0].html;
  for (const [extra, sai] of [[{}, true], [{ ocultarAviso: true }, false]]) {
    const d = dados({ ...perto, ...extra });
    assert.equal(modeloLinhaDoTempo(d).ilustrativo, true);
    assert.equal(folha(d).includes('Espaçamento ilustrativo'), sai);
    assert.equal(def.toTeX({ id: 'lt', dados: d }, {}).includes('Espaçamento ilustrativo'), sai);
  }
  assert.match(folha(dados({ eventos: 'A | 2020\nB | xx', escala: 'proporcional', ocultarAviso: true })), /data reconhecível/u);
});

test('datas à esquerda: coluna própria na folha e no .tex; sem datas, vira a vertical', () => {
  const b = { id: 'lt', dados: dados({ eventos: 'A | 25/02/1991\nB | 26/02/1991 | marco', orientacao: 'datas-a-esquerda' }) };
  const html = def.fatias(b, { numeros: new Map() })[0].html;
  assert.equal((html.match(/class="lt-data"[^>]*text-anchor="end"/gu) || []).length, 2);
  assert.equal((def.toTeX(b, {}).match(/anchor=east/gu) || []).length, 2);
  b.dados.mostrarDatas = false;
  assert.doesNotMatch(def.fatias(b, { numeros: new Map() })[0].html, /class="lt-data"/u);
  assert.doesNotMatch(def.toTeX(b, {}), /anchor=east/u);
});

test('cada evento do desenho aponta para o seu lugar na lista, mesmo reordenado', () => {
  const html = def.fatias({ id: 'lt', dados: dados({ eventos: 'E | 2025\nA | 2021\nB | 2022\nC | 2023\nD | 2024', escala: 'proporcional' }) },
    { numeros: new Map() })[0].html;
  assert.match(html, /data-lt-evento="0"><title>E — 2025/u);
  assert.match(html, /data-lt-evento="1"><title>A — 2021/u);
});

test('o .tex só usa pontas de seta que o TikZ tem sem biblioteca extra', () => {
  for (const orientacao of ['horizontal', 'vertical', 'datas-a-esquerda']) {
    const tex = def.toTeX({ id: 'lt', dados: dados({ orientacao }) }, {});
    assert.match(tex, /\\draw\[-latex,/u);
    assert.doesNotMatch(tex, /Latex\[/u);
  }
});

test('no .tex a vertical cresce com o número de eventos', () => {
  const y = (n) => Number(def.toTeX({ id: 'lt', dados: dados({ orientacao: 'vertical',
    eventos: Array.from({ length: n }, (_, i) => `E${i} | ${2000 + i}`).join('\n') }) }, {}).match(/\(0,0\) -- \(0,-([\d.]+)\)/u)[1]);
  assert.equal(y(12) - y(5), 7 * 11.5);
});

test('o rótulo quebra em duas linhas e corta com reticências', () => {
  assert.deepEqual(quebrarRotulo('Entrega final', 40), ['Entrega final']);
  const quebrado = quebrarRotulo('Entrega final do relatório consolidado', 30);
  assert.equal(quebrado.length, 2);
  assert.match(quebrado[1], /…$/u);
});

// --- folha e .tex -----------------------------------------------------------

test('a folha desenha todos os eventos, com data e círculo preenchido do marco', () => {
  const html = def.fatias({ id: 'lt1', dados: dados({
    eventos: 'Início | 2024\nProtótipo | 2025\nEntrega | 2026 | marco',
  }) }, { numeros: new Map([['lt1', 'Figura 1']]) })[0].html;
  assert.match(html, /<svg class="lt-svg"/u);
  assert.match(html, /Início/u);
  assert.match(html, /Protótipo/u);
  assert.match(html, /Entrega/u);
  assert.match(html, /2026/u);
  assert.match(html, /<circle class="lt-marco"/u, 'o marco vira círculo preenchido');
  assert.equal((html.match(/class="lt-ponto"/gu) || []).length, 2, 'os outros dois são pontos');
  assert.match(html, /role="img"/u);
  assert.match(html, /Figura 1: /u, 'a legenda usa o número do paginador');
});

test('a vertical desenha a reta para baixo, com o mesmo modelo', () => {
  const html = def.fatias({ id: 'lt1', dados: dados({ orientacao: 'vertical' }) },
    { numeros: new Map() })[0].html;
  assert.match(html, /lt-svg lt-vertical/u);
  assert.match(html, /class="lt-eixo" d="M12 8 V/u);
});

test('o .tex usa TikZ, numeração dinâmica e a etiqueta', () => {
  const tex = def.toTeX({ id: 'lt1', dados: dados({
    eventos: 'Início | 2024\nEntrega | 2026 | marco', etiqueta: 'fig:tempo', legenda: 'Linha do tempo do projeto',
  }) }, { perfil: 'artbook' });
  assert.match(tex, /\\begin\{tikzpicture\}/u);
  assert.match(tex, /\\refstepcounter\{figure\}\\label\{fig:tempo\}/u);
  assert.match(tex, /Início/u);
  assert.match(tex, /Entrega/u);
  assert.match(tex, /\\sidecaption\[Figura \\thefigure\]\{Linha do tempo do projeto\}/u);
  assert.match(tex, /fill\[black\]/u, 'o marco é círculo preenchido preenchido');
});

test('configuração inválida não gera figura quebrada', () => {
  const html = def.fatias({ id: 'lt1', dados: dados({ eventos: 'Só um | 2024' }) }, { numeros: new Map() })[0].html;
  assert.match(html, /class="lt-erro"/u);
  assert.doesNotMatch(html, /<svg class="lt-svg"/u);
  const tex = def.toTeX({ id: 'lt1', dados: dados({ eventos: 'Só um | 2024' }) }, {});
  assert.doesNotMatch(tex, /\\begin\{sidefigure\}/u);
  assert.match(tex, /não gerada/u);
});
