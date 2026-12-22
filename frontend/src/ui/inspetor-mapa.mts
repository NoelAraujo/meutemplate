// filepath: web/src/ui/inspetor-mapa.mts
// ============================================================================
// MAPA DAS PÁGINAS — peças comuns do inspetor de pré-textuais (HTML puro).
//
// Cada perfil monta o seu mapa em `inspetor-mapa-<perfil>.mts` com estas
// peças, e se registra em `inspetor-mapas.mts`. Visual: docs/design/
// mockup-inspetor.html (#d). Seleção só com fundo, sem barra lateral; nada
// em caixa-alta. CSS: bloco "mapa das páginas" em css/inspetor.css (.pm-*).
// ============================================================================

import { TITULACOES_ORIENTADOR } from '../perfis/orientacao-ita.mts';
import { esc } from '../esc.ts';
import type { DadosInspetor } from './inspetor-campos.mts';

export const ICONE_CADEADO = '<svg class="pm-cadeado" viewBox="0 0 16 16" width="12" height="12" aria-hidden="true" focusable="false"><path fill="currentColor" d="M5 7V5a3 3 0 1 1 6 0v2h.5A1.5 1.5 0 0 1 13 8.5v5a1.5 1.5 0 0 1-1.5 1.5h-7A1.5 1.5 0 0 1 3 13.5v-5A1.5 1.5 0 0 1 4.5 7H5Zm1.5 0h3V5a1.5 1.5 0 0 0-3 0v2Z"/></svg>';

/** Uma linha do mapa: miniatura, nome (com selo/legenda) e, à direita, cadeado ou interruptor. */
export function linhaDePagina(opcoes: {
  id: string; nome: string; extra?: string; legenda?: string;
  chave?: string; ligada?: boolean; subtela?: string;
}): string {
  const { id, nome, extra = '', legenda = '', chave, ligada = true, subtela } = opcoes;
  const fim = chave
    ? `<label class="pm-sw" title="${esc(nome)}"><input type="checkbox" data-key="${chave}"${ligada ? ' checked' : ''} aria-label="Incluir ${esc(nome)}"><span></span></label>`
    : `<span class="pm-trava" title="Obrigatória">${ICONE_CADEADO}</span>`;
  return `<div class="pm-pagina${ligada ? '' : ' pm-desligada'}" data-pagina="${esc(id)}">`
    // Página com tela própria (siglas, símbolos): a miniatura vira o botão de abrir, em azul.
    + (subtela && ligada
      ? `<button type="button" class="pm-mini pm-mini-abrir" data-abrir-subtela="${esc(subtela)}" title="Abrir ${esc(nome)}" aria-label="Abrir ${esc(nome)}"></button>`
      : '<span class="pm-mini" aria-hidden="true"></span>')
    + `<span class="pm-nome">${esc(nome)}${extra}${legenda ? `<span class="pm-legenda">${legenda}</span>` : ''}</span>`
    + `${fim}</div>`;
}

export const selo = (tom: 'ok' | 'aviso', texto: string): string => `<span class="pm-selo pm-selo-${tom}">${esc(texto)}</span>`;
export const chaveTem = (chave: string): string => `tem${chave[0].toUpperCase()}${chave.slice(1)}`;
export const linhaProp = (rotulo: string, valor: string, extra = ''): string => (
  `<div class="pm-chave">${esc(rotulo)}</div><div class="pm-valor${extra}">${valor}</div>`
);

/**
 * Orientação do mapa ITA: UM menu, no mesmo padrão do Curso. Titulação e gênero
 * juntos, agrupados ("Orientador": Prof. Dr.… / "Orientadora": Profa. Dra.…).
 * O valor é "titulacao|genero"; `data-genero-key` diz ao inspetor que grava os dois.
 */
export function menuDeOrientacao(dados: DadosInspetor, pessoa: 'orientador' | 'coorientador'): string {
  const co = pessoa === 'coorientador';
  const generoKey = co ? 'coorientadorGenero' : 'orientadorGenero';
  const titulacaoKey = co ? 'coorientadorTitulacao' : 'orientadorTitulacao';
  const generoAtual = dados[generoKey] === 'feminino' ? 'feminino' : 'masculino';
  const titulacaoAtual = String(dados[titulacaoKey] || '');
  const nome = co ? 'Coorientador' : 'Orientador';
  const grupo = (genero: 'masculino' | 'feminino'): string => {
    const fem = genero === 'feminino';
    const opcoes = TITULACOES_ORIENTADOR.map((t) => {
      const forma = (fem ? t.feminino : t.masculino) || 'Sem título';
      const sel = t.valor === titulacaoAtual && genero === generoAtual ? ' selected' : '';
      return `<option value="${esc(t.valor)}|${genero}"${sel}>${esc(forma)}</option>`;
    }).join('');
    return `<optgroup label="${fem ? `${nome}a` : nome}">${opcoes}</optgroup>`;
  };
  return `<select id="${titulacaoKey}" data-key="${titulacaoKey}" data-genero-key="${generoKey}" aria-label="${nome}(a): titulação">`
    + grupo('masculino') + grupo('feminino') + '</select>';
}
