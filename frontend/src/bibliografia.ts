// filepath: web/src/bibliografia.ts
// ============================================================================
// CITAÇÃO E REFERÊNCIA, no padrão autor-data.
//
//   NBR 10520:2023 -> como se cita no texto   (Silva, 2020) | Silva (2020)
//   NBR 6023  -> como se lista no fim    AUTOR. **Título**. Local: Editora, ano.
//
// O que o `.cls` faz (com `abntex2cite` no estilo `abntex2-alf`) e que aqui é
// reproduzido:
//
//   * `\cite{chave}`       -> (SOBRENOME, ano), entre parênteses
//   * `\citeonline{chave}` -> Sobrenome (ano), como parte da frase
//   * duas obras do mesmo autor no mesmo ano -> 2020a, 2020b (feito no
//     `desambiguar`, aplicado às referências CITADAS, em ordem alfabética);
//   * 2 autores -> SOBRENOME; SOBRENOME | 3 ou mais -> SOBRENOME et al.;
//   * sem autor -> usa o título; sem ano -> s.d.;
//   * **só entram na lista as obras citadas** — é o comportamento do BibTeX, e
//     é dinâmico: tirar o `\cite` do texto tira a entrada da página.
//
// O texto na folha é uma APROXIMAÇÃO fiel do estilo. A verdade é o PDF: o
// `.tex` exportado leva `\cite{}` e a pasta leva o `.bib`, então quem manda no
// resultado final é o `abntex2cite`.
// ============================================================================

import { analisarBibTeX, entradaABNTBibTeX } from './bibtex.mts';

/** `\cite{a,b}` e `\citeonline{a}` — uma verdade só para parser e varredura. */
export const RE_CITACAO = /\\(citeonline|cite)\{([^}]*)\}/;

/** Mesma regra, global, para achar todas as citações de um texto. */
export const RE_CITACAO_G = new RegExp(RE_CITACAO.source, 'g');

/** Referência bibliográfica, como o documento e o inspetor a entregam. */
export interface Referencia {
    autor?: string;
    titulo?: string;
    detalhes?: string;
    ano?: string;
    bibtex?: string;
    chave?: string;
}

export interface Autor {
    sobrenome: string;
    nome: string;
    bruto: string;
}

// ---------------------------------------------------------------------------
// Autores
// ---------------------------------------------------------------------------

/** "SILVA, João da; SOUZA, Maria" -> [{sobrenome:'SILVA', nome:'João da'}, ...] */
export function autores(campo: unknown): Autor[] {
    return String(campo ?? '')
        .split(/\s*;\s*/)
        .map((a) => a.trim())
        .filter(Boolean)
        .map((a) => {
            const [sobrenome = '', nome = ''] = a.split(/\s*,\s*/, 2);
            return { sobrenome: sobrenome.trim(), nome: nome.trim(), bruto: a };
        });
}

/** Título com a primeira letra maiúscula (para "Silva (2020)"). */
const capitalizar = (s: string): string => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

/**
 * Como o autor aparece ANTES do ano, no `\citeonline`:
 *   um autor    -> Silva
 *   dois        -> Silva; Souza
 *   três ou mais-> Silva et al.
 */
export function autorNoTexto(campo: unknown): string {
    const lista = autores(campo);
    if (!lista.length) return '';
    const primeiro = nomeNaChamada(lista[0]);
    if (lista.length === 1) return primeiro;
    if (lista.length === 2) return `${primeiro}; ${nomeNaChamada(lista[1])}`;
    return `${primeiro} et al.`;
}

/**
 * Um autor na chamada (no texto ou entre parênteses): sobrenome de pessoa em
 * caixa de frase ("SILVA, João" → "Silva"); instituição, sigla ou título (a
 * entrada SEM vírgula) como foi digitada — "National Aeronautics and Space
 * Administration", e não "National aeronautics and space administration".
 */
function nomeNaChamada(a: Autor): string {
    return a.nome ? capitalizar(a.sobrenome.toLocaleLowerCase('pt-BR')) : a.sobrenome;
}

/**
 * Como o autor aparece na citação entre parênteses:
 *   um autor    -> Silva
 *   dois        -> Silva; Souza
 *   três ou mais-> Silva et al.
 *
 * `NBR 10520:2023`: a chamada é grafada "em letras maiúsculas e minúsculas",
 * dentro e fora dos parênteses. A caixa alta do sobrenome era a regra da edição
 * anterior e não vale mais. Quem continua em caixa alta é a SIGLA de
 * instituição — `(IBGE, 2011)`, `(FEAM, 2018)`.
 *
 * Como o campo de autoria é digitado no formato documentado em `autores()`
 * ("SILVA, João da; SOUZA, Maria"), a vírgula é o que separa pessoa de
 * instituição: entrada COM vírgula é sobrenome de pessoa e é rebaixada para
 * caixa de frase; entrada SEM vírgula é instituição, sigla ou título e fica
 * como o usuário digitou. Sem essa distinção, "IBGE" viraria "Ibge".
 *
 * A lista de REFERÊNCIAS não é afetada: lá o sobrenome segue em caixa alta
 * (`chaveDeOrdem` e `entradaABNTBibTeX`).
 */
export function autorNaCitacao(campo: unknown): string {
    const lista = autores(campo);
    if (!lista.length) return '';
    if (lista.length === 1) return nomeNaChamada(lista[0]);
    if (lista.length === 2) return `${nomeNaChamada(lista[0])}; ${nomeNaChamada(lista[1])}`;
    return `${nomeNaChamada(lista[0])} et al.`;
}

/** Chave de ordenação alfabética da lista (ABNT ordena pelo sobrenome). */
export function chaveDeOrdem(ref: Referencia): string {
    const lista = autores(ref.autor);
    if (lista.length) return lista[0].sobrenome.toLocaleUpperCase('pt-BR');
    return String(ref.titulo ?? '').toLocaleUpperCase('pt-BR');
}

/**
 * Ordem da lista autor-data, a mesma do `abntex2-alf`: sobrenome, depois ano,
 * depois título. Só o sobrenome deixava o empate na ordem de citação, e as
 * letras 2026a/2026b da folha saíam trocadas em relação ao PDF.
 */
export function compararReferencias(a: Referencia, b: Referencia): number {
    return chaveDeOrdem(a).localeCompare(chaveDeOrdem(b), 'pt-BR')
        || String(a.ano ?? '').localeCompare(String(b.ano ?? ''), 'pt-BR')
        || String(a.titulo ?? '').localeCompare(String(b.titulo ?? ''), 'pt-BR', { sensitivity: 'base' });
}

// ---------------------------------------------------------------------------
// Citação no texto
// ---------------------------------------------------------------------------

/** Uma referência só: `(SILVA, 2020)` ou `Silva (2020)`. */
export function textoDaCitacao(ref: Referencia | null | undefined, online = false): string {
    if (!ref) return '??';
    const ano = String(ref.ano ?? '').trim() || 's.d.';
    if (online) {
        const autor = autorNoTexto(ref.autor) || String(ref.titulo ?? '').trim();
        return `${autor} (${ano})`;
    }
    const autor = autorNaCitacao(ref.autor);
    return autor ? `(${autor}, ${ano})` : `(${String(ref.titulo ?? '').trim()}, ${ano})`;
}

/**
 * `\cite{a,b}` -> uma citação só, obras separadas por ponto e vírgula.
 * Chave que não existe vira `??` — o mesmo que o LaTeX faz com `\cite` órfão.
 */
export function textoDaCitacaoMultipla(
    chaves: string[],
    online: boolean,
    mapa: ReadonlyMap<string, Referencia> | null | undefined,
): string {
    const itens = chaves
        .map((c) => c.trim())
        .filter(Boolean)
        .map((c) => ({ chave: c, ref: mapa?.get(c) }));
    if (!itens.length) return '??';
    // `\citeonline{a,b}`: cada obra com o seu parêntese, "Silva (2020); Oliveira (2019)".
    if (online) {
        return itens
            .map(({ chave, ref }) => (ref ? textoDaCitacao(ref, true) : `${chave}?`))
            .join('; ');
    }
    // `\cite{a,b}`: uma lista só, entre parênteses.
    const corpo = itens.map(({ chave, ref }) => {
        if (!ref) return `${chave}?`;      // chave errada fica visível, como o "?" do BibTeX
        const autor = autorNaCitacao(ref.autor) || String(ref.titulo ?? '').trim();
        const ano = String(ref.ano ?? '').trim() || 's.d.';
        return autor ? `${autor}, ${ano}` : `${ano}`;
    }).join('; ');
    return `(${corpo})`;
}

// ---------------------------------------------------------------------------
// Lista de referências
// ---------------------------------------------------------------------------

/**
 * Números de desambiguação: duas obras do mesmo autor no mesmo ano ganham
 * 2020a, 2020b, na ordem alfabética da lista (é o que o `abntex2cite` faz).
 * Devolve um Map chave -> ano com a letra.
 */
export function desambiguar(refs: Referencia[]): Map<string, string> {
    const porAutorAno = new Map<string, Referencia[]>();
    for (const r of refs) {
        const autor = autorNaCitacao(r.autor) || String(r.titulo ?? '').trim();
        const ano = String(r.ano ?? '').trim();
        if (!ano) continue;
        const k = `${autor}|${ano}`;
        if (!porAutorAno.has(k)) porAutorAno.set(k, []);
        porAutorAno.get(k)?.push(r);
    }
    const anos = new Map<string, string>();
    for (const [, lista] of porAutorAno) {
        if (lista.length < 2) continue;
        lista.forEach((r, i) => anos.set(String(r.chave ?? ''), `${r.ano}${String.fromCharCode(97 + i)}`));
    }
    return anos;
}

/** Entrada da lista, em marcação (o `*Título*` sai em negrito, como na ABNT). */
export function entradaABNT(ref: Referencia): string {
    const entrada = analisarBibTeX(ref.bibtex);
    if (entrada) return entradaABNTBibTeX(entrada);
    const autor = String(ref.autor ?? '').trim();
    const titulo = String(ref.titulo ?? '').trim();
    const detalhes = String(ref.detalhes ?? '').trim();
    const ano = String(ref.ano ?? '').trim();
    const partes: string[] = [];
    if (autor) partes.push(`${autor}.`);
    if (titulo) partes.push(`**${titulo}**.`);
    if (detalhes) partes.push(/[.!?]$/.test(detalhes) ? detalhes : `${detalhes}.`);
    else if (ano) partes.push(`${ano}.`);
    return partes.join(' ') || '(referência vazia)';
}

/** Todas as chaves citadas nos textos dados, em ordem de aparição. */
export function chavesCitadas(textos: unknown[]): string[] {
    const vistas: string[] = [];
    const achadas = new Set<string>();
    for (const t of textos) {
        for (const m of String(t ?? '').matchAll(RE_CITACAO_G)) {
            for (const c of m[2].split(',')) {
                const chave = c.trim();
                if (chave && !achadas.has(chave)) { achadas.add(chave); vistas.push(chave); }
            }
        }
    }
    return vistas;
}

// ---------------------------------------------------------------------------
// BibTeX
// ---------------------------------------------------------------------------

/** Escapa o que o BibTeX trata como especial. */
const bib = (s: unknown): string => String(s ?? '').replace(/[{}]/g, '').replace(/\s+/g, ' ').trim();

/** O campo `note` do BibTeX não aceita quebra de linha solta. */
export function bibtexDe(refs: Referencia[]): string {
    const cabecalho = [
        '% Referências do documento, em BibTeX, formatadas em ABNT pelo abntex2cite',
        '% (estilo autor-data, abntex2-alf). Gerado pelo editor web/.',
        '%',
        '% Citar no texto:',
        '%   \\cite{chave}        -> (SOBRENOME, ano)',
        '%   \\citeonline{chave}  -> Sobrenome (ano)',
        '% Só aparecem na página de Referências as entradas citadas.',
        '',
    ].join('\n');
    const entradas = refs.map((r) => {
        const original = String(r.bibtex ?? '').trim();
        const entrada = original ? analisarBibTeX(original) : null;
        if (entrada) {
            // O .tex cita r.chave: o .bib tem de trazer a MESMA chave, mesmo que
            // o BibTeX colado (ou copiado de outra referência) diga outra.
            const chave = String(r.chave ?? '').trim();
            return chave && entrada.chave !== chave
                ? original.replace(/^(\s*@\w+\s*\{)\s*[^,\s]+\s*,/u, `$1${chave},`)
                : original;
        }
        const campos: Array<[string, string]> = [
            ['author', bib(r.autor)],
            ['title', bib(r.titulo)],
            ['year', bib(r.ano)],
            ['note', bib(r.detalhes)],
        ].filter(([, v]) => v) as Array<[string, string]>;
        const largura = Math.max(...campos.map(([k]) => k.length));
        return `@misc{${bib(r.chave) || 'semchave'},\n`
            + campos.map(([k, v]) => `  ${k.padEnd(largura)} = {${v}}`).join(',\n')
            + '\n}';
    });
    return `${cabecalho}${entradas.join('\n\n')}\n`;
}
