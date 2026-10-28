// filepath: web/src/tikz/pendentes.mts
// ============================================================================
// QUEM ESPERA O PNG — a lista de desenhos TikZ com código e sem imagem.
//
// Módulo PURO (sem DOM, sem estado, sem motor): recebe os blocos e devolve os
// candidatos. Existe separado do `automatico.ts` por dois motivos:
//   * o automático importa o motor do TikZJax (DOM + fontes) e não roda no Node;
//   * a regra "código preenchido, imagem vazia" é a que decide se a CLI pode
//     gravar só o TikZ (`artbook.py diagrama`) — ela merece teste próprio.
//
// São DOIS donos do desenho: a célula da Prancha (`linhas[].figura`) e o bloco
// Figura (`d.tikz`). O bloco Figura é o que o gerador de diagramas da CLI usa.
// ============================================================================

import { TIPO_BLOCO } from '../constants.ts';

export interface DesenhoPendente {
  blocoId: string;
  /** `''` na Figura (que tem um desenho só); o id da linha na Prancha. */
  linhaId: string;
  destino: 'prancha' | 'figura';
  codigo: string;
}

interface BlocoComDesenho {
  id?: string;
  tipo?: string;
  dados?: Record<string, unknown>;
}

/** Os desenhos TikZ com código e sem imagem, na ordem do documento. */
export function desenhosPendentes(blocos: readonly BlocoComDesenho[]): DesenhoPendente[] {
  const saida: DesenhoPendente[] = [];
  for (const bloco of blocos) {
    if (!bloco?.id) continue;
    if (bloco.tipo === TIPO_BLOCO.FIGURA) {
      const codigo = String(bloco.dados?.tikz || '');
      if (codigo.trim() && !String(bloco.dados?.imagem || '').trim()) {
        saida.push({ blocoId: bloco.id, linhaId: '', destino: 'figura', codigo });
      }
      continue;
    }
    if (bloco.tipo !== TIPO_BLOCO.PRANCHA || !Array.isArray(bloco.dados?.linhas)) continue;
    for (const linha of bloco.dados.linhas as Array<{ id?: string; figura?: Record<string, unknown> | null } | null>) {
      const figura = linha?.figura;
      if (!linha?.id || !figura || figura.tipo !== 'tikz') continue;
      const codigo = String(figura.tikz || '');
      if (codigo.trim() && !String(figura.imagem || '').trim()) {
        saida.push({ blocoId: bloco.id, linhaId: linha.id, destino: 'prancha', codigo });
      }
    }
  }
  return saida;
}
