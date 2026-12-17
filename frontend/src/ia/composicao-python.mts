/** Renderizador de composições declarativas para a CLI Artbook (Python puro). */
export const FONTE_COMPOSICAO_PYTHON = String.raw`
def _composicao_falhar(mensagem, codigo='composicao_invalida', **detalhes):
    falhar(codigo, mensagem, **detalhes)


def _composicao_caminho_imagem(valor, project_dir, campo):
    import re
    from pathlib import Path, PurePosixPath

    if not isinstance(valor, str) or not re.fullmatch(r'imagens/[A-Za-z0-9][A-Za-z0-9._-]*\.(?:png|svg)', valor, re.I):
        _composicao_falhar(
            f'{campo}: use um caminho relativo local imagens/nome.png ou imagens/nome.svg.',
            'imagem_local_invalida', campo=campo, imagem=valor)
    caminho = (Path(project_dir).resolve() / PurePosixPath(valor)).resolve()
    raiz = Path(project_dir).resolve()
    if not caminho.is_relative_to(raiz) or not caminho.is_file():
        _composicao_falhar(f'{campo}: o arquivo local {valor!r} não existe dentro do projeto.',
                           'imagem_ausente', campo=campo, imagem=valor)
    if caminho.stat().st_size > 16 * 1024 * 1024:
        _composicao_falhar(f'{campo}: a imagem {valor!r} excede 16 MiB.',
                           'imagem_grande_demais', campo=campo, imagem=valor)
    return caminho


def _composicao_svg_seguro(caminho, campo):
    import re
    import xml.etree.ElementTree as ET

    bruto = caminho.read_bytes()
    if b'<!DOCTYPE' in bruto.upper() or b'<!ENTITY' in bruto.upper():
        _composicao_falhar(f'{campo}: SVG com DTD ou entidade não é aceito.', 'svg_inseguro')
    try:
        raiz = ET.fromstring(bruto)
    except (ET.ParseError, ValueError) as erro:
        _composicao_falhar(f'{campo}: SVG inválido: {erro}', 'svg_invalido')
    if raiz.tag.rsplit('}', 1)[-1].lower() != 'svg':
        _composicao_falhar(f'{campo}: o arquivo não tem um elemento SVG raiz.', 'svg_invalido')
    for elemento in raiz.iter():
        nome = elemento.tag.rsplit('}', 1)[-1].lower()
        if nome in ('script', 'foreignobject', 'iframe', 'audio', 'video'):
            _composicao_falhar(f'{campo}: elemento SVG {nome!r} não é aceito.', 'svg_inseguro')
        textos = list(elemento.attrib.values()) + [elemento.text or '']
        for chave, valor in elemento.attrib.items():
            nome_atributo = chave.rsplit('}', 1)[-1].lower()
            texto = str(valor).strip()
            if nome_atributo == 'href' and not re.fullmatch(r'#[A-Za-z0-9_.:-]+', texto):
                _composicao_falhar(f'{campo}: só referências href internas (#id) são aceitas em SVG.', 'svg_inseguro')
        for valor in textos:
            texto = str(valor).strip()
            inicios_url = list(re.finditer(r'url\s*\(', texto, re.I))
            chamadas_url = list(re.finditer(r'url\s*\(\s*([^)]*?)\s*\)', texto, re.I))
            if len(inicios_url) != len(chamadas_url):
                _composicao_falhar(f'{campo}: SVG contém uma referência url() inválida.', 'svg_inseguro')
            for chamada_url in chamadas_url:
                referencia = chamada_url.group(1).strip().strip('\'\"')
                if not re.fullmatch(r'#[A-Za-z0-9_.:-]+', referencia):
                    _composicao_falhar(f'{campo}: só referências url(#id) internas são aceitas em SVG.', 'svg_inseguro')
            if '@import' in texto.lower():
                _composicao_falhar(f'{campo}: SVG com CSS @import não é aceito.', 'svg_inseguro')
    return bruto


def analisar_composicao(dados, largura_mm, project_dir):
    import math

    if isinstance(largura_mm, bool) or not isinstance(largura_mm, (int, float)) or not math.isfinite(largura_mm) or largura_mm <= 0:
        _composicao_falhar('A largura em milímetros precisa ser positiva.')
    recursos = dados.get('resources')
    instancias = dados.get('instancias')
    setas = dados.get('setas', [])
    if not isinstance(recursos, list) or not recursos:
        _composicao_falhar('composicao.resources precisa ser uma lista não vazia de {id, imagem}.')
    if not isinstance(instancias, list) or not instancias:
        _composicao_falhar('composicao.instancias precisa ser uma lista não vazia.')
    if len(instancias) > 80:
        _composicao_falhar('A composição aceita no máximo 80 instâncias por figura.')
    if not isinstance(setas, list) or len(setas) > 240:
        _composicao_falhar('composicao.setas precisa ser uma lista com no máximo 240 conectores.')

    mapa_recursos = {}
    for indice, recurso in enumerate(recursos):
        campo = f'recursos[{indice}]'
        if not isinstance(recurso, dict):
            _composicao_falhar(f'{campo}: esperado objeto {{id, imagem}}.')
        id_recurso = texto_do_diagrama(recurso.get('id'), f'{campo}.id').strip()
        if not id_recurso or id_recurso in mapa_recursos:
            _composicao_falhar(f'{campo}.id: informe um identificador único não vazio.')
        caminho = _composicao_caminho_imagem(recurso.get('imagem'), project_dir, f'{campo}.imagem')
        if caminho.suffix.lower() == '.png':
            conteudo_png = caminho.read_bytes()
            assinatura = conteudo_png[:8]
            if assinatura != PNG_ASSINATURA:
                _composicao_falhar(f'{campo}.imagem: arquivo PNG inválido.', 'png_invalido')
            if len(conteudo_png) < 24:
                _composicao_falhar(f'{campo}.imagem: PNG truncado.', 'png_invalido')
            largura_px = int.from_bytes(conteudo_png[16:20], 'big')
            altura_px = int.from_bytes(conteudo_png[20:24], 'big')
            if largura_px < 1 or altura_px < 1 or largura_px > 8192 or altura_px > 8192 or largura_px * altura_px > 24_000_000:
                _composicao_falhar(f'{campo}.imagem: dimensões PNG fora do limite de 8192 px por lado e 24 MP.',
                                   'png_grande_demais')
        else:
            _composicao_svg_seguro(caminho, f'{campo}.imagem')
        mapa_recursos[id_recurso] = {'id': id_recurso, 'imagem': recurso['imagem'], 'caminho': caminho}

    ids = set()
    normalizadas = []
    for indice, instancia in enumerate(instancias):
        campo = f'instancias[{indice}]'
        if not isinstance(instancia, dict):
            _composicao_falhar(f'{campo}: esperado objeto {{id, recurso, rotulo, estado?, x?, y?}}.')
        id_instancia = texto_do_diagrama(instancia.get('id'), f'{campo}.id').strip()
        recurso_id = texto_do_diagrama(instancia.get('recurso'), f'{campo}.recurso').strip()
        rotulo = texto_do_diagrama(instancia.get('rotulo'), f'{campo}.rotulo').strip()
        estado = texto_do_diagrama(instancia.get('estado', ''), f'{campo}.estado').strip()
        if not id_instancia or id_instancia in ids:
            _composicao_falhar(f'{campo}.id: informe um identificador único não vazio.')
        if recurso_id not in mapa_recursos:
            _composicao_falhar(f'{campo}.recurso: recurso {recurso_id!r} não existe.', 'recurso_ausente')
        if not rotulo:
            _composicao_falhar(f'{campo}.rotulo precisa ser texto não vazio.')
        item = {'id': id_instancia, 'recurso': recurso_id, 'rotulo': rotulo, 'estado': estado}
        for coordenada in ('x', 'y'):
            if coordenada in instancia:
                valor = numero_do_diagrama(instancia[coordenada], f'{campo}.{coordenada}')
                if not math.isfinite(valor):
                    _composicao_falhar(f'{campo}.{coordenada}: coordenada precisa ser finita.')
                item[coordenada] = valor
        ids.add(id_instancia)
        normalizadas.append(item)

    setas_normalizadas = []
    for indice, seta in enumerate(setas):
        campo = f'setas[{indice}]'
        if not isinstance(seta, dict):
            _composicao_falhar(f'{campo}: esperado objeto {{de, para, rotulo?, estilo?}}.')
        origem = texto_do_diagrama(seta.get('de'), f'{campo}.de').strip()
        destino = texto_do_diagrama(seta.get('para'), f'{campo}.para').strip()
        rotulo = texto_do_diagrama(seta.get('rotulo', ''), f'{campo}.rotulo').strip()
        estilo = seta.get('estilo', 'solida')
        if origem not in ids or destino not in ids:
            _composicao_falhar(f'{campo}: origem e destino precisam citar instâncias existentes.', 'seta_sem_instancia')
        if origem == destino:
            _composicao_falhar(f'{campo}: conectores de retorno à própria instância não são aceitos.', 'seta_circular')
        if estilo not in ('solida', 'tracejada', 'pontilhada'):
            _composicao_falhar(f'{campo}.estilo aceita solida, tracejada ou pontilhada.')
        setas_normalizadas.append({'de': origem, 'para': destino, 'rotulo': rotulo, 'estilo': estilo})

    margem = 6.0
    vao_x = 18.0
    vao_y = 12.0
    largura_minima = 22.0
    colunas_possiveis = max(1, int((float(largura_mm) - 2 * margem + vao_x) // (largura_minima + vao_x)))
    colunas = min(len(normalizadas), colunas_possiveis, max(1, math.ceil(math.sqrt(len(normalizadas)))))
    largura_celula = (float(largura_mm) - 2 * margem - vao_x * (colunas - 1)) / colunas
    if largura_celula < largura_minima:
        _composicao_falhar(f'A largura de {largura_mm:g} mm não comporta uma célula de 22 mm; aumente --largura-mm.')
    max_caracteres = max(8, int((largura_celula - 6) / 1.05))

    def linhas_estimadas(texto):
        import textwrap
        return max(1, sum(max(1, len(textwrap.wrap(parte, width=max_caracteres, break_long_words=True,
                                                      break_on_hyphens=False)))
                         for parte in texto.splitlines() or ['']))

    for item in normalizadas:
        linhas_rotulo = linhas_estimadas(item['rotulo'])
        linhas_estado = linhas_estimadas(item['estado']) if item['estado'] else 0
        item['largura'] = largura_celula
        item['altura'] = max(24.0, 18.0 + linhas_rotulo * 3.4 + linhas_estado * 3.2)

    total_linhas = math.ceil(len(normalizadas) / colunas)
    alturas_linha = [0.0] * total_linhas
    for indice, item in enumerate(normalizadas):
        alturas_linha[indice // colunas] = max(alturas_linha[indice // colunas], item['altura'])
    altura_auto = 2 * margem + sum(alturas_linha) + vao_y * (total_linhas - 1)
    y_linhas = []
    topo = altura_auto - margem
    for altura_linha in alturas_linha:
        y_linhas.append(topo - altura_linha / 2)
        topo -= altura_linha + vao_y

    for indice, item in enumerate(normalizadas):
        linha, coluna = divmod(indice, colunas)
        item['x_auto'] = margem + largura_celula / 2 + coluna * (largura_celula + vao_x)
        item['y_auto'] = y_linhas[linha]
        item['x'] = item.get('x', item['x_auto'])
        item['y'] = item.get('y', item['y_auto'])

    altura = max(altura_auto, max(item['y'] + item['altura'] / 2 + margem for item in normalizadas))
    if altura > 240.0:
        _composicao_falhar(f'A composição ocuparia {altura:.0f} mm de altura. Reduza ou divida o diagrama; o limite é 240 mm.',
                           'composicao_alta_demais', alturaMm=altura, limiteAlturaMm=240)
    for item in normalizadas:
        if item['x'] - item['largura'] / 2 < margem - 0.01 or item['x'] + item['largura'] / 2 > float(largura_mm) - margem + 0.01:
            _composicao_falhar(f'Instância {item["id"]!r} sai da largura útil; ajuste x ou aumente --largura-mm.', 'instancia_cortada', id=item['id'])
        if item['y'] - item['altura'] / 2 < margem - 0.01 or item['y'] + item['altura'] / 2 > altura - margem + 0.01:
            _composicao_falhar(f'Instância {item["id"]!r} sai da altura útil; ajuste y.', 'instancia_cortada', id=item['id'])
    for indice, a in enumerate(normalizadas):
        for b in normalizadas[indice + 1:]:
            sobrepoe_x = abs(a['x'] - b['x']) < (a['largura'] + b['largura']) / 2 - 0.01
            sobrepoe_y = abs(a['y'] - b['y']) < (a['altura'] + b['altura']) / 2 - 0.01
            if sobrepoe_x and sobrepoe_y:
                _composicao_falhar(f'Instâncias {a["id"]!r} e {b["id"]!r} se sobrepõem; ajuste x/y.',
                                   'instancias_sobrepostas', ids=[a['id'], b['id']])

    return {'recursos': mapa_recursos, 'instancias': normalizadas,
            'setas': setas_normalizadas, 'largura': float(largura_mm), 'altura': altura,
            'larguraCelula': largura_celula}


def tikz_composicao(dados, largura_mm, project_dir, caminhos_render=None):
    """Gera cartões de recursos e conectores com posições em milímetros."""
    layout = analisar_composicao(dados, largura_mm, project_dir)
    caminhos_render = caminhos_render or {}
    fonte = _fonte_do_diagrama(largura_mm, len(layout['instancias']))
    corpo = [f'\\begin{{tikzpicture}}[x=1mm,y=1mm,font=\\fontsize{{{fonte:g}}}{{{fonte * 1.2:g}}}\\selectfont]',
             f'\\path[use as bounding box] (0,0) rectangle ({layout["largura"]:.2f},{layout["altura"]:.2f});']
    posicoes = {}
    nomes_tikz = {}
    for indice, item in enumerate(layout['instancias']):
        nome_tikz = f'composicao{indice}'
        nomes_tikz[item['id']] = nome_tikz
        recurso = layout['recursos'][item['recurso']]
        caminho_imagem = caminhos_render.get(item['recurso'], item['recurso'] and recurso['imagem'])
        estado = item['estado'].casefold()
        if estado in ('ativo', 'active', 'concluído', 'concluido', 'feito'):
            estilo = 'fill=black!18,draw=black'
        elif estado in ('inativo', 'inactive', 'espera', 'aguardando'):
            estilo = 'fill=white,draw=black,dashed'
        elif estado in ('pendente', 'pending'):
            estilo = 'fill=white,draw=black,dotted'
        elif estado in ('bloqueado', 'bloqueada', 'erro', 'alerta'):
            estilo = 'fill=black!8,draw=black,very thick'
        else:
            estilo = 'fill=white,draw=black'
        rotulo = _escapar_no_tikz(item['rotulo'])
        estado_texto = _escapar_no_tikz(item['estado'])
        largura_texto = max(12.0, item['largura'] - 6.0)
        largura_imagem = max(10.0, item['largura'] - 10.0)
        image_path = str(caminho_imagem).replace('}', '')
        conteudo = f'\\includegraphics[width={largura_imagem:.2f}mm,height=10mm,keepaspectratio]{{\\detokenize{{{image_path}}}}}\\\\[2pt]\\textbf{{{rotulo}}}'
        if estado_texto:
            conteudo += f'\\\\[2pt]\\fbox{{{estado_texto}}}'
        corpo.append(f'\\node[draw,rounded corners=1mm,{estilo},align=center,text width={largura_texto:.2f}mm,minimum width={item["largura"]:.2f}mm,minimum height={item["altura"]:.2f}mm,inner sep=2mm] ({nome_tikz}) at ({item["x"]:.2f},{item["y"]:.2f}) {{{conteudo}}};')
        posicoes[item['id']] = (item['x'], item['y'])

    for seta in layout['setas']:
        de = seta['de']
        para = seta['para']
        dx = posicoes[para][0] - posicoes[de][0]
        dy = posicoes[para][1] - posicoes[de][1]
        if abs(dx) >= abs(dy):
            ancora_de, ancora_para = ('east', 'west') if dx >= 0 else ('west', 'east')
        else:
            ancora_de, ancora_para = ('north', 'south') if dy >= 0 else ('south', 'north')
        estilo = {'solida': 'semithick', 'tracejada': 'semithick,dashed',
                  'pontilhada': 'semithick,dotted'}[seta['estilo']]
        rotulo = seta['rotulo']
        meio = ''
        if rotulo:
            meio = f' node[midway,fill=white,inner sep=1pt,font=\\fontsize{{{fonte:g}}}{{{fonte * 1.2:g}}}\\selectfont] {{{_escapar_no_tikz(rotulo)}}}'
        corpo.append(f'\\draw[->,{estilo}] ({nomes_tikz[de]}.{ancora_de}) --{meio} ({nomes_tikz[para]}.{ancora_para});')
    corpo.append('\\end{tikzpicture}')
    return '\n'.join(corpo), []


def rasterizar_composicao_com_assets_local(dados, largura_mm, project_dir, dpi=300):
    """Renderiza sem rede e devolve os PNGs dos recursos referenciados pelo TikZ."""
    import os
    import shutil
    import subprocess
    import tempfile
    import hashlib
    from pathlib import Path

    layout = analisar_composicao(dados, largura_mm, project_dir)
    svg_ids = [id_recurso for id_recurso, recurso in layout['recursos'].items()
               if recurso['caminho'].suffix.lower() == '.svg']
    conversor = None
    if svg_ids:
        conversor = shutil.which('magick') or shutil.which('convert')
        if conversor is None:
            _composicao_falhar('Recursos SVG requerem ImageMagick com delegate RSVG (magick ou convert). '
                               'Instale a dependência local e tente novamente; nenhum arquivo do projeto foi gravado.',
                               'conversor_svg_ausente')
    with tempfile.TemporaryDirectory(prefix='.artbook-composicao-') as pasta:
        temporario = Path(pasta)
        caminhos = {}
        arquivos = {}
        assets = {}
        for indice, (id_recurso, recurso) in enumerate(layout['recursos'].items()):
            origem = recurso['caminho']
            if origem.suffix.lower() == '.png':
                caminho_relativo = recurso['imagem']
                conteudo_png = origem.read_bytes()
            else:
                caminho_png = temporario / f'recurso-{indice}.png'
                argumentos = [conversor]
                if Path(conversor).name == 'magick':
                    argumentos.append('convert')
                argumentos.extend(['-limit', 'memory', '128MiB', '-limit', 'map', '256MiB',
                                   '-limit', 'width', '4096', '-limit', 'height', '4096',
                                   '-density', '144', str(origem), '-background', 'white',
                                   '-alpha', 'remove', '-alpha', 'off', str(caminho_png)])
                # O ImageMagick pode delegar ao Inkscape, que se registra no D-Bus: dois ao
                # mesmo tempo colidem e um deles cai. Sem barramento, cada um roda sozinho.
                try:
                    resultado = subprocess.run(argumentos, stdin=subprocess.DEVNULL,
                                               stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                                               text=True, timeout=30, check=False,
                                               env={**os.environ, 'DBUS_SESSION_BUS_ADDRESS': 'disabled:'})
                except subprocess.TimeoutExpired:
                    _composicao_falhar(f'A conversão local do SVG {recurso["imagem"]!r} excedeu 30 segundos.',
                                       'conversao_svg_tempo_esgotado')
                if resultado.returncode != 0 or not caminho_png.is_file():
                    _composicao_falhar(f'ImageMagick/RSVG não conseguiu converter {recurso["imagem"]!r}.',
                                       'conversao_svg_falhou', log=(resultado.stderr or '')[-3000:])
                if caminho_png.stat().st_size > 16 * 1024 * 1024 or caminho_png.read_bytes()[:8] != PNG_ASSINATURA:
                    _composicao_falhar(f'A conversão SVG {recurso["imagem"]!r} excede 16 MiB ou não produziu PNG válido.',
                                       'conversao_svg_falhou')
                conteudo_png = caminho_png.read_bytes()
                sha = hashlib.sha256(conteudo_png).hexdigest()
                caminho_relativo = f'imagens/{sha[:24]}.png'
                assets[caminho_relativo] = conteudo_png
            caminhos[id_recurso] = caminho_relativo
            arquivos[caminho_relativo] = conteudo_png
        tikz, avisos = tikz_composicao(dados, largura_mm, project_dir, caminhos)
        png = rasterizar_tikz_png_local(tikz, dpi, arquivos)
        return tikz, png, avisos, assets, caminhos


def rasterizar_composicao_local(dados, largura_mm, project_dir, dpi=300):
    tikz, png, avisos, _, _ = rasterizar_composicao_com_assets_local(dados, largura_mm, project_dir, dpi)
    return tikz, png, avisos


def rasterizar_png_diagrama_local(tikz, dados, largura_mm, project_dir, dpi=300):
    if dados.get('tipo') == 'composicao':
        _, conteudo, _, _, _ = rasterizar_composicao_com_assets_local(dados, largura_mm, project_dir, dpi)
        return conteudo
    return rasterizar_tikz_png_local(tikz, dpi)
`;
