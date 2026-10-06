import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GRUPO_AUTORAL, PERFIL_PADRAO, criarCatalogoPerfis, catalogoPadrao, resolverPerfil,
  validarSelecaoPerfil, exportacaoLatexDisponivel,
} from './documento.mts';

test('Artbook é o perfil legado e TG ITA declara suas próprias folhas, CSS e composição', () => {
  assert.equal(PERFIL_PADRAO, 'artbook');
  assert.equal(resolverPerfil(catalogoPadrao, null).id, 'artbook');
  assert.equal(resolverPerfil(catalogoPadrao, { estilo: { id: 'tg-ita', versao: 1 } }).id, 'tg-ita');
  assert.equal(resolverPerfil(catalogoPadrao, { id: 'tg-ita', versao: 99 }), null);
  assert.equal(resolverPerfil(catalogoPadrao, { id: 'tg-ita' }).id, 'tg-ita');
  assert.equal(resolverPerfil(catalogoPadrao, 'faculdade-desconhecida'), null);
  assert.ok(resolverPerfil(catalogoPadrao, 'tg-ita').css.includes('css/tg-ita.css'));
});

test('catálogo aceita novo perfil institucional sem mudar o seletor ou o resolver', () => {
  const catalogo = criarCatalogoPerfis([
    { id: 'artbook', nome: 'Artbook', css: ['css/artbook.css'], composicao: 'duas-colunas' },
    { id: 'tg-ita', nome: 'TG ITA', css: ['css/academico.css', 'css/tg-ita.css'], composicao: 'uma-coluna' },
    { id: 'tg-ufx', nome: 'TG UFX', css: ['css/academico.css', 'css/tg-ufx.css'], composicao: 'uma-coluna' },
  ]);
  assert.deepEqual(catalogo.map(({ id }) => id), ['artbook', 'tg-ita', 'tg-ufx']);
  assert.equal(resolverPerfil(catalogo, 'tg-ufx').nome, 'TG UFX');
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
  assert.equal(validarSelecaoPerfil(catalogoPadrao, null).perfil.id, 'artbook');
  assert.equal(validarSelecaoPerfil(catalogoPadrao, { id: 'tg-ita', versao: 1 }).ok, true);
  assert.match(validarSelecaoPerfil(catalogoPadrao, { id: 'sumido', versao: 1 }).erro, /indisponível/);
  assert.match(validarSelecaoPerfil(catalogoPadrao, { id: 'tg-ita', versao: 99 }).erro, /versão/);
});

// A exportação LaTeX embute a artbook.cls (classe do editor). Fora do grupo
// Autoral o pacote seria a classe de terceiros — então a porta fica fechada.
test('exportação LaTeX é só do grupo Autoral; todo perfil institucional fica de fora', () => {
  assert.equal(exportacaoLatexDisponivel('artbook'), true);

  // Todo perfil de uma coluna é institucional: nenhum exporta a classe do editor.
  const institucionais = catalogoPadrao.filter((perfil) => perfil.composicao === 'uma-coluna');
  assert.ok(institucionais.length >= 4, 'o catálogo deveria ter os perfis institucionais');
  for (const perfil of institucionais) {
    assert.equal(exportacaoLatexDisponivel(perfil.id), false, `${perfil.id} não deveria exportar LaTeX`);
  }

  // Quem passa é EXATAMENTE o grupo Autoral — a lista sai do catálogo, não de
  // um literal, então um template autoral novo entra sozinho (e um
  // institucional novo não entra).
  assert.deepEqual(
    catalogoPadrao.filter((perfil) => exportacaoLatexDisponivel(perfil.id)).map((perfil) => perfil.id),
    catalogoPadrao.filter((perfil) => perfil.grupo === GRUPO_AUTORAL).map((perfil) => perfil.id),
  );
  assert.deepEqual(
    catalogoPadrao.filter((perfil) => perfil.grupo === GRUPO_AUTORAL).map((perfil) => perfil.id),
    ['artbook'],
  );

  // Sem perfil na tela (ou com lixo) não há exportação — quem não é Autoral não passa.
  for (const vazio of [null, undefined, '', 'sumido', 42, {}]) {
    assert.equal(exportacaoLatexDisponivel(vazio), false, `${String(vazio)} não deveria exportar LaTeX`);
  }
});
