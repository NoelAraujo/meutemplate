import test from 'node:test';
import assert from 'node:assert/strict';
import { instalarDomFalso } from '../test-dom.mts';
instalarDomFalso();
const { htmlMapaDasPaginasUsp } = await import('./inspetor-mapa-usp.mts');
const { gerarPaginasPretextuaisUspIfsc } = await import('../perfis/pretextuais-usp-ifsc.mts');
const { mapaDoPerfil } = await import('./inspetor-mapas.mts');

const ctx = (perfilDocumento) => ({ abertos: new Set(), perfilDocumento, destaques: undefined, blocos: [], numeros: () => new Map() });
const todos = {
  temErrata: true, temDedicatoria: true, temAgradecimentos: true, temEpigrafe: true,
  temListaFiguras: true, temListaTabelas: true, temAbreviaturas: true, temSimbolos: true,
  abreviaturas: 'ABNT — Associação Brasileira de Normas Técnicas', simbolosDescricoes: { E: 'energia' },
  area: 'Física Básica', temCoorientador: true,
};
const mapa = (perfil, dados = todos) => htmlMapaDasPaginasUsp({ id: 'b1', tipo: 'pretextuais-usp-ifsc', dados }, ctx(perfil));

test('mapa USP ativo nos dois perfis', () => {
  assert.ok(mapaDoPerfil('usp-ifsc'));
  assert.ok(mapaDoPerfil('usp-ifsc-en'));
});

test('preserva os atributos que o inspetor usa e não mostra "(opcional)"', () => {
  const html = mapa('usp-ifsc');
  for (const a of ['data-catalogo-campo="area"', 'data-key="area"', 'data-key="orientadorGenero"', 'data-key="coorientadorGenero"',
    'data-key="temCoorientador"', 'data-key="frenteVerso"', 'data-key="temErrata"', 'data-key="temDedicatoria"',
    'data-key="temAgradecimentos"', 'data-key="temEpigrafe"', 'data-key="temListaFiguras"', 'data-key="temAbreviaturas"',
    'data-key="temSimbolos"', 'data-key="temApendice"', 'data-key="temAnexo"', 'data-adicionar-pos-textual="anexo"',
    'data-pretextual-destacar', 'data-pretextual-remover', 'data-abrir-subtela="siglas"', 'data-abrir-subtela="simbolos"']) {
    assert.ok(html.includes(a), a);
  }
  assert.doesNotMatch(html, /opcional/i);
});

for (const [perfil, ingles] of [['usp-ifsc', false], ['usp-ifsc-en', true]]) {
  test(`páginas na ordem de impressão (${perfil})`, () => {
    const ordem = [...mapa(perfil).matchAll(/data-pagina="([^"]+)"/g)].map((m) => m[1]);
    const gerado = gerarPaginasPretextuaisUspIfsc({ id: 'b1', blocks: [], dados: todos, ingles })
      .map((p) => p.id).filter((id) => !/-\d+$/.test(id));
    assert.deepEqual(ordem.filter((id) => gerado.includes(id)), gerado);
    assert.ok(ordem.indexOf('abstract') < ordem.indexOf('resumo') === ingles);
  });
}
