#!/usr/bin/env python3
"""Atalho standalone para inserir ou atualizar `diagrama-cuda` via Artbook.

Este wrapper não calcula índices nem desenha SVG/TikZ. Ele valida o JSON como
objeto e delega schema, persistência, IDs e validação ao `artbook.py` do projeto.
Só usa a biblioteca padrão do Python e não acessa a rede.
"""
import argparse
import json
from pathlib import Path
import subprocess
import sys


def criar_parser():
    parser = argparse.ArgumentParser(
        prog='cuda.py',
        description='Inserir ou atualizar um bloco diagrama-cuda com a CLI Artbook local.')
    parser.add_argument('--projeto', type=Path, default=Path('projeto.ndjson'),
                        help='projeto NDJSON (padrão: ./projeto.ndjson)')
    parser.add_argument('--dados', type=Path, required=True,
                        help='JSON com os campos do bloco, validado pelo schema do projeto')
    parser.add_argument('--artbook', type=Path,
                        help='CLI Artbook (padrão: artbook.py ao lado do projeto)')
    parser.add_argument('--schema', type=Path,
                        help='schema JSON (padrão: artbook.schema.json ao lado do projeto)')
    destino = parser.add_mutually_exclusive_group()
    destino.add_argument('--depois', metavar='ID', help='inserir depois do bloco indicado')
    destino.add_argument('--antes', metavar='ID', help='inserir antes do bloco indicado')
    destino.add_argument('--fim', action='store_true', help='inserir no fim do documento')
    destino.add_argument('--atualizar', metavar='ID', help='atualizar um bloco diagrama-cuda existente')
    parser.add_argument('--simular', action='store_true',
                        help='validar e mostrar a prévia sem gravar o projeto')
    parser.add_argument('--esperado', help='SHA-256 do projeto conferido antes da alteração')
    return parser


def main(argv=None):
    args = criar_parser().parse_args(argv)
    projeto = args.projeto.expanduser().resolve()
    dados = args.dados.expanduser().resolve()
    artbook = (args.artbook.expanduser().resolve() if args.artbook
               else projeto.parent / 'artbook.py')
    schema = (args.schema.expanduser().resolve() if args.schema
              else projeto.parent / 'artbook.schema.json')
    for nome, caminho in (('projeto', projeto), ('JSON de dados', dados),
                          ('artbook.py', artbook), ('schema', schema)):
        if not caminho.is_file():
            print(f'{nome} não encontrado: {caminho}', file=sys.stderr)
            return 2
    try:
        conteudo = json.loads(dados.read_text(encoding='utf-8'))
    except (OSError, UnicodeError, json.JSONDecodeError) as erro:
        print(f'JSON de dados inválido: {erro}', file=sys.stderr)
        return 2
    if not isinstance(conteudo, dict):
        print('O JSON de dados precisa ser um objeto com campos de diagrama-cuda.', file=sys.stderr)
        return 2

    comando = 'alterar' if args.atualizar else 'inserir'
    chamada = [sys.executable, str(artbook), '--projeto', str(projeto), '--schema', str(schema), comando]
    if args.atualizar:
        chamada += ['--id', args.atualizar]
    else:
        chamada += ['--tipo', 'diagrama-cuda']
        if args.depois:
            chamada += ['--depois', args.depois]
        elif args.antes:
            chamada += ['--antes', args.antes]
        elif args.fim:
            chamada.append('--fim')
    chamada += ['--dados-arquivo', str(dados)]
    if args.simular:
        chamada.append('--simular')
    if args.esperado:
        chamada += ['--esperado', args.esperado]
    return subprocess.run(chamada, check=False).returncode


if __name__ == '__main__':
    raise SystemExit(main())
