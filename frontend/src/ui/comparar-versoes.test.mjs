// Comparar versões: a lógica pura da cópia do documento e da rolagem.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ROTULO_VERSAO,
  documentoDaOutraVersao,
  documentoDaVersao,
  escalaDaComparacao,
  outraVersao,
  preferenciaArmazenada,
  rolagemProporcional,
  rotuloDaVersao,
  valorDaPreferencia,
  versaoDoDocumento,
} from './comparar-versoes.mts';
import { PAPEL, VERSAO_MATERIAL, materialDoDocumento, blocoVisivel } from '../material.mts';

const bloco = (id, dados = {}) => ({ id, tipo: 'paragrafo', dados });

test('a outra versão é sempre a oposta: aluno ↔ professor', () => {
  assert.equal(outraVersao(VERSAO_MATERIAL.PROFESSOR), VERSAO_MATERIAL.ALUNO);
  assert.equal(outraVersao(VERSAO_MATERIAL.ALUNO), VERSAO_MATERIAL.PROFESSOR);
  assert.equal(rotuloDaVersao(VERSAO_MATERIAL.ALUNO), ROTULO_VERSAO[VERSAO_MATERIAL.ALUNO]);
  assert.equal(rotuloDaVersao(VERSAO_MATERIAL.PROFESSOR), ROTULO_VERSAO[VERSAO_MATERIAL.PROFESSOR]);
  assert.match(ROTULO_VERSAO[VERSAO_MATERIAL.ALUNO], /campos em branco/);
  assert.match(ROTULO_VERSAO[VERSAO_MATERIAL.PROFESSOR], /gabarito/);
});

test('documentoDaOutraVersao troca o material SEM mutar o documento salvo', () => {
  const original = {
    blocks: [bloco('p1'), bloco('r1', { _papel: PAPEL.RESOLUCAO })],
    estilo: { id: 'artbook', versao: 1 },
    metadadosAcademicos: {
      titulo: 'Aula',
      material: {
        versao: VERSAO_MATERIAL.PROFESSOR,
        somenteExercicios: true,
        somenteTextoPrincipal: false,
        layout: 'duas-colunas',
        ocultosNoAluno: [PAPEL.DICA],
        grupos: { 'exercicio-1': { tipo: 'proposto', titulo: 'Banquete', papel: null } },
      },
    },
    literal: false,
  };
  const antes = structuredClone(original);
  const outra = documentoDaOutraVersao(original);

  assert.equal(outra.metadadosAcademicos.material.versao, VERSAO_MATERIAL.ALUNO);
  assert.equal(versaoDoDocumento(outra), VERSAO_MATERIAL.ALUNO);
  assert.equal(versaoDoDocumento(original), VERSAO_MATERIAL.PROFESSOR, 'o doc de origem fica intocado');
  assert.deepEqual(original, antes, 'nem o cabeçalho nem os blocos mudam');
  assert.notEqual(outra.metadadosAcademicos, original.metadadosAcademicos, 'o cabeçalho é outro objeto');
  assert.equal(outra.metadadosAcademicos.titulo, 'Aula');
  assert.equal(outra.blocks, original.blocks, 'os blocos podem ser compartilhados (o paginador só lê)');

  // O resto da configuração do material acompanha a cópia.
  const material = materialDoDocumento(outra.metadadosAcademicos);
  assert.equal(material.somenteExercicios, true);
  assert.equal(material.layout, 'duas-colunas');
  assert.deepEqual([...material.ocultosNoAluno], [PAPEL.DICA]);
  assert.equal(material.grupos['exercicio-1'].titulo, 'Banquete');

  // E a regra que o paginador vai aplicar usa a versão trocada (num doc sem
  // o recorte "somente exercícios", que tiraria qualquer bloco solto).
  const versaoSimples = documentoDaOutraVersao({
    blocks: [bloco('d', { _papel: PAPEL.DICA }), bloco('r', { _papel: PAPEL.RESOLUCAO })],
    metadadosAcademicos: { material: { versao: VERSAO_MATERIAL.PROFESSOR, ocultosNoAluno: [PAPEL.DICA] } },
  });
  const materialSimples = materialDoDocumento(versaoSimples.metadadosAcademicos);
  assert.equal(blocoVisivel(versaoSimples.blocks[0], materialSimples), false, 'dica oculta na cópia do aluno');
  assert.equal(blocoVisivel(versaoSimples.blocks[1], materialSimples), true, 'resolução não está na lista de ocultos');
  const alunoComPadrao = documentoDaVersao({
    blocks: [bloco('r1', { _papel: PAPEL.RESOLUCAO })],
    metadadosAcademicos: { material: { versao: VERSAO_MATERIAL.PROFESSOR } },
  }, VERSAO_MATERIAL.ALUNO);
  assert.equal(blocoVisivel(alunoComPadrao.blocks[0], materialDoDocumento(alunoComPadrao.metadadosAcademicos)), false);
});

test('sem material no cabeçalho o padrão é professor; a cópia é aluno', () => {
  const doc = { blocks: [], metadadosAcademicos: {} };
  assert.equal(versaoDoDocumento(doc), VERSAO_MATERIAL.PROFESSOR);
  const outra = documentoDaOutraVersao(doc);
  assert.equal(versaoDoDocumento(outra), VERSAO_MATERIAL.ALUNO);
  assert.equal(versaoDoDocumento(doc), VERSAO_MATERIAL.PROFESSOR);
  assert.deepEqual(doc.metadadosAcademicos, {});
});

test('partindo do aluno, a outra versão é professor e mostra a resolução', () => {
  const doc = {
    blocks: [bloco('r', { _papel: PAPEL.RESOLUCAO })],
    metadadosAcademicos: { material: { versao: VERSAO_MATERIAL.ALUNO } },
  };
  const outra = documentoDaOutraVersao(doc);
  assert.equal(versaoDoDocumento(outra), VERSAO_MATERIAL.PROFESSOR);
  assert.equal(blocoVisivel(outra.blocks[0], materialDoDocumento(outra.metadadosAcademicos)), true);
  assert.equal(blocoVisivel(doc.blocks[0], materialDoDocumento(doc.metadadosAcademicos)), false);
});

test('rolagem proporcional mapeia a faixa das duas colunas (e prende nas pontas)', () => {
  // origem rola de 0..1000, destino de 0..500
  assert.equal(rolagemProporcional(0, 1500, 500, 1000, 500), 0);
  assert.equal(rolagemProporcional(500, 1500, 500, 1000, 500), 250);
  assert.equal(rolagemProporcional(1000, 1500, 500, 1000, 500), 500);
  assert.equal(rolagemProporcional(2000, 1500, 500, 1000, 500), 500, 'passou do fim, fica no fim');
  assert.equal(rolagemProporcional(-50, 1500, 500, 1000, 500), 0, 'negativo fica no começo');
  // destino que não rola não se move
  assert.equal(rolagemProporcional(400, 1500, 500, 500, 500), 0);
  // origem que não rola começa no topo do destino
  assert.equal(rolagemProporcional(400, 500, 500, 1000, 500), 0);
  // arredonda para pixel inteiro
  assert.ok(Number.isInteger(rolagemProporcional(333, 1500, 500, 1001, 500)));
});

test('a escala da comparação cabe na coluna e não aumenta além do zoom do editor', () => {
  // folha de 600px, coluna de 300px: encolhe pela metade
  assert.equal(escalaDaComparacao(1, 300, 600), 0.5);
  // zoom do editor menor que o encaixe: prevalece o zoom do editor
  assert.equal(escalaDaComparacao(0.4, 300, 600), 0.4);
  // largura inválida não inventa 0 nem NaN
  assert.equal(escalaDaComparacao(1, 0, 600), 1);
  assert.equal(escalaDaComparacao(1, 300, 0), 1);
  assert.equal(escalaDaComparacao(0, 300, 600), 0.5);
});

test('a preferência de sessão só liga com "sim"', () => {
  assert.equal(preferenciaArmazenada('sim'), true);
  assert.equal(preferenciaArmazenada('nao'), false);
  assert.equal(preferenciaArmazenada(null), false);
  assert.equal(preferenciaArmazenada(undefined), false);
  assert.equal(valorDaPreferencia(true), 'sim');
  assert.equal(valorDaPreferencia(false), 'nao');
});
