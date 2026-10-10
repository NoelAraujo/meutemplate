// filepath: web/src/ui/figura-plot.mts
// ============================================================================
// SATÉLITE DAS FIGURAS — desenha os gráficos Plotly na folha.
//
// O PROBLEMA: a folha é reconstruída inteira a cada redesenho
// (`elPaginas.innerHTML = ''` em `app.js`), porque o paginador remede tudo. Um
// gráfico Plotly dentro dela seria destruído a cada tecla digitada no parágrafo
// ao lado. Um componente interativo não pode morar na folha — é a mesma razão
// pela qual o `<math-field>` das equações mora num painel flutuante.
//
// A SOLUÇÃO é o padrão que o `navegador-paginas.mts` já usa: um satélite que se
// re-aperta sozinho por `MutationObserver`. A diferença é que aqui o alvo é o
// QUADRO que a fatia deixou na folha (`[data-plot-id]`, ver `math/figuras.ts`):
//
//   1. a cada troca de nós, procura os quadros;
//   2. para cada um, monta a ASSINATURA (bloco, tipo, LaTeX, altura, tema);
//   3. se a assinatura já tem um nó desenhado no cache, MOVE esse nó para o
//      quadro — o gráfico continua vivo, com o zoom e o hover que o usuário
//      deixou, e nada é redesenhado;
//   4. senão, desenha num `div.plot-vivo` e guarda no cache;
//   5. no fim, DESCARTA (com `Plotly.purge`) o que não está mais na folha.
//
// Este módulo é só DOM: a forma do campo, o quadro, a assinatura e o cache
// moram em `math/figuras.ts`, que é puro e tem teste de Node.
// ============================================================================

import * as st from '../state.ts';
import { TIPO_BLOCO } from '../constants.ts';
import {
  assinaturaDoQuadro,
  candidatoPara,
  criarCacheDeQuadros,
  desenharFigura,
  limparFigura,
  normalizarFigura,
} from '../math/figuras.ts';
import {
  TIPOS_DE_CANVAS, montarCampo,
  type NoComCampo,
} from '../math/figuras-campo.mts';
import { opcoesEfetivas, type CandidatoFigura } from '../math/figuras-opcoes.mts';

const SEL_PAGINAS = '#paginas';
const SEL_QUADRO = '[data-plot-id]';


/**
 * O tema em que o gráfico é desenhado: SEMPRE claro.
 *
 * Não é esquecimento: a figura mora na FOLHA, e o papel do livro é branco nos
 * dois temas da bancada (`artbook.css`, `.papel { background: #fff }` — a
 * bancada escura deixa a folha clara de propósito). Um gráfico de fundo escuro
 * no meio de uma página branca ficaria errado — e ainda mentiria sobre o que o
 * leitor veria no PDF.
 */
export const TEMA_DO_PAPEL = 'light';

/** O que o satélite lê do bloco Equação (o `state.js` ainda é JS). */
interface BlocoDaEquacao {
  id: string;
  tipo: string;
  dados: { figura?: unknown; latex?: unknown; linhas?: unknown };
}

type FiguraNormalizada = NonNullable<ReturnType<typeof normalizarFigura>>;

/** A configuração do quadro, lida do BLOCO (o DOM só diz qual é o bloco). */
interface ConfigDoQuadro {
  id: string;
  tipo: string;
  altura: number;
  opcoes: FiguraNormalizada['opcoes'];
  tex: string;
}

/** O controlador do campo vetorial pendurado no nó, ou `null` (nó do Plotly). */
type MotorPendurado = NonNullable<NoComCampo['_campoVetorial']>;

/** O nó desenhado dentro do quadro: o `.plot-vivo` do Plotly ou o do canvas. */
interface NoDeFigura extends NoComCampo {
  dataset: DOMStringMap;
}

export interface OpcoesDoSatelite {
  /** Contêiner das folhas (reconstruído a cada redesenho). */
  paginas?: HTMLElement | null;
  /** Problema que o usuário precisa saber. */
  aviso?: (mensagem: string) => void;
}

export interface SateliteDeFiguras {
  destruir: () => void;
  sincronizar: () => void;
  estado: () => { quadros: number };
}

/**
 * Liga o satélite à folha.
 */
export function criarFiguraPlot({
  paginas: paginasOpcoes,
  aviso = (msg) => console.warn('[artbook]', msg),
}: OpcoesDoSatelite = {}): SateliteDeFiguras | null {
  // A folha entra num `const` já estreitado: as funções internas (`rodar` e
  // `sincronizar`) são declarações hoisted e não herdam o `if` de guarda.
  if (!paginasOpcoes) return null;
  const paginas: HTMLElement = paginasOpcoes;

  // `aoDescartar` é o único lugar que solta o que o nó tem pendurado: o Plotly
  // prende listeners e canvas, e o motor do campo vetorial roda
  // `requestAnimationFrame` para sempre. Um nó que sai do documento sem a purga
  // (ou sem o `destroy`) vaza a cada redesenho — que acontece a cada tecla.
  //
  // SEM teto: todo nó do cache está na folha, e purgar um deles apaga um gráfico
  // à vista. Com teto 12, um documento com 16 gráficos ficava com os 4 primeiros
  // em branco. O que sai do documento já é solto pela varredura no fim de cada
  // passagem (`rodar`), então o teto não protegia nada além disso.
  const cache = criarCacheDeQuadros<NoDeFigura>({
    limite: Infinity,
    aoDescartar: (no) => descartarNo(no),
  });

  /** O controlador do campo vetorial pendurado no nó, ou `null` (nó do Plotly). */
  function motorDoNo(no: NoComCampo | null | undefined): MotorPendurado | null {
    return no?._campoVetorial || null;
  }

  /** Solta o que o nó tem pendurado, seja do Plotly, seja do canvas. */
  function descartarNo(no: NoComCampo): void {
    const campo = motorDoNo(no);
    if (campo) { campo.destruir?.(); return; }
    limparFigura(no);
  }

  /**
   * A animação do campo vetorial só corre com a figura À VISTA — o mesmo cuidado
   * do controller do nuwell. São canvas que rodam `requestAnimationFrame` dentro
   * da página que o autor está digitando; deixá-los rodando fora da vista seria
   * queimar quadros (e bateria) por nada.
   */
  const olho = typeof IntersectionObserver === 'function'
    ? new IntersectionObserver((entradas) => {
      for (const entrada of entradas) {
        const campo = motorDoNo(entrada.target as NoComCampo);
        if (!campo) continue;
        if (entrada.isIntersecting) campo.engine.start();
        else campo.engine.stop();
      }
    }, { threshold: 0.01 })
    : null;

  // Cada passagem tem um número. Um desenho é assíncrono (carrega o motor na
  // primeira vez, e o Plotly na primeira figura); se um redesenho acontecer no
  // meio, o quadro daquela passagem já foi para o lixo e o nó desenhado não
  // pode ser guardado no cache.
  let geracao = 0;
  let agendado: number | null = null;
  let destruido = false;
  const largurasObservadas = new Map<HTMLElement, number>();
  const redimensionamento = typeof ResizeObserver === 'function'
    ? new ResizeObserver((entradas) => {
      let mudou = false;
      for (const entrada of entradas) {
        const quadro = entrada.target as HTMLElement;
        const largura = larguraDoQuadro(quadro);
        if (largurasObservadas.get(quadro) !== largura) mudou = true;
        largurasObservadas.set(quadro, largura);
      }
      if (mudou) sincronizar();
    }) : null;

  /** A configuração do quadro, lida do BLOCO (o DOM só diz qual é o bloco). */
  function configDoQuadro(el: HTMLElement): ConfigDoQuadro | null {
    const bloco = st.blocoPorId(el.dataset.plotId ?? '') as BlocoDaEquacao | null;
    if (!bloco) return null;
    const linhaId = el.dataset.plotLinha;
    let bruto: unknown;
    let tex: unknown;
    if (linhaId && bloco.tipo === TIPO_BLOCO.PRANCHA) {
      const linha = Array.isArray(bloco.dados.linhas)
        ? (bloco.dados.linhas as Array<{ id?: string; figura?: { tipo?: string; grafico?: unknown; equacaoLatex?: unknown } | null }>).find((item) => item.id === linhaId)
        : null;
      if (!linha?.figura || linha.figura.tipo !== 'grafico') return null;
      bruto = linha.figura.grafico || { tipo: 'contour_map', altura: 60, opcoes: {} };
      tex = linha.figura.equacaoLatex;
    } else {
      if (bloco.tipo !== TIPO_BLOCO.EQUACAO) return null;
      bruto = bloco.dados.figura;
      tex = bloco.dados.latex;
    }
    const figura = normalizarFigura(bruto);
    if (!figura) return null;
    return {
      id: el.dataset.plotInstancia || bloco.id,
      tipo: figura.tipo,
      altura: figura.altura,
      opcoes: figura.opcoes,
      tex: String(tex || '').trim(),
    };
  }

  /** Mensagem no lugar do gráfico quando o tipo escolhido não serve mais
   *  (o LaTeX mudou por baixo). O quadro continua com a altura fixa, então a
   *  paginação não se mexe. */
  function mostrarIndisponivel(el: HTMLElement, motivo: string): void {
    const caixa = document.createElement('div');
    caixa.className = 'plot-indisponivel';
    caixa.textContent = motivo;
    el.replaceChildren(caixa);
  }

  /** A largura (CSS px) em que o nó foi desenhado; 0 = ainda não anotada. */
  function larguraDesenhada(no: NoComCampo | null | undefined): number {
    return Number(no?.dataset?.plotLargura || 0);
  }

  /** A largura que o quadro tem agora. */
  function larguraDoQuadro(el: HTMLElement): number {
    return Math.round(el.clientWidth || 0);
  }

  /**
   * O nó já desenhado serve para ESTE quadro?
   *
   * A assinatura não carrega a LARGURA, e não deve carregar: a mesma equação,
   * tipo, altura e opções são a mesma figura. Só que o QUADRO muda de largura com
   * a COLUNA — 90,44mm na de texto, 38,76mm na de notas —, e um gráfico desenhado
   * para uma largura fica CORTADO na outra (o quadro tem `overflow: hidden` de
   * propósito). Era o defeito relatado: a figura que o autor movia para a
   * lateral continuava com o layout da coluna de texto — medido, o SVG saía com
   * 341,8px dentro de um quadro de 183,5px, e o desenho sumia na borda.
   */
  function serveParaOQuadro(no: NoComCampo, el: HTMLElement): boolean {
    const desenhada = larguraDesenhada(no);
    const agora = larguraDoQuadro(el);
    // Sem medida (quadro ainda não paginado) não se redesenha: seria trabalho
    // por nada, e o nó desenhado continua válido para a largura de antes.
    return desenhada === 0 || agora === 0 || desenhada === agora;
  }

  // -------------------------------------------------------------------------
  // Campo vetorial 2D — o caminho de CANVAS (o resto é Plotly)
  // -------------------------------------------------------------------------
  // A montagem (superfície, camadas, legenda e a tradução da configuração para
  // as propriedades do motor) mora em `math/figuras-campo.mts`, porque a
  // EXPORTAÇÃO monta a mesma figura para tirar o PNG — duas versões divergiriam,
  // e o PDF passaria a mentir sobre o que o autor vê na folha.

  /**
   * Monta o campo vetorial no quadro. Devolve o nó desenhado, ou `null` quando já
   * mostrou o motivo (o par (P, Q) não compila) ou quando a passagem morreu.
   */
  async function desenharCampoNoQuadro(
    el: HTMLElement, candidato: CandidatoFigura, ajustes: Record<string, unknown>, minhaGeracao: number,
  ): Promise<NoDeFigura | null> {
    const no = document.createElement('div') as NoDeFigura;
    no.className = 'plot-vivo campo-vivo';
    el.replaceChildren(no);

    const montado = await montarCampo(no, { candidato, ajustes });
    if (minhaGeracao !== geracao) return null;
    if ('error' in montado) { mostrarIndisponivel(el, String(montado.error)); return null; }
    const { engine } = montado;
    if (destruido || !no.isConnected) {
      engine.destroy();
      return null;
    }

    // Nasce PARADO: quem começa é o observador de visibilidade, logo abaixo.
    no._campoVetorial = {
      engine,
      destruir() {
        if (olho) olho.unobserve(no);
        engine.destroy();
        no._campoVetorial = null;
      },
    };
    if (olho) olho.observe(no);
    return no;
  }

  async function desenharNoQuadro(
    el: HTMLElement, config: ConfigDoQuadro, assinatura: string, minhaGeracao: number,
  ): Promise<void> {
    const vivo = cache.pegar(assinatura);
    if (vivo && serveParaOQuadro(vivo, el)) {
      el.replaceChildren(vivo);
      // O nó mudou de lugar (outra página, outro parágrafo): o motor do canvas
      // mede o host de novo. O Plotly não precisa — a largura é a mesma, que é
      // justamente o que a assinatura garante.
      motorDoNo(vivo)?.engine?.handleResize();
      return;
    }
    if (vivo) {
      // Largura diferente: o nó velho não serve. Aqui o `guardar` não avisaria o
      // `aoDescartar` (ele substitui a chave), então a soltura é explícita — sem
      // ela cada mudança de coluna vazaria um gráfico (ou um motor de canvas).
      descartarNo(vivo);
    }

    const candidato = await candidatoPara(config.tex, config.tipo);
    if (minhaGeracao !== geracao) return;
    if (!candidato) {
      mostrarIndisponivel(el, 'Esta equação não gera mais este tipo de figura. Escolha outro no painel.');
      return;
    }

    // A largura do DESENHO, e não a do nó (que é `width: 100%` e por isso mede
    // sempre igual ao quadro): é ela que diz se o layout ainda serve.
    const largura = larguraDoQuadro(el);
    // As configurações vão para o motor com o PADRÃO do tipo por baixo e o que
    // o usuário mexeu por cima — o padrão depende do candidato (escala igual em
    // cônica e em 3D, não em função explícita e integral; ver figuras-opcoes).
    const ajustes = {
      theme: TEMA_DO_PAPEL,
      ...opcoesEfetivas({ tipo: config.tipo, candidate: candidato, opcoes: config.opcoes }),
    };

    let no: NoDeFigura;
    if (TIPOS_DE_CANVAS.has(config.tipo)) {
      const campo = await desenharCampoNoQuadro(el, candidato, ajustes, minhaGeracao);
      if (!campo) return;
      no = campo;
    } else {
      no = document.createElement('div') as NoDeFigura;
      no.className = 'plot-vivo';
      el.replaceChildren(no);
      try {
        await desenharFigura(no, candidato, ajustes);
      } catch (erro) {
        no.remove();
        mostrarIndisponivel(el, 'Não foi possível desenhar a figura.');
        aviso(`figura: ${(erro as { message?: unknown })?.message || erro}`);
        return;
      }
    }

    // O redesenho pode ter trocado o quadro enquanto o motor trabalhava.
    if (destruido || minhaGeracao !== geracao || !no.isConnected) {
      descartarNo(no);
      return;
    }
    // Fica anotada a largura DESTE desenho: é o que a passagem seguinte
    // compara para decidir entre mover o nó e refazer o layout (ver
    // `serveParaOQuadro`).
    no.dataset.plotLargura = String(largura);
    no.dataset.plotAssinatura = assinatura;
    cache.guardar(assinatura, no);
  }

  async function rodar(): Promise<void> {
    const minhaGeracao = ++geracao;
    const pedidas = new Set<string>();
    const quadros = [...paginas.querySelectorAll<HTMLElement>(SEL_QUADRO)];
    const presentes = new Set(quadros);
    for (const antigo of largurasObservadas.keys()) {
      if (presentes.has(antigo)) continue;
      redimensionamento?.unobserve(antigo);
      largurasObservadas.delete(antigo);
    }
    for (const el of quadros) {
      if (!largurasObservadas.has(el)) {
        largurasObservadas.set(el, larguraDoQuadro(el));
        redimensionamento?.observe(el);
      }
      if (destruido || minhaGeracao !== geracao) return;
      const config = configDoQuadro(el);
      if (!config) continue;
      const assinatura = assinaturaDoQuadro({ ...config, tema: TEMA_DO_PAPEL });
      pedidas.add(assinatura);
      await desenharNoQuadro(el, config, assinatura, minhaGeracao);
    }
    // O que ficou no cache e ninguém pediu nesta passagem saiu do documento
    // (bloco apagado, figura removida, ou tipo trocado).
    for (const assinatura of cache.assinaturas()) {
      if (!pedidas.has(assinatura)) cache.descartar(assinatura);
    }
  }

  /** Agenda uma passagem. Várias mutações seguidas viram uma só. */
  function sincronizar(): void {
    if (destruido || agendado !== null) return;
    const quadro = typeof requestAnimationFrame === 'function'
      ? requestAnimationFrame : (fn: () => void) => setTimeout(fn, 0);
    agendado = quadro(() => { agendado = null; rodar(); });
  }

  const observador = new MutationObserver(sincronizar);
  observador.observe(paginas, { childList: true });

  sincronizar();

  return {
    destruir() {
      destruido = true;
      observador.disconnect();
      redimensionamento?.disconnect();
      largurasObservadas.clear();
      olho?.disconnect();
      cache.limpar();
    },
    sincronizar,
    estado: () => ({ quadros: cache.tamanho() }),
  };
}

// Auto-monta, como o navegador de páginas: quem importa o módulo ganha o
// satélite sem tocar no `app.js`. Em ambiente sem DOM (testes Node) não monta.
if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  const montar = (): void => {
    const paginas = document.querySelector<HTMLElement>(SEL_PAGINAS);
    if (paginas) criarFiguraPlot({ paginas });
  };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', montar, { once: true });
  } else {
    montar();
  }
}
