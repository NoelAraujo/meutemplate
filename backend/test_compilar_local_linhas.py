import unittest
from compilar_local import instrumentar_fonte


class LinhasInstrumentadas(unittest.TestCase):
    def test_desconto_iguala_linhas_acrescentadas(self):
        original = b'\\documentclass{book}\n\\begin{document}\nTexto\n'
        saida = instrumentar_fonte(original)
        n = int(saida.split(b'descontarLinhasMT(')[1].split(b')')[0])
        self.assertEqual(saida.count(b'\n'), original.count(b'\n') + n)


if __name__ == '__main__':
    unittest.main()
