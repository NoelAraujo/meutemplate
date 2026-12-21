import { esc } from '../esc.ts';
import { analisarBibTeX, entradaABNTBibTeX, type EntradaBibTeX } from '../bibtex.mts';

const campos = {
  title: 'Título', author: 'Autores (separe com ponto e vírgula)',
  howpublished: 'Nome do site ou jornal', date: 'Data de publicação',
  doi: 'DOI', url: 'Endereço da página', urldate: 'Data de acesso',
};

export function linkPublico(valor: string): string {
  const url = new URL(valor);
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
    throw new Error('Informe um endereço HTTP ou HTTPS.');
  }
  return url.href;
}

const desescaparLatex = (s: string): string => s.replace(/\\([{}%&#_$])/gu, '$1').trim();

export function normalizarUrlReferencia(bruta: string): string {
  const limpa = desescaparLatex(bruta);
  if (!limpa) return '';
  try {
    const u = new URL(limpa);
    u.hash = '';
    for (const k of [...u.searchParams.keys()]) {
      if (/^(?:utm_|fbclid$|gclid$)/iu.test(k)) u.searchParams.delete(k);
    }
    u.searchParams.sort();
    const caminho = u.pathname.length > 1 ? u.pathname.replace(/\/+$/u, '') : u.pathname;
    return `${u.protocol.toLowerCase()}//${u.host.toLowerCase()}${caminho}${u.search}`;
  } catch {
    return limpa.replace(/\/+$/u, '').toLowerCase();
  }
}

export function normalizarDoiReferencia(bruto: string): string {
  return desescaparLatex(bruto)
    .replace(/^https?:\/\/(?:dx\.)?doi\.org\//iu, '')
    .replace(/^doi:\s*/iu, '')
    .trim()
    .toLowerCase();
}

function normalizarTituloReferencia(bruto: string): string {
  return desescaparLatex(bruto)
    .replace(/[{}]/gu, '')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .toLowerCase();
}

export interface CandidatoReferencia {
  chave?: string;
  url?: string;
  doi?: string;
  titulo?: string;
  ano?: string;
}

/**
 * Procura nos blocos uma referência já cadastrada que corresponda ao mesmo link,
 * DOI, chave ou (título + ano). Devolve a chave existente para reaproveitamento.
 */
export function encontrarReferenciaExistente(
  blocos: ReadonlyArray<{ tipo: string; dados: Record<string, unknown> }>,
  candidato: CandidatoReferencia,
): string | null {
  const chaveAlvo = (candidato.chave ?? '').trim().toLowerCase();
  const urlAlvo = normalizarUrlReferencia(candidato.url ?? '');
  const doiAlvo = normalizarDoiReferencia(candidato.doi ?? '');
  const tituloAlvo = normalizarTituloReferencia(candidato.titulo ?? '');
  const anoAlvo = (candidato.ano ?? '').trim().slice(0, 4);

  for (const b of blocos) {
    if (b.tipo !== 'referencia') continue;
    const bib = typeof b.dados.bibtex === 'string' ? analisarBibTeX(b.dados.bibtex) : null;
    const chave = String(b.dados.chave ?? bib?.chave ?? '').trim();
    if (!chave) continue;

    if (chaveAlvo && chave.toLowerCase() === chaveAlvo) return chave;

    if (urlAlvo) {
      const urlExistente = normalizarUrlReferencia(String(b.dados.url ?? bib?.campos.url ?? ''));
      if (urlExistente && urlExistente === urlAlvo) return chave;
    }

    if (doiAlvo) {
      const doiExistente = normalizarDoiReferencia(String(b.dados.doi ?? bib?.campos.doi ?? ''));
      if (doiExistente && doiExistente === doiAlvo) return chave;
    }

    if (tituloAlvo.length >= 8 && anoAlvo) {
      const tituloExistente = normalizarTituloReferencia(String(b.dados.titulo ?? bib?.campos.title ?? ''));
      const anoExistente = String(b.dados.ano ?? bib?.campos.year ?? bib?.campos.date ?? '').trim().slice(0, 4);
      if (tituloExistente && tituloExistente === tituloAlvo && anoExistente === anoAlvo) return chave;
    }
  }
  return null;
}

export function entradaWeb(form: HTMLFormElement): EntradaBibTeX {
  const dados = new FormData(form);
  return entradaDosMetadados(Object.fromEntries(dados.entries()));
}

export function entradaDosMetadados(dados: Record<string, unknown>): EntradaBibTeX {
  const valores: Record<string, string> = {};
  for (const nome of Object.keys(campos)) {
    const valor = typeof dados[nome] === 'string' ? dados[nome].trim() : '';
    if (valor) valores[nome] = valor.replace(/[{}%&#_$]/gu, c => '\\' + c);
  }
  if (valores.author) valores.author = valores.author.split(';').map(a => a.trim()).filter(Boolean).join(' and ');
  if (/^\d{4}-\d{2}-\d{2}T/u.test(valores.date ?? '')) valores.date = valores.date.slice(0, 10);
  const ano = valores.date?.match(/^\d{4}/u)?.[0];
  if (ano) valores.year = ano;
  return { tipo: 'misc', chave: (valores.author?.split(/[,; ]/u)[0] || valores.title?.split(/\s/u)[0] || 'site') + (ano ?? ''), campos: valores };
}

function dadosDeAcesso(url: string) {
  const hoje = new Date();
  const urldate = [hoje.getFullYear(), hoje.getMonth() + 1, hoje.getDate()].map(n => String(n).padStart(2, '0')).join('-');
  return { url, urldate };
}

export async function consultarPagina(url: string): Promise<Record<string, string>> {
  const resposta = await fetch('/api/referencias/metadados?' + new URLSearchParams({ url }), {
    signal: AbortSignal.timeout(12000),
  });
  if (resposta.status === 404 || resposta.status === 501 || resposta.redirected) {
    throw new Error('A busca de referências está indisponível nesta instância do MeuTemplate.');
  }
  if (!resposta.ok) throw new Error('Não foi possível consultar a página.');
  return { ...await resposta.json(), ...dadosDeAcesso(url) };
}

export async function revisarLink(form: HTMLFormElement, url: string): Promise<void> {
  let dados: Record<string, string> = dadosDeAcesso(url);
  let aviso = 'Confira os dados encontrados e complete os campos que estiverem faltando.';
  try {
    dados = await consultarPagina(url);
    if (!dados.title) aviso = 'A página não informou o título. Complete os dados abaixo.';
  } catch {
    aviso = 'Não foi possível consultar a página. Você pode preencher a referência abaixo.';
  }
  if (!form.isConnected) return;
  form.dataset.form = 'ref-url-revisar';
  form.innerHTML = `<p class="fly-hint">${esc(aviso)}</p>
    ${Object.entries(campos).map(([nome, label]) => `<label>${esc(label)}<input name="${nome}"
      value="${esc(typeof dados[nome] === 'string' ? dados[nome] : '')}" ${['title', 'url'].includes(nome) ? 'required' : ''}
      ${nome === 'url' ? 'type="url"' : ''}></label>`).join('')}
    <div class="fly-result" role="status"><p class="fly-ref"></p></div>
    <div class="fly-actions"><button type="submit" value="guardar">Guardar referência</button>
    <button class="primary" type="submit" value="citar">Inserir citação</button></div>`;
  const previa = form.querySelector('.fly-ref')!;
  const atualizar = () => { previa.textContent = entradaABNTBibTeX(entradaWeb(form)).replace(/\*\*/gu, ''); };
  form.addEventListener('input', atualizar);
  atualizar();
  form.querySelector('input')?.focus();
}
