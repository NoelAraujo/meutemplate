import { criarFundoGL } from '../../../fundo-webgl.js';

// Compartilhado pelo editor e pela página de demonstração. A camada é
// independente da área que recebe eventos de digitação e do ponteiro.
export function criarAmbiente(canvas, areaWrap, inicial, aoPausar = (_pausa) => {}) {
    const abort = new AbortController();
    const { signal } = abort;
    let quadro = 0;
    let atraso = 0;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas indisponível.');
    let renderGL = criarFundoGL(canvas, () => {
      renderGL = null;
      inicializarCena();
      agendar();
    }, signal);
    let atualizarFundo = true;
    let cena = inicial.cena;
    let velocidade = inicial.velocidade;
    let veu = inicial.veu;
    let reagirMouse = inicial.mouse;
    let pausarAoDigitar = inicial.digitar;
    let pausadoManual = inicial.pausado;
    let pausadoDigitando = false;
    let timerDigitar = null;

    let W = 1, H = 1, dpr = 1;
    // A lupa mede a largura já ampliada da folha (ou da dupla). A margem
    // esquerda evita os controles de navegação quando os lados são iguais.
    const livro = areaWrap.querySelector('.lupa');
    let eixo = 0, faixa = 0, escalaFogo = 1;
    function posicionarCena() {
      const anterior = eixo, largura = faixa;
      eixo = W / 2;
      faixa = W;
      const raiz = document.documentElement.dataset;
      const dupla = raiz.revista === 'sim' || raiz.paginasPares === 'sim';
      // A grade reserva duas colunas mesmo num documento de uma única página.
      const folha = dupla ? livro?.querySelector('.paginas > .papel:only-of-type') : livro;
      if (folha) {
        const fundo = canvas.getBoundingClientRect();
        const papel = folha.getBoundingClientRect();
        const esquerda = papel.left - fundo.left;
        const direita = fundo.right - papel.right - 56; // navegador de páginas
        const livre = Math.max(esquerda, direita);
        if (papel.width && livre >= 64 && livre < W) {
          faixa = livre;
          eixo = esquerda >= direita ? livre / 2 : W - livre / 2;
        }
      }
      escalaFogo = faixa === W ? 1 : Math.min(1, Math.max(.5, faixa / 430));
      return eixo !== anterior || faixa !== largura;
    }
    let tempo = 0, ultimoTs = performance.now();
    const mouse = { x: 0.5, y: 0.5, tx: 0.5, ty: 0.5, vx: 0, vy: 0, ativo: false };

    // Buffers offscreen reutilizáveis para detalhes estáticos/persistentes
    const offA = document.createElement('canvas');
    const ctxA = offA.getContext('2d');
    const offB = document.createElement('canvas');
    const ctxB = offB.getContext('2d');

    // Estados de cena
    let chuvaGotas = [], chuvaMicro = [], chuvaBokeh = [], chuvaRiscos = [];
    let kois = [], vitorias = [], koiRipples = [];
    let nevoas = [], polens = [], passaros = [];
    let chamas = [], faiscas = [], brasas = [];
    let nuvens = [], passarosSol = [];
    let flocos = [], neveNevoa = [];
    let fumacas = [];
    let estrelasSpace = [], meteorosSpace = [];
    let auroraEstrelas = [], auroraCadentes = [];
    let oceanoPlankton = [];
    let fitas = [], fluxoLimpar = true;

    function rand(a, b) { return a + Math.random() * (b - a); }

    function redimensionar() {
      const r = canvas.getBoundingClientRect();
      if (!r.width || !r.height) return;
      W = Math.max(1, r.width);
      H = Math.max(1, r.height);
      posicionarCena();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      offA.width = Math.round(W); offA.height = Math.round(H);
      offB.width = Math.round(W); offB.height = Math.round(H);
      inicializarCena();
    }

    // ==================== INICIALIZAÇÃO DE CADA CENA ====================
    function inicializarCena() {
      atualizarFundo = true;
      fluxoLimpar = true;

      if (cena === 'vidraca') {
        // OffA = cidade chuvosa desfocada atrás do vidro
        const g = ctxA.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0, '#101b29');
        g.addColorStop(0.55, '#19293a');
        g.addColorStop(1, '#0d151f');
        ctxA.fillStyle = g;
        ctxA.fillRect(0, 0, W, H);
        // Silhuetas de prédios desfocados
        ctxA.fillStyle = '#09111b';
        for (let x = 0; x < W; x += rand(45, 95)) {
          const bw = rand(50, 110), bh = rand(H * 0.25, H * 0.62);
          ctxA.fillRect(x, H - bh, bw, bh);
        }
        // Luzes das janelas e reflexos verticais no asfalto molhado
        for (let i = 0; i < W / 5; i++) {
          const x = rand(0, W), y = rand(H * .42, H * .81);
          ctxA.fillStyle = i % 3 ? '#ffad57' : '#86d9ff';
          ctxA.globalAlpha = rand(.18, .85);
          ctxA.fillRect(x, y, rand(3, 14), rand(4, 12));
          if (y > H * .73) {
            ctxA.globalAlpha *= .45;
            ctxA.fillRect(x, H * .84, rand(3, 16), rand(10, H * .19));
          }
        }
        ctxA.globalAlpha = 1;
        ctxB.filter = 'blur(10px)';
        ctxB.drawImage(offA, -15, -15, W + 30, H + 30);
        ctxB.filter = 'none';
        ctxA.drawImage(offB, 0, 0);
        chuvaBokeh = Array.from({ length: 34 }, () => {
          const pal = ['#ffb74d', '#ffd57e', '#ff7043', '#4dd0e1', '#90caf9', '#fff3e0'];
          return {
            x: rand(0, W), y: rand(H * 0.36, H * 0.88),
            r: rand(9, 49), cor: pal[Math.floor(Math.random() * pal.length)],
            a: rand(0.14, 0.36), fase: rand(0, 6.28),
          };
        });
        // OffB = camada de condensação (embaçamento) que as gotas limpam!
        ctxB.clearRect(0, 0, W, H);
        ctxB.fillStyle = '#c3daec';
        ctxB.fillRect(0, 0, W, H);
        chuvaRiscos = Array.from({ length: 65 }, () => ({ x: rand(0, W), y: rand(0, H), l: rand(25, 65), v: rand(420, 680) }));
        chuvaMicro = Array.from({ length: Math.min(2400, W * H / 650) }, () => ({ x: rand(0, W), y: rand(0, H), r: .45 + Math.random() ** 3 * 2.4 }));
        chuvaGotas = Array.from({ length: 38 }, () => novaGotaVidraca(true));
      }

      else if (cena === 'koi') {
        // OffA = leito de rio com pedras sobrepostas e luz cáustica sutil
        const g = ctxA.createRadialGradient(W * 0.5, H * 0.5, 40, W * 0.5, H * 0.5, Math.max(W, H) * 0.75);
        g.addColorStop(0, '#123638');
        g.addColorStop(0.65, '#0b2528');
        g.addColorStop(1, '#061618');
        ctxA.fillStyle = g;
        ctxA.fillRect(0, 0, W, H);
        const tonsPedra = ['#1d3b3c', '#244545', '#173031', '#2c4c47', '#1a3639', '#324e4a'];
        for (let i = 0; i < 260; i++) {
          const px = rand(-20, W + 20), py = rand(-20, H + 20);
          const rx = rand(12, 42), ry = rx * rand(0.55, 0.9);
          ctxA.save();
          ctxA.translate(px, py); ctxA.rotate(rand(0, Math.PI));
          ctxA.fillStyle = 'rgba(0,0,0,0.28)';
          ctxA.beginPath(); ctxA.ellipse(3, 4, rx, ry, 0, 0, Math.PI * 2); ctxA.fill();
          ctxA.fillStyle = tonsPedra[i % tonsPedra.length];
          ctxA.beginPath(); ctxA.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); ctxA.fill();
          ctxA.fillStyle = 'rgba(180,235,230,0.06)';
          ctxA.beginPath(); ctxA.ellipse(-rx * 0.25, -ry * 0.25, rx * 0.5, ry * 0.4, 0, 0, Math.PI * 2); ctxA.fill();
          ctxA.restore();
        }
        // 7 carpas Koi articuladas (10 segmentos de coluna cada)
        const estilosKoi = [
          { base: '#f7f4ee', manchas: ['#e85d2a', '#d62828'] },       // Kohaku
          { base: '#f7f4ee', manchas: ['#e85d2a', '#1b1b1e'] },       // Sanke
          { base: '#f29f05', manchas: ['#ffd166', '#d95d00'] },       // Yamabuki
          { base: '#e85d2a', manchas: ['#fff8f0', '#222226'] },       // Showa
          { base: '#f4f6f8', manchas: ['#d62828'] },                  // Tancho
        ];
        kois = Array.from({ length: 7 }, (_, idx) => {
          const x = rand(W * 0.1, W * 0.9), y = rand(H * 0.1, H * 0.9);
          const ang = rand(0, 6.28);
          const tam = rand(0.85, 1.32);
          const segs = Array.from({ length: 10 }, (__, s) => ({ x: x - Math.cos(ang) * s * 8 * tam, y: y - Math.sin(ang) * s * 8 * tam }));
          return {
            segs, ang, alvoAng: ang, vel: rand(44, 68), tam,
            fase: rand(0, 6.28), estilo: estilosKoi[idx % estilosKoi.length],
            timerVirar: rand(1.5, 4),
          };
        });
        vitorias = Array.from({ length: 9 }, () => ({
          x: rand(W * 0.05, W * 0.95), y: rand(H * 0.06, H * 0.94),
          r: rand(26, 54), rot: rand(0, 6.28), fase: rand(0, 6.28),
          flor: Math.random() < 0.45,
        }));
        koiRipples = [];
      }

      else if (cena === 'floresta') {
        // OffA = céu amanhecer + 4 planos de montanhas com pinheiros detalhados
        const g = ctxA.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0, '#2a4658');
        g.addColorStop(0.32, '#628496');
        g.addColorStop(0.6, '#c7a995');
        g.addColorStop(0.8, '#e8c49a');
        g.addColorStop(1, '#1c3238');
        ctxA.fillStyle = g;
        ctxA.fillRect(0, 0, W, H);
        // Sol baixo na névoa
        const sol = ctxA.createRadialGradient(W * 0.28, H * 0.42, 10, W * 0.28, H * 0.42, W * 0.38);
        sol.addColorStop(0, 'rgba(255, 240, 200, 0.85)');
        sol.addColorStop(0.35, 'rgba(246, 195, 138, 0.35)');
        sol.addColorStop(1, 'transparent');
        ctxA.fillStyle = sol; ctxA.fillRect(0, 0, W, H);

        // 4 camadas de cordilheiras + silhuetas de pinheiros
        const camadas = [
          { y: H * 0.56, amp: 55, cor: '#3c5a68', arv: 0, nevoa: 'rgba(218, 204, 192, 0.32)' },
          { y: H * 0.66, amp: 46, cor: '#284550', arv: 18, nevoa: 'rgba(205, 214, 218, 0.28)' },
          { y: H * 0.77, amp: 36, cor: '#183038', arv: 28, nevoa: 'rgba(185, 204, 210, 0.22)' },
          { y: H * 0.88, amp: 24, cor: '#0d1e24', arv: 44, nevoa: null },
        ];
        camadas.forEach((c, idx) => {
          ctxA.fillStyle = c.cor;
          ctxA.beginPath(); ctxA.moveTo(0, H);
          const topoY = [];
          for (let x = 0; x <= W; x += 12) {
            const y = c.y - Math.sin(x * 0.004 + idx * 1.9) * c.amp - Math.cos(x * 0.011 - idx) * (c.amp * 0.45);
            topoY.push({ x, y });
            ctxA.lineTo(x, y);
          }
          ctxA.lineTo(W, H); ctxA.closePath(); ctxA.fill();
          // Pinheiros ao longo da crista
          if (c.arv > 0) {
            for (let i = 0; i < topoY.length; i++) {
              if (Math.random() < 0.62) {
                const p = topoY[i];
                const h = c.arv * rand(0.65, 1.45);
                const w = h * 0.34;
                ctxA.beginPath();
                ctxA.moveTo(p.x, p.y - h);
                ctxA.lineTo(p.x - w * 0.55, p.y - h * 0.58);
                ctxA.lineTo(p.x - w * 0.25, p.y - h * 0.58);
                ctxA.lineTo(p.x - w * 0.82, p.y - h * 0.22);
                ctxA.lineTo(p.x - w * 0.35, p.y - h * 0.22);
                ctxA.lineTo(p.x - w, p.y + 8);
                ctxA.lineTo(p.x + w, p.y + 8);
                ctxA.lineTo(p.x + w * 0.35, p.y - h * 0.22);
                ctxA.lineTo(p.x + w * 0.82, p.y - h * 0.22);
                ctxA.lineTo(p.x + w * 0.25, p.y - h * 0.58);
                ctxA.lineTo(p.x + w * 0.55, p.y - h * 0.58);
                ctxA.closePath(); ctxA.fill();
              }
            }
          }
          if (c.nevoa) {
            const ng = ctxA.createLinearGradient(0, c.y - 30, 0, c.y + 95);
            ng.addColorStop(0, 'transparent'); ng.addColorStop(0.5, c.nevoa); ng.addColorStop(1, 'transparent');
            ctxA.fillStyle = ng; ctxA.fillRect(0, c.y - 30, W, 125);
          }
        });

        nevoas = Array.from({ length: 16 }, (_, i) => ({
          x: rand(-200, W + 200), y: rand(H * 0.48, H * 0.92),
          rx: rand(180, 380), ry: rand(42, 95),
          v: rand(8, 22) * (i % 2 === 0 ? 1 : 0.6), a: rand(0.08, 0.19),
        }));
        polens = Array.from({ length: 55 }, () => ({
          x: rand(0, W), y: rand(0, H), r: rand(1, 2.6),
          vx: rand(6, 18), vy: rand(-6, 6), fase: rand(0, 6.28),
        }));
        passaros = Array.from({ length: 5 }, (_, i) => ({
          x: rand(0, W), y: rand(H * 0.16, H * 0.42),
          v: rand(22, 36), tam: rand(4, 7.5), fase: i * 1.4,
        }));
      }

      else if (cena === 'lareira') {
        // OffA = parede de tijolos rústicos com argamassa, relevo e fuligem da lareira
        ctxA.fillStyle = '#0e0807';
        ctxA.fillRect(0, 0, W, H);
        const bw = 66, bh = 28;
        for (let row = 0; row * bh < H + bh; row++) {
          const offset = (row % 2) * (bw / 2);
          for (let col = -1; col * bw < W + bw; col++) {
            const x = col * bw + offset, y = row * bh;
            const lum = rand(22, 42);
            const r = Math.round(lum + rand(14, 24));
            const gr = Math.round(lum + rand(0, 5));
            const b = Math.round(Math.max(8, lum - rand(4, 9)));
            ctxA.fillStyle = `rgb(${r}, ${gr}, ${b})`;
            ctxA.fillRect(x + 3, y + 3, bw - 6, bh - 6);
            // Borda superior iluminada e sombra inferior de cada tijolo
            ctxA.fillStyle = 'rgba(255, 200, 160, 0.05)';
            ctxA.fillRect(x + 3, y + 3, bw - 6, 2);
            ctxA.fillStyle = 'rgba(0, 0, 0, 0.35)';
            ctxA.fillRect(x + 3, y + bh - 5, bw - 6, 2);
          }
        }
        chamas = Array.from({ length: 110 }, () => novaChama(true));
        faiscas = Array.from({ length: 85 }, () => novaFaisca(true));
        brasas = Array.from({ length: 42 }, () => ({
          x: W * 0.5 + rand(-195, 195), y: H - rand(20, 62),
          r: rand(4, 15), fase: rand(0, 6.28),
        }));
      }

      else if (cena === 'nuvens') {
        // OffA = céu crepuscular de 7 faixas + cirros sutis de alta altitude + estrelas do zênite
        const sky = ctxA.createLinearGradient(0, 0, 0, H);
        sky.addColorStop(0, '#101833');
        sky.addColorStop(0.18, '#262952');
        sky.addColorStop(0.38, '#5a3d68');
        sky.addColorStop(0.56, '#9c4e66');
        sky.addColorStop(0.73, '#d97254');
        sky.addColorStop(0.87, '#f4a862');
        sky.addColorStop(1, '#ffe0a3');
        ctxA.fillStyle = sky;
        ctxA.fillRect(0, 0, W, H);

        // Estrelas muito sutis no topo do céu
        for (let i = 0; i < 48; i++) {
          const sy = rand(0, H * 0.32);
          ctxA.fillStyle = `rgba(255, 248, 238, ${(1 - sy / (H * 0.34)) * rand(0.15, 0.5)})`;
          ctxA.beginPath(); ctxA.arc(rand(0, W), sy, rand(0.5, 1.2), 0, Math.PI * 2); ctxA.fill();
        }

        // Cirros altos (fiapos suaves alongados)
        for (let i = 0; i < 18; i++) {
          const cx = rand(-60, W + 60), cy = rand(H * 0.08, H * 0.44);
          const cw = rand(140, 340), ch = rand(10, 26);
          const cg = ctxA.createRadialGradient(cx, cy, 4, cx, cy, cw * 0.55);
          cg.addColorStop(0, 'rgba(255, 210, 175, 0.14)');
          cg.addColorStop(0.5, 'rgba(235, 165, 155, 0.06)');
          cg.addColorStop(1, 'transparent');
          ctxA.save();
          ctxA.translate(cx, cy); ctxA.scale(1, ch / (cw * 0.55));
          ctxA.fillStyle = cg;
          ctxA.beginPath(); ctxA.arc(0, 0, cw * 0.55, 0, Math.PI * 2); ctxA.fill();
          ctxA.restore();
        }

        // Gera sprites volumétricos de nuvens cúmulos (sem bordas circulares duras!)
        function criarSpriteNuvem(z) {
          const sw = Math.round(rand(290, 480) * z);
          const sh = Math.round(rand(140, 220) * z);
          const sc = document.createElement('canvas');
          sc.width = sw; sc.height = sh;
          const sctx = sc.getContext('2d');
          const puffs = [];
          const count = Math.round(38 + z * 24);
          for (let p = 0; p < count; p++) {
            const t = rand(-1, 1);
            const arch = Math.cos(t * Math.PI * 0.5);
            const px = sw * 0.5 + t * sw * 0.34 + rand(-18, 18) * z;
            const py = sh * 0.62 - arch * sh * 0.28 + rand(-14, 18) * z;
            const pr = rand(24, 58) * z * (0.55 + arch * 0.55);
            puffs.push({ px, py, pr, arch });
          }
          sctx.filter = `blur(${Math.max(2, Math.round(4 * z))}px)`;
          // 1) Halo dourado/âmbar iluminado por baixo (luz do sol poente)
          for (const pf of puffs) {
            const g = sctx.createRadialGradient(pf.px, pf.py + pf.pr * 0.22, 0, pf.px, pf.py + pf.pr * 0.22, pf.pr * 1.12);
            g.addColorStop(0, z > 0.75 ? 'rgba(255, 224, 156, 0.42)' : 'rgba(255, 200, 140, 0.32)');
            g.addColorStop(0.55, 'rgba(248, 146, 98, 0.22)');
            g.addColorStop(1, 'transparent');
            sctx.fillStyle = g;
            sctx.beginPath(); sctx.arc(pf.px, pf.py + pf.pr * 0.22, pf.pr * 1.12, 0, Math.PI * 2); sctx.fill();
          }
          // 2) Corpo médio quente (salmão / rosa crepuscular)
          for (const pf of puffs) {
            const g = sctx.createRadialGradient(pf.px, pf.py, 0, pf.px, pf.py, pf.pr);
            g.addColorStop(0, z > 0.75 ? 'rgba(214, 114, 118, 0.45)' : 'rgba(182, 102, 122, 0.34)');
            g.addColorStop(0.65, 'rgba(136, 76, 110, 0.22)');
            g.addColorStop(1, 'transparent');
            sctx.fillStyle = g;
            sctx.beginPath(); sctx.arc(pf.px, pf.py, pf.pr, 0, Math.PI * 2); sctx.fill();
          }
          // 3) Sombra superior / núcleo profundo em violeta-ardósia (volume 3D)
          for (const pf of puffs) {
            if (pf.arch < 0.2) continue;
            const sy = pf.py - pf.pr * 0.2;
            const g = sctx.createRadialGradient(pf.px, sy, 0, pf.px, sy, pf.pr * 0.85);
            g.addColorStop(0, z > 0.75 ? 'rgba(54, 38, 74, 0.46)' : 'rgba(68, 48, 86, 0.32)');
            g.addColorStop(0.6, 'rgba(72, 48, 86, 0.16)');
            g.addColorStop(1, 'transparent');
            sctx.fillStyle = g;
            sctx.beginPath(); sctx.arc(pf.px, sy, pf.pr * 0.85, 0, Math.PI * 2); sctx.fill();
          }
          // 4) Filete de prata/ouro vivo na borda voltada ao sol
          for (const pf of puffs) {
            const ly = pf.py + pf.pr * 0.44;
            const g = sctx.createRadialGradient(pf.px, ly, 0, pf.px, ly, pf.pr * 0.55);
            g.addColorStop(0, 'rgba(255, 242, 198, 0.42)');
            g.addColorStop(1, 'transparent');
            sctx.fillStyle = g;
            sctx.beginPath(); sctx.arc(pf.px, ly, pf.pr * 0.55, 0, Math.PI * 2); sctx.fill();
          }
          sctx.filter = 'none';
          return sc;
        }

        nuvens = Array.from({ length: renderGL ? 0 : 16 }, (_, i) => {
          const z = i < 5 ? 0.52 : i < 11 ? 0.78 : 1.08;
          const sprite = criarSpriteNuvem(z);
          return {
            sprite, w: sprite.width, h: sprite.height,
            x: rand(-220, W + 220),
            y: i < 5 ? rand(H * 0.42, H * 0.68) : i < 11 ? rand(H * 0.18, H * 0.56) : rand(H * 0.04, H * 0.44),
            z, v: rand(6, 16) * z, a: i < 5 ? 0.72 : i < 11 ? 0.88 : 0.96,
          };
        });
        passarosSol = Array.from({ length: 7 }, (_, i) => ({
          x: W * 0.25 + i * 16 + rand(-6, 6), y: H * 0.64 + Math.abs(i - 3) * 7 + rand(-4, 4),
          v: rand(16, 21), tam: rand(3.2, 5.2), fase: i * 0.9,
        }));
      }

      else if (cena === 'neve') {
        // OffA = céu de inverno + floresta nevada ao fundo + banco de neve no chão + lampião vitoriano
        const sky = ctxA.createLinearGradient(0, 0, 0, H);
        sky.addColorStop(0, '#040812');
        sky.addColorStop(0.45, '#0b1628');
        sky.addColorStop(0.8, '#162740');
        sky.addColorStop(1, '#1e334d');
        ctxA.fillStyle = sky;
        ctxA.fillRect(0, 0, W, H);

        // Estrelas frias discretas no alto
        for (let i = 0; i < 65; i++) {
          const sy = rand(0, H * 0.48);
          ctxA.fillStyle = `rgba(215, 232, 255, ${(1 - sy / (H * 0.5)) * rand(0.15, 0.55)})`;
          ctxA.beginPath(); ctxA.arc(rand(0, W), sy, rand(0.5, 1.3), 0, Math.PI * 2); ctxA.fill();
        }

        const lx = W * .8, ly = H * .24;
        pintarInverno(ctxA, lx, ly);

        // 4 camadas realistas de neve (poeira distante, flocos médios, cristais nítidos, bokeh gigante)
        flocos = Array.from({ length: 240 }, (_, i) => {
          const camada = i < 105 ? 0 : i < 185 ? 1 : i < 224 ? 2 : 3;
          const z = camada === 0 ? 0.32 : camada === 1 ? 0.65 : camada === 2 ? 1.05 : 2.1;
          return {
            x: rand(0, W), y: rand(0, H), z, camada,
            r: camada === 3 ? rand(11, 24) : (1.1 + Math.random() * 2.3) * z,
            vy: (24 + Math.random() * 40) * (camada === 3 ? 1.35 : z),
            vx: rand(-8, 16) * z,
            fase: rand(0, 6.28),
            rot: rand(0, 6.28),
          };
        });
        neveNevoa = Array.from({ length: 8 }, () => ({
          x: lx + rand(-180, 120), y: rand(ly + 30, H * 0.88),
          r: rand(90, 180), v: rand(12, 26), a: rand(0.03, 0.07),
        }));
      }

      else if (cena === 'incenso') {
        fumacas = Array.from({ length: 110 }, (_, i) => ({
          x: W * 0.5 + rand(-6, 6), y: H - 55 - i * (H / 110),
          vx: 0, vy: -rand(28, 48), r: rand(10, 48),
          idade: i / 110, fase: rand(0, 6.28),
        }));
      }

      else if (cena === 'nebulosa') {
        // OffA = nebulosa volumétrica estilo Hubble pré-renderizada
        ctxA.fillStyle = '#050711';
        ctxA.fillRect(0, 0, W, H);
        const nuvensEspaco = [
          { x: W * 0.26, y: H * 0.38, r: W * 0.42, c: 'rgba(168, 52, 196, 0.22)' },
          { x: W * 0.68, y: H * 0.56, r: W * 0.46, c: 'rgba(22, 178, 170, 0.22)' },
          { x: W * 0.48, y: H * 0.48, r: W * 0.34, c: 'rgba(59, 130, 246, 0.18)' },
          { x: W * 0.35, y: H * 0.64, r: W * 0.28, c: 'rgba(244, 158, 76, 0.14)' },
          { x: W * 0.72, y: H * 0.26, r: W * 0.3, c: 'rgba(236, 72, 153, 0.15)' },
        ];
        for (const n of nuvensEspaco) {
          for (let k = 0; k < 5; k++) {
            const nx = n.x + rand(-90, 90), ny = n.y + rand(-70, 70), nr = n.r * rand(0.45, 0.95);
            const g = ctxA.createRadialGradient(nx, ny, 0, nx, ny, nr);
            g.addColorStop(0, n.c); g.addColorStop(1, 'transparent');
            ctxA.fillStyle = g;
            ctxA.beginPath(); ctxA.arc(nx, ny, nr, 0, Math.PI * 2); ctxA.fill();
          }
        }
        const temps = ['#cfe8ff', '#ffffff', '#fff2d6', '#ffd2a1', '#b4d6ff'];
        estrelasSpace = Array.from({ length: 280 }, (_, i) => ({
          x: rand(0, W), y: rand(0, H),
          r: i < 14 ? rand(1.9, 3.1) : rand(0.5, 1.5),
          brilho: i < 14, cor: temps[i % temps.length],
          fase: rand(0, 6.28), vel: rand(0.8, 3.2), z: rand(0.2, 1.0),
        }));
        meteorosSpace = [];
      }

      else if (cena === 'aurora') {
        auroraEstrelas = Array.from({ length: 490 }, () => ({
          x: rand(0, W), y: rand(0, H * 0.65), r: .32 + Math.random() ** 5 * 1.03, fase: rand(0, 6.28), vel: rand(1, 3),
        }));
        auroraCadentes = [];
      }

      else if (cena === 'noronha') prepararNoronha();
      else if (cena === 'oceano') {
        oceanoPlankton = Array.from({ length: 85 }, () => ({
          x: rand(0, W), y: rand(H * 0.45, H * 0.98), r: rand(1, 2.5), fase: rand(0, 6.28), vx: rand(10, 26),
        }));
      }

      else if (cena === 'fluxo') {
        fitas = Array.from({ length: 260 }, (_, i) => ({
          x: rand(0, W), y: rand(0, H), idade: rand(0, 140), vida: rand(90, 200),
          cor: i % 4, esp: rand(0.9, 1.8),
        }));
      }
    }

    function novaGotaVidraca(aleatoria) {
      return {
        x: rand(10, W - 10), y: aleatoria ? rand(0, H) : rand(-60, -10),
        r: rand(3.2, 7.2), vy: 0, parada: rand(0, 1.8), osc: rand(0, 6.28),
      };
    }

    function novaChama(aleatoria) {
      const spread = rand(-155, 155);
      const centro = 1 - Math.abs(spread) / 170;
      return {
        x: W * 0.5 + spread,
        y: aleatoria ? H - rand(35, 220 * centro + 60) : H - rand(28, 52),
        vx: rand(-14, 14), vy: -rand(70, 165) * (0.65 + centro * 0.55),
        r: rand(18, 52) * (0.6 + centro * 0.5),
        vida: aleatoria ? rand(0.1, 1) : 1,
        decai: rand(0.55, 1.05),
        fase: rand(0, 6.28),
      };
    }

    function novaFaisca(aleatoria) {
      return {
        x: W * 0.5 + rand(-180, 180),
        y: aleatoria ? rand(H * 0.25, H - 30) : H - rand(30, 80),
        vx: rand(-26, 26), vy: -rand(55, 145),
        r: rand(1, 2.5), vida: aleatoria ? rand(0.1, 1) : 1,
        decai: rand(0.22, 0.52), fase: rand(0, 6.28),
      };
    }

    // ==================== RENDERIZADORES ====================

    // 1. CAFÉ NA CHUVA (VIDRO EMBAÇADO + RASTRO REAL)
    function desenharVidraca(dt, pausado) {
      ctx.drawImage(offA, 0, 0, W, H);
      const px = reagirMouse ? (mouse.x - 0.5) * 28 : 0;
      const py = reagirMouse ? (mouse.y - 0.5) * 18 : 0;

      // Luzes bokeh da rua lá fora
      for (const b of chuvaBokeh) {
        const bx = b.x + Math.sin(tempo * 0.25 + b.fase) * 10 + px * 0.5;
        const by = b.y + Math.cos(tempo * 0.2 + b.fase) * 8 + py * 0.5;
        const g = ctx.createRadialGradient(bx, by, 0, bx, by, b.r);
        g.addColorStop(0, b.cor);
        g.addColorStop(0.74, b.cor + 'bb');
        g.addColorStop(1, 'transparent');
        ctx.globalAlpha = b.a;
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(bx, by, b.r, 0, Math.PI * 2); ctx.fill();
      }

      // Chuva caindo lá fora (riscos diagonais finos)
      ctx.strokeStyle = 'rgba(200, 228, 250, 0.075)';
      ctx.lineWidth = 1;
      ctx.globalAlpha = 1;
      for (const r of chuvaRiscos) {
        if (!pausado) {
          r.y += r.v * dt * velocidade;
          r.x -= r.v * 0.12 * dt * velocidade;
          if (r.y > H + 40) { r.y = -40; r.x = rand(0, W + 120); }
        }
        ctx.beginPath(); ctx.moveTo(r.x, r.y); ctx.lineTo(r.x - r.l * 0.12, r.y + r.l); ctx.stroke();
      }

      // Regenera levemente a condensação no vidro (offB)
      if (!pausado) {
        ctxB.globalCompositeOperation = 'source-over';
        ctxB.fillStyle = `rgba(195, 218, 236, ${1 - Math.exp(-dt * velocidade * 0.42)})`;
        ctxB.fillRect(0, 0, W, H);
      }

      // Atualiza gotas e limpa a condensação por onde elas passam!
      ctxB.globalCompositeOperation = 'destination-out';
      for (let i = 0; i < chuvaGotas.length; i++) {
        const g = chuvaGotas[i];
        if (!pausado) {
          const passo = dt * velocidade;
          const x = g.x, y = g.y;
          g.parada -= passo;
          if (g.parada <= 0 && Math.random() < passo * 4 / g.r) g.parada = rand(.25, 1.8);
          const alvo = g.parada > 0 ? 0 : 3 * g.r ** 2;
          g.vy += (alvo - g.vy) * (1 - Math.exp(-passo * 9));
          g.y += g.vy * passo;
          g.x += (g.y - y) * (.07 * Math.sin(y * .027 + g.osc) + .035 * Math.sin(y * .13));
          for (let j = i + 1; j < chuvaGotas.length; j++) {
            const outra = chuvaGotas[j];
            if (outra.y < 0 || Math.hypot(g.x - outra.x, g.y - outra.y) > g.r + outra.r) continue;
            g.r = Math.min(9, Math.cbrt(g.r ** 3 + outra.r ** 3));
            g.parada = 0;
            chuvaGotas[j] = novaGotaVidraca(false);
          }
          ctxB.strokeStyle = '#0008';
          ctxB.lineCap = 'round';
          ctxB.lineWidth = g.r * 1.3;
          ctxB.beginPath(); ctxB.moveTo(x, y); ctxB.lineTo(g.x, g.y); ctxB.stroke();

          if (g.y > H + 25) chuvaGotas[i] = novaGotaVidraca(false);
        }
      }
      ctxB.globalCompositeOperation = 'source-over';

      // Desenha camada de condensação (vidro embaçado com trilhas limpas)
      ctx.globalAlpha = 0.115;
      ctx.drawImage(offB, 0, 0, W, H);
      ctx.globalAlpha = 1;

      // Microgotículas paradas no vidro
      for (const m of chuvaMicro) {
        ctx.fillStyle = 'rgba(2, 10, 19, 0.52)';
        ctx.beginPath(); ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.55)';
        ctx.beginPath(); ctx.arc(m.x - m.r * 0.3, m.y + m.r * 0.43, m.r * 0.32, 0, Math.PI * 2); ctx.fill();
      }

      // Gotas principais com refração, sombra e brilho especular
      for (const g of chuvaGotas) {
        ctx.fillStyle = 'rgba(2, 8, 16, 0.34)';
        ctx.beginPath(); ctx.ellipse(g.x + 1.5, g.y + 2.4, g.r * 0.85, g.r * 1.25, 0, 0, Math.PI * 2); ctx.fill();

        const grad = ctx.createRadialGradient(g.x - g.r * 0.25, g.y + g.r * 0.62, 0.4, g.x, g.y, g.r * 1.25);
        grad.addColorStop(0, 'rgba(255,255,255,0.88)');
        grad.addColorStop(0.35, 'rgba(205,232,250,0.49)');
        grad.addColorStop(0.85, 'rgba(1,8,17,0.76)');
        grad.addColorStop(1, 'rgba(255,240,210,0.55)');
        ctx.fillStyle = grad;
        ctx.beginPath(); ctx.ellipse(g.x, g.y, g.r * 0.82, g.r * (1 + g.vy / 460), 0, 0, Math.PI * 2); ctx.fill();

        // Reflexo especular nítido
        ctx.fillStyle = 'rgba(255,255,255,0.82)';
        ctx.beginPath(); ctx.arc(g.x - g.r * 0.25, g.y - g.r * 0.42, g.r * 0.22, 0, Math.PI * 2); ctx.fill();
      }
    }

    // 2. LAGO DE CARPAS KOI (COLUNA ARTICULADA REALISTA)
    function desenharKoi(dt, pausado) {
      ctx.drawImage(offA, 0, 0, W, H);

      // Cáustica suave dançando no fundo do lago
      ctx.save();
      ctx.globalAlpha = 0.08;
      ctx.strokeStyle = '#9ef0f0';
      ctx.lineWidth = 2;
      for (let i = 0; !renderGL && i < 6; i++) {
        ctx.beginPath();
        for (let x = 0; x <= W; x += 40) {
          const y = (H / 6) * i + Math.sin(x * 0.008 + tempo * 0.8 + i) * 32;
          if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      ctx.restore();

      const mx = mouse.x * W, my = mouse.y * H;

      // Atualiza e desenha cada Carpa Koi
      for (const k of kois) {
        if (!pausado) {
          k.timerVirar -= dt * velocidade;
          if (k.timerVirar <= 0) {
            k.timerVirar = rand(1.8, 4.5);
            k.alvoAng += rand(-1.3, 1.3);
          }
          // Foge gentilmente ou curva ao redor do mouse
          const cab = k.segs[0];
          if (reagirMouse && mouse.ativo) {
            const dx = cab.x - mx, dy = cab.y - my;
            const d = Math.hypot(dx, dy);
            if (d < 140 && d > 1) k.alvoAng = Math.atan2(dy, dx);
          }
          // Mantém dentro do lago com curvas suaves
          if (cab.x < 70) k.alvoAng = rand(-0.6, 0.6);
          else if (cab.x > W - 70) k.alvoAng = Math.PI + rand(-0.6, 0.6);
          if (cab.y < 70) k.alvoAng = Math.PI * 0.5 + rand(-0.6, 0.6);
          else if (cab.y > H - 70) k.alvoAng = -Math.PI * 0.5 + rand(-0.6, 0.6);

          let diff = k.alvoAng - k.ang;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          k.ang += diff * Math.min(1, dt * 2.1 * velocidade);

          const nado = Math.sin(tempo * 5.2 + k.fase) * 0.14;
          const passo = k.vel * dt * velocidade;
          cab.x += Math.cos(k.ang + nado) * passo;
          cab.y += Math.sin(k.ang + nado) * passo;

          // Cinemática inversa da coluna (10 segmentos)
          const distSeg = 8.2 * k.tam;
          for (let s = 1; s < k.segs.length; s++) {
            const ant = k.segs[s - 1], cur = k.segs[s];
            const dx = cur.x - ant.x, dy = cur.y - ant.y;
            const a = Math.atan2(dy, dx);
            cur.x = ant.x + Math.cos(a) * distSeg;
            cur.y = ant.y + Math.sin(a) * distSeg;
          }
        }

        // Perfil de largura da carpa ao longo dos 10 segmentos
        const larguras = [9.5, 13, 13.5, 12, 9.8, 7.6, 5.5, 3.8, 2.5, 1.5].map(v => v * k.tam);

        // Sombra projetada no fundo do rio
        ctx.save();
        ctx.translate(14, 18);
        ctx.fillStyle = 'rgba(0, 8, 10, 0.36)';
        for (let s = 0; s < k.segs.length; s++) {
          ctx.beginPath(); ctx.arc(k.segs[s].x, k.segs[s].y, larguras[s], 0, Math.PI * 2); ctx.fill();
        }
        ctx.restore();

        // Nadadeiras peitorais
        const p2 = k.segs[2], p1 = k.segs[1];
        const angCorpo = Math.atan2(p1.y - p2.y, p1.x - p2.x);
        const bate = Math.sin(tempo * 5.2 + k.fase) * 0.25;
        ctx.fillStyle = 'rgba(255, 248, 238, 0.52)';
        for (const lado of [-1, 1]) {
          ctx.save();
          ctx.translate(p2.x, p2.y);
          ctx.rotate(angCorpo + lado * (1.15 + bate * lado));
          ctx.beginPath(); ctx.ellipse(10 * k.tam, 0, 12 * k.tam, 5 * k.tam, 0, 0, Math.PI * 2); ctx.fill();
          ctx.restore();
        }

        // Cauda translúcida
        const cauda = k.segs[9], pre = k.segs[8];
        const angCauda = Math.atan2(cauda.y - pre.y, cauda.x - pre.x);
        ctx.save();
        ctx.translate(cauda.x, cauda.y);
        ctx.rotate(angCauda + Math.sin(tempo * 6 + k.fase) * 0.25);
        ctx.fillStyle = 'rgba(255, 244, 232, 0.58)';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(10 * k.tam, -11 * k.tam, 20 * k.tam, -7 * k.tam);
        ctx.quadraticCurveTo(13 * k.tam, 0, 20 * k.tam, 7 * k.tam);
        ctx.quadraticCurveTo(10 * k.tam, 11 * k.tam, 0, 0);
        ctx.fill();
        ctx.restore();

        // Corpo (de trás para frente)
        for (let s = k.segs.length - 1; s >= 0; s--) {
          ctx.fillStyle = k.estilo.base;
          ctx.beginPath(); ctx.arc(k.segs[s].x, k.segs[s].y, larguras[s], 0, Math.PI * 2); ctx.fill();
          if (s === 1 || s === 3 || s === 5) {
            ctx.fillStyle = k.estilo.manchas[(s === 5 && k.estilo.manchas[1]) ? 1 : 0];
            ctx.beginPath(); ctx.arc(k.segs[s].x, k.segs[s].y, larguras[s] * 0.78, 0, Math.PI * 2); ctx.fill();
          }
        }
        // Olhos
        const c0 = k.segs[0];
        ctx.fillStyle = '#111';
        for (const lado of [-1, 1]) {
          const ex = c0.x + Math.cos(angCorpo + lado * 0.85) * 6.2 * k.tam;
          const ey = c0.y + Math.sin(angCorpo + lado * 0.85) * 6.2 * k.tam;
          ctx.beginPath(); ctx.arc(ex, ey, 1.5 * k.tam, 0, Math.PI * 2); ctx.fill();
        }
      }

      // Ondulações na superfície da água
      for (let i = koiRipples.length - 1; i >= 0; i--) {
        const r = koiRipples[i];
        if (!pausado) { r.rad += 68 * dt * velocidade; r.a -= dt * 0.45 * velocidade; }
        if (r.a <= 0) { koiRipples.splice(i, 1); continue; }
        ctx.strokeStyle = `rgba(210, 250, 248, ${r.a * 0.5})`;
        ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.arc(r.x, r.y, r.rad, 0, Math.PI * 2); ctx.stroke();
      }

      // Folhas de vitória-régia / lótus flutuando na superfície
      for (const v of vitorias) {
        const vx = v.x + Math.sin(tempo * 0.5 + v.fase) * 4;
        const vy = v.y + Math.cos(tempo * 0.45 + v.fase) * 3;
        ctx.save();
        ctx.translate(vx, vy);
        ctx.rotate(v.rot + Math.sin(tempo * 0.3 + v.fase) * 0.06);
        // Sombra na água
        ctx.fillStyle = 'rgba(0, 10, 12, 0.38)';
        ctx.beginPath(); ctx.arc(6, 8, v.r, 0.18, Math.PI * 2 - 0.18); ctx.lineTo(6, 8); ctx.fill();
        // Folha
        const fg = ctx.createRadialGradient(-v.r * 0.2, -v.r * 0.2, 2, 0, 0, v.r);
        fg.addColorStop(0, '#3e8e5c');
        fg.addColorStop(1, '#1e5237');
        ctx.fillStyle = fg;
        ctx.beginPath(); ctx.arc(0, 0, v.r, 0.16, Math.PI * 2 - 0.16); ctx.lineTo(0, 0); ctx.closePath(); ctx.fill();
        // Nervuras sutis
        ctx.strokeStyle = 'rgba(140, 220, 165, 0.22)';
        ctx.lineWidth = 1;
        for (let a = 0.5; a < Math.PI * 2 - 0.3; a += 0.65) {
          ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * v.r * 0.85, Math.sin(a) * v.r * 0.85); ctx.stroke();
        }
        if (v.flor) {
          for (let p = 0; p < 8; p++) {
            ctx.save(); ctx.rotate((p / 8) * Math.PI * 2);
            ctx.fillStyle = p % 2 === 0 ? '#ffd6e0' : '#ffb3c6';
            ctx.beginPath(); ctx.ellipse(8, 0, 8, 3.5, 0, 0, Math.PI * 2); ctx.fill();
            ctx.restore();
          }
          ctx.fillStyle = '#ffd166';
          ctx.beginPath(); ctx.arc(0, 0, 3.5, 0, Math.PI * 2); ctx.fill();
        }
        ctx.restore();
      }
    }

    // 3. FLORESTA COM NEBLINA E RAIOS DE SOL
    function desenharFloresta(dt, pausado) {
      ctx.drawImage(offA, 0, 0, W, H);
      const shiftX = reagirMouse ? (mouse.x - 0.5) * 28 : 0;

      ctx.save();
      if (renderGL) ctx.globalAlpha = .18;
      // Raios crepusculares oblíquos
      for (let i = 0; i < 5; i++) {
        const rx = W * (0.14 + i * 0.16) + Math.sin(tempo * 0.25 + i) * 24 + shiftX * 0.3;
        const g = ctx.createLinearGradient(rx, 0, rx + 260, H * 0.9);
        g.addColorStop(0, 'rgba(255, 236, 195, 0.16)');
        g.addColorStop(0.6, 'rgba(255, 226, 180, 0.06)');
        g.addColorStop(1, 'transparent');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(rx - 30, 0); ctx.lineTo(rx + 55, 0);
        ctx.lineTo(rx + 310, H); ctx.lineTo(rx + 170, H);
        ctx.closePath(); ctx.fill();
      }

      ctx.restore();
      // Bancos de névoa correndo entre os pinheiros
      for (const n of nevoas) {
        if (!pausado) {
          n.x += n.v * dt * velocidade;
          if (n.x - n.rx > W + 100) n.x = -n.rx - 80;
        }
        const g = ctx.createRadialGradient(n.x, n.y, 10, n.x, n.y, n.rx);
        g.addColorStop(0, `rgba(225, 236, 240, ${n.a})`);
        g.addColorStop(1, 'transparent');
        ctx.save();
        ctx.translate(n.x, n.y); ctx.scale(1, n.ry / n.rx);
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(0, 0, n.rx, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }

      // Pássaros planando ao longe
      ctx.strokeStyle = 'rgba(20, 38, 46, 0.65)';
      ctx.lineWidth = 1.4;
      for (const b of passaros) {
        if (!pausado) {
          b.x += b.v * dt * velocidade;
          b.y += Math.sin(tempo * 1.4 + b.fase) * 6 * dt;
          if (b.x > W + 40) { b.x = -40; b.y = rand(H * 0.16, H * 0.44); }
        }
        const asa = Math.sin(tempo * 6 + b.fase) * b.tam * 0.7;
        ctx.beginPath();
        ctx.moveTo(b.x - b.tam, b.y - asa);
        ctx.quadraticCurveTo(b.x - b.tam * 0.4, b.y - b.tam * 0.4, b.x, b.y);
        ctx.quadraticCurveTo(b.x + b.tam * 0.4, b.y - b.tam * 0.4, b.x + b.tam, b.y - asa);
        ctx.stroke();
      }

      // Pólen iluminado flutuando
      for (const p of polens) {
        if (!pausado) {
          p.x += (p.vx + Math.sin(tempo + p.fase) * 8) * dt * velocidade;
          p.y += (p.vy + Math.cos(tempo * 0.8 + p.fase) * 6) * dt * velocidade;
          if (p.x > W + 10) p.x = -10;
          if (p.y < -10) p.y = H + 10; if (p.y > H + 10) p.y = -10;
        }
        const a = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(tempo * 2 + p.fase));
        ctx.fillStyle = `rgba(255, 244, 210, ${a})`;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
      }
    }

    // 4. LAREIRA À NOITE
    function desenharLareira(dt, pausado) {
      ctx.drawImage(offA, 0, 0, W, H);
      const pulso = 0.88 + 0.12 * Math.sin(tempo * 7.5) + 0.06 * Math.sin(tempo * 17.3);

      // Fuligem natural acima do centro do fogo
      const fuligem = ctx.createRadialGradient(eixo, H * 0.72, 20, eixo, H * 0.48, W * 0.36);
      fuligem.addColorStop(0, 'rgba(4, 2, 2, 0.55)');
      fuligem.addColorStop(1, 'transparent');
      ctx.fillStyle = fuligem; ctx.fillRect(0, 0, W, H);

      // Clarão quente na parede de tijolos
      const luz = ctx.createRadialGradient(eixo, H - 55, 20, eixo, H - 120, Math.max(W, H) * 0.72);
      luz.addColorStop(0, `rgba(255, 145, 36, ${0.52 * pulso})`);
      luz.addColorStop(0.45, `rgba(180, 52, 12, ${0.24 * pulso})`);
      luz.addColorStop(1, 'rgba(6, 3, 4, 0.72)');
      ctx.fillStyle = luz;
      ctx.fillRect(0, 0, W, H);

      ctx.translate(eixo, 0);
      ctx.scale(escalaFogo, 1);
      ctx.translate(-W / 2, 0);
      // Toras de madeira carbonizadas
      ctx.save();
      ctx.fillStyle = '#1b0f0c';
      ctx.beginPath(); ctx.roundRect(W * 0.5 - 185, H - 54, 370, 34, 14); ctx.fill();
      ctx.rotate(-0.08);
      ctx.restore();
      ctx.fillStyle = '#23130f';
      ctx.beginPath(); ctx.ellipse(W * 0.5 - 65, H - 36, 130, 22, -0.1, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(W * 0.5 + 75, H - 34, 125, 20, 0.12, 0, Math.PI * 2); ctx.fill();

      // Brasas pulsantes nas toras
      for (const b of brasas) {
        const p = 0.55 + 0.45 * Math.sin(tempo * 3.5 + b.fase);
        const g = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r * 1.5);
        g.addColorStop(0, `rgba(255, 220, 120, ${0.85 * p})`);
        g.addColorStop(0.5, `rgba(255, 78, 12, ${0.65 * p})`);
        g.addColorStop(1, 'transparent');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(b.x, b.y, b.r * 1.5, 0, Math.PI * 2); ctx.fill();
      }

      // Chamas volumétricas com blend aditivo
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const vento = reagirMouse ? (mouse.x - 0.5) * 45 : 0;
      for (let i = 0; i < chamas.length; i++) {
        const c = chamas[i];
        if (!pausado) {
          c.vida -= c.decai * dt * velocidade;
          c.y += c.vy * dt * velocidade;
          c.x += (c.vx + Math.sin(tempo * 5 + c.fase) * 26 + vento * (1 - c.vida)) * dt * velocidade;
          if (c.vida <= 0) chamas[i] = novaChama(false);
        }
        const rad = c.r * Math.max(0.15, c.vida);
        const g = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, rad);
        if (c.vida > 0.65) {
          g.addColorStop(0, `rgba(255, 250, 210, ${0.42 * c.vida})`);
          g.addColorStop(0.45, `rgba(255, 165, 30, ${0.32 * c.vida})`);
          g.addColorStop(1, 'transparent');
        } else {
          g.addColorStop(0, `rgba(255, 110, 20, ${0.34 * c.vida})`);
          g.addColorStop(0.6, `rgba(180, 30, 8, ${0.2 * c.vida})`);
          g.addColorStop(1, 'transparent');
        }
        ctx.globalAlpha = renderGL ? .18 : 1;
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(c.x, c.y, rad, 0, Math.PI * 2); ctx.fill();
      }

      ctx.globalAlpha = 1;
      // Faíscas subindo
      for (let i = 0; i < faiscas.length; i++) {
        const f = faiscas[i];
        if (!pausado) {
          f.vida -= f.decai * dt * velocidade;
          f.x += (f.vx + Math.sin(tempo * 4 + f.fase) * 32 + vento * 0.8) * dt * velocidade;
          f.y += f.vy * dt * velocidade;
          if (f.vida <= 0 || f.y < -10) faiscas[i] = novaFaisca(false);
        }
        ctx.fillStyle = `rgba(255, 215, 110, ${Math.min(1, f.vida * 1.4)})`;
        ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }

    // 5. PÔR DO SOL E NUVENS VOLUMÉTRICAS REALISTAS
    function desenharNuvens(dt, pausado) {
      ctx.drawImage(offA, 0, 0, W, H);

      const px = reagirMouse ? (mouse.x - 0.5) * 44 : 0;
      const sx = W * 0.5 + px * 0.45;
      const sy = H * 0.86;

      // Raios crepusculares saindo do sol por trás das nuvens
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      for (let i = 0; i < 7; i++) {
        const ang = -Math.PI * 0.88 + (i / 6) * Math.PI * 0.76 + Math.sin(tempo * 0.18 + i) * 0.03;
        const len = Math.max(W, H) * 0.92;
        const rg = ctx.createLinearGradient(sx, sy, sx + Math.cos(ang) * len, sy + Math.sin(ang) * len);
        rg.addColorStop(0, 'rgba(255, 224, 152, 0.16)');
        rg.addColorStop(0.45, 'rgba(255, 174, 112, 0.06)');
        rg.addColorStop(1, 'transparent');
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + Math.cos(ang - 0.055) * len, sy + Math.sin(ang - 0.055) * len);
        ctx.lineTo(sx + Math.cos(ang + 0.055) * len, sy + Math.sin(ang + 0.055) * len);
        ctx.closePath(); ctx.fill();
      }

      // Corona e disco solar poente
      const corona = ctx.createRadialGradient(sx, sy, 8, sx, sy, W * 0.42);
      corona.addColorStop(0, 'rgba(255, 252, 232, 0.96)');
      corona.addColorStop(0.14, 'rgba(255, 220, 146, 0.72)');
      corona.addColorStop(0.38, 'rgba(246, 148, 92, 0.28)');
      corona.addColorStop(1, 'transparent');
      ctx.fillStyle = corona;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();

      // Nuvens volumétricas pré-renderizadas em 3 planos de profundidade
      for (const n of nuvens) {
        if (!pausado) {
          n.x += n.v * dt * velocidade;
          if (n.x - n.w * 0.5 > W + 120) n.x = -n.w * 0.5 - 100;
        }
        ctx.globalAlpha = n.a;
        ctx.drawImage(n.sprite, n.x - n.w * 0.5 + px * n.z * 0.6, n.y - n.h * 0.5);
      }
      ctx.globalAlpha = 1;

      // Bando distante de pássaros contra o sol
      ctx.strokeStyle = 'rgba(42, 24, 42, 0.58)';
      ctx.lineWidth = 1.2;
      for (const b of passarosSol) {
        if (!pausado) {
          b.x += b.v * dt * velocidade;
          b.y += Math.sin(tempo * 1.2 + b.fase) * 4 * dt;
          if (b.x > W + 40) b.x = -40;
        }
        const asa = Math.sin(tempo * 5.8 + b.fase) * b.tam * 0.65;
        ctx.beginPath();
        ctx.moveTo(b.x - b.tam, b.y - asa);
        ctx.quadraticCurveTo(b.x - b.tam * 0.4, b.y - b.tam * 0.35, b.x, b.y);
        ctx.quadraticCurveTo(b.x + b.tam * 0.4, b.y - b.tam * 0.35, b.x + b.tam, b.y - asa);
        ctx.stroke();
      }

      // Silhueta suave de colinas no horizonte com névoa quente
      const haze = ctx.createLinearGradient(0, H * 0.82, 0, H);
      haze.addColorStop(0, 'transparent');
      haze.addColorStop(0.6, 'rgba(255, 196, 134, 0.25)');
      haze.addColorStop(1, 'rgba(34, 22, 42, 0.55)');
      ctx.fillStyle = haze; ctx.fillRect(0, H * 0.82, W, H * 0.18);

      ctx.fillStyle = '#1b1428';
      ctx.beginPath(); ctx.moveTo(0, H);
      for (let x = 0; x <= W; x += 28) {
        const y = H - 22 - Math.sin(x * 0.0045 + 0.8) * 18 - Math.cos(x * 0.011) * 9;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
    }

    // Projeção central com dois pontos de fuga e verticais paralelas.
    function projetarChale(x,h,z) {
      const cos=Math.cos(.53), sen=Math.sin(.53);
      const escala=350/(350+z*cos-x*sen);
      return [-24+(x*cos+z*sen)*escala, -23+(23-h)*escala];
    }

    // Cenário estático em unidades de uma vista de 600 px de altura.
    function pintarInverno(c, lx, ly) {
      const escala = H / 600, largura = W / escala, xLuz = lx / escala;
      c.save();
      c.scale(escala, escala);
      // Semente local mantém a paisagem estável ao trocar de cena.
      let seed = 718;
      function r() {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        return seed / 4294967296;
      }
      function cor(g, cores) {
        cores.forEach((v,i) => g.addColorStop(i/(cores.length-1), v));
        return g;
      }
      function poli(tinta, ...p) {
        c.fillStyle = tinta;
        c.beginPath();
        for (let i=0; i<p.length; i+=2) c.lineTo(p[i],p[i+1]);
        c.closePath(); c.fill();
      }
      function oval(x,y,a,b,tinta) {
        c.fillStyle = tinta;
        c.beginPath(); c.ellipse(x,y,a,b,0,0,Math.PI*2); c.fill();
      }
      function halo(x,y,a,b,tinta) {
        c.save(); c.translate(x,y); c.scale(a,b);
        oval(0,0,1,1,cor(c.createRadialGradient(0,0,0,0,0,1),[tinta,'transparent']));
        c.restore();
      }
      // Ruído interpolado em várias escalas para quebrar a regularidade das dunas.
      const ruido=new Float32Array(256*256);
      let estadoNeve=927;
      for(let i=0;i<ruido.length;i++){
        estadoNeve=(Math.imul(estadoNeve,1664525)+1013904223)>>>0;
        ruido[i]=estadoNeve/2147483648-1;
      }
      function grao(x,y){
        const i=Math.floor(x), j=Math.floor(y);
        const a=i&255, b=(i+1)&255, u=(j&255)*256, v=((j+1)&255)*256;
        let fx=x-i, fy=y-j;
        fx*=fx*(3-2*fx); fy*=fy*(3-2*fy);
        return (1-fy)*(ruido[u+a]*(1-fx)+ruido[u+b]*fx)
              +fy*(ruido[v+a]*(1-fx)+ruido[v+b]*fx);
      }
      // Cordilheiras com cristas, sulcos de erosão e neve nas faces menos íngremes.
      const serras=document.createElement('canvas');
      serras.width=Math.ceil(largura); serras.height=520;
      const rocha=serras.getContext('2d');
      const mapa=rocha.createImageData(serras.width,serras.height);
      for(let z=0;z<3;z++){
        const linha=new Float32Array(serras.width);
        for(let x=0;x<linha.length;x++){
          const u=x+z*271;
          linha[x]=305+z*61+48*Math.sin(u*.009)+21*grao(u/48,7)
            +11*grao(u/17,9)+5*grao(u/6,2)+2*grao(u/2,4);
        }
        for(let x=0;x<linha.length;x++){
          const lado=Math.cos((x+z*271)*.009);
          for(let y=Math.ceil(linha[x]);y<520;y++){
            const d=y-linha[x], u=x-d*lado*.58+grao(x/24,y/29)*8+grao(x/6,y/8)*2;
            const vale=grao(u/19,y/56)+.54*grao(u/6,y/26)+.23*grao(u/2,y/8);
            const neve=Math.max(0,Math.min(1,1.1-d/52+vale*.94));
            const nevoa=Math.min(1,d/140);
            const tom=24-z*5+(vale*12+neve*(32+lado*16))*(1-nevoa)+nevoa*21;
            const i=(y*linha.length+x)*4;
            mapa.data[i]=tom; mapa.data[i+1]=tom+18; mapa.data[i+2]=tom+41; mapa.data[i+3]=255;
          }
        }
      }
      rocha.putImageData(mapa,0,0);
      c.drawImage(serras,0,0);
      halo(largura*.48,321,largura*.84,188,'#6794bf28');

      function pinheiro(x,base,h,z) {
        const verde=['#21354c','#12263a','#0b2030','#06131f'][z];
        const w=h*(.13+r()*.088), topo=base-h, inclinacao=(r()-.5)*h*.052;
        const eixo=f=>x+inclinacao*(1-f);
        poli(verde,x-h*.011,base,eixo(0),topo,x+h*.011,base);
        const n=Math.ceil(h*(z < 2 ? .14 : .105));
        c.save(); c.lineCap='round';
        // Ramos baixos primeiro para que o galho superior cubra sua inserção.
        for(let j=n;j>0;j--){
          const f=j/n, y=topo+h*f*.88, raiz=eixo(f);
          const lados=z<2?[-1,1]:[-1,1,r()-.5];
          for(const lado of lados){
            const a=w*lado*Math.pow(f,.81)*(.48+r()*.68);
            const b=h*(.024+r()*.042)*(.46+f);
            const inicio=y-b*.77+r()*b*.78;
            const ponta=inicio+b*1.22;
            if(z<2){
              poli(verde,raiz,inicio,raiz+a,ponta,raiz,ponta+b*.45);
              continue;
            }
            const perto=z===3;
            const luz=Math.max(0,1-Math.abs(x-xLuz)/210)*(lado===Math.sign(xLuz-x)?1:.18);
            const tom=perto?Math.floor(42+60*r()+26*luz):Math.floor(36+31*r());
            const gelo=`rgb(${tom+45*luz},${tom+21+12*luz},${tom+42-18*luz})`;
            const m=Math.ceil(Math.abs(a)/(perto?3:5))+3;
            // O peso da neve curva os ramos, com pontas ligeiramente erguidas.
            const altura=u=>inicio+b*(2.5*u-1.28*u*u);
            c.fillStyle=verde; c.beginPath(); c.moveTo(raiz,inicio);
            c.quadraticCurveTo(raiz+a*.5,inicio+b*1.25,raiz+a,ponta);
            for(let k=m;k>=0;k--){
              const u=k/m;
              c.lineTo(raiz+a*u,altura(u)+b*(.12+r()*.69));
              c.lineTo(raiz+a*u-lado*1.4,altura(u)+b*.14);
            }
            c.fill();
            c.beginPath();
            for(let k=0;k<m;k++){
              const u=k/m, px=raiz+a*u, py=altura(u);
              const len=(.19+r()*.65)*b;
              c.moveTo(px,py); c.lineTo(px+lado*len*.62,py+len);
              c.moveTo(px,py); c.lineTo(px+lado*len*.48,py-len*.37);
            }
            c.strokeStyle=perto?'#05101c':'#132534'; c.lineWidth=perto?1.35:.92; c.stroke();
            if(r()<.14) continue;
            const carga=Math.min(6,b*(.12+r()*.3));
            c.beginPath(); c.moveTo(raiz,inicio);
            for(let k=0;k<m;k++){
              const u=(k+.5)/m, v=(k+1)/m;
              c.quadraticCurveTo(raiz+a*u,altura(u)-carga*(.7+r()),raiz+a*v,altura(v)-r()*carga*.4);
            }
            for(let k=m;k>=0;k--){
              const u=k/m;
              c.lineTo(raiz+a*u,altura(u)+carga*(.3+r()*.87));
            }
            c.fillStyle=gelo; c.fill();
            // Pequenos tufos pendentes interrompem a linha contínua da neve.
            for(let k=0;k<m;k++){
              const u=r(), px=raiz+a*u, py=altura(u);
              const l=(.12+r()*.43)*b;
              c.beginPath(); c.moveTo(px-l*.26,py-carga*.46);
              c.quadraticCurveTo(px+l*.43*lado,py-l*.33,px+l*lado,py+l);
              c.quadraticCurveTo(px,py+l*.64,px-l*.26,py-carga*.46);
              c.fillStyle=r()<.45?gelo:'#23394ac9'; c.fill();
            }
            c.strokeStyle=perto?'#cce4f488':'#bfdaf04d'; c.lineWidth=.68;
            c.beginPath();
            for(let k=0;k<m;k++){
              const u=r(), v=Math.min(1,u+.14);
              c.moveTo(raiz+a*u,altura(u)-carga*.46);
              c.lineTo(raiz+a*v,altura(v)-carga*.34);
            }
            c.stroke();
          }
        }
        c.restore();
      }
      for(let z=0;z<3;z++){
        for(let x=-25;x<largura+25;x+=6+z*9+r()*12){
          const h=(48+z*32+r()*78)*(1+.24*Math.sin(x*.019+z));
          pinheiro(x,475+z*18,h,z);
        }
        halo(largura*.48,451,largura*.94,153,'#91aec145');
        for(let i=0;i<6;i++)
          halo(largura*r(),355+z*36+r()*36,100+r()*180,15+r()*34,'#aac8e51a');
      }
      for(const [x,h] of [[.01,364],[.08,256],[.38,202],[.52,286],[.94,267],[1,405]])
        pinheiro(x*largura,507,h,3);

      // Fachada de toras, empena e lateral em perspectiva.
      const casa=largura*.22;
      c.save(); c.translate(casa,493);
      const tam=Math.min(1.27,largura/380);
      c.scale(tam,tam);
      // Coordenadas locais em 3D. O eixo x percorre a fachada, z acompanha
      // a cumeeira e h mede a altura a partir do piso.
      const proj = projetarChale;
      function face(tinta,...vertices) {
        poli(tinta,...vertices.flatMap(v=>proj(...v)));
      }
      function viga(tinta,esp,...vertices) {
        c.beginPath();
        for(const v of vertices) c.lineTo(...proj(...v));
        c.strokeStyle=tinta; c.lineWidth=esp; c.stroke();
      }
      // Retângulos no plano da fachada ou no plano da parede direita.
      function parede(lateral) {
        const ponto=(u,h)=>lateral?[39,h,u]:[u,h,0];
        function painel(tinta,u,h,w,a){
          face(tinta,ponto(u,h),ponto(u+w,h),ponto(u+w,h+a),ponto(u,h+a));
        }
        const ini=lateral?0:-39, larguraParede=lateral?115:78;
        painel(lateral?'#171218':'#2c1916',ini,-6,larguraParede,53);
        if(!lateral) face('#301c19',[-39,46,0],[39,46,0],[0,81,0]);
        for(let j=-1;j<(lateral?12:20);j++){
          const h=j*4, recuo=Math.max(0,h-43)*1.1;
          painel(lateral?'#312429':j%2?'#492d22':'#41241b',ini+recuo,h,larguraParede-2*recuo,3.4);
          painel(lateral?'#604133':'#875039',ini+recuo,h+2.9,larguraParede-2*recuo,.5);
        }
        function janela(u,h,w,a){
          const [x,y]=proj(...ponto(u,h));
          halo(x,y,w*1.8,a*1.6,'#ff882278');
          painel('#140e11',u-w/2-2,h-a/2-2,w+4,a+4);
          painel(cor(c.createLinearGradient(x,y-a/2,x,y+a/2),['#dc6224','#fff1ae','#ffab49']),u-w/2,h-a/2,w,a);
          painel('#5e321a',u-.65,h-a/2,1.3,a);
          for(const v of [-.18,.16]) painel('#572819',u-w/2,h+v*a,w,1);
          painel('#c1bbac',u-w/2-2,h-a/2-2,w+4,1.3);
        }
        if(lateral) {
          for(const z of [26,76]) janela(z,23,23,19);
          painel('#160f18a0',0,37,115,10);
        } else {
          janela(0,55,12,13);
          for(const x of [-24,24]) janela(x,23,13,18);
          painel('#140f12',-9,0,18,33);
          painel('#562f21',-7,0,14,31);
          janela(0,22,8,10);
          oval(...proj(5,12,0),1,1,'#eeb864');
        }
      }
      parede(true); parede(false);
      // A madeira segue as retas de fuga. As curvas de Bézier modelam
      // apenas a espessura variável da neve sobre cada água do telhado.
      function telhado(w,altura,beiral,frente,fundo,esp){
        const a=[-w,beiral,frente], b=[0,altura,frente], d=[w,beiral,frente];
        const e=[w,beiral,fundo], f=[0,altura,fundo];
        c.lineJoin='round'; c.lineCap='round';
        face('#281d20',b,d,e,f);
        viga('#100f17',esp,a,b,d,e);
        viga('#70442b',esp*.4,a,b,d,e);
        const pico=proj(...b), ponta=proj(...d);
        const neve=cor(c.createLinearGradient(...pico,...ponta),['#d9e2ef','#9fb6cf','#7794b2','#bdcfe1']);
        const subir=([x,h,z],k)=>proj(x,h+esp*k,z);
        c.beginPath();
        c.moveTo(...subir(b,.65));
        c.bezierCurveTo(...subir(b,1.4),...subir(f,.8),...subir(f,1.1));
        c.bezierCurveTo(...subir([w*.24,altura*.76+beiral*.24,fundo],1.6),
          ...subir(e,1.6),...subir(e,.55));
        for(let i=0;i<6;i++){
          const z=fundo+(frente-fundo)*i/6, passo=(frente-fundo)/6;
          c.quadraticCurveTo(...subir([w,beiral,z+passo*.5],.08+r()*.36),
            ...subir([w,beiral,z+passo],.48+r()*.16));
        }
        c.closePath(); c.fillStyle=neve; c.fill();
        c.beginPath(); c.moveTo(...subir(a,.45));
        c.bezierCurveTo(...subir(a,1.7),...subir(b,1.65),...subir(b,1.18));
        c.bezierCurveTo(...subir(b,1.65),...subir(d,1.7),...subir(d,.45));
        c.lineTo(...subir(b,.35)); c.closePath();
        c.fillStyle='#d3e0ec'; c.fill();
      }
      telhado(47,81,38,-7,123,5.7);
      // Chaminé embutida na face visível do telhado.
      for(let h=69;h<99;h+=4){
        face('#3d2a29',[9,h,62],[20,h,62],[20,h+3.7,62],[9,h+3.7,62]);
        face('#211c24',[20,h,62],[20,h,75],[20,h+3.7,75],[20,h+3.7,62]);
      }
      // A neve se acumula no encontro da alvenaria com o plano inclinado.
      const [cx,cy]=proj(15,71,62);
      halo(cx+6,cy+2,14,5,'#3c536f85');
      c.beginPath(); c.moveTo(cx-9,cy-3);
      c.bezierCurveTo(cx-5,cy-6,cx+2,cy+2,cx+10,cy+2);
      c.quadraticCurveTo(cx+14,cy+9,cx-9,cy+8);
      c.fillStyle=cor(c.createLinearGradient(cx,cy-3,cx,cy+8),['#e4edf5','#a3bad2','#96aec900']);
      c.fill();
      const ch=proj(14.5,101,68.5);
      c.fillStyle='#181423'; c.fillRect(ch[0]-9,ch[1]-2,18,4);
      oval(...ch,9,2,'#c2d4e4');
      for(const x of [-14,14]) viga('#201619',2.6,[x,0,-10],[x,33,-10]);
      face('#22191a',[-17,31,-13],[0,42,-13],[17,31,-13]);
      telhado(17,42,31,-13,0,2.6);
      c.restore();
      // Relevo estático. A inclinação local orienta as áreas de luz e sombra.
      const terreno=document.createElement('canvas');
      terreno.width=Math.ceil(largura); terreno.height=140;
      const solo=terreno.getContext('2d');
      const pixels=solo.createImageData(terreno.width,140);
      const porta=casa-24*tam;
      function caminho(y){
        return porta+Math.min(125,largura*.17)*(1-Math.cos(Math.max(0,y-489)*.023));
      }
      const poste=Math.min(76,largura*.14);
      const peX=xLuz+poste, peY=ly/escala+402;
      // A borda que encobre o ferro é a crista da mesma superfície iluminada.
      function crista(x){
        return peY-3-6*Math.exp(-(((x-peX+17)/17)**2))
          +1.6*grao(x*.12,8)+.65*grao(x*.53,3);
      }
      const w=terreno.width, alturas=new Float32Array((w+1)*141);
      for(let x=0;x<=w;x++){
        const topo=peY-4-4*Math.exp(-(((x-peX+17)/22)**2))+grao(x/21,8);
        for(let y=460;y<=600;y++){
          const d=Math.max(0,(y-490)/110);
          const margem=(x-caminho(y))/(12+92*d);
          const campo=1-Math.exp(-margem*margem*1.3);
          const v=y+6*grao(x/76,y/43);
          const banco=grao(x/87,v/31)*8+grao(x/41,v/16)*3.2+grao(x/18,v/7)*.97;
          const po=grao(x/7,y/3)*.23+grao(x/3,y/1.7)*.09;
          const acumulo=10*Math.exp(-(((x-peX+12)/36)**2+((y-topo)/12)**2));
          alturas[(y-460)*(w+1)+x]=campo*(6+banco)+po+acumulo;
        }
      }
      for(let x=0;x<w;x++){
        const borda=488+Math.min(1,Math.abs(x-porta)/84)*(8*Math.sin(x*.028)-7)+r()*.7;
        for(let y=Math.ceil(borda);y<600;y++){
          const d=(y-490)/110;
          const k=(y-460)*(w+1)+x, h=alturas[k];
          const dy=alturas[k+w+1]-h, dx=alturas[k+1]-h;
          const px=x-peX, py=y-peY;
          // O poste bloqueia a luz quente. A penumbra se abre com a distância.
          const dist=Math.max(0,px);
          const faixa=(py-.19*dist+1.4*grao(x/21,y/8))/(4+dist*.075);
          const sombra=Math.exp(-faixa*faixa)*Math.exp(-dist/145)/(1+Math.exp(-px/4));
          const contato=Math.exp(-((px/26)**2+(py/6)**2));
          const luz=Math.exp(-(((x-xLuz)/175)**2+((y-543)/56)**2));
          const janelaLuz=Math.exp(-(((x-casa)/78)**2+((y-490)/14)**2));
          const normal=Math.tanh(dy*.87+dx*.44);
          const quente=luz*(.94+.32*normal+.17*dx)*(1-.91*sombra)+janelaLuz*.7;
          const textura=(r()-.5)*(6+11*d)+Math.max(0,r()-.994)*4500*(.3+luz);
          const base=91-15*d+23*normal+h*1.35+textura-35*contato-12*sombra;
          const i=((y-460)*w+x)*4;
          pixels.data[i]=base+quente*129;
          pixels.data[i+1]=base+24+quente*77;
          pixels.data[i+2]=base+51+quente*14;
          pixels.data[i+3]=255;
        }
      }
      solo.putImageData(pixels,0,0);
      c.drawImage(terreno,0,460);
      // Pegadas em perspectiva, com borda de neve comprimida.
      for(let i=0;i<19;i++){
        const d=i/18, y=491+113*d*d, a=1+d*4;
        const x=caminho(y)+(i%2?1:-1)*a*1.65;
        c.save(); c.translate(x,y); c.rotate(.39+(r()-.5)*.34);
        oval(0,a*.24,a*1.4,a*.62,'#d3e4f26a');
        oval(0,0,a*1.34,a*.56,'#283d55a3');
        oval(a*.8,-a*.06,a*.54,a*.47,'#26364d70');
        c.restore();
      }
      // Ferro fundido, frisos de bronze e neve acumulada.
      c.translate(xLuz,ly/escala);
      halo(0,0,179,212,'#ff9a3378');
      // Peças torneadas. O perfil define a conicidade e o raio de cada friso.
      function ferro(x,w,intensidade=1){
        const g=c.createLinearGradient(x-w,0,x+w,0);
        const quente=(v)=>`rgb(${18+v*intensidade},${20+v*.66*intensidade},${24+v*.29*intensidade})`;
        for(const [p,tinta] of [[0,quente(64)],[.055,quente(182)],[.14,quente(82)],
          [.31,quente(36)],[.51,'#17191d'],[.74,'#090f18'],[.94,'#253041'],[1,'#526177']])
          g.addColorStop(p,tinta);
        return g;
      }
      function torno(x,perfil){
        for(let i=1;i<perfil.length;i++){
          const [y,w]=perfil[i-1], [fim,raio]=perfil[i];
          const brilho=x === 0 ? .68 : .24+.76/(1+(y/143)**2);
          const grad=ferro(x,Math.max(w,raio),brilho);
          poli(grad,x-w,y-.25,x+w,y-.25,x+raio,fim+.25,x-raio,fim+.25);
          const face=(raio-w)/Math.max(1,fim-y);
          if(Math.abs(face)>.2){
            const reflexo=face>0?'#ffd49c47':'#0107119c';
            poli(reflexo,x-w,y,x+w,y,x+raio,fim,x-raio,fim);
          }
        }
      }
      torno(poste,[[-66,1],[-64,5],[-60,7],[-56,5],[-54,4],[-53,8],[-50,8],[-48,6],
        [-17,6],[-15,9],[-12,9],[-11,7],[1,7],[3,10],[5,10],[8,7],[19,5],
        [306,8],[311,10],[314,10],[316,8],[322,9],[327,13],[330,13],[332,11],
        [340,14],[375,15],[379,18],[383,18],[385,16],[390,21],[402,21]]);
      // Caneluras verticais e pátina da fundição.
      for(const u of [-.76,-.44,-.03,.39,.73]){
        for(const [a,b,w,v] of [[20,306,5,8],[340,375,14,15]]){
          for(const [offset,tinta] of [[0,'#0108169c'],[.8,'#ffe6ba30']]){
            c.strokeStyle=tinta; c.lineWidth=.72;
            c.beginPath(); c.moveTo(poste+u*w+offset,a); c.lineTo(poste+u*v+offset,b); c.stroke();
          }
        }
      }
      for(let i=0;i<1200;i++){
        const y=r()*380;
        c.fillStyle=r()<.5?'#e8c98b1e':'#01040e3a';
        c.fillRect(poste+(r()-.5)*(y>340?25:9+y*.017),y,.4+r(),r()*1.6);
      }
      oval(poste,-64,6,3,'#aabfd6');
      c.lineCap='round';
      function arco(esp,dy,tinta){
        c.strokeStyle=tinta; c.lineWidth=esp;
        c.beginPath(); c.moveTo(poste,-35+dy);
        c.bezierCurveTo(poste*.74,-93+dy,1,-83+dy,0,-55+dy); c.stroke();
      }
      arco(7,0,'#0b111c'); arco(1,2.8,'#c48f53'); arco(1.4,-2,'#3b4653');
      arco(2.4,-4,'#99afc3');
      c.beginPath(); c.moveTo(poste,-9);
      c.bezierCurveTo(poste*.5,-22,poste*.28,-62,poste*.6,-51);
      c.bezierCurveTo(poste*.83,-43,poste*.53,-28,poste*.51,-42);
      c.strokeStyle='#10131b'; c.lineWidth=4; c.stroke();
      c.strokeStyle='#a97743'; c.lineWidth=.85; c.stroke();
      oval(poste*.51,-42,2.7,2.7,'#251f1c');
      // Argola de suspensão e cobertura de metal estampado.
      c.beginPath(); c.ellipse(0,-50,3.6,6,0,0,Math.PI*2);
      c.strokeStyle='#151820'; c.lineWidth=2.3; c.stroke();
      torno(0,[[-46,4],[-44,7],[-40,8],[-34,14],[-26,31],[-23,32],[-21,28]]);
      c.fillStyle=cor(c.createLinearGradient(0,-44,0,-28),['#889fb8','#d3dfeb','#938e82']);
      c.beginPath(); c.moveTo(-32,-26);
      c.bezierCurveTo(-24,-34,-14,-32,-7,-43);
      c.quadraticCurveTo(1,-46,8,-42);
      c.bezierCurveTo(16,-32,24,-34,32,-26);
      c.quadraticCurveTo(4,-31,-32,-26); c.fill();
      // Vidro facetado com reflexos laterais e lâmpada ao centro.
      c.save();
      c.beginPath(); c.moveTo(-25,-21); c.lineTo(25,-21);
      c.lineTo(18,22); c.lineTo(-18,22); c.closePath(); c.clip();
      c.fillStyle=cor(c.createRadialGradient(0,2,1,0,2,31),
        ['#fff6ac','#ffcb50','#da8123','#7b390e','#391c11']);
      c.fillRect(-26,-22,52,46);
      for(const cote of [-1,1]){
        c.save(); c.scale(cote,1);
        poli('#fff3ae63',12,-21,24,-20,18,21,9,21);
        poli('#fff8cf80',20,-18,22,-18,16,18,15,18);
        poli('#84411475',10,20,22,4,18,22);
        c.restore();
      }
      c.fillStyle='#643710'; c.fillRect(-4,-21,8,9);
      oval(0,-12,5,2,'#ae6021');
      halo(0,2,19,24,'#fff0a0');
      c.fillStyle=cor(c.createLinearGradient(0,-11,0,13),['#ffca54','#fffbe0','#ffffec','#ffdd6d']);
      c.beginPath(); c.moveTo(-3,-11); c.bezierCurveTo(-3,-5,-8,-3,-7,6);
      c.bezierCurveTo(-6,16,6,16,7,6); c.bezierCurveTo(8,-3,3,-5,3,-11); c.fill();
      for(let i=0;i<450;i++){
        c.fillStyle=r()<.5?'#fffcd247':'#73300820';
        c.fillRect(r()*50-25,r()*43-21,.55,r()*1.3);
      }
      c.restore();
      for(const x of [-25,-12,12,25]){
        c.beginPath(); c.moveTo(x,-21); c.lineTo(x*.72,22);
        c.strokeStyle='#211914'; c.lineWidth=Math.abs(x)>20?3:2; c.stroke();
        c.strokeStyle='#d18a3f'; c.lineWidth=.65; c.stroke();
      }
      torno(0,[[20,19],[21,22],[24,22],[25,18],[30,10],[33,7],[35,8],[37,5],[39,3],[42,4],[46,1]]);
      halo(0,1,34,37,'#ffb63040');
      c.restore();
      c.save();
      c.scale(escala,escala);
      c.beginPath();
      for(let x=peX-24;x<=peX+24;x++) c.lineTo(x,crista(x));
      c.lineTo(peX+24,peY+6); c.lineTo(peX-24,peY+6);
      c.clip();
      c.drawImage(terreno,0,460);
      c.restore();
    }

    // 6. NEVE NO LAMPIÃO REALISTA
    function desenharNeve(dt, pausado) {
      ctx.drawImage(offA, 0, 0, W, H);

      const lx = W * 0.80, ly = H * 0.24;
      const flicker = 0.94 + 0.06 * Math.sin(tempo * 5.3) + 0.03 * Math.sin(tempo * 13.7);
      const rajada = Math.sin(tempo * 0.38) * 24 + Math.sin(tempo * 0.91) * 12;
      const vento = (reagirMouse ? (mouse.x - 0.5) * 70 : 12) + rajada;

      // Fumaça fina da chaminé que se dispersa com a altura.
      ctx.save();
      ctx.scale(H/600,H/600);
      const [chX,chY]=projetarChale(14.5,101,68.5);
      const escalaCasa=Math.min(1.27,W/H*600/380);
      for(let i=0;i<28;i++){
        const f=(i/28+tempo*.095)%1;
        const x=W/H*132+chX*escalaCasa+f*(32+vento*.22+7*Math.sin(f*10-tempo*.64));
        const y=493+chY*escalaCasa-81*f, raio=4+f*18;
        const fumaca=ctx.createRadialGradient(x,y,0,x,y,raio);
        fumaca.addColorStop(0,`rgba(183,199,215,${.092*(1-f)})`);
        fumaca.addColorStop(1,'transparent');
        ctx.fillStyle=fumaca;
        ctx.fillRect(x-raio,y-raio,2*raio,2*raio);
      }
      ctx.restore();

      // Halo e cone volumétrico quente do lampião
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const raio = H * .27;
      const halo = ctx.createRadialGradient(lx, ly, 0, lx, ly, raio);
      halo.addColorStop(0, `rgba(255,222,138,${.19*flicker})`);
      halo.addColorStop(.32, `rgba(255,175,75,${.105*flicker})`);
      halo.addColorStop(1, 'transparent');
      ctx.fillStyle = halo;
      ctx.fillRect(lx-raio, ly-raio, raio*2, raio*2);

      // Névoa fria passando lentamente pelo cone de luz
      for (const n of neveNevoa) {
        if (!pausado) {
          n.x += (n.v + vento * 0.35) * dt * velocidade;
          if (n.x > lx + 260) n.x = lx - 280;
          if (n.x < lx - 300) n.x = lx + 240;
        }
        const dist = Math.hypot(n.x - lx, n.y - ly);
        const vis = Math.max(0, 1 - dist / (H * 0.65));
        if (vis <= 0.02) continue;
        const ng = ctx.createRadialGradient(n.x, n.y, 4, n.x, n.y, n.r);
        ng.addColorStop(0, `rgba(255, 226, 168, ${n.a * vis * flicker})`);
        ng.addColorStop(1, 'transparent');
        ctx.fillStyle = ng;
        ctx.beginPath(); ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();

      // 4 camadas de flocos com queda orgânica, iluminação do lampião e bokeh de lente
      for (const f of flocos) {
        if (!pausado) {
          const turbu = Math.sin(tempo * 1.5 + f.fase) * 20 * f.z;
          f.y += f.vy * dt * velocidade;
          f.x += (f.vx + vento * f.z * 0.72 + turbu) * dt * velocidade;
          f.rot += dt * (f.camada === 2 ? 0.9 : 0.3) * velocidade;
          if (f.y > H + 30) { f.y = -25; f.x = rand(-40, W + 40); }
          if (f.x > W + 35) f.x = -30;
          if (f.x < -35) f.x = W + 30;
        }
        // Quanto mais perto do cone do lampião, mais dourado e brilhante o floco fica
        const dx = f.x - lx, dy = f.y - ly;
        const dentroCone = dy > -20 && Math.abs(dx) < (dy * 0.58 + 70);
        const distLuz = Math.hypot(dx, dy);
        const quente = dentroCone ? Math.max(0, 1 - distLuz / (H * 0.72)) : Math.max(0, 1 - distLuz / 130);

        const cr = Math.round(218 + 37 * quente);
        const cg = Math.round(232 + 12 * quente);
        const cb = Math.round(252 - 88 * quente);

        if (f.camada === 3) {
          // Bokeh grande desfocado na frente da lente
          const bg = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r);
          bg.addColorStop(0, `rgba(${cr},${cg},${cb},${0.22 + quente * 0.2})`);
          bg.addColorStop(0.55, `rgba(${cr},${cg},${cb},${0.08 + quente * 0.08})`);
          bg.addColorStop(1, 'transparent');
          ctx.fillStyle = bg;
          ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2); ctx.fill();
        } else if (f.camada === 2 && quente > 0.35) {
          // Floco nítido brilhando no cone com leve cintilação cristalina
          const fg = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r * 1.9);
          fg.addColorStop(0, `rgba(255, 250, 224, ${0.95})`);
          fg.addColorStop(0.5, `rgba(${cr},${cg},${cb}, 0.45)`);
          fg.addColorStop(1, 'transparent');
          ctx.fillStyle = fg;
          ctx.beginPath(); ctx.arc(f.x, f.y, f.r * 1.9, 0, Math.PI * 2); ctx.fill();
        } else {
          // Flocos médios e distantes com borda macia
          const alpha = (f.camada === 0 ? 0.34 : f.camada === 1 ? 0.58 : 0.82) + quente * 0.25;
          const fg = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r * 1.35);
          fg.addColorStop(0, `rgba(${cr},${cg},${cb},${Math.min(1, alpha)})`);
          fg.addColorStop(1, 'transparent');
          ctx.fillStyle = fg;
          ctx.beginPath(); ctx.arc(f.x, f.y, f.r * 1.35, 0, Math.PI * 2); ctx.fill();
        }
      }
    }

    // 7. FUMAÇA DE INCENSO
    function desenharIncenso(dt, pausado) {
      const g = ctx.createRadialGradient(eixo, H * 0.55, 30, eixo, H * 0.55, Math.max(W, H) * 0.72);
      g.addColorStop(0, '#181e28');
      g.addColorStop(1, '#090c11');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);

      const deslocamento = eixo - W / 2;
      ctx.translate(deslocamento, 0);
      // Vareta + ponta em brasa
      ctx.strokeStyle = '#3b2c26'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(W * 0.5, H); ctx.lineTo(W * 0.5, H - 52); ctx.stroke();
      const brasa = ctx.createRadialGradient(W * 0.5, H - 52, 0, W * 0.5, H - 52, 16);
      brasa.addColorStop(0, '#fff2c2'); brasa.addColorStop(0.35, '#ff6b2b'); brasa.addColorStop(1, 'transparent');
      ctx.fillStyle = brasa; ctx.beginPath(); ctx.arc(W * 0.5, H - 52, 16, 0, Math.PI * 2); ctx.fill();

      const mx = mouse.x * W - deslocamento, my = mouse.y * H;
      for (const s of fumacas) {
        if (!pausado) {
          s.idade += dt * 0.14 * velocidade;
          const turb = Math.sin(s.y * 0.012 + tempo * 1.1 + s.fase) * (16 + s.idade * 58);
          s.x += (turb * 0.35 + s.vx) * dt * velocidade;
          s.y += s.vy * dt * velocidade;
          s.vx *= Math.exp(-3.7 * dt * velocidade);
          if (reagirMouse && mouse.ativo) {
            const dx = s.x - mx, dy = s.y - my;
            const d = Math.hypot(dx, dy);
            if (d < 130 && d > 1) s.vx += (dx / d) * (1 - d / 130) * 180 * dt;
          }
          if (s.idade >= 1 || s.y < -80) {
            s.x = W * 0.5 + rand(-3, 3); s.y = H - 55; s.idade = 0; s.vx = 0;
          }
        }
        const rad = 8 + s.idade * 78;
        const alpha = Math.sin(s.idade * Math.PI) * (renderGL ? .024 : .11);
        const fg = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, rad);
        fg.addColorStop(0, `rgba(218, 232, 245, ${alpha})`);
        fg.addColorStop(0.6, `rgba(175, 200, 224, ${alpha * 0.45})`);
        fg.addColorStop(1, 'transparent');
        ctx.fillStyle = fg;
        ctx.beginPath(); ctx.arc(s.x, s.y, rad, 0, Math.PI * 2); ctx.fill();
      }
    }

    // 8. ESPAÇO PROFUNDO & NEBULOSA
    function desenharNebulosa(dt, pausado) {
      ctx.drawImage(offA, 0, 0, W, H);
      const px = reagirMouse ? (mouse.x - 0.5) * 34 : 0;
      const py = reagirMouse ? (mouse.y - 0.5) * 24 : 0;

      for (const s of estrelasSpace) {
        const sx = (s.x + px * s.z + W) % W;
        const sy = (s.y + py * s.z + H) % H;
        const tw = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(tempo * s.vel + s.fase));
        ctx.globalAlpha = tw;
        ctx.fillStyle = s.cor;
        ctx.beginPath(); ctx.arc(sx, sy, s.r, 0, Math.PI * 2); ctx.fill();
        if (s.brilho) {
          ctx.strokeStyle = s.cor; ctx.lineWidth = 0.8; ctx.globalAlpha = tw * 0.55;
          const sp = s.r * 5.2;
          ctx.beginPath(); ctx.moveTo(sx - sp, sy); ctx.lineTo(sx + sp, sy); ctx.moveTo(sx, sy - sp); ctx.lineTo(sx, sy + sp); ctx.stroke();
        }
      }

      if (!pausado && Math.random() < .6 * dt * velocidade && meteorosSpace.length < 2) {
        meteorosSpace.push({ x: rand(W * 0.1, W * 0.9), y: rand(0, H * 0.45), vx: rand(320, 520), vy: rand(140, 240), vida: 0.7 });
      }
      for (let i = meteorosSpace.length - 1; i >= 0; i--) {
        const m = meteorosSpace[i];
        if (!pausado) { m.x += m.vx * dt * velocidade; m.y += m.vy * dt * velocidade; m.vida -= dt * velocidade; }
        if (m.vida <= 0) { meteorosSpace.splice(i, 1); continue; }
        const g = ctx.createLinearGradient(m.x, m.y, m.x - m.vx * 0.15, m.y - m.vy * 0.15);
        g.addColorStop(0, '#fff'); g.addColorStop(1, 'transparent');
        ctx.globalAlpha = Math.min(1, m.vida * 1.5);
        ctx.strokeStyle = g; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(m.x, m.y); ctx.lineTo(m.x - m.vx * 0.15, m.y - m.vy * 0.15); ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    // 9. AURORA NO FIORDE (COM REFLEXO NA ÁGUA)
    function desenharAurora(dt, pausado) {
      const hor = H * 0.68;
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#040b16'); g.addColorStop(0.68, '#0c2335'); g.addColorStop(1, '#061522');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

      if (renderGL) {
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, W, H);
      }
      for (const s of auroraEstrelas) {
        const b = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(tempo * s.vel + s.fase));
        ctx.globalAlpha = b * 0.85; ctx.fillStyle = '#e8f4ff';
        ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill();
      }
      // Uma estrela cadente ocasional, com rastro que se apaga na passagem.
      if (!pausado && !auroraCadentes.length && Math.random() < dt * velocidade / 16) {
        auroraCadentes.push({ x: rand(.12, .74) * W, y: rand(.02, .21) * H, idade: 0 });
      }
      for (const estrela of auroraCadentes) {
        if (!pausado) estrela.idade += dt * velocidade;
        const f = Math.min(1, estrela.idade / .82);
        const x = estrela.x + f * H * .45, y = estrela.y + f * H * .23;
        const rastro = ctx.createLinearGradient(x - H * .16, y - H * .082, x, y);
        rastro.addColorStop(0, 'transparent');
        rastro.addColorStop(1, '#efffff');
        ctx.globalAlpha = Math.sin(f * Math.PI);
        ctx.strokeStyle = rastro;
        ctx.beginPath(); ctx.moveTo(x - H * .16, y - H * .082); ctx.lineTo(x, y); ctx.stroke();
        if (f === 1) auroraCadentes.length = 0;
      }
      if (renderGL) return;
      const shift = reagirMouse ? (mouse.x - 0.5) * 60 : 0;
      const veus = [
        { y: hor * 0.54, c1: '#2ec4b6', c2: '#38ef7d', h: 170, v: 0.45 },
        { y: hor * 0.66, c1: '#60a5fa', c2: '#c084fc', h: 140, v: -0.35 },
      ];
      for (const v of veus) {
        for (let x = 0; x <= W; x += 2) {
          const onda = Math.sin((x + shift) * 0.0035 + tempo * v.v) * 40 + Math.cos(x * 0.009 - tempo * v.v) * 18;
          const yt = v.y + onda - v.h, yb = v.y + onda;
          const pulso = 0.67 + 0.23 * Math.sin(x * 0.015 + tempo) + .1 * Math.sin(x * .21 + onda * .3);
          const cg = ctx.createLinearGradient(0, yt, 0, yb);
          cg.addColorStop(0, 'transparent'); cg.addColorStop(0.55, v.c2); cg.addColorStop(0.9, v.c1); cg.addColorStop(1, 'transparent');
          ctx.globalAlpha = 0.24 * pulso; ctx.fillStyle = cg; ctx.fillRect(x, yt, 2, v.h);
        }
      }
      ctx.globalAlpha = 0.95; ctx.fillStyle = '#061019';
      ctx.beginPath(); ctx.moveTo(0, hor);
      for (let x = 0; x <= W; x += 36) ctx.lineTo(x, hor - 16 - Math.sin(x * 0.006) * 30 - Math.cos(x * 0.015) * 14);
      ctx.lineTo(W, hor); ctx.closePath(); ctx.fill();
      // Espelha o céu em faixas deslocadas pela ondulação da água.
      ctx.globalAlpha = 1;
      ctxA.drawImage(canvas, 0, 0, W, H);
      for (let y = 0; y < H - hor; y += 2) {
        const onda = Math.sin(y * .38 - tempo * 2) + Math.sin(y * 1.75 + tempo);
        ctx.globalAlpha = .52 - .3 * y / (H - hor);
        ctx.drawImage(offA, 0, Math.max(0, hor - 4 - y * 1.85 + onda * 3), W, 3,
          -14 + onda * 6, hor + y, W + 28, 2);
      }
      ctx.globalAlpha = 1;
    }

    // 10. MAR SOB O LUAR
    // Cacimba do Padre, Fernando de Noronha. Os rochedos são desenhados
    // uma vez e compartilhados entre a composição WebGL e a versão Canvas.
    const texturasNoronha=new Map();
    let margemNoronha=[];
    function prepararNoronha(){
      ctxA.clearRect(0,0,W,H);
      const escala=Math.min(W/960,H/600);
      ctxA.save();
      ctxA.translate(W*.32,H*.468);
      ctxA.scale(escala*.91,escala*.81);
      let semente=17;
      function sorte(){
        semente=(Math.imul(semente,1664525)+1013904223)>>>0;
        return semente/4294967296;
      }
      // Textura estática em coordenadas locais. As faces e as fendas usam
      // o mesmo mapa de alturas, inclusive na versão sem WebGL.
      const tabela=Float32Array.from({length:65536},sorte);
      function valor(i,j){ return tabela[(i&255)+((j&255)<<8)]; }
      function ruido(x,y){
        const i=Math.floor(x), j=Math.floor(y);
        let a=x-i,b=y-j;
        a*=a*(3-2*a); b*=b*(3-2*b);
        return (1-b)*((1-a)*valor(i,j)+a*valor(i+1,j))
          +b*((1-a)*valor(i,j+1)+a*valor(i+1,j+1));
      }
      // Diferença entre as distâncias aos dois núcleos mais próximos.
      // As fronteiras das células formam as juntas da rocha.
      function junta(x,y){
        let d1=9,d2=9;
        for(let i=Math.floor(x)-1;i<=Math.floor(x)+1;i++){
          for(let j=Math.floor(y)-1;j<=Math.floor(y)+1;j++){
            const d=(x-i-valor(i,j))**2+(y-j-valor(i+19,j))**2;
            if(d<d1){d2=d1; d1=d;} else if(d<d2) d2=d;
          }
        }
        return Math.sqrt(d2)-Math.sqrt(d1);
      }
      function rocha(perfil,costao=false){
        const inicio=perfil[0][0], fim=perfil[perfil.length-1][0];
        const centro=(inicio+fim)/2;
        const topo=Math.min(...perfil.map(p=>p[1]))-9;
        const base=costao?333:4;
        const chave=costao ? "costao" : inicio;
        const salva=texturasNoronha.get(chave);
        if(salva){
          ctxA.drawImage(salva,inicio,topo,fim-inicio,base-topo);
          return;
        }
        const textura=document.createElement('canvas');
        const w=textura.width=(fim-inicio)*2, h=textura.height=(base-topo)*2;
        const pincel=textura.getContext('2d'), img=pincel.createImageData(w,h);
        const alturas=new Float32Array(w*h);
        for(let j=0;j<h;j++){
          const y=topo+j*.5;
          for(let i=0;i<w;i++){
            const x=inicio+i*.5;
            const u=x+(x-centro)*y*.0017+7*ruido(x/24,y/31)+2*ruido(x/4,y/7);
            const v=y+x*.17+4*ruido(x/12,y/18);
            const bloco=junta(u/(costao?19:13),v/(costao?21:46));
            const fissura=junta(u/8,v/(costao?9:21));
            const sulco=(1.1+2.5*ruido(x/14,y/19))*Math.exp(-bloco*19)+.84*Math.exp(-fissura*21);
            alturas[j*w+i]=28*ruido(u/33,v/51)+8*ruido(u/11,v/21)+2.3*ruido(u/4,v/7)
              +.72*ruido(x/1.6,y/1.8)-sulco;
          }
        }
        // Reconstrói a seção de cada morro em cada cota. As extremidades
        // recuam em relação ao centro e a face muda de direção com a altura.
        if(!costao){
          const volumes=new Float32Array(w*h);
          for(let j=0;j<h;j++){
            const y=Math.min(0,topo+j*.5);
            let esquerda=fim, direita=inicio;
            for(let n=1;n<perfil.length;n++){
              const [a,b]=perfil[n-1], [c,d]=perfil[n];
              if(b===d || y<Math.min(b,d) || y>Math.max(b,d)) continue;
              const intersecao=a+(c-a)*(y-b)/(d-b);
              esquerda=Math.min(esquerda,intersecao);
              direita=Math.max(direita,intersecao);
            }
            const meio=(esquerda+direita)*.5;
            const raio=Math.max(2,(direita-esquerda)*.5);
            for(let i=0;i<w;i++){
              const x=inicio+i*.5;
              const u=(x-meio)/raio;
              const volume=raio*Math.max(0,1-u*u)**.62;
              const coluna=x-u*6+3*ruido(x*.07,y*.032);
              const relevo=ruido(coluna/11,y/45)*6+ruido(coluna/4,y/22)*1.9;
              const k=j*w+i;
              volumes[k]=volume;
              alturas[k]=alturas[k]*.62+relevo;
            }
          }
          // Suaviza as mudanças de inclinação entre as cotas do perfil.
          for(let j=0;j<h;j++) for(let i=0;i<w;i++){
            let soma=0;
            for(let n=-16;n<=16;n+=2){
              const linha=Math.max(0,Math.min(h-1,j+n));
              soma+=volumes[linha*w+i]*(9-Math.abs(n)/2);
            }
            alturas[j*w+i]+=.75*soma/81;
          }
        }
        let seg=1;
        for(let i=0;i<w;i++){
          const x=inicio+i*.5;
          while(x>perfil[seg][0]) seg++;
          const [a,b]=perfil[seg-1], [c,d]=perfil[seg];
          const crista=b+(d-b)*(x-a)/(c-a)+(costao?6:3)*(ruido(x/5,9)-.5)+(costao?2:1.2)*(ruido(x,8)-.5);
          const limite=costao?322-x*.17+8*ruido(x/9,5):2-4*ruido(x/11,6);
          for(let j=1;j<h-1;j++){
            const y=topo+j*.5;
            if(y<crista||y>limite) continue;
            const k=j*w+i;
            const seco=Math.min(1,(limite-y)/10);
            if(costao){
              const dx=alturas[k+1]-alturas[k-1]+(centro-x)*.014;
              const dy=alturas[k+w]-alturas[k-w];
              const sol=Math.max(0,(.46-.75*dx+.62*dy)/Math.sqrt(1+dx*dx+dy*dy));
              const vizinho=alturas[Math.max(0,j-5)*w+Math.min(w-1,i+7)];
              const sombra=Math.min(1,Math.max(.16,(alturas[k]-vizinho+4)*.18));
              const veio=ruido(x/17,y/16);
              const luzCostao=(22+106*sol*sombra+20*veio)*(.48+.52*seco)+16*(valor(i,j)-.5);
              img.data.set([luzCostao*1.08,luzCostao*.94,luzCostao*.81,255],4*k);
              continue;
            }
            // Sol acima e à direita. As saliências da rocha bloqueiam
            // a luz direta e recebem luz difusa do céu.
            const nx=alturas[k-1]-alturas[k+1], ny=alturas[k+w]-alturas[k-w];
            let direto=Math.max(0,(.76*nx+.58*ny+.24)/Math.hypot(nx,ny,1));
            for(const passo of [3,8,17,32,58]){
              if(i+passo>=w || j<passo) break;
              const amostra=k+passo-Math.round(passo*.76)*w;
              const obstrucao=(alturas[amostra]-alturas[k])/passo;
              direto*=1-Math.min(.75,Math.max(0,(obstrucao-.17)*2.1));
            }
            const sal=ruido(x/12,y/23)*.55+ruido(x/5,y/8)*.45;
            const albedo=.74+.42*sal+.12*valor(i,j);
            const difusa=(.63+.37*seco)*albedo;
            const luzSol=direto*difusa;
            img.data.set([32*difusa+118*luzSol,45*difusa+93*luzSol,57*difusa+69*luzSol,255],4*k);
          }
        }
        pincel.putImageData(img,0,0);
        texturasNoronha.set(chave,textura);
        ctxA.drawImage(textura,inicio,topo,w/2,h/2);
      }
      rocha([[-176,0],[-151,-12],[-128,-27],[-124,-56],[-120,-69],[-109,-96],[-105,-111],[-94,-117],[-88,-132],[-82,-138],[-71,-141],[-61,-142],[-53,-138],[-45,-125],[-41,-116],[-39,-92],[-29,-66],[-23,-28],[-7,0]]);
      rocha([[0,0],[14,-13],[21,-34],[31,-79],[48,-103],[54,-124],[68,-136],[77,-148],[87,-152],[97,-151],[111,-136],[119,-109],[130,-89],[137,-59],[151,-31],[157,-12],[177,0]]);
      ctxA.restore();
      // Costão lateral com vegetação e blocos escuros junto à água.
      ctxA.save();
      ctxA.scale(W/900,H/600);
      rocha([[0,178],[28,193],[53,232],[83,242],[92,273],[110,281],[121,299],[145,306]],true);
      for(let i=0;i<1800;i++){
        const x=sorte()*111, y=157+x*.94+12*ruido(x*.08,19)+sorte()*56;
        if(y>198+x*.89+16*ruido(x*.14,1)) continue;
        const brilho=ruido(x*.12,y*.13)*.75+sorte()*.25;
        ctxA.fillStyle=`rgb(${22+82*brilho},${35+89*brilho},${18+32*brilho})`;
        ctxA.beginPath(); ctxA.arc(x,y,.6+sorte()*4,0,Math.PI*2); ctxA.fill();
      }
      // Folhas no limite superior das copas e ramos nas áreas de sombra.
      for(let i=0;i<7200;i++){
        const x=sorte()*112, y=156+x*.94+12*ruido(x*.08,19)+sorte()*63;
        if(y>198+x*.89+16*ruido(x*.14,1)) continue;
        const copa=ruido(x*.13,y*.16), luz=ruido(x*.29,y*.36);
        const v=Math.max(0,copa*.73+luz*.44+sorte()*.35-.32);
        ctxA.fillStyle=`rgb(${21+116*v},${34+119*v},${13+41*v})`;
        ctxA.beginPath(); ctxA.ellipse(x,y,.45+1.45*sorte(),.35+.65*sorte(),sorte()*3,0,Math.PI*2); ctxA.fill();
      }
      for(let i=0;i<44;i++){
        const x=sorte()*153, y=318-.15*x+sorte()*12;
        const w=2+sorte()*16*(1-x/184);
        const g=ctxA.createLinearGradient(x-w,y,x+w,y-w);
        g.addColorStop(0,'#101b21'); g.addColorStop(.55,'#343637'); g.addColorStop(1,'#918270');
        ctxA.fillStyle=g; ctxA.beginPath();
        for(let j=0;j<10;j++){
          const ang=j*.628, raio=w*(.66+.38*sorte());
          ctxA.lineTo(x+raio*Math.cos(ang),y+raio*.62*Math.sin(ang));
        }
        ctxA.closePath(); ctxA.fill();
      }
      ctxA.restore();
      if(renderGL){
        ctx.clearRect(0,0,W,H);
        ctx.drawImage(offA,0,0,W,H);
      } else {
        // Guarda o contorno inferior para os respingos na versão Canvas.
        const faixa=Math.max(1,Math.floor(offA.width*.166));
        const mascara=ctxA.getImageData(0,0,faixa,offA.height).data;
        margemNoronha=[];
        for(let i=0;i<faixa;i++){
          for(let j=Math.floor(offA.height*.57);j>offA.height*.485;j--){
            if(mascara[(j*faixa+i)*4+3]>128){
              margemNoronha.push({x:i,y:j,fase:sorte()*6.28});
              break;
            }
          }
        }
        // Sem WebGL, pré-calcula os detalhes estáticos para animar só as ondas.
        const w=offB.width, h=offB.height;
        const quadro=ctxB.createImageData(w,h);
        for(let j=0;j<h;j++){
          const y=j/h;
          for(let i=0;i<w;i++){
            const x=i/h;
            const k=(j*w+i)*4;
            let R,G,B;
            if(y<.456){
              // Mesma perspectiva do shader: escala uniforme por distância.
              const altura=.456-y, azul=1-Math.exp(-5.1*altura);
              const cirros=22*ruido(x*5,y*12);
              R=192-176*azul+cirros; G=221-136*azul+cirros; B=242-69*azul+cirros;
              for(let z=29;z>1.8;z*=.51){
                const v=altura*z-.64;
                if(v<-.4 || v>1.3) continue;
                const u=(x-w/(2*h))*z+z*2.7;
                const cel=Math.floor(u/4.4), local=u-4.4*cel-2.2;
                const id=valor(cel,Math.floor(z));
                const base=v+.4*(id-.5);
                const massa=ruido(u*5,v*5);
                const detalhe=ruido(u*19,v*19);
                const perfil=.64-.39*Math.abs(local)+.23*Math.sin(local*7+id*9);
                const borda=Math.min(base+.04,perfil-base)+.29*(massa-.5)+.1*(detalhe-.5);
                const opacidade=Math.max(0,Math.min(1,.5+9*borda))*Math.exp(-.023*z);
                const sol=Math.min(254,167+129*base+47*massa);
                R+=(sol-R)*opacidade;
                G+=(Math.min(254,sol+14)-G)*opacidade;
                B+=(Math.min(253,sol+34)-B)*opacidade;
              }
            } else if(y<.6){
              const d=Math.min(1,(y-.456)*7);
              const espuma=54*(ruido(x*21,y*175)-.5)+26*(sorte()-.5);
              R=16+espuma; G=72+101*d+espuma; B=112+62*d+espuma;
            } else {
              const areia=23*(ruido(x*16,y*52)-.5)+26*(sorte()-.5)-(sorte()<.006?56:0);
              R=245+areia; G=215+areia; B=166+areia;
            }
            quadro.data[k]=R; quadro.data[k+1]=G; quadro.data[k+2]=B; quadro.data[k+3]=255;
          }
        }
        ctxB.putImageData(quadro,0,0);
      }
    }

    function desenharNoronha(){
      if(renderGL) return;
      ctx.drawImage(offB,0,0,W,H);
      function bordaOnda(x,instante,i){
        const u=x/W;
        const y=.765-.135*(u-.5)+.024*Math.sin(u*6)+.044*Math.sin(instante+u*2-i*.88)-i*.049;
        return y*H+Math.sin(x*.078+instante*1.7)*2+Math.cos(x*.29+instante)*1.5;
      }
      // Um único limite difuso de umidade, sem traçar cada onda anterior.
      ctx.save();
      ctx.filter='blur(5px)';
      ctx.beginPath(); ctx.moveTo(0,H*.6);
      for(let x=0;x<=W+3;x+=3){
        let limite=bordaOnda(x,tempo,0);
        for(let j=1;j<=12;j++)
          limite=Math.max(limite,bordaOnda(x,tempo-j*.42,0)-H*.006*j);
        ctx.lineTo(x,limite);
      }
      ctx.lineTo(W,H*.6);
      ctx.fillStyle='rgba(122,87,55,.22)';
      ctx.fill();
      ctx.restore();
      const agua=ctx.createLinearGradient(0,.545*H,0,.86*H);
      agua.addColorStop(0,'#10aea900'); agua.addColorStop(.16,'#0db1b0');
      agua.addColorStop(.61,'#40c7bebd'); agua.addColorStop(1,'#a9e4d45c');
      ctx.beginPath();
      for(let x=0;x<=W+3;x+=3) ctx.lineTo(x,bordaOnda(x,tempo,0));
      ctx.lineTo(W,.56*H); ctx.lineTo(0,.56*H);
      ctx.fillStyle=agua; ctx.fill();
      ctx.save();
      ctx.clip();
      ctx.fillStyle='#f3ffff';
      for(let i=0;i<5;i++){
        for(let x=0;x<W;x+=2){
          const forca=Math.sin(x*.041+i*7+tempo)+.55*Math.sin(x*.13-tempo*.7);
          if(i && forca<.35) continue;
          ctx.globalAlpha=i ? .26*(forca-.35):.42+.18*forca;
          const y=bordaOnda(x,tempo,i);
          ctx.fillRect(x,y-1.5-2*Math.cos(x*1.7+i),2,2.5+Math.sin(x*.76+tempo));
        }
      }
      ctx.restore();
      ctx.drawImage(offA,0,0,W,H);
      ctx.save();
      for(const ponto of margemNoronha){
        const {x,y,fase}=ponto;
        const pulso=tempo*1.42+22*x/W;
        const impacto=Math.max(0,Math.cos(pulso))**3;
        const altura=H*.024*impacto*(.62+.38*Math.sin(fase+tempo*4));
        ctx.globalAlpha=.4;
        ctx.fillStyle='#092d38';
        ctx.fillRect(x,y-H*.015,1,H*.018);
        ctx.globalAlpha=impacto*.78;
        ctx.fillStyle='#95d9dd';
        ctx.fillRect(x,y-altura,1,altura+H*.007);
        ctx.fillStyle='#f1ffff';
        ctx.fillRect(x,y-altura,1,1.7);
        ctx.fillRect(x+Math.sin(fase)*4,y-altura*1.4,1,1);
        ctx.globalAlpha=.29*Math.max(0,Math.sin(pulso));
        ctx.fillRect(x,y+H*(.018-.015*Math.cos(pulso)),1,1.3);
      }
      ctx.restore();
    }

    function desenharOceano(dt, pausado) {
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#050e1c'); g.addColorStop(0.45, '#0d2642'); g.addColorStop(1, '#051a24');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      const lx = W * 0.72 + (reagirMouse ? (mouse.x - 0.5) * 24 : 0), ly = H * 0.17;
      const halo = ctx.createRadialGradient(lx, ly, 8, lx, ly, 150);
      halo.addColorStop(0, 'rgba(255,248,220,0.52)'); halo.addColorStop(1, 'transparent');
      ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(lx, ly, 150, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff9e6'; ctx.beginPath(); ctx.arc(lx, ly, 20, 0, Math.PI * 2); ctx.fill();

      // Ondas curtas no horizonte e cristas maiores em primeiro plano.
      for (let i = 0; i < 68; i++) {
        const z = (i / 67) ** 1.7;
        const base = H * (.44 + .61 * z);
        const fase = i * 13.731 + 4 * Math.sin(i * 73.2) + tempo * (1.3 - z * .5);
        const altura = .45 + z * 8;
        const luz = ctx.createLinearGradient(0, base - altura, 0, base + altura * 2);
        luz.addColorStop(0, '#305672');
        luz.addColorStop(.42, '#12374e');
        luz.addColorStop(1, '#031222');
        ctx.fillStyle = luz;
        ctx.beginPath(); ctx.moveTo(0, H);
        for (let x = 0; x < W + 6; x += 6) {
          const u = x / (22 + z * (83 + 27 * Math.cos(i * 12.8)));
          const onda = Math.sin(u + fase) + .38 * Math.sin(u * 2.7 - fase) + .14 * Math.cos(u * 6 + fase * 2);
          ctx.lineTo(x, base + altura * onda);
        }
        ctx.lineTo(W, H); ctx.fill();
        ctx.strokeStyle = '#9dddf529'; ctx.lineWidth = .7; ctx.stroke();
        ctx.fillStyle = '#fff4da';
        for (let j = 0; j < 12; j++) {
          const f = fase + j * 23.7;
          const dx = Math.sin(i * 71 + j * 33 + .22 * tempo) * Math.cos(j * 17);
          ctx.globalAlpha = (.5 + .48 * Math.sin(f * 2)) * (1 - Math.abs(dx));
          ctx.fillRect(lx + dx * (32 + z * 160), base + altura * Math.sin(f), 3 + z * 19, .8 + z);
        }
        ctx.globalAlpha = 1;
      }
      for (const pl of oceanoPlankton) {
        if (!pausado) { pl.x += pl.vx * dt * velocidade; if (pl.x > W + 10) pl.x = -10; }
        const py = pl.y + Math.sin(pl.x * 0.014 + tempo * 1.4 + pl.fase) * 8;
        const b = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(tempo * 3 + pl.fase));
        ctx.fillStyle = `rgba(114, 239, 221, ${b * 0.85})`;
        ctx.beginPath(); ctx.arc(pl.x, py, pl.r, 0, Math.PI * 2); ctx.fill();
      }
    }

    // 11. ASTROLÁBIO DOURADO
    function desenharAstrolabio() {
      const g = ctx.createRadialGradient(eixo, H * 0.5, 20, eixo, H * 0.5, Math.max(W, H) * 0.72);
      g.addColorStop(0, '#182b3d'); g.addColorStop(1, '#08101a');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      const cx = eixo + (reagirMouse ? (mouse.x - 0.5) * Math.min(34, faixa * .08) : 0);
      const cy = H * 0.5 + (reagirMouse ? (mouse.y - 0.5) * 26 : 0);
      const baseR = Math.min(faixa, H) * 0.44;
      const aneis = [
        { r: baseR * 0.30, vel: 0.24, cor: '#eab04b', ticks: 24, n: 1 },
        { r: baseR * 0.54, vel: -0.15, cor: '#38d9c0', ticks: 48, n: 2 },
        { r: baseR * 0.78, vel: 0.09, cor: '#eab04b', ticks: 72, n: 2 },
        { r: baseR * 1.00, vel: -0.05, cor: '#7dd3fc', ticks: 96, n: 2 },
      ];
      ctx.save(); ctx.translate(cx, cy);
      for (const a of aneis) {
        ctx.save(); ctx.rotate(tempo * a.vel);
        ctx.strokeStyle = a.cor; ctx.globalAlpha = 0.35; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.arc(0, 0, a.r, 0, Math.PI * 2); ctx.stroke();
        ctx.globalAlpha = 0.75; ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.arc(0, 0, a.r, 0, Math.PI * 0.45); ctx.stroke();
        ctx.globalAlpha = 0.28; ctx.lineWidth = 1;
        for (let k = 0; k < a.ticks; k++) {
          const ta = (k / a.ticks) * Math.PI * 2;
          const comp = k % 6 === 0 ? 10 : 4;
          ctx.beginPath(); ctx.moveTo(Math.cos(ta) * (a.r - comp), Math.sin(ta) * (a.r - comp));
          ctx.lineTo(Math.cos(ta) * a.r, Math.sin(ta) * a.r); ctx.stroke();
        }
        for (let m = 0; m < a.n; m++) {
          const pa = m * Math.PI + 0.6;
          const px = Math.cos(pa) * a.r, py = Math.sin(pa) * a.r;
          const trilha = ctx.createLinearGradient(px, py, Math.cos(pa - Math.sign(a.vel)*.55)*a.r, Math.sin(pa - Math.sign(a.vel)*.55)*a.r);
          trilha.addColorStop(0, a.cor); trilha.addColorStop(1, 'transparent');
          ctx.globalAlpha = .9; ctx.strokeStyle = trilha; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(0,0,a.r,pa,pa-Math.sign(a.vel)*.55,a.vel>0); ctx.stroke();
          const pg = ctx.createRadialGradient(px, py, 0, px, py, 16);
          pg.addColorStop(0, a.cor); pg.addColorStop(1, 'transparent');
          ctx.globalAlpha = 0.8; ctx.fillStyle = pg;
          ctx.beginPath(); ctx.arc(px, py, 16, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#fff9e6'; ctx.beginPath(); ctx.arc(px, py, 3.2, 0, Math.PI * 2); ctx.fill();
        }
        ctx.restore();
      }
      ctx.restore(); ctx.globalAlpha = 1;
    }

    // 12. SEDA DE TINTA
    function desenharFluxo(dt, pausado) {
      if (fluxoLimpar) {
        // Preenche as trilhas antes do primeiro quadro.
        fluxoLimpar = false;
        ctx.fillStyle = '#0c1824'; ctx.fillRect(0, 0, W, H);
        for (let i = 0; i < 30; i++) avancarFluxo(.025 / Math.max(.1, velocidade), false);
      }
      avancarFluxo(dt, pausado);
    }

    function avancarFluxo(dt, pausado) {
      if (!pausado) { ctx.fillStyle = `rgba(12,24,36,${1-Math.exp(-2.1*dt*velocidade)})`; ctx.fillRect(0, 0, W, H); }
      const cores = ['#2ec4b6', '#56cfe1', '#eab04b', '#f4a261'];
      const mx = mouse.x * W, my = mouse.y * H;
      for (const f of fitas) {
        const ox = f.x, oy = f.y;
        if (!pausado) {
          let ang = Math.sin(f.x * 0.0028 + tempo * 0.22) * Math.cos(f.y * 0.0028 - tempo * 0.18) * Math.PI * 2.2;
          if (reagirMouse && mouse.ativo) {
            const d = Math.hypot(f.x - mx, f.y - my);
            if (d < 175 && d > 1) ang += (1 - d / 175) * 2.0;
          }
          f.x += Math.cos(ang) * 78 * dt * velocidade;
          f.y += Math.sin(ang) * 78 * dt * velocidade;
          f.idade += dt * 40 * velocidade;
          if (f.idade > f.vida || f.x < -10 || f.x > W + 10 || f.y < -10 || f.y > H + 10) {
            f.x = rand(0, W); f.y = rand(0, H); f.idade = 0; continue;
          }
        }
        ctx.globalAlpha = Math.max(0, Math.sin((f.idade / f.vida) * Math.PI)) * 0.62;
        ctx.strokeStyle = cores[f.cor]; ctx.lineWidth = f.esp; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(f.x, f.y); ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    function loop(ts) {
      const dt = Math.min(0.05, (ts - ultimoTs) / 1000);
      ultimoTs = ts;
      const pausado = pausadoManual || pausadoDigitando || pausadoRolando || document.hidden;
      quadro = 0;
      if (document.hidden || (pausado && !atualizarFundo)) return;
      atualizarFundo = false;
      if (!pausado) tempo += dt * velocidade;

      const resposta = pausado ? 0 : 1 - Math.exp(-5 * dt);
      mouse.x += (mouse.tx - mouse.x) * resposta;
      mouse.y += (mouse.ty - mouse.y) * resposta;
      ctx.save();

      if (cena === 'vidraca') desenharVidraca(dt, pausado);
      else if (cena === 'koi') desenharKoi(dt, pausado);
      else if (cena === 'floresta') desenharFloresta(dt, pausado);
      else if (cena === 'lareira') desenharLareira(dt, pausado);
      else if (cena === 'nuvens') desenharNuvens(dt, pausado);
      else if (cena === 'neve') desenharNeve(dt, pausado);
      else if (cena === 'incenso') desenharIncenso(dt, pausado);
      else if (cena === 'nebulosa') desenharNebulosa(dt, pausado);
      else if (cena === 'aurora') desenharAurora(dt, pausado);
      else if (cena === 'noronha') desenharNoronha();
      else if (cena === 'oceano' && !renderGL) desenharOceano(dt, pausado);
      else if (cena === 'astrolabio') desenharAstrolabio();
      else if (cena === 'fluxo') desenharFluxo(dt, pausado);

      ctx.restore();
      // Véu de foco opcional para escurecer suavemente o fundo atrás do papel
      if (renderGL) {
        renderGL(cena, tempo, reagirMouse ? mouse.x - .5 : 0, reagirMouse ? mouse.y - .5 : 0, veu, eixo / W, escalaFogo);
      } else if (veu > 0) {
        ctx.fillStyle = `rgba(6, 12, 20, ${veu})`;
        ctx.fillRect(0, 0, W, H);
      }

      if (!pausado) agendar();
    }


    function agendar() {
      if (!signal.aborted && !quadro && !document.hidden) quadro = requestAnimationFrame(loop);
    }
    function atualizarStatus() {
      aoPausar(pausadoDigitando);
      agendar();
    }
    let ultimoRipple = 0;
    areaWrap.addEventListener('pointermove', (e) => {
      const r = areaWrap.getBoundingClientRect();
      mouse.tx = (e.clientX - r.left) / Math.max(1, r.width);
      mouse.ty = (e.clientY - r.top) / Math.max(1, r.height);
      mouse.ativo = true;
      if (cena === 'koi' && reagirMouse && performance.now() - ultimoRipple > 120) {
        ultimoRipple = performance.now();
        koiRipples.push({ x: e.clientX - r.left, y: e.clientY - r.top, rad: 4, a: 0.9 });
        if (koiRipples.length > 14) koiRipples.shift();
      }
    }, { signal });
    areaWrap.addEventListener('pointerleave', () => { mouse.ativo = false; }, { signal });

    function atualizarPosicao() {
      if (!['lareira', 'incenso', 'astrolabio'].includes(cena) || !posicionarCena()) return;
      atualizarFundo = true;
      agendar();
    }
    document.addEventListener('artbook:documento-renderizado', atualizarPosicao, { signal });
    const larguraLivro = new ResizeObserver(atualizarPosicao);
    if (livro) larguraLivro.observe(livro);
    let pausadoRolando = false;
    let timerRolar = 0;
    areaWrap.addEventListener('scroll', () => {
      pausadoRolando = true;
      clearTimeout(timerRolar);
      timerRolar = setTimeout(() => {
        pausadoRolando = false;
        atualizarPosicao();
        agendar();
      }, 180);
    }, { capture: true, passive: true, signal });

    areaWrap.addEventListener('input', () => {
      if (!pausarAoDigitar) return;
      pausadoDigitando = true;
      atualizarStatus();
      clearTimeout(timerDigitar);
      timerDigitar = setTimeout(() => {
        pausadoDigitando = false;
        atualizarStatus();
      }, 2000);
    }, { signal });


    function ajustarTamanho() {
      redimensionar();
      agendar();
    }
    const tamanho = new ResizeObserver(() => {
      if (canvas.clientWidth === Math.round(W) && canvas.clientHeight === Math.round(H)) return;
      clearTimeout(atraso);
      atraso = setTimeout(ajustarTamanho, 120);
    });
    tamanho.observe(canvas);
    document.addEventListener('visibilitychange', agendar, { signal });
    ajustarTamanho();
    return {
      configurar(opcoes) {
        const mudou = cena !== opcoes.cena;
        cena = opcoes.cena;
        velocidade = opcoes.velocidade;
        reagirMouse = opcoes.mouse;
        pausarAoDigitar = opcoes.digitar;
        pausadoManual = opcoes.pausado;
        if (!pausarAoDigitar) {
          clearTimeout(timerDigitar);
          pausadoDigitando = false;
        }
        if (veu !== opcoes.veu) atualizarFundo = true;
        veu = opcoes.veu;
        if (mudou) { posicionarCena(); inicializarCena(); }
        atualizarStatus();
      },
      destruir() {
        abort.abort();
        tamanho.disconnect();
        larguraLivro.disconnect();
        clearTimeout(timerDigitar);
        clearTimeout(timerRolar);
        clearTimeout(atraso);
        cancelAnimationFrame(quadro);
      }
    };
}
