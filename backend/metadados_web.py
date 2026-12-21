"""Consulta metadados de páginas públicas, sem executar HTML ou JavaScript."""
import http.client
import ipaddress
import json
import socket
import time
from html.parser import HTMLParser
from urllib.parse import urljoin, urlsplit

LIMITE = 512 * 1024


class Cabecalho(HTMLParser):
    def __init__(self):
        super().__init__()
        self.meta = {}
        self.titulo = ''
        self.dentro_titulo = False
        self.ld = None
        self.artigos = []
        self.autores_microdados = []
        self.escopo_autor = None

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if 'author' in (attrs.get('itemprop') or '').split() and 'itemscope' in attrs:
            self.escopo_autor = tag
        if self.escopo_autor and tag == 'meta' and attrs.get('itemprop') == 'name' and attrs.get('content'):
            self.autores_microdados.append(attrs['content'])
        if tag == 'meta' and attrs.get('content'):
            chave = attrs.get('name') or attrs.get('property') or attrs.get('itemprop')
            if chave:
                self.meta.setdefault(chave.lower(), []).append(attrs['content'])
        if tag == 'title':
            self.dentro_titulo = True
        if tag == 'script' and attrs.get('type') == 'application/ld+json':
            self.ld = ''

    def handle_data(self, data):
        if self.ld is not None:
            self.ld += data
        if self.dentro_titulo:
            self.titulo += data

    def handle_endtag(self, tag):
        if tag == self.escopo_autor:
            self.escopo_autor = None
        if tag == 'title':
            self.dentro_titulo = False
        if tag == 'script' and self.ld is not None:
            try:
                dados = json.loads(self.ld)
                candidatos = dados if isinstance(dados, list) else [dados]
                for item in candidatos:
                    if not isinstance(item, dict):
                        continue
                    grafo = item.get('@graph')
                    for no in grafo if isinstance(grafo, list) else [item]:
                        if isinstance(no, dict) and (no.get('headline') or no.get('datePublished')):
                            self.artigos.append(no)
            except (ValueError, RecursionError):
                pass
            self.ld = None

    def extrair(self):
        artigo = next(iter(self.artigos), {})
        autores = artigo.get('author')
        if not isinstance(autores, list):
            autores = [autores]
        nomes = [a.get('name') if isinstance(a, dict) else a for a in autores]
        nomes = [a.strip() for a in nomes if isinstance(a, str) and a.strip()]

        def primeiro(*chaves):
            return next((self.meta[c][0] for c in chaves if c in self.meta), '')

        publisher = artigo.get('publisher')
        campos = {
            'title': primeiro('citation_title') or artigo.get('headline') or primeiro('og:title', 'twitter:title') or self.titulo,
            'author': '; '.join(self.meta.get('citation_author') or nomes or self.autores_microdados or self.meta.get('author', [])),
            'howpublished': primeiro('og:site_name', 'citation_journal_title') or (publisher.get('name') if isinstance(publisher, dict) else ''),
            'date': primeiro('citation_publication_date') or artigo.get('datePublished') or primeiro('article:published_time', 'datepublished', 'date'),
            'doi': primeiro('citation_doi', 'dc.identifier.doi'),
        }
        return {k: ' '.join(v.split())[:1000] for k, v in campos.items() if isinstance(v, str) and v.strip()}


def buscar_metadados(url):
    prazo = time.monotonic() + 8

    def restante():
        segundos = prazo - time.monotonic()
        if segundos <= 0:
            raise TimeoutError()
        return segundos

    for _ in range(4):
        if len(url) > 4096 or any(ord(c) <= 32 or ord(c) == 127 for c in url):
            raise ValueError('Informe um link HTTP ou HTTPS válido.')
        partes = urlsplit(url)
        porta = {'https': 443, 'http': 80}.get(partes.scheme)
        if not porta or not partes.hostname or partes.username is not None or partes.port not in (None, porta):
            raise ValueError('Informe um link HTTP ou HTTPS público.')
        host = partes.hostname.encode('idna').decode('ascii')
        enderecos = socket.getaddrinfo(host, porta, type=socket.SOCK_STREAM)
        ips = [ipaddress.ip_address(item[4][0]) for item in enderecos]
        if not ips or any(not ip.is_global or ip.is_multicast or ip.is_reserved or getattr(ip, 'ipv4_mapped', None) for ip in ips):
            raise ValueError('A consulta aceita somente páginas públicas.')

        classe = http.client.HTTPSConnection if porta == 443 else http.client.HTTPConnection
        conexao = classe(host, porta, timeout=restante())
        # Usa o endereço já validado, mantendo o hostname original para TLS.
        conexao._create_connection = lambda _destino, timeout, source: socket.create_connection(
            (str(ips[0]), porta), timeout, source)
        caminho = partes.path or '/'
        if partes.query:
            caminho += '?' + partes.query
        try:
            conexao.request('GET', caminho, headers={'User-Agent': 'MeuTemplate/1.0', 'Accept': 'text/html'})
            leitura = conexao.getresponse()
            if leitura.status in (301, 302, 303, 307, 308) and leitura.getheader('Location'):
                url = urljoin(url, leitura.getheader('Location'))
                continue
            if leitura.status != 200 or leitura.headers.get_content_type() not in ('text/html', 'application/xhtml+xml'):
                raise ValueError('A página não retornou HTML público. Preencha os campos manualmente.')
            corpo = bytearray()
            while len(corpo) < LIMITE:
                restante()
                trecho = leitura.read1(min(16384, LIMITE - len(corpo)))
                if not trecho:
                    break
                corpo.extend(trecho)
            parser = Cabecalho()
            try:
                html = corpo.decode(leitura.headers.get_content_charset() or 'utf-8', errors='replace')
            except LookupError:
                html = corpo.decode('utf-8', errors='replace')
            parser.feed(html)
            return parser.extrair()
        finally:
            conexao.close()
    raise ValueError('A página redirecionou muitas vezes.')
