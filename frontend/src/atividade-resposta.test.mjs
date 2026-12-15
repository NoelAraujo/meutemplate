// Espaço de resposta — campos opcionais (rótulo flutuante, altura, papel,
// lado, desenho), lacuna em célula de tabela e CSS novo.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { instalarDomFalso } from './test-dom.mts';

instalarDomFalso();
const { blocks } = await import('./blocks/registry.ts');
const {
  alturaDaResposta, estiloDaResposta, papelDaResposta, temLadoDaResposta,
} = await import('./blocks/registry/blocos/espaco-resposta.ts');
const { CATALOGO, defaultsDoTipo } = await import('./blocks/catalogo.mts');

const def = blocks['espaco-resposta'];
const tabela = blocks['tabela'];

const render = (dados, ctx = {}) => def.fatias({ id: 'r1', dados }, ctx)[0];
const VERSAO_ALUNO = { documento: { metadadosAcademicos: { material: { versao: 'aluno' } } } };
const VERSAO_PROFESSOR = { documento: { metadadosAcademicos: { material: { versao: 'professor' } } } };

test('os campos novos são opcionais e não entram nos defaults', () => {
  assert.deepEqual(defaultsDoTipo('espaco-resposta'), { rotulo: 'Resposta', linhas: '6' });
  const tipo = CATALOGO.find((item) => item.tipo === 'espaco-resposta');
  const campos = Object.fromEntries(tipo.campos.map((campo) => [campo.chave, campo]));
  for (const chave of ['rotuloFlutuante', 'alturaMm', 'papel', 'lado', 'rotuloLado', 'respostaLado', 'desenho']) {
    assert.equal(campos[chave]?.obrigatorio, false, `${chave} precisa ser opcional`);
    assert.ok(def.fields.some((campo) => campo.key === chave), `${chave} precisa estar no inspetor`);
  }
});

test('bloco antigo abre com o HTML de antes, sem atributos nem tokens novos', () => {
  const fatia = render({ rotulo: 'Resposta', linhas: '4' });
  assert.equal(fatia.fatiar, null);
  assert.ok(fatia.html.startsWith('<div class="espaco-resposta" data-id="r1" data-nome="Espaço para resposta" data-estilo="linhas" style="--linhas-resposta:4">'));
  for (const novo of ['data-papel', 'data-rotulo-flutuante', 'data-desenho', 'data-altura-fixa', 'data-lado', '--altura-resposta']) {
    assert.doesNotMatch(fatia.html, new RegExp(novo, 'u'));
  }
});

test('rotuloFlutuante marca a caixa para o rótulo virar etiqueta sobre a borda', () => {
  const com = render({ rotulo: 'Cálculo', linhas: '3', rotuloFlutuante: true });
  assert.match(com.html, /data-rotulo-flutuante="sim"/u);
  assert.match(com.html, /class="rotulo"[^>]*>Cálculo</u);
  const sem = render({ rotulo: 'Cálculo', linhas: '3' });
  assert.doesNotMatch(sem.html, /data-rotulo-flutuante/u);
});

test('alturaMm vale no lugar de linhas × 9 mm, limitada a 10..250', () => {
  assert.equal(alturaDaResposta({}), null);
  assert.equal(alturaDaResposta({ alturaMm: '' }), null);
  assert.equal(alturaDaResposta({ alturaMm: 'abc' }), null);
  assert.equal(alturaDaResposta({ alturaMm: 60 }), 60);
  assert.equal(alturaDaResposta({ alturaMm: '45,5' }), 45.5);
  assert.equal(alturaDaResposta({ alturaMm: 3 }), 10);
  assert.equal(alturaDaResposta({ alturaMm: 999 }), 250);
  const fatia = render({ linhas: '3', alturaMm: 60 });
  assert.equal(fatia.fatiar, null);
  assert.match(fatia.html, /style="--linhas-resposta:3;--altura-resposta:60mm"/u);
  assert.match(fatia.html, /data-altura-fixa="sim"/u);
});

test('a altura em mm é a mesma com e sem gabarito', () => {
  const dados = { rotulo: '', linhas: '3', alturaMm: 75, resposta: 'Segredo' };
  const prof = render(dados, VERSAO_PROFESSOR).html;
  const aluno = render(dados, VERSAO_ALUNO).html;
  assert.match(prof, /Segredo/u);
  assert.doesNotMatch(aluno, /Segredo/u);
  assert.equal(prof.match(/^<div[^>]*>/u)[0], aluno.match(/^<div[^>]*>/u)[0]);
  assert.match(aluno, /--altura-resposta:75mm/u);
  assert.equal(render(dados, VERSAO_ALUNO).fatiar, null);
});

test('papel é sinônimo de estilo e prevalece quando diferente de herdar', () => {
  assert.equal(papelDaResposta({}), 'herdar');
  assert.equal(papelDaResposta({ papel: 'inventado' }), 'herdar');
  assert.equal(estiloDaResposta({ estilo: 'caixa', papel: 'pautado' }), 'linhas');
  assert.equal(estiloDaResposta({ estilo: 'linhas', papel: 'branco' }), 'caixa');
  assert.equal(estiloDaResposta({ estilo: 'caixa', papel: 'quadriculado' }), 'quadriculado');
  assert.equal(estiloDaResposta({ estilo: 'caixa', papel: 'herdar' }), 'caixa');

  const branco = render({ rotulo: '', linhas: '3', estilo: 'linhas', papel: 'branco' }).html;
  assert.match(branco, /data-estilo="caixa"/u);
  assert.match(branco, /data-papel="branco"/u);
  assert.doesNotMatch(branco, /pauta-svg/u);

  const pautado = render({ rotulo: '', linhas: '3', estilo: 'caixa', papel: 'pautado' }).html;
  assert.match(pautado, /data-estilo="linhas"/u);
  assert.match(pautado, /data-papel="pautado"/u);
  assert.match(pautado, /pauta-svg/u);

  const quadr = render({ rotulo: '', linhas: '3', estilo: 'caixa', papel: 'quadriculado' }).html;
  assert.match(quadr, /data-estilo="quadriculado"/u);

  const sem = render({ rotulo: '', linhas: '3' }).html;
  assert.doesNotMatch(sem, /data-papel/u);
});

test('lado cria duas caixas iguais com rótulo e gabarito próprios; sem lado nada muda', () => {
  assert.equal(temLadoDaResposta({}), false);
  assert.equal(temLadoDaResposta({ lado: '   ' }), false);
  assert.equal(temLadoDaResposta({ lado: 'sim' }), true);

  const dados = {
    rotulo: 'A', linhas: '3', resposta: 'gab A',
    lado: 'sim', rotuloLado: 'B', respostaLado: 'gab B',
  };
  const prof = render(dados, VERSAO_PROFESSOR).html;
  assert.match(prof, /data-lado="sim"/u);
  assert.match(prof, /class="espaco-resposta espaco-resposta-duplo"/u);
  assert.equal((prof.match(/class="espaco-resposta-caixa"/gu) || []).length, 2);
  assert.equal((prof.match(/class="linhas"/gu) || []).length, 2);
  assert.equal((prof.match(/pauta-svg/gu) || []).length, 2);
  assert.match(prof, /data-campo="rotulo"[^>]*>A</u);
  assert.match(prof, /data-campo="rotuloLado"[^>]*>B</u);
  assert.match(prof, /data-campo="resposta"[^>]*>.*gab A/su);
  assert.match(prof, /data-campo="respostaLado"[^>]*>.*gab B/su);

  const aluno = render(dados, VERSAO_ALUNO).html;
  assert.equal(prof.match(/^<div[^>]*>/u)[0], aluno.match(/^<div[^>]*>/u)[0]);
  assert.doesNotMatch(aluno, /gab A|gab B/u);
  assert.equal((aluno.match(/class="linhas"/gu) || []).length, 2);

  const semLado = render({ rotulo: 'A', linhas: '3', rotuloLado: 'B', respostaLado: 'gab B' }).html;
  assert.doesNotMatch(semLado, /data-lado|espaco-resposta-caixa|respostaLado/u);
  assert.equal((semLado.match(/class="linhas"/gu) || []).length, 1);
  assert.doesNotMatch(semLado, /gab B/u, 'sem lado, o gabarito lateral não é usado');
});

test('desenho é caixa em branco, borda sólida, com 60 mm por padrão', () => {
  assert.equal(estiloDaResposta({ desenho: true }), 'caixa');
  const padrao = render({ rotulo: 'Desenho', linhas: '4', desenho: true }).html;
  assert.match(padrao, /data-desenho="sim"/u);
  assert.match(padrao, /data-estilo="caixa"/u);
  assert.doesNotMatch(padrao, /pauta-svg/u);
  assert.match(padrao, /--altura-resposta:60mm/u);

  const alto = render({ rotulo: '', linhas: '4', desenho: true, alturaMm: 90 }).html;
  assert.match(alto, /--altura-resposta:90mm/u);
});

test('desenho nunca recebe pauta, nem com papel explícito na folha', () => {
  for (const papel of ['pautado', 'quadriculado', 'branco']) {
    const html = render({ rotulo: '', linhas: '4', desenho: true, papel }).html;
    assert.match(html, /data-desenho="sim"/u);
    assert.match(html, /data-estilo="caixa"/u, `papel ${papel}: desenho continua caixa`);
    assert.doesNotMatch(html, /pauta-svg/u, `papel ${papel}: desenho não desenha pauta`);
  }
});

test('os campos novos usam o pacote de atividade; o legado sem eles continua pelo caminho antigo', () => {
  const material = { versao: 'professor', ocultosNoAluno: ['dica', 'resolucao', 'orientacao'] };
  const legado = { id: 'r', dados: { rotulo: 'Resposta', linhas: '4', estilo: 'linhas', resposta: 'Linha **forte**' } };
  const novos = {
    id: 'r',
    dados: {
      ...legado.dados,
      rotuloFlutuante: true, alturaMm: 60, papel: 'branco', lado: 'sim',
      rotuloLado: 'B', respostaLado: 'Outra', desenho: true,
    },
  };
  assert.notEqual(def.toTeX(novos, { material }), def.toTeX(legado, { material }));
  assert.match(def.toTeX(novos, { material }), /\\mtoRespostaCaixa/u);
  assert.match(def.toTeX(legado, { material }), /\\vspace\{3mm\}/u);
  assert.doesNotMatch(def.toTeX(novos, { material }), /undefined|NaN/u);
});

test('tabela: lacuna na célula fica vazia no aluno e resolvida no professor', () => {
  const bloco = {
    id: 't1',
    dados: {
      legenda: 'Dados', credito: '', etiqueta: '', listrada: false,
      tabela: { linhas: [['Pergunta', 'Resposta'], ['A água', '{{evaporação}}'], ['Outra', '{{gelo}}']] },
    },
  };
  const ctx = (gabarito, contadorLacunas = { prox: 1 }) => ({
    numeros: new Map(), literal: false, gabarito, contadorLacunas,
  });
  const aluno = tabela.fatias(bloco, ctx(false))[0].html;
  const semAtributo = aluno.replace(/data-lacuna="[^"]*"/gu, '');
  assert.doesNotMatch(semAtributo, /evaporação|gelo/u);
  assert.match(aluno, /data-tabela-lacuna="sim"/u);
  assert.equal((aluno.match(/data-tabela-lacuna="sim"/gu) || []).length, 2);
  assert.match(aluno, /<sup class="lacuna-n">1<\/sup>/u);
  assert.match(aluno, /<sup class="lacuna-n">2<\/sup>/u, 'o contador de lacunas segue entre as células');

  const prof = tabela.fatias(bloco, ctx(true))[0].html;
  assert.equal((prof.match(/lacuna-resolvida/gu) || []).length, 2);
  assert.match(prof, /<span class="lacuna-texto">evaporação<\/span>/u);
  assert.match(prof, /<span class="lacuna-texto">gelo<\/span>/u);

  // Célula comum não ganha a marca de lacuna.
  const comum = tabela.fatias({ id: 't2', dados: { ...bloco.dados, tabela: { linhas: [['A', 'B'], ['1', '2']] } } }, ctx(false))[0].html;
  assert.doesNotMatch(comum, /data-tabela-lacuna/u);
});

test('o CSS novo está na camada componentes, sem !important nem :global', () => {
  const css = readFileSync(new URL('../css/atividade-resposta.css', import.meta.url), 'utf8');
  assert.match(css, /@layer componentes\s*\{/u);
  assert.match(css, /grid-template-columns:\s*minmax\(0, 1fr\) minmax\(0, 1fr\)/u);
  assert.match(css, /text-transform:\s*uppercase/u);
  assert.match(css, /min-height:\s*1\.5em/u);
  assert.doesNotMatch(css.replace(/\/\*[\s\S]*?\*\//gu, ''), /!important|:global\(/u);
});

test('caixa e desenho têm fundo opaco para cortar a pauta da folha', () => {
  const css = readFileSync(new URL('../css/atividade-resposta.css', import.meta.url), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//gu, '');
  // A regra cobre os dois (estilo "caixa" e a marca do desenho) e é da caixa,
  // não de linhas/quadriculado: esses seguem o papel da folha.
  const regra = /\.espaco-resposta\[data-estilo="caixa"\][\s\S]*?\{[^}]*\}/u.exec(css)?.[0] || '';
  assert.match(regra, /\.espaco-resposta\[data-desenho="sim"\]/u);
  assert.match(regra, /background-color:\s*#fff/u);
  assert.match(regra, /print-color-adjust:\s*exact/u, 'a tampa branca também vale na impressão');
  assert.doesNotMatch(regra, /data-estilo="linhas"|data-estilo="quadriculado"/u);
  assert.doesNotMatch(css, /!important|:global\(/u);
});
