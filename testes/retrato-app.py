#!/usr/bin/env python3
"""filepath: web/testes/retrato-app.py
Retrato estrutural do editor: o HTML que cada painel desenha depois de carregar
o exemplo. Serve para provar que uma refatoração NÃO mudou o que a tela mostra.

Por que existe: `app.js` é a cola de DOM do editor e não tem teste de unidade.
O `check.sh` verifica sintaxe, imports e o que o servidor entrega — mas não
EXECUTA o app. Um erro de digitação dentro de uma função de desenho passaria
verde. Este script executa de verdade, num Chromium headless, e compara o
resultado antes/depois.

O que ele compara (innerHTML normalizado de cada painel):
    #paginas, #paleta, #lista-blocos, #lista-referencias, #inspetor, #status
mais o que o paginador decidiu (`window.__artbook`) e os erros de console
(que têm de ser zero).

Uso:
    python3 web/testes/retrato-app.py --salvar /tmp/antes.json
    # ... refatora ...
    python3 web/testes/retrato-app.py --comparar /tmp/antes.json

    # Funcionalidade só de CSS não muda innerHTML, então o retrato é cego a ela.
    # Para essas há asserções de GEOMETRIA, medidas no navegador:
    python3 web/testes/retrato-app.py --conferir-revista
    python3 web/testes/retrato-app.py --conferir-mathlive
    python3 web/testes/retrato-app.py --conferir-zoom
    python3 web/testes/retrato-app.py --conferir-prancha
    python3 web/testes/retrato-app.py --conferir-modelos
    python3 web/testes/retrato-app.py --conferir-leitura

Sai com código 1 se algum painel divergir, se uma asserção falhar, ou se houver
erro de console.

Requer: chromium (ou CHROME=...) e playwright. O servidor sobe sozinho.
"""
from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent.parent   # web/testes/ -> raiz do livro
WEB = RAIZ / 'web'

# Painéis comparados. A ordem é a da leitura, para o relatório sair legível.
PAINEIS = ['paginas', 'paleta', 'lista-blocos', 'lista-referencias', 'inspetor', 'status']

# Extrai o retrato da página já desenhada. Roda DENTRO do navegador.
RETRATO_JS = """() => {
  const paineis = {};
  for (const id of %s) {
    const el = id === 'paginas' ? document.querySelector('#paginas')
             : id === 'status'  ? document.querySelector('#status')
             : document.getElementById(id);
    paineis[id] = el ? el.innerHTML : null;
  }
  const a = window.__artbook;
  return {
    paineis,
    artbook: a ? {
      paginas: a.paginas.length,
      avisos: a.avisos,
      numeros: [...a.numeros],
      rotulos: [...a.rotulos],
      citacoes: [...a.citacoes],
    } : null,
    contagem: document.querySelector('[data-estrutura-modo="blocos"]')?.title ?? null,
    vazioOculto: document.querySelector('#vazio')?.hidden ?? null,
    bannerOculto: document.querySelector('#erro-modulo')?.hidden ?? null,
    selecao: document.querySelectorAll('[data-sel]').length,
  };
}""" % json.dumps(PAINEIS)


# Menus da barra (ui/menus-barra.mjs): os itens só ficam visíveis com o menu
# aberto, e nem `pg.click` nem o olho humano alcançam um elemento invisível.
GATILHO_DO_MENU = {
    'menu-exportar': 'abrir-menu-exportar',
    'menu-exibicao': 'abrir-menu-exibicao',
    'menu-documento': 'abrir-menu-documento',
    'menu-colaboracao': 'abrir-menu-colaboracao',
}


def clicar_no_menu(pg, seletor: str) -> None:
    """Abre o menu dono do item e clica nele DE VERDADE.

    `#exemplo`, `#tex`, `#bib` e `#revista` moram dentro de dropdowns: antes do
    refactor da barra eram botões soltos e o `pg.click` funcionava. Aqui se
    reproduz o gesto completo (abrir o menu, clicar no item), em vez de disparar
    um `click` sintético — assim o teste também exercita o menu.
    """
    menu = pg.eval_on_selector(seletor, "el => el.closest('[role=\"menu\"]')?.id || ''")
    gatilho = GATILHO_DO_MENU.get(menu)
    if not gatilho:
        raise SystemExit(f'retrato-app.py: {seletor} não está em um menu conhecido')
    pg.click(f'#{gatilho}')
    pg.click(seletor)


def clicar_na_folha(pg, seletor: str) -> None:
    """Clica num trecho da FOLHA driblando o guia de inserção.

    O `+` do `inserter-inline` (ui/inserter-inline.js) vive numa linha de altura
    ZERO na borda do bloco sob o cursor, com o botão de 25px centrado nela. Num
    bloco mais baixo que isso — uma Seção tem 25px — o botão cobre o MEIO do
    bloco, e o `pg.click` do Playwright (que clica no centro) é interceptado:
    "subtree intercepts pointer events", e a execução morria em timeout. O app
    escuta `pointerdown` e `click`; disparar os dois no alvo reproduz o gesto.
    """
    pg.dispatch_event(seletor, 'pointerdown', {'bubbles': True})
    pg.dispatch_event(seletor, 'click', {'bubbles': True})


def subir_servidor(porta: int) -> subprocess.Popen:
    proc = subprocess.Popen(
        [sys.executable, str(WEB / 'backend' / 'serve.py'), str(porta)],
        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    )
    for _ in range(40):
        try:
            urllib.request.urlopen(f'http://127.0.0.1:{porta}/', timeout=1).read(1)
            return proc
        except Exception:
            time.sleep(0.25)
    proc.terminate()
    raise SystemExit(f'retrato-app.py: o servidor não subiu na porta {porta}')


def carregar_exemplo(pg) -> None:
    """Mantém a Aula 01 como fixture visual, independente do exemplo do menu."""
    pg.evaluate("""async () => {
        const { exemploAula01 } = await import('/src/exemplo-aula01.js');
        localStorage.setItem('artbook-doc-v2', JSON.stringify({
            blocks: exemploAula01(), literal: false, nocite: false,
            estilo: { id: 'artbook', versao: 1 }, metadadosAcademicos: {},
        }));
    }""")
    pg.reload(wait_until='load')
    pg.wait_for_function('() => !!window.__artbook', timeout=15000)
    pg.wait_for_timeout(700)


def inserir_equacao(pg) -> None:
    """A Aula 01 não traz equação; quem cria uma é a paleta."""
    pg.evaluate("""() => {
        const b = [...document.querySelectorAll('#paleta button')]
            .find((x) => /equa/i.test(x.textContent || ''));
        if (!b) throw new Error('botão "Equação" não encontrado na paleta');
        b.click();
    }""")
    pg.wait_for_timeout(500)
    # A paleta já abre o painel; se por algum motivo não abriu, clica na equação.
    if pg.evaluate("() => document.getElementById('mat-painel').hidden"):
        pg.eval_on_selector('#paginas [data-tex]', 'el => el.click()')
        pg.wait_for_timeout(300)


def inserir_prancha(pg) -> None:
    """A Aula 01 não traz prancha; quem cria uma é a paleta."""
    pg.evaluate("""() => {
        const b = [...document.querySelectorAll('#paleta button')]
            .find((x) => /prancha/i.test(x.textContent || ''));
        if (!b) throw new Error('botão "Prancha" não encontrado na paleta');
        b.click();
    }""")
    pg.wait_for_timeout(900)


def capturar(porta: int, interacoes: bool) -> dict:
    from playwright.sync_api import sync_playwright

    chrome = os.environ.get('CHROME', '/usr/bin/chromium-browser')
    with sync_playwright() as p:
        navegador = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
        pg = navegador.new_page(viewport={'width': 1500, 'height': 1200})
        # A exportação (.tex/.bib) sai por `baixar()`, que cria um Blob e clica
        # num <a download>. Em vez de interceptar o download, guardamos o texto
        # de todo Blob criado: assim o retrato compara também o ARQUIVO gerado.
        pg.add_init_script("""
            window.__blobs = [];
            const OrigBlob = window.Blob;
            window.Blob = function (partes, opcoes) {
                window.__blobs.push({ tipo: (opcoes && opcoes.type) || '', texto: partes.join('') });
                return new OrigBlob(partes, opcoes);
            };
        """)
        erros: list[str] = []
        pg.on('pageerror', lambda e: erros.append(f'pageerror: {e}'))
        pg.on('console', lambda m: erros.append(f'console.{m.type}: {m.text}')
              if m.type == 'error' else None)

        pg.goto(f'http://127.0.0.1:{porta}/', wait_until='networkidle')
        pg.evaluate('localStorage.clear()')
        pg.reload(wait_until='networkidle')
        # O exemplo dá um documento com todos os tipos de bloco e é determinístico
        # (ids ex001..ex035), então serve de retrato.
        carregar_exemplo(pg)

        # O inspetor é montado a partir dos campos que CADA tipo declara no
        # registry, então um retrato de um tipo só não cobre quase nada: uma
        # Seção tem um campo e sai plana. Aqui seleciona-se um bloco de cada
        # tipo e guarda-se o painel inteiro de cada um.
        inspetores: dict[str, str] = {}
        if interacoes:
            alvos = pg.evaluate("""() => {
                const vistos = new Set(), alvos = [];
                for (const li of document.querySelectorAll('#lista-blocos li[data-id]')) {
                    const nome = li.querySelector('.rot b')?.textContent?.trim();
                    if (nome && !vistos.has(nome)) { vistos.add(nome); alvos.push({ id: li.dataset.id, nome }); }
                }
                return alvos;
            }""")
            for alvo in alvos:
                pg.click(f"#lista-blocos li[data-id=\"{alvo['id']}\"]")
                pg.wait_for_timeout(120)
                inspetores[alvo['nome']] = pg.evaluate(
                    "() => document.querySelector('#inspetor').innerHTML")

        if interacoes:
            # Exercita os caminhos que o carregamento sozinho não toca: seleção
            # na folha, seleção na lista, e um campo do inspetor.
            pg.click('#lista-blocos li[data-id="ex007"]')
            pg.wait_for_timeout(250)
            clicar_na_folha(pg, '#paginas [data-id="ex012"]')
            pg.wait_for_timeout(250)
            campos = pg.eval_on_selector_all(
                '#inspetor input, #inspetor textarea, #inspetor select', 'els => els.length')
            if campos:
                pg.eval_on_selector('#inspetor input, #inspetor textarea', """el => {
                    el.focus();
                    el.dispatchEvent(new Event('change', { bubbles: true }));
                }""")
                pg.wait_for_timeout(250)

        # Exportar exercita `gerarTeX`/`gerarBib`, que não mexem na tela mas
        # produzem arquivo — e é o que o usuário baixa.
        clicar_no_menu(pg, '#tex')
        clicar_no_menu(pg, '#bib')
        pg.wait_for_timeout(200)

        retrato = pg.evaluate(RETRATO_JS)
        retrato['inspetores'] = inspetores
        retrato['exports'] = [
            # `x-tex` e não `tex`: "text/plain" também contém "tex".
            {'nome': 'capitulo.tex' if 'x-tex' in b['tipo'] else 'referencias.bib',
             'texto': b['texto']}
            for b in pg.evaluate('() => window.__blobs')
        ]
        retrato['erros'] = erros
        navegador.close()
    return retrato


def normalizar(html: str | None) -> str | None:
    """Tira o ruído de formatação para a comparação ser sobre a ESTRUTURA."""
    if html is None:
        return None
    linhas = [ln.rstrip() for ln in html.replace('><', '>\n<').split('\n')]
    return '\n'.join(ln for ln in linhas if ln.strip())


def comparar(antes: dict, depois: dict) -> list[str]:
    problemas: list[str] = []

    if depois.get('erros'):
        problemas.append('erros de console:\n    ' + '\n    '.join(depois['erros'][:10]))

    for chave in ['artbook', 'contagem', 'vazioOculto', 'bannerOculto', 'selecao']:
        if antes.get(chave) != depois.get(chave):
            problemas.append(
                f'{chave} mudou:\n    antes:  {json.dumps(antes.get(chave), ensure_ascii=False)[:400]}'
                f'\n    depois: {json.dumps(depois.get(chave), ensure_ascii=False)[:400]}')

    for painel in PAINEIS:
        a = normalizar((antes.get('paineis') or {}).get(painel))
        b = normalizar((depois.get('paineis') or {}).get(painel))
        if a == b:
            continue
        la, lb = (a or '').split('\n'), (b or '').split('\n')
        i = next((k for k in range(max(len(la), len(lb))) if la[k:k + 1] != lb[k:k + 1]), 0)
        problemas.append(
            f'#{painel} mudou ({len(la)} -> {len(lb)} linhas), primeira diferença na linha {i + 1}:\n'
            f'    antes:  {la[i][:220] if i < len(la) else "<sem linha>"}\n'
            f'    depois: {lb[i][:220] if i < len(lb) else "<sem linha>"}')

    # Um painel de inspetor por tipo de bloco (ver a nota no `capturar`).
    antes_insp = antes.get('inspetores') or {}
    depois_insp = depois.get('inspetores') or {}
    for nome in sorted(set(antes_insp) | set(depois_insp)):
        a = normalizar(antes_insp.get(nome))
        b = normalizar(depois_insp.get(nome))
        if a == b:
            continue
        la, lb = (a or '').split('\n'), (b or '').split('\n')
        i = next((k for k in range(max(len(la), len(lb))) if la[k:k + 1] != lb[k:k + 1]), 0)
        problemas.append(
            f'#inspetor[{nome}] mudou ({len(la)} -> {len(lb)} linhas), primeira diferença na linha {i + 1}:\n'
            f'    antes:  {la[i][:220] if i < len(la) else "<sem linha>"}\n'
            f'    depois: {lb[i][:220] if i < len(lb) else "<sem linha>"}')

    # Os arquivos exportados são comparados BYTE A BYTE (só o número da linha
    # muda no relatório, para não despejar um .tex inteiro no terminal).
    for antes_exp, depois_exp in zip(antes.get('exports') or [], depois.get('exports') or []):
        nome = antes_exp.get('nome')
        a, b = antes_exp.get('texto') or '', depois_exp.get('texto') or ''
        if a == b:
            continue
        la, lb = a.split('\n'), b.split('\n')
        i = next((k for k in range(max(len(la), len(lb))) if la[k:k + 1] != lb[k:k + 1]), 0)
        problemas.append(
            f'{nome} mudou ({len(a)} -> {len(b)} bytes), primeira diferença na linha {i + 1}:\n'
            f'    antes:  {la[i][:220] if i < len(la) else "<sem linha>"}\n'
            f'    depois: {lb[i][:220] if i < len(lb) else "<sem linha>"}')

    n_antes = len(antes.get('exports') or [])
    n_depois = len(depois.get('exports') or [])
    if n_antes != n_depois:
        problemas.append(f'exportações: {n_antes} antes, {n_depois} depois')
    return problemas


def conferir_revista(porta: int) -> list[str]:
    """Confere o modo revista MEDINDO a geometria das colunas no navegador.

    O retrato compara `innerHTML`, e o modo revista é só CSS: nenhum HTML muda,
    então ele seria cego a esta funcionalidade. Aqui se mede o `x` real de cada
    coluna, com o modo desligado e ligado, clicando no botão de verdade — o que
    exercita a cadeia inteira (botão -> estado -> atributo no <html> -> CSS).

    Esperado:
      * PÁGINA SIMPLES (desligado): em TODA página o texto fica à ESQUERDA e as
        notas à direita — a folha inteira é desenhada como uma página par;
      * REVISTA (ligado): a PAR continua assim; a ÍMPAR espelha (notas à
        esquerda, texto à direita);
      * a coluna de texto é a mais LARGA, nos dois modos;
      * em TODA página (nos dois modos) as duas colunas começam na MESMA linha
        da grade — é o que a inversão do modo revista quebrava, jogando a coluna
        de texto para uma segunda linha e empurrando os blocos para o pé.
    """
    from playwright.sync_api import sync_playwright

    chrome = os.environ.get('CHROME', '/usr/bin/chromium-browser')
    MEDIR = """() => [...document.querySelectorAll('.papel:not(.papel-prancha)')].map((p) => {
        const n = p.querySelector('.coluna-nota'), t = p.querySelector('.coluna-texto');
        if (!n || !t) return null;
        const a = n.getBoundingClientRect(), b = t.getBoundingClientRect();
        return { pagina: p.dataset.pagina, paridade: p.dataset.paridade,
                 notaX: Math.round(a.x), textoX: Math.round(b.x),
                 notaW: Math.round(a.width), textoW: Math.round(b.width),
                 notaTop: Math.round(a.top), textoTop: Math.round(b.top),
                 linhas: getComputedStyle(p.querySelector('.grade')).gridTemplateRows };
    }).filter(Boolean)"""

    problemas: list[str] = []
    with sync_playwright() as p:
        navegador = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
        pg = navegador.new_page(viewport={'width': 1500, 'height': 1200})
        pg.goto(f'http://127.0.0.1:{porta}/', wait_until='networkidle')
        pg.evaluate('localStorage.clear()')
        pg.reload(wait_until='networkidle')
        carregar_exemplo(pg)

        desligado = pg.evaluate(MEDIR)
        clicar_no_menu(pg, '#revista')
        pg.wait_for_timeout(200)
        ligado = pg.evaluate(MEDIR)
        atributo = pg.evaluate("() => document.documentElement.dataset.revista")
        navegador.close()

    if not desligado:
        return ['nenhuma página com as duas colunas foi encontrada']
    if atributo != 'sim':
        problemas.append(f'o clique em #revista devia deixar data-revista="sim", ficou {atributo!r}')

    def conferir(medidas, texto_esquerda):
        """`texto_esquerda` diz, por paridade, onde a coluna de leitura deve
        estar: no modo simples vale para toda página; no revista, só na par."""
        for m in medidas:
            invertida = m['textoX'] < m['notaX']
            quer_invertida = texto_esquerda(m['paridade'])
            if invertida != quer_invertida:
                problemas.append(
                    f'página {m["pagina"]} ({m["paridade"]}): colunas '
                    f'{"com texto à esquerda" if invertida else "com notas à esquerda"}, esperado '
                    f'{"texto à esquerda" if quer_invertida else "notas à esquerda"} '
                    f'[nota x={m["notaX"]} w={m["notaW"]} | texto x={m["textoX"]} w={m["textoW"]}]')
            if m['textoW'] <= m['notaW']:
                problemas.append(
                    f'página {m["pagina"]}: a coluna de texto ({m["textoW"]}px) tem de ser '
                    f'mais larga que a de notas ({m["notaW"]}px)')
            # As duas colunas moram na MESMA linha da grade. Na página em que a
            # grade se inverte (a ímpar do modo revista) o `grid-column` das duas
            # troca, e como o DOM traz a nota primeiro o posicionamento
            # automático jogava a coluna de TEXTO para uma segunda linha —
            # empurrada para baixo pela altura da nota. Ver o `grid-row: 1` em
            # `.grade > .coluna` (artbook.css).
            if abs(m['notaTop'] - m['textoTop']) > 1:
                problemas.append(
                    f'página {m["pagina"]} ({m["paridade"]}): as duas colunas têm de começar na '
                    f'mesma linha; nota top={m["notaTop"]}, texto top={m["textoTop"]} '
                    f'(linhas da grade: {m["linhas"]})')

    conferir(desligado, texto_esquerda=lambda _paridade: True)
    conferir(ligado, texto_esquerda=lambda paridade: paridade == 'par')

    n_par = sum(1 for m in ligado if m['paridade'] == 'par')
    n_impar = sum(1 for m in ligado if m['paridade'] == 'impar')
    print(f'retrato-app.py: modo revista conferido em {n_impar} página(s) ímpar e {n_par} par')
    return problemas


def conferir_mathlive(porta: int) -> list[str]:
    """Confere que abrir o teclado do MathLive não vira erro no editor.

    O teclado virtual do MathLive mede a si mesmo com um `ResizeObserver`
    PRÓPRIO; o navegador emite "ResizeObserver loop completed with undelivered
    notifications" durante a abertura. É aviso de layout do navegador, não falha
    do editor: a `.area` e o `--zoom` não mudam nesse instante (medido aqui), ou
    seja, o encaixe do editor não participa. O aviso pode ir para o console, mas
    NÃO pode acender o banner nem marcar `status = erro`.
    """
    from playwright.sync_api import sync_playwright

    chrome = os.environ.get('CHROME', '/usr/bin/chromium-browser')
    problemas: list[str] = []
    with sync_playwright() as p:
        navegador = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
        pg = navegador.new_page(viewport={'width': 1500, 'height': 1200})
        eventos: list[str] = []
        pg.on('pageerror', lambda e: eventos.append(f'pageerror: {e}'))
        pg.on('console', lambda m: eventos.append(f'console.{m.type}: {m.text}')
              if m.type == 'error' else None)

        pg.goto(f'http://127.0.0.1:{porta}/', wait_until='networkidle')
        pg.evaluate('localStorage.clear()')
        pg.reload(wait_until='networkidle')
        carregar_exemplo(pg)
        inserir_equacao(pg)

        medir = """() => ({
            largura: document.querySelector('.area').clientWidth,
            zoom: getComputedStyle(document.documentElement).getPropertyValue('--zoom'),
            bannerOculto: document.getElementById('erro-modulo').hidden,
            status: document.getElementById('status').textContent,
        })"""
        antes = pg.evaluate(medir)
        eventos.clear()
        pg.eval_on_selector('#mat-teclado', 'el => el.click()')
        pg.wait_for_timeout(1500)
        depois = pg.evaluate(medir)
        visivel = pg.evaluate(
            "() => !!(window.mathVirtualKeyboard && window.mathVirtualKeyboard.visible)")
        navegador.close()

    if not visivel:
        problemas.append('o teclado do MathLive não abriu depois do clique em #mat-teclado')
    if not depois['bannerOculto']:
        problemas.append('o banner de erro acendeu ao abrir o teclado do MathLive')
    if depois['status'] == 'erro':
        problemas.append('o status virou "erro" ao abrir o teclado do MathLive')
    for evento in eventos:
        # O aviso do ResizeObserver pode sair no console: é do navegador/MathLive.
        if re.search(r'ResizeObserver loop', evento):
            continue
        problemas.append(f'evento inesperado ao abrir o teclado: {evento}')
    if (antes['largura'], antes['zoom']) != (depois['largura'], depois['zoom']):
        problemas.append(
            f'a .area/--zoom mudou ao abrir o teclado '
            f'({antes["largura"]}px/{antes["zoom"]} → {depois["largura"]}px/{depois["zoom"]}): '
            'o encaixe do editor está no meio do loop')
    return problemas


def conferir_zoom(porta: int) -> list[str]:
    """Confere os DOIS encaixes ("Encaixar na largura" e "Página inteira").

    O retrato compara `innerHTML` e o zoom é só CSS: ele seria cego a isto. Aqui
    se mede a geometria de verdade no navegador:

      * largura: o alvo ocupa toda a largura útil (folha, ou abertura em
        revista), sem barra horizontal;
      * página: UMA folha inteira cabe, nos dois modos de exibição — e em
        revista ela aparece MAIOR que no encaixe de largura, que é justamente o
        que faz o item do menu ter efeito ali (mirado na abertura, os dois modos
        dariam o mesmo número em quase toda janela e o item pareceria morto);
      * mexer no +/− deixa o encaixe "livre", e escolher um modo o traz de volta.
    """
    from playwright.sync_api import sync_playwright

    chrome = os.environ.get('CHROME', '/usr/bin/chromium-browser')
    MEDIR = """() => {
        const area = document.querySelector('.area');
        const s = getComputedStyle(area);
        const arred = (v) => Math.round(v * 10) / 10;
        const papel = document.querySelector('.papel');
        const r = papel ? papel.getBoundingClientRect() : null;
        return {
            revista: document.documentElement.dataset.revista === 'sim',
            zoom: parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--zoom')),
            uteisW: arred(area.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight)),
            uteisH: arred(area.clientHeight - parseFloat(s.paddingTop) - parseFloat(s.paddingBottom)),
            lupa: arred(document.querySelector('.lupa').getBoundingClientRect().width),
            folhaW: r ? arred(r.width) : 0,
            folhaH: r ? arred(r.height) : 0,
            estouro: area.scrollWidth - area.clientWidth,
            modo: document.getElementById('zoom-modo').textContent,
            marcadoLargura: document.getElementById('zoom-largura').getAttribute('aria-checked'),
            marcadoPagina: document.getElementById('zoom-pagina').getAttribute('aria-checked'),
            valorLargura: document.getElementById('valor-zoom-largura').textContent,
            valorPagina: document.getElementById('valor-zoom-pagina').textContent,
        };
    }"""
    problemas: list[str] = []

    def escolher(pg, item: str) -> None:
        """Escolhe um modo pelo MENU, como o usuário faz (abre e clica)."""
        pg.click('#abrir-menu-exibicao')
        pg.click(f'#{item}')
        pg.wait_for_timeout(200)

    def conferir_preenche(medida, onde):
        if medida['lupa'] > medida['uteisW'] + 1:
            problemas.append(
                f'{onde}: o alvo ({medida["lupa"]:.1f}px) passou da largura útil '
                f'({medida["uteisW"]}px) — abriria barra horizontal')
        if medida['lupa'] < medida['uteisW'] - 3:
            problemas.append(
                f'{onde}: o alvo ({medida["lupa"]:.1f}px) não preenche a largura útil '
                f'({medida["uteisW"]}px) — sobram {medida["uteisW"] - medida["lupa"]:.1f}px')
        if medida['estouro'] > 0:
            problemas.append(f'{onde}: a área estourou {medida["estouro"]}px na horizontal')

    def conferir_pagina_inteira(medida, onde):
        if medida['folhaW'] > medida['uteisW'] + 1:
            problemas.append(f'{onde}: a página ({medida["folhaW"]:.1f}px) passou da largura útil')
        if medida['folhaH'] > medida['uteisH'] + 1:
            problemas.append(
                f'{onde}: a página ({medida["folhaH"]:.1f}px de altura) passou da altura útil '
                f'({medida["uteisH"]}px) — não é "página inteira"')
        # Alguma das duas dimensões tem de estar ENCOSTANDO: senão o zoom ficou
        # pequeno à toa e a página não está sendo mostrada do tamanho possível.
        colada = min(medida['uteisW'] - medida['folhaW'], medida['uteisH'] - medida['folhaH'])
        if colada > 4:
            problemas.append(
                f'{onde}: a página caberia maior (sobram {colada:.1f}px no lado que limita)')

    def conferir_estado(medida, modo, onde):
        if medida['modo'] != modo:
            problemas.append(f'{onde}: o gatilho diz {medida["modo"]!r}, esperado {modo!r}')
        for chave, esperado in (('marcadoLargura', modo == 'Largura'),
                                ('marcadoPagina', modo == 'Página inteira')):
            if (medida[chave] == 'true') != esperado:
                problemas.append(f'{onde}: o item {"da largura" if chave.endswith("Largura") else "de página"} '
                                 f'ficou marcado={medida[chave]}')

    with sync_playwright() as p:
        navegador = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
        pg = navegador.new_page(viewport={'width': 1500, 'height': 1200})
        pg.goto(f'http://127.0.0.1:{porta}/', wait_until='networkidle')
        pg.evaluate('localStorage.clear()')
        pg.reload(wait_until='networkidle')
        carregar_exemplo(pg)

        # --- 1. página única -------------------------------------------------
        largura = pg.evaluate(MEDIR)
        conferir_preenche(largura, 'folha única, 1500px')
        conferir_estado(largura, 'Largura', 'ao abrir')
        if largura['zoom'] <= 1:
            problemas.append(
                f'folha única, 1500px: o zoom ficou em {largura["zoom"]:.3f}; o encaixe na '
                'largura devia passar de 100% para preencher o espaço que sobra')

        escolher(pg, 'zoom-pagina')
        pagina = pg.evaluate(MEDIR)
        conferir_pagina_inteira(pagina, 'folha única, 1500px')
        conferir_estado(pagina, 'Página inteira', 'depois de escolher página inteira')

        # --- 2. revista: os dois modos têm de DIFERIR ------------------------
        pg.click('#abrir-menu-exibicao')
        pg.click('#revista')
        pg.wait_for_timeout(500)
        escolher(pg, 'zoom-largura')
        largura_rev = pg.evaluate(MEDIR)
        conferir_preenche(largura_rev, 'revista, 1500px')
        conferir_estado(largura_rev, 'Largura', 'revista')
        escolher(pg, 'zoom-pagina')
        pagina_rev = pg.evaluate(MEDIR)
        conferir_pagina_inteira(pagina_rev, 'revista, 1500px')
        if pagina_rev['zoom'] <= largura_rev['zoom'] + 0.01:
            problemas.append(
                f'em revista o "página inteira" ({pagina_rev["zoom"]:.3f}) tem de ser MAIOR que o '
                f'"largura" ({largura_rev["zoom"]:.3f}) — senão o item não faz efeito, que foi '
                f'exatamente o defeito relatado')
        # E numa janela BAIXA a altura tem de mandar, encolhendo de verdade.
        pg.set_viewport_size({'width': 1500, 'height': 560})
        pg.wait_for_timeout(500)
        baixa = pg.evaluate(MEDIR)
        conferir_pagina_inteira(baixa, 'revista, janela baixa (560px)')
        if baixa['zoom'] >= pagina_rev['zoom']:
            problemas.append(
                f'na janela baixa o "página inteira" devia encolher mais: '
                f'{baixa["zoom"]:.3f} vs {pagina_rev["zoom"]:.3f}')
        pg.set_viewport_size({'width': 1500, 'height': 1200})
        pg.wait_for_timeout(400)

        # --- 3. zoom manual deixa o encaixe "livre" --------------------------
        escolher(pg, 'zoom-pagina')
        pg.eval_on_selector('#zoom-menos', 'el => el.click()')
        pg.wait_for_timeout(150)
        livre = pg.evaluate(MEDIR)
        if livre['modo'] != 'livre':
            problemas.append(f'depois do +/− o gatilho devia dizer "livre", diz {livre["modo"]!r}')
        if livre['marcadoLargura'] == 'true' or livre['marcadoPagina'] == 'true':
            problemas.append('depois do +/− nenhum modo pode ficar marcado')
        if livre['valorLargura'] != '—' or livre['valorPagina'] != '—':
            problemas.append('depois do +/− os valores dos modos deviam virar "—"')

        # Escolher um modo traz o encaixe de volta.
        escolher(pg, 'zoom-pagina')
        voltou = pg.evaluate(MEDIR)
        if abs(voltou['zoom'] - pagina_rev['zoom']) > 0.002:
            problemas.append(
                f'escolher "página inteira" devia voltar a {pagina_rev["zoom"]:.3f}, '
                f'ficou {voltou["zoom"]:.3f}')

        # --- 4. janela estreita: o encaixe na largura acompanha --------------
        pg.click('#abrir-menu-exibicao')
        pg.click('#revista')
        pg.wait_for_timeout(400)
        escolher(pg, 'zoom-largura')
        pg.set_viewport_size({'width': 900, 'height': 1000})
        pg.wait_for_timeout(500)
        estreito = pg.evaluate(MEDIR)
        if estreito['zoom'] >= 1:
            problemas.append(
                f'janela 900px: o zoom ficou em {estreito["zoom"]:.3f}, devia encolher para < 1')
        conferir_preenche(estreito, 'janela 900px')
        navegador.close()

    print(f'retrato-app.py: encaixes conferidos — folha única 1500px '
          f'{largura["zoom"] * 100:.0f}% / página {pagina["zoom"] * 100:.0f}%; '
          f'revista {largura_rev["zoom"] * 100:.0f}% / página {pagina_rev["zoom"] * 100:.0f}%')
    return problemas


def conferir_leitura(porta: int) -> list[str]:
    """A memória da página: o F5 volta para a folha em que o leitor parou.

    Era um defeito invisível aos testes de unidade: `#paginas` nasce vazio (o
    motor pagina em JS, e o boot desenha mais de uma vez), então o navegador não
    tem o que restaurar e recarregar voltava sempre para a primeira folha. Aqui
    se salta para a página 3 pelo próprio widget, RECARREGA de verdade e se
    exige a MESMA página — a que o widget mostra e a que está na área visível.
    """
    from playwright.sync_api import sync_playwright

    chrome = os.environ.get('CHROME', '/usr/bin/chromium-browser')
    problemas: list[str] = []
    with sync_playwright() as p:
        navegador = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
        pg = navegador.new_page(viewport={'width': 1500, 'height': 1000})
        eventos: list[str] = []
        pg.on('pageerror', lambda e: eventos.append(f'pageerror: {e}'))
        pg.on('console', lambda m: eventos.append(f'console.{m.type}: {m.text}')
              if m.type == 'error' else None)

        pg.goto(f'http://127.0.0.1:{porta}/', wait_until='networkidle')
        pg.evaluate('localStorage.clear()')
        pg.reload(wait_until='networkidle')
        carregar_exemplo(pg)

        def pagina_do_widget() -> int:
            return int(pg.evaluate(
                "() => Number(document.querySelector('.nav-paginas-atual').value) || 0"))

        if pg.eval_on_selector_all('#paginas .papel', 'els => els.length') < 3:
            problemas.append('a Aula 01 devia ter pelo menos 3 folhas para a memória da página')

        # O caminho do leitor: salta pelo número do widget.
        pg.fill('.nav-paginas-atual', '3')
        pg.press('.nav-paginas-atual', 'Enter')
        pg.wait_for_timeout(900)
        if pagina_do_widget() != 3:
            problemas.append(f'o salto do widget não chegou à página 3: {pagina_do_widget()}')
        salvo = pg.evaluate("() => localStorage.getItem('artbook-leitura-v1')")
        indice_salvo = json.loads(salvo)['indice'] if salvo else None
        if indice_salvo != 2:
            problemas.append(f'a página 3 devia ficar salva como índice 2: {salvo!r}')

        # O F5 de verdade: mesmo contexto, mesmo localStorage.
        pg.reload(wait_until='networkidle')
        pg.wait_for_function('() => !!window.__artbook', timeout=15000)
        pg.wait_for_timeout(1500)   # o boot ainda desenha uma segunda vez
        depois = pagina_do_widget()
        if depois != 3:
            problemas.append(f'depois do F5 o widget mostra a página {depois}, não a 3')
        visivel = pg.evaluate("""() => {
            const area = document.querySelector('.area');
            const folha = document.querySelector('#paginas .papel[data-pagina="3"]');
            if (!area || !folha) return null;
            const a = area.getBoundingClientRect();
            const f = folha.getBoundingClientRect();
            return { scrollTop: Math.round(area.scrollTop),
                     topo: Math.round(f.top - a.top),
                     base: Math.round(f.bottom - a.top),
                     altura: Math.round(a.height) };
        }""")
        if not visivel:
            problemas.append('depois do F5 faltou a folha 3 ou a área do papel')
        elif visivel['scrollTop'] == 0:
            problemas.append(f'o F5 não rolou a área (scrollTop 0): {visivel}')
        elif visivel['base'] <= 0 or visivel['topo'] >= visivel['altura']:
            problemas.append(f'a folha 3 não ficou dentro da área visível: {visivel}')

        # --- a rolagem do leitor (não o widget) também é memória ------------
        # O gesto REAL: a roda passa páginas, o `IntersectionObserver` decide
        # qual está visível e a memória acompanha — é o caso relatado ("estava
        # lendo a 3 e o F5 voltava para a 1").
        caixa = pg.locator('.area').bounding_box()
        pg.mouse.move(caixa['x'] + caixa['width'] / 2, caixa['y'] + caixa['height'] / 2)
        pg.mouse.wheel(0, 2600)
        pg.wait_for_timeout(1500)
        rolada = pagina_do_widget()
        if rolada <= 3:
            problemas.append(f'a roda do mouse não passou da página 3: {rolada}')
        salvo = pg.evaluate("() => localStorage.getItem('artbook-leitura-v1')")
        indice_salvo = json.loads(salvo)['indice'] if salvo else None
        if indice_salvo != rolada - 1:
            problemas.append(f'a rolagem devia salvar a página {rolada} '
                             f'(índice {rolada - 1}): {salvo!r}')

        pg.reload(wait_until='networkidle')
        pg.wait_for_function('() => !!window.__artbook', timeout=15000)
        pg.wait_for_timeout(1500)
        voltou_rolagem = pagina_do_widget()
        if voltou_rolagem != rolada:
            problemas.append(f'depois do F5 da rolagem o widget mostra a página '
                             f'{voltou_rolagem}, não a {rolada}')
        navegador.close()

    for evento in eventos:
        problemas.append(f'evento inesperado na memória da página: {evento}')
    if not problemas:
        print('retrato-app.py: memória da página OK — o F5 volta para a folha 3, '
              'com o widget e a área de acordo.')
    return problemas


def conferir_chip_paginas(porta: int) -> list[str]:
    """O chip de páginas: número grande de verdade e largura por dígitos.

    Dois defeitos que o retrato (que compara `innerHTML`) não vê, porque são de
    CSS: (1) o `input[type=number]` genérico do `ui.css` era MAIS específico que
    a classe do número (0,1,1 contra 0,1,0), então o "número grande" nunca
    aparecia — o campo saía com a fonte herdada de 13px, a borda e o `padding`
    do formulário, e o número era cortado já no segundo dígito; (2) a pílula
    tinha largura fixa de 52px, o que corta o número a partir de três dígitos
    (um trabalho de 100+ páginas). Aqui se mede o que o leitor vê:

      * o campo veste o número grande (20px, peso 700) sem a moldura do
        formulário — quem desenha a caixa é o cartão do topo;
      * o número NUNCA é cortado: para 1, 2, 3 e 4 dígitos o texto cabe na
        largura do campo com folga;
      * a pílula CRESCE com os dígitos (e para de crescer quando eles param);
      * o "de N" do total também cabe, no pior caso (4 dígitos);
      * o `--nav-digitos` que o JS escreve acompanha o TOTAL da paginação.
    """
    from playwright.sync_api import sync_playwright

    chrome = os.environ.get('CHROME', '/usr/bin/chromium-browser')
    # A medida é sempre a mesma: o texto do número com a fonte REAL do campo
    # (um `<span>` escondido com o mesmo `font`), contra a largura do campo.
    MEDIR = """(valores) => {
        const nav = document.querySelector('.nav-paginas');
        const inp = nav.querySelector('.nav-paginas-atual');
        const tot = nav.querySelector('.nav-paginas-total');
        const cs = getComputedStyle(inp);
        const med = document.createElement('span');
        med.style.cssText = 'position:absolute;visibility:hidden;white-space:pre;font:'
            + cs.fontStyle + ' ' + cs.fontVariant + ' ' + cs.fontWeight + ' '
            + cs.fontSize + '/' + cs.lineHeight + ' ' + cs.fontFamily
            + ';letter-spacing:' + cs.letterSpacing;
        document.body.appendChild(med);
        const largura = (t) => { med.textContent = t; return med.getBoundingClientRect().width; };
        // O estado REAL do chip, antes de mexer no campo: quantas páginas o
        // paginador desenhou e quantos dígitos o JS pediu para a pílula.
        const totalPaginas = document.querySelectorAll('#paginas .papel').length;
        const digitosDoTotal = nav.style.getPropertyValue('--nav-digitos');
        const casos = [];
        for (const v of valores) {
            inp.value = v;
            inp.dispatchEvent(new Event('input', { bubbles: true }));
            casos.push({
                valor: v,
                digitos: nav.style.getPropertyValue('--nav-digitos'),
                pílula: inp.getBoundingClientRect().width,
                texto: largura(v),
            });
        }
        // O rótulo do total no pior caso, com a fonte dele.
        const cst = getComputedStyle(tot);
        const medT = document.createElement('span');
        medT.style.cssText = 'position:absolute;visibility:hidden;white-space:pre;font:'
            + cst.fontWeight + ' ' + cst.fontSize + ' ' + cst.fontFamily;
        document.body.appendChild(medT);
        medT.textContent = 'de 1500';
        const larguraRotulo = medT.getBoundingClientRect().width;
        med.remove(); medT.remove();
        return {
            estilo: {
                fontSize: cs.fontSize, fontWeight: cs.fontWeight,
                borda: cs.borderTopWidth, fundo: cs.backgroundColor, padding: cs.padding,
            },
            casos,
            pílula: nav.getBoundingClientRect().width,
            rótuloTotal: larguraRotulo,
            totalPaginas,
            digitosDoTotal,
        };
    }"""
    problemas: list[str] = []
    with sync_playwright() as p:
        navegador = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
        pg = navegador.new_page(viewport={'width': 1500, 'height': 1000})
        eventos: list[str] = []
        pg.on('pageerror', lambda e: eventos.append(f'pageerror: {e}'))
        pg.goto(f'http://127.0.0.1:{porta}/', wait_until='networkidle')
        pg.wait_for_selector('.nav-paginas', timeout=20000)
        carregar_exemplo(pg)
        pg.wait_for_selector('.nav-paginas-atual', timeout=15000)

        m = pg.evaluate(MEDIR, ['1', '15', '150', '1500', '9999'])

        # 1. O número grande de verdade, sem a moldura do formulário genérico.
        if m['estilo']['fontSize'] != '20px' or m['estilo']['fontWeight'] != '700':
            problemas.append(
                f'o número do chip não é o grande: {m["estilo"]["fontSize"]}/'
                f'{m["estilo"]["fontWeight"]} (esperado 20px/700) — o '
                f'`input[type=number]` genérico venceu a classe .nav-paginas-atual')
        if m['estilo']['borda'] != '0px':
            problemas.append(f'o campo do chip ficou com a borda do formulário: {m["estilo"]["borda"]}')
        if m['estilo']['fundo'] not in ('rgba(0, 0, 0, 0)', 'transparent'):
            problemas.append(f'o campo do chip ficou com o fundo do formulário: {m["estilo"]["fundo"]}')
        if m['estilo']['padding'] != '0px':
            problemas.append(f'o campo do chip ficou com o padding do formulário: {m["estilo"]["padding"]}')

        # 2. Nenhum número cortado, em nenhuma quantidade de dígitos.
        for caso in m['casos']:
            sobra = caso['pílula'] - caso['texto']
            if sobra < 2:
                problemas.append(
                    f'o número "{caso["valor"]}" ({caso["texto"]:.1f}px) não cabe no campo '
                    f'({caso["pílula"]:.1f}px): sobram {sobra:.1f}px')

        # 3. A pílula cresce com os dígitos — e para quando eles param.
        larguras = [c['pílula'] for c in m['casos'][:4]]
        if not all(b >= a for a, b in zip(larguras, larguras[1:])):
            problemas.append(f'a pílula não cresce com os dígitos: {larguras}')
        if larguras[2] <= larguras[1] or larguras[3] <= larguras[2]:
            problemas.append(f'3 e 4 dígitos deviam alargar a pílula: {larguras}')
        if m['casos'][4]['pílula'] != larguras[3]:
            problemas.append('a pílula cresceu além de 4 dígitos (o total já não manda)')
        if m['casos'][0]['pílula'] != m['casos'][1]['pílula']:
            problemas.append('1 e 2 dígitos deviam caber na pílula compacta de sempre')

        # 4. O rótulo do total cabe na pílula, no pior caso.
        if m['rótuloTotal'] > m['pílula'] - 24:
            problemas.append(
                f'o "de 1500" ({m["rótuloTotal"]:.1f}px) não cabe no cartão '
                f'({m["pílula"]:.1f}px menos as molduras)')

        # 5. O `--nav-digitos` sai do TOTAL da paginação (o pior caso de salto).
        esperado = len(str(m['totalPaginas']))
        if m['digitosDoTotal'] != str(esperado):
            problemas.append(
                f'--nav-digitos saiu "{m["digitosDoTotal"]}" para {m["totalPaginas"]} '
                f'páginas (esperado "{esperado}")')

        navegador.close()

    for evento in eventos:
        problemas.append(f'evento inesperado no chip de páginas: {evento}')
    if not problemas:
        print('retrato-app.py: chip de páginas OK — número grande (20px/700) sem a moldura do '
              'formulário e largura acompanhando os dígitos, sem cortar 1, 2, 3 ou 4 dígitos.')
    return problemas


def conferir_espacos(porta: int) -> list[str]:
    """Os vãos dos títulos da composição acadêmica contra o MODELO do ITA.

    O material de regras do ITA não fala de vãos de título, então o alvo é o
    próprio `4.Modelo_TG.pdf` (o documento que o TG deve reproduzir). Os três
    números abaixo foram medidos lá na página 24, de TINTA a tinta: a faixa de
    cada linha de texto no PNG do PDF (`pdftoppm -r 150`), com o mesmo método
    que este teste aplica à folha do editor.

    Aqui se carrega um documento com o TEXTO EXATO daquela página (mesma
    mancha, mesma fonte, mesmas quebras) e se mede o que o editor desenha:

      * última linha do texto -> título de seção;
      * título de seção -> primeira linha do texto;
      * título de capítulo -> título de seção.

    A régua é a mesma nos dois lados, então o que se compara é a distância de
    tinta a tinta — que é o que o olho vê. Tolerância de 0,35 mm: o próprio
    modelo varia isso entre parágrafos (a linha anterior a um título pode ter
    ou não acento), e a medida é feita por pixel.
    """
    import io
    import pathlib

    from PIL import Image
    from playwright.sync_api import sync_playwright

    # O texto da p. 24 do modelo (transcrito do próprio PDF).
    P1 = ('Todas as folhas do trabalho, a partir da folha de rosto, inclusive, devem ser contadas '
          'sequencialmente. A Folha de Registro no fim do trabalho não conta para a numeração. Da '
          'Folha de aprovação, inclusive, a numeração é sequencial em algarismos romanos. A partir '
          'da Introdução continua a numeração sequencial em algarismos arábicos no canto superior '
          'direito da folha, a 2 cm da borda superior, ficando o último algarismo a 2 cm da borda '
          'direita da folha. Apêndice(s) e Anexo(s) seguem a numeração sequencial em algarismos '
          'arábicos. A apresentação do texto do TG deve obedecer à ordem dos elementos descritos '
          'na Tabela 3.1.')
    P2 = ('O documento deve ser redigido em papel branco A4 medindo (21,0 cm x 29,7cm) com margem '
          'esquerda e superior de 3,0 cm e margem direita e inferior de 2,0 cm. A fonte é Times New '
          'Roman em cor preta, tamanho 12 para o texto e tamanho 10 para citações longas. O espaço '
          'entrelinhas é de 1,5 linhas. Espaços especiais devem ser usados para a capa e as páginas '
          'de rosto, verso e banca, conforme as primeiras páginas deste documento.')
    P3 = ('No texto das referências, utiliza-se o espaço simples, e deixa-se uma linha em branco '
          'entre uma referência e outra. O alinhamento é à esquerda, não há recuo de parágrafo e '
          'não é justificado. (ABNT, 2025, p.5).')
    documento = {
        'blocks': [
            {'id': 'c1', 'tipo': 'capitulo', 'dados': {'numero': '4', 'prefixo': '4', 'titulo': 'Formatação'}},
            {'id': 's1', 'tipo': 'secao', 'dados': {'titulo': 'Paginação'}},
            {'id': 'p1', 'tipo': 'paragrafo', 'dados': {'texto': P1}},
            {'id': 's2', 'tipo': 'secao', 'dados': {'titulo': 'Formatação do texto'}},
            {'id': 'p2', 'tipo': 'paragrafo', 'dados': {'texto': P2}},
            {'id': 'p3', 'tipo': 'paragrafo', 'dados': {'texto': P3}},
        ],
        'literal': False, 'nocite': False, 'estilo': {'id': 'tg-ita', 'versao': 1},
    }
    # Alvos medidos no modelo (mm, de tinta a tinta).
    ALVOS = {
        'capitulo -> secao': 17.77,
        'texto -> secao': 14.72,
        'secao -> texto': 15.73,
    }
    MEDIR = """() => {
        const raiz = getComputedStyle(document.documentElement);
        const papel = document.querySelector('#paginas .papel');
        const pr = papel.getBoundingClientRect();
        const pxMm = pr.height / parseFloat(raiz.getPropertyValue('--papel-h'));
        const mm = (v) => +((v - pr.top) / pxMm).toFixed(3);
        return [...papel.querySelectorAll('.capitulo, .secao, .par')].map((el) => {
            const rg = document.createRange(); rg.selectNodeContents(el);
            return {
                tipo: el.classList.contains('capitulo') ? 'capitulo'
                    : (el.classList.contains('secao') ? 'secao' : 'par'),
                topo: mm(el.getBoundingClientRect().top),
                linhas: [...rg.getClientRects()].map((r) => mm(r.top)),
            };
        });
    }"""

    def faixas_de_tinta(png: bytes):
        """As faixas (topo em mm) de cada linha desenhada, na mancha."""
        im = Image.open(io.BytesIO(png)).convert('L')
        largura, altura = im.size
        mm_px = 297.0 / altura
        px = im.load()
        x0, x1 = int(25.6 / mm_px), int(184.4 / mm_px)
        tinta = [sum(1 for x in range(x0, x1, 2) if px[x, y] < 150) for y in range(altura)]
        faixas, dentro = [], None
        for y, n in enumerate(tinta):
            if n >= 3 and dentro is None:
                dentro = y
            elif n < 3 and dentro is not None:
                if (y - dentro) * mm_px >= 0.6:
                    faixas.append(dentro * mm_px)
                dentro = None
        return faixas

    def tinta_de(faixas, topo_caixa):
        """A faixa da linha cuja CAIXA começa em `topo_caixa` (a tinta começa um
        pouco abaixo do topo da caixa: meia-entrelinha + ombro da fonte)."""
        for t in faixas:
            if topo_caixa - 0.6 <= t <= topo_caixa + 3.6:
                return t
        return None

    problemas: list[str] = []
    with sync_playwright() as p:
        navegador = p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/chromium-browser'),
                                      args=['--no-sandbox'])
        # A folha tem de CABER na viewport: assim o print do elemento não é
        # costurado (o Playwright corta a imagem quando o elemento é maior que a
        # janela) e a medida sai inteira.
        pg = navegador.new_page(viewport={'width': 1500, 'height': 1200}, device_scale_factor=4)
        eventos: list[str] = []
        pg.on('pageerror', lambda e: eventos.append(f'pageerror: {e}'))
        pg.on('dialog', lambda d: d.accept())
        pg.goto(f'http://127.0.0.1:{porta}/', wait_until='load')
        pg.wait_for_selector('.papel', timeout=20000)
        pg.evaluate("(doc) => { localStorage.clear(); localStorage.setItem('artbook-doc-v2', JSON.stringify(doc)); }",
                    documento)
        pg.reload(wait_until='load')
        pg.wait_for_function("() => document.documentElement.dataset.composicao === 'uma-coluna'", timeout=20000)
        pg.wait_for_timeout(900)
        blocos = pg.evaluate(MEDIR)
        png = pg.locator('#paginas .papel').first.screenshot()
        navegador.close()

    faixas = faixas_de_tinta(png)
    cap = [b for b in blocos if b['tipo'] == 'capitulo']
    sec = [b for b in blocos if b['tipo'] == 'secao']
    par = [b for b in blocos if b['tipo'] == 'par']
    medidas: dict[str, float] = {}
    try:
        medidas['capitulo -> secao'] = round(tinta_de(faixas, sec[0]['topo']) - tinta_de(faixas, cap[0]['topo']), 2)
        medidas['texto -> secao'] = round(tinta_de(faixas, sec[1]['topo']) - tinta_de(faixas, par[0]['linhas'][-1]), 2)
        medidas['secao -> texto'] = round(tinta_de(faixas, par[1]['linhas'][0]) - tinta_de(faixas, sec[1]['topo']), 2)
    except TypeError:
        problemas.append('não consegui casar as faixas de tinta com as caixas dos blocos '
                         f'(faixas medidas: {[round(f, 2) for f in faixas]})')
    for nome, alvo in ALVOS.items():
        valor = medidas.get(nome)
        if valor is None:
            continue
        if abs(valor - alvo) > 0.35:
            problemas.append(f'{nome}: o editor desenha {valor:.2f} mm e o modelo do ITA tem '
                             f'{alvo:.2f} mm (diferença {valor - alvo:+.2f} mm)')

    for evento in eventos:
        problemas.append(f'evento inesperado nos vãos: {evento}')
    if not problemas:
        print('retrato-app.py: vãos dos títulos OK — ' + '; '.join(
            f'{k} {v:.2f} mm (modelo {ALVOS[k]:.2f})' for k, v in medidas.items()))
    return problemas


def conferir_registro(porta: int) -> list[str]:
    """A FOLHA DE REGISTRO DO DOCUMENTO — a última folha do TG.

    O formulário é o `2.Folha_de_registro_(TG).doc` do ITA (doze campos numa
    tabela de quatro colunas) e o desenho é o do `mockup-tcc/skill.md`: folha A4
    com a caixa interna em x 25–184mm e y 38–257mm (159×219mm). O que se mede
    aqui é o que o autor vê na folha:

      * a folha existe, é a ÚLTIMA do documento e se chama "Folha de Registro
        do Documento" (é o `data-nome` que a lista de blocos e a navegação leem);
      * a caixa do formulário tem as medidas do modelo — o `table-layout: fixed`
        é o que a segura; sem ele o navegador redimensiona a tabela pelo conteúdo
        e a caixa muda de tamanho (era o defeito anotado no `skill.md`);
      * os DOZE rótulos do formulário estão na folha, e o campo 4 (nº de páginas)
        recebe o total SEM contar esta folha;
      * a folha não leva fólio e não entra no sumário;
      * o interruptor do inspetor ("Folha de Registro do Documento", na seção
        Páginas pós-textuais) tira a folha do documento.
    """
    from playwright.sync_api import sync_playwright

    ROTULOS = ['FOLHA DE REGISTRO DO DOCUMENTO', '1. CLASSIFICAÇÃO/TIPO', '2. DATA',
               '3. REGISTRO N°', '4. N° DE PÁGINAS', '5. TÍTULO E SUBTÍTULO',
               '6. AUTOR(ES)', '7. INSTITUIÇÃO(ÕES)/ÓRGÃO(S) INTERNO(S)/DIVISÃO(ÕES)',
               '8. PALAVRAS-CHAVE SUGERIDAS PELO AUTOR', '9. PALAVRAS-CHAVE RESULTANTES DE INDEXAÇÃO',
               '10. APRESENTAÇÃO', '11. RESUMO', '12. GRAU DE SIGILO']
    MEDIR = """() => {
        const folhas = [...document.querySelectorAll('#paginas .papel')];
        const ultima = folhas[folhas.length - 1];
        const papel = ultima.getBoundingClientRect();
        const pxMm = papel.height
            / parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--papel-h'));
        const mm = (v) => +(v / pxMm).toFixed(2);
        const tabela = ultima.querySelector('.folha-registro');
        const r = tabela ? tabela.getBoundingClientRect() : null;
        const sumario = [...document.querySelectorAll('#paginas .pagina-pretextual.sumario')]
            .map((s) => s.innerText || '').join(' ');
        return {
            total: folhas.length,
            temTabela: !!tabela,
            nome: ultima.querySelector('[data-nome]')?.dataset.nome || null,
            aria: ultima.querySelector('[aria-label]')?.getAttribute('aria-label') || null,
            classes: [...ultima.classList].join(' '),
            folio: (ultima.querySelector('.folio .numero')?.innerText || '').trim(),
            caixa: r ? { esq: mm(r.left - papel.left), topo: mm(r.top - papel.top),
                         largura: mm(r.width), altura: mm(r.height) } : null,
            colunas: tabela
                ? [...tabela.querySelectorAll('.registro-identificacao td')]
                    .map((td) => mm(td.getBoundingClientRect().width))
                : [],
            rotulos: tabela
                ? [...tabela.querySelectorAll('th, strong')]
                    .map((s) => s.textContent.replace(/\\s+/gu, ' ').trim().replace(/:$/u, ''))
                : [],
            paginas: (ultima.querySelector('[data-campo="paginasRegistro"]')?.innerText || '').trim(),
            noSumario: /Folha de Registro/i.test(sumario),
        };
    }"""
    problemas: list[str] = []
    with sync_playwright() as p:
        navegador = p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/chromium-browser'),
                                      args=['--no-sandbox'])
        pg = navegador.new_page(viewport={'width': 1600, 'height': 1200})
        eventos: list[str] = []
        pg.on('pageerror', lambda e: eventos.append(f'pageerror: {e}'))
        pg.goto(f'http://127.0.0.1:{porta}/', wait_until='networkidle')
        # O `carregar_exemplo` do retrato é a Aula 01 (fixture visual, perfil
        # Artbook). Aqui o documento é o EXEMPLO do menu — o TG ITA sobre
        # palmeiras, que é quem tem bloco pré-textual e, com ele, as folhas
        # geradas e a Folha de Registro. É o caminho do usuário: menu Documento.
        clicar_no_menu(pg, '#exemplo')
        pg.wait_for_function(
            "() => document.querySelector('#lista-blocos li[data-id^=\"palmeiras-\"]')"
            " && document.documentElement.dataset.composicao === 'uma-coluna'", timeout=20000)
        pg.wait_for_timeout(900)

        m = pg.evaluate(MEDIR)
        if not m['temTabela']:
            problemas.append('a última folha não é a Folha de Registro (nenhuma `.folha-registro`)')
        if m['aria'] != '__registro':
            problemas.append(f'a última folha devia ser a `__registro`: veio {m["aria"]!r}')
        if m['nome'] != 'Folha de Registro do Documento':
            problemas.append(f'o nome da folha saiu {m["nome"]!r}')
        if m['folio']:
            problemas.append(f'a Folha de Registro não leva fólio: veio {m["folio"]!r}')
        if m['noSumario']:
            problemas.append('a Folha de Registro entrou no sumário (não deve)')
        if m['caixa']:
            esperado = {'esq': 25.0, 'topo': 38.0, 'largura': 159.0, 'altura': 219.0}
            for chave, alvo in esperado.items():
                if abs(m['caixa'][chave] - alvo) > 0.25:
                    problemas.append(f'a caixa do formulário tem {chave}={m["caixa"][chave]}mm '
                                     f'(o modelo pede {alvo}mm)')
        # A linha 1–4 é a única com as QUATRO células: são elas que definem as
        # colunas do formulário. Com `table-layout: fixed` as quatro ficam iguais
        # (159/4 = 39,75mm); sem ele o navegador as dimensiona pelo conteúdo e o
        # formulário do modelo deixa de ser reproduzido — é o defeito que o
        # `skill.md` manda não deixar acontecer.
        if m['colunas']:
            if len(m['colunas']) != 4:
                problemas.append(f'a linha 1–4 devia ter quatro células: veio {len(m["colunas"])}')
            for i, largura in enumerate(m['colunas'], 1):
                if abs(largura - 39.75) > 0.6:
                    problemas.append(f'a {i}ª coluna do formulário tem {largura}mm '
                                     f'(as quatro iguais de 159mm dão 39,75mm)')

        for rotulo in ROTULOS:
            # O cabeçalho traz a instrução vermelha junto ("FOLHA DE REGISTRO DO
            # DOCUMENTO (ver instruções no capítulo 7)"): a comparação é por
            # começo de rótulo.
            if not any(texto.startswith(rotulo) for texto in m['rotulos']):
                problemas.append(f'faltou o rótulo do formulário: {rotulo}')
        if m['paginas'] != str(m['total'] - 1):
            problemas.append(f'o campo "nº de páginas" devia ser {m["total"] - 1} '
                             f'(total sem contar esta folha): veio {m["paginas"]!r}')

        # O interruptor do inspetor tira a folha (e o total cai com ela).
        # Selecionar o bloco pré-textual na lista da esquerda; a aba Inspetor é
        # a que mostra os campos dele.
        pg.click('#lista-blocos li[data-id]:first-child')
        pg.wait_for_selector('#inspetor input[data-key="temFolhaRegistro"]', state='attached', timeout=15000)
        pg.evaluate("""() => {
            const grupo = document.querySelector('#inspetor details[data-grupo="pretextual-paginas"]');
            if (grupo) grupo.open = true;
        }""")
        pg.click('#inspetor input[data-key="temFolhaRegistro"]')
        pg.wait_for_timeout(900)
        desligada = pg.evaluate(MEDIR)
        if desligada['temTabela']:
            problemas.append('com o interruptor desligado a Folha de Registro continuou no documento')
        if desligada['total'] != m['total'] - 1:
            problemas.append(f'desligar a folha devia tirar UMA folha: {m["total"]} -> {desligada["total"]}')

        navegador.close()

    for evento in eventos:
        problemas.append(f'evento inesperado na Folha de Registro: {evento}')
    if not problemas:
        caixa = m['caixa'] or {}
        print(f'retrato-app.py: Folha de Registro OK — última folha (a {m["total"]}ª), caixa de '
              f'{caixa.get("largura")}×{caixa.get("altura")}mm em ({caixa.get("esq")}, {caixa.get("topo")}), '
              f'12 campos, nº de páginas {m["paginas"]}, sem fólio, fora do sumário, e o interruptor tira a folha.')
    return problemas


def conferir_trilhos(porta: int) -> list[str]:
    """Confere a GEOMETRIA dos trilhos com os dois painéis recolhidos.

    Os trilhos são só CSS: o retrato (que compara `innerHTML`) é cego para eles.
    O que se mede aqui é o que se vê:

      * o rótulo vertical não pode encostar no botão que abre o painel — no
        painel esquerdo não há marca de bloco no meio, e o texto ficava colado
        no filete do botão (0px medidos, contra 10px no direito);
      * nos DOIS trilhos a folga entre o botão e o primeiro elemento abaixo dele
        é a mesma: são o mesmo componente, e divergir é o defeito;
      * o rótulo fica centralizado na largura do trilho (48px).
    """
    from playwright.sync_api import sync_playwright

    chrome = os.environ.get('CHROME', '/usr/bin/chromium-browser')
    MEDIR = """() => {
        const med = (sel) => {
            const trilho = document.querySelector(sel);
            if (!trilho || !trilho.offsetParent) return null;
            const r = trilho.getBoundingClientRect();
            const botao = trilho.querySelector('.abrir-painel').getBoundingClientRect();
            const rotulo = trilho.querySelector('.rotulo-vertical').getBoundingClientRect();
            const marca = trilho.querySelector('.marca-bloco');
            const marcaR = marca && marca.checkVisibility()
                ? marca.getBoundingClientRect() : null;
            // O primeiro elemento DEPOIS do botão (a marca, quando visível; o
            // rótulo, quando não há marca).
            const seguinte = marcaR || rotulo;
            return {
                largura: Math.round(r.width),
                folga: Math.round(seguinte.top - botao.bottom),
                rotuloCentro: Math.round(rotulo.left + rotulo.width / 2),
                trilhoCentro: Math.round(r.left + r.width / 2),
                temMarca: !!marcaR,
            };
        };
        return { esq: med('.trilho-esq'), dir: med('#trilho') };
    }"""
    problemas: list[str] = []

    with sync_playwright() as p:
        navegador = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
        pg = navegador.new_page(viewport={'width': 1500, 'height': 1000})
        pg.goto(f'http://127.0.0.1:{porta}/', wait_until='networkidle')
        pg.evaluate('localStorage.clear()')
        pg.reload(wait_until='networkidle')
        carregar_exemplo(pg)
        pg.click('#recolher-painel-esq')
        pg.click('#recolher-painel')
        pg.wait_for_timeout(400)
        medida = pg.evaluate(MEDIR)
        navegador.close()

    for nome, chave in (('esquerdo', 'esq'), ('direito', 'dir')):
        m = medida[chave]
        if not m:
            problemas.append(f'o trilho {nome} não apareceu com o painel recolhido')
            continue
        if m['folga'] < 8:
            problemas.append(
                f'trilho {nome}: o rótulo está a {m["folga"]}px do botão — encosta. '
                f'O mínimo é 8px (o direito usa 10)')
        if abs(m['rotuloCentro'] - m['trilhoCentro']) > 3:
            problemas.append(
                f'trilho {nome}: o rótulo está fora do centro '
                f'(centro do rótulo {m["rotuloCentro"]}, do trilho {m["trilhoCentro"]})')

    esq, dir_ = medida['esq'], medida['dir']
    if esq and dir_:
        if esq['folga'] != dir_['folga']:
            problemas.append(
                f'os trilhos divergem: folga {esq["folga"]}px à esquerda e '
                f'{dir_["folga"]}px à direita — são o mesmo componente')
        # Com o exemplo carregado há bloco selecionado: a marca do trilho
        # direito tem de estar à vista (é ela que diz o que está selecionado).
        if not dir_['temMarca']:
            problemas.append('com um bloco selecionado, a marca do trilho direito devia '
                             'aparecer — é ela que diz o que está selecionado')

    if not problemas:
        print(f'retrato-app.py: trilhos OK — folga de {esq["folga"]}px nos dois, rótulo '
              f'centralizado em {esq["largura"]}px de trilho.')
    return problemas


def conferir_prancha_celulas(porta: int) -> list[str]:
    """Confere que o inspetor segue a CÉLULA clicada dentro de uma prancha.

    O retrato compara `innerHTML` do painel com a prancha selecionada, mas qual
    célula está escolhida é estado do `app.js` — sem esta conferência, um clique
    que parasse de trocar o painel (ou que perdesse a escolha ao selecionar
    outro bloco antes) passaria despercebido. Confere também:
      * o caminho `linhas.<id>.<tipo>.<campo>` indo do painel para a folha;
      * a etiqueta da figura virando rótulo do documento (o `\\ref{}` resolve);
      * a escolha sobrevivendo ao F5 (o campo `etiqueta` foi criado depois).
    """
    import tempfile

    from playwright.sync_api import sync_playwright

    chrome = os.environ.get('CHROME', '/usr/bin/chromium-browser')
    problemas: list[str] = []
    with sync_playwright() as p:
        navegador = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
        pg = navegador.new_page(viewport={'width': 1500, 'height': 1200})
        eventos: list[str] = []
        pg.on('pageerror', lambda e: eventos.append(f'pageerror: {e}'))
        pg.on('console', lambda m: eventos.append(f'console.{m.type}: {m.text}')
              if m.type == 'error' else None)

        pg.goto(f'http://127.0.0.1:{porta}/', wait_until='networkidle')
        pg.evaluate('localStorage.clear()')
        pg.reload(wait_until='networkidle')
        carregar_exemplo(pg)
        inserir_prancha(pg)

        def painel() -> str:
            return pg.evaluate("() => document.querySelector('#inspetor').innerHTML")

        def chaves(seletor: str, atributo: str) -> list[str]:
            return pg.eval_on_selector_all(
                seletor, f'els => els.map((e) => e.dataset.{atributo})')

        # --- célula de código ------------------------------------------------
        pg.click('#paginas [data-celula-tipo="codigo"] pre')
        pg.wait_for_timeout(300)
        if 'Código da prancha' not in painel():
            problemas.append('clicar no código não abriu o painel da célula')
        if not pg.evaluate("() => !!document.querySelector("
                           "'#paginas [data-celula-sel=\"1\"][data-celula-tipo=\"codigo\"]')"):
            problemas.append('a célula de código escolhida não ficou realçada na folha')
        linguagens = chaves('#inspetor select[data-key^="linhas."]', 'key')
        if len(linguagens) != 1 or not linguagens[0].endswith('.codigo.linguagem'):
            problemas.append(f'o seletor de linguagem não é o da célula: {linguagens}')
        else:
            pg.select_option('#inspetor select[data-key$=".codigo.linguagem"]', 'Python')
            pg.wait_for_timeout(600)
            if not pg.evaluate(
                    "() => document.querySelector('#paginas [data-celula-tipo=\"codigo\"] "
                    "select[data-prancha-key$=\".codigo.linguagem\"]')?.value === 'Python'"):
                problemas.append('trocar a linguagem no inspetor não chegou à folha')

        # --- célula de figura ------------------------------------------------
        # A célula precisa de uma imagem para o Delete ter o que limpar: o PNG
        # de duas cores que a dobra também usa.
        with tempfile.TemporaryDirectory() as tmp:
            imagem = Path(tmp) / 'fig.png'
            png_de_duas_cores(imagem)
            pg.set_input_files('#paginas input[data-prancha-upload$=".figura.imagem"]', str(imagem))
            pg.wait_for_timeout(1200)
        pg.click('#paginas [data-celula-tipo="figura"] .prancha-imagem')
        pg.wait_for_timeout(300)
        html = painel()
        if 'Figura da prancha' not in html or 'Etiqueta (LaTeX)' not in html:
            problemas.append('clicar na figura não abriu o painel da célula com a etiqueta')
        campos = chaves('#inspetor [data-key^="linhas."]', 'key')
        if not any(k.endswith('.figura.etiqueta') for k in campos):
            problemas.append(f'o campo de etiqueta não é o da célula: {campos}')
        else:
            # A seção "Referência" nasce fechada, como no bloco Figura.
            pg.click('#inspetor [data-grupo="referencia"] > summary')
            pg.wait_for_timeout(200)
            pg.fill('#inspetor input[data-key$=".figura.etiqueta"]', 'fig:prancha-teste')
            pg.wait_for_timeout(700)
            rotulos = pg.evaluate('() => [...window.__artbook.rotulos].map(([k]) => k)')
            if 'fig:prancha-teste' not in rotulos:
                problemas.append(f'a etiqueta da figura não virou rótulo do documento: {rotulos}')

        # --- Delete limpa a imagem da célula; Ctrl+Z traz de volta -----------
        # O clique na imagem tira o foco do campo do inspetor (a tecla é do
        # editor, não de quem está digitando).
        pg.click('#paginas [data-celula-tipo="figura"] .prancha-imagem')
        pg.wait_for_timeout(300)
        tem = "() => !!document.querySelector('#paginas [data-celula-tipo=\"figura\"] img')"
        if not pg.evaluate(tem):
            problemas.append('a imagem de prova não chegou à célula da figura')
        else:
            pg.keyboard.press('Delete')
            pg.wait_for_timeout(700)
            if pg.evaluate(tem):
                problemas.append('Delete com a célula escolhida não limpou a imagem')
            pg.keyboard.press('Control+z')
            pg.wait_for_timeout(800)
            if not pg.evaluate(tem):
                problemas.append('Ctrl+Z não trouxe a imagem da célula de volta')
            # Com o cursor DENTRO de um campo, a tecla é do campo: a imagem fica.
            pg.click('#paginas [data-celula-tipo="figura"] .legenda .texto')
            pg.wait_for_timeout(300)
            pg.keyboard.press('Delete')
            pg.wait_for_timeout(500)
            if not pg.evaluate(tem):
                problemas.append('Delete com o cursor num campo de texto limpou a imagem')

        # --- volta para a prancha -------------------------------------------
        pg.click('#inspetor [data-voltar-prancha]')
        pg.wait_for_timeout(300)
        if 'Fundo da página' not in painel():
            problemas.append('o botão de voltar não trouxe o painel da prancha inteira')
        if pg.evaluate("() => !!document.querySelector('#paginas [data-celula-sel]')"):
            problemas.append('o realce da célula continuou depois de voltar')

        # --- outro bloco selecionado -> clique na imagem (não focável) -------
        pg.click('#lista-blocos li[data-id]:first-child')
        pg.wait_for_timeout(300)
        pg.click('#paginas [data-celula-tipo="figura"] .prancha-imagem')
        pg.wait_for_timeout(400)
        if 'Figura da prancha' not in painel():
            problemas.append('com outro bloco selecionado, clicar na imagem perdeu a célula')
        if not pg.evaluate("() => !!document.querySelector("
                           "'#paginas [data-celula-sel=\"1\"][data-celula-tipo=\"figura\"]')"):
            problemas.append('com outro bloco selecionado, a célula não ficou realçada')

        # --- o bloco Figura também limpa com Delete --------------------------
        # (por último: criar o bloco pela paleta troca a seleção e o painel)
        pg.evaluate("""() => [...document.querySelectorAll('#paleta button')]
            .find((x) => /^figura/i.test(x.textContent.trim())).click()""")
        pg.wait_for_timeout(800)
        with tempfile.TemporaryDirectory() as tmp:
            imagem = Path(tmp) / 'fig.png'
            png_de_duas_cores(imagem)
            pg.set_input_files('#inspetor input[data-upload-key="imagem"]', str(imagem))
            pg.wait_for_timeout(1200)
        temBloco = "() => !!document.querySelector('#paginas .figura img')"
        if not pg.evaluate(temBloco):
            problemas.append('a imagem do bloco Figura não chegou à folha')
        else:
            pg.keyboard.press('Delete')
            pg.wait_for_timeout(700)
            if pg.evaluate(temBloco):
                problemas.append('Delete com o bloco Figura selecionado não limpou a imagem')
            pg.keyboard.press('Control+z')
            pg.wait_for_timeout(800)
            if not pg.evaluate(temBloco):
                problemas.append('Ctrl+Z não trouxe a imagem do bloco Figura de volta')

        # --- o realce é de UMA coisa só --------------------------------------
        # O `data-id` da prancha se REPETE na folha: o editor, cada linha e cada
        # célula o carregam (é ele que diz a qual bloco pertencem). Marcar todos
        # acendia a página inteira — era o "destaque amarelo em todos os
        # objetos". Escolher uma célula acende só ela; a prancha inteira, só
        # quando é o bloco que está selecionado.
        def acesos() -> list[str]:
            return pg.eval_on_selector_all('#paginas .piscando',
                                           'els => els.map((e) => e.className)')

        pg.locator('#lista-blocos .linha-filha').first.click()
        pg.wait_for_timeout(400)
        luzes = acesos()
        if len(luzes) != 1 or 'prancha-celula' not in luzes[0]:
            problemas.append(f'escolher uma célula devia acender SÓ ela, acendeu: {luzes}')

        dona = pg.evaluate(
            "() => document.querySelector('#lista-blocos .prancha-filhos')?.dataset.dona")
        pg.locator(f'#lista-blocos li[data-id="{dona}"] > .rot').first.click()
        pg.wait_for_timeout(400)
        luzes = acesos()
        if len(luzes) != 1 or 'prancha-editor' not in luzes[0]:
            problemas.append(f'escolher a prancha devia acender só a página, acendeu: {luzes}')

        # --- persistência ----------------------------------------------------
        pg.reload(wait_until='networkidle')
        pg.wait_for_function('() => !!window.__artbook', timeout=15000)
        pg.wait_for_timeout(500)
        rotulos = pg.evaluate('() => [...window.__artbook.rotulos].map(([k]) => k)')
        if 'fig:prancha-teste' not in rotulos:
            problemas.append(f'a etiqueta da prancha não voltou depois do F5: {rotulos}')
        navegador.close()

    for evento in eventos:
        problemas.append(f'evento inesperado na prancha: {evento}')
    print('retrato-app.py: inspetor da prancha conferido — célula de código, célula de figura, '
          'volta e F5.')
    return problemas


def arrastar_com_mouse(pg, origem: str, destino: str, ao_segurar=None) -> bool:
    """Arrasta uma linha da barra lateral com o mouse de VERDADE.

    O Sortable roda com `forceFallback` (eventos de ponteiro), então o gesto tem
    de ser real: `mouse.down`, um primeiro movimento que passe da tolerância de
    3px e o caminho até o alvo. Um `dispatch_event('dragstart')` não serve — o
    fallback não escuta os eventos nativos de HTML5.

    `ao_segurar` roda com o botão ainda pressionado, a meio gesto: é onde se
    prova que a PRÉVIA acompanha o arrasto, e não só a soltura.
    """
    pg.locator(origem).first.scroll_into_view_if_needed()
    pg.wait_for_timeout(120)
    o = pg.locator(origem).first.bounding_box()
    d = pg.locator(destino).first.bounding_box()
    if not o or not d:
        return False
    pg.mouse.move(o['x'] + o['width'] / 2, o['y'] + o['height'] / 2)
    pg.mouse.down()
    pg.mouse.move(o['x'] + o['width'] / 2, o['y'] + o['height'] / 2 + 14, steps=6)
    pg.mouse.move(d['x'] + d['width'] / 2, d['y'] + d['height'] / 2, steps=24)
    pg.wait_for_timeout(200)
    if ao_segurar:
        ao_segurar()
    pg.mouse.up()
    pg.wait_for_timeout(700)
    return True


def conferir_prancha_arvore(porta: int) -> list[str]:
    """Confere os blocos DENTRO da prancha na barra lateral: a sublista e o arrasto.

    A sublista das células é o que liga a barra à prancha, e o arrasto atravessa
    três fronteiras que nenhum teste de unidade alcança (o Sortable move a linha
    de verdade no DOM e quem lê o resultado é o `aplicarArvore` do `ui/listas.js`):
      * um bloco Figura do fluxo PARA DENTRO da prancha — e a prancha sobe um
        degrau da escada de mosaicos quando o modelo não comportava mais figuras;
      * uma célula PARA FORA, virando blocos do fluxo (a linha "figura e código"
        vira DOIS blocos: a figura e o programa);
      * os botões ↑↓↗ de cada célula e o Ctrl+Z, que tem de desfazer o arrasto
        inteiro de uma vez só.
    """
    from playwright.sync_api import sync_playwright

    chrome = os.environ.get('CHROME', '/usr/bin/chromium-browser')
    problemas: list[str] = []
    with sync_playwright() as p:
        navegador = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
        pg = navegador.new_page(viewport={'width': 1500, 'height': 1200})
        eventos: list[str] = []
        pg.on('pageerror', lambda e: eventos.append(f'pageerror: {e}'))
        pg.on('console', lambda m: eventos.append(f'console.{m.type}: {m.text}')
              if m.type == 'error' else None)

        pg.goto(f'http://127.0.0.1:{porta}/', wait_until='networkidle')
        pg.evaluate('localStorage.clear()')
        pg.reload(wait_until='networkidle')
        # Documento VAZIO: com a Aula 01 carregada a prancha fica fora da dobra e
        # o arrasto não teria para onde ir. Duas pranchas e uma figura bastam.
        clicar_no_menu(pg, '#limpar')
        pg.wait_for_timeout(500)

        def da_paleta(nome: str) -> None:
            pg.evaluate("""(nome) => [...document.querySelectorAll('#paleta button')]
                .find((x) => new RegExp('^' + nome, 'i').test(x.textContent)).click()""", nome)
            pg.wait_for_timeout(900)

        da_paleta('prancha')
        da_paleta('figura')

        def estado() -> dict:
            return pg.evaluate("""() => ({
                modelo: document.querySelector('#paginas .prancha-editor')?.dataset.modelo,
                celulas: [...document.querySelectorAll('#lista-blocos .linha-filha')]
                    .map((e) => e.dataset.linha),
                blocos: [...document.querySelectorAll('#lista-blocos li[data-id]')]
                    .map((e) => e.querySelector('.rot b')?.textContent),
            })""")

        if not pg.evaluate("() => !!document.querySelector('#lista-blocos .prancha-filhos')"):
            problemas.append('a prancha não mostrou a sublista das células na barra lateral')
            navegador.close()
            for evento in eventos:
                problemas.append(f'evento inesperado na árvore da prancha: {evento}')
            return problemas

        dona = pg.evaluate(
            "() => document.querySelector('#lista-blocos .prancha-filhos').dataset.dona")
        # A prancha nasce com UMA linha (figura e código, os dois vazios): é ela
        # que tem de aparecer na sublista, com os botões de mexer nela.
        if len(estado()['celulas']) != 1:
            problemas.append(f'a prancha devia começar com 1 célula na lista: {estado()}')
        botoes = pg.eval_on_selector_all('#lista-blocos .linha-filha button[data-act]',
                                         'els => els.map((e) => e.dataset.act)')
        if sorted(botoes) != ['del', 'down', 'out', 'up']:
            problemas.append(f'os botões da célula na lista não são os quatro esperados: {botoes}')

        # Degrau mais baixo da escada: uma figura só.
        pg.locator(f'#lista-blocos li[data-id="{dona}"] > .rot').first.click()
        pg.wait_for_timeout(400)
        if pg.locator('#inspetor [data-voltar-prancha]').count():
            pg.locator('#inspetor [data-voltar-prancha]').first.click()
            pg.wait_for_timeout(300)
        pg.locator('#inspetor button[data-modelo="unica"]').first.click()
        pg.wait_for_timeout(800)

        def id_do_bloco(nome: str) -> str | None:
            return pg.evaluate("""(nome) => [...document.querySelectorAll('#lista-blocos li[data-id]')]
                .find((x) => x.querySelector('.rot b')?.textContent === nome)?.dataset.id""", nome)

        def visivel(seletor: str):
            """Quanto do elemento está dentro da ÁREA DO PAPEL (1 = inteiro) e em
            que página ele está. É a medida de "a folha acompanha o arrasto": o
            bloco que está na mão tem de estar à vista a meio gesto."""
            return pg.evaluate("""(sel) => {
                const el = document.querySelector(sel);
                if (!el) return null;
                const r = el.getBoundingClientRect();
                const a = document.querySelector('.area').getBoundingClientRect();
                const visto = Math.min(r.bottom, a.bottom) - Math.max(r.top, a.top);
                return { pagina: el.closest('.papel')?.dataset.pagina ?? null,
                         fracao: Math.round(Math.max(0, visto) / r.height * 100) / 100 };
            }""", seletor)

        # --- figura do fluxo PARA DENTRO da prancha --------------------------
        # A prancha ocupa uma folha inteira, então a figura do fluxo nasce na
        # página SEGUINTE. Um parágrafo fica no fluxo para essa página continuar
        # existindo depois do arrasto: sem ele o documento encolheria a uma folha
        # só e o navegador GRAMPEARIA a rolagem — a vista voltaria para a prancha
        # sem que o editor tivesse feito nada, e o teste passaria à toa.
        da_paleta('parágrafo')
        paragrafo = id_do_bloco('Parágrafo')
        figura = id_do_bloco('Figura')
        if not figura:
            problemas.append('a figura criada pela paleta não apareceu na lista')
        else:
            # O cenário: a vista vai para a página da figura, para o arrasto
            # provar que a folha VOLTA para a prancha que recebe a célula.
            pg.evaluate("() => { document.querySelector('.area').scrollTop = 1e6; }")
            pg.wait_for_timeout(500)
            fora = visivel('#paginas .prancha-editor')
            if fora and fora['fracao'] > 0.1:
                problemas.append(f'o cenário do arrasto para dentro não pôs a prancha fora da '
                                 f'vista: {fora}')

            def conferir_previa_dentro() -> None:
                vista = visivel('#paginas .prancha-editor')
                if not vista or vista['fracao'] < 0.8:
                    problemas.append('a meio arrasto a folha devia estar na página da prancha que '
                                     f'recebe a célula: {vista}')

            if not arrastar_com_mouse(pg, f'#lista-blocos li[data-id="{figura}"]',
                                      f'#lista-blocos .prancha-filhos[data-dona="{dona}"]',
                                      ao_segurar=conferir_previa_dentro):
                problemas.append('não achei a figura ou a prancha para arrastar')
                figura = None

        if figura:
            depois = estado()
            if 'Figura' in depois['blocos']:
                problemas.append('a figura continuou no fluxo depois de solta na prancha')
            if len(depois['celulas']) != 2:
                problemas.append(f'a prancha devia ficar com 2 células na lista: {depois}')
            if depois['modelo'] != 'duas':
                problemas.append('a prancha não subiu a escada de "unica" para "duas": '
                                 f'{depois["modelo"]}')
            if pg.evaluate("""() => [...document.querySelectorAll('#lista-blocos .linha-filha')]
                    .some((l) => (l.querySelector('.rot span')?.textContent || '')
                        .includes('célula vazia'))"""):
                problemas.append('a célula que chegou ficou sem conteúdo na lista')

            # --- Ctrl+Z: o arrasto inteiro volta de uma vez ------------------
            pg.keyboard.press('Control+z')
            pg.wait_for_timeout(900)
            voltou = estado()
            if 'Figura' not in voltou['blocos'] or len(voltou['celulas']) != 1:
                problemas.append(f'Ctrl+Z não desfez o arrasto inteiro: {voltou}')
            if voltou['modelo'] != 'unica':
                problemas.append(f'Ctrl+Z não devolveu o modelo anterior: {voltou["modelo"]}')
            # ... e refaz, para conferir os caminhos que seguem.
            arrastar_com_mouse(pg, f'#lista-blocos li[data-id="{figura}"]',
                               f'#lista-blocos .prancha-filhos[data-dona="{dona}"]')

        # --- ↑↓ trocam as células de lugar dentro da prancha -----------------
        ordem = estado()['celulas']
        if len(ordem) == 2:
            pg.locator('#lista-blocos .linha-filha').first.hover()
            pg.locator('#lista-blocos .linha-filha button[data-act="down"]').first.click()
            pg.wait_for_timeout(700)
            nova = estado()['celulas']
            if nova != [ordem[1], ordem[0]]:
                problemas.append(f'o botão ↓ não trocou as células de lugar: {ordem} -> {nova}')
            # A volta é o ↑ na linha que desceu (a primeira já está no topo).
            pg.locator(f'#lista-blocos .linha-filha[data-linha="{ordem[0]}"] button[data-act="up"]') \
                .first.click()
            pg.wait_for_timeout(700)
            if estado()['celulas'] != ordem:
                problemas.append('o botão ↑ não devolveu as células à ordem original')

        # --- a célula clicada na lista abre o painel dela --------------------
        if pg.locator('#lista-blocos .linha-filha').count():
            pg.locator('#lista-blocos .linha-filha').first.click()
            pg.wait_for_timeout(600)
            if 'Figura da prancha' not in pg.evaluate(
                    "() => document.querySelector('#inspetor').innerHTML"):
                problemas.append('clicar na célula da lista não abriu o painel dela no inspetor')
            if not pg.evaluate("() => !!document.querySelector('#paginas [data-celula-sel]')"):
                problemas.append('a célula escolhida na lista não ficou realçada na folha')

        # --- célula PARA FORA da prancha -------------------------------------
        # O parágrafo (que já está no fluxo) abre o lugar onde a célula será
        # solta — e fica na página SEGUINTE. A primeira linha da prancha é "figura
        # e código": ao sair, vira DOIS blocos no fluxo. A FOLHA ACOMPANHA O
        # ARRASTO: a meio gesto a figura já está desenhada no fluxo (a prévia
        # desenha o documento que a árvore representa agora) E à vista — sem o
        # `garantirNaVista` a vista ficava na página de onde ela saiu, e o autor só
        # via o resultado depois de soltar.
        def conferir_previa() -> None:
            vista = visivel('#paginas figure.figura')
            if not vista:
                problemas.append('a meio arrasto a folha devia já mostrar a figura no fluxo')
            elif vista['fracao'] < 1:
                problemas.append('a meio arrasto a folha não acompanhou o arrasto: a figura que '
                                 f'está na mão ficou fora da vista (página {vista["pagina"]}, '
                                 f'{vista["fracao"] * 100:.0f}% dela visível)')

        if not arrastar_com_mouse(pg, '#lista-blocos .linha-filha',
                                  f'#lista-blocos li[data-id="{paragrafo}"]',
                                  ao_segurar=conferir_previa):
            problemas.append('não achei a célula ou a lista do fluxo para arrastar')
        else:
            depois = estado()
            if len(depois['celulas']) != 1:
                problemas.append(f'a prancha devia ficar com 1 célula: {depois}')
            if depois['blocos'].count('Figura') != 1 or depois['blocos'].count('Código') != 1:
                problemas.append('a linha "figura e código" devia virar dois blocos no fluxo: '
                                 f'{depois["blocos"]}')
            # Soltar não devolve a vista para a página de onde o bloco saiu — nem
            # para o bloco que a piscada de um clique anterior apontava (era o que
            # acontecia: a piscada vencia na soltura e a figura sumia da vista).
            solta = visivel('#paginas figure.figura')
            if not solta or solta['fracao'] < 1:
                problemas.append(f'a soltura tirou a figura da vista: {solta}')

            # --- o botão ↗ tira a última célula sem arrasto ------------------
            pg.locator('#lista-blocos .linha-filha').first.hover()
            pg.locator('#lista-blocos .linha-filha button[data-act="out"]').first.click()
            pg.wait_for_timeout(800)
            fim = estado()
            if fim['celulas']:
                problemas.append(f'a prancha ficou com célula depois do botão ↗: {fim}')
            if len(fim['blocos']) <= len(depois['blocos']):
                problemas.append('o botão ↗ não pôs o bloco no fluxo')

            # --- um PARÁGRAFO não entra na prancha ---------------------------
            # A prancha recebe o que vira célula (figura e programa); os outros
            # tipos ficam no fluxo, mesmo soltos em cima da sublista.
            arrastar_com_mouse(pg, f'#lista-blocos li[data-id="{paragrafo}"]',
                               f'#lista-blocos .prancha-filhos[data-dona="{dona}"]')
            recusado = estado()
            if 'Parágrafo' not in recusado['blocos']:
                problemas.append('o parágrafo sumiu do fluxo ao ser solto na prancha')
            if recusado['celulas']:
                problemas.append('um parágrafo virou célula da prancha: só figura e programa entram')

        # --- uma célula passa de uma prancha para OUTRA ----------------------
        # A figura do fluxo entra na prancha nova e volta para a primeira: o que
        # sai de uma sublista tem de ENTRAR na outra, sem sumir no caminho.
        da_paleta('prancha')
        donas = pg.eval_on_selector_all('#lista-blocos .prancha-filhos',
                                        'els => els.map((e) => e.dataset.dona)')
        outra = next((d for d in donas if d != dona), None)
        figura = id_do_bloco('Figura')
        if not outra or not figura:
            problemas.append('não achei a segunda prancha e a figura para o arrasto entre pranchas')
        else:
            arrastar_com_mouse(pg, f'#lista-blocos li[data-id="{figura}"]',
                               f'#lista-blocos .prancha-filhos[data-dona="{outra}"]')
            quantas = pg.evaluate("""(d) => document.querySelectorAll(
                '.prancha-filhos[data-dona="' + d + '"] .linha-filha').length""", outra)
            # A prancha nova nasce com UMA linha em branco: com a figura, duas.
            if quantas != 2:
                problemas.append(f'a figura não entrou na segunda prancha (células: {quantas})')
            linha = pg.evaluate("""(d) => {
                const ls = [...document.querySelectorAll(
                    '.prancha-filhos[data-dona="' + d + '"] .linha-filha')];
                const cheia = ls.find((l) => !(l.querySelector('.rot span')?.textContent || '')
                    .includes('célula vazia'));
                return cheia ? cheia.dataset.linha : null;
            }""", outra)
            if not linha:
                problemas.append('a célula da figura não apareceu na sublista da segunda prancha')
            else:
                figuras = estado()['blocos'].count('Figura')
                arrastar_com_mouse(pg, f'#lista-blocos .linha-filha[data-linha="{linha}"]',
                                   f'#lista-blocos .prancha-filhos[data-dona="{dona}"]')
                contagem = pg.evaluate("""(ids) => Object.fromEntries(ids.map((d) => [d,
                    document.querySelectorAll('.prancha-filhos[data-dona="' + d + '"] .linha-filha').length]))""",
                    [dona, outra])
                if contagem.get(dona) != 1 or contagem.get(outra) != 1:
                    problemas.append(f'a célula não mudou de prancha como devia: {contagem}')
                if estado()['blocos'].count('Figura') != figuras:
                    problemas.append('a célula virou bloco do fluxo ao mudar de prancha')

        # --- uma REFERÊNCIA não passa para o fluxo ---------------------------
        # Ela mora na lista de baixo (não cai no meio do texto): mesmo solta em
        # cima da lista do fluxo, tem de voltar para lá.
        antes = estado()['blocos']
        da_paleta('referência')
        if not pg.evaluate("() => !!document.querySelector('#lista-referencias li[data-id]')"):
            problemas.append('a referência não apareceu na lista de referências')
        else:
            # A caixa das referências só aparece quando existe alguma.
            pg.evaluate("() => { const r = document.querySelector('.refs'); if (r) r.hidden = false; }")
            arrastar_com_mouse(pg, '#lista-referencias li[data-id]', '#lista-blocos .pagina-blocos')
            if estado()['blocos'] != antes:
                problemas.append('uma referência entrou no fluxo do livro')

        navegador.close()

    for evento in eventos:
        problemas.append(f'evento inesperado na árvore da prancha: {evento}')
    print('retrato-app.py: árvore da prancha conferida — sublista, arrasto para dentro '
          '(com a escada de modelos), para fora, ↑↓↗ e Ctrl+Z.')
    return problemas


def png_de_duas_cores(caminho: Path, largura: int = 900, altura: int = 300) -> None:
    """Escreve um PNG com a metade esquerda vermelha e a direita azul.

    Serve à conferência da dobra: cada página tem de mostrar UMA cor só. Sai à
    mão (zlib + struct) para o teste não depender de Pillow — o projeto já exige
    playwright, mas não uma biblioteca de imagem.
    """
    import struct
    import zlib

    def bloco(tipo: bytes, dados: bytes) -> bytes:
        corpo = tipo + dados
        return struct.pack('>I', len(dados)) + corpo + struct.pack('>I', zlib.crc32(corpo) & 0xffffffff)

    ihdr = struct.pack('>IIBBBBB', largura, altura, 8, 2, 0, 0, 0)
    linhas = b''
    for _ in range(altura):
        linhas += b'\x00' + bytes((220, 30, 30)) * (largura // 2) + bytes((30, 60, 220)) * (largura - largura // 2)
    caminho.write_bytes(b'\x89PNG\r\n\x1a\n' + bloco(b'IHDR', ihdr)
                        + bloco(b'IDAT', zlib.compress(linhas)) + bloco(b'IEND', b''))


def conferir_modelos(porta: int) -> list[str]:
    """Confere os mockups da prancha: o seletor, a grade de cada modelo e a dobra.

    O retrato compara `innerHTML` e seria cego a isto: qual modelo está escolhido
    é estado do `app.js`, e a dobra depende de geometria (a imagem entra com o
    DOBRO da mancha e cada página mostra a sua metade). Aqui se mede no navegador
    de verdade, com a mesma imagem de prova que o `.tex` usa.
    """
    import tempfile

    from playwright.sync_api import sync_playwright

    chrome = os.environ.get('CHROME', '/usr/bin/chromium-browser')
    problemas: list[str] = []
    with tempfile.TemporaryDirectory() as tmp:
        imagem = Path(tmp) / 'dobra.png'
        png_de_duas_cores(imagem)
        with sync_playwright() as p:
            navegador = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
            pg = navegador.new_page(viewport={'width': 1500, 'height': 1200})
            eventos: list[str] = []
            pg.on('pageerror', lambda e: eventos.append(f'pageerror: {e}'))
            pg.on('console', lambda m: eventos.append(f'console.{m.type}: {m.text}')
                  if m.type == 'error' else None)

            pg.goto(f'http://127.0.0.1:{porta}/', wait_until='networkidle')
            pg.evaluate('localStorage.clear()')
            pg.reload(wait_until='networkidle')
            carregar_exemplo(pg)
            inserir_prancha(pg)
            pg.set_input_files('#paginas input[data-prancha-upload$=".figura.imagem"]', str(imagem))
            pg.wait_for_timeout(1200)
            if not pg.evaluate("() => !!document.querySelector('#paginas .prancha-figura img')"):
                problemas.append('a imagem da prancha não chegou à folha')

            def troca(modelo: str) -> None:
                pg.click(f'#inspetor button[data-modelo="{modelo}"]')
                pg.wait_for_timeout(700)

            def grade() -> str:
                return pg.evaluate(
                    "() => [...document.querySelectorAll('#paginas .prancha-grade-linha')]"
                    ".map((l) => [...l.children].map((s) => s.style.gridColumn).join('|')).join(',')")

            def colunas() -> str:
                return pg.evaluate(
                    "() => [...document.querySelectorAll('#paginas .prancha-coluna')]"
                    ".map((c) => c.style.flex.split(' ')[0] + ':' + c.children.length).join(',')")

            modelos = pg.eval_on_selector_all('#inspetor button[data-modelo]',
                                              'els => els.map((e) => e.dataset.modelo)')
            if len(modelos) < 10:
                problemas.append(f'o inspetor não mostrou a página de mockups: {modelos}')
            if pg.evaluate("() => document.querySelector('#inspetor button[data-modelo=\"livre\"]')"
                           ".getAttribute('aria-pressed')") != 'true':
                problemas.append('o modelo Livre não aparece marcado no inspetor')

            # Uma figura só: destaque-2 tem de mostrar 12 e o resto vazio.
            troca('destaque-2')
            if grade() != 'span 12':
                problemas.append(f'destaque-2 com 1 figura devia ter só a célula 12: {grade()}')
            pg.click('#paginas [data-prancha-act="adicionar-figura"]')
            pg.wait_for_timeout(300)
            pg.click('#paginas [data-prancha-act="adicionar-figura"]')
            pg.wait_for_timeout(300)
            troca('destaque-2')
            if grade() != 'span 12,span 6|span 6':
                problemas.append(f'destaque-2 com 3 figuras: {grade()}')
            troca('grade-2x2')
            if grade() != 'span 6|span 6,span 6':
                problemas.append(f'grade-2x2 com 3 figuras não inventa slot vazio: {grade()}')
            # O mosaico em faixas cresce: uma linha de largura inteira por figura.
            troca('faixas')
            if grade() != 'span 12,span 12,span 12':
                problemas.append(f'faixas devia ter uma linha de 12 por figura: {grade()}')
            troca('mosaico')
            if colunas() != '8:1,4:2':
                problemas.append(f'mosaico devia pôr 1 figura à esquerda e 2 à direita: {colunas()}')
            troca('unica')
            if 'desenha 1 figura' not in pg.evaluate(
                    "() => document.querySelector('#inspetor').textContent"):
                problemas.append('o inspetor não avisou que sobram figuras para o modelo')

            # --- o recorte automático ---------------------------------------------
            # Duas figuras de proporções bem diferentes: sem recorte as alturas
            # divergem; com recorte cada imagem preenche a sua célula (mesmo
            # tamanho), como o `\pranchacobrir` do .tex.
            deitada = Path(tmp) / 'deitada.png'
            retrato = Path(tmp) / 'retrato.png'
            png_de_duas_cores(deitada, 900, 300)
            png_de_duas_cores(retrato, 400, 800)
            troca('duas')
            uploads = pg.query_selector_all('#paginas input[data-prancha-upload]')
            uploads[0].set_input_files(str(deitada))
            pg.wait_for_timeout(1200)
            uploads = pg.query_selector_all('#paginas input[data-prancha-upload]')
            uploads[1].set_input_files(str(retrato))
            pg.wait_for_timeout(1200)

            def medidas() -> list:
                return pg.evaluate("""() => [...document.querySelectorAll('#paginas .prancha-slot')]
                    .map((s) => {
                        const img = s.querySelector('img');
                        if (!img) return null;
                        const r = s.getBoundingClientRect();
                        const i = img.getBoundingClientRect();
                        return { celula: [Math.round(r.width), Math.round(r.height)],
                                 imagem: [Math.round(i.width), Math.round(i.height)] };
                    })""")

            sem = medidas()
            if len(sem) != 2 or None in sem or sem[0]['imagem'][1] == sem[1]['imagem'][1]:
                problemas.append(f'sem recorte, as duas figuras deviam ter alturas diferentes: {sem}')
            if not pg.evaluate("() => !!document.querySelector('#inspetor input[data-key=\"recorte\"]')"):
                problemas.append('o campo do recorte não apareceu no inspetor (modelo de grade)')
            else:
                pg.check('#inspetor input[data-key="recorte"]')
                pg.wait_for_timeout(800)
                com = medidas()
                if None in com or any(abs(m['celula'][0] - m['imagem'][0]) > 1
                                      or abs(m['celula'][1] - m['imagem'][1]) > 1 for m in com):
                    problemas.append(f'com recorte a imagem devia preencher a célula: {com}')
                if len(com) != 2 or com[0]['celula'] != com[1]['celula']:
                    problemas.append(f'com recorte as células deviam ser do mesmo tamanho: {com}')
            troca('livre')
            if pg.evaluate("() => !!document.querySelector('#inspetor input[data-key=\"recorte\"]')"):
                problemas.append('no modelo Livre o campo do recorte não deveria aparecer')

            # --- sangrar na página inteira ---------------------------------------
            # O mosaico em faixas (3 figuras) sangrado e recortado: o conteúdo
            # ocupa o papel todo e as faixas fecham nas bordas, sem sobra no pé.
            troca('faixas')
            pg.check('#inspetor input[data-key="recorte"]')
            pg.wait_for_timeout(600)
            if not pg.evaluate("() => !!document.querySelector('#inspetor input[data-key=\"sangrar\"]')"):
                problemas.append('o campo da sangria não apareceu no inspetor')
            else:
                pg.check('#inspetor input[data-key="sangrar"]')
                pg.wait_for_timeout(900)
                if not pg.evaluate("() => !!document.querySelector('#paginas .papel-prancha-sangrada')"):
                    problemas.append('a prancha sangrada não marcou o papel')
                medidas_sangria = pg.evaluate("""() => {
                    const papel = document.querySelector('#paginas .papel-prancha');
                    const r = papel.getBoundingClientRect();
                    const c = papel.querySelector('.prancha-conteudo').getBoundingClientRect();
                    const bandas = [...papel.querySelectorAll('.prancha-slot')].map((s) => {
                        const b = s.getBoundingClientRect();
                        return { topo: Math.round(b.top - r.top), altura: Math.round(b.height) };
                    });
                    return { papel: Math.round(r.height), conteudo: Math.round(c.height),
                             topo: Math.round(c.top - r.top), largura: Math.round(c.width),
                             papel_largura: Math.round(r.width), bandas };
                }""")
                m = medidas_sangria
                if (m['conteudo'], m['topo'], m['largura']) != (m['papel'], 0, m['papel_largura']):
                    problemas.append(f'o conteúdo sangrado não cobre o papel: {m}')
                if len(m['bandas']) == 3:
                    fim = m['bandas'][-1]['topo'] + m['bandas'][-1]['altura']
                    if m['papel'] - fim > 2:
                        problemas.append(f'sobra {m["papel"] - fim}px no pé da prancha sangrada: {m}')
                    vao = m['bandas'][1]['topo'] - m['bandas'][0]['topo'] - m['bandas'][0]['altura']
                    esperado = round(2 * m['papel'] / 240.0)     # 2mm do modelo em px
                    if abs(vao - esperado) > 2:
                        problemas.append(f'o vão padrão do mosaico em faixas devia ser 2mm: {m}')

                # O vão é editável: zero cola as faixas.
                campos_vao = pg.eval_on_selector_all('#inspetor input[data-key="vao"]', 'els => els.length')
                if campos_vao != 1:
                    problemas.append('o campo do vão das figuras não apareceu no inspetor')
                else:
                    pg.fill('#inspetor input[data-key="vao"]', '0')
                    pg.wait_for_timeout(900)
                    colado = pg.evaluate("""() => {
                        const papel = document.querySelector('#paginas .papel-prancha');
                        const r = papel.getBoundingClientRect();
                        const b = [...papel.querySelectorAll('.prancha-slot')].map((s) => s.getBoundingClientRect());
                        return { vao: Math.round(b[1].top - b[0].bottom),
                                 sobra: Math.round(r.bottom - b[b.length - 1].bottom) };
                    }""")
                    if colado['vao'] > 1 or colado['sobra'] > 2:
                        problemas.append(f'com vão 0 as faixas deviam ficar coladas e cobrir o papel: {colado}')

            # --- a dobra ---------------------------------------------------------
            troca('dobra')
            if pg.eval_on_selector_all('#paginas .papel-prancha', 'els => els.length') != 2:
                problemas.append('a figura na dobra não virou duas páginas')
            metades = pg.evaluate("""() => ['esquerda', 'direita'].map((lado) => {
                const caixa = document.querySelector(`#paginas .prancha-dobra-${lado}`);
                if (!caixa) return null;
                const r = caixa.getBoundingClientRect();
                const i = caixa.querySelector('img').getBoundingClientRect();
                return { largura: Math.round(r.width), esquerda: Math.round(i.left - r.left),
                         img: Math.round(i.width) };
            })""")
            if None in metades:
                problemas.append('faltou uma das metades da dobra na folha')
            elif metades[0]['esquerda'] != 0 or metades[1]['esquerda'] != -metades[0]['largura']:
                problemas.append(f'as metades da dobra não se deslocam como o trim do .tex: {metades}')
            elif abs(metades[0]['img'] - 2 * metades[0]['largura']) > 2:
                problemas.append(f'a imagem da dobra devia entrar com o dobro da mancha: {metades}')
            pg.click('#paginas .prancha-dobra-celula .prancha-celula')
            pg.wait_for_timeout(400)
            if 'não desenha legendas' not in pg.evaluate(
                    "() => document.querySelector('#inspetor').textContent"):
                problemas.append('o painel da célula não avisou que o mockup não desenha legenda')
            navegador.close()

    for evento in eventos:
        problemas.append(f'evento inesperado nos modelos: {evento}')
    print('retrato-app.py: modelos da prancha conferidos — grade, colunas, aviso e dobra (2 páginas).')
    return problemas


def main() -> int:
    ap = argparse.ArgumentParser(description='Retrato estrutural do editor.')
    ap.add_argument('--porta', type=int, default=8802)
    ap.add_argument('--salvar', type=Path, help='grava o retrato neste arquivo')
    ap.add_argument('--comparar', type=Path, help='compara com o retrato deste arquivo')
    ap.add_argument('--sem-interacoes', action='store_true',
                    help='só carrega o exemplo (não clica em nada)')
    ap.add_argument('--conferir-revista', action='store_true',
                    help='mede a geometria das colunas com o modo revista ligado e desligado')
    ap.add_argument('--conferir-mathlive', action='store_true',
                    help='abre o teclado do MathLive e exige que ele não vire erro no editor')
    ap.add_argument('--conferir-zoom', action='store_true',
                    help='mede se "Encaixar" preenche a largura útil da área de trabalho')
    ap.add_argument('--conferir-prancha', action='store_true',
                    help='clica nas células da prancha e exige o painel certo no inspetor')
    ap.add_argument('--conferir-modelos', action='store_true',
                    help='troca os mockups da prancha e mede a grade, o aviso e a figura na dobra')
    ap.add_argument('--conferir-arvore', action='store_true',
                    help='arrasta figuras para dentro/fora da prancha pela barra lateral')
    ap.add_argument('--conferir-trilhos', action='store_true',
                    help='mede a folga e o centro do rótulo nos dois trilhos recolhidos')
    ap.add_argument('--conferir-leitura', action='store_true',
                    help='salta para a página 3, recarrega e exige o mesmo lugar na volta')
    ap.add_argument('--conferir-chip', action='store_true',
                    help='mede o número grande do chip de páginas e a largura por dígitos')
    ap.add_argument('--conferir-espacos', action='store_true',
                    help='mede os vãos dos títulos da composição acadêmica contra o modelo do ITA')
    ap.add_argument('--conferir-registro', action='store_true',
                    help='mede a Folha de Registro do Documento (última folha, sem fólio, fora do sumário)')
    args = ap.parse_args()

    if not (args.salvar or args.comparar or args.conferir_revista
            or args.conferir_mathlive or args.conferir_zoom or args.conferir_prancha
            or args.conferir_modelos or args.conferir_arvore or args.conferir_trilhos
            or args.conferir_leitura or args.conferir_chip or args.conferir_espacos
            or args.conferir_registro):
        ap.error('use --salvar, --comparar, --conferir-revista, --conferir-mathlive, '
                 '--conferir-zoom, --conferir-prancha, --conferir-modelos, --conferir-arvore, '
                 '--conferir-trilhos, --conferir-leitura, --conferir-chip, '
                 '--conferir-espacos e/ou --conferir-registro')

    servidor = subir_servidor(args.porta)
    try:
        if args.conferir_revista:
            problemas = conferir_revista(args.porta)
            if problemas:
                print('MODO REVISTA REPROVADO:')
                for p in problemas:
                    print(f'  - {p}')
                return 1
            print('retrato-app.py: modo revista OK — par invertida, ímpar intacta.')

        if args.conferir_mathlive:
            problemas = conferir_mathlive(args.porta)
            if problemas:
                print('TECLADO DO MATHLIVE REPROVADO:')
                for p in problemas:
                    print(f'  - {p}')
                return 1
            print('retrato-app.py: teclado do MathLive OK — abre sem erro no banner.')

        if args.conferir_zoom:
            problemas = conferir_zoom(args.porta)
            if problemas:
                print('ENCAIXAR REPROVADO:')
                for p in problemas:
                    print(f'  - {p}')
                return 1
            print('retrato-app.py: encaixes OK — a largura preenche (folha ou abertura) e a '
                  'página inteira cabe uma folha, diferindo da largura em revista.')

        if args.conferir_trilhos:
            problemas = conferir_trilhos(args.porta)
            if problemas:
                print('TRILHOS REPROVADOS:')
                for p in problemas:
                    print(f'  - {p}')
                return 1

        if args.conferir_prancha:
            problemas = conferir_prancha_celulas(args.porta)
            if problemas:
                print('INSPETOR DA PRANCHA REPROVADO:')
                for p in problemas:
                    print(f'  - {p}')
                return 1
            print('retrato-app.py: inspetor da prancha OK — a célula clicada manda no painel.')

        if args.conferir_modelos:
            problemas = conferir_modelos(args.porta)
            if problemas:
                print('MODELOS DA PRANCHA REPROVADOS:')
                for p in problemas:
                    print(f'  - {p}')
                return 1
            print('retrato-app.py: modelos da prancha OK — grade, colunas e dobra em duas páginas.')

        if args.conferir_arvore:
            problemas = conferir_prancha_arvore(args.porta)
            if problemas:
                print('ÁRVORE DA PRANCHA REPROVADA:')
                for p in problemas:
                    print(f'  - {p}')
                return 1

        if args.conferir_leitura:
            problemas = conferir_leitura(args.porta)
            if problemas:
                print('MEMÓRIA DA PÁGINA REPROVADA:')
                for p in problemas:
                    print(f'  - {p}')
                return 1

        if args.conferir_chip:
            problemas = conferir_chip_paginas(args.porta)
            if problemas:
                print('CHIP DE PÁGINAS REPROVADO:')
                for p in problemas:
                    print(f'  - {p}')
                return 1

        if args.conferir_espacos:
            problemas = conferir_espacos(args.porta)
            if problemas:
                print('VÃOS DOS TÍTULOS REPROVADOS:')
                for p in problemas:
                    print(f'  - {p}')
                return 1

        if args.conferir_registro:
            problemas = conferir_registro(args.porta)
            if problemas:
                print('FOLHA DE REGISTRO REPROVADA:')
                for p in problemas:
                    print(f'  - {p}')
                return 1

        so_conferencia = (args.conferir_revista or args.conferir_mathlive
                          or args.conferir_zoom or args.conferir_prancha
                          or args.conferir_modelos or args.conferir_arvore
                          or args.conferir_trilhos or args.conferir_leitura
                          or args.conferir_chip or args.conferir_espacos
                          or args.conferir_registro)
        retrato = None if so_conferencia and not (args.salvar or args.comparar) \
            else capturar(args.porta, interacoes=not args.sem_interacoes)
    finally:
        servidor.terminate()
        servidor.wait(timeout=10)

    if retrato is None:
        return 0

    if retrato.get('erros'):
        print('ERROS DE CONSOLE:')
        for e in retrato['erros'][:10]:
            print(f'  {e}')

    if args.salvar:
        args.salvar.write_text(json.dumps(retrato, ensure_ascii=False, indent=1), encoding='utf-8')
        paginas = (retrato.get('artbook') or {}).get('paginas')
        print(f'retrato-app.py: retrato gravado em {args.salvar} ({paginas} páginas)')

    if args.comparar:
        antes = json.loads(args.comparar.read_text(encoding='utf-8'))
        problemas = comparar(antes, retrato)
        if problemas:
            print(f'\nDIVERGIU do retrato em {args.comparar}:')
            for p in problemas:
                print(f'  - {p}')
            return 1
        print(f'retrato-app.py: idêntico a {args.comparar} — nenhuma diferença na tela.')

    return 0 if not retrato.get('erros') else 1


if __name__ == '__main__':
    raise SystemExit(main())
