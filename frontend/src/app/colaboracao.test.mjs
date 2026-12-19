// filepath: web/src/app/colaboracao.test.mjs
//
// Contrato externo congelado da fábrica: o objeto devolvido por
// `criarColaboracao` e a API publicada em `window.__artbookCollab`.
// Roda no Node com um DOM mínimo só para carregar o módulo de fiação.
import test from 'node:test';
import assert from 'node:assert/strict';

const elemento = {
  dataset: {},
  hidden: false,
  disabled: false,
  inert: false,
  textContent: '',
  title: '',
  addEventListener() {},
  querySelector() { return null; },
  querySelectorAll() { return []; },
};
const localizacao = new URL('http://127.0.0.1/');
const janela = {
  addEventListener() {},
  removeEventListener() {},
  dispatchEvent() {},
  getSelection() { return null; },
  location: localizacao,
  history: { replaceState() {}, state: null },
};
globalThis.window = janela;
globalThis.location = localizacao;
globalThis.history = janela.history;
globalThis.document = {
  documentElement: elemento,
  body: elemento,
  querySelector() { return null; },
  querySelectorAll() { return []; },
  getElementById() { return null; },
  createElement() { return elemento; },
  addEventListener() {},
  removeEventListener() {},
  createRange() { return {}; },
  dispatchEvent() {},
};

const { criarColaboracao } = await import('./colaboracao.ts');

const CHAVES_DA_FABRICA = [
  'atualizarStatusColaboracao', 'docCompartilhado',
  'publicarEstruturaColaborativa', 'inserirBlocoEstrutural',
  'inserirBlocoNoPosTextual', 'adicionarElementoPosTextual',
  'moverBlocoEstrutural', 'publicarAlteracaoLocal',
  'publicarCursorColaborativo', 'iniciarComposicaoColaborativa',
  'finalizarComposicaoColaborativa', 'iniciarSala',
  'criarSalaColaborativa', 'conviteParaCompartilhar',
  'entrarPeloConvite', 'sairDaSala', 'atualizarBotoesSala',
];
const CHAVES_DA_API = [
  'criarSala', 'entrarNaSala', 'sairDaSala', 'estado', 'metricas',
  'identidadeTexto', 'textoCompartilhado', 'textoLocal', 'desconectar',
  'reconectar', 'inserirBloco', 'moverBloco', 'ordem', 'ordemLocal',
];
const deps = {
  renderizar() { return true; },
  revelarBloco() {},
  atualizarBotaoLiteral() {},
  desenharInspetor() {},
  diagnosticarPerfil() {},
  fixarPerfilNaTela() {},
  async prepararEstilosDoPerfil(perfil) { return perfil; },
  mostrarErro() {},
};

test('a fábrica devolve exatamente os métodos do contrato e publica a API de teste', () => {
  const colaboracao = criarColaboracao(deps);
  assert.deepEqual(Object.keys(colaboracao).sort(), [...CHAVES_DA_FABRICA].sort());
  for (const chave of CHAVES_DA_FABRICA) assert.equal(typeof colaboracao[chave], 'function', chave);
  assert.ok(janela.__artbookCollab);
  assert.deepEqual(Object.keys(janela.__artbookCollab).sort(), [...CHAVES_DA_API].sort());
  for (const chave of CHAVES_DA_API) assert.equal(typeof janela.__artbookCollab[chave], 'function', chave);
});
