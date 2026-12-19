// Helpers comuns de HTML dos perfis pré-textuais.
//
// Cada perfil tem diferenças reais de marcação: rótulo de autor ("aluno" ×
// "autor"), itálico em campos de texto corrido, atributos extras, classes do
// sumário. As opções abaixo são explícitas para que o HTML de cada perfil
// continue byte a byte idêntico ao que era antes da extração.

export const texto = (valor: unknown): string => String(valor ?? '').trim();

export const esc = (valor: unknown): string => String(valor ?? '').replace(/[&<>"]/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] ?? c
));

/** Renderiza código de lista, convertendo matemática apenas para símbolos. */
export function htmlCodigoLista(valor: unknown, campo: string, renderizarMatematica: (fonte: string, opcoes: { exibicao: boolean }) => string): string {
  if (campo !== 'simbolos') return esc(valor);
  const fonte = String(valor ?? '');
  const regex = /\$\$([\s\S]+?)\$\$|\$([^$\n]+?)\$/gu;
  let saida = '';
  let ultimo = 0;
  for (const match of fonte.matchAll(regex)) {
    saida += esc(fonte.slice(ultimo, match.index));
    saida += renderizarMatematica(match[1] || match[2], { exibicao: !!match[1] });
    ultimo = match.index + match[0].length;
  }
  return saida + esc(fonte.slice(ultimo));
}

export interface OpcoesEditavelComum {
  /** Campo de uma linha só (nome, ano, cidade): não aceita quebra. */
  unica?: boolean;
  tag?: string;
  /** Atributos extras (`atributosDaParte`, do campo que ocupa mais de uma folha). */
  atributos?: string;
  /** Classe extra depois de `pretextual-editavel`. */
  classeExtra?: string;
  /** Aceita `*x*` como itálico; com `camposComItalico`, só nos campos listados. */
  aceitaItalico?: boolean;
  camposComItalico?: ReadonlySet<string>;
  /** Emite `data-dica`/`title` para a dica (padrão true). */
  dicaNoTitulo?: boolean;
  /** Emite `data-placeholder` antes de `data-pretextual-pendente` (variante UNIP). */
  placeholderAntesDoPendente?: boolean;
}

export function editavel(id: unknown, campo: string, valor: unknown, placeholder = '', {
  unica = false,
  tag = 'span',
  atributos = '',
  classeExtra = '',
  aceitaItalico = false,
  camposComItalico,
  dicaNoTitulo = true,
  placeholderAntesDoPendente = false,
}: OpcoesEditavelComum = {}): string {
  const classe = `pretextual-editavel${classeExtra ? ` ${classeExtra}` : ''}${unica ? ' pretextual-uma-linha' : ''}`;
  const attrUnica = unica ? ' data-pretextual-uma-linha="true"' : '';
  const vazio = !String(valor ?? '').trim();
  const pendente = vazio ? ' data-pretextual-pendente="true"' : '';
  const seguro = esc(valor);
  // Nos textos corridos, `*x*` é itálico (o `\textit` da importação); o `editar.ts` devolve `<em>` como `*x*`.
  const permiteItalico = aceitaItalico && (!camposComItalico || camposComItalico.has(campo));
  const comItalico = permiteItalico
    ? seguro.replace(/(?<![*\w])\*(?!\*)([^*\n]+?)\*(?![*\w])/gu, '<em>$1</em>')
    : seguro;
  const textoSeguro = comItalico.replace(/\r?\n/gu, '<br>');
  const attrDica = dicaNoTitulo && placeholder ? ` data-dica="${esc(placeholder)}" title="${esc(placeholder)}"` : '';
  const attrPlaceholder = (vazio && placeholder) ? ` data-placeholder="${esc(placeholder)}"` : '';
  const atributosDeEstado = placeholderAntesDoPendente
    ? `${attrPlaceholder}${pendente}${attrDica}`
    : `${pendente}${attrDica}${attrPlaceholder}`;
  return `<${tag} class="${classe}" data-id="${esc(id)}" data-campo="${esc(campo)}" data-pretextual-direct="true"${atributos}${attrUnica}${atributosDeEstado} contenteditable="true" spellcheck="false">${textoSeguro}</${tag}>`;
}

export interface OpcoesAutoresEditaveis {
  /** Botões de remover e adicionar autor. */
  controles?: boolean;
  /** Singular usado nos rótulos: "autor" (padrão) ou "aluno". */
  rotuloAutor?: string;
  /** Emite o botão de adicionar ao final (padrão true; a Tese ITA não o tem). */
  botaoAdicionar?: boolean;
  /** Opções do campo editável de cada autor (padrão `{ unica: true }`). */
  campo?: OpcoesEditavelComum;
  /** Substitui o botão de remover; recebe o id e o índice do autor. */
  aoRemover?: (id: unknown, indice: number) => string;
}

export function autoresEditaveis(id: unknown, autores: string[], {
  controles = false,
  rotuloAutor = 'autor',
  botaoAdicionar = true,
  campo = { unica: true },
  aoRemover,
}: OpcoesAutoresEditaveis = {}): string {
  const html = autores.map((autor, indice) => {
    const remover = controles && autores.length > 1
      ? (aoRemover
        ? aoRemover(id, indice)
        : `<button type="button" data-pretextual-act="remover-autor" data-id="${esc(id)}" data-autor-indice="${indice}" aria-label="Remover ${rotuloAutor} ${indice + 1}">×</button>`)
      : '';
    return `<div class="pretextual-linha-autor">${editavel(id, `autores.${indice}`, autor, 'Nome completo do(a) autor(a)', campo)}${remover}</div>`;
  }).join('');
  return html + (controles && botaoAdicionar
    ? `<button type="button" class="pretextual-adicionar-autor" data-pretextual-act="adicionar-autor" data-id="${esc(id)}"${autores.length >= 5 ? ' disabled' : ''}>Adicionar ${rotuloAutor} (${autores.length}/5)</button>`
    : '');
}

export interface OpcoesItemSumario {
  /** `sumario` = classes `sumario-capitulo`/`sumario-secao` (TG ITA); `nivel` = `nivel-N`. */
  formato?: 'sumario' | 'nivel';
  /** Classe extra quando o item não tem número (ex.: " sumario-sem-numero"). */
  semNumero?: string;
  /** Classe extra quando o item tem número (ex.: " indicativo"). */
  comNumero?: string;
  /** Escapa o título (padrão true); ITA e Tese ITA já o recebem em HTML. */
  escaparTitulo?: boolean;
}

const NIVEIS: Record<string, number> = { capitulo: 1, secao: 2, subsecao: 3, subsubsecao: 4, subsubsubsecao: 5 };

export function itemSumario(bloco: { id?: string; tipo?: string }, numero: unknown, titulo: unknown, {
  formato = 'nivel',
  semNumero = '',
  comNumero = '',
  escaparTitulo = true,
}: OpcoesItemSumario = {}): string {
  const id = esc(bloco.id);
  const tituloHtml = escaparTitulo ? esc(titulo) : String(titulo);
  if (formato === 'sumario') {
    const classe = ['secao', 'subsecao', 'subsubsecao', 'subsubsubsecao'].includes(bloco.tipo ?? '')
      ? `sumario-${bloco.tipo}` : 'sumario-capitulo';
    return `<li class="${classe}${numero ? '' : semNumero}" data-ref-id="${id}">`
      + `<span class="sumario-numero">${esc(numero)}</span>`
      + `<span class="sumario-titulo">${tituloHtml}</span>`
      + '<i aria-hidden="true"></i>'
      + `<b data-ref-page="${id}"></b></li>`;
  }
  const nivel = NIVEIS[bloco.tipo ?? 'capitulo'] ?? 1;
  return `<li class="nivel-${nivel}${numero ? comNumero : semNumero}" data-ref-id="${id}">`
    + `<span class="num">${esc(numero)}</span>`
    + `<span class="texto">${tituloHtml}</span>`
    + '<i class="pontilhado" aria-hidden="true"></i>'
    + `<b data-ref-page="${id}"></b></li>`;
}
