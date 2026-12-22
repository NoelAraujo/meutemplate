// Fiação de O2.4/O2.5: alertas de redação, citação longa → bloco, paleta de
// conectivos (Alt+J) e métricas (resumo, capítulo, siglas, símbolos) no inspetor.
// A lógica pura mora em `redacao-metricas.mts`; aqui só há DOM e estado real.
import * as st from '../state.ts';
import { catalogoPadrao } from '../perfis/documento.mts';
import { perfilEhImpessoal } from '../redacao/vicios.mts';
import { CATEGORIAS_CONECTIVOS, detectarConectivos, type CategoriaConectivo } from '../redacao/conectivos.mts';
import { esc } from '../esc.ts';
import { mapaDoPerfil } from './inspetor-mapas.mts';
import {
  aplicarLista, converterCitacaoLonga, htmlAlertasRedacao, htmlMetricasPretextual, htmlResumoDoCapitulo,
  type BlocoMin, type EstadoMin,
} from './redacao-metricas.mts';

const CHAVE_ALERTAS = 'meutemplate:alertas-redacao';

function alertasLigados(): boolean {
  try { return localStorage.getItem(CHAVE_ALERTAS) !== 'off'; } catch { return true; }
}
function definirAlertas(ligado: boolean): void {
  try { localStorage.setItem(CHAVE_ALERTAS, ligado ? 'on' : 'off'); } catch { /* sem armazenamento */ }
}
function perfilImpessoal(): boolean {
  const id = document.documentElement.dataset.perfilDocumento || st.doc.estilo?.id || '';
  return perfilEhImpessoal(catalogoPadrao.find((p) => p.id === id) ?? null);
}
const estadoMin = (): EstadoMin => ({
  get blocks() { return st.doc.blocks as unknown as BlocoMin[]; },
  updateDados: (id, campo, valor) => { st.updateDados(id, campo, valor); },
  insertBlockAt: (p) => st.insertBlockAt(p),
  checkpoint: () => st.checkpoint(),
});

/** HTML extra do inspetor para o bloco selecionado (vazio quando não se aplica). */
export function htmlRedacaoMetricas(b: { id: string; tipo: string; dados: Record<string, unknown> }): string {
  const blocos = st.doc.blocks as unknown as BlocoMin[];
  if (b.tipo === 'paragrafo') {
    return htmlAlertasRedacao(String(b.dados.texto ?? ''), { ligado: alertasLigados(), impessoal: perfilImpessoal() });
  }
  if (b.tipo === 'capitulo') return htmlResumoDoCapitulo(b, blocos);
  if (/^pretextuais-/.test(b.tipo)) {
    // Com mapa das páginas, resumo/siglas/símbolos já aparecem no mapa e nas subtelas.
    if (mapaDoPerfil(document.documentElement.dataset.perfilDocumento ?? '')) return '';
    return htmlMetricasPretextual(b, blocos);
  }
  return '';
}

// ------------------------------------------------------------ paleta de conectivos

let paleta: HTMLElement | null = null;
function fecharPaleta(): void { paleta?.remove(); paleta = null; }

function inserirNoCursor(texto: string): void {
  // execCommand mantém o desfazer nativo e dispara `input`, que o editor já escuta.
  document.execCommand('insertText', false, texto);
}

function abrirPaleta(ancora: DOMRect, campo: HTMLElement): void {
  fecharPaleta();
  const usados = detectarConectivos(campo.textContent ?? '').map((c) => c.conectivo);
  const el = document.createElement('div');
  el.className = 'paleta-conectivos'; el.setAttribute('role', 'menu'); el.setAttribute('aria-label', 'Conectivos');
  const cats = Object.entries(CATEGORIAS_CONECTIVOS) as Array<[CategoriaConectivo, { nome: string; conectivos: readonly string[] }]>;
  el.innerHTML = cats.map(([, c]) => `<div class="paleta-grupo"><span>${esc(c.nome)}</span>`
    + c.conectivos.map((t) => `<button type="button" role="menuitem" data-conectivo="${esc(t)}"${usados.includes(t) ? ' class="usado" title="já usado neste texto"' : ''}>${esc(t)}</button>`).join('')
    + '</div>').join('');
  document.body.append(el);
  const w = el.offsetWidth; const h = el.offsetHeight;
  const esq = Math.min(Math.max(8, ancora.left), window.innerWidth - w - 8);
  const abaixo = ancora.bottom + 6 + h <= window.innerHeight;
  el.style.left = `${esq}px`;
  el.style.top = `${abaixo ? ancora.bottom + 6 : Math.max(8, ancora.top - h - 6)}px`;
  // Não segura o foco: o cursor continua no texto da folha.
  el.addEventListener('mousedown', (e) => e.preventDefault());
  el.addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLElement>('[data-conectivo]');
    if (!b) return;
    campo.focus();
    inserirNoCursor(`${b.dataset.conectivo} `);
    fecharPaleta();
  });
  paleta = el;
}

function pedirPaleta(paginas: HTMLElement): void {
  const sel = window.getSelection();
  const base = sel?.rangeCount ? sel.getRangeAt(0) : null;
  const no = base ? (base.startContainer instanceof Element ? base.startContainer : base.startContainer.parentElement) : null;
  const campo = no?.closest<HTMLElement>('[data-campo][contenteditable="true"]') ?? null;
  if (!base || !campo || !paginas.contains(campo)) return;
  const r = base.getBoundingClientRect();
  const ancora = r.width || r.height ? r : campo.getBoundingClientRect();
  abrirPaleta(ancora, campo);
}

// ------------------------------------------------------------ fiação

export function ligarRedacaoMetricas(
  { elInspetor, paginas, redesenhar }: { elInspetor: HTMLElement; paginas: HTMLElement; redesenhar: (o?: { inspetor?: boolean }) => void },
): void {
  const refazer = () => { st.salvar(); redesenhar({ inspetor: true }); };

  elInspetor.addEventListener('change', (e) => {
    const alvo = e.target instanceof Element ? e.target.closest<HTMLInputElement>('[data-redacao-ligar]') : null;
    if (!alvo) return;
    definirAlertas(alvo.checked);
    redesenhar({ inspetor: true });
  });

  elInspetor.addEventListener('click', (e) => {
    const alvo = e.target instanceof Element ? e.target : null;
    if (!alvo) return;
    const citacao = alvo.closest<HTMLElement>('[data-redacao-citacao]');
    if (citacao && st.selecao) {
      const r = converterCitacaoLonga(estadoMin(), st.selecao, Number(citacao.dataset.redacaoCitacao));
      if (r.ok) refazer(); else window.alert(`Não foi possível converter: ${r.motivo}.`);
      return;
    }
    if (alvo.closest('[data-redacao-paleta]')) {
      const campo = paginas.querySelector<HTMLElement>(`[data-id="${CSS.escape(st.selecao ?? '')}"][data-campo="texto"]`);
      if (campo) abrirPaleta(alvo.closest('[data-redacao-paleta]')!.getBoundingClientRect(), campo);
      return;
    }
    const metrica = alvo.closest<HTMLElement>('[data-metrica-acao]');
    if (metrica && st.selecao) {
      const tipo = metrica.dataset.metricaAcao === 'simbolos' ? 'simbolos' : 'siglas';
      const r = aplicarLista(estadoMin(), st.selecao, tipo, (m) => window.confirm(m));
      if (r.ok) refazer(); else if (r.motivo !== 'cancelado') window.alert(`Lista não gerada: ${r.motivo}.`);
    }
  });

  // O botão da paleta não pode roubar a seleção do texto.
  elInspetor.addEventListener('mousedown', (e) => {
    if ((e.target as Element | null)?.closest('[data-redacao-paleta]')) e.preventDefault();
  });

  // Atalho discreto: Alt+J dentro do texto da folha; Esc/rolagem/clique fora fecham.
  document.addEventListener('keydown', (e) => {
    if (e.altKey && !e.ctrlKey && !e.metaKey && e.code === 'KeyJ') { e.preventDefault(); pedirPaleta(paginas); }
    else if (e.key === 'Escape' && paleta) fecharPaleta();
  });
  document.addEventListener('mousedown', (e) => { if (paleta && !paleta.contains(e.target as Node)) fecharPaleta(); });
  window.addEventListener('resize', fecharPaleta);
  document.addEventListener('scroll', fecharPaleta, true);

  // Alertas acompanham a digitação sem redesenhar o painel (e sem roubar o foco).
  let pendente = 0;
  document.addEventListener('input', (e) => {
    if (!(e.target instanceof Element) || !paginas.contains(e.target)) return;
    clearTimeout(pendente);
    pendente = window.setTimeout(() => {
      const b = st.blocoPorId(st.selecao);
      const cartao = elInspetor.querySelector<HTMLElement>('.redacao-alertas');
      if (!b || b.tipo !== 'paragrafo' || !cartao || cartao.dataset.redacaoAlertas !== 'on') return;
      if (cartao.contains(document.activeElement)) return;
      cartao.outerHTML = htmlAlertasRedacao(String(b.dados.texto ?? ''), { ligado: true, impessoal: perfilImpessoal() });
    }, 600);
  });
}
