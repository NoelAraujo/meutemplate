/** Chamada de áudio entre os editores inscritos na mesma sala de colaboração. */
export interface SalaVozContext {
  ativa: true;
  topico: string;
  peerId: string;
  urlSinalizacao: string;
  iceServers: RTCIceServer[];
  nome: string;
}

export interface ParticipanteVoz {
  id: string;
  nome: string;
  estado: RTCPeerConnectionState;
}

export interface EstadoVoz {
  status: 'fora' | 'microfone' | 'ativo' | 'erro';
  silenciado: boolean;
  participantes: ParticipanteVoz[];
  erro: string;
}

interface ParVoz {
  id: string;
  nome: string;
  pc: RTCPeerConnection;
  oferecendo: boolean;
  ignorarOferta: boolean;
  definindoResposta: boolean;
  candidatos: RTCIceCandidateInit[];
  audio: HTMLAudioElement | null;
}

interface SinalVoz {
  description?: RTCSessionDescriptionInit | null | undefined;
  candidate?: RTCIceCandidateInit | null | undefined;
}

type AudioTrackConstraintsComExtensoes = MediaTrackConstraints & {
  echoCancellationType?: ConstrainDOMString;
  googEchoCancellation?: ConstrainBoolean;
  googNoiseSuppression?: ConstrainBoolean;
  googHighpassFilter?: ConstrainBoolean;
  googTypingNoiseDetection?: ConstrainBoolean;
  voiceIsolation?: ConstrainBoolean;
};

interface Registro { [chave: string]: unknown }

function ehRegistro(valor: unknown): valor is Registro {
  return typeof valor === 'object' && valor !== null;
}

function ehDescricao(valor: unknown): valor is RTCSessionDescriptionInit {
  return ehRegistro(valor)
    && (valor.type === 'offer' || valor.type === 'answer' || valor.type === 'pranswer' || valor.type === 'rollback')
    && (valor.sdp === undefined || typeof valor.sdp === 'string');
}

function ehCandidato(valor: unknown): valor is RTCIceCandidateInit {
  return ehRegistro(valor)
    && typeof valor.candidate === 'string'
    && (valor.sdpMid === undefined || valor.sdpMid === null || typeof valor.sdpMid === 'string')
    && (valor.sdpMLineIndex === undefined || valor.sdpMLineIndex === null || typeof valor.sdpMLineIndex === 'number')
    && (valor.usernameFragment === undefined || valor.usernameFragment === null || typeof valor.usernameFragment === 'string');
}

function mensagemDeErro(erro: unknown): string {
  if (erro instanceof Error) return erro.message;
  if (ehRegistro(erro) && typeof erro.message === 'string') return erro.message;
  return String(erro || '');
}

export class SalaDeVoz {
  #aoMudar: (estado: EstadoVoz) => void;
  #sala: SalaVozContext | null = null;
  #socket: WebSocket | null = null;
  #microfone: MediaStream | null = null;
  #contextoAudio: AudioContext | null = null;
  #audioProcessado: MediaStream | null = null;
  #pares = new Map<string, ParVoz>();
  #geracao = 0;
  #estado: EstadoVoz = { status: 'fora', silenciado: false, participantes: [], erro: '' };

  constructor(aoMudar: (estado: EstadoVoz) => void = () => {}) {
    this.#aoMudar = aoMudar;
  }

  get estado(): EstadoVoz { return structuredClone(this.#estado); }

  #atualizar(alteracoes: Partial<EstadoVoz> = {}): void {
    this.#estado = { ...this.#estado, ...alteracoes };
    this.#aoMudar(this.estado);
  }

  definirSala(sala: SalaVozContext | null): void {
    if (this.#sala?.topico === sala?.topico && this.#sala?.peerId === sala?.peerId) return;
    void this.sair();
    this.#sala = sala;
    this.#atualizar({ status: 'fora', participantes: [], silenciado: false, erro: '' });
  }

  async entrar(): Promise<void> {
    const sala = this.#sala;
    if (!sala) throw new Error('Entre na sala de colaboração antes de iniciar a chamada.');
    if (this.#estado.status !== 'fora' && this.#estado.status !== 'erro') return;
    const geracao = ++this.#geracao;
    this.#atualizar({ status: 'microfone', erro: '' });
    try {
      const restricoesAudio: MediaStreamConstraints = {
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1,                        // o AEC trabalha melhor em mono
          echoCancellationType: { ideal: 'system' }, // AEC do SO onde existe
          // Extensões do Chromium: ignoradas pelos demais navegadores.
          googEchoCancellation: { ideal: true },
          googNoiseSuppression: { ideal: true },
          googHighpassFilter: { ideal: true },
          googTypingNoiseDetection: { ideal: true },
          voiceIsolation: { ideal: true },        // supressão de voz por ML, onde há
        } as AudioTrackConstraintsComExtensoes,
        video: false,
      };
      this.#microfone = await navigator.mediaDevices.getUserMedia(restricoesAudio);
      if (geracao !== this.#geracao) {
        this.#microfone.getTracks().forEach((faixa) => faixa.stop());
        this.#microfone = null;
        return;
      }
      this.#audioProcessado = this.#processarAudio(this.#microfone);
      await this.#conectarSinalizacao(geracao, sala);
    } catch (erro) {
      if (geracao === this.#geracao) {
        this.#encerrarConexoes();
        this.#atualizar({ status: 'erro', erro: this.#mensagemDeErro(erro) });
      }
    }
  }

  #conectarSinalizacao(geracao: number, sala: SalaVozContext): Promise<void> {
    return new Promise((resolve, reject) => {
      let concluido = false;
      const ws = new WebSocket(sala.urlSinalizacao);
      this.#socket = ws;
      const tempoLimite = setTimeout(() => {
        if (concluido) return;
        concluido = true;
        reject(new Error('O servidor de chamadas não respondeu.'));
        ws.close();
      }, 10000);
      ws.addEventListener('open', () => {
        if (geracao !== this.#geracao) { ws.close(); return; }
        concluido = true;
        clearTimeout(tempoLimite);
        ws.send(JSON.stringify({ type: 'subscribe', topics: [this.#topicoVoz] }));
        this.#atualizar({ status: 'ativo', erro: '' });
        this.#publicar({ type: 'voice-hello', from: sala.peerId, nome: sala.nome });
        resolve();
      }, { once: true });
      ws.addEventListener('message', (evento) => this.#receber(evento.data));
      ws.addEventListener('error', () => {
        if (!concluido) {
          concluido = true;
          clearTimeout(tempoLimite);
          reject(new Error('Não foi possível conectar ao servidor de chamadas.'));
        }
      });
      ws.addEventListener('close', () => {
        clearTimeout(tempoLimite);
        if (!concluido) {
          concluido = true;
          reject(new Error('A conexão com o servidor de chamadas foi encerrada.'));
        } else if (geracao === this.#geracao && this.#estado.status === 'ativo') {
          this.#encerrarConexoes();
          this.#atualizar({ status: 'erro', erro: 'A conexão da chamada caiu. Entre novamente para reconectar.' });
        }
      });
    });
  }

  get #topicoVoz(): string { return `${this.#sala!.topico}:voz-v1`; }

  #publicar(dados: Record<string, unknown>): void {
    if (this.#socket?.readyState !== WebSocket.OPEN) return;
    this.#socket.send(JSON.stringify({ type: 'publish', topic: this.#topicoVoz, data: dados }));
  }

  async #receber(bruto: unknown): Promise<void> {
    let mensagem: unknown;
    try { mensagem = JSON.parse(String(bruto)); } catch { return; }
    if (!ehRegistro(mensagem)) return;
    if (mensagem.type === 'room-full' && mensagem.topic === this.#topicoVoz) {
      this.#socket?.close();
      this.#socket = null;
      this.#encerrarConexoes();
      const maximum = typeof mensagem.maximum === 'number' ? mensagem.maximum : 10;
      this.#atualizar({ status: 'erro', erro: `A chamada atingiu o limite de ${maximum} participantes.` });
      return;
    }
    if (mensagem.type !== 'publish' || mensagem.topic !== this.#topicoVoz) return;
    const dados = mensagem.data;
    const sala = this.#sala;
    if (!sala || !ehRegistro(dados) || typeof dados.from !== 'string'
      || dados.from === sala.peerId || (typeof dados.to === 'string' && dados.to !== sala.peerId)) return;
    const nome = typeof dados.nome === 'string' ? dados.nome : '';
    if (dados.type === 'voice-hello') {
      this.#publicar({ type: 'voice-join', from: sala.peerId, to: dados.from, nome: sala.nome });
      return;
    }
    if (dados.type === 'voice-join') {
      const par = this.#obterPar(dados.from, nome);
      if (par.pc.signalingState === 'stable') await this.#ofertar(par);
      return;
    }
    if (dados.type === 'voice-leave') {
      this.#removerPar(dados.from);
      return;
    }
    if (dados.type === 'voice-signal' && ehRegistro(dados.signal)) {
      const sinal = dados.signal;
      const description = ehDescricao(sinal.description) ? sinal.description : undefined;
      const candidate = ehCandidato(sinal.candidate) ? sinal.candidate : undefined;
      if (!description && !candidate) return;
      const par = this.#obterPar(dados.from, nome);
      await this.#sinalRecebido(par, { description, candidate });
    }
  }

  #obterPar(id: string, nome = ''): ParVoz {
    let par = this.#pares.get(id);
    if (par) {
      if (nome) par.nome = nome;
      return par;
    }
    const sala = this.#sala;
    if (!sala) throw new Error('A sala de colaboração foi encerrada.');
    const pc = new RTCPeerConnection({ iceServers: sala.iceServers });
    par = { id, nome: nome || 'Participante', pc, oferecendo: false, ignorarOferta: false,
      definindoResposta: false, candidatos: [], audio: null };
    this.#pares.set(id, par);
    const envio = this.#audioProcessado || this.#microfone;
    if (!envio) throw new Error('O microfone não está disponível para a chamada.');
    for (const faixa of envio.getAudioTracks()) pc.addTrack(faixa, envio);
    pc.onicecandidate = ({ candidate }) => {
      if (candidate) this.#enviarSinal(par, { candidate });
    };
    pc.onnegotiationneeded = () => { void this.#ofertar(par); };
    pc.ontrack = ({ streams }) => {
      const fluxo = streams[0];
      if (!fluxo) return;
      const audio = document.createElement('audio');
      audio.autoplay = true;
      audio.setAttribute('playsinline', '');
      audio.setAttribute('aria-label', `Áudio de ${par.nome}`);
      audio.dataset.vozRemota = id;
      Object.assign(audio.style, { position: 'fixed', width: '1px', height: '1px', opacity: '0', pointerEvents: 'none' });
      audio.srcObject = fluxo;
      document.body.append(audio);
      par.audio?.remove();
      par.audio = audio;
      audio.play().catch(() => this.#atualizar({ erro: 'Clique na página para liberar a reprodução do áudio recebido.' }));
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed') this.#removerPar(id);
      else this.#publicarParticipantes();
    };
    this.#publicarParticipantes();
    return par;
  }

  async #ofertar(par: ParVoz): Promise<void> {
    const { pc } = par;
    if (pc.signalingState !== 'stable' || par.oferecendo) return;
    try {
      par.oferecendo = true;
      await pc.setLocalDescription();
      this.#enviarSinal(par, { description: pc.localDescription });
    } catch (erro) {
      if (!(ehRegistro(erro) && erro.name === 'InvalidStateError' && pc.remoteDescription?.type === 'offer')) {
        this.#atualizar({ erro: `Falha ao negociar áudio: ${mensagemDeErro(erro)}` });
      }
    } finally {
      par.oferecendo = false;
    }
  }

  #enviarSinal(par: ParVoz, signal: SinalVoz): void {
    const sala = this.#sala;
    if (!sala) return;
    this.#publicar({ type: 'voice-signal', from: sala.peerId, to: par.id,
      nome: sala.nome, signal });
  }

  async #sinalRecebido(par: ParVoz, signal: SinalVoz): Promise<void> {
    const { pc } = par;
    try {
      if (signal.description) {
        const descricao = signal.description;
        const pronto = !par.oferecendo && (pc.signalingState === 'stable' || par.definindoResposta);
        const colisao = descricao.type === 'offer' && !pronto;
        par.ignorarOferta = !this.#souPolido(par.id) && colisao;
        if (par.ignorarOferta) return;
        par.definindoResposta = descricao.type === 'answer';
        await pc.setRemoteDescription(descricao);
        par.definindoResposta = false;
        for (const candidato of par.candidatos.splice(0)) await pc.addIceCandidate(candidato);
        if (descricao.type === 'offer') {
          await pc.setLocalDescription();
          this.#enviarSinal(par, { description: pc.localDescription });
        }
      } else if (signal.candidate) {
        if (!pc.remoteDescription) par.candidatos.push(signal.candidate);
        else if (!par.ignorarOferta) await pc.addIceCandidate(signal.candidate);
      }
    } catch (erro) {
      if (!par.ignorarOferta) this.#atualizar({ erro: `Falha ao estabelecer áudio: ${mensagemDeErro(erro)}` });
    }
  }

  #souPolido(idPar: string): boolean { return (this.#sala?.peerId || '').localeCompare(idPar) > 0; }

  #publicarParticipantes(): void {
    this.#atualizar({ participantes: [...this.#pares.values()].map(({ id, nome, pc }) => ({
      id, nome, estado: pc.connectionState,
    })) });
  }

  #removerPar(id: string): void {
    const par = this.#pares.get(id);
    if (!par) return;
    this.#pares.delete(id);
    par.audio?.remove();
    par.pc.onconnectionstatechange = null;
    par.pc.close();
    this.#publicarParticipantes();
  }

  alternarSilencio(): void {
    const silenciado = !this.#estado.silenciado;
    this.#microfone?.getAudioTracks().forEach((faixa) => { faixa.enabled = !silenciado; });
    this.#atualizar({ silenciado });
  }

  async sair(): Promise<void> {
    ++this.#geracao;
    this.#publicar({ type: 'voice-leave', from: this.#sala?.peerId });
    this.#socket?.close();
    this.#socket = null;
    this.#encerrarConexoes();
    this.#atualizar({ status: 'fora', silenciado: false, erro: '' });
  }

  #encerrarConexoes(): void {
    for (const id of this.#pares.keys()) this.#removerPar(id);
    this.#microfone?.getTracks().forEach((faixa) => faixa.stop());
    this.#microfone = null;
    this.#audioProcessado = null;
    void this.#contextoAudio?.close();
    this.#contextoAudio = null;
  }

  /**
   * Cadeia local antes do envio: passa-alta (tira o grave de sala que soa como
   * reverberação) e compressor leve (nivela quem fala perto/longe). O AEC e a
   * supressão de ruído do getUserMedia já agiram na faixa de entrada. Sem
   * AudioContext (browser antigo), o microfone cru segue como está.
   */
  #processarAudio(fluxo: MediaStream): MediaStream {
    try {
      const contexto = new AudioContext();
      const passaAlta = contexto.createBiquadFilter();
      passaAlta.type = 'highpass';
      passaAlta.frequency.value = 90;
      passaAlta.Q.value = 0.7;
      const compressor = contexto.createDynamicsCompressor();
      compressor.threshold.value = -24;
      compressor.knee.value = 18;
      compressor.ratio.value = 4;
      compressor.attack.value = 0.003;
      compressor.release.value = 0.25;
      const destino = contexto.createMediaStreamDestination();
      contexto.createMediaStreamSource(fluxo)
        .connect(passaAlta).connect(compressor).connect(destino);
      this.#contextoAudio = contexto;
      return destino.stream;
    } catch { return fluxo; }
  }

  #mensagemDeErro(erro: unknown): string {
    const nome = ehRegistro(erro) && typeof erro.name === 'string' ? erro.name : '';
    if (nome === 'NotAllowedError' || nome === 'PermissionDeniedError') return 'Permita o acesso ao microfone nas configurações do navegador e tente novamente.';
    if (nome === 'NotFoundError' || nome === 'DevicesNotFoundError') return 'Nenhum microfone foi encontrado neste dispositivo.';
    if (!navigator.mediaDevices?.getUserMedia) return 'O microfone exige uma conexão segura. Abra o editor pelo endereço HTTPS da rede local.';
    return mensagemDeErro(erro) || 'Não foi possível iniciar a chamada.';
  }
}
