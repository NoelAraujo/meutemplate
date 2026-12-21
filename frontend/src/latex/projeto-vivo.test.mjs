import test from 'node:test';
import assert from 'node:assert/strict';
import { unzipSync } from 'fflate';

const { blocosDosArquivos, arquivosDoProjeto, escreverArquivo, moverCaminho, excluirCaminho, zipDoProjeto, caminhoValido } = await import('./arquivos-projeto.mts');
const { lerProjeto, casarLeituras, casarPorOrigem, origensDe, codigoParaFolha, folhaParaCodigo } = await import('./projeto-vivo.mts');
const { remendo } = await import('./remendo.mts');

const PRINCIPAL = String.raw`\documentclass{book}
% meu preâmbulo
\usepackage{graphicx}
\begin{document}
\input{cap/um}
\chapter{Dois}
Fim do documento.
\end{document}
`;
const UM = String.raw`\chapter{Um}\label{ch:um}

Primeiro parágrafo com
quebra e \textbf{negrito}. % comentário

\begin{itemize}
  \item Maçã
  \item Pera
\end{itemize}

Último parágrafo do capítulo.
`;

let seq = 0;
const novoId = () => `n${++seq}`;
async function projeto(arquivos = { 'main.tex': PRINCIPAL, 'cap/um.tex': UM }, pastas = []) {
  const bytes = new Map(Object.entries(arquivos).map(([k, v]) => [k, typeof v === 'string' ? new TextEncoder().encode(v) : v]));
  const { blocos, assets } = await blocosDosArquivos(bytes, pastas, novoId);
  const lidos = lerProjeto(blocos, 'main.tex', {}, novoId).blocos;
  return { folha: [...lidos.map(({ fonte: _f, ...b }) => b), ...blocos], lidos, assets };
}
const reler = (blocos) => lerProjeto(blocos, 'main.tex', {}, novoId).blocos;
const fonte = (blocos, caminho) => arquivosDoProjeto(blocos).get(caminho).texto;
const tipos = (blocos) => blocos.map((b) => b.tipo);

test('o ZIP volta byte a byte, com pasta vazia, binário e Latin-1', async () => {
  const entradas = { 'main.tex': PRINCIPAL, 'img/a.png': Uint8Array.of(137, 80, 0, 255), 'velho.tex': Uint8Array.of(0x63, 0xe9, 0x93) };
  const { folha, assets } = await projeto(entradas, ['vazia/']);
  const { zip, faltando } = await zipDoProjeto(folha, async (nome) => assets.get(nome) ?? null);
  const volta = unzipSync(zip);
  assert.deepEqual(faltando, []);
  assert.deepEqual(Object.keys(volta).sort(), ['img/a.png', 'main.tex', 'vazia/', 'velho.tex']);
  assert.equal(new TextDecoder().decode(volta['main.tex']), PRINCIPAL);
  assert.deepEqual([...volta['velho.tex']], [0x63, 0xe9, 0x93]);
  assert.deepEqual([...volta['img/a.png']], [137, 80, 0, 255]);
});

test('editar o código muda só o bloco tocado, com o mesmo id e os ajustes da folha', async () => {
  const { folha, lidos } = await projeto();
  const alvo = lidos.find((b) => b.dados.texto?.startsWith('Primeiro'));
  const ajustada = folha.map((b) => (b.id === alvo.id ? { ...b, dados: { ...b.dados, _papel: 'dica' } } : b));
  const editada = escreverArquivo(ajustada, 'cap/um.tex', UM.replace('Primeiro', 'Segundo'));
  const depois = casarLeituras(lidos, reler(editada));
  const saida = codigoParaFolha(editada, lidos, depois);
  assert.deepEqual(saida.map((b) => b.id), folha.map((b) => b.id));
  const bloco = saida.find((b) => b.id === alvo.id);
  assert.match(bloco.dados.texto, /^Segundo/);
  assert.equal(bloco.dados._papel, 'dica');
  assert.equal(saida.filter((b, i) => b !== editada[i]).length, 1);
});

test('digitar uma seção nova letra a letra nunca duplica blocos', async () => {
  let { folha, lidos } = await projeto();
  const total = lidos.length;
  const trecho = '\n\\section{Nova}\n\nTexto dela.\n';
  for (let i = 1; i <= trecho.length; i += 1) {
    folha = escreverArquivo(folha, 'cap/um.tex', UM + trecho.slice(0, i));
    let depois;
    try { depois = casarLeituras(lidos, reler(folha)); } catch { continue; }
    folha = codigoParaFolha(folha, lidos, depois);
    lidos = depois;
  }
  const semanticos = folha.filter((b) => b.tipo !== 'arquivo');
  assert.equal(semanticos.length, total + 2);
  assert.equal(new Set(folha.map((b) => b.id)).size, folha.length);
  assert.deepEqual(semanticos.map((b) => b.id), lidos.map((b) => b.id));
});

test('editar a folha troca só as palavras no .tex e preserva quebra e comentário', async () => {
  const { folha, lidos } = await projeto();
  const alvo = lidos.find((b) => b.dados.texto?.startsWith('Primeiro'));
  const nova = folha.map((b) => (b.id === alvo.id ? { ...b, dados: { ...b.dados, texto: b.dados.texto.replace('Primeiro', 'O primeiro') } } : b));
  const r = folhaParaCodigo(nova, lidos, reler);
  assert.deepEqual(r.avisos, []);
  assert.equal(fonte(r.blocos, 'cap/um.tex'), UM.replace('Primeiro', 'O primeiro'));
  assert.equal(fonte(r.blocos, 'main.tex'), PRINCIPAL);
});

test('item novo na lista, bloco novo, bloco apagado e bloco movido chegam ao .tex', async () => {
  const { folha, lidos } = await projeto();
  const id = (inicio) => lidos.find((b) => (b.dados.texto ?? b.dados.itens ?? '').startsWith(inicio)).id;
  const item = folhaParaCodigo(folha.map((b) => (b.id === id('Maçã') ? { ...b, dados: { ...b.dados, itens: 'Maçã\nPera\nUva' } } : b)), lidos, reler);
  assert.deepEqual(item.avisos, []);
  assert.match(fonte(item.blocos, 'cap/um.tex'), /\\item Pera\n {2}\\item Uva/);

  const i = folha.findIndex((b) => b.id === id('Primeiro'));
  const inserido = folhaParaCodigo([...folha.slice(0, i + 1), { id: 'meu', tipo: 'secao', dados: { titulo: 'Inserida' } }, ...folha.slice(i + 1)], lidos, reler);
  assert.deepEqual(inserido.avisos, []);
  assert.match(fonte(inserido.blocos, 'cap/um.tex'), /\\section\{Inserida\}/);
  assert.ok(inserido.lidos.some((b) => b.id === 'meu'));

  const apagado = folhaParaCodigo(folha.filter((b) => b.id !== id('Último')), lidos, reler);
  assert.deepEqual(apagado.avisos, []);
  assert.equal(fonte(apagado.blocos, 'cap/um.tex').includes('Último'), false);

  const j = folha.findIndex((b) => b.id === id('Maçã'));
  const movida = [...folha];
  movida.splice(j + 1, 0, ...movida.splice(i, 1));
  const r = folhaParaCodigo([...movida], lidos, reler);
  assert.deepEqual(r.avisos, []);
  assert.deepEqual(tipos(r.lidos), tipos(movida.filter((b) => b.tipo !== 'arquivo')));
});

test('o que não cabe no .tex é recusado sem tocar no arquivo', async () => {
  const { folha, lidos } = await projeto();
  const r = folhaParaCodigo([...folha.slice(0, 2), { id: 'x', tipo: 'prancha', dados: {} }, ...folha.slice(2)], lidos, reler);
  assert.equal(r.mudou, false);
  assert.equal(r.avisos.length, 1);
  assert.equal(fonte(r.blocos, 'cap/um.tex'), UM);
  const denovo = folhaParaCodigo([...folha.slice(0, 2), { id: 'x', tipo: 'prancha', dados: {} }, ...folha.slice(2)], lidos, reler, new Set(r.recusados));
  assert.deepEqual(denovo.avisos, []);
});

test('reabrir o projeto devolve os mesmos ids pela origem guardada', async () => {
  const { folha, lidos } = await projeto();
  const casados = casarPorOrigem(reler(folha), folha, origensDe(lidos));
  assert.deepEqual(casados.lidos.map((b) => b.id), lidos.map((b) => b.id));
  assert.equal(casados.novos.size, 0);

  // Bloco apagado com o painel fechado some do código; código desconhecido nunca é tomado por apagado.
  const semUm = casarPorOrigem(reler(folha), folha.filter((b) => b.id !== lidos[1].id), origensDe(lidos));
  assert.equal(semUm.lidos[1].id, lidos[1].id);
  assert.equal(semUm.novos.size, 0);
  assert.equal(casarPorOrigem(reler(folha), folha, {}).novos.size, lidos.length);
});

test('editar a ficha de uma referência muda só aquele campo no .bib', async () => {
  const bib = '@book{a,\n  title = {Obra {B}oa},\n  year = 2001\n}\n\n@book{b,\n  title = {Outra},\n  year = {2002}\n}\n';
  const { folha, lidos } = await projeto({ 'main.tex': PRINCIPAL.replace('\\input{cap/um}', '\\cite{a,b}').replace('\\end{document}', '\\bibliography{refs}\n\\end{document}'), 'refs.bib': bib });
  const alvo = lidos.find((b) => b.tipo === 'referencia' && b.dados.chave === 'b');
  const r = folhaParaCodigo(folha.map((b) => (b.id === alvo.id ? { ...b, dados: { ...b.dados, titulo: 'Nova' } } : b)), lidos, reler);
  assert.deepEqual(r.avisos, []);
  assert.equal(fonte(r.blocos, 'refs.bib'), bib.replace('Outra', 'Nova'));
  assert.match(r.blocos.find((b) => b.id === alvo.id).dados.bibtex, /Nova/);
  assert.equal(folhaParaCodigo(r.blocos, r.lidos, reler).mudou, false);
});

test('remendo ambíguo não escolhe por conta própria', () => {
  assert.equal(remendo('a casa\n\na casa', 'a casa', 'a vila'), null);
  assert.deepEqual(remendo('uma\ncasa azul', 'uma casa azul', 'uma vila azul'), { de: 4, ate: 8, texto: 'vila' });
});

test('renomear pasta leva os arquivos; caminho inseguro é recusado', async () => {
  const { folha } = await projeto();
  assert.ok(arquivosDoProjeto(moverCaminho(folha, 'cap', 'capitulos')).has('capitulos/um.tex'));
  assert.equal(arquivosDoProjeto(excluirCaminho(folha, 'cap')).size, 1);
  for (const ruim of ['../a.tex', '/a.tex', 'a//b.tex', 'a\\b', '']) assert.equal(caminhoValido(ruim), null);
  assert.equal(caminhoValido(' Capítulos/meu texto.tex '), 'Capítulos/meu texto.tex');
});

/** Escreve um arquivo e leva a diferença à folha, como o painel. */
const editarCodigo = ({ folha, lidos }, caminho, texto) => {
  const escrita = escreverArquivo(folha, caminho, texto);
  const depois = casarLeituras(lidos, reler(escrita));
  return { folha: codigoParaFolha(escrita, lidos, depois), lidos: depois };
};
const ids = (blocos) => blocos.map((b) => b.id);

test('dois arquivos editados em sequência se somam, sem trocar ids', async () => {
  const inicio = await projeto();
  const um = editarCodigo(inicio, 'cap/um.tex', UM.replace('Último', 'Derradeiro'));
  const dois = editarCodigo(um, 'main.tex', PRINCIPAL.replace('Fim do', 'Fecho do'));
  assert.deepEqual(ids(dois.folha), ids(inicio.folha));
  const textos = dois.folha.map((b) => b.dados.texto);
  assert.ok(textos.some((t) => t === 'Derradeiro parágrafo do capítulo.'));
  assert.ok(textos.some((t) => t === 'Fecho do documento.'));
});

test('parágrafos repetidos: apagar ou mudar um não mexe nos outros', async () => {
  const main = ['\\documentclass{article}', '\\begin{document}', '\\section{A}', 'Igual.', '\\section{B}', 'Igual.', '\\section{C}', 'Igual.', '\\end{document}', ''].join('\n');
  const inicio = await projeto({ 'main.tex': main });
  const iguais = inicio.lidos.filter((b) => b.dados.texto === 'Igual.');
  assert.equal(iguais.length, 3);
  const meio = main.lastIndexOf('Igual.', main.indexOf('\\section{C}'));
  const mudado = editarCodigo(inicio, 'main.tex', `${main.slice(0, meio)}Outro.${main.slice(meio + 6)}`);
  assert.deepEqual(ids(mudado.folha), ids(inicio.folha));
  assert.equal(mudado.folha.find((b) => b.id === iguais[1].id).dados.texto, 'Outro.');
  const apagado = editarCodigo(inicio, 'main.tex', main.slice(0, meio) + main.slice(meio + 7));
  assert.deepEqual(ids(apagado.folha), ids(inicio.folha).filter((id) => id !== iguais[1].id));
});

test('editar na folha um parágrafo repetido muda o dele no .tex', async () => {
  const main = '\\documentclass{article}\n\\begin{document}\n\\section{A}\nIgual.\n\\section{B}\nIgual.\n\\end{document}\n';
  const { folha, lidos } = await projeto({ 'main.tex': main });
  const segundo = lidos.filter((b) => b.dados.texto === 'Igual.')[1];
  const r = folhaParaCodigo(folha.map((b) => (b.id === segundo.id ? { ...b, dados: { ...b.dados, texto: 'Outro.' } } : b)), lidos, reler);
  assert.deepEqual(r.avisos, []);
  assert.equal(fonte(r.blocos, 'main.tex'), main.replace('\\section{B}\nIgual.', '\\section{B}\nOutro.'));
});

test('renomear o arquivo incluído tira o conteúdo; corrigir o \\input o traz de volta', async () => {
  const inicio = await projeto();
  const movida = moverCaminho(inicio.folha, 'cap/um.tex', 'cap/intro.tex');
  const semCapitulo = casarLeituras(inicio.lidos, reler(movida));
  const folha = codigoParaFolha(movida, inicio.lidos, semCapitulo);
  assert.equal(folha.some((b) => b.dados.titulo === 'Um'), false);
  assert.ok(folha.some((b) => b.dados.titulo === 'Dois'));
  const volta = editarCodigo({ folha, lidos: semCapitulo }, 'main.tex', PRINCIPAL.replace('cap/um', 'cap/intro'));
  assert.deepEqual(tipos(volta.folha), tipos(inicio.folha));
  assert.equal(volta.lidos.find((b) => b.dados.titulo === 'Um').fonte.arquivo, 'cap/intro.tex');
});

test('arquivo Latin-1 volta em Latin-1 e passa a UTF-8 quando ganha o que não cabe', async () => {
  const { folha } = await projeto({ 'main.tex': PRINCIPAL, 'velho.tex': Uint8Array.of(0x63, 0x61, 0x66, 0xe9) });
  assert.equal(fonte(folha, 'velho.tex'), 'café');
  const bytes = async (texto) => unzipSync((await zipDoProjeto(escreverArquivo(folha, 'velho.tex', texto), async () => null)).zip)['velho.tex'];
  assert.deepEqual([...await bytes('pé')], [0x70, 0xe9]);
  // O Node decodifica 0x80–0x9F como Latin-1 puro e o navegador como Windows-1252; a volta vale nos dois.
  assert.deepEqual([...await bytes(new TextDecoder('iso-8859-1').decode(Uint8Array.of(0x96)))], [0x96]);
  assert.equal(new TextDecoder().decode(await bytes('café α')), 'café α');
});

test('bloco que só existe na folha fica no lugar quando o código muda', async () => {
  const { folha, lidos } = await projeto();
  const i = folha.findIndex((b) => b.dados.texto?.startsWith('Primeiro'));
  const comExtra = [...folha.slice(0, i + 1), { id: 'so-folha', tipo: 'prancha', dados: {} }, ...folha.slice(i + 1)];
  const { folha: saida } = editarCodigo({ folha: comExtra, lidos }, 'cap/um.tex', UM.replace('Primeiro', 'Segundo') + '\nMais um parágrafo.\n');
  assert.equal(saida[i + 1].id, 'so-folha');
  assert.equal(saida.length, comExtra.length + 1);
  const semVizinho = editarCodigo({ folha: comExtra, lidos }, 'cap/um.tex', UM.replace(/Primeiro[^%]*% comentário\n/u, ''));
  assert.deepEqual(ids(semVizinho.folha), ids(comExtra).filter((id) => id !== folha[i].id));
});

test('pedaços de várias edições rápidas na folha chegam juntos ao .tex', async () => {
  const { folha, lidos } = await projeto();
  const nova = folha.map((b) => ({ ...b, dados: Object.fromEntries(Object.entries(b.dados).map(([k, v]) => (
    [k, b.tipo !== 'arquivo' && (k === 'texto' || k === 'titulo') ? `${v} Z` : v])) ) }));
  const r = folhaParaCodigo(nova, lidos, reler);
  assert.deepEqual(r.avisos, []);
  assert.match(fonte(r.blocos, 'cap/um.tex'), /\\chapter\{Um Z\}\\label/);
  assert.match(fonte(r.blocos, 'main.tex'), /documento\. Z\n\\end/);
  assert.equal(folhaParaCodigo(r.blocos, r.lidos, reler).mudou, false);
});

test('a parte se edita e se apaga no \\part, e o código não troca a palavra medida na página', async () => {
  const { folha, lidos } = await projeto({ 'main.tex': String.raw`\documentclass{book}
\begin{document}
\part{Primeira}
\chapter{Um}
Texto do capítulo.
\end{document}
` });
  const medida = folha.map((b) => (b.dados.parte ? { ...b, dados: { ...b.dados, parte: 'PARTE' } } : b));
  const editada = folhaParaCodigo(medida.map((b) => (b.dados.parte ? { ...b, dados: { ...b.dados, titulo: 'Segunda' } } : b)), lidos, reler);
  assert.deepEqual(editada.avisos, []);
  assert.match(fonte(editada.blocos, 'main.tex'), /\\part\{Segunda\}\n\\chapter\{Um\}/u);
  const apagada = folhaParaCodigo(medida.filter((b) => !b.dados.parte), lidos, reler);
  assert.deepEqual(apagada.avisos, []);
  assert.match(fonte(apagada.blocos, 'main.tex'), /\\begin\{document\}\n\\chapter\{Um\}\nTexto do capítulo\./u);
  const doCodigo = codigoParaFolha(medida, lidos, casarLeituras(lidos, reler(escreverArquivo(folha, 'main.tex', fonte(folha, 'main.tex').replace('Primeira', 'Outra')))));
  assert.deepEqual(doCodigo.filter((b) => b.dados.parte).map((b) => [b.dados.parte, b.dados.titulo]), [['PARTE', 'Outra']]);
});

test('a recusa explica o motivo e aponta a origem sem gravar a tentativa', async () => {
  const { folha, lidos } = await projeto();
  const alvo = lidos.find(b => b.dados.texto?.startsWith('Primeiro'));
  const editada = folha.map(b => b.id === alvo.id ? { ...b, dados: { ...b.dados, texto: 'Outra frase.' } } : b);
  for (const [ler, motivo] of [
    [() => { throw new Error('falha de leitura'); }, /não conseguiu ler/u],
    [() => lidos, /mesmo texto/u],
    [() => lidos.slice(1), /quantidade de blocos/u],
  ]) {
    const r = folhaParaCodigo(editada, lidos, ler);
    assert.equal(r.mudou, false);
    assert.deepEqual(r.origemRecusada, alvo.fonte);
    assert.match(r.avisos[0], motivo);
    assert.ok(r.avisos[0].includes('cap/um.tex, linha ' + alvo.fonte.linha));
    assert.equal(fonte(r.blocos, 'cap/um.tex'), UM);
  }
});

test('texto com itálico é editável, mas uma fonte compartilhada exige editar o código', async () => {
  const cap = 'O passeio chamado de \\textit{caminho} passa pelos arcos.\n\n';
  for (const repetido of [false, true]) {
    const principal = PRINCIPAL.replace('\\input{cap/um}', '\\input{cap/um}\n'.repeat(repetido ? 2 : 1));
    const { folha, lidos } = await projeto({ 'main.tex': principal, 'cap/um.tex': cap });
    const alvo = lidos.find(b => b.dados.texto?.includes('passeio'));
    const editada = folha.map(b => b.id === alvo.id
      ? { ...b, dados: { ...b.dados, texto: b.dados.texto.replace('passeio', 'percurso') } } : b);
    const r = folhaParaCodigo(editada, lidos, reler);
    assert.equal(r.mudou, !repetido);
    if (repetido) assert.match(r.avisos[0], /outros trechos/u);
    else assert.deepEqual(r.avisos, []);
    assert.equal(fonte(r.blocos, 'cap/um.tex'), repetido ? cap : cap.replace('passeio', 'percurso'));
  }
});
