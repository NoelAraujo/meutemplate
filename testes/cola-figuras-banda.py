#!/usr/bin/env python3
"""Mede figuras PNG/WebP e cache em cinco perfis Chromium isolados.

Instrumentação aplicada somente pelo harness: nenhum módulo do app é alterado.
Bytes de payload enviados são contabilizados uma vez, no remetente, sem
duplicar recepção. Não incluem cabeçalhos UDP/IP/DTLS/SCTP nem retransmissões.
"""
from __future__ import annotations

import base64
import functools
import hashlib
import http.server
import json
import os
import socket
import subprocess
import threading
import time
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

from playwright.sync_api import sync_playwright

RAIZ = Path(__file__).resolve().parent.parent
RELATORIO = RAIZ / 'testes/cola-figuras-banda-resultado.json'
INSTRUMENTACAO = r"""(() => {
  const m = window.__banda = {binario: 0, controle: 0, sinal: 0, sinalRecebido: 0, pedidos: 0,
    indisponivel: 0, ofertas: 0, pcs: [], canais: [], erros: []};
  const tamanho = v => typeof v === 'string' ? new TextEncoder().encode(v).length : v.byteLength ?? v.size;
  const enviar = RTCDataChannel.prototype.send;
  RTCDataChannel.prototype.send = function(dado) {
    const r = enviar.call(this, dado);
    if (this.label === 'artbook-figuras') {
      if (typeof dado === 'string') {
        m.controle += tamanho(dado);
        const msg = JSON.parse(dado);
        if (msg.tipo === 'pedir') m.pedidos++;
        if (msg.tipo === 'indisponivel') m.indisponivel++;
      } else m.binario += tamanho(dado);
    }
    return r;
  };
  const enviarWs = WebSocket.prototype.send;
  WebSocket.prototype.send = function(dado) {
    const r = enviarWs.call(this, dado);
    if (typeof dado === 'string') {
      const msg = JSON.parse(dado);
      if (msg.topic?.endsWith(':figuras') || msg.topics?.some(t => t.endsWith(':figuras'))) {
        m.sinal += tamanho(dado);
        if (msg.data?.sdp?.type === 'offer') m.ofertas++;
      }
    }
    return r;
  };
  window.WebSocket = new Proxy(window.WebSocket, {
    construct(Target, args) {
      const ws = new Target(...args);
      ws.addEventListener('message', e => {
        if (typeof e.data !== 'string') return;
        const msg = JSON.parse(e.data);
        if (msg.topic?.endsWith(':figuras')) m.sinalRecebido += tamanho(e.data);
      });
      return ws;
    }
  });
  const observar = c => { if (c.label === 'artbook-figuras') m.canais.push(c); };
  const criar = RTCPeerConnection.prototype.createDataChannel;
  RTCPeerConnection.prototype.createDataChannel = function(...args) {
    const c = criar.apply(this, args); observar(c); return c;
  };
  window.RTCPeerConnection = new Proxy(window.RTCPeerConnection, {
    construct(Target, args) {
      const pc = new Target(...args); m.pcs.push(pc);
      pc.addEventListener('datachannel', e => observar(e.channel)); return pc;
    }
  });
  window.addEventListener('unhandledrejection', e => m.erros.push(String(e.reason)));
  window.__medirBanda = () => ({binario: m.binario, controle: m.controle, sinal: m.sinal, sinalRecebido: m.sinalRecebido,
    pedidos: m.pedidos, indisponivel: m.indisponivel, ofertas: m.ofertas,
    canaisAbertos: m.canais.filter(c => c.readyState === 'open').length, erros: [...m.erros]});
})();"""


def porta_livre():
    with socket.socket() as sock:
        sock.bind(('127.0.0.1', 0))
        return sock.getsockname()[1]


def snapshots(pages):
    return [p.evaluate('window.__medirBanda()') for p in pages]


def delta(antes, depois):
    keys = ('binario', 'controle', 'sinal', 'sinalRecebido', 'pedidos', 'indisponivel', 'ofertas')
    return {k: sum(b[k] - a[k] for a, b in zip(antes, depois)) for k in keys}


def aguardar(pages, predicado, segundos=30):
    fim = time.monotonic() + segundos
    while time.monotonic() < fim:
        if all(p.evaluate(predicado) for p in pages):
            return
        pages[0].wait_for_timeout(100)
    raise AssertionError('timeout aguardando condição nos cinco usuários')


def main():
    http_port, ws_port = porta_livre(), porta_livre()

    class Handler(http.server.SimpleHTTPRequestHandler):
        def guess_type(self, path):
            if path.endswith(('.mjs', '.js')):
                return 'text/javascript'
            if path.endswith('.wasm'):
                return 'application/wasm'
            return super().guess_type(path)

        def log_message(self, *_args):
            pass

    httpd = http.server.ThreadingHTTPServer(
        ('127.0.0.1', http_port), functools.partial(Handler, directory=str(RAIZ)))
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    sinalizador = subprocess.Popen(
        ['node', str(RAIZ / 'backend/realtime/cola/sinalizador.mjs'), str(ws_port)],
        env={**os.environ, 'HOST': '127.0.0.1', 'REGISTRAR': '0'},
        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    resultado = {'medido_em': datetime.now(timezone.utc).isoformat(), 'usuarios': 5,
                 'ambiente': 'loopback; cinco BrowserContexts isolados; payload, sem overhead de rede',
                 'cenarios': []}
    resultado['fonte_sha256_antes'] = hashlib.sha256((RAIZ / 'src/cola/figuras.js').read_bytes()).hexdigest()
    try:
        for _ in range(100):
            try:
                urllib.request.urlopen(f'http://127.0.0.1:{ws_port}/health', timeout=.2).read()
                break
            except OSError:
                time.sleep(.1)
        else:
            raise RuntimeError('sinalizador não iniciou')
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path='/usr/bin/chromium-browser', args=[
                '--no-sandbox', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'])
            resultado['chromium'] = browser.version
            pages = []
            sala = f'banda-figuras-{time.time_ns()}'
            for i in range(5):
                ctx = browser.new_context()
                ctx.add_init_script(INSTRUMENTACAO)
                p = ctx.new_page()
                p.goto(f'http://127.0.0.1:{http_port}/testes/cola-figuras.html')
                p.locator('#compactar').uncheck()
                p.locator('#sala').fill(sala)
                p.locator('#sinalizacao').fill(f'ws://127.0.0.1:{ws_port}')
                p.evaluate("document.querySelector('#entrar').click()")
                pages.append(p)
                if i == 1:
                    aguardar(pages, 'window.__medirBanda().canaisAbertos >= 1')
            aguardar(pages, 'window.__medirBanda().canaisAbertos === 4')
            print('OK: cinco usuários; dez conexões de figuras abertas', flush=True)
            resultado['malha'] = snapshots(pages)
            antes = snapshots(pages)
            pages[0].wait_for_timeout(5000)
            resultado['ocioso_5s'] = delta(antes, snapshots(pages))
            print('Ocioso por 5 s:', resultado['ocioso_5s'], flush=True)

            png = (RAIZ / 'testes/_prancha_fig.png').read_bytes()
            convertido = pages[0].evaluate(r"""async b64 => {
              const raw = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
              const img = await createImageBitmap(new Blob([raw], {type:'image/png'}));
              const canvas = document.createElement('canvas');
              canvas.width = img.width; canvas.height = img.height;
              canvas.getContext('2d').drawImage(img, 0, 0); img.close();
              const blob = await new Promise(r => canvas.toBlob(r, 'image/webp', .8));
              return {mime: blob.type, base64: await new Promise(r => {
                const fr = new FileReader(); fr.onload = () => r(fr.result.split(',')[1]); fr.readAsDataURL(blob);
              })};
            }""", base64.b64encode(png).decode())
            assert convertido['mime'] == 'image/webp'
            webp = base64.b64decode(convertido['base64'])
            resultado['compressao'] = {'png_bytes': len(png), 'webp_q80_bytes': len(webp),
                'reducao_pct': round(100 * (1 - len(webp) / len(png)), 2),
                'qualidade_visual': 'não avaliada; PNG real 844x729, sem redimensionar'}
            for nome, mime, dados in [('banda.png', 'image/png', png), ('banda.webp', 'image/webp', webp)]:
                antes = snapshots(pages)
                tamanho_y = pages[0].evaluate('window.__tamanhoEstadoYjs()')
                pages[0].locator('#arquivo').set_input_files({'name': nome, 'mimeType': mime, 'buffer': dados})
                for p in pages:
                    p.locator('#figuras li').filter(has_text=nome).wait_for()
                cenario = {'nome': nome, 'bytes_arquivo': len(dados), 'destinatarios': []}
                for i, p in enumerate(pages[1:], 2):
                    item = p.locator('#figuras li').filter(has_text=nome)
                    inicio = time.monotonic()
                    item.get_by_role('button', name='Solicitar ao par').click()
                    estado = 'timeout'
                    for _ in range(50):
                        log = p.locator('#log').inner_text()
                        if f'Recebida e conferida: {nome}' in log:
                            estado = 'recebida'
                            break
                        p.wait_for_timeout(100)
                    if estado == 'timeout' and f'Aguardando um par com a figura {hashlib.sha256(dados).hexdigest()[:12]}' in log:
                        estado = 'par-sem-arquivo'
                    # Respostas paralelas podem continuar depois da primeira
                    # cópia recebida. Incluí-las é essencial para medir duplicação.
                    p.wait_for_timeout(200)
                    registro = {'usuario': i, 'estado': estado, 'ms': round(1000 * (time.monotonic() - inicio))}
                    if estado == 'recebida':
                        assert item.locator('code').inner_text() == hashlib.sha256(dados).hexdigest()
                        p.wait_for_function('(nome) => {const img = [...document.querySelectorAll("#figuras li")].find(li => li.textContent.includes(nome))?.querySelector("img"); return img?.complete && img.naturalWidth > 0;}', arg=nome)
                        cache_antes = snapshots(pages)
                        item.get_by_role('button', name='Solicitar ao par').click()
                        p.get_by_text(f'Guardada localmente: {nome}').wait_for()
                        registro['cache_repetido'] = delta(cache_antes, snapshots(pages))
                        assert registro['cache_repetido']['binario'] == 0
                        assert registro['cache_repetido']['pedidos'] == 0
                    cenario['destinatarios'].append(registro)
                cenario['trafego'] = delta(antes, snapshots(pages))
                cenario['yjs_crescimento_bytes'] = pages[0].evaluate('window.__tamanhoEstadoYjs()') - tamanho_y
                cenario['por_usuario'] = snapshots(pages)
                resultado['cenarios'].append(cenario)
                print(json.dumps(cenario, ensure_ascii=False), flush=True)
            resultado['funcionamento_completo'] = all(
                r['estado'] == 'recebida' for c in resultado['cenarios'] for r in c['destinatarios'])
            # O usuário 5 tem uma figura nova; o usuário 2 possui como primeiro
            # par o usuário 1, que não detém esse hash. Verifica descoberta de
            # outro detentor pelo comportamento real do canal medido.
            novo = png + b'origem-usuario-5'
            nome = 'origem-5.png'
            antes = snapshots(pages)
            pages[4].locator('#arquivo').set_input_files({'name': nome, 'mimeType': 'image/png', 'buffer': novo})
            item = pages[1].locator('#figuras li').filter(has_text=nome)
            item.wait_for()
            item.get_by_role('button', name='Solicitar ao par').click()
            estado = 'timeout'
            for _ in range(50):
                log = pages[1].locator('#log').inner_text()
                if f'Recebida e conferida: {nome}' in log:
                    estado = 'recebida'
                    break
                pages[1].wait_for_timeout(100)
            if estado == 'timeout' and f'Aguardando um par com a figura {hashlib.sha256(novo).hexdigest()[:12]}' in log:
                estado = 'par-sem-arquivo'
            pages[1].wait_for_timeout(200)
            resultado['detentor_outro_par'] = {'origem': 5, 'destinatario': 2, 'estado': estado,
                'detentor_conectado': pages[4].evaluate('window.__medirBanda().canaisAbertos === 4'),
                'trafego': delta(antes, snapshots(pages))}
            print('Descoberta de outro detentor:', resultado['detentor_outro_par'], flush=True)
            resultado['funcionamento_completo'] &= estado == 'recebida'
            browser.close()
    finally:
        resultado['fonte_sha256_depois'] = hashlib.sha256((RAIZ / 'src/cola/figuras.js').read_bytes()).hexdigest()
        resultado['fonte_estavel'] = resultado['fonte_sha256_antes'] == resultado['fonte_sha256_depois']
        RELATORIO.write_text(json.dumps(resultado, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
        httpd.shutdown()
        httpd.server_close()
        sinalizador.terminate()
        try:
            sinalizador.wait(timeout=3)
        except subprocess.TimeoutExpired:
            sinalizador.kill()
            sinalizador.wait()
    print('Relatório:', RELATORIO, flush=True)
    return 0 if resultado['funcionamento_completo'] else 1


if __name__ == '__main__':
    raise SystemExit(main())
