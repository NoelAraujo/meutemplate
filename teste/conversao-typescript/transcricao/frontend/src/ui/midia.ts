// filepath: web/src/ui/midia.js
// ============================================================================
// GESTÃO AVANÇADA DE MÍDIA — colar (Ctrl+V) e arrastar/soltar (Drag & Drop)
// de imagens diretamente na área de escrita do livro.
//
// Frentes 1.3 e 1.4 do UX-UI-CHECKLIST.
// ============================================================================

import { CREDITO_PADRAO, TIPO_BLOCO } from '../constants.ts';

/**
 * Acha o índice onde o novo bloco de imagem deve ser inserido:
 * logo após o bloco selecionado atualmente, ou no final da lista.
 */
export function indiceInsercao(blocks: ReadonlyArray<{ id?: string }> | null, selecaoId: string | null) {
  if (!Array.isArray(blocks) || !blocks.length) return 0;
  if (!selecaoId) return blocks.length;
  const idx = blocks.findIndex((b) => b.id === selecaoId);
  return idx >= 0 ? idx + 1 : blocks.length;
}

/**
 * Cria o objeto de dados padrão para um novo bloco Figura.
 */
export function criarDadosFigura(caminhoImagem: string, legenda = 'O que o desenho mostra.') {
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
type ItemMidia = { type?: string; kind?: string; getAsFile?(): File | null };

export function acharArquivoImagem(itens: Iterable<ItemMidia | File> | null | undefined) {
  if (!itens) return null;
  for (const item of itens) {
    if (typeof item?.type === 'string' && item.type.startsWith('image/')) {
      return item;
    }
    const itemTransfer = item as ItemMidia;
    if (itemTransfer.kind === 'file' && typeof item.type === 'string' && item.type.startsWith('image/')) {
      const file = itemTransfer.getAsFile?.();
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
}: {
  area: Element | null;
  st: {
    selecao: string | null;
    doc: { blocks: ReadonlyArray<{ id?: string }> };
    blocoPorId(id: string): { id: string; tipo: string; dados: { imagem?: string } } | null | undefined;
    checkpoint(): void;
    updateDados(id: string, campo: string, valor: unknown): void;
    insertBlockAt(indice: number, tipo: string, dados: unknown): string | null | undefined;
    selecionar(id: string): void;
  };
  renderizar(opcoes: { inspetor?: boolean }): unknown;
  rolarAteBloco?(el: Element, comportamento?: string): void;
  guardarImagem(arquivo: ItemMidia | File): Promise<string | null>;
  avisoRapido?(mensagem: string, ms?: number): void;
}) {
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
    } catch (err) {
      if (avisoRapido) avisoRapido(`Erro ao colar imagem: ${err instanceof Error ? err.message : String(err)}`);
    }
  });

  // ---------------------------------------------------------------------------
  // 1.4 Arrastar e soltar (Drag & Drop)
  // ---------------------------------------------------------------------------
  let contadorArrasto = 0;

  function temArquivo(e: DragEvent) {
    return Array.from(e.dataTransfer?.types || []).includes('Files');
  }

  area.addEventListener('dragenter', (e) => {
    if (!temArquivo(e as DragEvent)) return;
    e.preventDefault();
    contadorArrasto++;
    area.classList.add('dropzone-ativa');
  });

  area.addEventListener('dragover', (e) => {
    if (!temArquivo(e as DragEvent)) return;
    e.preventDefault();
    const transferencia = (e as DragEvent).dataTransfer;
    if (transferencia) transferencia.dropEffect = 'copy';
  });

  area.addEventListener('dragleave', (e) => {
    if (!temArquivo(e as DragEvent)) return;
    contadorArrasto--;
    if (contadorArrasto <= 0) {
      contadorArrasto = 0;
      area.classList.remove('dropzone-ativa');
    }
  });

  area.addEventListener('drop', async (e) => {
    if (!temArquivo(e as DragEvent)) return;
    e.preventDefault();
    contadorArrasto = 0;
    area.classList.remove('dropzone-ativa');

    const arquivo = acharArquivoImagem((e as DragEvent).dataTransfer?.files);
    if (!arquivo) return;

    try {
      if (avisoRapido) avisoRapido('Enviando imagem solta…');
      const caminho = await guardarImagem(arquivo);
      if (!caminho) return;

      // Se soltou em cima de um bloco Figura existente, atualiza ele
      const alvoFigura = (e.target as Element | null)?.closest('.figura');
      const idAlvo = (alvoFigura as HTMLElement | null)?.dataset.id;
      if (idAlvo && st.blocoPorId(idAlvo)?.tipo === TIPO_BLOCO.FIGURA) {
        st.checkpoint();
        st.updateDados(idAlvo, 'imagem', caminho);
        st.selecionar(idAlvo);
        renderizar({ inspetor: true });
        if (avisoRapido) avisoRapido('Imagem da figura atualizada');
        return;
      }

      // Senão, insere após o bloco sob o cursor ou após a seleção
      const blocoMaisProximo = (e.target as Element | null)?.closest('[data-id]');
      const idProximo = (blocoMaisProximo as HTMLElement | null)?.dataset.id || st.selecao;
      const indice = indiceInsercao(st.doc.blocks, idProximo);
      const novoId = st.insertBlockAt(indice, TIPO_BLOCO.FIGURA, criarDadosFigura(caminho));
      renderizar({ inspetor: true });

      const elNovo = document.querySelector(`[data-id="${novoId}"]`);
      if (elNovo && rolarAteBloco) rolarAteBloco(elNovo, 'smooth');
      if (avisoRapido) avisoRapido('Imagem adicionada ao projeto');
    } catch (err) {
      if (avisoRapido) avisoRapido(`Erro ao enviar imagem: ${err instanceof Error ? err.message : String(err)}`);
    }
  });
}
