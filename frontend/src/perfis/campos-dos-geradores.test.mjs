// Um gerador de pré-textuais que lê `dados.X` quando `X` não está nos defaults
// do catálogo é um campo que o usuário NÃO consegue preencher: ele não aparece
// no inspetor e o `artbook.schema.json` (com `additionalProperties: false`)
// recusa o projeto que o trouxer. Foi assim que `orientadorInstituicao` passou
// despercebido na tese da UNIFESP.
//
// O teste lê o TEXTO dos geradores de propósito: o que se quer prender é a
// referência estática a um campo, não o valor que ele assume em execução.
// Referências montadas (`dados[\`enderecoAutor${i}\`]`, `ed('localAutor' + i)`)
// não são vistas aqui — o que é aceitável, porque o nome final depende do dado
// e não do catálogo.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CATALOGO } from '../blocks/catalogo.mts';

// Um por gerador, com o bloco de catálogo de onde saem seus defaults.
const GERADORES = [
  ['src/perfis/pretextuais-ita.mts', 'pretextuais-ita'],
  ['src/perfis/pretextuais-tese-ita.mts', 'pretextuais-ita'],
  ['src/perfis/pretextuais-unip.mts', 'pretextuais-unip'],
  ['src/perfis/pretextuais-tese-unifesp.mts', 'pretextuais-unifesp'],
];

test('todo campo estático que um gerador lê existe nos defaults do catálogo', () => {
  for (const [arquivo, tipo] of GERADORES) {
    const defaults = CATALOGO.find((item) => item.tipo === tipo)?.defaults;
    assert.ok(defaults, `tipo fora do catálogo: ${tipo}`);
    const fonte = readFileSync(new URL(`../../${arquivo}`, import.meta.url), 'utf8');
    const lidos = new Set();
    for (const padrao of [/dados\.([A-Za-z_][A-Za-z0-9_]*)/gu, /\bed\(\s*'([A-Za-z_][A-Za-z0-9_]*)'/gu]) {
      for (const achado of fonte.matchAll(padrao)) lidos.add(achado[1]);
    }
    const ausentes = [...lidos].filter((chave) => !Object.hasOwn(defaults, chave)).sort();
    assert.deepEqual(ausentes, [], `${arquivo} lê campos que ${tipo} não declara`);
  }
});
