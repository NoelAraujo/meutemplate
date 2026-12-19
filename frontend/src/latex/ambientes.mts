/** Ambientes textuais. Substitui apenas os delimitadores, preservando o mapa do conteúdo. */
import { lerGrupo, pularEspacos } from './leitura.mts';
import { expandirMacros, intervalosLiterais, quebrasDoCorpo, type TextoComMapa } from './macros.mts';

interface Definicao { parametros: (string | null)[]; antes: string; depois: string }
interface Troca { inicio: number; fim: number; valor: string }
const LIMITE = 5_000_000;
const IMPLEMENTACAO = /\\(?:[a-zA-Z]*@|if|(?:let|[egx]?def|global|csname|expandafter|input|include|write|read|catcode|newcommand|renewcommand)(?![a-zA-Z]))/u;

function lerDefinicao(texto: string, inicio: number, moderna: boolean) {
  let pos = inicio;
  function grupo(abre = '{', fecha = '}') {
    const g = lerGrupo(texto, pularEspacos(texto, pos), abre, fecha);
    if (g) pos = g.fim;
    return g?.conteudo;
  }
  const nome = grupo()?.trim();
  if (!nome || !/^[\w-]+\*?$/u.test(nome)) return null;
  const parametros: (string | null)[] = [];
  if (moderna) {
    const assinatura = grupo();
    if (assinatura === undefined) return null;
    for (let i = 0; i < assinatura.length; i++) {
      if (/\s|\+/u.test(assinatura[i])) continue;
      if (assinatura[i] === 'm') parametros.push(null);
      else if (assinatura[i] === 'O') {
        const padrao = lerGrupo(assinatura, pularEspacos(assinatura, i + 1));
        if (!padrao) return null;
        parametros.push(padrao.conteudo);
        i = padrao.fim - 1;
      } else return null;
      if (parametros.length > 9) return null;
    }
  } else {
    const total = grupo('[', ']')?.trim() ?? '0';
    if (!/^\d$/u.test(total)) return null;
    if (Number(total)) parametros.push(grupo('[', ']') ?? null);
    while (parametros.length < Number(total)) parametros.push(null);
  }
  const antes = grupo();
  const depois = grupo();
  if (antes === undefined || depois === undefined) return null;
  return { nome, parametros, antes: quebrasDoCorpo(antes), depois: quebrasDoCorpo(depois), fim: pos };
}

function substituir(modelo: string, args: string[], limite: number): string {
  let tamanho = modelo.length;
  if (tamanho > limite) throw Error('A expansão de ambientes excede 5 MB.');
  return modelo.replace(/#([1-9])/gu, (original, n: string) => {
    const valor = args[Number(n) - 1] ?? original;
    tamanho += valor.length - 2;
    if (tamanho > limite) throw Error('A expansão de ambientes excede 5 MB.');
    return valor;
  });
}

function expandirAmbientes(texto: string, preambulo: string): TextoComMapa {
  const definicoes = new Map<string, Definicao>();
  const trocas: Troca[] = [];
  const declaracao = /\\((?:new|renew|provide)environment|(?:New|Renew|Provide|Declare)DocumentEnvironment)\*?(?![a-zA-Z])/gu;
  for (const [indice, fonte] of [preambulo, texto].entries()) {
    if (!/environment|DocumentEnvironment/u.test(fonte)) continue;
    const literais = intervalosLiterais(fonte);
    let literal = 0;
    declaracao.lastIndex = 0;
    for (let m = declaracao.exec(fonte); m; m = declaracao.exec(fonte)) {
      while (literal < literais.length && literais[literal][1] <= m.index) literal++;
      if (literal < literais.length && literais[literal][0] <= m.index) continue;
      const def = lerDefinicao(fonte, declaracao.lastIndex, m[1].includes('Document'));
      if (!def) continue;
      declaracao.lastIndex = def.fim;
      if (IMPLEMENTACAO.test(def.antes + def.depois) || /^(?:document|verbatim|Verbatim|lstlisting|minted)\*?$/u.test(def.nome)) continue;
      if (!/^provide/iu.test(m[1]) || !definicoes.has(def.nome)) definicoes.set(def.nome, def);
      if (indice === 1) trocas.push({ inicio: m.index, fim: def.fim, valor: '' });
    }
  }
  if (!definicoes.size) return { texto, mapa: null };
  const ignorar = [...intervalosLiterais(texto), ...trocas.map(t => [t.inicio, t.fim])].sort((a, b) => a[0] - b[0]);
  let intervalo = 0;
  const pilha: { nome: string; inicio: number; fim: number }[] = [];
  let tamanho = texto.length;
  for (const m of texto.matchAll(/\\(begin|end)\s*\{([\w-]+\*?)\}/gu)) {
    const nome = m[2];
    const def = definicoes.get(nome);
    if (!def) continue;
    while (intervalo < ignorar.length && ignorar[intervalo][1] <= m.index) intervalo++;
    if (intervalo < ignorar.length && ignorar[intervalo][0] <= m.index) continue;
    const fim = m.index + m[0].length;
    if (m[1] === 'begin') {
      pilha.push({ nome, inicio: m.index, fim });
      continue;
    }
    const abertura = pilha.pop();
    if (!abertura || abertura.nome !== nome) continue;
    let pos = abertura.fim;
    const args: string[] = [];
    for (const padrao of def.parametros) {
      const indice = pularEspacos(texto, pos);
      const g = padrao === null ? lerGrupo(texto, indice) : lerGrupo(texto, indice, '[', ']');
      if (g) {
        args.push(g.conteudo);
        pos = g.fim;
      } else if (padrao !== null) args.push(padrao);
    }
    if (args.length !== def.parametros.length || pos > m.index) continue;
    const antes = substituir(def.antes, args, LIMITE - tamanho);
    tamanho += antes.length;
    const depois = substituir(def.depois, args, LIMITE - tamanho);
    tamanho += depois.length;
    trocas.push({ inicio: abertura.inicio, fim: pos, valor: antes }, { inicio: m.index, fim, valor: depois });
  }
  if (!trocas.length) return { texto, mapa: null };
  const ordenadas = trocas.sort((a, b) => a.inicio - b.inicio);
  let total = texto.length;
  let anterior = 0;
  for (const { inicio, fim, valor } of ordenadas) {
    if (inicio < anterior) return { texto, mapa: null };
    total += valor.length - (fim - inicio);
    anterior = fim;
  }
  const partes: string[] = [];
  const mapa = new Int32Array(total);
  let destino = 0;
  let cursor = 0;
  for (const { inicio, fim, valor } of ordenadas) {
    partes.push(texto.slice(cursor, inicio), valor);
    while (cursor < inicio) mapa[destino++] = cursor++;
    for (let i = 0; i < valor.length; i++) mapa[destino++] = inicio;
    cursor = fim;
  }
  partes.push(texto.slice(cursor));
  while (cursor < texto.length) mapa[destino++] = cursor++;
  return { texto: partes.join(''), mapa };
}

export function expandirCorpo(corpo: string, preambulo: string): TextoComMapa {
  const ambientes = expandirAmbientes(corpo, preambulo);
  const macros = expandirMacros(ambientes.texto, preambulo);
  const anterior = ambientes.mapa;
  if (!anterior) return macros;
  return { texto: macros.texto, mapa: macros.mapa?.map(pos => anterior[pos]) ?? anterior };
}
