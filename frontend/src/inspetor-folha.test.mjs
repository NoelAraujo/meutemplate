// Inspetor da Folha de atividade: regra pura (folha dona, áreas, miniatura,
// controles), limpeza de `_area` no state e as operações de bloco da folha.
import test from 'node:test';
import assert from 'node:assert/strict';
import { instalarDomFalso } from './test-dom.mts';
instalarDomFalso();

const {
  MODELOS_FOLHA, MODELO_FOLHA,
} = await import('./blocks/folha-atividade.mts');
const {
  folhaDoBloco, areasDaFolha, svgDoModeloDaFolha,
  htmlDoSeletorDeModeloDaFolha, htmlDaAreaDaFolha,
} = await import('./ui/inspetor-folha.mts');
const { blocks } = await import('./blocks/registry.ts');
const { TIPO_BLOCO } = await import('./constants.ts');
const { iconeDoBlocoInserir } = await import('./ui/foco-inserir.ts');
const st = await import('./state.ts');

const folha = (id, dados = {}) => ({
  id, tipo: 'folha', dados: { titulo: '', subtitulo: '', modelo: 'caixas', ...dados },
});
const paragrafo = (id, texto = 'texto', extra = {}) => ({
  id, tipo: 'paragrafo', dados: { texto, ...extra },
});
const capitulo = (id, titulo = 'Capítulo') => ({ id, tipo: 'capitulo', dados: { titulo } });

test('folhaDoBloco acha a folha dona pela mesma regra do paginador', () => {
  const blocos = [
    paragrafo('p0'),
    folha('f1', { modelo: 'colunas' }),
    paragrafo('p1'),
    paragrafo('p2'),
    capitulo('cap'),
    paragrafo('p3'),
    folha('f2', { modelo: 'investigacao' }),
    paragrafo('p4'),
  ];
  assert.equal(folhaDoBloco(blocos, 'p0'), null, 'antes da primeira folha é bloco solto');
  assert.equal(folhaDoBloco(blocos, 'f1'), null, 'a própria folha não é conteúdo');
  assert.equal(folhaDoBloco(blocos, 'p1')?.id, 'f1');
  assert.equal(folhaDoBloco(blocos, 'p2')?.id, 'f1');
  assert.equal(folhaDoBloco(blocos, 'cap'), null, 'capítulo encerra a folha');
  assert.equal(folhaDoBloco(blocos, 'p3'), null, 'depois do capítulo não pertence a ninguém');
  assert.equal(folhaDoBloco(blocos, 'f2'), null);
  assert.equal(folhaDoBloco(blocos, 'p4')?.id, 'f2');
  assert.equal(folhaDoBloco(blocos, 'inexistente'), null);
  assert.equal(folhaDoBloco(blocos, null), null);
});

test('folhaDoBloco para na folha mais próxima quando há duas seguidas', () => {
  const blocos = [folha('f1'), paragrafo('p1'), folha('f2'), paragrafo('p2')];
  assert.equal(folhaDoBloco(blocos, 'p1')?.id, 'f1');
  assert.equal(folhaDoBloco(blocos, 'p2')?.id, 'f2');
});

test('areasDaFolha devolve as áreas do modelo com rótulo amigável e cai em caixas', () => {
  assert.deepEqual(areasDaFolha(folha('f', { modelo: 'colunas' })).map((a) => [a.id, a.rotulo]),
    [['a', 'Esquerda'], ['b', 'Direita']]);
  assert.deepEqual(areasDaFolha(folha('f', { modelo: 'investigacao' })).map((a) => a.rotulo),
    ['Hipótese', 'Procedimento', 'Registro', 'Conclusão']);
  assert.deepEqual(areasDaFolha(folha('f', { modelo: 'mista' })).map((a) => [a.id, a.rotulo]),
    [['a', 'Texto e lacunas'], ['b', 'Esquema ou figura'], ['c', 'Largura total']]);
  assert.deepEqual(areasDaFolha(folha('f', { modelo: 'inexistente' })).map((a) => a.id), ['a']);
  assert.deepEqual(areasDaFolha(folha('f')).map((a) => a.rotulo), ['Conteúdo']);
  assert.deepEqual(areasDaFolha(null).map((a) => a.id), ['a']);
  assert.deepEqual(areasDaFolha('leitura').map((a) => a.rotulo), ['Texto', 'Atividades']);
  assert.deepEqual(areasDaFolha(MODELOS_FOLHA.find((m) => m.id === MODELO_FOLHA.MISTA)).map((a) => a.id), ['a', 'b', 'c']);
});

test('a miniatura de cada modelo tem um retângulo SVG por área e ~40×55', () => {
  for (const modelo of MODELOS_FOLHA) {
    const svg = svgDoModeloDaFolha(modelo);
    assert.match(svg, /viewBox="0 0 40 55"/);
    assert.match(svg, /width="40" height="55"/);
    assert.match(svg, /aria-hidden="true"/);
    assert.equal((svg.match(/<rect /g) ?? []).length, modelo.areas.length, modelo.id);
    for (const area of modelo.areas) assert.match(svg, new RegExp(`data-area="${area.id}"`));
    assert.equal((svg.match(/<rect /g) ?? []).length, (svg.match(/<\/?rect/g) ?? []).length);
  }
  const investigacao = svgDoModeloDaFolha(MODELOS_FOLHA.find((m) => m.id === 'investigacao'));
  assert.equal((investigacao.match(/<rect /g) ?? []).length, 4);
  assert.equal((investigacao.match(/class="folha-modelo-area"/g) ?? []).length, 4);
});

test('o seletor de modelo da folha mostra cartões com miniatura, não um <select>', () => {
  const html = htmlDoSeletorDeModeloDaFolha(
    { label: 'Modelo da folha', dica: 'a dica' }, 'colunas',
  );
  assert.doesNotMatch(html, /<select/);
  assert.match(html, /class="modelos folha-modelos"/);
  assert.equal((html.match(/data-modelo="/g) ?? []).length, MODELOS_FOLHA.length);
  for (const modelo of MODELOS_FOLHA) {
    assert.match(html, new RegExp(`data-modelo="${modelo.id}"`));
    assert.ok(html.includes(`>${modelo.rotulo}<`), modelo.rotulo);
  }
  assert.match(html, /data-modelo="colunas" aria-pressed="true"/);
  assert.doesNotMatch(html, /data-modelo="caixas" aria-pressed="true"/);
  assert.match(html, /aria-pressed="false"/);
  assert.match(html, /<div class="insp-info-texto">a dica<\/div>/);
  // Os rótulos e as descrições vão escapados para o HTML.
  const escapado = htmlDoSeletorDeModeloDaFolha(
    { label: 'Modelo <x>', dica: '<b>' }, 'inexistente',
  );
  assert.match(escapado, /Modelo &lt;x&gt;/);
  assert.match(escapado, /data-modelo="caixas" aria-pressed="true"/, 'id inválido cai em caixas');
  assert.match(escapado, /<div class="insp-info-texto"><b><\/div>/, "a dica entra como HTML, como nos demais campos");
});

test('o controle Área da folha lista as áreas do modelo e marca a escolhida', () => {
  const dona = folha('f1', { titulo: 'Ciclo da água', modelo: 'investigacao' });
  const html = htmlDaAreaDaFolha(dona, paragrafo('p1'));
  assert.match(html, /Área da folha/);
  assert.match(html, /data-key="_area"/);
  for (const rotulo of ['Hipótese', 'Procedimento', 'Registro', 'Conclusão']) {
    assert.match(html, new RegExp(`>${rotulo}<`));
  }
  assert.match(html, /<option value="a" selected>Hipótese<\/option>/);
  assert.match(html, /Ciclo da água/);

  const htmlC = htmlDaAreaDaFolha(dona, paragrafo('p1', 'x', { _area: 'c' }));
  assert.match(htmlC, /<option value="c" selected>Registro<\/option>/);
  assert.doesNotMatch(htmlC, /value="a" selected/);

  const htmlColunas = htmlDaAreaDaFolha(folha('f2', { modelo: 'colunas' }), paragrafo('p1', 'x', { _area: 'd' }));
  assert.match(htmlColunas, /<option value="a" selected>Esquerda<\/option>/, 'área inválida cai na padrão');
  assert.match(htmlColunas, />Direita<\/option>/);
  assert.doesNotMatch(htmlColunas, />Registro</, 'não oferece área de outro modelo');
});

test('o resumo do bloco folha é o título, com o rótulo de fallback e o ícone próprio', () => {
  assert.equal(blocks.folha.label, 'Folha de atividade');
  assert.equal(blocks.folha.resumo({ id: 'f', tipo: 'folha', dados: { titulo: 'Ciclo da água' } }), 'Ciclo da água');
  assert.equal(blocks.folha.resumo({ id: 'f', tipo: 'folha', dados: { titulo: '  ' } }), 'Folha de atividade');
  assert.equal(blocks.folha.resumo({ id: 'f', tipo: 'folha', dados: {} }), 'Folha de atividade');
  assert.equal(blocks.folha.foraDoFluxo, undefined, 'a folha corre no fluxo e entra na estrutura');
  assert.equal(blocks[TIPO_BLOCO.FOLHA], blocks.folha);
  const iconeFolha = iconeDoBlocoInserir('folha');
  const iconeParagrafo = iconeDoBlocoInserir('paragrafo');
  assert.match(iconeFolha, /<rect/);
  assert.notEqual(iconeFolha, iconeParagrafo, 'a folha tem ícone próprio na paleta');
});

test('state: _area vazio sai do bloco, como _papel e _grupo', () => {
  st.carregarDocumento({
    blocks: [folha('f1'), paragrafo('p1')],
    estilo: { id: 'artbook', versao: 1 },
  });
  assert.equal(st.updateDados('p1', '_area', ''), true);
  assert.equal('_area' in st.blocoPorId('p1').dados, false);
  assert.equal(st.updateDados('p1', '_area', 'b'), true);
  assert.equal(st.blocoPorId('p1').dados._area, 'b');
  assert.equal(st.updateDados('p1', '_area', '   '), true);
  assert.equal('_area' in st.blocoPorId('p1').dados, false);
  // Fora de qualquer folha, vazio também não vira dado.
  st.carregarDocumento({
    blocks: [paragrafo('solta')],
    estilo: { id: 'artbook', versao: 1 },
  });
  st.updateDados('solta', '_area', '');
  assert.equal('_area' in st.blocoPorId('solta').dados, false);
});

test('state: no modelo de área única, _area "a" é a padrão e é removido; em duas áreas, fica', () => {
  st.carregarDocumento({
    blocks: [
      folha('f1', { modelo: 'caixas' }), paragrafo('p1'),
      folha('f2', { modelo: 'colunas' }), paragrafo('p2'),
      paragrafo('solta'),
    ],
    estilo: { id: 'artbook', versao: 1 },
  });
  st.updateDados('p1', '_area', 'a');
  assert.equal('_area' in st.blocoPorId('p1').dados, false, 'caixas só tem a área a');
  st.updateDados('p1', '_area', 'b');
  assert.equal(st.blocoPorId('p1').dados._area, 'b', 'valor não vazio fica guardado');
  st.updateDados('p2', '_area', 'a');
  assert.equal(st.blocoPorId('p2').dados._area, 'a', 'em duas colunas, escolher a é escolha');
  st.updateDados('p2', '_area', 'b');
  assert.equal(st.blocoPorId('p2').dados._area, 'b');
  st.updateDados('p2', '_area', '');
  assert.equal('_area' in st.blocoPorId('p2').dados, false);
  // Fora de folha, não há "modelo de área única" para normalizar: 'a' fica.
  st.updateDados('solta', '_area', 'a');
  assert.equal(st.blocoPorId('solta').dados._area, 'a');
});

const ids = (blocos) => blocos.map((b) => b.id);
const semIdsRepetidos = (blocos) => {
  const lista = ids(blocos);
  assert.equal(new Set(lista).size, lista.length, `IDs repetidos: ${lista.join(', ')}`);
};

test('state: duplicar, mover, apagar e desfazer a folha preserva os IDs e o conteúdo', () => {
  const documento = () => [
    folha('f1', { titulo: 'Primeira' }),
    paragrafo('p1', 'um'),
    paragrafo('p2', 'dois'),
    folha('f2', { titulo: 'Segunda', modelo: 'colunas' }),
    paragrafo('p3', 'três'),
  ];
  st.carregarDocumento({ blocks: documento(), estilo: { id: 'artbook', versao: 1 } });

  // Duplicar: só a folha ganha cópia com ID novo; o conteúdo não é duplicado.
  st.duplicateBlock('f1');
  assert.equal(st.doc.blocks.length, 6);
  semIdsRepetidos(st.doc.blocks);
  assert.deepEqual(ids(st.doc.blocks).filter((id) => id.startsWith('p')), ['p1', 'p2', 'p3']);
  assert.equal(st.doc.blocks.filter((b) => b.tipo === 'folha').length, 3);
  assert.equal(st.doc.blocks[0].id, 'f1');
  assert.notEqual(st.doc.blocks[1].id, 'f1');
  assert.deepEqual(st.doc.blocks[1].dados, st.doc.blocks[0].dados);
  assert.ok(st.undo());
  assert.deepEqual(ids(st.doc.blocks), ['f1', 'p1', 'p2', 'f2', 'p3']);
  semIdsRepetidos(st.doc.blocks);

  // Mover: a ordem muda, nenhum ID some ou se repete.
  st.moveBlock('f1', 1);
  assert.deepEqual(ids(st.doc.blocks), ['p1', 'f1', 'p2', 'f2', 'p3']);
  semIdsRepetidos(st.doc.blocks);
  assert.deepEqual(st.doc.blocks.filter((b) => b.tipo === 'paragrafo').map((b) => b.id), ['p1', 'p2', 'p3']);
  assert.ok(st.undo());
  assert.deepEqual(ids(st.doc.blocks), ['f1', 'p1', 'p2', 'f2', 'p3']);

  // Apagar: os blocos de conteúdo continuam no documento, agora soltos.
  st.removeBlock('f1');
  assert.deepEqual(ids(st.doc.blocks), ['p1', 'p2', 'f2', 'p3']);
  semIdsRepetidos(st.doc.blocks);
  assert.equal(st.blocoPorId('p1')?.dados.texto, 'um');
  assert.equal(st.blocoPorId('p2')?.dados.texto, 'dois');
  assert.equal(folhaDoBloco(st.doc.blocks, 'p1'), null, 'p1 vira bloco solto');
  assert.equal(folhaDoBloco(st.doc.blocks, 'p2'), null, 'p2 vira bloco solto');
  assert.equal(folhaDoBloco(st.doc.blocks, 'p3')?.id, 'f2', 'o que estava na outra folha continua nela');

  // Desfazer devolve a folha, na ordem, sem ID repetido nem conteúdo perdido.
  assert.ok(st.undo());
  assert.deepEqual(ids(st.doc.blocks), ['f1', 'p1', 'p2', 'f2', 'p3']);
  semIdsRepetidos(st.doc.blocks);
  assert.equal(folhaDoBloco(st.doc.blocks, 'p1')?.id, 'f1');
  assert.equal(st.blocoPorId('p1')?.dados.texto, 'um');
});

test('state: desfazer e refazer a exclusão da folha voltam ao mesmo documento', () => {
  st.carregarDocumento({
    blocks: [folha('f1', { titulo: 'A' }), paragrafo('p1'), paragrafo('p2')],
    estilo: { id: 'artbook', versao: 1 },
  });
  st.removeBlock('f1');
  assert.deepEqual(ids(st.doc.blocks), ['p1', 'p2']);
  assert.ok(st.undo());
  assert.deepEqual(ids(st.doc.blocks), ['f1', 'p1', 'p2']);
  assert.equal(st.blocoPorId('f1')?.dados.titulo, 'A');
  assert.ok(st.redo());
  assert.deepEqual(ids(st.doc.blocks), ['p1', 'p2']);
  semIdsRepetidos(st.doc.blocks);
});
