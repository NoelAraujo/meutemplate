// Colar de fora (O2.6): células do Excel/Sheets/CSV viram bloco Tabela (IBGE) e
// imagem da área de transferência vira bloco Figura com \label sugerido.
// As decisões (reconhecer? onde inserir?) são puras; o handler só costura o DOM.
import { detectarDelimitador, matrizDeTexto, tabelaDaAreaDeTransferencia } from '../cola-externa/tabela.mts';
import { montarFiguraDeImagem } from '../cola-externa/imagem.mts';

export type ConteudoColado =
  | { tipo: 'tabela'; entrada: { texto: string; html: string } }
  | { tipo: 'imagem'; arquivo: File }
  | null;

/** Texto delimitado "de planilha": TSV com 2+ colunas, ou CSV/;/| com 2+ linhas e colunas consistentes. */
export function pareceTabelaDeTexto(texto: string): boolean {
  const t = texto.replace(/\r\n?/g, '\n').replace(/\n+$/, '');
  if (!t.trim()) return false;
  const d = detectarDelimitador(t);
  const m = matrizDeTexto(t, d);
  const largura = Math.max(0, ...m.map((l) => l.length));
  if (largura < 2) return false;
  if (d === '\t') return m.some((l) => l.filter((c) => c !== '').length >= 1) && t.includes('\t');
  return m.length >= 2 && m.every((l) => l.length === m[0].length);
}

export function reconhecerColagem(
  texto: string, html: string, arquivos: ReadonlyArray<File | null>,
): ConteudoColado {
  if (/<table\b/i.test(html) || pareceTabelaDeTexto(texto)) return { tipo: 'tabela', entrada: { texto, html } };
  const img = arquivos.find((f): f is File => !!f && f.type.startsWith('image/'));
  return img ? { tipo: 'imagem', arquivo: img } : null;
}

/** Índice logo após o bloco do cursor (ou da seleção); sem nenhum dos dois, no fim. */
export function indiceDeInsercao(blocos: ReadonlyArray<{ id: string }>, idCursor?: string | null, selecao?: string | null): number {
  for (const id of [idCursor, selecao]) {
    const i = id ? blocos.findIndex((b) => b.id === id) : -1;
    if (i >= 0) return i + 1;
  }
  return blocos.length;
}

export interface EstadoColar {
  doc: { blocks: Array<{ id: string; dados: Record<string, unknown> }> };
  selecao: string | null;
  insertBlockAt(indice: number, tipo: string, dados: Record<string, unknown>): string | null | undefined;
}

export interface OpcoesColarExterno {
  paginas: HTMLElement;
  st: EstadoColar;
  renderizar: (opcoes?: { inspetor?: boolean }) => void;
  guardarImagem: (arquivo: File) => Promise<string | null | undefined>;
  avisoRapido: (texto: string) => void;
  permitido?: () => boolean;
}

export function instalarColarExterno({ paginas, st, renderizar, guardarImagem, avisoRapido, permitido = () => true }: OpcoesColarExterno): void {
  const etiquetas = () => st.doc.blocks.map((b) => String(b.dados.etiqueta ?? '')).filter(Boolean);
  const idDoCursor = (): string | null => {
    const no = getSelection()?.anchorNode;
    const el = no instanceof Element ? no : no?.parentElement;
    return el?.closest<HTMLElement>('[data-id]')?.dataset.id ?? null;
  };
  paginas.addEventListener('paste', (e) => {
    if (e.defaultPrevented || !permitido()) return;
    const alvo = e.target instanceof Element ? e.target : null;
    // Células de tabela, matemática e campos de texto cru seguem a colagem própria.
    if (alvo?.closest('[data-tabela-celula], [data-tex], [data-pretextual-direct]')) return;
    const dt = e.clipboardData;
    if (!dt) return;
    const arquivos = Array.from(dt.items ?? []).filter((i) => i.kind === 'file' && i.type.startsWith('image/')).map((i) => i.getAsFile());
    const achado = reconhecerColagem(dt.getData('text/plain'), dt.getData('text/html'), arquivos);
    if (!achado) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    const indice = indiceDeInsercao(st.doc.blocks, idDoCursor(), st.selecao);
    if (achado.tipo === 'tabela') {
      const { dados, avisos, colagem } = tabelaDaAreaDeTransferencia(achado.entrada, { ibge: true });
      if (colagem.linhas.length === 1 && colagem.linhas[0].length === 1 && !colagem.linhas[0][0]) return;
      st.insertBlockAt(indice, 'tabela', dados);
      renderizar({ inspetor: true });
      avisoRapido(avisos.length ? `Tabela colada. ${avisos.join(' ')}` : 'Tabela colada (Ctrl+Z desfaz)');
      return;
    }
    avisoRapido('Salvando imagem colada…');
    void montarFiguraDeImagem({ blob: achado.arquivo, nome: achado.arquivo.name }, {
      etiquetasExistentes: etiquetas(),
      // guardarImagem já comprime em WebP (app/imagens.ts).
      guardar: async (blob) => {
        const url = await guardarImagem(blob instanceof File ? blob : new File([blob], achado.arquivo.name || 'imagem', { type: blob.type }));
        if (!url) throw new Error('não consegui guardar a imagem');
        return url;
      },
    }).then((f) => {
      st.insertBlockAt(indiceDeInsercao(st.doc.blocks, idDoCursor() ?? null, st.selecao) , 'figura', f.dados);
      renderizar({ inspetor: true });
      avisoRapido(`Figura colada · \\label{${f.etiqueta}} (Ctrl+Z desfaz)`);
    }).catch((erro) => avisoRapido(`Erro ao colar imagem: ${erro instanceof Error ? erro.message : String(erro)}`));
  }, true);
}
