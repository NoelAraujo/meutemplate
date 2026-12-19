#!/usr/bin/env python3
"""Resiliência da importação LaTeX no navegador real.

Cobre: erro real de LaTeX com retry e segundo import; importação simplificada
escolhida depois do erro; worker que morre no carregamento; cancelamento no
meio da compilação e import seguinte.

Usa o Vite em MEUTEMPLATE_TEST_URL (padrão http://127.0.0.1:5273) com o worker
de compilação interceptado e /api/status respondendo "projetos": false (o
editor usa o armazenamento privado do navegador; não toca em backend nem em
projetos reais).

    python3.14 frontend/tests/importacao-latex-resiliente.browser.py
"""
import io
import json
import os
import zipfile

from playwright.sync_api import sync_playwright

URL = os.environ.get('MEUTEMPLATE_TEST_URL', 'http://127.0.0.1:5273')
CHROME = os.environ.get('CHROME', '/usr/bin/chromium-browser')

PILHA_JS = (
    f'\n    at compilar ({URL.rstrip("/")}/busytex/compilar.js:187:15)'
    f'\n    at async self.onmessage ({URL.rstrip("/")}/busytex/compilar.js:80:5)'
)


def zip_de(tex):
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, 'w', zipfile.ZIP_DEFLATED) as z:
        z.writestr('main.tex', tex)
    return buf.getvalue()


def worker_erro(mensagem):
    return (
        'self.onmessage = function(e) {'
        " self.postMessage({progresso: 'Compilando LaTeX', id: e.data && e.data.id});"
        ' self.postMessage({erro: ' + json.dumps(mensagem) + ', id: e.data && e.data.id});'
        ' };'
    )


def worker_sucesso(texto='Olá do LaTeX'):
    dados = {
        'pages': [{
            'lines': [{'x': 70, 'y': 70, 'size': 10, 'font': 'cmr10', 'text': texto}],
            'figures': [], 'rules': [],
        }],
        'medidas': {
            'papel-w': 595.276, 'papel-h': 841.89, 'm-lat': 70, 'm-topo': 70, 'm-base': 70,
            'mancha-h': 500, 'mancha-w': 455, 'col-texto': 455, 'col-nota': 0, 'gutter': 0,
            'corpo': 10, 'entrelinha': 12, 'parskip': 0, 'recuo': 20, 'nota': 8, 'nota-ent': 9.6,
            'pequeno': 9, 'pequeno-ent': 10.8, 'capitulo': 14, 'capitulo-ent': 16.8,
            'secao': 12, 'secao-ent': 14.4, 'subsecao': 11, 'subsecao-ent': 13.2,
            'titulo': 16, 'titulo-ent': 19.2, 'autor': 11, 'autor-ent': 13.2,
            'data': 11, 'data-ent': 13.2, 'editora': 10, 'editora-ent': 12,
        },
        'fontes': {}, 'cores': {}, 'avisos': [],
    }
    return (
        'self.onmessage = function(e) {'
        " self.postMessage({progresso: 'Compilando LaTeX', id: e.data && e.data.id});"
        ' self.postMessage(Object.assign({id: e.data && e.data.id}, ' + json.dumps(dados) + '));'
        ' };'
    )


WORKER_QUEBRA = "throw new Error('falha simulada no worker');"
WORKER_PENDENTE = (
    'self.onmessage = function(e) {'
    " self.postMessage({progresso: 'Compilando LaTeX', id: e.data && e.data.id});"
    ' };'
)


def abrir_pagina(navegador, roteiro):
    contexto = navegador.new_context(
        viewport={'width': 1440, 'height': 1000}, service_workers='block',
    )
    pagina = contexto.new_page()
    erros = []
    pagina.on('pageerror', lambda erro: erros.append(str(erro)))
    pagina.route(
        '**/api/status',
        lambda route: route.fulfill(
            status=200, content_type='application/json', body='{"projetos": false}',
        ),
    )
    estado = {'requisicoes': 0}

    def servir_worker(route):
        indice = min(estado['requisicoes'], len(roteiro) - 1)
        estado['requisicoes'] += 1
        route.fulfill(status=200, content_type='text/javascript', body=roteiro[indice])

    pagina.route('**/busytex/compilar.js', servir_worker)
    pagina.goto(URL, wait_until='domcontentloaded')
    pagina.wait_for_selector('#ribbon-editor', timeout=30000)
    pagina.wait_for_function(
        '''() => {
          try {
            return JSON.parse(localStorage.getItem('artbook-diagnosticos-v1') || '[]')
              .some((r) => r.evento === 'armazem-do-navegador');
          } catch { return false; }
        }''',
        timeout=30000,
    )
    pagina.wait_for_selector('#paginas .papel', timeout=30000)
    return contexto, pagina, erros, estado


def escolher_zip(pagina, nome, tex):
    pagina.get_by_role('button', name='Arquivo', exact=True).click()
    pagina.wait_for_timeout(250)
    with pagina.expect_file_chooser() as escolha:
        pagina.locator('.ribbon-ferramenta', has_text='Importar projeto LaTeX').click()
    escolha.value.set_files({
        'name': nome, 'mimeType': 'application/zip', 'buffer': zip_de(tex),
    })
    pagina.wait_for_selector('#modal-confirmar', state='visible', timeout=60000)


def consentir_compilar(pagina):
    titulo = pagina.locator('#confirmar-titulo').inner_text()
    assert titulo == 'Compilar projeto LaTeX neste navegador?', titulo
    pagina.locator('#confirmar-botoes button.principal').click()


def esperar_confirmacao(pagina, trecho, timeout=30000):
    pagina.wait_for_function(
        '''(trecho) => {
          const modal = document.getElementById('modal-confirmar');
          const titulo = document.getElementById('confirmar-titulo');
          return !!modal && !modal.hidden && !!titulo
            && titulo.textContent.includes(trecho);
        }''',
        arg=trecho,
        timeout=timeout,
    )


def aguardar_nome(pagina, timeout=30000):
    pagina.wait_for_function(
        '''() => {
          const nomeModal = document.getElementById('modal-nome');
          const nome = !!nomeModal && !nomeModal.hidden;
          const confirmarModal = document.getElementById('modal-confirmar');
          const titulo = document.getElementById('confirmar-titulo');
          const confirmar = !!confirmarModal && !confirmarModal.hidden && !!titulo
            && /não está salvo/.test(titulo.textContent);
          return nome || confirmar;
        }''',
        timeout=timeout,
    )
    if pagina.locator('#modal-confirmar').is_visible():
        pagina.locator('#confirmar-botoes button.principal').click()
    pagina.wait_for_selector('#modal-nome', state='visible', timeout=10000)


def concluir_importacao(pagina, texto_esperado):
    pagina.locator('#nome-confirmar').click()
    pagina.wait_for_function(
        '(texto) => (document.getElementById("paginas")?.innerText || "").includes(texto)',
        arg=texto_esperado,
        timeout=30000,
    )
    pagina.wait_for_selector('#modal-nome', state='hidden', timeout=5000)
    return pagina.locator('#aviso-rapido').inner_text()


def verificar_banner_oculto(pagina):
    assert pagina.evaluate('document.getElementById("erro-modulo")?.hidden') is True


def diagnosticos(pagina, evento=None):
    registros = pagina.evaluate(
        'JSON.parse(localStorage.getItem("artbook-diagnosticos-v1") || "[]")',
    )
    return [r for r in registros if evento is None or r.get('evento') == evento]


def cenario_erro_latex_retry_e_segundo_import(navegador):
    erro = 'Error: ! Undefined control sequence.\nl.7 \\comandoindefinido' + PILHA_JS
    contexto, pagina, erros, estado = abrir_pagina(navegador, [
        worker_erro(erro),
        worker_sucesso('Olá do LaTeX'),
        worker_sucesso('Segundo import'),
    ])
    try:
        documento_antes = pagina.locator('#paginas').inner_text()
        escolher_zip(pagina, 'falha.zip',
                     r'\documentclass{article}\begin{document}Olá mundo \comandoindefinido\end{document}')
        consentir_compilar(pagina)
        esperar_confirmacao(pagina, 'não conseguiu compilar')
        texto = pagina.locator('#confirmar-texto').inner_text()
        assert 'Falha ao extrair o CSS' not in texto
        assert '\\comandoindefinido' in texto and 'linha 7' in texto, texto
        assert 'Detalhe técnico' in texto
        assert 'at compilar' not in texto and 'busytex/compilar.js' not in texto
        botoes = pagina.locator('#confirmar-botoes button').all_inner_texts()
        assert botoes == ['cancelar', 'importar simplificado', 'tentar novamente'], botoes
        assert pagina.locator('#paginas').inner_text() == documento_antes, 'o documento aberto mudou'
        verificar_banner_oculto(pagina)
        falha = diagnosticos(pagina, 'falha-compilacao')[-1]
        assert falha['tipo'] == 'latex' and falha.get('subtipo') == 'comando', falha
        pagina.get_by_role('button', name='tentar novamente').click()
        aguardar_nome(pagina)
        assert estado['requisicoes'] >= 2
        tostada = concluir_importacao(pagina, 'Olá do LaTeX')
        assert 'sem compilar' not in tostada, tostada
        verificar_banner_oculto(pagina)

        escolher_zip(pagina, 'segundo.zip', r'\documentclass{article}\begin{document}Oi\end{document}')
        consentir_compilar(pagina)
        aguardar_nome(pagina)
        concluir_importacao(pagina, 'Segundo import')
        assert estado['requisicoes'] >= 3
        verificar_banner_oculto(pagina)
        assert not erros, erros
        print('OK: erro real de LaTeX → tentar novamente → import; segundo import funciona')
    finally:
        contexto.close()


def cenario_fallback_simplificado(navegador):
    erro = 'Error: ! LaTeX Error: File ' + chr(96) + "naoexiste.sty' not found." + PILHA_JS
    contexto, pagina, erros, estado = abrir_pagina(navegador, [
        worker_erro(erro),
        worker_sucesso('Depois do fallback'),
    ])
    try:
        escolher_zip(pagina, 'fallback.zip',
                     r'\documentclass{article}\usepackage{naoexiste}\begin{document}Texto simples do fallback.\end{document}')
        consentir_compilar(pagina)
        esperar_confirmacao(pagina, 'não conseguiu compilar')
        texto = pagina.locator('#confirmar-texto').inner_text()
        assert 'naoexiste.sty' in texto, texto
        assert 'Falha ao extrair o CSS' not in texto
        assert pagina.locator('#confirmar-botoes button.principal').inner_text() == 'importar simplificado'
        pagina.get_by_role('button', name='importar simplificado').click()
        aguardar_nome(pagina)
        assert pagina.locator('#nome-campo').input_value() == 'fallback'
        tostada = concluir_importacao(pagina, 'Texto simples do fallback')
        assert 'importado sem compilar o LaTeX' in tostada, tostada
        verificar_banner_oculto(pagina)
        simplificada = diagnosticos(pagina, 'importacao-simplificada')[-1]
        assert simplificada['motivo'] == 'latex', simplificada

        escolher_zip(pagina, 'depois.zip', r'\documentclass{article}\begin{document}Oi\end{document}')
        consentir_compilar(pagina)
        aguardar_nome(pagina)
        concluir_importacao(pagina, 'Depois do fallback')
        assert estado['requisicoes'] >= 2
        verificar_banner_oculto(pagina)
        assert not erros, erros
        print('OK: falha mostra erro real; fallback simplificado é escolha explícita; próximo import compila')
    finally:
        contexto.close()


def cenario_worker_morre(navegador):
    contexto, pagina, erros, estado = abrir_pagina(navegador, [
        WORKER_QUEBRA,
        worker_sucesso('Recuperado do worker'),
    ])
    try:
        escolher_zip(pagina, 'worker-morre.zip',
                     r'\documentclass{article}\begin{document}Oi\end{document}')
        consentir_compilar(pagina)
        esperar_confirmacao(pagina, 'não carregou')
        verificar_banner_oculto(pagina)
        texto = pagina.locator('#confirmar-texto').inner_text()
        assert 'Detalhe técnico' in texto and 'falha simulada no worker' in texto
        assert 'at ' not in texto
        assert pagina.locator('#confirmar-botoes button.principal').inner_text() == 'tentar novamente'
        pagina.get_by_role('button', name='tentar novamente').click()
        aguardar_nome(pagina)
        concluir_importacao(pagina, 'Recuperado do worker')
        assert estado['requisicoes'] >= 2
        verificar_banner_oculto(pagina)
        assert not erros, erros
        print('OK: worker que morre não acende o banner global e o retry funciona')
    finally:
        contexto.close()


def cenario_cancelamento(navegador):
    contexto, pagina, erros, estado = abrir_pagina(navegador, [
        WORKER_PENDENTE,
        worker_sucesso('Depois do cancelamento'),
    ])
    try:
        escolher_zip(pagina, 'cancelar.zip',
                     r'\documentclass{article}\begin{document}Oi\end{document}')
        consentir_compilar(pagina)
        pagina.wait_for_function(
            "() => document.getElementById('importacao-progresso-etapa').textContent.includes('Compilando LaTeX')",
            timeout=15000,
        )
        pagina.locator('#importacao-progresso-cancelar').click()
        pagina.wait_for_selector('#modal-importacao-progresso', state='hidden', timeout=5000)
        pagina.wait_for_timeout(300)
        visiveis = pagina.evaluate(
            '() => [...document.querySelectorAll(".modal")].filter((m) => !m.hidden).map((m) => m.id)',
        )
        assert visiveis == [], visiveis
        verificar_banner_oculto(pagina)
        assert diagnosticos(pagina, 'compilacao-cancelada'), 'cancelamento não registrou diagnóstico'
        assert not diagnosticos(pagina, 'falha-compilacao')

        escolher_zip(pagina, 'depois.zip', r'\documentclass{article}\begin{document}Oi\end{document}')
        consentir_compilar(pagina)
        aguardar_nome(pagina)
        concluir_importacao(pagina, 'Depois do cancelamento')
        assert estado['requisicoes'] >= 2
        verificar_banner_oculto(pagina)
        assert not erros, erros
        print('OK: cancelamento fecha a janela, libera a sessão e o import seguinte funciona')
    finally:
        contexto.close()


def main():
    with sync_playwright() as p:
        navegador = p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
        try:
            cenario_erro_latex_retry_e_segundo_import(navegador)
            cenario_fallback_simplificado(navegador)
            cenario_worker_morre(navegador)
            cenario_cancelamento(navegador)
        finally:
            navegador.close()


if __name__ == '__main__':
    main()
