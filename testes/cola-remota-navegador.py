#!/usr/bin/env python3
"""Smoke local da página diagnóstica com dois browsers/contextos independentes."""
from __future__ import annotations

import os
import socket
import subprocess
import time
import urllib.error
import urllib.request
from pathlib import Path

from playwright.sync_api import sync_playwright
from log_diagnostico import registrar_log

RAIZ = Path(__file__).resolve().parent.parent
CHROME = '/usr/bin/chromium-browser'


def porta_livre() -> int:
    with socket.socket() as sock:
        sock.bind(('127.0.0.1', 0))
        return sock.getsockname()[1]


def aguardar_health(url: str, proc: subprocess.Popen) -> None:
    limite = time.monotonic() + 8
    while time.monotonic() < limite:
        if proc.poll() is not None:
            raise RuntimeError('sinalizador encerrou antes de iniciar')
        try:
            with urllib.request.urlopen(url, timeout=.3) as resposta:
                if resposta.status == 200:
                    return
        except Exception:
            time.sleep(.1)
    raise RuntimeError('timeout ao iniciar serviço de diagnóstico')


def status(url: str) -> int:
    try:
        with urllib.request.urlopen(url, timeout=2) as resposta:
            return resposta.status
    except urllib.error.HTTPError as erro:
        return erro.code


def main() -> int:
    if not Path(CHROME).exists():
        raise SystemExit(f'Chromium não encontrado em {CHROME}')
    porta = porta_livre()
    env = {**os.environ, 'HOST': '127.0.0.1', 'SERVIR_DIAGNOSTICO': '1'}
    proc = subprocess.Popen(
        ['node', str(RAIZ / 'backend/realtime/cola/sinalizador.mjs'), str(porta)],
        cwd=RAIZ, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT,
    )
    browser = None
    registrar_log('pagina-remota-local', 'inicio', porta=porta)
    try:
        base = f'http://127.0.0.1:{porta}'
        aguardar_health(f'{base}/health', proc)
        assert status(f'{base}/') == 200
        assert status(f'{base}/vendor/cola/cola.mjs') == 200
        assert status(f'{base}/api/projetos') == 404
        assert status(f'{base}/backend/serve.py') == 404
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
            ctx_a, ctx_b = browser.new_context(), browser.new_context()
            a, b = ctx_a.new_page(), ctx_b.new_page()
            a.goto(base); b.goto(base)
            sala = f'teste-local-{time.time_ns()}'
            for page in (a, b):
                page.locator('#sig').fill(f'ws://127.0.0.1:{porta}')
                page.locator('#sala').fill(sala)
                page.locator('#entrar').click()

            pred_conexao = """() => {
                try { return JSON.parse(document.querySelector('#estado').textContent).conexoesWebRTC === 1; }
                catch { return false; }
            }"""
            a.wait_for_function(pred_conexao, timeout=15000)
            b.wait_for_function(pred_conexao, timeout=15000)
            estado_a = a.locator('#estado').inner_text()
            estado_b = b.locator('#estado').inner_text()
            registrar_log('pagina-remota-local', 'webrtc_conectado', estado_A=estado_a, estado_B=estado_b)
            a.locator('#editar').click()
            marcador = a.locator('#texto').input_value()
            assert marcador.strip(), 'o peer A não inseriu o marcador'
            b.wait_for_function("texto => document.querySelector('#texto').value === texto", arg=marcador, timeout=10000)
            assert b.locator('#texto').input_value() == marcador
            registrar_log('pagina-remota-local', 'marcador_convergiu', marcador=marcador)
            print('OK: página diagnóstica e bundle servidos por allowlist local')
            print('OK: dois contexts estabeleceram WebRTC local e sincronizaram o marcador')
            print('OK: API de projetos e arquivos arbitrários retornam 404')
            ctx_a.close(); ctx_b.close(); browser.close(); browser = None
        return 0
    except Exception as erro:
        registrar_log('pagina-remota-local', 'falha', erro=repr(erro))
        raise
    finally:
        if browser:
            try:
                browser.close()
            except Exception:
                pass
        proc.terminate()
        try:
            proc.wait(timeout=3)
        except subprocess.TimeoutExpired:
            proc.kill()


if __name__ == '__main__':
    raise SystemExit(main())
