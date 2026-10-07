// filepath: web/src/ui/figura-gerador-cena-webgl.ts
// ============================================================================
// O PALCO WEBGL — Three.js de verdade, como o mockup.
//
// Chega aqui por `import()` dinâmico a partir de `figura-gerador-cena.ts`:
// fica num chunk separado (~150 kB gzip) que o navegador só baixa quando uma
// capacidade `3d.*` é aberta. O pacote é dependência npm e vai no bundle —
// NÃO é CDN, então o modo offline/self-host continua funcionando.
//
// Se a máquina não tem WebGL (driver antigo, headless), o construtor do
// `WebGLRenderer` estoura e quem chama cai no palco de `<canvas>` 2D, que fica
// em `figura-gerador-cena.ts` — o mesmo código que também serve de retrato
// garantido para o PDF.
//
// A geometria continua sendo a cena simples do serviço (`pontos`, `esferas`,
// `arestas`): aqui ela vira `SphereGeometry` + cilindros com material com
// brilho e luz direcional — é isso que o canvas 2D fingia com gradiente.
// ============================================================================

import * as THREE from 'three';
import { corDoServico, normalizar, rotacaoInicial, type Cena } from './figura-gerador-cena.mts';
import { FUNDO, type Palco } from './figura-gerador-cena.ts';

/** A câmera fica a 22 unidades — a mesma distância do desenho em 2D. */
const DISTANCIA_CAMERA = 22;

/** Graus por pixel de arrasto — o mesmo do palco de canvas. */
const GRAUS_POR_PIXEL = 0.6;

/** Acima disso os rótulos viram sprites demais; a cena segue sem eles. */
const LIMITE_ROTULOS = 80;

const rad = (graus: number): number => (Number(graus) || 0) * (Math.PI / 180);

function corThree(cor: unknown): THREE.Color {
  return new THREE.Color(corDoServico(cor));
}

/** Um rótulo de texto (`C`, `crânio`…) flutuando ao lado da esfera. */
function spriteDeRotulo(texto: string): THREE.Sprite {
  const quadro = document.createElement('canvas');
  quadro.width = 128;
  quadro.height = 64;
  const ctx = quadro.getContext('2d')!;
  ctx.font = '600 30px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(226,232,240,0.95)';
  ctx.shadowColor = 'rgba(0,0,0,0.7)';
  ctx.shadowBlur = 5;
  ctx.fillText(texto, 64, 34);
  const textura = new THREE.CanvasTexture(quadro);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: textura, transparent: true, depthWrite: false,
  }));
  sprite.scale.set(1.9, 0.95, 1);
  return sprite;
}

/** Liga `a`→`b` com um cilindro (o "palito" que a aresta 2D fingia ser). */
function cilindroEntre(a: THREE.Vector3, b: THREE.Vector3, raio: number, cor: unknown): THREE.Mesh {
  const direcao = new THREE.Vector3().subVectors(b, a);
  const comprimento = Math.max(direcao.length(), 1e-4);
  const malha = new THREE.Mesh(
    new THREE.CylinderGeometry(raio, raio, comprimento, 10),
    new THREE.MeshStandardMaterial({ color: corThree(cor), roughness: 0.6, metalness: 0.05 }),
  );
  malha.position.copy(a).addScaledVector(direcao, 0.5);
  malha.quaternion.setFromUnitVectors(
    new THREE.Vector3(0, 1, 0), direcao.clone().normalize(),
  );
  return malha;
}

export function criarPalcoWebGL(elemento: HTMLElement): Palco {
  // Estoura sem WebGL — o chamador captura e cai no canvas 2D.
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setClearColor(new THREE.Color(FUNDO));
  renderer.domElement.style.cssText = 'display:block;width:100%;height:100%';
  elemento.appendChild(renderer.domElement);

  const mundo = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 200);
  camera.position.set(0, 0, DISTANCIA_CAMERA);
  camera.lookAt(0, 0, 0);

  mundo.add(new THREE.AmbientLight(0xffffff, 0.55));
  const luz = new THREE.DirectionalLight(0xffffff, 1.15);
  luz.position.set(8, 10, 14);
  mundo.add(luz);
  const contraluz = new THREE.DirectionalLight(0x93a7ff, 0.35);
  contraluz.position.set(-10, -6, -8);
  mundo.add(contraluz);

  const grupo = new THREE.Group();
  // 'ZYX' dá M = Rz·Ry·Rx — a mesma ordem de `girarPonto` (X, depois Y, depois
  // Z), então o widget de rotação continua dizendo a verdade.
  grupo.rotation.order = 'ZYX';
  mundo.add(grupo);

  let cena: Cena | null = null;
  let rotacao: [number, number, number] = [0, 0, 0];
  let arrastando: { x: number; y: number } | null = null;

  function medir(): void {
    const px = Math.min(2, window.devicePixelRatio || 1);
    const largura = Math.max(1, elemento.clientWidth || 640);
    const altura = Math.max(1, elemento.clientHeight || 340);
    renderer.setPixelRatio(px);
    renderer.setSize(largura, altura, false);
    camera.aspect = largura / altura;
    camera.updateProjectionMatrix();
  }

  function renderizar(): void {
    medir();
    renderer.render(mundo, camera);
  }

  /** Devolve a memória de GPU da cena anterior — trocar de peça sem isto vaza. */
  function limparGrupo(): void {
    grupo.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      mesh.geometry?.dispose?.();
      const material = mesh.material as THREE.Material | undefined;
      if (material && 'map' in material && material.map) (material.map as THREE.Texture).dispose();
      material?.dispose?.();
    });
    grupo.clear();
  }

  function montar(): void {
    limparGrupo();
    const pontos = Array.isArray(cena?.pontos) ? cena.pontos : [];
    if (!pontos.length) return;
    const { centro, escala } = normalizar(cena);
    const noMundo = (p: readonly number[]): THREE.Vector3 => new THREE.Vector3(
      ((Number(p?.[0]) || 0) - centro[0]) * escala,
      ((Number(p?.[1]) || 0) - centro[1]) * escala,
      ((Number(p?.[2]) || 0) - centro[2]) * escala,
    );

    const esferas = Array.isArray(cena?.esferas) ? cena.esferas : [];
    const comRotulo = esferas.filter((e) => e?.rotulo).length <= LIMITE_ROTULOS;
    for (const esfera of esferas) {
      const origem = pontos[Number(esfera?.i)];
      if (!origem) continue;
      const raio = Math.max(0.06, (Number(esfera?.r) || 0.1) * escala);
      const malha = new THREE.Mesh(
        new THREE.SphereGeometry(raio, 28, 20),
        new THREE.MeshStandardMaterial({
          color: corThree(esfera?.cor), roughness: 0.42, metalness: 0.08,
        }),
      );
      malha.position.copy(noMundo(origem));
      grupo.add(malha);
      const texto = String(esfera?.rotulo ?? '');
      if (texto && comRotulo) {
        const rotulo = spriteDeRotulo(texto);
        rotulo.position.copy(malha.position).add(new THREE.Vector3(raio * 1.7, raio * 0.8, 0));
        grupo.add(rotulo);
      }
    }

    for (const aresta of Array.isArray(cena?.arestas) ? cena.arestas : []) {
      const de = pontos[Number(aresta?.de)];
      const para = pontos[Number(aresta?.para)];
      if (!de || !para) continue;
      const raio = Math.max(0.02, (Number(aresta?.largura) || 2) * 0.022);
      grupo.add(cilindroEntre(noMundo(de), noMundo(para), raio, aresta?.cor));
    }
  }

  function aplicarRotacao(): void {
    grupo.rotation.set(rad(rotacao[0]), rad(rotacao[1]), rad(rotacao[2]));
  }

  const palco: Palco = {
    definir(novaCena, novaRotacao) {
      cena = novaCena;
      if (novaRotacao !== undefined) rotacao = rotacaoInicial(novaRotacao);
      aplicarRotacao();
      montar();
      renderizar();
    },
    rotacao: () => [...rotacao] as [number, number, number],
    retrato: () => new Promise<Blob | null>((resolve) => {
      // Renderiza de novo no mesmo quadro: o buffer ainda é válido mesmo sem
      // contar com `preserveDrawingBuffer` (que está ligado por garantia).
      renderizar();
      renderer.domElement.toBlob((blob) => resolve(blob), 'image/png');
    }),
    destruir() {
      observador?.disconnect();
      limparGrupo();
      renderer.dispose();
      renderer.domElement.remove();
    },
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
    rotacao = [
      (rotacao[0] - dy * GRAUS_POR_PIXEL + 360) % 360,
      (rotacao[1] + dx * GRAUS_POR_PIXEL + 360) % 360,
      rotacao[2],
    ];
    aplicarRotacao();
    renderizar();
    palco.aoGirar?.(rotacao);
  });
  const soltar = (evento: PointerEvent): void => {
    if (!arrastando) return;
    arrastando = null;
    elemento.style.cursor = 'grab';
    elemento.releasePointerCapture?.(evento.pointerId);
  };
  elemento.addEventListener('pointerup', soltar);
  elemento.addEventListener('pointercancel', soltar);

  const observador = typeof ResizeObserver !== 'undefined'
    ? new ResizeObserver(() => renderizar())
    : null;
  observador?.observe(elemento);

  return palco;
}
