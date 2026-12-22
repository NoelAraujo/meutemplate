// Fluxo de revisão do TCC: comentar bloco inteiro, prioridade, carimbos, áudio, selo de
// capítulo, modo orientador, envio com pré-checagem, destaque das mudanças, carta de
// resposta e importação de devoluções. Painel próprio; não toca o HTML do editor.
import type { criarServicoRevisoes } from '../revisoes/servico.ts';
import type { BlocoEstado } from '../state.ts';
import { CARIMBOS_PADRAO } from '../revisoes/carimbos.mts';
import { coresDosAutores } from '../revisoes/autores.mts';
import { ehCapitulo, gruposPorCapitulo, type BlocoCap } from '../revisoes/capitulo.mts';
import { blocoEmFoco, rodadaAtual } from '../revisoes/rodada.mts';
import { precheck, type ItemPrecheck } from '../revisoes/precheck.mts';
import { compararRodadas } from '../revisoes/mudancas-rodada.mts';
import { gerarCartaResposta, toDadosBlocoTabela, toLatexTabela, toMarkdown, type AgruparCarta } from '../revisoes/carta-resposta.mts';
import { mesclarDevolucoes, type Devolucao, type DocumentoBase } from '../revisoes/importar-devolucoes.mts';
import { prioridadeDe, alvoDe, type PrioridadeRevisao } from '../revisoes/modelo.mts';
import { aplicarModoOrientador, montarBarraOrientador, type BarraOrientador } from './modo-orientador.mts';
import { montarBotaoMicrofone, montarPlayerAudio, type ResultadoAudio } from './audio-comentario.mts';
import { parsear, serializar, paraNDJSON } from '../projeto.mts';

type Servico = ReturnType<typeof criarServicoRevisoes>;
export interface DepsFluxo {
  paginas: HTMLElement;
  area: HTMLElement;
  servico: Servico;
  estado: {
    doc: { blocks: BlocoEstado[]; literal: boolean; nocite: boolean; estilo: { id: string; versao: number }; metadadosAcademicos: Record<string, unknown>; extrasCabecalho: Record<string, unknown> };
    selecao: string | null;
    blocoPorId(id: string | null | undefined): BlocoEstado | null;
    insertBlockAt(indice: number, tipo: string, dados?: Record<string, unknown>): unknown;
    aplicarBlocos(blocks: BlocoEstado[], o?: { semHistorico?: boolean }): void;
  };
  renderizar(): void;
  agendar?(): void;
  podeEditar(): boolean;
  revelarBloco?(id: string): void;
  /** Contexto da seleção de texto atual (trecho), se houver. */
  contextoTrecho?(): { blocoId: string; campo: string; inicio: number; fim: number } | null;
  rangesFonte?(blocoId: string, campo: string, inicio: number, fim: number): Range[];
  /** Importar devoluções muda o documento inteiro: bloqueado em sala colaborativa. */
  colaborativo?(): boolean;
  /** Chamado ao ligar/desligar o modo orientador (ligar ⇒ modo Sugerir, para não editar o texto do aluno). */
  aoOrientador?(ativo: boolean): void;
}
const CHAVE_BASE = 'meutemplate-rodada-base';
const CHAVE_ORIENTADOR = 'meutemplate-modo-orientador';
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', txt?: string) => { const x = document.createElement(tag); if (cls) x.className = cls; if (txt !== undefined) x.textContent = txt; return x; };
const botao = (txt: string, cls = '', titulo?: string) => { const b = el('button', cls, txt); b.type = 'button'; if (titulo) b.title = titulo; return b; };
const ROTULO_TIPO: Record<string, string> = { figura: 'Figura', tabela: 'Tabela', equacao: 'Equação', referencia: 'Referência', capitulo: 'Capítulo', paragrafo: 'Parágrafo' };

export function criarFluxoRevisao(deps: DepsFluxo) {
  const { paginas, area, servico, estado } = deps;
  const abort = new AbortController(), signal = abort.signal;
  let orientador: BarraOrientador | null = null;
  let verMudancas = false;
  let ultimoPrecheck: ReturnType<typeof precheck> | null = null;
  // Rascunho do comentário e estados que sobrevivem ao redesenho do painel (a folha e o serviço o disparam).
  const rascunho: { texto: string; prioridade: PrioridadeRevisao; audio?: ResultadoAudio } = { texto: '', prioridade: 'sugestao' };
  let microfoneAtivo: { gravador: { gravando: boolean } } | null = null;
  const gravando = () => !!microfoneAtivo?.gravador.gravando;
  let confirmandoEnvio = false;
  let recadoRodada = '';

  const botaoAbrir = botao('Fluxo de revisão', 'fluxo-abrir', 'Comentar bloco, aprovar capítulo, enviar para revisão');
  botaoAbrir.setAttribute('aria-expanded', 'false');
  const painel = el('section', 'fluxo-painel');
  painel.hidden = true; painel.setAttribute('role', 'dialog'); painel.setAttribute('aria-label', 'Fluxo de revisão');
  const conteudo = el('div', 'fluxo-conteudo');
  painel.append(conteudo);
  document.body.append(painel);
  const barraSugerir = () => document.querySelector('.sugerir-barra');
  const montarBotao = () => { const b = barraSugerir(); if (b && !botaoAbrir.isConnected) b.append(botaoAbrir); return botaoAbrir.isConnected; };
  // Botão do ribbon (aba Revisão): o ribbon repassa o clique ao #fluxo-revisao-abrir do menu; delegado porque ele monta depois do boot.
  const idRibbon = 'fluxo-revisao-abrir';
  const ehGatilhoRibbon = (t: EventTarget | null) => !!(t as Element | null)?.closest?.(`#${idRibbon}`);
  document.addEventListener('click', e => { if (ehGatilhoRibbon(e.target)) alternar(); }, { signal });
  // Um painel flutuante por vez (auditoria e revisão de citações ouvem o mesmo evento).
  document.addEventListener('painel-flutuante:abrir', e => { if ((e as CustomEvent).detail?.id !== 'fluxo' && !painel.hidden) alternar(false); }, { signal });
  const marcarGatilhos = (aberto: boolean) => { botaoAbrir.setAttribute('aria-expanded', String(aberto)); document.getElementById(idRibbon)?.setAttribute('aria-pressed', String(aberto)); };

  if (!montarBotao()) { const mo = new MutationObserver(() => { if (montarBotao()) mo.disconnect(); }); mo.observe(document.body, { childList: true, subtree: true }); signal.addEventListener('abort', () => mo.disconnect()); }

  const blocos = () => estado.doc.blocks as unknown as BlocoCap[];
  const capituloDe = (blocoId: string | null): string | undefined => {
    if (!blocoId) return undefined;
    for (const [cap, bs] of gruposPorCapitulo(blocos())) if (bs.some(b => b.id === blocoId)) return cap;
    return undefined;
  };
  const rotuloBloco = (b: BlocoEstado) => `${ROTULO_TIPO[b.tipo] ?? b.tipo}${typeof b.dados.etiqueta === 'string' && b.dados.etiqueta ? ` ${b.dados.etiqueta}` : ''}`;
  const aviso = (t: string) => { const s = painel.querySelector('.fluxo-aviso'); if (s) s.textContent = t; };
  const revelar = (id: string) => { if (deps.revelarBloco) deps.revelarBloco(id); else paginas.querySelector(`[data-id="${CSS.escape(id)}"]`)?.scrollIntoView({ block: 'center' }); };
  const todasRevisoes = () => servico.listar();
  const cores = () => { const m = coresDosAutores(todasRevisoes().map(r => r.autor)); return (a: { id: string; nome: string }) => m.get(a.id || a.nome) ?? '#888'; };

  // ---------- decoração da folha (só atributos/CSS; nada de DOM novo na folha) ----------
  const limparDeco = () => paginas.querySelectorAll('[data-rv-bloco],[data-rv-selo],[data-rodada-foco],[data-rv-obrig]').forEach(n => {
    for (const a of ['data-rv-bloco', 'data-rv-selo', 'data-rodada-foco', 'data-rv-obrig']) n.removeAttribute(a);
    (n as HTMLElement).style.removeProperty('--rv-bloco-cor');
  });
  const raizDoBloco = (id: string) => paginas.querySelector<HTMLElement>(`[data-id="${CSS.escape(id)}"]`);
  function decorar() {
    limparDeco();
    const corDe = cores();
    const pend = todasRevisoes().filter(r => r.status === 'pendente' && alvoDe(r) === 'bloco');
    const porBloco = new Map<string, typeof pend>();
    for (const r of pend) porBloco.set(r.blocoId, [...(porBloco.get(r.blocoId) ?? []), r]);
    for (const [id, rs] of porBloco) {
      const e = raizDoBloco(id); if (!e) continue;
      e.setAttribute('data-rv-bloco', String(rs.length));
      e.style.setProperty('--rv-bloco-cor', corDe(rs[0]!.autor));
      if (rs.some(r => prioridadeDe(r) === 'obrigatorio')) e.setAttribute('data-rv-obrig', '');
    }
    const est = servico.estadosCapitulos();
    for (const [cap, s] of Object.entries(est)) if (s !== 'nao-aprovado') raizDoBloco(cap)?.setAttribute('data-rv-selo', s);
    const r = rodadaAtual(servico.rodadas());
    if (orientador && r && r.alvos.length) for (const b of estado.doc.blocks) if (blocoEmFoco(r, b.id, capituloDe(b.id))) raizDoBloco(b.id)?.setAttribute('data-rodada-foco', '');
    pintarMudancas();
  }
  // ---------- destaque verde (CSS Custom Highlight API; sem tocar o DOM) ----------
  type HL = { set(n: string, h: unknown): void; delete(n: string): void };
  const hlReg = (): HL | null => (globalThis as unknown as { CSS?: { highlights?: HL } }).CSS?.highlights ?? null;
  function baseDaRodada(): { blocks: BlocoCap[] } | null {
    try { const cru = localStorage.getItem(`${CHAVE_BASE}:${estado.doc.blocks[0]?.id}`); return cru ? JSON.parse(cru) as { blocks: BlocoCap[] } : null; } catch { return null; }
  }
  function mudancas() {
    const base = baseDaRodada(); if (!base) return null;
    return compararRodadas(base, { blocks: blocos() }, { ehCapitulo });
  }
  function pintarMudancas() {
    const reg = hlReg(); reg?.delete('rodada-nova');
    paginas.querySelectorAll('[data-mudanca]').forEach(n => n.removeAttribute('data-mudanca'));
    if (!verMudancas) return;
    const ms = mudancas(); if (!ms) return;
    const Ctor = (globalThis as unknown as { Highlight?: new (...r: Range[]) => unknown }).Highlight;
    const ranges: Range[] = [];
    for (const m of ms) {
      if (m.tipo === 'igual' || m.tipo === 'removido') continue;
      raizDoBloco(m.id)?.setAttribute('data-mudanca', m.tipo);
      if (deps.rangesFonte) for (const t of m.trechos) ranges.push(...deps.rangesFonte(m.id, t.campo, t.inicio, t.fim));
    }
    if (reg && Ctor && ranges.length) reg.set('rodada-nova', new Ctor(...ranges));
  }

  // ---------- painel ----------
  function secao(titulo: string): HTMLElement { const s = el('div', 'fluxo-secao'); s.append(el('h3', '', titulo)); conteudo.append(s); return s; }
  function desenhar() {
    if (painel.hidden) return;
    conteudo.replaceChildren();
    const topo = el('div', 'fluxo-topo'); topo.append(el('strong', '', 'Fluxo de revisão'));
    const fechar = botao('×', 'fluxo-fechar', 'Fechar'); fechar.setAttribute('aria-label', 'Fechar'); fechar.addEventListener('click', () => alternar(false));
    topo.append(fechar); conteudo.append(topo);
    const av = el('p', 'fluxo-aviso'); av.setAttribute('role', 'status'); av.setAttribute('aria-live', 'polite'); conteudo.append(av);
    const lerOnly = !deps.podeEditar();
    // Modo orientador
    const so = secao('Modo orientador');
    const lab = el('label', 'fluxo-linha'); const cb = el('input'); cb.type = 'checkbox'; cb.checked = !!orientador;
    cb.addEventListener('change', () => definirOrientador(cb.checked));
    lab.append(cb, document.createTextNode(' Tela enxuta: só ler, comentar, carimbar e devolver')); so.append(lab);
    // Bloco selecionado
    const bloco = estado.blocoPorId(estado.selecao);
    const sb = secao(bloco ? `Bloco selecionado: ${rotuloBloco(bloco)}` : 'Bloco selecionado');
    if (!bloco) sb.append(el('p', 'fluxo-dica', 'Clique em um bloco (figura, tabela, equação, referência…) para comentá-lo inteiro.'));
    else {
      const ta = el('textarea'); ta.rows = 2; ta.placeholder = 'Comentário sobre o bloco inteiro…'; ta.setAttribute('aria-label', 'Comentário sobre o bloco inteiro');
      ta.value = rascunho.texto; ta.addEventListener('input', () => { rascunho.texto = ta.value; });
      const sel = el('select'); sel.setAttribute('aria-label', 'Prioridade');
      for (const [v, t] of [['sugestao', 'Sugestão'], ['obrigatorio', 'Obrigatório']] as const) { const o = el('option', '', t); o.value = v; sel.append(o); }
      sel.value = rascunho.prioridade; sel.addEventListener('change', () => { rascunho.prioridade = sel.value as PrioridadeRevisao; });
      const linha = el('div', 'fluxo-linha');
      const enviar = botao('Comentar bloco inteiro', 'principal');
      enviar.disabled = lerOnly;
      enviar.addEventListener('click', () => {
        if (gravando()) { aviso('Pare a gravação antes de comentar.'); return; }
        if (!rascunho.texto.trim() && !rascunho.audio) { aviso('Escreva o comentário ou grave um áudio.'); return; }
        const r = servico.criarBloco({ blocoId: bloco.id, mensagem: rascunho.texto.trim(), prioridade: rascunho.prioridade, audio: rascunho.audio });
        if (r) { rascunho.texto = ''; rascunho.audio = undefined; }
        desenhar(); aviso(r ? 'Comentário criado no bloco.' : 'Não foi possível comentar (documento em leitura?).');
      });
      linha.append(sel, enviar); sb.append(ta, linha);
      const mic = el('div', 'fluxo-linha');
      const microfone = montarBotaoMicrofone(mic, {
        aoGravar: r => { rascunho.audio = r; desenhar(); aviso(`Áudio de ${Math.round(r.duracaoSeg)}s pronto: ouça abaixo e clique em “Comentar bloco inteiro”.`); },
        aoErro: e => { aviso(e.mensagem); },
      });
      microfoneAtivo = microfone;
      sb.append(mic);
      if (rascunho.audio) {
        const pend = el('div', 'fluxo-audio-pendente'); pend.append(el('span', 'fluxo-sub', 'Áudio anexado ao próximo comentário:'));
        montarPlayerAudio(pend, rascunho.audio);
        const rm = botao('Descartar áudio'); rm.addEventListener('click', () => { rascunho.audio = undefined; desenhar(); });
        pend.append(rm); sb.append(pend);
      }
      sb.append(el('p', 'fluxo-sub', 'Carimbos (1 clique):'));
      const cs = el('div', 'fluxo-carimbos');
      for (const c of CARIMBOS_PADRAO) {
        const b = botao(c.rotulo, `fluxo-carimbo prioridade-${c.prioridade}`, c.mensagem); b.disabled = lerOnly;
        b.addEventListener('click', () => carimbar(c.id)); cs.append(b);
      }
      sb.append(cs);
      listarRevisoes(sb, r => r.blocoId === bloco.id && alvoDe(r) === 'bloco', 'Comentários deste bloco');
    }
    // Capítulo
    const cap = capituloDe(estado.selecao);
    const sc = secao('Capítulo');
    if (!cap) sc.append(el('p', 'fluxo-dica', 'Selecione um bloco dentro de um capítulo.'));
    else {
      const capBloco = estado.blocoPorId(cap)!, st = servico.estadosCapitulos()[cap] ?? 'nao-aprovado';
      const txt = { 'nao-aprovado': 'Não aprovado', aprovado: 'Aprovado', 'editado-apos-aprovacao': 'Editado após aprovação' }[st];
      const chip = el('span', `fluxo-selo fluxo-selo-${st}`, txt);
      sc.append(el('p', '', `${String(capBloco.dados.texto ?? capBloco.dados.titulo ?? 'Capítulo')} — `)); sc.lastElementChild!.append(chip);
      const a = botao(st === 'aprovado' ? 'Reaprovar' : 'Aprovar capítulo', 'principal'); a.disabled = lerOnly || st === 'aprovado';
      a.addEventListener('click', () => { aviso(servico.aprovarCapitulo(cap) ? 'Capítulo aprovado.' : 'Não foi possível aprovar.'); });
      sc.append(a);
      const idsCap = new Set((gruposPorCapitulo(blocos()).get(cap) ?? []).map(b => b.id));
      listarRevisoes(sc, r => idsCap.has(r.blocoId) && alvoDe(r) === 'bloco', 'Comentários do capítulo');
      if (st !== 'nao-aprovado') { const r = botao('Remover aprovação'); r.disabled = lerOnly; r.addEventListener('click', () => { servico.removerAprovacao(cap); }); sc.append(r); }
    }
    // Enviar para revisão
    const se = secao('Enviar para revisão');
    const rod = rodadaAtual(servico.rodadas());
    if (rod) se.append(el('p', 'fluxo-dica', `Rodada atual: ${rod.numero}${rod.recado ? ` — “${rod.recado}”` : ''}`));
    const rec = el('textarea'); rec.rows = 2; rec.placeholder = 'Recado para o orientador (opcional)'; rec.setAttribute('aria-label', 'Recado para o orientador');
    rec.value = recadoRodada; rec.addEventListener('input', () => { recadoRodada = rec.value; });
    const focoCap = el('label', 'fluxo-linha'); const cbFoco = el('input'); cbFoco.type = 'checkbox'; cbFoco.disabled = !cap;
    focoCap.append(cbFoco, document.createTextNode(' Pedir foco só no capítulo selecionado'));
    const pc = botao('Pré-checagem'); const env = botao('Registrar rodada e enviar', 'principal'); env.disabled = lerOnly;
    const res = el('div', 'fluxo-precheck');
    const confirma = el('div', 'fluxo-confirma'); confirma.setAttribute('role', 'alertdialog'); confirma.setAttribute('aria-label', 'Confirmar envio com pendências'); confirma.hidden = !confirmandoEnvio;
    const registrar = () => {
      confirmandoEnvio = false; confirma.hidden = true;
      const r = servico.registrarRodada({ recado: rec.value, alvos: cbFoco.checked && cap ? [{ tipo: 'capitulo', id: cap }] : [] });
      if (!r) { aviso('Não foi possível registrar a rodada.'); return; }
      try { localStorage.setItem(`${CHAVE_BASE}:${estado.doc.blocks[0]?.id}`, JSON.stringify({ rodada: r.id, blocks: structuredClone(estado.doc.blocks) })); } catch { aviso('Rodada registrada, mas o instantâneo para destacar mudanças não coube no armazenamento.'); }
      baixarProjeto(`rodada-${r.numero}.ndjson`); aviso(`Rodada ${r.numero} registrada; arquivo baixado para enviar ao orientador.`);
    };
    const textoConf = el('p', 'fluxo-alerta');
    const sim = botao('Enviar mesmo assim', 'principal'), nao = botao('Cancelar');
    sim.addEventListener('click', registrar);
    nao.addEventListener('click', () => { confirmandoEnvio = false; confirma.hidden = true; });
    const linhaConf = el('div', 'fluxo-linha'); linhaConf.append(sim, nao); confirma.append(textoConf, linhaConf);
    const textoDe = (n: number) => `Há ${n} pendência(s) bloqueante(s) na pré-checagem. Enviar a rodada mesmo assim?`;
    if (confirmandoEnvio && ultimoPrecheck) textoConf.textContent = textoDe(ultimoPrecheck.bloqueantes);
    pc.addEventListener('click', () => { ultimoPrecheck = precheck({ blocks: estado.doc.blocks, nocite: estado.doc.nocite }); pintarPrecheck(res); });
    env.addEventListener('click', () => {
      ultimoPrecheck = precheck({ blocks: estado.doc.blocks, nocite: estado.doc.nocite }); pintarPrecheck(res);
      if (ultimoPrecheck.bloqueantes > 0) { confirmandoEnvio = true; textoConf.textContent = textoDe(ultimoPrecheck.bloqueantes); confirma.hidden = false; sim.focus({ preventScroll: false }); return; }
      registrar();
    });
    se.append(rec, focoCap, el('div', 'fluxo-linha')); se.lastElementChild!.append(pc, env); se.append(confirma, res);
    if (ultimoPrecheck) pintarPrecheck(res);
    // Mudanças
    const sm = secao('Mudanças desde a rodada anterior');
    const lm = el('label', 'fluxo-linha'); const cm = el('input'); cm.type = 'checkbox'; cm.checked = verMudancas;
    cm.addEventListener('change', () => { verMudancas = cm.checked; pintarMudancas(); if (verMudancas && !baseDaRodada()) aviso('Sem rodada anterior neste navegador: registre uma rodada primeiro.'); });
    lm.append(cm, document.createTextNode(' Destacar em verde o que mudou')); sm.append(lm);
    // Carta
    const sk = secao('Carta de resposta aos revisores');
    const ag = el('select'); ag.setAttribute('aria-label', 'Agrupar por');
    for (const [v, t] of [['ordem', 'Ordem do documento'], ['revisor', 'Por revisor'], ['prioridade', 'Por prioridade']] as const) { const o = el('option', '', t); o.value = v; ag.append(o); }
    const carta = () => gerarCartaResposta({ blocks: estado.doc.blocks as never }, { agruparPor: ag.value as AgruparCarta });
    const bt = botao('Inserir como tabela'); bt.disabled = lerOnly;
    bt.addEventListener('click', () => {
      const c = carta(); if (!c.linhas.length) { aviso('Não há comentários para responder.'); return; }
      estado.insertBlockAt(estado.doc.blocks.length, 'tabela', toDadosBlocoTabela(c) as unknown as Record<string, unknown>);
      deps.renderizar(); deps.agendar?.(); aviso(`Carta inserida (${c.pendentes} pendente(s)).`);
    });
    const bm = botao('Copiar Markdown'), bl = botao('Copiar LaTeX');
    const copiar = (f: (c: ReturnType<typeof carta>) => string, nome: string) => () => { const c = carta(); if (!c.linhas.length) { aviso('Não há comentários para responder.'); return; } void navigator.clipboard?.writeText(f(c)).then(() => aviso(`${nome} copiado.`), () => aviso('Não foi possível copiar.')); };
    bm.addEventListener('click', copiar(toMarkdown, 'Markdown')); bl.addEventListener('click', copiar(toLatexTabela, 'LaTeX'));
    sk.append(ag); const lk = el('div', 'fluxo-linha'); lk.append(bt, bm, bl); sk.append(lk);
    // Importar devoluções
    const si = secao('Importar devoluções');
    const fi = el('input'); fi.type = 'file'; fi.multiple = true; fi.accept = '.ndjson,.txt,application/x-ndjson'; fi.disabled = lerOnly || !!deps.colaborativo?.();
    fi.setAttribute('aria-label', 'Arquivos de devolução dos professores');
    const rel = el('div', 'fluxo-relatorio'); relEl = rel; rel.append(...relatorioNos);
    fi.addEventListener('change', () => void importar(fi));
    si.append(fi, rel);
    if (deps.colaborativo?.()) si.append(el('p', 'fluxo-dica', 'Indisponível em sala colaborativa: saia da sala para importar.'));
  }
  function listarRevisoes(alvo: HTMLElement, filtro: (r: ReturnType<typeof todasRevisoes>[number]) => boolean, titulo: string) {
    const corDe = cores(), lista = todasRevisoes().filter(filtro);
    if (!lista.length) return;
    alvo.append(el('p', 'fluxo-sub', `${titulo} (${lista.length}):`));
    const ul = el('ul', 'fluxo-lista');
    for (const r of lista) {
      const li = el('li', `fluxo-item prioridade-${prioridadeDe(r)}`); li.style.setProperty('--rv-cor', corDe(r.autor));
      const bl = estado.blocoPorId(r.blocoId);
      li.append(el('span', 'fluxo-autor', r.autor.nome), document.createTextNode(` · ${prioridadeDe(r) === 'obrigatorio' ? 'Obrigatório' : 'Sugestão'} · ${r.status}${r.carimbo ? ` · ${r.carimbo}` : ''}${bl ? ` · ${rotuloBloco(bl)}` : ''}`));
      if (r.mensagem) li.append(el('p', 'fluxo-msg', r.mensagem));
      if (r.audio) { const w = el('div', 'fluxo-audio'); montarPlayerAudio(w, r.audio); li.append(w); }
      const acoes = el('div', 'fluxo-linha');
      const ir = botao('Ir ao bloco'); ir.addEventListener('click', () => revelar(r.blocoId)); acoes.append(ir);
      const pr = botao(prioridadeDe(r) === 'obrigatorio' ? 'Tornar sugestão' : 'Tornar obrigatório'); pr.disabled = !deps.podeEditar();
      pr.addEventListener('click', () => servico.definirPrioridade(r.id, prioridadeDe(r) === 'obrigatorio' ? 'sugestao' : 'obrigatorio'));
      acoes.append(pr);
      if (r.status === 'pendente') { const ok = botao('Resolver'); ok.disabled = !deps.podeEditar(); ok.addEventListener('click', () => servico.decidir(r.id, 'resolver')); acoes.append(ok); }
      li.append(acoes); ul.append(li);
    }
    alvo.append(ul);
  }
  function carimbar(id: string) {
    const t = deps.contextoTrecho?.();
    const r = t && t.fim > t.inicio ? servico.carimbar(id, t) : servico.carimbar(id, { blocoId: estado.selecao ?? '' });
    aviso(r ? 'Carimbo aplicado.' : 'Selecione um bloco ou trecho para carimbar.');
  }
  function pintarPrecheck(alvo: HTMLElement) {
    alvo.replaceChildren();
    const p = ultimoPrecheck; if (!p) return;
    alvo.append(el('p', p.prontoParaEnviar ? 'fluxo-ok' : 'fluxo-alerta', p.resumo));
    for (const g of p.grupos) {
      const d = el('details'); d.open = g.itens.some(i => i.severidade === 'bloqueante'); d.append(el('summary', '', `${g.rotulo} (${g.itens.length})`));
      for (const i of g.itens) {
        const b = botao(i.mensagem, `fluxo-item-pre sev-${i.severidade}`, 'Ir para o item'); b.disabled = !i.blocoId;
        b.addEventListener('click', () => saltar(i)); d.append(b);
      }
      alvo.append(d);
    }
  }
  function saltar(i: ItemPrecheck) {
    if (!i.blocoId) return;
    revelar(i.blocoId);
    const e = raizDoBloco(i.blocoId); e?.classList.add('fluxo-piscar'); setTimeout(() => e?.classList.remove('fluxo-piscar'), 1600);
  }
  function baixarProjeto(nome: string) {
    const texto = paraNDJSON(serializar(estado.doc as never));
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([texto], { type: 'application/x-ndjson' })); a.download = nome; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  // O relatório sobrevive ao redesenho do painel (importar re-renderiza o documento).
  let relatorioNos: Node[] = []; let relEl: HTMLElement | null = null;
  async function importar(input: HTMLInputElement) {
    const rel = el('div'); relatorioNos = []; relEl?.replaceChildren();
    const fim = () => { relatorioNos = Array.from(rel.childNodes); relEl?.replaceChildren(...relatorioNos); };
    const devs: Devolucao[] = [];
    for (const f of Array.from(input.files ?? [])) {
      const p = parsear(await f.text());
      if (!p.ok) { rel.append(el('p', 'fluxo-alerta', `${f.name}: ${p.erro}`)); continue; }
      devs.push({ nome: f.name, blocks: p.projeto.blocks as never });
    }
    input.value = '';
    if (!devs.length) { fim(); return; }
    const { docMesclado, relatorio } = mesclarDevolucoes({ blocks: estado.doc.blocks as never } as DocumentoBase, devs);
    if (relatorio.importadas.length) { estado.aplicarBlocos(docMesclado.blocks as never); deps.renderizar(); deps.agendar?.(); }
    rel.append(el('p', relatorio.orfas.length ? 'fluxo-alerta' : 'fluxo-ok', `${relatorio.importadas.length} importado(s), ${relatorio.duplicadas.length} já existente(s), ${relatorio.orfas.length} sem âncora.`));
    for (const a of relatorio.porAutor) { const p = el('p', 'fluxo-autor-rel', `${a.autor.nome}: ${a.importadas} novos, ${a.duplicadas} repetidos, ${a.orfas} órfãos`); p.style.borderLeft = `4px solid ${a.cor}`; rel.append(p); }
    if (relatorio.orfas.length) {
      const d = el('details'); d.open = true; d.append(el('summary', '', 'Comentários sem âncora (não importados)'));
      for (const o of relatorio.orfas) d.append(el('p', 'fluxo-orfao', `${o.revisao.autor.nome} (${o.devolucao}): “${(o.revisao.mensagem || o.revisao.original).slice(0, 120)}” — ${o.motivo === 'bloco-ausente' ? 'bloco não existe mais' : o.motivo === 'ambiguo' ? 'trecho ambíguo' : 'trecho não encontrado'}`));
      rel.append(d);
    }
    fim();
  }
  // ---------- modo orientador ----------
  let raizOrientador: HTMLElement | null = null;
  function definirOrientador(ativo: boolean) {
    aplicarModoOrientador(document.body, { ativo });
    try { localStorage.setItem(CHAVE_ORIENTADOR, ativo ? 'sim' : 'nao'); } catch { /* segue na sessão */ }
    raizOrientador?.remove(); raizOrientador = null; orientador = null;
    deps.aoOrientador?.(ativo);
    if (ativo) {
      raizOrientador = el('div', 'barra-orientador-lugar'); area.prepend(raizOrientador);
      orientador = montarBarraOrientador(raizOrientador, {
        rodada: rodadaAtual(servico.rodadas()),
        aoCarimbar: carimbar,
        aoAprovarCapitulo: () => { const c = capituloDe(estado.selecao); aviso(c && servico.aprovarCapitulo(c) ? 'Capítulo aprovado.' : 'Selecione um bloco dentro do capítulo.'); orientadorAviso(c ? 'Capítulo aprovado.' : 'Selecione um bloco dentro do capítulo.'); },
        aoDevolver: () => { baixarProjeto('devolucao.ndjson'); orientadorAviso('Devolução baixada: envie o arquivo ao aluno.'); },
      });
      const primeiro = rodadaAtual(servico.rodadas())?.alvos[0];
      const alvoId = primeiro ? (primeiro.tipo === 'bloco' ? primeiro.id : primeiro.id) : undefined;
      if (alvoId && estado.blocoPorId(alvoId)) setTimeout(() => revelar(alvoId), 50);
    }
    decorar(); desenhar();
  }
  function orientadorAviso(t: string) { raizOrientador?.setAttribute('data-aviso', t); const s = raizOrientador?.querySelector('.barra-orientador-recado'); if (s) { (s as HTMLElement).hidden = false; s.textContent = t; } }
  function alternar(abrir?: boolean) {
    painel.hidden = abrir === undefined ? !painel.hidden : !abrir;
    marcarGatilhos(!painel.hidden);
    if (!painel.hidden) { document.dispatchEvent(new CustomEvent('painel-flutuante:abrir', { detail: { id: 'fluxo' } })); desenhar(); (painel.querySelector('textarea,button') as HTMLElement | null)?.focus({ preventScroll: true }); }
  }
  botaoAbrir.addEventListener('click', () => alternar());
  painel.addEventListener('keydown', e => { if (e.key === 'Escape') { alternar(false); botaoAbrir.focus(); } });
  const digitando = () => { const a = document.activeElement; return !!a && painel.contains(a) && /^(TEXTAREA|INPUT|SELECT)$/.test(a.tagName); };
  const reagir = () => { decorar(); orientador?.atualizar({ rodada: rodadaAtual(servico.rodadas()) }); if (!painel.hidden && !gravando() && !digitando()) desenhar(); };
  document.addEventListener('artbook:documento-renderizado', reagir, { signal });
  document.addEventListener('click', e => { if (!painel.hidden && paginas.contains(e.target as Node)) setTimeout(() => { if (!gravando() && !digitando()) desenhar(); }, 0); }, { signal, capture: true });
  const desobservar = servico.observar(reagir);
  try { if (localStorage.getItem(CHAVE_ORIENTADOR) === 'sim') definirOrientador(true); } catch { /* começa fora do modo */ }
  decorar();
  return { alternar, definirOrientador, atualizar: reagir, get orientador() { return !!orientador; },
    destruir() { abort.abort(); desobservar(); aplicarModoOrientador(document.body, { ativo: false }); raizOrientador?.remove(); hlReg()?.delete('rodada-nova'); limparDeco(); painel.remove(); botaoAbrir.remove(); } };
}
