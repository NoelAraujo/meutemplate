export interface Local { arquivo: string; pos: number; linha: number }
interface Item extends Local { texto: string; nivel: number }
interface Uso extends Local { chave: string; bib: boolean; inicio: number; fim: number }

const secoes = ['chapter', 'section', 'subsection', 'subsubsection'];

export function indexar(fontes: Map<string, string>) {
  const etiquetas = new Map<string, Local>();
  const entradas = new Map<string, Local>();
  const contorno: Item[] = [];
  const problemas: Item[] = [];
  const usos: Uso[] = [];
  for (const [arquivo, fonte] of fontes) {
    const ambientes: Item[] = [];
    // Preserva offsets UTF-16 inclusive nos comentários.
    const texto = fonte.replace(/\\[\\%]|%[^\n]*|\\begin\{(?:verbatim|lstlisting)\}[\s\S]*?\\end\{(?:verbatim|lstlisting)\}/g,
      trecho => trecho.replace(/[^\n]/g, ' '));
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
      else if (comando === 'begin') ambientes.push({ ...ponto, texto: nome, nivel: 0 });
      else if (comando === 'end') {
        const i = ambientes.map(a => a.texto).lastIndexOf(nome);
        if (i >= 0) ambientes.splice(i, 1);
        else problemas.push({ ...ponto, texto: 'Fechamento sem abertura de ' + nome, nivel: 0 });
      } else {
        let inicio = m.index;
        let pos = m.index + m[0].length - valor.length - 1;
        for (const parte of valor.split(',')) {
          const chave = parte.trim();
          const fim = pos + parte.length;
          if (chave) usos.push({ ...local(pos + parte.indexOf(chave)), chave, bib: comando.includes('cite'), inicio, fim });
          inicio = pos = fim + 1;
        }
      }
    }
    for (const a of ambientes) problemas.push({ ...a, texto: 'Ambiente sem fechamento ' + a.texto });
  }
  function destino(uso: Uso) {
    return (uso.bib ? entradas : etiquetas).get(uso.chave);
  }
  for (const uso of usos) {
    if (!destino(uso)) problemas.push({ ...uso, nivel: 0, texto: (uso.bib ? 'Chave inexistente ' : 'Etiqueta inexistente ') + uso.chave });
  }
  return {
    contorno, problemas,
    resolver(arquivo: string, pos: number) {
      const uso = usos.find(u => u.arquivo === arquivo && pos >= u.inicio && pos <= u.fim);
      return uso && destino(uso);
    },
  };
}
