// O ÍNDICE — NBR 6034:2004. Módulo PURO: nada de DOM.
//
// A norma (2004, 2.ª ed.) define o índice como a "relação de palavras ou frases
// ordenadas segundo um critério, que localiza e remete a informações do texto"
// (§3.6), impresso no FIM do documento (§5). O que ela fixa e o que este módulo
// implementa:
//
//   §6.4  o TÍTULO define a função ("Índice de assunto", "onomástico"...);
//   §6.5  em índice alfabético, recomenda-se imprimir no canto superior externo
//         de cada página as letras iniciais ou a 1.ª e a última entradas;
//   §6.7  entradas em LINHAS SEPARADAS, com RECUO PROGRESSIVO nos
//         subcabeçalhos. A sintaxe do campo é o traço no começo da linha:
//         `- Combate` é subcabeçalho, `-- Espécies` é subcabeçalho daquele;
//   §6.8  o índice que continua em outra página repete o cabeçalho e diz
//         "continuação" — feito no paginador, que só depois de paginar sabe
//         onde a folha corta;
//   §6.9  termos específicos, concisos e uniformes; singular/plural
//         normalizado; nada de artigo, adjetivo ou conjunção abrindo o
//         cabeçalho. Esta parte é ORIENTAÇÃO ao autor, e não transformação:
//         cortar o "A" de "A Rocha" mutilaria um nome próprio, então o editor
//         não mexe no cabeçalho que o autor escreveu;
//   §6.12 a) e b)  locais consecutivos com HÍFEN ("12-15"), os demais
//         separados por vírgula ("3, 7");
//   remissivas `ver` / `ver também`, que remetem a OUTRO cabeçalho em vez de
//         apontar páginas.
//
// O que a norma NÃO tem (verificado, ver `REGRAS-ABNT-2026.md` §5): pontilhado
// (dot leaders) e posição fixa do número de página.
//
// As páginas de um SUBCABEÇALHO são as folhas em que aparecem o cabeçalho PAI e
// o subcabeçalho. O aspecto ("Combate") só interessa onde o assunto ("Cupim")
// está em pauta; procurar o subcabeçalho sozinho acharia a palavra em qualquer
// contexto, e é o mesmo critério de busca literal que já vale para o cabeçalho.

/** Uma entrada do índice, já interpretada. */
export interface EntradaIndice {
  /** O cabeçalho, como sai impresso (com a caixa que o autor escreveu). */
  termo: string;
  /** Chave de ordenação: sem acento e em minúsculas. */
  chave: string;
  /**
   * Chave do gancho `data-indice-termo`. O subcabeçalho é qualificado pelo pai
   * ("cupim>combate"), porque "Combate" pode ser subcabeçalho de mais de um
   * cabeçalho — e cada um aponta para páginas diferentes.
   */
  gancho: string;
  /** 0 = cabeçalho; 1 a 3 = subcabeçalho (§6.7, recuo progressivo). */
  nivel: number;
  /**
   * Os termos que a folha tem de conter para a entrada apontar para ela: só o
   * próprio, no cabeçalho; o próprio E os pais, no subcabeçalho.
   */
  termosBuscados: string[];
  /** Os subcabeçalhos deste cabeçalho, na ordem em que o autor escreveu. */
  filhos: EntradaIndice[];
  /** `ver` e `ver também` remetem a outro cabeçalho, e não a páginas. */
  remissiva?: { tipo: 'ver' | 'ver também'; alvo: string };
  /** Páginas (ou faixas) onde o termo aparece, já formatadas. */
  paginas: string[];
}

/** Sem acento e em minúsculas: é o que faz "Ácido" ordenar junto de "acido". */
export function chaveDeIndice(valor: unknown): string {
  return String(valor ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/gu, '')
    .toLocaleLowerCase('pt-BR')
    .trim();
}

/**
 * Uma linha do campo de termos vira uma entrada. As remissivas são escritas
 * depois de uma vírgula, como se lê: `térmita, ver cupim` e
 * `cupim, ver também térmita`.
 */
export function interpretarLinha(linha: string): EntradaIndice | null {
  const texto = linha.trim().replace(/\s+/gu, ' ');
  if (!texto) return null;
  const partes = texto.split(/\s*,\s*/u);
  const termo = partes[0].trim();
  if (!termo) return null;
  const resto = partes.slice(1).join(', ').trim();
  const remissiva = /^(ver também|ver)\s+(.+)$/iu.exec(resto);
  return {
    termo,
    chave: chaveDeIndice(termo),
    gancho: chaveDeIndice(termo),
    nivel: 0,
    termosBuscados: [chaveDeIndice(termo)],
    filhos: [],
    ...(remissiva
      ? { remissiva: { tipo: chaveDeIndice(remissiva[1]) === 'ver tambem' ? 'ver também' as const : 'ver' as const, alvo: remissiva[2].trim() } }
      : {}),
    paginas: [],
  };
}

/** Um traço por nível: `- Combate` (nível 1), `-- Espécies` (nível 2)... §6.7. */
const SUBCABECALHO = /^(-{1,})\s+(.+)$/u;

/** Até três níveis de subcabeçalho: além disso o recuo come a mancha inteira. */
export const MAX_NIVEL_INDICE = 3;

/** Acha a entrada repetida (mesma chave) numa lista, e devolve a primeira. */
function semRepetidas(entradas: EntradaIndice[]): EntradaIndice[] {
  const vistas = new Set<string>();
  return entradas.filter((e) => (vistas.has(e.chave) ? false : (vistas.add(e.chave), true)));
}

/**
 * As entradas do campo, em ORDEM ALFABÉTICA (a chave ignora acento e caixa).
 *
 * Os SUBCABEÇALHOS não são ordenados soltos: saem logo depois do cabeçalho a
 * que pertencem, na ordem em que o autor escreveu — é a hierarquia do §6.7. A
 * linha de subcabeçalho sem cabeçalho antes vira cabeçalho, e não some: o autor
 * perde a hierarquia, não o termo.
 */
export function entradasDoIndice(termos: unknown): EntradaIndice[] {
  const linhas = String(termos ?? '').split(/\r?\n/u);
  const principais: EntradaIndice[] = [];
  // `pais[n]` é a última entrada do nível n; é dela que o nível n+1 descende.
  const pais: EntradaIndice[] = [];
  for (const linha of linhas) {
    const sub = SUBCABECALHO.exec(linha.trim());
    if (sub && sub[2].trim()) {
      const base = interpretarLinha(sub[2]);
      if (!base) continue;
      // O nível é o número de traços, com teto — e o pai é o ancestral mais
      // FUNDO que existe (um `----` sem nível 2 antes pendura no que houver).
      let nivel = Math.min(sub[1].length, MAX_NIVEL_INDICE);
      let pai: EntradaIndice | undefined;
      while (nivel > 0 && !(pai = pais[nivel - 1])) nivel -= 1;
      // Sem cabeçalho antes, o subcabeçalho vira cabeçalho: o autor perde a
      // hierarquia, não o termo. A remissiva TAMBÉM é nível 0 — a NBR 6034
      // §3.7.1 diz que ela "elimina a forma de cabeçalho".
      if (!pai || base.remissiva) { principais.push(base); pais.length = 1; pais[0] = base; continue; }
      const entrada: EntradaIndice = {
        ...base,
        nivel,
        gancho: `${pai.gancho}>${base.chave}`,
        termosBuscados: [...pai.termosBuscados, base.chave],
      };
      pai.filhos.push(entrada);
      pais.length = nivel + 1;
      pais[nivel] = entrada;
      continue;
    }
    const base = interpretarLinha(linha);
    if (!base) continue;
    principais.push(base);
    pais.length = 1;
    pais[0] = base;
  }

  // Ordena os CABEÇALHOS; cada um leva os seus subcabeçalhos (já sem repetidos).
  const ordenados = semRepetidas(principais).sort((a, b) => a.chave.localeCompare(b.chave, 'pt-BR'));
  const saida: EntradaIndice[] = [];
  const despejar = (entrada: EntradaIndice): void => {
    saida.push(entrada);
    entrada.filhos = semRepetidas(entrada.filhos);
    for (const filho of entrada.filhos) despejar(filho);
  };
  for (const principal of ordenados) despejar(principal);
  return saida;
}

/**
 * As páginas de uma entrada, na forma da norma: consecutivas viram FAIXA
 * ("12-15"), as outras saem separadas por vírgula ("3, 7, 12-15").
 */
export function paginasDoIndice(paginas: ReadonlyArray<number | string>): string[] {
  const numeros = [...new Set(
    paginas.map((p) => Number(p)).filter((n) => Number.isInteger(n) && n > 0),
  )].sort((a, b) => a - b);
  const saida: string[] = [];
  let inicio = numeros[0];
  let anterior = numeros[0];
  for (const n of numeros.slice(1)) {
    if (n === anterior + 1) { anterior = n; continue; }
    saida.push(inicio === anterior ? `${inicio}` : `${inicio}-${anterior}`);
    inicio = n;
    anterior = n;
  }
  if (inicio !== undefined) saida.push(inicio === anterior ? `${inicio}` : `${inicio}-${anterior}`);
  return saida;
}

/**
 * O termo aparece NESTE texto? Casa a palavra inteira (não "cupim" dentro de
 * "cupinzeiro") e ignora acento e caixa dos dois lados.
 */
export function textoContemTermo(texto: string, termo: string): boolean {
  const alvo = chaveDeIndice(termo);
  if (!alvo) return false;
  const chave = chaveDeIndice(texto);
  let de = 0;
  for (;;) {
    const achou = chave.indexOf(alvo, de);
    if (achou < 0) return false;
    const antes = chave[achou - 1] ?? ' ';
    const depois = chave[achou + alvo.length] ?? ' ';
    if (!/[\p{L}\p{N}]/u.test(antes) && !/[\p{L}\p{N}]/u.test(depois)) return true;
    de = achou + 1;
  }
}

/**
 * As páginas de cada ALVO, a partir do TEXTO de cada folha.
 *
 * `folhas` são as páginas na ordem, cada uma com o texto (sem HTML) e o número
 * que sai impresso. As folhas do PRÓPRIO índice ficam de fora: senão o cabeçalho
 * acharia a si mesmo.
 *
 * Um alvo traz TODOS os termos que a folha precisa conter — é o que faz o
 * subcabeçalho localizar só as folhas do assunto dele (ver o cabeçalho do
 * módulo). Os alvos que o autor não escreveu (o pai) entram só para a busca.
 */
export function paginasPorAlvos(
  folhas: ReadonlyArray<{ numero: number | string; texto: string; indice?: boolean }>,
  alvos: ReadonlyArray<{ gancho: string; termosBuscados: ReadonlyArray<string> }>,
): Map<string, number[]> {
  const porAlvo = new Map<string, number[]>(alvos.map((alvo) => [alvo.gancho, []]));
  for (const folha of folhas) {
    // As folhas do PRÓPRIO índice ficam de fora: senão o cabeçalho acharia a si
    // mesmo (a lista de termos está impressa nele).
    if (folha.indice) continue;
    const numero = Number(folha.numero);
    if (!Number.isInteger(numero) || numero <= 0) continue;
    for (const alvo of alvos) {
      if (!alvo.termosBuscados.length) continue;
      if (!alvo.termosBuscados.every((termo) => textoContemTermo(folha.texto, termo))) continue;
      porAlvo.get(alvo.gancho)?.push(numero);
    }
  }
  return porAlvo;
}

/** O caso de um termo só (o cabeçalho): a chave do mapa é o termo normalizado. */
export function paginasPorTermo(
  folhas: ReadonlyArray<{ numero: number | string; texto: string; indice?: boolean }>,
  termos: ReadonlyArray<string>,
): Map<string, number[]> {
  return paginasPorAlvos(
    folhas,
    termos.map((termo) => ({ gancho: chaveDeIndice(termo), termosBuscados: [chaveDeIndice(termo)] })),
  );
}

/** Tira as tags de um HTML, para o texto da folha poder ser procurado. */
export function textoDeHTML(html: unknown): string {
  return String(html ?? '')
    .replace(/<(script|style)[\s\S]*?<\/\1>/giu, ' ')
    .replace(/<[^>]*>/gu, ' ')
    .replace(/&nbsp;/giu, ' ')
    .replace(/&amp;/giu, '&')
    .replace(/&lt;/giu, '<')
    .replace(/&gt;/giu, '>')
    .replace(/&quot;/giu, '"')
    .replace(/\s+/gu, ' ')
    .trim();
}
