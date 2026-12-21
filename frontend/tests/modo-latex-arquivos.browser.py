#!/usr/bin/env python3
"""Modo LaTeX com arquivos de verdade: árvore, editor sem marcas e as duas direções.

Cenários (sem argumento, roda todos):
  nativo      projeto de exemplo escrito no editor
  unip, ucd, tufte
              importação simplificada do ZIP real (pulada se o ZIP não existir)
  compilado   páginas posicionais, com o worker de compilação simulado

Todos conferem que nenhum `pageerror` acontece e que o painel esquerdo recolhe
ao ligar o modo e volta ao desligar.

Usa o Vite em MEUTEMPLATE_TEST_URL (padrão http://127.0.0.1:5273). Com
CAPTURAS=<pasta>, grava um PNG de cada etapa. ZIPS troca a pasta dos ZIPs.

    python3.14 frontend/tests/modo-latex-arquivos.browser.py nativo ucd
"""
import io
import json
import os
from pathlib import Path
import re
import sys
import traceback
import zipfile

from playwright.sync_api import sync_playwright

URL = os.environ.get('MEUTEMPLATE_TEST_URL', 'http://127.0.0.1:5273')
CHROME = os.environ.get('CHROME', '/usr/bin/chromium-browser')
CAPTURAS = os.environ.get('CAPTURAS')
ZIPS = Path(os.environ.get('ZIPS', '/home/nuwell/Downloads'))

PROJETOS = {
    'unip': ('Modelo_Unip_v2.zip', 'UNIP.tex'),
    'ucd': ('UCD_PhD_Thesis_Template.zip', 'UCDThesis.tex'),
    'tufte': ('A_Tufte_Style_Book_with_VDQI_Title_and_Contents_Page.zip', 'main.tex'),
}

MEDIDAS = {
    'papel-w': 595.276, 'papel-h': 841.89, 'm-lat': 70, 'm-topo': 70, 'm-base': 70,
    'mancha-h': 500, 'mancha-w': 455, 'col-texto': 455, 'col-nota': 0, 'gutter': 0,
    'corpo': 10, 'entrelinha': 12, 'parskip': 0, 'recuo': 20, 'nota': 8, 'nota-ent': 9.6,
    'pequeno': 9, 'pequeno-ent': 10.8, 'capitulo': 14, 'capitulo-ent': 16.8,
    'secao': 12, 'secao-ent': 14.4, 'subsecao': 11, 'subsecao-ent': 13.2,
    'titulo': 16, 'titulo-ent': 19.2, 'autor': 11, 'autor-ent': 13.2,
    'data': 11, 'data-ent': 13.2, 'editora': 10, 'editora-ent': 12,
}

# O CodeMirror só desenha as linhas visíveis; o texto inteiro vem da EditorView.
VISTA = '''() => {
  const c = document.querySelector('.painel-latex-editor .cm-content');
  const no = c?.cmTile ?? c?.cmView;
  const vista = no?.root?.view ?? no?.rootView?.view ?? no?.view;
  if (!vista) throw new Error('EditorView não encontrada');
  return vista;
}'''


# --- página ------------------------------------------------------------------

def abrir_pagina(navegador, workers=None):
    contexto = navegador.new_context(
        viewport={'width': 1500, 'height': 1000}, service_workers='block', accept_downloads=True,
    )
    pagina = contexto.new_page()
    pagina.erros = []
    pagina.on('pageerror', lambda erro: pagina.erros.append(str(erro)))
    pagina.on('dialog', lambda dialogo: dialogo.accept())
    pagina.route('**/api/status', lambda rota: rota.fulfill(
        status=200, content_type='application/json', body='{"projetos": false}'))
    if workers:
        fila = list(workers)

        def servir(rota):
            corpo = fila.pop(0) if len(fila) > 1 else fila[0]
            rota.fulfill(status=200, content_type='text/javascript', body=corpo,
                         headers={'Cache-Control': 'no-store'})
        pagina.route('**/busytex/compilar.js*', servir)
    pagina.goto(URL, wait_until='domcontentloaded')
    aguardar_editor(pagina)
    return contexto, pagina


def aguardar_editor(pagina):
    pagina.wait_for_selector('#ribbon-editor', timeout=60000)
    pagina.wait_for_selector('#paginas .papel', timeout=60000)
    pagina.wait_for_timeout(1200)


def capturar(pagina, nome):
    if CAPTURAS:
        Path(CAPTURAS).mkdir(parents=True, exist_ok=True)
        pagina.screenshot(path=str(Path(CAPTURAS) / f'{nome}.png'))


def esperar(pagina, condicao, oque, limite=10000):
    """Repete `condicao` até dar verdadeiro; a mensagem traz o último valor lido."""
    passado, valor = 0, None
    while passado <= limite:
        valor = condicao()
        if valor:
            return valor
        pagina.wait_for_timeout(200)
        passado += 200
    raise AssertionError(f'{oque} (último valor: {valor!r}; estado: {estado_do_painel(pagina)!r})')


def estado_do_painel(pagina):
    return pagina.evaluate("() => document.querySelector('.painel-latex-estado')?.textContent ?? ''")


def documento(pagina):
    """O rascunho que o editor grava para sobreviver ao F5 (gravação com 800 ms de pausa)."""
    pagina.wait_for_timeout(1000)
    return pagina.evaluate("() => JSON.parse(localStorage.getItem('artbook-doc-v2'))")


def arquivos(doc):
    return {b['dados']['caminho']: b['dados'] for b in doc['blocks'] if b['tipo'] == 'arquivo'}


def blocos_da_folha(doc):
    return [b for b in doc['blocks'] if b['tipo'] not in ('arquivo', 'pasta')]


def desfazer(pagina):
    pagina.evaluate("() => document.querySelector('#desfazer').click()")
    pagina.wait_for_timeout(500)


# --- painel ------------------------------------------------------------------

def alternar_modo(pagina, ligado):
    atual = pagina.evaluate("() => document.documentElement.dataset.modoLatex === 'sim'")
    if atual != ligado:
        pagina.wait_for_function("() => !document.querySelector('#modo-latex').disabled")
        pagina.evaluate("() => document.querySelector('#modo-latex').click()")
    pagina.wait_for_function(
        "(v) => (document.documentElement.dataset.modoLatex === 'sim') === v", arg=ligado, timeout=10000)
    if ligado:
        pagina.wait_for_selector('.painel-latex-editor .cm-editor', timeout=10000)
    pagina.wait_for_timeout(600)


def painel_esquerdo(pagina):
    return pagina.evaluate("() => document.documentElement.dataset.painelEsq")


def conferir_painel_esquerdo(pagina):
    """Liga o modo a partir do painel aberto e confere que ele recolhe e volta."""
    alternar_modo(pagina, False)
    if painel_esquerdo(pagina) == 'recolhido':
        pagina.evaluate("() => document.querySelector('#abrir-painel-esq').click()")
    assert painel_esquerdo(pagina) != 'recolhido'
    alternar_modo(pagina, True)
    assert painel_esquerdo(pagina) == 'recolhido', 'ligar o modo não recolheu o painel esquerdo'
    alternar_modo(pagina, False)
    assert painel_esquerdo(pagina) != 'recolhido', 'desligar o modo não devolveu o painel esquerdo'
    alternar_modo(pagina, True)


def texto_do_editor(pagina):
    return pagina.evaluate(f"() => ({VISTA})().state.doc.toString()")


def por_cursor(pagina, de, ate=None):
    pagina.evaluate(f"""([anchor, head]) => {{
      const v = ({VISTA})();
      v.dispatch({{ selection: {{ anchor, head }}, scrollIntoView: true }});
      v.focus();
    }}""", [de, de if ate is None else ate])


def linha(pagina, caminho):
    return pagina.locator(f'.painel-latex-arvore [role="treeitem"][data-caminho="{caminho}"]')


def revelar(pagina, caminho):
    partes = caminho.split('/')[:-1]
    for i in range(len(partes)):
        pasta = linha(pagina, '/'.join(partes[:i + 1]))
        if pasta.get_attribute('aria-expanded') == 'false':
            pasta.click()
            pagina.wait_for_timeout(80)


def abrir_arquivo(pagina, caminho):
    revelar(pagina, caminho)
    linha(pagina, caminho).click()
    esperar(pagina, lambda: linha(pagina, caminho).get_attribute('aria-selected') == 'true', f'{caminho} não abriu')
    pagina.wait_for_timeout(250)


def itens_da_arvore(pagina):
    """Abre todas as pastas e devolve {caminho: 'pasta' | 'arquivo'}."""
    for _ in range(200):
        fechada = pagina.locator('.painel-latex-arvore [role="treeitem"][aria-expanded="false"]')
        if not fechada.count():
            break
        fechada.first.click()
        pagina.wait_for_timeout(40)
    return pagina.evaluate('''() => Object.fromEntries(
      [...document.querySelectorAll('.painel-latex-arvore [role="tree"] [role="treeitem"]')]
        .map((e) => [e.dataset.caminho, e.hasAttribute('aria-expanded') ? 'pasta' : 'arquivo']))''')


def editar_na_folha(pagina, bloco, campo, palavra, nova):
    """Troca uma palavra digitando sobre ela na folha."""
    achou = pagina.evaluate('''([id, campo, palavra]) => {
      for (const el of document.querySelectorAll(`#paginas [data-id="${id}"]`)) {
        const alvo = el.matches(`[data-campo="${campo}"]`) ? el : el.querySelector(`[data-campo="${campo}"]`) ?? el;
        const nos = document.createTreeWalker(alvo, NodeFilter.SHOW_TEXT);
        for (let no = nos.nextNode(); no; no = nos.nextNode()) {
          const i = no.nodeValue.indexOf(palavra);
          if (i < 0) continue;
          const editavel = no.parentElement.closest('[contenteditable="true"]');
          if (!editavel) continue;
          editavel.scrollIntoView({ block: 'center' });
          editavel.focus();
          const faixa = document.createRange();
          faixa.setStart(no, i);
          faixa.setEnd(no, i + palavra.length);
          const sel = getSelection();
          sel.removeAllRanges();
          sel.addRange(faixa);
          return true;
        }
      }
      return false;
    }''', [bloco, campo, palavra])
    assert achou, f'não achei “{palavra}” editável na folha (bloco {bloco})'
    pagina.keyboard.type(nova, delay=25)
    pagina.wait_for_timeout(300)
    pagina.evaluate('() => document.activeElement?.blur()')
    pagina.wait_for_timeout(900)


def texto_da_folha(pagina):
    return pagina.evaluate("() => document.getElementById('paginas').textContent")


def conferir_editor_limpo(pagina):
    texto = texto_do_editor(pagina)
    assert 'meutemplate:' not in texto, 'o editor mostra marcador de bloco'
    sobras = pagina.evaluate('''() => document.querySelectorAll(
      '.cm-fio-bloco, .cm-linha-marcador, .cm-preambulo-recolhido').length''')
    assert sobras == 0, f'{sobras} divisão(ões) de bloco no editor'
    numeros = pagina.evaluate('''() => [...document.querySelectorAll('.cm-lineNumbers .cm-gutterElement')]
      .filter((e) => getComputedStyle(e).visibility !== 'hidden').map((e) => e.textContent)''')
    assert numeros and all(n.isdigit() for n in numeros), numeros
    valores = [int(n) for n in numeros]
    assert valores == list(range(valores[0], valores[0] + len(valores))), f'numeração com falhas: {valores}'


def conferir_sem_erros(pagina):
    assert not pagina.erros, pagina.erros


# --- importação --------------------------------------------------------------

def importar(pagina, nome, conteudo, principal, modo):
    pagina.get_by_role('button', name='Arquivo', exact=True).click()
    pagina.wait_for_timeout(250)
    with pagina.expect_file_chooser() as escolha:
        pagina.locator('#importar-latex').evaluate('(botao) => botao.click()')
    escolha.value.set_files({'name': nome, 'mimeType': 'application/zip', 'buffer': conteudo})
    pagina.wait_for_selector('#modal-confirmar', state='visible', timeout=60000)
    if 'principal' in pagina.locator('#confirmar-titulo').inner_text():
        pagina.locator('#confirmar-botoes button', has_text=re.compile(f'^{re.escape(principal)}$')).click()
        pagina.wait_for_function(
            "() => document.getElementById('confirmar-titulo').textContent.startsWith('Compilar')"
            " && !document.getElementById('modal-confirmar').hidden", timeout=60000)
    if modo == 'compilado':
        pagina.locator('#confirmar-botoes button.principal').click()
    else:
        pagina.get_by_role('button', name='importar simplificado').click()
    pagina.wait_for_function("() => !document.getElementById('modal-nome').hidden", timeout=120000)
    pagina.locator('#nome-confirmar').click()
    pagina.wait_for_selector('#modal-nome', state='hidden', timeout=180000)
    # Imagem que o navegador não converte vira um aviso; o projeto já foi criado.
    pagina.wait_for_timeout(800)
    if pagina.locator('#modal-confirmar').is_visible():
        print('   aviso da importação:', pagina.locator('#confirmar-texto').inner_text()[:160])
        pagina.locator('#confirmar-botoes button').last.click()
    pagina.wait_for_timeout(1500)


def decodificar(dados):
    try:
        return dados.decode('utf-8')
    except UnicodeDecodeError:
        return dados.decode('latin-1')


def ler_zip(conteudo):
    with zipfile.ZipFile(io.BytesIO(conteudo)) as z:
        nomes = [i for i in z.infolist()]
        return ({i.filename: z.read(i) for i in nomes if not i.is_dir()},
                {i.filename.rstrip('/') for i in nomes if i.is_dir()})


def pastas_dos(caminhos):
    return {'/'.join(c.split('/')[:i]) for c in caminhos for i in range(1, len(c.split('/')))}


def normalizar_linhas(texto):
    return texto.replace('\r\n', '\n').replace('\r', '\n')


def palavra_unica(doc, textos, evitar=()):
    """Um parágrafo da folha com uma palavra que aparece uma vez só em todos os .tex."""
    tudo = '\n'.join(textos.values())
    for bloco in blocos_da_folha(doc):
        if bloco['tipo'] != 'paragrafo' or bloco['id'] in evitar:
            continue
        texto = bloco['dados'].get('texto', '')
        if re.search(r'[\\$`]', texto):
            continue
        for palavra in re.findall(r'(?<![\w*_-])[A-Za-z]{7,}(?![\w*_-])', texto):
            if len(re.findall(rf'(?<!\w){palavra}(?!\w)', tudo)) == 1 and texto.count(palavra) == 1:
                arquivo = next(c for c, t in textos.items() if palavra in t)
                return bloco['id'], palavra, arquivo
    raise AssertionError('nenhum parágrafo com palavra única para o teste')


# --- cenários ----------------------------------------------------------------

def cenario_nativo(navegador):
    contexto, pagina = abrir_pagina(navegador)
    try:
        pagina.evaluate("() => document.querySelector('#exemplo').click()")
        esperar(pagina, lambda: 'Radares de curto alcance' in texto_da_folha(pagina), 'o exemplo não carregou', 30000)
        conferir_painel_esquerdo(pagina)
        capturar(pagina, 'nativo-1-aberto')

        itens = itens_da_arvore(pagina)
        for esperado in ('main.tex', 'referencias.bib', 'capitulos/01-introducao.tex', 'pretextuais/capa.tex'):
            assert itens.get(esperado) == 'arquivo', (esperado, itens)
        sem_extensao = [c for c, tipo in itens.items() if tipo == 'arquivo' and not re.search(r'\.[A-Za-z0-9]+$', c)]
        assert not sem_extensao, f'a árvore mostra itens que não são arquivos: {sem_extensao}'
        assert pagina.locator('.painel-latex-arvore .latex-estrutura').evaluate_all(
            '(l) => l.every((e) => !e.open)'), 'a estrutura do arquivo deveria nascer recolhida'

        abrir_arquivo(pagina, 'main.tex')
        pagina.locator('.cm-foldPlaceholder').filter(has_text='Configurações do modelo').click(timeout=5000)
        original = texto_do_editor(pagina)
        por_cursor(pagina, 3)
        pagina.keyboard.insert_text('teste')
        assert texto_do_editor(pagina) == original, 'foi possível alterar a configuração protegida'
        visivel = pagina.evaluate('''() => [...document.querySelectorAll('.cm-line')].map((e) => e.textContent).join('\\n')''')
        assert '\\documentclass' in visivel, 'o preâmbulo não aparece'
        conferir_editor_limpo(pagina)

        capitulo = 'capitulos/01-introducao.tex'
        abrir_arquivo(pagina, capitulo)
        conferir_editor_limpo(pagina)
        capturar(pagina, 'nativo-2-capitulo')
        antes_doc = documento(pagina)
        antes_codigo = texto_do_editor(pagina)

        # Digitar num parágrafo muda a folha.
        por_cursor(pagina, antes_codigo.index('Radares de curto alcance') + len('Radares'))
        pagina.keyboard.type(' modernos', delay=30)
        esperar(pagina, lambda: 'Radares modernos de curto alcance' in texto_da_folha(pagina), 'o código não chegou à folha')

        # Uma seção nova, letra a letra, cria um título e um parágrafo só.
        codigo = texto_do_editor(pagina)
        fim = 'no formato TG ITA.'
        por_cursor(pagina, codigo.index(fim) + len(fim))
        pagina.keyboard.type('\n\n\\section{Nova parte}\n\nTexto digitado letra a letra.', delay=35)
        esperar(pagina, lambda: 'Texto digitado letra a letra.' in texto_da_folha(pagina), 'a seção nova não chegou à folha')
        doc = documento(pagina)
        textos = [json.dumps(b['dados'], ensure_ascii=False) for b in blocos_da_folha(doc)]
        assert sum('Nova parte' in t for t in textos) == 1, 'a seção nova foi duplicada'
        assert sum('Texto digitado letra a letra.' in t for t in textos) == 1, 'o parágrafo novo foi duplicado'
        assert len(doc['blocks']) == len(antes_doc['blocks']) + 2, (len(antes_doc['blocks']), len(doc['blocks']))
        conferir_editor_limpo(pagina)
        capturar(pagina, 'nativo-3-secao-nova')

        # Desfazer volta o código e a folha juntos.
        for _ in range(80):
            if 'modernos' not in texto_do_editor(pagina):
                break
            desfazer(pagina)
        assert texto_do_editor(pagina) == antes_codigo, 'desfazer não devolveu o código'
        doc = documento(pagina)
        assert [b['id'] for b in doc['blocks']] == [b['id'] for b in antes_doc['blocks']]
        folha = texto_da_folha(pagina)
        assert 'modernos' not in folha and 'Nova parte' not in folha, 'desfazer não devolveu a folha'

        # Editar a folha muda o código.
        bloco = next(b for b in doc['blocks'] if b['dados'].get('texto', '').startswith('Radares de curto alcance'))
        editar_na_folha(pagina, bloco['id'], 'texto', 'Radares', 'Sonares')
        esperar(pagina, lambda: 'Sonares de curto alcance' in texto_do_editor(pagina), 'a folha não chegou ao código')
        conferir_editor_limpo(pagina)
        conferir_sem_erros(pagina)
        print('OK nativo: árvore de arquivos, editor limpo e as duas direções')
    finally:
        contexto.close()


def abas_da_tela(pagina):
    return pagina.evaluate("""() => [...document.querySelectorAll('.painel-latex-abas [role="tab"]')]
      .map((e) => (e.getAttribute('aria-selected') === 'true' ? '*' : '') + e.dataset.caminho)""")


def cenario_abas(navegador):
    contexto, pagina = abrir_pagina(navegador)
    um, dois = 'capitulos/01-introducao.tex', 'referencias.bib'
    aba = lambda caminho: pagina.locator(f'.painel-latex-abas .aba:has([data-caminho="{caminho}"])')
    conferir = lambda certas, oque: esperar(pagina, lambda: abas_da_tela(pagina) == certas, f'{oque}: {certas}')
    try:
        pagina.evaluate("() => document.querySelector('#exemplo').click()")
        esperar(pagina, lambda: 'Radares de curto alcance' in texto_da_folha(pagina), 'o exemplo não carregou', 30000)
        conferir_painel_esquerdo(pagina)
        conferir(['*main.tex'], 'o principal nasce aberto')
        assert aba('main.tex').locator('button').count() == 0, 'a única aba não pode fechar'

        abrir_arquivo(pagina, um)
        abrir_arquivo(pagina, dois)
        conferir(['main.tex', um, f'*{dois}'], 'cada arquivo abre em uma aba')
        capturar(pagina, 'abas-1-tres')
        pagina.evaluate("() => document.querySelector('.painel-latex').style.setProperty('--latex-arvore', '140px')")
        titulo = pagina.evaluate('''() => { const t = document.querySelector('.arq-topo span'); const b = t.parentElement.nextElementSibling;
          return { cortado: t.scrollWidth > t.clientWidth, estilo: getComputedStyle(t).textOverflow,
            livre: t.getBoundingClientRect().right <= b.getBoundingClientRect().left, icone: b.getBoundingClientRect().width }; }''')
        assert titulo == {'cortado': True, 'estilo': 'ellipsis', 'livre': True, 'icone': 28}, titulo
        capturar(pagina, 'abas-2-estreita')
        reabrir = pagina.locator('.painel-latex-pastas')
        assert not reabrir.is_visible()
        pagina.get_by_role('button', name='Fechar arquivos', exact=True).click()
        assert reabrir.is_visible() and not pagina.locator('.arq-arvore').is_visible()
        reabrir.click()
        assert not reabrir.is_visible() and pagina.locator('.arq-arvore').is_visible()
        ordenar = pagina.get_by_role('button', name='Ordenar arquivos', exact=True)
        ordenar.click()
        pagina.get_by_role('menuitemradio', name='Tipo de arquivo').click()
        nomes = pagina.locator('.arq-linha[aria-level="1"] .arq-nome').all_text_contents()
        assert nomes.index(dois) < nomes.index('main.tex'), nomes
        ordenar.click()
        pagina.get_by_role('menuitemradio', name='Tipo de arquivo').click()
        nomes = pagina.locator('.arq-linha[aria-level="1"] .arq-nome').all_text_contents()
        assert nomes.index(dois) > nomes.index('main.tex'), nomes
        ordenar.click()
        menu = pagina.locator('.arq-menu').bounding_box()
        painel = pagina.locator('.arq-arvore').bounding_box()
        botao = ordenar.bounding_box()
        assert painel['x'] <= menu['x'] and menu['x'] + menu['width'] <= painel['x'] + painel['width'] + 1
        assert abs(menu['y'] - botao['y'] - botao['height'] - 4) <= 1, (menu, botao)
        pagina.keyboard.press('Escape')
        assert ordenar.get_attribute('aria-expanded') == 'false'
        pagina.evaluate("() => document.querySelector('.painel-latex').style.removeProperty('--latex-arvore')")
        codigo_bib = texto_do_editor(pagina)
        aba(um).locator('[role="tab"]').click()
        conferir(['main.tex', f'*{um}', dois], 'clicar troca de aba')
        assert 'Radares de curto alcance' in texto_do_editor(pagina) and texto_do_editor(pagina) != codigo_bib
        assert linha(pagina, um).get_attribute('aria-selected') == 'true', 'a árvore não acompanhou a aba'

        aba('main.tex').drag_to(aba(dois))
        conferir([f'*{um}', dois, 'main.tex'], 'arrastar reordena')

        pagina.reload(wait_until='domcontentloaded')
        aguardar_editor(pagina)
        conferir([f'*{um}', dois, 'main.tex'], 'recarregar mantém as abas')

        aba(um).locator('button').click()
        conferir([f'*{dois}', 'main.tex'], 'fechar a aba aberta passa para a vizinha')
        assert texto_do_editor(pagina) == codigo_bib, 'o editor não acompanhou a aba vizinha'
        aba('main.tex').click(button='middle')
        conferir([f'*{dois}'], 'o botão do meio fecha')
        assert linha(pagina, um).count() == 1, 'fechar a aba tirou o arquivo do projeto'

        abrir_arquivo(pagina, um)
        linha(pagina, um).focus()
        pagina.keyboard.press('F2')
        pagina.locator('.arq-edicao input').fill('01-abertura.tex')
        pagina.keyboard.press('Enter')
        conferir([dois, '*capitulos/01-abertura.tex'], 'renomear leva a aba junto')
        aba(dois).locator('[role="tab"]').focus()
        pagina.keyboard.press('Delete')
        conferir(['*capitulos/01-abertura.tex'], 'Delete fecha a aba em foco')
        conferir_sem_erros(pagina)
        print('OK abas: abrir, trocar, arrastar, fechar, renomear e F5')
    finally:
        contexto.close()


def cenario_importado(navegador, qual):
    nome_zip, principal = PROJETOS[qual]
    caminho_zip = ZIPS / nome_zip
    if not caminho_zip.is_file():
        print(f'SKIP {qual}: {caminho_zip} não existe')
        return
    conteudo = caminho_zip.read_bytes()
    originais, vazias = ler_zip(conteudo)
    contexto, pagina = abrir_pagina(navegador)
    editados = set()
    try:
        importar(pagina, nome_zip, conteudo, principal, 'simplificado')
        guardados = arquivos(documento(pagina))
        assert set(guardados) == set(originais), set(guardados) ^ set(originais)

        # Abrir e fechar o painel não altera arquivo nenhum.
        conferir_painel_esquerdo(pagina)
        assert arquivos(documento(pagina)) == guardados, 'abrir o painel alterou arquivos'
        assert estado_do_painel(pagina).strip() == '', f'aviso ao abrir: {estado_do_painel(pagina)}'
        assert linha(pagina, principal).get_attribute('aria-selected') == 'true', 'o principal não abriu primeiro'
        capturar(pagina, f'{qual}-1-aberto')

        itens = itens_da_arvore(pagina)
        assert {c for c, t in itens.items() if t == 'arquivo'} == set(originais)
        assert {c for c, t in itens.items() if t == 'pasta'} == pastas_dos(originais) | vazias

        textos = {c: normalizar_linhas(decodificar(d)) for c, d in originais.items() if c.endswith('.tex')}
        capitulo = max((c for c in textos if '/' in c), key=lambda c: len(textos[c]), default=principal)
        abrir_arquivo(pagina, capitulo)
        assert texto_do_editor(pagina) == textos[capitulo], f'{capitulo} difere do ZIP'
        conferir_editor_limpo(pagina)
        capturar(pagina, f'{qual}-2-capitulo')

        # Código → folha.
        doc = documento(pagina)
        bloco, palavra, arquivo = palavra_unica(doc, textos)
        abrir_arquivo(pagina, arquivo)
        pos = texto_do_editor(pagina).index(palavra)
        por_cursor(pagina, pos, pos + len(palavra))
        pagina.keyboard.type('Zebralina', delay=25)
        esperar(pagina, lambda: 'Zebralina' in texto_da_folha(pagina), f'“{palavra}” em {arquivo} não chegou à folha')
        depois = documento(pagina)
        assert [b['id'] for b in depois['blocks']] == [b['id'] for b in doc['blocks']], 'a edição trocou blocos'
        mudados = [b['id'] for a, b in zip(doc['blocks'], depois['blocks']) if b != a and b['tipo'] != 'arquivo']
        assert mudados == [bloco], mudados
        esperado = textos[arquivo].replace(palavra, 'Zebralina')
        assert normalizar_linhas(arquivos(depois)[arquivo]['texto']) == esperado
        textos[arquivo] = esperado
        editados.add(arquivo)
        capturar(pagina, f'{qual}-3-codigo-para-folha')

        # Folha → código: só a palavra muda.
        bloco, palavra, arquivo = palavra_unica(depois, textos, evitar={bloco})
        editar_na_folha(pagina, bloco, 'texto', palavra, 'Girafante')
        esperado = textos[arquivo].replace(palavra, 'Girafante')
        esperar(pagina, lambda: normalizar_linhas(arquivos(documento(pagina))[arquivo]['texto']) == esperado,
                f'“{palavra}” da folha não chegou só como palavra em {arquivo}')
        textos[arquivo] = esperado
        editados.add(arquivo)
        for caminho, dados in arquivos(documento(pagina)).items():
            if caminho not in editados:
                assert dados == guardados[caminho], f'{caminho} mudou sem edição'
        abrir_arquivo(pagina, arquivo)
        assert texto_do_editor(pagina) == esperado
        capturar(pagina, f'{qual}-4-folha-para-codigo')

        # Imagem no visualizador.
        figuras = sorted((c for c in originais if re.search(r'\.(png|jpe?g)$', c, re.I)), key=lambda c: len(originais[c])) \
            or sorted(c for c in originais if c.lower().endswith('.pdf'))
        if figuras:
            abrir_arquivo(pagina, figuras[0])
            esperar(pagina, lambda: pagina.evaluate('''() => {
              const v = document.querySelector('.latex-visualizador');
              const img = v?.querySelector('img');
              return !!v?.getClientRects().length && !!img && img.complete && img.naturalWidth > 0;
            }'''), f'{figuras[0]} não abriu no visualizador', 20000)
            assert not pagina.locator('.painel-latex-editor').is_visible(), 'o editor ficou por baixo da imagem'
            capturar(pagina, f'{qual}-5-imagem')

        # Criar, renomear, excluir e desfazer.
        abrir_arquivo(pagina, principal)
        total_blocos = len(blocos_da_folha(documento(pagina)))
        pagina.get_by_role('button', name='Adicionar', exact=True).click()
        pagina.get_by_role('menuitem', name='Novo arquivo', exact=True).click()
        pagina.get_by_role('dialog').get_by_label('Nome do arquivo').fill('teste-novo.tex')
        pagina.keyboard.press('Enter')
        novo = ('/'.join(principal.split('/')[:-1] + ['teste-novo.tex']))
        esperar(pagina, lambda: novo in arquivos(documento(pagina)), 'o arquivo novo não foi criado')
        renomeado = novo.replace('teste-novo', 'teste-renomeado')
        linha(pagina, novo).focus()
        pagina.keyboard.press('F2')
        pagina.locator('.arq-edicao input').fill('teste-renomeado.tex')
        pagina.keyboard.press('Enter')
        esperar(pagina, lambda: renomeado in (a := arquivos(documento(pagina))) and novo not in a, 'renomear falhou')
        linha(pagina, renomeado).focus()
        pagina.keyboard.press('Delete')
        pagina.wait_for_selector('#modal-confirmar', state='visible', timeout=5000)
        pagina.locator('#confirmar-botoes button.perigo, #confirmar-botoes button.principal').first.click()
        esperar(pagina, lambda: renomeado not in arquivos(documento(pagina)), 'excluir falhou')
        desfazer(pagina)
        esperar(pagina, lambda: renomeado in arquivos(documento(pagina)), 'desfazer não devolveu o arquivo')
        esperar(pagina, lambda: linha(pagina, renomeado).count() == 1, 'a árvore não mostrou o arquivo devolvido')
        assert len(blocos_da_folha(documento(pagina))) == total_blocos, 'mexer em arquivo solto mudou a folha'

        # F5.
        antes = documento(pagina)
        pagina.reload(wait_until='domcontentloaded')
        aguardar_editor(pagina)
        # Volta no arquivo que estava aberto, que pode ser uma imagem.
        pagina.wait_for_selector('.painel-latex-abas [aria-selected="true"]', timeout=10000)
        pagina.wait_for_timeout(1500)
        depois = documento(pagina)
        assert arquivos(depois) == arquivos(antes), 'recarregar alterou arquivos'
        assert [b['id'] for b in depois['blocks']] == [b['id'] for b in antes['blocks']], 'recarregar trocou blocos'
        assert set(itens_da_arvore(pagina)) >= set(originais) | {renomeado}
        capturar(pagina, f'{qual}-6-recarregado')

        # ZIP baixado.
        with pagina.expect_download(timeout=30000) as baixado:
            pagina.locator('.arq-projeto').click()
            pagina.get_by_role('menuitem', name='Baixar o projeto (.zip)', exact=True).click()
        saida, _ = ler_zip(Path(baixado.value.path()).read_bytes())
        assert set(saida) == set(originais) | {renomeado}, set(saida) ^ set(originais)
        for caminho, dados in originais.items():
            if caminho in editados:
                assert normalizar_linhas(decodificar(saida[caminho])) == textos[caminho], f'{caminho} saiu diferente da edição'
            else:
                assert saida[caminho] == dados, f'{caminho} não voltou igual no ZIP'
        conferir_sem_erros(pagina)
        print(f'OK {qual}: {len(originais)} arquivos fiéis ao ZIP, duas direções, F5 e exportação')
    finally:
        contexto.close()


TEX_COMPILADO = r'''\documentclass{book}
\begin{document}
\input{capitulos/um}
\end{document}
'''
CAPITULO_COMPILADO = r'''\chapter{Um}
% comentário que precisa continuar aqui
Texto original do capítulo.
'''


def worker_com(linhas):
    paginas = [{'lines': [{'x': 72, 'y': 100 + 20 * i, 'size': 10, 'font': 'cmr10', 'text': t}
                          for i, t in enumerate(linhas)], 'figures': [], 'rules': []}]
    dados = {'pages': paginas, 'medidas': MEDIDAS, 'fontes': {}, 'cores': {}, 'avisos': []}
    return (
        'self.onmessage = function(e) {'
        " self.postMessage({progresso: 'Compilando LaTeX', id: e.data && e.data.id});"
        ' self.postMessage(Object.assign({id: e.data && e.data.id}, ' + json.dumps(dados) + '));'
        ' };'
    )


def desatualizada(doc):
    return bool(((doc.get('metadadosAcademicos') or {}).get('importacaoLatex') or {}).get('desatualizada'))


def cenario_criacao(navegador):
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, 'w', zipfile.ZIP_DEFLATED) as z:
        z.writestr('main.tex', TEX_COMPILADO)
        z.writestr('capitulos/um.tex', CAPITULO_COMPILADO)
    contexto, pagina = abrir_pagina(navegador, [worker_com(['Um', 'Texto original do capítulo.'])])

    def abrir(titulo):
        pagina.locator('.arq-topo [aria-label="Adicionar"]').click()
        pagina.get_by_role('menuitem', name=titulo, exact=True).click()
        modal = pagina.get_by_role('dialog', name=titulo, exact=True)
        modal.wait_for()
        assert modal.locator('input').evaluate('(el) => el === document.activeElement')
        return modal

    try:
        importar(pagina, 'projeto.zip', buf.getvalue(), 'main.tex', 'compilado')
        alternar_modo(pagina, True)
        modal = abrir('Nova pasta')
        assert modal.locator('select').input_value() == ''
        modal.locator('select').select_option('capitulos')
        modal.locator('input').fill('nova')
        modal.get_by_role('button', name='Criar', exact=True).click()
        linha(pagina, 'capitulos/nova').wait_for()

        modal = abrir('Novo arquivo')
        assert modal.locator('select').input_value() == 'capitulos/nova'
        modal.locator('input').fill('ensaio')
        pagina.keyboard.press('Enter')
        linha(pagina, 'capitulos/nova/ensaio.tex').wait_for()

        modal = abrir('Novo arquivo')
        modal.locator('input').fill('ensaio.tex')
        pagina.keyboard.press('Enter')
        assert 'Já existe' in modal.get_by_role('alert').inner_text()
        pagina.keyboard.press('Escape')
        modal.wait_for(state='hidden')

        modal = abrir('Nova pasta')
        modal.locator('select').select_option('')
        modal.locator('input').fill('cancelada')
        modal.get_by_role('button', name='Cancelar').click()
        modal.wait_for(state='hidden')
        assert not linha(pagina, 'cancelada').count()
        caminho = 'capitulos/nova/ensaio.tex'
        assert caminho in arquivos(documento(pagina))
        for confirmar in (False, True):
            pasta = linha(pagina, 'capitulos/nova')
            pasta.hover()
            pasta.locator('.arq-mais').click()
            pagina.get_by_role('menuitem', name='Excluir', exact=True).click()
            pagina.wait_for_selector('#modal-confirmar', state='visible', timeout=5000)
            pagina.locator('#confirmar-botoes button', has_text='excluir' if confirmar else 'cancelar').click()
            esperar(pagina, lambda: (caminho in arquivos(documento(pagina))) != confirmar, 'exclusão da pasta')
        assert not linha(pagina, 'capitulos/nova').count()
        desfazer(pagina)
        esperar(pagina, lambda: caminho in arquivos(documento(pagina)), 'desfazer não restaurou a pasta')
        conferir_sem_erros(pagina)
        print('OK criação: destino, subpasta, extensão, duplicidade e cancelamento')
    finally:
        contexto.close()


def cenario_compilado(navegador):
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, 'w', zipfile.ZIP_DEFLATED) as z:
        z.writestr('main.tex', TEX_COMPILADO)
        z.writestr('capitulos/um.tex', CAPITULO_COMPILADO)
        z.writestr('LEIAME.md', 'anotações\n')
    contexto, pagina = abrir_pagina(navegador, [
        worker_com(['Um', 'Texto original do capítulo.']),
        worker_com(['Um', 'Texto recompilado do capítulo.']),
    ])
    try:
        importar(pagina, 'compilado.zip', buf.getvalue(), 'main.tex', 'compilado')
        esperar(pagina, lambda: 'Texto original do capítulo.' in texto_da_folha(pagina), 'as páginas não vieram')
        conferir_painel_esquerdo(pagina)
        assert set(arquivos(documento(pagina))) == {'main.tex', 'capitulos/um.tex', 'LEIAME.md'}
        assert not desatualizada(documento(pagina)), 'o projeto nasceu desatualizado'
        botao = pagina.locator('.painel-latex-recompilar')
        assert botao.is_visible(), 'projeto compilado sem botão Recompilar'

        abrir_arquivo(pagina, 'capitulos/um.tex')
        assert texto_do_editor(pagina) == CAPITULO_COMPILADO
        por_cursor(pagina, CAPITULO_COMPILADO.index('original'), CAPITULO_COMPILADO.index('original') + len('original'))
        pagina.keyboard.type('recompilado', delay=25)
        editado = CAPITULO_COMPILADO.replace('original', 'recompilado')
        esperar(pagina, lambda: desatualizada(documento(pagina)), 'editar o código não marcou as páginas como desatualizadas')
        assert botao.is_visible() and botao.is_enabled(), 'Recompilar não acendeu'
        esperar(pagina, lambda: 'Texto recompilado do capítulo.' in texto_da_folha(pagina), 'a prévia não acompanhou o código')
        capturar(pagina, 'compilado-1-desatualizado')

        botao.click()
        esperar(pagina, lambda: not desatualizada(documento(pagina)), 'continuou desatualizado depois de recompilar', 60000)
        doc = documento(pagina)
        assert 'Texto recompilado do capítulo.' in texto_da_folha(pagina), 'recompilar não trocou as páginas'
        assert 'Texto original do capítulo.' not in texto_da_folha(pagina)
        textos = {c: d.get('texto') for c, d in arquivos(doc).items()}
        assert textos == {'main.tex': TEX_COMPILADO, 'capitulos/um.tex': editado, 'LEIAME.md': 'anotações\n'}, textos
        assert texto_do_editor(pagina) in (editado, TEX_COMPILADO), 'o editor perdeu o arquivo ao recompilar'
        conferir_editor_limpo(pagina)
        capturar(pagina, 'compilado-2-recompilado')
        conferir_sem_erros(pagina)
        print('OK compilado: edição marca as páginas, Recompilar troca e mantém os arquivos')
    finally:
        contexto.close()


def lugar_no_codigo(pagina):
    """Linha no alto do editor (com quanto dela já subiu) e o cursor."""
    return pagina.evaluate(f"""() => {{
      const v = ({VISTA})(), alto = v.scrollDOM.getBoundingClientRect().top;
      const b = v.lineBlockAtHeight(alto - v.documentTop);
      return {{ linha: v.state.doc.lineAt(b.from).number, px: Math.round(alto - v.documentTop - b.top),
        cursor: v.state.selection.main.head, folha: Math.round(document.querySelector('.area').scrollTop) }};
    }}""")


def cenario_lugar(navegador):
    """F5 devolve o código à linha e ao cursor de cada arquivo, com a folha também no lugar dela."""
    paragrafos = [f'Parágrafo {i} do texto, ' + 'comprido o bastante para dobrar na tela ' * (1 + i % 5) + '.' for i in range(1, 121)]
    um = '\n\n'.join(paragrafos) + '\n'
    principal = '\\documentclass{book}\n\\begin{document}\n\\input{um}\n' + um.replace('Parágrafo', 'Trecho') + '\\end{document}\n'
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, 'w', zipfile.ZIP_DEFLATED) as z:
        z.writestr('main.tex', principal)
        z.writestr('um.tex', um)
    for modo in ('compilado', 'simplificado'):
        contexto, pagina = abrir_pagina(navegador, [worker_com([p[:60] for p in paragrafos[:30]])])
        try:
            importar(pagina, 'lugar.zip', buf.getvalue(), 'main.tex', modo)
            alternar_modo(pagina, True)

            def rolar(px, x=60, y=200):
                caixa = pagina.locator('.painel-latex-editor .cm-scroller').bounding_box()
                pagina.mouse.move(caixa['x'] + x, caixa['y'] + y)
                pagina.mouse.wheel(0, px)
                pagina.wait_for_timeout(700)
                pagina.mouse.click(caixa['x'] + x, caixa['y'] + y)
                pagina.wait_for_timeout(900)
                return lugar_no_codigo(pagina)

            def igual(antes, agora):
                return (agora['linha'], agora['cursor']) == (antes['linha'], antes['cursor']) and abs(agora['px'] - antes['px']) <= 2

            no_principal = rolar(1507)
            abrir_arquivo(pagina, 'um.tex')
            pagina.wait_for_timeout(400)
            no_um = rolar(2611)
            assert no_um['linha'] > 20 and no_um['cursor'] > 500, no_um
            for volta in range(2):
                pagina.reload(wait_until='domcontentloaded')
                aguardar_editor(pagina)
                pagina.wait_for_timeout(1500)
                agora = lugar_no_codigo(pagina)
                assert igual(no_um, agora), f'{modo}, F5 {volta + 1}: o código saiu do lugar: {no_um} → {agora}'
                assert abs(agora['folha'] - no_um['folha']) < 40, f'{modo}: a folha saiu do lugar: {no_um} → {agora}'
            abrir_arquivo(pagina, 'main.tex')
            pagina.wait_for_timeout(600)
            agora = lugar_no_codigo(pagina)
            assert igual(no_principal, agora), f'{modo}: o outro arquivo perdeu o lugar: {no_principal} → {agora}'
            conferir_sem_erros(pagina)
        finally:
            contexto.close()
    print('OK lugar: F5 devolve a linha e o cursor de cada arquivo')


def cenario_sincronizar(navegador):
    contexto, pagina = abrir_pagina(navegador)
    try:
        pagina.evaluate("document.querySelector('#exemplo').click()")
        esperar(pagina, lambda: 'Radares de curto alcance' in texto_da_folha(pagina), 'o exemplo não carregou', 30000)
        alternar_modo(pagina, True)
        botao = pagina.locator('#sincronizar-empilhamento')
        def sincronizar(ligado):
            if botao.get_attribute('aria-checked') != str(ligado).lower():
                botao.evaluate('b => b.click()')
            assert botao.get_attribute('aria-checked') == str(ligado).lower()
            pagina.wait_for_timeout(500)

        sincronizar(True)
        sincronizar(False)
        abrir_arquivo(pagina, 'capitulos/02-arranjo-linear-de-antenas.tex')
        pagina.wait_for_timeout(900)
        folha = pagina.locator('.area')
        codigo = pagina.locator('.painel-latex-editor .cm-scroller')
        def topo(el):
            return el.evaluate('e => Math.round(e.scrollTop)')
        def rolar(el, fim):
            el.evaluate('(e, fim) => { e.scrollTop = fim ? e.scrollHeight : 0 }', fim)
            pagina.wait_for_timeout(550)

        rolar(folha, False)
        rolar(codigo, True)
        assert topo(codigo) > 50 and topo(folha) == 0, (topo(codigo), topo(folha))
        pos = lugar_no_codigo(pagina)['linha']
        rolar(folha, True)
        assert topo(folha) > 50 and lugar_no_codigo(pagina)['linha'] == pos, (pos, lugar_no_codigo(pagina))
        rolar(folha, False)
        rolar(codigo, False)
        sincronizar(True)
        rolar(codigo, True)
        assert topo(folha) > 50, 'a folha não voltou a acompanhar o código'
        conferir_sem_erros(pagina)
        print('OK sincronizar: navegação independente e reativação')
    finally:
        contexto.close()


CENARIOS = {
    'sincronizar': cenario_sincronizar,
    'lugar': cenario_lugar,
    'nativo': cenario_nativo,
    'abas': cenario_abas,
    **{qual: (lambda navegador, q=qual: cenario_importado(navegador, q)) for qual in PROJETOS},
    'compilado': cenario_compilado,
    'criacao': cenario_criacao,
}


def main():
    pedidos = sys.argv[1:] or list(CENARIOS)
    desconhecidos = [p for p in pedidos if p not in CENARIOS]
    if desconhecidos:
        sys.exit(f'Cenário desconhecido: {", ".join(desconhecidos)}. Use: {", ".join(CENARIOS)}.')
    falhas = []
    with sync_playwright() as playwright:
        navegador = playwright.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
        try:
            for nome in pedidos:
                try:
                    CENARIOS[nome](navegador)
                except Exception:
                    falhas.append(nome)
                    print(f'FALHOU {nome}')
                    traceback.print_exc()
        finally:
            navegador.close()
    if falhas:
        sys.exit(f'Falharam: {", ".join(falhas)}')


if __name__ == '__main__':
    main()
