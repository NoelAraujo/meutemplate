// Lista de lacunas do inspetor: funções puras de `ui/inspetor-lacunas.mts`.
// O DOM e os eventos ficam em `ui/inspetor.ts`; aqui se prova que a marcação
// é lida, trocada e desfeita sem estragar o resto do texto.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  lacunasDoTexto, marcacaoDaLacuna, trocarLacuna, removerLacuna, htmlDasLacunas,
} from './ui/inspetor-lacunas.mts';

test('lacunasDoTexto: várias lacunas, com opções e posições exatas', () => {
  const texto = 'A {{água}} sobe e {{fogo|letras}} desce; {{sol|40}} e {{lua|letras|40}}.';
  const lacunas = lacunasDoTexto(texto);
  assert.equal(lacunas.length, 4);
  assert.deepEqual(lacunas.map((l) => l.indice), [0, 1, 2, 3]);
  assert.deepEqual(lacunas.map((l) => l.resposta), ['água', 'fogo', 'sol', 'lua']);
  assert.deepEqual(lacunas.map((l) => l.letras), [false, true, false, true]);
  assert.deepEqual(lacunas.map((l) => l.largura), [null, null, 40, 40]);
  assert.equal(texto.slice(lacunas[0].inicio, lacunas[0].fim), '{{água}}');
  assert.equal(texto.slice(lacunas[3].inicio, lacunas[3].fim), '{{lua|letras|40}}');
});

test('lacunasDoTexto: espaços, caixa das opções e opção desconhecida', () => {
  const [a] = lacunasDoTexto('{{ água | LETRAS | 40 }}');
  assert.equal(a.resposta, 'água');
  assert.equal(a.letras, true);
  assert.equal(a.largura, 40);
  const [b] = lacunasDoTexto('{{fogo|gritante}}');
  assert.equal(b.letras, false);
  assert.equal(b.largura, null);
  assert.deepEqual(lacunasDoTexto('{{a}}{{b}}').map((l) => l.resposta), ['a', 'b']);
});

test('lacunasDoTexto: {{ solto, vazio ou com quebra de linha não é lacuna', () => {
  for (const texto of [
    'a {{ b', 'a {{}} b', 'a {{ |letras }} b', 'a {{x\ny}} b', 'a {{x',
    'a {{|letras}} b', 'a {b} c', '', null, undefined,
  ]) assert.deepEqual(lacunasDoTexto(texto), [], JSON.stringify(texto));
});

test('marcacaoDaLacuna: resposta, letras e largura na ordem canônica', () => {
  assert.equal(marcacaoDaLacuna({ resposta: 'água', letras: false, largura: null }), '{{água}}');
  assert.equal(marcacaoDaLacuna({ resposta: 'água', letras: true, largura: null }), '{{água|letras}}');
  assert.equal(marcacaoDaLacuna({ resposta: 'água', letras: false, largura: 40 }), '{{água|40}}');
  assert.equal(marcacaoDaLacuna({ resposta: 'água', letras: true, largura: 40 }), '{{água|letras|40}}');
  assert.equal(marcacaoDaLacuna({ resposta: '  ', letras: false, largura: null }), '{{?}}');
  assert.equal(marcacaoDaLacuna({ resposta: ' a|b\nc{d}e ', letras: false, largura: null }), '{{a b c d e}}');
});

test('trocarLacuna: muda só a escolhida e preserva as opções que não vieram', () => {
  assert.equal(
    trocarLacuna('A {{um}} e {{dois}} sobe.', 1, { resposta: 'três', letras: true }),
    'A {{um}} e {{três|letras}} sobe.',
  );
  assert.equal(
    trocarLacuna('A {{água|letras|40}} sobe.', 0, { resposta: 'vinho' }),
    'A {{vinho|letras|40}} sobe.',
  );
  assert.equal(trocarLacuna('{{água|letras|40}}', 0, { letras: false }), '{{água|40}}');
  assert.equal(trocarLacuna('{{água|letras|40}}', 0, { largura: null }), '{{água|letras}}');
  assert.equal(trocarLacuna('{{a}} {{b}}', 0, { resposta: 'a|b' }), '{{a b}} {{b}}');
});

test('trocarLacuna e removerLacuna: índice inexistente devolve o texto intacto', () => {
  const texto = 'A {{água}} e {{fogo}} sobem.';
  assert.equal(trocarLacuna(texto, 2, { resposta: 'x' }), texto);
  assert.equal(trocarLacuna(texto, -1, { resposta: 'x' }), texto);
  assert.equal(removerLacuna(texto, 2), texto);
  assert.equal(removerLacuna(texto, -1), texto);
  assert.equal(trocarLacuna(texto, 1.5, { resposta: 'x' }), texto);
});

test('removerLacuna: a resposta volta a ser texto e o resto fica igual', () => {
  const texto = 'A {{água}} sobe e {{fogo}} desce.';
  assert.equal(removerLacuna(texto, 0), 'A água sobe e {{fogo}} desce.');
  assert.equal(removerLacuna(texto, 1), 'A {{água}} sobe e fogo desce.');
  assert.equal(removerLacuna('A {{água|letras|40}}!', 0), 'A água!');
  assert.equal(removerLacuna('{{x}}', 0), 'x');
});

test('htmlDasLacunas: vazio sem lacunas e uma linha por lacuna', () => {
  assert.equal(htmlDasLacunas('texto', 'sem lacuna'), '');
  assert.equal(htmlDasLacunas('texto', ''), '');
  assert.equal(htmlDasLacunas('texto', null), '');

  const html = htmlDasLacunas('texto', '{{água}} e {{fogo|letras|40}}');
  assert.match(html, /class="campo inspetor-lacunas"/);
  assert.match(html, /<ol class="lacuna-lista">/);
  assert.equal((html.match(/class="lacuna-item"/g) ?? []).length, 2);
  assert.match(html, /data-lacuna-campo="texto" data-lacuna-indice="0"/);
  assert.match(html, /<span class="lacuna-item-n">1<\/span>/);
  assert.match(html, /data-lacuna-resposta value="água"/);
  assert.match(html, /data-lacuna-letras> letras/);
  assert.match(html, /data-lacuna-largura value="" placeholder="mm"/);
  assert.match(html, /data-lacuna-indice="1"/);
  assert.match(html, /<span class="lacuna-item-n">2<\/span>/);
  assert.match(html, /data-lacuna-resposta value="fogo"/);
  assert.match(html, /data-lacuna-letras checked>/);
  assert.match(html, /data-lacuna-largura value="40"/);
  assert.match(html, /data-lacuna-remover[^>]*>×<\/button>/);
  assert.match(html, /aria-label="Resposta da lacuna 2"/);
});

test('htmlDasLacunas: escapa HTML no valor e no nome do campo', () => {
  const html = htmlDasLacunas('ca"mpo<x>', '{{a"b<c>&d}}');
  assert.match(html, /data-lacuna-campo="ca&quot;mpo&lt;x&gt;"/);
  assert.match(html, /data-lacuna-resposta value="a&quot;b&lt;c&gt;&amp;d"/);
  assert.doesNotMatch(html, /<x>/);
  assert.doesNotMatch(html, /<c>/);
});
