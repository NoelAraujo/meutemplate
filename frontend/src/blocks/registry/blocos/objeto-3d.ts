// filepath: web/src/blocks/registry/blocos/objeto-3d.ts
// ============================================================================
// OBJETO 3D — o único tipo de bloco que os recursos de nuvem acrescentam.
//
// Todo outro resultado de nuvem vira um bloco que JÁ EXISTE: uma imagem vira
// `figura`, um resultado tabular vira `tabela`, um texto vira `paragrafo` — com
// um campo `nuvem` de procedência em `dados`. Isso é de propósito: o paginador
// (`fatias`) e o exportador LaTeX (`toTeX`) já sabem tratar esses tipos, e são
// justamente os dois caminhos que já quebraram em silêncio (ver AGENTS.md).
// Tipo novo ali é risco sem ganho.
//
// A cena 3D é a exceção, porque não há análogo na paleta. E ela traz um problema
// que nenhum outro bloco traz: **LaTeX não tem WebGL**. A solução é o bloco
// guardar DUAS coisas:
//
//   - `imagem` — o retrato (PNG) da cena, que é o que vai para o PDF;
//   - `cena`   — a geometria, que é o que permite reabrir e continuar editando.
//
// O PDF recebe a imagem; quem edita tem o 3D vivo. Por isso `fatias` e `toTeX`
// delegam para o bloco `figura`: no papel, um objeto 3D É uma figura — mesma
// moldura, mesma legenda, mesmo crédito, mesmos espaços medidos. Duplicar essa
// lógica aqui significaria corrigir o vão da legenda em dois lugares.
//
// `naPaleta: false` é decisão de produto, não esquecimento: o objeto 3D NÃO se
// cria à mão. Um `objeto-3d` sem geometria é uma moldura vazia que ninguém
// consegue preencher no inspetor — quem cria é o modal de recursos de nuvem,
// que traz a cena, o retrato e a procedência de uma vez.
// ============================================================================

import { figura } from './figura.ts';
import { TIPO_BLOCO } from '../../../constants.ts';
import { CAMPO_ETIQUETA } from '../comum.ts';
import { attrMedidas, larguraDaFigura } from '../desenho.ts';
import type { BlocoComum, ContextoBloco, DefinicaoBloco } from '../comum.ts';
import { defaultsDoTipo } from '../../catalogo.mts';
import { esc } from '../comum.ts';
import { textoSimples } from '../../../inline.ts';

/** O retrato da cena, com a marca de que aquilo é interativo no editor. */
function retratoDaCena(b: BlocoComum): string {
  const img = String(b.dados?.imagem || '').trim();
  const largura = larguraDaFigura(b.dados ?? {});
  const estilo = largura < 1 ? ` style="max-width:${(largura * 100).toFixed(4)}%"` : '';
  if (!img) {
    return '<div class="sem-imagem">(objeto 3D)<span class="aviso">gire e aproxime no editor; '
      + 'o PDF recebe o retrato gerado</span></div>';
  }
  return `<div class="objeto-3d-wrap"${estilo}>`
    + `<img src="${esc(img)}" alt="${esc(textoSimples(b.dados?.legenda || ''))}"`
    + `${attrMedidas(b.dados ?? {})} onerror="this.closest('.objeto-3d-wrap')?.classList.add('ausente')">`
    + '<span class="objeto-3d-selo" aria-hidden="true">3D</span>'
    + '</div>';
}

export const objeto3d: DefinicaoBloco = {
  // Herda do bloco figura: espaços medidos, `precisaDepois`, coluna, troca de
  // coluna, `toTeX` e o corte do paginador. O papel não distingue os dois.
  ...figura,
  categoria: 'ilustracao',
  label: 'Objeto 3D',
  // Fora da paleta de propósito: quem cria é o modal de recursos de nuvem.
  // Ver o cabeçalho deste arquivo e `naPaleta` em `../comum.ts`.
  naPaleta: false,

  fields: (b) => [
    { key: 'imagem', label: 'Retrato da cena (vai para o PDF)', tipo: 'arquivo',
      dica: 'gerado ao inserir; gere de novo se girar a cena e quiser outro ângulo no PDF' },
    { key: 'figuraLargura', label: 'Largura do retrato (% da coluna)', tipo: 'texto',
      dica: 'ex.: 50 (ou 0.5) para a metade da coluna. Vazio = o tamanho do arquivo, limitado à coluna' },
    { key: 'legenda', label: 'Legenda', tipo: 'area', inline: true },
    { key: 'credito', label: 'Crédito', tipo: 'texto',
      dica: 'aceita \\citeonline{chave}. Vazio: sai sem crédito' },
    { key: 'nuvem', label: 'Procedência (capacidade e entradas)', tipo: 'livre',
      dica: 'só leitura: é o que permite gerar de novo com os mesmos dados' },
    CAMPO_ETIQUETA,
  ],

  defaults: defaultsDoTipo(TIPO_BLOCO.OBJETO_3D),

  // A caixa da cena é desenhada no editor; no PDF sai o retrato. O desenho da
  // folha é o mesmo da figura, com um selo para o autor saber que aquilo gira.
  fatias: (b, ctx) => {
    const base = figura.fatias?.(b, ctx) ?? [];
    if (ctx.literal) return base;
    return base.map((fatia) => {
      const alvo = fatia as { html?: string };
      if (typeof alvo?.html !== 'string') return fatia;
      return { ...alvo, html: alvo.html.replace('class="figura-imagem-wrap', 'class="objeto-3d-wrap') };
    });
  },

  resumo: (b, ctx) =>
    `${ctx.numeros?.get(b.id) || ''} 3D · ${String(textoSimples(b.dados?.legenda)).slice(0, 32)}`,
};
