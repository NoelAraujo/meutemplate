#!/usr/bin/env python3
"""filepath: web/testes/reconstrucao-svelte/testes-backend-real.py
Testes E2E da Etapa E: persistência e exportação contra o backend real
(backend/serve.py) em vez dos mocks da Fase 0.

Fluxo:
  1. Sobe `backend/serve.py` na porta 8780.
  2. Compila o protótipo com VITE_USE_MOCK_BACKEND=false e API relativa (/api),
     servida pelo `vite preview`, que faz proxy /api → 8780 (sem CORS).
  3. Roda os cenários no Chromium dirigindo os mesmos serviços que a UI usa:
     listar, criar, carregar, salvar (via docStore), reabrir idêntico,
     renomear, exportar .tex/.bib/.zip, conflito If-Match e excluir.

Os projetos criados recebem prefixo `e2e-svelte-` e são excluídos ao final,
mesmo em falha.
"""
import json
import os
import subprocess
import sys
import time
import urllib.request
import urllib.error
from pathlib import Path

AQUI = Path(__file__).resolve().parent
WEB = AQUI.parent.parent
FRONTEND = WEB / 'frontend'
PORTA_BACKEND = 8780
PORTA_PREVIEW = 5212
PREFIXO = 'e2e-svelte'
# IDs criados (ou renomeados) por ESTA execução. A limpeza apaga só estes: o
# protótipo compartilha a pasta `projetos/` com o editor real, então varrer por
# prefixo poderia remover trabalho de terceiros.
IDS_DESTA_EXECUCAO = set()


def registrar_id(id_projeto):
    if id_projeto:
        IDS_DESTA_EXECUCAO.add(id_projeto)


def env_real():
    env = dict(os.environ)
    env['VITE_USE_MOCK_BACKEND'] = 'false'
    # VITE_API_BASE_URL fica vazio (default): URLs relativas → proxy /api.
    env['VITE_BACKEND_URL'] = f'http://127.0.0.1:{PORTA_BACKEND}'
    return env


def iniciar_backend():
    print(f"🐍 [1/4] Subindo backend/serve.py em :{PORTA_BACKEND}...")
    proc = subprocess.Popen(
        ['python3', str(WEB / 'backend' / 'serve.py'), str(PORTA_BACKEND)],
        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    )
    for _ in range(50):
        try:
            with urllib.request.urlopen(
                f'http://127.0.0.1:{PORTA_BACKEND}/api/status', timeout=1
            ) as r:
                if r.status == 200:
                    print("   Backend respondendo.")
                    return proc
        except (urllib.error.URLError, OSError):
            time.sleep(0.2)
    proc.kill()
    sys.exit("❌ Backend não subiu.")


def build_producao():
    print("🔨 [2/4] Compilando frontend (modo backend real)...")
    res = subprocess.run(['npx', 'vite', 'build'], cwd=FRONTEND, env=env_real(),
                         capture_output=True, text=True)
    if res.returncode != 0:
        print(f"❌ Erro na compilação do Vite:\n{res.stderr}")
        sys.exit(1)
    print("   Compilação concluída em dist/")


def iniciar_preview():
    print(f"🌐 [3/4] Subindo vite preview em :{PORTA_PREVIEW} (proxy /api → :{PORTA_BACKEND})...")
    proc = subprocess.Popen(
        ['npx', 'vite', 'preview', '--port', str(PORTA_PREVIEW), '--strictPort'],
        cwd=FRONTEND, env=env_real(),
        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    )
    for _ in range(50):
        try:
            with urllib.request.urlopen(
                f'http://127.0.0.1:{PORTA_PREVIEW}/', timeout=1
            ) as r:
                if r.status == 200:
                    return proc
        except (urllib.error.URLError, OSError):
            time.sleep(0.2)
    proc.kill()
    sys.exit("❌ Preview não subiu.")


def limpar_projetos_e2e():
    """Remove do disco apenas os projetos criados por esta execução.

    A lista de IDs é preenchida conforme a suíte cria/renomeia projetos; se ela
    estiver vazia (ex.: falha antes do primeiro cenário), nada é apagado.
    """
    if not IDS_DESTA_EXECUCAO:
        return
    try:
        for id_projeto in IDS_DESTA_EXECUCAO:
            req = urllib.request.Request(
                f"http://127.0.0.1:{PORTA_BACKEND}/api/projetos/{id_projeto}",
                method='DELETE')
            try:
                urllib.request.urlopen(req, timeout=5)
            except Exception:
                pass  # já excluído pelo cenário S10
    except Exception:
        pass


def screenshot_em_falha(page, nome):
    try:
        caminho = AQUI / f'falha-real-{nome}.png'
        page.screenshot(path=str(caminho))
        print(f"   📸 Screenshot salva em {caminho}")
    except Exception as e:
        print(f"   ⚠️ Sem screenshot: {e}")


def rodar_cenarios(page):
    """Roda os cenários no navegador e devolve [(nome, passou)]."""
    nome_proj = f'E2E Svelte {int(time.time())}'
    nome_renomeado = f'E2E Renomeado {int(time.time())}'
    resultados = []

    def avaliar(rotulo, corpo_js, checar):
        r = None
        try:
            r = page.evaluate(f"async () => {{ const T = window.__testeSvelte; {corpo_js} }}")
            passou = bool(checar(r))
            print(f"   {'✅' if passou else '❌'} {rotulo} → {json.dumps(r, default=str)[:160]}")
        except Exception as e:
            print(f"   ❌ {rotulo}: {e}")
            screenshot_em_falha(page, rotulo[:20].replace(' ', '_'))
            passou = False
        resultados.append((rotulo, passou))
        return r

    # -- S1: proxy /api → backend real -------------------------------------
    avaliar(
        "S1: /api/status via proxy",
        "return await fetch('/api/status').then(r => r.json());",
        lambda r: r.get('projetos') is True)

    # -- S2: listar projetos ------------------------------------------------
    avaliar(
        "S2: listar() contra backend real",
        "return await T.projetoService.listar();",
        lambda r: isinstance(r, list))

    # -- S3: criar projeto (POST ?nome= com corpo NDJSON) -------------------
    criado = avaliar(
        "S3: criar() grava projeto no disco",
        f"""
        const motor = await T.obterMotor();
        if (motor.documento().blocks.length === 0) motor.inicializar(T.docStore.blocos);
        const ndjson = motor.serializarNDJSON();
        const criado = await T.projetoService.criar({nome_proj!r}, ndjson);
        T.docStore.projetoAtivoId = criado.id;
        T.docStore.projetoRevisao = criado.revisao;
        return criado;
        """,
        lambda r: isinstance(r.get('id'), str) and r['id'].lower().startswith(PREFIXO)
        and bool(r.get('revisao')))
    registrar_id(criado.get('id') if isinstance(criado, dict) else None)

    # -- S4: carregar (GET → NDJSON + ETag) ---------------------------------
    avaliar(
        "S4: carregar() devolve NDJSON + revisão",
        "return await T.projetoService.carregar(T.docStore.projetoAtivoId);",
        lambda r: 'meutemplate/ndjson/1' in (r.get('texto') or '') and bool(r.get('revisao')))

    # -- S5: salvar via docStore (PUT NDJSON + If-Match) --------------------
    avaliar(
        "S5: docStore.salvar() grava no disco",
        """
        await T.docStore.salvar();
        return { status: T.docStore.statusSalvamento, revisao: T.docStore.projetoRevisao };
        """,
        lambda r: r.get('status') == 'salvo' and bool(r.get('revisao')))

    # -- S6: reabrir idêntico (edita → salva → recarrega → compara) ---------
    avaliar(
        "S6: reabrir idêntico preserva edição",
        """
        const motor = await T.obterMotor();
        const doc = motor.documento();
        const alvo = doc.blocks.find(b => b.dados && b.dados.titulo !== undefined)
                      || doc.blocks.find(b => b.dados && b.dados.texto !== undefined);
        if (!alvo) return { erro: 'sem bloco editavel' };
        const campo = alvo.dados.titulo !== undefined ? 'titulo' : 'texto';
        const novoValor = 'E2E-VALOR-' + Date.now();
        motor.atualizarDados(alvo.id, campo, novoValor);
        await T.docStore.salvar();
        const recarregado = await T.projetoService.carregar(T.docStore.projetoAtivoId);
        const linha = recarregado.texto.split('\\n')
          .map(l => l.trim()).filter(l => l)
          .map(l => JSON.parse(l))
          .find(reg => reg.i === alvo.id);
        return { id: alvo.id, campo, novoValor, salvo: linha && linha.d && linha.d[campo] };
        """,
        lambda r: r.get('salvo') == r.get('novoValor'))

    # -- S7: renomear -------------------------------------------------------
    renomeado = avaliar(
        "S7: renomear() muda o id do projeto",
        f"""
        const r = await T.projetoService.renomear(T.docStore.projetoAtivoId, {nome_renomeado!r});
        if (r && r.id) T.docStore.projetoAtivoId = r.id;
        const lista = await T.projetoService.listar();
        return {{ novo: r, presente: lista.map(p => p.id) }};
        """,
        lambda r: r.get('novo', {}).get('id') and r['novo']['id'] in r.get('presente', []))
    if isinstance(renomeado, dict):
        registrar_id(renomeado.get('novo', {}).get('id'))

    # -- S8: exportar .tex / .bib / .zip reais -------------------------------
    avaliar(
        "S8: exportar .tex/.bib/.zip",
        """
        const nome = T.docStore.projetoAtivoId;
        const tex = await T.exportService.tex(nome);
        const bib = await T.exportService.bib(nome);
        const zip = await T.exportService.zip(nome, T.docStore.projetoAtivoId);
        return {
          texLen: tex.conteudo.length, bibLen: bib.conteudo.length,
          zipBytes: zip.blob.size, zipTipo: zip.blob.type, faltando: zip.faltando
        };
        """,
        lambda r: r.get('texLen', 0) > 100 and r.get('zipBytes', 0) > 500
        and 'zip' in (r.get('zipTipo') or ''))

    # -- S9: conflito If-Match ----------------------------------------------
    avaliar(
        "S9: If-Match errado gera conflito 409",
        """
        const motor = await T.obterMotor();
        try {
          await T.projetoService.salvar(T.docStore.projetoAtivoId, {
            ndjson: motor.serializarNDJSON(), revisao: 'revisao-inexistente'
          });
          return { salvou: true };
        } catch (e) {
          return { salvou: false, conflito: !!e.conflito, msg: e.message };
        }
        """,
        lambda r: r.get('salvou') is False and r.get('conflito') is True)

    # -- S10: excluir --------------------------------------------------------
    avaliar(
        "S10: excluir() remove o projeto do disco",
        """
        const id = T.docStore.projetoAtivoId;
        await T.projetoService.excluir(id);
        const lista = await T.projetoService.listar();
        return { id, aindaExiste: lista.some(p => p.id === id) };
        """,
        lambda r: r.get('aindaExiste') is False)

    return resultados


def main():
    limpar_projetos_e2e()
    backend = iniciar_backend()
    preview = None
    try:
        build_producao()
        preview = iniciar_preview()

        from playwright.sync_api import sync_playwright
        chrome_path = os.environ.get('CHROME', '/usr/bin/google-chrome')
        with sync_playwright() as p:
            browser = p.chromium.launch(
                headless=True,
                executable_path=chrome_path,
                args=['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage']
            )
            page = browser.new_page()
            erros = []
            page.on('console', lambda m: erros.append(m.text) if m.type == 'error' else None)
            page.on('pageerror', lambda err: erros.append(str(err)))
            page.goto(f'http://127.0.0.1:{PORTA_PREVIEW}/')
            page.wait_for_load_state('networkidle')
            page.wait_for_selector('.barra', timeout=10000)

            print(f"🧪 [4/4] Rodando cenários E2E contra backend real...")
            resultados = rodar_cenarios(page)

            if erros:
                print("\n⚠️ Erros de console:")
                for err in erros[:15]:
                    print(f"   • {err}")
            browser.close()
    finally:
        limpar_projetos_e2e()
        if preview:
            preview.terminate()
        backend.terminate()

    print("\n📋 Resumo E2E (backend real):")
    print("=" * 70)
    todos = True
    for nome, passou in resultados:
        print(f"  [{'PASSOU' if passou else 'FALHOU'}] {nome}")
        todos &= passou
    print("=" * 70)
    if todos:
        print("🎉 Etapa E aprovada: persistência e exportação reais funcionando.")
        sys.exit(0)
    print("❌ Houve falha em um ou mais cenários.")
    sys.exit(1)


if __name__ == '__main__':
    main()
