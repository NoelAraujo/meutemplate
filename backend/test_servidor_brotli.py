"""Regressão do servidor: negociação de Brotli em Accept-Encoding."""
import http.client
import tempfile
import threading
import unittest
from pathlib import Path
from unittest.mock import patch

from backend import serve


class NegociacaoCodificacaoTest(unittest.TestCase):
    """O parser de Accept-Encoding respeita maiúsculas e qualidade zero."""

    def test_codificacoes_aceitas_e_recusadas(self):
        casos = (
            ('br', True),
            ('BR', True),
            ('Br', True),
            ('br;q=0.5', True),
            ('br; q=0.5', True),
            ('gzip, br', True),
            ('gzip, deflate, br;q=0.8', True),
            ('br;q=0', False),
            ('br;q=0.000', False),
            ('BR;Q=0', False),
            ('gzip, br;q=0', False),
            ('gzip, deflate', False),
            ('identity', False),
            ('', False),
            (None, False),
        )
        for cabecalho, esperado in casos:
            with self.subTest(cabecalho=cabecalho):
                self.assertIs(serve.aceita_codificacao(cabecalho, 'br'), esperado)


class ServidorBrotliTest(unittest.TestCase):
    """O endpoint estático negocia .br e cai para o arquivo normal."""

    @classmethod
    def setUpClass(cls):
        cls._tmp = tempfile.TemporaryDirectory()
        cls.addClassCleanup(cls._tmp.cleanup)
        raiz = Path(cls._tmp.name).resolve()
        busytex = raiz / 'busytex' / 'mini'
        busytex.mkdir(parents=True)
        (busytex / 'busytex.js').write_bytes(b'js-normal')
        (busytex / 'busytex.js.br').write_bytes(b'js-brotli')
        (busytex / 'texlive-mini.wasm').write_bytes(b'wasm-normal')

        cls._patch_raiz = patch.object(serve, "RAIZ_PUBLICA", raiz)
        cls._patch_raiz.start()
        cls.addClassCleanup(cls._patch_raiz.stop)

        class Handler(serve.NoCacheHandler):
            def log_message(self, fmt, *args):
                pass

        cls._httpd = serve.ThreadingHTTPServer(('127.0.0.1', 0), Handler)
        cls._endereco = cls._httpd.server_address
        cls._thread = threading.Thread(target=cls._httpd.serve_forever, daemon=True)
        cls._thread.start()
        cls.addClassCleanup(cls._parar_servidor)

    @classmethod
    def _parar_servidor(cls):
        cls._httpd.shutdown()
        cls._httpd.server_close()
        cls._thread.join(timeout=5)

    @classmethod
    def _requisitar(cls, caminho, accept_encoding=None):
        cabecalhos = {}
        if accept_encoding is not None:
            cabecalhos['Accept-Encoding'] = accept_encoding
        conexao = http.client.HTTPConnection(*cls._endereco, timeout=5)
        try:
            conexao.request("GET", caminho, headers=cabecalhos)
            resposta = conexao.getresponse()
            corpo = resposta.read()
            return (
                resposta.status,
                resposta.getheader('Content-Encoding'),
                resposta.getheader('Vary'),
                corpo,
            )
        finally:
            conexao.close()

    def test_br_aceito_recebe_arquivo_brotli(self):
        status, codificacao, vary, corpo = self._requisitar('/busytex/mini/busytex.js', 'br')
        self.assertEqual(status, 200)
        self.assertEqual(codificacao, 'br')
        self.assertEqual(vary, 'Accept-Encoding')
        self.assertEqual(corpo, b'js-brotli')

    def test_br_com_q_zero_recebe_arquivo_normal(self):
        status, codificacao, _, corpo = self._requisitar('/busytex/mini/busytex.js', 'br;q=0')
        self.assertEqual(status, 200)
        self.assertIsNone(codificacao)
        self.assertEqual(corpo, b'js-normal')

    def test_caixa_alta_aceita_brotli(self):
        status, codificacao, _, corpo = self._requisitar('/busytex/mini/busytex.js', 'BR')
        self.assertEqual(status, 200)
        self.assertEqual(codificacao, 'br')
        self.assertEqual(corpo, b'js-brotli')

    def test_ausencia_ou_outras_codificacoes_recebem_arquivo_normal(self):
        for cabecalho in (None, '', 'gzip', 'gzip, deflate', 'br;q=0', 'BR;Q=0'):
            with self.subTest(cabecalho=cabecalho):
                status, codificacao, _, corpo = self._requisitar('/busytex/mini/busytex.js', cabecalho)
                self.assertEqual(status, 200)
                self.assertIsNone(codificacao)
                self.assertEqual(corpo, b'js-normal')

    def test_sem_arquivo_br_cai_para_arquivo_normal(self):
        status, codificacao, _, corpo = self._requisitar('/busytex/mini/texlive-mini.wasm', 'br')
        self.assertEqual(status, 200)
        self.assertIsNone(codificacao)
        self.assertEqual(corpo, b'wasm-normal')


if __name__ == '__main__':
    unittest.main()
