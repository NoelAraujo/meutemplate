import { instalarDomFalso } from '../test-dom.mts';

instalarDomFalso();

import test from 'node:test';
import assert from 'node:assert/strict';

const { gerarTeX } = await import('../exportar.ts');
const { aplicarFonte, partirFonte } = await import('./modo-latex.mts');

const bloco = (id, tipo, dados, coluna) => ({ id, tipo, dados, ...(coluna ? { coluna } : {}) });
let seq = 0;
const novoId = () => `n${++seq}`;

function documentoMinimo() {
  return [
    bloco('c1', 'capitulo', { numero: 'Aula 01', prefixo: '01', titulo: 'Título' }),
    bloco('n1', 'nota-lateral', { titulo: 'Margem', corpo: 'Nota.' }, 'nota'),
    bloco('t1', 'paragrafo', { texto: 'Um parágrafo.' }),
    bloco('r1', 'referencia', { tipo: 'livro', titulo: 'Obra' }),
  ];
}

test('o .tex baixado não leva marcador de bloco', () => {
  const tex = gerarTeX({ blocks: documentoMinimo(), nocite: false }, new Map([['c1', 'Aula 01']]));
  assert.equal(tex.includes('meutemplate:bloco'), false);
});

test('editar o parágrafo no código atualiza a folha e preserva o id', () => {
  const blocks = documentoMinimo();
  const tex = gerarTeX({ blocks, nocite: false }, new Map([['c1', 'Aula 01']]), null, { marcarBlocos: true });
  const antes = partirFonte(tex).trechos;
  const agora = partirFonte(tex.replace('Um parágrafo.', 'Dois parágrafos com \\textbf{ênfase}.')).trechos;
  const resultado = aplicarFonte(blocks, antes, agora, novoId);
  assert.equal(resultado.mudou, true);
  assert.equal(resultado.blocks.find((item) => item.id === 't1').dados.texto, 'Dois parágrafos com **ênfase**.');
  assert.equal(resultado.blocks.at(-1).id, 'r1');
  assert.equal(resultado.avisos.length, 0);
});

test('editar o título do capítulo no código atualiza o bloco', () => {
  const blocks = documentoMinimo();
  const tex = gerarTeX({ blocks, nocite: false }, new Map([['c1', 'Aula 01']]), null, { marcarBlocos: true });
  const antes = partirFonte(tex).trechos;
  const agora = partirFonte(tex.replace('\\chapterhead{Aula 01}{Título}', '\\chapterhead{Aula 01}{Outro título}')).trechos;
  const resultado = aplicarFonte(blocks, antes, agora, novoId);
  assert.equal(resultado.blocks.find((item) => item.id === 'c1').dados.titulo, 'Outro título');
});

test('apagar o trecho de um bloco tira o bloco e deixa a referência', () => {
  const blocks = documentoMinimo();
  const tex = gerarTeX({ blocks, nocite: false }, new Map([['c1', 'Aula 01']]), null, { marcarBlocos: true });
  const semParagrafo = tex.replace(/% meutemplate:bloco id=t1\nUm parágrafo.\n% meutemplate:fim id=t1\n/, '');
  const resultado = aplicarFonte(blocks, partirFonte(tex).trechos, partirFonte(semParagrafo).trechos, novoId);
  assert.equal(resultado.blocks.some((item) => item.id === 't1'), false);
  assert.equal(resultado.blocks.some((item) => item.id === 'r1'), true);
});

test('sem marcadores a folha não é substituída', () => {
  const blocks = documentoMinimo();
  const tex = gerarTeX({ blocks, nocite: false }, new Map([['c1', 'Aula 01']]), null, { marcarBlocos: true });
  const resultado = aplicarFonte(blocks, partirFonte(tex).trechos, partirFonte('\\begin{document}\nSó texto.\n\\end{document}\n').trechos, novoId);
  assert.equal(resultado.mudou, false);
  assert.equal(resultado.blocks.length, blocks.length);
  assert.match(resultado.avisos[0], /sem conteúdo/);
});

test('editar um bloco conserva o arquivo da pasta', () => {
  const blocks = documentoMinimo();
  blocks[2].arquivo = 'capitulos/01-titulo.tex';
  const tex = gerarTeX({ blocks, nocite: false }, new Map([['c1', 'Aula 01']]), null, { marcarBlocos: true });
  const agora = partirFonte(tex.replace('Um parágrafo.', 'Outro parágrafo.')).trechos;
  const resultado = aplicarFonte(blocks, partirFonte(tex).trechos, agora, novoId);
  assert.equal(resultado.blocks.find((item) => item.id === 't1').arquivo, 'capitulos/01-titulo.tex');
  assert.equal(resultado.blocks.find((item) => item.id === 't1').dados.texto, 'Outro parágrafo.');
});

test('código igual ao gerado não altera o documento', () => {
  const blocks = documentoMinimo();
  const tex = gerarTeX({ blocks, nocite: false }, new Map([['c1', 'Aula 01']]), null, { marcarBlocos: true });
  const trechos = partirFonte(tex).trechos;
  const resultado = aplicarFonte(blocks, trechos, trechos, novoId);
  assert.equal(resultado.mudou, false);
});

test('editar o código das páginas iniciais não troca o bloco por parágrafo de comandos', () => {
  const pre = bloco('p1', 'pretextuais-ita', { titulo: 'Meu TG', autores: ['Ana'] });
  const antes = [{ tipo: 'bloco', id: 'p1', texto: '% --- metadados ---\n\\title{Meu TG}\n\\author{Ana}{Reis}' }];
  const agora = [{ tipo: 'bloco', id: 'p1', texto: '% --- metadados ---\n\\title{Meu TG}\n\\author{Ana}{Reis} xxx' }];
  const r = aplicarFonte([pre], antes, agora, novoId);
  assert.deepEqual(r.blocks.map((b) => b.tipo), ['pretextuais-ita']);
  assert.equal(r.mudou, false);
  assert.match(r.avisos.join(' '), /páginas iniciais/);
});

test('apagar texto do resumo, esvaziar o campo e reescrever mantém os demais dados', () => {
  const trecho = texto => ({ tipo: 'bloco', id: 'p', texto: '\\begin{abstract}\n' + texto + '\n\\end{abstract}' });
  let blocks = [bloco('p', 'pretextuais-ita', { resumo: 'O texto original.', titulo: 'Título' })];
  let antes = trecho(blocks[0].dados.resumo);
  for (const valor of ['O texto.', '', 'Novo texto.']) {
    const agora = trecho(valor);
    const r = aplicarFonte(blocks, [antes], [agora], novoId);
    assert.deepEqual(r.avisos, []);
    assert.deepEqual(r.blocks[0].dados, { titulo: 'Título', resumo: valor });
    blocks = r.blocks;
    antes = agora;
  }
});

test('apagar uma palavra perto de uma referência não duplica o nome da figura', () => {
  const antes = { tipo: 'bloco', id: 'a', texto: 'A Figura~\\ref{fig:a} mostra um exemplo.' };
  const agora = { ...antes, texto: antes.texto.replace('um ', '') };
  const paragrafo = bloco('a', 'paragrafo', { texto: 'A \\ref{fig:a} mostra um exemplo.' });
  const r = aplicarFonte([paragrafo], [antes], [agora], novoId);
  assert.equal(r.blocks[0].dados.texto, 'A \\ref{fig:a} mostra exemplo.');
});
