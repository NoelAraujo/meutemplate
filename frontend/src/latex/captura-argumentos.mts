import { lerGrupo } from './leitura.mts';
import type { LinhaImpressa, Trecho } from './linhas-impressas.mts';

interface Literal { de: number; ate: number; texto: string }

// Só comandos cujo conteúdo é impresso uma vez, na mesma ordem.
const ESTILO = /\\(?:emph|textbf|textit|textsf|textrm|texttt|textnormal|textsc|underline)\s*(?=\{)/uy;

function literais(texto: string, base: number, nivel = 0): Literal[] | null {
  if (nivel > 32) return null;
  const partes: Literal[] = [];
  for (let i = 0; i < texto.length;) {
    ESTILO.lastIndex = i;
    if (ESTILO.test(texto)) {
      const inicio = ESTILO.lastIndex;
      const grupo = lerGrupo(texto, inicio);
      if (!grupo) return null;
      const internas = literais(grupo.conteudo, base + inicio + 1, nivel + 1);
      if (!internas) return null;
      partes.push(...internas);
      i = grupo.fim;
      continue;
    }
    const literal = /^[^\\{}$%&#^_~]+/u.exec(texto.slice(i))?.[0];
    if (!literal) return null;
    const de = base + i + literal.length - literal.trimStart().length;
    if (literal.trim()) partes.push({ de, ate: de + literal.trim().length, texto: literal.trim() });
    i += literal.length;
  }
  return partes;
}

const visivel = (s: string) => s.normalize('NFKC').replace(/\s+/gu, '');

/** A ordem é a do parágrafo antes da quebra. Um glifo pode representar várias letras. */
function alinhar(grupo: LinhaImpressa[], partes: Literal[], arquivo: string): Map<string, Trecho> | null {
  const ordenadas = grupo.toSorted((a, b) => a.glifos![0] - b.glifos![0]);
  const total = ordenadas[0].glifos![2];
  let proximo = 1;
  for (const linha of ordenadas) {
    const [de, ate, tamanho] = linha.glifos!;
    if (de !== proximo || ate < de || tamanho !== total) return null;
    proximo = ate + 1;
  }
  if (proximo !== total + 1) return null;
  // A edição anterior pode já ter reunido o texto no primeiro bloco.
  const linhas = ordenadas.filter((l) => l.texto.trim());
  const mapa = new Map<string, Trecho>();
  let i = 0;
  for (const { de, ate, texto } of partes) {
    const esperado = visivel(texto);
    const ids: string[] = [];
    let pos = 0;
    while (pos < esperado.length && i < linhas.length) {
      const linha = linhas[i++];
      const impresso = visivel(linha.texto);
      if (!esperado.startsWith(impresso, pos)) return null;
      pos += impresso.length;
      ids.push(linha.id);
    }
    if (pos !== esperado.length) return null;
    mapa.set(ids[0], { arquivo, de, ate, continuacoes: ids.slice(1) });
  }
  return i === linhas.length ? mapa : null;
}

/** O índice usa a linha do arquivo informada pelo compilador, inclusive quando
 * as palavras se repetem e o alinhamento de texto não descobriu nenhum par. */
export function indexarCaptura(linhas: readonly LinhaImpressa[], arquivos: readonly string[]) {
  const grupos = new Map<number, LinhaImpressa[]>();
  const porOrigem = new Map<string, Set<number>>();
  const caminhos = new Map<string, string | undefined>();
  for (const linha of linhas) {
    if (!linha.par || !linha.glifos) continue;
    const grupo = grupos.get(linha.par);
    if (grupo) grupo.push(linha); else grupos.set(linha.par, [linha]);
    if (!linha.fonte) continue;
    const [nome, , fim] = linha.fonte;
    if (!caminhos.has(nome)) caminhos.set(nome, arquivos.find((a) => nome === a || nome.endsWith('/' + a)));
    const arquivo = caminhos.get(nome);
    if (!arquivo) continue;
    const chave = arquivo + ':' + fim;
    const pars = porOrigem.get(chave);
    if (pars) pars.add(linha.par); else porOrigem.set(chave, new Set([linha.par]));
  }
  return (arquivo: string, fim: number, de: number, texto: string) => {
    const pars = porOrigem.get(arquivo + ':' + fim);
    if (!pars) return;
    const partes = literais(texto, de);
    if (!partes?.length) return;
    const alvos = [...pars].map((par) => alinhar(grupos.get(par)!, partes, arquivo)).filter((m) => m !== null);
    // Dois parágrafos idênticos na mesma origem: não adivinhar qual é o título.
    if (alvos.length > 1) return new Map<string, Trecho>();
    return alvos[0];
  };
}

/** Para editar pela folha, restringe a busca à parte que ficou nessa linha,
 * mesmo quando outra linha do mesmo título repete todas as palavras. */
export function trechoImpresso(id: string, mapa: ReadonlyMap<string, Trecho>, linhas: ReadonlyMap<string, string>,
  textos: ReadonlyMap<string, string | undefined>): Trecho | undefined {
  const direto = mapa.get(id);
  if (direto && !direto.continuacoes?.length) return direto;
  for (const [primeira, trecho] of mapa) {
    if (!trecho.continuacoes || (primeira !== id && !trecho.continuacoes.includes(id))) continue;
    const fonte = textos.get(trecho.arquivo);
    if (fonte === undefined) return;
    let cursor = trecho.de;
    for (const parte of [primeira, ...trecho.continuacoes]) {
      const texto = visivel(linhas.get(parte) ?? '');
      if (!texto) continue;
      while (cursor < trecho.ate && /\s/u.test(fonte[cursor])) cursor++;
      const de = cursor;
      let n = 0;
      while (n < texto.length && cursor < trecho.ate) {
        const c = String.fromCodePoint(fonte.codePointAt(cursor)!);
        cursor += c.length;
        n += visivel(c).length;
      }
      if (visivel(fonte.slice(de, cursor)) !== texto) return;
      if (parte === id) return { arquivo: trecho.arquivo, de, ate: cursor, continuacoes: [] };
    }
  }
}
