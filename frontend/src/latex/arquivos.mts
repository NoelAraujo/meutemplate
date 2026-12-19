/**
 * Pastas do projeto LaTeX mostrado ao lado da folha.
 * O caminho mora no bloco (`arquivo`). Pasta vazia mora em `extrasCabecalho.latexPastas`.
 * Sem caminho, o bloco fica em `main.tex`.
 */
import { TIPO_BLOCO } from '../constants.ts';
import { partirFonte, type TrechoFonte } from '../ui/modo-latex.mts';
import { classeDeArquivo, nomeBase, type ClasseDeArquivo } from './arquivos-projeto.mts';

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
  classe?: ClasseDeArquivo;
  /** O editor gera este arquivo: não dá para renomear nem excluir. */
  fixo?: boolean;
  principal?: boolean;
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

/** Pastas primeiro, em ordem alfabética, com as pastas que os caminhos implicam. */
export function montarArvore(
  arquivos: Iterable<string>, pastasVazias: Iterable<string>, principal: string, fixos: ReadonlySet<string> = new Set(),
): NoDoProjeto[] {
  const topo: NoDoProjeto[] = [];
  const pastas = new Map<string, NoDoProjeto>();
  const filhosDe = (caminho: string): NoDoProjeto[] => {
    const corte = caminho.lastIndexOf('/');
    return corte < 0 ? topo : garantirPasta(caminho.slice(0, corte)).filhos;
  };
  const garantirPasta = (caminho: string): NoDoProjeto => {
    const existente = pastas.get(caminho);
    if (existente) return existente;
    const no: NoDoProjeto = { tipo: 'pasta', nome: nomeBase(caminho), caminho, filhos: [], ...(fixos.has(caminho) ? { fixo: true } : {}) };
    pastas.set(caminho, no);
    filhosDe(caminho).push(no);
    return no;
  };
  for (const caminho of pastasVazias) garantirPasta(caminho);
  for (const caminho of new Set(arquivos)) {
    filhosDe(caminho).push({
      tipo: 'arquivo', nome: nomeBase(caminho), caminho, filhos: [], classe: classeDeArquivo(caminho),
      ...(fixos.has(caminho) ? { fixo: true } : {}), ...(caminho === principal ? { principal: true } : {}),
    });
  }
  return ordenarArvore(topo);
}

export type OrdemArquivos = 'nome' | 'tipo';
const nomes = new Intl.Collator('pt', { numeric: true });
const extensaoDe = (nome: string) => nome.lastIndexOf('.') > 0 ? nome.slice(nome.lastIndexOf('.') + 1).toLowerCase() : '';

/** Mantém pastas antes dos arquivos em ambas as direções, sem alterar a árvore original. */
export function ordenarArvore(nos: NoDoProjeto[], ordem: OrdemArquivos = 'nome', inversa = false): NoDoProjeto[] {
  return nos.toSorted((a, b) => {
    if (a.tipo !== b.tipo) return a.tipo === 'pasta' ? -1 : 1;
    const tipo = ordem === 'tipo' && a.tipo === 'arquivo' ? nomes.compare(extensaoDe(a.nome), extensaoDe(b.nome)) : 0;
    return (inversa ? -1 : 1) * (tipo || nomes.compare(a.nome, b.nome));
  }).map((no) => no.filhos.length ? { ...no, filhos: ordenarArvore(no.filhos, ordem, inversa) } : no);
}

const IMAGEM_GUARDADA = /^imagens\/[A-Za-z0-9][A-Za-z0-9._-]*$/u;
const IMAGEM_EMBUTIDA = /^data:image\/([a-z]+)[^,]*,/u;

/** Cada imagem usada e o nome que a pessoa reconhece: a legenda ou a etiqueta da figura. */
function imagensDosDados(valor: unknown, achar: (imagem: string, nome: string) => void): void {
  if (!valor || typeof valor !== 'object') return;
  const campos = valor as Record<string, unknown>;
  const nome = [campos.etiqueta, campos.legenda, campos.legendaFigura, campos.titulo].find((v) => typeof v === 'string' && v.trim());
  for (const filho of Object.values(campos)) {
    if (typeof filho === 'string') { if (IMAGEM_GUARDADA.test(filho) || IMAGEM_EMBUTIDA.test(filho)) achar(filho, String(nome ?? '')); }
    else imagensDosDados(filho, achar);
  }
}

/**
 * Caminho legível → imagem. Por dentro a imagem é `imagens/<resumo>.png` ou um `data:`; o código
 * e a árvore mostram `imagens/arranjo.png`. `conhecidos` mantém o nome já dado quando a legenda muda.
 */
export function imagensDoProjeto(blocos: readonly BlocoComArquivo[], conhecidos: Map<string, string> = new Map()): Map<string, string> {
  const saida = new Map<string, string>();
  const usados = new Set(conhecidos.values());
  for (const bloco of blocos) {
    if (bloco.tipo === TIPO_BLOCO.ARQUIVO || bloco.tipo === TIPO_BLOCO.PASTA) continue;
    imagensDosDados(bloco.dados, (imagem, nome) => {
      let caminho = conhecidos.get(imagem);
      if (!caminho) {
        const limpo = nome.replace(/^[a-z]+:|\\[A-Za-z]+|\$[^$]*\$/gu, ' ').trim();
        const base = `imagens/${limpo ? nomeDeArquivo(limpo) : `figura-${conhecidos.size + 1}`}`;
        const tipo = IMAGEM_EMBUTIDA.exec(imagem)?.[1];
        const extensao = tipo ? `.${tipo === 'jpeg' ? 'jpg' : tipo}` : imagem.slice(imagem.lastIndexOf('.'));
        caminho = base + extensao;
        for (let n = 2; usados.has(caminho); n += 1) caminho = `${base}-${n}${extensao}`;
        usados.add(caminho);
        conhecidos.set(imagem, caminho);
      }
      saida.set(caminho, imagem);
    });
  }
  return saida;
}

/** Os arquivos de um projeto escrito no editor: os `.tex` gerados, a bibliografia e as imagens usadas. */
export function nosDoProjeto(
  blocos: readonly BlocoComArquivo[], extras?: Record<string, unknown>, imagens: ReadonlyMap<string, string> = imagensDoProjeto(blocos),
): NoDoProjeto[] {
  const arquivos = new Set<string>([ARQUIVO_PRINCIPAL, ...arquivosDeclarados(extras)]);
  for (const bloco of blocos) {
    if (bloco.tipo === TIPO_BLOCO.ARQUIVO || bloco.tipo === TIPO_BLOCO.PASTA) continue;
    arquivos.add(bloco.tipo === 'referencia' ? ARQUIVO_BIB : arquivoDoBloco(bloco));
  }
  return montarArvore([...arquivos, ...imagens.keys()], pastasDeclaradas(extras), ARQUIVO_PRINCIPAL,
    new Set([ARQUIVO_PRINCIPAL, ARQUIVO_BIB, 'imagens', ...imagens.keys()]));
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
