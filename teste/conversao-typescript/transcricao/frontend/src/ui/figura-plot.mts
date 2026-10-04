// filepath: web/src/ui/figura-plot.mjs
// ============================================================================
// SATÉLITE DAS FIGURAS — desenha os gráficos Plotly na folha.
//
// O PROBLEMA: a folha é reconstruída inteira a cada redesenho
// (`elPaginas.innerHTML = ''` em `app.js`), porque o paginador remede tudo. Um
// gráfico Plotly dentro dela seria destruído a cada tecla digitada no parágrafo
// ao lado. Um componente interativo não pode morar na folha — é a mesma razão
// pela qual o `<math-field>` das equações mora num painel flutuante.
//
// A SOLUÇÃO é o padrão que o `navegador-paginas.mjs` já usa: um satélite que se
// re-aperta sozinho por `MutationObserver`. A diferença é que aqui o alvo é o
// QUADRO que a fatia deixou na folha (`[data-plot-id]`, ver `math/figuras.js`):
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
// moram em `math/figuras.js`, que é puro e tem teste de Node.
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
import { TIPOS_DE_CANVAS, montarCampo } from '../math/figuras-campo.mts';
import { opcoesEfetivas } from '../math/figuras-opcoes.mts';
import type { NoFigura } from '../math/figuras.ts';

const SEL_PAGINAS = '#paginas';
const SEL_QUADRO = '[data-plot-id]';

/** Teto de gráficos vivos guardados. Acima disso o mais antigo é purgado. */
export const LIMITE_DE_QUADROS = 12;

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


/**
 * Liga o satélite à folha.
 *
 * @param {object} opcoes
 * @param {HTMLElement} opcoes.paginas  contêiner das folhas (reconstruído a cada redesenho)
 * @param {(msg: string) => void} [opcoes.aviso]  problema que o usuário precisa saber
 * @returns {{destruir: Function, sincronizar: Function, estado: Function}}
 */
export function criarFiguraPlot({ paginas, aviso = (msg: string) => console.warn('[artbook]', msg), }: {
    paginas?: HTMLElement;
    aviso?: (msg: string) => void;
} = {}) {
  if (!paginas) return null;

  // `aoDescartar` é o único lugar que solta o que o nó tem pendurado: o Plotly
  // prende listeners e canvas, e o motor do campo vetorial roda
  // `requestAnimationFrame` para sempre. Um nó que sai do documento sem a purga
  // (ou sem o `destroy`) vaza a cada redesenho — que acontece a cada tecla.
  const cache = criarCacheDeQuadros({
    limite: LIMITE_DE_QUADROS,
    aoDescartar: (no: HTMLDivElement) => descartarNo(no),
  });

  /** O controlador do campo vetorial pendurado no nó, ou `null` (nó do Plotly). */
  function motorDoNo(no: HTMLElement | null | undefined) {
    return (no as NoFigura | null)?._campoVetorial || null;
  }

  /** Solta o que o nó tem pendurado, seja do Plotly, seja do canvas. */
  function descartarNo(no: HTMLElement) {
    const campo = motorDoNo(no);
    if (campo) { campo.destruir(); return; }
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
        const campo = motorDoNo(entrada.target as HTMLElement);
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

  /** A configuração do quadro, lida do BLOCO (o DOM só diz qual é o bloco). */
  function configDoQuadro(el: HTMLElement) {
    const bloco = st.blocoPorId(el.dataset.plotId!);
    if (!bloco || bloco.tipo !== TIPO_BLOCO.EQUACAO) return null;
    const figura = normalizarFigura(bloco.dados.figura);
    if (!figura) return null;
    return {
      id: bloco.id,
      tipo: figura.tipo,
      altura: figura.altura,
      opcoes: figura.opcoes,
      tex: String(bloco.dados.latex || '').trim(),
    };
  }

  /** Mensagem no lugar do gráfico quando o tipo escolhido não serve mais
   *  (o LaTeX mudou por baixo). O quadro continua com a altura fixa, então a
   *  paginação não se mexe. */
  function mostrarIndisponivel(el: HTMLElement, motivo: string) {
    const caixa = document.createElement('div');
    caixa.className = 'plot-indisponivel';
    caixa.textContent = motivo;
    el.replaceChildren(caixa);
  }

  /** A largura (CSS px) em que o nó foi desenhado; 0 = ainda não anotada. */
  function larguraDesenhada(no: HTMLElement) {
    return Number(no?.dataset?.plotLargura || 0);
  }

  /** A largura que o quadro tem agora. */
  function larguraDoQuadro(el: HTMLElement) {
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
  function serveParaOQuadro(no: HTMLElement, el: HTMLElement) {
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
  // as propriedades do motor) mora em `math/figuras-campo.mjs`, porque a
  // EXPORTAÇÃO monta a mesma figura para tirar o PNG — duas versões divergiriam,
  // e o PDF passaria a mentir sobre o que o autor vê na folha.

  /**
   * Monta o campo vetorial no quadro. Devolve o nó desenhado, ou `null` quando já
   * mostrou o motivo (o par (P, Q) não compila) ou quando a passagem morreu.
   */
  async function desenharCampoNoQuadro(el: HTMLElement, candidato: unknown, ajustes: Record<string, unknown>, minhaGeracao: number) {
    const no = document.createElement('div');
    no.className = 'plot-vivo campo-vivo';
    el.replaceChildren(no);

    const montado = await montarCampo(no, { candidato, ajustes });
    if (minhaGeracao !== geracao) return null;
    if (montado.error) { mostrarIndisponivel(el, montado.error); return null; }
    const { engine } = montado;
    if (destruido || !no.isConnected) {
      engine.destroy();
      return null;
    }

    // Nasce PARADO: quem começa é o observador de visibilidade, logo abaixo.
    (no as NoFigura)._campoVetorial = {
      engine,
      destruir() {
        if (olho) olho.unobserve(no);
        engine.destroy();
        (no as NoFigura)._campoVetorial = null;
      },
    };
    if (olho) olho.observe(no);
    return no;
  }

  async function desenharNoQuadro(el: HTMLElement, config: {
    id: string;
    tipo: string;
    altura: number;
    opcoes: Record<string, unknown>;
    tex: string;
  }, assinatura: string, minhaGeracao: number) {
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

    let no;
    if (TIPOS_DE_CANVAS.has(config.tipo)) {
      no = await desenharCampoNoQuadro(el, candidato, ajustes, minhaGeracao);
      if (!no) return;
    } else {
      no = document.createElement('div');
      no.className = 'plot-vivo';
      el.replaceChildren(no);
      try {
        await desenharFigura(no, candidato, ajustes);
      } catch (erro) {
        no.remove();
        mostrarIndisponivel(el, 'Não foi possível desenhar a figura.');
        aviso(`figura: ${(erro as Error)?.message || erro}`);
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
    cache.guardar(assinatura, no);
  }

  async function rodar() {
    const minhaGeracao = ++geracao;
    const pedidas = new Set<string>();
    for (const el of [...paginas!.querySelectorAll<HTMLElement>(SEL_QUADRO)]) {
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
  function sincronizar() {
    if (destruido || agendado !== null) return;
    const quadro = typeof requestAnimationFrame === 'function'
      ? requestAnimationFrame : (fn: FrameRequestCallback) => setTimeout(fn, 0);
    agendado = quadro(() => { agendado = null; rodar(); });
  }

  const observador = new MutationObserver(sincronizar);
  observador.observe(paginas, { childList: true });

  sincronizar();

  return {
    destruir() {
      destruido = true;
      observador.disconnect();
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
  const montar = () => {
    const paginas = document.querySelector<HTMLElement>(SEL_PAGINAS);
    if (paginas) criarFiguraPlot({ paginas });
  };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', montar, { once: true });
  } else {
    montar();
  }
}
