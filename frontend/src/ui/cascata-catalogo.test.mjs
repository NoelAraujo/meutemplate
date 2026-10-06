// A CASCATA na UI: o seletor do inspetor e o menu do campo só oferecem o que
// existe na cidade já escolhida.
//
// O `cursos.test.mjs` prova a REGRA (`itensVisiveis`); este arquivo prova a
// LIGAÇÃO — que as duas telas leem o campo que filtra dos dados do bloco. Sem
// isso a regra podia estar certa e a tela continuar mostrando tudo.
import test from 'node:test';
import assert from 'node:assert/strict';
import { instalarDomFalso } from '../test-dom.mts';

instalarDomFalso({
  '--papel-w': '210mm', '--papel-h': '297mm', '--mancha-w': '160mm', '--mancha-h': '247mm',
  '--col-nota': '0mm', '--col-texto': '160mm', '--entrelinha': '17.9327pt', '--nota-ent': '11.9552pt',
});

const { htmlDoCatalogoDeCursos, opcoesDoCatalogo } = await import('./inspetor.ts');
const { catalogoDeCurso, valorDoFiltro } = await import('../perfis/cursos.mts');

const bloco = (dados) => ({ id: 'b1', tipo: 'pretextuais-unifesp', dados });
const unifesp = () => catalogoDeCurso('tese-unifesp', 'programa');

test('o seletor do inspetor só oferece os programas da cidade escolhida', () => {
  const catalogo = unifesp();
  const sjc = htmlDoCatalogoDeCursos({
    bloco: bloco({ cidade: 'São José dos Campos' }), campo: 'programa', catalogo, aberto: true,
  });
  assert.match(sjc, /Ciência da Computação/u, 'o programa do ICT precisa aparecer');
  assert.match(sjc, /Instituto de Ciência e Tecnologia|Pesquisa Operacional/u);
  assert.doesNotMatch(sjc, /Cardiologia/u, 'Cardiologia é de São Paulo e não pode aparecer em SJC');

  const semCidade = htmlDoCatalogoDeCursos({
    bloco: bloco({}), campo: 'programa', catalogo, aberto: true,
  });
  assert.match(semCidade, /Cardiologia/u, 'sem a cidade, a lista sai inteira');
  assert.match(semCidade, /Ciência da Computação/u);
});

test('o valor que já está no bloco não some quando a cidade muda', () => {
  const html = htmlDoCatalogoDeCursos({
    bloco: bloco({ cidade: 'Santos', programa: 'Programa de Pós-Graduação em Cardiologia' }),
    campo: 'programa', catalogo: unifesp(), aberto: true,
  });
  assert.match(html, /value="Programa de Pós-Graduação em Cardiologia" selected/u,
    'trocar a cidade não pode desfazer a escolha que já estava no trabalho');
});

test('o menu do campo lê o valor do filtro dos dados do bloco', () => {
  const catalogo = unifesp();
  assert.equal(valorDoFiltro(catalogo, { cidade: 'Santos' }), 'Santos');
  assert.equal(valorDoFiltro(catalogo, {}), '');
  assert.equal(valorDoFiltro(catalogo, undefined), '');
  // Catálogo sem filtro (a UNIP) nunca filtra, mesmo com cidade preenchida.
  assert.equal(valorDoFiltro(catalogoDeCurso('tcc-unip', 'curso'), { cidade: 'Santos' }), '');
});

// O `opcoesDoCatalogo` é o que a ATUALIZAÇÃO usa: o mesmo pedaço que monta o
// formulário refaz as opções quando a cidade muda (o `desenhar()` do inspetor só
// roda quando a SELEÇÃO muda, e era por isso que a lista ficava velha).
test('as opções de um catálogo marcam o valor atual e respeitam a cascata', () => {
  const catalogo = unifesp();
  const semFiltro = opcoesDoCatalogo(catalogo, '', '');
  assert.match(semFiltro, /Cardiologia/u);
  assert.match(semFiltro, /Ciência da Computação/u);

  const sjc = opcoesDoCatalogo(catalogo, '', 'São José dos Campos');
  assert.match(sjc, /Ciência da Computação/u);
  assert.doesNotMatch(sjc, /Cardiologia/u);

  // O item escolhido sai marcado como `selected`.
  const escolhido = opcoesDoCatalogo(catalogo, 'Programa de Pós-Graduação em Ciência da Computação', 'São José dos Campos');
  assert.match(escolhido, /value="Programa de Pós-Graduação em Ciência da Computação" selected/u);
});

test('o valor do bloco continua no formulário quando a cidade o esconde', () => {
  const opcoes = opcoesDoCatalogo(unifesp(), 'Programa de Pós-Graduação em Cardiologia', 'Santos');
  assert.match(opcoes, /value="Programa de Pós-Graduação em Cardiologia" selected/u,
    'trocar a cidade não pode desfazer a escolha que já estava no trabalho');
  assert.doesNotMatch(opcoes, /value="Programa de Pós-Graduação em Serviço Social e Políticas Sociais" selected/u);
});
