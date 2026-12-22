import test from 'node:test';
import assert from 'node:assert/strict';
import { instalarDomFalso } from '../test-dom.mts';
instalarDomFalso();
const { htmlMapaDasPaginasUnip } = await import('./inspetor-mapa-unip.mts');
const { gerarPaginasPretextuaisUnip } = await import('../perfis/pretextuais-unip.mts');
const { mapaDoPerfil } = await import('./inspetor-mapas.mts');

const dados = { temErrata: true, temDedicatoria: true, temListaFiguras: true, temSiglas: true, temSimbolos: true, temApendice: true, cidade: 'São Paulo', curso: 'Curso Inventado' };
const ctx = { abertos: new Set(), perfilDocumento: 'tcc-unip', destaques: undefined, blocos: [], numeros: () => new Map() };
const html = htmlMapaDasPaginasUnip({ id: 'b1', tipo: 'pretextuais-unip', dados }, ctx);

test('mapa UNIP está ativo para tcc-unip', () => assert.ok(mapaDoPerfil('tcc-unip')));
test('preserva atributos usados pelo inspetor', () => {
  for (const a of ['data-unip-cidade-select', 'data-unip-curso-select', 'unip-curso-personalizado', 'data-unip-grau-select', 'data-key="tituloGraduacao"',
    'data-key="frenteVerso" data-booleano', 'data-key="fichaAreaConcentracao"', 'data-key="fichaAssuntos"', 'data-key="orientadorTitulacao"',
    'data-key="temCoorientador"', 'data-gerar-abstract', 'data-adicionar-pos-textual="apendice"', 'data-adicionar-pos-textual="anexo"',
    'data-pretextual-destacar', 'data-pretextual-remover', 'data-key="temApendice"', 'data-key="temAnexo"', 'data-key="temAbreviaturas"']) {
    assert.ok(html.includes(a), a);
  }
  assert.doesNotMatch(html, /opcional/i);
});
test('páginas na ordem de impressão do perfil', () => {
  const todos = { temErrata: true, temDedicatoria: true, temAgradecimentos: true, temEpigrafe: true, temListaFiguras: true, temListaTabelas: true, temAbreviaturas: true, temSiglas: true, temSimbolos: true };
  const h = htmlMapaDasPaginasUnip({ id: 'b1', tipo: 'pretextuais-unip', dados: todos }, ctx);
  const ordem = [...h.matchAll(/data-pagina="([^"]+)"/g)].map((m) => m[1]);
  const gerado = gerarPaginasPretextuaisUnip({ id: 'b1', blocks: [], dados: todos }).map((p) => p.id)
    .filter((id) => !/-\d+$/.test(id));
  const norm = { 'folha-de-rosto': 'rosto', 'ficha-catalografica': 'ficha', 'folha-de-aprovacao': 'aprovacao' };
  const esperado = gerado.map((id) => norm[id] || id);
  assert.deepEqual(ordem.filter((id) => esperado.includes(id)), esperado);
});
test('miniaturas de siglas/símbolos abrem as subtelas', () => {
  assert.match(html, /pm-mini-abrir" data-abrir-subtela="siglas"/);
  assert.match(html, /pm-mini-abrir" data-abrir-subtela="simbolos"/);
});
