import test from 'node:test';
import assert from 'node:assert/strict';
import { CATALOGO } from '../blocks/catalogo.mts';
import { TIPO_BLOCO } from '../constants.ts';
import { validar } from '../projeto.mts';
import { normalizar, restaurarBarrasLatex, temBarrasLatexPerdidas, virgulaDecimalLatex } from './normalizar.mts';

const registry = Object.fromEntries(CATALOGO.map(({ tipo, defaults }) => [tipo, { defaults }]));
const fixture = (objetos, cabecalho = null) => ({ objetos: objetos.map((valor) => ({ valor, linha: 1 })), cabecalho, problemas: [] });
const contexto = (extra = {}) => {
  let proximo = 0;
  return { perfil: 'artbook', novoId: () => `b${String(++proximo).padStart(8, '0')}`, ...extra };
};

test('N1: aceita chaves legíveis e curtas e relata mistura', () => {
  const saida = normalizar(fixture([
    { id: 'a', tipo: 'paragrafo', dados: { texto: 'um' } },
    { i: 'b', T: 'p', d: { texto: 'dois' } },
    { id: 'c', T: 'p', d: { texto: 'três' } },
  ]), contexto());
  assert.deepEqual(saida.blocos.map(({ tipo, dados }) => [tipo, dados.texto]), [
    ['paragrafo', 'um'], ['paragrafo', 'dois'], ['paragrafo', 'três'],
  ]);
  assert.ok(saida.reparos.some(({ codigo }) => codigo === 'N1-chaves-misturadas'));
});

test('N2/N3: resolve nomes, chaves e aliases; descarta tipos desconhecidos com instrução', () => {
  const saida = normalizar(fixture([
    { tipo: 'paragraph', dados: { texto: 'alias' } },
    { tipo: 'titulo', dados: {} },
  ]), contexto());
  assert.equal(saida.blocos[0].tipo, 'paragrafo');
  assert.equal(saida.blocos[0].id, 'b00000001');
  assert.equal(saida.erros[0].codigo, 'N3-tipo-desconhecido');
  assert.match(saida.erros[0].paraIA, /paragrafo/);
});

test('N2: cada alias em inglês no catálogo aponta para o tipo correspondente', () => {
  const universais = CATALOGO.filter(({ perfis }) => !perfis);
  const entradas = universais.flatMap(({ tipo, aliases }) => aliases.map((alias) => ({ tipo: alias, dados: {} })));
  const saida = normalizar(fixture(entradas), contexto());
  assert.deepEqual(saida.blocos.map(({ tipo }) => tipo), universais.flatMap(({ tipo, aliases }) => aliases.map(() => tipo)));
  assert.equal(saida.erros.length, 0);
});

test('N4/N5/N6: cria ids ausentes e repara duplicados ou ids fora do trecho', () => {
  const saida = normalizar(fixture([
    { tipo: 'paragrafo', dados: { texto: 'sem id' } },
    { id: 'repete', tipo: 'paragrafo', dados: { texto: 'um' } },
    { id: 'repete', tipo: 'paragrafo', dados: { texto: 'dois' } },
    { id: 'externo', tipo: 'paragrafo', dados: { texto: 'fora' } },
  ]), contexto({ idsForaDoTrecho: ['externo'] }));
  assert.deepEqual(saida.blocos.map(({ id }) => id), ['b00000001', 'repete', 'b00000002', 'b00000003']);
  assert.deepEqual(saida.reparos.map(({ codigo }) => codigo), ['N4-id-ausente', 'N5-id-duplicado']);
  assert.equal(saida.avisos[0].codigo, 'N6-id-fora-do-trecho');
});

test('N18: avisa quando a resposta curta omite blocos originais do trecho', () => {
  const saida = normalizar(fixture([
    { id: 'p1', tipo: 'paragrafo', dados: { texto: 'Só o parágrafo foi devolvido.' } },
  ]), contexto({ idsDoTrecho: ['c1', 's1', 'p1'] }));
  assert.ok(saida.avisos.some(({ codigo, mensagem }) => codigo === 'N18-blocos-omitidos'
    && mensagem.includes('c1, s1')));
  assert.equal(saida.erros.length, 0);
});

test('N18: não duplica o diagnóstico quando a extração detectou resposta cortada', () => {
  const extraido = { objetos: [], cabecalho: null, problemas: [{
    codigo: 'cortada', mensagem: 'resposta cortada', paraIA: 'continue',
  }] };
  const saida = normalizar(extraido, contexto({ idsDoTrecho: ['c1', 's1', 'p1'] }));
  assert.equal(saida.avisos.some(({ codigo }) => codigo === 'N18-blocos-omitidos'), false);
});

test('N15: bloqueia conteúdo existente antes de capítulo recém-adicionado', () => {
  const saida = normalizar(fixture([
    { id: 'p1', tipo: 'paragrafo', dados: { texto: 'Texto do trecho.' } },
    { tipo: 'capitulo', dados: { titulo: 'Observação e manutenção' } },
    { tipo: 'secao', dados: { titulo: 'Irrigação' } },
  ]), contexto({ idsDoTrecho: ['p1'] }));
  assert.ok(saida.erros.some(({ codigo, id, posicao }) => codigo === 'N15-ordem-estrutura' && id === 'p1' && posicao === 2));
});

test('N15: aceita uma seção nova depois do conteúdo sob um capítulo já aberto', () => {
  const saida = normalizar(fixture([
    { tipo: 'capitulo', dados: { titulo: 'Observação e manutenção' } },
    { tipo: 'secao', dados: { titulo: 'Irrigação' } },
    { id: 'p1', tipo: 'paragrafo', dados: { texto: 'Texto sobre irrigação.' } },
    { tipo: 'secao', dados: { titulo: 'Inspeção' } },
    { tipo: 'paragrafo', dados: { texto: 'Texto sobre inspeção.' } },
  ]), contexto({ idsDoTrecho: ['p1'] }));
  assert.equal(saida.erros.some(({ codigo }) => codigo === 'N15-ordem-estrutura'), false);
});

test('N16: substitui ids inventados em blocos novos quando conhece o trecho original', () => {
  const saida = normalizar(fixture([
    { id: 'c1', tipo: 'capitulo', dados: { titulo: 'Observação' } },
    { id: 'p1', tipo: 'paragrafo', dados: { texto: 'Texto do trecho.' } },
  ]), contexto({ idsDoTrecho: ['p1'] }));
  assert.equal(saida.blocos[0].id, 'b00000001');
  assert.ok(saida.reparos.some(({ codigo }) => codigo === 'N16-id-inventado'));
});

test('N7/N8/N9: usa defaults, remove campos desconhecidos e corrige coerções seguras', () => {
  const saida = normalizar(fixture([{ id: 'a', tipo: 'lista', dados: {
    itens: ['um', 'dois'], marcada: true, campoInventado: 'ignorar',
  } }]), contexto());
  assert.deepEqual(saida.blocos[0].dados, { itens: 'um\n\ndois', marcada: 'sim' });
  assert.ok(saida.reparos.some(({ codigo }) => codigo === 'N8-campo-desconhecido'));
  assert.equal(saida.reparos.filter(({ codigo }) => codigo === 'N9-coercao').length, 2);
});

test('N7/N8: completa dados de capítulo e remove campo desconhecido', () => {
  const saida = normalizar(fixture([{ id: 'a', tipo: 'capitulo', dados: { titulo: 'Introdução', subtitulo: 'não existe' } }]), contexto());
  assert.deepEqual(saida.blocos[0].dados, { numero: '', prefixo: '', titulo: 'Introdução' });
  assert.deepEqual(saida.reparos.map(({ codigo }) => codigo), ['N7-default', 'N7-default', 'N8-campo-desconhecido']);
});

test('N17: interpreta texto como título em capítulo e seção sem descartar o conteúdo', () => {
  const saida = normalizar(fixture([
    { id: 'a', tipo: 'capitulo', dados: { texto: 'Observação e manutenção' } },
    { id: 'b', tipo: 'secao', dados: { texto: 'Irrigação' } },
  ]), contexto());
  assert.deepEqual(saida.blocos.map(({ dados }) => dados.titulo), ['Observação e manutenção', 'Irrigação']);
  assert.ok(saida.reparos.every(({ codigo }) => codigo !== 'N8-campo-desconhecido'));
  assert.equal(saida.reparos.filter(({ codigo }) => codigo === 'N17-texto-como-titulo').length, 2);
});

test('N19: recupera bloco válido embrulhado por uma chave externa de tipo', () => {
  const saida = normalizar(fixture([
    { capitulo: { tipo: 'paragrafo', dados: { texto: 'Página recuperada.' } } },
  ]), contexto());
  assert.deepEqual(saida.blocos.map(({ tipo, dados }) => [tipo, dados.texto]), [['paragrafo', 'Página recuperada.']]);
  assert.ok(saida.reparos.some(({ codigo }) => codigo === 'N19-bloco-embrulhado'));
  assert.equal(saida.erros.length, 0);
});

test('N9: preenche células curtas da tabela e recusa objetos sem coerção', () => {
  const saida = normalizar(fixture([
    { id: 'a', tipo: 'tabela', dados: { tabela: { linhas: [['a', 'b'], ['c']] } } },
    { id: 'b', tipo: 'paragrafo', dados: { texto: { inventado: true } } },
  ]), contexto());
  assert.deepEqual(saida.blocos[0].dados.tabela.linhas, [['a', 'b'], ['c', '']]);
  assert.ok(saida.reparos.some(({ codigo }) => codigo === 'N9-coercao'));
  assert.ok(saida.erros.some(({ codigo }) => codigo === 'N9-campo-invalido'));
});

test('N9: envolve matriz direta de tabela e converte células numéricas em texto', () => {
  const saida = normalizar(fixture([{ id: 'a', tipo: 'tabela', dados: {
    legenda: 'Resultados', tabela: [['Lote', 'Caixas'], ['X', 3]],
  } }]), contexto());
  assert.deepEqual(saida.blocos[0].dados.tabela, { linhas: [['Lote', 'Caixas'], ['X', '3']] });
  assert.ok(saida.reparos.some(({ codigo }) => codigo === 'N9-coercao'));
  assert.equal(saida.erros.length, 0);
});

test('N9: converte ano numérico e os valores de simnao e booleano', () => {
  const saida = normalizar(fixture([
    { id: 'a', tipo: 'equacao', dados: { anoFonte: 2024, numerada: true } },
    { id: 'b', tipo: 'tabela', dados: { listrada: 'sim' } },
  ]), contexto());
  assert.equal(saida.blocos[0].dados.anoFonte, '2024');
  assert.equal(saida.blocos[0].dados.numerada, 'sim');
  assert.equal(saida.blocos[1].dados.listrada, true);
});

test('N10: coluna inválida volta ao padrão do tipo', () => {
  const saida = normalizar(fixture([{ id: 'a', tipo: 'paragrafo', coluna: 'lateral', dados: { texto: 'x' } }]), contexto());
  assert.equal(saida.blocos[0].coluna, undefined);
  assert.ok(saida.reparos.some(({ codigo }) => codigo === 'N10-coluna'));
});

test('N11: elimina imagem que não está no projeto nem é caminho relativo seguro', () => {
  const saida = normalizar(fixture([
    { id: 'a', tipo: 'figura', dados: { imagem: 'imagens/inventada.png' } },
    { id: 'b', tipo: 'figura', dados: { imagem: '../fora.png' } },
    { id: 'c', tipo: 'figura', dados: { imagem: 'imagens/ok.png' } },
    { id: 'd', tipo: 'figura', dados: { imagem: 'https://artbook.example/imagens/empacotada.svg' } },
  ]), contexto({ imagensDoProjeto: ['imagens/ok.png', '../fora.png', 'https://artbook.example/imagens/empacotada.svg'] }));
  assert.equal(saida.blocos[0].dados.imagem, '');
  assert.equal(saida.blocos[1].dados.imagem, '');
  assert.equal(saida.blocos[2].dados.imagem, 'imagens/ok.png');
  assert.equal(saida.blocos[3].dados.imagem, 'https://artbook.example/imagens/empacotada.svg');
  assert.equal(saida.avisos.filter(({ codigo }) => codigo === 'N11-imagem-ausente').length, 2);
  const prancha = normalizar(fixture([{ id: 'd', tipo: 'prancha', dados: {
    linhas: [{ id: 'l1', figura: { imagem: 'imagens/inventada.png' }, codigo: null }],
  } }]), contexto());
  assert.equal(prancha.blocos[0].dados.linhas[0].figura.imagem, '');
  assert.ok(prancha.avisos.some(({ codigo }) => codigo === 'N11-imagem-ausente'));
});

test('N12/N13: restringe blocos ao perfil e ignora perfil divergente no cabeçalho', () => {
  const saida = normalizar(fixture([
    { id: 'a', tipo: 'pretextuais-ita', dados: {} },
    { id: 'b', tipo: 'paragrafo', dados: { texto: 'continua' } },
  ], { f: 'artbook/ndjson/1', p: { id: 'tg-ita' } }), contexto());
  assert.deepEqual(saida.blocos.map(({ id }) => id), ['b']);
  assert.ok(saida.erros.some(({ codigo }) => codigo === 'N12-perfil'));
  assert.ok(saida.avisos.some(({ codigo }) => codigo === 'N13-perfil-ignorado'));
});

test('N14: normaliza prancha legada e rejeita linhas malformadas', () => {
  const saida = normalizar(fixture([
    { id: 'a', tipo: 'prancha', dados: { titulo: 'Legada', imagem: 'imagens/a.png' } },
    { id: 'b', tipo: 'prancha', dados: { linhas: [null] } },
  ]), contexto({ imagensDoProjeto: ['imagens/a.png'] }));
  assert.equal(Array.isArray(saida.blocos[0].dados.linhas), true);
  assert.ok(saida.blocos[0].dados.linhas[0].id);
  assert.ok(saida.erros.some(({ codigo }) => codigo === 'N14-prancha'));
});

test('cada bloco normalizado válido satisfaz validar com defaults do catálogo', () => {
  const tipos = Object.values(TIPO_BLOCO).filter((tipo) => !tipo.startsWith('pretextuais-'));
  const saida = normalizar(fixture(tipos.map((tipo, indice) => ({ tipo, id: `b${String(indice).padStart(8, '0')}`, dados: {} }))), contexto());
  assert.equal(saida.erros.length, 0);
  for (const bloco of saida.blocos) {
    assert.deepEqual(validar({ blocks: [bloco] }, registry).erros, []);
  }
});

test('avisos e erros não repetem o texto privado do aluno', () => {
  const segredo = 'conteudo-privado-7d82';
  const saida = normalizar(fixture([
    { id: 'a', tipo: 'titulo', dados: { texto: segredo } },
    { tipo: 'paragrafo', dados: { texto: segredo } },
  ]), contexto());
  for (const item of [...saida.erros, ...saida.reparos, ...saida.avisos]) {
    assert.ok(item.mensagem);
    assert.ok(item.paraIA);
    assert.ok(!item.paraIA.includes(segredo));
  }
});

test('N2: a chave curta no formato do arquivo ("T") não é tratada como alias', () => {
  const saida = normalizar(fixture([
    { i: 'a', T: 'p', d: { texto: 'curta' } },
    { i: 'b', T: 's', d: { titulo: 'Seção' } },
    { id: 'c', tipo: 'p', dados: { texto: 'curta no formato legível' } },
  ]), contexto());
  assert.deepEqual(saida.blocos.map(({ tipo }) => tipo), ['paragrafo', 'secao', 'paragrafo']);
  assert.deepEqual(saida.reparos.filter(({ codigo }) => codigo === 'N2-alias').map(({ posicao }) => posicao), [3]);
});

test('N20: a mesma linha repetida é descartada; mesmo id com outro conteúdo continua ganhando id novo', () => {
  const linha = { i: 'p1', T: 'p', d: { texto: 'um parágrafo' } };
  const saida = normalizar(fixture([linha, structuredClone(linha), { i: 'p1', T: 'p', d: { texto: 'revisado' } }]), contexto());
  assert.deepEqual(saida.blocos.map(({ id, dados }) => [id, dados.texto]), [['p1', 'um parágrafo'], ['b00000001', 'revisado']]);
  assert.deepEqual(saida.reparos.map(({ codigo }) => codigo), ['N20-bloco-repetido', 'N5-id-duplicado']);
});

test('N21: devolve a barra que o JSON comeu no LaTeX (\\frac, \\beta, \\theta, \\rho, \\nabla, \\ref)', () => {
  // O que JSON.parse produz de "\frac", "\beta", "\theta", "\rho", "\nabla" e "\ref" com barra simples.
  const latex = JSON.parse('"\\frac{a}{b} + \\beta\\theta + \\rho - \\nabla f"');
  const texto = JSON.parse('"A força \\ref{fig:x} vale $\\frac{q L^2}{8}$ e o texto\\nnu continua."');
  const saida = normalizar(fixture([
    { i: 'e1', T: 'e', d: { latex } },
    { i: 'p1', T: 'p', d: { texto } },
    { i: 'k1', T: 'k', d: { codigo: 'if x:\n\treturn 1' } },
  ]), contexto());
  assert.equal(saida.blocos[0].dados.latex, '\\frac{a}{b} + \\beta\\theta + \\rho - \\nabla f');
  assert.equal(saida.blocos[1].dados.texto, 'A força \\ref{fig:x} vale $\\frac{q L^2}{8}$ e o texto\nnu continua.');
  assert.equal(saida.blocos[2].dados.codigo, 'if x:\n\treturn 1', 'o tab do código fica');
  assert.deepEqual(saida.reparos.filter(({ codigo }) => codigo === 'N21-barra-latex').map(({ id }) => id), ['e1', 'p1']);
});

test('N21: texto e LaTeX corretos não mudam, e a checagem do documento só acusa o estragado', () => {
  assert.equal(restaurarBarrasLatex('\\frac{a}{b}', 'latex'), '\\frac{a}{b}');
  assert.equal(restaurarBarrasLatex('linha um\nnova linha', 'texto'), 'linha um\nnova linha');
  assert.equal(temBarrasLatexPerdidas([{ tipo: 'equacao', dados: { latex: '\\frac{1}{2}' } }]), false);
  assert.equal(temBarrasLatexPerdidas([{ tipo: 'equacao', dados: { latex: '\frac{1}{2}' } }]), true);
});

test('N22: lista em Markdown dentro do parágrafo vira bloco de lista entre os pedaços de texto', () => {
  const texto = 'Os principais ELS são:\n\n- **Fissuração**: abertura limitada.\n- **Flecha**: deslocamento limitado.\n\nAmbos são verificados.';
  const numerada = 'Etapas:\n1. levantar cargas\n2) dimensionar';
  const solta = '- Uma frase só que começa com hífen.';
  const saida = normalizar(fixture([
    { i: 'p1', T: 'p', d: { texto } },
    { i: 'p2', T: 'p', d: { texto: numerada } },
    { i: 'p3', T: 'p', d: { texto: solta } },
  ]), contexto());
  assert.deepEqual(saida.blocos.map(({ id, tipo, dados }) => [id, tipo, dados.texto ?? dados.itens, dados.marcada]), [
    ['p1', 'paragrafo', 'Os principais ELS são:', undefined],
    ['b00000001', 'lista', '**Fissuração**: abertura limitada.\n**Flecha**: deslocamento limitado.', 'sim'],
    ['b00000002', 'paragrafo', 'Ambos são verificados.', undefined],
    ['p2', 'paragrafo', 'Etapas:', undefined],
    ['b00000003', 'lista', 'levantar cargas\ndimensionar', 'nao'],
    ['p3', 'paragrafo', solta, undefined],
  ]);
  assert.equal(saida.reparos.filter(({ codigo }) => codigo === 'N22-lista-em-paragrafo').length, 2);
});

test('N23: vírgula decimal no LaTeX ganha chaves; índices, pares e o texto fora da fórmula ficam', () => {
  assert.equal(virgulaDecimalLatex('C_c = 0,8 \\cdot x - 0,4x', 'latex'), 'C_c = 0{,}8 \\cdot x - 0{,}4x');
  assert.equal(virgulaDecimalLatex('y = 0{,}5x + x_{1,2} + f(1,2)', 'latex'), 'y = 0{,}5x + x_{1,2} + f(1,2)');
  assert.equal(virgulaDecimalLatex('Vale 2,5 m e $z = 0,9d$.', 'texto'), 'Vale 2,5 m e $z = 0{,}9d$.');
  const saida = normalizar(fixture([{ i: 'e1', T: 'e', d: { latex: 'x = 0,8d' } }]), contexto());
  assert.equal(saida.blocos[0].dados.latex, 'x = 0{,}8d');
  assert.ok(saida.reparos.some(({ codigo }) => codigo === 'N23-virgula-decimal'));
});

test('N24: referência com chave diferente da do BibTeX fica coerente com a chave citada', () => {
  const bibtex = '@book{abnt6118,\n  author = {{Associação Brasileira de Normas Técnicas}},\n  title = {NBR 6118},\n  address = {Rio de Janeiro},\n  publisher = {ABNT},\n  year = {2014}\n}';
  const saida = normalizar(fixture([{ i: 'r1', T: 'r', d: { bibtex, chave: 'nbr6118', autor: 'ABNT', titulo: 'NBR 6118', ano: '2014', detalhes: '' } }]), contexto());
  const d = saida.blocos[0].dados;
  assert.match(d.bibtex, /^@book\{nbr6118,/u);
  assert.equal(d.chave, 'nbr6118');
  assert.equal(d.autor, 'Associação Brasileira de Normas Técnicas');
  assert.equal(d.detalhes, 'Rio de Janeiro: ABNT. 2014');
  assert.ok(saida.reparos.some(({ codigo }) => codigo === 'N24-referencia'));
  // A referência já coerente não gera reparo.
  const de_novo = normalizar(fixture([{ i: 'r1', T: 'r', d }]), contexto());
  assert.equal(de_novo.reparos.filter(({ codigo }) => codigo === 'N24-referencia').length, 0);
});

test('N25: avisa quando a equação-figura não vai desenhar (igualdades encadeadas ou unidade)', () => {
  const figura = { tipo: 'explicit_2d', altura: 60 };
  const saida = normalizar(fixture([
    { i: 'e1', T: 'e', d: { latex: 'M(x) = \\frac{q x (L-x)}{2} = 10x(5-x)', figura } },
    { i: 'e2', T: 'e', d: { latex: 'y = 2x \\text{ kN}', figura } },
    { i: 'e3', T: 'e', d: { latex: 'M(x) = 10x(5-x)', figura } },
    { i: 'e4', T: 'e', d: { latex: 'a = b = c' } },
  ]), contexto());
  assert.deepEqual(saida.avisos.filter(({ codigo }) => codigo === 'N25-figura-sem-grafico').map(({ id }) => id), ['e1', 'e2']);
});

test('valida equações de gráfico em subfiguras e corrige tipo de gráfico desconhecido', () => {
  const saida = normalizar(fixture([{ i: 'p1', T: 'P', d: { linhas: [
    { id: 'l0', codigo: null, figura: { tipo: 'grafico', equacaoLatex: 'z=x^2-y^2', grafico: { tipo: 'contour_map' } } },
    { id: 'l1', codigo: null, figura: { tipo: 'grafico', equacaoLatex: 'z=x=y', grafico: { tipo: 'inventado' } } },
  ] } }]), contexto());
  assert.deepEqual(saida.avisos.map(({ codigo }) => codigo), ['N26-grafico-tipo', 'N25-figura-sem-grafico']);
  assert.equal(saida.blocos[0].dados.linhas[1].figura.grafico.tipo, 'contour_map');
});

test('N26: título de apêndice ou anexo sem o "Apêndice A" que o template já escreve', () => {
  const saida = normalizar(fixture([{ i: 'u1', T: 'pretextuais-unip', d: {
    tituloApendice: 'Apêndice A: Memorial de cálculo da V1', tituloAnexo: 'ANEXO A – Bitolas comerciais',
  } }]), { ...contexto(), perfil: 'tcc-unip' });
  assert.equal(saida.blocos[0].dados.tituloApendice, 'Memorial de cálculo da V1');
  assert.equal(saida.blocos[0].dados.tituloAnexo, 'Bitolas comerciais');
  assert.equal(saida.reparos.filter(({ codigo }) => codigo === 'N26-titulo-pos-textual').length, 2);
  const certo = normalizar(fixture([{ i: 'u1', T: 'pretextuais-unip', d: { tituloApendice: 'Apêndices de cálculo' } }]), { ...contexto(), perfil: 'tcc-unip' });
  assert.equal(certo.blocos[0].dados.tituloApendice, 'Apêndices de cálculo');
});

const destinoUnip = (anexo = false) => ({
  id: 'bpre00001', campo: anexo ? 'conteudoAnexo' : 'conteudoApendice',
  grupo: anexo ? '__anexo-unip' : '__apendice-unip', letra: 'A',
  tipoElemento: anexo ? 'anexo' : 'apendice',
});

test('N27: preserva destino UNIP da tabela em apêndice e texto em anexo sem mutar entrada', () => {
  const entradas = [
    { i: 't1', T: 't', d: { tabela: [['Modelo', 'Uso']], _posTextual: destinoUnip() } },
    { i: 'p1', T: 'p', d: { texto: 'Material complementar.', _posTextual: destinoUnip(true) } },
  ];
  const copia = structuredClone(entradas);
  const saida = normalizar(fixture(entradas), contexto({ perfil: 'tcc-unip' }));
  assert.equal(saida.erros.length, 0);
  assert.deepEqual(saida.blocos.map(b => b.dados._posTextual), entradas.map(b => b.d._posTextual));
  assert.ok(!saida.reparos.some(p => p.codigo === 'N8-campo-desconhecido'));
  saida.blocos[0].dados._posTextual.grupo = 'outro';
  assert.deepEqual(entradas, copia);
});

test('N27: lista separada de parágrafo permanece no mesmo apêndice e coluna', () => {
  const saida = normalizar(fixture([{ i: 'p1', T: 'p', C: 'nota', d: {
    texto: 'Antes.\n- hardware\n- software\n\nDepois.', _posTextual: destinoUnip(),
  } }]), contexto({ perfil: 'tcc-unip' }));
  assert.deepEqual(saida.blocos.map(b => b.tipo), ['paragrafo', 'lista', 'paragrafo']);
  for (const bloco of saida.blocos) {
    assert.deepEqual(bloco.dados._posTextual, destinoUnip());
    assert.equal(bloco.coluna, 'nota');
  }
});

test('N27: destino inválido é bloqueado em vez de mover conteúdo para o corpo', () => {
  const invalidos = [null, 'apendice', {}, { ...destinoUnip(), letra: 'a' },
    { ...destinoUnip(), campo: 'conteudoAnexo' }, { ...destinoUnip(), grupo: '' },
    { ...destinoUnip(), marcador: false }, { ...destinoUnip(), inventado: true }];
  for (const destino of invalidos) {
    const saida = normalizar(fixture([{ T: 'p', d: { texto: 'Complemento.', _posTextual: destino } }]), contexto({ perfil: 'tcc-unip' }));
    assert.equal(saida.blocos.length, 0);
    assert.ok(saida.erros.some(p => p.codigo === 'N27-pos-textual'));
  }
  for (const perfil of ['artbook', 'tg-ita']) {
    const saida = normalizar(fixture([{ T: 'p', d: { texto: 'Complemento.', _posTextual: destinoUnip() } }]), contexto({ perfil }));
    assert.equal(saida.blocos.length, 0);
    assert.ok(saida.erros.some(p => p.codigo === 'N27-pos-textual'));
  }
});

test('N27: aceita marcador de abertura existente e rejeita destino em pré-textuais', () => {
  const saida = normalizar(fixture([
    { i: 'c1', T: 'c', d: { titulo: 'Apêndice extra', _posTextual: { ...destinoUnip(), letra: 'B', grupo: 'c1', marcador: true } } },
    { i: 'pre', T: 'pretextuais-unip', d: { _posTextual: destinoUnip() } },
  ]), contexto({ perfil: 'tcc-unip' }));
  assert.deepEqual(saida.blocos.map(b => b.id), ['c1']);
  assert.equal(saida.blocos[0].dados._posTextual.marcador, true);
  assert.ok(saida.erros.some(p => p.codigo === 'N27-pos-textual' && p.id === 'pre'));
});

test('N28: etiqueta repetida entre figura e prancha avisa sem decidir o alvo da referência', () => {
  const saida = normalizar(fixture([
    { i: 'f1', T: 'f', d: { etiqueta: 'fig:fluxo' } },
    { i: 'p1', T: 'p', d: { texto: 'Veja \\ref{fig:fluxo}.' } },
    { i: 'P1', T: 'P', d: { linhas: [{ id: 'l0', figura: { etiqueta: 'fig:fluxo' }, codigo: null }] } },
  ]), contexto());
  const avisos = saida.avisos.filter(a => a.codigo === 'N28-etiqueta-duplicada');
  assert.equal(avisos.length, 1);
  assert.equal(avisos[0].id, 'P1');
  assert.equal(avisos[0].posicao, 3);
  assert.equal(saida.blocos[0].dados.etiqueta, 'fig:fluxo');
  assert.equal(saida.blocos[1].dados.texto, 'Veja \\ref{fig:fluxo}.');
  assert.equal(saida.blocos[2].dados.linhas[0].figura.etiqueta, 'fig:fluxo');
});

test('N28: detecta etiquetas duplicadas de equações e dentro da mesma prancha', () => {
  const saida = normalizar(fixture([
    { i: 'e1', T: 'e', d: { etiqueta: 'eq:erro' } },
    { i: 'e2', T: 'e', d: { etiqueta: 'eq:erro' } },
    { i: 'P1', T: 'P', d: { linhas: [
      { id: 'l0', figura: { etiqueta: 'fig:interno' }, codigo: null },
      { id: 'l1', figura: { etiqueta: 'fig:interno' }, codigo: null },
    ] } },
  ]), contexto());
  assert.deepEqual(saida.avisos.filter(a => a.codigo === 'N28-etiqueta-duplicada').map(a => a.id), ['e2', 'P1']);
});

test('N28: etiquetas únicas e etiquetas vazias não geram aviso', () => {
  const saida = normalizar(fixture([
    { T: 'f', d: { etiqueta: 'fig:um' } }, { T: 'e', d: { etiqueta: 'eq:um' } },
    { T: 'f', d: {} }, { T: 'f', d: {} },
  ]), contexto());
  assert.ok(!saida.avisos.some(a => a.codigo === 'N28-etiqueta-duplicada'));
});
