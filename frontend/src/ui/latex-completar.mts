/**
 * Sugestões do painel LaTeX: comandos, chaves de citação, etiquetas e ambientes.
 * O painel decide quando mostrar; aqui só entra texto e a lista de itens.
 */

export interface ItemCompletar {
  chave: string;
  detalhe: string;
}

export interface ContextoCompletar {
  tipo: 'comando' | 'citacao' | 'etiqueta' | 'ambiente';
  /** Onde começa o trecho que a sugestão substitui. */
  inicio: number;
  filtro: string;
}

export interface CatalogoCompletar {
  citacoes: readonly ItemCompletar[];
  etiquetas: readonly ItemCompletar[];
}

export interface OpcaoCompletar {
  rotulo: string;
  detalhe: string;
  inserir: string;
  /** Cursor contado do início de `inserir`. */
  cursor: number;
}

interface Comando {
  nome: string;
  detalhe: string;
  /** `\nome{}` com o cursor entre as chaves. */
  chaves: boolean;
}

const COMANDOS: readonly Comando[] = [
  { nome: 'cite', detalhe: 'citação', chaves: true },
  { nome: 'citeonline', detalhe: 'citação na frase', chaves: true },
  { nome: 'citep', detalhe: 'citação entre parênteses', chaves: true },
  { nome: 'citet', detalhe: 'citação textual', chaves: true },
  { nome: 'ref', detalhe: 'referência cruzada', chaves: true },
  { nome: 'eqref', detalhe: 'equação', chaves: true },
  { nome: 'pageref', detalhe: 'página', chaves: true },
  { nome: 'autoref', detalhe: 'referência com nome', chaves: true },
  { nome: 'label', detalhe: 'etiqueta', chaves: true },
  { nome: 'begin', detalhe: 'ambiente', chaves: false },
  { nome: 'end', detalhe: 'fechar ambiente', chaves: true },
  { nome: 'item', detalhe: 'item de lista', chaves: false },
  { nome: 'section', detalhe: 'seção', chaves: true },
  { nome: 'subsection', detalhe: 'subseção', chaves: true },
  { nome: 'subsubsection', detalhe: 'subseção', chaves: true },
  { nome: 'chapter', detalhe: 'capítulo', chaves: true },
  { nome: 'paragraph', detalhe: 'parágrafo', chaves: true },
  { nome: 'caption', detalhe: 'legenda', chaves: true },
  { nome: 'textbf', detalhe: 'negrito', chaves: true },
  { nome: 'textit', detalhe: 'itálico', chaves: true },
  { nome: 'emph', detalhe: 'ênfase', chaves: true },
  { nome: 'texttt', detalhe: 'monoespaçado', chaves: true },
  { nome: 'footnote', detalhe: 'nota de rodapé', chaves: true },
  { nome: 'includegraphics', detalhe: 'figura', chaves: true },
  { nome: 'url', detalhe: 'endereço', chaves: true },
  { nome: 'href', detalhe: 'link', chaves: true },
  { nome: 'input', detalhe: 'incluir arquivo', chaves: true },
  { nome: 'bibliography', detalhe: 'bibliografia', chaves: true },
  { nome: 'noindent', detalhe: 'sem recuo', chaves: false },
  { nome: 'centering', detalhe: 'centralizar', chaves: false },
  { nome: 'linewidth', detalhe: 'largura da linha', chaves: false },
  { nome: 'clearpage', detalhe: 'quebra de página', chaves: false },
  { nome: 'newpage', detalhe: 'página nova', chaves: false },
];

export const comandosFolha = [...COMANDOS.filter(c =>
  ['cite', 'citeonline', 'ref', 'eqref', 'textbf', 'textit', 'emph', 'texttt', 'footnote', 'section', 'subsection'].includes(c.nome)),
  { nome: 'underline', detalhe: 'sublinhado', chaves: true },
].map(opcaoComando);

const AMBIENTES = [
  'figure', 'table', 'tabular', 'itemize', 'enumerate', 'description',
  'equation', 'align', 'center', 'quote', 'quotation', 'verbatim',
  'abstract', 'flushleft', 'flushright',
];

const LIMITE = 8;

function detalheDe(dados: Record<string, unknown>): string {
  return [dados.autor, dados.ano, dados.titulo]
    .map((valor) => String(valor ?? '').trim())
    .filter(Boolean)
    .join(' · ')
    .slice(0, 96);
}

export function itensDosBlocos(blocos: readonly { tipo?: string; dados?: Record<string, unknown> }[]): CatalogoCompletar {
  const citacoes: ItemCompletar[] = [];
  const etiquetas: ItemCompletar[] = [];
  const citacaoVista = new Set<string>();
  const etiquetaVista = new Set<string>();
  for (const bloco of blocos) {
    const dados = bloco.dados ?? {};
    if (bloco.tipo === 'referencia') {
      const chave = String(dados.chave ?? '').trim();
      if (chave && !citacaoVista.has(chave)) {
        citacaoVista.add(chave);
        citacoes.push({ chave, detalhe: detalheDe(dados) });
      }
    }
    const etiqueta = String(dados.etiqueta ?? '').trim();
    if (etiqueta && !etiquetaVista.has(etiqueta)) {
      etiquetaVista.add(etiqueta);
      etiquetas.push({ chave: etiqueta, detalhe: String(bloco.tipo ?? '') });
    }
  }
  return { citacoes, etiquetas };
}

/** Chaves `\label` e entradas `@tipo{chave` que ainda só existem no arquivo aberto. */
export function itensNoTexto(texto: string): CatalogoCompletar {
  const citacoes: ItemCompletar[] = [];
  const etiquetas: ItemCompletar[] = [];
  const citacaoVista = new Set<string>();
  const etiquetaVista = new Set<string>();
  for (const marca of texto.matchAll(/@\w+\s*\{\s*([^,\s]+)/gu)) {
    const chave = marca[1];
    if (!chave || citacaoVista.has(chave)) continue;
    citacaoVista.add(chave);
    citacoes.push({ chave, detalhe: 'neste arquivo' });
  }
  for (const marca of texto.matchAll(/\\label\{([^}]+)\}/gu)) {
    const chave = marca[1].trim();
    if (!chave || etiquetaVista.has(chave)) continue;
    etiquetaVista.add(chave);
    etiquetas.push({ chave, detalhe: 'neste arquivo' });
  }
  return { citacoes, etiquetas };
}

export function unirCatalogo(base: CatalogoCompletar, extra: CatalogoCompletar): CatalogoCompletar {
  const citacoesVistas = new Set(base.citacoes.map((item) => item.chave));
  const etiquetasVistas = new Set(base.etiquetas.map((item) => item.chave));
  return {
    citacoes: [...base.citacoes, ...extra.citacoes.filter((item) => !citacoesVistas.has(item.chave))],
    etiquetas: [...base.etiquetas, ...extra.etiquetas.filter((item) => !etiquetasVistas.has(item.chave))],
  };
}

function filtroDentro(corpo: string, cursor: number): { inicio: number; filtro: string } {
  const virgula = corpo.lastIndexOf(',');
  const parte = virgula >= 0 ? corpo.slice(virgula + 1) : corpo;
  const espacos = parte.length - parte.trimStart().length;
  return { inicio: cursor - parte.length + espacos, filtro: parte.trim() };
}

/** O que está sendo digitado, ou null se o cursor não está num comando, chave ou ambiente. */
export function contextoNoCursor(texto: string, cursor: number): ContextoCompletar | null {
  const inicioLinha = texto.lastIndexOf('\n', Math.max(0, cursor) - 1) + 1;
  const trecho = texto.slice(inicioLinha, cursor);
  if (/(?<!\\)%/u.test(trecho)) return null;

  const citacao = /\\(?:citeonline|citeauthor|citeyearpar|citeyear|citep|citet|cite)\{([^}]*)$/u.exec(trecho);
  if (citacao) {
    const faixa = filtroDentro(citacao[1], cursor);
    return { tipo: 'citacao', ...faixa };
  }
  const etiqueta = /\\(?:eqref|pageref|autoref|ref|label)\{([^}]*)$/u.exec(trecho);
  if (etiqueta) {
    const faixa = filtroDentro(etiqueta[1], cursor);
    return { tipo: 'etiqueta', ...faixa };
  }
  const ambiente = /\\(?:begin|end)\{([^}]*)$/u.exec(trecho);
  if (ambiente) {
    const faixa = filtroDentro(ambiente[1], cursor);
    return { tipo: 'ambiente', ...faixa };
  }
  const comando = /\\([a-zA-Z]*)$/u.exec(trecho);
  if (!comando) return null;
  const indice = comando.index ?? 0;
  if (trecho[indice - 1] === '\\') return null;
  return { tipo: 'comando', inicio: inicioLinha + indice, filtro: comando[1] };
}

function primeiros(filtro: string, itens: readonly ItemCompletar[]): ItemCompletar[] {
  const buscado = filtro.toLowerCase();
  const prefixo: ItemCompletar[] = [];
  const resto: ItemCompletar[] = [];
  for (const item of itens) {
    const nome = item.chave.toLowerCase();
    if (!buscado || nome.startsWith(buscado)) prefixo.push(item);
    else if (nome.includes(buscado)) resto.push(item);
  }
  return [...prefixo, ...resto].slice(0, LIMITE);
}

function opcaoComando(comando: Comando): OpcaoCompletar {
  if (comando.nome === 'begin') {
    return { rotulo: '\\begin', detalhe: comando.detalhe, inserir: '\\begin{}\n\\end{}', cursor: 7 };
  }
  if (comando.nome === 'linewidth') {
    return { rotulo: '\\linewidth', detalhe: comando.detalhe, inserir: '\\linewidth', cursor: 10 };
  }
  if (!comando.chaves) {
    const inserir = `\\${comando.nome}`;
    return { rotulo: inserir, detalhe: comando.detalhe, inserir, cursor: inserir.length };
  }
  const inserir = `\\${comando.nome}{}`;
  return { rotulo: `\\${comando.nome}`, detalhe: comando.detalhe, inserir, cursor: comando.nome.length + 2 };
}

export function opcoesDoContexto(ctx: ContextoCompletar, catalogo: CatalogoCompletar): OpcaoCompletar[] {
  if (ctx.tipo === 'comando') {
    return primeiros(ctx.filtro, COMANDOS.map((comando) => ({ chave: comando.nome, detalhe: comando.detalhe })))
      .map((item) => opcaoComando(COMANDOS.find((comando) => comando.nome === item.chave)!));
  }
  if (ctx.tipo === 'ambiente') {
    return primeiros(ctx.filtro, AMBIENTES.map((nome) => ({ chave: nome, detalhe: 'ambiente' })))
      .map((item) => ({ rotulo: item.chave, detalhe: item.detalhe, inserir: item.chave, cursor: item.chave.length }));
  }
  const lista = ctx.tipo === 'citacao' ? catalogo.citacoes : catalogo.etiquetas;
  const vazio = ctx.tipo === 'citacao' ? 'nenhuma citação no documento' : 'nenhuma etiqueta no documento';
  const achados = primeiros(ctx.filtro, lista);
  if (!achados.length && !ctx.filtro) {
    return [{ rotulo: '—', detalhe: vazio, inserir: '', cursor: 0 }];
  }
  return achados.map((item) => ({
    rotulo: item.chave,
    detalhe: item.detalhe,
    inserir: item.chave,
    cursor: item.chave.length,
  }));
}
