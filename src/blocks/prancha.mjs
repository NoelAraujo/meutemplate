// filepath: web/src/blocks/prancha.mjs
// ============================================================================
// LINHAS DA PRANCHA — criação e normalização de blocos prancha.
//
// Módulo PURO (sem DOM nem MathLive) de propósito: a persistência precisa
// normalizar pranchas antigas ao migrar projetos, e isso só é testável no
// Node se o código não depender do registry (que importa matematica.js ->
// MathLive -> HTMLElement, indisponível fora do navegador).
// ============================================================================

import { CREDITO_PADRAO, LINGUAGEM, TIPO_BLOCO, TIPO_LINHA_PRANCHA } from '../constants.js';

/** O crédito padrão do `.cls` (`\sidecaptioncredit` l.376, `\codigocredit`
 *  l.462): é este texto que o autor troca ou apaga. */
export const PADRAO_CREDITO = CREDITO_PADRAO;

/** Cria uma linha com duas células ou uma célula só. */
export function novaLinhaPrancha(tipo = 'par') {
  return {
    id: 'l' + Math.random().toString(36).slice(2, 10),
    figura: tipo === TIPO_LINHA_PRANCHA.CODIGO ? null : {
      imagem: '', figuraLargura: '1', legendaFigura: '', credito: PADRAO_CREDITO, etiqueta: '',
    },
    codigo: tipo === TIPO_LINHA_PRANCHA.FIGURA ? null : {
      linguagem: LINGUAGEM.JULIA, codigo: '', creditoPrograma: PADRAO_CREDITO,
    },
  };
}

/** Campo que passou a existir depois: sem ele o inspetor não grava a etiqueta
 *  (`updateDados` só aceita chave que já existe na célula). */
function completarCelulas(linhas) {
  for (const linha of linhas) {
    if (linha?.figura && linha.figura.etiqueta === undefined) linha.figura.etiqueta = '';
  }
}

/** Documentos salvos antes da edição por linhas continuam editáveis. */
export function normalizarPrancha(b) {
  if (b.tipo !== TIPO_BLOCO.PRANCHA) return b;
  if (Array.isArray(b.dados.linhas)) { completarCelulas(b.dados.linhas); return b; }
  const d = b.dados;
  const temCodigoAntigo = !!String(d.codigo || '').trim();
  const linha = novaLinhaPrancha(temCodigoAntigo ? 'par' : 'figura');
  linha.figura = !temCodigoAntigo || String(d.imagem || '').trim()
    || String(d.legendaFigura || '').trim()
    ? {
      imagem: d.imagem || '', figuraLargura: d.figuraLargura || '1',
      legendaFigura: d.legendaFigura || '', credito: d.credito ?? PADRAO_CREDITO,
      etiqueta: '',
    } : null;
  if (linha.codigo) linha.codigo = {
    linguagem: d.linguagem || 'Julia', codigo: d.codigo || '',
    creditoPrograma: d.creditoPrograma ?? PADRAO_CREDITO,
  };
  d.linhas = [linha];
  d.tema = temCodigoAntigo ? 'escuro' : 'claro';
  d.mostrarTitulo = !!String(d.numero || d.titulo || '').trim();
  return b;
}
