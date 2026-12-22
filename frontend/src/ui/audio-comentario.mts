// Gravador de áudio curto para comentário. MediaRecorder e getUserMedia são
// injetáveis (testes com fakes). Não registra nada: devolve {url, mime, duracaoSeg}.
export const DURACAO_MAX_AUDIO_SEG = 40;
export const MIMES_PREFERIDOS = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];

export interface ResultadoAudio { url: string; mime: string; duracaoSeg: number }
export type MotivoErroAudio = 'permissao' | 'sem-microfone' | 'indisponivel' | 'vazio' | 'falha';
export interface ErroAudio { motivo: MotivoErroAudio; mensagem: string }

interface TrilhaLike { stop(): void }
interface StreamLike { getTracks(): TrilhaLike[] }
interface RecorderLike {
  state?: string;
  mimeType?: string;
  ondataavailable: ((e: { data: Blob }) => void) | null;
  onstop: (() => void) | null;
  onerror: ((e: unknown) => void) | null;
  start(): void;
  stop(): void;
}
interface RecorderCtor { new (stream: StreamLike, opts?: { mimeType?: string }): RecorderLike; isTypeSupported?(m: string): boolean }

export interface OpcoesGravador {
  getUserMedia: (c: { audio: boolean }) => Promise<StreamLike>;
  MediaRecorder: RecorderCtor;
  agora?: () => number;
  maxSeg?: number;
  aoTick?: (restanteSeg: number, decorridoSeg: number) => void;
  aoFim?: (r: ResultadoAudio) => void;
  aoErro?: (e: ErroAudio) => void;
  intervaloMs?: number;
  setIntervalFn?: (f: () => void, ms: number) => unknown;
  clearIntervalFn?: (h: unknown) => void;
}

export function escolherMime(Ctor: RecorderCtor): string | undefined {
  if (typeof Ctor.isTypeSupported !== 'function') return undefined;
  return MIMES_PREFERIDOS.find(m => Ctor.isTypeSupported!(m));
}

export function blobParaDataUrl(blob: Blob): Promise<string> {
  return blob.arrayBuffer().then(buf => {
    const bytes = new Uint8Array(buf);
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    const tipo = (blob.type || 'audio/webm').split(';')[0] + (blob.type.includes(';') ? ';' + blob.type.split(';').slice(1).join(';') : '');
    return `data:${tipo};base64,${btoa(bin)}`;
  });
}

function classificarErro(e: unknown): ErroAudio {
  const nome = (e as { name?: string } | null)?.name ?? '';
  if (nome === 'NotAllowedError' || nome === 'SecurityError' || nome === 'PermissionDeniedError')
    return { motivo: 'permissao', mensagem: 'Permissão do microfone negada.' };
  if (nome === 'NotFoundError' || nome === 'OverconstrainedError' || nome === 'DevicesNotFoundError')
    return { motivo: 'sem-microfone', mensagem: 'Nenhum microfone encontrado.' };
  return { motivo: 'falha', mensagem: 'Não foi possível acessar o microfone.' };
}

export function criarGravador(op: OpcoesGravador) {
  const agora = op.agora ?? (() => Date.now());
  const maxSeg = Math.min(op.maxSeg ?? DURACAO_MAX_AUDIO_SEG, DURACAO_MAX_AUDIO_SEG);
  const setI = op.setIntervalFn ?? ((f, ms) => setInterval(f, ms));
  const clearI = op.clearIntervalFn ?? (h => clearInterval(h as ReturnType<typeof setInterval>));
  let stream: StreamLike | null = null;
  let rec: RecorderLike | null = null;
  let timer: unknown = null;
  let inicio = 0;
  let pedaços: Blob[] = [];
  let gravando = false;
  let iniciando = false;

  const liberar = () => {
    if (timer !== null) { clearI(timer); timer = null; }
    try { stream?.getTracks().forEach(t => t.stop()); } catch { /* já parada */ }
    stream = null;
  };
  const erro = (e: ErroAudio) => { gravando = false; liberar(); rec = null; op.aoErro?.(e); };
  const decorrido = () => Math.min(maxSeg, Math.max(0, (agora() - inicio) / 1000));

  async function iniciar(): Promise<boolean> {
    if (gravando || iniciando) return false;
    if (typeof op.getUserMedia !== 'function' || !op.MediaRecorder) {
      erro({ motivo: 'indisponivel', mensagem: 'Gravação de áudio não suportada neste navegador.' });
      return false;
    }
    iniciando = true;
    try {
      stream = await op.getUserMedia({ audio: true });
    } catch (e) { iniciando = false; erro(classificarErro(e)); return false; }
    iniciando = false;
    try {
      const mime = escolherMime(op.MediaRecorder);
      rec = new op.MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      pedaços = [];
      rec.ondataavailable = e => { if (e.data && e.data.size > 0) pedaços.push(e.data); };
      rec.onerror = () => erro({ motivo: 'falha', mensagem: 'Erro durante a gravação.' });
      rec.onstop = () => {
        const dur = decorrido();
        const tipo = rec?.mimeType || mime || pedaços[0]?.type || 'audio/webm';
        const blob = new Blob(pedaços, { type: tipo });
        gravando = false; liberar(); rec = null;
        if (!blob.size || dur <= 0) { op.aoErro?.({ motivo: 'vazio', mensagem: 'Nenhum áudio gravado.' }); return; }
        blobParaDataUrl(blob).then(
          url => op.aoFim?.({ url, mime: tipo.split(';')[0]!, duracaoSeg: Math.max(0.1, Math.round(dur * 10) / 10) }),
          () => op.aoErro?.({ motivo: 'falha', mensagem: 'Falha ao converter o áudio.' }),
        );
      };
      inicio = agora();
      rec.start();
      gravando = true;
      op.aoTick?.(maxSeg, 0);
      timer = setI(() => {
        const d = decorrido();
        op.aoTick?.(Math.max(0, Math.ceil(maxSeg - d)), d);
        if (d >= maxSeg) parar();
      }, op.intervaloMs ?? 250);
      return true;
    } catch { erro({ motivo: 'falha', mensagem: 'Falha ao iniciar a gravação.' }); return false; }
  }

  function parar(): void {
    if (!gravando || !rec) return;
    if (timer !== null) { clearI(timer); timer = null; }
    try { rec.stop(); } catch { erro({ motivo: 'falha', mensagem: 'Falha ao parar a gravação.' }); }
  }

  return { iniciar, parar, get gravando() { return gravando; } };
}

export function formatarTempo(seg: number): string {
  const s = Math.max(0, Math.round(seg));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Botão de microfone + cronômetro regressivo + parar. Chama aoGravar(resultado). */
export function montarBotaoMicrofone(
  container: HTMLElement,
  { aoGravar, aoErro, maxSeg }: { aoGravar: (r: ResultadoAudio) => void; aoErro?: (e: ErroAudio) => void; maxSeg?: number },
  deps: Partial<OpcoesGravador> = {},
) {
  const doc = container.ownerDocument;
  const raiz = doc.createElement('div');
  raiz.className = 'audio-comentario';
  const btn = doc.createElement('button');
  btn.type = 'button'; btn.className = 'audio-comentario-mic'; btn.textContent = '🎤'; btn.title = 'Gravar áudio'; btn.setAttribute('aria-label', 'Gravar áudio');
  const cron = doc.createElement('span');
  cron.className = 'audio-comentario-tempo'; cron.setAttribute('role', 'timer'); cron.hidden = true;
  const msg = doc.createElement('span');
  msg.className = 'audio-comentario-msg'; msg.setAttribute('role', 'status');
  raiz.append(btn, cron, msg);
  container.append(raiz);

  const nav = (globalThis as { navigator?: Navigator }).navigator;
  const gravador = criarGravador({
    getUserMedia: deps.getUserMedia ?? (c => nav!.mediaDevices.getUserMedia(c)),
    MediaRecorder: deps.MediaRecorder ?? (globalThis as unknown as { MediaRecorder: RecorderCtor }).MediaRecorder,
    ...(maxSeg !== undefined ? { maxSeg } : {}),
    ...deps,
    aoTick: rest => { cron.textContent = formatarTempo(rest); },
    aoFim: r => { estado(false); msg.textContent = ''; aoGravar(r); },
    aoErro: e => { estado(false); msg.textContent = e.mensagem; aoErro?.(e); },
  });
  function estado(grav: boolean) {
    cron.hidden = !grav;
    btn.textContent = grav ? '⏹' : '🎤';
    btn.title = grav ? 'Parar' : 'Gravar áudio';
    btn.setAttribute('aria-label', btn.title);
  }
  btn.addEventListener('click', () => {
    if (gravador.gravando) { gravador.parar(); return; }
    msg.textContent = '';
    void gravador.iniciar().then(ok => { if (ok) estado(true); });
  });
  return { gravador, elemento: raiz, destruir: () => { gravador.parar(); raiz.remove(); } };
}

/** Player simples para um áudio anexado ({url, mime, duracaoSeg}). */
export function montarPlayerAudio(container: HTMLElement, audio: ResultadoAudio): HTMLAudioElement {
  const el = container.ownerDocument.createElement('audio');
  el.controls = true; el.preload = 'metadata'; el.src = audio.url; el.className = 'audio-comentario-player';
  el.title = `Áudio de ${formatarTempo(audio.duracaoSeg)}`;
  container.append(el);
  return el;
}
