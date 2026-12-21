// Todo comando do ribbon precisa de ícone próprio: um item novo de menu sem
// entrada aqui cairia no desenho padrão sem nenhum erro visível.
//
//   node --test frontend/src/ui/ribbon-icones.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ALVOS_MAPEADOS, INSERCOES_MAPEADAS, SIMBOLO_PADRAO, comandoPrincipal, desenhoDoSimbolo, simboloDoComando } from './ribbon-icones.mts';

const fonte = (caminho) => readFileSync(new URL(caminho, import.meta.url), 'utf8');

test('todo item de menu com ícone tem desenho no ribbon', () => {
  const menus = fonte('../../svelte/src/menus/menus-da-barra.ts');
  const ids = [...menus.matchAll(/id: '([\w-]+)',\s*rotulo: '[^']*',\s*icone:/g)].map((m) => '#' + m[1]);
  assert.ok(ids.length > 30, 'o padrão deixou de achar os itens de menu');
  const faltam = ids.filter((id) => !ALVOS_MAPEADOS.includes(id));
  assert.deepEqual(faltam, []);
});

test('todo bloco inserível e toda inserção do catálogo têm desenho', () => {
  const catalogo = fonte('./foco-inserir.ts').match(/catalogoInserirFoco[\s\S]*?\n\];/)[0];
  const ids = [...catalogo.matchAll(/id:'([\w-]+)'/g)].map((m) => m[1]);
  assert.ok(ids.length >= 10);
  const comandos = fonte('./comandos-insercao.ts');
  const extras = ['pretextuais', 'apendice', 'anexo', 'cientifico', 'exercicio-proposto', 'exercicio-resolvido'];
  for (const id of extras.slice(0, 4)) assert.match(comandos, new RegExp(`'${id}'`));
  const blocos = ['nota-lateral', 'prancha', 'cronograma', 'diagrama-cuda', 'espaco-resposta', 'objeto-3d', 'indice'];
  const faltam = [...ids, ...extras, ...blocos].filter((id) => !INSERCOES_MAPEADAS.includes(id));
  assert.deepEqual(faltam, []);
});

test('pré-textuais de qualquer perfil usam o mesmo desenho e são principais', () => {
  const c = { insercao: 'pretextuais-ita' };
  assert.equal(simboloDoComando(c), simboloDoComando({ insercao: 'pretextuais' }));
  assert.notEqual(simboloDoComando(c), SIMBOLO_PADRAO);
  assert.equal(comandoPrincipal(c), true);
});

test('o desenho é um SVG sem script nem dependência externa', () => {
  for (const c of [{ clipboard: 'copiar' }, { clipboard: 'colar' }, { painel: 'estrutura' }, { aparencia: true }, { seletor: '#desfazer' }, { insercao: 'equacao' }]) {
    const d = desenhoDoSimbolo(simboloDoComando(c));
    assert.match(d, /^<(path|g|rect|circle)\b/);
    assert.doesNotMatch(d, /<script|href=|https?:/i);
  }
});

test('o mesmo destino pode mudar de ícone e de tamanho por categoria', () => {
  assert.equal(simboloDoComando({ insercao: 'secao', simbolo: 'type-h1' }), 'type-h1');
  assert.equal(comandoPrincipal({ insercao: 'desconhecido' }), false);
  assert.equal(comandoPrincipal({ insercao: 'desconhecido', principal: true }), true);
  assert.equal(comandoPrincipal({ seletor: '#importar-latex' }), true);
});
