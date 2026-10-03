#!/usr/bin/env python3
"""Mede payload Yjs e sinalização em uma sala WebRTC de até 10 usuários.

Conta os bytes passados a RTCDataChannel.send() por todos os participantes,
sem duplicar envios por recebimentos. Também mede os updates Yjs emitidos e
as mensagens WebSocket de sinalização. Não inclui cabeçalhos de rede, nem
retransmissões abaixo da API do navegador.
"""
from __future__ import annotations

import functools
import argparse
import hashlib
import http.server
import json
import os
import socket
import subprocess
import threading
import time
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

from playwright.sync_api import sync_playwright

RAIZ = Path(__file__).resolve().parent.parent
LOG = RAIZ / 'testes/logs/cola-usuarios-banda.jsonl'
MAX_USUARIOS = 10
TEXTO_INICIAL_BYTES = 64 * 1024
EDICOES_IA_POR_USUARIO = 20
BYTES_POR_EDICAO_IA = 256

INSTRUMENTACAO = r"""(() => {
  const m = window.__trafego = {
    dataChannelEnviados: 0, dataChannelRecebidos: 0,
    mensagensDataChannelEnviadas: 0, mensagensDataChannelRecebidas: 0,
    broadcastChannelEnviados: 0, broadcastChannelRecebidos: 0, mensagensBroadcastRecebidas: 0,
    sinalizacaoEnviada: 0, sinalizacaoRecebida: 0,
    mensagensSinalizacaoEnviadas: 0, mensagensSinalizacaoRecebidas: 0,
    updatesYjsLocais: 0, updatesYjsRemotos: 0,
    bytesYjsLocais: 0, bytesYjsRemotos: 0, erros: [], errosEnvioDataChannel: []
  };
  window.__pcs = [];
  const RTCOriginal = window.RTCPeerConnection;
  window.RTCPeerConnection = new Proxy(RTCOriginal, {
    construct(Alvo, args) { const pc = new Alvo(...args); window.__pcs.push(pc); return pc; }
  });
  const tamanho = dado => {
    if (typeof dado === 'string') return new TextEncoder().encode(dado).byteLength;
    if (ArrayBuffer.isView(dado)) return dado.byteLength;
    return dado?.byteLength ?? dado?.size ?? 0;
  };
  const postBroadcast = BroadcastChannel.prototype.postMessage;
  BroadcastChannel.prototype.postMessage = function(dado) {
    const retorno = postBroadcast.call(this, dado);
    m.broadcastChannelEnviados += tamanho(dado);
    return retorno;
  };
  const enviarDc = RTCDataChannel.prototype.send;
  RTCDataChannel.prototype.send = function(dado) {
    const bytes = tamanho(dado);
    let retorno;
    try { retorno = enviarDc.call(this, dado); }
    catch (erro) {
      m.errosEnvioDataChannel.push({bytes, mensagem: String(erro)});
      throw erro;
    }
    m.dataChannelEnviados += bytes;
    m.mensagensDataChannelEnviadas++;
    return retorno;
  };
  const contarRecebimento = (proto, campo, contadorBytes, contadorMensagens) => {
    const descritor = Object.getOwnPropertyDescriptor(proto, campo);
    if (!descritor?.get || !descritor?.set) return false;
    Object.defineProperty(proto, campo, {
      configurable: descritor.configurable,
      enumerable: descritor.enumerable,
      get() { return descritor.get.call(this); },
      set(handler) {
        descritor.set.call(this, typeof handler === 'function' ? function(evento) {
          m[contadorBytes] += tamanho(evento.data);
          m[contadorMensagens]++;
          return handler.call(this, evento);
        } : handler);
      }
    });
    return true;
  };
  const medeRecebimentoDataChannel = contarRecebimento(
    RTCDataChannel.prototype, 'onmessage', 'dataChannelRecebidos', 'mensagensDataChannelRecebidas');
  const medeRecebimentoBroadcast = contarRecebimento(
    BroadcastChannel.prototype, 'onmessage', 'broadcastChannelRecebidos', 'mensagensBroadcastRecebidas');
  const medeRecebimentoSinalizacao = contarRecebimento(
    WebSocket.prototype, 'onmessage', 'sinalizacaoRecebida', 'mensagensSinalizacaoRecebidas');
  const enviarWs = WebSocket.prototype.send;
  WebSocket.prototype.send = function(dado) {
    const bytes = tamanho(dado);
    const retorno = enviarWs.call(this, dado);
    m.sinalizacaoEnviada += bytes;
    m.mensagensSinalizacaoEnviadas++;
    return retorno;
  };
  window.addEventListener('error', evento => m.erros.push(evento.message));
  window.addEventListener('unhandledrejection', evento => m.erros.push(String(evento.reason)));
  window.__contadorRecebimentoDisponivel = {
    dataChannel: medeRecebimentoDataChannel,
    broadcastChannel: medeRecebimentoBroadcast,
    sinalizacao: medeRecebimentoSinalizacao
  };
  window.__trafegoSnapshot = () => ({...m});
  window.__trafegoReset = () => {
    for (const chave of Object.keys(m)) {
      if (typeof m[chave] === 'number') m[chave] = 0;
      if (Array.isArray(m[chave])) m[chave].length = 0;
    }
  };
})();"""

PAGINA = r"""<!doctype html>
<meta charset="utf-8">
<link rel="icon" href="data:,">
<script type="module">
import { Y, WebrtcProvider } from '/vendor/cola/cola.mjs';
const params = new URLSearchParams(location.search);
const usuario = params.get('usuario');
const doc = new Y.Doc();
const texto = doc.getText('texto');
if (params.get('semear') === '1') texto.insert(0, 'L'.repeat(Number(params.get('base'))));
const latenciasConvergenciaMs = [];
const marcadoresVistos = new Set();
texto.observe(evento => {
  for (const parte of evento.delta) {
    if (typeof parte.insert !== 'string') continue;
    for (const match of parte.insert.matchAll(/\n<(u\d+):\d{2}@([0-9]+)>/g)) {
      if (match[1] === usuario || marcadoresVistos.has(match[0])) continue;
      marcadoresVistos.add(match[0]);
      latenciasConvergenciaMs.push(Math.max(0, Date.now() - Number(match[2])));
    }
  }
});
let provider;
doc.on('update', (update, origem) => {
  if (origem === 'edicao-ia') {
    window.__trafego.updatesYjsLocais++;
    window.__trafego.bytesYjsLocais += update.byteLength;
  } else if (provider) {
    window.__trafego.updatesYjsRemotos++;
    window.__trafego.bytesYjsRemotos += update.byteLength;
  }
});
provider = new WebrtcProvider(params.get('sala'), doc, {
  signaling: [params.get('sinalizacao')],
  maxConns: Number(params.get('maxConns')),
  filterBcConns: false,
  peerOpts: {iceServers: []}
});
provider.on('connection-error', erro => window.__trafego.erros.push(String(erro?.error ?? erro)));
provider.awareness.setLocalStateField('benchmark', {usuario, t: Date.now()});
let burstPromise = Promise.resolve();
window.__benchmark = {
  conexoes: () => provider.room?.webrtcConns?.size ?? 0,
  caracteres: () => texto.length,
  pares: () => [...(provider.room?.webrtcConns ?? [])].map(([id, peer]) => ({
    id, conectado: peer.connected, canal: peer._channel?.readyState,
    estado: peer._pc?.connectionState, ice: peer._pc?.iceConnectionState
  })),
  estado: async () => {
    const estado = Y.encodeStateAsUpdate(doc);
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto.toString()));
    const transportes = await Promise.all(window.__pcs.map(async pc => {
      try {
        const stats = await pc.getStats();
        const registros = [...stats.values()];
        const candidatos = new Map(registros
          .filter(x => x.type === 'local-candidate' || x.type === 'remote-candidate')
          .map(x => [x.id, x.candidateType ?? null]));
        const paresCandidatos = registros.filter(x => x.type === 'candidate-pair');
        const selecionado = paresCandidatos.find(x => x.selected)
          ?? paresCandidatos.filter(x => x.nominated && x.state === 'succeeded')
            .sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0))[0];
        const paresIce = selecionado ? [{
          local: candidatos.get(selecionado.localCandidateId) ?? null,
          remoto: candidatos.get(selecionado.remoteCandidateId) ?? null,
          rttSegundos: selecionado.currentRoundTripTime ?? null,
          bytesEnviados: selecionado.bytesSent ?? null,
          bytesRecebidos: selecionado.bytesReceived ?? null,
        }] : [];
        return {estado: pc.connectionState, ice: pc.iceConnectionState,
          maxMessageSize: pc.sctp?.maxMessageSize ?? null, pares: paresIce};
      } catch (erro) {
        return {estado: pc.connectionState, ice: pc.iceConnectionState,
          erro: `${erro.name}: ${erro.message}`, pares: []};
      }
    }));
    return {usuario, conexoes: window.__benchmark.conexoes(), caracteres: texto.length,
      bytesEstadoYjs: estado.byteLength,
      hashTexto: [...new Uint8Array(hash)].map(b => b.toString(16).padStart(2, '0')).join(''),
      bytesVetorEstadoYjs: Y.encodeStateVector(doc).byteLength,
      pares: window.__benchmark.pares(),
      transportes,
      latenciasConvergenciaMs: [...latenciasConvergenciaMs],
      trafego: window.__trafegoSnapshot()};
  },
  agendarEdicoesIa: (inicioMs, edicoes, bytesPorEdicao) => {
    burstPromise = new Promise(resolve => {
      const executar = indice => {
        doc.transact(() => {
          const marcador = `\n<${usuario}:${String(indice).padStart(2, '0')}@${Date.now()}>`;
          const preenchimento = Math.max(0, bytesPorEdicao - new TextEncoder().encode(marcador).byteLength);
          texto.insert(texto.length, marcador + 'x'.repeat(preenchimento));
        }, 'edicao-ia');
        if (indice + 1 < edicoes) setTimeout(() => executar(indice + 1), 20);
        else resolve(true);
      };
      setTimeout(() => executar(0), Math.max(0, inicioMs - Date.now()));
    });
  },
  aguardarEdicoesIa: () => burstPromise,
  destruir: () => { provider.destroy(); doc.destroy(); }
};
window.__benchmarkPronto = true;
</script>"""


def porta_livre() -> int:
    with socket.socket() as sock:
        sock.bind(('127.0.0.1', 0))
        return sock.getsockname()[1]


def soma_metricas(estados: list[dict]) -> dict:
    chaves = (
        'dataChannelEnviados', 'dataChannelRecebidos',
        'mensagensDataChannelEnviadas', 'mensagensDataChannelRecebidas',
        'broadcastChannelEnviados', 'broadcastChannelRecebidos',
        'sinalizacaoEnviada', 'sinalizacaoRecebida',
        'mensagensSinalizacaoEnviadas', 'mensagensSinalizacaoRecebidas',
        'updatesYjsLocais', 'updatesYjsRemotos', 'bytesYjsLocais', 'bytesYjsRemotos'
    )
    return {chave: sum(e['trafego'][chave] for e in estados) for chave in chaves}


def percentil(valores: list[float], p: float) -> float | None:
    """Percentil linear inclusivo, com amostras ordenadas."""
    if not valores:
        return None
    ordenados = sorted(valores)
    posicao = (len(ordenados) - 1) * p
    base = int(posicao)
    fracao = posicao - base
    if base + 1 == len(ordenados):
        return float(ordenados[base])
    return ordenados[base] * (1 - fracao) + ordenados[base + 1] * fracao


def aguardar_dreno(paginas, segundos=4):
    """Espera todos os sends aceitos aparecerem como mensagem no par remoto."""
    limite = time.monotonic() + segundos
    ultimo = None
    while time.monotonic() < limite:
        metricas = [p.evaluate('() => window.__trafegoSnapshot()') for p in paginas]
        enviados = sum(m['dataChannelEnviados'] for m in metricas)
        recebidos = sum(m['dataChannelRecebidos'] for m in metricas)
        msgs_enviadas = sum(m['mensagensDataChannelEnviadas'] for m in metricas)
        msgs_recebidas = sum(m['mensagensDataChannelRecebidas'] for m in metricas)
        ultimo = {'enviados': enviados, 'recebidos': recebidos,
                  'mensagens_enviadas': msgs_enviadas, 'mensagens_recebidas': msgs_recebidas}
        if enviados == recebidos and msgs_enviadas == msgs_recebidas:
            return True, ultimo
        paginas[0].wait_for_timeout(100)
    return False, ultimo


def aguardar(paginas, predicado, segundos=20, etapa='condição'):
    limite = time.monotonic() + segundos
    while time.monotonic() < limite:
        try:
            if all(p.evaluate(predicado) for p in paginas):
                return
        except Exception:
            pass
        paginas[0].wait_for_timeout(100)
    status = []
    for p in paginas:
        try:
            status.append(p.evaluate('() => window.__benchmark.estado()')
                          if p.evaluate('() => !!window.__benchmarkPronto') else None)
        except Exception as erro:
            status.append({'diagnostico': str(erro)})
    resumo = [{k: e.get(k) for k in ('usuario', 'conexoes', 'caracteres', 'bytesEstadoYjs', 'hashTexto', 'pares')}
              if e else None for e in status]
    raise AssertionError(f'timeout em {etapa}; estado por usuário={resumo}')


def aguardar_texto(paginas, esperado, segundos=15):
    limite = time.monotonic() + segundos
    while time.monotonic() < limite:
        estados = [p.evaluate('''() => ({caracteres: window.__benchmark.caracteres(),
            errosEnvio: window.__trafego.errosEnvioDataChannel})''') for p in paginas]
        falhas = [(i + 1, erro) for i, estado in enumerate(estados) for erro in estado['errosEnvio']]
        if falhas:
            raise AssertionError(f'falha explícita ao enviar pelo DataChannel: {falhas}')
        if all(e['caracteres'] == esperado for e in estados):
            return
        paginas[0].wait_for_timeout(100)
    raise AssertionError(f'texto inicial não sincronizou; esperado={esperado}; observados={estados}')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--usuarios', type=int, choices=range(2, MAX_USUARIOS + 1), default=MAX_USUARIOS,
                        help=f'participantes simultâneos (2 a {MAX_USUARIOS}; padrão {MAX_USUARIOS})')
    parser.add_argument('--texto-inicial-bytes', type=int, default=TEXTO_INICIAL_BYTES,
                        help=f'tamanho do documento inicial (padrão {TEXTO_INICIAL_BYTES})')
    parser.add_argument('--relatorio', type=Path,
                        help='caminho JSON de saída (padrão separa usuário e tamanho do texto)')
    args = parser.parse_args()
    usuarios = args.usuarios
    texto_inicial = args.texto_inicial_bytes
    relatorio = args.relatorio or RAIZ / f'testes/cola-usuarios-banda-{usuarios}-{texto_inicial}.json'
    http_port, ws_port = porta_livre(), porta_livre()
    httpd = None
    sinalizador = None
    browser = None
    pw = None
    contextos = []
    paginas = []
    instantes_entrada = []
    erros_browser = []
    sala = f'banda-yjs-10-{time.time_ns()}'
    resultado = {
        'medido_em': datetime.now(timezone.utc).isoformat(),
        'usuarios_simultaneos': usuarios,
        'limite_planejado_usuarios_por_sala': MAX_USUARIOS,
        'ambiente': 'loopback; BrowserContexts isolados; WebRTC mesh; contadores BroadcastChannel separados',
        'carga': {
            'texto_inicial_caracteres': texto_inicial,
            'edicoes_ia_por_usuario': EDICOES_IA_POR_USUARIO,
            'bytes_por_edicao_ia': BYTES_POR_EDICAO_IA,
            'intervalo_entre_edicoes_ms': 20,
        },
        'unidade': 'bytes de payload aceitos por send() do navegador; sem overhead UDP/IP/DTLS/SCTP nem retransmissões',
        'medicao_recebimento_datachannel_disponivel': None,
    }

    class Handler(http.server.SimpleHTTPRequestHandler):
        def do_GET(self):
            if urllib.parse.urlsplit(self.path).path == '/__banda_yjs__':
                corpo = PAGINA.encode()
                self.send_response(200)
                self.send_header('Content-Type', 'text/html; charset=utf-8')
                self.send_header('Content-Length', str(len(corpo)))
                self.end_headers()
                self.wfile.write(corpo)
                return
            super().do_GET()

        def guess_type(self, path):
            if path.endswith(('.mjs', '.js')):
                return 'text/javascript'
            return super().guess_type(path)

        def log_message(self, *_args):
            pass

    try:
        httpd = http.server.ThreadingHTTPServer(
            ('127.0.0.1', http_port), functools.partial(Handler, directory=str(RAIZ)))
        threading.Thread(target=httpd.serve_forever, daemon=True).start()
        sinalizador = subprocess.Popen(
            ['node', str(RAIZ / 'backend/realtime/cola/sinalizador.mjs'), str(ws_port)],
            env={**os.environ, 'HOST': '127.0.0.1', 'REGISTRAR': '0'},
            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        for _ in range(100):
            try:
                urllib.request.urlopen(f'http://127.0.0.1:{ws_port}/health', timeout=.2).read()
                break
            except OSError:
                time.sleep(.05)
        else:
            raise RuntimeError('sinalizador não iniciou em 5 s')

        pw = sync_playwright().start()
        browser = pw.chromium.launch(executable_path='/usr/bin/chromium-browser', args=[
                '--no-sandbox', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'])
        resultado['chromium'] = browser.version

        def abrir_usuario(numero, semear=False):
            contexto = browser.new_context()
            contexto.add_init_script(INSTRUMENTACAO)
            pagina = contexto.new_page()
            pagina.on('pageerror', lambda erro: erros_browser.append({'usuario': numero, 'tipo': 'pageerror', 'erro': str(erro)}))
            pagina.on('console', lambda msg: erros_browser.append({'usuario': numero, 'tipo': 'console', 'erro': msg.text}) if msg.type == 'error' and 'favicon.ico' not in msg.text else None)
            params = urllib.parse.urlencode({
                'sala': sala, 'sinalizacao': f'ws://127.0.0.1:{ws_port}',
                'usuario': f'u{numero:02d}', 'maxConns': usuarios - 1,
                'base': texto_inicial, 'semear': '1' if semear else '0'})
            instantes_entrada.append(time.monotonic())
            pagina.goto(f'http://127.0.0.1:{http_port}/__banda_yjs__?{params}')
            pagina.wait_for_function('() => window.__benchmarkPronto', timeout=10000)
            contextos.append(contexto)
            paginas.append(pagina)
            return pagina

        # Um participante cria um documento grande antes da entrada dos demais.
        abrir_usuario(1, semear=True)
        paginas[0].wait_for_timeout(250)
        inicio_sync = time.monotonic()
        for numero in range(2, usuarios + 1):
            abrir_usuario(numero)
        aguardar(paginas, f'() => window.__benchmark.conexoes() === {usuarios - 1}',
                segundos=20, etapa=f'malha WebRTC com {usuarios} usuários')
        aguardar_texto(paginas, texto_inicial)
        inicial_drenada, inicial_entrega = aguardar_dreno(paginas)
        inicial = [p.evaluate('() => window.__benchmark.estado()') for p in paginas]
        hashes_iniciais = {e['hashTexto'] for e in inicial}
        assert len(hashes_iniciais) == 1, 'os usuários divergiram após o sync inicial'
        duracao_sync = max(.001, time.monotonic() - inicio_sync)
        metricas_sync = soma_metricas(inicial)
        fim_sync = time.monotonic()
        duracao_por_usuario_ms = [round((fim_sync - inicio) * 1000, 2) for inicio in instantes_entrada]
        conexoes_por_usuario = [e['conexoes'] for e in inicial]
        candidatos_ice = [par for e in inicial for pc in e['transportes'] for par in pc.get('pares', [])]
        resultado['sync_inicial'] = {
            'estado_convergente': True,
            'duracao_segundos': round(duracao_sync, 3),
            'mensagens_entregues': inicial_drenada,
            'confirmacao_entrega': inicial_entrega,
            'bytes_estado_yjs': inicial[0]['bytesEstadoYjs'],
            'bytes_vetor_estado_yjs': inicial[0]['bytesVetorEstadoYjs'],
            'trafego_agregado': metricas_sync,
            'bytes_datachannel_enviados_por_segundo': round(metricas_sync['dataChannelEnviados'] / duracao_sync, 2),
            'mensagens_sinalizacao_por_segundo_agregadas': round(
                (metricas_sync['mensagensSinalizacaoEnviadas'] + metricas_sync['mensagensSinalizacaoRecebidas']) /
                duracao_sync, 2),
            'fator_trafego_vs_estado_yjs': round(
                metricas_sync['dataChannelEnviados'] / max(1, inicial[0]['bytesEstadoYjs']), 2),
            'tempo_join_ate_sync_ms_por_usuario': duracao_por_usuario_ms,
            'tempo_join_ate_sync_ms': {
                'n': len(duracao_por_usuario_ms),
                'p50': round(percentil(duracao_por_usuario_ms, .50), 2),
                'p95': round(percentil(duracao_por_usuario_ms, .95), 2),
            },
            'conexoes_webrtc_por_usuario': {
                'min': min(conexoes_por_usuario), 'max': max(conexoes_por_usuario),
                'distribuicao': {str(n): conexoes_por_usuario.count(n) for n in sorted(set(conexoes_por_usuario))},
            },
            'ice': {
                'pares_selecionados': len(candidatos_ice),
                'tipos_local': sorted({p['local'] for p in candidatos_ice if p['local']}),
                'tipos_remoto': sorted({p['remoto'] for p in candidatos_ice if p['remoto']}),
                'rtt_ms_p50': round(percentil([p['rttSegundos'] * 1000 for p in candidatos_ice
                                                if p['rttSegundos'] is not None], .50), 2)
                              if any(p['rttSegundos'] is not None for p in candidatos_ice) else None,
                'nota': 'loopback, iceServers vazio; tipo host valida o cenário local, não estima necessidade de TURN em WAN',
            },
            'por_usuario': inicial,
        }
        print(f'OK: {usuarios} usuários formaram {usuarios * (usuarios - 1) // 2} conexões WebRTC e sincronizaram o texto inicial', flush=True)
        print('Tráfego agregado de entrada:', json.dumps(resultado['sync_inicial']['trafego_agregado']), flush=True)

        for pagina in paginas:
            pagina.evaluate('() => window.__trafegoReset()')
        inicio = int(time.time() * 1000) + 1200
        inicio_burst = inicio / 1000
        for pagina in paginas:
            pagina.evaluate('({inicio, edicoes, bytes}) => window.__benchmark.agendarEdicoesIa(inicio, edicoes, bytes)', {
                'inicio': inicio, 'edicoes': EDICOES_IA_POR_USUARIO,
                'bytes': BYTES_POR_EDICAO_IA})
        for pagina in paginas:
            pagina.evaluate('() => window.__benchmark.aguardarEdicoesIa()')
        # Confirma convergência por hash, não só pelo comprimento do texto.
        limite = time.monotonic() + 12
        estados = []
        while time.monotonic() < limite:
            estados = [p.evaluate('() => window.__benchmark.estado()') for p in paginas]
            if len({e['hashTexto'] for e in estados}) == 1:
                break
            paginas[0].wait_for_timeout(100)
        assert estados and len({e['hashTexto'] for e in estados}) == 1, 'Yjs não convergiu após burst de IA'
        burst_drenado, burst_entrega = aguardar_dreno(paginas)
        estados = [p.evaluate('() => window.__benchmark.estado()') for p in paginas]
        esperado = texto_inicial + usuarios * EDICOES_IA_POR_USUARIO * BYTES_POR_EDICAO_IA
        assert all(e['caracteres'] == esperado for e in estados), [e['caracteres'] for e in estados]
        duracao_burst = max(.001, time.time() - inicio_burst)
        metricas_burst = soma_metricas(estados)
        latencias = [v for e in estados for v in e['latenciasConvergenciaMs']]
        resultado['burst_edicoes_ia'] = {
            'estado_convergente': True,
            'duracao_ate_convergencia_segundos': round(duracao_burst, 3),
            'mensagens_entregues': burst_drenado,
            'confirmacao_entrega': burst_entrega,
            'texto_final_caracteres': estados[0]['caracteres'],
            'trafego_agregado': metricas_burst,
            'bytes_yjs_locais_por_segundo': round(metricas_burst['bytesYjsLocais'] / duracao_burst, 2),
            'bytes_yjs_remotos_por_segundo': round(metricas_burst['bytesYjsRemotos'] / duracao_burst, 2),
            'fator_trafego_vs_updates_yjs_locais': round(
                metricas_burst['dataChannelEnviados'] / max(1, metricas_burst['bytesYjsLocais']), 2),
            'fator_trafego_vs_texto_gerado': round(
                metricas_burst['dataChannelEnviados'] /
                max(1, usuarios * EDICOES_IA_POR_USUARIO * BYTES_POR_EDICAO_IA), 2),
            'latencia_convergencia_update_ms': {
                'n': len(latencias),
                'p50': round(percentil(latencias, .50), 2) if latencias else None,
                'p95': round(percentil(latencias, .95), 2) if latencias else None,
                'max': max(latencias) if latencias else None,
                'nota': 'Date.now da edição sintética até o observer Y.Text do peer local; relógios no mesmo host',
            },
            'bytes_datachannel_enviados_por_segundo': round(
                metricas_burst['dataChannelEnviados'] / duracao_burst, 2),
            'por_usuario': estados,
        }
        resultado['sem_erros_browser'] = not erros_browser
        resultado['erros_browser'] = erros_browser
        resultado['limite_testado_completo'] = all(e['conexoes'] == usuarios - 1 for e in estados)
        assert resultado['limite_testado_completo'], [e['conexoes'] for e in estados]
        assert not erros_browser, erros_browser
        print(f'OK: {usuarios} usuários fizeram {EDICOES_IA_POR_USUARIO} edições de IA cada e convergiram', flush=True)
        print('Tráfego agregado do burst:', json.dumps(resultado['burst_edicoes_ia']['trafego_agregado']), flush=True)
        print('Erros de navegador: nenhum', flush=True)
    except Exception as erro:
        resultado['erro'] = {'tipo': type(erro).__name__, 'mensagem': str(erro)}
        resultado['erros_browser'] = erros_browser
        resultado['diagnostico_falha'] = []
        for numero, pagina in enumerate(paginas, start=1):
            try:
                resultado['diagnostico_falha'].append({
                    'usuario': numero,
                    'estado': pagina.evaluate('() => window.__benchmark.estado()'),
                })
            except Exception as falha_leitura:
                resultado['diagnostico_falha'].append({'usuario': numero, 'erro_coleta': str(falha_leitura)})
        LOG.parent.mkdir(parents=True, exist_ok=True)
        with LOG.open('a', encoding='utf-8') as arquivo_log:
            arquivo_log.write(json.dumps({
                'execucao': sala, 'evento': 'falha-benchmark',
                'erro': resultado['erro'], 'erros_browser': erros_browser,
                'usuarios_abertos': len(paginas),
            }, ensure_ascii=False) + '\n')
        raise
    finally:
        if paginas:
            for numero, pagina in enumerate(paginas, start=1):
                try:
                    eventos = pagina.evaluate('() => ({trafego: window.__trafegoSnapshot?.(), estado: window.__benchmark?.estado?.()})')
                    with LOG.open('a', encoding='utf-8') as arquivo_log:
                        arquivo_log.write(json.dumps({
                            'execucao': sala, 'usuario': numero,
                            'evento': 'snapshot-final', 'dados': eventos,
                        }, ensure_ascii=False) + '\n')
                except Exception:
                    pass
        relatorio.parent.mkdir(parents=True, exist_ok=True)
        relatorio.write_text(json.dumps(resultado, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
        if browser:
            try:
                browser.close()
            except Exception:
                pass
        for contexto in contextos:
            try:
                contexto.close()
            except Exception:
                pass
        if httpd:
            httpd.shutdown()
            httpd.server_close()
        if sinalizador:
            sinalizador.terminate()
            try:
                sinalizador.wait(timeout=3)
            except subprocess.TimeoutExpired:
                sinalizador.kill()
                sinalizador.wait()
        if pw:
            try:
                pw.stop()
            except Exception:
                pass
    print('Relatório:', relatorio, flush=True)
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
