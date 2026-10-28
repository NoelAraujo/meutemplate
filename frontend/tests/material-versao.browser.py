#!/usr/bin/env python3
"""Material do aluno e do professor (Documento → Material), no navegador.

O que este teste cobra:
  1. a versão do professor mostra tudo;
  2. a versão do aluno omite dica/resolução/orientação da FOLHA;
  3. o bloco omitido continua no projeto e na lista, marcado "fora desta versão";
  4. a configuração sobrevive ao F5 (mora em `m.material`, não na sessão);
  5. "somente exercícios" deixa o texto corrido fora e mantém o grupo;
  6. desligar devolve tudo, sem apagar nada.

Roda com o servidor de desenvolvimento do Vite (`/src/*.ts` importável):
    python3 frontend/tests/material-versao.browser.py
"""
import json
import os
import socket
import subprocess
import tempfile
import time
import urllib.request
from pathlib import Path

from playwright.sync_api import sync_playwright

FRONTEND = Path(__file__).resolve().parents[1]

BLOCOS = [
    {'id': 'm-enunciado', 'tipo': 'paragrafo', 'dados': {
        'texto': 'ENUNCIADO do exercício sobre o banquete.',
        '_papel': 'enunciado', '_grupo': 'exercicio-banquete'}},
    {'id': 'm-dica', 'tipo': 'paragrafo', 'dados': {
        'texto': 'DICA que só o professor vê.', '_papel': 'dica', '_grupo': 'exercicio-banquete'}},
    {'id': 'm-resolucao', 'tipo': 'paragrafo', 'dados': {
        'texto': 'RESOLUCAO que só o professor vê.', '_papel': 'resolucao', '_grupo': 'exercicio-banquete'}},
    {'id': 'm-corrido', 'tipo': 'paragrafo', 'dados': {
        'texto': 'TEXTO CORRIDO que não é exercício.'}},
]


def documento(material):
    return {
        'blocks': BLOCOS,
        'literal': False,
        'nocite': False,
        'estilo': {'id': 'artbook', 'versao': 1},
        'metadadosAcademicos': {'material': material},
    }


def abrir_servidor():
    with socket.socket() as sock:
        sock.bind(('127.0.0.1', 0))
        porta = sock.getsockname()[1]
    log = tempfile.TemporaryFile()
    servidor = subprocess.Popen(
        ['node', 'node_modules/vite/bin/vite.js', '--host', '127.0.0.1',
         '--port', str(porta), '--strictPort'], cwd=FRONTEND,
        stdout=log, stderr=subprocess.STDOUT)
    url = f'http://127.0.0.1:{porta}'
    for _ in range(120):
        try:
            urllib.request.urlopen(url, timeout=.3).close()
            return servidor, log, url
        except OSError:
            time.sleep(.1)
    log.seek(0)
    servidor.kill()
    raise RuntimeError(log.read().decode())


def na_folha(page, texto):
    return page.evaluate(
        """(texto) => document.querySelector('#paginas')?.innerText.includes(texto) ?? false""",
        texto)


def escolher(page, item):
    # O popover é remontado pelo Svelte quando o documento é redesenhado; um
    # clique no meio da troca perde o nó. Tenta de novo em vez de falhar.
    for _ in range(3):
        page.click('#abrir-menu-documento')
        try:
            page.click(f'#{item}', timeout=5000)
            break
        except Exception:  # noqa: BLE001 — o nó pode ter sido trocado
            page.wait_for_timeout(300)
    else:
        raise AssertionError(f'não consegui clicar em {item}')
    page.wait_for_timeout(600)


def main():
    servidor, log, url = abrir_servidor()
    resultados = []

    def caso(nome, ok, detalhe=''):
        resultados.append((nome, ok))
        print(f"   {'✅' if ok else '❌'} {nome}{f' — {detalhe}' if detalhe and not ok else ''}")

    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(
                executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'),
                args=['--no-sandbox'], headless=True)
            page = browser.new_page(viewport={'width': 1500, 'height': 1100})
            erros = []
            requisicoes = []
            page.on('pageerror', lambda err: erros.append(str(err)))
            page.on('request', lambda req: requisicoes.append(req.url))
            page.goto(url)
            page.wait_for_function('window.__artbook')

            page.evaluate("""(doc) => {
                localStorage.setItem('artbook-doc-v2', JSON.stringify(doc));
            }""", documento({'versao': 'professor'}))
            page.reload()
            page.wait_for_function('window.__artbook && document.querySelector("#paginas .par")')
            page.wait_for_timeout(400)

            # 1. professor: tudo na folha
            caso('Versão do professor mostra enunciado, dica e resolução',
                 all(na_folha(page, texto) for texto in
                     ('ENUNCIADO', 'DICA', 'RESOLUCAO', 'TEXTO CORRIDO')))
            caso('O menu nasce marcado no professor',
                 page.get_attribute('#material-professor', 'aria-checked') == 'true')

            # 2. aluno: dica e resolução saem
            escolher(page, 'material-aluno')
            caso('Versão do aluno omite a dica', not na_folha(page, 'DICA que só o professor vê'))
            caso('Versão do aluno omite a resolução', not na_folha(page, 'RESOLUCAO que só o professor vê'))
            caso('Versão do aluno mantém o enunciado', na_folha(page, 'ENUNCIADO'))
            caso('O menu passa a marcar o aluno',
                 page.get_attribute('#material-aluno', 'aria-checked') == 'true'
                 and page.get_attribute('#material-professor', 'aria-checked') == 'false')

            # 3. nada apagado: os blocos continuam no projeto e na lista
            guardados = page.evaluate("""() => JSON.parse(localStorage.getItem('artbook-doc-v2')).blocks
                .map((b) => b.dados?._papel || '')""")
            caso('O projeto guarda dica e resolução', guardados.count('dica') == 1
                 and guardados.count('resolucao') == 1, str(guardados))
            lista = page.inner_text('#lista-blocos')
            fora = page.evaluate(
                """() => document.querySelectorAll('#lista-blocos li.bloco-fora-da-versao').length""")
            caso('A lista continua com os blocos omitidos', fora == 2, f'{fora} linha(s) marcada(s)')
            caso('A lista mostra o grupo do exercício', 'exercicio-banquete' in lista)

            # 4. a escolha sobrevive ao F5
            #    Antes: a configuração de CATEGORIAS manda na versão do aluno.
            page.click('#abrir-menu-documento')
            page.click('#material-aluno-resolucao')
            page.wait_for_timeout(700)
            caso('Mostrar a resolução na versão do aluno a devolve à folha',
                 na_folha(page, 'RESOLUCAO que só o professor vê'))
            page.click('#abrir-menu-documento')
            page.click('#material-aluno-resolucao')
            page.wait_for_timeout(700)
            caso('Voltar a ocultar a resolução a tira de novo',
                 not na_folha(page, 'RESOLUCAO que só o professor vê'))

            page.reload()
            page.wait_for_function('window.__artbook && document.querySelector("#paginas .par")')
            page.wait_for_timeout(400)
            caso('A versão do aluno sobrevive ao F5', not na_folha(page, 'RESOLUCAO'))
            caso('O menu continua no aluno', page.get_attribute('#material-aluno', 'aria-checked') == 'true')

            # 5. somente exercícios
            escolher(page, 'material-professor')
            escolher(page, 'material-somente-exercicios')
            caso('Somente exercícios mantém o grupo', na_folha(page, 'ENUNCIADO'))
            caso('Somente exercícios deixa o texto corrido fora',
                 not na_folha(page, 'TEXTO CORRIDO que não é exercício'))

            # 6. desligar devolve o texto corrido
            escolher(page, 'material-somente-exercicios')
            caso('Desligar devolve o texto corrido', na_folha(page, 'TEXTO CORRIDO'))

            # Recorte complementar: o texto permanece, os grupos somem.
            escolher(page, 'material-somente-texto-principal')
            caso('Somente texto principal oculta os exercícios',
                 na_folha(page, 'TEXTO CORRIDO') and not na_folha(page, 'ENUNCIADO'))
            escolher(page, 'material-somente-texto-principal')
            caso('Desligar o recorte devolve o exercício', na_folha(page, 'ENUNCIADO'))

            # 7. o mesmo no LaTeX: a resolução fica comentada, não some
            escolher(page, 'material-aluno')
            tex = page.evaluate("""async () => {
                const st = await import('/src/state.ts');
                const { gerarTeX } = await import('/src/exportar.ts');
                return gerarTeX(st.doc, new Map(), null);
            }""")
            caso('O .tex do aluno não escreve a resolução no corpo',
                 '\\begin{comment}\nRESOLUCAO' in tex or 'RESOLUCAO que só o professor vê.' not in tex.split('\\begin{comment}')[0])
            caso('O .tex do aluno preserva a resolução comentada', 'RESOLUCAO que só o professor vê.' in tex)

            caso('Sem erro de página', not erros, '; '.join(erros[:3]))
            caso('Documento comum não requisita renderer nem CSS CUDA',
                 not any('diagrama-cuda' in url or 'cuda.css' in url for url in requisicoes),
                 str([url for url in requisicoes if 'diagrama-cuda' in url or 'cuda.css' in url]))

            # 8. o exercício é uma UNIDADE: duplicar gera IDs novos e grupo novo
            page.click('#lista-blocos li[data-id="m-enunciado"]')
            page.click('#tab-inspetor')
            page.wait_for_selector('[data-material-acao="grupo-dup"]')
            page.click('[data-material-acao="grupo-dup"]')
            page.wait_for_timeout(700)
            grupos = page.evaluate("""() => JSON.parse(localStorage.getItem('artbook-doc-v2')).blocks
                .map((b) => b.dados?._grupo || '')""")
            caso('Duplicar o exercício cria um grupo novo com as mesmas partes',
                 grupos.count('exercicio-banquete') == 3
                 and grupos.count('exercicio-banquete-copia') == 3, str(grupos))
            ids = page.evaluate("""() => JSON.parse(localStorage.getItem('artbook-doc-v2')).blocks
                .map((b) => b.id)""")
            caso('A cópia tem IDs próprios', len(ids) == len(set(ids)), str(ids))

            # 9. mover o exercício inteiro para baixo troca-o com o vizinho
            #    (clique por JS: a linha pode estar dentro de um grupo recolhido)
            page.evaluate(
                """() => {
                    document.querySelector('#lista-blocos li[data-id="m-enunciado"]')?.click();
                    document.querySelector('#tab-inspetor')?.click();
                }""")
            page.wait_for_timeout(400)
            page.evaluate("""() => document.querySelector('[data-material-acao="grupo-down"]')?.click()""")
            page.wait_for_timeout(700)
            ordem = page.evaluate("""() => JSON.parse(localStorage.getItem('artbook-doc-v2')).blocks
                .map((b) => b.dados?._grupo || '—')""")
            caso('O exercício inteiro desce como uma unidade',
                 ordem[:3] == ['exercicio-banquete-copia'] * 3
                 and ordem[3:6] == ['exercicio-banquete'] * 3, str(ordem))

            # 10. modelo de exercício pela paleta: já nasce marcado e agrupado
            page.click('#tab-inserir')
            page.locator('#paleta button').filter(has_text='Exercício proposto').first.click()
            page.wait_for_timeout(800)
            novo = page.evaluate("""() => {
                const doc = JSON.parse(localStorage.getItem('artbook-doc-v2'));
                const grupos = doc.metadadosAcademicos?.material?.grupos || {};
                const nome = Object.keys(grupos)
                    .find((g) => g.startsWith('exercicio-') && !g.startsWith('exercicio-banquete'));
                const doGrupo = doc.blocks.filter((b) => b.dados?._grupo === nome);
                return {
                    nome,
                    tipo: grupos[nome]?.tipo,
                    papeis: doGrupo.map((b) => b.dados?._papel),
                    respostas: doGrupo.filter((b) => b.tipo === 'espaco-resposta').length,
                    linhasResposta: Number(doGrupo.find((b) => b.tipo === 'espaco-resposta')
                        ?.dados?.linhas || 0),
                };
            }""")
            caso('O modelo insere enunciado, espaço de resposta, dica e resolução marcados',
                 novo['papeis'] == ['enunciado', 'enunciado', 'dica', 'resolucao'], str(novo))
            caso('O modelo reserva as linhas para a resposta no papel',
                 novo['respostas'] == 1 and novo['linhasResposta'] == 6, str(novo))
            caso('O grupo do modelo é registrado como exercício proposto',
                 novo['nome'] and novo['tipo'] == 'proposto', str(novo))
            escolher(page, 'material-aluno')
            caso('A versão do aluno omite dica e resolução do modelo',
                 not na_folha(page, 'Dica para o aluno') and not na_folha(page, 'Resolução do exercício'))
            caso('A versão do aluno mantém o enunciado do modelo',
                 na_folha(page, 'Enunciado do exercício'))
            caso('A versão do aluno mantém o espaço para a resposta no papel',
                 page.evaluate("""() => document.querySelectorAll('#paginas .espaco-resposta').length > 0"""))
            caso('O espaço de resposta imprime o rótulo e as linhas',
                 page.evaluate("""() => {
                     const bloco = [...document.querySelectorAll('#paginas .espaco-resposta')]
                         .find((el) => el.textContent.includes('Resposta'));
                     if (!bloco) return false;
                     const linhas = bloco.querySelector('.linhas');
                     const altura = linhas?.getBoundingClientRect().height || 0;
                     return bloco.style.getPropertyValue('--linhas-resposta').trim() === '6'
                         && altura > 40;  // 6 linhas de 9 mm
                 }"""))

            # 11. ocultar o exercício da impressão sem sair do projeto
            escolher(page, 'material-professor')
            page.evaluate(
                """() => {
                    document.querySelector('#lista-blocos li[data-id="m-enunciado"]')?.click();
                    document.querySelector('#tab-inspetor')?.click();
                }""")
            page.wait_for_timeout(400)
            antes = page.evaluate("""() => document.querySelectorAll('#paginas .par').length""")
            page.evaluate("""() => document.querySelector('[data-material-grupo="ocultoNaImpressao"]')?.click()""")
            page.wait_for_timeout(700)
            depois = page.evaluate("""() => document.querySelectorAll('#paginas .par').length""")
            caso('Ocultar o exercício tira o grupo inteiro da folha', depois == antes - 3,
                 f'{antes} → {depois} parágrafos')
            guardados = page.evaluate("""() => JSON.parse(localStorage.getItem('artbook-doc-v2'))
                .blocks.filter((b) => b.dados?._grupo === 'exercicio-banquete').length""")
            caso('Ocultar não apaga o exercício do projeto', guardados == 3, str(guardados))
            page.evaluate("""() => document.querySelector('[data-material-grupo="ocultoNaImpressao"]')?.click()""")
            page.wait_for_timeout(700)
            caso('Desmarcar devolve o exercício à folha', na_folha(page, 'ENUNCIADO'))
            page.evaluate("""() => document.querySelector('[data-material-grupo="paginaPropria"]')?.click()""")
            page.wait_for_timeout(700)
            paginas = page.evaluate("""() => {
                const paginaDe = (id) => document.querySelector(`#paginas [data-id="${id}"]`)
                    ?.closest('.papel')?.dataset.pagina;
                return [paginaDe('m-enunciado'), paginaDe('m-corrido')];
            }""")
            caso('Começar em página nova separa o exercício do texto principal',
                 paginas[0] and paginas[1] and paginas[0] != paginas[1], str(paginas))
            browser.close()
    finally:
        servidor.kill()
        log.close()

    print('\nResumo:')
    for nome, ok in resultados:
        print(f"  [{'PASSOU' if ok else 'FALHOU'}] {nome}")
    falhas = [nome for nome, ok in resultados if not ok]
    if falhas:
        print(f"\n{len(falhas)} falha(s).")
        raise SystemExit(1)
    print('\nTodos os casos passaram.')


if __name__ == '__main__':
    main()
