import test from 'node:test';
import assert from 'node:assert/strict';
import { instalarDomFalso } from '../test-dom.mts';
instalarDomFalso();
const { htmlMapaDasPaginasUnifesp } = await import('./inspetor-mapa-unifesp.mts');
const { gerarPaginasPretextuaisTeseUnifesp } = await import('../perfis/pretextuais-tese-unifesp.mts');
const { mapaDoPerfil } = await import('./inspetor-mapas.mts');

const ctx = { abertos: new Set(), perfilDocumento: 'tese-unifesp', destaques: undefined, blocos: [], numeros: () => new Map() };
const todos = { temErrata: true, temDedicatoria: true, temAgradecimentos: true, temEpigrafe: true, temListaFiguras: true, temListaTabelas: true, temAbreviaturas: true, cidade: 'São Paulo' };
const bloco = (dados) => ({ id: 'b1', tipo: 'pretextuais-unifesp', dados });
const html = htmlMapaDasPaginasUnifesp(bloco(todos), ctx);

test('mapa UNIFESP está ativo para tese-unifesp', () => assert.ok(mapaDoPerfil('tese-unifesp')));
test('preserva os atributos usados pelo inspetor', () => {
  for (const a of ['data-key="cidade" data-catalogo-campo="cidade"', 'data-catalogo-campo="unidade"', 'data-catalogo-campo="programa"',
    'data-key="frenteVerso"', 'data-key="temCoorientador"', 'data-key="temErrata"', 'data-key="temDedicatoria"', 'data-key="temAgradecimentos"',
    'data-key="temEpigrafe"', 'data-key="temDeclaracaoIA"', 'data-key="temListaFiguras"', 'data-key="temListaTabelas"', 'data-key="temAbreviaturas"',
    'data-pretextual-destacar', 'data-pretextual-remover', 'data-abrir-subtela="siglas"']) {
    assert.ok(html.includes(a), a);
  }
  assert.doesNotMatch(html, /opcional/i);
});
test('páginas na ordem de impressão do perfil', () => {
  const ordem = [...html.matchAll(/data-pagina="([^"]+)"/g)].map((m) => m[1]);
  const norm = { 'folha-de-rosto': 'rosto', 'ficha-catalografica': 'ficha', 'folha-de-aprovacao': 'aprovacao' };
  const esperado = gerarPaginasPretextuaisTeseUnifesp({ id: 'b1', blocks: [], dados: todos }).map((p) => p.id)
    .filter((id) => !/-\d+$/.test(id)).map((id) => norm[id] || id);
  // Lista sem entradas não gera folha (o mapa ainda mostra a chave); as listas vêm por último, em ordem.
  assert.deepEqual(ordem.slice(0, esperado.length), esperado);
  assert.deepEqual(ordem.slice(-3), ['lista-de-figuras', 'lista-de-tabelas', 'lista-de-abreviaturas']);
});
test('lista combinada: a miniatura abre siglas e a lista desligada fica sem aviso', () => {
  assert.match(html, /pm-mini-abrir" data-abrir-subtela="siglas"/);
  const sem = htmlMapaDasPaginasUnifesp(bloco({ ...todos, temAbreviaturas: false }), ctx);
  assert.doesNotMatch(sem, /pm-mini-abrir/);
});
test('declaração de IA fica ligada por padrão; listas de figuras seguem a contagem', () => {
  const h = htmlMapaDasPaginasUnifesp(bloco({}), ctx);
  assert.match(h, /data-key="temDeclaracaoIA" checked/);
  assert.doesNotMatch(h, /data-key="temListaFiguras" checked/);
});
