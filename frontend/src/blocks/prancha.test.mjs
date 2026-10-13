// filepath: web/src/blocks/prancha.test.mjs
// Testes dos MODELOS da prancha. Módulo puro: nada de DOM aqui (a persistência
// e o paginador dependem disso), então a grade de cada mockup pode ser conferida
// no Node — inclusive a soma dos spans, que é o que o `.cls` valida ao compilar.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ESCADA, MODELO, MODELOS, blocosDaLinha, capacidadeDoModelo, gradeDoModelo, linhaDoBloco,
  linhasComFigura, modeloParaFiguras, modeloPorId, normalizarPrancha, novaLinhaPrancha,
  recorteAtivo, repartirEmColunas,
} from './prancha.mts';
import { TIPO_BLOCO } from '../constants.ts';
import { instalarDomFalso } from '../test-dom.mts';
instalarDomFalso();
const { prancha } = await import('./registry/blocos/prancha.ts');

const figura = (imagem) => ({ imagem, figuraLargura: '1', legendaFigura: '', credito: '', etiqueta: '' });
const linha = (id, imagem) => ({ id, figura: figura(imagem), codigo: null });

test('a largura das imagens na prancha usa o controle genérico de slider e número', () => {
  const campo = prancha.camposCelula.figura.find(({ key }) => key === 'figuraLargura');
  assert.deepEqual([campo.tipo, campo.min, campo.max, campo.passo], ['faixa', 1, 100, 1]);
});

test('todo modelo de grade fecha as 12 colunas em cada linha', () => {
  for (const modelo of MODELOS.filter((m) => m.tipo === 'grade')) {
    modelo.grade.forEach((spans, i) => {
      const soma = spans.reduce((a, b) => a + b, 0);
      assert.equal(soma, 12, `${modelo.id}: a linha ${i} soma ${soma}, não 12`);
      assert.ok(spans.every((s) => s >= 1), `${modelo.id}: span inválido em ${spans}`);
    });
  }
});

test('a capacidade declarada é o número de slots do modelo', () => {
  for (const modelo of MODELOS.filter((m) => m.tipo === 'grade')) {
    const slots = modelo.grade.flat().length;
    assert.equal(modelo.capacidade, slots, `${modelo.id}: capacidade ≠ slots`);
  }
  // Os modelos de colunas desenham TODAS as figuras (as colunas empilham), então
  // não têm teto — nem aviso de capacidade.
  assert.equal(capacidadeDoModelo(modeloPorId(MODELO.MOSAICO)), null);
  assert.equal(capacidadeDoModelo(modeloPorId(MODELO.COLUNA_DUPLA)), null);
  assert.equal(capacidadeDoModelo(modeloPorId(MODELO.LIVRE)), null);
});

test('modelo desconhecido (documento antigo) cai no Livre, e o id válido é preservado', () => {
  assert.equal(modeloPorId('nao-existe').id, MODELO.LIVRE);
  assert.equal(modeloPorId(undefined).id, MODELO.LIVRE);
  assert.equal(modeloPorId(MODELO.GRADE_3X2).id, MODELO.GRADE_3X2);

  const antiga = { tipo: 'prancha', dados: { tema: 'claro', linhas: [linha('l1', 'a.png')] } };
  assert.equal(normalizarPrancha(antiga).dados.modelo, MODELO.LIVRE);

  const nova = { tipo: 'prancha', dados: { modelo: MODELO.MOSAICO, linhas: [linha('l1', 'a.png')] } };
  assert.equal(normalizarPrancha(nova).dados.modelo, MODELO.MOSAICO);
});

test('linhasComFigura pega só quem tem figura, na ordem', () => {
  const dados = { linhas: [linha('l1', 'a.png'), { id: 'l2', figura: null, codigo: {} }, linha('l3', 'b.png')] };
  assert.deepEqual(linhasComFigura(dados).map((l) => l.id), ['l1', 'l3']);
  assert.deepEqual(linhasComFigura({}), []);
});

test('o mosaico em faixas cresce: uma linha de largura inteira por figura', () => {
  const modelo = modeloPorId(MODELO.FAIXAS);
  assert.deepEqual(gradeDoModelo(modelo, 2), [[12], [12]]);
  assert.deepEqual(gradeDoModelo(modelo, 4), [[12], [12], [12], [12]]);
  assert.deepEqual(gradeDoModelo(modelo, 0), []);
  // Ele desenha TODAS as figuras: sem teto, sem aviso de capacidade.
  assert.equal(capacidadeDoModelo(modelo), null);
  assert.equal(recorteAtivo({ modelo: MODELO.FAIXAS, recorte: true }), true);
  // Os modelos de grade continuam com a grade fixa, mesmo com mais figuras.
  assert.deepEqual(gradeDoModelo(modeloPorId(MODELO.GRADE_2X2), 9), [[6, 6], [6, 6]]);
});

test('o mosaico deixa a primeira figura sozinha e empilha o resto na outra coluna', () => {
  const modelo = modeloPorId(MODELO.MOSAICO);
  const colunas = repartirEmColunas([1, 2, 3, 4, 5].map((n) => ({ n })), modelo);
  assert.deepEqual(colunas.map((c) => c.map((f) => f.n)), [[1], [2, 3, 4, 5]]);
});

test('sem destaque, as colunas recebem as figuras alternadas', () => {
  const modelo = modeloPorId(MODELO.COLUNA_DUPLA);
  const colunas = repartirEmColunas([1, 2, 3, 4, 5].map((n) => ({ n })), modelo);
  assert.deepEqual(colunas.map((c) => c.map((f) => f.n)), [[1, 3, 5], [2, 4]]);
});

test('novaLinhaPrancha cria a célula de figura com a etiqueta e a de código vazia', () => {
  const soFigura = novaLinhaPrancha('figura');
  assert.equal(soFigura.codigo, null);
  assert.equal(soFigura.figura.etiqueta, '');
  const soCodigo = novaLinhaPrancha('codigo');
  assert.equal(soCodigo.figura, null);
  assert.ok(soCodigo.codigo.linguagem);
});

// ---------------------------------------------------------------------------
// A ESCADA DE MOSAICOS — é ela que arrasta a prancha para o degrau seguinte
// quando entra mais figura do que o modelo desenha.
// ---------------------------------------------------------------------------

test('a escada sobe UM degrau por vez, até o primeiro modelo que caiba', () => {
  assert.deepEqual(ESCADA, [MODELO.UNICA, MODELO.DUAS, MODELO.DESTAQUE_2, MODELO.GRADE_2X2,
    MODELO.GRADE_3X2, MODELO.GRADE_3X3, MODELO.FAIXAS]);
  // Figura única (1) com a segunda figura: sobe para "duas colunas", não para
  // uma grade maior — um degrau de cada vez.
  assert.equal(modeloParaFiguras(2, MODELO.UNICA), MODELO.DUAS);
  assert.equal(modeloParaFiguras(3, MODELO.DUAS), MODELO.DESTAQUE_2);
  assert.equal(modeloParaFiguras(4, MODELO.DESTAQUE_2), MODELO.GRADE_2X2);
  assert.equal(modeloParaFiguras(5, MODELO.GRADE_2X2), MODELO.GRADE_3X2);
  // Sete figuras não cabem nas grades (6, 6, 9 ficam no caminho): o primeiro que
  // cabe é a grade 3×3.
  assert.equal(modeloParaFiguras(7, MODELO.GRADE_2X2), MODELO.GRADE_3X3);
  // Dez não cabem em nenhuma grade: acaba no mosaico em faixas, que cresce.
  assert.equal(modeloParaFiguras(10, MODELO.GRADE_3X3), MODELO.FAIXAS);
});

test('a escada nunca desce nem mexe em quem já comporta', () => {
  // O modelo do autor manda: se ele desenha todas as figuras, ninguém o troca.
  assert.equal(modeloParaFiguras(2, MODELO.GRADE_3X3), MODELO.GRADE_3X3);
  assert.equal(modeloParaFiguras(9, MODELO.GRADE_3X3), MODELO.GRADE_3X3);
  // Modelo sem teto (Livre, colunas, faixas) nunca sobe: já aceita qualquer uma.
  for (const id of [MODELO.LIVRE, MODELO.MOSAICO, MODELO.COLUNA_DUPLA, MODELO.FAIXAS]) {
    assert.equal(modeloParaFiguras(12, id), id, `${id} não devia mudar`);
  }
  // A dobra é uma figura só: com a segunda, ela sai da dobra para a escada.
  assert.equal(modeloParaFiguras(1, MODELO.DOBRA), MODELO.DOBRA);
  assert.equal(modeloParaFiguras(2, MODELO.DOBRA), MODELO.DUAS);
});

// ---------------------------------------------------------------------------
// LINHA <-> BLOCO — o que permite arrastar uma figura da lista para dentro da
// prancha e a célula de volta para o fluxo.
// ---------------------------------------------------------------------------

test('linhaDoBloco leva a figura e o programa do fluxo para dentro da prancha', () => {
  const daFigura = linhaDoBloco({
    tipo: TIPO_BLOCO.FIGURA,
    dados: { imagem: 'a.png', legenda: 'O desenho.', credito: 'Fulano', etiqueta: 'fig:a' },
  });
  assert.equal(daFigura.figura.imagem, 'a.png');
  assert.equal(daFigura.figura.legendaFigura, 'O desenho.');
  assert.equal(daFigura.figura.etiqueta, 'fig:a');
  assert.equal(daFigura.codigo, null);
  assert.ok(daFigura.id.startsWith('l'));

  const doCodigo = linhaDoBloco({
    tipo: TIPO_BLOCO.CODIGO,
    dados: { linguagem: 'Python', codigo: 'print(1)', credito: 'Fulano', titulo: 'x', quebra: 'nao' },
  });
  assert.equal(doCodigo.figura, null);
  assert.equal(doCodigo.codigo.linguagem, 'Python');
  assert.equal(doCodigo.codigo.codigo, 'print(1)');
  assert.equal(doCodigo.codigo.creditoPrograma, 'Fulano');

  // Parágrafo, equação, outra prancha: não viram célula.
  assert.equal(linhaDoBloco({ tipo: TIPO_BLOCO.PARAGRAFO, dados: {} }), null);
  assert.equal(linhaDoBloco({ tipo: TIPO_BLOCO.PRANCHA, dados: {} }), null);
  assert.equal(linhaDoBloco(null), null);
});

test('blocosDaLinha devolve os dois blocos de uma linha "figura e código"', () => {
  const linhaPar = {
    id: 'l1',
    figura: { imagem: 'a.png', figuraLargura: '1', legendaFigura: 'Curva', credito: 'C', etiqueta: 'fig:x' },
    codigo: { linguagem: 'Julia', codigo: 'f(x) = x', creditoPrograma: 'C2' },
  };
  const blocos = blocosDaLinha(linhaPar);
  assert.deepEqual(blocos.map((b) => b.tipo), [TIPO_BLOCO.FIGURA, TIPO_BLOCO.CODIGO]);
  assert.equal(blocos[0].dados.imagem, 'a.png');
  assert.equal(blocos[0].dados.legenda, 'Curva');
  assert.equal(blocos[0].dados.etiqueta, 'fig:x');
  assert.equal(blocos[1].dados.codigo, 'f(x) = x');
  assert.equal(blocos[1].dados.credito, 'C2');
  assert.equal(blocos[1].dados.quebra, 'sim');
  // A linha só com figura vira um bloco só; a vazia, nenhum.
  assert.deepEqual(blocosDaLinha({ id: 'l2', figura: linhaPar.figura, codigo: null }).map((b) => b.tipo),
    [TIPO_BLOCO.FIGURA]);
  assert.deepEqual(blocosDaLinha({ id: 'l3', figura: null, codigo: null }), []);
});

test('ida e volta linha <-> bloco preserva o que a prancha sabe desenhar', () => {
  const bloco = {
    tipo: TIPO_BLOCO.FIGURA,
    dados: { imagem: 'a.png', legenda: 'Curva', credito: 'C', etiqueta: 'fig:x', figuraLargura: '' },
  };
  const [volta] = blocosDaLinha(linhaDoBloco(bloco));
  assert.deepEqual(volta, bloco);

  // A largura e o tamanho da imagem viajam com a figura: o arrasto leva os dois
  // de um lado para o outro (é o que mantém a célula medida certo lá dentro).
  const comLargura = {
    tipo: TIPO_BLOCO.FIGURA,
    dados: { imagem: 'a.png', legenda: '', credito: 'C', etiqueta: '', figuraLargura: '50',
      imagemLargura: 900, imagemAltura: 1200 },
  };
  assert.deepEqual(blocosDaLinha(linhaDoBloco(comLargura)), [comLargura]);

  // O padrão da célula ('1') volta como campo vazio: bloco sem largura escolhida
  // não ganha campo à toa.
  const celula = linhaDoBloco(bloco);
  assert.equal(celula.figura.figuraLargura, '1');
  assert.equal(blocosDaLinha(celula)[0].dados.figuraLargura, '');

  const programa = {
    tipo: TIPO_BLOCO.CODIGO,
    dados: { linguagem: 'Python', titulo: '', credito: 'C2', quebra: 'sim', codigo: 'print(1)' },
  };
  assert.deepEqual(blocosDaLinha(linhaDoBloco(programa)), [programa]);
});

test('normaliza a configuração de gráfico da subfigura e corrige tipos desconhecidos', () => {
  const b = { id: 'p', tipo: TIPO_BLOCO.PRANCHA, dados: { modelo: 'livre', linhas: [
    { id: 'g', figura: { tipo: 'grafico', equacaoLatex: 'z=x^2-y^2', grafico: { tipo: 'contour_map', altura: 70, opcoes: { showColorbar: false, enforce1to1: false } } }, codigo: null },
    { id: 'legacy', figura: { tipo: 'grafico', equacaoLatex: 'z=x+y', grafico: { tipo: 'nao-existe', altura: 999, opcoes: {} } }, codigo: null },
  ] } };
  normalizarPrancha(b);
  assert.deepEqual(b.dados.linhas[0].figura.grafico, { tipo: 'contour_map', altura: 70, opcoes: { showColorbar: false, enforce1to1: false } });
  assert.equal(b.dados.linhas[1].figura.grafico.tipo, 'contour_map');
  assert.equal(b.dados.linhas[1].figura.grafico.altura, 160);
});


test('três imagens lado a lado ficam numa única linha, preservando o modelo escolhido', () => {
  const modelo = modeloPorId(MODELO.GRADE_3X1);
  assert.equal(capacidadeDoModelo(modelo), 3);
  assert.deepEqual(gradeDoModelo(modelo, 3), [[4, 4, 4]]);
  assert.equal(modeloParaFiguras(3, MODELO.GRADE_3X1), MODELO.GRADE_3X1);
  assert.equal(modeloParaFiguras(4, MODELO.GRADE_3X1), MODELO.GRADE_2X2);
});
