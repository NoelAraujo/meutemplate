// Folha de atividade: o bloco `folha` ocupa a página inteira e os blocos
// comuns seguintes (até o próximo `folha`/`capitulo`) são o conteúdo dela.
import test from 'node:test';
import assert from 'node:assert/strict';
import { instalarDomFalso } from './test-dom.mts';

const MEDIDAS_DO_LIVRO = {
  '--papel-w': '176mm',
  '--papel-h': '240mm',
  '--mancha-w': '136mm',
  '--mancha-h': '196mm',
  '--col-nota': '38.76mm',
  '--col-texto': '90.44mm',
  '--entrelinha': '12.24pt',
  '--nota-ent': '8.74pt',
  '--abaixo-capitulo': '11.5pt',
};
instalarDomFalso(MEDIDAS_DO_LIVRO);

const { CATALOGO, tipoPorNome } = await import('./blocks/catalogo.mts');
const { blocks, paletaPorCategoria } = await import('./blocks/registry.ts');
const { paginar } = await import('./paginar.ts');
const { gerarTeX } = await import('./exportar.ts');
const { TIPO_BLOCO } = await import('./constants.ts');
const {
  AREAS_FOLHA, DENSIDADES_FOLHA, MODELO_FOLHA, MODELOS_FOLHA, PAPEIS_FOLHA,
  TOLERANCIA_TRANSBORDO_PX,
  areaDoBloco, conteudoDepoisDaFolha, densidadeDaFolha, modeloDaFolha, papelDaFolha, transbordou,
} = await import('./blocks/folha-atividade.mts');
const { INSERCOES_MAPEADAS, SIMBOLO_PADRAO, simboloDoComando } = await import('./ui/ribbon-icones.mts');

const folha = (id, dados = {}) => ({
  id,
  tipo: 'folha',
  dados: { titulo: '', subtitulo: '', modelo: 'caixas', papel: 'branco', densidade: 'normal', cabecalho: true, ...dados },
});
const paragrafo = (id, texto, extra = {}) => ({ id, tipo: 'paragrafo', dados: { texto, ...extra } });
const capitulo = (id, titulo = 'Aula') => ({ id, tipo: 'capitulo', dados: { numero: '', prefixo: '', titulo } });

const paginaDaFolha = (paginas, id) => paginas.find((pagina) => pagina.prancha?.origemId === id);

test('o bloco folha está no catálogo, no registry e na paleta de Exercícios', () => {
  const tipo = CATALOGO.find((item) => item.tipo === 'folha');
  assert.ok(tipo, 'folha ausente do catálogo');
  assert.equal(tipo.nome, 'Folha de atividade');
  assert.equal(tipo.chaveCurta, 'F');
  assert.equal(tipoPorNome('folha')?.tipo, 'folha');
  assert.deepEqual(tipo.campos.map((campo) => campo.chave).sort(),
    ['cabecalho', 'camposCabecalho', 'densidade', 'escola', 'formato', 'modelo', 'nota', 'papel', 'subtitulo', 'titulo', 'versao']);
  assert.equal(tipo.defaults.modelo, 'caixas');
  assert.equal(tipo.defaults.cabecalho, true);
  assert.ok(blocks.folha, 'folha ausente do registry');
  assert.equal(blocks.folha.categoria, 'exercicios');
  assert.equal(blocks.folha.label, 'Folha de atividade');
  const exercicios = paletaPorCategoria().find((grupo) => grupo.id === 'exercicios');
  assert.ok(exercicios?.tipos.includes('folha'), 'folha fora da paleta de Exercícios');
  assert.ok(INSERCOES_MAPEADAS.includes('folha'), 'folha sem ícone no ribbon');
  assert.notEqual(simboloDoComando({ insercao: 'folha' }), SIMBOLO_PADRAO);
});

test('modelo, papel, densidade e área têm padrões seguros', () => {
  assert.equal(MODELOS_FOLHA.length, 5);
  assert.equal(modeloDaFolha('caixas').id, MODELO_FOLHA.CAIXAS);
  assert.equal(modeloDaFolha('inexistente').id, MODELO_FOLHA.CAIXAS);
  assert.equal(papelDaFolha(PAPEIS_FOLHA.QUADRICULADO), 'quadriculado');
  assert.equal(papelDaFolha('fantasma'), 'branco');
  assert.equal(densidadeDaFolha(DENSIDADES_FOLHA.COMPACTA), 'compacta');
  assert.equal(densidadeDaFolha(undefined), 'normal');
  assert.deepEqual([...AREAS_FOLHA], ['a', 'b', 'c', 'd']);
  const modelo = { id: 'teste', rotulo: 'Teste', descricao: '', areas: [{ id: 'a', rotulo: 'A' }, { id: 'b', rotulo: 'B' }] };
  assert.equal(areaDoBloco(paragrafo('p', 'x', { _area: 'b' }), modelo), 'b');
  assert.equal(areaDoBloco(paragrafo('p', 'x', { _area: 'c' }), modelo), 'a', 'área fora do modelo cai na padrão');
  assert.equal(areaDoBloco(paragrafo('p', 'x'), modelo), 'a');
});


const areasDoModelo = (id) => MODELOS_FOLHA.find((modelo) => modelo.id === id).areas.map((area) => area.id);
const htmlDaArea = (html, area) => {
  const marca = `class="folha-atividade-area" data-area="${area}"`;
  const inicioMarca = html.indexOf(marca);
  if (inicioMarca < 0) return '';
  const inicio = html.indexOf('>', inicioMarca) + 1;
  if (inicio <= 0) return '';
  const fim = html.indexOf('</section>', inicio);
  return fim < 0 ? html.slice(inicio) : html.slice(inicio, fim);
};

test('cada modelo lista suas áreas e o campo modelo oferece todos', () => {
  assert.deepEqual(
    Object.fromEntries(MODELOS_FOLHA.map((modelo) => [modelo.id, modelo.areas.map((area) => area.id)])),
    {
      caixas: ['a'],
      colunas: ['a', 'b'],
      leitura: ['a', 'b'],
      investigacao: ['a', 'b', 'c', 'd'],
      mista: ['a', 'b', 'c'],
    },
  );
  for (const modelo of MODELOS_FOLHA) {
    assert.ok(modelo.rotulo, `${modelo.id} sem rótulo`);
    assert.ok(modelo.descricao, `${modelo.id} sem descrição`);
    for (const area of modelo.areas) assert.ok(area.rotulo, `${modelo.id}/${area.id} sem rótulo`);
    assert.equal(modeloDaFolha(modelo.id).id, modelo.id);
  }
  const campo = blocks.folha.fields.find((f) => f.key === 'modelo');
  assert.ok(campo, 'campo modelo ausente');
  assert.deepEqual(campo.opcoes.map(([valor]) => valor), MODELOS_FOLHA.map((modelo) => modelo.id));
  assert.deepEqual(campo.opcoes.map(([, rotulo]) => rotulo), MODELOS_FOLHA.map((modelo) => modelo.rotulo));
  assert.equal(MODELO_FOLHA.COLUNAS, 'colunas');
  assert.equal(MODELO_FOLHA.LEITURA, 'leitura');
  assert.equal(MODELO_FOLHA.INVESTIGACAO, 'investigacao');
  assert.equal(MODELO_FOLHA.MISTA, 'mista');
});

test('bloco com _area inexistente cai na primeira área do modelo', () => {
  const porId = (id) => MODELOS_FOLHA.find((modelo) => modelo.id === id);
  assert.equal(areaDoBloco(paragrafo('p', 'x', { _area: 'd' }), porId('colunas')), 'a');
  assert.equal(areaDoBloco(paragrafo('p', 'x', { _area: 'c' }), porId('leitura')), 'a');
  assert.equal(areaDoBloco(paragrafo('p', 'x', { _area: 'z' }), porId('investigacao')), 'a');
  assert.equal(areaDoBloco(paragrafo('p', 'x', { _area: 'd' }), porId('mista')), 'a');
  assert.equal(areaDoBloco(paragrafo('p', 'x'), porId('colunas')), 'a', 'sem _area vai para a primeira');
  assert.equal(areaDoBloco(paragrafo('p', 'x', { _area: 'd' }), porId('investigacao')), 'd');
  assert.equal(areaDoBloco(paragrafo('p', 'x', { _area: 'b' }), porId('colunas')), 'b');
});

test('trocar o modelo preserva todos os blocos e suas marcações', () => {
  const conteudo = [
    paragrafo('p1', 'Texto da área A.', { _area: 'a' }),
    paragrafo('p2', 'Texto da área B.', { _area: 'b' }),
    paragrafo('p3', 'Texto da área C.', { _area: 'c' }),
    paragrafo('p4', 'Texto sem área.'),
  ];
  for (const modelo of MODELOS_FOLHA) {
    const doc = {
      estilo: { id: 'artbook', versao: 1 },
      blocks: [folha('f1', { modelo: modelo.id }), ...conteudo],
    };
    const { paginas } = paginar(doc, blocks);
    const html = paginaDaFolha(paginas, 'f1')?.prancha.html || '';
    for (const bloco of conteudo) {
      assert.match(html, new RegExp(`data-folha-bloco="${bloco.id}"`), `${modelo.id} perdeu ${bloco.id}`);
      assert.ok(html.includes(bloco.dados.texto), `${modelo.id} perdeu o texto de ${bloco.id}`);
    }
    // A primeira área recebe o que não tem _area ou aponta para área inexistente.
    assert.match(htmlDaArea(html, 'a'), /p1/);
    assert.match(htmlDaArea(html, 'a'), /p4/);
    if (areasDoModelo(modelo.id).includes('b')) {
      assert.match(htmlDaArea(html, 'b'), /p2/);
    } else {
      assert.match(htmlDaArea(html, 'a'), /p2/);
    }
    if (areasDoModelo(modelo.id).includes('c')) {
      assert.match(htmlDaArea(html, 'c'), /p3/);
    } else {
      assert.match(htmlDaArea(html, 'a'), /p3/);
    }
  }
  assert.deepEqual(conteudo.map((bloco) => bloco.dados._area), ['a', 'b', 'c', undefined]);
});

test('o HTML tem uma .folha-atividade-area para cada área do modelo, na ordem', () => {
  for (const modelo of MODELOS_FOLHA) {
    const doc = {
      estilo: { id: 'artbook', versao: 1 },
      blocks: [folha('f1', { modelo: modelo.id }), paragrafo('p1', 'Conteúdo')],
    };
    const { paginas } = paginar(doc, blocks);
    const html = paginaDaFolha(paginas, 'f1')?.prancha.html || '';
    const areas = [...html.matchAll(/class="folha-atividade-area" data-area="([^"]+)"/g)]
      .map((marca) => marca[1]);
    assert.deepEqual(areas, modelo.areas.map((area) => area.id), `áreas de ${modelo.id}`);
    assert.match(html, new RegExp(`data-modelo="${modelo.id}"`));
  }
});

test('conteudoDepoisDaFolha para no próximo folha ou capitulo', () => {
  const blocos = [
    folha('f1'),
    paragrafo('p1', 'um'),
    paragrafo('p2', 'dois'),
    capitulo('cap'),
    paragrafo('p3', 'três'),
    folha('f2'),
    paragrafo('p4', 'quatro'),
  ];
  assert.deepEqual(conteudoDepoisDaFolha(blocos, 0).blocos.map((b) => b.id), ['p1', 'p2']);
  assert.equal(conteudoDepoisDaFolha(blocos, 0).fim, 3);
  assert.deepEqual(conteudoDepoisDaFolha(blocos, 5).blocos.map((b) => b.id), ['p4']);
  assert.deepEqual(conteudoDepoisDaFolha(blocos, 6).blocos, []);
});

test('a fatia da folha ocupa a página inteira e leva o conteúdo posterior', () => {
  const doc = {
    estilo: { id: 'artbook', versao: 1 },
    blocks: [
      folha('f1', { titulo: 'Ciclo da água', subtitulo: 'Leia e responda.' }),
      paragrafo('p1', 'Primeira pergunta da atividade.'),
      { id: 'r1', tipo: 'espaco-resposta', dados: { rotulo: 'Resposta', linhas: '4', estilo: 'caixa' } },
    ],
  };
  const { paginas } = paginar(doc, blocks);
  assert.equal(paginas.length, 1, 'a folha e o conteúdo dela cabem em uma página');
  const pagina = paginaDaFolha(paginas, 'f1');
  assert.ok(pagina, 'a folha virou página inteira (p.prancha)');
  assert.equal(pagina.texto.itens.length, 0, 'o conteúdo não vira fatia solta');
  assert.match(pagina.prancha.html, /class="folha-atividade"/);
  assert.match(pagina.prancha.html, /Ciclo da água/);
  assert.match(pagina.prancha.html, /Primeira pergunta da atividade\./);
  assert.match(pagina.prancha.html, /class="espaco-resposta"/);
  assert.match(pagina.prancha.html, /data-folha-bloco="p1"/);
  assert.match(pagina.prancha.html, /data-folha-bloco="r1"/);
  assert.doesNotMatch(pagina.prancha.html, /Conteúdo maior que a página/);
  assert.doesNotMatch(pagina.prancha.html, /data-transbordou/);
});

test('o conteúdo para no próximo folha e no capitulo seguinte', () => {
  const doc = {
    estilo: { id: 'artbook', versao: 1 },
    blocks: [
      folha('f1', { titulo: 'Primeira folha' }),
      paragrafo('p1', 'Conteúdo da primeira.'),
      folha('f2', { titulo: 'Segunda folha' }),
      paragrafo('p2', 'Conteúdo da segunda.'),
      capitulo('cap', 'Depois da folha'),
      paragrafo('p3', 'Texto comum depois do capítulo.'),
    ],
  };
  const { paginas } = paginar(doc, blocks);
  const primeira = paginaDaFolha(paginas, 'f1')?.prancha.html || '';
  const segunda = paginaDaFolha(paginas, 'f2')?.prancha.html || '';
  assert.match(primeira, /Conteúdo da primeira\./);
  assert.doesNotMatch(primeira, /Conteúdo da segunda\./);
  assert.match(segunda, /Conteúdo da segunda\./);
  assert.doesNotMatch(segunda, /Texto comum depois do capítulo\./);
  // O texto depois do capítulo fica no fluxo normal, fora das folhas.
  const paginaComum = paginas.find((pagina) => !pagina.prancha
    && pagina.texto?.itens?.some((item) => String(item.f.html || '').includes('Texto comum depois do capítulo.')));
  assert.ok(paginaComum, 'o parágrafo depois do capítulo continua no fluxo normal');
  assert.equal(paginas.length, 3, 'duas folhas inteiras + a página do capítulo');
});

test('os blocos de dentro seguem a versão do material', () => {
  const doc = {
    estilo: { id: 'artbook', versao: 1 },
    metadadosAcademicos: { material: { versao: 'aluno' } },
    blocks: [
      folha('f1', { titulo: 'Versão do aluno' }),
      paragrafo('enunciado', 'Enunciado visível.', { _papel: 'enunciado' }),
      paragrafo('resolucao', 'Resolução que some no aluno.', { _papel: 'resolucao' }),
    ],
  };
  const { paginas } = paginar(doc, blocks);
  const html = paginaDaFolha(paginas, 'f1')?.prancha.html || '';
  assert.match(html, /Enunciado visível\./);
  assert.doesNotMatch(html, /Resolução que some no aluno\./);
});

test('transbordou compara o conteúdo com a sobra real, com tolerância de subpixel', () => {
  assert.equal(transbordou(600, 650), false, 'conteúdo que cabe não estoura');
  assert.equal(transbordou(650, 650), false, 'caber no limite exato não é estouro');
  assert.equal(transbordou(650 + TOLERANCIA_TRANSBORDO_PX, 650), false,
    'a folga de subpixel absorve o arredondamento do navegador');
  assert.equal(transbordou(651, 650), true, 'passar da sobra é estouro');
  assert.equal(transbordou(100, 0), true, 'sem sobra nenhuma, qualquer conteúdo estoura');
  assert.equal(transbordou(0, 0), false, 'folha vazia não estoura');
  assert.equal(transbordou(Number.NaN, 650), false, 'medição inválida não vira aviso');
  assert.equal(transbordou(100, Number.NaN), false);
});

test('aviso visível quando o conteúdo não cabe na página, sem cortar o conteúdo', () => {
  const grande = `Início ${'palavra '.repeat(2500)}fim`;
  const doc = {
    estilo: { id: 'artbook', versao: 1 },
    blocks: [folha('f1', { titulo: 'Grande' }), paragrafo('p1', grande)],
  };
  const { paginas } = paginar(doc, blocks);
  const pagina = paginaDaFolha(paginas, 'f1');
  assert.ok(pagina);
  assert.equal(paginas.length, 1, 'a folha não é dividida em várias páginas');
  assert.match(pagina.prancha.html, /Conteúdo maior que a página/);
  assert.match(pagina.prancha.html, /data-transbordou="sim"/);
  assert.match(pagina.prancha.html, /Início .*fim/s, 'o conteúdo continua na folha, não é cortado em silêncio');
});

test('conteúdo folgado (título, parágrafo e respostas) não marca estouro', () => {
  const doc = {
    estilo: { id: 'artbook', versao: 1 },
    blocks: [
      folha('f1', { titulo: 'Exercício de frações', subtitulo: 'Resolva com atenção.', papel: 'pautado' }),
      { id: 'e1', tipo: 'exercicio-titulo', dados: { titulo: 'Questão 1' } },
      paragrafo('p1', 'Observe a figura e responda.'),
      { id: 'r1', tipo: 'espaco-resposta', dados: { rotulo: 'Resposta', linhas: '2', rotuloFlutuante: true } },
      { id: 'r2', tipo: 'espaco-resposta', dados: { rotulo: 'A', linhas: '2', lado: 'sim', rotuloLado: 'B' } },
      { id: 'r3', tipo: 'espaco-resposta', dados: { rotulo: 'Desenho', linhas: '2', desenho: true, alturaMm: 50 } },
    ],
  };
  const { paginas } = paginar(doc, blocks);
  const html = paginaDaFolha(paginas, 'f1')?.prancha.html || '';
  assert.doesNotMatch(html, /data-transbordou/u, 'sobra espaço: não avisa');
  assert.doesNotMatch(html, /Conteúdo maior que a página/u);
});

test('toTeX é um stub simples: título e conteúdo em fluxo normal', () => {
  const doc = {
    estilo: { id: 'artbook', versao: 1 },
    blocks: [
      folha('f1', { titulo: 'Atividade de frações', subtitulo: 'Resolva as questões.' }),
      paragrafo('p1', 'Quanto é 1/2 + 1/4?'),
    ],
  };
  const tex = gerarTeX(doc, new Map());
  assert.match(tex, /Atividade de frações/);
  assert.match(tex, /Resolva as questões\./);
  assert.match(tex, /Quanto é 1\/2 \+ 1\/4\?/);
  assert.doesNotMatch(tex, /\\clearpage/);
});

test('a folha de atividade existe só nos templates autorais', async () => {
  const { tiposDoPerfil } = await import('./blocks/catalogo.mts');
  const { catalogoPadrao } = await import('./perfis/documento.mts');
  for (const p of catalogoPadrao) {
    const tem = tiposDoPerfil(p.id).some((t) => t.tipo === 'folha');
    assert.equal(tem, p.grupo === 'Autoral' && p.fontesLivres, `${p.id}: folha ${tem ? 'liberada' : 'bloqueada'}`);
  }
});

test('a numeração das lacunas recomeça em cada folha', async () => {
  const ctx = { contadorLacunas: { prox: 37 }, numeros: new Map(), contadorNotas: { prox: 1 } };
  blocks.folha.fatias({ id: 'f1', tipo: 'folha', dados: { titulo: 'X', modelo: 'caixas' } }, ctx);
  assert.equal(ctx.contadorLacunas.prox, 1);
});
