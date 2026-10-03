#!/usr/bin/env python3
"""Audita edições reais de todos os blocos em dois perfis isolados.

Usa salas e servidores próprios; não altera os projetos nem a sala do usuário.
Registra campos de folha/inspetor e verifica aplicação remota sem eco.
"""
import importlib.util
import json
from pathlib import Path
import sys

from playwright.sync_api import sync_playwright

RAIZ = Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location('cola_harness', Path(__file__).with_name('cola-navegador.py'))
h = importlib.util.module_from_spec(spec)
spec.loader.exec_module(h)

RELATORIO = RAIZ / 'testes/cola/auditoria-campos.json'


def auditar(browser, porta, sinalizacao, perfil):
    contextos = [browser.new_context(), browser.new_context()]
    a, b = [c.new_page() for c in contextos]
    resultados = []
    erros = []
    for pagina in (a, b):
        pagina.set_default_timeout(5000)
        pagina.on('pageerror', lambda erro: erros.append(str(erro)))
    try:
        a.goto(f'http://127.0.0.1:{porta}/app.html', wait_until='domcontentloaded')
        a.wait_for_function("() => document.querySelector('#status').classList.contains('status-ok')")
        catalogo = a.evaluate("""async perfil => {
          const {blocks} = await import('/src/blocks/registry.js');
          const st = await import('/src/state.js');
          const blocos = Object.entries(blocks).map(([tipo, def]) => ({
            id: 'auditoria-' + tipo, tipo, dados: structuredClone(def.defaults),
          }));
          for (const b of blocos) {
            if ('credito' in b.dados) b.dados.credito='Crédito original';
            for (const linha of b.dados.linhas || []) if(linha.figura)linha.figura.credito='Crédito original';
          }
          const pre = blocos.find(b => b.tipo === 'pretextuais-ita');
          pre.dados.titulo = 'Título original'; pre.dados.autores = ['Autor original'];
          st.carregarDocumento({blocks:blocos, estilo:{id:perfil,versao:1}});
          st.salvar();
          return blocos.map(b => ({id:b.id,tipo:b.tipo,campos:Object.keys(b.dados)}));
        }""", perfil)
        a.reload(wait_until='domcontentloaded')
        a.wait_for_function("() => document.querySelector('#status').classList.contains('status-ok')")
        convite = a.evaluate('url => window.__artbookCollab.criarSala(url)', sinalizacao)
        b.goto(convite['link'], wait_until='domcontentloaded')
        for pagina in (a, b):
            pagina.wait_for_function('() => window.__artbookCollab?.estado().editavel === true')
            pagina.evaluate("async () => { window.__estadoAuditoria = await import('/src/state.js'); }")
        a.evaluate("""() => {window.__inputsAuditoria=[];
          document.addEventListener('input', e => {
            window.__inputsAuditoria.push({key:e.target.dataset.key,campo:e.target.dataset.campo,
              selecao:window.__estadoAuditoria.selecao,conectado:e.target.isConnected});
          }, true);
        }""")

        def ler_local(id_bloco, campo):
            return a.evaluate("([id,campo]) => window.__estadoAuditoria.blocoPorId(id).dados[campo]", [id_bloco, campo.split('.')[0]])

        def verificar(id_bloco, campo, via, anterior):
            raiz = campo.split('.')[0]
            esperado = ler_local(id_bloco, campo)
            if esperado == anterior:
                diagnostico = a.evaluate("() => ({selecao:window.__estadoAuditoria.selecao,active:document.activeElement?.outerHTML?.slice(0,200),inputs:window.__inputsAuditoria.slice(-15)})")
                raise AssertionError(f'edição não chegou ao estado local: {id_bloco}/{campo}/{via}; antes={anterior!r}; depois={esperado!r}; diagnóstico={diagnostico!r}')
            b.wait_for_function("""([id,campo,valor]) => JSON.stringify(
              window.__estadoAuditoria.blocoPorId(id)?.dados[campo]) === JSON.stringify(valor)
            """, arg=[id_bloco, raiz, esperado])
            resultados.append({'perfil':perfil, 'tipo':id_bloco.removeprefix('auditoria-'), 'campo':campo,
                               'via':via, 'resultado':'passou'})
            h.registrar_log('auditoria-campos', 'campo-sincronizado', bloco=id_bloco, campo=campo, via=via)

        def testar_inspetor(id_bloco):
            controles = a.locator('#inspetor input[data-key], #inspetor textarea[data-key], #inspetor select[data-key]')
            chaves = controles.evaluate_all('els => [...new Set(els.filter(e=>!e.disabled).map(e=>e.dataset.key))]')
            for indice, campo in enumerate(chaves):
                controle = a.locator(f'#inspetor [data-key="{campo}"]').first
                controle.evaluate("el => { for(let p=el.parentElement;p;p=p.parentElement) if(p.tagName==='DETAILS')p.open=true; }")
                tipo = controle.evaluate("el => ({tag:el.tagName,type:el.type,value:el.value, options:el.options?[...el.options].map(o=>o.value):[]})")
                if tipo['type'] == 'file':
                    continue  # Upload/binários têm o teste dedicado de figuras P2P.
                anterior = ler_local(id_bloco, campo)
                if tipo['type'] == 'checkbox':
                    controle.set_checked(not controle.is_checked())
                elif tipo['tag'] == 'SELECT':
                    opcoes = [op for op in tipo['options'] if op != tipo['value']]
                    if not opcoes:
                        continue
                    controle.select_option(opcoes[0])
                else:
                    valor = '50' if campo.endswith('figuraLargura') else '3' if campo in ('vao','numero') else 'x+2' if campo == 'latex' else f'INSPECTOR_{indice}'
                    if campo == 'bibtex':
                        valor = '@book{auditoria2026,author={Ana},title={Livro auditado},year={2026}}'
                    controle.fill(valor)
                verificar(id_bloco, campo, 'inspetor', anterior)


        for bloco in catalogo:
            id_bloco = bloco['id']
            base = f'#paginas [data-id="{id_bloco}"][data-campo][contenteditable="true"]'
            campos = a.locator(base).evaluate_all('els => [...new Set(els.map(e=>e.dataset.campo))]')
            for indice, campo in enumerate(campos):
                seletor = f'{base}[data-campo="{campo}"]'
                valor = '2' if campo == 'numero' else f'SYNC_{bloco["tipo"]}_{indice}'
                anterior = ler_local(id_bloco, campo)
                a.locator(seletor).first.fill(valor)
                verificar(id_bloco, campo, 'folha', anterior)
                if campo != 'tabela':
                    b.wait_for_function("""([id,campo,valor]) => [...document.querySelectorAll(
                        '#paginas [data-id][data-campo]')].filter(e=>e.dataset.id===id &&
                        e.dataset.campo===campo).some(e=>e.textContent.includes(valor))
                    """, arg=[id_bloco, campo, valor])

            if bloco['tipo'] == 'equacao':
                anterior = ler_local(id_bloco, 'latex')
                a.locator(f'#paginas [data-id="{id_bloco}"][data-tex]').first.click(position={'x':35,'y':10})
                a.locator('#mat-campo').evaluate("el => { el.value='x+2'; el.dispatchEvent(new Event('input',{bubbles:true})); }")
                a.locator('#mat-concluir').click()
                verificar(id_bloco, 'latex', 'mathlive', anterior)

            # O clique no item aciona o mesmo seletor de blocos usado pela UI.
            item = a.locator(f'li[data-id="{id_bloco}"] > .rot').first
            item.evaluate("el => { for(let p=el.parentElement;p;p=p.parentElement) if(p.tagName==='DETAILS')p.open=true; }")
            item.click()
            testar_inspetor(id_bloco)
            colunas = a.locator('#inspetor button[data-coluna]').evaluate_all('els=>els.map(e=>e.dataset.coluna)')
            for coluna in colunas:
                controle = a.locator(f'#inspetor button[data-coluna="{coluna}"]')
                controle.evaluate("el => { for(let p=el.parentElement;p;p=p.parentElement) if(p.tagName==='DETAILS')p.open=true; }")
                controle.click()
                a.wait_for_function('([id,coluna])=>window.__estadoAuditoria.blocoPorId(id).coluna===coluna', arg=[id_bloco,coluna])
                b.wait_for_function('([id,coluna])=>window.__estadoAuditoria.blocoPorId(id).coluna===coluna', arg=[id_bloco,coluna])
                resultados.append({'perfil':perfil,'tipo':bloco['tipo'],'campo':'coluna',
                                   'via':'inspetor-coluna','resultado':'passou'})

            if bloco['tipo'] == 'prancha':
                for celula, campo in [('figura','legendaFigura'),('codigo','codigo')]:
                    a.locator(f'#paginas [data-id="{id_bloco}"][data-campo="linhas.l0.{celula}.{campo}"]').first.click(position={'x':10,'y':10})
                    a.wait_for_function("prefixo => !!document.querySelector('#inspetor [data-key^=\"'+prefixo+'\"]')", arg=f'linhas.l0.{celula}.')
                    testar_inspetor(id_bloco)

            if bloco['tipo'] == 'tabela':
                celulas = a.locator(f'#paginas [data-id="{id_bloco}"][data-tabela-celula]').evaluate_all(
                    'els => els.map(e=>[e.dataset.tabelaLinha,e.dataset.tabelaColuna])')
                for linha, coluna in celulas:
                    anterior = ler_local(id_bloco, 'tabela')
                    a.locator(f'#paginas [data-id="{id_bloco}"][data-tabela-linha="{linha}"][data-tabela-coluna="{coluna}"]').first.fill(f'CELULA_{linha}_{coluna}')
                    verificar(id_bloco, 'tabela', f'celula-{linha}-{coluna}', anterior)
                for acao in ('adicionar-linha','adicionar-coluna','remover-coluna','remover-linha'):
                    anterior = ler_local(id_bloco, 'tabela')
                    controle = a.locator(f'#paginas .tabela[data-id="{id_bloco}"] [data-tabela-act="{acao}"]').first
                    if perfil == 'artbook':
                        # A barra pode sobrepor a página vizinha; testa o listener de dados.
                        controle.dispatch_event('click')
                    else:
                        controle.click()
                    verificar(id_bloco, 'tabela', acao + ('-evento-dom' if perfil == 'artbook' else ''), anterior)

        if perfil == 'artbook':
            id_bloco = 'auditoria-prancha'
            a.locator(f'li[data-id="{id_bloco}"] > .rot').first.click()
            modelos = a.locator('#inspetor button[data-modelo]').evaluate_all('els=>els.map(e=>e.dataset.modelo)')
            for modelo in modelos:
                anterior = ler_local(id_bloco, 'modelo')
                if anterior == modelo:
                    continue
                botao = a.locator(f'#inspetor button[data-modelo="{modelo}"]')
                botao.evaluate("el => { for(let p=el.parentElement;p;p=p.parentElement) if(p.tagName==='DETAILS')p.open=true; }")
                botao.click()
                verificar(id_bloco, 'modelo', 'modelo-prancha', anterior)
            a.locator('#inspetor button[data-modelo="grade-2x2"]').click()
            b.wait_for_function('()=>window.__estadoAuditoria.blocoPorId("auditoria-prancha").dados.modelo==="grade-2x2"')
            # As opções específicas de mockup aparecem depois da troca.
            testar_inspetor(id_bloco)

        if perfil == 'tg-ita':
            id_bloco = 'auditoria-pretextuais-ita'
            anterior = ler_local(id_bloco, 'autores')
            a.locator(f'[data-id="{id_bloco}"][data-pretextual-act="adicionar-autor"]').click()
            verificar(id_bloco, 'autores', 'adicionar-autor', anterior)
            anterior = ler_local(id_bloco, 'autores')
            a.locator(f'#paginas [data-id="{id_bloco}"][data-campo="autores.1"]').first.fill('Segundo aluno')
            verificar(id_bloco, 'autores.1', 'folha', anterior)
            anterior = ler_local(id_bloco, 'autores')
            a.locator(f'[data-id="{id_bloco}"][data-pretextual-act="remover-autor"][data-autor-indice="1"]').click()
            verificar(id_bloco, 'autores', 'remover-autor', anterior)
            # Testa também o sentido convidado → criador pela folha de rosto.
            titulo = 'Título editado pelo convidado'
            b.locator(f'#paginas [data-id="{id_bloco}"][data-campo="titulo"]').nth(1).fill(titulo)
            a.wait_for_function('titulo=>window.__estadoAuditoria.blocoPorId("auditoria-pretextuais-ita").dados.titulo===titulo', arg=titulo)
            resultados.append({'perfil':perfil,'tipo':'pretextuais-ita','campo':'titulo',
                               'via':'convidado-folha-de-rosto','resultado':'passou'})

        # Mesmo campo espelhado na capa, rosto e aprovação tem o mesmo texto.
        if perfil == 'tg-ita':
            b.wait_for_function("""() => {const els=[...document.querySelectorAll(
              '[data-id="auditoria-pretextuais-ita"][data-campo="titulo"]')];
              return els.length>1 && new Set(els.map(e=>e.textContent)).size===1;}
            """)
        # Recarregar o host mantém o convite, os campos compostos e os textos.
        antes = a.evaluate('() => window.__estadoAuditoria.doc.blocks')
        a.reload(wait_until='domcontentloaded')
        a.wait_for_function('() => window.__artbookCollab?.estado().editavel === true')
        a.evaluate("async () => { window.__estadoAuditoria = await import('/src/state.js'); }")
        a.wait_for_function('blocos => JSON.stringify(window.__estadoAuditoria.doc.blocks) === JSON.stringify(blocos)', arg=antes)
        if erros:
            raise AssertionError(f'erros JavaScript: {erros!r}')
        return catalogo, resultados, erros
    finally:
        for contexto in contextos:
            contexto.close()


def main():
    h.preparar_pagina()
    porta = h.porta_livre(8800, {8765})
    porta_sig = h.porta_livre(9100, {8765, porta})
    servidor = h.subir_servidor_arquivos(porta)
    sinalizador = h.subir_sinalizador(porta_sig)
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(executable_path=h.CHROME, args=['--no-sandbox'])
            try:
                resultados, erros = [], []
                for perfil in ('tg-ita','artbook'):
                    catalogo, edicoes, erros_perfil = auditar(browser, porta, f'ws://127.0.0.1:{porta_sig}', perfil)
                    resultados.extend(edicoes)
                    erros.extend(erros_perfil)
                    print(f'{perfil}: {len(edicoes)} edições sincronizadas; reabertura passou.', flush=True)
                RELATORIO.parent.mkdir(parents=True, exist_ok=True)
                RELATORIO.write_text(json.dumps({'blocos':catalogo,'edicoes':resultados,
                    'errosJavaScript':erros,'reabertura':'passou'}, ensure_ascii=False, indent=2)+'\n')
                print(f'{len(catalogo)} tipos de bloco; {len(resultados)} edições reais sincronizadas; reabertura passou.')
                print(f'Relatório: {RELATORIO.relative_to(RAIZ)}')
            finally:
                browser.close()
    finally:
        for processo in (servidor, sinalizador):
            processo.terminate()
            try: processo.wait(timeout=3)
            except Exception: processo.kill()
    return 0


if __name__ == '__main__':
    sys.exit(main())
