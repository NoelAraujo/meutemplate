// filepath: web/src/material.test.mjs
// Testes do material (papéis, grupos e versões). Só o módulo puro.
//
//   node --test web/src/material.test.mjs

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  MATERIAL_PADRAO,
  LAYOUT_FOLHA,
  PAPEL,
  PAPEIS_OCULTOS_NO_ALUNO_PADRAO,
  TIPO_GRUPO,
  VERSAO_MATERIAL,
  blocoVisivel,
  blocosDoGrupo,
  blocosVisiveis,
  duplicarGrupo,
  faixaDoGrupo,
  modeloDeExercicio,
  indiceForaDoGrupo,
  moverGrupo,
  nomeDeGrupoLivre,
  prefixoDoGrupo,
  comMaterial,
  ehGrupoDeExercicio,
  grupoDoMaterial,
  gruposDoDocumento,
  materialDoDocumento,
  nomeDoGrupo,
  normalizarMaterial,
  papelDoBloco,
  papelEfetivo,
  resumoDoMaterial,
} from './material.mts';

const bloco = (id, dados = {}) => ({ id, tipo: 'paragrafo', dados });

test('sem marcação, todo bloco entra em todas as versões', () => {
  const texto = bloco('p1');
  assert.equal(blocoVisivel(texto, MATERIAL_PADRAO), true);
  const aluno = normalizarMaterial({ versao: VERSAO_MATERIAL.ALUNO });
  assert.equal(blocoVisivel(texto, aluno), true);
  const soExercicios = normalizarMaterial({ somenteExercicios: true });
  assert.equal(blocoVisivel(texto, soExercicios), false);
});

test('a versão do aluno omite dica, resolução e orientação — e só elas', () => {
  const aluno = normalizarMaterial({ versao: VERSAO_MATERIAL.ALUNO });
  assert.deepEqual([...aluno.ocultosNoAluno], [...PAPEIS_OCULTOS_NO_ALUNO_PADRAO]);
  for (const papel of [PAPEL.DICA, PAPEL.RESOLUCAO, PAPEL.ORIENTACAO]) {
    assert.equal(blocoVisivel(bloco('x', { _papel: papel }), aluno), false, papel);
    assert.equal(blocoVisivel(bloco('x', { _papel: papel }), MATERIAL_PADRAO), true, papel);
  }
  assert.equal(blocoVisivel(bloco('e', { _papel: PAPEL.ENUNCIADO }), aluno), true);
});

test('a configuração escolhida pelo autor manda: dá para mostrar a resolução ao aluno', () => {
  const aluno = normalizarMaterial({ versao: VERSAO_MATERIAL.ALUNO, ocultosNoAluno: [PAPEL.DICA] });
  assert.equal(blocoVisivel(bloco('r', { _papel: PAPEL.RESOLUCAO }), aluno), true);
  assert.equal(blocoVisivel(bloco('d', { _papel: PAPEL.DICA }), aluno), false);
  assert.equal(blocoVisivel(bloco('o', { _papel: PAPEL.ORIENTACAO }), aluno), true);
});

test('o papel do grupo vale para os blocos sem marcação própria', () => {
  const material = normalizarMaterial({ grupos: { 'exercicio-1': { papel: PAPEL.RESOLUCAO } } });
  const membro = bloco('m1', { _grupo: 'exercicio-1' });
  assert.equal(papelEfetivo(membro, material), PAPEL.RESOLUCAO);
  const proprio = bloco('m2', { _grupo: 'exercicio-1', _papel: PAPEL.ENUNCIADO });
  assert.equal(papelEfetivo(proprio, material), PAPEL.ENUNCIADO);
  assert.equal(papelEfetivo(bloco('solta'), material), null);
});

test('ocultar não apaga: o bloco e o grupo continuam no documento', () => {
  const material = normalizarMaterial({ grupos: { 'exercicio-1': { ocultoNaImpressao: true } } });
  const oculto = bloco('m1', { _grupo: 'exercicio-1' });
  assert.equal(blocoVisivel(oculto, material), false);
  assert.deepEqual(blocosDoGrupo([oculto], 'exercicio-1').map((b) => b.id), ['m1']);
  assert.equal(blocoVisivel(bloco('x', { _oculto: true }), MATERIAL_PADRAO), false);
});

test('somente exercícios mantém os grupos de exercício e deixa o texto corrido fora', () => {
  const blocos = [
    bloco('cap', { titulo: 'Capítulo' }),
    bloco('e1', { _grupo: 'exercicio-banquete' }),
    bloco('e1-dica', { _grupo: 'exercicio-banquete', _papel: PAPEL.DICA }),
    bloco('ref', { _grupo: 'notas-do-curso' }),
    bloco('fim'),
  ];
  const material = normalizarMaterial({
    somenteExercicios: true,
    grupos: { 'notas-do-curso': { tipo: TIPO_GRUPO.OUTRO } },
  });
  assert.deepEqual(blocosVisiveis(blocos, material).map((b) => b.id), ['e1', 'e1-dica']);
});

test('somente texto principal oculta exercícios sem apagar o conteúdo', () => {
  const blocos = [bloco('texto'), bloco('e1', { _grupo: 'exercicio-1' })];
  const material = normalizarMaterial({ somenteTextoPrincipal: true });
  assert.deepEqual(blocosVisiveis(blocos, material).map((b) => b.id), ['texto']);
  assert.equal(normalizarMaterial({ somenteTextoPrincipal: 'sim' }).somenteTextoPrincipal, false);
});

test('o grupo pode solicitar página própria', () => {
  const material = normalizarMaterial({ grupos: { e: { paginaPropria: true } } });
  assert.equal(grupoDoMaterial(material, 'e').paginaPropria, true);
  assert.equal(grupoDoMaterial(MATERIAL_PADRAO, 'e').paginaPropria, false);
});

test('grupos do documento saem na ordem da primeira aparição, com os IDs de cada um', () => {
  const blocos = [
    bloco('a', { _grupo: ' exercicio-2 ' }),
    bloco('b'),
    bloco('c', { _grupo: 'exercicio-1', _papel: PAPEL.RESOLUCAO }),
    bloco('d', { _grupo: 'exercicio-2' }),
  ];
  const material = normalizarMaterial({ grupos: { 'exercicio-1': { tipo: TIPO_GRUPO.DUPLA, titulo: 'Em dupla' } } });
  const grupos = gruposDoDocumento(blocos, material);
  assert.deepEqual(grupos.map((g) => g.nome), ['exercicio-2', 'exercicio-1']);
  assert.deepEqual(grupos[0].blocos, ['a', 'd']);
  assert.deepEqual(grupos[1].blocos, ['c']);
  assert.equal(grupos[1].tipo, TIPO_GRUPO.DUPLA);
  assert.equal(grupos[1].titulo, 'Em dupla');
  assert.equal(grupos[0].tipo, TIPO_GRUPO.PROPOSTO);
  assert.equal(ehGrupoDeExercicio(grupos[0]), true);
});

test('leitura tolerante: lixo no cabeçalho cai no padrão e não inventa grupo', () => {
  const material = normalizarMaterial({
    versao: 'revisor', somenteExercicios: 'sim', ocultosNoAluno: ['resolucao', 'inventado'],
    grupos: { '': { tipo: 'proposto' }, '  ': {}, 'x': { tipo: 'qualquer', ocultoNaImpressao: 'sim' } },
  });
  assert.equal(material.versao, VERSAO_MATERIAL.PROFESSOR);
  assert.equal(material.somenteExercicios, false);
  assert.equal(material.layout, LAYOUT_FOLHA.UMA_COLUNA);
  assert.deepEqual([...material.ocultosNoAluno], [PAPEL.RESOLUCAO]);
  assert.deepEqual(Object.keys(material.grupos), ['x']);
  assert.equal(material.grupos.x.tipo, TIPO_GRUPO.PROPOSTO);
  assert.equal(material.grupos.x.ocultoNaImpressao, false);
  assert.deepEqual(materialDoDocumento({ material: { versao: 'aluno' } }).versao, VERSAO_MATERIAL.ALUNO);
  assert.equal(materialDoDocumento(null).versao, VERSAO_MATERIAL.PROFESSOR);
});

test('o layout da folha é persistido, validado e não se perde ao trocar versão ou recorte', () => {
  const material = normalizarMaterial({
    layout: LAYOUT_FOLHA.DUAS_COLUNAS,
    somenteExercicios: true,
    versao: VERSAO_MATERIAL.ALUNO,
  });
  assert.equal(material.layout, LAYOUT_FOLHA.DUAS_COLUNAS);
  const salvo = comMaterial({ titulo: 'Aula' }, material);
  const reaberto = materialDoDocumento(salvo);
  assert.equal(reaberto.layout, LAYOUT_FOLHA.DUAS_COLUNAS);
  assert.equal(reaberto.somenteExercicios, true);
  assert.equal(reaberto.versao, VERSAO_MATERIAL.ALUNO);
  assert.equal(normalizarMaterial({ layout: 'grade-livre' }).layout, LAYOUT_FOLHA.UMA_COLUNA);
});

test('a configuração viaja no cabeçalho sem apagar os outros metadados', () => {
  const meta = { titulo: 'Trabalho', material: { versao: 'aluno' } };
  const novo = comMaterial(meta, normalizarMaterial({ versao: VERSAO_MATERIAL.ALUNO, somenteExercicios: true }));
  assert.equal(novo.titulo, 'Trabalho');
  assert.equal(meta.material.versao, 'aluno', 'não muta o original');
  assert.equal(novo.material.somenteExercicios, true);
  assert.equal(normalizarMaterial(novo.material).somenteExercicios, true);
});

test('nome e papel do bloco: só o que está marcado', () => {
  assert.equal(nomeDoGrupo(bloco('a', { _grupo: '  ' })), '');
  assert.equal(nomeDoGrupo(bloco('a')), '');
  assert.equal(nomeDoGrupo(bloco('a', { _grupo: ' g ' })), 'g');
  assert.equal(papelDoBloco(bloco('a', { _papel: 'resolucao' })), PAPEL.RESOLUCAO);
  assert.equal(papelDoBloco(bloco('a', { _papel: 'resposta' })), null);
  assert.equal(grupoDoMaterial(MATERIAL_PADRAO, 'nao-configurado').tipo, TIPO_GRUPO.PROPOSTO);
});

test('resumo do material para a interface', () => {
  assert.equal(resumoDoMaterial(MATERIAL_PADRAO), 'Versão do professor');
  assert.equal(resumoDoMaterial(normalizarMaterial({ versao: 'aluno' })), 'Versão do aluno');
  assert.equal(resumoDoMaterial(normalizarMaterial({ versao: 'aluno', somenteExercicios: true })),
    'Versão do aluno · somente exercícios');
});

test('o grupo se move como uma unidade, sem trocar a ordem interna', () => {
  const blocos = [
    bloco('a1', { _grupo: 'a' }),
    bloco('a2', { _grupo: 'a' }),
    bloco('solto'),
    bloco('b1', { _grupo: 'b' }),
    bloco('b2', { _grupo: 'b' }),
  ];
  assert.deepEqual(moverGrupo(blocos, 'b', -1).map((b) => b.id),
    ['a1', 'a2', 'b1', 'b2', 'solto']);
  assert.deepEqual(moverGrupo(blocos, 'a', 1).map((b) => b.id),
    ['solto', 'a1', 'a2', 'b1', 'b2']);
  // nos extremos não há para onde mover
  assert.equal(moverGrupo(blocos, 'a', -1), null);
  assert.equal(moverGrupo(blocos, 'b', 1), null);
  // grupo inexistente ou partido não se move
  assert.equal(moverGrupo(blocos, 'nao-existe', 1), null);
  const partido = [bloco('x1', { _grupo: 'x' }), bloco('meio'), bloco('x2', { _grupo: 'x' })];
  assert.equal(faixaDoGrupo(partido, 'x'), null);
  assert.equal(moverGrupo(partido, 'x', 1), null);
});

test('duplicar o grupo gera IDs novos, nome novo e remapeia os vínculos internos', () => {
  const blocos = [
    bloco('e1', { _grupo: 'exercicio' }),
    bloco('e-nota', { _grupo: 'exercicio', blocoLateral: 'e1' }),
    bloco('depois'),
  ];
  let n = 0;
  const resultado = duplicarGrupo(blocos, 'exercicio', () => `novo${++n}`);
  assert.ok(resultado);
  assert.equal(resultado.grupo, 'exercicio-copia');
  assert.deepEqual(resultado.ids, ['novo1', 'novo2']);
  assert.deepEqual(resultado.blocos.map((b) => b.id), ['e1', 'e-nota', 'novo1', 'novo2', 'depois']);
  const [copia, copiaNota] = resultado.blocos.slice(2, 4);
  assert.equal(nomeDoGrupo(copia), 'exercicio-copia');
  assert.equal(nomeDoGrupo(copiaNota), 'exercicio-copia');
  assert.equal(copiaNota.dados.blocoLateral, 'novo1');
  // a cópia não é a segunda metade do original: são dois grupos
  assert.deepEqual(gruposDoDocumento(resultado.blocos, MATERIAL_PADRAO).map((g) => g.nome),
    ['exercicio', 'exercicio-copia']);
  // duplicar de novo não colide com o nome da primeira cópia
  const outra = duplicarGrupo(resultado.blocos, 'exercicio', () => `outro${++n}`);
  assert.equal(outra.grupo, 'exercicio-copia-2');
});

test('um exercício novo nunca entra no meio de outro', () => {
  const blocos = [bloco('t'), bloco('a1', { _grupo: 'a' }), bloco('a2', { _grupo: 'a' }), bloco('a3', { _grupo: 'a' }), bloco('b1', { _grupo: 'b' }), bloco('u')];
  assert.equal(indiceForaDoGrupo(blocos, 2), 4, 'selecionado o título do exercício: vai para depois dele');
  assert.equal(indiceForaDoGrupo(blocos, 1), 1, 'antes do exercício continua antes');
  assert.equal(indiceForaDoGrupo(blocos, 4), 4, 'entre dois exercícios continua entre eles');
  assert.equal(indiceForaDoGrupo(blocos, 6), 6, 'no fim do documento');
  assert.equal(indiceForaDoGrupo(blocos, 0), 0, 'no começo do documento');
});

test('modelos de atividade já vêm marcados, com campos a preencher e sem $$', () => {
  const proposto = modeloDeExercicio(TIPO_GRUPO.PROPOSTO, 'exercicio-1');
  assert.deepEqual(proposto.map((b) => b.dados._papel), ['enunciado', 'enunciado', 'enunciado']);
  // Título numerado, enunciado e a caixa: a resposta é escrita no papel, e o
  // gabarito mora dentro da caixa, para as duas versões terem o mesmo layout.
  assert.deepEqual(proposto.map((b) => b.tipo), ['exercicio-titulo', 'paragrafo', 'espaco-resposta']);
  assert.equal(proposto[2].dados.estilo, 'caixa');
  assert.ok(String(proposto[2].dados.resposta).length > 10);
  assert.ok(proposto.every((b) => b.dados._grupo === 'exercicio-1'));
  assert.ok(proposto.filter((b) => b.tipo === 'paragrafo')
    .every((b) => String(b.dados.texto).length > 20));

  assert.deepEqual(modeloDeExercicio(TIPO_GRUPO.RESOLVIDO, 'x').map((b) => b.dados._papel),
    ['enunciado', 'enunciado', 'resolucao']);
  assert.deepEqual(modeloDeExercicio(TIPO_GRUPO.DUPLA, 'y').map((b) => b.dados._papel),
    ['enunciado', 'enunciado', 'enunciado', 'orientacao']);

  // Regra do AGENTS: `$$` no meio de parágrafo quebra o texto.
  assert.equal(JSON.stringify(modeloDeExercicio(TIPO_GRUPO.PROPOSTO, 'z')).includes('$$'), false);

  assert.equal(nomeDeGrupoLivre([
    bloco('a', { _grupo: 'exercicio-1' }), bloco('b', { _grupo: 'exercicio-2' }),
  ], 'exercicio'), 'exercicio-3');
  assert.equal(nomeDeGrupoLivre([bloco('a')], 'exercicio'), 'exercicio-1');
  assert.equal(prefixoDoGrupo(TIPO_GRUPO.DUPLA), 'atividade-dupla');
  assert.equal(prefixoDoGrupo(TIPO_GRUPO.RESOLVIDO), 'exercicio-resolvido');
});

test('grupos com nomes de propriedades de Object mantêm as regras de impressão após salvar', () => {
  const material = normalizarMaterial({ grupos: { ['__proto__']: { ocultoNaImpressao: true } } });
  const reaberto = normalizarMaterial(JSON.parse(JSON.stringify(material)));
  assert.equal(blocoVisivel({ dados: { _grupo: '__proto__' } }, reaberto), false);
  assert.equal(grupoDoMaterial(reaberto, 'constructor').tipo, TIPO_GRUPO.PROPOSTO);
});
