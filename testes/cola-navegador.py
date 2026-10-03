#!/usr/bin/env python3
"""filepath: web/testes/cola-navegador.py
Harness automatizado do bloco 1 do protótipo de edição colaborativa Yjs.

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
  4. Recarga sem duplicação: F5 nos dois lados, com `IndexeddbPersistence` num
     nome de banco por sala; o texto continua idêntico e não dobrou.
  5. Recusa a passar vacuamente: se o caso 3 não conseguir observar a queda
     da conexão em pelo menos um dos lados, isso é FAIL explícito com
     mensagem dizendo que o teste seria vácuo.

O que este script NÃO cobre (de propósito — fora do bloco 1):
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
import os
import shutil
import signal
import socket
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent          # web/testes/.. -> web/
SINALIZADOR = RAIZ / 'servidor' / 'cola' / 'sinalizador.mjs'
COLA = RAIZ / 'vendor' / 'cola' / 'cola.mjs'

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
# (`servidor/serve.py`) é mais complexo (rotas de API, exportação LaTeX) e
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


def preparar_pagina() -> None:
    """Escreve index.html e symlink para vendor/cola no diretório de trabalho."""
    if DIR_PAGINA.exists():
        shutil.rmtree(DIR_PAGINA)
    DIR_PAGINA.mkdir(parents=True)
    # symlink para vendor/cola/ do projeto; a página importa /cola/cola.mjs.
    (DIR_PAGINA / 'cola').symlink_to(COLA.parent)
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
    """Sobe o sinalizador do projeto (servidor/cola/sinalizador.mjs)."""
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


# ---------------------------------------------------------------------------
# main
# ---------------------------------------------------------------------------

def main() -> int:
    ap = argparse.ArgumentParser(
        description='Harness automatizado do bloco 1 do protótipo Yjs.')
    ap.add_argument('--porta', type=int, default=None,
                    help='porta do servidor de arquivos (default: escolhe uma livre >=8800)')
    ap.add_argument('--sinalizador', type=int, default=None,
                    help='porta do sinalizador (default: escolhe uma livre >=9100)')
    ap.add_argument('--timeout-conexao', type=float, default=30.0,
                    help='timeout em segundos para o caso 1 (default: 30)')
    ap.add_argument('--timeout-offline', type=float, default=20.0,
                    help='timeout em segundos para queda e reconvergência no caso 3 (default: 20)')
    args = ap.parse_args()

    # A 8765 é o serve.py do usuário (abrir.sh); nunca tocar.
    proibidas = {8765}
    porta_serv = args.porta or porta_livre(8800, proibidas)
    porta_sig = args.sinalizador or porta_livre(9100, proibidas | {porta_serv})
    sig_url = f'ws://127.0.0.1:{porta_sig}'

    preparar_pagina()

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

            # roda os casos. Cada caso abre contextos novos (par isolado).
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
