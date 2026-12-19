#!/usr/bin/env python3
"""filepath: web/servidor/serve.py
Servidor de desenvolvimento do protótipo. Substitui
`python3 -m http.server` e força o navegador a sempre buscar a versão mais
recente do disco (sem isso, mudanças em .js ficam invisíveis até hard-refresh).

Rotas de persistência:
- GET  /api/projetos - Lista todos os projetos
- POST /api/projetos - Cria novo projeto
- GET  /api/projetos/{id} - Abre um projeto
- PUT  /api/projetos/{id} - Salva um projeto
- DELETE /api/projetos/{id} - Deleta um projeto
- POST /api/projetos/{id}/renomear - Renomeia a pasta do projeto
- GET  /api/projetos/{id}/carimbo - Impressão barata do arquivo (mtime, tamanho), para o editor vigiar mudanças externas
- POST /api/exportar - Pacote LaTeX (.zip) a partir do .tex/.bib gerados no editor

Uso:
    ./web/scripts/abrir.sh                      # o jeito normal: libera a porta e sobe
    python3 web/backend/serve.py [PORTA]    # padrão 8765
"""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlsplit
import base64
import glob
import hashlib
import io
import json
import mimetypes
import os
import re
import shutil
import sys
import tempfile
import unicodedata
import urllib.error
import urllib.request
import zipfile

try:
    from .projeto_ndjson import decodificar as decodificar_projeto_ndjson
except ImportError:  # execução direta: python3 servidor/serve.py
    from projeto_ndjson import decodificar as decodificar_projeto_ndjson

LIMITE_IMAGEM = 40 * 1024 * 1024
VERSAO_PACOTE_CUDA = '1.0.0'
ARQUIVOS_AGENTE_PERMITIDOS = {
    'AGENTS.md', 'CLAUDE.md', 'GUIA-RECURSOS.md', 'artbook.py', 'artbook.schema.json',
    '.claude/skills/editar-projeto-artbook/SKILL.md',
    '.agents/skills/editar-projeto-artbook/SKILL.md',
}


def ambiente(sufixo, padrao=''):
    """Lê `MEUTEMPLATE_<SUFIXO>`, com queda para o prefixo antigo `ARTBOOK_<SUFIXO>`.

    A renomeação do produto trocou o prefixo das variáveis de ambiente. Durante a
    transição aceitamos os dois, para que o intervalo entre o deploy do código e o
    ajuste das variáveis no Railway não derrube o volume de dados nem a URL de
    sinalização — falha silenciosa, que é o pior tipo. Remover a queda depois que
    o painel estiver atualizado (docs/arquitetura/RENOMEACAO-MEUTEMPLATE.md §4.3).
    """
    novo = os.environ.get('MEUTEMPLATE_' + sufixo)
    if novo is not None:
        return novo
    return os.environ.get('ARTBOOK_' + sufixo, padrao)


def aceita_codificacao(cabecalho, codificacao):
    """Diz se o `Accept-Encoding` aceita a codificação (respeita `q=0` e maiúsculas)."""
    for item in (cabecalho or '').split(','):
        nome, *parametros = item.strip().split(';')
        if nome.strip().lower() != codificacao:
            continue
        qualidade = 1.0
        for parametro in parametros:
            chave, _, valor = parametro.partition('=')
            if chave.strip().lower() == 'q':
                try:
                    qualidade = float(valor)
                except ValueError:
                    qualidade = 0.0
        return qualidade > 0
    return False


# Todos os caminhos de runtime são relativos a web/. A aplicação não depende
# da pasta que contém este diretório.
WEB_ROOT = Path(__file__).resolve().parent.parent
ROOT = WEB_ROOT / 'frontend'
ARQUIVOS_PACOTE_CUDA = (
    ('estilo.css', ROOT / 'css' / 'cuda.css', 'text/css; charset=utf-8'),
    ('cuda.py', ROOT / 'pacotes' / 'cuda' / 'cuda.py', 'text/x-python; charset=utf-8'),
    ('REGRAS.md', ROOT / 'pacotes' / 'cuda' / 'REGRAS.md', 'text/markdown; charset=utf-8'),
)
# O build de produção é copiado aqui pelo Dockerfile. Em desenvolvimento
# servimos o frontend-fonte (Vite cuida dos módulos Svelte).
RAIZ_PUBLICA = Path(ambiente('FRONTEND_DIR', str(ROOT))).resolve()
# Railway pode montar um volume e apontar MEUTEMPLATE_DATA_DIR para ele. Localmente,
# os dados continuam dentro de web/ para a pasta poder ser movida inteira.
DIRETORIO_DADOS = Path(ambiente('DATA_DIR', str(WEB_ROOT))).resolve()
DIRETORIO_PROJETOS = DIRETORIO_DADOS / 'projetos'

# Imagens. Cada projeto guarda as suas em projetos/<id>/imagens/, e o bloco
# grava só o caminho relativo "imagens/<nome>" — o mesmo que o .tex usa, então
# a pasta do projeto copiada para outro lugar continua completa.
#
# Sem projeto aberto, o envio vai para a pasta de imagens de dados, que serve
# de área de espera: ao criar o projeto, as imagens usadas são copiadas para
# dentro dele (ver trazer_imagens).
#
# O editor dá a cada imagem o nome do hash do conteúdo. Mesmo nome = mesma
# imagem, então procurar o arquivo em qualquer uma dessas pastas é seguro.
IMAGENS_SEM_PROJETO = DIRETORIO_DADOS / 'imagens'
NOME_IMAGEM = re.compile(r'imagens/([A-Za-z0-9][A-Za-z0-9._-]*)')
URL_SINALIZADOR = ambiente('SIGNALING_WS_URL').strip()
ICE_SERVERS = ambiente('ICE_SERVERS').strip()
MODO = ambiente('MODE', 'self-host').strip().lower() or 'self-host'
URL_EMPRESA = ambiente('ENTERPRISE_URL').strip()


def servidores_ice():
    """Lista de servidores ICE (STUN/TURN) de `MEUTEMPLATE_ICE_SERVERS` em JSON.
    Vazio ou inválido devolve [] — só candidatos host, suficiente em LAN."""
    if not ICE_SERVERS:
        return []
    try:
        valor = json.loads(ICE_SERVERS)
    except ValueError:
        return []
    return valor if isinstance(valor, list) else []


def achar_imagem(nome, projeto=None):
    """Arquivo de `imagens/<nome>`: no projeto dado, na pasta de espera ou em
    qualquer outro projeto. None se não existe em lugar nenhum."""
    candidatos = [projeto / 'imagens' / nome] if projeto else []
    candidatos.append(IMAGENS_SEM_PROJETO / nome)
    if DIRETORIO_PROJETOS.is_dir():
        candidatos += sorted(DIRETORIO_PROJETOS.glob('*/imagens/' + glob.escape(nome)))
    return next((c for c in candidatos if c.is_file()), None)


def imagens_usadas(valor):
    """Nomes de `imagens/<nome>` em qualquer campo do projeto (figura, prancha...)."""
    if isinstance(valor, str):
        achado = NOME_IMAGEM.fullmatch(valor.strip())
        return {achado.group(1)} if achado else set()
    if isinstance(valor, dict):
        valor = list(valor.values())
    if isinstance(valor, list):
        return set().union(*(imagens_usadas(v) for v in valor))
    return set()


def copiar_arquivo(origem, destino):
    """Cópia atômica (temporário + os.replace) com permissão de arquivo comum."""
    destino.parent.mkdir(exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=destino.parent, delete=False) as arquivo:
        temporario = Path(arquivo.name)
    try:
        shutil.copyfile(origem, temporario)
        os.chmod(temporario, 0o644)
        os.replace(temporario, destino)
    except BaseException:
        temporario.unlink(missing_ok=True)
        raise


def trazer_imagens(caminho_proj, projeto):
    """Copia para <projeto>/imagens/ as imagens que ele usa e que ainda não
    estão lá (enviadas antes de o projeto existir, vindas de "salvar como" de
    outro projeto, ou de um projeto antigo). Devolve as que não achou."""
    faltando = []
    for nome in sorted(imagens_usadas(projeto)):
        destino = caminho_proj / 'imagens' / nome
        if destino.is_file():
            continue
        origem = achar_imagem(nome)
        if origem:
            copiar_arquivo(origem, destino)
        else:
            faltando.append(nome)
    return faltando


def todas_imagens_em_uso():
    """Retorna conjunto de nomes de imagens em uso por todos os projetos salvos."""
    usadas = set()
    if DIRETORIO_PROJETOS.is_dir():
        for entrada in DIRETORIO_PROJETOS.iterdir():
            if entrada.is_dir() and (entrada / 'projeto.ndjson').is_file():
                try:
                    conteudo = decodificar_projeto_ndjson((entrada / 'projeto.ndjson').read_bytes())
                    usadas.update(imagens_usadas(conteudo))
                except Exception:
                    pass
    return usadas


def listar_orfas():
    """Varre a pasta de espera e as pastas dos projetos procurando imagens não utilizadas."""
    usadas = todas_imagens_em_uso()
    orfas = []

    # 1. Imagens na espera (IMAGENS_SEM_PROJETO) que não estão em uso
    if IMAGENS_SEM_PROJETO.is_dir():
        for img in sorted(IMAGENS_SEM_PROJETO.iterdir()):
            if img.is_file() and img.name not in usadas:
                orfas.append({
                    'nome': img.name,
                    'caminho': f'imagens/{img.name}',
                    'bytes': img.stat().st_size,
                    'modificado': img.stat().st_mtime,
                    'origem': 'espera',
                    'arquivo': img,
                })

    # 2. Imagens dentro de projetos que não são usadas pelo próprio projeto nem por nenhum outro
    if DIRETORIO_PROJETOS.is_dir():
        for pasta_proj in sorted(DIRETORIO_PROJETOS.iterdir()):
            pasta_img = pasta_proj / 'imagens'
            if pasta_img.is_dir():
                for img in sorted(pasta_img.iterdir()):
                    if img.is_file() and img.name not in usadas:
                        orfas.append({
                            'nome': img.name,
                            'caminho': f'projetos/{pasta_proj.name}/imagens/{img.name}',
                            'bytes': img.stat().st_size,
                            'modificado': img.stat().st_mtime,
                            'origem': f'projeto:{pasta_proj.name}',
                            'arquivo': img,
                        })
    return orfas
mimetypes.add_type('font/otf', '.otf')
mimetypes.add_type('font/ttf', '.ttf')

# ---------------------------------------------------------------------------
# PACOTE LaTeX POR PERFIL
#
# O contrato é o MESMO JSON que o frontend lê para montar o preâmbulo
# (`frontend/exportacao-latex.json`): aqui ele diz QUAIS arquivos entram no .zip
# e o que o README do pacote diz; lá, qual classe e quais opções o `.tex` leva.
# Uma origem só — foi uma lista de perfis duplicada que fez o card da USP não
# aplicar nada (ver `frontend/src/app.ts::sincronizarOpcoesDoEstilo`).
# ---------------------------------------------------------------------------
MANIFESTO_LATEX = ROOT / 'exportacao-latex.json'
_PACOTES = {'mtime': None, 'dados': {}}


def pacote_do_perfil(perfil):
    """A entrada do manifesto para o perfil (ou a do artbook, se desconhecido)."""
    try:
        mtime = MANIFESTO_LATEX.stat().st_mtime
    except OSError:
        return None
    if _PACOTES['mtime'] != mtime:
        try:
            _PACOTES['dados'] = json.loads(MANIFESTO_LATEX.read_text(encoding='utf-8'))
            _PACOTES['mtime'] = mtime
        except (OSError, ValueError):
            return None
    perfis = _PACOTES['dados'].get('perfis') or {}
    return perfis.get(str(perfil or '')) or perfis.get('artbook')


def _caminho_na_raiz(relativo):
    """Resolve um caminho relativo DENTRO da raiz do repositório, ou None.

    Os caminhos vêm do NOSSO manifesto, nunca do cliente — mas a validação é a
    mesma de qualquer caminho que chega de fora: nada de `..` e nada fora de
    WEB_ROOT.
    """
    if not relativo:
        return None
    caminho = (WEB_ROOT / str(relativo)).resolve()
    try:
        caminho.relative_to(WEB_ROOT)
    except ValueError:
        return None
    return caminho


def arquivos_da_classe(pacote):
    """{nome no zip: bytes} — a classe do perfil e os adaptadores nossos.

    A pasta da classe vai INTEIRA quando o manifesto diz `todos` (é o caso das
    classes vendorizadas: os `.def`/`.babel` que a classe carrega, mais o
    `LICENSE`/`LEIA-ME`, que é o que a licença manda distribuir junto).
    """
    arquivos = {}
    origem = pacote.get('arquivosDeClasse') or {}
    pasta = _caminho_na_raiz(origem.get('pasta'))
    if pasta and pasta.is_dir():
        if origem.get('todos'):
            # RECURSIVO: a pasta da classe tem subpasta (`Cap0/ita_logo.jpg`, que
            # a capa do TG inclui por esse caminho) e o caminho relativo é
            # preservado dentro do zip.
            candidatos = sorted(c for c in pasta.rglob('*') if c.is_file())
        else:
            candidatos = [pasta / str(nome) for nome in (origem.get('arquivos') or [])]
        for caminho in candidatos:
            resolvido = caminho.resolve()
            try:
                relativo = resolvido.relative_to(pasta)
            except ValueError:
                continue
            if resolvido.is_file():
                arquivos.setdefault(str(relativo), resolvido.read_bytes())
    for nome in pacote.get('adaptadores') or []:
        caminho = _caminho_na_raiz(f'referencia/adaptadores/{nome}.sty')
        if caminho and caminho.is_file():
            arquivos[caminho.name] = caminho.read_bytes()
    # O núcleo comum vai junto SEMPRE que há adaptador: todo adaptador de perfil
    # carrega `meutemplate-academico` no topo (`\RequirePackage`). O manifesto
    # lista só o adaptador do perfil — o núcleo é dependência dele, como os
    # `.babel` são da classe.
    if pacote.get('adaptadores'):
        nucleo = _caminho_na_raiz('referencia/adaptadores/meutemplate-academico.sty')
        if nucleo and nucleo.is_file():
            arquivos[nucleo.name] = nucleo.read_bytes()
    return arquivos


def readme_do_pacote(perfil, pacote):
    """O README que vai DENTRO do .zip — muda por perfil (motor, pacotes, aviso)."""
    motor = str(pacote.get('motor') or 'xelatex')
    dependencias = [str(nome) for nome in (pacote.get('dependencias') or [])]
    observacoes = str(pacote.get('observacoes') or '').strip()
    linhas = [
        f'# Pacote LaTeX — {perfil}',
        '',
        'Gerado pelo editor. Compila sozinho, sem a pasta original do editor.',
        '',
        '## Compilar',
        '',
        f'    {motor} capitulo.tex',
        '    bibtex capitulo        # só se houver referencias.bib',
        f'    {motor} capitulo.tex',
        f'    {motor} capitulo.tex',
        '',
    ]
    if pacote.get('aproximado'):
        linhas += ['## AVISO: este pacote e uma APROXIMACAO', '',
                   'O modelo oficial deste perfil nao foi publicado em LaTeX. O .tex',
                   'reproduz a NORMA escrita, nao um modelo oficial — a previa do editor',
                   '(Imprimir / PDF) e o caminho fiel.', '']
    if observacoes:
        linhas += ['## Observacoes', '', observacoes, '']
    if dependencias:
        linhas += [
            '## Pacotes do TeX Live',
            '',
            '    tlmgr install ' + ' '.join(dependencias),
            '',
            'Na distro, o nome e `texlive-<pacote>` (Fedora/Debian). Se o bibtex',
            'reclamar de "I found no style file", e a `abntex2` que falta.',
            '',
        ]
    if pacote.get('fontes'):
        linhas += [
            '## Fontes',
            '',
            'A pasta `fonts/` traz as fontes da classe. Com pdfLaTeX elas nao sao',
            'usadas (a classe cai no `tgheros` do sistema).',
            '',
        ]
    linhas += [
        '## Sobre a paginacao',
        '',
        'A paginacao do PDF pode diferir um pouco da previa no navegador: o editor',
        'imita o modelo, mas quem decide a quebra final de pagina e o TeX.',
        '',
    ]
    return '\n'.join(linhas)


class NoCacheHandler(SimpleHTTPRequestHandler):
    """Servidor estático que NUNCA deixa o navegador cachear.

    O servidor padrão do Python não envia Cache-Control. Combinado com o cache
    HTTP dos navegadores, isso significa que editar um .js e dar F5 na página
    pode carregar a versão antiga do disco. Enviando 'no-store' em todas as
    respostas, o navegador é obrigado a revalidar (e como o servidor não tem
    ETag/Last-Modified estáveis, recarrega do zero).
    """

    def end_headers(self):
        # Por padrão, os assets do editor nunca são cacheados. Recursos do
        # pacote CUDA podem sobrescrever isso apenas por resposta, com URL
        # versionada e ETag; a exceção não vaza para a próxima requisição.
        cache_control = getattr(self, '_cache_control_resposta', None)
        if cache_control:
            self.send_header('Cache-Control', cache_control)
        else:
            self.send_header('Cache-Control', 'no-store, no-cache, must-revalidate')
            self.send_header('Pragma', 'no-cache')
            self.send_header('Expires', '0')
        super().end_headers()
        if hasattr(self, '_cache_control_resposta'):
            del self._cache_control_resposta

    def send_response(self, code, message=None):
        # send_response é chamado em TUDO (GET, HEAD, erros, 304). Inserir o
        # anti-cache ANTES de super() garante que mesmo um HEAD request ou um
        # 304 (Not Modified) receba o header.
        super().send_response(code, message)
        # Não chamamos send_header aqui — end_headers já cuida. Manter o
        # cabeçalho em UM lugar só reduz o risco de divergência.

    def translate_path(self, path):
        """Resolve arquivos no build/frontend e depois nos assets de web/.

        O fallback permite servir também os arquivos auxiliares empacotados
        pela aplicação, sem acessar diretórios externos.
        """
        rel = unquote(urlsplit(path).path).lstrip('/') or 'index.html'
        for base in (RAIZ_PUBLICA, WEB_ROOT):
            candidato = (base / rel).resolve()
            try:
                candidato.relative_to(base)
            except ValueError:
                continue           # tentou escapar da raiz: ignora
            if candidato.is_file():
                return str(candidato)
        # <img src="imagens/..."> da folha: a imagem pode estar dentro de um projeto.
        achado = NOME_IMAGEM.fullmatch(rel)
        if achado:
            imagem = achar_imagem(achado.group(1))
            if imagem:
                return str(imagem)
        return str((ROOT / rel).resolve())

    def _servir_brotli(self, caminho):
        """Serve a versão `.br` do BusyTeX quando o navegador aceita Brotli."""
        if not re.fullmatch(r'/busytex/(?:mini/(?:busytex|texlive-mini)|biber)\.(?:js|wasm|data)', caminho):
            return False
        if not aceita_codificacao(self.headers.get('Accept-Encoding'), 'br'):
            return False
        arquivo = Path(self.translate_path(caminho) + '.br')
        if not arquivo.is_file():
            return False
        self.send_response(200)
        self.send_header('Content-Type', self.guess_type(caminho))
        self.send_header('Content-Length', str(arquivo.stat().st_size))
        self.send_header('Content-Encoding', 'br')
        self.send_header('Vary', 'Accept-Encoding')
        self.end_headers()
        with arquivo.open('rb') as entrada:
            self.copyfile(entrada, self.wfile)
        return True

    def responder_json(self, codigo, dados, cabecalhos=None):
        corpo = json.dumps(dados, ensure_ascii=False).encode('utf-8')
        self.send_response(codigo)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(corpo)))
        for nome, valor in (cabecalhos or {}).items():
            self.send_header(nome, valor)
        self.end_headers()
        self.wfile.write(corpo)

    def _responder_asset_pacote(self, corpo, mime, nome, versao_url):
        """Entrega somente assets declarados no manifesto CUDA."""
        etag = '"' + hashlib.sha256(corpo).hexdigest() + '"'
        cache = ('public, max-age=31536000, immutable'
                 if versao_url == VERSAO_PACOTE_CUDA else 'no-store')
        if self.headers.get('If-None-Match') == etag:
            self._cache_control_resposta = cache
            self.send_response(304)
            self.send_header('ETag', etag)
            self.end_headers()
            return
        self._cache_control_resposta = cache
        self.send_response(200)
        self.send_header('Content-Type', mime)
        self.send_header('Content-Length', str(len(corpo)))
        self.send_header('ETag', etag)
        if nome == 'pacote.zip':
            self.send_header('Content-Disposition',
                             f'attachment; filename="pacote-cuda-{VERSAO_PACOTE_CUDA}.zip"')
        self.end_headers()
        self.wfile.write(corpo)

    def _rotear_pacote_cuda(self, caminho):
        """Manifesto/assets opcionais CUDA. Caminhos e fontes são allowlist."""
        if caminho == '/api/pacotes/cuda':
            arquivos = [
                {'nome': nome,
                 'url': f'/api/pacotes/cuda/{nome}?v={VERSAO_PACOTE_CUDA}',
                 'mimeType': mime}
                for nome, _origem, mime in ARQUIVOS_PACOTE_CUDA
            ]
            arquivos.append({
                'nome': 'pacote.zip',
                'url': f'/api/pacotes/cuda/pacote.zip?v={VERSAO_PACOTE_CUDA}',
                'mimeType': 'application/zip',
            })
            self.responder_json(200, {
                'nome': 'diagrama-cuda',
                'versao': VERSAO_PACOTE_CUDA,
                'arquivos': arquivos,
            })
            return True
        if not caminho.startswith('/api/pacotes/cuda/'):
            return False
        nome = caminho.removeprefix('/api/pacotes/cuda/')
        permitidos = {item[0]: item for item in ARQUIVOS_PACOTE_CUDA}
        if nome == 'pacote.zip':
            try:
                conteudo = io.BytesIO()
                with zipfile.ZipFile(conteudo, 'w', compression=zipfile.ZIP_DEFLATED) as pacote:
                    for arquivo, origem, _mime in ARQUIVOS_PACOTE_CUDA:
                        info = zipfile.ZipInfo(arquivo, date_time=(1980, 1, 1, 0, 0, 0))
                        info.compress_type = zipfile.ZIP_DEFLATED
                        info.external_attr = 0o100644 << 16
                        pacote.writestr(info, origem.read_bytes())
                corpo = conteudo.getvalue()
            except OSError as erro:
                self.responder_json(503, {'erro': f'Pacote CUDA indisponível: {erro}'})
                return True
            versao = parse_qs(urlsplit(self.path).query).get('v', [''])[0]
            self._responder_asset_pacote(corpo, 'application/zip', nome, versao)
            return True
        item = permitidos.get(nome)
        if item is None:
            self.responder_json(404, {'erro': 'Asset do pacote CUDA não encontrado.'})
            return True
        nome, origem, mime = item
        try:
            corpo = origem.read_bytes()
        except OSError as erro:
            self.responder_json(503, {'erro': f'Asset do pacote CUDA indisponível: {erro}'})
            return True
        versao = parse_qs(urlsplit(self.path).query).get('v', [''])[0]
        self._responder_asset_pacote(corpo, mime, nome, versao)
        return True

    def responder_ndjson(self, codigo, conteudo, cabecalhos=None):
        corpo = conteudo.encode('utf-8') if isinstance(conteudo, str) else conteudo
        self.send_response(codigo)
        self.send_header('Content-Type', 'application/x-ndjson; charset=utf-8')
        self.send_header('Content-Length', str(len(corpo)))
        for nome, valor in (cabecalhos or {}).items():
            self.send_header(nome, valor)
        self.end_headers()
        self.wfile.write(corpo)

    def _caminho_projeto_seguro(self, id_projeto):
        """Verifica se o caminho do projeto é seguro (não sai de projetos/)."""
        if not id_projeto or id_projeto.startswith('.'):
            return None
        try:
            caminho = (DIRETORIO_PROJETOS / id_projeto).resolve()
            caminho.relative_to(DIRETORIO_PROJETOS.resolve())
            return caminho
        except ValueError:
            return None

    @staticmethod
    def _id_da_rota(caminho, sufixo=None):
        """`/api/projetos/{id}[/sufixo]` → id; qualquer outra forma → None.

        Atenção: `'/api/projetos/x'.split('/')` é `['', 'api', 'projetos', 'x']`.
        """
        partes = caminho.split('/')
        if partes[:3] != ['', 'api', 'projetos']:
            return None
        if sufixo is None and len(partes) == 4:
            return unquote(partes[3]) or None
        if sufixo is not None and len(partes) == 5 and partes[4] == sufixo:
            return unquote(partes[3]) or None
        return None

    @staticmethod
    def _gravar_ndjson_atomico(destino, texto):
        """Arquivo temporário na mesma pasta + os.replace: nunca meio-gravado."""
        bruto = texto.encode('utf-8') if isinstance(texto, str) else texto
        with tempfile.NamedTemporaryFile('wb', dir=destino.parent,
                                         suffix='.tmp', delete=False) as arquivo:
            temporario = Path(arquivo.name)
            try:
                arquivo.write(bruto)
                # NamedTemporaryFile nasce 0600; o projeto é um arquivo comum.
                os.chmod(arquivo.name, 0o644)
            except BaseException:
                temporario.unlink(missing_ok=True)
                raise
        os.replace(temporario, destino)

    def _ler_projeto(self, caminho):
        """Lê projeto.ndjson de forma segura."""
        lido = self._ler_projeto_com_revisao(caminho)
        return lido[0] if lido else None

    @staticmethod
    def _ler_projeto_com_revisao(caminho):
        """(projeto, revisão) ou None. A revisão é o hash dos bytes em disco:
        muda sempre que o arquivo muda, inclusive por fora do editor."""
        try:
            bruto = (caminho / 'projeto.ndjson').read_bytes()
            projeto = decodificar_projeto_ndjson(bruto)
        except (OSError, ValueError, UnicodeDecodeError):
            return None
        if not isinstance(projeto, dict):
            return None
        return projeto, hashlib.sha256(bruto).hexdigest()[:16]

    def _ler_corpo_json(self):
        """Corpo JSON do pedido, ou None se não for JSON válido.

        application/json não é um tipo "simples": outra página não consegue
        mandar isto sem preflight CORS (mesma ideia do X-Artbook-Upload).
        """
        if not (self.headers.get('Content-Type') or '').startswith('application/json'):
            return None
        try:
            return json.loads(self.rfile.read(int(self.headers.get('Content-Length', '0'))))
        except ValueError:
            return None

    def _ler_corpo_projeto_ndjson(self):
        """Corpo NDJSON do projeto; JSON antigo não faz parte do protocolo."""
        if not (self.headers.get('Content-Type') or '').startswith('application/x-ndjson'):
            return None
        try:
            bruto = self.rfile.read(int(self.headers.get('Content-Length', '0')))
            return bruto, decodificar_projeto_ndjson(bruto)
        except (ValueError, UnicodeDecodeError):
            return None

    @staticmethod
    def _id_de_nome(nome):
        """O id é o nome da pasta: letras maiúsculas/minúsculas, dígitos, - e _.

        Acentos caem ("Física" → "Fisica"). O `idDeNome` do
        src/ui/armazem.mts faz a mesma conta para mostrar a prévia.
        """
        sem_acento = ''.join(c for c in unicodedata.normalize('NFKD', str(nome))
                             if not unicodedata.combining(c))
        return re.sub(r'[^A-Za-z0-9_-]+', '-', sem_acento).strip('-_')[:50]

    def _rota_cloud(self, caminho):
        """Verifica se a rota começa com /api/cloud/v1/."""
        return caminho.startswith('/api/cloud/v1/')

    def _autorizar_cloud(self):
        """Em modo self-host, /api/cloud/v1/* é fechado. Em cloud, exige URL de empresa."""
        if MODO == 'self-host' or not URL_EMPRESA:
            self.responder_json(403, {'erro': 'Contas e pagamentos não estão disponíveis no modo self-host.'})
            return False
        return True

    def _proxy_cloud(self, metodo):
        """Repassa requisições /api/cloud/v1/* para o control/enterprise, sem interpretá-las."""
        if not self._autorizar_cloud():
            return
        caminho = urlsplit(self.path).path
        destino = URL_EMPRESA.rstrip('/') + caminho
        try:
            tamanho = int(self.headers.get('Content-Length', '0') or '0')
        except ValueError:
            tamanho = 0
        corpo = self.rfile.read(tamanho) if tamanho > 0 else b''
        req = urllib.request.Request(
            destino,
            data=corpo if metodo != 'GET' else None,
            method=metodo,
        )
        for nome in self.headers:
            if nome.lower() in ('host', 'content-length'):
                continue
            req.add_header(nome, self.headers[nome])
        try:
            with urllib.request.urlopen(req, timeout=30) as resposta:
                self.send_response(resposta.status)
                for nome, valor in resposta.headers.items():
                    if nome.lower() not in ('transfer-encoding', 'content-length', 'connection'):
                        self.send_header(nome, valor)
                dados = resposta.read()
                self.send_header('Content-Length', str(len(dados)))
                self.end_headers()
                self.wfile.write(dados)
        except urllib.error.HTTPError as e:
            self.send_response(e.code)
            for nome, valor in e.headers.items():
                if nome.lower() not in ('transfer-encoding', 'content-length', 'connection'):
                    self.send_header(nome, valor)
            dados = e.read()
            self.send_header('Content-Length', str(len(dados)))
            self.end_headers()
            self.wfile.write(dados)
        except urllib.error.URLError as e:
            self.responder_json(502, {'erro': f'Não foi possível contactar o serviço de contas: {e.reason}'})

    def do_GET(self):
        caminho = urlsplit(self.path).path

        if self._rota_cloud(caminho):
            self._proxy_cloud('GET')
            return
        if caminho == '/api/pacotes/cuda' or caminho.startswith('/api/pacotes/cuda/'):
            self._rotear_pacote_cuda(caminho)
            return
        
        # Rotas de API
        if caminho == '/api/config':
            self.responder_json(200, {
                'sinalizadorWsUrl': URL_SINALIZADOR,
                'iceServers': servidores_ice(),
                'mode': MODO,
                'enterpriseUrl': URL_EMPRESA,
            })
            return

        if caminho == '/api/status':
            self.responder_json(200, {
                'upload': True,
                'projetos': True,
                'pasta': str(DIRETORIO_PROJETOS.resolve()),
            })
            return
        
        if caminho == '/api/projetos':
            projetos = []
            if DIRETORIO_PROJETOS.exists():
                for entrada in DIRETORIO_PROJETOS.iterdir():
                    if entrada.is_dir():
                        caminho_proj = self._caminho_projeto_seguro(entrada.name)
                        if caminho_proj:
                            projeto = self._ler_projeto(caminho_proj)
                            if projeto:
                                blocos = projeto.get('blocks')
                                projetos.append({
                                    'id': entrada.name,
                                    'nome': entrada.name,
                                    'modificado': (caminho_proj / 'projeto.ndjson').stat().st_mtime,
                                    'versao': projeto.get('versao', 1),
                                    'blocos': len(blocos) if isinstance(blocos, list) else 0,
                                    'perfil': (projeto.get('estilo') or {}).get('id') if isinstance(projeto.get('estilo'), dict) else None,
                                })
            self.responder_json(200, {'projetos': projetos})
            return

        if caminho == '/api/imagens/orfas':
            self._listar_imagens_orfas()
            return
        
        id_carimbo = self._id_da_rota(caminho, 'carimbo')
        if id_carimbo is not None:
            # O editor pergunta isto a cada segundo enquanto a aba está visível:
            # um stat, sem ler nem decodificar o arquivo. Quando muda (uma IA,
            # um editor de texto, o Git), ele busca o projeto e confere a revisão.
            caminho_proj = self._caminho_projeto_seguro(id_carimbo)
            try:
                info = (caminho_proj / 'projeto.ndjson').stat() if caminho_proj else None
            except OSError:
                info = None
            if info is None:
                self.responder_json(404, {'erro': 'Projeto não encontrado'})
                return
            self.responder_json(200, {'carimbo': f'{info.st_mtime_ns}-{info.st_size}-{info.st_ino}'})
            return

        if caminho.startswith('/api/projetos/'):
            caminho_proj = self._caminho_projeto_seguro(self._id_da_rota(caminho))
            lido = caminho_proj and self._ler_projeto_com_revisao(caminho_proj)
            if lido:
                projeto, revisao = lido
                try:
                    trazer_imagens(caminho_proj, projeto)
                except OSError:
                    pass  # abrir não pode falhar por isso; a imagem segue servida de onde está
                self.responder_ndjson(200, (caminho_proj / 'projeto.ndjson').read_bytes(),
                                      {'ETag': f'"{revisao}"'})
                return
            self.responder_json(404, {'erro': 'Projeto não encontrado'})
            return
        
        if self._servir_brotli(caminho):
            return
        super().do_GET()

    def do_POST(self):
        caminho = urlsplit(self.path).path
        if self._rota_cloud(caminho):
            self._proxy_cloud('POST')
            return
        if caminho == '/api/projetos':
            self._criar_projeto()
            return
        if urlsplit(self.path).path == '/api/exportar':
            self._exportar_pacote()
            return
        id_renomear = self._id_da_rota(urlsplit(self.path).path, 'renomear')
        if id_renomear is not None:
            self._renomear_projeto(id_renomear)
            return
        id_agente = self._id_da_rota(urlsplit(self.path).path, 'agente')
        if id_agente is not None:
            self._atualizar_arquivos_agente(id_agente)
            return
        if urlsplit(self.path).path == '/api/imagens/limpar-orfas':
            self._limpar_imagens_orfas()
            return
        if urlsplit(self.path).path != '/api/imagens':
            self.responder_json(404, {'erro': 'Destino não encontrado.'})
            return
        # O cabeçalho personalizado impede que outra página envie um formulário
        # simples para gravar arquivos neste servidor local sem preflight CORS.
        if self.headers.get('X-Artbook-Upload') != '1':
            self.responder_json(403, {'erro': 'Envio não autorizado.'})
            return
        try:
            tamanho = int(self.headers.get('Content-Length', '0'))
        except ValueError:
            tamanho = 0
        if not 0 < tamanho <= LIMITE_IMAGEM:
            self.responder_json(413, {'erro': 'A imagem deve ter no máximo 40 MB.'})
            return
        corpo = self.rfile.read(tamanho)
        if len(corpo) != tamanho:
            self.responder_json(400, {'erro': 'Envio incompleto.'})
            return
        if corpo.startswith(b'\x89PNG\r\n\x1a\n'):
            extensao = 'png'
        elif corpo.startswith(b'\xff\xd8\xff'):
            extensao = 'jpg'
        else:
            self.responder_json(415, {'erro': 'Escolha uma imagem PNG ou JPEG.'})
            return
        # Com projeto aberto, a imagem vai para dentro dele; sem, para a espera.
        caminho_proj = self._caminho_projeto_seguro(self.headers.get('X-Artbook-Projeto', ''))
        pasta = caminho_proj / 'imagens' if caminho_proj and caminho_proj.is_dir() else IMAGENS_SEM_PROJETO
        pasta.mkdir(exist_ok=True)
        nome = hashlib.sha256(corpo).hexdigest()[:24] + '.' + extensao
        destino = pasta / nome
        if not destino.exists():
            with tempfile.NamedTemporaryFile(dir=pasta, delete=False) as arquivo:
                temporario = Path(arquivo.name)
                try:
                    arquivo.write(corpo)
                except BaseException:
                    temporario.unlink(missing_ok=True)
                    raise
            os.chmod(temporario, 0o644)
            os.replace(temporario, destino)
        self.responder_json(201, {'url': 'imagens/' + nome})

    def _criar_projeto(self):
        pedido = self._ler_corpo_projeto_ndjson()
        if not pedido:
            self.responder_json(400, {'erro': 'Envie o projeto no formato NDJSON.'})
            return
        bruto, conteudo = pedido
        nome = parse_qs(urlsplit(self.path).query).get('nome', [''])[0]
        id_projeto = self._id_de_nome(nome)
        caminho_proj = self._caminho_projeto_seguro(id_projeto)
        if not caminho_proj:
            self.responder_json(400, {'erro': 'Use ao menos uma letra ou número no nome.'})
            return
        if not isinstance(conteudo.get('blocks'), list):
            self.responder_json(400, {'erro': 'Conteúdo do projeto inválido.'})
            return
        temporario = None
        try:
            DIRETORIO_PROJETOS.mkdir(exist_ok=True)
            if caminho_proj.exists():
                self.responder_json(409, {'erro': f'Já existe um projeto chamado "{id_projeto}".'})
                return
            temporario = Path(tempfile.mkdtemp(prefix='.importando-', dir=DIRETORIO_PROJETOS))
            self._gravar_ndjson_atomico(temporario / 'projeto.ndjson', bruto)
            faltando = trazer_imagens(temporario, conteudo)
            # A pasta visível só aparece depois que documento e assets estão prontos.
            temporario.rename(caminho_proj)
            temporario = None
        except FileExistsError:
            self.responder_json(409, {'erro': f'Já existe um projeto chamado "{id_projeto}".'})
            return
        except OSError as e:
            self.responder_json(500, {'erro': f'Não foi possível concluir a criação do projeto: {e}'})
            return
        finally:
            if temporario is not None:
                shutil.rmtree(temporario, ignore_errors=True)
        _, revisao = self._ler_projeto_com_revisao(caminho_proj)
        self.responder_json(201, {'id': id_projeto, 'revisao': revisao, 'imagensFaltando': faltando})

    def _atualizar_arquivos_agente(self, id_projeto):
        """Grava somente CLI/schema/instruções gerados na pasta do projeto."""
        caminho_proj = self._caminho_projeto_seguro(id_projeto)
        if not caminho_proj or not caminho_proj.is_dir():
            self.responder_json(404, {'erro': 'Projeto não encontrado'})
            return
        try:
            tamanho = int(self.headers.get('Content-Length', '0'))
        except ValueError:
            tamanho = 0
        if not 0 < tamanho <= 5 * 1024 * 1024 or not (self.headers.get('Content-Type') or '').startswith('application/json'):
            self.responder_json(400, {'erro': 'Envie os arquivos atualizados do agente em JSON.'})
            return
        try:
            pedido = json.loads(self.rfile.read(tamanho))
        except (ValueError, UnicodeDecodeError):
            self.responder_json(400, {'erro': 'O pacote de arquivos do agente não é um JSON válido.'})
            return
        arquivos = pedido.get('arquivos') if isinstance(pedido, dict) else None
        if not isinstance(arquivos, dict) or not arquivos or not set(arquivos).issubset(ARQUIVOS_AGENTE_PERMITIDOS) \
                or not all(isinstance(conteudo, str) for conteudo in arquivos.values()):
            self.responder_json(400, {'erro': 'O pacote contém caminhos ou conteúdos inválidos.'})
            return
        raiz = caminho_proj.resolve()
        gravados = 0
        try:
            for nome, conteudo in arquivos.items():
                destino = caminho_proj / nome
                destino.parent.mkdir(parents=True, exist_ok=True)
                pasta = destino.parent.resolve()
                pasta.relative_to(raiz)
                with tempfile.NamedTemporaryFile('wb', dir=pasta, suffix='.tmp', delete=False) as arquivo:
                    temporario = Path(arquivo.name)
                    arquivo.write(conteudo.encode('utf-8'))
                os.chmod(temporario, 0o644)
                os.replace(temporario, destino)
                gravados += 1
        except (OSError, ValueError) as e:
            try:
                temporario.unlink(missing_ok=True)
            except (UnboundLocalError, OSError):
                pass
            self.responder_json(500, {'erro': f'Não foi possível atualizar os arquivos do agente: {e}'})
            return
        self.responder_json(200, {'atualizados': gravados})

    def _exportar_pacote(self):
        """ZIP compilável: o .tex e o .bib vêm prontos do editor (o mesmo código
        dos botões .tex e .bib); aqui só se junta o que eles pedem do disco.

        O PERFIL decide o resto (o contrato é o `frontend/exportacao-latex.json`):
        qual classe vai junto, quais adaptadores, se as fontes entram e o que o
        README diz. Tudo dentro de uma pasta com o nome do projeto.
        """
        try:
            tamanho_pedido = int(self.headers.get('Content-Length', '0') or '0')
        except ValueError:
            tamanho_pedido = 0
        if tamanho_pedido > 45 * 1024 * 1024:
            self.responder_json(413, {'erro': 'As imagens locais passam do limite de 30 MiB para exportação. Reduza o tamanho e tente novamente.'})
            return
        dados = self._ler_corpo_json()
        if not (isinstance(dados, dict) and isinstance(dados.get('tex'), str)):
            self.responder_json(400, {'erro': 'Pedido inválido.'})
            return
        nome = self._id_de_nome(dados.get('nome', '')) or 'capitulo'
        tex = dados['tex']
        bib = dados.get('bib') if isinstance(dados.get('bib'), str) else ''
        perfil = str(dados.get('perfil') or 'artbook')
        imagens_locais_codificadas = dados.get('imagensLocais') or {}
        if not isinstance(imagens_locais_codificadas, dict):
            self.responder_json(400, {'erro': 'A lista de imagens locais é inválida.'})
            return
        imagens_locais = {}
        bytes_imagens_locais = 0
        try:
            for nome_imagem, conteudo in imagens_locais_codificadas.items():
                if not re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9._-]*', str(nome_imagem)) or not isinstance(conteudo, str):
                    raise ValueError('nome ou conteúdo inválido')
                bruto = base64.b64decode(conteudo, validate=True)
                bytes_imagens_locais += len(bruto)
                if bytes_imagens_locais > 30 * 1024 * 1024:
                    raise ValueError('as imagens passam do limite de 30 MiB')
                imagens_locais[nome_imagem] = bruto
        except (ValueError, base64.binascii.Error) as e:
            self.responder_json(400, {'erro': f'As imagens locais não puderam ser lidas: {e}.'})
            return
        pacote = pacote_do_perfil(perfil)
        if not pacote:
            self.responder_json(500, {'erro': 'O manifesto da exportação LaTeX não foi encontrado.'})
            return

        arquivos = {
            'capitulo.tex': tex.encode('utf-8'),
            'README.md': readme_do_pacote(perfil, pacote).encode('utf-8'),
        }
        # Só quando o .tex chama \\referencias{}: sem ele, um .bib só com o
        # comentário de cabeçalho faria o bibtex parar com erro.
        if '\\referencias{' in tex and bib.strip():
            arquivos['referencias.bib'] = bib.encode('utf-8')
        arquivos.update(arquivos_da_classe(pacote))
        if pacote.get('fontes'):
            for fonte in sorted((ROOT / 'fonts').glob('*.otf')):
                arquivos['fonts/' + fonte.name] = fonte.read_bytes()

        # Só as imagens que o .tex usa, e só de dentro da pasta do livro.
        faltando = []
        caminho_proj = self._caminho_projeto_seguro(str(dados.get('projeto') or ''))
        for rel in dict.fromkeys(re.findall(r'\\includegraphics(?:\[[^\]]*\])?\{([^}]+)\}', tex)):
            achado = NOME_IMAGEM.fullmatch(rel)
            if achado:
                nome_imagem = achado.group(1)
                if nome_imagem in imagens_locais:
                    arquivos[rel] = imagens_locais[nome_imagem]
                    continue
                origem = achar_imagem(nome_imagem, caminho_proj)
            else:
                # Caminho que não é do editor (escrito à mão): relativo ao livro.
                origem = (WEB_ROOT / rel).resolve()
                try:
                    origem.relative_to(WEB_ROOT)
                except ValueError:
                    origem = None
            if origem and origem.is_file():
                arquivos[rel] = origem.read_bytes()
            else:
                faltando.append(rel)

        memoria = io.BytesIO()
        with zipfile.ZipFile(memoria, 'w', zipfile.ZIP_DEFLATED) as pacote:
            for caminho, conteudo in arquivos.items():
                pacote.writestr(f'{nome}/{caminho}', conteudo)
        corpo = memoria.getvalue()

        self.send_response(200)
        self.send_header('Content-Type', 'application/zip')
        self.send_header('Content-Length', str(len(corpo)))
        self.send_header('Content-Disposition', f'attachment; filename="{nome}.zip"')
        # ASCII puro (ensure_ascii): cabeçalho HTTP não carrega UTF-8 com segurança.
        self.send_header('X-Artbook-Faltando', json.dumps(faltando))
        self.end_headers()
        self.wfile.write(corpo)

    def _renomear_projeto(self, id_projeto):
        origem = self._caminho_projeto_seguro(id_projeto)
        if not origem or not origem.is_dir():
            self.responder_json(404, {'erro': 'Projeto não encontrado'})
            return
        dados = self._ler_corpo_json()
        if not isinstance(dados, dict):
            self.responder_json(400, {'erro': 'Pedido inválido.'})
            return
        novo_id = self._id_de_nome(dados.get('nome', ''))
        destino = self._caminho_projeto_seguro(novo_id)
        if not destino:
            self.responder_json(400, {'erro': 'Use ao menos uma letra ou número no nome.'})
            return
        if destino == origem:
            self.responder_json(200, {'id': novo_id})
            return
        if destino.exists():
            self.responder_json(409, {'erro': f'Já existe um projeto chamado "{novo_id}".'})
            return
        try:
            origem.rename(destino)
        except OSError as e:
            self.responder_json(500, {'erro': f'Erro ao renomear: {e}'})
            return
        self.responder_json(200, {'id': novo_id})

    def _listar_imagens_orfas(self):
        orfas = listar_orfas()
        resultado = [{
            'nome': o['nome'],
            'caminho': o['caminho'],
            'bytes': o['bytes'],
            'modificado': o['modificado'],
            'origem': o['origem'],
        } for o in orfas]
        self.responder_json(200, {
            'orfas': resultado,
            'totalBytes': sum(o['bytes'] for o in orfas),
            'totalOrfas': len(orfas),
        })

    def _limpar_imagens_orfas(self):
        if self.headers.get('X-Artbook-Upload') != '1':
            self.responder_json(403, {'erro': 'Ação não autorizada.'})
            return
        orfas = listar_orfas()
        removidas = []
        bytes_liberados = 0
        for o in orfas:
            try:
                tamanho = o['bytes']
                o['arquivo'].unlink(missing_ok=True)
                removidas.append(o['caminho'])
                bytes_liberados += tamanho
            except OSError:
                pass
        self.responder_json(200, {
            'removidas': removidas,
            'bytesLiberados': bytes_liberados,
            'totalRemovidas': len(removidas),
        })

    def do_PUT(self):
        caminho = urlsplit(self.path).path
        if self._rota_cloud(caminho):
            self._proxy_cloud('PUT')
            return
        id_projeto = self._id_da_rota(caminho)
        if id_projeto is None:
            self.responder_json(404, {'erro': 'Destino não encontrado.'})
            return
        caminho_proj = self._caminho_projeto_seguro(id_projeto)
        if not caminho_proj or not caminho_proj.is_dir():
            self.responder_json(404, {'erro': 'Projeto não encontrado'})
            return
        pedido = self._ler_corpo_projeto_ndjson()
        if not pedido:
            self.responder_json(400, {'erro': 'Envie o projeto no formato NDJSON.'})
            return
        bruto, dados = pedido
        if not isinstance(dados.get('blocks'), list):
            self.responder_json(400, {'erro': 'Conteúdo do projeto inválido.'})
            return
        # If-Match: o editor diz qual revisão ele abriu. Se o arquivo mudou
        # desde então (outra aba, outro programa), não sobrescreve sem avisar.
        esperada = (self.headers.get('If-Match') or '').strip('"')
        atual = self._ler_projeto_com_revisao(caminho_proj)
        if esperada and atual and atual[1] != esperada:
            self.responder_json(409, {
                'erro': 'O arquivo foi alterado fora deste editor.',
                'conflito': True,
            })
            return
        try:
            caminho_arquivo = caminho_proj / 'projeto.ndjson'
            # Uma cópia da versão anterior, para recuperar à mão se preciso.
            if caminho_arquivo.exists():
                shutil.copy2(caminho_arquivo, caminho_proj / 'projeto.ndjson.backup')
            self._gravar_ndjson_atomico(caminho_arquivo, bruto)
            faltando = trazer_imagens(caminho_proj, dados)
        except OSError as e:
            self.responder_json(500, {'erro': f'Erro ao salvar projeto: {e}'})
            return
        _, revisao = self._ler_projeto_com_revisao(caminho_proj)
        self.responder_json(200, {'salvo': True, 'revisao': revisao, 'imagensFaltando': faltando},
                            {'ETag': f'"{revisao}"'})

    def do_DELETE(self):
        caminho = urlsplit(self.path).path

        if self._rota_cloud(caminho):
            self._proxy_cloud('DELETE')
            return
        
        # Rota: deletar projeto
        id_projeto = self._id_da_rota(caminho)
        if id_projeto is not None:
            caminho_proj = self._caminho_projeto_seguro(id_projeto)
            if not caminho_proj or not caminho_proj.is_dir():
                self.responder_json(404, {'erro': 'Projeto não encontrado'})
                return

            try:
                # ?manter-imagens=1: o editor vai continuar mostrando este
                # documento (era o projeto aberto). As imagens dele voltam para
                # a espera, para um próximo "salvar como" achá-las.
                if 'manter-imagens=1' in (urlsplit(self.path).query or ''):
                    for imagem in (caminho_proj / 'imagens').glob('*'):
                        if imagem.is_file() and not (IMAGENS_SEM_PROJETO / imagem.name).exists():
                            copiar_arquivo(imagem, IMAGENS_SEM_PROJETO / imagem.name)
                shutil.rmtree(caminho_proj)
                self.responder_json(200, {'deletado': True})
                return
            except OSError as e:
                self.responder_json(400, {'erro': f'Erro ao deletar projeto: {e}'})
                return
        
        self.responder_json(404, {'erro': 'Destino não encontrado.'})

    def log_message(self, fmt, *args):
        # Log compacto, silencioso em sucesso; só imprime quando o servidor
        # responde (omitindo o /log padrão do SimpleHTTPRequestHandler que sai
        # no stderr).
        sys.stderr.write(f"[serve.py] {self.address_string()} {fmt % args}\n")


def main() -> int:
    port = int(sys.argv[1]) if len(sys.argv) > 1 else int(os.environ.get('PORT', '8765'))
    host = os.environ.get('HOST', '127.0.0.1')
    RAIZ_PUBLICA.mkdir(parents=True, exist_ok=True)
    DIRETORIO_PROJETOS.mkdir(parents=True, exist_ok=True)
    IMAGENS_SEM_PROJETO.mkdir(parents=True, exist_ok=True)
    os.chdir(RAIZ_PUBLICA)
    httpd = ThreadingHTTPServer((host, port), NoCacheHandler)
    print(f"serve.py: raiz={RAIZ_PUBLICA}")
    print(f"serve.py: ouvindo em {host}:{port}")
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\nserve.py: encerrado")
    return 0


if __name__ == '__main__':
    sys.exit(main())
