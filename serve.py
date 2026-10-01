#!/usr/bin/env python3
"""filepath: web/serve.py
Servidor de desenvolvimento do protótipo. Substitui
`python3 -m http.server` e força o navegador a sempre buscar a versão mais
recente do disco (sem isso, mudanças em .js ficam invisíveis até hard-refresh).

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

LIMITE_IMAGEM = 40 * 1024 * 1024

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

    def do_GET(self):
        if urlsplit(self.path).path == '/api/status':
            self.responder_json(200, {'upload': True})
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
