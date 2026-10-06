// filepath: web/src/ui/palette.ts
// ============================================================================
// A PALETA — os botões que criam blocos.
//
// Sai agrupada por categoria: onze botões soltos não dizem onde cada bloco cai
// no livro (coluna de leitura, coluna de notas, fora do fluxo). A ordem dos
// grupos e dos tipos vem do registry, que é quem sabe disso.
//
// Módulo de DOM puro do lado de fora: não conhece o estado do documento nem o
// paginador. Quem cria o bloco é o `aoAdicionar` que o app injeta.
// ============================================================================

import { blocks, paletaPorCategoria } from '../blocks/registry.ts';
import { COLUNA } from '../constants.ts';

/** O que a paleta lê da definição de um bloco no registry (que ainda é JS). */
interface DefinicaoDeBloco {
  label: string;
  colunaPadrao?: string;
  foraDoFluxo?: boolean;
  defaults: Record<string, unknown>;
}

/** Um grupo da paleta, na ordem das categorias do registry. */
interface GrupoDaPaleta {
  nome: string;
  tipos: string[];
}

export interface OpcoesDaPaleta {
  /** Contêiner dos botões. */
  elPaleta: HTMLElement;
  /**
   * Chamado no clique; recebe o tipo e uma cópia dos defaults do registry
   * (cópia porque o bloco criado não pode compartilhar o objeto do registry).
   */
  aoAdicionar: (tipo: string, defaults: Record<string, unknown>) => void;
  aoInserirPretextuais?: () => void;
  aoAdicionarPosTextual?: (tipo: string) => void;
  pretextuaisAtivo?: () => boolean;
  perfilPretextual?: () => string | undefined;
}

export function criarPaleta({
  elPaleta,
  aoAdicionar,
  aoInserirPretextuais,
  aoAdicionarPosTextual = () => {},
  pretextuaisAtivo = () => false,
  perfilPretextual = () => 'tg-ita',
}: OpcoesDaPaleta): { desenhar: () => void } {
  function montarBotao(tipo: string): void {
    // O registry é JS: o acesso é indexado, então a leitura passa por este
    // contrato estreito em vez de deixar o tipo vazar para o resto do módulo.
    const def: DefinicaoDeBloco | undefined = (blocks as Record<string, DefinicaoDeBloco | undefined>)[tipo];
    if (!def) return;
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.tipo = tipo;
    b.textContent = def.label;
    b.title = `${def.colunaPadrao === COLUNA.NOTA ? 'Coluna de notas' : 'Coluna de leitura'}`
      + (def.foraDoFluxo ? ' · fora do fluxo do livro' : '');
    b.addEventListener('click', () => aoAdicionar(tipo, structuredClone(def.defaults)));
    elPaleta.appendChild(b);
  }

  return {
    desenhar() {
      elPaleta.innerHTML = '';
      if (pretextuaisAtivo() && aoInserirPretextuais) {
        const perfil = perfilPretextual();
        const unip = perfil === 'tcc-unip';
        const teseIta = perfil === 'tese-ita';
        const teseUnifesp = perfil === 'tese-unifesp';
        const grupo = document.createElement('div');
        grupo.className = 'paleta-grupo';
        grupo.textContent = unip ? 'Trabalho acadêmico · UNIP'
          : teseIta ? 'Tese · ITA (pós-graduação)'
            : teseUnifesp ? 'Tese · UNIFESP' : 'Trabalho de Graduação · ITA';
        elPaleta.appendChild(grupo);
        const atalho = document.createElement('button');
        atalho.type = 'button';
        atalho.className = 'paleta-pretextuais';
        atalho.textContent = unip ? 'Inserir elementos pré-textuais' : 'Inserir páginas pré-textuais';
        atalho.title = unip
          ? 'Adiciona capa, rosto, ficha catalográfica, aprovação, resumos, listas e sumário'
          : teseIta
            ? 'Adiciona folha de rosto, verso com a ficha catalográfica, resumos, listas necessárias e sumário em uma ação'
            : teseUnifesp
              ? 'Adiciona capa, folha de rosto, ficha, folha de identificação, aprovação, declaração de IA, resumo estruturado, listas e sumário'
              : 'Adiciona capa, folhas iniciais, resumos, listas necessárias e sumário em uma ação';
        atalho.addEventListener('click', aoInserirPretextuais);
        elPaleta.appendChild(atalho);
        if (unip) {
          const tituloPosTextuais = document.createElement('div');
          tituloPosTextuais.className = 'paleta-grupo';
          tituloPosTextuais.textContent = 'Apêndices e anexos';
          elPaleta.appendChild(tituloPosTextuais);
          for (const [tipo, rotulo] of [['apendice', 'Novo apêndice'], ['anexo', 'Novo anexo']] as Array<[string, string]>) {
            const botao = document.createElement('button');
            botao.type = 'button';
            botao.textContent = rotulo;
            botao.addEventListener('click', () => aoAdicionarPosTextual(tipo));
            elPaleta.appendChild(botao);
          }
        }
      }
      const grupos: GrupoDaPaleta[] = paletaPorCategoria();
      grupos.forEach(({ nome, tipos }) => {
        const disponiveis = pretextuaisAtivo()
          ? tipos.filter((tipo) => tipo !== 'prancha' && tipo !== 'nota-lateral') : tipos;
        if (!disponiveis.length) return;
        const grupo = document.createElement('div');
        grupo.className = 'paleta-grupo';
        grupo.textContent = nome;
        elPaleta.appendChild(grupo);
        disponiveis.forEach(montarBotao);
      });
    },
  };
}
