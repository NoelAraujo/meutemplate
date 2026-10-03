#!/usr/bin/env python3
"""Real editor IME smoke test using headed Chromium and XKB/XTest input.

This injects X11 key events into a visible browser window. Chromium and XKB
produce the composition events; this is not Playwright's Keyboard API and not
a physical keyboard or a third-party IME.
"""
from __future__ import annotations

import ctypes
import ctypes.util
import json
import subprocess
import sys
import time

from playwright.sync_api import sync_playwright

import importlib.util
from pathlib import Path
from log_diagnostico import registrar_log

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


def main() -> int:
    # This test needs a US-International layout so Quote and Shift+Quote are
    # dead_acute and dead_tilde. Restore the display's original XKB mapping.
    original_map = {}
    for line in subprocess.check_output(['setxkbmap', '-query'], text=True).splitlines():
        if ':' in line:
            key, value = line.split(':', 1)
            original_map[key.strip()] = value.strip()
    subprocess.run(['setxkbmap', '-layout', 'us', '-variant', 'intl'], check=True)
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
                args=['--no-sandbox', '--ozone-platform=x11'])
            ctx_a, ctx_b = browser.new_context(), browser.new_context()
            contexts.extend([ctx_a, ctx_b])
            a, b = ctx_a.new_page(), ctx_b.new_page()
            for lado, page in (('A', a), ('B', b)):
                page.on('console', lambda msg, lado=lado: registrar_log(
                    'ime-headful', 'console', lado=lado, tipo=msg.type, mensagem=msg.text)
                    if msg.type in ('warning', 'error') else None)
                page.on('pageerror', lambda erro, lado=lado: registrar_log(
                    'ime-headful', 'pageerror', lado=lado, erro=str(erro)))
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

            # First composition: inject dead_acute, edit remotely while the
            # composition is open, then type a to commit á through Chromium.
            kb.press('dead_acute')
            during = b.evaluate('() => ({events: window.__imeEvents, text: document.querySelector("[data-id=ime-probe][data-campo=texto]").textContent})')
            registrar_log('ime-headful', 'dead_acute_composicao_iniciada', eventos=during['events'], dom=during['text'])
            if not any(e['type'] == 'compositionstart' for e in during['events']):
                active = subprocess.run(['xprop', '-root', '_NET_ACTIVE_WINDOW'],
                                        text=True, capture_output=True).stdout.strip()
                raise RuntimeError(f'dead_acute did not open composition: {during!r}; '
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
            registrar_log('ime-headful', 'update_remoto_durante_composicao',
                          dom=state_during['dom'], y=state_during['y'],
                          local=state_during['local'], eventos=state_during['events'])
            b.bring_to_front(); kb.press('a')
            if not h.esperar_expr(b, "() => document.querySelector('[data-id=ime-probe][data-campo=texto]').textContent.includes('á')", 10):
                raise RuntimeError(f'accent did not commit in editor: {b.evaluate("() => document.querySelector(\'[data-id=ime-probe][data-campo=texto]\').textContent")!r}')
            if not h.esperar_expr(a, "() => document.querySelector('[data-id=ime-probe][data-campo=texto]').textContent.includes('á')", 10):
                raise RuntimeError('Yjs peer did not receive committed á')
            events = b.evaluate('() => window.__imeEvents')
            if not any(e['type'] == 'compositionend' and e.get('data') == 'á' for e in events):
                raise RuntimeError(f'Chromium did not report compositionend(á): {events!r}')

            # Repeat the real XKB dead-key path for tilde + a.
            b.locator(sel).evaluate("el => {el.focus(); const r=document.createRange();r.selectNodeContents(el);r.collapse(false);const s=getSelection();s.removeAllRanges();s.addRange(r);}")
            b.bring_to_front(); kb.press_chord('dead_tilde', 'Shift_L'); kb.press('a')
            if not h.esperar_expr(a, "() => document.querySelector('[data-id=ime-probe][data-campo=texto]').textContent.includes('ã')", 10):
                raise RuntimeError('dead_tilde + a did not sync ã to the peer')
            text_a = a.locator(sel).inner_text().replace('\u200b', '')
            text_b = b.locator(sel).inner_text().replace('\u200b', '')
            registrar_log('ime-headful', 'resultado_final', converge=text_a == text_b,
                          texto_A=text_a, texto_B=text_b, eventos=b.evaluate('() => window.__imeEvents'))
            if text_a != text_b or ' [remoto]' not in text_a or 'á' not in text_a or 'ã' not in text_a:
                raise RuntimeError(f'text diverged or accent/remote edit lost: A={text_a!r}, B={text_b!r}; during={state_during!r}; after={b.evaluate("() => ({dom: document.querySelector('[data-id=ime-probe][data-campo=texto]').textContent, y: window.__artbookCollab.textoCompartilhado('ime-probe'), local: window.__artbookCollab.textoLocal('ime-probe'), events: window.__imeEvents})")!r}')
            print('PASS: headful Chromium + XKB dead_acute/dead_tilde injected through XTest; '
                  'remote update arrived during composition; peer texts converged.')
            print('Final text:', repr(text_a))
            print('Composition events:', json.dumps(events, ensure_ascii=False))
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


if __name__ == '__main__':
    try:
        raise SystemExit(main())
    except Exception as erro:
        registrar_log('ime-headful', 'falha', erro=repr(erro))
        raise
