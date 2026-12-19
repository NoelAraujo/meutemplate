// filepath: web/src/matematica.ts
// ============================================================================
// EQUAÇÕES — `$x=3$` no meio do texto e `$$x=3$$` em linha própria.
//
// Duas peças, com papéis bem separados:
//
// 1. DESENHO (estático). `convertLatexToMarkup()` do MathLive devolve HTML com
//    as fontes KaTeX já posicionadas. É o que vai para a folha e para o
//    medidor do paginador: sem componente, sem sombra, sem JavaScript rodando
//    dentro de cada equação — a página continua sendo papel.
//
// 2. EDIÇÃO (interativa). Ao clicar numa equação abre um `<math-field>`, o
//    editor do MathLive, num painel flutuante. Ao concluir, o LaTeX volta para
//    a marcação do bloco (`$...$` ou `$$...$$`) e a folha é redesenhada.
//
// O MathLive é vendorizado em `vendor/mathlive/` (MIT, versão 0.110.0): o
// editor não depende de CDN para abrir. Só o `.mjs`, o CSS estático e as
// fontes; os sons ficam de fora (`soundsDirectory = null`).
//
// Ele pesa mais que todos os blocos somados, então vem num chunk próprio
// (`prepararMatematica`). O desenho continua SÍNCRONO para quem pagina: quem
// abre um documento com equação espera a carga antes (`documentoTemMatematica`);
// se uma equação surgir antes dela, sai o LaTeX cru e `aoCarregarMatematica`
// avisa a hora de redesenhar.
//
// A regra que decide o que é equação mora em `RE_MATEMATICA`, usada pelo
// parser (`inline.ts`) e por quem troca a equação (`trocarMatematica`) — uma
// verdade só, senão o índice da equação clicada apontaria para outra.
// ============================================================================

import * as st from './state.ts';
import { esc } from './esc.ts';
import { TIPO_BLOCO } from './constants.ts';
import { escaparSeletor } from './ui/seletores.mts';
import {
  acaoDoEvento, avisarMudancaDeEquacao, figuraDaAcao, htmlDoControle, opcoesPara, tipoEscolhido,
} from './ui/figura-controles.mts';
import type { CargaFigura, FiguraPersistida } from './ui/figura-controles.mts';

interface OpcoesMatematica {
  exibicao?: boolean;
  bloco?: boolean;
  atributos?: string;
  numero?: string;
}

interface BlocoEquacao {
  id: string;
  tipo: string;
  dados: Record<string, unknown> & { latex?: string; figura?: FiguraPersistida };
}

interface AlvoMatematico {
  id: string | null;
  campo: string;
  indice: number | null;
  tex: string;
  exibicao: boolean;
  /** Fórmula de projeto importado: a peça da folha e a aparição a que ela pertence. */
  peca?: string;
  chave?: string;
}

interface CampoMath extends HTMLElement {
  value: string;
  position: number;
  lastOffset: number;
  executeCommand(comando: string): void;
}

interface EquacaoRenderizada extends HTMLElement {
  dataset: DOMStringMap & { id?: string; campo?: string; mat?: string; tex?: string };
}

function elementoObrigatorio<T extends Element>(id: string): T {
  const elemento = document.getElementById(id);
  if (!elemento) throw new Error(`Elemento obrigatório #${id} não encontrado`);
  return elemento as unknown as T;
}

function blocoPorId(id: string): BlocoEquacao | null {
  return st.blocoPorId(id) as BlocoEquacao | null;
}

// ---------------------------------------------------------------------------
// Configuração do MathLive
// ---------------------------------------------------------------------------
type MotorMathlive = typeof import('../vendor/mathlive/mathlive.mjs');
let motor: MotorMathlive | null = null;
let carga: Promise<void> | null = null;
let desenhouSemMotor = false;
const aoCarregar = new Set<() => void>();

function configurar({ MathfieldElement }: MotorMathlive): void {
  // `fontsDirectory` é relativo à PÁGINA (o app é servido da raiz de web/).
  MathfieldElement.fontsDirectory = 'vendor/mathlive/fonts';
  MathfieldElement.soundsDirectory = null;          // não usamos os .wav
  (MathfieldElement as typeof MathfieldElement & { mathVirtualKeyboardPolicy: string }).mathVirtualKeyboardPolicy = 'manual';
  MathfieldElement.plonkSound = null;
}

/**
 * Baixa o MathLive e as fontes do desenho. Idempotente; uma falha (rede) não
 * fica guardada, a próxima chamada tenta de novo.
 */
export function prepararMatematica(): Promise<void> {
  return carga ||= (async () => {
    const [modulo] = await Promise.all([
      import('../vendor/mathlive/mathlive.mjs'),
      // Sem as fontes a equação seria MEDIDA com a de fallback.
      ...(typeof document !== 'undefined' && document.fonts
        ? FONTES_MATEMATICAS.map((f) => document.fonts.load(f).catch(() => {})) : []),
    ]);
    configurar(modulo);
    motor = modulo;
    if (!desenhouSemMotor) return;
    desenhouSemMotor = false;
    for (const avisar of aoCarregar) avisar();
  })().catch((erro: unknown) => { carga = null; throw erro; });
}

/** Chamado quando o MathLive chega DEPOIS de alguma equação ter saído crua. */
export function aoCarregarMatematica(avisar: () => void): void { aoCarregar.add(avisar); }

/**
 * O documento pode ter equação? Na dúvida responde sim: o custo de errar para
 * mais é esperar um download; para menos, é a folha repaginar à vista.
 */
export function documentoTemMatematica(doc: unknown): boolean {
  const texto = JSON.stringify(doc) ?? '';
  return texto.includes('$') || texto.includes(`"tipo":"${TIPO_BLOCO.EQUACAO}"`)
    || /"(?:equacaoLatex|latex)":"[^"]/.test(texto);   // figuras da prancha, inclusive a antiga
}

/** Famílias que o desenho estático usa — carregadas junto com o MathLive. */
const FONTES_MATEMATICAS = [
  '1em KaTeX_Main', 'italic 1em KaTeX_Main', 'bold 1em KaTeX_Main',
  'italic 1em KaTeX_Math', 'bold italic 1em KaTeX_Math',
  '1em KaTeX_Size1', '1em KaTeX_Size2', '1em KaTeX_Size3', '1em KaTeX_Size4',
  '1em KaTeX_AMS', '1em KaTeX_Caligraphic',
];

/**
 * A regra das equações. `$$...$$` vem primeiro para não ser lido como dois
 * `$...$` vazios. O `$` solto, sem par, continua sendo texto (o parser do
 * `inline.ts` só consome quando acha o fechamento).
 */
export const RE_MATEMATICA = /\$\$([\s\S]+?)\$\$|\$([^$\n]+?)\$/;

/** Mesma regra, global, para varrer todas as equações de um texto. */
export const RE_MATEMATICA_G = new RegExp(RE_MATEMATICA.source, 'g');

/**
 * `convertLatexToMarkup` é puro e é o item mais caro de repaginar um documento
 * com muitas equações (cada render recompunha todas). Guarda o HTML por
 * (modo, LaTeX); só o resultado do motor entra, nunca o texto cru do fallback.
 */
const marcacaoGuardada = new Map<string, string>();
const LIMITE_MARCACOES = 3000;

function marcacaoDoMotor(tex: string, exibicao: boolean): string {
  const chave = `${exibicao ? 'd' : 'i'}|${tex}`;
  const guardada = marcacaoGuardada.get(chave);
  if (guardada !== undefined) return guardada;
  const corpo = motor!.convertLatexToMarkup(tex, { displayMode: exibicao });
  if (marcacaoGuardada.size >= LIMITE_MARCACOES) marcacaoGuardada.delete(marcacaoGuardada.keys().next().value as string);
  marcacaoGuardada.set(chave, corpo);
  return corpo;
}

/**
 * HTML estático de uma equação, já com os data-* que ligam o desenho ao
 * bloco (para o editor saber QUAL equação foi clicada).
 *
 * @param {string} tex      LaTeX
 * @param {object} opcoes
 * @param {boolean} opcoes.exibicao  `$$...$$` (centralizada)
 * @param {boolean} opcoes.bloco     elemento de bloco próprio (fatia), e não
 *                                   uma caixa dentro do parágrafo
 * @param {string} opcoes.atributos  data-id/data-campo/data-mat do dono
 * @param {string} opcoes.numero     número da equação (só em bloco); sai à
 *                                   direita, como o `\begin{equation}` do LaTeX
 */
export function htmlMatematica(tex: string, { exibicao = false, bloco = false, atributos = '', numero = '' }: OpcoesMatematica = {}) {
  let corpo: string;
  if (motor) corpo = marcacaoDoMotor(String(tex ?? ''), !!exibicao);
  else {
    corpo = esc(tex);
    desenhouSemMotor = true;
    prepararMatematica().catch(() => { /* fica o LaTeX cru; o próximo desenho tenta de novo */ });
  }
  const tag = bloco ? 'div' : 'span';
  let classe = bloco ? 'mat-bloco' : (exibicao ? 'mat mat-exibicao' : 'mat');
  const num = (bloco && numero) ? `<span class="mat-num">(${esc(numero)})</span>` : '';
  if (num) classe += ' mat-numerada';
  return `<${tag} class="${classe}" data-tex="${esc(tex)}" contenteditable="false"${atributos}>${corpo}${num}</${tag}>`;
}

/**
 * Troca a `indice`-ésima equação de um texto marcado. Devolve o texto novo.
 * A ordem de varredura é a mesma do parser (`inline.ts`), então o índice que
 * veio no `data-mat` do desenho aponta para a equação certa.
 */
export function trocarMatematica(marcado: string, indice: number, novoLatex: string): string {
  const re = new RegExp(RE_MATEMATICA.source, 'g');
  let i = 0;
  let ultimo = 0;
  let saida = '';
  let achou = false;
  let m;
  while ((m = re.exec(marcado)) !== null) {
    if (i === indice) {
      const exibicao = m[1] !== undefined;
      saida += marcado.slice(ultimo, m.index) + (exibicao ? `$$${novoLatex}$$` : `$${novoLatex}$`);
      ultimo = m.index + m[0].length;
      achou = true;
    }
    i += 1;
  }
  return achou ? saida + marcado.slice(ultimo) : marcado;
}

/** Quantas equações tem um texto (usado nos testes e no resumo do bloco). */
export function contarMatematica(texto: string): number {
  return [...String(texto ?? '').matchAll(RE_MATEMATICA_G)].length;
}

// ---------------------------------------------------------------------------
// O editor flutuante
// ---------------------------------------------------------------------------

/**
 * Liga o editor de equações à folha.
 *
 * O painel guarda só os DADOS do alvo (bloco, campo, índice) e o retângulo
 * onde a equação estava: o clique também seleciona o bloco, o que redesenha as
 * páginas e destrói o elemento clicado. Guardar o retângulo no `pointerdown`
 * (fase de captura, antes de qualquer redesenho) é o que mantém o painel no
 * lugar certo.
 *
 * @param {object} opcoes
 * @param {HTMLElement} opcoes.paginas contêiner das folhas
 * @param {() => void} opcoes.redesenhar repagina e desenha
 * @param {(id:string) => void} opcoes.aoSelecionar seleciona o bloco dono
 * @param {(mensagem:string) => void} opcoes.aoFalhar o MathLive não baixou
 * @returns {{fechar:Function, aberto:Function}}
 */
/** Fórmulas cujo LaTeX não mora no bloco, e sim nos arquivos de um projeto importado. */
export interface FonteDeFormulas {
  /** O LaTeX da fórmula dona desta peça da folha, ou `null` (quem responde já explicou por quê). */
  abrir(peca: string): string | null;
  gravar(peca: string, tex: string): void;
}

export function criarEditorMatematico({ paginas, redesenhar, aoSelecionar, aoFalhar }: {
  paginas: HTMLElement;
  redesenhar: () => void;
  aoSelecionar?: (id: string | undefined) => void;
  aoFalhar?: (mensagem: string) => void;
}): { fechar: (gravar?: boolean) => void; aberto: () => boolean; reancorar: () => void; abrirBloco: (id: string) => void; ligarFonte: (fonte: FonteDeFormulas) => void } {
  const painel = elementoObrigatorio<HTMLElement>('mat-painel');
  const campo = elementoObrigatorio<CampoMath>('mat-campo');
  const lixeira = elementoObrigatorio<HTMLElement>('mat-remover');
  const elFigura = document.getElementById('mat-figura');
  let alvo: AlvoMatematico | null = null;
  let rascunho = '';
  let fonte: FonteDeFormulas | null = null;
  let retangulo: DOMRect | null = null;

  // --- figura da equação (Plotly) ------------------------------------------
  // Só o BLOCO Equação oferece figura: `indice !== null` quer dizer `$...$` ou
  // `$$...$$` dentro de um texto, e aí o controle nem aparece. O HTML e a
  // leitura do evento vêm do MESMO módulo que o painel direito usa.
  let cargaFigura: CargaFigura = { estado: 'carregando' };
  let latexDaCarga: string | null = null;

  function alvoDeFigura() {
    if (!alvo?.id || alvo.indice !== null) return null;
    const b = blocoPorId(alvo.id);
    return b && b.tipo === TIPO_BLOCO.EQUACAO ? b : null;
  }

  function pintarFigura() {
    const b = alvoDeFigura();
    if (!elFigura) return;
    if (!b) { elFigura.hidden = true; elFigura.innerHTML = ''; return; }
    // No MathLive, uma equação sem opções de gráfico não precisa de aviso.
    if (cargaFigura.estado === 'pronto' && !cargaFigura.opcoes?.length
        && String(b.dados.latex ?? '').trim()) {
      elFigura.hidden = true;
      elFigura.innerHTML = '';
      return;
    }
    elFigura.hidden = false;
    elFigura.innerHTML = htmlDoControle({
      figura: b.dados.figura,
      latex: b.dados.latex,
      carga: cargaFigura,
    });
    // A caixa da figura muda a ALTURA do painel: reposiciona para não cobrir
    // a figura da folha quando os controles terminam de carregar.
    reancorar();
  }

  function carregarFigura() {
    const b = alvoDeFigura();
    if (!b) return;
    const latex = String(b.dados.latex ?? '').trim();
    if (latexDaCarga === latex) return;      // já buscado (ou buscando) este LaTeX
    latexDaCarga = latex;
    cargaFigura = { estado: 'carregando' };
    pintarFigura();
    opcoesPara(latex).then((resultado) => {
      // A equação pode ter mudado (ou o painel fechado) enquanto o motor vinha.
      if (latexDaCarga !== latex || !alvoDeFigura()) return;
      cargaFigura = resultado.erro
        ? { estado: 'erro', mensagem: resultado.erro }
        : { estado: 'pronto', opcoes: resultado.opcoes, motivo: resultado.motivo };
      pintarFigura();
    });
  }

  function aplicarFigura(evento: Event) {
    const acao = acaoDoEvento(evento);
    const b = alvoDeFigura();
    if (!acao || !b) return;
    const decisao = figuraDaAcao({
      acao: acao.acao,
      altura: acao.altura,
      tipo: tipoEscolhido(elFigura),
      figura: b.dados.figura,
      chave: acao.chave,
      valor: acao.valor,
      candidate: (cargaFigura.estado === 'pronto' ? cargaFigura.opcoes : undefined)
        ?.find((opcao) => opcao.id === b.dados.figura?.tipo)?.candidate ?? null,
    });
    if (!decisao.mudou) return;
    st.checkpoint();
    st.updateDados(b.id, 'figura', decisao.figura);
    redesenhar();
    // Uma configuração não remonta a caixa (o controle já mostra o novo valor, e
    // remontar tiraria o foco de quem alterna caixinhas); gerar, trocar de tipo,
    // remover e mudar a altura remontam.
    if (decisao.repintar) pintarFigura();
    // O painel direito mostra a MESMA figura: sem o aviso ele ficaria com o
    // botão velho ("Gerar figura" com a figura já na folha).
    avisarMudancaDeEquacao();
  }

  elFigura?.addEventListener('click', aplicarFigura);
  elFigura?.addEventListener('change', aplicarFigura);

  function posicionar(r: DOMRect) {
    const largura = painel.offsetWidth || 420;
    const altura = painel.offsetHeight || 180;
    // Coordenadas de CONTEÚDO de .area (o painel é absolute dentro dela):
    // assim a caixa gruda na equação e a rolagem leva as duas juntas.
    // **Sem clamp na janela** — é o que prendia o painel no canto ao rolar.
    const area = paginas.closest<HTMLElement>('.area') ?? painel.parentElement;
    const ar = area?.getBoundingClientRect() ?? { left: 0, top: 0, right: window.innerWidth };
    const deslX = area?.scrollLeft ?? 0;
    const deslY = area?.scrollTop ?? 0;
    // Preferir a LATERAL: a figura gerada cresce para baixo a partir da equação.
    const espacoDireita = ar.right - r.right - 12;
    const espacoEsquerda = r.left - ar.left - 12;
    let xVis: number;
    let yVis: number;
    if (espacoDireita >= largura + 12) {
      xVis = r.right + 12;
      yVis = r.top;
    } else if (espacoEsquerda >= largura + 12) {
      xVis = r.left - largura - 12;
      yVis = r.top;
    } else {
      xVis = r.left + r.width / 2 - largura / 2;
      yVis = r.top - altura - 10 < ar.top ? r.bottom + 10 : r.top - altura - 10;
    }
    // Na largura, cabe no CONTEÚDO da área (com o código aberto ela é estreita). Não depende da
    // rolagem, então não prega o painel em lugar nenhum.
    const largo = Math.max(area?.clientWidth ?? 0, paginas.offsetLeft + paginas.offsetWidth);
    const xConteudo = Math.max(8, Math.min(xVis - ar.left + deslX, largo - largura - 8));
    painel.style.left = `${Math.round(xConteudo)}px`;
    painel.style.top = `${Math.round(yVis - ar.top + deslY)}px`;
  }

  /** Todas as peças da mesma aparição da fórmula: a folha compilada a desenha em pedaços. */
  const partesDaFormula = (chave: string) => [...paginas.querySelectorAll<HTMLElement>(`[data-formula-latex="${escaparSeletor(chave)}"]`)];
  function caixaDaFormula(chave: string): DOMRect | null {
    const caixas = partesDaFormula(chave).map((el) => el.getBoundingClientRect());
    if (!caixas.length) return null;
    const x = Math.min(...caixas.map((c) => c.left));
    const y = Math.min(...caixas.map((c) => c.top));
    return new DOMRect(x, y, Math.max(...caixas.map((c) => c.right)) - x, Math.max(...caixas.map((c) => c.bottom)) - y);
  }
  function abrirDaFonte(peca: string, chave: string) {
    if (!motor) {
      prepararMatematica().then(() => abrirDaFonte(peca, chave)).catch(() => aoFalhar?.('Não foi possível carregar o editor de equações. Confira a conexão e tente de novo.'));
      return;
    }
    const tex = fonte?.abrir(peca);
    const caixa = caixaDaFormula(chave);
    if (tex === null || tex === undefined || !caixa) return;
    campo.value = tex;
    // O MathLive reescreve o que lê (espaços, chaves): só conta como edição o que a pessoa mudar depois disso.
    rascunho = campo.value;
    alvo = { id: null, campo: '', indice: null, tex: rascunho, exibicao: false, peca, chave };
    try { campo.position = campo.lastOffset; } catch { /* versão sem position */ }
    lixeira.hidden = true;
    painel.classList.remove('mat-painel-fora');
    painel.hidden = false;
    pintarFigura();
    posicionar(caixa);
    campo.focus();
  }

  function abrir(el: EquacaoRenderizada, r: DOMRect) {
    if (alvo?.peca) fechar(true);
    // Antes da carga o <math-field> é um elemento qualquer: `campo.value = …`
    // criaria uma propriedade solta que esconderia a do componente.
    if (!motor) {
      prepararMatematica().then(() => abrir(el, r)).catch(() => aoFalhar?.('Não foi possível carregar o editor de equações. Confira a conexão e tente de novo.'));
      return;
    }
    alvo = {
      id: el.dataset.id || null,
      campo: el.dataset.campo || '',
      indice: el.dataset.mat === undefined || el.dataset.mat === '' ? null : Number(el.dataset.mat),
      tex: el.dataset.tex || '',
      exibicao: el.classList.contains('mat-bloco') || el.classList.contains('mat-exibicao'),
    };
    rascunho = alvo.tex;
    campo.value = alvo.tex;
    // Cursor no FIM, sem seleção: digitar um comando (`\beta`) com o texto
    // selecionado faz o MathLive engolir a barra invertida.
    try { campo.position = campo.lastOffset; } catch { /* versão sem position */ }
    // Equações de subfiguras editam um campo aninhado; a lixeira do editor
    // remove blocos inteiros ou fórmulas inline e não deve apagar a prancha.
    lixeira.hidden = !alvo.id || alvo.campo.startsWith('linhas.');
    painel.classList.remove('mat-painel-fora');
    painel.hidden = false;
    posicionar(r);
    // A caixa da figura depende de QUAL equação foi clicada: é aqui que se
    // descobre se ela é um bloco (só bloco tem figura).
    latexDaCarga = null;
    cargaFigura = { estado: 'carregando' };
    pintarFigura();
    carregarFigura();
    campo.focus();
  }

  /** Fecha o painel. `gravar` diz se o que está no editor deve voltar ao texto. */
  function fechar(gravar = true) {
    if (!alvo) return;
    const { id, campo: nomeCampo, indice, tex, peca } = alvo;
    // Um comando digitado por último (`\beta`, `\int`) só existe depois de
    // "completado": sem isto, concluir logo após digitar a equação a perderia.
    try {
      campo.executeCommand('complete');
      rascunho = campo.value;
    } catch { /* fica o rascunho do evento input */ }
    const novo = rascunho.trim();
    const mudou = novo !== tex.trim();
    alvo = null;
    painel.hidden = true;
    // A equação mudou (ou pode ter mudado): o painel direito mostra as figuras
    // DELA, e precisa saber. Fechar sem gravar também avisa — o texto de lá
    // pode ter sido trocado por fora.
    latexDaCarga = null;
    if (elFigura) { elFigura.hidden = true; elFigura.innerHTML = ''; }
    const teclado = (window as Window & { mathVirtualKeyboard?: { hide(): void } }).mathVirtualKeyboard;
    teclado?.hide();
    if (gravar && mudou && novo && peca) {
      st.checkpoint();
      fonte?.gravar(peca, novo);
    }
    if (!gravar || !id || !mudou) { avisarMudancaDeEquacao(); return; }
    const bloco = blocoPorId(id);
    if (!bloco) return;
    st.checkpoint();
    if (indice === null) {
      st.updateDados(id, nomeCampo, novo);          // bloco de equação: campo inteiro
    } else {
      const bruto = String(bloco.dados[nomeCampo] ?? '');
      st.updateDados(id, nomeCampo, trocarMatematica(bruto, indice, novo));
    }
    redesenhar();
    avisarMudancaDeEquacao();
  }

  /** Apaga a equação: some do texto, sem deixar `$$` órfão. */
  function remover() {
    if (!alvo || !alvo.id) return;
    const { id, campo: nomeCampo, indice } = alvo;
    if (nomeCampo.startsWith('linhas.')) return;
    alvo = null;
    painel.hidden = true;
    latexDaCarga = null;
    if (elFigura) { elFigura.hidden = true; elFigura.innerHTML = ''; }
    const bloco = blocoPorId(id);
    if (bloco && indice !== null) {
      st.checkpoint();
      st.updateDados(id, nomeCampo, trocarMatematica(String(bloco.dados[nomeCampo] ?? ''), indice, ''));
      redesenhar();
    } else if (bloco) {
      // Bloco de equação sem texto: apaga o bloco inteiro.
      st.removeBlock(id);
      redesenhar();
    }
  }

  // --- eventos -------------------------------------------------------------
  // Fase de captura: o retângulo da equação precisa ser lido antes de o clique
  // selecionar o bloco (o que reconstrói as páginas).
  paginas.addEventListener('pointerdown', (e) => {
    const el = e.target instanceof Element ? e.target.closest<EquacaoRenderizada>('[data-tex]') : null;
    retangulo = el && paginas.contains(el) ? el.getBoundingClientRect() : null;
  }, true);

  paginas.addEventListener('click', (e) => {
    const parte = e.target instanceof Element ? e.target.closest<HTMLElement>('[data-formula-latex]') : null;
    if (parte && fonte && !parte.closest('[data-gerado-latex]')) {
      // A fórmula aberta antes é gravada primeiro: isso redesenha a folha, e só os dados da clicada sobrevivem.
      const { peca, formulaLatex } = parte.dataset;
      const dono = parte.closest<HTMLElement>('[data-id]')?.dataset.id;
      if (alvo) fechar(true);
      aoSelecionar?.(dono);
      abrirDaFonte(peca!, formulaLatex!);
      return;
    }
    const el = e.target instanceof Element ? e.target.closest<EquacaoRenderizada>('[data-tex]') : null;
    if (!el || !paginas.contains(el) || el.closest('[data-gerado-latex]')) return;
    aoSelecionar?.(el.dataset.id);
    abrir(el, retangulo || el.getBoundingClientRect());
  });

  campo.addEventListener('input', () => { rascunho = campo.value; });
  campo.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); fechar(true); }
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); fechar(true); }
  });
  elementoObrigatorio('mat-limpar').addEventListener('click', () => {
    // Evita o Ctrl+A: selecionar tudo e digitar `\algo` perde a barra invertida.
    campo.value = '';
    rascunho = '';
    campo.focus();
  });
  elementoObrigatorio('mat-concluir').addEventListener('click', () => fechar(true));
  elementoObrigatorio('mat-cancelar').addEventListener('click', () => fechar(false));
  lixeira.addEventListener('click', remover);
  elementoObrigatorio('mat-teclado').addEventListener('click', () => {
    const vk = (window as Window & { mathVirtualKeyboard?: { visible: boolean; hide(): void; show(): void } }).mathVirtualKeyboard;
    if (!vk) return;
    if (vk.visible) vk.hide(); else { vk.show(); campo.focus(); }
  });

  // Clique fora fecha. `pointerdown` (e não `click`) para pegar antes de o
  // clique mexer na seleção do texto.
  document.addEventListener('pointerdown', (e) => {
    if (painel.hidden) return;
    const target = e.target;
    if (target instanceof Node && painel.contains(target)) return;
    if (target instanceof Element && target.closest('[data-tex], [data-formula-latex]')) return;
    fechar(true);
  });

  /**
   * Reancora depois de redesenhar (a equação vira outro nó) ou de zoom/resize.
   * No scroll NÃO precisa de JS: o painel é absolute dentro de .area e rola
   * junto com a folha — é isso que o mantém “grudado” na equação.
   */
  function reancorar() {
    if (!alvo || painel.hidden) return;
    if (alvo.chave) {
      const caixa = caixaDaFormula(alvo.chave);
      if (caixa) posicionar(caixa); else fechar(false);
      return;
    }
    const seletor = alvo.indice === null
      ? `[data-id="${escaparSeletor(alvo.id)}"][data-campo="${escaparSeletor(alvo.campo)}"]`
      : `[data-id="${escaparSeletor(alvo.id)}"][data-campo="${escaparSeletor(alvo.campo)}"][data-mat="${escaparSeletor(alvo.indice)}"]`;
    const el = paginas.querySelector<EquacaoRenderizada>(seletor);
    if (!el) { fechar(false); return; }
    painel.classList.remove('mat-painel-fora');
    posicionar(el.getBoundingClientRect());
  }

  window.addEventListener('resize', reancorar);

  function abrirBloco(id: string) {
    const el = paginas.querySelector<EquacaoRenderizada>(`[data-id="${escaparSeletor(id)}"][data-campo="latex"][data-tex]`);
    if (el) abrir(el, el.getBoundingClientRect());
  }

  return { fechar, aberto: () => !painel.hidden, reancorar, abrirBloco, ligarFonte: (nova) => { fonte = nova; } };
}
