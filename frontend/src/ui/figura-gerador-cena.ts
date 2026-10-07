// filepath: web/src/ui/figura-gerador-cena.ts
// ============================================================================
// O VISUALIZADOR 3D do painel de recursos de nuvem — a parte que pinta.
//
// A conta (girar, normalizar, projetar) mora em `figura-gerador-cena.mts` e tem
// teste no Node. Aqui só existe `<canvas>`: pintar as esferas e as arestas,
// ouvir o arrasto que gira a peça e exportar o retrato que vai para o PDF.
//
// O fundo é ESCURO de propósito, como no mockup: as cores que o serviço manda
// são escolhidas para ele — o hidrogênio da molécula é `rgb(240,240,240)` e o
// esqueleto humano é `rgb(226,232,240)`. Num fundo branco, os dois somem, e o
// retrato no PDF sairia pela metade. O que se vê na prévia é o que vai para o
// papel.
// ============================================================================

import {
  projetarCena,
  rotacaoInicial,
  type Cena,
  type CenaNaTela,
} from './figura-gerador-cena.mts';

/** O fundo do palco, o mesmo do mockup. */
const FUNDO = '#0b1020';

/** Quanto o quadro cresce ao arrastar, em graus por pixel. */
const GRAUS_POR_PIXEL = 0.6;

export interface Visualizador3D {
  /** O `<div>` que se pendura no painel. */
  elemento: HTMLElement;
  /** Troca a cena e/ou os ângulos iniciais. */
  definir(cena: Cena | null, rotacao?: unknown): void;
  /** Os ângulos atuais, em graus. O widget de rotação lê daqui depois do arrasto. */
  rotacao(): [number, number, number];
  /** O PNG do ângulo atual, para o armazém de imagens do projeto. */
  retrato(): Promise<Blob | null>;
  /** Chamado a cada arrasto, com os ângulos novos. */
  aoGirar?: (rotacao: [number, number, number]) => void;
}

/**
 * Pinta uma cena já projetada.
 *
 * A ordem importa: arestas primeiro, esferas depois. Uma ligação que passa na
 * frente de um átomo é o erro visual clássico deste desenho — o palito tem de
 * ficar ATRÁS da bolinha, e é por isso que as duas listas são pintadas em
 * separado em vez de intercaladas por profundidade.
 */
function pintar(contexto: CanvasRenderingContext2D, cena: CenaNaTela, largura: number, altura: number): void {
  contexto.fillStyle = FUNDO;
  contexto.fillRect(0, 0, largura, altura);
  contexto.lineCap = 'round';

  for (const aresta of cena.arestas) {
    contexto.strokeStyle = aresta.cor;
    contexto.lineWidth = aresta.largura;
    contexto.beginPath();
    contexto.moveTo(aresta.x1, aresta.y1);
    contexto.lineTo(aresta.x2, aresta.y2);
    contexto.stroke();
  }

  for (const esfera of cena.esferas) {
    // Um gradiente radial dá o volume: sem ele a cena vira um mapa de bolinhas
    // chapadas e não se entende qual átomo está na frente.
    const brilho = contexto.createRadialGradient(
      esfera.x - esfera.r * 0.35, esfera.y - esfera.r * 0.35, esfera.r * 0.12,
      esfera.x, esfera.y, esfera.r,
    );
    brilho.addColorStop(0, 'rgba(255,255,255,0.75)');
    brilho.addColorStop(0.35, esfera.cor);
    brilho.addColorStop(1, esfera.cor);
    contexto.fillStyle = brilho;
    contexto.beginPath();
    contexto.arc(esfera.x, esfera.y, esfera.r, 0, Math.PI * 2);
    contexto.fill();
  }

  // Os rótulos (C, H, O, "crânio"…) por último: eles não podem ser tapados por
  // uma esfera desenhada depois.
  contexto.font = `${Math.max(9, Math.round(Math.min(largura, altura) / 34))}px system-ui, sans-serif`;
  contexto.textAlign = 'center';
  contexto.textBaseline = 'middle';
  for (const esfera of cena.esferas) {
    if (!esfera.rotulo) continue;
    const x = esfera.x + esfera.r + contexto.measureText(esfera.rotulo).width / 2 + 3;
    contexto.fillStyle = 'rgba(226,232,240,0.92)';
    contexto.fillText(esfera.rotulo, x, esfera.y);
  }
}

export function criarVisualizador3D(): Visualizador3D {
  const elemento = document.createElement('div');
  // Fundo escuro no PRÓPRIO contêiner: o `<canvas>` é criado e recriado, e uma
  // troca de cena não pode piscar branco.
  elemento.style.cssText = `width:100%;height:340px;background:${FUNDO};border-radius:10px;`
    + 'overflow:hidden;position:relative;cursor:grab;touch-action:none';
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'display:block;width:100%;height:100%';
  elemento.appendChild(canvas);

  let cena: Cena | null = null;
  let rotacao: [number, number, number] = [0, 0, 0];
  let arrastando: { x: number; y: number } | null = null;

  const dimensoes = (): { largura: number; altura: number } => {
    const px = Math.min(2, window.devicePixelRatio || 1);
    const largura = Math.max(1, Math.round(elemento.clientWidth || 640));
    const altura = Math.max(1, Math.round(elemento.clientHeight || 340));
    // O canvas é dimensionado em pixels de APARELHO e desenhado em px de CSS:
    // sem isso o retrato sai borrado em tela retina, e o PDF recebe o borrão.
    if (canvas.width !== Math.round(largura * px) || canvas.height !== Math.round(altura * px)) {
      canvas.width = Math.round(largura * px);
      canvas.height = Math.round(altura * px);
    }
    return { largura, altura };
  };

  function desenhar(): void {
    const contexto = canvas.getContext('2d');
    if (!contexto) return;
    const { largura, altura } = dimensoes();
    const px = Math.min(2, window.devicePixelRatio || 1);
    contexto.setTransform(px, 0, 0, px, 0, 0);
    const projetada = projetarCena(cena, { largura, altura, rotacao });
    pintar(contexto, projetada, largura, altura);
    if (!projetada.temGeometria) {
      contexto.fillStyle = 'rgba(148,163,184,0.9)';
      contexto.font = '13px system-ui, sans-serif';
      contexto.textAlign = 'center';
      contexto.textBaseline = 'middle';
      contexto.fillText('A cena veio sem geometria.', largura / 2, altura / 2);
    }
  }

  const visualizador: Visualizador3D = {
    elemento,
    definir(novaCena, novaRotacao) {
      cena = novaCena;
      // Sem ângulos novos, os de agora continuam: é o que faz o arrasto
      // sobreviver a uma regeração da cena (mudar a dimensão do cubo não pode
      // devolver a peça à posição inicial).
      if (novaRotacao !== undefined) rotacao = rotacaoInicial(novaRotacao);
      desenhar();
    },
    rotacao: () => [...rotacao] as [number, number, number],
    retrato: () => new Promise<Blob | null>((resolve) => {
      // O quadro é pequeno: o retrato sai na resolução do palco. Aumentar aqui
      // exigiria redesenhar num canvas maior, e o ganho no PDF (a figura ocupa
      // meia coluna) não paga a complexidade.
      if (typeof canvas.toBlob !== 'function') { resolve(null); return; }
      canvas.toBlob((blob) => resolve(blob), 'image/png');
    }),
  };

  elemento.addEventListener('pointerdown', (evento) => {
    arrastando = { x: evento.clientX, y: evento.clientY };
    elemento.style.cursor = 'grabbing';
    elemento.setPointerCapture?.(evento.pointerId);
  });

  elemento.addEventListener('pointermove', (evento) => {
    if (!arrastando) return;
    const dx = evento.clientX - arrastando.x;
    const dy = evento.clientY - arrastando.y;
    arrastando = { x: evento.clientX, y: evento.clientY };
    // Arrastar para a direita gira a peça para a direita (o eixo Y cresce); para
    // baixo, inclina o topo para o observador (o eixo X cresce). Os sinais
    // parecem invertidos porque a tela tem o Y para baixo.
    rotacao = [
      (rotacao[0] - dy * GRAUS_POR_PIXEL + 360) % 360,
      (rotacao[1] + dx * GRAUS_POR_PIXEL + 360) % 360,
      rotacao[2],
    ];
    desenhar();
    // O widget de rotação acompanha o arrasto: se ele ficasse parado, o valor
    // enviado ao serviço contradiria o desenho na tela.
    visualizador.aoGirar?.(rotacao);
  });

  const soltar = (evento: PointerEvent): void => {
    if (!arrastando) return;
    arrastando = null;
    elemento.style.cursor = 'grab';
    elemento.releasePointerCapture?.(evento.pointerId);
  };
  elemento.addEventListener('pointerup', soltar);
  elemento.addEventListener('pointercancel', soltar);

  // Redimensionar o painel redesenha: sem isto, a cena fica esticada na largura
  // antiga e o retrato sai com a proporção errada.
  if (typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(() => desenhar()).observe(elemento);
  }

  return visualizador;
}
