// O2.4/O2.5: HTML e ações puras dos alertas de redação e das métricas do documento.
// Sem DOM: o estado entra por parâmetro, para testar em Node. A fiação fica em
// `redacao-metricas.ts`.
import { analisarVicios, type AchadoVicio } from '../redacao/vicios.mts';
import { detectarCitacoesLongas, converterEmBlocoCitacao, type AchadoCitacaoLonga } from '../redacao/citacao-longa.mts';
import { analisarResumos } from '../analise/resumo.mts';
import { resumoPorCapitulo } from '../analise/capitulos.mts';
import { analisarSiglas, siglasSemDefinicao, gerarListaSiglas } from '../analise/siglas.mts';
import { mapaDeSimbolos, conflitosDeSimbolos, gerarListaSimbolos } from '../analise/simbolos.mts';
import type { BlocoAnalise } from '../analise/comum.mts';
import { esc } from '../esc.ts';

export interface BlocoMin extends BlocoAnalise { id: string; dados: Record<string, unknown> }

/** Pedaço do state.ts usado pelas ações (injetado, sem importar o state). */
export interface EstadoMin {
  blocks: BlocoMin[];
  updateDados(id: string, campo: string, valor: unknown): void;
  insertBlockAt(p: { indice: number; tipo: string; dados: Record<string, unknown>; semHistorico?: boolean }): string | null;
  checkpoint(): void;
}

const MAX_ITENS = 6;
const ROTULO: Record<AchadoVicio['tipo'], string> = {
  eco: 'Repetição', 'frase-longa': 'Frase longa', 'paragrafo-muro': 'Parágrafo longo', 'primeira-pessoa': '1ª pessoa',
};

export const trecho = (t: string, a: { inicio: number; fim: number }) => t.slice(a.inicio, a.fim).replace(/\s+/g, ' ').trim();
const corta = (s: string, n = 60) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/** Seção "Redação" do inspetor de parágrafo. `ligado=false` deixa só o interruptor. */
export function htmlAlertasRedacao(texto: string, opc: { ligado: boolean; impessoal: boolean }): string {
  const chave = `<label class="redacao-liga"><input type="checkbox" data-redacao-ligar${opc.ligado ? ' checked' : ''}> Alertas de redação</label>`;
  if (!opc.ligado) return `<div class="campo redacao-alertas" data-redacao-alertas="off">${chave}</div>`;
  const vicios = analisarVicios(texto, { impessoal: opc.impessoal });
  const longas = detectarCitacoesLongas(texto);
  const itens: string[] = [];
  for (const v of vicios.slice(0, MAX_ITENS)) {
    itens.push(`<li data-tipo="${v.tipo}"><b>${ROTULO[v.tipo]}</b> ${esc(v.mensagem)}</li>`);
  }
  if (vicios.length > MAX_ITENS) itens.push(`<li class="redacao-mais">+${vicios.length - MAX_ITENS} alerta(s)</li>`);
  longas.forEach((c, i) => itens.push(
    `<li data-tipo="citacao-longa"><b>Citação longa</b> ${c.palavras} palavras: “${esc(corta(c.texto))}” `
    + `<button type="button" data-redacao-citacao="${i}" title="Move para um bloco de citação recuado (NBR 10520)">Converter em bloco</button></li>`));
  const corpo = itens.length ? `<ul class="redacao-lista">${itens.join('')}</ul>` : '<p class="ajuda">Nenhum alerta neste parágrafo.</p>';
  return `<div class="campo redacao-alertas" data-redacao-alertas="on">${chave}${corpo}`
    + '<button type="button" class="redacao-conectivos" data-redacao-paleta title="Alt+J no texto da folha">Conectivos…</button></div>';
}

export type ResultadoConversao = { ok: true; citacaoId: string } | { ok: false; motivo: string };

/** Converte a citação longa nº `indice` do parágrafo em bloco `citacao` logo abaixo. */
export function converterCitacaoLonga(estado: EstadoMin, blocoId: string, indice: number): ResultadoConversao {
  const i = estado.blocks.findIndex((b) => b.id === blocoId);
  if (i < 0 || estado.blocks[i].tipo !== 'paragrafo') return { ok: false, motivo: 'bloco não é um parágrafo' };
  const texto = String(estado.blocks[i].dados.texto ?? '');
  const achado: AchadoCitacaoLonga | undefined = detectarCitacoesLongas(texto)[indice];
  if (!achado) return { ok: false, motivo: 'citação não encontrada (o texto mudou)' };
  const conv = converterEmBlocoCitacao(texto, achado);
  const iniPar = achado.inicio - conv.antes.length;
  const fimRel = texto.slice(achado.fim).search(/\n\s*\n/);
  const fimPar = fimRel < 0 ? texto.length : achado.fim + fimRel;
  const prefixo = texto.slice(0, iniPar);
  const sufixo = texto.slice(fimPar).replace(/^\s+/, '');
  const novoTexto = (prefixo + conv.restante).trim();
  estado.checkpoint();
  const idCit = estado.insertBlockAt({ indice: i + 1, tipo: 'citacao', dados: { ...conv.bloco.dados }, semHistorico: true });
  if (!idCit) return { ok: false, motivo: 'não foi possível inserir o bloco' };
  if (sufixo) estado.insertBlockAt({ indice: i + 2, tipo: 'paragrafo', dados: { texto: sufixo }, semHistorico: true });
  estado.updateDados(blocoId, 'texto', novoTexto);
  return { ok: true, citacaoId: idCit };
}

// ---------------------------------------------------------------- métricas

const ehPretextual = (b: BlocoAnalise) => /^pretextuais-/.test(b.tipo);

/** Linhas "CÓDIGO — descrição" (mesma separação do `state.ts`: travessão ou " - "). */
function descricoesDe(texto: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  for (const l of String(texto ?? '').split(/\r?\n/)) {
    const [codigo, ...resto] = l.split(/\s*[—–]\s*|\s+-\s+/u);
    const desc = resto.join(' — ').trim();
    if (codigo?.trim() && desc) out[codigo.trim()] = desc;
  }
  return out;
}

/** Resumo por capítulo do bloco `capitulo` selecionado (linha do inspetor-stats). */
export function htmlResumoDoCapitulo(b: BlocoAnalise, blocos: readonly BlocoAnalise[]): string {
  const c = resumoPorCapitulo(blocos).find((x) => x.blocoId === b.id);
  if (!c) return '';
  return `<div class="inspetor-stats inspetor-stats-capitulo" role="region" aria-label="Resumo do capítulo">`
    + `<div><strong>${c.palavras}</strong><span>palavras</span></div>`
    + `<div><strong>~${c.paginas}</strong><span>páginas</span></div>`
    + `<div><strong>${c.percentualPalavras}%</strong><span>do texto</span></div></div>`;
}

/** Métricas do bloco pré-textual: faixa do Resumo/Abstract, siglas e símbolos. */
export function htmlMetricasPretextual(b: BlocoAnalise, blocos: readonly BlocoAnalise[]): string {
  if (!ehPretextual(b)) return '';
  // TG ITA: resumo, siglas e símbolos moram no mapa de páginas e nas subtelas do inspetor.
  if (b.tipo === 'pretextuais-ita') return '';
  const partes: string[] = [];
  for (const r of analisarResumos([b])) {
    partes.push(`<p class="metrica-resumo" data-status="${r.status}">${esc(r.mensagem)}</p>`);
  }
  const todas = analisarSiglas(blocos);
  const sem = siglasSemDefinicao(blocos);
  const conf = conflitosDeSimbolos(blocos);
  const nSim = mapaDeSimbolos(blocos).length;
  const linhas: string[] = [];
  if (todas.length) {
    linhas.push(`<p>${todas.length} sigla(s) no texto${sem.length ? `; <b>sem definição na 1ª ocorrência:</b> ${esc(sem.slice(0, 8).map((s) => s.sigla).join(', '))}${sem.length > 8 ? '…' : ''}` : ''}.</p>`);
  }
  if (conf.length) {
    linhas.push(`<p class="metrica-aviso">Símbolos possivelmente conflitantes: ${esc(conf.slice(0, 6).map((c) => `${c.simbolo} (caps. ${c.capitulos.join(', ')})`).join('; '))}.</p>`);
  }
  const botoes = `<div class="metrica-acoes">`
    + (todas.length && 'siglas' in (b.dados ?? {}) ? '<button type="button" data-metrica-acao="siglas">Gerar Lista de Siglas</button>' : '')
    + (nSim && 'simbolos' in (b.dados ?? {}) ? '<button type="button" data-metrica-acao="simbolos">Gerar Lista de Símbolos</button>' : '')
    + '</div>';
  if (!partes.length && !linhas.length) return '';
  return `<div class="campo metricas-documento">${partes.join('')}${linhas.join('')}${botoes.includes('<button') ? botoes : ''}</div>`;
}

export type ResultadoLista = { ok: true; texto: string } | { ok: false; motivo: string };

/** Texto da lista a gerar; mantém descrições já digitadas à mão (linhas "X — descrição"). */
export function listaGerada(tipo: 'siglas' | 'simbolos', blocos: readonly BlocoAnalise[], atual: unknown): string {
  const manual = descricoesDe(atual);
  const limpo: Record<string, string> = {};
  for (const [k, v] of Object.entries(manual)) limpo[tipo === 'simbolos' ? k.replace(/^\$|\$$/g, '') : k] = v;
  const gerado = tipo === 'siglas'
    ? gerarListaSiglas(analisarSiglas(blocos), limpo)
    : gerarListaSimbolos(mapaDeSimbolos(blocos), limpo);
  const linhas = gerado.split('\n').filter((l) => l.trim());
  const codigoDe = (l: string) => (l.split(/\s*[—–]\s*|\s+-\s+/u)[0] ?? '').trim().replace(/^\$|\$$/g, '');
  const presentes = new Set(linhas.map(codigoDe));
  // Entradas digitadas à mão que não aparecem no texto (ex.: sigla só da tabela) NÃO são descartadas.
  for (const l of String(atual ?? '').split(/\r?\n/)) {
    const c = codigoDe(l);
    if (c && !presentes.has(c) && /[—–]|\s-\s/u.test(l)) { linhas.push(l.trim()); presentes.add(c); }
  }
  if (tipo === 'siglas') linhas.sort((a, b) => codigoDe(a).localeCompare(codigoDe(b), 'pt-BR'));
  else linhas.sort((a, b) => { const k = (l: string) => { const c = codigoDe(l); return c.startsWith('\\') ? `\uffff${c}` : c; }; return k(a).localeCompare(k(b), 'en', { sensitivity: 'variant' }); });
  return linhas.join('\n');
}

/**
 * Grava a lista no campo do bloco. Campo já preenchido e diferente exige
 * `confirmar(...)` → true; sem confirmação, não toca em nada.
 */
export function aplicarLista(
  estado: EstadoMin, blocoId: string, tipo: 'siglas' | 'simbolos',
  confirmar: (mensagem: string) => boolean,
): ResultadoLista {
  const b = estado.blocks.find((x) => x.id === blocoId);
  if (!b || !ehPretextual(b)) return { ok: false, motivo: 'bloco pré-textual não encontrado' };
  const atual = String(b.dados[tipo] ?? '');
  const texto = listaGerada(tipo, estado.blocks, atual);
  if (!texto.trim()) return { ok: false, motivo: 'nada para listar' };
  if (texto === atual) return { ok: true, texto };
  if (atual.trim() && !confirmar(`O campo já tem texto. Substituir pela lista gerada? (as descrições que você digitou são mantidas)`)) {
    return { ok: false, motivo: 'cancelado' };
  }
  estado.checkpoint();
  estado.updateDados(blocoId, tipo, texto);
  const flag = tipo === 'siglas' ? 'temSiglas' : 'temSimbolos';
  if (flag in b.dados && b.dados[flag] !== true) estado.updateDados(blocoId, flag, true);
  return { ok: true, texto };
}
