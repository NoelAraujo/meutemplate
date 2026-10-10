import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TIPO_BLOCO } from '../constants.ts';
import { paraNDJSON, validar } from '../projeto.mts';
import { CATALOGO, TIPOS_CATALOGO, tipoPorNome, tiposDoPerfil } from './catalogo.mts';

test('metadados do catálogo descrevem todos os tipos de bloco', () => {
  const esperados = Object.values(TIPO_BLOCO).sort();
  const atuais = TIPOS_CATALOGO.map(({ tipo }) => tipo).sort();
  assert.deepEqual(atuais, esperados);
  for (const item of TIPOS_CATALOGO) {
    assert.ok(item.nome.trim(), `${item.tipo}: nome vazio`);
    assert.ok(item.descricao.trim(), `${item.tipo}: descrição vazia`);
    assert.ok(Array.isArray(item.aliases), `${item.tipo}: aliases ausentes`);
  }
});

test('chaves curtas do catálogo não se repetem', () => {
  const chaves = TIPOS_CATALOGO.flatMap(({ chaveCurta }) => chaveCurta ? [chaveCurta] : []);
  assert.equal(new Set(chaves).size, chaves.length);
});

test('aliases não colidem com nomes, chaves ou aliases de outros tipos', () => {
  const donos = new Map();
  for (const item of CATALOGO) {
    for (const termo of [item.tipo, ...item.aliases]) {
      const chave = termo.normalize('NFD').replace(/[\u0300-\u036f]/gu, '').toLocaleLowerCase('pt-BR');
      assert.ok(!donos.has(chave), `${termo} colide com ${donos.get(chave)}`);
      donos.set(chave, item.tipo);
    }
  }
  for (const item of CATALOGO) {
    if (!item.chaveCurta) continue;
    const chave = item.chaveCurta.toLocaleLowerCase('pt-BR');
    assert.ok(!donos.has(chave), `${item.chaveCurta} colide com ${donos.get(chave)}`);
  }
});

test('chaves curtas serializadas no frontend coincidem com o codec Python', () => {
  const python = readFileSync(new URL('../../../backend/projeto_ndjson.py', import.meta.url), 'utf8');
  const trecho = python.match(/TIPO_PARA_CHAVE\s*=\s*\{([\s\S]*?)\n\}/u)?.[1];
  assert.ok(trecho, 'não foi possível ler TIPO_PARA_CHAVE do backend');
  const chavesPython = Object.fromEntries([...trecho.matchAll(/'([^']+)'\s*:\s*'([^']+)'/gu)]
    .map(([, tipo, chave]) => [tipo, chave]));
  const projeto = paraNDJSON({ blocks: CATALOGO.map(({ tipo }) => ({ id: tipo, tipo, dados: {} })) });
  const registros = projeto.trim().split('\n').slice(1).map((linha) => JSON.parse(linha));
  for (const registro of registros) {
    const tipo = CATALOGO.find(({ chaveCurta, tipo: nome }) => (chaveCurta || nome) === registro.T)?.tipo ?? registro.T;
    assert.equal(registro.T, chavesPython[tipo] || tipo, tipo);
  }
});

test('tipos pré-textuais são limitados aos perfis correspondentes', () => {
  const porTipo = new Map(TIPOS_CATALOGO.map((tipo) => [tipo.tipo, tipo]));
  assert.deepEqual(porTipo.get('pretextuais-ita')?.perfis, ['tg-ita', 'tese-ita']);
  assert.deepEqual(porTipo.get('pretextuais-unifesp')?.perfis, ['tese-unifesp']);
  assert.deepEqual(porTipo.get('pretextuais-unip')?.perfis, ['tcc-unip']);
});

test('cada tipo do catálogo declara campos compatíveis com seus defaults', () => {
  assert.equal(CATALOGO.length, TIPOS_CATALOGO.length);
  for (const tipo of CATALOGO) {
    const chavesCamposObrigatorios = tipo.campos.filter(({ obrigatorio }) => obrigatorio)
      .map(({ chave }) => chave).sort();
    const chavesDefaults = Object.keys(tipo.defaults).sort();
    assert.deepEqual(chavesCamposObrigatorios, chavesDefaults, tipo.tipo);
    assert.ok(tipo.campos.every(({ descricao }) => descricao.trim()), tipo.tipo);
    for (const item of tipo.campos) {
      if (!Object.hasOwn(tipo.defaults, item.chave)) {
        assert.equal(item.obrigatorio, false, `${tipo.tipo}.${item.chave} sem default precisa ser opcional`);
        continue;
      }
      const valor = tipo.defaults[item.chave];
      if (item.tipo === 'simnao') assert.ok(item.valores?.includes(String(valor)), `${tipo.tipo}.${item.chave}`);
      if (item.tipo === 'booleano') {
        // Campo de três estados (sim/não/automático): o default é `null`.
        if (item.anulavel) assert.equal(valor, null, `${tipo.tipo}.${item.chave}`);
        else assert.equal(typeof valor, 'boolean', `${tipo.tipo}.${item.chave}`);
      }
      if (item.tipo === 'tabela') {
        assert.ok(Array.isArray(valor?.linhas), `${tipo.tipo}.${item.chave}.linhas`);
        assert.ok(valor.linhas.every((linha) => Array.isArray(linha) && linha.every((celula) => typeof celula === 'string')));
      }
    }
  }
});

test('documento montado com defaults do catálogo passa em validar()', () => {
  const registry = Object.fromEntries(CATALOGO.map(({ tipo, defaults }) => [tipo, { defaults }]));
  const projeto = { blocks: CATALOGO.map(({ tipo, defaults }, i) => ({
    id: `b${String(i + 1).padStart(8, '0')}`, tipo, dados: structuredClone(defaults),
  })) };
  const resultado = validar(projeto, registry);
  assert.equal(resultado.ok, true);
  assert.deepEqual(resultado.erros, []);
  assert.ok(resultado.avisos.some((a) => a.codigo === 'tipo_fora_do_perfil'));
});

test('tipoPorNome resolve nome com acento, chave curta e alias', () => {
  assert.equal(tipoPorNome('Parágrafo')?.tipo, 'paragrafo');
  assert.equal(tipoPorNome('paragrafo')?.tipo, 'paragrafo');
  assert.equal(tipoPorNome('paragraph')?.tipo, 'paragrafo');
  assert.equal(tipoPorNome('p')?.tipo, 'paragrafo');
  assert.equal(tipoPorNome('P')?.tipo, 'prancha');
  assert.equal(tipoPorNome('nao-existe'), null);
});

test('tiposDoPerfil inclui tipos universais e restringe os pré-textuais', () => {
  const ita = tiposDoPerfil('tg-ita').map(({ tipo }) => tipo);
  const unip = tiposDoPerfil('tcc-unip').map(({ tipo }) => tipo);
  assert.ok(ita.includes('pretextuais-ita'));
  assert.ok(!ita.includes('pretextuais-unip'));
  assert.ok(unip.includes('pretextuais-unip'));
  assert.ok(!unip.includes('pretextuais-ita'));
  assert.ok(ita.includes('paragrafo') && unip.includes('paragrafo'));
});
