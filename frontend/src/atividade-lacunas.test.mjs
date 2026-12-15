// Lacunas de atividade: {{resposta}}, {{resposta|letras}}, {{resposta|40}}.
import test from 'node:test';
import assert from 'node:assert/strict';
import { instalarDomFalso } from './test-dom.mts';
instalarDomFalso();
const { analisar, html, lerLacuna, textoSimples, paraLaTeX } = await import('./inline.ts');
const { paraMarcacao } = await import('./editar.ts');

const render = (texto, ctx = {}, contador) => html(analisar(texto, { prox: 1 }, { prox: 0 }, contador).pedacos, { origem: null, ...ctx });

test('lerLacuna: resposta, letras e largura; o resto não é lacuna', () => {
  assert.deepEqual(lerLacuna('água'), { resposta: 'água', letras: false, largura: null, fonte: 'água' });
  assert.equal(lerLacuna('água|letras').letras, true);
  assert.equal(lerLacuna('água|40').largura, 40);
  assert.equal(lerLacuna('água|letras|40').letras, true);
  assert.equal(lerLacuna('x|9999').largura, 170, 'limita a largura');
  for (const ruim of ['', '   ', '|letras', 'a\nb']) assert.equal(lerLacuna(ruim), null, JSON.stringify(ruim));
});

test('aluno: a lacuna sai em branco, numerada; professor: com a resposta', () => {
  const aluno = render('A {{evaporação}} sobe.', { gabarito: false });
  assert.match(aluno, /class="lacuna"/);
  assert.match(aluno, /<sup class="lacuna-n">1<\/sup>/);
  assert.doesNotMatch(aluno.replace(/data-lacuna="[^"]*"/, ''), /evaporação/);
  const prof = render('A {{evaporação}} sobe.', { gabarito: true });
  assert.match(prof, /lacuna-resolvida/);
  assert.match(prof, /<span class="lacuna-texto">evaporação<\/span>/);
});

test('numera em sequência e o contador compartilhado continua entre campos', () => {
  const c = { prox: 1 };
  const a = render('{{um}} e {{dois}}', { gabarito: false }, c);
  const b = render('{{três}}', { gabarito: false }, c);
  assert.match(a, /lacuna-n">1</); assert.match(a, /lacuna-n">2</); assert.match(b, /lacuna-n">3</);
});

test('letras: uma caixinha por letra, vão entre palavras, acento e caixa alta', () => {
  const prof = render('{{ação rápida|letras}}', { gabarito: true });
  assert.equal((prof.match(/class="lacuna-letra"/g) ?? []).length, 10);
  assert.equal((prof.match(/lacuna-vao/g) ?? []).length, 1);
  assert.match(prof, />AÇÃO<|>A<\/span><span class="lacuna-letra">Ç/);
  const aluno = render('{{ação|letras}}', { gabarito: false });
  assert.match(aluno, /<span class="lacuna-letra"><\/span>/);
});

test('texto com {{ solto não quebra e segue como texto', () => {
  assert.equal(render('a {{ b'), 'a {{ b');
  assert.equal(render('a {{}} b'), 'a {{}} b');
});

test('textoSimples e o .tex das lacunas usam a macro do pacote de atividade', () => {
  assert.equal(textoSimples('A {{água|letras}} sobe'), 'A […] sobe');
  assert.equal(paraLaTeX('A {{água}} sobe'), 'A \\mtoLacuna{água}{1}{30mm} sobe');
  assert.equal(paraLaTeX('A {{água|letras}} sobe'), 'A \\mtoLacunaLetras{água}{1} sobe');
});

// --- ida e volta: HTML do aluno -> marcação ---------------------------------
// O `paraMarcacao` percorre os filhos de um contêiner; os helpers abaixo dão
// só o que ele lê de um nó de texto e de um elemento `[data-lacuna]`.
const noTexto = (valor) => ({ nodeType: 3, nodeValue: valor });
const elementoDaLacuna = (fonte) => ({
  nodeType: 1,
  tagName: 'SPAN',
  childNodes: [],
  hasAttribute: (nome) => nome === 'data-lacuna',
  getAttribute: (nome) => (nome === 'data-lacuna' ? fonte : null),
  dataset: {},
  classList: { contains: () => false },
});
const desescaparAtributo = (valor) => valor
  .replace(/&quot;/g, '"')
  .replace(/&lt;/g, '<')
  .replace(/&gt;/g, '>')
  .replace(/&amp;/g, '&');

test('ida e volta: aluno (sem gabarito) volta exatamente a {{...}} por data-lacuna', () => {
  for (const original of ['A {{água}} sobe.', 'A {{evaporação|letras|40}} sobe.']) {
    const aluno = render(original, { gabarito: false });
    const visivel = aluno.replace(/<[^>]*>/g, '');
    assert.doesNotMatch(visivel, /água|evaporação/, 'o aluno não vê a resposta');

    const achado = /data-lacuna="([^"]*)"/.exec(aluno);
    assert.ok(achado, 'a lacuna guarda a fonte em data-lacuna');
    const fonte = desescaparAtributo(achado[1]);

    // Só o elemento da lacuna devolve a marcação isolada.
    const isolado = paraMarcacao({ childNodes: [elementoDaLacuna(fonte)] }, new Map());
    assert.equal(isolado, `{{${fonte}}}`);

    // Com o texto em volta, o campo inteiro volta igual ao original.
    const raiz = { childNodes: [noTexto('A '), elementoDaLacuna(fonte), noTexto(' sobe.')] };
    assert.equal(paraMarcacao(raiz, new Map()), original);
  }
});

test('versões do material: a resposta da lacuna segue o gabarito (professor mostra; aluno oculta; "somente texto principal" não esconde nada à força)', async () => {
  const { materialDoDocumento, gabaritoImpresso } = await import('./material.mts');
  const doc = (m) => ({ metadadosAcademicos: { material: m } });
  const professor = materialDoDocumento(doc({ versao: 'professor' }).metadadosAcademicos);
  const aluno = materialDoDocumento(doc({ versao: 'aluno', ocultosNoAluno: ['dica', 'resolucao', 'orientacao'] }).metadadosAcademicos);
  const alunoComResolucao = materialDoDocumento(doc({ versao: 'aluno', ocultosNoAluno: ['dica'] }).metadadosAcademicos);
  const soTexto = materialDoDocumento(doc({ versao: 'professor', somenteTextoPrincipal: true }).metadadosAcademicos);
  assert.equal(gabaritoImpresso(professor), true);
  assert.equal(gabaritoImpresso(aluno), false);
  assert.equal(gabaritoImpresso(alunoComResolucao), true, 'quem não oculta a resolução vê as respostas');
  assert.equal(gabaritoImpresso(soTexto), true);
  const lac = '{{resposta}}';
  assert.match(render(lac, { gabarito: gabaritoImpresso(professor) }), /lacuna-resolvida/);
  assert.doesNotMatch(render(lac, { gabarito: gabaritoImpresso(aluno) }), /lacuna-resolvida/);
});

test('desfazer/colar: a lacuna é texto comum na marcação, então sobrevive a cópia e a cola', () => {
  const original = 'A {{água|letras}} sobe e a {{nuvem|30}} se forma.';
  const copiado = original.slice(2, original.indexOf(' sobe')); // trecho copiado do campo
  assert.equal(copiado, '{{água|letras}}');
  const colado = `Antes: ${copiado} depois.`;
  assert.match(render(colado, { gabarito: false }), /lacuna-em-letras/);
});
