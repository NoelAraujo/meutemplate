import assert from 'node:assert/strict';
import test from 'node:test';
import {
  coletarCitacoesDasFontes,
  diagnosticarBibliografia,
  ordenarEFormatarBib,
  removerReferenciasNaoCitadas,
} from './latex-bib-ferramentas.mts';

const BIB_EXEMPLO = `
@article{silva2024,
  title={Um artigo},
  author={Silva, Maria},
  year={2024},
  note={},
}

@book{almeida2020,
  AUTHOR = {Almeida, João},
  Title = {Livro Base},
  Year = {2020}
}

@inproceedings{naoUsada2019,
  author={Fulano},
  title={Nunca citada},
  year={2019}
}
`.trim();

test('coletarCitacoesDasFontes extrai \\cite e \\citeonline ignorando comentários', () => {
  const fontes = new Map([
    ['tese.tex', 'Veja \\cite{silva2024, almeida2020}.\n% \\cite{naoUsada2019}\nComo \\citeonline[p. 10]{silva2024}.'],
    ['referencias.bib', BIB_EXEMPLO],
  ]);
  const res = coletarCitacoesDasFontes(fontes);
  assert.deepEqual([...res.citadas].sort(), ['almeida2020', 'silva2024']);
  assert.equal(res.nociteTodos, false);
  assert.equal(res.ocorrencias.length, 3);
  assert.equal(res.ocorrencias[2].linha, 3);
});

test('removerReferenciasNaoCitadas remove apenas entradas fora do conjunto citado', () => {
  const { novoTexto, removidas, mantidas } = removerReferenciasNaoCitadas(
    BIB_EXEMPLO,
    new Set(['silva2024', 'almeida2020']),
  );
  assert.deepEqual(removidas, ['naoUsada2019']);
  assert.equal(mantidas, 2);
  assert.ok(novoTexto.includes('silva2024'));
  assert.ok(novoTexto.includes('almeida2020'));
  assert.ok(!novoTexto.includes('naoUsada2019'));
});

test('ordenarEFormatarBib ordena por chave, padroniza indentação e remove campos vazios', () => {
  const { novoTexto, total } = ordenarEFormatarBib(BIB_EXEMPLO);
  assert.equal(total, 3);
  const posAlmeida = novoTexto.indexOf('@book{almeida2020,');
  const posNaoUsada = novoTexto.indexOf('@inproceedings{naoUsada2019,');
  const posSilva = novoTexto.indexOf('@article{silva2024,');
  assert.ok(posAlmeida >= 0 && posAlmeida < posNaoUsada && posNaoUsada < posSilva);
  assert.ok(!novoTexto.includes('note = {}'));
  assert.ok(novoTexto.includes('  author = {Almeida, João},'));
});

test('diagnosticarBibliografia detecta citações quebradas, duplicadas e não citadas', () => {
  const bibComDup = `${BIB_EXEMPLO}\n\n@article{silva2024,\n  author={Outro},\n  title={Dup},\n  year={2025}\n}\n`;
  const fontes = new Map([
    ['tese.tex', 'Texto \\cite{silva2024} e \\cite{inexistente2026}.'],
  ]);
  const diag = diagnosticarBibliografia(fontes, bibComDup);
  assert.equal(diag.duplicadas, 1);
  assert.equal(diag.quebradas, 1);
  assert.deepEqual(diag.naoCitadas.sort(), ['almeida2020', 'naoUsada2019']);
  assert.ok(diag.problemas.some((p) => p.tipo === 'chave_duplicada' && p.arquivo === 'referencias.bib'));
  assert.ok(diag.problemas.some((p) => p.tipo === 'citacao_quebrada' && p.arquivo === 'tese.tex' && p.linha === 1));
});
