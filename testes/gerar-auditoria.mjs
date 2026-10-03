// filepath: web/testes/gerar-auditoria.mjs
// ============================================================================
// Gera, pelo EXPORTADOR de verdade, um `capitulo.tex` com TODOS os tipos de
// bloco e todos os modelos de prancha — é o documento que o `check-latex.py`
// compila com xelatex.
//
// Por que existe: o `.tex` é o que o usuário compila com o `artbook.cls`. Um
// erro aqui não aparece na tela — aparece no LaTeX de quem baixou o arquivo. A
// prova de Node (`exportar.test.mjs`) confere o TEXTO gerado; esta confere que
// o LaTeX de verdade aceita esse texto.
//
// Uso: node testes/gerar-auditoria.mjs <diretório-de-saída>
// ============================================================================

import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { instalarDomFalso } from '../src/test-dom.mjs';

instalarDomFalso();

const { gerarTeX, gerarBib } = await import('../src/exportar.js');
const { COLUNA } = await import('../src/constants.js');

const destino = process.argv[2];
if (!destino) {
  console.error('uso: node testes/gerar-auditoria.mjs <diretório-de-saída>');
  process.exit(2);
}

const b = (id, tipo, dados, coluna) => ({ id, tipo, dados, ...(coluna ? { coluna } : {}) });
const figura = (n, extra = {}) => ({
  id: 'l' + n,
  figura: { imagem: 'imagens/fig.png', etiqueta: '', ...extra },
});

// A imagem de prova é uma PAISAGEM de 1,39:1 (o `check-latex.py` a desenha):
// é a geometria de uma dobra (o dobro da mancha fica com a altura da mancha) e
// serve a todos os modelos com o número de figuras que CABE em cada um.
const PRANCHAS = [
  b('pr-livre', 'prancha', { modelo: 'livre', tema: 'claro', mostrarTitulo: true, numero: '3',
    titulo: 'Prancha de prova',
    linhas: [
      { id: 'pl1', figura: { imagem: 'imagens/fig.png', figuraLargura: '1',
        legendaFigura: 'A.', credito: 'Autoria Própria', etiqueta: 'fig:pl' },
      codigo: { linguagem: 'Julia', codigo: 'f(x) = x^2', creditoPrograma: 'Autoria Própria' } },
      { id: 'pl2', figura: { imagem: 'imagens/fig.png', figuraLargura: '50',
        legendaFigura: 'Metade.', credito: '', etiqueta: '' }, codigo: null },
    ] }),
  b('pr-unica', 'prancha', { modelo: 'unica', tema: 'claro', linhas: [figura(1)] }),
  b('pr-duas', 'prancha', { modelo: 'duas', tema: 'claro', linhas: [figura(1), figura(2)] }),
  b('pr-destaque', 'prancha', { modelo: 'destaque-2', tema: 'escuro',
    linhas: [figura(1), figura(2), figura(3)] }),
  b('pr-grade22', 'prancha', { modelo: 'grade-2x2', recorte: true, vao: '2', tema: 'claro',
    linhas: [1, 2, 3, 4].map((n) => figura(n)) }),
  b('pr-grade33', 'prancha', { modelo: 'grade-3x3', recorte: true, tema: 'escuro',
    linhas: [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => figura(n)) }),
  b('pr-faixas', 'prancha', { modelo: 'faixas', recorte: true, vao: '2', tema: 'claro',
    linhas: [1, 2, 3].map((n) => figura(n)) }),
  b('pr-mosaico', 'prancha', { modelo: 'mosaico', recorte: true, tema: 'claro',
    linhas: [1, 2, 3].map((n) => figura(n)) }),
  b('pr-colunas', 'prancha', { modelo: 'coluna-dupla', recorte: true, tema: 'claro',
    linhas: [1, 2, 3, 4].map((n) => figura(n)) }),
  b('pr-sangrada', 'prancha', { modelo: 'unica', sangrar: true, recorte: true, tema: 'escuro',
    linhas: [figura(1)] }),
  b('pr-dobra', 'prancha', { modelo: 'dobra', tema: 'claro', linhas: [figura(1)] }),
];

const doc = {
  blocks: [
    b('cap1', 'capitulo', { numero: '4', prefixo: '', titulo: 'Capítulo de prova' }),
    b('sec1', 'secao', { titulo: 'Uma seção' }),
    b('par1', 'paragrafo', {
      texto: 'Texto de prova, com uma citação \\cite{silva2020} e uma nota~de rodapé~aqui. '
        + 'A segunda linha existe para o parágrafo ter corpo.',
    }),
    b('ls1', 'lista', { ordenada: false, itens: ['um', 'dois'] }),
    b('ls2', 'lista', { ordenada: true, itens: ['primeiro', 'segundo'] }),
    b('cd1', 'codigo', { linguagem: 'Python', titulo: 'Exemplo', credito: 'Autoria Própria',
      quebra: 'sim', codigo: 'print("oi")\nprint("tchau")' }),
    b('eq1', 'equacao', { latex: 'y = x^2', numerada: 'sim', etiqueta: 'eq:x' }),
    // A equação COM figura e COM o PNG que a exportação gera: é o caminho novo,
    // em que o bloco sai como `sidefigure` e a equação vira a legenda.
    b('eq-fig', 'equacao', { latex: '\\int_0^1 x^2\\,dx', numerada: 'nao', etiqueta: 'fig:eq',
      credito: 'Autoria Própria', figura: { tipo: 'definite_integral', altura: 60 },
      figuraPng: { assinatura: 'auditoria', caminho: 'imagens/fig.png',
        largura: 1068, altura: 709, dpi: 300 } }),
    // E a equação com figura SEM o PNG (o fallback: sai como equação).
    b('eq-fig-sem-png', 'equacao', { latex: 'y = x^2', numerada: 'nao', etiqueta: '',
      figura: { tipo: 'explicit_2d', altura: 50 } }),
    // Equação que é um AMBIENTE de várias linhas, nos dois caminhos: solta (o
    // ambiente já é display) e na legenda da figura (vira `aligned`, senão o
    // amsmath recusa com "Erroneous nesting of equation structures").
    b('eq-align', 'equacao', { latex: '\\begin{align*} a &= b \\\\ c &= d \\end{align*}',
      numerada: 'nao', etiqueta: '' }),
    b('eq-align-fig', 'equacao', { latex: '\\begin{align*} e &= f \\\\ g &= h \\end{align*}',
      numerada: 'nao', etiqueta: 'fig:align', credito: 'Autoria Própria',
      figura: { tipo: 'explicit_2d', altura: 50 },
      figuraPng: { assinatura: 'auditoria', caminho: 'imagens/fig.png',
        largura: 1068, altura: 709, dpi: 300 } }),
    b('tb1', 'tabela', { listrada: true, legenda: 'Uma tabela.', credito: 'Autoria Própria',
      etiqueta: 'tab:x', tabela: { linhas: [['a', 'b'], ['c', 'd']], cabecalho: true } }),
    b('fg1', 'figura', { imagem: 'imagens/fig.png', figuraLargura: '70', legenda: 'Uma figura.',
      credito: 'Autoria Própria', etiqueta: 'fig:x' }),
    b('fg-sem', 'figura', { imagem: '', legenda: 'Sem imagem.', credito: '', etiqueta: '' }),
    b('nt1', 'nota-lateral', { titulo: 'Nota', corpo: 'Uma nota na margem.' }),
    b('nt2', 'nota-lateral', { titulo: 'Nota do corpo', corpo: 'Outra nota, no corpo.' }, COLUNA.TEXTO),
    b('ct1', 'citacao', { texto: 'Uma citação de prova.', autor: 'Alguém' }),
    b('rf1', 'referencia', { chave: 'silva2020', autor: 'SILVA, João',
      titulo: 'Título da obra', ano: '2020', editora: 'Ed', local: 'Rio' }),
    ...PRANCHAS,
    b('cap2', 'capitulo', { numero: '5', prefixo: '', titulo: 'Segundo capítulo' }),
    b('par2', 'paragrafo', { texto: 'Outro parágrafo, depois das pranchas.' }),
  ],
  literal: false,
  nocite: false,
};

writeFileSync(join(destino, 'capitulo.tex'), gerarTeX(doc, new Map()), 'utf8');
writeFileSync(join(destino, 'referencias.bib'), gerarBib(doc), 'utf8');
console.log('gerar-auditoria.mjs: capitulo.tex e referencias.bib escritos em', destino);
