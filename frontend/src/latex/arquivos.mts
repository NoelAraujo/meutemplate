/**
 * Pastas do projeto LaTeX mostrado ao lado da folha.
 * O caminho mora no bloco (`arquivo`). Pasta vazia mora em `extrasCabecalho.latexPastas`.
 * Sem caminho, o bloco fica em `main.tex`.
 */
import { partirFonte, type TrechoFonte } from '../ui/modo-latex.mts';

export const ARQUIVO_PRINCIPAL = 'main.tex';
export const ARQUIVO_BIB = 'referencias.bib';

export interface BlocoComArquivo {
  id: string;
  tipo: string;
  dados?: Record<string, unknown>;
  arquivo?: string;
}

export interface NoDoProjeto {
  tipo: 'pasta' | 'arquivo';
  nome: string;
  caminho: string;
  filhos: NoDoProjeto[];
}

export function nomeDeArquivo(titulo: string): string {
  const base = titulo.normalize('NFD').replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return base || 'capitulo';
}

/** Caminho seguro. Qualquer coisa fora de `pasta/arquivo.tex` volta para o principal. */
export function arquivoDoBloco(bloco: { arquivo?: string }): string {
  const nome = bloco.arquivo?.trim() ?? '';
  if (!nome || nome === ARQUIVO_PRINCIPAL) return ARQUIVO_PRINCIPAL;
  if (nome.startsWith('/') || nome.includes('\\') || nome.split('/').includes('..')) return ARQUIVO_PRINCIPAL;
  if (!/^(?:[A-Za-z0-9][A-Za-z0-9_-]*\/)*[A-Za-z0-9][A-Za-z0-9_-]*\.(?:tex|bib)$/u.test(nome)) {
    return ARQUIVO_PRINCIPAL;
  }
  return nome;
}

function segmentosValidos(nome: string): boolean {
  if (!nome || nome.startsWith('/') || nome.includes('\\') || nome.split('/').includes('..')) return false;
  return nome.split('/').every((parte) => /^[A-Za-z0-9][A-Za-z0-9_-]*$/u.test(parte));
}

function listaDe(valor: unknown, aceitar: (item: string) => boolean): string[] {
  if (!Array.isArray(valor)) return [];
  return [...new Set(valor.filter((item): item is string => typeof item === 'string' && aceitar(item)))];
}

export function pastasDeclaradas(extras: Record<string, unknown> | undefined): string[] {
  return listaDe(extras?.latexPastas, (caminho) => segmentosValidos(caminho) && !caminho.includes('.'));
}

export function arquivosDeclarados(extras: Record<string, unknown> | undefined): string[] {
  return listaDe(extras?.latexArquivos, (caminho) => arquivoDoBloco({ arquivo: caminho }) === caminho && caminho !== ARQUIVO_PRINCIPAL);
}

/** Reparte o exemplo: capa, um `.tex` por capítulo e a bibliografia. */
export function organizarExemploEmPastas<T extends BlocoComArquivo & { dados: Record<string, unknown> }>(blocks: T[]): T[] {
  let arquivo = 'pretextuais/capa.tex';
  let capitulo = 0;
  return blocks.map((bloco) => {
    if (bloco.tipo === 'referencia') return { ...bloco, arquivo: ARQUIVO_BIB };
    if (bloco.tipo.startsWith('pretextuais')) {
      arquivo = 'pretextuais/capa.tex';
      return { ...bloco, arquivo };
    }
    if (bloco.tipo === 'capitulo') {
      capitulo += 1;
      const titulo = String(bloco.dados.titulo ?? 'capitulo');
      arquivo = `capitulos/${String(capitulo).padStart(2, '0')}-${nomeDeArquivo(titulo)}.tex`;
    }
    return { ...bloco, arquivo };
  });
}

export function nosDoProjeto(blocos: readonly BlocoComArquivo[], extras?: Record<string, unknown>): NoDoProjeto[] {
  const arquivos = new Set<string>([ARQUIVO_PRINCIPAL]);
  for (const bloco of blocos) arquivos.add(arquivoDoBloco(bloco));
  for (const extra of arquivosDeclarados(extras)) arquivos.add(extra);
  if (blocos.some((bloco) => bloco.tipo === 'referencia')) arquivos.add(ARQUIVO_BIB);
  const pastas = new Set<string>(pastasDeclaradas(extras));
  for (const caminho of arquivos) {
    const partes = caminho.split('/');
    partes.pop();
    let acumulado = '';
    for (const parte of partes) {
      acumulado = acumulado ? `${acumulado}/${parte}` : parte;
      pastas.add(acumulado);
    }
  }
  const raiz = new Map<string, NoDoProjeto>();
  const garantirPasta = (caminho: string): NoDoProjeto => {
    const existente = raiz.get(caminho);
    if (existente) return existente;
    const nome = caminho.split('/').pop() ?? caminho;
    const no: NoDoProjeto = { tipo: 'pasta', nome, caminho, filhos: [] };
    raiz.set(caminho, no);
    const pai = caminho.includes('/') ? caminho.slice(0, caminho.lastIndexOf('/')) : '';
    if (pai) garantirPasta(pai).filhos.push(no);
    return no;
  };
  for (const caminho of pastas) garantirPasta(caminho);
  const topo: NoDoProjeto[] = [];
  for (const caminho of pastas) {
    if (!caminho.includes('/')) topo.push(raiz.get(caminho)!);
  }
  for (const caminho of arquivos) {
    const nome = caminho.split('/').pop() ?? caminho;
    const no: NoDoProjeto = { tipo: 'arquivo', nome, caminho, filhos: [] };
    if (caminho.includes('/')) garantirPasta(caminho.slice(0, caminho.lastIndexOf('/'))).filhos.push(no);
    else topo.push(no);
  }
  const ordenar = (nos: NoDoProjeto[]): NoDoProjeto[] => nos
    .map((no) => ({ ...no, filhos: ordenar(no.filhos) }))
    .sort((a, b) => {
      if (a.caminho === ARQUIVO_PRINCIPAL) return -1;
      if (b.caminho === ARQUIVO_PRINCIPAL) return 1;
      if (a.tipo !== b.tipo) return a.tipo === 'pasta' ? -1 : 1;
      return a.nome.localeCompare(b.nome, 'pt');
    });
  return ordenar(topo);
}

function marcar(id: string, texto: string): string {
  return `% meutemplate:bloco id=${id}\n${texto}\n% meutemplate:fim id=${id}`;
}

function semExtensao(caminho: string): string {
  return caminho.replace(/\.tex$/u, '');
}

/**
 * Recorta o `.tex` completo no arquivo aberto.
 * `main.tex` guarda o preâmbulo e troca cada capítulo por `\input{...}`.
 * Um capítulo leva só os blocos daquele arquivo, com o que houver entre eles.
 */
export function texDoArquivo(
  caminho: string,
  texCompleto: string,
  blocos: readonly BlocoComArquivo[],
  bib: string,
): string {
  if (caminho === ARQUIVO_BIB || caminho.endsWith('.bib')) return bib.endsWith('\n') || bib === '' ? bib : `${bib}\n`;
  const partida = partirFonte(texCompleto);
  const dono = new Map(blocos.map((bloco) => [bloco.id, arquivoDoBloco(bloco)]));
  const vários = [...dono.values()].some((arquivo) => arquivo !== ARQUIVO_PRINCIPAL && arquivo.endsWith('.tex'));
  if (caminho === ARQUIVO_PRINCIPAL && !vários) return texCompleto;
  const linhas: string[] = [];
  const emitido = new Set<string>();
  const trechos = partida.trechos;
  const vizinho = (desde: number, sentido: 1 | -1): TrechoFonte | undefined => {
    for (let i = desde; i >= 0 && i < trechos.length; i += sentido) {
      if (trechos[i].tipo === 'bloco') return trechos[i];
    }
    return undefined;
  };
  for (let i = 0; i < trechos.length; i += 1) {
    const trecho = trechos[i];
    if (trecho.tipo === 'solto') {
      const anterior = vizinho(i - 1, -1);
      const proximo = vizinho(i + 1, 1);
      const arquivoAnterior = anterior?.id ? dono.get(anterior.id) : undefined;
      const arquivoProximo = proximo?.id ? dono.get(proximo.id) : undefined;
      const interno = arquivoAnterior && arquivoAnterior === arquivoProximo
        && arquivoAnterior !== ARQUIVO_PRINCIPAL && arquivoAnterior.endsWith('.tex');
      if (interno && arquivoAnterior === caminho) linhas.push(trecho.texto);
      if (!interno && caminho === ARQUIVO_PRINCIPAL) linhas.push(trecho.texto);
      continue;
    }
    const arquivo = trecho.id ? dono.get(trecho.id) ?? ARQUIVO_PRINCIPAL : ARQUIVO_PRINCIPAL;
    if (caminho === ARQUIVO_PRINCIPAL) {
      if (arquivo !== ARQUIVO_PRINCIPAL && arquivo.endsWith('.tex')) {
        if (!emitido.has(arquivo)) {
          linhas.push(`\\input{${semExtensao(arquivo)}}`);
          emitido.add(arquivo);
        }
        continue;
      }
      if (trecho.id) linhas.push(marcar(trecho.id, trecho.texto));
      continue;
    }
    if (arquivo === caminho && trecho.id) linhas.push(marcar(trecho.id, trecho.texto));
  }
  if (caminho === ARQUIVO_PRINCIPAL) {
    for (const bloco of blocos) {
      const arquivo = arquivoDoBloco(bloco);
      if (arquivo !== ARQUIVO_PRINCIPAL && arquivo.endsWith('.tex') && !emitido.has(arquivo)) {
        linhas.push(`\\input{${semExtensao(arquivo)}}`);
        emitido.add(arquivo);
      }
    }
    return `${partida.preambulo}\n${linhas.join('\n').trim()}\n${partida.posfacio.startsWith('\\end') ? partida.posfacio : '\\end{document}\n'}`;
  }
  const miolo = linhas.join('\n').trim();
  return miolo ? `${miolo}\n` : `% ${caminho}\n`;
}
