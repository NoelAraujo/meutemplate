/** Extração pura de objetos de respostas de IA (sem DOM ou dependências do editor). */
import { FORMATOS_NDJSON_ACEITOS } from '../projeto.mts';
export interface ProblemaExtracao {
  codigo: string;
  mensagem: string;
  paraIA: string;
  linha?: number;
}

export interface Extraido {
  objetos: Array<{ valor: unknown; linha: number }>;
  cabecalho: Record<string, unknown> | null;
  problemas: ProblemaExtracao[];
}

const MAX_BYTES = 4 * 1024 * 1024;
const MAX_CANDIDATOS = 3000;
// Aceita o cabeçalho novo e o antigo — a lista é a MESMA do editor
// (projeto.mts), para não existirem duas verdades sobre o formato.
const FORMATOS = FORMATOS_NDJSON_ACEITOS as readonly string[];

type Intervalo = { inicio: number; fim: number };
type Candidato = Intervalo & { valor: unknown };

/** Lê objetos/arrays JSON em NDJSON, cercas Markdown ou texto explicativo. */
export function extrair(texto: string): Extraido {
  const resultado: Extraido = { objetos: [], cabecalho: null, problemas: [] };
  if (typeof texto !== 'string' || texto.trim().length === 0) {
    return erro(resultado, 'vazia', 'Não encontrei blocos JSON na resposta.', 'Envie os blocos como JSON ou NDJSON.');
  }

  // length já é um limite superior barato para bytes UTF-8. Só fazemos a contagem
  // exata quando ela ainda pode alterar o resultado, antes de qualquer varredura.
  if (texto.length > MAX_BYTES || bytesUtf8ExcedemLimite(texto)) {
    return erro(resultado, 'grande-demais', 'A resposta ultrapassa o limite de 4 MB.', 'Divida a resposta em trechos menores, com até 4 MB.');
  }

  const candidatos: Candidato[] = [];
  let inicioTruncado: number | null = null;
  for (let i = 0; i < texto.length; i += 1) {
    if (texto[i] !== '{' && texto[i] !== '[') continue;
    const fim = fimDaEstrutura(texto, i);
    if (fim < 0) {
      if (inicioTruncado === null && estruturaPareceJson(texto, i)) inicioTruncado = i;
      continue;
    }
    const bruto = texto.slice(i, fim);
    let valor: unknown;
    try {
      valor = JSON.parse(bruto);
    } catch {
      // Dois reparos seguros, nesta ordem: a vírgula sobrando e a barra do
      // LaTeX que ficou sozinha ("\cite", "\eqref", "\underline" não são
      // escapes de JSON). Sem o segundo, o bloco inteiro sumia da resposta.
      const semVirgula = removerVirgulasFinais(bruto);
      const semEscape = dobrarEscapesInvalidos(semVirgula);
      if (semEscape === bruto) continue;
      try {
        valor = JSON.parse(semEscape);
      } catch {
        continue;
      }
      if (semVirgula !== bruto) {
        resultado.problemas.push({
          codigo: 'virgula-sobrando',
          mensagem: 'Uma vírgula sobrando foi removida para ler o JSON.',
          paraIA: 'Remova vírgulas depois do último item de objetos e arrays.',
          linha: linhaEm(texto, i),
        });
      }
      if (semEscape !== semVirgula) {
        resultado.problemas.push({
          codigo: 'escape-invalido',
          mensagem: 'Uma barra invertida sozinha (de um comando LaTeX) foi dobrada para ler o JSON.',
          paraIA: 'Em JSON, escreva cada barra invertida do LaTeX como duas: "\\\\cite{chave}".',
          linha: linhaEm(texto, i),
        });
      }
    }
    candidatos.push({ valor, inicio: i, fim });
    i = fim - 1;
  }

  // Apenas candidatos externos contam: o salto até fim impede contar filhos
  // novamente quando o JSON é um array ou wrapper.
  const quebras = indicesDeLinha(texto);
  let posicaoObjeto = 0;
  for (const candidato of candidatos) {
    const expansao = expandir(candidato, texto);
    if (expansao.cabecalho && resultado.cabecalho === null && posicaoObjeto === 0) {
      resultado.cabecalho = expansao.cabecalho;
    }
    for (const item of expansao.objetos) {
      posicaoObjeto += 1;
      if (resultado.objetos.length === MAX_CANDIDATOS) {
        resultado.objetos = [];
        resultado.cabecalho = null;
        resultado.problemas = [];
        return erro(resultado, 'grande-demais', 'A resposta contém mais de 3.000 blocos.', 'Divida a resposta em trechos menores, com no máximo 3.000 blocos.');
      }
      resultado.objetos.push({ valor: item.valor, linha: linhaEmIndices(quebras, item.inicio) });
    }
  }

  if (inicioTruncado !== null) {
    const numero = resultado.objetos.length + 1;
    resultado.problemas.push({
      codigo: 'cortada',
      mensagem: `A resposta parece ter sido cortada no bloco ${numero}.`,
      paraIA: `A resposta parece ter sido cortada no bloco ${numero}; peça para a IA continuar de onde parou.`,
      linha: linhaEmIndices(quebras, inicioTruncado),
    });
  }

  const extra = textoForaDosCandidatos(texto, candidatos);
  if (resultado.objetos.length > 0 && (extra || temCercaMarkdown(texto))) {
    resultado.problemas.push({
      codigo: 'texto-extra',
      mensagem: 'Texto explicativo ou cerca Markdown foi ignorado ao extrair os blocos.',
      paraIA: 'Responda somente com os blocos JSON, sem introdução nem comentários depois deles.',
    });
  }
  if (resultado.objetos.length === 0 && !resultado.problemas.some(({ codigo }) => codigo === 'cortada')) {
    return erro(resultado, 'vazia', 'Não encontrei blocos JSON na resposta.', 'Envie os blocos como JSON ou NDJSON.');
  }
  return resultado;
}

function erro(resultado: Extraido, codigo: string, mensagem: string, paraIA: string): Extraido {
  resultado.problemas.push({ codigo, mensagem, paraIA });
  return resultado;
}

function bytesUtf8ExcedemLimite(texto: string): boolean {
  let bytes = 0;
  for (let i = 0; i < texto.length; i += 1) {
    const c = texto.charCodeAt(i);
    if (c <= 0x7f) bytes += 1;
    else if (c <= 0x7ff) bytes += 2;
    else if (c >= 0xd800 && c <= 0xdbff && i + 1 < texto.length) {
      const prox = texto.charCodeAt(i + 1);
      if (prox >= 0xdc00 && prox <= 0xdfff) { bytes += 4; i += 1; }
      else bytes += 3;
    } else bytes += 3;
    if (bytes > MAX_BYTES) return true;
  }
  return false;
}

function expandir(candidato: Candidato, texto: string): { objetos: Array<{ valor: Record<string, unknown>; inicio: number }>; cabecalho: Record<string, unknown> | null } {
  const valor = candidato.valor;
  if (Array.isArray(valor)) {
    return { objetos: intervalosFilhos(texto, candidato.inicio, candidato.fim, '[', ']')
      .flatMap((faixa, i) => ehObjeto(valor[i]) ? [{ valor: valor[i], inicio: faixa.inicio }] : []), cabecalho: null };
  }
  if (!ehObjeto(valor)) return { objetos: [], cabecalho: null };

  const cabecalho = valor.f !== undefined && FORMATOS.includes(String(valor.f)) ? valor : null;
  if (Array.isArray(valor.blocks)) {
    const faixaArray = intervaloBlocks(texto, candidato.inicio, candidato.fim);
    const faixas = faixaArray ? intervalosFilhos(texto, faixaArray.inicio, faixaArray.fim, '[', ']') : [];
    const objetos = valor.blocks.flatMap((item, i) => ehObjeto(item)
      ? [{ valor: item, inicio: faixas[i]?.inicio ?? candidato.inicio }]
      : []);
    return { objetos, cabecalho, };
  }
  return { objetos: cabecalho ? [] : [{ valor, inicio: candidato.inicio }], cabecalho };
}

/** Intervalos dos elementos imediatos de um array JSON. */
function intervalosFilhos(texto: string, inicio: number, fim: number, abre: string, fecha: string): Intervalo[] {
  if (texto[inicio] !== abre || texto[fim - 1] !== fecha) return [];
  const saida: Intervalo[] = [];
  let elemento = inicio + 1;
  let profundidade = 0;
  let string = false;
  let escape = false;
  for (let i = inicio + 1; i < fim - 1; i += 1) {
    const c = texto[i];
    if (string) {
      if (escape) escape = false;
      else if (c === '\\') escape = true;
      else if (c === '"') string = false;
      continue;
    }
    if (c === '"') string = true;
    else if (c === '{' || c === '[') profundidade += 1;
    else if (c === '}' || c === ']') profundidade -= 1;
    else if (c === ',' && profundidade === 0) {
      adicionarIntervalo(saida, texto, elemento, i);
      elemento = i + 1;
    }
  }
  adicionarIntervalo(saida, texto, elemento, fim - 1);
  return saida;
}

function adicionarIntervalo(saida: Intervalo[], texto: string, inicio: number, fim: number): void {
  while (inicio < fim && /\s/.test(texto[inicio])) inicio += 1;
  while (fim > inicio && /\s/.test(texto[fim - 1])) fim -= 1;
  if (fim > inicio) saida.push({ inicio, fim });
}

function intervaloBlocks(texto: string, inicio: number, fim: number): Intervalo | null {
  // Busca a chave no nível superior, ignorando ocorrências dentro de strings/filhos.
  let profundidade = 0;
  let string = false;
  let escape = false;
  for (let i = inicio + 1; i < fim - 1; i += 1) {
    const c = texto[i];
    if (string) {
      if (escape) escape = false;
      else if (c === '\\') escape = true;
      else if (c === '"') {
        string = false;
        if (profundidade === 0) {
          const chave = texto.slice(i - 1, i + 1);
          if (chave === '"s' || texto.slice(i - 7, i + 1) === '"blocks"') {
            const inicioChave = texto.lastIndexOf('"', i - 1);
            if (texto.slice(inicioChave, i + 1) === '"blocks"') {
              let doisPontos = i + 1;
              while (/\s/.test(texto[doisPontos] ?? '')) doisPontos += 1;
              if (texto[doisPontos] === ':') {
                doisPontos += 1;
                while (/\s/.test(texto[doisPontos] ?? '')) doisPontos += 1;
                if (texto[doisPontos] === '[') {
                  const fechamento = fimDaEstrutura(texto, doisPontos);
                  if (fechamento > 0 && fechamento <= fim) return { inicio: doisPontos, fim: fechamento };
                }
              }
            }
          }
        }
      }
      continue;
    }
    if (c === '"') string = true;
    else if (c === '{' || c === '[') profundidade += 1;
    else if (c === '}' || c === ']') profundidade -= 1;
  }
  return null;
}

function fimDaEstrutura(texto: string, inicio: number): number {
  const pilha: string[] = [];
  let emString = false;
  let escapado = false;
  for (let i = inicio; i < texto.length; i += 1) {
    const caractere = texto[i];
    if (emString) {
      if (escapado) escapado = false;
      else if (caractere === '\\') escapado = true;
      else if (caractere === '"') emString = false;
      continue;
    }
    if (caractere === '"') emString = true;
    else if (caractere === '{' || caractere === '[') pilha.push(caractere);
    else if (caractere === '}' || caractere === ']') {
      const aberto = pilha.pop();
      if ((caractere === '}' && aberto !== '{') || (caractere === ']' && aberto !== '[')) return -1;
      if (pilha.length === 0) return i + 1;
    }
  }
  return -1;
}

/**
 * Dobra as barras invertidas que não formam um escape válido de JSON dentro
 * das strings ("\cite" vira "\\cite"). As que formam um escape válido ficam:
 * "\frac" é JSON válido (um form feed seguido de "rac") e quem devolve a
 * barra é o normalizar, que sabe em que campo o texto está.
 */
function dobrarEscapesInvalidos(json: string): string {
  let saida = '';
  let string = false;
  for (let i = 0; i < json.length; i += 1) {
    const c = json[i];
    if (!string) {
      if (c === '"') string = true;
      saida += c;
      continue;
    }
    if (c === '"') { string = false; saida += c; continue; }
    if (c !== '\\') { saida += c; continue; }
    const proximo = json[i + 1] ?? '';
    const valido = '"\\/bfnrt'.includes(proximo) && proximo !== ''
      || (proximo === 'u' && /^[0-9a-fA-F]{4}$/u.test(json.slice(i + 2, i + 6)));
    if (valido) { saida += c + proximo; i += 1; continue; }
    saida += '\\\\';
  }
  return saida;
}

function removerVirgulasFinais(json: string): string {
  let saida = '';
  let string = false;
  let escape = false;
  for (let i = 0; i < json.length; i += 1) {
    const c = json[i];
    if (string) {
      saida += c;
      if (escape) escape = false;
      else if (c === '\\') escape = true;
      else if (c === '"') string = false;
      continue;
    }
    if (c === '"') { string = true; saida += c; continue; }
    if (c === ',') {
      let proximo = i + 1;
      while (/\s/.test(json[proximo] ?? '')) proximo += 1;
      if (json[proximo] === '}' || json[proximo] === ']') continue;
    }
    saida += c;
  }
  return saida;
}

function estruturaPareceJson(texto: string, inicio: number): boolean {
  const restante = texto.slice(inicio + 1);
  if (texto[inicio] === '[') return /\s*[{"\]}]/.test(restante);
  return /\s*"[^"\r\n]*"\s*:/.test(restante) || /^\s*\}/.test(restante);
}

function indicesDeLinha(texto: string): number[] {
  const linhas: number[] = [];
  for (let i = 0; i < texto.length; i += 1) if (texto[i] === '\n') linhas.push(i);
  return linhas;
}

function linhaEmIndices(quebras: number[], indice: number): number {
  let esquerda = 0;
  let direita = quebras.length;
  while (esquerda < direita) {
    const meio = (esquerda + direita) >>> 1;
    if (quebras[meio] < indice) esquerda = meio + 1;
    else direita = meio;
  }
  return esquerda + 1;
}

function linhaEm(texto: string, indice: number): number {
  let linha = 1;
  for (let i = 0; i < indice; i += 1) if (texto[i] === '\n') linha += 1;
  return linha;
}

function textoForaDosCandidatos(texto: string, candidatos: Candidato[]): boolean {
  if (candidatos.length === 0) return false;
  let cursor = 0;
  for (const candidato of candidatos) {
    if (texto.slice(cursor, candidato.inicio).replace(/```(?:json|ndjson)?/gi, '').trim()) return true;
    cursor = candidato.fim;
  }
  return Boolean(texto.slice(cursor).replace(/```(?:json|ndjson)?/gi, '').trim());
}

function temCercaMarkdown(texto: string): boolean { return /```(?:json|ndjson)?/i.test(texto); }
function ehObjeto(valor: unknown): valor is Record<string, unknown> { return typeof valor === 'object' && valor !== null && !Array.isArray(valor); }
