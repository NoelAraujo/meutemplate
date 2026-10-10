// Situação da geração automática do PNG das subfiguras TikZ (sem DOM).
//
// Quem gera é `tikz/automatico.ts`; quem lê é o desenho da prancha, para que a
// célula sem imagem diga o que está acontecendo em vez de um texto fixo. A
// situação vale para o código que a produziu: editou o código, ela some, e a
// célula volta a ser candidata.

export type SituacaoTikz =
  | { fase: 'compilando' }
  | { fase: 'permissao' }
  | { fase: 'manual' }
  | { fase: 'erro'; mensagem: string };

const situacoes = new Map<string, { codigo: string; situacao: SituacaoTikz }>();
const chave = (blocoId: string, linhaId: string): string => `${blocoId}\u0000${linhaId}`;

/** Grava (ou apaga, com null) a situação; devolve true se ela mudou. */
export function definirSituacaoTikz(blocoId: string, linhaId: string, codigo: string, situacao: SituacaoTikz | null): boolean {
  const k = chave(blocoId, linhaId);
  const antes = situacoes.get(k);
  if (!situacao) return situacoes.delete(k);
  if (antes && antes.codigo === codigo && JSON.stringify(antes.situacao) === JSON.stringify(situacao)) return false;
  situacoes.set(k, { codigo, situacao });
  return true;
}

/** A situação da célula para ESTE código, ou null. */
export function situacaoTikz(blocoId: string, linhaId: string, codigo: string): SituacaoTikz | null {
  const registro = situacoes.get(chave(blocoId, linhaId));
  return registro && registro.codigo === codigo ? registro.situacao : null;
}

/** Esquece as situações de uma fase (ex.: as de permissão, quando ela chega). */
export function esquecerSituacoesTikz(fase: SituacaoTikz['fase']): boolean {
  let mudou = false;
  for (const [k, { situacao }] of situacoes) {
    if (situacao.fase === fase) mudou = situacoes.delete(k) || mudou;
  }
  return mudou;
}

/** O texto da célula TikZ que ainda não tem imagem. */
export function textoSemImagemTikz(blocoId: string, linhaId: string, codigo: string): string {
  if (!codigo.trim()) return '(escreva o código TikZ no inspetor)';
  const situacao = situacaoTikz(blocoId, linhaId, codigo);
  switch (situacao?.fase) {
    case 'permissao': return '(o desenho TikZ será gerado quando a pasta do projeto puder ser gravada: clique em “salvar”)';
    case 'manual': return '(compile o desenho TikZ pelo inspetor)';
    case 'erro': return `(não foi possível gerar o desenho TikZ: ${situacao.mensagem.replace(/[.\s]+$/u, '')}. Corrija o código no inspetor.)`;
    default: return '(gerando a imagem do desenho TikZ…)';
  }
}
