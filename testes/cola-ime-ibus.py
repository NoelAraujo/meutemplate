#!/usr/bin/env python3
"""Real editor IME smoke test using headed Chromium and the IBus m17n engine.

This injects X11 key events into a visible browser window while IBus runs its
Latin postfix engine. It checks real composition events through Chromium's
IBus integration, including a remote Yjs update during an unfinished accent.
"""
from __future__ import annotations

import ctypes
import ctypes.util
import json
import os
import subprocess
import sys
import time
import traceback

from playwright.sync_api import sync_playwright

import importlib.util
from pathlib import Path

HARNESS = Path(__file__).with_name('cola-navegador.py')
spec = importlib.util.spec_from_file_location('cola_navegador', HARNESS)
assert spec and spec.loader
h = importlib.util.module_from_spec(spec)
sys.modules[spec.name] = h
spec.loader.exec_module(h)


class XTestKeyboard:
    def __init__(self):
        self.x = ctypes.CDLL(ctypes.util.find_library('X11'))
        self.t = ctypes.CDLL(ctypes.util.find_library('Xtst'))
        self.x.XOpenDisplay.restype = ctypes.c_void_p
        self.x.XStringToKeysym.argtypes = [ctypes.c_char_p]
        self.x.XStringToKeysym.restype = ctypes.c_ulong
        self.x.XKeysymToKeycode.argtypes = [ctypes.c_void_p, ctypes.c_ulong]
        self.x.XKeysymToKeycode.restype = ctypes.c_uint
        self.x.XFlush.argtypes = [ctypes.c_void_p]
        self.x.XCloseDisplay.argtypes = [ctypes.c_void_p]
        self.t.XTestFakeKeyEvent.argtypes = [ctypes.c_void_p, ctypes.c_uint,
                                             ctypes.c_int, ctypes.c_ulong]
        self.t.XTestFakeKeyEvent.restype = ctypes.c_int
        self.display = self.x.XOpenDisplay(None)
        if not self.display:
            raise RuntimeError('XOpenDisplay falhou; DISPLAY não está acessível')

    def press(self, keysym: str):
        self.press_chord(keysym)

    def press_chord(self, keysym: str, modifier: str | None = None):
        sym = self.x.XStringToKeysym(keysym.encode())
        code = self.x.XKeysymToKeycode(self.display, sym)
        if not code:
            raise RuntimeError(f'keysym {keysym!r} sem keycode no XKB atual')
        mod_code = 0
        if modifier:
            mod_sym = self.x.XStringToKeysym(modifier.encode())
            mod_code = self.x.XKeysymToKeycode(self.display, mod_sym)
            if not mod_code:
                raise RuntimeError(f'modifier {modifier!r} sem keycode no XKB atual')
            self.t.XTestFakeKeyEvent(self.display, mod_code, 1, 0)
        if not self.t.XTestFakeKeyEvent(self.display, code, 1, 0):
            raise RuntimeError(f'XTest não aceitou key-down de {keysym}')
        if not self.t.XTestFakeKeyEvent(self.display, code, 0, 0):
            raise RuntimeError(f'XTest não aceitou key-up de {keysym}')
        if mod_code:
            self.t.XTestFakeKeyEvent(self.display, mod_code, 0, 0)
        self.x.XFlush(self.display)
        time.sleep(0.12)

    def close(self):
        self.x.XCloseDisplay(self.display)


def executar() -> int:
    # Restore the desktop keyboard layout and IBus engine even when an
    # assertion fails. A plain US layout supplies apostrophe (not dead_acute)
    # so the m17n prefix engine receives the intended symbol.
    original_map = {}
    for line in subprocess.check_output(['setxkbmap', '-query'], text=True).splitlines():
        if ':' in line:
            key, value = line.split(':', 1)
            original_map[key.strip()] = value.strip()
    engine_anterior = subprocess.check_output(['ibus', 'engine'], text=True).strip()
    h.registrar_log('ime-ibus', 'inicio', engineAnterior=engine_anterior,
                    candidato='m17n:t:latn-pre', display=os.getenv('DISPLAY'),
                    sessao=os.getenv('XDG_SESSION_TYPE'))
    troca_engine = subprocess.run(['ibus', 'engine', 'm17n:t:latn-pre'], capture_output=True, text=True)
    engine_atual = subprocess.check_output(['ibus', 'engine'], text=True).strip()
    if engine_atual != 'm17n:t:latn-pre':
        subprocess.run(['ibus', 'engine', engine_anterior], check=False)
        raise RuntimeError(f'IBus não ativou m17n:t:latn-pre: {troca_engine.stderr.strip()} (ativo: {engine_atual})')
    subprocess.run(['setxkbmap', '-layout', 'us'], check=True)
    kb = None
    server = signal = browser = None
    contexts = []
    try:
        kb = XTestKeyboard()
        port = h.porta_livre(8800, {8765})
        sig_port = h.porta_livre(9100, {8765, port})
        h.preparar_pagina()
        server = h.subir_servidor_arquivos(port)
        signal = h.subir_sinalizador(sig_port)
        with sync_playwright() as pw:
            browser = pw.chromium.launch(
                executable_path=h.CHROME, headless=False,
                args=['--no-sandbox', '--ozone-platform=x11'],
                env={**os.environ, 'GTK_IM_MODULE': 'ibus', 'XMODIFIERS': '@im=ibus'})
            ctx_a, ctx_b = browser.new_context(), browser.new_context()
            contexts.extend([ctx_a, ctx_b])
            a, b = ctx_a.new_page(), ctx_b.new_page()
            block = [{'id': 'ime-probe', 'tipo': 'paragrafo',
                      'dados': {'texto': 'Teste IME'}}]
            snapshot = json.dumps({'blocks': block, 'literal': False, 'nocite': False})
            for ctx in contexts:
                ctx.add_init_script("localStorage.setItem('artbook-doc-v2', "
                                    + json.dumps(snapshot) + ");")
            app = f'http://127.0.0.1:{port}/app.html'
            a.goto(app, wait_until='domcontentloaded')
            a.wait_for_function('() => !!window.__artbookCollab', timeout=30000)
            a.wait_for_selector('[data-id="ime-probe"][data-campo="texto"]')
            room = a.evaluate(f"url => window.__artbookCollab.criarSala(url)",
                              f'ws://127.0.0.1:{sig_port}')
            b.goto(room['link'], wait_until='domcontentloaded')
            b.wait_for_function('() => !!window.__artbookCollab', timeout=30000)
            sel = '[data-id="ime-probe"][data-campo="texto"][contenteditable="true"]'
            if not h.esperar_expr(a, '() => window.__artbookCollab.estado().editavel', 15):
                raise RuntimeError(f'host sem colaboração ativa: {a.evaluate("() => window.__artbookCollab.estado()")!r}')
            if not h.esperar_expr(b, '() => window.__artbookCollab.estado().editavel', 15):
                raise RuntimeError(f'peer sem colaboração ativa: {b.evaluate("() => window.__artbookCollab.estado()")!r}')
            b.locator(sel).evaluate("el => {el.focus(); const r=document.createRange(); r.selectNodeContents(el); r.collapse(false); const s=getSelection(); s.removeAllRanges(); s.addRange(r); window.__imeEvents=[]; for (const type of ['keydown','beforeinput','input','compositionstart','compositionupdate','compositionend']) el.addEventListener(type,e=>window.__imeEvents.push({type:e.type,key:e.key,data:e.data,inputType:e.inputType,isComposing:e.isComposing}));}")
            b.bring_to_front()
            time.sleep(.8)  # Xwayland/window-manager focus settles asynchronously.

            # m17n Latin-prefix opens composition on apostrophe, then commits
            # á when the vowel arrives.
            kb.press('apostrophe')
            time.sleep(.3)
            during = b.evaluate('() => ({events: window.__imeEvents, text: document.querySelector("[data-id=ime-probe][data-campo=texto]").textContent})')
            if not any(e['type'] == 'compositionstart' for e in during['events']):
                active = subprocess.run(['xprop', '-root', '_NET_ACTIVE_WINDOW'],
                                        text=True, capture_output=True).stdout.strip()
                h.registrar_log('ime-ibus', 'falha-sem-compositionstart',
                                engine=engine_atual, eventos=during['events'],
                                texto=during['text'], documentoComFoco=b.evaluate('() => document.hasFocus()'),
                                janelaAtiva=active)
                raise RuntimeError(f'IBus did not open composition after prefix accent: {during!r}; '
                                   f'document.hasFocus={b.evaluate("() => document.hasFocus()")}; '
                                   f'activeWindow={active!r}')
            a.locator(sel).evaluate("el => {el.focus(); const r=document.createRange();r.selectNodeContents(el);r.collapse(false);const s=getSelection();s.removeAllRanges();s.addRange(r);document.execCommand('insertText',false,' [remoto]');}")
            if not h.esperar_expr(b, "() => window.__artbookCollab.textoCompartilhado('ime-probe').includes('[remoto]')", 10):
                raise RuntimeError('remote Y.Text update did not arrive during dead-key composition: '
                                   + repr({'eventos': during['events'],
                                           'textoA': a.evaluate("() => window.__artbookCollab.textoCompartilhado('ime-probe')"),
                                           'textoB': b.evaluate("() => window.__artbookCollab.textoCompartilhado('ime-probe')"),
                                           'estadoA': a.evaluate('() => window.__artbookCollab.estado()'),
                                           'estadoB': b.evaluate('() => window.__artbookCollab.estado()')}))
            state_during = b.evaluate("() => ({dom: document.querySelector('[data-id=ime-probe][data-campo=texto]').textContent, y: window.__artbookCollab.textoCompartilhado('ime-probe'), local: window.__artbookCollab.textoLocal('ime-probe'), events: window.__imeEvents})")
            b.bring_to_front(); kb.press('a')
            if not h.esperar_expr(b, "() => document.querySelector('[data-id=ime-probe][data-campo=texto]').textContent.includes('á')", 10):
                raise RuntimeError(f'accent did not commit in editor: {b.evaluate("() => document.querySelector(\'[data-id=ime-probe][data-campo=texto]\').textContent")!r}')
            if not h.esperar_expr(a, "() => document.querySelector('[data-id=ime-probe][data-campo=texto]').textContent.includes('á')", 10):
                raise RuntimeError('Yjs peer did not receive committed á')
            events = b.evaluate('() => window.__imeEvents')
            if not any(e['type'] == 'compositionend' and e.get('data') == 'á' for e in events):
                raise RuntimeError(f'Chromium did not report compositionend(á): {events!r}')

            text_a = a.locator(sel).inner_text().replace('\u200b', '')
            text_b = b.locator(sel).inner_text().replace('\u200b', '')
            if text_a != text_b or ' [remoto]' not in text_a or 'á' not in text_a:
                raise RuntimeError(f'text diverged or accent/remote edit lost: A={text_a!r}, B={text_b!r}; during={state_during!r}; after={b.evaluate("() => ({dom: document.querySelector('[data-id=ime-probe][data-campo=texto]').textContent, y: window.__artbookCollab.textoCompartilhado('ime-probe'), local: window.__artbookCollab.textoLocal('ime-probe'), events: window.__imeEvents})")!r}')
            print('PASS: headful Chromium + IBus m17n Latin-prefix via XTest; '
                  'remote update arrived during composition; peer texts converged.')
            print('Final text:', repr(text_a))
            print('Composition events:', json.dumps(events, ensure_ascii=False))
            h.registrar_log('ime-ibus', 'passou', engine=engine_atual,
                            texto=text_a, eventos=events)
            for ctx in contexts:
                ctx.close()
            browser.close()
            browser = None
        return 0
    finally:
        if kb:
            kb.close()
        if browser:
            try:
                browser.close()
            except Exception:
                pass
        for ctx in contexts:
            try:
                ctx.close()
            except Exception:
                pass
        for proc in (signal, server):
            if proc:
                proc.terminate()
                try:
                    proc.wait(timeout=3)
                except subprocess.TimeoutExpired:
                    proc.kill()
        restore = ['setxkbmap']
        for key, option in (('model', '-model'), ('layout', '-layout'), ('variant', '-variant')):
            if original_map.get(key):
                restore.extend([option, original_map[key]])
        subprocess.run(restore, check=False)
        subprocess.run(['ibus', 'engine', engine_anterior], check=False)


def main() -> int:
    try:
        return executar()
    except Exception as erro:
        h.registrar_log('ime-ibus', 'falha-na-execucao', erro=str(erro),
                        pilha=traceback.format_exc())
        raise


if __name__ == '__main__':
    raise SystemExit(main())
