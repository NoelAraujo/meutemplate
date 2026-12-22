// Subtelas de siglas e símbolos do bloco pré-textual do TG ITA (HTML puro, testável em Node).
// Referência visual: docs/design/mockup-inspetor.html, seção #sig, telas 1 a 3.
// A fiação (eventos, gravação, rolagem) fica em `inspetor-siglas.ts`.
import type { SiglaRevisada, ConflitoRevisado } from '../analise/siglas-revisao.mts';
import { esc } from '../esc.ts';

/**
 * Desenho de LaTeX. Este módulo é HTML puro (roda no Node, sem MathLive), então
 * começa com o LaTeX escapado; a fiação (`inspetor-siglas.ts`) injeta o
 * `htmlMatematica` do editor, o mesmo que desenha a folha.
 */
let desenharTex: (tex: string, exibicao: boolean) => string = (tex) => esc(tex);
export function definirDesenhoMatematico(fn: (tex: string, exibicao: boolean) => string): void { desenharTex = fn; }
/** Símbolo ou equação em LaTeX, já desenhado; `$…$` nas pontas é tolerado. */
const tex = (latex: string, exibicao = false): string => desenharTex(String(latex ?? '').trim().replace(/^\$+|\$+$/g, '').replace(/[,.;]\s*$/, ''), exibicao);
const listaTex = (itens: readonly string[]): string => itens.map((t) => tex(t)).join(', ');

export type FiltroSiglas = 'todas' | 'revisar' | 'manuais' | 'ignoradas';
export type FiltroSimbolos = 'todos' | 'confirmar' | 'sem-descricao';

export interface SimboloLinha {
  simbolo: string; descricao: string | null; fonte?: string | null; capitulos: number[]; ocorrencias: number; naLista: boolean;
}

const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const cabecalho = (voltar: string, titulo: string, sync = '') =>
  `<div class="sub-cab"><div class="sub-cab-t"><button type="button" class="sub-voltar" data-voltar-subtela>‹ ${esc(voltar)}</button>`
  + `<div class="sub-titulo">${esc(titulo)}</div>${sync ? `<div class="sub-sync">${esc(sync)}</div>` : ''}</div></div>`;

const chip = (attr: string, id: string, rotulo: string, n: number, ativo: boolean) =>
  `<button type="button" class="sub-chip" ${attr}="${id}" aria-pressed="${ativo}">${esc(rotulo)} · ${n}</button>`;

// ------------------------------------------------------------------ tela 1

/** Quais siglas aparecem para o filtro e a busca. */
export function filtrarSiglas(
  lista: readonly SiglaRevisada[], aRevisar: readonly SiglaRevisada[], filtro: FiltroSiglas, busca: string,
): SiglaRevisada[] {
  const pend = new Set(aRevisar.map((s) => s.sigla));
  const q = norm(busca.trim());
  return lista.filter((s) => {
    if (filtro === 'revisar' && !pend.has(s.sigla)) return false;
    if (filtro === 'manuais' && s.status !== 'manual') return false;
    if (filtro === 'ignoradas' && s.status !== 'ignorada') return false;
    if (filtro !== 'ignoradas' && filtro !== 'todas' && s.status === 'ignorada') return false;
    return !q || norm(`${s.sigla} ${s.significado ?? ''}`).includes(q);
  });
}

function legenda(s: SiglaRevisada): string {
  const a = (acao: string, txt: string) => `<a href="#" class="sub-acao" data-sig-acao="${acao}" data-sigla="${esc(s.sigla)}">${txt}</a>`;
  const origem = s.fonte === 'dicionario' ? 'do dicionário · ' : '';
  switch (s.status) {
    case 'nao-definida': return `${origem}não definida no texto · ${a('definir-primeira', 'definir na 1ª vez')}`;
    case 'definida-depois': {
      const cap = s.definicaoEm?.capitulo;
      return `definida só no <b>cap. ${esc(cap ?? '?')}</b> · ${a('trazer', 'trazer para a 1ª vez')}`;
    }
    case 'sem-significado': return `sem significado · fica fora da lista · ${a('ignorar', 'não é sigla?')}`;
    case 'ignorada': return `ignorada · ${a('restaurar', 'restaurar')}`;
    case 'manual': return 'manual · fica na lista';
    default: return `${origem}definida no texto`;
  }
}

function selo(s: SiglaRevisada): string {
  if (s.status === 'definida' || s.status === 'manual') return '<span class="sub-selo sub-ok" title="ok">✓</span>';
  if (s.status === 'ignorada') return '<span class="sub-selo sub-neu" title="ignorada">–</span>';
  if (s.status === 'sem-significado') return '<span class="sub-selo sub-ruim" title="sem significado">!</span>';
  return '<span class="sub-selo sub-aviso" title="revisar">!</span>';
}

export function htmlLinhaSigla(s: SiglaRevisada): string {
  const vazio = s.status === 'sem-significado';
  return `<div class="sub-linha${s.status === 'ignorada' ? ' sub-ign' : ''}" data-sigla-linha="${esc(s.sigla)}" data-status="${s.status}">`
    + `<button type="button" class="sub-sigla" data-sig-ir="${esc(s.sigla)}" title="Ir à 1ª ocorrência">${esc(s.sigla)}</button>`
    + `<span class="sub-mean"><input type="text" data-sig-significado="${esc(s.sigla)}" value="${esc(s.significado ?? '')}"`
    + `${vazio ? ' class="sub-vazio" placeholder="Qual o significado?"' : ''} aria-label="Significado de ${esc(s.sigla)}">`
    + `<small>${legenda(s)}</small></span>`
    + `<span class="sub-est">${selo(s)}<span class="sub-oc">${s.ocorrencias}×</span></span></div>`;
}

export function htmlLinhasSiglas(
  lista: readonly SiglaRevisada[], aRevisar: readonly SiglaRevisada[], filtro: FiltroSiglas, busca: string,
): string {
  const itens = filtrarSiglas(lista, aRevisar, filtro, busca);
  if (!itens.length) return '<p class="sub-vazio-msg">Nenhuma sigla aqui.</p>';
  return itens.map(htmlLinhaSigla).join('');
}

export function htmlSubtelaSiglas(o: {
  lista: readonly SiglaRevisada[]; aRevisar: readonly SiglaRevisada[]; filtro: FiltroSiglas; busca: string; manualAberto?: boolean;
}): string {
  const { lista, aRevisar, filtro, busca } = o;
  const noImpresso = lista.filter((s) => s.naLista).length;
  const nMan = lista.filter((s) => s.status === 'manual').length;
  const nIgn = lista.filter((s) => s.status === 'ignorada').length;
  return `<div class="sub-tela" data-subtela="siglas">${cabecalho('Páginas pré-textuais', 'Lista de siglas', `Atualiza sozinha · ${noImpresso} entram na lista impressa`)}`
    + `<div class="sub-busca"><input type="search" data-sig-busca placeholder="Buscar sigla ou significado" value="${esc(busca)}" aria-label="Buscar sigla ou significado"></div>`
    + `<div class="sub-chips">${chip('data-sig-filtro', 'todas', 'Todas', lista.length, filtro === 'todas')}`
    + `${chip('data-sig-filtro', 'revisar', 'A revisar', aRevisar.length, filtro === 'revisar')}`
    + `${chip('data-sig-filtro', 'manuais', 'Manuais', nMan, filtro === 'manuais')}`
    + `${chip('data-sig-filtro', 'ignoradas', 'Ignoradas', nIgn, filtro === 'ignoradas')}</div>`
    + `<div class="sub-lista" data-sig-lista>${htmlLinhasSiglas(lista, aRevisar, filtro, busca)}</div>`
    + (o.manualAberto
      ? '<div class="sub-manual" data-sig-manual><input type="text" data-sig-manual-sigla placeholder="SIGLA" aria-label="Sigla">'
        + '<input type="text" data-sig-manual-significado placeholder="Significado" aria-label="Significado">'
        + '<button type="button" class="sub-btn sub-pri" data-sig-manual-add>Adicionar</button>'
        + '<button type="button" class="sub-btn sub-link" data-sig-manual-cancelar>Cancelar</button></div>' : '')
    + `<div class="sub-rodape"><div class="sub-linha-btn">`
    + `<button type="button" class="sub-btn sub-pri" data-sig-revisar${aRevisar.length ? '' : ' disabled'}>Revisar as ${aRevisar.length}, uma a uma</button>`
    + `<button type="button" class="sub-btn" data-sig-manual-abrir>+ Sigla manual</button></div>`
    + `<span class="sub-nota">As manuais (ex.: uma sigla que só aparece numa tabela-imagem) entram na lista mesmo sem estar no texto.</span></div></div>`;
}

// ------------------------------------------------------------------ tela 2

/** Trecho com a sigla marcada; `depois` troca a sigla por "Por extenso (SIGLA)" com o acréscimo destacado. */
export function htmlTrechoSigla(trecho: string, sigla: string, significado?: string): string {
  const re = new RegExp(`(?<![\\p{L}\\p{N}])${sigla.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'u');
  const m = re.exec(trecho);
  if (!m) return esc(trecho);
  const a = esc(trecho.slice(0, m.index)); const z = esc(trecho.slice(m.index + sigla.length));
  if (significado === undefined) return `${a}<mark>${esc(sigla)}</mark>${z}`;
  return `${a}<ins>${esc(significado)} (</ins>${esc(sigla)}<ins>)</ins>${z}`;
}

export function htmlRevisarSigla(o: {
  item: SiglaRevisada; k: number; total: number; feitas: number;
}): string {
  const { item: s, k, total } = o;
  const pontos = Array.from({ length: total }, (_, i) => `<i class="${i < k - 1 ? 'd' : i === k - 1 ? 'c' : ''}"></i>`).join('');
  const rotuloStatus: Record<string, string> = {
    'nao-definida': 'não definida no texto', 'definida-depois': 'definida só depois', 'sem-significado': 'sem significado',
    definida: 'definida', ignorada: 'ignorada', manual: 'manual',
  };
  const classe = s.status === 'sem-significado' ? 'sub-ruim' : s.status === 'definida' ? 'sub-ok' : 'sub-aviso';
  const p = s.primeira;
  const onde = p ? `1ª ocorrência · cap. ${esc(p.capitulo)} · de ${s.ocorrencias}` : `sem ocorrência no texto · ${s.ocorrencias}×`;
  const sig = s.significado ?? '';
  const trechoAntes = p ? htmlTrechoSigla(p.trecho, s.sigla) : '';
  const achado = s.status === 'definida-depois' && s.definicaoEm
    ? `<span class="sub-dica">achado no cap. ${esc(s.definicaoEm.capitulo)}: “${esc(s.definicaoEm.trecho)}”</span>` : '';
  const previa = p && sig
    ? `<div class="sub-ctx"><span class="sub-onde">Como vai ficar</span><span data-sig-previa>${htmlTrechoSigla(p.trecho, s.sigla, sig)}</span></div>` : '';
  const repetida = s.status === 'definida-depois' && s.definicaoEm
    ? `<label class="sub-check"><input type="checkbox" data-rev-tirar checked> Tirar a definição repetida do cap. ${esc(s.definicaoEm.capitulo)}</label>` : '';
  return `<div class="sub-tela" data-subtela="revisar-siglas" data-sigla-atual="${esc(s.sigla)}">${cabecalho('Lista de siglas', 'Revisar siglas')}`
    + `<div class="sub-passo"><div class="sub-passo-cab"><span class="sub-peq sub-suave">${k} de ${total}</span><span class="sub-pontos">${pontos}</span></div>`
    + `<div class="sub-linha-btn"><span class="sub-grande">${esc(s.sigla)}</span><span class="sub-selo-txt ${classe}">${esc(rotuloStatus[s.status] ?? s.status)}</span></div>`
    + (p ? `<div class="sub-ctx"><span class="sub-onde">${onde}</span>${trechoAntes}</div>` : `<div class="sub-ctx"><span class="sub-onde">${onde}</span></div>`)
    + `<div><label class="sub-rotulo" for="sub-rev-sig">Significado</label><input type="text" id="sub-rev-sig" data-rev-significado value="${esc(sig)}" placeholder="Qual o significado?">${achado}</div>`
    + previa + repetida
    + `<div class="sub-linha-btn"><button type="button" class="sub-btn sub-pri" data-rev-acao="definir">Definir aqui</button>`
    + `<button type="button" class="sub-btn" data-rev-acao="pular">Pular</button>`
    + `<button type="button" class="sub-btn sub-link sub-dir" data-rev-acao="ignorar">Não é sigla</button></div></div>`
    + `<div class="sub-teclas"><span><kbd>↵</kbd> definir</span><span><kbd>→</kbd> pular</span><span><kbd>I</kbd> ignorar</span><span><kbd>esc</kbd> sair</span></div></div>`;
}

// ------------------------------------------------------------------ tela 3

export function filtrarSimbolos(
  linhas: readonly SimboloLinha[], filtro: FiltroSimbolos,
): SimboloLinha[] {
  if (filtro === 'sem-descricao') return linhas.filter((l) => !(l.descricao ?? '').trim());
  return [...linhas];
}

export function htmlLinhasSimbolos(linhas: readonly SimboloLinha[], filtro: FiltroSimbolos): string {
  const itens = filtrarSimbolos(linhas, filtro);
  if (!itens.length) return '<p class="sub-vazio-msg">Nenhum símbolo aqui.</p>';
  return itens.map((l) => `<div class="sub-linha sub-linha-sim" data-simbolo-linha="${esc(l.simbolo)}">`
    + `<span class="sub-math">${tex(l.simbolo)}</span>`
    + `<span class="sub-mean"><input type="text" data-sim-desc="${esc(l.simbolo)}" value="${esc(l.descricao ?? '')}"${(l.descricao ?? '').trim() ? '' : ' class="sub-vazio" placeholder="Qual a descrição?"'} aria-label="Descrição de ${esc(l.simbolo)}"></span>`
    + `<span class="sub-est"><span class="sub-oc">${l.capitulos.length ? `cap. ${esc(l.capitulos.join(', '))}` : ''}</span></span></div>`).join('');
}

export interface EstadoRenomear { aberto: boolean; novo: string; capitulo: number; edicoes: number }

export function htmlCartaoConflito(c: ConflitoRevisado, k: number, total: number, ren: EstadoRenomear | null, faltam: string[]): string {
  const quadros = c.usos.map((u) => {
    const ir = u.blocoIds[0] ? `<a href="#" class="sub-acao" data-sim-ir="${esc(u.blocoIds[0])}">ir</a>` : '';
    const eq = u.exemploLatex ? `<div class="sub-eq">${tex(u.exemploLatex, true)}</div>` : '';
    return `<div class="sub-quadro"><div class="sub-onde sub-onde-flex"><span>Cap. ${esc(u.capitulo)}${u.equacoes ? ` · ${u.equacoes} eq.` : ''}</span>${ir}</div>${eq}`
      + (u.descricao ? `“${esc(u.descricao)}”` : `<span class="sub-suave">sem descrição no cap. ${esc(u.capitulo)}</span>`) + '</div>';
  }).join('');
  const alto = c.usos.reduce((m, u) => Math.max(m, u.capitulo), 0);
  const variantes = c.variantes.length
    ? `<span class="sub-dica">${listaTex(c.variantes)} ${c.variantes.length > 1 ? 'são variantes' : 'é variante'} de ${tex(c.simbolo)} e entra${c.variantes.length > 1 ? 'm' : ''} na mesma decisão.${faltam.length ? ` Faltam ${listaTex(faltam)}.` : ''}</span>`
    : faltam.length ? `<span class="sub-dica">Faltam ${listaTex(faltam)}.</span>` : '';
  const renomear = ren?.aberto
    ? `<div class="sub-ren" data-sim-ren><span>Trocar <span class="sub-math">${tex(c.simbolo)}</span> por `
      + `<input type="text" class="sub-curto" data-sim-novo value="${esc(ren.novo)}" aria-label="Novo símbolo"> no <b>cap. ${esc(alto)}</b></span>`
      + `<span class="sub-dica" data-sim-contagem>${ren.edicoes} edição(ões) no texto</span>`
      + `<div class="sub-linha-btn"><button type="button" class="sub-btn sub-pri" data-sim-aplicar="${esc(c.simbolo)}"${ren.edicoes ? '' : ' disabled'}>Renomear ${ren.edicoes}</button>`
      + '<button type="button" class="sub-btn sub-link" data-sim-cancelar>Cancelar</button></div></div>' : '';
  return `<div class="sub-passo" data-conflito="${esc(c.simbolo)}"><div class="sub-linha-btn"><span class="sub-math sub-math-g">${tex(c.simbolo)}</span>`
    + `<span class="sub-peq">aparece em capítulos distantes</span><span class="sub-peq sub-suave sub-dir">${k} de ${total}</span></div>`
    + `<div class="sub-comparar">${quadros}</div>`
    + `<div class="sub-peq sub-forte">É a mesma grandeza nos dois capítulos?</div>`
    + `<div class="sub-linha-btn"><button type="button" class="sub-btn" data-sim-mesma="${esc(c.simbolo)}">Sim, é a mesma</button>`
    + `<button type="button" class="sub-btn sub-pri" data-sim-renomear="${esc(c.simbolo)}">Não, renomear…</button></div>`
    + renomear + variantes + '</div>';
}

export function htmlSubtelaSimbolos(o: {
  linhas: readonly SimboloLinha[]; conflitos: readonly ConflitoRevisado[]; filtro: FiltroSimbolos; renomear: EstadoRenomear | null;
}): string {
  const { linhas, conflitos, filtro } = o;
  const noImpresso = linhas.filter((l) => l.naLista).length;
  const nSem = linhas.filter((l) => !(l.descricao ?? '').trim()).length;
  let corpo: string;
  if (filtro === 'confirmar') {
    corpo = conflitos.length
      ? htmlCartaoConflito(conflitos[0], 1, conflitos.length, o.renomear, conflitos.slice(1).map((c) => c.simbolo))
      : '<p class="sub-vazio-msg">Nada a confirmar.</p>';
  } else {
    corpo = `<div class="sub-lista" data-sim-lista>${htmlLinhasSimbolos(linhas, filtro)}</div>`;
  }
  return `<div class="sub-tela" data-subtela="simbolos">${cabecalho('Páginas pré-textuais', 'Lista de símbolos', `Atualiza sozinha · ${noImpresso} entram na lista`)}`
    + `<div class="sub-chips">${chip('data-sim-filtro', 'todos', 'Todos', linhas.length, filtro === 'todos')}`
    + `${chip('data-sim-filtro', 'confirmar', 'Confirmar', conflitos.length, filtro === 'confirmar')}`
    + `${chip('data-sim-filtro', 'sem-descricao', 'Sem descrição', nSem, filtro === 'sem-descricao')}</div>${corpo}</div>`;
}
