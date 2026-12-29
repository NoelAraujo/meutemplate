// filepath: web/src/ui/inspetor-campos.test.mjs
//
// Caracterização dos construtores de HTML do inspetor: o HTML exato que sai
// de cada campo, modelo, célula de prancha e da configuração do gráfico. O
// módulo é puro e roda no Node; o DOM e os eventos continuam no inspetor.
import test from 'node:test';
import assert from 'node:assert/strict';

import { MODELOS, modeloPorId } from '../blocks/prancha.mts';
import {
  ajudaEtiquetas,
  avisoDoModeloDaPrancha,
  campoColuna,
  campoHTML,
  campoModelos,
  camposDaCelula,
  camposDoFormulario,
  desenhoDoModelo,
  gruposAbertosConhecidos,
  htmlDaCelula,
  htmlDaConfiguracaoGrafico,
  rotuloDoCampo,
  usaUmaColuna,
} from './inspetor-campos.mts';

const CARTAO = {
  html: (caminho, campo) => '<CARD campo="' + campo + '" caminho="' + caminho + '">',
};
const CONTEXTO = { cartaoDeImagem: CARTAO };
const ARTBOOK = {
  perfil: { id: 'artbook', composicao: 'duas-colunas' },
  material: { somenteExercicios: false, layout: 'uma-coluna' },
  estiloId: 'artbook',
};
const DEF_PRANCHA = {
  label: 'Prancha',
  fields: [
    { key: 'recorte', label: 'Recorte', tipo: 'alternancia' },
    { key: 'vao', label: 'Vão', tipo: 'texto' },
    { key: 'texto', label: 'Texto', tipo: 'texto' },
  ],
  camposCelula: {
    figura: [
      { key: 'etiqueta', label: 'Etiqueta', tipo: 'texto' },
      { key: 'legendaFigura', label: 'Legenda', tipo: 'texto' },
      { key: 'imagem', label: 'Imagem', tipo: 'arquivo' },
      { key: 'equacaoLatex', label: 'LaTeX', tipo: 'area' },
      { key: 'inlineTexto', label: 'Inline', tipo: 'texto', inline: true },
    ],
    codigo: [{ key: 'linguagem', label: 'Linguagem', tipo: 'texto' }],
  },
};
const PRANCHA_IMAGEM = {
  id: 'p',
  tipo: 'prancha',
  dados: {
    modelo: 'grade-2x2',
    linhas: [{ id: 'l1', figura: { tipo: 'imagem', imagem: 'imagens/f.png' } }],
  },
};

// ---------------------------------------------------------------------------
// Rótulos e campos
// ---------------------------------------------------------------------------

test('rotuloDoCampo escapa o texto e troca a dica pelo "i"', () => {
  assert.equal(rotuloDoCampo({ key: 'titulo', label: 'Título <x>', tipo: 'texto' }),
    '<label>Título &lt;x&gt;</label>');
  assert.equal(rotuloDoCampo({ key: 'titulo', label: 'Título', tipo: 'texto', dica: 'Ajuda <b>sim</b>' }),
    '<div class="rotulo-com-info"><label>Título</label>'
    + '<details class="insp-info"><summary aria-label="O que é isto?" title="O que é isto?">i</summary>'
    + '<div class="insp-info-texto">Ajuda <b>sim</b></div></details></div>');
});

test('campoHTML: texto, área, escolha e alternância preservam o HTML de cada tipo', () => {
  assert.equal(
    campoHTML({ key: 'titulo', label: 'Título', tipo: 'texto' }, 'Oi <b>', CONTEXTO),
    '<div class="campo"><label>Título</label><input type="text" data-key="titulo" value="Oi &lt;b&gt;"></div>',
  );
  assert.equal(
    campoHTML({ key: 'texto', label: 'Texto', tipo: 'area' }, 'a\nb', CONTEXTO),
    '<div class="campo"><label>Texto</label><textarea data-key="texto" rows="4">a\nb</textarea></div>',
  );
  assert.equal(
    campoHTML({ key: 'texto', label: 'Texto', tipo: 'area' }, Array(30).fill('x').join('\n'), CONTEXTO),
    '<div class="campo"><label>Texto</label><textarea data-key="texto" rows="24">'
    + Array(30).fill('x').join('\n') + '</textarea></div>',
  );
  assert.equal(
    campoHTML({
      key: 'tema', label: 'Tema', tipo: 'escolha',
      opcoes: [['claro', 'Claro'], ['escuro', 'Escuro']],
    }, 'escuro', CONTEXTO),
    '<div class="campo"><label>Tema</label><select class="campo" data-key="tema">'
    + '<option value="claro">Claro</option><option value="escuro" selected>Escuro</option></select></div>',
  );
  assert.equal(
    campoHTML({ key: 'listrada', label: 'Listrada', tipo: 'alternancia' }, true, CONTEXTO),
    '<div class="campo campo-com-info"><label class="campo-opcao">'
    + '<input type="checkbox" data-key="listrada" checked> Listrada</label></div>',
  );
  assert.equal(
    campoHTML({ key: 'listrada', label: 'Listrada', tipo: 'alternancia' }, false, CONTEXTO),
    '<div class="campo campo-com-info"><label class="campo-opcao">'
    + '<input type="checkbox" data-key="listrada"> Listrada</label></div>',
  );
  // O cabeçalho nasce LIGADO (v ausente), ao contrário das demais alternâncias.
  assert.equal(
    campoHTML({ key: 'cabecalho', label: 'Cabeçalho', tipo: 'alternancia' }, undefined, CONTEXTO),
    '<div class="campo campo-com-info"><label class="campo-opcao">'
    + '<input type="checkbox" data-key="cabecalho" checked> Cabeçalho</label></div>',
  );
  assert.equal(
    campoHTML({ key: 'x', label: 'X', tipo: 'alternancia', dica: 'Dica' }, false, CONTEXTO),
    '<div class="campo campo-com-info"><label class="campo-opcao">'
    + '<input type="checkbox" data-key="x"> X</label>'
    + '<details class="insp-info"><summary aria-label="O que é isto?" title="O que é isto?">i</summary>'
    + '<div class="insp-info-texto">Dica</div></details></div>',
  );
});

test('campoHTML: arquivo usa o cartão de imagem e o rótulo do TikZ conforme o caminho', () => {
  assert.equal(
    campoHTML({ key: 'imagem', label: 'Imagem', tipo: 'arquivo' }, '', CONTEXTO),
    '<div class="campo"><label>Imagem</label>'
    + '<button type="button" data-upload-select="imagem">Escolher imagem</button>'
    + '<button type="button" data-tikz="imagem">Criar / editar TikZ</button>'
    + '<input type="file" accept="image/*" hidden data-upload-key="imagem"></div>',
  );
  assert.equal(
    campoHTML({ key: 'imagem', label: 'Imagem', tipo: 'arquivo' }, 'imagens/f.png', CONTEXTO,
      'linhas.l1.figura.imagem'),
    '<div class="campo"><label>Imagem</label>'
    + '<CARD campo="linhas.l1.figura.imagem" caminho="imagens/f.png">'
    + '<button type="button" data-tikz="linhas.l1.figura.imagem">Compilar TikZ e inserir na subfigura</button>'
    + '<input type="file" accept="image/*" hidden data-upload-key="linhas.l1.figura.imagem">'
    + '<div class="ajuda">imagens/f.png</div></div>',
  );
});

test('campoHTML: faixa converte fração em porcentagem, limita e usa o máximo como padrão', () => {
  const faixa = { key: 'figuraLargura', label: 'Largura', tipo: 'faixa', min: 10, max: 100, passo: 5 };
  assert.equal(
    campoHTML(faixa, 0.5, CONTEXTO),
    '<div class="campo"><label>Largura</label><div class="controle-faixa-numero" data-faixa-pareada>'
    + '<input type="range" min="10" max="100" step="5" value="50" data-key="figuraLargura" aria-label="Ajustar Largura">'
    + '<div class="controle-faixa-numero-valor">'
    + '<input type="number" min="10" max="100" step="5" value="50" data-key="figuraLargura" aria-label="Digitar Largura">'
    + '<span aria-hidden="true">%</span></div></div></div>',
  );
  assert.match(campoHTML(faixa, 150, CONTEXTO), /value="100" data-key="figuraLargura"/);
  assert.match(campoHTML(faixa, '', CONTEXTO), /value="100" data-key="figuraLargura"/);
  assert.match(campoHTML({ key: 'f', label: 'F', tipo: 'faixa' }, '0,25', CONTEXTO),
    /<input type="range" min="1" max="100" step="1" value="25"/);
});

test('campoModelos lista todos os modelos e marca só o atual', () => {
  const html = campoModelos({ key: 'modelo', label: 'Modelo', tipo: 'modelos' }, 'grade-2x2');
  assert.equal((html.match(/data-modelo="/g) ?? []).length, MODELOS.length);
  assert.equal((html.match(/aria-pressed="true"/g) ?? []).length, 1);
  assert.match(html, /data-modelo="grade-2x2" aria-pressed="true" title="Grade 2×2"/);
  assert.ok(html.includes(desenhoDoModelo(modeloPorId('grade-2x2'))));
  assert.match(html, /<label>Modelo<\/label>/);
  // Id desconhecido cai no Livre.
  assert.match(campoModelos({ key: 'modelo', label: 'Modelo', tipo: 'modelos' }, 'sumiu'),
    /data-modelo="livre" aria-pressed="true"/);
  assert.equal(campoHTML({ key: 'modelo', label: 'Modelo', tipo: 'modelos' }, 'grade-2x2', CONTEXTO),
    html);
});

test('desenhoDoModelo desenha a grade, as colunas, a dobra e o livre', () => {
  const desenho = (id) => desenhoDoModelo(modeloPorId(id));
  assert.equal(desenho('grade-2x2'),
    '<span class="modelo-desenho md-grade">'
    + '<span class="md-grupo"><span class="md-celula" style="flex:6"></span><span class="md-celula" style="flex:6"></span></span>'
    + '<span class="md-grupo"><span class="md-celula" style="flex:6"></span><span class="md-celula" style="flex:6"></span></span>'
    + '</span>');
  assert.equal(desenho('faixas'),
    '<span class="modelo-desenho md-grade">'
    + '<span class="md-grupo"><span class="md-celula" style="flex:12"></span></span>'
    + '<span class="md-grupo"><span class="md-celula" style="flex:12"></span></span>'
    + '</span>');
  assert.equal(desenho('mosaico'),
    '<span class="modelo-desenho md-colunas">'
    + '<span class="md-grupo" style="flex:8"><span class="md-celula" style="flex:1"></span></span>'
    + '<span class="md-grupo" style="flex:4"><span class="md-celula" style="flex:1"></span><span class="md-celula" style="flex:1"></span></span>'
    + '</span>');
  assert.equal(desenho('dobra'),
    '<span class="modelo-desenho md-dobra">'
    + '<span class="md-grupo"><span class="md-celula" style="flex:1"></span></span>'
    + '<span class="md-grupo"><span class="md-celula" style="flex:1"></span></span>'
    + '</span>');
  assert.equal(desenho('livre'),
    '<span class="modelo-desenho md-livre">'
    + '<span class="md-grupo"><span class="md-celula" style="flex:1"></span></span>'
    + '<span class="md-grupo"><span class="md-celula" style="flex:1"></span><span class="md-celula" style="flex:1"></span></span>'
    + '</span>');
});

// ---------------------------------------------------------------------------
// Coluna e formulário
// ---------------------------------------------------------------------------

test('usaUmaColuna decide pelo perfil e pelo layout do material', () => {
  const exercicios = { somenteExercicios: true, layout: 'uma-coluna' };
  const texto = { somenteExercicios: false, layout: 'uma-coluna' };
  assert.equal(usaUmaColuna({ perfil: { id: 'artbook', composicao: 'duas-colunas' }, material: exercicios }), true);
  assert.equal(usaUmaColuna({
    perfil: { id: 'artbook', composicao: 'duas-colunas' },
    material: { somenteExercicios: true, layout: 'duas-colunas' },
  }), false);
  assert.equal(usaUmaColuna({ perfil: { id: 'artbook', composicao: 'duas-colunas' }, material: texto }), false);
  assert.equal(usaUmaColuna({ perfil: { id: 'outro', composicao: 'uma-coluna' }, material: texto }), true);
  assert.equal(usaUmaColuna({ perfil: null, material: texto }), true);
});

test('campoColuna só aparece quando a coluna pode mudar, com os rótulos do perfil', () => {
  const def = { label: 'x', colunaPadrao: 'texto' };
  const bloco = { id: 'b', tipo: 'paragrafo', dados: {} };
  assert.equal(campoColuna(def, bloco, ARTBOOK), '');
  const exercicio = campoColuna({ ...def, trocaColuna: true },
    { ...bloco, coluna: 'nota' },
    {
      perfil: { id: 'artbook', composicao: 'duas-colunas' },
      material: { somenteExercicios: true, layout: 'duas-colunas' },
      estiloId: 'artbook',
    });
  assert.equal(exercicio,
    '<div class="campo"><label>Coluna do exercício</label><div class="colunas">'
    + '<button data-coluna="texto" aria-pressed="false">esquerda</button>'
    + '<button data-coluna="nota" aria-pressed="true">direita</button>'
    + '</div></div>');
  assert.equal(campoColuna(def, bloco, {
    perfil: { id: 'pagina-limpa', composicao: 'duas-colunas', colunasLivres: true },
    material: { somenteExercicios: false, layout: 'uma-coluna' },
    estiloId: 'pagina-limpa',
  }),
  '<div class="campo"><label>Coluna</label><div class="colunas">'
  + '<button data-coluna="texto" aria-pressed="true">esquerda</button>'
  + '<button data-coluna="nota" aria-pressed="false">direita</button>'
  + '</div></div>');
  assert.equal(campoColuna({ label: 'x', colunaPadrao: 'nota', trocaColuna: true }, bloco, ARTBOOK),
    '<div class="campo"><label>Coluna</label><div class="colunas">'
    + '<button data-coluna="texto" aria-pressed="false">texto principal</button>'
    + '<button data-coluna="nota" aria-pressed="true">notas laterais</button>'
    + '</div></div>');
  assert.equal(campoColuna({ label: 'x', colunaPadrao: 'texto', trocaColuna: true }, bloco, {
    perfil: { id: 'tg-ita', composicao: 'uma-coluna' },
    material: { somenteExercicios: false, layout: 'uma-coluna' },
    estiloId: 'tg-ita',
  }), '');
});

test('camposDoFormulario tira os inline e recorta listrada, recorte e vão', () => {
  const def = {
    fields: () => [
      { key: 'titulo', label: 'Título', tipo: 'texto' },
      { key: 'inline', label: 'Inline', tipo: 'texto', inline: true },
      { key: 'listrada', label: 'Listrada', tipo: 'alternancia' },
    ],
  };
  const tabela = { id: 'b', tipo: 'tabela', dados: {} };
  const normal = camposDoFormulario(tabela, def, ARTBOOK);
  assert.deepEqual(normal.campos.map((f) => f.key), ['titulo', 'listrada']);
  assert.equal(normal.temInline, true);
  assert.equal(normal.figuraComposta, null);
  assert.deepEqual(camposDoFormulario(tabela, def, {
    perfil: { id: 'artbook', composicao: 'duas-colunas' },
    material: { somenteExercicios: true, layout: 'uma-coluna' },
    estiloId: 'artbook',
  }).campos.map((f) => f.key), ['titulo']);

  const grade = camposDoFormulario(
    { id: 'p', tipo: 'prancha', dados: { modelo: 'grade-2x2' } }, DEF_PRANCHA, ARTBOOK);
  assert.deepEqual(grade.campos.map((f) => f.key), ['recorte', 'vao', 'texto']);
  assert.equal(grade.temInline, true);
  assert.equal(grade.figuraComposta, false);
  const livre = camposDoFormulario(
    { id: 'p', tipo: 'prancha', dados: { modelo: 'livre' } }, DEF_PRANCHA, ARTBOOK);
  assert.deepEqual(livre.campos.map((f) => f.key), ['texto']);

  // Num perfil acadêmico a prancha vira "figura composta": o formulário é só o título.
  const composta = camposDoFormulario(
    { id: 'p', tipo: 'prancha', dados: { modelo: 'grade-2x2' } }, DEF_PRANCHA, {
      perfil: { id: 'tg-ita', composicao: 'uma-coluna' },
      material: { somenteExercicios: false, layout: 'uma-coluna' },
      estiloId: 'tg-ita',
    });
  assert.equal(composta.figuraComposta, true);
  assert.deepEqual(composta.definicaoCampos.map((f) => f.key), ['titulo']);
  assert.deepEqual(composta.campos.map((f) => f.key), ['titulo']);
  assert.deepEqual(camposDoFormulario({ id: 'b', tipo: 'paragrafo', dados: {} }, {}, ARTBOOK).definicaoCampos, []);
});

// ---------------------------------------------------------------------------
// Célula de prancha
// ---------------------------------------------------------------------------

test('camposDaCelula: no Artbook some a legenda fixa e o TikZ vira imagem do desenho', () => {
  const modelo = modeloPorId('grade-2x2');
  const celula = { id: 'p', linha: 'l1', tipo: 'figura' };
  const bloco = {
    id: 'p', tipo: 'prancha', dados: {
      modelo: 'grade-2x2', linhas: [{ id: 'l1', figura: { tipo: 'tikz' } }],
    },
  };
  assert.deepEqual(camposDaCelula(bloco, DEF_PRANCHA, celula, modelo, { estiloId: 'artbook' }), [
    { key: 'etiqueta', label: 'Etiqueta', tipo: 'texto' },
    {
      key: 'imagem', label: 'Imagem do desenho TikZ', tipo: 'arquivo',
      dica: 'Use Criar / editar TikZ para compilar o código e salvar o retrato que aparece na página e no PDF.',
    },
    { key: 'inlineTexto', label: 'Inline', tipo: 'texto', inline: true },
  ]);
  const noAcademico = camposDaCelula({
    ...bloco,
    dados: { ...bloco.dados, linhas: [{ id: 'l1', figura: { tipo: 'equacao' } }] },
  }, DEF_PRANCHA, celula, modelo, { estiloId: 'tg-ita' });
  assert.deepEqual(noAcademico.map((f) => f.key),
    ['etiqueta', 'legendaFigura', 'equacaoLatex', 'inlineTexto']);
  // Livre mantém a legenda mesmo no Artbook.
  assert.ok(camposDaCelula(bloco, DEF_PRANCHA, celula, modeloPorId('livre'), { estiloId: 'artbook' })
    .some((f) => f.key === 'legendaFigura'));
  // Célula de código não passa pelo filtro de figura.
  assert.deepEqual(camposDaCelula({
    ...bloco,
    dados: { ...bloco.dados, linhas: [{ id: 'l1', codigo: {} }] },
  }, DEF_PRANCHA, { id: 'p', linha: 'l1', tipo: 'codigo' }, modelo, { estiloId: 'artbook' })
    .map((f) => f.key), ['linguagem']);
});

test('htmlDaCelula: monta o painel da célula com os campos e o aviso do modelo', () => {
  const def = { label: 'Prancha', camposCelula: { figura: [{ key: 'imagem', label: 'Imagem', tipo: 'arquivo' }] } };
  const contexto = {
    perfil: { id: 'artbook', composicao: 'duas-colunas' },
    material: { somenteExercicios: false, layout: 'uma-coluna' },
    estiloId: 'artbook',
    numeros: new Map(),
    rotulos: () => new Map(),
    lerDados: () => 'imagens/f.png',
    abertos: new Set(),
    cartaoDeImagem: CARTAO,
  };
  const celula = { id: 'p', linha: 'l1', tipo: 'figura' };
  assert.equal(htmlDaCelula(PRANCHA_IMAGEM, def, celula, contexto),
    '<p class="vazio"><b>Figura da prancha</b></p>'
    + '<div class="ajuda" style="margin-bottom:8px">Este painel vale só para esta célula. '
    + 'O modelo <b>Grade 2×2</b> não desenha legendas — a etiqueta continua valendo para o '
    + '<code>\\ref{}</code> no texto.</div>'
    + '<div class="campo"><button type="button" data-voltar-prancha>← Opções da prancha</button></div>'
    + '<div class="campo"><label>Imagem</label>'
    + '<CARD campo="linhas.l1.figura.imagem" caminho="imagens/f.png">'
    + '<button type="button" data-tikz="linhas.l1.figura.imagem">Compilar TikZ e inserir na subfigura</button>'
    + '<input type="file" accept="image/*" hidden data-upload-key="linhas.l1.figura.imagem">'
    + '<div class="ajuda">imagens/f.png</div></div>');
  const academico = htmlDaCelula(PRANCHA_IMAGEM, def, celula, {
    ...contexto,
    perfil: { id: 'tg-ita', composicao: 'uma-coluna' },
    estiloId: 'tg-ita',
  });
  assert.match(academico, /<b>Subfigura<\/b>/);
  assert.match(academico, /Título da figura composta/);
  assert.ok(!academico.includes('data-voltar-prancha'));
  assert.ok(!academico.includes('Este painel vale só para esta célula.'));
});

test('htmlDaCelula mostra etiquetas, numeração, seções e a configuração do gráfico', () => {
  const def = {
    label: 'Prancha',
    camposCelula: { figura: [
      { key: 'etiqueta', label: 'Etiqueta', tipo: 'texto' },
      { key: 'imagem', label: 'Imagem', tipo: 'arquivo' },
    ] },
  };
  const contexto = {
    perfil: { id: 'artbook', composicao: 'duas-colunas' },
    material: { somenteExercicios: false, layout: 'uma-coluna' },
    estiloId: 'artbook',
    numeros: new Map([['p:l1:figura', 'Figura 1']]),
    rotulos: () => new Map([['fig:x', { nome: 'Figura X', numero: '1' }]]),
    lerDados: (b, caminho) => caminho.endsWith('.imagem') ? 'imagens/f.png' : 'fig:x',
    abertos: new Set(['conteudo']),
    cartaoDeImagem: CARTAO,
  };
  const html = htmlDaCelula(PRANCHA_IMAGEM, def, { id: 'p', linha: 'l1', tipo: 'figura' }, contexto);
  assert.match(html, /<b>Figura da prancha<\/b> — Figura 1/);
  assert.match(html, /data-grupo="referencia"/);
  assert.match(html, /\\ref\{fig:x\}/);

  const grafico = {
    ...PRANCHA_IMAGEM,
    dados: {
      modelo: 'grade-2x2',
      linhas: [{ id: 'l1', figura: { tipo: 'grafico', grafico: { tipo: 'contour_map', altura: 60 } } }],
    },
  };
  const htmlGrafico = htmlDaCelula(grafico, { label: 'Prancha', camposCelula: { figura: [] } },
    { id: 'p', linha: 'l1', tipo: 'figura' }, contexto);
  assert.match(htmlGrafico, /Configuração do gráfico/);
  assert.match(htmlGrafico, /value="contour_map" selected/);
});

test('htmlDaConfiguracaoGrafico monta tipo, altura, caixas e paleta conforme o tipo', () => {
  const html = htmlDaConfiguracaoGrafico({
    id: 'p', tipo: 'prancha', dados: { modelo: 'grade-2x2', linhas: [{ id: 'l1', figura: {
      tipo: 'grafico', grafico: { tipo: 'explicit_2d', altura: 80, opcoes: { showGrid: false, palette: 'viridis' } },
    } }] },
  }, { id: 'p', linha: 'l1', tipo: 'figura' });
  assert.match(html, /<details class="campo figura-config" open><summary>Configuração do gráfico<\/summary>/);
  assert.match(html, /value="explicit_2d" selected>Função explícita 2D<\/option>/);
  assert.match(html, /value="80" data-grafico-config="altura" data-grafico-path="linhas\.l1\.figura\.grafico"/);
  assert.match(html, /data-grafico-config="showGrid" data-grafico-path="linhas\.l1\.figura\.grafico"> Grade de fundo/);
  assert.match(html, /data-grafico-config="showAxisLabels" data-grafico-path="linhas\.l1\.figura\.grafico" checked> Rótulos dos eixos/);
  assert.match(html, /data-grafico-config="showColorbar" data-grafico-path="linhas\.l1\.figura\.grafico" checked> Escala de cores/);
  assert.match(html, /data-grafico-config="enforce1to1" data-grafico-path="linhas\.l1\.figura\.grafico"> Manter proporção/);
  assert.match(html, /value="viridis">Viridis<\/option>/);

  // O tipo pde_heat não aceita 1:1: a caixa nem aparece.
  const pde = htmlDaConfiguracaoGrafico({
    id: 'p', tipo: 'prancha', dados: { modelo: 'grade-2x2', linhas: [{ id: 'l1', figura: {
      tipo: 'grafico', grafico: { tipo: 'pde_heat', altura: 50, opcoes: { palette: 'viridis' } },
    } }] },
  }, { id: 'p', linha: 'l1', tipo: 'figura' });
  assert.ok(!pde.includes('enforce1to1'));
  assert.match(pde, /value="50" data-grafico-config="altura"/);
  assert.match(pde, /value="viridis" selected>Viridis<\/option>/);
  // Tipo ausente ou desconhecido vira mapa de contorno.
  const semGrafico = htmlDaConfiguracaoGrafico({
    id: 'p', tipo: 'prancha', dados: { modelo: 'grade-2x2', linhas: [{ id: 'l1', figura: { tipo: 'grafico' } }] },
  }, { id: 'p', linha: 'l1', tipo: 'figura' });
  assert.match(semGrafico, /value="contour_map" selected>Mapa de contorno<\/option>/);
  assert.match(semGrafico, /value="60" data-grafico-config="altura"/);
  const invalido = htmlDaConfiguracaoGrafico({
    id: 'p', tipo: 'prancha', dados: { modelo: 'grade-2x2', linhas: [{ id: 'l1', figura: {
      tipo: 'grafico', grafico: { tipo: 'nao-existe', altura: 60 },
    } }] },
  }, { id: 'p', linha: 'l1', tipo: 'figura' });
  assert.match(invalido, /value="contour_map" selected>/);
});

// ---------------------------------------------------------------------------
// Aviso do modelo e ajuda das etiquetas
// ---------------------------------------------------------------------------

test('avisoDoModeloDaPrancha fala das figuras que sobram e do código guardado', () => {
  const prancha = (modelo, linhas) => ({ id: 'p', tipo: 'prancha', dados: { modelo, linhas } });
  assert.equal(avisoDoModeloDaPrancha(
    prancha('unica', [{ id: 'l1', figura: {} }, { id: 'l2', figura: {} }]),
    { estiloId: 'tg-ita' },
  ), '');
  assert.equal(avisoDoModeloDaPrancha(
    prancha('unica', [{ id: 'l1', figura: {} }, { id: 'l2', figura: {} }, { id: 'l3', codigo: {} }]),
    { estiloId: 'artbook' },
  ),
  '<div class="ajuda" style="margin-bottom:8px"><b>Figura única</b> desenha 1 figura(s) e a prancha tem '
  + '2: as que sobram ficam guardadas até você trocar o modelo. '
  + '1 célula(s) de código ficam guardadas — elas só aparecem no modelo Livre.</div>');
  assert.equal(avisoDoModeloDaPrancha(
    prancha('unica', [{ id: 'l1', figura: {} }]),
    { estiloId: 'artbook' },
  ), '');
});

test('ajudaEtiquetas lista as etiquetas ou ensina a criar a primeira', () => {
  assert.equal(ajudaEtiquetas(new Map()),
    '<div class="campo"><label>Etiquetas</label><div class="ajuda">'
    + 'Nenhuma etiqueta ainda. Preencha a <b>Etiqueta</b> aqui e cite no texto com '
    + '<code>\\ref{fig:x}</code> (ou <code>\\eqref{eq:x}</code> em equação).</div></div>');
  assert.equal(ajudaEtiquetas(new Map([
    ['fig:x', { nome: 'Figura <X>', numero: '1' }],
    ['eq:y', { nome: 'Equação Y', numero: '2' }],
  ])),
  '<div class="campo"><label>Etiquetas do documento</label><div class="ajuda">'
  + '<code>\\ref{fig:x}</code> = Figura &lt;X&gt; 1<br>'
  + '<code>\\ref{eq:y}</code> = Equação Y 2</div></div>');
});

test('gruposAbertosConhecidos devolve só os grupos do inspetor, na ordem canônica', () => {
  assert.deepEqual(gruposAbertosConhecidos(new Set(['conteudo', 'referencia', 'outro'])),
    ['conteudo', 'referencia']);
  assert.deepEqual(gruposAbertosConhecidos(new Set()), []);
});

test('campoHTML: faixa com padrão próprio mostra esse padrão no campo vazio, não o máximo', () => {
  const faixa = { key: 'tituloTamanho', label: 'Tamanho', tipo: 'faixa', min: 50, max: 200, passo: 5, padrao: 100 };
  assert.match(campoHTML(faixa, '', CONTEXTO), /value="100" data-key="tituloTamanho"/);
  assert.match(campoHTML(faixa, '150', CONTEXTO), /value="150" data-key="tituloTamanho"/);
});
