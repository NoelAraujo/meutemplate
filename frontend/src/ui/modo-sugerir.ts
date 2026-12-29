import type { criarServicoRevisoes } from '../revisoes/servico.ts';
import { coresDosAutores } from '../revisoes/autores.mts';
import { trazerFolhaDe } from './folha-unica.mts';
/** Revisões ancoradas na fonte: a proposta só altera o documento quando aceita. */
export type ContextoFonte = { el: HTMLElement; blocoId: string; campo: string; inicio: number; fim: number; texto: string };
export type RevisaoTexto = { cor?: string; id: string; blocoId: string; campo: string; inicio: number; fim: number; tipo: string; novo?: string; mensagem?: string; autor?: string; respostas?: Array<{ autor?: string; mensagem?: string; texto?: string }>; status?: string; estado?: string; conflito?: boolean; motivoConflito?: string };
export type ServicoSugerirUI = {
  listar: () => RevisaoTexto[];
  criar: (dados: { blocoId: string; campo: string; inicio: number; fim: number; tipo: string; novo?: string; mensagem?: string; autor?: string }) => unknown;
  aceitar: (id: string) => unknown; recusar: (id: string) => unknown; resolver: (id: string) => unknown;
  responder: (id: string, mensagem: string, autor?: string) => unknown;
  observar?: (fn: () => void) => (() => void);
};
export type MapeamentoSugerir = {
  contexto: (range?: Range) => ContextoFonte | null;
  ranges: (blocoId: string, campo: string, inicio: number, fim: number) => Range[];
  caret: (blocoId: string, campo: string, pos: number) => void;
};
type Opcoes = { paginas: HTMLElement; ancoraBarra?: HTMLElement | null; servico: ReturnType<typeof criarServicoRevisoes>; renderizar: () => void; autor?: string; mapeamento: MapeamentoSugerir; podeEditar?: () => boolean };
type Rascunho = { contexto: ContextoFonte; tipo: 'replace' | 'comment'; novo: string; mensagem: string };
const nomes: Record<string, string> = { add: 'Adição', remove: 'Remoção', replace: 'Substituição', comment: 'Comentário' };
const simbolos: Record<string, string> = { add: '+', remove: '−', replace: '↔', comment: '?' };
const CHAVE_MODO = 'meutemplate-modo-revisao';
const escapar = (valor: unknown) => String(valor ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

export function criarModoSugerir({ paginas, ancoraBarra, servico: servicoReal, renderizar, autor = 'Você', mapeamento, podeEditar = () => true }: Opcoes) {
  const tiposFonte = { add: 'adicao', remove: 'remocao', replace: 'substituicao', comment: 'comentario' } as const;
  const tiposUI: Record<string, string> = { adicao: 'add', remocao: 'remove', substituicao: 'replace', comentario: 'comment' };
  const servico: ServicoSugerirUI = {
    listar: () => { const mapa = coresDosAutores(servicoReal.listar().map(r => r.autor)); return servicoReal.listar().map(r => ({ ...r, cor: mapa.get(r.autor.id || r.autor.nome), tipo: tiposUI[r.tipo] ?? r.tipo, autor: r.autor.nome, respostas: r.respostas.map(x => ({ autor: x.autor.nome, mensagem: x.mensagem })) })); },
    criar: dados => servicoReal.criar({ blocoId: dados.blocoId, campo: dados.campo, inicio: dados.inicio, fim: dados.fim, novo: dados.novo, mensagem: dados.mensagem, tipo: tiposFonte[dados.tipo as keyof typeof tiposFonte] }),
    aceitar: id => servicoReal.decidir(id, 'aceitar'), recusar: id => servicoReal.decidir(id, 'recusar'), resolver: id => servicoReal.decidir(id, 'resolver'),
    responder: (id, mensagem) => servicoReal.responder(id, mensagem), observar: cb => servicoReal.observar(cb),
  };
  const abort = new AbortController(), signal = abort.signal;
  let modo: 'edit' | 'suggest' = 'edit';
  let selecionada: string | null = null, rascunho: Rascunho | null = null;
  let digitacao: { contexto: ContextoFonte; texto: string } | null = null;
  let composicao: { contexto: ContextoFonte | null; textoAntes: string | null } | null = null;
  let selecao: Range | null = null, desenhando = false;
  const barra = document.createElement('div');
  barra.className = 'sugerir-barra';
  barra.innerHTML = `<button type="button" class="review-next" aria-label="Ir para a próxima revisão">Revisões <span class="count-badge">0</span></button><span class="sugerir-ajuda">Selecione texto para comentar</span>`;
  if (ancoraBarra) ancoraBarra.append(barra); else (paginas.closest('.area') ?? paginas.parentElement)?.prepend(barra);
  const popover = document.createElement('section');
  popover.className = 'rv-popover'; popover.setAttribute('role', 'dialog'); popover.hidden = true;
  const ferramentas = document.createElement('div');
  ferramentas.className = 'sugerir-selecao'; ferramentas.setAttribute('role', 'toolbar'); ferramentas.setAttribute('aria-label', 'Revisar texto selecionado'); ferramentas.hidden = true;
  ferramentas.innerHTML = '<button type="button">Comentar trecho</button>';
  const anuncio = document.createElement('div'); anuncio.className = 'sugerir-anuncio'; anuncio.setAttribute('role', 'status'); anuncio.setAttribute('aria-live', 'polite');
  document.body.append(popover, ferramentas, anuncio);
  // Seção do navegador flutuante de páginas (`ui/navegador-paginas.mts`): ele se
  // monta sozinho e não conhece revisões, então a seção é desta UI e se encaixa
  // nele (antes do zoom) quando ele existir.
  const chevron = (d: string) => `<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  const navRevisoes = document.createElement('div');
  navRevisoes.className = 'nav-revisoes'; navRevisoes.setAttribute('role', 'group'); navRevisoes.hidden = true;
  navRevisoes.innerHTML = `<hr class="nav-paginas-sep" aria-hidden="true"><div class="nav-revisoes-cont" aria-hidden="true"><svg viewBox="0 0 24 24" width="12" height="12"><path d="M4.5 5h15v10.5H11l-4.5 4v-4h-2z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg><span></span></div><button type="button" class="nav-paginas-btn" data-rv-nav="-1" title="Revisão anterior" aria-label="Revisão anterior">${chevron('M3 10.5 L8 6 L13 10.5')}</button><button type="button" class="nav-paginas-btn" data-rv-nav="1" title="Próxima revisão" aria-label="Próxima revisão">${chevron('M3 5.5 L8 10 L13 5.5')}</button>`;
  function montarNoNavegador(): boolean {
    if (navRevisoes.isConnected) return true;
    const nav = document.querySelector('.nav-paginas');
    if (!nav) return false;
    const zoom = document.getElementById('controles-zoom');
    nav.insertBefore(navRevisoes, zoom?.parentElement === nav ? zoom : null);
    return true;
  }
  if (!montarNoNavegador()) {
    const espera = new MutationObserver(() => { if (montarNoNavegador()) espera.disconnect(); });
    espera.observe(document.body, { childList: true });
    signal.addEventListener('abort', () => espera.disconnect());
  }
  function pintarNavegador() {
    const total = ordem.length, n = selecionada ? ordem.indexOf(selecionada) + 1 : 0;
    navRevisoes.hidden = total === 0;
    navRevisoes.querySelector('span')!.textContent = n ? `${n}/${total}` : String(total);
    navRevisoes.setAttribute('aria-label', n ? `Revisão ${n} de ${total}` : `${total} ${total === 1 ? 'revisão pendente' : 'revisões pendentes'}`);
    navRevisoes.title = n ? `Revisão ${n} de ${total}` : `${total} ${total === 1 ? 'revisão pendente' : 'revisões pendentes'}`;
  }
  let avisoTimer: ReturnType<typeof setTimeout> | undefined;
  const anunciar = (texto: string) => { clearTimeout(avisoTimer); anuncio.textContent = texto; avisoTimer = setTimeout(() => { anuncio.textContent = ''; }, 6500); };
  const pendentes = () => servico.listar().filter(r => (r as { alvo?: string }).alvo !== 'bloco').filter(r => !r.status || r.status === 'pending' || r.status === 'pendente').filter(r => !r.estado || r.estado === 'pending' || r.estado === 'pendente');
  const escutar = (alvo: EventTarget, evento: string, fn: EventListener, captura = false) => alvo.addEventListener(evento, fn, { signal, capture: captura });
  function executar(fn: () => unknown): boolean { try { return fn() !== false; } catch (erro) { anunciar(erro instanceof Error ? erro.message : 'Não foi possível concluir a revisão.'); return false; } }
  // Campos de rótulo, código, LaTeX cru, URL e células não aceitam sugestão.
  // Compara SEGMENTOS inteiros do caminho: um prefixo `tex` casaria com `texto`
  // e desligaria o modo Sugerir em todo parágrafo.
  const camposSemSugestao = new Set(['label', 'rotulo', 'linhas', 'celulas', 'codigo', 'tex', 'url']);
  function suportado(ctx: ContextoFonte | null): ctx is ContextoFonte {
    return !!ctx && paginas.contains(ctx.el) && ctx.el.isContentEditable && !ctx.el.closest('math-field,[data-tex],table,.equacao')
      && !ctx.campo.split('.').some(parte => camposSemSugestao.has(parte.toLowerCase()));
  }
  function contexto(range?: Range) { const ctx = mapeamento.contexto(range); return suportado(ctx) ? ctx : null; }
  function ocupado(ctx: ContextoFonte) {
    return pendentes().some(r => r.blocoId === ctx.blocoId && r.campo === ctx.campo && (ctx.inicio === ctx.fim ? r.inicio <= ctx.inicio && r.fim >= ctx.inicio : r.inicio === r.fim ? r.inicio > ctx.inicio && r.inicio < ctx.fim : r.inicio < ctx.fim && r.fim > ctx.inicio));
  }
  function criar(ctx: ContextoFonte, tipo: string, novo = '', mensagem = '') {
    if (!podeEditar()) { anunciar('Este documento está em modo de leitura.'); return; }
    if (ocupado(ctx)) { anunciar('Este trecho já tem uma revisão. Abra a marca para responder.'); return; }
    executar(() => servico.criar({ blocoId: ctx.blocoId, campo: ctx.campo, inicio: ctx.inicio, fim: ctx.fim, tipo, novo, mensagem, autor }));
    redesenhar();
  }
  function fechar() { const devolverFoco = popover.contains(document.activeElement); const ctx = rascunho?.contexto; const revisao = pendentes().find(r => r.id === selecionada); selecionada = null; rascunho = null; popover.hidden = true; decorar(); if (devolverFoco) { if (ctx) mapeamento.caret(ctx.blocoId, ctx.campo, ctx.inicio); else if (revisao) mapeamento.caret(revisao.blocoId, revisao.campo, revisao.inicio); } }
  /** `focus()` num textarea recém-criado deixa o cursor na posição 0: a primeira
   *  letra da substituição ficaria DEPOIS de tudo o que se digita em seguida. */
  function focarNoFim(campo: HTMLTextAreaElement | null) {
    if (!campo) return;
    campo.focus({ preventScroll: true });
    campo.setSelectionRange(campo.value.length, campo.value.length);
  }
  function posicionar(el: HTMLElement, rect: DOMRect) {
    const w = el.offsetWidth, h = Math.min(el.offsetHeight, 420);
    el.style.left = `${Math.max(8, Math.min(innerWidth - w - 8, rect.left + rect.width / 2 - w / 2))}px`;
    el.style.top = `${Math.max(8, Math.min(innerHeight - h - 8, rect.bottom + 10))}px`;
    el.style.maxHeight = `${Math.max(150, innerHeight - 24)}px`;
  }
  function painel() {
    pintarNavegador();
    const r = pendentes().find(item => item.id === selecionada);
    popover.hidden = !rascunho && !r;
    if (popover.hidden) return;
    if (rascunho) {
      const d = rascunho;
      popover.setAttribute('aria-label', d.tipo === 'comment' ? 'Novo comentário' : 'Nova substituição');
      popover.innerHTML = `<div class="rv-top"><span class="rv-badge ${d.tipo}">${simbolos[d.tipo]} ${nomes[d.tipo]}</span><button type="button" data-rv="close" aria-label="Cancelar revisão">×</button></div><form class="rv-compose">${d.tipo === 'replace' ? `<label>Novo texto<textarea name="novo" required rows="2">${escapar(d.novo)}</textarea></label>` : ''}<label>${d.tipo === 'comment' ? 'Comentário' : 'Justificativa (opcional)'}<textarea name="mensagem" ${d.tipo === 'comment' ? 'required' : ''} rows="2">${escapar(d.mensagem)}</textarea></label><div class="rv-form-actions"><button type="submit" class="primary">${d.tipo === 'comment' ? 'Comentar' : 'Sugerir'}</button></div></form>`;
    } else if (r) {
      popover.setAttribute('aria-label', `${nomes[r.tipo] ?? 'Revisão'} no trecho`);
      const mensagens = [{ autor: r.autor ?? autor, texto: r.mensagem }, ...(r.respostas ?? []).map(x => ({ autor: x.autor ?? autor, texto: x.mensagem ?? x.texto }))].filter(x => x.texto);
      popover.innerHTML = `<div class="rv-top"><span class="rv-badge ${r.tipo}">${simbolos[r.tipo] ?? '?'} ${nomes[r.tipo] ?? 'Revisão'}</span>${ordem.includes(r.id) ? `<span class="rv-ordem">${ordem.indexOf(r.id) + 1} de ${ordem.length}</span>` : ''}<button type="button" data-rv="close" aria-label="Fechar revisão">×</button></div>${r.conflito ? '<p class="rv-conflito">O trecho original mudou. Confira o texto antes de criar uma nova sugestão.</p>' : ''}<div class="rv-thread">${mensagens.map(x => `<div class="rv-message"><strong>${escapar(x.autor)}</strong><p>${escapar(x.texto)}</p></div>`).join('')}</div><div class="rv-actions">${r.tipo === 'comment' ? '<button type="button" data-rv="resolve">✓ Resolver</button>' : `<button type="button" class="accept" data-rv="accept" ${r.conflito ? 'disabled' : ''}>✓ Aceitar</button><button type="button" data-rv="reject">Recusar</button>`}</div><form class="rv-reply"><textarea name="mensagem" required rows="2" aria-label="Resposta" placeholder="Responder…"></textarea><button type="submit">Enviar</button></form>`;
    }
    reposicionar();
  }
  /** Só move o popover: refazer o `innerHTML` com alguém digitando nele perde foco e cursor. */
  function reposicionar() {
    if (popover.hidden) return;
    const r = pendentes().find(item => item.id === selecionada);
    const ranges = rascunho ? mapeamento.ranges(rascunho.contexto.blocoId, rascunho.contexto.campo, rascunho.contexto.inicio, rascunho.contexto.fim) : r ? mapeamento.ranges(r.blocoId, r.campo, r.inicio, r.fim) : [];
    const marca = r ? [...paginas.querySelectorAll<HTMLElement>('[data-revisao-id]')].find(el => el.dataset.revisaoId === r.id) : null;
    posicionar(popover, marca?.getBoundingClientRect() ?? ranges[0]?.getBoundingClientRect() ?? paginas.getBoundingClientRect());
  }
  /** Ordem de leitura (a da folha), não a de criação: é a numeração das marcas
   *  e a sequência do "Próxima revisão". Sem trecho desenhado, vai para o fim. */
  let ordem: string[] = [];
  function naOrdemDoDocumento<T extends { ranges: Range[] }>(planos: T[]): T[] {
    return planos.map((p, i) => ({ p, i })).sort((a, b) => {
      const ra = a.p.ranges[0], rb = b.p.ranges[0];
      if (!ra || !rb) return ra ? -1 : rb ? 1 : a.i - b.i;
      return ra.compareBoundaryPoints(Range.START_TO_START, rb) || a.i - b.i;
    }).map(x => x.p);
  }
  function numerar(planos: { r: RevisaoTexto }[]) {
    planos.forEach(({ r }, i) => {
      const n = i + 1;
      const marcas = paginas.querySelectorAll<HTMLElement>(`.rv-mark[data-revisao-id="${CSS.escape(r.id)}"]`);
      marcas.forEach(el => el.setAttribute('aria-label', `${nomes[r.tipo] ?? 'Revisão'} ${n}: abrir revisão`));
      const ultima = marcas[marcas.length - 1];
      if (!ultima) return;
      // `data-revisao-ui`: a serialização e o mapeamento de cursor ignoram o número.
      // Fica DEPOIS da marca, não dentro: dentro herdaria o riscado da remoção.
      const sup = document.createElement('sup');
      sup.className = 'rv-num'; sup.dataset.revisaoUi = ''; sup.dataset.revisaoId = r.id;
      sup.contentEditable = 'false'; sup.setAttribute('aria-hidden', 'true');
      sup.textContent = String(n);
      ultima.after(sup);
    });
  }
  function limparMarcas() {
    const novos = paginas.querySelectorAll('[data-revisao-novo],[data-revisao-ui]');
    const marcas = paginas.querySelectorAll('.rv-mark[data-revisao-id]');
    // Sem marca nenhuma não há texto a reunir: o `normalize()` percorre a folha
    // inteira, e `decorar` roda a cada desenho mesmo fora do modo Sugerir.
    if (!novos.length && !marcas.length) return;
    novos.forEach(el => el.remove());
    marcas.forEach(el => el.replaceWith(...el.childNodes));
    paginas.normalize();
  }
  const corPorId = new Map<string, string>();
  function marca(id: string, tipo: string) {
    const el = document.createElement('span'); el.className = `rv-mark ${tipo}${id === selecionada ? ' rv-active' : ''}`;
    const cor = corPorId.get(id); if (cor) el.style.setProperty('--rv-autor', cor);
    el.dataset.revisaoId = id; el.setAttribute('role', 'button'); el.tabIndex = 0;
    el.setAttribute('aria-label', `${nomes[tipo] ?? 'Revisão'}: abrir revisão`); return el;
  }
  function decorar() {
    if (desenhando || composicao) return;
    desenhando = true;
    try {
      const s = getSelection(), salvo = s?.rangeCount && paginas.contains(s.anchorNode) ? contexto() : null;
      limparMarcas();
      const registros = pendentes();
      corPorId.clear(); for (const r of registros) if (r.cor) corPorId.set(r.id, r.cor);
      barra.querySelector('.count-badge')!.textContent = String(registros.length);
      (barra.querySelector('.review-next') as HTMLButtonElement).disabled = registros.length === 0;
      const contagemMenu = document.getElementById('valor-proxima-revisao'); if (contagemMenu) contagemMenu.textContent = String(registros.length);
      // Map all ranges before inserting proposed text. Reverse order preserves live Range boundaries.
      const planos = naOrdemDoDocumento(registros.map(r => ({ r, ranges: mapeamento.ranges(r.blocoId, r.campo, r.inicio, r.fim) })));
      ordem = planos.map(p => p.r.id);
      for (const { r, ranges } of [...planos].reverse()) {
        if ((r.tipo === 'add' || r.tipo === 'replace') && ranges.length) {
          const range = ranges.at(-1)!.cloneRange(); range.collapse(false);
          const proposta = marca(r.id, r.tipo); proposta.dataset.revisaoNovo = ''; proposta.contentEditable = 'false'; proposta.textContent = r.novo ?? ''; range.insertNode(proposta);
        }
        if (r.inicio !== r.fim) for (const range of ranges.reverse()) {
          const walker = document.createTreeWalker(range.commonAncestorContainer, NodeFilter.SHOW_TEXT);
          const nodes: Text[] = [];
          if (range.commonAncestorContainer.nodeType === Node.TEXT_NODE) nodes.push(range.commonAncestorContainer as Text);
          else { let node: Node | null; while ((node = walker.nextNode())) if (range.intersectsNode(node) && !node.parentElement?.closest('[data-revisao-novo]')) nodes.push(node as Text); }
          for (const node of nodes.reverse()) {
            const inicio = node === range.startContainer ? range.startOffset : 0;
            const fim = node === range.endContainer ? range.endOffset : node.length;
            if (fim <= inicio) continue;
            if (fim < node.length) node.splitText(fim);
            const texto = inicio ? node.splitText(inicio) : node;
            const span = marca(r.id, r.tipo); texto.replaceWith(span); span.append(texto);
          }
        }
      }
      numerar(planos);
      pintarNavegador();
      if (digitacao) {
        const { contexto: ctx, texto } = digitacao;
        const range = mapeamento.ranges(ctx.blocoId, ctx.campo, ctx.inicio, ctx.inicio)[0];
        if (range) { const ins = document.createElement('span'); ins.className = 'rv-typing'; ins.dataset.revisaoNovo = ''; ins.textContent = texto; range.insertNode(ins); const caret = document.createRange(); caret.selectNodeContents(ins); caret.collapse(false); s?.removeAllRanges(); s?.addRange(caret); }
      } else if (salvo) { if (salvo.inicio === salvo.fim) mapeamento.caret(salvo.blocoId, salvo.campo, salvo.inicio); else { const ranges = mapeamento.ranges(salvo.blocoId, salvo.campo, salvo.inicio, salvo.fim); if (ranges.length) { const range = ranges[0].cloneRange(); const fim = ranges.at(-1)!; range.setEnd(fim.endContainer, fim.endOffset); s?.removeAllRanges(); s?.addRange(range); } } }
    } finally { desenhando = false; }
  }
  function redesenhar() { renderizar(); decorar(); painel(); }
  function terminarDigitacao() { if (!digitacao) return; const d = digitacao; digitacao = null; if (d.texto) criar(d.contexto, 'add', d.texto); else decorar(); }
  function inserir(texto: string, ctx: ContextoFonte | null) {
    if (!texto || !ctx) return;
    if (digitacao) { digitacao.texto += texto; decorar(); return; }
    if (ocupado(ctx)) { anunciar('Este trecho já tem uma revisão. Abra a marca para responder.'); return; }
    if (ctx.inicio !== ctx.fim) { rascunho = { contexto: ctx, tipo: 'replace', novo: texto, mensagem: '' }; painel(); ferramentas.hidden = true; focarNoFim(popover.querySelector<HTMLTextAreaElement>('[name=novo]')); }
    else { digitacao = { contexto: ctx, texto }; decorar(); }
  }
  function apagar(ctx: ContextoFonte, tipo: string) {
    if (digitacao) { if (/Forward/.test(tipo)) return; digitacao.texto = [...digitacao.texto].slice(0, -1).join(''); if (!digitacao.texto) { const d = digitacao; digitacao = null; decorar(); mapeamento.caret(d.contexto.blocoId, d.contexto.campo, d.contexto.inicio); } else decorar(); return; }
    if (ctx.inicio === ctx.fim) {
      // Compute deletion boundaries in the DOM, then map them through the editor's source serializer.
      const selection = getSelection(); if (!selection?.rangeCount) return;
      const original = selection.getRangeAt(0).cloneRange();
      const mod = selection as Selection & { modify?: (alter: string, dir: string, unit: string) => void };
      if (!mod.modify) { anunciar('Selecione o trecho que deseja remover.'); return; }
      mod.modify('extend', /Backward/.test(tipo) ? 'backward' : 'forward', /Word/.test(tipo) ? 'word' : 'character');
      const alvo = contexto(); selection.removeAllRanges(); selection.addRange(original);
      if (!alvo || alvo.inicio === alvo.fim) return; ctx = alvo;
    }
    criar(ctx, 'remove'); mapeamento.caret(ctx.blocoId, ctx.campo, ctx.inicio);
  }
  function definirModo(valor: 'edit' | 'suggest', { silencioso = false } = {}) {
    terminarDigitacao(); modo = valor;
    try { localStorage.setItem(CHAVE_MODO, modo); } catch { /* o modo segue valendo nesta sessão */ }
    // Itens do menu Revisão: o rótulo de valor é do componente; só o span com id muda.
    for (const [id, m] of [['modo-editar', 'edit'], ['modo-sugerir', 'suggest']] as const) {
      document.getElementById(id)?.setAttribute('aria-checked', String(modo === m));
      const valor = document.getElementById(`valor-${id}`); if (valor) valor.textContent = modo === m ? 'ativo' : '—';
    }
    paginas.classList.toggle('suggesting', modo === 'suggest'); if (!silencioso) anunciar(modo === 'suggest' ? 'Modo Sugerir. As alterações em texto viram revisões pendentes.' : 'Modo Editar. As alterações entram diretamente no texto.');
  }
  // `focar: false` vem do navegador: o foco fica no botão, para apertar de novo.
  function abrir(id: string, focar = true) { terminarDigitacao(); rascunho = null; selecionada = id; decorar(); const el = [...paginas.querySelectorAll<HTMLElement>('[data-revisao-id]')].find(x => x.dataset.revisaoId === id); trazerFolhaDe(el); el?.scrollIntoView({ block: 'center', behavior: 'instant' }); painel(); if (focar) popover.querySelector<HTMLButtonElement>('[data-rv=close]')?.focus({ preventScroll: true }); }
  function naOrdem() { const rs = pendentes(), pos = new Map(ordem.map((id, i) => [id, i])); return rs.sort((a, b) => (pos.get(a.id) ?? Infinity) - (pos.get(b.id) ?? Infinity)); }
  /** Anda uma revisão na ordem de leitura. Com uma aberta, parte dela; sem
   *  nenhuma, parte do que está na tela — a próxima é a primeira do topo da
   *  vista para baixo, não a nº 1 do documento. Nas pontas, dá a volta. */
  function navegar(passo: 1 | -1, focar = true) {
    terminarDigitacao();
    const rs = naOrdem();
    if (!rs.length) { anunciar('Nenhuma revisão pendente.'); return; }
    const atual = rs.findIndex(r => r.id === selecionada);
    let i: number;
    if (atual >= 0) i = atual + passo;
    else {
      const topo = (paginas.closest('.area') ?? paginas).getBoundingClientRect().top;
      const tops = rs.map(r => paginas.querySelector<HTMLElement>(`.rv-mark[data-revisao-id="${CSS.escape(r.id)}"]`)?.getBoundingClientRect().top ?? Infinity);
      i = passo > 0 ? tops.findIndex(t => t >= topo) : tops.findLastIndex(t => t < topo);
    }
    const volta = i < 0 || i >= rs.length;
    if (volta) i = passo > 0 ? 0 : rs.length - 1;
    abrir(rs[i].id, focar);
    if (volta && rs.length > 1) anunciar(passo > 0 ? 'Fim das revisões: voltando à primeira.' : 'Início das revisões: indo para a última.');
  }
  function proxima() { navegar(1); }
  function comentar() {
    const ctx = contexto(selecao ?? undefined); if (!ctx || ctx.inicio === ctx.fim) { anunciar('Selecione um trecho dentro do mesmo campo de texto.'); return; }
    terminarDigitacao(); if (ocupado(ctx)) { anunciar('Este trecho já tem uma revisão.'); return; }
    rascunho = { contexto: ctx, tipo: 'comment', novo: '', mensagem: '' }; selecionada = null; ferramentas.hidden = true; painel(); focarNoFim(popover.querySelector<HTMLTextAreaElement>('textarea'));
  }
  escutar(barra, 'click', e => { const alvo = (e.target as Element).closest<HTMLElement>('button'); if (alvo?.classList.contains('review-next')) proxima(); });
  escutar(ferramentas, 'pointerdown', e => e.preventDefault()); escutar(ferramentas, 'click', comentar);
  escutar(document, 'selectionchange', () => {
    if (desenhando || digitacao || composicao || !popover.hidden) return;
    const s = getSelection(); const ctx = contexto();
    ferramentas.hidden = !ctx || !s?.rangeCount || s.isCollapsed;
    if (!ferramentas.hidden && s) { selecao = s.getRangeAt(0).cloneRange(); posicionar(ferramentas, selecao.getBoundingClientRect()); }
  });
  escutar(paginas, 'beforeinput', e => {
    const event = e as InputEvent; if (modo !== 'suggest' || !podeEditar()) return;
    // Formatação altera a marcação pelo editor e tem histórico próprio.
    if (event.inputType.startsWith('format') && !digitacao && !composicao) return;
    if (event.inputType.includes('Composition')) { if (composicao) event.stopImmediatePropagation(); return; }
    const ctx = digitacao?.contexto ?? contexto(); if (!ctx) return;
    event.preventDefault(); event.stopImmediatePropagation();
    if (event.inputType.startsWith('delete')) apagar(ctx, event.inputType);
    else if (event.inputType === 'insertText' || event.inputType === 'insertReplacementText') inserir(event.data ?? '', ctx);
    else if (/insertParagraph|insertLineBreak/.test(event.inputType)) { terminarDigitacao(); anunciar('Sugestão registrada. Para criar um novo bloco, use Inserir.'); }
    else if (event.inputType === 'insertFromPaste') inserir(event.dataTransfer?.getData('text/plain') ?? event.data ?? '', ctx);
    else anunciar('Esta ação está disponível no modo Editar.');
  }, true);
  escutar(paginas, 'paste', e => { if (modo !== 'suggest') return; const ctx = digitacao?.contexto ?? contexto(); if (!ctx) return; e.preventDefault(); e.stopImmediatePropagation(); inserir((e as ClipboardEvent).clipboardData?.getData('text/plain') ?? '', ctx); }, true);
  escutar(paginas, 'cut', e => { if (modo !== 'suggest') return; const ctx = contexto(); if (!ctx || ctx.inicio === ctx.fim) return; e.preventDefault(); e.stopImmediatePropagation(); (e as ClipboardEvent).clipboardData?.setData('text/plain', getSelection()?.toString() ?? ctx.texto); apagar(ctx, 'deleteByCut'); }, true);
  escutar(paginas, 'compositionstart', e => { if (modo !== 'suggest') return; const ctx = digitacao?.contexto ?? contexto(); if (!ctx) return; composicao = { contexto: ctx, textoAntes: (e.target as HTMLElement).innerHTML }; document.dispatchEvent(new CustomEvent('artbook:sugestao-composicao', { detail: { ativo: true } })); e.stopImmediatePropagation(); }, true);
  escutar(paginas, 'input', e => { if ((e as InputEvent).inputType?.startsWith('format') && !digitacao && !composicao) return; if (modo === 'suggest' && (composicao || digitacao || contexto())) e.stopImmediatePropagation(); }, true);
  escutar(paginas, 'compositionend', e => { if (!composicao) return; e.stopImmediatePropagation(); const c = composicao; composicao = null; if (c.textoAntes != null && e.target instanceof HTMLElement) e.target.innerHTML = c.textoAntes; inserir((e as CompositionEvent).data, c.contexto); document.dispatchEvent(new CustomEvent('artbook:sugestao-composicao', { detail: { ativo: false } })); }, true);
  escutar(paginas, 'click', e => { const mark = (e.target as Element).closest<HTMLElement>('[data-revisao-id]'); if (mark && getSelection()?.isCollapsed !== false) { e.stopImmediatePropagation(); abrir(mark.dataset.revisaoId!); } }, true);
  escutar(paginas, 'keydown', e => { const key = e as KeyboardEvent; if (modo === 'suggest' && !key.isComposing && (digitacao?.contexto ?? contexto())) { if (key.key === 'Enter') { key.preventDefault(); e.stopImmediatePropagation(); terminarDigitacao(); anunciar('Sugestão registrada. Para criar um novo bloco, use Inserir.'); return; } if ((key.ctrlKey || key.metaKey) && (key.key.toLowerCase() === 'z' || key.code === 'KeyZ') && (digitacao || rascunho)) { key.preventDefault(); e.stopImmediatePropagation(); if (digitacao) { const ctx = digitacao.contexto; digitacao = null; decorar(); mapeamento.caret(ctx.blocoId, ctx.campo, ctx.inicio); } else fechar(); return; } } const mark = (e.target as Element).closest<HTMLElement>('[data-revisao-id]'); if (mark && (key.key === 'Enter' || key.key === ' ')) { key.preventDefault(); abrir(mark.dataset.revisaoId!); } }, true);
  escutar(document, 'pointerdown', e => { if (digitacao && !(e.target as Element).closest('.rv-typing')) terminarDigitacao(); if (!popover.hidden && !popover.contains(e.target as Node) && !(e.target as Element).closest('[data-revisao-id],.sugerir-selecao,.nav-revisoes') && !rascunho) fechar(); }, true);
  escutar(navRevisoes, 'click', e => { const passo = (e.target as Element).closest<HTMLElement>('[data-rv-nav]')?.dataset.rvNav; if (passo) navegar(passo === '1' ? 1 : -1, false); });
  escutar(paginas, 'focusout', e => { if (digitacao && !paginas.contains((e as FocusEvent).relatedTarget as Node)) terminarDigitacao(); }, true);
  escutar(document, 'keydown', e => { const key = e as KeyboardEvent; if (digitacao && /^(Escape|Arrow|Home|End|Tab)/.test(key.key)) { const ctx = digitacao.contexto; terminarDigitacao(); mapeamento.caret(ctx.blocoId, ctx.campo, ctx.inicio); } if (key.key === 'Escape') { fechar(); ferramentas.hidden = true; } if (key.altKey && key.ctrlKey && key.key.toLowerCase() === 'm') { key.preventDefault(); comentar(); } });
  escutar(popover, 'click', e => { const action = (e.target as Element).closest<HTMLElement>('[data-rv]')?.dataset.rv; if (action === 'close') fechar(); else if (selecionada) { const id = selecionada; if (action === 'accept' || action === 'reject' || action === 'resolve') { const ok = executar(() => action === 'accept' ? servico.aceitar(id) : action === 'reject' ? servico.recusar(id) : servico.resolver(id)); if (!ok) { anunciar('O trecho original mudou ou está em modo de leitura. A revisão continua pendente.'); painel(); return; } fechar(); redesenhar(); anunciar(action === 'accept' ? 'Sugestão aceita e aplicada ao texto.' : action === 'reject' ? 'Sugestão recusada.' : 'Comentário resolvido.'); } } });
  escutar(popover, 'input', e => { if (!rascunho || !(e.target instanceof HTMLTextAreaElement)) return; if (e.target.name === 'novo') rascunho.novo = e.target.value; else rascunho.mensagem = e.target.value; });
  escutar(popover, 'submit', e => { e.preventDefault(); const form = e.target as HTMLFormElement; const data = new FormData(form); if (rascunho) { const d = rascunho; rascunho = null; criar(d.contexto, d.tipo, String(data.get('novo') ?? ''), String(data.get('mensagem') ?? '').trim()); fechar(); mapeamento.caret(d.contexto.blocoId, d.contexto.campo, d.contexto.fim); } else if (selecionada) { const text = String(data.get('mensagem') ?? '').trim(); if (text) { executar(() => servico.responder(selecionada!, text, autor)); painel(); } } });
  escutar(window, 'resize', () => { if (popover.contains(document.activeElement)) reposicionar(); else if (!popover.hidden) painel(); });
  escutar(document, 'scroll', () => { ferramentas.hidden = true; if (popover.contains(document.activeElement)) reposicionar(); else if (!popover.hidden) painel(); }, true);
  escutar(document, 'artbook:documento-renderizado', () => { decorar(); if (!popover.hidden && !popover.contains(document.activeElement)) painel(); });
  for (const [id, fn] of [['modo-editar', () => definirModo('edit')], ['modo-sugerir', () => definirModo('suggest')], ['proxima-revisao', proxima], ['comentar-trecho', comentar]] as const) { const el = document.getElementById(id); if (el) escutar(el, 'click', fn); }
  escutar(window, 'pagehide', terminarDigitacao);
  const desobservar = servico.observar?.(() => { decorar(); if (!popover.contains(document.activeElement)) painel(); });
  // Recarregar a página volta ao modo em que a pessoa estava.
  try { if (localStorage.getItem(CHAVE_MODO) === 'suggest') definirModo('suggest', { silencioso: true }); } catch { /* sem armazenamento: começa em Editar */ }
  decorar();
  return { definirModo, proxima, comentar, atualizar: decorar, get modo() { return modo; }, get compondo() { return composicao !== null; }, destruir() { terminarDigitacao(); abort.abort(); clearTimeout(avisoTimer); desobservar?.(); limparMarcas(); barra.remove(); ferramentas.remove(); popover.remove(); anuncio.remove(); navRevisoes.remove(); } };
}
