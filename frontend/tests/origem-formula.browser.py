"""Clicar numa fórmula da página compilada, editar o LaTeX dela e gravar no lugar exato do `.tex`.

BusyTeX real e classe Tufte: a legenda da `marginfigure` ocupa várias linhas e fecha numa linha depois
das fórmulas, caso em que a linha do SyncTeX não dizia qual delas era. Há também duas fórmulas iguais.
Usa MEUTEMPLATE_TEST_URL (Vite).
"""
import io
from pathlib import Path
import runpy
import sys
import zipfile

from playwright.sync_api import sync_playwright

editor = runpy.run_path(str(Path(__file__).with_name('modo-latex-arquivos.browser.py')))
FONTE = r'''\documentclass{tufte-book}
\usepackage{amsmath}
\begin{document}
\listoffigures
\chapter{Um}
Texto com $a+b$ e de novo $a+b$ no fim.
\begin{marginfigure}
  \rule{20mm}{10mm}
  \caption{A hélice é dada por
    $x = \cos(2\pi z)$, $y = \sin(2\pi z)$ e $z = [0, 2.7]$.
    A figura fecha aqui.}
\end{marginfigure}
\begin{align}
  p &= q \\
  s &= t
\end{align}
\end{document}
'''
PASTA = Path(sys.argv[1]) if len(sys.argv) > 1 else None


def formulas(pagina):
    """Cada aparição de fórmula na folha: chave, texto e se é de um bloco gerado (lista de figuras)."""
    return pagina.evaluate("""() => {
      const o = new Map();
      for (const el of document.querySelectorAll('#paginas [data-formula-latex]')) {
        const k = el.dataset.formulaLatex;
        const v = o.get(k) ?? { chave: k, texto: '', gerado: !!el.closest('[data-gerado-latex]') };
        v.texto += el.querySelector('[data-tex]')?.dataset.tex ?? el.textContent;
        o.set(k, v);
      }
      return [...o.values()].map((v) => ({ ...v, texto: v.texto.replace(/\\s+/g, '') }));
    }""")


def abrir(pagina, texto, n=0):
    alvo = [f for f in formulas(pagina) if f['texto'] == texto and not f['gerado']][n]
    el = pagina.locator(f'#paginas [data-formula-latex="{alvo["chave"]}"]').first
    el.scroll_into_view_if_needed()
    el.click()
    pagina.wait_for_selector('#mat-painel', state='visible', timeout=8000)
    pagina.wait_for_timeout(300)
    return pagina.evaluate("() => document.getElementById('mat-campo').value")


def trocar(pagina, velho, novo):
    pagina.evaluate("""([a, b]) => { const c = document.getElementById('mat-campo');
      c.value = c.value.replace(a, b); c.dispatchEvent(new Event('input')); }""", [velho, novo])
    pagina.locator('#mat-concluir').click()
    pagina.wait_for_timeout(900)


def foto(pagina, nome):
    if PASTA:
        pagina.screenshot(path=str(PASTA / f'{nome}.png'))


def testar(navegador):
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, 'w', zipfile.ZIP_DEFLATED) as z:
        z.writestr('main.tex', FONTE)
    contexto, pagina = editor['abrir_pagina'](navegador)
    codigo = lambda: editor['texto_do_editor'](pagina)
    try:
        editor['importar'](pagina, 'formula.zip', buf.getvalue(), 'main.tex', 'compilado')
        editor['esperar'](pagina, lambda: 'hélice' in editor['texto_da_folha'](pagina), 'folha não veio', 60000)
        editor['alternar_modo'](pagina, True)
        assert codigo() == FONTE
        print('fórmulas:', [(f['texto'], f['gerado']) for f in formulas(pagina)])

        # 1. A fórmula da legenda na margem abre com o LaTeX original e grava só nela.
        aberto = abrir(pagina, 'x=cos(2πz)')
        print('editor abriu com:', aberto)
        assert aberto.replace(' ', '') == r'x=\cos(2\pi z)'.replace(' ', ''), aberto
        foto(pagina, 'aberta')
        trocar(pagina, r'\cos', r'\tan')
        novo = codigo()
        linhas = [(a, b) for a, b in zip(FONTE.split('\n'), novo.split('\n')) if a != b]
        print('mudou no .tex:', linhas)
        assert len(linhas) == 1 and r'\tan' in linhas[0][1] and linhas[0][1].endswith(r'$, $y = \sin(2\pi z)$ e $z = [0, 2.7]$.'), linhas
        na_folha = [f for f in formulas(pagina) if r'\tan' in f['texto']]
        assert len(na_folha) == 2 and any(f['gerado'] for f in na_folha), 'a legenda e a lista de figuras acompanham'
        foto(pagina, 'gravada')

        # 2. A vizinha, depois do deslocamento, e a mesma fórmula outra vez, já redesenhada.
        assert r'\sin' in abrir(pagina, 'y=sin(2πz)')
        trocar(pagina, r'\sin', r'\cot')
        assert r'$, $y' in codigo() and r'\cot' in codigo() and codigo().count(r'\tan') == 1
        alvo = next(f for f in formulas(pagina) if r'\tan' in f['texto'] and not f['gerado'])
        assert r'\tan' in abrir(pagina, alvo['texto'])
        trocar(pagina, r'\tan', r'\sec')
        assert r'\sec' in codigo() and r'\tan' not in codigo()

        # 3. Duas iguais: muda só a segunda. Cancelar não grava.
        abrir(pagina, 'a+b', 1)
        trocar(pagina, 'a+b', 'a-b')
        assert 'Texto com $a+b$ e de novo $a-b$ no fim.' in codigo(), codigo()
        antes = codigo()
        abrir(pagina, 'a+b')
        pagina.evaluate("() => { const c = document.getElementById('mat-campo'); c.value = 'zzz'; c.dispatchEvent(new Event('input')); }")
        pagina.locator('#mat-cancelar').click()
        pagina.wait_for_timeout(400)
        assert codigo() == antes

        # 4. Texto da folha antes da fórmula: o lugar dela anda junto.
        bloco = next(b for b in editor['documento'](pagina)['blocks'] if 'Texto com' in str(b['dados'].get('texto')))
        editor['editar_na_folha'](pagina, bloco['id'], 'texto', 'Texto', 'Prosa comprida')
        assert 'Prosa comprida com $a+b$ e de novo $a-b$' in codigo(), codigo()
        abrir(pagina, 'a+b')
        trocar(pagina, 'a+b', 'a+c')
        assert 'Prosa comprida com $a+c$ e de novo $a-b$' in codigo(), codigo()

        # 5. Equação alinhada.
        aberto = abrir(pagina, 'p=qs=t')
        print('alinhada abriu com:', aberto)
        trocar(pagina, 'q', 'r')
        print(codigo()[codigo().index(r'\begin{align}'):])
        assert r'\begin{aligned}' not in codigo() and codigo().count(r'\begin{align}') == 1
        foto(pagina, 'alinhada')

        # 6. Desfazer devolve o código e a folha; a fórmula continua editável.
        antes = codigo()
        abrir(pagina, 'a+c' if any(f['texto'] == 'a+c' for f in formulas(pagina)) else 'a+b')
        trocar(pagina, 'a+c', 'a+k')
        assert '$a+k$' in codigo()
        pagina.evaluate('() => document.activeElement?.blur()')
        pagina.locator('#desfazer, [aria-label="Desfazer"], [title^="Desfazer"]').first.click()
        pagina.wait_for_timeout(900)
        assert codigo() == antes, codigo()
        assert any(f['texto'] == 'a+c' for f in formulas(pagina))

        # 7. Apagar um pedaço da fórmula como texto não mexe no .tex: a folha volta ao que era.
        pagina.evaluate('''() => {
          const el = [...document.querySelectorAll('#paginas [data-formula-latex]')].find((e) => !e.closest('[data-gerado-latex]') && e.textContent.includes('0,2.7'));
          const p = el.closest('[contenteditable="true"]');
          p.focus(); el.remove(); p.dispatchEvent(new InputEvent('input', { bubbles: true }));
        }''')
        pagina.wait_for_timeout(300)
        pagina.evaluate('() => document.activeElement?.blur()')
        pagina.wait_for_timeout(900)
        assert codigo() == antes, codigo()
        assert any(f['texto'] == 'z=[0,2.7]' and not f['gerado'] for f in formulas(pagina)), formulas(pagina)

        # 8. Digitar no código continua chegando à folha; recompilar confere com o que foi gravado.
        i = codigo().index(r'\sec')
        editor['por_cursor'](pagina, i, i + 4)
        pagina.keyboard.type(r'\cos', delay=40)
        pagina.wait_for_timeout(900)
        assert sum(r'\cos' in f['texto'] for f in formulas(pagina)) == 2, formulas(pagina)
        pagina.locator('.painel-latex-recompilar').click()
        editor['esperar'](pagina, lambda: not editor['desatualizada'](editor['documento'](pagina)), 'não recompilou', 60000)
        pagina.wait_for_timeout(1200)
        final = [f['texto'] for f in formulas(pagina) if not f['gerado']]
        print('após recompilar:', final)
        assert {'x=cos(2πz)', 'y=cot(2πz)', 'a+c', 'a−b', 'p=rs=t'} <= set(final), final
        foto(pagina, 'recompilada')
        editor['conferir_sem_erros'](pagina)
        print('OK origem-formula')
    finally:
        foto(pagina, 'fim')
        contexto.close()


if __name__ == '__main__':
    with sync_playwright() as pw:
        with pw.chromium.launch(executable_path=editor['CHROME'], args=['--no-sandbox']) as navegador:
            testar(navegador)
