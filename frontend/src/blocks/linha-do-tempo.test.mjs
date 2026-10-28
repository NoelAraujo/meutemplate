// filepath: web/src/blocks/linha-do-tempo.test.mjs
// O bloco Linha do tempo: modelo puro (posições, escala, marcos), o desenho SVG
// da folha e o TikZ do `.tex` — os três têm de contar a MESMA história.

import test from 'node:test';
import assert from 'node:assert/strict';
import { instalarDomFalso } from '../test-dom.mts';

instalarDomFalso();
const {
  adicionarEvento, alternarMarco, anoDaData, lerEventos, MAXIMO_DE_EVENTOS, MINIMO_DE_EVENTOS,
  modeloLinhaDoTempo, moverEvento, partesDaLinha, posicoesDosEventos, removerEvento, renomearEvento,
  serializarEventos, instanteDaData, posicoesLegiveis,
} = await import('./linha-do-tempo.mts');
const { blocks } = await import('./registry.ts');
const { htmlDasFerramentas, quebrarRotulo } = await import('./registry/blocos/linha-do-tempo.ts');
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

test('editar eventos: acrescentar, remover, mover, renomear e virar marco', () => {
  const base = dados({ eventos: 'A | 2024\nB | 2025' });
  const comTerceiro = adicionarEvento(base);
  assert.equal(comTerceiro, 'A | 2024\nB | 2025\nNovo evento | 2026');
  // As funções recebem o `dados` do bloco e devolvem o NOVO texto de `eventos`.
  const tres = { ...base, eventos: comTerceiro };
  assert.equal(removerEvento(base, 0), null, 'com 2 eventos não dá para remover');
  assert.equal(removerEvento(tres, 0), 'B | 2025\nNovo evento | 2026');
  assert.equal(moverEvento(tres, 0, 'descer'), 'B | 2025\nA | 2024\nNovo evento | 2026');
  assert.equal(moverEvento(tres, 0, 'subir'), null);
  assert.equal(renomearEvento(tres, 1, '  Renomeado  '), 'A | 2024\nRenomeado | 2025\nNovo evento | 2026');
  assert.equal(renomearEvento(tres, 1, '   '), null, 'rótulo vazio não apaga o evento');
  assert.equal(alternarMarco(tres, 0), 'A | 2024 | marco\nB | 2025\nNovo evento | 2026');
  assert.equal(adicionarEvento(dados({ eventos: Array.from({ length: MAXIMO_DE_EVENTOS }, (_, i) => `E${i}`).join('\n') })), null);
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

test('a barra de edição vive no card (fora da folha) e desabilita o que não cabe', () => {
  const bloco = { id: 'lt1', dados: dados({ eventos: 'A | 2024\nB | 2025' }) };
  // A FOLHA não leva a barra: só o desenho e a legenda (igual à impressão).
  const folha = def.fatias(bloco, { numeros: new Map() })[0].html;
  assert.doesNotMatch(folha, /data-lt-act=/u);
  assert.match(folha, /<svg class="lt-svg"/u);
  // A barra e a lista são o conteúdo do card flutuante.
  const html = htmlDasFerramentas(bloco, modeloLinhaDoTempo(bloco.dados));
  assert.match(html, /data-lt-act="adicionar"/u);
  assert.match(html, /data-evento-rotulo="0"/u);
  assert.match(html, /data-evento-rotulo="1"/u);
  // Com dois eventos, remover fica desabilitado (o mínimo é 2).
  assert.match(html, /data-lt-act="remover" data-lt-indice="0" aria-label="Remover evento" disabled/u);
  assert.match(html, /data-lt-act="subir" data-lt-indice="0" aria-label="Mover evento para cima" disabled/u);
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
