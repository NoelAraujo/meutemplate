import type { PaginaFinal } from '../paginar/tipos.ts';

export interface LimiteFapesp {
  limite: number;
  conteudo: number;
  folhasDeRosto: number;
  bibliografia: number;
  excesso: number;
  excedido: boolean;
}
/** APR, roteiro §b. Orçamento é preenchido separadamente no SAGe. */
export function avaliarLimiteFapesp(perfil: string, paginas: readonly PaginaFinal[]): LimiteFapesp | null {
  if (perfil !== 'fapesp-regular') return null;
  let folhasDeRosto = 0, bibliografia = 0;
  for (const pagina of paginas) {
    if (pagina.paginaEspecial?.classes?.split(/\s+/).includes('papel-fapesp-rosto')) folhasDeRosto++;
    else if (pagina.secaoDocumento === 'bibliografia' || pagina.capituloId === '__referencias') bibliografia++;
  }
  const conteudo = paginas.length - folhasDeRosto - bibliografia;
  return { limite: 25, conteudo, folhasDeRosto, bibliografia, excesso: Math.max(0, conteudo - 25), excedido: conteudo > 25 };
}
export function avisoLimiteFapesp(limite: LimiteFapesp | null): string | null {
  return limite?.excedido ? `FAPESP · Auxílio Regular: ${limite.conteudo} páginas de conteúdo; limite de 25. Excesso de ${limite.excesso} ${limite.excesso === 1 ? 'página' : 'páginas'}. Folhas de rosto e bibliografia foram excluídas da contagem.` : null;
}
