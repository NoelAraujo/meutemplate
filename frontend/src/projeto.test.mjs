// filepath: web/src/projeto.test.mjs
// Testes do formato do projeto (PERSISTENCIA-CHECKLIST.md, seções 1 e 5):
// serialização, validação, migração e reabertura para todos os tipos de
// bloco — inclusive prancha e tabela.
//
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CATALOGO } from './blocks/catalogo.mts';
import { serializar, paraNDJSON, parsear, validar, migrar, abrir, VERSAO_ATUAL,
  FORMATO_NDJSON, FORMATOS_NDJSON_ACEITOS } from './projeto.mts';
import * as st from './state.ts';

// O registry real importa módulos de desenho que precisam de DOM. No Node,
// a validação usa os mesmos defaults puros que alimentam esses módulos.
const registry = Object.fromEntries(CATALOGO.map(({ tipo, defaults }) => [tipo, { defaults }]));

/** Documento com um bloco de cada tipo (exceto os dois de abertura,
 *  cobertos à parte), como o editor o teria em memória. */
function docCompleto() {
  const linhaPrancha = {
    id: 'l1',
    figura: { imagem: 'figs/curva.png', figuraLargura: '0.8',
      legendaFigura: 'A curva.', credito: 'Autoria Própria' },
    codigo: { linguagem: 'Julia', codigo: 'x = 1', creditoPrograma: 'Autoria Própria' },
  };
  return {
    literal: true,
    nocite: true,
    blocks: [
      { id: 'b1', tipo: 'capitulo', dados: { numero: '', prefixo: '', titulo: 'Introdução' } },
      { id: 'b2', tipo: 'secao', dados: { titulo: 'Fundamentos' } },
      { id: 'b3', tipo: 'paragrafo', dados: { texto: 'Texto do parágrafo.' } },
      { id: 'b4', tipo: 'lista', dados: { itens: 'um\ndois', marcada: 'nao' } },
      { id: 'b5', tipo: 'nota-lateral', dados: { titulo: 'Nota', corpo: 'Corpo.' }, coluna: 'nota' },
      { id: 'b6', tipo: 'citacao', dados: { texto: 'Citação.', autor: 'Autor' } },
      { id: 'b7', tipo: 'codigo', dados: { linguagem: 'Python', titulo: '', credito: '',
        quebra: 'sim', codigo: 'print(1)' } },
      { id: 'b8', tipo: 'equacao', dados: { ...registry.equacao.defaults,
        latex: 'x = 3', numerada: 'sim', etiqueta: 'eq:x' } },
      { id: 'b9', tipo: 'prancha', dados: { ...registry.prancha.defaults, tema: 'escuro', mostrarTitulo: true,
        numero: 'Prancha 1', titulo: 'Estudo', linhas: [linhaPrancha] } },
      { id: 'b10', tipo: 'tabela', dados: { legenda: 'Dados.', credito: '', nota: '', etiqueta: 'tab:d',
        listrada: true, tabela: { linhas: [['A'], ['1']] } } },
      { id: 'b11', tipo: 'referencia', dados: { bibtex: '@misc{silva2020,\n  author = {SILVA, João}\n}',
        chave: 'silva2020', autor: 'SILVA, João',
        titulo: 'Obra', ano: '2020', detalhes: 'São Paulo: Ed.' } },
      { id: 'b12', tipo: 'figura', dados: { ...registry.figura.defaults, imagem: 'figs/mapa.png', legenda: 'Mapa.',
        credito: '', etiqueta: 'fig:mapa' }, coluna: 'nota' },
      { id: 'b13', tipo: 'pretextuais-ita', dados: { ...registry['pretextuais-ita'].defaults } },
      { id: 'b14', tipo: 'subsecao', dados: { titulo: 'Subseção' } },
      { id: 'b15', tipo: 'subsubsecao', dados: { titulo: 'Subsubseção' } },
      { id: 'b16', tipo: 'pretextuais-unip', dados: { ...registry['pretextuais-unip'].defaults } },
      { id: 'b17', tipo: 'pretextuais-unifesp', dados: { ...registry['pretextuais-unifesp'].defaults } },
      { id: 'b18', tipo: 'subsubsubsecao', dados: { titulo: 'Subsubsubseção' } },
      { id: 'b19', tipo: 'indice', dados: { ...registry.indice.defaults } },
      { id: 'b20', tipo: 'pretextuais-usp-ifsc', dados: { ...registry['pretextuais-usp-ifsc'].defaults } },
      { id: 'b22', tipo: 'cronograma', dados: { ...registry.cronograma.defaults } },
      { id: 'b23', tipo: 'pretextuais-fapesp', dados: { ...registry['pretextuais-fapesp'].defaults } },
      { id: 'b21', tipo: 'objeto-3d', dados: { ...registry['objeto-3d'].defaults,
        cena: { pontos: [[0, 0, 0]], esferas: [{ c: 0, r: 10 }], arestas: [] },
        nuvem: { capacidade: '3d.solido', entradas: {} } } },
      { id: 'b24', tipo: 'espaco-resposta', dados: { ...registry['espaco-resposta'].defaults } },
      { id: 'b24q', tipo: 'questao', dados: { ...registry.questao.defaults } },
      { id: 'b25', tipo: 'diagrama-cuda', dados: { ...registry['diagrama-cuda'].defaults } },
      { id: 'b26', tipo: 'linha-do-tempo', dados: { ...registry['linha-do-tempo'].defaults } },
      { id: 'b27', tipo: 'exercicio-titulo', dados: { ...registry['exercicio-titulo'].defaults } },
      { id: 'b28', tipo: 'folha', dados: { ...registry.folha.defaults } },
      { id: 'b29', tipo: 'capa', dados: { ...registry.capa.defaults } },
      { id: 'b30', tipo: 'arquivo', dados: { caminho: 'cap/um.tex', texto: '\\chapter{Um}' } },
      { id: 'b31', tipo: 'pasta', dados: { caminho: 'vazia' } },
    ],
  };
}

// ---------------------------------------------------------------------------
// Serialização
// ---------------------------------------------------------------------------

test('serializar gera projeto com versão, opções e um bloco por entrada, sem coluna default', () => {
  const doc = docCompleto();
  const p = serializar(doc);
  assert.equal(p.versao, VERSAO_ATUAL);
  assert.equal(p.literal, true);
  assert.equal(p.nocite, true);
  assert.equal(p.blocks.length, doc.blocks.length);
  // `coluna` só aparece quando difere do padrão do tipo.
  assert.deepEqual(p.blocks.map((b) => b.coluna ?? null),
    [null, null, null, null, 'nota', null, null, null, null, null, null, 'nota', null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null]);
  // Nada de numeração congelada: número de figura/página é derivado na
  // renderização, nunca gravado.
  for (const b of p.blocks) assert.equal(Object.hasOwn(b, 'numero'), false);
  // Não muta o documento.
  assert.equal(doc.blocks.length, 32);
});

test('serializar cobre todos os tipos do registry (nenhum tipo ficou de fora)', () => {
  const doc = docCompleto();
  const serializados = new Set(serializar(doc).blocks.map((b) => b.tipo));
  for (const tipo of Object.keys(registry)) {
    assert.ok(serializados.has(tipo), `tipo ${tipo} ausente no documento de teste`);
  }
});

test('as chaves curtas do frontend coincidem com as do codec Python', () => {
  const fonteBackend = readFileSync(new URL('../../backend/projeto_ndjson.py', import.meta.url), 'utf8');
  const corpoMapa = fonteBackend.match(/TIPO_PARA_CHAVE\s*=\s*\{([\s\S]*?)\n\}/)?.[1];
  assert.ok(corpoMapa, 'TIPO_PARA_CHAVE não encontrado em backend/projeto_ndjson.py');
  const mapaBackend = Object.fromEntries(
    [...corpoMapa.matchAll(/'([^']+)'\s*:\s*'([^']+)'/g)].map(([, tipo, chave]) => [tipo, chave]),
  );
  assert.ok(Object.keys(mapaBackend).length > 0, 'o mapa de tipos do backend está vazio');

  const linhas = paraNDJSON({ versao: VERSAO_ATUAL, blocks: Object.keys(mapaBackend).map((tipo, i) => ({
    id: `chave-${i}`, tipo, dados: {},
  })) }).trim().split('\n').slice(1).map((linha) => JSON.parse(linha));
  const mapaFrontend = Object.fromEntries(Object.keys(mapaBackend).map((tipo, i) => [tipo, linhas[i].T]));
  assert.deepEqual(mapaFrontend, mapaBackend);
});

// ---------------------------------------------------------------------------
// Validação
// ---------------------------------------------------------------------------

test('validar aceita um projeto serializado de todos os tipos', () => {
  const r = validar(serializar(docCompleto()), registry);
  assert.equal(r.ok, true);
  assert.deepEqual(r.erros, []);
  assert.ok(r.avisos.some((a) => a.codigo === 'tipo_fora_do_perfil'));
});

test('validar rejeita estrutura quebrada (objeto, blocks, id, tipo, dados)', () => {
  assert.equal(validar(null, registry).ok, false);
  assert.equal(validar([1, 2], registry).ok, false);
  const base = serializar(docCompleto());

  const semBlocks = validar({ ...base, blocks: 'não-lista' }, registry);
  assert.equal(semBlocks.ok, false);
  assert.match(semBlocks.erros.join('\n'), /blocks não é uma lista/);

  const duplicado = validar({
    ...base,
    blocks: [...base.blocks, { ...base.blocks[2] }],
  }, registry);
  assert.equal(duplicado.ok, false);
  assert.match(duplicado.erros.join('\n'), /b3: id duplicado/);

  const semId = validar({ ...base, blocks: [{ tipo: 'paragrafo', dados: { texto: 'x' } }] }, registry);
  assert.equal(semId.ok, false);
  assert.match(semId.erros.join('\n'), /id ausente/);

  const tipoDesconhecido = validar({
    ...base,
    blocks: [...base.blocks, { id: 'b99', tipo: 'videos', dados: { url: '' } }],
  }, registry);
  assert.equal(tipoDesconhecido.ok, false);
  assert.match(tipoDesconhecido.erros.join('\n'), /b99: tipo desconhecido \("videos"\)/);

  const dadosInvalidos = validar({
    ...base,
    blocks: [...base.blocks, { id: 'b98', tipo: 'paragrafo', dados: null }],
  }, registry);
  assert.equal(dadosInvalidos.ok, false);
  assert.match(dadosInvalidos.erros.join('\n'), /b98: dados ausente ou inválido/);
});

test('validar rejeita campo obrigatório ausente, coluna inválida e versão futura', () => {
  const base = serializar(docCompleto());

  const semCampo = validar({
    ...base,
    blocks: base.blocks.map((b) => (b.id === 'b3'
      ? { id: 'b3', tipo: 'paragrafo', dados: {} } : b)),
  }, registry);
  assert.equal(semCampo.ok, false);
  assert.match(semCampo.erros.join('\n'), /b3 \(paragrafo\): campos obrigatórios ausentes: texto/);

  const colunaRuim = validar({
    ...base,
    blocks: base.blocks.map((b) => (b.id === 'b3' ? { ...b, coluna: 'rodape' } : b)),
  }, registry);
  assert.equal(colunaRuim.ok, false);
  assert.match(colunaRuim.erros.join('\n'), /b3: coluna inválida \("rodape"\)/);

  const futuro = validar({ ...base, versao: VERSAO_ATUAL + 1 }, registry);
  assert.equal(futuro.ok, false);
  assert.match(futuro.erros.join('\n'), /mais nova que a suportada/);

  const versaoQuebrada = validar({ ...base, versao: 'dois' }, registry);
  assert.equal(versaoQuebrada.ok, false);
  assert.match(versaoQuebrada.erros.join('\n'), /versao inválida/);
});

test('validar rejeita caminho de imagem absoluto ou fora da pasta (figura e prancha)', () => {
  const base = serializar(docCompleto());
  const comFigura = (imagem) => ({
    ...base,
    blocks: base.blocks.map((b) => (b.id === 'b12' ? { ...b, dados: { ...b.dados, imagem } } : b)),
  });

  for (const ruim of ['/etc/passwd', 'C:\\figs\\x.png', '\\\\servidor\\x.png', '../sai.png', 'figs/../../sai.png']) {
    const r = validar(comFigura(ruim), registry);
    assert.equal(r.ok, false, `caminho deveria ser rejeitado: ${ruim}`);
    assert.match(r.erros.join('\n'), /caminho (absoluto|sai da pasta)/);
  }
  assert.equal(validar(comFigura('figs/sub/pag 1.png'), registry).ok, true);
  assert.equal(validar(comFigura(''), registry).ok, true); // sem imagem é válido

  const pranchaRuim = {
    ...base,
    blocks: base.blocks.map((b) => (b.id === 'b9' ? {
      ...b,
      dados: {
        ...b.dados,
        linhas: [{ id: 'l1', figura: { imagem: '/tmp/x.png', figuraLargura: '1',
          legendaFigura: '', credito: '' }, codigo: null }],
      },
    } : b)),
  };
  const r = validar(pranchaRuim, registry);
  assert.equal(r.ok, false);
  assert.match(r.erros.join('\n'), /prancha, linha l1.*caminho absoluto/);
});

// ---------------------------------------------------------------------------
// Migração
// ---------------------------------------------------------------------------

test('migrar sobe o formato legado (sem versao) para a atual, sem mutar o original', () => {
  const legado = {
    literal: false,
    nocite: true,
    blocks: [{ id: 'b1', tipo: 'figura', dados: { imagem: 'figs/a.png', legenda: 'L.', etiqueta: '' } }],
  };
  const { projeto, de, para, alteracoes } = migrar(legado, registry);
  assert.equal(de, 1);
  assert.equal(para, VERSAO_ATUAL);
  assert.equal(projeto.versao, VERSAO_ATUAL);
  // Campo que o tipo ganhou depois do salvamento é preenchido com o padrão.
  assert.equal(projeto.blocks[0].dados.credito, 'Autoria Própria');
  assert.ok(alteracoes.some((a) => a.includes('versao 1 -> 2')));
  // O original não muda: migração trabalha em cópia.
  assert.equal(legado.versao, undefined);
  assert.equal(legado.blocks[0].dados.credito, undefined);
});

test('migrar normaliza prancha da era pré-linhas e preserva conteúdo legado', () => {
  const legado = {
    versao: 1,
    blocks: [{
      id: 'bp', tipo: 'prancha',
      dados: { tema: 'claro', imagem: 'figs/antiga.png', figuraLargura: '0.7',
        legendaFigura: 'Legado.', credito: 'Fonte X', codigo: 'x = 1',
        linguagem: 'Python', creditoPrograma: 'Fonte Y', numero: 'Prancha A',
        titulo: 'Antiga' },
    }],
  };
  const { projeto, alteracoes } = migrar(legado, registry);
  const linhas = projeto.blocks[0].dados.linhas;
  assert.equal(Array.isArray(linhas), true);
  assert.equal(linhas.length, 1);
  assert.equal(linhas[0].figura.imagem, 'figs/antiga.png');
  assert.equal(linhas[0].figura.credito, 'Fonte X');
  assert.equal(linhas[0].codigo.codigo, 'x = 1');
  assert.equal(linhas[0].codigo.linguagem, 'Python');
  assert.equal(projeto.blocks[0].dados.mostrarTitulo, true);
  assert.ok(alteracoes.some((a) => a.includes('prancha normalizada')));
});

test('migrar de um projeto já na versão atual é um no-op de conteúdo', () => {
  const atual = serializar(docCompleto());
  const { projeto, de, para, alteracoes } = migrar(atual, registry);
  assert.equal(de, VERSAO_ATUAL);
  assert.equal(para, VERSAO_ATUAL);
  assert.deepEqual(projeto.blocks, atual.blocks);
  assert.equal(alteracoes.filter((a) => !a.includes('prancha normalizada')).length, 0);
});

test('projeto na versão 2 com Referência antiga abre e ganha a entrada sintetizada', () => {
  // O campo `bibtex` entrou na versão 3. Sem a migração, o `validar` reprovaria
  // com "campos obrigatórios ausentes: bibtex" e o projeto NÃO abriria.
  const antigo = {
    versao: 2,
    blocks: [{ id: 'r1', tipo: 'referencia',
      dados: { chave: 'silva2020', autor: 'SILVA, João', titulo: 'Obra', ano: '2020',
        detalhes: 'São Paulo: Ed.' } }],
  };
  const r = abrir(antigo, registry);
  assert.equal(r.ok, true, r.erros.join('\n'));
  const entrada = r.doc.blocks[0].dados.bibtex;
  assert.match(entrada, /@misc\{silva2020,/);
  // A entrada vem dos campos salvos, NÃO do modelo do registry: com o modelo, a
  // chave citada no texto (`silva2020`) sumiria do `.bib`.
  assert.ok(!entrada.includes('chave2026'));
});

test('migrar v1 sintetiza a entrada em vez de injetar o modelo do registry', () => {
  const legado = {
    versao: 1,
    blocks: [{ id: 'r1', tipo: 'referencia',
      dados: { chave: 'souza2019', autor: 'SOUZA, Ana', titulo: 'Outra obra', ano: '2019',
        detalhes: 'Rio de Janeiro: Ed.' } }],
  };
  const { projeto, alteracoes } = migrar(legado, registry);
  assert.match(projeto.blocks[0].dados.bibtex, /@misc\{souza2019,/);
  assert.ok(!projeto.blocks[0].dados.bibtex.includes('chave2026'));
  assert.ok(alteracoes.some((a) => a.includes('entrada BibTeX sintetizada')));
});

// ---------------------------------------------------------------------------
// Reabertura (o ciclo que o checklist manda testar: salvar -> abrir)
// ---------------------------------------------------------------------------

test('ciclo serializar -> NDJSON -> abrir preserva ids, ordem, dados e opções (todos os tipos)', () => {
  const doc = docCompleto();
  const r = abrir(paraNDJSON(serializar(doc)), registry);
  assert.equal(r.ok, true, r.erros.join('\n'));
  assert.deepEqual(r.doc, {
    blocks: doc.blocks, literal: true, nocite: true,
    estilo: { id: 'artbook', versao: 1 }, metadadosAcademicos: {},
  });
  // IDs preservados, na ordem.
  assert.deepEqual(r.doc.blocks.map((b) => b.id), doc.blocks.map((b) => b.id));
});

test('abrir migra versão antiga do modelo quando armazenada em NDJSON', () => {
  const legado = {
    literal: true,
    nocite: false,
    blocks: [
      { id: 'b1', tipo: 'prancha', dados: { tema: 'escuro', imagem: 'figs/a.png' } },
      { id: 'b2', tipo: 'tabela', dados: { legenda: 'L.', tabela: { linhas: [['A'], ['1']] } } },
    ],
  };
  const r = abrir(paraNDJSON(legado), registry);
  assert.equal(r.ok, true, r.erros.join('\n'));
  assert.equal(r.doc.literal, true);
  assert.deepEqual(r.doc.estilo, { id: 'artbook', versao: 1 });
  assert.deepEqual(r.doc.metadadosAcademicos, {});
  assert.equal(Array.isArray(r.doc.blocks[0].dados.linhas), true);
  assert.equal(r.doc.blocks[0].dados.linhas[0].figura.imagem, 'figs/a.png');
  assert.equal(r.doc.blocks[1].dados.tabela.linhas[1][0], '1');
  assert.ok(r.migracoes.length > 0);
});

test('salvar e reabrir conserva perfil e metadados acadêmicos', () => {
  const original = {
    blocks: [{ id: 'p1', tipo: 'paragrafo', dados: { texto: 'Conteúdo intacto.' }, coluna: 'nota' }],
    literal: true, nocite: false,
    estilo: { id: 'tg-ita', versao: 1 },
    metadadosAcademicos: { titulo: 'Trabalho exemplo', instituicao: 'ITA', campoFuturo: 'preservado' },
  };
  const salvo = serializar(original);
  const aberto = abrir(paraNDJSON(salvo), registry);
  assert.equal(aberto.ok, true, aberto.erros.join('\n'));
  assert.deepEqual(aberto.doc.estilo, original.estilo);
  assert.deepEqual(aberto.doc.metadadosAcademicos, original.metadadosAcademicos);
  assert.deepEqual(aberto.doc.blocks, original.blocks);
});

test('perfil ausente migra para Artbook e perfil indisponível não abre nem descarta o projeto', () => {
  const legado = serializar(docCompleto());
  delete legado.estilo;
  delete legado.metadadosAcademicos;
  legado.versao = 3;
  const migrado = abrir(legado, registry);
  assert.equal(migrado.ok, true, migrado.erros.join('\n'));
  assert.deepEqual(migrado.doc.estilo, { id: 'artbook', versao: 1 });
  const futuro = abrir({ ...serializar(docCompleto()), estilo: { id: 'tg-inexistente', versao: 1 } }, registry);
  assert.equal(futuro.ok, false);
  assert.equal(futuro.doc, null);
  assert.match(futuro.erros.join('\n'), /indisponível/);
});

test('abrir com arquivo corrompido, versão futura ou validação reprovada devolve doc null', () => {
  // O `doc: null` é o que permite ao app MANTER o documento já aberto em tela.
  const corrompido = abrir('{"blocks": [quebrado', registry);
  assert.equal(corrompido.ok, false);
  assert.equal(corrompido.doc, null);
  assert.match(corrompido.erros.join('\n'), /JSON inválido/);

  const futuro = abrir(paraNDJSON({ ...serializar(docCompleto()), versao: 99 }), registry);
  assert.equal(futuro.ok, false);
  assert.equal(futuro.doc, null);
  assert.match(futuro.erros.join('\n'), /mais nova que a suportada/);

  const invalido = abrir(paraNDJSON({
    blocks: [{ id: 'b1', tipo: 'paragrafo', dados: { texto: 'ok' } },
      { id: 'b1', tipo: 'paragrafo', dados: { texto: 'duplicado' } }],
  }), registry);
  assert.equal(invalido.ok, false);
  assert.equal(invalido.doc, null);
  assert.match(invalido.erros.join('\n'), /id duplicado/);
});

test('parsear aceita NDJSON do projeto e rejeita JSON legado', () => {
  assert.equal(parsear('não-json').ok, false);
  assert.equal(parsear('"só uma string"').ok, false);
  assert.equal(parsear('[1,2]').ok, false);
  assert.equal(parsear('{"blocks": []}').ok, false);
  assert.equal(parsear(paraNDJSON(serializar(docCompleto()))).ok, true);
});

// ---------------------------------------------------------------------------
// Cabeçalho do NDJSON: nome do produto e retrocompatibilidade
// ---------------------------------------------------------------------------

test('o arquivo novo sai com o cabeçalho do produto, não com o nome de um template', () => {
  const primeira = paraNDJSON(serializar(docCompleto())).split('\n')[0];
  assert.equal(JSON.parse(primeira).f, FORMATO_NDJSON);
  assert.equal(FORMATO_NDJSON, 'meutemplate/ndjson/1');
});

test('um projeto salvo antes da renomeação (artbook/ndjson/1) continua abrindo', () => {
  // O .ndjson é o arquivo do usuário. Este é o teste que garante que renomear o
  // produto não transforma projeto salvo em lixo.
  const antigo = paraNDJSON(serializar(docCompleto()))
    .replace('"f":"meutemplate/ndjson/1"', '"f":"artbook/ndjson/1"');
  assert.match(antigo.split('\n')[0], /"f":"artbook\/ndjson\/1"/, 'a fixture precisa trazer o cabeçalho antigo');

  const lido = parsear(antigo);
  assert.equal(lido.ok, true, `esperava abrir o arquivo antigo; erro: ${lido.ok ? '' : lido.erro}`);
  assert.equal(lido.projeto.blocks.length, docCompleto().blocks.length);
});

test('um cabeçalho de outro produto é recusado (não é aviso, é erro)', () => {
  const estranho = paraNDJSON(serializar(docCompleto()))
    .replace('"f":"meutemplate/ndjson/1"', '"f":"outro/ndjson/1"');
  const lido = parsear(estranho);
  assert.equal(lido.ok, false);
  assert.match(lido.erro, /formato inválido/);
});

test('o codec Python (backend) aceita exatamente os cabeçalhos do frontend', () => {
  // Este teste existe porque a divergência aqui é SILENCIOSA: o servidor indexa
  // projetos com backend/projeto_ndjson.py, e se ele deixasse de reconhecer o
  // cabeçalho que o frontend passou a escrever, todo projeto salvo deixaria de
  // ser indexado sem nenhum erro visível na tela. O teste cruza as duas listas.
  const fonte = readFileSync(new URL('../../backend/projeto_ndjson.py', import.meta.url), 'utf8');
  const linhaFormato = fonte.match(/^FORMATO\s*=\s*'([^']+)'/m);
  const linhaFormatos = fonte.match(/^FORMATOS\s*=\s*\(([^)]*)\)/m);
  assert.ok(linhaFormato, 'FORMATO não encontrado em backend/projeto_ndjson.py');
  assert.ok(linhaFormatos, 'FORMATOS não encontrado em backend/projeto_ndjson.py');

  const escritos = [linhaFormato[1]];
  // O Python escreve `FORMATOS = (FORMATO, 'antigo')`: a constante pelo nome e o
  // legado como literal, então a varredura de literais pega só o segundo.
  const aceitos = [...linhaFormatos[1].matchAll(/'([^']+)'/g)].map(([, valor]) => valor);

  assert.equal(escritos[0], FORMATO_NDJSON, 'o Python e o frontend discordam do cabeçalho ESCRITO');
  assert.deepEqual([escritos[0], ...aceitos], [...FORMATOS_NDJSON_ACEITOS],
    'o Python e o frontend discordam dos cabeçalhos ACEITOS');
});

test('Artbook abre, confere e salva parágrafo preservando pré-textual UNIP e demais blocos', () => {
  const original = {
    versao: 4, literal: false, nocite: false,
    estilo: { id: 'artbook', versao: 1 }, metadadosAcademicos: {},
    blocks: [
      { id: 'pre-unip', tipo: 'pretextuais-unip', dados: { ...registry['pretextuais-unip'].defaults, titulo: 'Título original', autor: 'José', resumo: 'Resumo intacto.' } },
      { id: 'cap1', tipo: 'capitulo', dados: { numero: '', prefixo: '', titulo: 'Introdução' } },
      { id: 'p1', tipo: 'paragrafo', dados: { texto: 'Antes.' } },
      { id: 'p2', tipo: 'paragrafo', dados: { texto: 'Outro parágrafo.' }, coluna: 'nota' },
    ],
  };
  const entrada = paraNDJSON(original);
  const conferido = validar(original, registry);
  assert.equal(conferido.ok, true);
  assert.equal(conferido.avisos[0].codigo, 'tipo_fora_do_perfil');
  const aberto = abrir(entrada, registry);
  assert.equal(aberto.ok, true, aberto.erros.join('; '));
  assert.equal(aberto.avisos[0].id, 'pre-unip');
  assert.deepEqual(aberto.doc.blocks, original.blocks);
  aberto.doc.blocks[2].dados.texto = 'Depois.';
  const salvo = paraNDJSON(serializar(aberto.doc));
  assert.equal(JSON.parse(salvo.split('\n')[0]).f, 'meutemplate/ndjson/1');
  const reaberto = abrir(salvo, registry);
  assert.equal(reaberto.ok, true);
  const esperado = structuredClone(original.blocks);
  esperado[2].dados.texto = 'Depois.';
  assert.deepEqual(reaberto.doc.blocks, esperado);
  assert.deepEqual(reaberto.doc.estilo, original.estilo);
  assert.equal(entrada, paraNDJSON(original), 'abrir e conferir não mutam a entrada');
});

test('pré-textual fora do perfil não permite JSON inválido, IDs repetidos, tipos desconhecidos ou dados malformados', () => {
  const original = { versao: 4, estilo: { id: 'artbook', versao: 1 }, metadadosAcademicos: {}, blocks: [
    { id: 'u1', tipo: 'pretextuais-unip', dados: { ...registry['pretextuais-unip'].defaults } },
    { id: 'p1', tipo: 'paragrafo', dados: { texto: 'Texto.' } },
  ] };
  const corrompidos = [
    paraNDJSON(original) + '{quebrado}\n',
    paraNDJSON({ ...original, blocks: [...original.blocks, original.blocks[1]] }),
    paraNDJSON({ ...original, blocks: [...original.blocks, { id: 'x', tipo: 'desconhecido', dados: {} }] }),
    paraNDJSON({ ...original, blocks: [{ ...original.blocks[0], dados: [] }, original.blocks[1]] }),
    paraNDJSON({ ...original, blocks: [{ ...original.blocks[0], dados: { ...original.blocks[0].dados, titulo: 42 } }, original.blocks[1]] }),
  ];
  for (const texto of corrompidos) {
    const r = abrir(texto, registry);
    assert.equal(r.ok, false);
    assert.equal(r.doc, null);
    assert.ok(r.erros.length);
  }
});

test('site abre e salva metadados da CLI, dados futuros e extensões NDJSON sem apagá-los', () => {
  const original = [
    JSON.stringify({
      f: FORMATO_NDJSON, v: 4, l: false, n: false,
      p: { id: 'artbook', versao: 1 },
      m: { material: { layout: 'duas-colunas' }, extensaoDaCli: { versao: 2 } },
      campoCabecalhoFuturo: { autor: 'outro produtor' },
    }),
    JSON.stringify({
      i: 'p1', T: 'p', campoRegistroFuturo: 'preservado',
      d: { texto: 'Antes.', _grupo: 'exercicio-a', _papel: 'enunciado', campoFuturo: { chave: 7 } },
    }),
  ].join('\n') + '\n';
  const aberto = abrir(original, registry);
  assert.equal(aberto.ok, true, aberto.erros.join('\n'));
  st.carregarDocumento(aberto.doc);
  st.checkpoint();
  st.doc.extrasCabecalho = { sobrescritoTemporariamente: true };
  assert.equal(st.undo(), true);
  assert.deepEqual(st.doc.extrasCabecalho, { campoCabecalhoFuturo: { autor: 'outro produtor' } });
  st.doc.blocks[0].dados.texto = 'Editado pelo site.';

  const salvo = paraNDJSON(serializar(st.doc)).trim().split('\n').map((linha) => JSON.parse(linha));
  assert.deepEqual(salvo[0].m, { material: { layout: 'duas-colunas' }, extensaoDaCli: { versao: 2 } });
  assert.deepEqual(salvo[0].campoCabecalhoFuturo, { autor: 'outro produtor' });
  assert.equal(salvo[1].campoRegistroFuturo, 'preservado');
  assert.deepEqual(salvo[1].d, {
    texto: 'Editado pelo site.', _grupo: 'exercicio-a', _papel: 'enunciado', campoFuturo: { chave: 7 },
  });

  const reaberto = abrir(salvo.map((linha) => JSON.stringify(linha)).join('\n'), registry);
  assert.equal(reaberto.ok, true, reaberto.erros.join('\n'));
  assert.deepEqual(reaberto.doc.extrasCabecalho, { campoCabecalhoFuturo: { autor: 'outro produtor' } });
  assert.equal(reaberto.doc.blocks[0].campoRegistroFuturo, 'preservado');
});

test('código e folha compartilham a ordem do histórico e preservam a fonte exata', () => {
  const blocos = texto => [{ id: 'p', tipo: 'paragrafo', dados: { texto } }];
  st.carregarDocumento({ blocks: blocos('A') });
  const antes = { arquivo: 'main.tex', texto: 'A', cursor: 1 };
  const depois = { ...antes, texto: 'B % comentário', cursor: 3 };
  st.checkpoint({ antes, depois });
  st.aplicarBlocos(blocos('B'), { semHistorico: true });
  st.aplicarBlocos(blocos('C'));
  assert.ok(st.undo());
  assert.deepEqual(st.doc.blocks, blocos('B'));
  assert.equal(st.fonteRestaurada, undefined);
  assert.ok(st.undo());
  assert.deepEqual(st.doc.blocks, blocos('A'));
  assert.deepEqual(st.fonteRestaurada, antes);
  assert.equal(st.podeDesfazer(), false);
  assert.ok(st.redo());
  assert.deepEqual(st.fonteRestaurada, depois);
  assert.ok(st.redo());
  assert.deepEqual(st.doc.blocks, blocos('C'));
  assert.equal(st.podeRefazer(), false);
});
