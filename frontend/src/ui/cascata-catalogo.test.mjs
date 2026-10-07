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

const { htmlDoCatalogoDeCursos, opcoesDoCatalogo, sincronizarCatalogos, limparCatalogosIncompativeis } = await import('./inspetor.ts');
const { catalogoDeCurso, valorDoFiltro } = await import('../perfis/cursos.mts');

const bloco = (dados) => ({ id: 'b1', tipo: 'pretextuais-unifesp', dados });
const unifesp = () => catalogoDeCurso('tese-unifesp', 'programa');

test('o seletor próprio da UNIP atualiza os cursos ao mudar a cidade', () => {
  const cidadeSelect = { innerHTML: '', value: '' };
  const cursoSelect = { innerHTML: '', value: '' };
  const painel = {
    querySelectorAll: () => [],
    querySelector: (seletor) => seletor.includes('cidade')
      ? cidadeSelect : (seletor.includes('curso') ? cursoSelect : null),
  };
  const b = { id: 'u1', tipo: 'pretextuais-unip', dados: {
    cidade: 'São Paulo', curso: 'Gestão Portuária',
  } };
  assert.deepEqual(limparCatalogosIncompativeis('tcc-unip', b, 'cidade'), ['curso']);
  b.dados.curso = '';
  sincronizarCatalogos(painel, 'tcc-unip', b, 'cidade');
  assert.match(cidadeSelect.innerHTML, /value="São Paulo" selected/u);
  assert.doesNotMatch(cursoSelect.innerHTML, /Gestão Portuária/u);
  assert.equal(cursoSelect.value, '');

  b.dados.cidade = 'Santos';
  sincronizarCatalogos(painel, 'tcc-unip', b, 'cidade');
  assert.match(cursoSelect.innerHTML, /Gestão Portuária/u);
  assert.equal(cursoSelect.value, '');
});

test('trocar a cidade sincroniza os menus e remove escolhas que não pertencem ao campus', () => {
  const menus = ['cidade', 'programa', 'unidade'].map((campo) => ({
    dataset: { catalogoCampo: campo }, innerHTML: '',
  }));
  const painel = { querySelectorAll: () => menus };
  const b = bloco({
    cidade: 'São José dos Campos',
    unidade: 'Escola Paulista de Medicina',
    programa: 'Programa de Pós-Graduação em Cardiologia',
  });
  assert.deepEqual(limparCatalogosIncompativeis('tese-unifesp', b, 'cidade'), ['unidade', 'programa']);
  b.dados.unidade = '';
  b.dados.programa = '';
  assert.equal(b.dados.unidade, '');
  assert.equal(b.dados.programa, '');
  sincronizarCatalogos(painel, 'tese-unifesp', b, 'cidade');
  assert.match(menus[0].innerHTML, /value="São José dos Campos" selected/u);
  assert.match(menus[1].innerHTML, /Ciência da Computação/u);
  assert.doesNotMatch(menus[1].innerHTML, /Cardiologia/u);

  b.dados.cidade = 'Santos';
  sincronizarCatalogos(painel, 'tese-unifesp', b, 'cidade');
  assert.match(menus[0].innerHTML, /value="Santos" selected/u);
  assert.match(menus[1].innerHTML, /Serviço Social/u);
  assert.doesNotMatch(menus[1].innerHTML, /Ciência da Computação/u);
  assert.match(menus[2].innerHTML, /Instituto de Saúde e Sociedade/u);

  const cidade = menus[0].innerHTML;
  b.dados.programa = 'Programa de Pós-Graduação em Serviço Social e Políticas Sociais';
  sincronizarCatalogos(painel, 'tese-unifesp', b, 'programa');
  assert.match(menus[1].innerHTML, /Políticas Sociais" selected/u);
  assert.equal(menus[0].innerHTML, cidade);
});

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
  assert.equal(valorDoFiltro(catalogoDeCurso('tcc-unip', 'curso'), { cidade: 'Santos' }), 'Santos');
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
