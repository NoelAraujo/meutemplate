#!/usr/bin/env python3
"""filepath: web/testes/cola-navegador.py
Harness automatizado dos blocos 1 e 2 do protótipo de edição colaborativa Yjs.

O que este script prova (com browser real, dois contexts isolados):

  1. Dois contexts entram na mesma sala e `provider.room.webrtcConns.size > 0`
     nos DOIS lados. Timeout generoso (30 s) com poll. Não usa
     `provider.connected` (só indica "tem sala") nem `provider.synced`
     (vacuamente verdadeiro sem conexão) — o indicador válido é o tamanho do
     `webrtcConns`.
  2. Convergência com digitação simultânea: ambos os pares escrevem no mesmo
     `Y.Text` ao mesmo tempo; ao final os dois textos são idênticos, sem
     caractere duplicado nem perdido.
  3. Ciclo offline de verdade: `provider.disconnect()` em um lado tem de
     derrubar `webrtcConns.size` para 0 nos DOIS; enquanto desconectados,
     ambos editam (os documentos divergem); `provider.connect()` religa e o
     harness mede o tempo até os dois conterem as duas edições.
     O teste NÃO usa `context.set_offline(True)`: ele só derruba o fetch, o
     datachannel continua entregando — sem desconectar de verdade, o teste
     passaria vacuamente. Por isso o caso 5 confere explicitamente que a
     queda foi observada; se não foi, FAIL com mensagem de vácuo.
  4. Seis recargas sem duplicação: F5 nos dois lados, com
     `IndexeddbPersistence` num nome de banco por sala; o texto continua
     idêntico e não dobra.
  5. Fechamento de um context: o peer sobrevivente deixa de contar a conexão.
  6. Senha errada: não forma par nem mescla conteúdo local.
  7. Duas abas no mesmo perfil: sincronizam por `BroadcastChannel`, sem abrir
     WebRTC entre si.
  8. Entrada real em `src/cola/sala.js`: devolve sessão utilizável e permite
     sair sem erro.
  9. Recusa a passar vacuamente: se o caso 3 não conseguir observar a queda
     da conexão em pelo menos um dos lados, isso é FAIL explícito com
     mensagem dizendo que o teste seria vácuo.
  9. Dois apps reais do projeto compartilham um parágrafo Y.Text: edição
      simultânea, caret sob update remoto, composição simulada, undo/redo,
      snapshot local antigo, saída/reabertura e gate de autosave.
  10. Um perfil novo entra com o único autor offline: não recebe conteúdo
       fabricado nem libera campos de edição sem uma cópia compartilhada.

O que este script ainda NÃO cobre:
  - Latência sob carga, reconexão automática do sinalizador, peers > 2,
    WAN/STUN público, latência de digitação, edição simultânea na MESMA
    posição (a ordem consistente do Y.Text resolve, mas este harness não
    mede onde cada caractere foi parar).
    - Modo headful (sempre headless para reprodutibilidade no laboratório).
  - Sinalizador com senha (o teste usa sala aberta; a senha é o que faz a
    sinalização cifrar o payload, provada em outra etapa do checklist).

Saída: "  ok  ..." / "  FAIL  ..." por caso, resumo no fim, exit code 1
em qualquer falha.

Uso:
    python3 web/testes/cola-navegador.py [--porta PORTA] [--sinalizador PORTA]

Requer: chromium em /usr/bin/chromium-browser, node, e `playwright`
instalado em Python3.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import shutil
import signal
import socket
import subprocess
import sys
import time
import urllib.request
from pathlib import Path
from log_diagnostico import registrar_log

RAIZ = Path(__file__).resolve().parent.parent          # web/testes/.. -> web/
SINALIZADOR = RAIZ / 'backend' / 'realtime' / 'cola' / 'sinalizador.mjs'
FRONTEND = RAIZ / 'frontend'
COLA = FRONTEND / 'vendor' / 'cola' / 'cola.mjs'

CHROME = '/usr/bin/chromium-browser'

DIR_TEMP = Path('/tmp/cola-navegador')
DIR_PAGINA = DIR_TEMP / 'pagina'
SERVIDOR_SCRIPT = DIR_TEMP / 'servidor.py'

# Página de teste: import do bundle, setup de Y.Doc + WebrtcProvider +
# IndexeddbPersistence, e exposição de window.__probe com tudo que o
# harness precisa ler e fazer. O `setLocalStateField` antes da troca de
# awareness é o que evita o limbo dos 15 s documentado no checklist (o
# estado inicial tem clock 0 e o par rejeita em silêncio).
PROBE_JS = r"""<script type="module">
import { Y, WebrtcProvider, IndexeddbPersistence } from '/cola/cola.mjs';

const params = new URLSearchParams(location.search);
const room = params.get('room') || 'sala';
const sig = params.get('sig') || 'ws://127.0.0.1:9000';
const tag = params.get('tag') || 'X';
const password = params.get('pw') || null;
const db = 'cola-' + room;

const doc = new Y.Doc();
const ytext = doc.getText('texto');
// insere string vazia só para garantir que o tipo Y.Text exista com o nome
// esperado — não acrescenta caractere algum.
ytext.insert(0, '');

const provider = new WebrtcProvider(room, doc, { signaling: [sig], password });
const persist = new IndexeddbPersistence(db, doc);

// dá um clock não-zero no awareness; sem isso a contagem pelo awareness fica
// zerada por uns 15 s. Nós usamos webrtcConns.size como indicador válido, mas
// setar o estado local evita pegadinhas se algum subteste precisar olhar
// awareness depois.
provider.awareness.setLocalStateField('probe', { tag, t: Date.now() });

const conns = () => (provider.room ? provider.room.webrtcConns.size : 0);
const texto = () => ytext.toString();

function esperarAtingir(pred, ms) {
  const t0 = Date.now();
  return new Promise((resolve) => {
    const iv = setInterval(() => {
      let v;
      try { v = pred(); } catch { v = { ok: false, valor: null }; }
      if (v.ok) { clearInterval(iv); resolve({ ok: true, ms: Date.now() - t0, valor: v.valor }); }
      else if (Date.now() - t0 > ms) { clearInterval(iv); resolve({ ok: false, ms: Date.now() - t0, valor: v.valor }); }
    }, 50);
  });
}

window.__probe = {
  clientID: doc.clientID,
  room,
  tag,
  texto,
  conns,
  bcConns: () => (provider.room ? provider.room.bcConns.size : 0),
  digitar: (s) => { ytext.insert(ytext.length, s); return ytext.toString(); },
  desconectar: () => { provider.disconnect(); return { conns: conns() }; },
  reconectar: () => {
    provider.connect();
    // re-seta o estado local porque disconnect() zera.
    provider.awareness.setLocalStateField('probe', { tag, t: Date.now() });
    return { conns: conns() };
  },
  esperarConns: (n, ms) => esperarAtingir(() => {
    const v = conns();
    return { ok: v === n, valor: v };
  }, ms),
  esperarTexto: (subs, ms) => esperarAtingir(() => {
    const t = texto();
    return { ok: subs.every((s) => t.includes(s)), valor: t };
  }, ms),
  persistPronto: () => persist.whenSynced.then(() => true),
};
window.__pronto = true;
</script>"""

PAGINA_HTML = """<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<title>cola-navegador</title>
</head>
<body>
<h1>cola-navegador</h1>
<pre id="out">carregando...</pre>
__PROBE__
</body>
</html>
"""

# Mini servidor HTTP só para esta página + o bundle do projeto. O do projeto
# (`backend/serve.py`) é mais complexo (rotas de API, exportação LaTeX) e
# não precisamos disso aqui; este é o equivalente a `python3 -m http.server`.
#
# O override de `.mjs` fica por robustez, não porque o Python erre: nesta
# máquina o `mimetypes` já devolve `text/javascript` (verificado — o
# `check.sh` confere isso na rota do serve.py a cada execução). Só que esse
# acerto é herdado do `mimetypes` da stdlib mais `/etc/mime.types`, ou seja,
# depende da máquina; e um `.mjs` servido como `application/octet-stream` faz
# o Chrome recusar o módulo e a página morrer em branco. Fixar aqui custa nada
# e tira a dependência do ambiente do teste.
SERVIDOR_PY = """import os, sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer


class H(SimpleHTTPRequestHandler):
    def guess_type(self, path):
        if path.endswith('.mjs'):
            return 'text/javascript'
        if path.endswith('.wasm'):
            return 'application/wasm'
        return super().guess_type(path)


porta = int(sys.argv[1])
diretorio = sys.argv[2]
os.chdir(diretorio)
ThreadingHTTPServer(('127.0.0.1', porta), H).serve_forever()
"""


def porta_livre(inicio: int, proibidas: set[int]) -> int:
    """Devolve uma porta TCP livre em 127.0.0.1, pulando as proibidas."""
    p = inicio
    while p < inicio + 5000:
        if p in proibidas:
            p += 1
            continue
        with socket.socket() as s:
            try:
                s.bind(('127.0.0.1', p))
                return p
            except OSError:
                p += 1
    raise SystemExit(f'cola-navegador: nenhuma porta livre a partir de {inicio}')


def preparar_pagina(app_dist: Path | None = None) -> None:
    """Escreve index.html e symlinks para os módulos do projeto."""
    if DIR_PAGINA.exists():
        shutil.rmtree(DIR_PAGINA)
    DIR_PAGINA.mkdir(parents=True)
    # symlink para vendor/cola/ do projeto; a página importa /cola/cola.mjs.
    (DIR_PAGINA / 'cola').symlink_to(COLA.parent)
    (DIR_PAGINA / 'src').symlink_to(FRONTEND / 'src')
    (DIR_PAGINA / 'vendor').symlink_to(FRONTEND / 'vendor')
    # A aplicação real e seus assets, usados pelo caso vertical do Bloco 2.
    (DIR_PAGINA / 'css').symlink_to(FRONTEND / 'css')
    (DIR_PAGINA / 'fonts').symlink_to(FRONTEND / 'fonts')
    if (FRONTEND / 'imagens').exists():
        (DIR_PAGINA / 'imagens').symlink_to(FRONTEND / 'imagens')
    if app_dist:
        if not (app_dist / 'index.html').is_file() or not (app_dist / 'assets').is_dir():
            raise SystemExit(f'cola-navegador: build do app incompleto em {app_dist}')
        (DIR_PAGINA / 'app.html').symlink_to(app_dist / 'index.html')
        (DIR_PAGINA / 'assets').symlink_to(app_dist / 'assets')
    else:
        # `frontend/editor.html` é só marcação (o shell Svelte é quem carrega
        # CSS e liga os módulos). O teste precisa do build; falhar aqui com a
        # instrução é melhor do que servir uma página sem editor.
        padrao = FRONTEND / 'dist'
        if not (padrao / 'index.html').is_file():
            raise SystemExit(
                'cola-navegador: o editor precisa do build do app.\n'
                '  rode: (cd frontend && npm run build)\n'
                '  ou passe --svelte-dist <pasta-do-dist>')
        (DIR_PAGINA / 'app.html').symlink_to(padrao / 'index.html')
        (DIR_PAGINA / 'assets').symlink_to(padrao / 'assets')
    (DIR_PAGINA / 'index.html').write_text(
        PAGINA_HTML.replace('__PROBE__', PROBE_JS), encoding='utf-8')
    SERVIDOR_SCRIPT.parent.mkdir(parents=True, exist_ok=True)
    SERVIDOR_SCRIPT.write_text(SERVIDOR_PY, encoding='utf-8')


def subir_servidor_arquivos(porta: int) -> subprocess.Popen:
    """Sobe o mini servidor HTTP que serve index.html e /cola/cola.mjs."""
    proc = subprocess.Popen(
        [sys.executable, str(SERVIDOR_SCRIPT), str(porta), str(DIR_PAGINA)],
        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    )
    deadline = time.monotonic() + 8
    while time.monotonic() < deadline:
        try:
            urllib.request.urlopen(
                f'http://127.0.0.1:{porta}/index.html', timeout=1).read(1)
            return proc
        except Exception:
            time.sleep(0.1)
    proc.terminate()
    try:
        proc.wait(timeout=5)
    except subprocess.TimeoutExpired:
        proc.kill()
    raise SystemExit(f'cola-navegador: servidor de arquivos não subiu na porta {porta}')


def subir_sinalizador(porta: int) -> subprocess.Popen:
    """Sobe o sinalizador do projeto (backend/realtime/cola/sinalizador.mjs)."""
    proc = subprocess.Popen(
        ['node', str(SINALIZADOR), str(porta)],
        stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
        text=True, bufsize=1,
    )
    deadline = time.monotonic() + 8
    while time.monotonic() < deadline:
        linha = proc.stdout.readline()
        if not linha:
            time.sleep(0.05)
            continue
        if 'sinalizador: ouvindo em' in linha:
            return proc
    proc.terminate()
    try:
        proc.wait(timeout=5)
    except subprocess.TimeoutExpired:
        proc.kill()
    raise SystemExit(f'cola-navegador: sinalizador não subiu na porta {porta}')


# ---------------------------------------------------------------------------
# helpers de teste
# ---------------------------------------------------------------------------

def esperar_expr(pg, expr_js: str, timeout: float) -> bool:
    """Espera `pg.evaluate(expr_js)` ser truthy, com timeout em segundos."""
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        try:
            if pg.evaluate(expr_js):
                return True
        except Exception:
            pass
        time.sleep(0.2)
    return False


def abrir_par(browser, porta_serv: int, sala: str, sig_url: str, tag_a: str, tag_b: str,
              pw_a: str | None = None, pw_b: str | None = None):
    """Abre dois contexts isolados, cada um com uma página na sala `sala`."""
    cA = browser.new_context()
    cB = browser.new_context()
    pA = cA.new_page()
    pB = cB.new_page()
    url_base = f'http://127.0.0.1:{porta_serv}/index.html'
    extra_a = f'&pw={pw_a}' if pw_a else ''
    extra_b = f'&pw={pw_b}' if pw_b else ''
    pA.goto(f'{url_base}?room={sala}&sig={sig_url}&tag={tag_a}{extra_a}')
    pB.goto(f'{url_base}?room={sala}&sig={sig_url}&tag={tag_b}{extra_b}')
    pA.wait_for_function('() => !!window.__pronto', timeout=20000)
    pB.wait_for_function('() => !!window.__pronto', timeout=20000)
    return cA, cB, pA, pB


# ---------------------------------------------------------------------------
# casos de teste
# ---------------------------------------------------------------------------

def caso_1_conexao(browser, porta_serv: int, sig_url: str, timeout: float) -> tuple[bool, str]:
    """Caso 1: dois contexts isolados, webrtcConns.size > 0 nos DOIS lados."""
    sala = f't1-{int(time.time() * 1000)}'
    cA, cB, pA, pB = abrir_par(browser, porta_serv, sala, sig_url, 'A', 'B')
    try:
        ultimo_a, ultimo_b = 0, 0
        deadline = time.monotonic() + timeout
        while time.monotonic() < deadline:
            ultimo_a = pA.evaluate('() => window.__probe.conns()')
            ultimo_b = pB.evaluate('() => window.__probe.conns()')
            if ultimo_a > 0 and ultimo_b > 0:
                return True, f'webrtcConns A={ultimo_a} B={ultimo_b}'
            time.sleep(0.5)
        return False, f'timeout {timeout:.0f}s: A={ultimo_a} B={ultimo_b}'
    finally:
        cA.close()
        cB.close()


def caso_2_convergencia(browser, porta_serv: int, sig_url: str) -> tuple[bool, str]:
    """Caso 2: digitação simultânea nos dois, sem caractere duplicado nem perdido."""
    sala = f't2-{int(time.time() * 1000)}'
    cA, cB, pA, pB = abrir_par(browser, porta_serv, sala, sig_url, 'A', 'B')
    try:
        if not esperar_expr(pA, '() => window.__probe.conns() > 0', 30):
            return False, 'par A não conectou (conns=0)'
        if not esperar_expr(pB, '() => window.__probe.conns() > 0', 30):
            return False, 'par B não conectou (conns=0)'

        # digita nos dois lados "ao mesmo tempo" — os dois evaluate são
        # chamados em série no Python, mas no mesmo tick JS de cada par.
        pA.evaluate("() => window.__probe.digitar('AAA')")
        pB.evaluate("() => window.__probe.digitar('BBB')")
        # espera o sync
        time.sleep(2.0)

        ta = pA.evaluate('() => window.__probe.texto()')
        tb = pB.evaluate('() => window.__probe.texto()')
        if ta != tb:
            return False, f'textos divergentes: A={ta!r} B={tb!r}'
        if ta.count('AAA') != 1 or ta.count('BBB') != 1:
            return False, (
                f'duplicou/perdeu: AAA={ta.count("AAA")}x BBB={ta.count("BBB")}x, '
                f'texto={ta!r}')
        if 'AAA' not in ta or 'BBB' not in ta:
            return False, f'faltou pedaço: texto={ta!r}'
        return True, f'texto final {ta!r}'
    finally:
        cA.close()
        cB.close()


def caso_3_offline(browser, porta_serv: int, sig_url: str, timeout: float) -> tuple[bool, str]:
    """Caso 3: disconnect()/connect() real, edição divergente, reconvergência.

    Requer que a queda do `webrtcConns.size` seja observável nos DOIS lados:
    sem isso o teste seria vácuo (o sync poderia estar chegando pelo
    datachannel intacto mesmo com `set_offline`). Por isso, se a queda não
    for observada em pelo menos um dos lados, FAIL explícito.
    """
    sala = f't3-{int(time.time() * 1000)}'
    cA, cB, pA, pB = abrir_par(browser, porta_serv, sala, sig_url, 'A', 'B')
    try:
        if not esperar_expr(pA, '() => window.__probe.conns() > 0', 30):
            return False, 'par A não conectou'
        if not esperar_expr(pB, '() => window.__probe.conns() > 0', 30):
            return False, 'par B não conectou'

        # desconecta de verdade — context.set_offline NÃO derruba o datachannel.
        pA.evaluate("() => window.__probe.desconectar()")
        queda_a = esperar_expr(pA, '() => window.__probe.conns() === 0', timeout)
        queda_b = esperar_expr(pB, '() => window.__probe.conns() === 0', timeout)
        if not (queda_a and queda_b):
            ca = pA.evaluate('() => window.__probe.conns()')
            cb = pB.evaluate('() => window.__probe.conns()')
            return False, (
                f'caso vácuo: a queda da conexão não foi observada nos dois lados '
                f'(A: caiu={queda_a} conns={ca}; B: caiu={queda_b} conns={cb}); '
                f'sem queda real não há documento divergente para sincronizar — '
                f'o teste seria inválido')

        # edita nos dois enquanto desconectados
        pA.evaluate("() => window.__probe.digitar('A1')")
        pB.evaluate("() => window.__probe.digitar('B1')")
        time.sleep(1.0)

        ta_mid = pA.evaluate('() => window.__probe.texto()')
        tb_mid = pB.evaluate('() => window.__probe.texto()')
        if ta_mid == tb_mid:
            return False, f'documentos não divergiram durante a queda: A={ta_mid!r} B={tb_mid!r}'
        # A só vê o que ele próprio escreveu, e vice-versa
        if 'A1' not in ta_mid or 'B1' in ta_mid:
            return False, f'edição do A vazou para B (ou se perdeu): A={ta_mid!r}'
        if 'B1' not in tb_mid or 'A1' in tb_mid:
            return False, f'edição do B vazou para A (ou se perdeu): B={tb_mid!r}'

        # mede reconvergência. t0 = Date.now() no MESMO browser de A (clock do
        # mesmo processo que disparou connect()), e a espera é feita in-page.
        t_inicio = pA.evaluate("""() => {
            window.__t_conn = Date.now();
            window.__probe.reconectar();
            return window.__t_conn;
        }""")
        # roda as duas esperas em paralelo via Promise.all em cada página
        rA = pA.evaluate(
            "async () => window.__probe.esperarTexto(['A1', 'B1'], {})".format(int(timeout * 1000)))
        rB = pB.evaluate(
            "async () => window.__probe.esperarTexto(['A1', 'B1'], {})".format(int(timeout * 1000)))

        if not (rA.get('ok') and rB.get('ok')):
            return False, f'falha ao reconvergir: A={rA} B={rB}'
        reconv_ms = max(rA['ms'], rB['ms'])

        ta = pA.evaluate('() => window.__probe.texto()')
        tb = pB.evaluate('() => window.__probe.texto()')
        if ta != tb:
            return False, f'depois de reconectar ainda divergem: A={ta!r} B={tb!r}'
        if ta.count('A1') != 1 or ta.count('B1') != 1:
            return False, f'depois de reconectar duplicou/perdeu: A={ta!r}'

        return True, (
            f'queda observada nos dois lados; reconvergência em {reconv_ms}ms; '
            f'texto final {ta!r}')
    finally:
        cA.close()
        cB.close()


def caso_4_recarga(browser, porta_serv: int, sig_url: str) -> tuple[bool, str]:
    """Caso 4: F5 nos dois lados, IndexeddbPersistence carrega do disco, sem dobrar."""
    sala = f't4-{int(time.time() * 1000)}'
    cA, cB, pA, pB = abrir_par(browser, porta_serv, sala, sig_url, 'A', 'B')
    try:
        if not esperar_expr(pA, '() => window.__probe.conns() > 0', 30):
            return False, 'par A não conectou'
        if not esperar_expr(pB, '() => window.__probe.conns() > 0', 30):
            return False, 'par B não conectou'

        # escreve texto determinístico em cada lado
        pA.evaluate("() => window.__probe.digitar('AAAA')")
        pB.evaluate("() => window.__probe.digitar('BBBB')")
        time.sleep(2.0)

        ta_antes = pA.evaluate('() => window.__probe.texto()')
        tb_antes = pB.evaluate('() => window.__probe.texto()')
        if ta_antes != tb_antes or ta_antes.count('AAAA') != 1 or ta_antes.count('BBBB') != 1:
            return False, f'pré-recarga divergente: A={ta_antes!r} B={tb_antes!r}'

        # Repete seis vezes: uma única recarga não pega a reaplicação duplicada
        # que pode aparecer só depois de hidratar de novo o IndexedDB.
        for rodada in range(1, 7):
            pA.reload(wait_until='networkidle')
            pB.reload(wait_until='networkidle')
            pA.wait_for_function('() => !!window.__pronto', timeout=20000)
            pB.wait_for_function('() => !!window.__pronto', timeout=20000)
            pA.evaluate('() => window.__probe.persistPronto()')
            pB.evaluate('() => window.__probe.persistPronto()')

            if not esperar_expr(pA, '() => window.__probe.conns() > 0', 30):
                ca = pA.evaluate('() => window.__probe.conns()')
                return False, f'após recarga {rodada} A não reconectou (conns={ca})'
            if not esperar_expr(pB, '() => window.__probe.conns() > 0', 30):
                cb = pB.evaluate('() => window.__probe.conns()')
                return False, f'após recarga {rodada} B não reconectou (conns={cb})'

            time.sleep(0.25)
            ta = pA.evaluate('() => window.__probe.texto()')
            tb = pB.evaluate('() => window.__probe.texto()')
            if ta != tb or ta.count('AAAA') != 1 or ta.count('BBBB') != 1:
                return False, (
                    f'após recarga {rodada} houve divergência/duplicação: '
                    f'A={ta!r} B={tb!r}')

        ta = pA.evaluate('() => window.__probe.texto()')
        tb = pB.evaluate('() => window.__probe.texto()')
        if ta != tb:
            return False, f'após recarga divergem: A={ta!r} B={tb!r}'
        if ta.count('AAAA') != 1 or ta.count('BBBB') != 1:
            return False, f'após recarga duplicou (AAAA={ta.count("AAAA")}x BBBB={ta.count("BBBB")}x): {ta!r}'

        return True, f'após 6 recargas: texto {ta!r}, sem duplicação'
    finally:
        cA.close()
        cB.close()


def caso_5_fechamento(browser, porta_serv: int, sig_url: str, timeout: float) -> tuple[bool, str]:
    """Caso 5: fechar um context remove o par do peer que continua aberto."""
    sala = f't5-{int(time.time() * 1000)}'
    cA, cB, pA, pB = abrir_par(browser, porta_serv, sala, sig_url, 'A', 'B')
    try:
        if not esperar_expr(pA, '() => window.__probe.conns() > 0', 30):
            return False, 'par A não conectou'
        if not esperar_expr(pB, '() => window.__probe.conns() > 0', 30):
            return False, 'par B não conectou'
        cA.close()
        if not esperar_expr(pB, '() => window.__probe.conns() === 0', timeout):
            return False, f'o peer sobrevivente ainda conta {pB.evaluate("() => window.__probe.conns()")} par(es)'
        return True, 'o peer sobrevivente observou webrtcConns = 0 após fechar o outro context'
    finally:
        try:
            cA.close()
        except Exception:
            pass
        cB.close()


def caso_6_senha_errada(browser, porta_serv: int, sig_url: str) -> tuple[bool, str]:
    """Caso 6: senhas diferentes não formam par nem mesclam documentos."""
    sala = f't6-{int(time.time() * 1000)}'
    cA, cB, pA, pB = abrir_par(
        browser, porta_serv, sala, sig_url, 'A', 'B', 'senha-correta', 'senha-incorreta')
    try:
        pA.evaluate("() => window.__probe.digitar('somente-A')")
        pB.evaluate("() => window.__probe.digitar('somente-B')")
        time.sleep(4.0)
        ca = pA.evaluate('() => window.__probe.conns()')
        cb = pB.evaluate('() => window.__probe.conns()')
        ta = pA.evaluate('() => window.__probe.texto()')
        tb = pB.evaluate('() => window.__probe.texto()')
        if ca != 0 or cb != 0:
            return False, f'senhas diferentes negociaram par: A={ca} B={cb}'
        if ta != 'somente-A' or tb != 'somente-B':
            return False, f'conteúdo foi mesclado ou alterado: A={ta!r} B={tb!r}'
        return True, '0 pares nos dois lados; conteúdos locais separados e íntegros'
    finally:
        cA.close()
        cB.close()


def caso_7_duas_abas(browser, porta_serv: int, sig_url: str, timeout: float) -> tuple[bool, str]:
    """Caso 7: duas páginas no mesmo perfil sincronizam por BroadcastChannel."""
    sala = f't7-{int(time.time() * 1000)}'
    context = browser.new_context()
    pA = context.new_page()
    pB = context.new_page()
    url_base = f'http://127.0.0.1:{porta_serv}/index.html'
    pA.goto(f'{url_base}?room={sala}&sig={sig_url}&tag=A')
    pB.goto(f'{url_base}?room={sala}&sig={sig_url}&tag=B')
    try:
        pA.wait_for_function('() => !!window.__pronto', timeout=20000)
        pB.wait_for_function('() => !!window.__pronto', timeout=20000)
        if not esperar_expr(pA, '() => window.__probe.bcConns() === 1', timeout):
            return False, f'aba A não viu bcConns=1 (bc={pA.evaluate("() => window.__probe.bcConns()")})'
        if not esperar_expr(pB, '() => window.__probe.bcConns() === 1', timeout):
            return False, f'aba B não viu bcConns=1 (bc={pB.evaluate("() => window.__probe.bcConns()")})'
        ca = pA.evaluate('() => window.__probe.conns()')
        cb = pB.evaluate('() => window.__probe.conns()')
        if ca != 0 or cb != 0:
            return False, f'as duas abas abriram WebRTC entre si: A={ca} B={cb}'
        pA.evaluate("() => window.__probe.digitar('aba-A')")
        pB.evaluate("() => window.__probe.digitar('aba-B')")
        if not esperar_expr(pA, "() => window.__probe.texto().includes('aba-B')", timeout):
            return False, 'aba A não recebeu edição da aba B'
        if not esperar_expr(pB, "() => window.__probe.texto().includes('aba-A')", timeout):
            return False, 'aba B não recebeu edição da aba A'
        ta = pA.evaluate('() => window.__probe.texto()')
        tb = pB.evaluate('() => window.__probe.texto()')
        if ta != tb or ta.count('aba-A') != 1 or ta.count('aba-B') != 1:
            return False, f'divergência/duplicação entre abas: A={ta!r} B={tb!r}'
        return True, f'bcConns=1, webrtcConns=0, texto convergido {ta!r}'
    finally:
        context.close()


def caso_8_entrada_na_sala(browser, porta_serv: int, sig_url: str) -> tuple[bool, str]:
    """Caso 8: o módulo real do ciclo da sala devolve uma sessão fechável."""
    context = browser.new_context()
    page = context.new_page()
    page.goto(f'http://127.0.0.1:{porta_serv}/index.html')
    try:
        page.wait_for_function('() => !!window.__pronto', timeout=20000)
        resultado = page.evaluate("""async ({ url }) => {
            const { entrarNaSala } = await import('/src/cola/sala.js');
            const sessao = await entrarNaSala({
                projetoId: 'teste-integracao-sala',
                sala: 'teste-integracao-sala-' + crypto.randomUUID(),
                urlSinalizacao: url,
                usarIndexeddb: false,
            });
            const dados = {
                projetoId: sessao.projetoId,
                nome: sessao.nome,
                pares: sessao.pares(),
                estado: sessao.estado().estado,
            };
            await sessao.sair();
            return dados;
        }""", { 'url': sig_url })
        if resultado.get('projetoId') != 'teste-integracao-sala' or not resultado.get('nome'):
            return False, f'retorno inesperado de entrarNaSala: {resultado!r}'
        return True, f"sessão {resultado['nome']!r} criada e encerrada; estado inicial {resultado['estado']}"
    finally:
        context.close()


def caso_10_copia_local_ausente(browser, porta_serv: int, sig_url: str,
                                timeout: float) -> tuple[bool, str]:
    """Um convidado sem cópia não deve abrir um documento vazio editável."""
    contexto_host = browser.new_context()
    contexto_convidado = browser.new_context()
    host = contexto_host.new_page()
    convidado = contexto_convidado.new_page()
    erros: list[str] = []
    for lado, pagina in (('host', host), ('convidado', convidado)):
        pagina.on('pageerror', lambda erro, lado=lado: erros.append(f'{lado}: {erro}'))
    url_app = f'http://127.0.0.1:{porta_serv}/app.html'
    snapshot = json.dumps({
        'blocks': [{ 'id': 'conteudo-offline', 'tipo': 'paragrafo',
                     'dados': { 'texto': 'CONTEUDO-QUE-NAO-PODE-SUMIR' } }],
        'literal': False, 'nocite': False,
    })
    contexto_host.add_init_script(
        "localStorage.setItem('artbook-doc-v2', " + json.dumps(snapshot) + ");")
    try:
        host.goto(url_app, wait_until='domcontentloaded')
        host.wait_for_function("() => !!window.__artbookCollab", timeout=30000)
        host.wait_for_selector('[data-id="conteudo-offline"][data-campo="texto"]', timeout=30000)
        criada = host.evaluate("url => window.__artbookCollab.criarSala(url)", sig_url)
        if not esperar_expr(host, "() => window.__artbookCollab.estado().editavel", timeout):
            return False, f'host não inicializou conteúdo: status={host.locator("#status").inner_text()!r}'
        estado_host = host.evaluate("() => window.__artbookCollab.estado()")
        # Fechar o host elimina o único peer que poderia fornecer o documento.
        contexto_host.close()
        convidado.goto(criada['link'], wait_until='domcontentloaded')
        convidado.wait_for_function("() => !!window.__artbookCollab", timeout=30000)
        if not esperar_expr(convidado, "() => window.__artbookCollab.estado().ativo", timeout):
            return False, f'convidado não entrou no modo colaborativo; erros={erros!r}'
        pred_status = "() => document.querySelector('#status')?.title.includes('cópia compartilhada')"
        if not esperar_expr(convidado, pred_status, timeout):
            diagnostico = convidado.evaluate("""() => ({
                rotulo: document.querySelector('#status')?.innerText,
                detalhe: document.querySelector('#status')?.title,
                classe: document.querySelector('#status')?.className,
                api: window.__artbookCollab.estado(),
            })""")
            registrar_log('copia-local-ausente', 'falha-status', sala=criada['sala'],
                          estado_host=estado_host, diagnostico=diagnostico, erros=erros)
            return False, f'ausência não foi mostrada como espera: {diagnostico!r}'
        if not esperar_expr(convidado, "() => { const e = document.querySelector('#status-colaboracao'); return !!e && !e.hidden && e.dataset.estado === 'aguardando' && e.textContent.includes('aguardando projeto'); }", timeout):
            return False, f'indicador colaborativo não explicou a cópia ausente: {convidado.locator("#status-colaboracao").evaluate("e => ({texto:e.textContent, title:e.title, estado:e.dataset.estado})")!r}'
        estado_convidado = convidado.evaluate("() => window.__artbookCollab.estado()")
        editaveis = convidado.locator('#paginas [data-campo][contenteditable="true"]').count()
        if estado_convidado.get('editavel') or editaveis:
            return False, (f'convidado sem cópia ficou editável: estado={estado_convidado!r}; '
                           f'contenteditables={editaveis}')
        if convidado.locator('[data-id="conteudo-offline"]').count():
            return False, 'o convidado viu conteúdo que não recebeu de nenhum peer'
        registrar_log('copia-local-ausente', 'aguardando-sem-peer', sala=criada['sala'],
                      estado_host=estado_host, estado_convidado=estado_convidado,
                      contenteditables=editaveis, erros=erros)
        return True, (f'host offline e novo perfil sem IndexedDB: convidado ficou somente leitura; '
                      f'editavel={estado_convidado.get("editavel")!r}; '
                      f'status={convidado.locator("#status").inner_text()!r}')
    finally:
        try:
            contexto_host.close()
        except Exception:
            pass
        contexto_convidado.close()


def caso_12_limite_participantes(browser, porta_serv: int, sig_url: str,
                                  timeout: float) -> tuple[bool, str]:
    """O 11º contexto é recusado pelo sinalizador e recebe aviso legível."""
    url_app = f'http://127.0.0.1:{porta_serv}/app.html'
    snapshot = json.dumps({
        'blocks': [{ 'id': 'limite-conteudo', 'tipo': 'paragrafo',
                     'dados': { 'texto': 'TESTE-LIMITE-DE-PARTICIPANTES' } }],
        'literal': False, 'nocite': False,
    })
    contextos = []
    paginas = []
    erros: list[str] = []
    try:
        for indice in range(11):
            contexto = browser.new_context()
            contexto.add_init_script(
                "localStorage.setItem('artbook-doc-v2', " + json.dumps(snapshot) + ");")
            pagina = contexto.new_page()
            pagina.on('pageerror', lambda erro, i=indice: erros.append(f'peer {i + 1}: {erro}'))
            contextos.append(contexto)
            paginas.append(pagina)

        host = paginas[0]
        host.goto(url_app, wait_until='domcontentloaded')
        host.wait_for_function('() => !!window.__artbookCollab', timeout=30000)
        criada = host.evaluate('url => window.__artbookCollab.criarSala(url)', sig_url)
        if not esperar_expr(host, '() => window.__artbookCollab.estado().editavel', timeout):
            return False, 'host não iniciou a sala colaborativa'

        for indice, pagina in enumerate(paginas[1:], start=2):
            pagina.goto(criada['link'], wait_until='domcontentloaded')
            pagina.wait_for_function('() => !!window.__artbookCollab', timeout=30000)
            if indice <= 10:
                if not esperar_expr(pagina, '() => window.__artbookCollab.estado().editavel', timeout):
                    diag = pagina.evaluate("() => ({estado: window.__artbookCollab.estado(), badge: document.querySelector('#status-colaboracao')?.textContent})")
                    registrar_log('limite-participantes', 'peer-aceito-nao-sincronizou', indice=indice,
                                  diagnostico=diag, erros=erros)
                    return False, f'participante {indice}/10 não entrou: {diag!r}'
                registrar_log('limite-participantes', 'peer-aceito', indice=indice,
                              pares=pagina.evaluate('() => window.__artbookCollab.estado().pares'))
            else:
                pred = "() => { const e = document.querySelector('#status-colaboracao'); return !!e && !e.hidden && e.dataset.estado === 'erro' && e.textContent.includes('limite 10'); }"
                if not esperar_expr(pagina, pred, min(timeout, 8)):
                    diag = pagina.evaluate("() => ({estado: window.__artbookCollab.estado(), badge: document.querySelector('#status-colaboracao')?.textContent, title: document.querySelector('#status-colaboracao')?.title})")
                    registrar_log('limite-participantes', '11o-sem-recusa-visivel', diagnostico=diag,
                                  erros=erros)
                    return False, f'11º participante não recebeu a recusa legível: {diag!r}'
                if pagina.evaluate('() => window.__artbookCollab.estado().editavel'):
                    return False, '11º participante foi liberado para edição'
                registrar_log('limite-participantes', '11o-recusado',
                              badge=pagina.locator('#status-colaboracao').inner_text(),
                              title=pagina.locator('#status-colaboracao').get_attribute('title'))
        return True, '10 contextos entraram; o 11º ficou somente leitura e viu o limite explícito.'
    except Exception as erro:
        registrar_log('limite-participantes', 'falha', erro=str(erro), erros=erros,
                      paginas=[p.url for p in paginas])
        return False, f'{erro}; erros={erros!r}'
    finally:
        for contexto in contextos:
            contexto.close()


def caso_13_figuras_no_editor(browser, porta_serv: int, sig_url: str,
                              timeout: float) -> tuple[bool, str]:
    """Publica q40 pela UI do editor e confere renderização P2P nos dois peers."""
    import struct
    import zlib

    def bloco_png(tipo: bytes, dados: bytes) -> bytes:
        corpo = tipo + dados
        return struct.pack('>I', len(dados)) + corpo + struct.pack('>I', zlib.crc32(corpo) & 0xffffffff)

    largura, altura = 64, 48
    linha = b'\x00' + bytes((220, 30, 30)) * (largura // 2) + bytes((30, 60, 220)) * (largura // 2)
    png = (b'\x89PNG\r\n\x1a\n'
           + bloco_png(b'IHDR', struct.pack('>IIBBBBB', largura, altura, 8, 2, 0, 0, 0))
           + bloco_png(b'IDAT', zlib.compress(linha * altura))
           + bloco_png(b'IEND', b''))
    url_app = f'http://127.0.0.1:{porta_serv}/app.html'
    snapshot = json.dumps({
        'blocks': [{ 'id': 'conteudo-figura-p2p', 'tipo': 'paragrafo',
                     'dados': { 'texto': 'Teste de figura colaborativa.' } }],
        'literal': False, 'nocite': False,
    })
    contexto_a = browser.new_context()
    contexto_b = browser.new_context()
    a, b = contexto_a.new_page(), contexto_b.new_page()
    requisicoes: list[tuple[str, str]] = []
    erros: list[str] = []
    for lado, pagina in (('A', a), ('B', b)):
        pagina.on('request', lambda req: requisicoes.append((req.method, req.url)))
        pagina.on('pageerror', lambda erro, lado=lado: erros.append(f'{lado}: {erro}'))
        pagina.on('console', lambda msg, lado=lado: erros.append(f'{lado}: {msg.text}') if msg.type == 'error' else None)
    contexto_a.add_init_script(
        "localStorage.setItem('artbook-doc-v2', " + json.dumps(snapshot) + ");")
    try:
        a.goto(url_app, wait_until='domcontentloaded')
        a.wait_for_function('() => !!window.__artbookCollab', timeout=30000)
        sala = a.evaluate('url => window.__artbookCollab.criarSala(url)', sig_url)
        if not esperar_expr(a, '() => window.__artbookCollab.estado().editavel', timeout):
            return False, 'host não iniciou a sala para o teste de figura'
        b.goto(sala['link'], wait_until='domcontentloaded')
        b.wait_for_function('() => !!window.__artbookCollab', timeout=30000)
        for lado, pagina in (('A', a), ('B', b)):
            if not esperar_expr(pagina, '() => window.__artbookCollab.estado().editavel', timeout):
                return False, f'peer {lado} não sincronizou o documento'
            if not esperar_expr(pagina, '() => window.__artbookCollab.estado().paresFiguras > 0', timeout):
                return False, f'peer {lado} não abriu canal P2P de figuras'

        a.locator('#abrir-menu-colaboracao').click()
        botao = a.locator('#adicionar-figura-colaborativa')
        if botao.is_hidden() or botao.is_disabled():
            return False, 'ação Compartilhar figura não ficou disponível no editor colaborativo'
        a.keyboard.press('Escape')
        a.locator('#arquivo-figura-colaborativa').set_input_files({
            'name': 'teste-local.png', 'mimeType': 'image/png', 'buffer': png,
        })
        seletor = '#paginas .figura img'
        if not esperar_expr(a, f"() => {{ const i=document.querySelector('{seletor}'); return !!i && i.complete && i.naturalWidth > 0; }}", min(timeout, 15)):
            diag = a.evaluate("() => ({status: document.querySelector('#status')?.title, blocks: [...document.querySelectorAll('#lista-blocos li')].map(e=>e.innerText), errors: window.artbookDiagnosticos?.listar?.().slice(-8)})")
            registrar_log('figuras-editor', 'falha-render-host', diagnostico=diag, erros=erros)
            return False, f'figura q40 não renderizou no host: {diag!r}'
        if not esperar_expr(b, f"() => {{ const i=document.querySelector('{seletor}'); return !!i && i.complete && i.naturalWidth > 0; }}", min(timeout, 15)):
            diag = b.evaluate("() => ({status: document.querySelector('#status')?.title, badge: document.querySelector('#status-colaboracao')?.title, blocks: [...document.querySelectorAll('#lista-blocos li')].map(e=>e.innerText), state: window.__artbookCollab.estado(), errors: window.artbookDiagnosticos?.listar?.().slice(-8)})")
            registrar_log('figuras-editor', 'falha-render-peer', diagnostico=diag, erros=erros)
            return False, f'figura P2P não renderizou no peer: {diag!r}'

        for lado, pagina in (('A', a), ('B', b)):
            resultado = pagina.evaluate("""() => {
              const img = document.querySelector('#paginas .figura img');
              return { src: img?.src, largura: img?.naturalWidth, estado: window.__artbookCollab.estado() };
            }""")
            if not resultado['src'].startswith('blob:') or resultado['largura'] < 1 or len(resultado['estado']['hashesFiguras']) != 1:
                return False, f'peer {lado} não desenhou de URL Blob local: {resultado!r}'

        # A recarga prova a parte durável da integração: a referência no Y.Doc
        # e os bytes no IndexedDB devem reconstruir a prévia local sem o host.
        b.reload(wait_until='domcontentloaded')
        b.wait_for_function('() => !!window.__artbookCollab', timeout=30000)
        if not esperar_expr(b, '() => window.__artbookCollab.estado().editavel', timeout):
            return False, 'peer não reabriu a sala a partir do convite após recarregar'
        if not esperar_expr(b, f"() => {{ const i=document.querySelector('{seletor}'); return !!i && i.complete && i.naturalWidth > 0 && i.src.startsWith('blob:'); }}", min(timeout, 15)):
            diag = b.evaluate("() => ({status: document.querySelector('#status')?.title, state: window.__artbookCollab.estado(), errors: window.artbookDiagnosticos?.listar?.().slice(-8)})")
            registrar_log('figuras-editor', 'falha-recarga-peer', diagnostico=diag, erros=erros)
            return False, f'figura não reabriu de cópias locais após recarga: {diag!r}'
        proibidas = [(metodo, url) for metodo, url in requisicoes if '/api/imagens' in url and metodo in ('POST', 'PUT')]
        if proibidas:
            return False, f'a UI colaborativa enviou bytes ao servidor: {proibidas!r}'
        registrar_log('figuras-editor', 'passou', sala=sala['sala'], hashes=a.evaluate('() => window.__artbookCollab.estado().hashesFiguras'),
                      requisicoesImagem=proibidas, erros=erros)
        return True, 'q40 saiu pela UI, o Y.Doc guardou a referência e os dois editores renderizaram suas cópias Blob locais sem upload HTTP.'
    except Exception as erro:
        registrar_log('figuras-editor', 'falha', erro=str(erro), erros=erros,
                      requisicoes=requisicoes[-30:])
        return False, f'{erro}; erros={erros!r}'
    finally:
        contexto_a.close()
        contexto_b.close()


def caso_11_migracao_indexeddb_v1(browser, porta_serv: int,
                                 sig_url: str) -> tuple[bool, str]:
    """Uma cópia persistida v1 é migrada antes de entrar na sala v2."""
    context = browser.new_context()
    page = context.new_page()
    erros: list[str] = []
    page.on('pageerror', lambda erro: erros.append(str(erro)))
    try:
        page.goto(f'http://127.0.0.1:{porta_serv}/app.html', wait_until='domcontentloaded')
        page.wait_for_function("() => !!window.__artbookCollab", timeout=30000)
        resultado = page.evaluate("""async ({ url }) => {
          const { Y, IndexeddbPersistence } = await import('/cola/cola.mjs');
          const { entrarNaSala, nomeDoBanco } = await import('/src/cola/sala.js');
          const projetoId = 'migracao-v1-' + crypto.randomUUID();
          const sala = 'sala-' + crypto.randomUUID().replaceAll('-', '');
          const antigo = new Y.Doc();
          const meta = antigo.getMap('meta');
          meta.set('projetoId', projetoId);
          meta.set('versaoFormato', 1);
          meta.set('versaoYjs', '13.6.33');
          const blocos = antigo.getMap('blocos');
          for (const [id, texto] of [['p2', 'segundo'], ['p1', 'primeiro']]) {
            const dados = new Y.Map();
            const campo = new Y.Text();
            campo.insert(0, texto);
            dados.set('texto', campo);
            blocos.set(id, new Y.Map([
              ['id', id], ['tipo', 'paragrafo'], ['dados', dados],
            ]));
          }
          antigo.getArray('ordem').insert(0, ['p2', 'p1', 'p2']);
          const bancoAntigo = new IndexeddbPersistence(nomeDoBanco(projetoId), antigo);
          await bancoAntigo.whenSynced;
          await bancoAntigo.destroy();

          const sessao = await entrarNaSala({
            projetoId, sala, urlSinalizacao: url, usarIndexeddb: true,
          });
          const versaoAposMigrar = sessao.doc.getMap('meta').get('versaoFormato');
          const ordemAposMigrar = (await import('/src/cola/doc.js')).idsNaOrdem(sessao.doc);
          const textoAposMigrar = (await import('/src/cola/doc.js')).lerBlocks(sessao.doc)
            .map(bloco => bloco.dados.texto);
          const topico = sessao.topico;
          const compatibilidade = sessao.compatibilidade();
          await sessao.sair();

          const recarregada = await entrarNaSala({
            projetoId, sala, urlSinalizacao: url, usarIndexeddb: true,
          });
          const segundaLeitura = {
            versao: recarregada.doc.getMap('meta').get('versaoFormato'),
            marcador: recarregada.doc.getMap('meta').get('migradoDeFormato'),
            ordem: (await import('/src/cola/doc.js')).idsNaOrdem(recarregada.doc),
            topico: recarregada.topico,
          };
          await recarregada.sair();
          return {
            projetoId, sala, versaoAposMigrar, ordemAposMigrar,
            textoAposMigrar, topico, compatibilidade, segundaLeitura,
          };
        }""", { 'url': sig_url })
        esperado = {
            'versaoAposMigrar': 4,
            'ordemAposMigrar': ['p2', 'p1'],
            'textoAposMigrar': ['segundo', 'primeiro'],
        }
        for chave, valor in esperado.items():
            if resultado.get(chave) != valor:
                registrar_log('migracao-v1-v2', 'falha', chave=chave,
                              esperado=valor, resultado=resultado, erros=erros)
                return False, f'{chave} divergiu: esperado={valor!r}; resultado={resultado!r}; erros={erros!r}'
        segunda = resultado['segundaLeitura']
        if (not resultado['compatibilidade'].get('ok') or segunda.get('versao') != 4
                or segunda.get('marcador') != 1 or segunda.get('ordem') != ['p2', 'p1']
                or not resultado['topico'].startswith('artbook-formato-4:')
                or segunda.get('topico') != resultado['topico']):
            registrar_log('migracao-v1-v2', 'falha-reabertura', resultado=resultado, erros=erros)
            return False, f'migração/reabertura incompatível: {resultado!r}; erros={erros!r}'
        registrar_log('migracao-v1-v2', 'sucesso', resultado=resultado, erros=erros)
        return True, (f'IndexedDB v1 migrado e reaberto em formato 4; ordem={segunda["ordem"]!r}; '
                      f'tópico de rede isolado={resultado["topico"]!r}')
    finally:
        context.close()


def caso_9_editor_real(browser, porta_serv: int, sig_url: str, timeout: float,
                       stress_edicoes: int = 0, svelte: bool = False) -> tuple[bool, str]:
    """Caso 9: edição simultânea pelo contenteditable real da aplicação."""
    registrar_log('editor-real', 'inicio', stress_edicoes=stress_edicoes, sinalizador=sig_url)
    contexto_a = browser.new_context()
    contexto_b = browser.new_context()
    pagina_a = contexto_a.new_page()
    pagina_b = contexto_b.new_page()
    mutacoes_api: list[str] = []
    erros_browser: list[str] = []
    for lado, page in (('A', pagina_a), ('B', pagina_b)):
        page.on('pageerror', lambda erro, lado=lado: (
            erros_browser.append(f'pageerror: {erro}'),
            registrar_log('editor-real', 'pageerror', lado=lado, erro=str(erro)),
        ))
        page.on('console', lambda msg, lado=lado: (
            erros_browser.append(f'console: {msg.text}'),
            registrar_log('editor-real', 'console_error', lado=lado, mensagem=msg.text),
        ) if msg.type == 'error' else None)
        page.on('requestfailed', lambda req, lado=lado: (
            erros_browser.append(f'requestfailed: {req.url}'),
            registrar_log('editor-real', 'request_failed', lado=lado, url=req.url, erro=req.failure),
        ))
    pagina_a.on('request', lambda req: mutacoes_api.append(req.method)
                if '/api/projetos' in req.url and req.method in ('POST', 'PUT', 'PATCH', 'DELETE') else None)
    pagina_b.on('request', lambda req: mutacoes_api.append(req.method)
                if '/api/projetos' in req.url and req.method in ('POST', 'PUT', 'PATCH', 'DELETE') else None)
    url_app = f'http://127.0.0.1:{porta_serv}/app.html'
    bloco = [
        { 'id': 'paragrafo-colaborativo', 'tipo': 'paragrafo',
          'dados': { 'texto': 'Texto inicial' } },
        { 'id': 'codigo-colaborativo', 'tipo': 'codigo',
          'dados': { 'linguagem': 'julia', 'titulo': '', 'credito': '', 'quebra': 'sim',
                     'codigo': 'println("código inicial")' } },
        { 'id': 'paragrafo-fatiado', 'tipo': 'paragrafo',
          'dados': { 'texto': 'palavra ' * 2400 } },
    ]
    snapshot_obsoleto = json.dumps({
        'blocks': [{ 'id': 'copia-local-antiga', 'tipo': 'paragrafo',
                     'dados': { 'texto': 'Este texto antigo não pode vencer' } }],
        'literal': False, 'nocite': False,
    })
    snapshot_local = json.dumps({ 'blocks': bloco, 'literal': False, 'nocite': False,
                                  'estilo': { 'id': 'tg-ita', 'versao': 1 } })
    contexto_a.add_init_script(
        "localStorage.setItem('artbook-doc-v2', " + json.dumps(snapshot_local) + ");")
    contexto_b.add_init_script(
        "if (!sessionStorage.getItem('collab-seed-done')) {"
        + "localStorage.setItem('artbook-doc-v2', " + json.dumps(snapshot_obsoleto) + ");"
        + "sessionStorage.setItem('collab-seed-done', '1'); }")
    try:
        pagina_a.goto(url_app, wait_until='domcontentloaded')
        try:
            pagina_a.wait_for_function("() => !!window.__artbookCollab", timeout=30000)
        except Exception:
            status = pagina_a.locator("#status").text_content(timeout=1000) if pagina_a.locator("#status").count() else None
            return False, f'app host não iniciou: {erros_browser[-8:]!r}; status={status!r}'
        if svelte:
            pagina_a.wait_for_selector('.editor-original-svelte', timeout=10000)
        pagina_a.on('dialog', lambda dialog: dialog.accept(sig_url)
                    if dialog.type == 'prompt' else dialog.accept())
        pagina_a.evaluate("() => document.fonts.ready")
        pagina_a.wait_for_selector('[data-id="paragrafo-colaborativo"][data-campo="texto"]', timeout=30000)
        pagina_a.wait_for_selector('[data-id="codigo-colaborativo"][data-campo="codigo"]', timeout=30000)
        pred = "() => window.__artbookCollab.estado().editavel === true"
        pagina_a.locator('#abrir-menu-colaboracao').click()
        pagina_a.locator('#colaborar').click()
        if not esperar_expr(pagina_a, pred, timeout):
            return False, f'host não entrou na sala pelo menu: {pagina_a.locator("#status-colaboracao").text_content()!r}'
        link = pagina_a.url
        if 'cola=' not in link or 'sinalizacao=' not in link:
            return False, f'criar sala não publicou o convite na URL do host: {link!r}'
        pagina_b.goto(link, wait_until='domcontentloaded')
        try:
            pagina_b.wait_for_function("() => !!window.__artbookCollab", timeout=30000)
        except Exception:
            status = pagina_b.locator("#status").text_content(timeout=1000) if pagina_b.locator("#status").count() else None
            return False, f'app convidado não iniciou: {erros_browser[-8:]!r}; status={status!r}'
        pagina_b.evaluate("() => document.fonts.ready")

        if not esperar_expr(pagina_a, pred, timeout):
            api = pagina_a.evaluate("() => ({ tipo: typeof window.__artbookCollab, chaves: Object.keys(window.__artbookCollab || {}), estadoTipo: typeof window.__artbookCollab?.estado, status: document.querySelector('#status')?.title, banner: document.querySelector('#erro-modulo')?.innerText })")
            return False, f'host não ficou editável; api={api!r}; erros={erros_browser[-8:]!r}'
        if not esperar_expr(pagina_b, pred, timeout):
            return False, f'convidado não recebeu o documento; estado={pagina_b.evaluate("() => window.__artbookCollab.estado()")!r}'
        if not esperar_expr(pagina_b, "() => document.documentElement.dataset.perfilDocumento === 'tg-ita'", timeout):
            return False, f'perfil TG ITA não chegou ao convidado: {pagina_b.evaluate("() => ({perfil: document.documentElement.dataset.perfilDocumento, seletor: document.querySelector(\'#estilo-documento\')?.value})")!r}'
        indicador = pagina_a.locator('#status-colaboracao')
        expr_status = "() => { const e = document.querySelector('#status-colaboracao'); return !!e && !e.hidden && e.dataset.estado === 'pronto' && e.textContent.includes('cópia local pronta'); }"
        if not esperar_expr(pagina_a, expr_status, timeout):
            return False, f'indicador colaborativo do host não mostrou pares e cópia local: {pagina_a.evaluate("() => ({texto: document.querySelector(\'#status-colaboracao\')?.textContent, title: document.querySelector(\'#status-colaboracao\')?.title, estado: document.querySelector(\'#status-colaboracao\')?.dataset.estado})")!r}'
        if not esperar_expr(pagina_b, expr_status, timeout):
            return False, f'indicador colaborativo do convidado não mostrou pares e cópia local: {pagina_b.evaluate("() => ({texto: document.querySelector(\'#status-colaboracao\')?.textContent, title: document.querySelector(\'#status-colaboracao\')?.title, estado: document.querySelector(\'#status-colaboracao\')?.dataset.estado})")!r}'
        status_a = indicador.evaluate("el => ({texto: el.textContent, title: el.title, estado: el.dataset.estado})")
        status_b = pagina_b.locator('#status-colaboracao').evaluate("el => ({texto: el.textContent, title: el.title, estado: el.dataset.estado})")
        for lado, resumo in (('A', status_a), ('B', status_b)):
            if resumo['estado'] != 'pronto' or '1 par' not in resumo['texto'] or 'cópia local pronta' not in resumo['texto']:
                return False, f'indicador {lado} incompleto: {resumo!r}'

        # O host usa o mesmo convite que compartilhou: hard refresh deve
        # reabrir esta sala automaticamente, sem criar outra pelo botão.
        pagina_a.reload(wait_until='domcontentloaded')
        try:
            pagina_a.wait_for_function("() => !!window.__artbookCollab", timeout=30000)
        except Exception:
            return False, f'host não reiniciou após hard refresh: {erros_browser[-8:]!r}'
        if not esperar_expr(pagina_a, pred, timeout):
            return False, f'host não retomou a sala pelo convite após hard refresh: {pagina_a.locator("#status-colaboracao").get_attribute("title")!r}'
        if not esperar_expr(pagina_a, expr_status, timeout):
            return False, f'host não retomou o status pronto após hard refresh: {pagina_a.locator("#status-colaboracao").get_attribute("title")!r}'
        seletor = '[data-id="paragrafo-colaborativo"][data-campo="texto"][contenteditable="true"]'
        if pagina_a.locator(seletor).inner_text().replace('\u200b', '') != 'Texto inicial' or pagina_b.locator(seletor).inner_text().replace('\u200b', '') != 'Texto inicial':
            texto_a = pagina_a.locator(seletor).inner_text().replace('\u200b', '')
            texto_b = pagina_b.locator(seletor).inner_text().replace('\u200b', '')
            return False, f'os dois editores não começaram com o mesmo parágrafo: A={texto_a!r}, B={texto_b!r}, estado A={pagina_a.evaluate("() => window.__artbookCollab.estado()")!r}, B={pagina_b.evaluate("() => window.__artbookCollab.estado()")!r}'
        if pagina_b.locator('[data-id="copia-local-antiga"]').count() != 0:
            return False, 'o snapshot local antigo do convidado sobreviveu à hidratação compartilhada'
        if pagina_a.evaluate("() => window.__artbookCollab.estado().atualizacoesTexto") != 0 or pagina_b.evaluate("() => window.__artbookCollab.estado().atualizacoesTexto") != 0:
            return False, 'a conversão/hidratação inicial gerou delta espúrio no Y.Text'

        # Awareness transmite a posição do cursor e a seleção visual com
        # identidade e cor estáveis para o outro editor.
        pagina_a.locator(seletor).evaluate("""el => {
            el.focus();
            const texto = el.firstChild;
            const range = document.createRange();
            range.setStart(texto, 1); range.setEnd(texto, 5);
            const selecao = getSelection(); selecao.removeAllRanges(); selecao.addRange(range);
            document.dispatchEvent(new Event('selectionchange'));
        }""")
        if not esperar_expr(pagina_b, "() => document.querySelectorAll('.cola-cursor-remoto').length === 1", timeout):
            diagnostico_cursor = {
                'host': pagina_a.evaluate("() => ({active: document.activeElement?.outerHTML?.slice(0, 120), selection: getSelection()?.toString(), local: window.__artbookCollab.estado().diagnosticoSelecaoLocal, publicado: window.__artbookCollab.estado().diagnosticoCursorPublicacao, state: window.__artbookCollab.estado().awareness})"),
                'guest': pagina_b.evaluate("() => ({state: window.__artbookCollab.estado().awareness, overlay: document.querySelector('.cola-camada-cursores')?.innerHTML})"),
            }
            return False, f'cursor remoto não apareceu: {diagnostico_cursor!r}'
        cursor_remoto = pagina_b.locator('.cola-cursor-remoto').first
        identidade_cursor = cursor_remoto.evaluate("el => ({nome: el.textContent, cor: el.style.getPropertyValue('--cursor-cor')})")
        if not identidade_cursor['nome'].startswith('Editor ') or not identidade_cursor['cor'].startswith('hsl('):
            return False, f'cursor remoto sem nome/cor: {identidade_cursor!r}'
        if pagina_b.locator('.cola-selecao-remota').count() == 0:
            return False, 'a seleção remota não foi destacada'

        # O perfil é metadado do documento, tanto na entrada quanto quando
        # alguém o troca durante a sala.
        pagina_a.locator('#abrir-menu-documento').click()
        pagina_a.locator('#menu-documento [data-perfil="artbook"]').click()
        if not esperar_expr(pagina_b, "() => document.documentElement.dataset.perfilDocumento === 'artbook'", timeout):
            return False, 'a troca de perfil durante a colaboração não chegou ao convidado'
        pagina_a.locator('#abrir-menu-documento').click()
        pagina_a.locator('#menu-documento [data-perfil="tg-ita"]').click()
        if not esperar_expr(pagina_b, "() => document.documentElement.dataset.perfilDocumento === 'tg-ita'", timeout):
            return False, 'a troca de volta para TG ITA não chegou ao convidado'

        # O campo de código usa Y.Text e o binder envia suas edições em tempo
        # real, assim como já fazia para texto de parágrafo.
        codigo = '[data-id="codigo-colaborativo"][data-campo="codigo"][contenteditable="true"]'
        updates_codigo_antes = pagina_b.evaluate("() => window.__artbookCollab.estado().atualizacoesTexto")
        pagina_b.locator(codigo).fill('println("alterado por B")')
        if not esperar_expr(pagina_a, "() => document.querySelector('[data-id=\"codigo-colaborativo\"][data-campo=\"codigo\"]')?.textContent.includes('alterado por B')", timeout):
            return False, f'edição do código não chegou ao host: {pagina_a.locator(codigo).inner_text()!r}'
        updates_codigo_depois = pagina_b.evaluate("() => window.__artbookCollab.estado().atualizacoesTexto")
        if updates_codigo_depois <= updates_codigo_antes:
            return False, 'o editor não enviou a edição do código para Y.Text'

        # Cada usuário insere no fim pelo contenteditable. As chamadas ficam
        # próximas para exercitar operações concorrentes de Y.Text.
        pagina_a.locator(seletor).evaluate("el => el.focus()")
        pagina_a.locator(seletor).press('End')
        pagina_b.locator(seletor).evaluate("el => el.focus()")
        pagina_b.locator(seletor).press('End')
        pagina_a.evaluate("() => setTimeout(() => document.execCommand('insertText', false, ' — Ana'), 100)")
        pagina_b.evaluate("() => setTimeout(() => document.execCommand('insertText', false, ' — Beto'), 100)")

        esperado_a = "() => document.querySelector('[data-id=\"paragrafo-colaborativo\"][data-campo=\"texto\"]').textContent.includes('— Beto')"
        esperado_b = "() => document.querySelector('[data-id=\"paragrafo-colaborativo\"][data-campo=\"texto\"]').textContent.includes('— Ana')"
        if not esperar_expr(pagina_a, esperado_a, timeout) or not esperar_expr(pagina_b, esperado_b, timeout):
            return False, f'edições não convergiram: A={pagina_a.locator(seletor).inner_text()!r}, B={pagina_b.locator(seletor).inner_text()!r}'
        texto_a = pagina_a.locator(seletor).inner_text().replace('\u200b', '').replace('\xa0', ' ')
        texto_b = pagina_b.locator(seletor).inner_text().replace('\u200b', '').replace('\xa0', ' ')
        if texto_a != texto_b or texto_a.count('Ana') != 1 or texto_a.count('Beto') != 1:
            for lado, pagina in [('A',pagina_a),('B',pagina_b)]:
                registrar_log('editor-real','divergencia-concorrente',lado=lado, estado=pagina.evaluate("() => ({local:window.__artbookCollab.textoLocal('paragrafo-colaborativo'),compartilhado:window.__artbookCollab.textoCompartilhado('paragrafo-colaborativo'),html:document.querySelector('[data-id=\"paragrafo-colaborativo\"][data-campo=\"texto\"]').innerHTML,diagnosticos:window.artbookDiagnosticos?.listar().slice(-15)})"))
            return False, f'divergência ou eco no editor real: A={texto_a!r}, B={texto_b!r}'
        if not pagina_a.evaluate("() => window.__artbookCollab.estado().atualizacoesTexto > 0"):
            return False, 'o editor não enviou deltas locais para Y.Text'

        # O caret de B fica no meio do campo enquanto A faz uma edição remota.
        # Mede a posição em caracteres antes/depois da repaginação remota.
        posicao_antes = pagina_b.locator(seletor).evaluate("""el => {
            el.focus(); const n = el.firstChild; const r = document.createRange();
            r.setStart(n, Math.min(3, n.length)); r.collapse(true);
            const s = getSelection(); s.removeAllRanges(); s.addRange(r);
            return { ativo: document.activeElement === el, offset: s.anchorOffset };
        }""")
        pagina_a.locator(seletor).evaluate("""el => {
            el.focus(); const r = document.createRange(); r.selectNodeContents(el); r.collapse(false);
            const s = getSelection(); s.removeAllRanges(); s.addRange(r);
            document.execCommand('insertText', false, ' — ação 🙂');
        }""")
        if not esperar_expr(pagina_b, "() => document.querySelector('[data-id=\"paragrafo-colaborativo\"][data-campo=\"texto\"]').textContent.includes('ação 🙂')", timeout):
            return False, 'texto com acento/emoji não chegou ao outro editor'
        posicao_depois = pagina_b.locator(seletor).evaluate("""el => {
            const s = getSelection(); return {
                ativo: document.activeElement === el,
                offset: s.anchorNode?.parentElement?.closest('[data-campo=texto]') === el ? s.anchorOffset : -1,
                colapsado: s.isCollapsed,
            };
        }""")
        if not posicao_antes['ativo'] or not posicao_depois['ativo'] or not posicao_depois['colapsado'] or posicao_depois['offset'] != posicao_antes['offset']:
            return False, f'caret mudou no update remoto: antes={posicao_antes!r}, depois={posicao_depois!r}'

        # Também preserva uma seleção de intervalo já marcada pelo usuário.
        selecao_antes = pagina_b.locator(seletor).evaluate("""el => {
            el.focus(); const no = el.firstChild; const r = document.createRange();
            r.setStart(no, 0); r.setEnd(no, Math.min(5, no.length));
            const s = getSelection(); s.removeAllRanges(); s.addRange(r);
            return s.toString();
        }""")
        pagina_a.locator(seletor).evaluate("""el => {
            el.focus(); const r = document.createRange(); r.selectNodeContents(el); r.collapse(false);
            const s = getSelection(); s.removeAllRanges(); s.addRange(r);
            document.execCommand('insertText', false, ' [SELECAO-REMOTA]');
        }""")
        if not esperar_expr(pagina_b, "() => document.querySelector('[data-id=\"paragrafo-colaborativo\"][data-campo=\"texto\"]').textContent.includes('[SELECAO-REMOTA]')", timeout):
            return False, 'update remoto durante seleção não chegou ao outro editor'
        selecao_depois = pagina_b.locator(seletor).evaluate("""el => ({
            ativo: document.activeElement === el,
            texto: getSelection().toString(),
            colapsado: getSelection().isCollapsed,
        })""")
        if not selecao_depois['ativo'] or selecao_depois['colapsado'] or selecao_depois['texto'] != selecao_antes:
            return False, f'a seleção de intervalo não sobreviveu ao update: antes={selecao_antes!r}, depois={selecao_depois!r}'

        # Simula o ciclo de composição do navegador: B mantém uma composição
        # local; enquanto ela está aberta chega uma edição remota de A; ao
        # compositionend o redesenho deve conter as duas sem reordenar/perder.
        # Ultrapassa captureTimeout do Y.UndoManager para que esta ação seja um
        # passo de histórico próprio, como uma nova sessão de digitação.
        time.sleep(0.75)
        pagina_b.locator(seletor).evaluate("""el => {
            el.focus(); const r = document.createRange(); r.selectNodeContents(el); r.collapse(false);
            const s = getSelection(); s.removeAllRanges(); s.addRange(r);
            el.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true, data: '' }));
            document.execCommand('insertText', false, 'á');
        }""")
        contagem_b_antes_remoto = pagina_b.evaluate("() => window.__artbookCollab.estado().atualizacoesTexto")
        pagina_a.locator(seletor).evaluate("""el => {
            el.focus(); const r = document.createRange(); r.selectNodeContents(el); r.collapse(false);
            const s = getSelection(); s.removeAllRanges(); s.addRange(r);
            document.execCommand('insertText', false, ' [remoto]');
        }""")
        if not esperar_expr(pagina_b, "() => window.__artbookCollab.estado().pares > 0", timeout):
            return False, 'par WebRTC caiu antes da prova de composição'
        pagina_b.locator(seletor).evaluate("el => el.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, data: 'á' }))")
        if not esperar_expr(pagina_b, """() => {
            const t = document.querySelector('[data-id=\"paragrafo-colaborativo\"][data-campo=\"texto\"]').textContent;
            return t.includes('á') && t.includes('[remoto]');
        }""", timeout):
            return False, 'composição/acento ou update remoto foi perdido'
        contagem_b_apos_composicao = pagina_b.evaluate("() => window.__artbookCollab.estado().atualizacoesTexto")
        if contagem_b_apos_composicao <= contagem_b_antes_remoto:
            return False, 'a composição local não atualizou Y.Text'
        time.sleep(0.75)
        if pagina_b.evaluate("() => window.__artbookCollab.estado().atualizacoesTexto") != contagem_b_apos_composicao:
            return False, 'update recebido provocou eco/ciclo de update de volta para Y.Text'

        # Ctrl+Z de B desfaz sua composição local, sem apagar as inserções
        # remotas de A; Ctrl+Shift+Z a restaura, mantendo convergência.
        pagina_b.locator(seletor).press('Control+z')
        time.sleep(0.75)
        texto_apos_undo = pagina_b.locator(seletor).inner_text().replace('\u200b', '').replace('\xa0', ' ')
        if 'á' in texto_apos_undo:
            return False, f'Y.UndoManager não desfez a composição local de B: {texto_apos_undo!r}'
        if '[remoto]' not in texto_apos_undo or 'Ana' not in texto_apos_undo or 'ação' not in texto_apos_undo:
            return False, f'undo local apagou conteúdo remoto: {texto_apos_undo!r}'
        pagina_b.locator(seletor).press('Control+Shift+z')
        if not esperar_expr(pagina_a, "() => document.querySelector('[data-id=\"paragrafo-colaborativo\"][data-campo=\"texto\"]').textContent.includes('á')", timeout):
            return False, 'redo local não voltou a sincronizar a composição'

        time.sleep(1.5)
        if mutacoes_api:
            return False, f'autosalvamento de projeto executado durante colaboração: {mutacoes_api!r}'
        final_a = pagina_a.locator(seletor).inner_text().replace('\u200b', '').replace('\xa0', ' ')
        final_b = pagina_b.locator(seletor).inner_text().replace('\u200b', '').replace('\xa0', ' ')
        if final_a != final_b:
            return False, f'texto final divergente: A={final_a!r}, B={final_b!r}'

        # O segundo parágrafo é longo o bastante para virar várias fatias
        # visuais. Editar sua última fatia deve atualizar o mesmo Y.Text, sem
        # reconstruí-lo a partir de apenas uma página.
        fatiado = '[data-id="paragrafo-fatiado"][data-campo="texto"][contenteditable="true"]'
        if pagina_a.locator(fatiado).count() < 2 or pagina_b.locator(fatiado).count() < 2:
            return False, f'o parágrafo longo não foi fatiado: A={pagina_a.locator(fatiado).count()} fatia(s), B={pagina_b.locator(fatiado).count()} fatia(s)'
        identidade_texto_antes = pagina_a.evaluate("id => window.__artbookCollab.identidadeTexto(id)", 'paragrafo-fatiado')
        pagina_a.locator(fatiado).last.evaluate("""el => {
            el.focus(); const r = document.createRange(); r.selectNodeContents(el); r.collapse(false);
            const s = getSelection(); s.removeAllRanges(); s.addRange(r);
            document.execCommand('insertText', false, ' [FIM-DO-PARAGRAFO]');
        }""")
        fatias_pagina = "[data-id=\"paragrafo-fatiado\"][data-campo=\"texto\"]"
        if not esperar_expr(pagina_b, f"() => [...document.querySelectorAll('{fatias_pagina}')].some(el => el.textContent.includes('[FIM-DO-PARAGRAFO]'))", timeout):
            return False, 'edição da última fatia não chegou ao peer'
        texto_fatiado_a = ' '.join(pagina_a.locator(fatiado).all_text_contents()).replace('\u200b', '').replace('\xa0', ' ')
        texto_fatiado_b = ' '.join(pagina_b.locator(fatiado).all_text_contents()).replace('\u200b', '').replace('\xa0', ' ')
        if texto_fatiado_a.count('[FIM-DO-PARAGRAFO]') != 1 or texto_fatiado_b.count('[FIM-DO-PARAGRAFO]') != 1:
            return False, 'a repaginação duplicou ou perdeu a edição da última fatia'
        identidade_texto_depois = pagina_a.evaluate("id => window.__artbookCollab.identidadeTexto(id)", 'paragrafo-fatiado')
        if identidade_texto_depois != identidade_texto_antes:
            return False, f'a repaginação substituiu a instância Y.Text: antes={identidade_texto_antes}, depois={identidade_texto_depois}'
        hash_layout = """async () => {
            const paginas = [...document.querySelectorAll('#paginas .papel')].map(p =>
                (p.querySelector('.mancha')?.innerText || '').replace(/\\u200b/g, '').replace(/\\u00a0/g, ' '));
            const bytes = new TextEncoder().encode(JSON.stringify(paginas));
            const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
            return {
                paginas: paginas.length,
                caracteresPorPagina: paginas.map(texto => texto.length),
                hash: [...digest].map(x => x.toString(16).padStart(2, '0')).join(''),
            };
        }"""
        layout_a = pagina_a.evaluate(hash_layout)
        layout_b = pagina_b.evaluate(hash_layout)
        if layout_a != layout_b:
            return False, f'paginação divergiu: A={layout_a!r}, B={layout_b!r}'

        edicoes_stress = 0
        latencias_stress: list[float] = []
        log_stress: list[dict] = []
        metricas_memoria = None
        if stress_edicoes > 0:
            metricas_antes = pagina_a.evaluate('() => window.__artbookCollab.metricas()')
            for indice in range(stress_edicoes):
                marcador = f'[STRESS-{indice}]'
                origem, destino = ((pagina_a, pagina_b) if indice % 2 == 0
                                   else (pagina_b, pagina_a))
                ops_destino_antes = destino.evaluate("() => window.__artbookCollab.estado().atualizacoesTexto")
                inicio = time.perf_counter()
                try:
                    origem.locator(seletor).last.evaluate("""(el, marcador) => {
                        el.focus(); const r = document.createRange(); r.selectNodeContents(el); r.collapse(false);
                        const s = getSelection(); s.removeAllRanges(); s.addRange(r);
                        document.execCommand('insertText', false, ' ' + marcador);
                    }""", marcador)
                except Exception as erro:
                    return False, f'erro aplicando {marcador}: {erro}; log={log_stress[-10:]!r}'

                pred_stress = f"() => [...document.querySelectorAll('[data-id=\"paragrafo-colaborativo\"][data-campo=\"texto\"]')].some(el => el.textContent.includes('{marcador}'))"
                if not esperar_expr(destino, pred_stress, min(8.0, timeout)):
                    origem_diag = origem.evaluate("id => ({ estado: window.__artbookCollab.estado(), y: window.__artbookCollab.textoCompartilhado(id), local: window.__artbookCollab.textoLocal(id) })", 'paragrafo-colaborativo')
                    destino_diag = destino.evaluate("id => ({ estado: window.__artbookCollab.estado(), y: window.__artbookCollab.textoCompartilhado(id), local: window.__artbookCollab.textoLocal(id) })", 'paragrafo-colaborativo')
                    return False, f'{marcador} não chegou ao peer; origem={origem_diag!r}; destino={destino_diag!r}; log={log_stress[-10:]!r}'

                latencia_ms = (time.perf_counter() - inicio) * 1000
                latencias_stress.append(latencia_ms)
                origem_diag = origem.evaluate("id => ({ estado: window.__artbookCollab.estado(), y: window.__artbookCollab.textoCompartilhado(id), local: window.__artbookCollab.textoLocal(id) })", 'paragrafo-colaborativo')
                destino_diag = destino.evaluate("id => ({ estado: window.__artbookCollab.estado(), y: window.__artbookCollab.textoCompartilhado(id), local: window.__artbookCollab.textoLocal(id) })", 'paragrafo-colaborativo')
                # A paginação remove o espaço inicial da fatia que começa no
                # alto da página. Ao remontar a sequência visual, recoloque
                # um separador entre fatias; comparar textContent cru marcava
                # falsos erros como "palavra[STRESS-164]" na borda da página.
                dom_origem = ' '.join(origem.locator(seletor).all_text_contents()).replace('\u200b', '').replace('\xa0', ' ')
                dom_destino = ' '.join(destino.locator(seletor).all_text_contents()).replace('\u200b', '').replace('\xa0', ' ')
                evento = { 'n': indice, 'origem': origem_diag['estado']['sala'],
                           'latencia_ms': round(latencia_ms, 1),
                           'ops_destino': destino_diag['estado']['atualizacoesTexto'] }
                log_stress.append(evento)
                registrar_log(
                    'editor-stress', 'edicao', **evento,
                    y_chars=len(destino_diag['y']),
                    y_sha256=hashlib.sha256(destino_diag['y'].encode()).hexdigest()[:16],
                    ytext_local_igual=destino_diag['y'] == destino_diag['local'],
                    dom_chars=len(dom_destino),
                    dom_sha256=hashlib.sha256(dom_destino.encode()).hexdigest()[:16],
                )
                for lado, diag, dom in (('origem', origem_diag, dom_origem), ('peer', destino_diag, dom_destino)):
                    if diag['y'] != diag['local'] or diag['y'] != dom:
                        registrar_log('editor-stress', 'divergencia', n=indice, lado=lado,
                                      marcador=marcador, y=diag['y'][-240:],
                                      local=diag['local'][-240:], dom=dom[-240:], estado=diag['estado'])
                        return False, f'divergência de texto no {lado} após {marcador}; evento={evento!r}; diag={diag!r}; dom={dom!r}; log={log_stress[-10:]!r}'
                    if diag['y'].count(marcador) != 1:
                        registrar_log('editor-stress', 'marcador_perdido_duplicado', n=indice,
                                      lado=lado, marcador=marcador,
                                      ocorrencias=diag['y'].count(marcador),
                                      y=diag['y'][-240:], estado=diag['estado'])
                        return False, f'{marcador} perdido/duplicado no Y.Text do {lado}; evento={evento!r}; diag={diag!r}; log={log_stress[-10:]!r}'
                if destino_diag['estado']['atualizacoesTexto'] != ops_destino_antes:
                    registrar_log('editor-stress', 'eco', n=indice, antes=ops_destino_antes,
                                  depois=destino_diag['estado']['atualizacoesTexto'], estado=destino_diag['estado'])
                    return False, f'eco local no peer após {marcador}; antes={ops_destino_antes}; depois={destino_diag["estado"]["atualizacoesTexto"]}; log={log_stress[-10:]!r}'
                edicoes_stress += 1

            texto_stress_a = origem_diag['y'] if origem is pagina_a else destino_diag['y']
            texto_stress_b = destino_diag['y'] if destino is pagina_b else origem_diag['y']
            posicoes = [texto_stress_a.find(f'[STRESS-{i}]') for i in range(edicoes_stress)]
            if any(pos < 0 for pos in posicoes) or posicoes != sorted(posicoes):
                return False, f'ordem/perda nos marcadores após stress: posições={posicoes!r}; log={log_stress[-10:]!r}'
            # A repaginação local tem debounce; espere a condição observável
            # (hash igual) em vez de impor um tempo fixo de descanso.
            deadline_layout = time.monotonic() + min(6.0, timeout)
            hash_stress_a = hash_stress_b = None
            while time.monotonic() < deadline_layout:
                hash_stress_a = pagina_a.evaluate(hash_layout)
                hash_stress_b = pagina_b.evaluate(hash_layout)
                if hash_stress_a == hash_stress_b:
                    break
                time.sleep(0.05)
            if hash_stress_a != hash_stress_b:
                return False, f'layout divergente após {edicoes_stress} edições: A={hash_stress_a!r}, B={hash_stress_b!r}; log={log_stress[-10:]!r}'
            layout_a = hash_stress_a
            ordenadas = sorted(latencias_stress)
            p50 = ordenadas[len(ordenadas) // 2]
            p95 = ordenadas[min(len(ordenadas) - 1, int(len(ordenadas) * 0.95))]
            metricas_depois = pagina_a.evaluate('() => window.__artbookCollab.metricas()')
            metricas_memoria = {
                'antes': metricas_antes,
                'depois': metricas_depois,
                'delta': {
                    chave: metricas_depois[chave] - metricas_antes[chave]
                    for chave in ('bytesUpdateYjs', 'bytesStateVector', 'structs', 'bytesIndexedDBUpdates', 'registrosIndexedDB')
                    if metricas_antes[chave] is not None and metricas_depois[chave] is not None
                },
                'deltaHeapJS': metricas_depois['heapJS'] - metricas_antes['heapJS']
                    if metricas_antes['heapJS'] is not None and metricas_depois['heapJS'] is not None else None,
            }
            registrar_log('editor-memoria', 'resultado', edicoes=edicoes_stress, **metricas_memoria)
            log_resumo = (f'{edicoes_stress} edições instrumentadas, latência P50={p50:.1f}ms/P95={p95:.1f}ms; '
                          f"Y.Doc +{metricas_memoria['delta'].get('bytesUpdateYjs', 0)} B, "
                          f"IndexedDB +{metricas_memoria['delta'].get('bytesIndexedDBUpdates', 0)} B")
        else:
            log_resumo = 'stress instrumentado não solicitado'

        # Conflito raro de composição sobre seleção: o IME substitui "xy"
        # enquanto o peer insere "R" no meio da seleção. Use um parágrafo curto
        # próprio: o texto de stress pode estar dividido em várias fatias e um
        # seletor pelo id passa a resolver vários contenteditables.
        indice_ime = pagina_a.evaluate("() => window.__artbookCollab.ordemLocal().length")
        id_ime = pagina_a.evaluate("indice => window.__artbookCollab.inserirBloco('paragrafo', indice)", indice_ime)
        if not id_ime:
            registrar_log('editor-real', 'falha-preparacao-ime', motivo='não foi possível inserir parágrafo isolado', indice=indice_ime)
            return False, 'não foi possível inserir parágrafo isolado para o conflito IME/seleção'
        seletor_ime = f'[data-id="{id_ime}"][data-campo="texto"][contenteditable="true"]'
        if not esperar_expr(pagina_a, f"() => document.querySelectorAll('{seletor_ime}').length === 1", 5):
            registrar_log('editor-real', 'falha-preparacao-ime', motivo='parágrafo isolado ausente no host', id=id_ime)
            return False, f'parágrafo isolado {id_ime} não apareceu no host'
        if not esperar_expr(pagina_b, f"() => document.querySelectorAll('{seletor_ime}').length === 1", 5):
            registrar_log('editor-real', 'falha-preparacao-ime', motivo='parágrafo isolado ausente no peer', id=id_ime)
            return False, f'parágrafo isolado {id_ime} não apareceu no peer'
        pagina_a.locator(seletor_ime).fill('xy')
        if not esperar_expr(pagina_a, f"() => window.__artbookCollab.textoCompartilhado('{id_ime}') === 'xy'", 5):
            registrar_log('editor-real', 'falha-preparacao-ime', id=id_ime,
                          estado=pagina_a.evaluate("id => ({ texto: window.__artbookCollab.textoCompartilhado(id), local: window.__artbookCollab.textoLocal(id) })", id_ime))
            return False, 'não conseguiu preparar o texto xy para o conflito IME/seleção'
        if not esperar_expr(pagina_b, f"() => window.__artbookCollab.textoCompartilhado('{id_ime}') === 'xy'", 5):
            return False, 'peer não convergiu para xy antes do conflito IME/seleção'
        pagina_b.locator(seletor_ime).evaluate("el => { el.focus(); const r=document.createRange(); r.selectNodeContents(el); const s=getSelection(); s.removeAllRanges(); s.addRange(r); el.dispatchEvent(new CompositionEvent('compositionstart',{bubbles:true,data:''})); }")
        pagina_a.locator(seletor_ime).evaluate("el => { const n=el.firstChild; const r=document.createRange(); r.setStart(n,1); r.collapse(true); const s=getSelection(); s.removeAllRanges(); s.addRange(r); document.execCommand('insertText',false,'R'); }")
        if not esperar_expr(pagina_b, f"() => window.__artbookCollab.textoCompartilhado('{id_ime}') === 'xRy'", 5):
            return False, 'a edição remota não chegou dentro da seleção durante a composição simulada'
        pagina_b.locator(seletor_ime).evaluate("el => { el.textContent='á'; el.dispatchEvent(new InputEvent('input',{bubbles:true,inputType:'insertCompositionText',data:'á',isComposing:true})); el.dispatchEvent(new CompositionEvent('compositionend',{bubbles:true,data:'á'})); }")
        resultado_ime = f"id => ({{ y: window.__artbookCollab.textoCompartilhado(id), local: window.__artbookCollab.textoLocal(id) }})"
        if not esperar_expr(pagina_a, f"() => window.__artbookCollab.textoCompartilhado('{id_ime}') === 'á'", 5):
            registrar_log('editor-real', 'falha-conflito-ime-selecao', resultado=pagina_b.evaluate(resultado_ime, id_ime))
            return False, f'composição não substituiu a seleção e a edição remota: {pagina_b.evaluate(resultado_ime, id_ime)!r}'
        if pagina_a.evaluate("id => window.__artbookCollab.textoCompartilhado(id)", id_ime) != 'á':
            return False, 'peer A não convergiu após o conflito IME/seleção'
        if not esperar_expr(pagina_a, f"() => document.querySelector('{seletor_ime}')?.textContent.replace(/\\u200b/g,'') === 'á'", 5):
            diagnostico_ime = pagina_a.evaluate("id => ({dom: document.querySelector(`[data-id=\"${id}\"][data-campo=texto]`)?.textContent, y: window.__artbookCollab.textoCompartilhado(id), local: window.__artbookCollab.textoLocal(id), erros: window.artbookDiagnosticos?.listar?.().slice(-5)})", id_ime)
            registrar_log('editor-real', 'falha-dom-conflito-ime-selecao', diagnostico=diagnostico_ime)
            return False, f'DOM do peer A não refletiu o texto final do conflito IME/seleção: {diagnostico_ime!r}'
        registrar_log('editor-real', 'conflito-ime-selecao', resultado=pagina_b.evaluate(resultado_ime, id_ime), politica='local-wins')

        final_a = ' '.join(pagina_a.locator(seletor).all_text_contents()).replace('\u200b', '').replace('\xa0', ' ')
        final_b = ' '.join(pagina_b.locator(seletor).all_text_contents()).replace('\u200b', '').replace('\xa0', ' ')
        if final_a != final_b:
            registrar_log('editor-real', 'texto_final_divergente', A=final_a[-400:], B=final_b[-400:])
            return False, f'texto final divergente antes de sair: A={final_a!r}, B={final_b!r}'
        pagina_b.evaluate("async () => window.__artbookCollab.sairDaSala()")
        if not pagina_b.locator('#status-colaboracao').is_hidden():
            return False, 'indicador colaborativo continuou visível depois de sair da sala'
        salvo_ao_sair = json.loads(pagina_b.evaluate("() => localStorage.getItem('artbook-doc-v2')"))
        texto_snapshot = salvo_ao_sair.get('blocks', [{}])[0].get('dados', {}).get('texto', '')
        normalizar_snapshot = lambda texto: ' '.join(str(texto).replace('\u200b', '').replace('\xa0', ' ').split())
        if normalizar_snapshot(texto_snapshot) != normalizar_snapshot(final_b):
            return False, f'ao sair, snapshot divergiu: DOM={len(final_b)} chars/{final_b[-100:]!r}; snapshot={len(texto_snapshot)} chars/{texto_snapshot[-100:]!r}'
        pagina_b.reload(wait_until='domcontentloaded')
        pagina_b.wait_for_selector('[data-id="paragrafo-colaborativo"][data-campo="texto"]', timeout=30000)
        reaberto = ' '.join(pagina_b.locator('[data-id="paragrafo-colaborativo"][data-campo="texto"]').all_text_contents()).replace('\u200b', '').replace('\xa0', ' ')
        if reaberto != final_b:
            registrar_log('editor-real', 'snapshot_divergente', dom=final_b[-400:], snapshot=texto_snapshot[-400:])
            return False, f'após sair e recarregar, o snapshot abriu conteúdo antigo: {reaberto!r}'
        registrar_log('editor-real', 'concluido', edicoes=edicoes_stress,
                      hash_layout=layout_a['hash'], resumo=log_resumo,
                      metricas_memoria=metricas_memoria,
                      atualizacoes_A=pagina_a.evaluate("() => window.__artbookCollab.estado().atualizacoesTexto"),
                      atualizacoes_B=pagina_b.evaluate("() => window.__artbookCollab.estado().atualizacoesTexto"))
        amostra_final = final_a if not edicoes_stress else f'{len(final_a)} caracteres; final={final_a[-180:]!r}'
        return True, f'editor real convergiu; caret/seleção, parágrafo fatiado, layout SHA-256={layout_a["hash"]}, composição XKB e conflito IME/seleção simulado, undo/redo, ausência de eco, saída e gate de autosave passaram; {log_resumo}; texto={amostra_final}'
    finally:
        contexto_a.close()
        contexto_b.close()


# ---------------------------------------------------------------------------
# main
# ---------------------------------------------------------------------------

def main() -> int:
    ap = argparse.ArgumentParser(
        description='Harness automatizado dos blocos 1 e 2 do protótipo Yjs.')
    ap.add_argument('--porta', type=int, default=None,
                    help='porta do servidor de arquivos (default: escolhe uma livre >=8800)')
    ap.add_argument('--sinalizador', type=int, default=None,
                    help='porta do sinalizador (default: escolhe uma livre >=9100)')
    ap.add_argument('--timeout-conexao', type=float, default=30.0,
                    help='timeout em segundos para o caso 1 (default: 30)')
    ap.add_argument('--timeout-offline', type=float, default=20.0,
                    help='timeout em segundos para queda e reconvergência no caso 3 (default: 20)')
    ap.add_argument('--somente-editor', action='store_true',
                    help='executa apenas o caso 9 de integração com o editor real')
    ap.add_argument('--somente-copia-ausente', action='store_true',
                    help='executa apenas o caso 10 de convidado sem cópia local')
    ap.add_argument('--somente-migracao-v1', action='store_true',
                    help='executa apenas o caso 11 de migração IndexedDB v1 para o formato atual (4)')
    ap.add_argument('--somente-capacidade', action='store_true',
                    help='executa apenas o caso 12 do limite de 10 participantes')
    ap.add_argument('--somente-figuras-editor', action='store_true',
                    help='executa apenas o caso 13 de figura P2P integrada ao editor')
    ap.add_argument('--edicoes-stress', type=int, default=0,
                    help='número de edições alternadas instrumentadas no caso 9 (default: 0)')
    ap.add_argument('--svelte-dist', type=Path, default=None,
                    help='testa a build Svelte servida de dist/, em vez do frontend Vanilla')
    args = ap.parse_args()

    # A 8765 é o serve.py do usuário (abrir.sh); nunca tocar.
    proibidas = {8765}
    porta_serv = args.porta or porta_livre(8800, proibidas)
    porta_sig = args.sinalizador or porta_livre(9100, proibidas | {porta_serv})
    sig_url = f'ws://127.0.0.1:{porta_sig}'

    preparar_pagina(args.svelte_dist.resolve() if args.svelte_dist else None)

    sinalizador: subprocess.Popen | None = None
    servidor: subprocess.Popen | None = None
    browser = None
    resultados: list[tuple[str, bool, str]] = []

    try:
        servidor = subir_servidor_arquivos(porta_serv)
        sinalizador = subir_sinalizador(porta_sig)

        from playwright.sync_api import sync_playwright
        with sync_playwright() as pw:
            browser = pw.chromium.launch(
                executable_path=CHROME, args=['--no-sandbox'])

            # Cada caso abre contextos novos (par isolado).
            if args.somente_editor:
                resultados.append((
                    'caso 9 — dois editores reais compartilham parágrafo via Y.Text',
                    *caso_9_editor_real(browser, porta_serv, sig_url, args.timeout_conexao,
                                        args.edicoes_stress, bool(args.svelte_dist)),
                ))
            elif args.somente_copia_ausente:
                resultados.append((
                    'caso 10 — convidado sem cópia local aguarda em modo somente leitura',
                    *caso_10_copia_local_ausente(browser, porta_serv, sig_url, args.timeout_conexao),
                ))
            elif args.somente_migracao_v1:
                resultados.append((
                    'caso 11 — IndexedDB formato 1 migra para 4 antes da conexão',
                    *caso_11_migracao_indexeddb_v1(browser, porta_serv, sig_url),
                ))
            elif args.somente_capacidade:
                resultados.append((
                    'caso 12 — limite de 10 participantes e recusa visível do 11º',
                    *caso_12_limite_participantes(browser, porta_serv, sig_url, args.timeout_conexao),
                ))
            elif args.somente_figuras_editor:
                resultados.append((
                    'caso 13 — enviar e renderizar figura P2P pela UI do editor',
                    *caso_13_figuras_no_editor(browser, porta_serv, sig_url, args.timeout_conexao),
                ))
            else:
                resultados.append((
                    'caso 1 — conexão: dois contexts isolados, webrtcConns > 0 nos dois',
                    *caso_1_conexao(browser, porta_serv, sig_url, args.timeout_conexao),
                ))
                resultados.append((
                    'caso 2 — digitação simultânea converge sem duplicar nem perder',
                    *caso_2_convergencia(browser, porta_serv, sig_url),
                ))
                resultados.append((
                    'caso 3 — ciclo offline real (disconnect/connect com divergência)',
                    *caso_3_offline(browser, porta_serv, sig_url, args.timeout_offline),
                ))
                resultados.append((
                    'caso 4 — seis recargas via IndexeddbPersistence sem duplicar texto',
                    *caso_4_recarga(browser, porta_serv, sig_url),
                ))
                resultados.append((
                    'caso 5 — fechar um context remove o par no sobrevivente',
                    *caso_5_fechamento(browser, porta_serv, sig_url, max(35.0, args.timeout_conexao)),
                ))
                resultados.append((
                    'caso 6 — senha errada não conecta nem corrompe conteúdo',
                    *caso_6_senha_errada(browser, porta_serv, sig_url),
                ))
                resultados.append((
                    'caso 7 — duas abas sincronizam por BroadcastChannel',
                    *caso_7_duas_abas(browser, porta_serv, sig_url, args.timeout_conexao),
                ))
                resultados.append((
                    'caso 8 — entrarNaSala retorna e encerra uma sessão',
                    *caso_8_entrada_na_sala(browser, porta_serv, sig_url),
                ))
                resultados.append((
                    'caso 9 — dois editores reais compartilham parágrafo via Y.Text',
                    *caso_9_editor_real(browser, porta_serv, sig_url, args.timeout_conexao,
                                        args.edicoes_stress),
                ))
                resultados.append((
                    'caso 10 — convidado sem cópia local aguarda em modo somente leitura',
                    *caso_10_copia_local_ausente(browser, porta_serv, sig_url, args.timeout_conexao),
                ))
                resultados.append((
                    'caso 11 — IndexedDB formato 1 migra para 4 antes da conexão',
                    *caso_11_migracao_indexeddb_v1(browser, porta_serv, sig_url),
                ))

            browser.close()
            browser = None
    finally:
        # encerra tudo o que subimos, mesmo em falha
        if browser is not None:
            try:
                browser.close()
            except Exception:
                pass
        if sinalizador is not None:
            try:
                sinalizador.terminate()
                sinalizador.wait(timeout=5)
            except Exception:
                try:
                    sinalizador.kill()
                except Exception:
                    pass
        if servidor is not None:
            try:
                servidor.terminate()
                servidor.wait(timeout=5)
            except Exception:
                try:
                    servidor.kill()
                except Exception:
                    pass

    # saída no estilo do projeto
    for nome, ok, detalhe in resultados:
        registrar_log('cola-navegador', 'caso', nome=nome, passou=ok, detalhe=detalhe[:12000])
        rotulo = '  ok  ' if ok else '  FAIL'
        print(f'{rotulo}  {nome}: {detalhe}')

    n_ok = sum(1 for _, ok, _ in resultados if ok)
    n_total = len(resultados)
    print(f'\ncola-navegador.py: {n_ok}/{n_total} casos passaram.')
    if n_ok != n_total:
        return 1
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
