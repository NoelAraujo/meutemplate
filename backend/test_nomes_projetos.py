"""Nomes de projeto preservam maiúsculas no servidor e na pasta em disco."""
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from backend import serve


class NomesProjetosTest(unittest.TestCase):
    def test_normalizacao_preserva_capitalizacao(self):
        normalizar = serve.NoCacheHandler._id_de_nome
        self.assertEqual(normalizar('Física Moderna — Cap. 1'), 'Fisica-Moderna-Cap-1')
        self.assertEqual(normalizar('  __TCC__  '), 'TCC')
        self.assertEqual(normalizar('fapesp-2026'), 'fapesp-2026')
        self.assertEqual(normalizar('FAPESP-2026'), 'FAPESP-2026')
        self.assertEqual(normalizar('../FAPESP/2026'), 'FAPESP-2026')
        self.assertEqual(normalizar('!!!'), '')

    def test_renomear_capitalizacao_preserva_arquivos_e_recusa_destino_ocupado(self):
        with tempfile.TemporaryDirectory() as pasta:
            raiz = Path(pasta)
            origem = raiz / 'fapesp-2026'
            (origem / 'imagens').mkdir(parents=True)
            (origem / 'projeto.ndjson').write_text('documento intacto')
            (origem / 'imagens' / 'figura.png').write_bytes(b'figura')
            handler = serve.NoCacheHandler.__new__(serve.NoCacheHandler)
            handler._ler_corpo_json = lambda: {'nome': 'FAPESP-2026'}
            respostas = []
            handler.responder_json = lambda status, dados: respostas.append((status, dados))
            with patch.object(serve, 'DIRETORIO_PROJETOS', raiz):
                handler._renomear_projeto('fapesp-2026')
                self.assertEqual(respostas[-1], (200, {'id': 'FAPESP-2026'}))
                destino = raiz / 'FAPESP-2026'
                self.assertFalse(origem.exists())
                self.assertEqual((destino / 'projeto.ndjson').read_text(), 'documento intacto')
                self.assertEqual((destino / 'imagens' / 'figura.png').read_bytes(), b'figura')
                origem.mkdir()
                handler._renomear_projeto('fapesp-2026')
                self.assertEqual(respostas[-1][0], 409)
                self.assertTrue(origem.exists())
                self.assertEqual((destino / 'projeto.ndjson').read_text(), 'documento intacto')


if __name__ == '__main__':
    unittest.main()
