// filepath: web/src/ui/midia.ts
// ============================================================================
// GESTÃO AVANÇADA DE MÍDIA — colar (Ctrl+V) e arrastar/soltar (Drag & Drop)
// de imagens diretamente na área de escrita do livro.
//
// Frentes 1.3 e 1.4 do UX-UI-CHECKLIST.
// ============================================================================

import { CREDITO_PADRAO, TIPO_BLOCO } from '../constants.ts';

/** Item de colagem/solta: um `File` ou um `DataTransferItem` de arquivo. */
export interface ItemDeArquivo {
  type?: string;
  kind?: string;
  getAsFile?(): File | null;
}

/** Os dados iniciais de um bloco Figura criado por colagem ou solta. */
export type DadosFiguraMidia = {
  imagem: string;
  legenda: string;
  credito: string;
  etiqueta: string;
};

/** O que a gestão de mídia lê e altera no estado do documento. */
export interface EstadoDaMidia {
  selecao?: string | null;
  doc: { blocks: Array<{ id: string }> };
  blocoPorId(id: string): { id: string; tipo: string; dados: { imagem?: string } } | null | undefined;
  checkpoint(): void;
  updateDados(id: string, campo: string, valor: unknown): void;
  selecionar(id: string): void;
  // `Record<string, unknown>` e não `DadosFiguraMidia`: quem insere não é só a
  // colagem de imagem — o painel de recursos de nuvem insere tabela, parágrafo
  // e objeto 3D pelo mesmo contrato. Estreitar aqui obrigaria o painel a mentir
  // sobre o tipo dos dados que já tem prontos.
  insertBlockAt(indice: number, tipo: string, dados: Record<string, unknown>): string | null | undefined;
}

export interface OpcoesDaMidia {
  /** Área de escrita que recebe o arrastar/soltar. */
  area?: HTMLElement | null;
  st: EstadoDaMidia;
  renderizar: (opcoes?: { inspetor?: boolean }) => void;
  rolarAteBloco?: (el: Element, comportamento?: ScrollBehavior) => void;
  /** Sobe a imagem e devolve o caminho (`imagens/…`), ou nada quando falha. */
  guardarImagem(arquivo: ItemDeArquivo | File): Promise<string | null | undefined>;
  avisoRapido?: (texto: string) => void;
}

/**
 * Acha o índice onde o novo bloco de imagem deve ser inserido:
 * logo após o bloco selecionado atualmente, ou no final da lista.
 */
export function indiceInsercao(
  blocks: readonly { id?: string }[] | null | undefined,
  selecaoId?: string | null,
): number {
  if (!Array.isArray(blocks) || !blocks.length) return 0;
  if (!selecaoId) return blocks.length;
  const idx = blocks.findIndex((b) => b.id === selecaoId);
  return idx >= 0 ? idx + 1 : blocks.length;
}

/**
 * Cria o objeto de dados padrão para um novo bloco Figura.
 */
export function criarDadosFigura(caminhoImagem: string, legenda = 'O que o desenho mostra.'): DadosFiguraMidia {
  return {
    imagem: caminhoImagem,
    legenda,
    credito: CREDITO_PADRAO,
    etiqueta: '',
  };
}

/**
 * Extrai o primeiro arquivo de imagem de uma lista de File/Blob ou DataTransferItemList.
 */
export function acharArquivoImagem(
  itens: Iterable<ItemDeArquivo> | ArrayLike<ItemDeArquivo> | null | undefined,
): ItemDeArquivo | null {
  if (!itens) return null;
  for (const item of Array.from(itens)) {
    if (typeof item?.type === 'string' && item.type.startsWith('image/')) {
      return item;
    }
    if (item?.kind === 'file' && typeof item.type === 'string' && item.type.startsWith('image/')) {
      const file = item.getAsFile?.();
      if (file) return file;
    }
  }
  return null;
}

/**
 * Inicializa os ouvintes de colar e arrastar imagens.
 */
export function inicializarMidia({
  area,
  st,
  renderizar,
  rolarAteBloco,
  guardarImagem,
  avisoRapido,
}: OpcoesDaMidia): void {
  if (!area) return;

  // ---------------------------------------------------------------------------
  // 1.3 Colar da área de transferência (Ctrl+V)
  // ---------------------------------------------------------------------------
  document.addEventListener('paste', async (e) => {
    const itens = e.clipboardData?.items || e.clipboardData?.files;
    const arquivo = acharArquivoImagem(itens);
    if (!arquivo) return; // Cola texto normalmente se não for imagem

    e.preventDefault();
    e.stopPropagation();

    try {
      if (avisoRapido) avisoRapido('Salvando imagem colada…');
      const caminho = await guardarImagem(arquivo);
      if (!caminho) return;

      const selecao = st.selecao;
      const blocoAtual = selecao ? st.blocoPorId(selecao) : null;

      // Se já estiver com um bloco Figura selecionado e vazio, preenche ele
      if (blocoAtual && blocoAtual.tipo === TIPO_BLOCO.FIGURA && !blocoAtual.dados.imagem) {
        st.checkpoint();
        st.updateDados(blocoAtual.id, 'imagem', caminho);
        renderizar({ inspetor: true });
        if (avisoRapido) avisoRapido('Imagem colada na figura selecionada');
        return;
      }

      // Senão, insere um novo bloco Figura logo após o selecionado
      const indice = indiceInsercao(st.doc.blocks, selecao);
      const novoId = st.insertBlockAt(indice, TIPO_BLOCO.FIGURA, criarDadosFigura(caminho));
      renderizar({ inspetor: true });

      const elNovo = document.querySelector(`[data-id="${novoId}"]`);
      if (elNovo && rolarAteBloco) rolarAteBloco(elNovo, 'smooth');
      if (avisoRapido) avisoRapido('Imagem colada e salva no projeto');
    } catch (erro) {
      if (avisoRapido) avisoRapido(`Erro ao colar imagem: ${erro instanceof Error ? erro.message : String(erro)}`);
    }
  });

  // ---------------------------------------------------------------------------
  // 1.4 Arrastar e soltar (Drag & Drop)
  // ---------------------------------------------------------------------------
  let contadorArrasto = 0;

  function temArquivo(e: DragEvent): boolean {
    return Array.from(e.dataTransfer?.types || []).includes('Files');
  }

  area.addEventListener('dragenter', (e) => {
    if (!temArquivo(e)) return;
    e.preventDefault();
    contadorArrasto++;
    area.classList.add('dropzone-ativa');
  });

  area.addEventListener('dragover', (e) => {
    if (!temArquivo(e)) return;
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
  });

  area.addEventListener('dragleave', (e) => {
    if (!temArquivo(e)) return;
    contadorArrasto--;
    if (contadorArrasto <= 0) {
      contadorArrasto = 0;
      area.classList.remove('dropzone-ativa');
    }
  });

  area.addEventListener('drop', async (e) => {
    if (!temArquivo(e)) return;
    e.preventDefault();
    contadorArrasto = 0;
    area.classList.remove('dropzone-ativa');

    const arquivos = e.dataTransfer?.files;
    if (arquivos?.length === 1 && /\.meutemplate$/iu.test(arquivos[0].name)) {
      const recebido = arquivos[0];
      const { abrirArquivoDoProjeto } = await import('./persistencia.mts');
      await abrirArquivoDoProjeto(recebido);
      return;
    }
    if (arquivos?.length === 1 && /\.(zip|tex)$/iu.test(arquivos[0].name)) {
      const projeto = arquivos[0];
      const { importarLatex } = await import('./persistencia.mts');
      await importarLatex(projeto);
      return;
    }
    const arquivo = acharArquivoImagem(arquivos);
    if (!arquivo) return;

    try {
      if (avisoRapido) avisoRapido('Enviando imagem solta…');
      const caminho = await guardarImagem(arquivo);
      if (!caminho) return;

      const alvo = e.target as HTMLElement | null;
      // Se soltou em cima de um bloco Figura existente, atualiza ele
      const alvoFigura = alvo?.closest<HTMLElement>('.figura');
      const idAlvo = alvoFigura?.dataset.id;
      if (idAlvo && st.blocoPorId(idAlvo)?.tipo === TIPO_BLOCO.FIGURA) {
        st.checkpoint();
        st.updateDados(idAlvo, 'imagem', caminho);
        st.selecionar(idAlvo);
        renderizar({ inspetor: true });
        if (avisoRapido) avisoRapido('Imagem da figura atualizada');
        return;
      }

      // Senão, insere após o bloco sob o cursor ou após a seleção
      const blocoMaisProximo = alvo?.closest<HTMLElement>('[data-id]');
      const idProximo = blocoMaisProximo?.dataset.id || st.selecao;
      const indice = indiceInsercao(st.doc.blocks, idProximo);
      const novoId = st.insertBlockAt(indice, TIPO_BLOCO.FIGURA, criarDadosFigura(caminho));
      renderizar({ inspetor: true });

      const elNovo = document.querySelector(`[data-id="${novoId}"]`);
      if (elNovo && rolarAteBloco) rolarAteBloco(elNovo, 'smooth');
      if (avisoRapido) avisoRapido('Imagem adicionada ao projeto');
    } catch (erro) {
      if (avisoRapido) avisoRapido(`Erro ao enviar imagem: ${erro instanceof Error ? erro.message : String(erro)}`);
    }
  });
}
