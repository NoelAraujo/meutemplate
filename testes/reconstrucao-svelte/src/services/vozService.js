import { CONFIG } from './config.js';

const estadoInicial = () => ({ estado: 'inativo', sala: null, participantes: 0,
  mudo: false, erro: '', reproduzir: false });

/** Áudio sobre os peers do provedor existente; não sincroniza o livro. */
export class VozService {
  #estado = estadoInicial();
  #ouvintes = new Set();
  #sessao = null;
  #stream = null;
  #pares = new Map();
  #timer = null;
  #geracao = 0;
  #doc = null;
  #limparEventos = [];

  estado() { return { ...this.#estado }; }
  observar(fn) {
    this.#ouvintes.add(fn);
    fn(this.estado());
    return () => this.#ouvintes.delete(fn);
  }
  #publicar(patch) {
    this.#estado = { ...this.#estado, ...patch };
    this.#ouvintes.forEach(fn => fn(this.estado()));
  }

  async entrar(sala = null) {
    if (this.#estado.estado !== 'inativo' && this.#estado.estado !== 'erro') return;
    if (sala && !/^sala-[a-f0-9]{32}$/.test(sala)) throw new Error('Convite de voz inválido.');
    const geracao = ++this.#geracao;
    this.#publicar({ ...estadoInicial(), estado: 'capturando' });
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('Microfone indisponível. Abra o editor em HTTPS ou localhost.');
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      if (geracao !== this.#geracao) {
        stream.getTracks().forEach(t => t.stop());
        return;
      }
      this.#stream = stream;
      const { entrarNaSala, sortearSala } = await import('../../../../frontend/src/cola/sala.js');
      if (geracao !== this.#geracao) return;
      const nome = sala || sortearSala();
      this.#publicar({ estado: 'conectando', sala: nome, participantes: 1 });
      // Namespace de voz separado: nenhum dado do livro entra neste Y.Doc.
      const sessao = await entrarNaSala({
        projetoId: `voz-${nome}`, sala: `voz-${nome}`,
        urlSinalizacao: CONFIG.SINALIZADOR_WS_URL, usarIndexeddb: false,
        armazenamento: { getItem: () => null, setItem: () => {} },
        identidade: { nome: 'Visitante', cor: '#876500' },
        aoExcederCapacidade: () => this.#falhar('A sala atingiu o limite de participantes.'),
      });
      if (geracao !== this.#geracao) {
        await sessao.sair();
        sessao.doc.destroy();
        return;
      }
      this.#sessao = sessao;
      this.#doc = sessao.doc;
      const atualizar = () => this.#atualizarPares();
      sessao.provider.on('peers', atualizar);
      this.#limparEventos.push(() => sessao.provider.off('peers', atualizar));
      const fimMicrofone = () => this.#falhar('O microfone foi desconectado. Entre novamente na chamada.');
      stream.getTracks().forEach(t => {
        t.addEventListener('ended', fimMicrofone);
        this.#limparEventos.push(() => t.removeEventListener('ended', fimMicrofone));
      });
      const inicio = Date.now();
      this.#timer = setInterval(() => {
        this.#atualizarPares();
        if (Date.now() - inicio > 8000 && this.#estado.estado === 'conectando') {
          this.#falhar('Não foi possível conectar ao servidor da chamada.');
        }
      }, 150);
      this.#atualizarPares();
    } catch (erro) {
      if (geracao === this.#geracao) {
        await this.#falhar(erro.name === 'NotAllowedError'
          ? 'Permissão de microfone negada. Autorize o microfone e tente novamente.' : erro.message);
      }
    }
  }

  #atualizarPares() {
    const sessao = this.#sessao;
    if (!sessao) return;
    const atuais = sessao.provider.room?.webrtcConns || new Map();
    for (const [id, item] of this.#pares) {
      if (atuais.get(id)?.peer !== item.peer || item.peer.destroyed) {
        item.limpar();
        this.#pares.delete(id);
      }
    }
    for (const [id, conexao] of atuais) {
      if (this.#pares.has(id) || conexao.peer.destroyed) continue;
      const peer = conexao.peer;
      const audio = document.createElement('audio');
      audio.autoplay = true;
      audio.dataset.vozRemota = id;
      audio.hidden = true;
      document.body.append(audio);
      const receber = stream => {
        audio.srcObject = stream;
        audio.play().catch(() => this.#publicar({ reproduzir: true }));
      };
      peer.on('stream', receber);
      this.#pares.set(id, { peer, audio, limpar: () => {
        peer.removeListener('stream', receber);
        audio.pause(); audio.srcObject = null; audio.remove();
      } });
      // APIs internas ficam encapsuladas aqui e são cobertas pelo E2E.
      peer._remoteStreams?.forEach(receber);
      peer.addStream(this.#stream);
    }
    const conectados = [...atuais.values()].filter(c => c.connected && !c.peer.destroyed).length;
    const sinalizando = [...(sessao.provider.signalingConns || [])].some(c => c.connected);
    this.#publicar({ participantes: conectados + 1,
      estado: conectados ? 'ativo' : sinalizando ? 'aguardando' : this.#estado.estado === 'conectando' ? 'conectando' : 'offline' });
  }

  alternarMudo() {
    if (!this.#stream) return;
    const mudo = !this.#estado.mudo;
    this.#stream.getAudioTracks().forEach(t => { t.enabled = !mudo; });
    this.#publicar({ mudo });
  }
  async reproduzir() {
    const resultados = await Promise.allSettled([...this.#pares.values()].map(p => p.audio.play()));
    this.#publicar({ reproduzir: resultados.some(r => r.status === 'rejected') });
  }
  convite() {
    if (!this.#estado.sala) return '';
    const url = new URL(location.href);
    url.hash = new URLSearchParams({ voz: this.#estado.sala }).toString();
    return url.href;
  }
  async diagnostico() {
    const pares = [];
    for (const { peer } of this.#pares.values()) {
      if (!peer._pc || peer.destroyed) continue;
      const stats = await peer._pc.getStats();
      const audio = [...stats.values()].filter(s => ['inbound-rtp', 'outbound-rtp'].includes(s.type) && s.kind === 'audio');
      const codecs = [...stats.values()].filter(s => s.type === 'codec' && s.mimeType?.startsWith('audio/'));
      const transportes = [...stats.values()].filter(s => s.type === 'transport');
      const candidato = [...stats.values()].find(s => s.type === 'candidate-pair' && s.state === 'succeeded' && s.nominated);
      pares.push({ conectado: peer.connected, audio: audio.map(s => ({ tipo: s.type,
        bytes: s.bytesReceived ?? s.bytesSent, pacotes: s.packetsReceived ?? s.packetsSent,
        jitter: s.jitter, perda: s.packetsLost })), codecs: codecs.map(s => s.mimeType),
        dtls: transportes.map(s => s.dtlsState), rtt: candidato?.currentRoundTripTime });
    }
    return { ...this.estado(), tracks: this.#stream?.getTracks().map(t => ({ estado: t.readyState, habilitada: t.enabled })) || [], pares };
  }
  async #falhar(mensagem) {
    await this.sair();
    this.#publicar({ estado: 'erro', erro: mensagem });
  }
  async sair() {
    ++this.#geracao;
    clearInterval(this.#timer); this.#timer = null;
    this.#limparEventos.splice(0).forEach(fn => fn());
    this.#stream?.getTracks().forEach(t => t.stop()); this.#stream = null;
    this.#pares.forEach(p => p.limpar()); this.#pares.clear();
    const sessao = this.#sessao; this.#sessao = null;
    const doc = this.#doc; this.#doc = null;
    try { await sessao?.sair(); } finally { doc?.destroy(); this.#publicar(estadoInicial()); }
  }
}

export const vozService = new VozService();
