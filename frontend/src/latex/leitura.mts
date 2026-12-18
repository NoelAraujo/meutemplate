/** Leitura de baixo nível do LaTeX: grupos balanceados, comentários, argumentos e ambientes. */

export interface Grupo { conteudo: string; fim: number }

/** Lê um grupo balanceado que começa em `abertura`, ignorando delimitadores escapados. */
export function lerGrupo(texto: string, abertura: number, abre = '{', fecha = '}'): Grupo | null {
  if (texto[abertura] !== abre) return null;
  let profundidade = 1;
  for (let i = abertura + 1; i < texto.length; i++) {
    const caractere = texto[i];
    if (caractere === '\\') { i++; continue; }
    if (caractere === abre) profundidade++;
    else if (caractere === fecha && --profundidade === 0) {
      return { conteudo: texto.slice(abertura + 1, i), fim: i + 1 };
    }
  }
  return null;
}

export const pularEspacos = (texto: string, indice: number): number => {
  while (indice < texto.length && /\s/u.test(texto[indice])) indice++;
  return indice;
};

// ---------------------------------------------------------------------------
// Comentários e trechos literais
// ---------------------------------------------------------------------------

const PORCENTO_LITERAL = /\\(?:url|href|path|nolinkurl)\s*\{[^{}]*$|\\(?:verb|Verb|lstinline)\*?([^A-Za-z\s*])(?:(?!\1).)*$/u;

/** Posição do `%` que inicia um comentário na linha, ou -1 (o `%` de URL e de `\verb` é texto). */
export function posicaoComentario(linha: string): number {
  for (let i = linha.indexOf('%'); i >= 0; i = linha.indexOf('%', i + 1)) {
    let barras = 0;
    for (let j = i - 1; j >= 0 && linha[j] === '\\'; j--) barras++;
    if (barras % 2 === 0 && !PORCENTO_LITERAL.test(linha.slice(0, i))) return i;
  }
  return -1;
}

const ABERTURA_LITERAL = /\\begin\s*\{(verbatim\*?|lstlisting|minted|Verbatim)\}/u;

/** Diz, linha a linha, se ela está dentro de um ambiente literal (verbatim, lstlisting…). */
export function criarRastreadorLiteral(): (linha: string) => boolean {
  let aberto: string | null = null;
  return (linha) => {
    if (aberto) {
      if (linha.includes(`\\end{${aberto}}`)) aberto = null;
      return true;
    }
    const corte = posicaoComentario(linha);
    const ativa = corte < 0 ? linha : linha.slice(0, corte);
    const abertura = ABERTURA_LITERAL.exec(ativa);
    if (abertura && !ativa.includes(`\\end{${abertura[1]}}`)) aberto = abertura[1];
    return false;
  };
}

export const linhasDe = (texto: string): string[] => texto.split(/(?<=\n)/u);

/**
 * Troca comentários por espaços, preservando as posições dos demais caracteres. Numa linha
 * só de comentário a quebra também some, como no TeX: ela não separa parágrafos.
 * `troca` é o espaço posto no lugar de cada caractere do comentário.
 */
export function removerComentarios(texto: string, troca = ' '): string {
  const ehLiteral = criarRastreadorLiteral();
  return linhasDe(texto).map((linha) => {
    if (ehLiteral(linha)) return linha;
    const corte = posicaoComentario(linha);
    if (corte < 0) return linha;
    const ativa = linha.slice(0, corte);
    return ativa + linha.slice(corte).replace(ativa.trim() ? /[^\r\n]/gu : /[\s\S]/gu, troca);
  }).join('');
}

// ---------------------------------------------------------------------------
// Comandos e argumentos
// ---------------------------------------------------------------------------

export interface ArgumentosLidos { obrigatorios: string[]; opcionais: string[]; fim: number }

/** Lê até `quantidade` argumentos (`{…}` ou `\comando`), com os `[…]` que vierem antes deles. */
export function lerArgumentos(texto: string, inicio: number, quantidade: number): ArgumentosLidos {
  const lidos: ArgumentosLidos = { obrigatorios: [], opcionais: [], fim: inicio };
  while (lidos.obrigatorios.length < quantidade) {
    const cursor = pularEspacos(texto, lidos.fim);
    const opcional = lerGrupo(texto, cursor, '[', ']');
    if (opcional) { lidos.opcionais.push(opcional.conteudo); lidos.fim = opcional.fim; continue; }
    const grupo = lerGrupo(texto, cursor);
    const comando = grupo ? null : /^\\[A-Za-z@]+/u.exec(texto.slice(cursor, cursor + 64));
    if (!grupo && !comando) return lidos;
    lidos.obrigatorios.push(grupo ? grupo.conteudo : comando![0]);
    lidos.fim = grupo ? grupo.fim : cursor + comando![0].length;
  }
  return lidos;
}

export interface ComandoExtraido { argumentos: string[]; opcionais: string[]; resto: string }

/** Retira o primeiro `\nome` do texto, com os argumentos; `null` quando ele não aparece. */
export function extrairComando(texto: string, nome: string, quantidade = 1): ComandoExtraido | null {
  const achado = new RegExp(`\\\\${nome}\\*?(?![A-Za-z@])`, 'u').exec(texto);
  if (!achado) return null;
  const { obrigatorios, opcionais, fim } = lerArgumentos(texto, achado.index + achado[0].length, quantidade);
  if (obrigatorios.length < quantidade) return null;
  return { argumentos: obrigatorios, opcionais, resto: `${texto.slice(0, achado.index)} ${texto.slice(fim)}` };
}

// ---------------------------------------------------------------------------
// Ambientes
// ---------------------------------------------------------------------------

export interface Ambiente {
  nome: string;
  opcoes: string;
  corpo: string;
  inicioCorpo: number;
  fim: number;
}

/** Ambiente que começa em `inicio`; sem `\end`, vai até o fim do texto. */
export function encontrarAmbiente(texto: string, inicio: number): Ambiente | null {
  const abertura = /\\begin\s*\{([A-Za-z]+\*?)\}(?:[^\S\n]*\[((?:[^\]{]|\{[^{}]*\})*)\])?/uy;
  abertura.lastIndex = inicio;
  const achado = abertura.exec(texto);
  if (!achado) return null;
  const nome = achado[1];
  const inicioCorpo = abertura.lastIndex;
  const ambiente = (corte: number, fim: number): Ambiente =>
    ({ nome, opcoes: achado[2] ?? '', corpo: texto.slice(inicioCorpo, corte), inicioCorpo, fim });

  const marcadores = new RegExp(`\\\\(begin|end)\\s*\\{${nome.replace('*', '\\*')}\\}`, 'gu');
  marcadores.lastIndex = inicioCorpo;
  let nivel = 1;
  for (let marcador = marcadores.exec(texto); marcador; marcador = marcadores.exec(texto)) {
    nivel += marcador[1] === 'begin' ? 1 : -1;
    if (nivel === 0) return ambiente(marcador.index, marcadores.lastIndex);
  }
  return ambiente(texto.length, texto.length);
}

/** Retira do texto todos os ambientes cujo nome casa com `padrao`. */
export function extrairAmbientes(texto: string, padrao: RegExp): { ambientes: Ambiente[]; resto: string } {
  const ambientes: Ambiente[] = [];
  const partes: string[] = [];
  let cursor = 0;
  for (const abertura of texto.matchAll(/\\begin\s*\{([A-Za-z]+\*?)\}/gu)) {
    if (abertura.index < cursor || !padrao.test(abertura[1])) continue;
    const ambiente = encontrarAmbiente(texto, abertura.index);
    if (!ambiente) continue;
    ambientes.push(ambiente);
    partes.push(texto.slice(cursor, abertura.index));
    cursor = ambiente.fim;
  }
  partes.push(texto.slice(cursor));
  return { ambientes, resto: partes.join(' ') };
}
