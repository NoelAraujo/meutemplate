// ============================================================================
// SISTEMA DE CITAÇÃO NA BARRA — autor-data (SOBRENOME, 2020) ou numérico [1].
//
// A opção SÓ EXISTE nos templates autorais (Artbook e as páginas limpas). Os
// institucionais seguem a norma da instituição (`perfis/estilo-citacao.mts`):
// a seção some do menu e, mesmo que o arquivo traga a escolha gravada, o
// paginador e a exportação a ignoram.
//
// Como o Material, a escolha mora no cabeçalho do projeto (`m.citacao`): é a
// MESMA que a folha, a impressão e o `.tex` leem, e sobrevive ao F5.
// ============================================================================

import * as st from '../state.ts';
import { escolhaDeCitacao, perfilEscolheCitacao, type EscolhaDeCitacao } from '../perfis/estilo-citacao.mts';

export interface DepsDaCitacao {
  /** Redesenha a folha com o documento que está no estado. */
  renderizar(opcoes?: { inspetor?: boolean }): boolean | undefined;
}

export function criarCitacaoDoDocumento(deps: DepsDaCitacao) {
  const itens: Array<{ escolha: EscolhaDeCitacao; botao: HTMLElement | null; valor: HTMLElement | null }> = [
    { escolha: 'autor-data', botao: document.getElementById('citacao-autor-data'), valor: document.getElementById('valor-citacao-autor-data') },
    { escolha: 'numerico', botao: document.getElementById('citacao-numerico'), valor: document.getElementById('valor-citacao-numerico') },
  ];
  const secao = document.getElementById('secao-citacao');

  const atual = (): EscolhaDeCitacao => escolhaDeCitacao(st.doc.metadadosAcademicos);
  const permitido = (): boolean => perfilEscolheCitacao(st.doc.estilo?.id ?? 'artbook');

  /** O menu reflete o projeto — e some inteiro num template institucional. */
  function sincronizar(): void {
    const visivel = permitido();
    if (secao) secao.hidden = !visivel;
    const escolha = atual();
    for (const { escolha: esta, botao, valor } of itens) {
      if (botao) botao.hidden = !visivel;
      const marcado = esta === escolha;
      botao?.setAttribute('aria-checked', String(marcado));
      botao?.setAttribute('aria-pressed', String(marcado));
      if (valor) valor.textContent = marcado ? 'ativo' : '—';
    }
  }

  /** Grava a escolha no cabeçalho do projeto e redesenha (o Ctrl+Z desfaz). */
  function aplicar(escolha: EscolhaDeCitacao): void {
    if (!permitido() || escolha === atual()) return;
    st.checkpoint();
    // O autor-data é o padrão: não grava nada (o arquivo fica como era).
    const meta = { ...(st.doc.metadadosAcademicos ?? {}) } as Record<string, unknown>;
    delete meta.citacao;
    st.doc.metadadosAcademicos = escolha === 'numerico' ? { ...meta, citacao: 'numerico' } : meta;
    sincronizar();
    deps.renderizar({ inspetor: true });
  }

  for (const { escolha, botao } of itens) botao?.addEventListener('click', () => aplicar(escolha));
  sincronizar();
  return { sincronizar, aplicar };
}
