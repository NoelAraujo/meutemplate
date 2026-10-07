// O CATÁLOGO DE CURSOS/PROGRAMAS e a sua PROCEDÊNCIA.
//
// O menu que aparece no campo (na folha e no inspetor) lê deste catálogo. O que
// este arquivo cobra é o que envelhece em silêncio: lista sem fonte, sem data,
// com o campo errado, ou repetida — e o template acadêmico que ficou sem
// catálogo nenhum.
import test from 'node:test';
import assert from 'node:assert/strict';
import { instalarDomFalso } from '../test-dom.mts';

// O gerador do ITA alcança o MathLive na avaliação.
instalarDomFalso({
  '--papel-w': '210mm', '--papel-h': '297mm', '--mancha-w': '160mm', '--mancha-h': '247mm',
  '--col-nota': '0mm', '--col-texto': '160mm', '--entrelinha': '17.9327pt', '--nota-ent': '11.9552pt',
});

const { perfisBase } = await import('./documento.mts');
const { tiposDoPerfil } = await import('../blocks/catalogo.mts');
const { catalogoDeCurso, catalogosDoPerfil, itensVisiveis, todosOsCatalogos } = await import('./cursos.mts');

const PERFIS = new Set(perfisBase.map((p) => p.id));

/**
 * Os campos que NOMEIAM o curso/programa/área e por isso precisam de lista
 * oficial. `cidade`/`local` entram porque o autor também os digita, e a lista de
 * campi de uma instituição é uma lista como as outras.
 */
const CAMPOS_QUE_NOMEIAM = ['curso', 'programa', 'area', 'opcao', 'unidade'];

/** O bloco pré-textual do perfil, ou `null` (o Artbook não tem). */
const blocoPretextual = (perfil) => tiposDoPerfil(perfil).find((t) => t.tipo.startsWith('pretextuais-')) ?? null;

test('todo catálogo tem fonte https, data, unidade e cidade — e o perfil existe', () => {
  const catalogos = todosOsCatalogos();
  assert.ok(catalogos.length > 0, 'nenhum catálogo declarado');
  for (const { perfil, campo, catalogo } of catalogos) {
    assert.ok(PERFIS.has(perfil), `${perfil}: perfil que não existe no catálogo de documentos`);
    assert.ok(catalogo.titulo.trim(), `${perfil}/${campo}: título vazio`);
    assert.ok(catalogo.unidade.trim(), `${perfil}/${campo}: falta a unidade (campus/escola)`);
    assert.ok(catalogo.cidade.trim(), `${perfil}/${campo}: falta a cidade`);
    assert.match(catalogo.fonte.url, /^https:\/\/\S+$/u, `${perfil}/${campo}: a fonte precisa ser uma URL https`);
    assert.match(catalogo.fonte.verificadoEm, /^\d{4}-\d{2}-\d{2}$/u,
      `${perfil}/${campo}: a data da conferência precisa estar em AAAA-MM-DD`);
    assert.ok(Number.isFinite(Date.parse(catalogo.fonte.verificadoEm)),
      `${perfil}/${campo}: ${catalogo.fonte.verificadoEm} não é uma data`);
    assert.ok(catalogo.fonte.verificadoEm <= new Date().toISOString().slice(0, 10),
      `${perfil}/${campo}: a conferência está no futuro`);
    assert.ok(catalogo.fonte.nota === undefined || catalogo.fonte.nota.trim(),
      `${perfil}/${campo}: a nota, quando existe, não pode ser vazia`);
  }
});

test('a lista não tem repetição nem item em branco, e o campo existe no bloco', () => {
  for (const { perfil, campo, catalogo } of todosOsCatalogos()) {
    const bloco = blocoPretextual(perfil);
    assert.ok(bloco, `${perfil}: catálogo declarado para um perfil sem bloco pré-textual`);
    assert.ok(Object.keys(bloco.defaults).includes(campo),
      `${perfil}: o catálogo é do campo "${campo}", que o bloco ${bloco.tipo} não tem`);
    assert.ok(catalogo.itens.length > 0, `${perfil}/${campo}: catálogo vazio (o menu não abriria com nada)`);
    for (const item of catalogo.itens) {
      assert.equal(item, item.trim(), `${perfil}/${campo}: item com espaço sobrando: "${item}"`);
      assert.ok(item.length > 0, `${perfil}/${campo}: item vazio`);
    }
    const unicos = new Set(catalogo.itens);
    assert.equal(unicos.size, catalogo.itens.length,
      `${perfil}/${campo}: há item repetido (${catalogo.itens.length - unicos.size})`);
  }
});

// O gerador de cada bloco pré-textual: é a FOLHA que decide quais campos
// existem de verdade (um default no catálogo pode nunca ser emitido), então a
// cobrança é sobre o HTML gerado, e não sobre a lista de defaults.
const GERADORES = {
  'pretextuais-ita': async (mod) => mod.gerarPaginasPretextuaisIta,
  'pretextuais-unip': async (mod) => mod.gerarPaginasPretextuaisUnip,
  'pretextuais-unifesp': async (mod) => mod.gerarPaginasPretextuaisTeseUnifesp,
  'pretextuais-usp-ifsc': async (mod) => mod.gerarPaginasPretextuaisUspIfsc,
};
const MODULOS = {
  'pretextuais-ita': () => import('./pretextuais-ita.mts'),
  'pretextuais-unip': () => import('./pretextuais-unip.mts'),
  'pretextuais-unifesp': () => import('./pretextuais-tese-unifesp.mts'),
  'pretextuais-usp-ifsc': () => import('./pretextuais-usp-ifsc.mts'),
};

/** Os `data-campo` de todas as folhas que o gerador do perfil emite. */
async function camposEmitidos(perfil, tipoBloco) {
  const mod = await MODULOS[tipoBloco]();
  const gerar = await GERADORES[tipoBloco](mod);
  const paginas = gerar({ id: 'b', dados: structuredClone(blocoPretextual(perfil).defaults) });
  const html = paginas.map((p) => `${p.html ?? ''}${p.paginaEspecial?.html ?? ''}`).join('');
  return new Set([...html.matchAll(/data-campo="([^"]+)"/gu)].map((m) => m[1]));
}

test('todo campo que NOMEIA curso/programa e sai na folha tem catálogo', async () => {
  for (const perfil of perfisBase) {
    const bloco = blocoPretextual(perfil.id);
    if (!bloco || !GERADORES[bloco.tipo]) continue;
    const emitidos = await camposEmitidos(perfil.id, bloco.tipo);
    for (const campo of emitidos) {
      if (!CAMPOS_QUE_NOMEIAM.includes(campo)) continue;
      assert.ok(catalogoDeCurso(perfil.id, campo),
        `${perfil.id}: o campo "${campo}" sai na folha e ficou sem catálogo oficial — `
        + 'acrescente a entrada em perfis/cursos.mts (com unidade, cidade, fonte e data)');
    }
  }
});

test('o seletor do inspetor não inventa catálogo para um perfil sem lista', () => {
  // O defeito que originou a generalização: qualquer `campo === 'curso'` caía no
  // catálogo do ITA, então um projeto de outro perfil oferecia cursos do ITA.
  for (const perfil of ['artbook', 'tese-unifesp', 'usp-ifsc', 'inexistente', undefined]) {
    assert.equal(catalogoDeCurso(perfil, 'curso'), null, `${perfil}: não pode ter catálogo de curso`);
  }
  assert.deepEqual(catalogosDoPerfil('artbook'), []);
  assert.deepEqual(catalogosDoPerfil(undefined), []);
});

test('os dois templates da USP compartilham o catálogo (mesmo bloco, mesmos itens)', () => {
  for (const campo of ['area', 'opcao']) {
    const pt = catalogoDeCurso('usp-ifsc', campo);
    const en = catalogoDeCurso('usp-ifsc-en', campo);
    if (!pt && !en) continue;
    assert.ok(pt && en, `${campo}: os dois templates da USP precisam do catálogo`);
    assert.deepEqual(pt.itens, en.itens, `${campo}: o layout é o mesmo; a lista não pode divergir`);
    assert.equal(pt.fonte.url, en.fonte.url);
  }
});

// --- O documento tem de contar a MESMA história que o código ----------------
//
// A procedência (fonte + data) só serve se estiver onde alguém a lê. O registro
// legível é `docs/arquitetura/CURSOS-E-PROGRAMAS.md`; sem este teste, atualizar
// a lista no código e esquecer o documento passaria batido.
const { readFileSync } = await import('node:fs');
const CAMINHO_DOC = new URL('../../../docs/arquitetura/CURSOS-E-PROGRAMAS.md', import.meta.url);

test('o documento de cursos e programas registra a mesma fonte, data e contagem', () => {
  const doc = readFileSync(CAMINHO_DOC, 'utf8');
  const linhas = doc.split('\n').filter((l) => l.startsWith('| `'));
  assert.ok(linhas.length > 0, 'a tabela do documento sumiu');
  for (const { perfil, campo, catalogo } of todosOsCatalogos()) {
    const linha = linhas.find((l) => l.startsWith(`| \`${perfil}\` | \`${campo}\` |`));
    assert.ok(linha, `o documento não tem a linha de ${perfil}/${campo}`);
    assert.ok(linha.includes(catalogo.fonte.url),
      `${perfil}/${campo}: a URL do catálogo não está no documento`);
    assert.ok(linha.includes(catalogo.fonte.verificadoEm),
      `${perfil}/${campo}: a data da conferência (${catalogo.fonte.verificadoEm}) não está no documento`);
    assert.ok(linha.includes(`| ${catalogo.itens.length} |`),
      `${perfil}/${campo}: a lista tem ${catalogo.itens.length} itens e o documento diz outra coisa`);
  }
});

// --- A procedência é registro, NÃO tela -------------------------------------
//
// Decisão de produto: o autor do trabalho quer escolher o curso, não ler a
// nossa nota de manutenção. `fonte`, `nota`, `unidade` e `cidade` existem para
// quem mantém o produto consultar no código (e no documento), e não podem
// aparecer no menu nem no inspetor. Este teste é a trava dessa decisão: se
// alguém "melhorar" a tela mostrando a procedência, ele falha e explica.
test('a procedência do catálogo não vai para a tela do usuário', () => {
  const arquivos = {
    'menu do campo (ui/comodidades-campos.mts)': new URL('../ui/comodidades-campos.mts', import.meta.url),
    'inspetor (ui/inspetor.ts)': new URL('../ui/inspetor.ts', import.meta.url),
  };
  const proibidos = ['catalogo.fonte', 'catalogo.nota', 'catalogo.unidade', 'catalogo.cidade'];
  for (const [nome, url] of Object.entries(arquivos)) {
    const fonte = readFileSync(url, 'utf8');
    for (const proibido of proibidos) {
      assert.equal(fonte.includes(proibido), false,
        `${nome}: "${proibido}" é registro de manutenção; não pode ser montado na tela`);
    }
  }
});

// --- A cascata: a cidade escolhida estreita a lista -------------------------
//
// Decisão de produto: quem escolhe São José dos Campos não quer a Escola
// Paulista de Medicina no meio da lista. O filtro é o que faz isso — e a regra
// que o mantém seguro é NUNCA esconder uma opção que pode ser válida.
test('a cascata da UNIFESP esconde os programas das outras cidades', () => {
  const catalogo = catalogoDeCurso('tese-unifesp', 'programa');
  assert.ok(catalogo.filtro, 'o catálogo de programas da UNIFESP precisa filtrar pela cidade');
  assert.equal(catalogo.filtro.campo, 'cidade');

  const sjc = itensVisiveis(catalogo, 'São José dos Campos');
  assert.ok(sjc.includes('Programa de Pós-Graduação em Ciência da Computação'));
  assert.ok(sjc.includes('Programa de Pós-Graduação em Pesquisa Operacional (ITA–UNIFESP)'));
  assert.equal(sjc.some((item) => item.includes('Cardiologia')), false,
    'Cardiologia é da Escola Paulista de Medicina, em São Paulo');
  assert.ok(sjc.length < catalogo.itens.length, 'a cascata precisa tirar alguma coisa');

  // Sem cidade escolhida (ou com valor que não conhecemos), sai tudo.
  assert.deepEqual(itensVisiveis(catalogo, ''), catalogo.itens);
  assert.deepEqual(itensVisiveis(catalogo, undefined), catalogo.itens);
  assert.deepEqual(itensVisiveis(catalogo, 'Bauru'), catalogo.itens,
    'cidade que não existe não pode esconder nada');

  // O que não foi mapeado continua visível em qualquer cidade.
  for (const cidade of ['São Paulo', 'Guarulhos', 'Osasco', 'Diadema', 'São José dos Campos', 'Santos', 'Bauru']) {
    assert.ok(itensVisiveis(catalogo, cidade).includes('Programa de Pós-Graduação em Física'),
      `${cidade}: um programa sem cidade mapeada não pode sumir`);
  }
});

test('a cidade da UNIFESP também estreita as unidades', () => {
  const unidades = catalogoDeCurso('tese-unifesp', 'unidade');
  assert.ok(unidades.filtro, 'o catálogo de unidades precisa filtrar pela cidade');
  assert.ok(unidades.filtro.porValor['São José dos Campos'].includes('Instituto de Ciência e Tecnologia'));
  assert.ok(unidades.filtro.porValor.Santos.includes('Instituto do Mar'));
  assert.deepEqual([...itensVisiveis(unidades, 'Guarulhos')], ['Escola de Filosofia, Letras e Ciências Humanas']);
  assert.deepEqual(itensVisiveis(unidades, ''), unidades.itens);
});

test('o mapa de cidades não tem nome errado nem repetição', () => {
  for (const { perfil, campo, catalogo } of todosOsCatalogos()) {
    if (!catalogo.filtro) continue;
    const itens = new Set(catalogo.itens);
    for (const [valor, lista] of Object.entries(catalogo.filtro.porValor)) {
      for (const item of lista) {
        assert.ok(itens.has(item),
          `${perfil}/${campo}: "${item}" está no mapa de "${valor}" e não existe na lista do catálogo`);
      }
      assert.equal(new Set(lista).size, lista.length,
        `${perfil}/${campo}: "${valor}" tem item repetido`);
    }
  }
});

test('a UNIP filtra pelo mapa de ofertas oficial e aceita cidade sem depender de caixa/acentos', () => {
  const cidades = catalogoDeCurso('tcc-unip', 'cidade');
  const catalogo = catalogoDeCurso('tcc-unip', 'curso');
  assert.equal(cidades.itens.length, 330);
  assert.equal(catalogo.filtro.campo, 'cidade');
  assert.ok(itensVisiveis(catalogo, 'Santos').includes('Gestão Portuária'));
  assert.ok(!itensVisiveis(catalogo, 'São Paulo').includes('Gestão Portuária'));
  assert.deepEqual(itensVisiveis(catalogo, 'sAo pAuLo'), itensVisiveis(catalogo, 'São Paulo'));
  // Curso sem cidade comprovada no snapshot não some da lista.
  assert.ok(itensVisiveis(catalogo, 'Santos').includes('Engenharia Aeronáutica'));
  assert.deepEqual(itensVisiveis(catalogo, ''), catalogo.itens);
});
