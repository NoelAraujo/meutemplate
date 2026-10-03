#!/usr/bin/env python3
"""Mede crescimento de Y.Doc, IndexedDB e heap do Chromium após N edições.

Uso: python3 testes/metricas-memoria-cola.py --edicoes 1000
Não conecta à internet nem exige servidor de sinalização. O relatório separa
bytes exatos serializados/armazenados de heap observado no processo do browser.
"""
from __future__ import annotations

import argparse
import json
import shutil
import socket
import subprocess
import tempfile
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
CHROME = '/usr/bin/chromium-browser'
from log_diagnostico import registrar_log

HTML = r'''<!doctype html><meta charset="utf-8"><title>métricas Yjs</title>
<script type="module">
import { Y, IndexeddbPersistence } from '/cola/cola.mjs';
const doc = new Y.Doc();
const texto = doc.getText('texto');
const dbName = 'metricas-yjs-' + crypto.randomUUID();
const persist = new IndexeddbPersistence(dbName, doc);
const persistenciaStorage = (async () => {
  const storage = navigator.storage;
  if (!storage) return { suportado: false };
  const antes = await storage.persisted?.().catch(() => null) ?? null;
  let solicitada = null;
  try { solicitada = await storage.persist?.() ?? null; }
  catch (erro) { return { suportado: true, antes, erro: `${erro.name}: ${erro.message}` }; }
  const depois = await storage.persisted?.().catch(() => null) ?? null;
  return { suportado: true, antes, solicitada, depois };
})();
await persist.whenSynced;
const heap = () => performance.memory?.usedJSHeapSize ?? null;
const medicao = async () => {
  // Espera as transações emitidas pelo y-indexeddb terminarem antes de contar.
  await new Promise(r => setTimeout(r, 30));
  const tx = persist.db.transaction(['updates'], 'readonly');
  const linhas = await new Promise((resolve, reject) => {
    const req = tx.objectStore('updates').getAll();
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  const bytesIDB = linhas.reduce((n, v) => n + (v?.byteLength ?? v?.length ?? 0), 0);
  const storage = await navigator.storage?.estimate?.().catch(() => null);
  const persistencia = await persistenciaStorage;
  const updates = Y.encodeStateAsUpdate(doc);
  const vector = Y.encodeStateVector(doc);
  return {
    caracteres: texto.length,
    bytesUpdateYjs: updates.byteLength,
    bytesStateVector: vector.byteLength,
    structs: [...doc.store.clients.values()].reduce((n, xs) => n + xs.length, 0),
    clientesComStructs: doc.store.clients.size,
    bytesIndexedDBUpdates: bytesIDB,
    registrosIndexedDB: linhas.length,
    heapJS: heap(),
    storageUsoOrigem: storage?.usage ?? null,
    storageCotaOrigem: storage?.quota ?? null,
    storagePersistencia: persistencia,
  };
};
window.__medicaoPronta = true;
window.__medir = medicao;
window.__editar = async (n) => {
  // Carga repetível: alterna inserção e deleção no início para que o estado
  // mantenha tamanho limitado enquanto o histórico Yjs cresce.
  const unidade = 'x';
  for (let i = 0; i < n; i++) {
    texto.insert(0, unidade);
    if ((i & 1) === 1) texto.delete(0, 1);
    if ((i + 1) % 250 === 0) {
      console.log(JSON.stringify({ evento: 'progresso', edicoes: i + 1, yjsBytes: Y.encodeStateAsUpdate(doc).byteLength }));
      await new Promise(r => setTimeout(r, 0));
    }
  }
  return medicao();
};
</script>'''


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, _format, *_args):
        pass

    def guess_type(self, path):
        if path.endswith('.mjs'):
            return 'text/javascript'
        return super().guess_type(path)


def porta_livre() -> int:
    with socket.socket() as s:
        s.bind(('127.0.0.1', 0))
        return s.getsockname()[1]


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--edicoes', type=int, default=1000, help='operações Y.Text a aplicar (default: 1000)')
    args = ap.parse_args()
    if args.edicoes < 1:
        ap.error('--edicoes precisa ser >= 1')
    if not Path(CHROME).exists():
        ap.error(f'Chromium não encontrado em {CHROME}')
    registrar_log('metricas-memoria', 'inicio', edicoes=args.edicoes)

    with tempfile.TemporaryDirectory(prefix='metricas-yjs-') as tmp:
        root = Path(tmp)
        (root / 'cola').symlink_to(RAIZ / 'vendor' / 'cola')
        (root / 'index.html').write_text(HTML, encoding='utf-8')
        porta = porta_livre()
        handler = lambda *a, **kw: QuietHandler(*a, directory=str(root), **kw)
        server = ThreadingHTTPServer(('127.0.0.1', porta), handler)
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        browser = None
        try:
            from playwright.sync_api import sync_playwright
            with sync_playwright() as pw:
                browser = pw.chromium.launch(executable_path=CHROME, args=['--no-sandbox', '--enable-precise-memory-info'])
                page = browser.new_page()
                page.on('console', lambda msg: print(msg.text, flush=True) if 'progresso' in msg.text else None)
                page.on('console', lambda msg: registrar_log(
                    'metricas-memoria', 'progresso', mensagem=msg.text) if 'progresso' in msg.text else None)
                page.goto(f'http://127.0.0.1:{porta}/', wait_until='load')
                page.wait_for_function('window.__medicaoPronta === true')
                cdp = page.context.new_cdp_session(page)
                cdp.send('Performance.enable')
                antes = page.evaluate('window.__medir()')
                heap_antes = next((m['value'] for m in cdp.send('Performance.getMetrics').get('metrics', []) if m['name'] == 'JSHeapUsedSize'), None)
                depois = page.evaluate('(n) => window.__editar(n)', args.edicoes)
                metrics = cdp.send('Performance.getMetrics').get('metrics', [])
                heap_cdp = next((m['value'] for m in metrics if m['name'] == 'JSHeapUsedSize'), None)
                relatorio = {
                    'edicoes': args.edicoes,
                    'antes': antes,
                    'depois': depois,
                    'delta': {
                        key: (depois[key] - antes[key])
                        for key in ('bytesUpdateYjs', 'bytesStateVector', 'structs', 'bytesIndexedDBUpdates', 'registrosIndexedDB')
                    },
                    'heapCdpAntesBytes': heap_antes,
                    'heapCdpFinalBytes': heap_cdp,
                    'deltaHeapCdpBytes': (heap_cdp - heap_antes) if heap_cdp is not None and heap_antes is not None else None,
                    'notaHeap': 'performance.memory e JSHeapUsedSize medem o heap do renderer inteiro (e podem diferir por GC); não isolam o Y.Doc. Update codificado e IndexedDB são medidas diretas.',
                }
                print(json.dumps(relatorio, ensure_ascii=False, indent=2))
                registrar_log('metricas-memoria', 'resultado', **relatorio)
                browser.close()
                browser = None
        finally:
            if browser is not None:
                browser.close()
            server.shutdown()
            server.server_close()
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
