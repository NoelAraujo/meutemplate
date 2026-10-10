// Formulários baseados nos tipos de material do manual de referências do ITA
// e nos elementos essenciais da ABNT NBR 6023:2025. BibTeX é a fonte dos dados.
import { analisarBibTeX, bibTeXLegado, nomesDoBibTeX, type EntradaBibTeX } from '../bibtex.mts';
import { esc } from '../esc.ts';

/** Campo do formulário de referência; `key` é o nome no BibTeX. */
export interface CampoReferencia {
  key: string;
  label: string;
  obrigatorio: boolean;
  dica: string;
}

/** Tipo de material (livro, artigo, TCC...) com os campos que o formulário pede. */
export interface TipoReferencia {
  id: string;
  label: string;
  bib: string;
  campos: CampoReferencia[];
}

/** Os dados do bloco `referencia`, como o inspetor os entrega. */
export interface DadosBlocoReferencia {
  bibtex?: string;
  chave?: string;
  titulo?: string;
  autor?: string;
  ano?: string;
  detalhes?: string;
  modoReferencia?: string;
  autoriaInstitucional?: boolean;
}

export interface BlocoReferencia {
  id: string;
  dados: DadosBlocoReferencia;
}

const campo = (key: string, label: string, obrigatorio = false, dica = ''): CampoReferencia => ({ key, label, obrigatorio, dica });
const titulo = campo('title', 'Título', true);
const ano = campo('year', 'Ano de publicação', true, 'Transcreva a data da fonte; estimativas podem ser indicadas entre colchetes, como [2024?].');
const local = campo('address', 'Local de publicação', true);
const editora = campo('publisher', 'Editora', true);
const edicao = campo('edition', 'Edição (se houver)');
const paginas = campo('pages', 'Páginas ou identificador do artigo', false, 'Ex.: 15–28 ou e12345. Preencha quando constar na fonte.');
const online = [campo('doi', 'DOI (se houver)'), campo('url', 'Endereço eletrônico (URL)'), campo('urldate', 'Data de acesso', false, 'Ex.: 2026-10-03 ou 3 out. 2026. Necessária quando há URL.')];
const academico = (label: string): CampoReferencia[] => [titulo, campo('year', 'Ano do depósito', true),
  campo('type', 'Tipo de trabalho e grau/curso', true, `Ex.: ${label} (Mestrado em Engenharia).`),
  campo('school', 'Instituição / departamento', true), campo('address', 'Cidade', true),
  campo('defenseyear', 'Ano da defesa ou apresentação', true), campo('pagetotal', 'Total de páginas ou folhas', false, 'Ex.: 79 f. ou 120 p.')];

export const TIPOS_REFERENCIA: TipoReferencia[] = [
  { id: 'livro', label: 'Livro', bib: 'book', campos: [titulo, edicao, local, editora, ano] },
  { id: 'artigo', label: 'Artigo', bib: 'article', campos: [titulo, campo('journal', 'Título do periódico', true), local,
    campo('volume', 'Volume (se houver)'), campo('number', 'Número (se houver)'), paginas,
    campo('month', 'Mês / período (se houver)'), ano] },
  { id: 'site', label: 'Site / internet', bib: 'misc', campos: [titulo, campo('howpublished', 'Nome do site / serviço'),
    edicao, campo('address', 'Local de publicação (se identificado)'), campo('publisher', 'Instituição responsável (se houver)'),
    campo('date', 'Data de publicação', true, 'Ex.: 2026-09-15, 15 set. 2026 ou [2026?].'), campo('medium', 'Descrição do meio', false, 'Ex.: Site, base de dados ou software.')] },
  { id: 'tcc', label: 'TCC / TG', bib: 'monography', campos: academico('Trabalho de Conclusão de Curso') },
  { id: 'dissertacao', label: 'Dissertação', bib: 'mastersthesis', campos: academico('Dissertação') },
  { id: 'tese', label: 'Tese', bib: 'phdthesis', campos: academico('Tese') },
  { id: 'capitulo', label: 'Capítulo de livro', bib: 'incollection', campos: [titulo,
    campo('editor', 'Autores / organizadores do livro', true, 'Separe nomes por ponto e vírgula; use SOBRENOME, Nome.'),
    campo('booktitle', 'Título do livro', true), edicao, local, editora, ano, { ...paginas, obrigatorio: true }] },
  { id: 'evento', label: 'Trabalho em evento', bib: 'inproceedings', campos: [titulo,
    campo('eventtitle', 'Nome do evento', true), campo('eventnumber', 'Número do evento (se houver)'),
    campo('eventyear', 'Ano do evento', true), campo('venue', 'Cidade do evento', true),
    campo('booktitle', 'Título dos anais / proceedings', true), local, editora, ano, paginas] },
  { id: 'relatorio', label: 'Relatório técnico', bib: 'techreport', campos: [titulo, edicao, local,
    campo('institution', 'Instituição / editora', true), ano, campo('number', 'Número / série do relatório', true)] },
  { id: 'norma', label: 'Norma técnica', bib: 'manual', campos: [titulo,
    campo('number', 'Identificação da norma', true, 'Ex.: ABNT NBR 6023:2025.'), local, editora, ano] },
];

export function entradaDaReferencia(b: BlocoReferencia): EntradaBibTeX {
  return analisarBibTeX(b.dados.bibtex) || analisarBibTeX(bibTeXLegado({ ...b.dados, chave: b.dados.chave || b.id }))
    || { tipo: 'book', chave: b.dados.chave || b.id, campos: {} };
}

export function modoDaReferencia(b: BlocoReferencia): string {
  const modo = b.dados.modoReferencia;
  if (typeof modo === 'string' && (modo === 'bibtex' || TIPOS_REFERENCIA.some(t => t.id === modo))) {
    return modo;
  }
  // Importações continuam no modo original até o autor escolher um formulário.
  return String(b.dados.bibtex || '').trim() || b.dados.titulo ? 'bibtex' : 'livro';
}

export function camposDaReferencia(tipo: TipoReferencia): CampoReferencia[] {
  return [...tipo.campos, ...online.map(f => ({ ...f, obrigatorio: tipo.id === 'site' && ['url', 'urldate'].includes(f.key) })),
    campo('note', 'Informações complementares')];
}

const nomesParaFormulario = (valor = ''): string => nomesDoBibTeX(valor)
  .map(nome => nome.replace(/^\{(.*)\}$/u, '$1')).join('; ');

export function htmlControlesReferencia(b: BlocoReferencia): string {
  const modo = modoDaReferencia(b);
  const entrada = entradaDaReferencia(b);
  const tipo = TIPOS_REFERENCIA.find(t => t.id === modo);
  let html = '<div class="referencia-tipos" role="group" aria-label="Tipo de referência">'
    + [...TIPOS_REFERENCIA, { id: 'bibtex', label: 'Colar BibTeX' }].map(t =>
      `<button type="button" data-referencia-tipo="${t.id}" aria-pressed="${modo === t.id}">${t.label}</button>`).join('') + '</div>';
  if (!tipo) return html;
  const autores = entrada.campos.author || entrada.campos.editor || '';
  const institucional = b.dados.autoriaInstitucional ?? /^\{.*\}$/u.test(autores);
  const fields = [campo('chave', 'Chave para citar', true, 'Use uma chave única, sem espaços. Ex.: silva2026.'),
    campo('author', tipo.id === 'norma' ? 'Autoridade responsável' : 'Autores / entidade responsável', tipo.id === 'norma',
      'Pessoas: SOBRENOME, Nome; SOBRENOME, Nome. Entidade: nome completo. Sem autoria identificada, deixe vazio e a entrada será pelo título.'), ...camposDaReferencia(tipo)];
  html += '<p class="ajuda">Campos com * são necessários. Informe edição, volume, número e páginas quando constarem na fonte.</p>'
    + '<div class="campo"><label for="referencia-autoria">Autoria</label>'
    + `<select id="referencia-autoria" data-referencia-autoria><option value="pessoas"${!institucional ? ' selected' : ''}>Pessoa(s)</option>`
    + `<option value="entidade"${institucional ? ' selected' : ''}>Instituição / entidade</option></select></div>`;
  for (const f of fields) {
    let valor = f.key === 'chave' ? entrada.chave : entrada.campos[f.key] || '';
    if (f.key === 'author') valor = nomesParaFormulario(autores);
    if (f.key === 'editor') valor = nomesParaFormulario(valor);
    if (f.key === 'address') valor ||= entrada.campos.location || '';
    if (f.key === 'journal') valor ||= entrada.campos.journaltitle || '';
    valor = valor.replace(/\\([{}])/gu, '$1');
    const id = `referencia-${f.key}`;
    html += `<div class="campo"><label for="${id}">${esc(f.label)}${f.obrigatorio ? ' *' : ''}</label>`
      + `<input id="${id}" type="text" data-referencia-campo="${f.key}" value="${esc(valor)}"${f.obrigatorio ? ' aria-required="true"' : ''}>`
      + (f.dica ? `<p class="ajuda">${esc(f.dica)}</p>` : '') + '</div>';
  }
  return html + '<p class="ajuda referencia-pendencias" data-referencia-pendencias aria-live="polite"></p>';
}

/** Preserva campos importados que o formulário não conhece. */
export function bibtexDoFormulario({ entrada, tipo, valores, institucional = false }: {
  entrada: EntradaBibTeX;
  tipo: TipoReferencia;
  valores: Record<string, string | undefined>;
  institucional?: boolean;
}): string | null {
  const campos: Record<string, string> = { ...entrada.campos };
  const literal = (valor: unknown): string => String(valor || '').trim().replace(/[{}]/gu, c => `\\${c}`);
  for (const [nome, valor] of Object.entries(valores)) {
    if (nome === 'chave') continue;
    if (nome === 'author' || nome === 'editor') {
      campos[nome] = String(valor || '').split(/\s*;\s*|\n/gu).map(n => n.trim()).filter(Boolean)
        .map(n => nome === 'author' && institucional ? `{${literal(n)}}` : literal(n)).join(' and ');
    } else campos[nome] = literal(valor);
  }
  // Esses pares são aliases; não deixe uma versão antiga prevalecer.
  if ('date' in valores) delete campos.year;
  if ('year' in valores) delete campos.date;
  if ('address' in valores) delete campos.location;
  if ('journal' in valores) delete campos.journaltitle;
  const chave = String(valores.chave || entrada.chave).trim();
  if (!chave || /[\s,{}()"#\\]/u.test(chave)) return null;
  return `@${tipo.bib}{${chave},\n` + Object.entries(campos).filter(([, v]) => v)
    .map(([k, v]) => `  ${k} = {${v}}`).join(',\n') + '\n}';
}

export function pendenciasReferencia({ tipo, valores, chaves = [] }: {
  tipo: TipoReferencia;
  valores: Record<string, string | undefined>;
  chaves?: string[];
}): string {
  const faltantes = [campo('chave', 'Chave', true), campo('author', 'Autoridade responsável', tipo.id === 'norma'), ...camposDaReferencia(tipo)]
    .filter(f => f.obrigatorio && !String(valores[f.key] || '').trim()).map(f => f.label);
  if (valores.url && !valores.urldate && !faltantes.includes('Data de acesso')) faltantes.push('Data de acesso');
  if (valores.url && !/^https?:\/\/\S+$/iu.test(valores.url)) faltantes.push('URL válida (http:// ou https://)');
  if (/[\s,{}()"#\\]/u.test(valores.chave || '')) faltantes.push('Chave sem espaços ou caracteres especiais');
  if (chaves.includes(String(valores.chave || '').trim())) faltantes.push('Chave única (já usada em outra referência)');
  return faltantes.length ? `Falta revisar: ${faltantes.join('; ')}.` : 'Campos necessários preenchidos.';
}
