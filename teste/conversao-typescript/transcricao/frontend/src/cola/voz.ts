/** Chamada de áudio entre os editores inscritos na mesma sala de colaboração. */

interface SalaVoz {
  topico: string;
  peerId: string;
  nome?: string;
  urlSinalizacao: string;
  iceServers?: RTCIceServer[];
}

interface ParVoz {
  id: string;
  nome: string;
  pc: RTCPeerConnection;
  oferecendo: boolean;
  ignorarOferta: boolean;
  definindoResposta: boolean;
  candidatos: RTCIceCandidate[];
  audio: HTMLAudioElement | null;
}

interface ParticipanteVoz {
  id: string;
  nome: string;
  estado: RTCPeerConnectionState;
}

interface EstadoVoz {
  status: string;
  silenciado: boolean;
  participantes: ParticipanteVoz[];
  erro: string;
}

interface SinalVoz {
  description?: RTCSessionDescriptionInit | null;
  candidate?: RTCIceCandidate | null;
}

export class SalaDeVoz {
  #aoMudar: (estado: EstadoVoz) => void;
  #sala: SalaVoz | null = null;
  #socket: WebSocket | null = null;
  #microfone: MediaStream | null = null;
  #pares = new Map<string | undefined, ParVoz>();
  #geracao = 0;
  #estado: EstadoVoz = { status: 'fora', silenciado: false, participantes: [], erro: '' };

  constructor(aoMudar: (estado: EstadoVoz) => void = () => {}) {
    this.#aoMudar = aoMudar;
  }

  get estado() { return structuredClone(this.#estado); }

  #atualizar(alteracoes: Partial<EstadoVoz> = {}) {
    this.#estado = { ...this.#estado, ...alteracoes };
    this.#aoMudar(this.estado);
  }

  definirSala(sala: SalaVoz | null) {
    if (this.#sala?.topico === sala?.topico && this.#sala?.peerId === sala?.peerId) return;
    void this.sair();
    this.#sala = sala;
    this.#atualizar({ status: 'fora', participantes: [], silenciado: false, erro: '' });
  }

  async entrar() {
    if (!this.#sala) throw new Error('Entre na sala de colaboração antes de iniciar a chamada.');
    if (this.#estado.status !== 'fora' && this.#estado.status !== 'erro') return;
    const geracao = ++this.#geracao;
    this.#atualizar({ status: 'microfone', erro: '' });
    try {
      this.#microfone = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        video: false,
      });
      if (geracao !== this.#geracao) {
        this.#microfone.getTracks().forEach((faixa) => faixa.stop());
        this.#microfone = null;
        return;
      }
      await this.#conectarSinalizacao(geracao);
    } catch (erro) {
      if (geracao === this.#geracao) {
        this.#encerrarConexoes();
        this.#atualizar({ status: 'erro', erro: this.#mensagemDeErro(erro) });
      }
    }
  }

  #conectarSinalizacao(geracao: number) {
    return new Promise<void>((resolve, reject) => {
      let concluido = false;
      const ws = new WebSocket(this.#sala!.urlSinalizacao);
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
        this.#publicar({ type: 'voice-hello', from: this.#sala!.peerId, nome: this.#sala!.nome });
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

  get #topicoVoz() { return `${this.#sala!.topico}:voz-v1`; }

  #publicar(dados: Record<string, unknown>) {
    if (this.#socket?.readyState !== WebSocket.OPEN) return;
    this.#socket.send(JSON.stringify({ type: 'publish', topic: this.#topicoVoz, data: dados }));
  }

  async #receber(bruto: string) {
    let mensagem;
    try { mensagem = JSON.parse(bruto); } catch { return; }
    if (mensagem.type === 'room-full' && mensagem.topic === this.#topicoVoz) {
      this.#socket?.close();
      this.#socket = null;
      this.#encerrarConexoes();
      this.#atualizar({ status: 'erro', erro: `A chamada atingiu o limite de ${mensagem.maximum} participantes.` });
      return;
    }
    if (mensagem.type !== 'publish' || mensagem.topic !== this.#topicoVoz) return;
    const dados = mensagem.data;
    if (!dados || dados.from === this.#sala!.peerId || (dados.to && dados.to !== this.#sala!.peerId)) return;
    if (dados.type === 'voice-hello') {
      this.#publicar({ type: 'voice-join', from: this.#sala!.peerId, to: dados.from, nome: this.#sala!.nome });
      return;
    }
    if (dados.type === 'voice-join') {
      const par = this.#obterPar(dados.from, dados.nome);
      if (par.pc.signalingState === 'stable') await this.#ofertar(par);
      return;
    }
    if (dados.type === 'voice-leave') {
      this.#removerPar(dados.from);
      return;
    }
    if (dados.type === 'voice-signal' && dados.signal) {
      const par = this.#obterPar(dados.from, dados.nome);
      await this.#sinalRecebido(par, dados.signal);
    }
  }

  #obterPar(id: string | undefined, nome = '') {
    let par = this.#pares.get(id);
    if (par) {
      if (nome) par.nome = nome;
      return par;
    }
    const pc = new RTCPeerConnection({ iceServers: this.#sala!.iceServers || [] });
    par = { id: id!, nome: nome || 'Participante', pc, oferecendo: false, ignorarOferta: false,
      definindoResposta: false, candidatos: [], audio: null };
    this.#pares.set(id, par);
    for (const faixa of this.#microfone?.getAudioTracks() ?? []) pc.addTrack(faixa, this.#microfone!);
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

  async #ofertar(par: ParVoz) {
    const { pc } = par;
    if (pc.signalingState !== 'stable' || par.oferecendo) return;
    try {
      par.oferecendo = true;
      await pc.setLocalDescription();
      this.#enviarSinal(par, { description: pc.localDescription });
    } catch (erro) {
      if (!((erro as { name?: string })?.name === 'InvalidStateError' && pc.remoteDescription?.type === 'offer')) {
        this.#atualizar({ erro: `Falha ao negociar áudio: ${(erro as Error).message}` });
      }
    } finally {
      par.oferecendo = false;
    }
  }

  #enviarSinal(par: ParVoz, signal: SinalVoz) {
    this.#publicar({ type: 'voice-signal', from: this.#sala!.peerId, to: par.id,
      nome: this.#sala!.nome, signal });
  }

  async #sinalRecebido(par: ParVoz, signal: SinalVoz) {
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
      if (!par.ignorarOferta) this.#atualizar({ erro: `Falha ao estabelecer áudio: ${(erro as Error).message}` });
    }
  }

  #souPolido(idPar: string) { return this.#sala!.peerId.localeCompare(idPar) > 0; }

  #publicarParticipantes() {
    this.#atualizar({ participantes: [...this.#pares.values()].map(({ id, nome, pc }) => ({
      id, nome, estado: pc.connectionState,
    })) });
  }

  #removerPar(id: string | undefined) {
    const par = this.#pares.get(id);
    if (!par) return;
    this.#pares.delete(id);
    par.audio?.remove();
    par.pc.onconnectionstatechange = null;
    par.pc.close();
    this.#publicarParticipantes();
  }

  alternarSilencio() {
    const silenciado = !this.#estado.silenciado;
    this.#microfone?.getAudioTracks().forEach((faixa) => { faixa.enabled = !silenciado; });
    this.#atualizar({ silenciado });
  }

  async sair() {
    ++this.#geracao;
    this.#publicar({ type: 'voice-leave', from: this.#sala?.peerId });
    this.#socket?.close();
    this.#socket = null;
    this.#encerrarConexoes();
    this.#atualizar({ status: 'fora', silenciado: false, erro: '' });
  }

  #encerrarConexoes() {
    for (const id of this.#pares.keys()) this.#removerPar(id);
    this.#microfone?.getTracks().forEach((faixa) => faixa.stop());
    this.#microfone = null;
  }

  #mensagemDeErro(erro: unknown) {
    const e = erro as { name?: string; message?: string } | null | undefined;
    if (e?.name === 'NotAllowedError' || e?.name === 'PermissionDeniedError') return 'Permita o acesso ao microfone nas configurações do navegador e tente novamente.';
    if (e?.name === 'NotFoundError' || e?.name === 'DevicesNotFoundError') return 'Nenhum microfone foi encontrado neste dispositivo.';
    if (!navigator.mediaDevices?.getUserMedia) return 'O microfone exige uma conexão segura. Abra o editor pelo endereço HTTPS da rede local.';
    return e?.message || 'Não foi possível iniciar a chamada.';
  }
}
