#!/usr/bin/env python3
"""filepath: web/serve.py
Servidor de desenvolvimento do protótipo. Substitui
`python3 -m http.server` e força o navegador a sempre buscar a versão mais
recente do disco (sem isso, mudanças em .js ficam invisíveis até hard-refresh).

Rotas de persistência:
- GET  /api/projetos - Lista todos os projetos
- POST /api/projetos - Cria novo projeto
- GET  /api/projetos/{id} - Abre um projeto
- PUT  /api/projetos/{id} - Salva um projeto
- DELETE /api/projetos/{id} - Deleta um projeto
- GET  /api/projetos/{id}/export - Exporta pacote LaTeX

Uso:
    python3 web/serve.py [PORTA]    # padrão 8765
"""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlsplit
import mimetypes
import hashlib
import json
import os
import sys
import tempfile
import shutil
import subprocess

LIMITE_IMAGEM = 40 * 1024 * 1024
DIRETORIO_PROJETOS = Path('projetos')
DIRETORIO_IMAGENS_PROJETO = 'imagens'

# ROOT é a pasta web/ (a raiz das URLs). PROJ é a pasta do projeto: as fontes
# do livro ficam em ../fonts e o artbook.cls as carrega de lá — sem esta
# segunda raiz o @font-face de artbook.css não acha os .otf e o navegador cai
# em Arial/DejaVu (um dos defeitos da versão anterior).
ROOT = Path(__file__).resolve().parent
PROJ = ROOT.parent
mimetypes.add_type('font/otf', '.otf')
mimetypes.add_type('font/ttf', '.ttf')


class NoCacheHandler(SimpleHTTPRequestHandler):
    """Servidor estático que NUNCA deixa o navegador cachear.

    O servidor padrão do Python não envia Cache-Control. Combinado com o cache
    HTTP dos navegadores, isso significa que editar um .js e dar F5 na página
    pode carregar a versão antiga do disco. Enviando 'no-store' em todas as
    respostas, o navegador é obrigado a revalidar (e como o servidor não tem
    ETag/Last-Modified estáveis, recarrega do zero).
    """

    def end_headers(self):
        # Mata o cache de todos os assets. Para desenvolvimento isso é correto:
        # produção usaria ETag + Cache-Control: max-age=...
        self.send_header('Cache-Control', 'no-store, no-cache, must-revalidate')
        self.send_header('Pragma', 'no-cache')
        self.send_header('Expires', '0')
        super().end_headers()

    def send_response(self, code, message=None):
        # send_response é chamado em TUDO (GET, HEAD, erros, 304). Inserir o
        # anti-cache ANTES de super() garante que mesmo um HEAD request ou um
        # 304 (Not Modified) receba o header.
        super().send_response(code, message)
        # Não chamamos send_header aqui — end_headers já cuida. Manter o
        # cabeçalho em UM lugar só reduz o risco de divergência.

    def translate_path(self, path):
        """Resolve a URL em web/ primeiro e, se não existir, na raiz do projeto.

        Assim `/fonts/texgyreheros-regular.otf` funciona sem duplicar os .otf
        dentro de web/ e sem mudar nenhuma URL da aplicação.
        """
        rel = unquote(urlsplit(path).path).lstrip('/')
        for base in (ROOT, PROJ):
            candidato = (base / rel).resolve()
            try:
                candidato.relative_to(base)
            except ValueError:
                continue           # tentou escapar da raiz: ignora
            if candidato.is_file():
                return str(candidato)
        return str((ROOT / rel).resolve())

    def responder_json(self, codigo, dados):
        corpo = json.dumps(dados, ensure_ascii=False).encode('utf-8')
        self.send_response(codigo)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(corpo)))
        self.end_headers()
        self.wfile.write(corpo)

    def _caminho_projeto_seguro(self, id_projeto):
        """Verifica se o caminho do projeto é seguro (não sai de projetos/)."""
        try:
            caminho = (DIRETORIO_PROJETOS / id_projeto).resolve()
            caminho.relative_to(DIRETORIO_PROJETOS.resolve())
            return caminho
        except ValueError:
            return None

    def _ler_projeto(self, caminho):
        """Lê projeto.json de forma segura."""
        caminho_arquivo = caminho / 'projeto.json'
        if not caminho_arquivo.exists():
            return None
        try:
            with open(caminho_arquivo, 'r', encoding='utf-8') as f:
                return json.load(f)
        except (json.JSONDecodeError, IOError):
            return None

    def do_GET(self):
        caminho = urlsplit(self.path).path
        
        # Rotas de API
        if caminho == '/api/status':
            self.responder_json(200, {'upload': True})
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
                                projetos.append({
                                    'id': entrada.name,
                                    'nome': entrada.name,
                                    'modificado': entrada.stat().st_mtime,
                                    'versao': projeto.get('versao', 1),
                                })
            self.responder_json(200, {'projetos': projetos})
            return
        
        if caminho.startswith('/api/projetos/'):
            partes = caminho.split('/')
            if len(partes) == 3:
                id_projeto = partes[2]
                caminho_proj = self._caminho_projeto_seguro(id_projeto)
                if caminho_proj:
                    projeto = self._ler_projeto(caminho_proj)
                    if projeto:
                        self.responder_json(200, projeto)
                        return
            self.responder_json(404, {'erro': 'Projeto não encontrado'})
            return
        
        if caminho.startswith('/api/projetos/') and caminho.endswith('/export'):
            id_projeto = caminho.split('/')[2]
            caminho_proj = self._caminho_projeto_seguro(id_projeto)
            if caminho_proj:
                # TODO: Implementar exportação usando módulo Node
                self.responder_json(501, {'erro': 'Exportação não implementada ainda'})
                return
            self.responder_json(404, {'erro': 'Projeto não encontrado'})
            return
        
        super().do_GET()

    def do_POST(self):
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
        pasta = PROJ / 'imagens'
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
            os.replace(temporario, destino)
        self.responder_json(201, {'url': 'imagens/' + nome})
            return
        
        self.responder_json(404, {'erro': 'Destino não encontrado.'})

    def do_PUT(self):
        caminho = urlsplit(self.path).path
        
        # Rota: salvar projeto
        if caminho.startswith('/api/projetos/'):
            partes = caminho.split('/')
            if len(partes) == 3:
                id_projeto = partes[2]
                caminho_proj = self._caminho_projeto_seguro(id_projeto)
                if not caminho_proj:
                    self.responder_json(404, {'erro': 'Projeto não encontrado'})
                    return
                
                try:
                    dados = json.loads(self.rfile.read(int(self.headers['Content-Length'])))
                    
                    # Salvamento atômico: criar backup
                    caminho_arquivo = caminho_proj / 'projeto.json'
                    caminho_backup = caminho_proj / 'projeto.json.backup'
                    
                    if caminho_arquivo.exists():
                        shutil.copy2(caminho_arquivo, caminho_backup)
                    
                    # Escrever novo arquivo
                    with open(caminho_arquivo, 'w', encoding='utf-8') as f:
                        json.dump(dados, f, indent=2, ensure_ascii=False)
                    
                    self.responder_json(200, {'salvo': True})
                    return
                except (json.JSONDecodeError, OSError) as e:
                    self.responder_json(400, {'erro': f'Erro ao salvar projeto: {e}'})
                    return
        
        self.responder_json(404, {'erro': 'Destino não encontrado.'})

    def do_DELETE(self):
        caminho = urlsplit(self.path).path
        
        # Rota: deletar projeto
        if caminho.startswith('/api/projetos/'):
            partes = caminho.split('/')
            if len(partes) == 3:
                id_projeto = partes[2]
                caminho_proj = self._caminho_projeto_seguro(id_projeto)
                if not caminho_proj:
                    self.responder_json(404, {'erro': 'Projeto não encontrado'})
                    return
                
                try:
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
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8765
    os.chdir(ROOT)
    httpd = ThreadingHTTPServer(('127.0.0.1', port), NoCacheHandler)
    print(f"serve.py: raiz={ROOT}")
    print(f"serve.py: abrindo em http://127.0.0.1:{port}/  (Ctrl+C para parar)")
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\nserve.py: encerrado")
    return 0


if __name__ == '__main__':
    sys.exit(main())
