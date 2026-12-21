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
import {
  chamadaEhNumerica,
  escolhaDeCitacao,
  estiloDeCitacao,
  perfilEscolheCitacao,
  type EscolhaDeCitacao,
} from '../perfis/estilo-citacao.mts';

export interface DepsDaCitacao {
  /** Redesenha a folha com o documento que está no estado. */
  renderizar(opcoes?: { inspetor?: boolean }): boolean | undefined;
}

const DICA_PADRAO: Record<EscolhaDeCitacao, string> = {
  'autor-data': 'Sistema ABNT autor-data: a chamada mostra o sobrenome e o ano, e a lista fica em ordem alfabética',
  numerico: 'Sistema numérico: a chamada mostra o número, e a lista é numerada na ordem de citação',
};

export function criarCitacaoDoDocumento(deps: DepsDaCitacao) {
  const itens: Array<{ escolha: EscolhaDeCitacao; botao: HTMLButtonElement | null; valor: HTMLElement | null }> = [
    { escolha: 'autor-data', botao: document.getElementById('citacao-autor-data') as HTMLButtonElement | null, valor: document.getElementById('valor-citacao-autor-data') },
    { escolha: 'numerico', botao: document.getElementById('citacao-numerico') as HTMLButtonElement | null, valor: document.getElementById('valor-citacao-numerico') },
  ];
  const secao = document.getElementById('secao-citacao');

  const perfilAtual = (): string => st.doc.estilo?.id ?? 'artbook';
  const atual = (): EscolhaDeCitacao => escolhaDeCitacao(st.doc.metadadosAcademicos);
  const permitido = (): boolean => perfilEscolheCitacao(perfilAtual());

  /** O menu e o ribbon refletem o projeto; em templates institucionais ficam visíveis e travados com explicação. */
  function sincronizar(): void {
    const livre = permitido();
    const estiloEfetivo = estiloDeCitacao(perfilAtual(), atual());
    const escolhaEfetiva: EscolhaDeCitacao = chamadaEhNumerica(estiloEfetivo) ? 'numerico' : 'autor-data';
    if (secao) secao.hidden = false;
    const dicaFixa = escolhaEfetiva === 'numerico'
      ? 'Sistema de citação fixado pelo modelo (numérico). Não pode ser alterado neste template.'
      : 'Sistema de citação fixado pelo modelo (autor-data ABNT). Não pode ser alterado neste template.';
    for (const { escolha: esta, botao, valor } of itens) {
      if (botao) {
        botao.hidden = false;
        botao.disabled = !livre;
        botao.title = livre ? DICA_PADRAO[esta] : dicaFixa;
      }
      const marcado = esta === escolhaEfetiva;
      botao?.setAttribute('aria-checked', String(marcado));
      botao?.setAttribute('aria-pressed', String(marcado));
      if (valor) valor.textContent = marcado ? (livre ? 'ativo' : 'fixo') : '—';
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
