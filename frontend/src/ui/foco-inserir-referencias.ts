import { encontrarReferenciaExistente, entradaWeb, linkPublico, revisarLink } from './referencia-web.mts';
import { esc } from '../esc.ts';
import { doc } from '../state.ts';
import { analisarBibTeX, dadosDaEntradaBibTeX, entradaABNTBibTeX, type EntradaBibTeX } from '../bibtex.mts';
import { TIPOS_REFERENCIA, camposDaReferencia, bibtexDoFormulario } from './referencia-controles.mts';

interface Vista { titulo: string; voltar?: string; html: string; }
const opcao = (nome: string, label: string, descricao = '') => `<button type="button" class="fly-opt" data-fly="view:${nome}"><span><strong>${esc(label)}</strong>${descricao ? `<small>${esc(descricao)}</small>` : ''}</span></button>`;
const fim = (label: string) => `<div class="fly-result" role="status" aria-live="polite" hidden></div><div class="fly-actions"><button class="primary" type="submit">${label}</button></div></form>`;
export function vistaReferencia(nome: string): Vista | null {
  if (nome === 'referencia') return { titulo: 'Referência', html: opcao('ref-url', 'Por link', 'Importa os dados de uma página') + opcao('ref-doi', 'Por DOI', 'Busca os dados pelo identificador') + opcao('ref-bibtex', 'Colar BibTeX', 'Uma ou mais entradas @article, @book…') + '<p class="fly-section">Preencher manualmente</p>' + TIPOS_REFERENCIA.map(t => opcao(`ref-tipo:${t.id}`, t.label)).join('') };
  if (nome === 'ref-url') return { titulo: 'Referência por link', voltar: 'referencia', html: '<form class="fly-form" data-form="ref-url"><label>Endereço da página<input name="url" type="url" required placeholder="https://"></label>' + fim('Buscar dados') };
  if (nome === 'ref-doi') return { titulo: 'Referência por DOI', voltar: 'referencia', html: '<form class="fly-form" data-form="ref-doi"><label>DOI<input name="doi" required placeholder="10.1590/S0100-67622010000100001"></label><p class="fly-hint">Aceita o DOI puro ou o link doi.org. Os dados são consultados na Crossref.</p>' + fim('Buscar') };
  if (nome === 'ref-bibtex') return { titulo: 'Colar BibTeX', voltar: 'referencia', html: '<form class="fly-form" data-form="ref-bibtex"><label>Entrada BibTeX<textarea name="bibtex" rows="7" required spellcheck="false" placeholder="@book{chave, author={Sobrenome, Nome}, title={Título}, year={2026}}"></textarea></label>' + fim('Adicionar') };
  if (!nome.startsWith('ref-tipo:')) return null;
  const tipo = TIPOS_REFERENCIA.find(t => t.id === nome.slice(9));
  if (!tipo) return null;
  return { titulo: tipo.label, voltar: 'referencia', html: `<form class="fly-form" data-form="ref-tipo" data-ref-type="${tipo.id}"><label>Autor(es)${tipo.id === 'norma' ? '' : '*'}<input name="author"${tipo.id === 'norma' ? '' : ' required'} placeholder="SOBRENOME, Nome; SOBRENOME, Nome"></label>${camposDaReferencia(tipo).map(c => `<label>${esc(c.label)}${c.obrigatorio ? '*' : ''}<input name="${c.key}"${c.obrigatorio ? ' required' : ''}>${c.dica ? `<small>${esc(c.dica)}</small>` : ''}</label>`).join('')}<p class="fly-hint">* campo obrigatório. A chave de citação é criada automaticamente.</p>` + fim('Adicionar referência') };
}

export function chaveUnica(base: string, usadas: Set<string>): string {
  const limpa = base.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w:.-]/g, '') || 'referencia';
  let chave = limpa;
  for (let n = 2; usadas.has(chave); n++) chave = `${limpa}-${n}`;
  usadas.add(chave);
  return chave;
}
export function serializar(entrada: EntradaBibTeX): string {
  return `@${entrada.tipo}{${entrada.chave},\n${Object.entries(entrada.campos).map(([k, v]) => `  ${k} = {${v}}`).join(',\n')}\n}`;
}
/** Split only at an entry boundary; nested braces, quotes and escapes stay intact. */
export function entradasBibtex(src: string, aoLer?: (entrada: EntradaBibTeX, bruto: string) => void): EntradaBibTeX[] {
  const entradas: EntradaBibTeX[] = [];
  let pos = 0;
  while (pos < src.length) {
    while (/\s/.test(src[pos] || '')) pos++;
    if (pos >= src.length) break;
    if (src[pos] === '%') { pos = src.indexOf('\n', pos); if (pos < 0) break; continue; }
    const cab = src.slice(pos).match(/^@([a-z]+)\s*([({])/i);
    if (!cab) throw new Error('BibTeX inválido: confira o início de cada entrada (@book, @article…).');
    const abertura = cab[2], fechamento = abertura === '{' ? '}' : ')';
    let profundidade = 1, aspas = false, chaves = 0, i = pos + cab[0].length;
    for (; i < src.length; i++) {
      const c = src[i];
      if (c === '\\') { i++; continue; }
      if (c === '"' && chaves === 0) { aspas = !aspas; continue; }
      if (aspas) continue;
      if (abertura === '(') { if (c === '{') chaves++; else if (c === '}') chaves--; }
      if (chaves === 0 && c === abertura) profundidade++;
      if (chaves === 0 && c === fechamento && --profundidade === 0) break;
    }
    if (profundidade !== 0 || i >= src.length) throw new Error('Uma entrada BibTeX está incompleta. Nenhuma referência foi adicionada.');
    const bruto = src.slice(pos, i + 1);
    const entrada = analisarBibTeX(bruto);
    if (!entrada) throw new Error('Uma entrada BibTeX está incompleta ou inválida. Nenhuma referência foi adicionada.');
    aoLer?.(entrada, bruto);
    entradas.push(entrada); pos = i + 1;
  }
  if (!entradas.length) throw new Error('Não encontrei nenhuma entrada BibTeX.');
  return entradas;
}
const resultados = new WeakMap<HTMLFormElement, {doi: string; entrada: EntradaBibTeX}>();
function resultado(form: HTMLFormElement, html: string) { const el = form.querySelector<HTMLElement>('.fly-result'); if (el) { el.hidden = false; el.innerHTML = html; } }
export async function enviarReferencia(form: HTMLFormElement, inserir: (dados: Record<string, unknown>) => void, citar?: (chave: string) => void): Promise<boolean> {
  if (!form.reportValidity()) return false;
  const valores = Object.fromEntries([...new FormData(form)].map(([k,v]) => [k, String(v).trim()]));
  const usadas = new Set(doc.blocks.filter(b => b.tipo === 'referencia').map(b => String(b.dados.chave || analisarBibTeX(String(b.dados.bibtex || ''))?.chave || '')));
  const adicionar = (entrada: EntradaBibTeX, modo = 'bibtex') => {
    const existente = encontrarReferenciaExistente(doc.blocks, {
      chave: entrada.chave,
      url: entrada.campos.url,
      doi: entrada.campos.doi,
      titulo: entrada.campos.title,
      ano: entrada.campos.year ?? entrada.campos.date,
    });
    if (existente) return existente;
    entrada = {...entrada, chave: chaveUnica(entrada.chave, usadas)};
    usadas.add(entrada.chave);
    inserir({bibtex: serializar(entrada), ...dadosDaEntradaBibTeX(entrada), modoReferencia: modo});
    return entrada.chave;
  };
  const botao = form.querySelector<HTMLButtonElement>('button[type="submit"]');
  try {
    if (form.dataset.form === 'ref-url') {
      const url = linkPublico(valores.url);
      resultado(form, '<p class="fly-hint">Consultando a página…</p>');
      await revisarLink(form, url);
      return false;
    }
    if (form.dataset.form === 'ref-url-revisar') {
      linkPublico(valores.url);
      const chave = adicionar(entradaWeb(form), 'site');
      citar?.(chave);
      return true;
    }
    if (form.dataset.form === 'ref-bibtex') { const entradas = entradasBibtex(valores.bibtex || ''); entradas.forEach(e => adicionar(e)); return true; }
    if (form.dataset.form === 'ref-tipo') {
      const tipo = TIPOS_REFERENCIA.find(t => t.id === form.dataset.refType);
      if (!tipo) return false;
      valores.chave = chaveUnica(`${valores.author?.split(/[,;\s]/)[0] || 'referencia'}${valores.year || valores.date?.slice(0,4) || ''}`, new Set());
      const bibtex = bibtexDoFormulario({entrada: {tipo: tipo.bib, chave: valores.chave, campos: {}}, tipo, valores});
      const entrada = analisarBibTeX(bibtex);
      if (!entrada) throw new Error('Confira os campos da referência.');
      adicionar(entrada, tipo.id); return true;
    }
    if (form.dataset.form !== 'ref-doi') return false;
    const doi = (valores.doi || '').replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, '').replace(/^doi:\s*/i, '').trim();
    if (!/^10\.\d{4,9}\/\S+$/i.test(doi)) throw new Error('Informe um DOI válido, como 10.1590/S0100-67622010000100001.');
    const encontrado = resultados.get(form);
    if (encontrado?.doi === doi) { adicionar(encontrado.entrada); return true; }
    if (botao) botao.disabled = true;
    resultado(form, '<p class="fly-hint">Buscando dados na Crossref…</p>');
    const resposta = await fetch(`https://api.crossref.org/works/${encodeURIComponent(doi)}`, {signal: AbortSignal.timeout(20000)});
    if (!resposta.ok) throw new Error(resposta.status === 404 ? 'DOI não encontrado na Crossref. Confira o identificador ou preencha a referência manualmente.' : 'A Crossref não respondeu. Tente novamente.');
    const {message: m} = await resposta.json();
    const texto = (v: unknown) => String(v || '').replace(/[{}]/g, c => `\\${c}`);
    const autores = (m.author || []).map((a: {family?:string;given?:string;name?:string}) => texto(a.family ? `${a.family}, ${a.given || ''}` : a.name)).filter(Boolean).join(' and ');
    const ano = m.issued?.['date-parts']?.[0]?.[0] || m.published?.['date-parts']?.[0]?.[0] || '';
    const tipo = m.type === 'book' || m.type === 'monograph' ? 'book' : m.type === 'book-chapter' ? 'incollection' : m.type === 'proceedings-article' ? 'inproceedings' : 'article';
    const campos: Record<string,string> = {author: autores, title: texto(m.title?.[0]), year: texto(ano), doi, url: texto(m.URL), publisher: texto(m.publisher), volume: texto(m.volume), number: texto(m.issue), pages: texto(m.page)};
    if (m['container-title']?.[0]) campos[tipo === 'article' ? 'journal' : 'booktitle'] = texto(m['container-title'][0]);
    const entrada: EntradaBibTeX = {tipo, chave: `${m.author?.[0]?.family || 'referencia'}${ano}`, campos: Object.fromEntries(Object.entries(campos).filter(([,v]) => v))};
    if (!campos.title) throw new Error('A Crossref não retornou o título. Preencha a referência manualmente.');
    if (valores.doi !== String(new FormData(form).get('doi') || '').trim() || !form.isConnected) return false;
    resultados.set(form, {doi, entrada});
    resultado(form, `<p class="fly-ref">${esc(entradaABNTBibTeX(entrada))}</p><p class="fly-hint">Confira os dados antes de adicionar. Campos ausentes podem ser preenchidos no inspetor.</p>`);
    if (botao) botao.textContent = 'Adicionar referência';
    return false;
  } catch (erro) { resultados.delete(form); resultado(form, `<p class="fly-error">${esc(erro instanceof Error ? erro.message : 'Não foi possível adicionar a referência.')}</p>`); if (form.dataset.form === 'ref-doi' && botao) botao.textContent = 'Buscar'; return false; }
  finally { if (botao) botao.disabled = false; }
}
