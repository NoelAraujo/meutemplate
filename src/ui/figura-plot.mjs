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

import * as st from '../state.js';
import { TIPO_BLOCO } from '../constants.js';
import {
  assinaturaDoQuadro,
  candidatoPara,
  criarCacheDeQuadros,
  desenharFigura,
  limparFigura,
  normalizarFigura,
} from '../math/figuras.js';
import { opcoesEfetivas } from '../math/figuras-opcoes.mjs';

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
export function criarFiguraPlot({
  paginas,
  aviso = (msg) => console.warn('[artbook]', msg),
} = {}) {
  if (!paginas) return null;

  // `aoDescartar` é o único lugar que purga: o Plotly pendura listeners e
  // canvas no nó, e um nó que sai do documento sem `purge` vaza a cada
  // redesenho — que acontece a cada tecla digitada.
  const cache = criarCacheDeQuadros({
    limite: LIMITE_DE_QUADROS,
    aoDescartar: (no) => { limparFigura(no); },
  });

  // Cada passagem tem um número. Um desenho é assíncrono (carrega o motor na
  // primeira vez, e o Plotly na primeira figura); se um redesenho acontecer no
  // meio, o quadro daquela passagem já foi para o lixo e o nó desenhado não
  // pode ser guardado no cache.
  let geracao = 0;
  let agendado = null;
  let destruido = false;

  /** A configuração do quadro, lida do BLOCO (o DOM só diz qual é o bloco). */
  function configDoQuadro(el) {
    const bloco = st.blocoPorId(el.dataset.plotId);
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
  function mostrarIndisponivel(el, motivo) {
    const caixa = document.createElement('div');
    caixa.className = 'plot-indisponivel';
    caixa.textContent = motivo;
    el.replaceChildren(caixa);
  }

  async function desenharNoQuadro(el, config, assinatura, minhaGeracao) {
    const vivo = cache.pegar(assinatura);
    if (vivo) { el.replaceChildren(vivo); return; }

    const candidato = await candidatoPara(config.tex, config.tipo);
    if (minhaGeracao !== geracao) return;
    if (!candidato) {
      mostrarIndisponivel(el, 'Esta equação não gera mais este tipo de figura. Escolha outro no painel.');
      return;
    }

    const no = document.createElement('div');
    no.className = 'plot-vivo';
    el.replaceChildren(no);
    // As configurações vão para o motor com o PADRÃO do tipo por baixo e o que
    // o usuário mexeu por cima — o padrão depende do candidato (escala igual em
    // cônica e em 3D, não em função explícita e integral; ver figuras-opcoes).
    const ajustes = {
      theme: TEMA_DO_PAPEL,
      ...opcoesEfetivas({ tipo: config.tipo, candidate: candidato, opcoes: config.opcoes }),
    };
    try {
      await desenharFigura(no, candidato, ajustes);
    } catch (erro) {
      no.remove();
      mostrarIndisponivel(el, 'Não foi possível desenhar a figura.');
      aviso(`figura: ${erro?.message || erro}`);
      return;
    }
    // O redesenho pode ter trocado o quadro enquanto o Plotly trabalhava.
    if (destruido || minhaGeracao !== geracao || !no.isConnected) {
      limparFigura(no);
      return;
    }
    cache.guardar(assinatura, no);
  }

  async function rodar() {
    const minhaGeracao = ++geracao;
    const pedidas = new Set();
    for (const el of [...paginas.querySelectorAll(SEL_QUADRO)]) {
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
      ? requestAnimationFrame : (fn) => setTimeout(fn, 0);
    agendado = quadro(() => { agendado = null; rodar(); });
  }

  const observador = new MutationObserver(sincronizar);
  observador.observe(paginas, { childList: true });

  sincronizar();

  return {
    destruir() {
      destruido = true;
      observador.disconnect();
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
    const paginas = document.querySelector(SEL_PAGINAS);
    if (paginas) criarFiguraPlot({ paginas });
  };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', montar, { once: true });
  } else {
    montar();
  }
}
