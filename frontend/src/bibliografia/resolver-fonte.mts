/**
 * DOI, link do arXiv ou URL de DOI colados num `\cite{}` → texto BibTeX.
 * Módulo puro: o `fetch` é injetado e nenhuma função daqui lança por falha de rede.
 */
export type Fonte = { tipo: 'doi' | 'arxiv'; id: string };
export type FetchLike = (url: string, init?: { headers?: Record<string, string> }) =>
  Promise<{ ok: boolean; status: number; text(): Promise<string> }>;

const DOI = /^(?:(?:https?:\/\/)?(?:dx\.)?doi\.org\/|doi:\s*)?(10\.\d{4,9}\/\S+)$/iu;
const ARXIV_NOVO = '\\d{4}\\.\\d{4,5}';
const ARXIV_ANTIGO = '[a-z-]+(?:\\.[a-z]{2})?\\/\\d{7}';
const ARXIV = new RegExp(`^(?:(?:https?:\\/\\/)?(?:www\\.)?arxiv\\.org\\/(?:abs|pdf)\\/|arxiv:\\s*)((?:${ARXIV_NOVO}|${ARXIV_ANTIGO}))(?:v\\d+)?(?:\\.pdf)?(?:[?#]\\S*)?$`, 'iu');

/** Tira pontuação final solta (`.`, `,`, `;`, aspas, parêntese que não fecha nada). */
function limparFim(s: string): string {
  let t = s.trim();
  for (;;) {
    const u = t.replace(/[.,;:!?'"”’\]>]+$/u, '');
    if (u !== t) { t = u; continue; }
    if (t.endsWith(')') && (t.match(/\)/g) ?? []).length > (t.match(/\(/g) ?? []).length) { t = t.slice(0, -1); continue; }
    return t;
  }
}

export function reconhecerFonte(texto: string): Fonte | null {
  const t = limparFim(texto.replace(/^[\s<("“]+/u, ''));
  if (!t || /\s/.test(t) && !/^doi:\s/iu.test(t) && !/^arxiv:\s/iu.test(t)) return null;
  const a = t.match(ARXIV);
  if (a) return { tipo: 'arxiv', id: a[1] };
  const d = t.match(DOI);
  if (d) return { tipo: 'doi', id: decodeURIComponent(d[1]).replace(/\s+/g, '') };
  return null;
}

const sobrenome = (nome: string) => (nome.includes(',') ? nome.split(',')[0] : nome.trim().split(/\s+/).pop() ?? '').trim();
const semAcento = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]/g, '');
const xml = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

/** Atom do arXiv (`export.arxiv.org/api/query`) → entrada `@misc`. `null` se não houver entrada. */
export function bibtexDoAtomArxiv(atom: string, id: string): string | null {
  const entry = atom.match(/<entry>([\s\S]*?)<\/entry>/)?.[1];
  if (!entry) return null;
  const titulo = xml(entry.match(/<title>([\s\S]*?)<\/title>/)?.[1] ?? '');
  if (!titulo) return null;
  const autores = [...entry.matchAll(/<author>\s*<name>([\s\S]*?)<\/name>/g)].map((m) => xml(m[1]));
  const ano = (entry.match(/<published>(\d{4})/)?.[1]) ?? '';
  const prim = entry.match(/<arxiv:primary_category[^>]*term="([^"]+)"/)?.[1];
  const doi = entry.match(/<arxiv:doi[^>]*>([\s\S]*?)<\/arxiv:doi>/)?.[1];
  const chave = (semAcento(sobrenome(autores[0] ?? 'arxiv')) || 'arxiv') + ano;
  const campos: [string, string | undefined][] = [
    ['title', `{${titulo}}`], ['author', autores.length ? `{${autores.join(' and ')}}` : undefined],
    ['year', ano || undefined], ['eprint', `{${id}}`], ['archivePrefix', '{arXiv}'],
    ['primaryClass', prim ? `{${prim}}` : undefined], ['doi', doi ? `{${xml(doi)}}` : undefined],
    ['url', `{https://arxiv.org/abs/${id}}`],
  ];
  return `@misc{${chave},\n${campos.filter(([, v]) => v).map(([k, v]) => `  ${k} = ${v}`).join(',\n')}\n}`;
}

/** Busca o BibTeX da fonte. Devolve `null` em 404, resposta inválida ou rede caindo; nunca lança. */
export async function buscarBibtex(fonte: Fonte, buscar: FetchLike): Promise<string | null> {
  try {
    if (fonte.tipo === 'doi') {
      const r = await buscar(`https://doi.org/${encodeURI(fonte.id)}`, { headers: { Accept: 'application/x-bibtex; charset=utf-8' } });
      if (!r.ok) return null;
      const txt = (await r.text()).trim();
      return /^@[a-z]+\s*[({]/iu.test(txt) ? txt : null;
    }
    const r = await buscar(`https://export.arxiv.org/api/query?id_list=${encodeURIComponent(fonte.id)}`);
    if (!r.ok) return null;
    return bibtexDoAtomArxiv(await r.text(), fonte.id);
  } catch { return null; }
}

/** Texto colado → BibTeX, ou `null` (não é fonte reconhecida, ou a busca falhou): quem chamou cola como texto. */
export async function resolverFonte(texto: string, buscar: FetchLike): Promise<string | null> {
  const fonte = reconhecerFonte(texto);
  return fonte ? buscarBibtex(fonte, buscar) : null;
}
