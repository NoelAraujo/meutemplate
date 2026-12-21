// filepath: web/src/inline.test.mjs
// Contrato da sintaxe inline que o editor aceita no meio do texto — o mesmo
// que o cabeçalho de `inline.js` documenta. O `\footnote{}` vale como apelido
// de `~nota~` para quem vem do LaTeX.
import test from 'node:test';
import assert from 'node:assert/strict';
import { instalarDomFalso } from './test-dom.mts';
instalarDomFalso();
const { analisar, html, textoSimples, paraLaTeX } = await import('./inline.ts');
const { trocarNota } = await import('./editar.ts');

test('editar o rodapé preserva a inicial maiúscula em notas LaTeX', () => {
  assert.equal(trocarNota('Texto \\footnote{primeira nota}.', 0, 'Primeira nota'),
    'Texto \\footnote{Primeira nota}.');
});

test('editar notas respeita a ordem entre sintaxe LaTeX e til', () => {
  const fonte = 'a \\footnote{um} b ~dois~ c \\footnote{três}';
  assert.equal(trocarNota(fonte, 1, 'Dois'),
    'a \\footnote{um} b ~Dois~ c \\footnote{três}');
  assert.equal(trocarNota(fonte, 2, 'Três'),
    'a \\footnote{um} b ~dois~ c \\footnote{Três}');
});

test('editar nota LaTeX com chaves aninhadas preserva o restante do campo', () => {
  assert.equal(trocarNota('a \\footnote{ver \\cite{silva2020}} fim', 0,
    'Ver \\cite{silva2020}'), 'a \\footnote{Ver \\cite{silva2020}} fim');
});

test('\\footnote{} cria a mesma peça de nota que ~...~', () => {
  const porTil = analisar('antes ~nota A~ depois');
  const porCmd = analisar('antes \\footnote{nota A} depois');
  const fnTil = porTil.pedacos.find((p) => p.fn != null);
  const fnCmd = porCmd.pedacos.find((p) => p.fn != null);
  assert.deepEqual({ fn: fnCmd.fn, nota: fnCmd.nota }, { fn: fnTil.fn, nota: fnTil.nota });
  assert.equal(porCmd.temNota, true);
});

test('\\footnote{} numera na mesma sequência das notas por til', () => {
  const { pedacos } = analisar('a ~um~ b \\footnote{dois} c ~três~');
  const numeros = pedacos.filter((p) => p.fn != null).map((p) => p.fn);
  assert.deepEqual(numeros, [1, 2, 3]);
});

test('a chave do \\footnote{} casa por aninhamento e guarda \\cite{} dentro', () => {
  const { pedacos } = analisar('x \\footnote{Ver \\cite{silva2020} e $a=b$} fim');
  const nota = pedacos.find((p) => p.fn != null).nota;
  assert.equal(nota, 'Ver \\cite{silva2020} e $a=b$');
  assert.equal(pedacos.at(-1).txt, ' fim');
});

test('\\footnote{} sem fechamento vira texto comum', () => {
  const { pedacos } = analisar('a \\footnote{aberta');
  assert.equal(pedacos.some((p) => p.fn != null), false);
  assert.match(html(pedacos), /footnote/);
});

test('o desenho do marcador e o LaTeX exportado não mudam', () => {
  const { pedacos } = analisar('a \\footnote{minha nota}');
  assert.match(html(pedacos), /<sup class="fnmark">1<\/sup>/);
  assert.equal(paraLaTeX('a \\footnote{minha nota}'), 'a \\footnote{minha nota}');
});

test('textoSimples resume a nota como [nota], igual ao til', () => {
  assert.equal(textoSimples('a \\footnote{ver apêndice} b'), 'a [ver apêndice] b');
});

test('itálico que termina junto do negrito não deixa asterisco solto', () => {
  assert.equal(paraLaTeX('***x***'), '\\textbf{\\emph{x}}');
  assert.equal(paraLaTeX('**a *b***'), '\\textbf{a }\\textbf{\\emph{b}}');
  assert.equal(paraLaTeX('**a** e *b*'), '\\textbf{a} e \\emph{b}');
});

test('TG preserva a fonte da nota e resolve a referência no rodapé', async () => {
  const { fatiaDePalavras } = await import('./paginar/fatias.ts');
  const { palavras } = await import('./inline.ts');
  const nota = 'Ver Capítulo \\ref{cap:background}.';
  const itens = palavras(analisar(`Texto\\footnote{${nota}}`).pedacos);
  const rotulos = new Map([['cap:background', { nome: '', numero: '2', tipo: 'capitulo' }]]);
  const f = fatiaDePalavras({ base: { ctx: { rotulos } }, itens, de: 0, ate: itens.length });
  assert.equal(f.notas[0].texto, nota);
  assert.match(f.notas[0].html, /Capítulo <span class="ref" data-ref="cap:background" contenteditable="false">2<\/span>/);
  assert.equal(textoSimples('*Background*'), 'Background');
});

test('uma citação vazia fica como texto editável', () => {
  for (const fonte of ['\\cite{}', '\\citeonline{ }']) {
    assert.equal(html(analisar(fonte).pedacos), fonte);
  }
});

test('citação e referência renderizam como peças atômicas não editáveis', () => {
  const refs = new Map([['silva2024', { chave: 'silva2024', autor: 'Silva, Ana', ano: '2024' }]]);
  const rotulos = new Map([['fig:1', { nome: 'Figura', numero: '1', tipo: 'figura' }]]);
  const saida = html(analisar('\\cite{silva2024} e \\ref{fig:1}').pedacos, { citacoes: refs, rotulos });
  assert.match(saida, /<span class="cit" data-cite="silva2024" contenteditable="false">\(Silva, 2024\)<\/span>/);
  assert.match(saida, /<span class="ref" data-ref="fig:1" contenteditable="false">Figura 1<\/span>/);
});
