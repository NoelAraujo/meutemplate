/**
 * Ferramentas puras de bibliografia para o modo LaTeX (`referencias.bib`):
 * 1. Remover referências não citadas;
 * 2. Ordenar e formatar entradas `.bib`;
 * 3. Detectar citações quebradas e chaves duplicadas.
 */
import { analisarBibTeX } from '../bibtex.mts';
import { lerBancoBib } from '../latex/banco-bib.mts';

export interface OcorrenciaCitacao {
  chave: string;
  arquivo: string;
  linha: number;
  pos: number;
}

export interface ResultadoCitacoes {
  citadas: Set<string>;
  ocorrencias: OcorrenciaCitacao[];
  nociteTodos: boolean;
}

export interface ProblemaBib {
  tipo: 'citacao_quebrada' | 'chave_duplicada' | 'entrada_incompleta';
  texto: string;
  arquivo: string;
  linha: number;
  pos: number;
  de?: number;
  ate?: number;
}

export interface DiagnosticoBib {
  problemas: ProblemaBib[];
  totalEntradas: number;
  naoCitadas: string[];
  quebradas: number;
  duplicadas: number;
}

const COMANDO_CITE = /\\(?:[a-z]*cite[a-z]*)\*?(?:\s*\[[^\]]*\]){0,2}\s*\{([^}]+)\}/giu;

/** Remove comentários `%...` preservando comprimentos/quebras de linha para manter offsets e linhas exatos. */
function mascararComentarios(texto: string): string {
  const saida: string[] = [];
  let i = 0;
  while (i < texto.length) {
    const ch = texto[i];
    if (ch === '\\' && i + 1 < texto.length) {
      saida.push(ch, texto[i + 1]);
      i += 2;
      continue;
    }
    if (ch === '%') {
      while (i < texto.length && texto[i] !== '\n') {
        saida.push(' ');
        i += 1;
      }
      continue;
    }
    saida.push(ch);
    i += 1;
  }
  return saida.join('');
}

function linhaDaPosicao(texto: string, pos: number): number {
  let linha = 1;
  for (let i = 0; i < pos && i < texto.length; i++) {
    if (texto.charCodeAt(i) === 10) linha += 1;
  }
  return linha;
}

/** Coleta todas as chaves citadas em todos os arquivos `.tex`/`.ltx` do projeto. */
export function coletarCitacoesDasFontes(fontes: ReadonlyMap<string, string>): ResultadoCitacoes {
  const citadas = new Set<string>();
  const ocorrencias: OcorrenciaCitacao[] = [];
  let nociteTodos = false;

  for (const [arquivo, bruto] of fontes) {
    if (!/\.(?:tex|ltx)$/iu.test(arquivo)) continue;
    const texto = mascararComentarios(bruto);
    COMANDO_CITE.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = COMANDO_CITE.exec(texto)) !== null) {
      const listaBruta = m[1];
      const inicioChaves = m.index + m[0].lastIndexOf('{') + 1;
      let cursor = 0;
      for (const parte of listaBruta.split(',')) {
        const chave = parte.trim();
        const offsetRel = parte.indexOf(chave);
        const pos = inicioChaves + cursor + Math.max(0, offsetRel);
        cursor += parte.length + 1;
        if (!chave) continue;
        if (chave === '*') {
          nociteTodos = true;
          continue;
        }
        citadas.add(chave);
        ocorrencias.push({ chave, arquivo, linha: linhaDaPosicao(bruto, pos), pos });
      }
    }
  }
  return { citadas, ocorrencias, nociteTodos };
}

/** Remove do texto `.bib` as entradas cujas chaves não foram citadas no documento. */
export function removerReferenciasNaoCitadas(
  bibTexto: string,
  citadas: ReadonlySet<string>,
): { novoTexto: string; removidas: string[]; mantidas: number } {
  const banco = lerBancoBib(bibTexto);
  const mantidasTextos: string[] = [];
  const removidas: string[] = [];

  for (const { bibtex } of banco.entradas) {
    const entrada = analisarBibTeX(bibtex);
    if (!entrada) {
      mantidasTextos.push(bibtex.trim());
      continue;
    }
    if (citadas.has(entrada.chave)) {
      mantidasTextos.push(bibtex.trim());
    } else {
      removidas.push(entrada.chave);
    }
  }
  for (const { bibtex } of banco.incompletas) {
    mantidasTextos.push(bibtex.trim());
  }

  const novoTexto = mantidasTextos.length ? `${mantidasTextos.join('\n\n')}\n` : '';
  return { novoTexto, removidas, mantidas: mantidasTextos.length };
}

/** Formata uma entrada BibTeX com indentação padronizada e sem campos vazios. */
function formatarEntradaBib(tipo: string, chave: string, campos: Record<string, string>): string {
  const pares = Object.entries(campos)
    .map(([k, v]) => [k.trim().toLowerCase(), v.trim()] as const)
    .filter(([, v]) => v.length > 0);
  if (!pares.length) return `@${tipo.toLowerCase()}{${chave},\n}`;
  const linhas = pares.map(([k, v], idx) => {
    const virgula = idx < pares.length - 1 ? ',' : '';
    return `  ${k} = {${v}}${virgula}`;
  });
  return `@${tipo.toLowerCase()}{${chave},\n${linhas.join('\n')}\n}`;
}

/** Ordena alfabeticamente por chave e padroniza a formatação das entradas de um `.bib`. */
export function ordenarEFormatarBib(bibTexto: string): { novoTexto: string; total: number } {
  const banco = lerBancoBib(bibTexto);
  const itens: Array<{ chave: string; texto: string }> = [];

  for (const { bibtex } of banco.entradas) {
    const entrada = analisarBibTeX(bibtex);
    if (!entrada) {
      itens.push({ chave: '\uffff', texto: bibtex.trim() });
      continue;
    }
    itens.push({
      chave: entrada.chave,
      texto: formatarEntradaBib(entrada.tipo, entrada.chave, entrada.campos),
    });
  }

  itens.sort((a, b) => a.chave.localeCompare(b.chave, 'pt-BR', { sensitivity: 'base' }));

  const blocos = itens.map((it) => it.texto);
  for (const { bibtex } of banco.incompletas) blocos.push(bibtex.trim());

  const novoTexto = blocos.length ? `${blocos.join('\n\n')}\n` : '';
  return { novoTexto, total: banco.entradas.length };
}

function posDaLinha(texto: string, linhaAlvo: number): number {
  if (linhaAlvo <= 1) return 0;
  let linha = 1;
  for (let i = 0; i < texto.length; i++) {
    if (texto.charCodeAt(i) === 10) {
      linha += 1;
      if (linha === linhaAlvo) return i + 1;
    }
  }
  return texto.length;
}

/** Diagnostica citações quebradas, chaves duplicadas e entradas incompletas na bibliografia. */
export function diagnosticarBibliografia(
  fontes: ReadonlyMap<string, string>,
  bibTexto: string,
  arquivoBib = 'referencias.bib',
): DiagnosticoBib {
  const { citadas, ocorrencias, nociteTodos } = coletarCitacoesDasFontes(fontes);
  const banco = lerBancoBib(bibTexto);
  const problemas: ProblemaBib[] = [];
  const existentes = new Set<string>();
  let duplicadas = 0;

  for (const { bibtex, linha } of banco.incompletas) {
    const pos = posDaLinha(bibTexto, linha);
    const fimLinha = bibTexto.indexOf('\n', pos);
    problemas.push({
      tipo: 'entrada_incompleta',
      texto: `Entrada BibTeX incompleta (${bibtex.slice(0, 32).trim()}…)`,
      arquivo: arquivoBib,
      linha,
      pos,
      de: pos,
      ate: fimLinha >= 0 ? fimLinha : bibTexto.length,
    });
  }

  for (const { bibtex, linha } of banco.entradas) {
    const entrada = analisarBibTeX(bibtex);
    if (!entrada) continue;
    if (existentes.has(entrada.chave)) {
      duplicadas += 1;
      const pos = posDaLinha(bibTexto, linha);
      const fimLinha = bibTexto.indexOf('\n', pos);
      problemas.push({
        tipo: 'chave_duplicada',
        texto: `Chave BibTeX duplicada: “${entrada.chave}”`,
        arquivo: arquivoBib,
        linha,
        pos,
        de: pos,
        ate: fimLinha >= 0 ? fimLinha : bibTexto.length,
      });
    } else {
      existentes.add(entrada.chave);
    }
  }

  let quebradas = 0;
  const quebradasVistas = new Set<string>();
  for (const oc of ocorrencias) {
    if (existentes.has(oc.chave)) continue;
    const marca = `${oc.arquivo}:${oc.linha}:${oc.chave}`;
    if (quebradasVistas.has(marca)) continue;
    quebradasVistas.add(marca);
    quebradas += 1;
    problemas.push({
      tipo: 'citacao_quebrada',
      texto: `Citação sem entrada no .bib: “${oc.chave}”`,
      arquivo: oc.arquivo,
      linha: oc.linha,
      pos: oc.pos,
      de: oc.pos,
      ate: oc.pos + oc.chave.length,
    });
  }

  const naoCitadas = nociteTodos
    ? []
    : [...existentes].filter((chave) => !citadas.has(chave));

  return {
    problemas,
    totalEntradas: banco.entradas.length,
    naoCitadas,
    quebradas,
    duplicadas,
  };
}
