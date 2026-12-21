import { expandirMacros } from '../latex/macros.mts';

export interface Local { arquivo: string; pos: number; linha: number }
interface Item extends Local { texto: string; nivel: number; de?: number; ate?: number }
interface Uso extends Local { chave: string; bib: boolean; inicio: number; fim: number; cmdDe: number; cmdAte: number; unica: boolean }

const secoes = ['chapter', 'section', 'subsection', 'subsubsection'];
const TEM_DEF_MACRO = /\\(?:(?:new|renew|provide)commandx?|(?:New|Renew|Provide|Declare)DocumentCommand|DeclareRobustCommand|g?def)(?![A-Za-z])/u;

function linhaNaPosicao(texto: string, pos: number): number {
  let linha = 1;
  const limite = Math.min(pos, texto.length);
  for (let i = 0; i < limite; i += 1) if (texto.charCodeAt(i) === 10) linha += 1;
  return linha;
}

export function indexar(fontes: Map<string, string>) {
  const etiquetas = new Map<string, Local>();
  const entradas = new Map<string, Local>();
  const contorno: Item[] = [];
  const problemas: Item[] = [];
  const usos: Uso[] = [];

  // Preserva offsets UTF-16 inclusive nos comentários.
  const limpos = new Map<string, string>();
  const arquivosComMacro: string[] = [];
  let algumMacroComLabel = false;
  for (const [arquivo, fonte] of fontes) {
    const texto = fonte.replace(/\\[\\%]|%[^\n]*|\\begin\{(?:verbatim|lstlisting)\}[\s\S]*?\\end\{(?:verbatim|lstlisting)\}/g,
      trecho => trecho.replace(/[^\n]/g, ' '));
    limpos.set(arquivo, texto);
    if (!arquivo.endsWith('.bib') && TEM_DEF_MACRO.test(texto)) {
      arquivosComMacro.push(texto);
      if (texto.includes('\\label')) algumMacroComLabel = true;
    }
  }
  const preambuloMacros = algumMacroComLabel ? arquivosComMacro.join('\n') : '';

  for (const [arquivo, texto] of limpos) {
    const ambientes: Item[] = [];
    let linha = 1;
    let cursor = 0;
    function local(pos: number) {
      while (cursor < pos) if (texto[cursor++] === '\n') linha++;
      return { arquivo, pos, linha };
    }
    if (arquivo.endsWith('.bib')) {
      for (const m of texto.matchAll(/^[ \t]*@[\w-]+\s*[{(]\s*([^,\s}]+)\s*,/gm)) {
        entradas.set(m[1], local(m.index + m[0].lastIndexOf(m[1])));
      }
      continue;
    }
    const comandos = /\\(chapterhead|subheading|mtoSubtitulo|chapter|section|subsection|subsubsection|begin|end|label|(?:auto|eq|page)?ref|(?:text|para)?cite[tp]?)\*?\s*(?:\[[^\]]*\]\s*)*\{([^{}]*(?:\{[^{}]*\}[^{}]*)*)\}/g;
    for (const m of texto.matchAll(comandos)) {
      const [, comando, valor] = m;
      const nome = valor.trim();
      const ponto = local(m.index);
      const nivel = secoes.indexOf(comando);
      if (['chapterhead', 'subheading', 'mtoSubtitulo'].includes(comando)) {
        const grupos = /\s*\{([^{}]*(?:\{[^{}]*\}[^{}]*)*)\}/gy;
        grupos.lastIndex = m.index + m[0].length;
        const primeiro = grupos.exec(texto);
        const titulo = comando === 'mtoSubtitulo' ? grupos.exec(texto) : primeiro;
        if (titulo && !titulo[1].startsWith('#')) {
          const profundidade = comando === 'chapterhead' ? 0 : comando === 'subheading' ? 1 : Number(nome) - 1;
          contorno.push({ ...ponto, texto: titulo[1], nivel: profundidade });
        }
      }
      else if (nivel >= 0) contorno.push({ ...ponto, texto: nome, nivel });
      else if (comando === 'label') etiquetas.set(nome, ponto);
      else if (comando === 'begin') ambientes.push({ ...ponto, texto: nome, nivel: 0, de: m.index, ate: m.index + m[0].length });
      else if (comando === 'end') {
        const i = ambientes.map(a => a.texto).lastIndexOf(nome);
        if (i >= 0) ambientes.splice(i, 1);
        else problemas.push({ ...ponto, texto: 'Fechamento sem abertura de ' + nome, nivel: 0, de: m.index, ate: m.index + m[0].length });
      } else {
        const partes = valor.split(',');
        const unica = partes.filter((p) => p.trim()).length === 1;
        let inicio = m.index;
        let pos = m.index + m[0].length - valor.length - 1;
        for (const parte of partes) {
          const chave = parte.trim();
          const fim = pos + parte.length;
          if (chave) {
            usos.push({
              ...local(pos + parte.indexOf(chave)),
              chave,
              bib: comando.includes('cite'),
              inicio,
              fim,
              cmdDe: m.index,
              cmdAte: m.index + m[0].length,
              unica,
            });
          }
          inicio = pos = fim + 1;
        }
      }
    }
    if (preambuloMacros) {
      try {
        const { texto: expandido, mapa } = expandirMacros(texto, preambuloMacros);
        if (expandido !== texto) {
          for (const m of expandido.matchAll(/\\label\s*\{([^{}]*(?:\{[^{}]*\}[^{}]*)*)\}/gu)) {
            const nome = m[1].trim();
            if (!nome || nome.includes('#') || etiquetas.has(nome)) continue;
            const posOrig = mapa ? (mapa[m.index] ?? 0) : m.index;
            etiquetas.set(nome, { arquivo, pos: posOrig, linha: linhaNaPosicao(texto, posOrig) });
          }
        }
      } catch {
        // Ignora falhas de expansão (ex.: macro recursiva durante digitação).
      }
    }
    for (const a of ambientes) problemas.push({ ...a, texto: 'Ambiente sem fechamento ' + a.texto });
  }
  function destino(uso: Uso) {
    return (uso.bib ? entradas : etiquetas).get(uso.chave);
  }
  for (const uso of usos) {
    if (!destino(uso)) {
      const de = uso.unica ? uso.cmdDe : uso.pos;
      const ate = uso.unica ? uso.cmdAte : uso.pos + uso.chave.length;
      problemas.push({ ...uso, nivel: 0, de, ate, texto: (uso.bib ? 'Chave inexistente ' : 'Etiqueta inexistente ') + uso.chave });
    }
  }
  return {
    contorno, problemas,
    resolver(arquivo: string, pos: number) {
      const uso = usos.find(u => u.arquivo === arquivo && pos >= u.inicio && pos <= u.fim);
      return uso && destino(uso);
    },
  };
}
