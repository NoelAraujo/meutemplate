import test from 'node:test';
import assert from 'node:assert/strict';
const {
  autoresEditaveis, editavel, esc, htmlCodigoLista, itemSumario, texto,
} = await import('./pretextuais-comum.mts');

const ITALICO_ITA = { aceitaItalico: true, camposComItalico: new Set(['resumo', 'abstract', 'agradecimentos', 'dedicatoria']) };

test('texto e esc normalizam e escapam como os helpers locais dos perfis', () => {
  assert.equal(texto('  Título  '), 'Título');
  assert.equal(texto(null), '');
  assert.equal(esc('<>&"'), '&lt;&gt;&amp;&quot;');
});

test('editavel emite a marcação padrão, dica e estado vazio na ordem dos perfis', () => {
  assert.equal(
    editavel('b1', 'titulo', 'Olá <&>', 'Título'),
    '<span class="pretextual-editavel" data-id="b1" data-campo="titulo" data-pretextual-direct="true" data-dica="Título" title="Título" contenteditable="true" spellcheck="false">Olá &lt;&amp;&gt;</span>',
  );
  assert.equal(
    editavel('b1', 'titulo', '', 'Título'),
    '<span class="pretextual-editavel" data-id="b1" data-campo="titulo" data-pretextual-direct="true" data-pretextual-pendente="true" data-dica="Título" title="Título" data-placeholder="Título" contenteditable="true" spellcheck="false"></span>',
  );
  assert.match(editavel('b1', 'texto', 'linha 1\nlinha 2'), />linha 1<br>linha 2<\/span>$/u);
});

test('editavel aceita unica, tag, atributos e classe extra', () => {
  assert.equal(
    editavel('b1', 'titulo', 'TCC', '', { unica: true, tag: 'strong', atributos: ' data-parte="2"', classeExtra: 'minha-classe' }),
    '<strong class="pretextual-editavel minha-classe pretextual-uma-linha" data-id="b1" data-campo="titulo" data-pretextual-direct="true" data-parte="2" data-pretextual-uma-linha="true" contenteditable="true" spellcheck="false">TCC</strong>',
  );
});

test('editavel aceita itálico só nos campos configurados e deixa 2*3*4 intacto', () => {
  const comItalico = editavel('b1', 'resumo', 'Um *layout* bom e 2*3*4.', '', ITALICO_ITA);
  assert.ok(comItalico.includes('Um <em>layout</em> bom e 2*3*4.'), comItalico);
  const foraDoCampo = editavel('b1', 'dedicatoria', 'Um *layout*.', '', { ...ITALICO_ITA, camposComItalico: new Set(['resumo']) });
  assert.ok(foraDoCampo.includes('Um *layout*.'), foraDoCampo);
  const semAceitar = editavel('b1', 'resumo', 'Um *layout*.', '', {});
  assert.ok(semAceitar.includes('Um *layout*.'), semAceitar);
  const todosOsCampos = editavel('b1', 'outro', 'Um *layout*.', '', { aceitaItalico: true });
  assert.ok(todosOsCampos.includes('Um <em>layout</em>.'), todosOsCampos);
});

test('editavel reproduz a variante UNIP sem data-dica e com placeholder antes de pendente', () => {
  const opcoesUnip = { dicaNoTitulo: false, placeholderAntesDoPendente: true };
  assert.equal(
    editavel('b1', 'titulo', '', 'Título', opcoesUnip),
    '<span class="pretextual-editavel" data-id="b1" data-campo="titulo" data-pretextual-direct="true" data-placeholder="Título" data-pretextual-pendente="true" contenteditable="true" spellcheck="false"></span>',
  );
  assert.equal(
    editavel('b1', 'titulo', 'TCC', 'Título', opcoesUnip),
    '<span class="pretextual-editavel" data-id="b1" data-campo="titulo" data-pretextual-direct="true" contenteditable="true" spellcheck="false">TCC</span>',
  );
});

test('autoresEditaveis sem controles gera uma linha por autor, sem botões', () => {
  const html = autoresEditaveis('b1', ['Ana', 'Beto']);
  assert.equal((html.match(/class="pretextual-linha-autor"/gu) || []).length, 2);
  assert.equal((html.match(/data-campo="autores\./gu) || []).length, 2);
  assert.match(html, /data-campo="autores\.0"[^>]*contenteditable="true"/u);
  assert.doesNotMatch(html, /remover-autor|adicionar-autor/u);
  assert.ok(html.includes('pretextual-uma-linha'), 'o campo do autor é de uma linha');
});

test('autoresEditaveis com controles: plural, remoção, adição e rótulo autor/aluno', () => {
  const dois = autoresEditaveis('b1', ['Ana', 'Beto'], { controles: true });
  assert.match(dois, /aria-label="Remover autor 1"/u);
  assert.match(dois, /aria-label="Remover autor 2"/u);
  assert.match(dois, />Adicionar autor \(2\/5\)<\/button>$/u);
  assert.doesNotMatch(dois, /<button[^>]*data-pretextual-act="adicionar-autor"[^>]*disabled/u);
  assert.equal((dois.match(/data-pretextual-act="remover-autor"/gu) || []).length, 2);

  const um = autoresEditaveis('b1', ['Ana'], { controles: true });
  assert.doesNotMatch(um, /remover-autor/u, 'com um autor só não há botão de remover');
  assert.match(um, /Adicionar autor \(1\/5\)/u);

  const alunos = autoresEditaveis('b1', ['Ana', 'Beto'], { controles: true, rotuloAutor: 'aluno' });
  assert.match(alunos, /aria-label="Remover aluno 1"/u);
  assert.match(alunos, />Adicionar aluno \(2\/5\)<\/button>$/u);
});

test('autoresEditaveis limita a cinco autores e desabilita o botão no limite', () => {
  const cinco = autoresEditaveis('b1', ['A', 'B', 'C', 'D', 'E'], { controles: true });
  assert.equal((cinco.match(/class="pretextual-linha-autor"/gu) || []).length, 5);
  assert.match(cinco, /data-pretextual-act="adicionar-autor" data-id="b1" disabled>Adicionar autor \(5\/5\)<\/button>$/u);
});

test('autoresEditaveis aceita botão de adicionar desligado e botão de remover próprio', () => {
  const semAdicionar = autoresEditaveis('b1', ['Ana', 'Beto'], { controles: true, botaoAdicionar: false });
  assert.match(semAdicionar, /aria-label="Remover autor 2"/u);
  assert.doesNotMatch(semAdicionar, /adicionar-autor/u);

  const customizado = autoresEditaveis('b1', ['Ana', 'Beto'], {
    controles: true,
    aoRemover: (id, indice) => `<button data-custom="${id}-${indice}">x</button>`,
  });
  assert.match(customizado, /<button data-custom="b1-0">x<\/button>/u);
  assert.match(customizado, /<button data-custom="b1-1">x<\/button>/u);
  assert.doesNotMatch(customizado, /remover-autor/u);

  const camposUnip = autoresEditaveis('b1', [''], {
    campo: { unica: false, dicaNoTitulo: false, placeholderAntesDoPendente: true },
  });
  assert.doesNotMatch(camposUnip, /pretextual-uma-linha|data-pretextual-uma-linha/u);
  assert.match(camposUnip, /data-placeholder="Nome completo do\(a\) autor\(a\)" data-pretextual-pendente="true"/u);
});

test('itemSumario aceita o formato sumario do TG ITA (título em HTML e sem-número)', () => {
  const opcoes = { formato: 'sumario', semNumero: ' sumario-sem-numero', escaparTitulo: false };
  assert.equal(
    itemSumario({ id: 's1', tipo: 'secao' }, '1.1', '<em>Objetivo</em>', opcoes),
    '<li class="sumario-secao" data-ref-id="s1"><span class="sumario-numero">1.1</span><span class="sumario-titulo"><em>Objetivo</em></span><i aria-hidden="true"></i><b data-ref-page="s1"></b></li>',
  );
  assert.equal(
    itemSumario({ id: 'p1', tipo: 'pos-textual' }, '', 'Referências', opcoes),
    '<li class="sumario-capitulo sumario-sem-numero" data-ref-id="p1"><span class="sumario-numero"></span><span class="sumario-titulo">Referências</span><i aria-hidden="true"></i><b data-ref-page="p1"></b></li>',
  );
});

test('itemSumario no formato nivel escapa o título e numeriza por tipo', () => {
  assert.equal(
    itemSumario({ id: 'c1', tipo: 'capitulo' }, '1', '<Introdução> & fim'),
    '<li class="nivel-1" data-ref-id="c1"><span class="num">1</span><span class="texto">&lt;Introdução&gt; &amp; fim</span><i class="pontilhado" aria-hidden="true"></i><b data-ref-page="c1"></b></li>',
  );
  assert.match(itemSumario({ id: 's1', tipo: 'subsubsubsecao' }, '1.1.1.1.1', 'Fundo'), /^<li class="nivel-5"/u);
  assert.match(itemSumario({ id: 'x', tipo: 'desconhecido' }, '', 'X'), /^<li class="nivel-1"/u);
});

test('itemSumario no formato nivel aceita indicativo e sem-número (UNIFESP) e HTML não escapado (Tese ITA)', () => {
  const opcoesUnifesp = { formato: 'nivel', semNumero: ' sem-numero', comNumero: ' indicativo' };
  assert.match(itemSumario({ id: 's1', tipo: 'secao' }, '1.1', 'Método', opcoesUnifesp), /^<li class="nivel-2 indicativo"/u);
  assert.match(itemSumario({ id: 'c1', tipo: 'capitulo' }, '', 'Introdução', opcoesUnifesp), /^<li class="nivel-1 sem-numero"/u);
  const teseIta = itemSumario({ id: 's1', tipo: 'secao' }, '1.1', '<em>Método</em>', {
    formato: 'nivel', semNumero: ' sem-numero', escaparTitulo: false,
  });
  assert.match(teseIta, /^<li class="nivel-2"/u);
  assert.match(teseIta, /<span class="texto"><em>Método<\/em><\/span>/u);
});

test('htmlCodigoLista escapa texto comum e preserva matemática de símbolos', () => {
  const render = (fonte, { exibicao }) => `<math data-display="${exibicao}">${fonte}</math>`;
  assert.equal(htmlCodigoLista('<A&B>', 'siglas', render), '&lt;A&amp;B&gt;');
  assert.equal(htmlCodigoLista('texto <x> e $x+1$', 'simbolos', render), 'texto &lt;x&gt; e <math data-display="false">x+1</math>');
  assert.equal(htmlCodigoLista('$$x^2$$', 'simbolos', render), '<math data-display="true">x^2</math>');
});
