// filepath: web/src/ui/material.ts
// ============================================================================
// MATERIAL NA BARRA — a versão do documento (professor / aluno) e o recorte
// "somente exercícios".
//
// O comportamento é só a PONTE entre o menu (Documento → Material) e o que o
// `material.mts` decide. A configuração mora em `m.material` do projeto, então
// a escolha sobrevive ao F5 e é a MESMA que o paginador e a exportação leem —
// trocar a versão aqui muda a folha, a impressão e o `.tex` de uma vez.
//
// Nada é apagado: os blocos omitidos continuam no projeto, na lista do editor
// e (comentados) no `.tex`.
// ============================================================================

import * as st from '../state.ts';
import {
  PAPEL,
  LAYOUT_FOLHA,
  ROTULO_PAPEL,
  VERSAO_MATERIAL,
  comMaterial,
  gruposDoDocumento,
  materialDoDocumento,
  normalizarMaterial,
  type Material,
  type Papel,
} from '../material.mts';

export interface DepsDoMaterial {
  /** Redesenha a folha com o documento que está no estado. */
  renderizar(opcoes?: { inspetor?: boolean }): boolean | undefined;
}

export function criarMaterialDoDocumento(deps: DepsDoMaterial) {
  const botaoProfessor = document.getElementById('material-professor');
  const botaoAluno = document.getElementById('material-aluno');
  const botaoSomenteExercicios = document.getElementById('material-somente-exercicios');
  const botaoSomenteTextoPrincipal = document.getElementById('material-somente-texto-principal');
  const botaoUmaColuna = document.getElementById('material-layout-uma-coluna');
  const botaoDuasColunas = document.getElementById('material-layout-duas-colunas');
  const valorProfessor = document.getElementById('valor-material-professor');
  const valorAluno = document.getElementById('valor-material-aluno');
  const valorSomenteExercicios = document.getElementById('valor-material-somente-exercicios');
  // Uma caixa por categoria que a versão do aluno pode omitir.
  const categorias: Array<{ papel: Papel; botao: HTMLElement | null; valor: HTMLElement | null }> =
    [PAPEL.DICA, PAPEL.RESOLUCAO, PAPEL.ORIENTACAO, PAPEL.ENUNCIADO].map((papel) => ({
      papel,
      botao: document.getElementById(`material-aluno-${papel === PAPEL.ORIENTACAO ? 'orientacao' : papel}`),
      valor: document.getElementById(`valor-material-aluno-${papel === PAPEL.ORIENTACAO ? 'orientacao' : papel}`),
    }));

  function atual(): Material {
    return materialDoDocumento(st.doc.metadadosAcademicos);
  }

  /**
   * A seção inteira some enquanto o documento não tem exercício nenhum: falar
   * em "versão do aluno" num texto sem grupos só polui o menu. Volta sozinha
   * no primeiro bloco com `_grupo`.
   */
  function sincronizarVisibilidade(): void {
    const temExercicios = gruposDoDocumento(st.doc.blocks, atual()).length > 0;
    const ids = [
      'secao-material', 'material-professor', 'material-aluno',
      'material-somente-exercicios', 'material-somente-texto-principal',
      'material-layout-uma-coluna', 'material-layout-duas-colunas',
      'material-aluno-dica', 'material-aluno-resolucao', 'material-aluno-orientacao', 'material-aluno-enunciado',
    ];
    for (const id of ids) {
      const el = document.getElementById(id);
      if (el) el.hidden = !temExercicios;
    }
  }

  /** O menu reflete o projeto — inclusive depois de abrir outro documento. */
  function sincronizar(): void {
    sincronizarVisibilidade();
    const material = atual();
    const aluno = material.versao === VERSAO_MATERIAL.ALUNO;
    for (const [botao, marcado] of [
      [botaoProfessor, !aluno], [botaoAluno, aluno],
    ] as const) {
      botao?.setAttribute('aria-checked', String(marcado));
      botao?.setAttribute('aria-pressed', String(marcado));
    }
    botaoSomenteExercicios?.setAttribute('aria-checked', String(material.somenteExercicios));
    botaoSomenteTextoPrincipal?.setAttribute('aria-checked', String(material.somenteTextoPrincipal));
    botaoSomenteExercicios?.setAttribute('aria-pressed', String(material.somenteExercicios));
    for (const [botao, marcado] of [
      [botaoUmaColuna, material.layout === LAYOUT_FOLHA.UMA_COLUNA],
      [botaoDuasColunas, material.layout === LAYOUT_FOLHA.DUAS_COLUNAS],
    ] as const) {
      botao?.setAttribute('aria-checked', String(marcado));
      botao?.setAttribute('aria-pressed', String(marcado));
    }
    if (valorProfessor) valorProfessor.textContent = aluno ? '—' : 'ativo';
    if (valorAluno) valorAluno.textContent = aluno ? 'ativo' : '—';
    if (valorSomenteExercicios) {
      valorSomenteExercicios.textContent = material.somenteExercicios ? 'Ligado' : 'Desligado';
    }
    const valorTextoPrincipal = document.getElementById('valor-material-somente-texto-principal');
    if (valorTextoPrincipal) valorTextoPrincipal.textContent = material.somenteTextoPrincipal ? 'Ligado' : 'Desligado';
    for (const { papel, botao, valor } of categorias) {
      const oculta = material.ocultosNoAluno.includes(papel);
      botao?.setAttribute('aria-checked', String(oculta));
      botao?.setAttribute('aria-pressed', String(oculta));
      if (valor) valor.textContent = oculta ? 'oculta' : 'mostra';
      botao?.setAttribute('title', `${ROTULO_PAPEL[papel]}: ${oculta ? 'não aparece' : 'aparece'} na versão do aluno`);
    }
  }

  /**
   * Grava a escolha no cabeçalho do projeto e redesenha. `checkpoint` deixa o
   * Ctrl+Z devolver a versão anterior — é uma decisão do documento.
   */
  function aplicar(mudanca: Partial<Material>): void {
    const novo = normalizarMaterial({ ...atual(), ...mudanca });
    if (JSON.stringify(novo) === JSON.stringify(atual())) return;
    st.checkpoint();
    st.doc.metadadosAcademicos = comMaterial(st.doc.metadadosAcademicos, novo);
    sincronizar();
    deps.renderizar({ inspetor: true });
  }

  botaoProfessor?.addEventListener('click', () => aplicar({ versao: VERSAO_MATERIAL.PROFESSOR }));
  botaoAluno?.addEventListener('click', () => aplicar({ versao: VERSAO_MATERIAL.ALUNO }));
  botaoSomenteExercicios?.addEventListener('click', () => aplicar({ somenteExercicios: !atual().somenteExercicios, somenteTextoPrincipal: false }));
  botaoSomenteTextoPrincipal?.addEventListener('click', () => aplicar({ somenteTextoPrincipal: !atual().somenteTextoPrincipal, somenteExercicios: false }));
  botaoUmaColuna?.addEventListener('click', () => aplicar({ layout: LAYOUT_FOLHA.UMA_COLUNA }));
  botaoDuasColunas?.addEventListener('click', () => aplicar({ layout: LAYOUT_FOLHA.DUAS_COLUNAS }));
  for (const { papel, botao } of categorias) {
    botao?.addEventListener('click', () => {
      const material = atual();
      const ocultosNoAluno = material.ocultosNoAluno.includes(papel)
        ? material.ocultosNoAluno.filter((outro) => outro !== papel)
        : [...material.ocultosNoAluno, papel];
      aplicar({ ocultosNoAluno });
    });
  }

  sincronizar();
  return { sincronizar, aplicar };
}
