import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PERFIL_PADRAO, criarCatalogoPerfis, catalogoPadrao, resolverPerfil,
  validarSelecaoPerfil,
} from './documento.mts';

test('Artbook é o perfil legado e TG ITA declara suas próprias folhas, CSS e composição', () => {
  assert.equal(PERFIL_PADRAO, 'artbook');
  assert.equal(resolverPerfil(catalogoPadrao, null)?.id, 'artbook');
  assert.equal(resolverPerfil(catalogoPadrao, { estilo: { id: 'tg-ita', versao: 1 } })?.id, 'tg-ita');
  assert.equal(resolverPerfil(catalogoPadrao, { id: 'tg-ita', versao: 99 }), null);
  assert.equal(resolverPerfil(catalogoPadrao, { id: 'tg-ita' })?.id, 'tg-ita');
  assert.equal(resolverPerfil(catalogoPadrao, 'faculdade-desconhecida'), null);
  assert.ok(resolverPerfil(catalogoPadrao, 'tg-ita')?.css.includes('css/tg-ita.css'));
});

test('catálogo aceita novo perfil institucional sem mudar o seletor ou o resolver', () => {
  const catalogo = criarCatalogoPerfis([
    { id: 'artbook', nome: 'Artbook', css: ['css/artbook.css'], composicao: 'duas-colunas' },
    { id: 'tg-ita', nome: 'TG ITA', css: ['css/academico.css', 'css/tg-ita.css'], composicao: 'uma-coluna' },
    { id: 'tg-ufx', nome: 'TG UFX', css: ['css/academico.css', 'css/tg-ufx.css'], composicao: 'uma-coluna' },
  ]);
  assert.deepEqual(catalogo.map(({ id }) => id), ['artbook', 'tg-ita', 'tg-ufx']);
  assert.equal(resolverPerfil(catalogo, 'tg-ufx')?.nome, 'TG UFX');
  assert.equal(validarSelecaoPerfil(catalogo, { id: 'tg-ufx', versao: 1 }).ok, true);
});

test('catálogo recusa caminhos externos, IDs repetidos e composição não suportada', () => {
  assert.throws(() => criarCatalogoPerfis([
    { id: 'artbook', nome: 'A', css: ['../fora.css'], composicao: 'duas-colunas' },
  ]), /caminho CSS inválido/);
  assert.throws(() => criarCatalogoPerfis([
    { id: 'x', nome: 'A', css: ['a.css'], composicao: 'uma-coluna' },
    { id: 'x', nome: 'B', css: ['b.css'], composicao: 'uma-coluna' },
  ]), /ID de perfil duplicado/);
  assert.throws(() => criarCatalogoPerfis([
    { id: 'x', nome: 'A', css: ['a.css'], composicao: 'magica' },
  ]), /composição inválida/);
});

test('documento sem perfil e perfil desconhecido recebem validação explícita', () => {
  assert.equal(validarSelecaoPerfil(catalogoPadrao, null).perfil?.id, 'artbook');
  assert.equal(validarSelecaoPerfil(catalogoPadrao, { id: 'tg-ita', versao: 1 }).ok, true);
  assert.match(validarSelecaoPerfil(catalogoPadrao, { id: 'sumido', versao: 1 }).erro!, /indisponível/);
  assert.match(validarSelecaoPerfil(catalogoPadrao, { id: 'tg-ita', versao: 99 }).erro!, /versão/);
});
