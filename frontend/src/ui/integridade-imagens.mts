// filepath: src/ui/integridade-imagens.mts
// Lógica pura da integridade das imagens de um projeto em pasta local:
// resumir a auditoria e planejar o reparo a partir de um .zip/.tex original.

export interface Auditoria { ok: string[]; ausentes: string[]; vazias: string[] }

export interface ResumoAuditoria {
  total: number;
  problemas: number;
  /** Nomes (sem duplicatas, na ordem) das imagens ausentes ou vazias. */
  nomes: string[];
  mensagem: string;
}

/** `imagens/abc.png` ou `abc.png` → `abc.png`; `null` se não for nome simples de arquivo. */
export function nomeDaUrlImagem(url: unknown): string | null {
  if (typeof url !== 'string') return null;
  const m = /^(?:imagens\/)?([A-Za-z0-9][A-Za-z0-9._-]*)$/u.exec(url.trim());
  return m ? m[1] : null;
}

export function resumirAuditoria(a: Partial<Auditoria> | null | undefined): ResumoAuditoria {
  const ok = a?.ok ?? [];
  const ausentes = a?.ausentes ?? [];
  const vazias = a?.vazias ?? [];
  const nomes = [...new Set([...ausentes, ...vazias].map((n) => nomeDaUrlImagem(n) ?? n))];
  const total = new Set([...ok, ...ausentes, ...vazias]).size;
  const problemas = nomes.length;
  let mensagem: string;
  if (!problemas) {
    mensagem = total ? `Todas as ${total} imagens estão guardadas.` : 'O projeto não cita imagens.';
  } else {
    const partes: string[] = [];
    if (ausentes.length) partes.push(`${ausentes.length} ausente${ausentes.length > 1 ? 's' : ''}`);
    if (vazias.length) partes.push(`${vazias.length} vazia${vazias.length > 1 ? 's' : ''} ou incompleta${vazias.length > 1 ? 's' : ''}`);
    mensagem = `${problemas} de ${total} imagens com problema (${partes.join(', ')}).`;
  }
  return { total, problemas, nomes, mensagem };
}

export interface ItemDoZip {
  /** Chave de `importacaoLatex.imagens` (`chaveDaImagem`). */
  chave: string;
  /** Nome do arquivo convertido agora (chave de `blobsPorNome`), se houve conversão. */
  nomeNovo: string | null;
}

export interface EntradaPlano { alvo: string; origem: string }
export interface PlanoReparo {
  /** Gravar o blob de `origem` (nome em `blobsPorNome`) sob o nome `alvo`. */
  gravar: EntradaPlano[];
  /** Imagens ausentes para as quais nada no zip serve. */
  semOrigem: string[];
}

/**
 * Casa cada imagem ausente com um blob do zip: pela chave do mapa do documento
 * (grava sob o nome que o documento já cita) ou, na falta, por nome idêntico.
 */
export function planejarReparo({ ausentes, mapaDoc, itens, nomesDisponiveis }: {
  ausentes: readonly string[];
  mapaDoc: Readonly<Record<string, { url?: unknown } | undefined>>;
  itens: readonly ItemDoZip[];
  nomesDisponiveis: Iterable<string>;
}): PlanoReparo {
  const disponiveis = new Set(nomesDisponiveis);
  const novoPorChave = new Map<string, string>();
  for (const { chave, nomeNovo } of itens) if (nomeNovo && disponiveis.has(nomeNovo)) novoPorChave.set(chave, nomeNovo);
  const origemPorAlvo = new Map<string, string>();
  for (const [chave, entrada] of Object.entries(mapaDoc)) {
    const alvo = nomeDaUrlImagem(entrada?.url);
    const origem = novoPorChave.get(chave);
    if (alvo && origem && !origemPorAlvo.has(alvo)) origemPorAlvo.set(alvo, origem);
  }
  const gravar: EntradaPlano[] = [];
  const semOrigem: string[] = [];
  for (const bruto of new Set(ausentes)) {
    const alvo = nomeDaUrlImagem(bruto) ?? bruto;
    const origem = origemPorAlvo.get(alvo) ?? (disponiveis.has(alvo) ? alvo : null);
    if (origem) gravar.push({ alvo, origem });
    else semOrigem.push(alvo);
  }
  return { gravar, semOrigem };
}

export function mensagemDoReparo(restauradas: number, total: number, faltam: readonly string[]): string {
  if (!total) return 'Nenhuma imagem precisava de reparo.';
  const base = `${restauradas} de ${total} imagens restauradas.`;
  if (!faltam.length) return base;
  const lista = faltam.slice(0, 8).join(', ') + (faltam.length > 8 ? `… (+${faltam.length - 8})` : '');
  return `${base} Faltam: ${lista}.`;
}
