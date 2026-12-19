"""BusyTeX real no Vite local. Usa MEUTEMPLATE_TEST_URL e CHROME do teste de arquivos."""
import io
from pathlib import Path
import runpy
import zipfile

from playwright.sync_api import sync_playwright

editor = runpy.run_path(str(Path(__file__).with_name('modo-latex-arquivos.browser.py')))
titulo = 'A long title with words repeated again and again until the last word Part'
fonte = r'''\documentclass{book}
\begin{document}
\part{''' + titulo + r'''}
\chapter*{First \textit{Part} and Part}
More text.
\end{document}
'''


def testar(navegador):
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, 'w', zipfile.ZIP_DEFLATED) as z:
        z.writestr('main.tex', fonte)
    contexto, pagina = editor['abrir_pagina'](navegador)
    try:
        editor['importar'](pagina, 'titulo.zip', buf.getvalue(), 'main.tex', 'compilado')
        editor['alternar_modo'](pagina, True)
        doc = editor['documento'](pagina)
        blocos = [b for b in doc['blocks'] if b['dados'].get('posLatex')]
        inicio = next(b for b in blocos if b['dados'].get('texto', '').startswith('A long title'))
        par = inicio['dados']['posLatex']['par']
        # Um parágrafo é um bloco só; as linhas impressas são suas peças.
        pecas = inicio['dados']['posLatex'].get('pecas') or []
        assert len(pecas) > 1, inicio['dados']['posLatex']
        assert all(p.get('glifos') for p in pecas)
        assert editor['texto_do_editor'](pagina) == fonte
        for antes, depois in [(titulo, 'Colocando um texto aqui'), ('Part} and', 'Etapa')]:
            inicio = editor['texto_do_editor'](pagina).index(antes)
            editor['por_cursor'](pagina, inicio, inicio + len(antes.split('}')[0]))
            pagina.keyboard.type(depois, delay=60)
            pagina.wait_for_timeout(500)
        folha = editor['texto_da_folha'](pagina)
        assert 'Part I' in folha and 'Colocando um texto aqui' in folha and 'last word' not in folha, folha
        assert 'Etapa' in folha and 'and Part' in folha, folha
        # O texto mudou na edição anterior: relê o documento. O primeiro 'Part' que sobrou é o último.
        blocos = [b for b in editor['documento'](pagina)['blocks'] if b['dados'].get('posLatex')]
        final = next(b for b in blocos if b['dados'].get('texto', '').endswith('and Part'))
        editor['editar_na_folha'](pagina, final['id'], 'texto', 'Part', 'Final')
        esperado = fonte.replace(titulo, 'Colocando um texto aqui').replace('Part} and Part', 'Etapa} and Final')
        assert editor['texto_do_editor'](pagina) == esperado, editor['texto_do_editor'](pagina)
        editor['conferir_sem_erros'](pagina)
    finally:
        contexto.close()


if __name__ == '__main__':
    with sync_playwright() as pw:
        with pw.chromium.launch(executable_path=editor['CHROME'], args=['--no-sandbox']) as navegador:
            testar(navegador)
