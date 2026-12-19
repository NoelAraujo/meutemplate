"""Origem da fórmula (item 1 de PLANO-MAPA-ORIGEM-LATEX §4), com BusyTeX real.

Duas fórmulas idênticas na mesma legenda (`\\listoffigures`): editar só a segunda,
no código e na folha, e conferir que a primeira não muda.
Usa MEUTEMPLATE_TEST_URL (Vite). Não usa worker simulado.
"""
import io
import json
from pathlib import Path
import runpy
import zipfile

from playwright.sync_api import sync_playwright

editor = runpy.run_path(str(Path(__file__).with_name('modo-latex-arquivos.browser.py')))
FORMULA = r'x = \cos(t)'
FONTE = r'''\documentclass{article}
\usepackage{graphicx}
\begin{document}
\listoffigures
\begin{figure}
\rule{20mm}{10mm}
\caption{Antes $x = \cos(t)$, depois $x = \cos(t)$.}
\end{figure}
\end{document}
'''


def testar(navegador):
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, 'w', zipfile.ZIP_DEFLATED) as z:
        z.writestr('main.tex', FONTE)
    contexto, pagina = editor['abrir_pagina'](navegador)
    try:
        editor['importar'](pagina, 'formula.zip', buf.getvalue(), 'main.tex', 'compilado')
        editor['esperar'](pagina, lambda: 'Antes' in editor['texto_da_folha'](pagina), 'folha não veio', 120000)
        editor['alternar_modo'](pagina, True)
        assert editor['texto_do_editor'](pagina) == FONTE
        def pecas():
            """Textos das peças de fórmula (origem.ordem 0 e 1) lidos do DOM da folha."""
            return pagina.evaluate("""() => {
              const doc = JSON.parse(localStorage.getItem('artbook-doc-v2'));
              const o = {};
              for (const b of doc.blocks) {
                const p = b.dados.posLatex;
                if (!p || !p.origem) continue;
                const el = document.querySelector(`#paginas [data-id="${b.id}"]`);
                (o[p.origem.ordem] ??= []).push(el ? el.textContent : null);
              }
              return o;
            }""")

        def recuperar(arq):
            return {k: ''.join(v) for k, v in pecas().items()}
        inicial = editor['esperar'](pagina, lambda: (lambda r: r if len(r) == 2 else None)(recuperar(0)), 'sem as duas fórmulas')
        pagina.wait_for_timeout(1000)
        inicial = recuperar(0)
        print('fórmulas na folha (inicial):', inicial)
        assert inicial == {'0': 'x= cos(t)', '1': 'x= cos(t)'} or inicial == {0: 'x= cos(t)', 1: 'x= cos(t)'}, inicial
        folha0 = editor['texto_da_folha'](pagina)

        # (a) código → folha: só a segunda fórmula
        i2 = FONTE.rindex(r'\cos')
        editor['por_cursor'](pagina, i2, i2 + 4)
        pagina.keyboard.type(r'\sin', delay=60)
        pagina.wait_for_timeout(1000)
        esperado_a = FONTE[:i2] + r'\sin' + FONTE[i2 + 4:]
        assert editor['texto_do_editor'](pagina) == esperado_a, editor['texto_do_editor'](pagina)
        a_vivo = recuperar(0)
        print('(a) prévia viva, sem recompilar:', a_vivo)
        assert editor['desatualizada'](editor['documento'](pagina)), 'editar o código não marcou desatualizada'
        # LACUNA conhecida: peças de fórmula não acompanham o código ao vivo; só Recompilar.
        pagina.locator('.painel-latex-recompilar').click()
        editor['esperar'](pagina, lambda: not editor['desatualizada'](editor['documento'](pagina)), 'não terminou de recompilar', 120000)
        pagina.wait_for_timeout(1500)
        a = recuperar(0)
        print('(a) após Recompilar:', a)
        assert list(a.values()) == ['x= cos(t)', 'x= sin(t)'], a
        assert editor['texto_do_editor'](pagina) == esperado_a
        # (b) folha → código: só a segunda (sin→cos) na folha
        antes = editor['texto_do_editor'](pagina)
        doc = editor['documento'](pagina)
        segunda = [b for b in doc['blocks'] if (b['dados'].get('posLatex') or {}).get('origem', {}).get('ordem') == 1]
        alvo = next(b for b in segunda if 'sin' in (pagina.evaluate(
            "(id) => document.querySelector(`#paginas [data-id=\"${id}\"]`)?.textContent", b['id']) or ''))
        editor['editar_na_folha'](pagina, alvo['id'], 'texto', 'sin', 'tan')
        depois = editor['texto_do_editor'](pagina)
        print('ANTES (b):\n' + antes + '\nDEPOIS (b):\n' + depois)
        # Fórmula fragmentada (x, = sin(, t, )): a gravação automática é RECUSADA; o arquivo fica intacto.
        assert depois == antes, depois
        editor['conferir_sem_erros'](pagina)
        print('OK origem-formula: (a) muda só a segunda fórmula; (b) fragmentada é recusada sem tocar o arquivo (BusyTeX real)')
    finally:
        contexto.close()


if __name__ == '__main__':
    with sync_playwright() as pw:
        with pw.chromium.launch(executable_path=editor['CHROME'], args=['--no-sandbox']) as navegador:
            testar(navegador)
