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
import { esquemaPosTextual } from '../perfis/pos-textuais.mts';
import { novaFiguraComposta } from '../blocks/figura-composta.mts';
import { TIPOS_CATALOGO } from '../blocks/catalogo.mts';
import { criarInserirFoco, conteudoDoItemInserir } from './foco-inserir.ts';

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
  /** Carrega o renderer e o estilo do CUDA antes de inserir o primeiro bloco. */
  aoPrepararCuda?: () => Promise<void>;
  guardarImagem?: (arquivo: File | Blob) => Promise<string | null>;
  aoInserirPretextuais?: () => void;
  /**
   * Abre o diálogo dos recursos de nuvem. Não cria bloco direto: o tipo do
   * bloco depende do que o servidor devolver (figura, tabela, texto ou
   * objeto 3D) — ver `BLOCOS-DE-NUVEM.md`.
   */
  aoAbrirNuvem?: () => void;
  aoAdicionarPosTextual?: (tipo: string) => void;
  /** Insere um MODELO de atividade (enunciado + dica + resolução já marcados). */
  aoInserirExercicio?: (tipo: 'proposto' | 'resolvido' | 'dupla') => void;
  pretextuaisAtivo?: () => boolean;
  perfilPretextual?: () => string | undefined;
}

export function criarPaleta({
  elPaleta,
  aoAdicionar,
  aoPrepararCuda,
  guardarImagem,
  aoInserirPretextuais,
  aoAbrirNuvem,
  aoAdicionarPosTextual = () => {},
  aoInserirExercicio,
  pretextuaisAtivo = () => false,
  perfilPretextual = () => 'tg-ita',
}: OpcoesDaPaleta): { desenhar: () => void } {
  const foco = criarInserirFoco({ aoAdicionar, guardarImagem });
  function estilizarItem(botao: HTMLButtonElement, tipo: string, rotulo: string, descricao: string): void {
    botao.classList.add('insert-item');
    botao.dataset.tipo = tipo;
    botao.innerHTML = conteudoDoItemInserir(tipo, rotulo, descricao);
  }
  function adicionarNaPaleta(elemento: HTMLElement): void {
    elPaleta.querySelector('.insert-cats')!.appendChild(elemento);
  }
  function montarBotao(tipo: string, perfil: string | undefined): void {
    // O registry é JS: o acesso é indexado, então a leitura passa por este
    // contrato estreito em vez de deixar o tipo vazar para o resto do módulo.
    const def: DefinicaoDeBloco | undefined = (blocks as Record<string, DefinicaoDeBloco | undefined>)[tipo];
    if (!def) return;
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.tipo = tipo;
    const figuraComposta = tipo === 'prancha' && !!perfil && perfil !== 'artbook';
    estilizarItem(b, tipo, figuraComposta ? 'Figura com subfiguras' : def.label,
      figuraComposta ? 'Imagens, equações, gráficos ou TikZ em partes'
        : TIPOS_CATALOGO.find(item => item.tipo === tipo)?.descricao ?? 'Inserir no trabalho');
    b.title = figuraComposta ? 'Insere uma figura com duas partes (a) e (b). Clique em cada parte para escolher imagem, equação, gráfico ou TikZ.'
      : `${def.colunaPadrao === COLUNA.NOTA ? 'Coluna de notas' : 'Coluna de leitura'}`
      + (def.foraDoFluxo ? ' · fora do fluxo do livro' : '');
    b.addEventListener('click', async () => {
      if (tipo === 'diagrama-cuda') await aoPrepararCuda?.();
      const atual = (blocks as Record<string, DefinicaoDeBloco | undefined>)[tipo];
      if (!atual) return;
      aoAdicionar(tipo, figuraComposta ? novaFiguraComposta() : structuredClone(atual.defaults));
    });
    adicionarNaPaleta(b);
  }

  return {
    desenhar() {
      elPaleta.innerHTML = '';
      const catalogados = foco.desenhar(elPaleta);
      const perfil = perfilPretextual();
      if (pretextuaisAtivo() && aoInserirPretextuais) {
        const unip = perfil === 'tcc-unip';
        const teseIta = perfil === 'tese-ita';
        const teseUnifesp = perfil === 'tese-unifesp';
        const usp = perfil === 'usp-ifsc' || perfil === 'usp-ifsc-en';
        // Apêndice e anexo com LETRA e blocos dentro: quem tem isso é o perfil
        // que declara `marcador` no esquema compartilhado (UNIP, USP, TG ITA,
        // Tese ITA). O gate era `if (unip)` — e era por isso que o TG ITA, que
        // já tinha apêndice, não oferecia o botão.
        const posTextuais = esquemaPosTextual(perfil);
        const grupo = document.createElement('div');
        grupo.className = 'insert-cat';
        grupo.textContent = unip ? 'Trabalho acadêmico · UNIP'
          : usp ? 'Tese ou dissertação · USP IFSC'
          : teseIta ? 'Tese · ITA (pós-graduação)'
            : teseUnifesp ? 'Tese · UNIFESP' : 'Trabalho de Graduação · ITA';
        adicionarNaPaleta(grupo);
        const atalho = document.createElement('button');
        atalho.type = 'button';
        atalho.className = 'paleta-pretextuais';
        estilizarItem(atalho, 'pretextuais', unip ? 'Inserir elementos pré-textuais' : 'Inserir páginas pré-textuais', 'Capa, folhas iniciais, resumos, listas e sumário');
        atalho.title = unip
          ? 'Adiciona capa, rosto, ficha catalográfica, aprovação, resumos, listas e sumário'
          : usp
            ? 'Adiciona capa, folha de rosto, ficha catalográfica, aprovação, resumos, listas e sumário'
            : teseIta
              ? 'Adiciona folha de rosto, verso com a ficha catalográfica, resumos, listas necessárias e sumário em uma ação'
              : teseUnifesp
                ? 'Adiciona capa, folha de rosto, ficha, folha de identificação, aprovação, declaração de IA, resumo estruturado, listas e sumário'
                : 'Adiciona capa, folhas iniciais, resumos, listas necessárias e sumário em uma ação';
        atalho.addEventListener('click', aoInserirPretextuais);
        adicionarNaPaleta(atalho);
        if (posTextuais?.marcador) {
          const tituloPosTextuais = document.createElement('div');
          tituloPosTextuais.className = 'insert-cat';
          tituloPosTextuais.textContent = 'Apêndices e anexos';
          adicionarNaPaleta(tituloPosTextuais);
          for (const [tipo, rotulo] of [['apendice', 'Novo apêndice'], ['anexo', 'Novo anexo']] as Array<[string, string]>) {
            const botao = document.createElement('button');
            botao.type = 'button';
            estilizarItem(botao, tipo, rotulo, tipo === 'apendice' ? 'Material complementar de sua autoria' : 'Material complementar de outras fontes');
            botao.addEventListener('click', () => aoAdicionarPosTextual(tipo));
            adicionarNaPaleta(botao);
          }
        }
      }
      if (aoInserirExercicio) {
        // Modelos de atividade: o exercício é um GRUPO de blocos comuns, então
        // o botão não cria um tipo novo — cria a estrutura já marcada, com os
        // campos a preencher (ver `modeloDeExercicio` em `material.mts`).
        const grupoExercicios = document.createElement('div');
        grupoExercicios.className = 'insert-cat';
        grupoExercicios.textContent = 'Exercícios';
        adicionarNaPaleta(grupoExercicios);
        for (const [tipo, rotulo, descricao] of [
          ['proposto', 'Exercício proposto', 'Enunciado, dica e resolução'],
          ['resolvido', 'Exercício resolvido', 'Enunciado e resolução'],
          ['dupla', 'Atividade em dupla', 'Enunciado, orientação e resolução'],
        ] as Array<['proposto' | 'resolvido' | 'dupla', string, string]>) {
          const botao = document.createElement('button');
          botao.type = 'button';
          estilizarItem(botao, `exercicio-${tipo}`, rotulo, descricao);
          botao.title = 'Insere o modelo com os campos a preencher; o grupo inteiro move e duplica junto';
          botao.addEventListener('click', () => aoInserirExercicio(tipo));
          adicionarNaPaleta(botao);
        }
      }
      if (aoAbrirNuvem) {
        // Seção própria, e não um item entre os blocos: estes não criam bloco
        // local — o resultado vem do servidor e vira um bloco já existente.
        const grupoNuvem = document.createElement('div');
        grupoNuvem.className = 'insert-cat';
        grupoNuvem.textContent = 'Recursos científicos';
        adicionarNaPaleta(grupoNuvem);
        const abrir = document.createElement('button');
        abrir.type = 'button';
        abrir.className = 'paleta-nuvem';
        abrir.dataset.abrirNuvem = '1';
        estilizarItem(abrir, 'cientifico', 'Inserir recurso científico', 'Estatística, figuras, química e objetos 3D');
        abrir.setAttribute('aria-haspopup', 'dialog');
        abrir.title = 'Estatística, figuras, química, 3D e outras capacidades geradas no servidor';
        abrir.addEventListener('click', aoAbrirNuvem);
        adicionarNaPaleta(abrir);
      }
      const grupos: GrupoDaPaleta[] = paletaPorCategoria(perfil);
      grupos.forEach(({ nome, tipos }) => {
        const disponiveis = pretextuaisAtivo()
          ? tipos.filter((tipo) => tipo !== 'nota-lateral' && !catalogados.has(tipo))
          : tipos.filter((tipo) => !catalogados.has(tipo));
        if (!disponiveis.length) return;
        const grupo = document.createElement('div');
        grupo.className = 'insert-cat';
        grupo.textContent = nome;
        adicionarNaPaleta(grupo);
        disponiveis.forEach((tipo) => montarBotao(tipo, perfil));
      });
      foco.atualizarBusca();
    },
  };
}
