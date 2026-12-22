// Errata no TCC UNIP — guia de normalização 3.2.1.3: "Lista das folhas e
// linhas em que ocorrem erros, seguidas das devidas correções. Deve ser
// inserida logo após a folha de rosto."
import test from 'node:test';
import assert from 'node:assert/strict';
import { instalarDomFalso } from '../test-dom.mts';
instalarDomFalso();
const { gerarPaginasPretextuaisUnip } = await import('./pretextuais-unip.mts');

test('errata é opcional e nasce desligada', () => {
  const paginas = gerarPaginasPretextuaisUnip({ blocks: [], dados: {} });
  assert.equal(paginas.some((p) => p.id === 'errata'), false);
});

test('errata entra logo depois da ficha catalográfica (verso da folha de rosto)', () => {
  const paginas = gerarPaginasPretextuaisUnip({
    blocks: [], dados: { temErrata: true, errata: 'Folha 12, linha 4 — leia-se "assim"' },
  });
  const ids = paginas.map((p) => p.id);
  assert.equal(ids[ids.indexOf('ficha-catalografica') + 1], 'errata');
  assert.equal(ids[ids.indexOf('errata') + 1], 'folha-de-aprovacao');
});

test('errata lista a localização do erro e a correção, em duas colunas editáveis', () => {
  const pagina = gerarPaginasPretextuaisUnip({
    blocks: [], dados: { temErrata: true, errata: 'Folha 12, linha 4 — leia-se "assim"' },
  }).find((p) => p.id === 'errata');
  const html = pagina.paginaEspecial.html;
  assert.match(html, /ERRATA/);
  assert.match(html, /Folha 12, linha 4/);
  assert.match(html, /leia-se &quot;assim&quot;/);
  assert.match(html, /data-campo="errata\.0\.codigo"/);
  assert.match(html, /data-campo="errata\.0\.descricao"/);
});

// O template oficial da UNIP compila as listas com o indicativo em COLUNA, o
// pontilhado e a página à direita (`\cftdotfill` no `configurações.tex`, l.51).
// O gerador emitia `<span>`/`<i>`/`<b>` sem classe nenhuma: o `tcc-unip.css` já
// estilizava `.unip-lista-numero` / `.unip-pontilhado` / `.unip-lista-pagina` e
// nenhuma delas valia — as listas saíam SEM pontilhado.
test('as listas e o sumário da UNIP saem com as classes medidas no template', () => {
  const paginas = gerarPaginasPretextuaisUnip({
    id: 'pre',
    blocks: [
      { id: 'c1', tipo: 'capitulo', dados: { numero: '1', titulo: 'Introdução' } },
      { id: 'f1', tipo: 'figura', dados: { legenda: 'Pikachu na Turquia' } },
      { id: 't1', tipo: 'tabela', dados: { legenda: 'Comparativo de desempenho' } },
    ],
    numeros: new Map([['c1', '1'], ['f1', 'Figura 1'], ['t1', 'Tabela 1']]),
    dados: { autores: ['A'], temListaFiguras: true, temListaTabelas: true },
  });
  const html = (id) => paginas.find((p) => p.id === id).paginaEspecial.html;

  // O título da lista é o `\cftloftitlefont`: negrito e centrado.
  assert.match(html('lista-de-ilustracoes'), /<h1 class="unip-lista-titulo">LISTA DE ILUSTRAÇÕES<\/h1>/);
  // Listas de ilustrações/tabelas como o guia (p.26): na margem, sem pontilhado
  // (o CSS de `unip-lista-ilustracoes`); o sumário (p.28) tem o seu.
  assert.match(html('lista-de-ilustracoes'), /<ul class="unip-lista unip-lista-ilustracoes">/);
  assert.match(html('lista-de-tabelas'), /<ul class="unip-lista unip-lista-ilustracoes">/);
  assert.match(html('sumario'), /<ul class="unip-lista unip-lista-sumario">/);
  // O indicativo vai para a COLUNA, separado do texto — na lista ("Figura 1 –",
  // com travessão, como o guia) e no sumário ("1").
  assert.match(html('lista-de-ilustracoes'),
    /<span class="unip-lista-numero">Figura 1 –<\/span><span class="unip-lista-texto">Pikachu na Turquia<\/span>/);
  assert.match(html('lista-de-tabelas'), /<span class="unip-lista-numero">Tabela 1 –<\/span>/);
  assert.match(html('sumario'),
    /<span class="unip-lista-numero">1<\/span><span class="unip-lista-texto">Introdução<\/span>/);
  // O pontilhado e o gancho da página, nas duas.
  for (const id of ['lista-de-ilustracoes', 'lista-de-tabelas', 'sumario']) {
    assert.match(html(id), /<i class="unip-pontilhado" aria-hidden="true"><\/i>/);
    assert.match(html(id), /<b class="unip-lista-pagina" data-ref-page="/);
  }
  // Entrada sem indicativo (REFERÊNCIAS) não inventa coluna vazia.
  const comRef = gerarPaginasPretextuaisUnip({
    id: 'pre', blocks: [{ id: 'c1', tipo: 'capitulo', dados: { titulo: 'Introdução' } }],
    numeros: new Map([['c1', '1']]), dados: { autores: ['A'] },
  });
  const sumario = comRef.find((p) => p.id === 'sumario').paginaEspecial.html;
  assert.match(sumario, /<li data-ref-id="__referencias"><span class="unip-lista-texto">REFERÊNCIAS<\/span>/);
});

// Guia UNIP 3.2.1.14: o sumário começa no anverso e, se não couber, conclui
// no verso — sem cortar a última linha na borda da folha.
test('sumário longo continua na folha seguinte, sem forçar outro anverso', () => {
  const blocks = Array.from({ length: 40 }, (_, i) => ({
    id: `s${i}`, tipo: 'secao', dados: { titulo: `Seção ${i}` },
  }));
  const numeros = new Map(blocks.map((b, i) => [b.id, `1.${i + 1}`]));
  const paginas = gerarPaginasPretextuaisUnip({
    blocks, numeros, dados: { autores: ['A'] }, temReferencias: false,
  });
  const sumarios = paginas.filter((p) => p.id === 'sumario' || p.id.startsWith('sumario-'));
  assert.equal(sumarios.length, 2);
  assert.equal(sumarios[0].paginaEspecial.paridadeAlvo, 'impar');
  assert.equal(sumarios[1].paginaEspecial.paridadeAlvo, 'qualquer');
  assert.match(sumarios[0].paginaEspecial.html, /<h1 class="unip-lista-titulo">SUMÁRIO<\/h1>/);
  assert.equal(sumarios[1].paginaEspecial.html.includes('SUMÁRIO'), false);
  assert.match(sumarios[0].paginaEspecial.html, /Seção 0/);
  assert.equal(sumarios[0].paginaEspecial.html.includes('Seção 28'), false);
  assert.match(sumarios[1].paginaEspecial.html, /Seção 28/);
  assert.match(sumarios[1].paginaEspecial.html, /Seção 39/);
});

test('siglas e símbolos são vivos e só leitura, sem "(opcional)"', () => {
  const blocks = [{ id: 'c1', tipo: 'capitulo', dados: { titulo: 'Intro', texto: 'A API (Application Programming Interface) é usada.' } }];
  const paginas = gerarPaginasPretextuaisUnip({
    id: 'b', blocks, dados: { temSiglas: true, temSimbolos: true, siglas: 'XYZ — legado' },
  });
  const siglas = paginas.find((p) => p.id === 'lista-de-siglas').paginaEspecial.html;
  assert.doesNotMatch(siglas, /contenteditable|opcional|Adicionar/);
  const simbolos = paginas.find((p) => p.id === 'lista-de-simbolos').paginaEspecial.html;
  assert.doesNotMatch(simbolos, /contenteditable|opcional/);
});

test('resumo e abstract renderizam *itálico* e levam as palavras-chave na folha', () => {
  const paginas = gerarPaginasPretextuaisUnip({
    blocks: [], dados: { resumo: 'Um *software* novo.', abstract: 'A *layout* test.', palavrasChave: 'a; b' },
  });
  const resumo = paginas.find((p) => p.id === 'resumo').paginaEspecial.html;
  assert.match(resumo, /<em>software<\/em>/);
  assert.doesNotMatch(resumo, /\*software\*/);
  assert.match(resumo, /Palavras-chave/);
  assert.doesNotMatch(resumo, /data-parte-pretextual/);
  assert.match(paginas.find((p) => p.id === 'abstract').paginaEspecial.html, /<em>layout<\/em>/);
});
