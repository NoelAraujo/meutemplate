"""Contratos do codec NDJSON compartilhado pelo servidor."""
import json
import unittest

from backend.projeto_ndjson import codificar, decodificar


class ProjetoNdjsonTest(unittest.TestCase):
    def test_ida_e_volta_preserva_extensoes_e_metadados_sem_sobrescrever_chaves(self):
        entrada = '\n'.join([
            json.dumps({
                'f': 'meutemplate/ndjson/1', 'v': 4, 'l': False, 'n': False,
                'p': {'id': 'artbook', 'versao': 1},
                'm': {'material': {'layout': 'duas-colunas'}, 'extensaoCli': {'versao': 2}},
                'extensaoCabecalho': {'origem': 'cli'},
            }),
            json.dumps({
                'i': 'p1', 'T': 'p', 'xCli': 'preservado',
                'd': {'texto': 'Antes.', '_grupo': 'exercicio-a', '_papel': 'enunciado', 'campoFuturo': {'k': 7}},
            }),
            '',
        ])

        canonico = decodificar(entrada)
        self.assertEqual(canonico['extrasCabecalho'], {'extensaoCabecalho': {'origem': 'cli'}})
        self.assertEqual(canonico['blocks'][0]['xCli'], 'preservado')
        canonico['blocks'][0]['dados']['texto'] = 'Editado pelo site.'
        saida = [json.loads(linha) for linha in codificar(canonico).decode().splitlines()]

        self.assertEqual(saida[0]['f'], 'meutemplate/ndjson/1')
        self.assertEqual(saida[0]['extensaoCabecalho'], {'origem': 'cli'})
        self.assertEqual(saida[0]['m'], {'material': {'layout': 'duas-colunas'}, 'extensaoCli': {'versao': 2}})
        self.assertEqual(saida[1]['xCli'], 'preservado')
        self.assertEqual(saida[1]['d'], {
            'texto': 'Editado pelo site.', '_grupo': 'exercicio-a', '_papel': 'enunciado', 'campoFuturo': {'k': 7},
        })

    def test_campos_de_extensao_nao_sobrescrevem_chaves_reservadas(self):
        texto = codificar({
            'extrasCabecalho': {'f': 'produto-invalido', 'v': 99},
            'versao': 4,
            'blocks': [{'id': 'p1', 'tipo': 'paragrafo', 'dados': {'texto': 'ok'}, 'i': 'outro', 'T': 'x', 'd': {}}],
        }).decode()
        linhas = [json.loads(linha) for linha in texto.splitlines()]
        self.assertEqual(linhas[0]['f'], 'meutemplate/ndjson/1')
        self.assertEqual(linhas[0]['v'], 4)
        self.assertEqual((linhas[1]['i'], linhas[1]['T'], linhas[1]['d']), ('p1', 'p', {'texto': 'ok'}))


if __name__ == '__main__':
    unittest.main()
