/**
 * De que trecho do `.tex` veio cada linha das páginas compiladas.
 *
 * O compilador informa o arquivo e as linhas do fonte de cada linha impressa (`fonte`, ver
 * `backend/capture.lua`); as palavras só localizam o ponto exato dentro desse intervalo. Texto que o
 * LaTeX lê de outro lugar (sumário, título definido no preâmbulo) é procurado inteiro.
 * Projeto compilado antes disso não tem `fonte`: as palavras do documento todo são casadas em ordem.
 */
import { paraLaTeX } from '../inline.ts';
import { indexarCaptura } from './captura-argumentos.mts';
import { lerArgumentos } from './leitura.mts';
import { remendo } from './remendo.mts';

/** Arquivo, primeira e última linha do fonte, como o compilador os viu. */
export type FonteDaLinha = [arquivo: string, de: number, ate: number];
export interface LinhaImpressa { id: string; texto: string; par?: number; glifos?: [number, number, number]; pagina?: number; y?: number; fonte?: FonteDaLinha; hifen?: boolean }
export interface Trecho {
  arquivo: string; de: number; ate: number;
  /** O código do trecho foi apagado: posição, no texto impresso, em que o novo entra. */
  vazioEm?: number;
  /** Argumento literal inteiro, sem a numeração que o LaTeX acrescenta. */
  argumento?: boolean;
  /** Linhas da mesma sequência literal, reunidas ao editar o código. */
  continuacoes?: string[];
}
interface Palavra extends Trecho { p: string }

const PALAVRA = /[\p{L}\p{N}]+/gu;
const reduzir = (s: string): string => s.normalize('NFKC').toLowerCase();
/** Comentário, comando cujo argumento não é impresso, inclusão, outro comando ou palavra. */
const PECA = new RegExp([
  String.raw`\\(?:input|include|subfile)\s*\{([^}]*)\}`,
  String.raw`\\(?:label|[a-zA-Z]*ref|[a-zA-Z]*cite[a-zA-Z]*|includegraphics|begin|end|usepackage|bibliography|bibliographystyle|addbibresource|vspace|hspace|setlength|pagestyle|thispagestyle|pagenumbering)\*?(?:\s*\[[^\]]*\])*\s*\{[^}]*\}`,
  String.raw`\\[a-zA-Z@]+\*?`, String.raw`\\[\s\S]`, '%[^\\n]*', String.raw`([\p{L}\p{N}]+)`,
].join('|'), 'gu');

/** As palavras do documento na ordem em que o LaTeX as lê, entrando nos arquivos incluídos. */
function palavrasDoCodigo(textos: ReadonlyMap<string, string | undefined>, principal: string): Palavra[] {
  const saida: Palavra[] = [];
  const lendo = new Set<string>();
  const ler = (arquivo: string): void => {
    const fonte = textos.get(arquivo);
    if (fonte === undefined || lendo.has(arquivo)) return;
    lendo.add(arquivo);
    const corpo = /\\begin\s*\{document\}/u.exec(fonte);
    PECA.lastIndex = 0;
    const pecas = [...fonte.matchAll(PECA)];
    for (const m of pecas) {
      if (corpo && m.index < corpo.index) continue;
      if (m[1] !== undefined) {
        const nome = m[1].trim().replace(/^\.\//u, '');
        const pasta = arquivo.slice(0, arquivo.lastIndexOf('/') + 1);
        const alvo = [nome, `${nome}.tex`, pasta + nome, `${pasta}${nome}.tex`].find((c) => textos.get(c) !== undefined);
        if (alvo) ler(alvo);
      } else if (m[2] !== undefined) saida.push({ p: reduzir(m[2]), arquivo, de: m.index, ate: m.index + m[2].length });
    }
    lendo.delete(arquivo);
  };
  ler(principal);
  return saida;
}

/** Maior sequência crescente de `b` entre pares já em ordem de `a`. */
function emOrdem(pares: Array<[number, number]>): Array<[number, number]> {
  const pontas: number[] = [];
  const anterior = new Int32Array(pares.length).fill(-1);
  pares.forEach(([, b], i) => {
    let de = 0;
    let ate = pontas.length;
    while (de < ate) { const meio = (de + ate) >> 1; if (pares[pontas[meio]][1] < b) de = meio + 1; else ate = meio; }
    if (de) anterior[i] = pontas[de - 1];
    pontas[de] = i;
  });
  const saida: Array<[number, number]> = [];
  for (let i = pontas.at(-1) ?? -1; i >= 0; i = anterior[i]) saida.push(pares[i]);
  return saida.reverse();
}

/** Casa duas sequências pelas palavras únicas nas duas, e repete dentro de cada intervalo. */
function casar(a: readonly string[], b: readonly string[]): Int32Array {
  const par = new Int32Array(a.length).fill(-1);
  const pilha: Array<[number, number, number, number]> = [[0, a.length, 0, b.length]];
  while (pilha.length) {
    const [a0, a1, b0, b1] = pilha.pop()!;
    if (a0 >= a1 || b0 >= b1) continue;
    const vezes = new Map<string, [number, number, number, number]>();
    for (let i = a0; i < a1; i += 1) { const v = vezes.get(a[i]); if (v) v[0] += 1; else vezes.set(a[i], [1, i, 0, 0]); }
    for (let j = b0; j < b1; j += 1) { const v = vezes.get(b[j]); if (v) { v[2] += 1; v[3] = j; } }
    const unicos = emOrdem([...vezes.values()].filter((v) => v[0] === 1 && v[2] === 1).map((v) => [v[1], v[3]]));
    if (!unicos.length) {
      // Só palavras repetidas no intervalo: valem as que continuam as vizinhas já casadas.
      for (let i = a0, j = b0; i < a1 && j < b1 && a[i] === b[j]; i += 1, j += 1) par[i] = j;
      for (let i = a1 - 1, j = b1 - 1; i >= a0 && j >= b0 && par[i] < 0 && a[i] === b[j]; i -= 1, j -= 1) par[i] = j;
      continue;
    }
    let i0 = a0;
    let j0 = b0;
    for (const [i, j] of unicos) { par[i] = j; pilha.push([i0, i, j0, j]); i0 = i + 1; j0 = j + 1; }
    pilha.push([i0, a1, j0, b1]);
  }
  return par;
}

const palavrasDe = (texto: string): string[] => [...texto.matchAll(PALAVRA)].map((m) => reduzir(m[0]));

/** O trecho que as palavras casadas de uma linha cobrem. Uma casada longe das outras é coincidência: fica o maior grupo. */
function trechoDasPalavras(achadas: readonly number[], total: number, codigo: readonly Palavra[]): Trecho | null {
  let grupo: readonly number[] = [];
  for (let i = 0, de = 0; i < achadas.length; i += 1) {
    if (i && (achadas[i] - achadas[i - 1] > 12 || codigo[achadas[i]].arquivo !== codigo[achadas[i - 1]].arquivo)) de = i;
    if (i - de + 1 > grupo.length) grupo = achadas.slice(de, i + 1);
  }
  if (grupo.length < Math.max(1, total * 0.4)) return null;
  const primeira = codigo[grupo[0]];
  return { arquivo: primeira.arquivo, de: primeira.de, ate: codigo[grupo.at(-1)!].ate };
}

/** Casa as palavras de linhas seguidas com as do código e anota o trecho de cada uma. Devolve a fração casada. */
function casarLinhas(linhas: readonly LinhaImpressa[], codigo: readonly Palavra[], mapa: Map<string, Trecho>): number {
  const impressas = linhas.map(({ texto }) => palavrasDe(texto));
  // Palavra partida no fim da linha: inteira, ela existe no código. Fica com a primeira das duas linhas.
  linhas.forEach(({ hifen }, n) => {
    if (hifen && impressas[n].length && impressas[n + 1]?.length) impressas[n][impressas[n].length - 1] += impressas[n + 1].shift();
  });
  const par = casar(impressas.flat(), codigo.map(({ p }) => p));
  let pos = 0;
  linhas.forEach(({ id }, n) => {
    const total = impressas[n].length;
    const trecho = trechoDasPalavras([...par.subarray(pos, pos + total)].filter((j) => j >= 0), total, codigo);
    pos += total;
    if (trecho) mapa.set(id, trecho);
  });
  return par.length ? par.filter((j) => j >= 0).length / par.length : 1;
}

/** O compilador diz de que linhas do arquivo o parágrafo veio: casa só ali dentro. */
function casarPelaFonte(linhas: readonly LinhaImpressa[], textos: ReadonlyMap<string, string | undefined>, mapa: Map<string, Trecho>): void {
  const nomes = new Map<string, string | undefined>();
  const resolver = (nome: string): string | undefined => {
    if (!nomes.has(nome)) {
      const limpo = nome.replace(/^(?:\.\/)+/u, '');
      nomes.set(nome, [...textos.keys()].filter((c) => limpo === c || limpo.endsWith(`/${c}`)).sort((a, b) => b.length - a.length)[0]);
    }
    return nomes.get(nome);
  };
  const arquivos = new Map<string, { palavras: Palavra[]; inicios: number[] }>();
  const lido = (arquivo: string) => {
    let a = arquivos.get(arquivo);
    if (!a) {
      const fonte = textos.get(arquivo)!;
      const inicios = [0];
      for (let i = fonte.indexOf('\n'); i >= 0; i = fonte.indexOf('\n', i + 1)) inicios.push(i + 1);
      a = { inicios, palavras: [...fonte.matchAll(PECA)].flatMap((m) => (m[2] === undefined ? [] : [{ p: reduzir(m[2]), arquivo, de: m.index, ate: m.index + m[2].length }])) };
      arquivos.set(arquivo, a);
    }
    return a;
  };
  const grupos = new Map<string, LinhaImpressa[]>();
  for (const linha of linhas) {
    const arquivo = linha.fonte && resolver(linha.fonte[0]);
    if (!arquivo || textos.get(arquivo) === undefined) continue;
    // Células de uma linha de tabela não são parágrafo, mas repetem valores: casam juntas, na ordem em que aparecem.
    const chave = `${arquivo}|${linha.par ?? `${linha.pagina}:${Math.round(linha.y ?? 0)}:${linha.fonte![1]}`}`;
    const grupo = grupos.get(chave);
    if (grupo) grupo.push(linha); else grupos.set(chave, [linha]);
  }
  for (const [chave, grupo] of grupos) {
    const { palavras, inicios } = lido(chave.slice(0, chave.lastIndexOf('|')));
    const de = Math.min(...grupo.map(({ fonte }) => fonte![1]));
    const ate = Math.max(...grupo.map(({ fonte }) => fonte![2]));
    // Num argumento de comando (legenda, nota, título) o TeX só anota a linha em que ele termina.
    let melhor = { casadas: 0, achado: new Map<string, Trecho>() };
    for (const acima of grupo[0].par ? [0, 6, 40] : [0]) {
      const inicio = inicios[Math.max(0, de - 1 - acima)] ?? Infinity;
      const fim = inicios[ate] ?? Infinity;
      const achado = new Map<string, Trecho>();
      const casadas = casarLinhas(grupo, palavras.filter((p) => p.de >= inicio && p.de < fim), achado);
      // Só vale olhar mais acima se isso explicar bem mais do texto: perto há menos chance de engano.
      if (casadas > melhor.casadas + 0.05) melhor = { casadas, achado };
      if (melhor.casadas > 0.9) break;
    }
    for (const [id, trecho] of melhor.achado) mapa.set(id, trecho);
  }
}

/**
 * O SyncTeX pode atribuir ao número e ao título a mesma linha do arquivo.
 * A captura agrupa os glifos antes da quebra e separa os trechos literais.
 * Sem esses dados, procura o argumento inteiro em uma linha impressa.
 */
function vincularArgumentos(
  linhas: readonly LinhaImpressa[], textos: ReadonlyMap<string, string | undefined>, mapa: Map<string, Trecho>,
): void {
  const capturar = indexarCaptura(linhas, [...textos.keys()].sort((a, b) => b.length - a.length));
  const porArquivo = new Map<string, LinhaImpressa[]>();
  for (const linha of linhas) {
    const trecho = mapa.get(linha.id);
    if (!trecho) continue;
    const grupo = porArquivo.get(trecho.arquivo);
    if (grupo) grupo.push(linha); else porArquivo.set(trecho.arquivo, [linha]);
  }
  const normalizar = (s: string) => s.trim().replace(/\s+/gu, ' ');
  for (const [arquivo, fonte] of textos) {
    if (!fonte || !/\.(?:tex|ltx)$/iu.test(arquivo)) continue;
    const grupo = porArquivo.get(arquivo) ?? [];
    let linhaFonte = 1;
    let cursor = 0;
    grupo.sort((a, b) => mapa.get(a.id)!.de - mapa.get(b.id)!.de);
    let inicio = 0;
    for (const m of fonte.matchAll(PECA)) {
      if (!/^\\(?:part|chapter|section|subsection|subsubsection|paragraph|subparagraph|title|caption)\*?$/u.test(m[0])) continue;
      const { obrigatorios: [texto], fim } = lerArgumentos(fonte, m.index + m[0].length, 1);
      if (!texto?.trim() || fonte[fim - 1] !== '}') continue;
      const ate = fim - 1;
      const de = ate - texto.length;
      while (inicio < grupo.length && mapa.get(grupo[inicio].id)!.de < de) inicio++;
      const candidatas: LinhaImpressa[] = [];
      while (inicio < grupo.length) {
        const linha = grupo[inicio];
        const trecho = mapa.get(linha.id)!;
        if (trecho.de >= ate) break;
        if (trecho.ate <= ate) candidatas.push(linha);
        inicio++;
      }
      while (cursor < fim) if (fonte[cursor++] === '\n') linhaFonte++;
      const captura = capturar(arquivo, linhaFonte, de, texto);
      if (captura) {
        for (const linha of candidatas) mapa.delete(linha.id);
        for (const [id, trecho] of captura) mapa.set(id, trecho);
        continue;
      }
      if (/[\\{}$%&#^_~]/u.test(texto)) continue;
      const exatas = candidatas.filter((l) => normalizar(l.texto) === normalizar(texto));
      const diretas = exatas.filter((l) => l.fonte && (l.fonte[0] === arquivo || l.fonte[0].endsWith('/' + arquivo)));
      const alvos = diretas.length ? diretas : exatas;
      if (alvos.length !== 1) continue;
      for (const linha of candidatas) if (linha !== alvos[0]) mapa.delete(linha.id);
      mapa.set(alvos[0].id, { arquivo, de, ate, argumento: true });
    }
  }
}

export function mapearLinhas(linhas: readonly LinhaImpressa[], textos: ReadonlyMap<string, string | undefined>, principal: string): Map<string, Trecho> {
  const mapa = new Map<string, Trecho>();
  const codigo = palavrasDoCodigo(textos, principal);
  if (linhas.some(({ fonte }) => fonte)) casarPelaFonte(linhas, textos, mapa);
  else casarLinhas(linhas, codigo, mapa);
  const onde = new Map<string, number[]>();
  codigo.forEach(({ p }, i) => { const v = onde.get(p); if (v) v.push(i); else onde.set(p, [i]); });
  for (const { id, texto } of linhas) {
    if (mapa.has(id)) continue;
    const palavras = palavrasDe(texto);
    if (palavras.length < 2) continue;
    const inteiras = (onde.get(palavras[0]) ?? []).filter((i) => palavras.every((p, k) => codigo[i + k]?.p === p));
    if (inteiras.length !== 1) continue;
    const primeira = codigo[inteiras[0]];
    const ultima = codigo[inteiras[0] + palavras.length - 1];
    if (primeira.arquivo === ultima.arquivo) mapa.set(id, { arquivo: primeira.arquivo, de: primeira.de, ate: ultima.ate });
  }
  vincularArgumentos(linhas, textos, mapa);
  return mapa;
}

/** O arquivo mudou: cada trecho anda junto, inclusive o que ficou vazio enquanto a pessoa troca um valor. */
export function deslocarMapa(mapa: ReadonlyMap<string, Trecho>, arquivo: string, antes: string, depois: string): Map<string, Trecho> {
  const { de, ateAntes, ateDepois } = diferenca(antes, depois);
  const saldo = ateDepois - ateAntes;
  return new Map([...mapa].map(([id, t]) => {
    if (t.arquivo !== arquivo || t.ate < de) return [id, t];
    if ((t.argumento || t.continuacoes) && de >= t.de && ateAntes <= t.ate) return [id, { ...t, ate: t.ate + saldo }];
    if (t.de >= ateAntes && !(t.de === de && t.ate === de)) return [id, { ...t, de: t.de + saldo, ate: t.ate + saldo }];
    return [id, { ...t, de: Math.min(t.de, de), ate: Math.max(t.ate + saldo, ateDepois) }];
  }));
}

/** Onde as linhas do fonte informadas pelo compilador começam e terminam, para navegar sem o ponto exato. */
export function linhasDaFonte(fonte: FonteDaLinha, textos: ReadonlyMap<string, string | undefined>): Trecho | undefined {
  const nome = fonte[0].replace(/^(?:\.\/)+/u, '');
  const arquivo = [...textos.keys()].filter((c) => nome === c || nome.endsWith(`/${c}`)).sort((a, b) => b.length - a.length)[0];
  const linhas = textos.get(arquivo)?.split('\n');
  if (!linhas || fonte[1] > linhas.length) return undefined;
  const de = linhas.slice(0, fonte[1] - 1).reduce((n, l) => n + l.length + 1, 0);
  return { arquivo, de, ate: de + linhas[fonte[1] - 1].length };
}

/** Quantas linhas a mudança acrescenta, e a linha em que ela termina no texto antigo. */
function diferencaDeLinhas(antes: string, depois: string): { saldo: number; fim: number } {
  const { de, ateAntes, ateDepois } = diferenca(antes, depois);
  const quebras = (s: string): number => s.split('\n').length - 1;
  return ultima!.linhas ??= {
    saldo: quebras(depois.slice(de, ateDepois)) - quebras(antes.slice(de, ateAntes)),
    fim: quebras(antes.slice(0, ateAntes)) + 1,
  };
}

/** Linhas a mais ou a menos no fonte deslocam a origem de tudo o que vem abaixo, até recompilar. */
export function deslocarFonte(fonte: FonteDaLinha, arquivo: string, antes: string, depois: string): FonteDaLinha {
  if (fonte[0].replace(/^(?:\.\/)+/u, '') !== arquivo && !fonte[0].endsWith(`/${arquivo}`)) return fonte;
  const { saldo, fim: linha } = diferencaDeLinhas(antes, depois);
  if (!saldo) return fonte;
  const mover = (n: number): number => (n >= linha ? Math.max(1, n + saldo) : n);
  return [fonte[0], mover(fonte[1]), mover(fonte[2])];
}

/** Linha editada na página → o que trocar no código. `trecho` é de onde ela veio, quando se sabe. */
export function linhaNoCodigo(
  textos: ReadonlyMap<string, string | undefined>, velho: string, novo: string, trecho?: Trecho,
): (Trecho & { texto: string }) | null {
  // As pontas da linha impressa não têm espaço no código: ele seria procurado na quebra do parágrafo.
  velho = velho.trim();
  novo = novo.trim();
  const procurar = (fonte: string) => remendo(fonte, paraLaTeX(velho), paraLaTeX(novo)) ?? remendo(fonte, velho, novo);
  const fonte = trecho && textos.get(trecho.arquivo);
  if (trecho && fonte !== undefined) {
    for (const folga of trecho.continuacoes ? [0] : [0, 40, 200]) {
      const de = Math.max(0, trecho.de - folga);
      const r = procurar(fonte.slice(de, trecho.ate + folga));
      if (r) return { arquivo: trecho.arquivo, de: de + r.de, ate: de + r.ate, texto: r.texto };
    }
    if (trecho.continuacoes) return null;
  }
  const achados = [...textos].filter(([caminho]) => /\.(?:tex|ltx)$/iu.test(caminho)).flatMap(([arquivo, texto]) => {
    const r = texto === undefined ? null : procurar(texto);
    return r ? [{ arquivo, ...r }] : [];
  });
  return achados.length === 1 ? achados[0] : null;
}

interface Diferenca { de: number; ateAntes: number; ateDepois: number }
let ultima: (Diferenca & { antes: string; depois: string; linhas?: { saldo: number; fim: number } }) | undefined;

/** O pedaço que difere entre dois textos, em palavras inteiras. */
export function diferenca(antes: string, depois: string): Diferenca {
  // Cada peça impressa pergunta pela mesma mudança, e comparar o arquivo inteiro a cada uma travava a digitação.
  if (ultima?.antes !== antes || ultima.depois !== depois) ultima = { antes, depois, ...compararTextos(antes, depois) };
  return ultima;
}

function compararTextos(antes: string, depois: string): Diferenca {
  const max = Math.min(antes.length, depois.length);
  let de = 0;
  while (de < max && antes[de] === depois[de]) de += 1;
  let fim = 0;
  while (fim < max - de && antes[antes.length - 1 - fim] === depois[depois.length - 1 - fim]) fim += 1;
  const letra = (c: string | undefined): boolean => !!c && /[\p{L}\p{N}]/u.test(c);
  while (de > 0 && letra(antes[de - 1])) de -= 1;
  while (fim > 0 && letra(antes[antes.length - fim])) fim -= 1;
  return { de, ateAntes: antes.length - fim, ateDepois: depois.length - fim };
}

/**
 * Células vizinhas podem sair numa peça só, com comandos entre elas no código: `(9) (9)` vem de
 * `9} & \hangp{9`. Se as palavras são as mesmas, nos dois lados, a ordem diz qual delas mudou.
 * `vazio` é onde, na página, estava a palavra que a pessoa apagou para escrever outra.
 */
function palavraNaLinha(
  impresso: string, codigo: string, de: number, ate: number, texto: string, vazio?: number,
): { de: number; ate: number; texto: string } | null {
  if (/\s/u.test(texto)) return null;
  const doCodigo = [...codigo.matchAll(PECA)].filter((m) => m[2] !== undefined);
  const daPagina = [...impresso.matchAll(PALAVRA)];
  if (doCodigo.length !== daPagina.length || doCodigo.some((m, i) => reduzir(m[0]) !== reduzir(daPagina[i][0]))) return null;
  if (de === ate) {
    if (vazio === undefined || doCodigo.filter((m) => m.index < de).length !== daPagina.filter((m) => m.index < vazio).length) return null;
    return { de: vazio, ate: vazio, texto };
  }
  const i = doCodigo.findIndex((m) => m.index === de && m.index + m[0].length === ate);
  return i < 0 ? null : { de: daPagina[i].index, ate: daPagina[i].index + daPagina[i][0].length, texto };
}

/** Mudança de texto corrido no código → a linha impressa já com ela; comando novo só aparece ao recompilar. */
export function codigoNaLinha(
  antes: string, depois: string, arquivo: string, mapa: ReadonlyMap<string, Trecho>, linhas: ReadonlyMap<string, string>,
): { id: string; texto: string; vazioEm?: number; limpar?: string[] } | null {
  const { de, ateAntes, ateDepois } = diferenca(antes, depois);
  if (/[\\{}$%&#^_~]|\n\s*\n/u.test(antes.slice(de, ateAntes) + depois.slice(de, ateDepois))) return null;
  // A numeração gerada (“Parte I”) pode compartilhar uma palavra com o título.
  // Prefira a linha inteira e preserve a correspondência parcial para células e texto formatado.
  let parcial: { id: string; texto: string; vazioEm?: number } | null = null;
  for (const [id, trecho] of mapa) {
    const texto = linhas.get(id);
    if (texto === undefined || trecho.arquivo !== arquivo || de < trecho.de || ateAntes > trecho.ate + 2) continue;
    if (trecho.continuacoes) {
      if (ateAntes > trecho.ate) continue;
      const literal = depois.slice(trecho.de, trecho.ate + ateDepois - ateAntes);
      if (/[\\{}$%&#^_~]|\n\s*\n/u.test(literal)) return null;
      return { id, texto: literal, ...(trecho.continuacoes.length ? { limpar: trecho.continuacoes } : {}) };
    }
    if (trecho.argumento) {
      if (ateAntes > trecho.ate) continue;
      const fim = trecho.ate + ateDepois - ateAntes;
      const argumento = depois.slice(trecho.de, fim);
      // Se a estrutura mudou, só a recompilação pode interpretar o novo comando.
      if (depois[trecho.de - 1] !== '{' || depois[fim] !== '}' || /[\\{}$%&#^_~]|\n\s*\n/u.test(argumento)) return null;
      return { id, texto: argumento };
    }
    if (trecho.vazioEm !== undefined && trecho.de === trecho.ate) {
      return { id, texto: texto.slice(0, trecho.vazioEm) + depois.slice(de, ateDepois) + texto.slice(trecho.vazioEm) };
    }
    const fim = Math.max(trecho.ate, ateAntes);
    const original = antes.slice(trecho.de, fim);
    const atualizado = depois.slice(trecho.de, fim + ateDepois - ateAntes);
    const r = remendo(texto, original, atualizado)
      ?? palavraNaLinha(texto, original, de - trecho.de, ateAntes - trecho.de, depois.slice(de, ateDepois), trecho.vazioEm);
    if (!r) continue;
    const linha = {
      id, texto: texto.slice(0, r.de) + r.texto + texto.slice(r.ate),
      ...(!atualizado.trim() || (!r.texto && r.de < r.ate) ? { vazioEm: r.de } : {}),
    };
    const palavras = palavrasDe(original).join(' ');
    if (palavras && palavras === palavrasDe(texto).join(' ')) return linha;
    parcial ??= linha;
  }
  return parcial;
}
