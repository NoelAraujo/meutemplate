// filepath: web/src/projeto.test.mjs
// Testes do formato do projeto (PERSISTENCIA-CHECKLIST.md, seções 1 e 5):
// serialização, validação, migração e reabertura para todos os tipos de
// bloco — inclusive prancha e tabela.
//
// O registry aqui é um ESPELHO dos `defaults` de blocks/registry.js. Se um
// tipo ganhar campo novo lá, o espelho precisa acompanhar — é o preço de o
// registry real não importar no Node (MathLive exige HTMLElement).

import test from 'node:test';
import assert from 'node:assert/strict';
import { serializar, paraNDJSON, parsear, validar, migrar, abrir, VERSAO_ATUAL } from './projeto.mts';

const registry = {
  capitulo: { defaults: { numero: '', prefixo: '', titulo: 'Novo capítulo' } },
  secao: { defaults: { titulo: 'Nova seção' } },
  paragrafo: { defaults: { texto: 'Escreva aqui.' } },
  lista: { defaults: { itens: 'Primeiro item\nSegundo item', marcada: 'sim' } },
  'nota-lateral': { defaults: { titulo: 'Observação', corpo: 'Conteúdo da nota lateral.' } },
  citacao: { defaults: { texto: 'A frase que merece destaque.', autor: 'Autoria Própria' } },
  codigo: { defaults: { linguagem: 'Julia', titulo: '', credito: 'Autoria Própria',
    quebra: 'sim', codigo: 'function soma(a, b)\n    return a + b\nend' } },
  equacao: { defaults: { latex: 'x = 3', numerada: 'nao', etiqueta: '' } },
  prancha: { defaults: { tema: 'escuro', mostrarTitulo: false, numero: '', titulo: '', linhas: [] } },
  tabela: { defaults: { legenda: 'O que a tabela mostra.', credito: 'Autoria Própria',
    etiqueta: '', listrada: false, tabela: { linhas: [['Coluna A', 'Coluna B'], ['valor 1', 'valor 2']] } } },
  referencia: { defaults: { bibtex: '@misc{chave2026,\n  author = {SOBRENOME, Nome}\n}',
    chave: 'chave2026', autor: 'SOBRENOME, Nome',
    titulo: 'Título da obra', ano: '2026', detalhes: 'Local: Editora.' } },
  figura: { defaults: { imagem: '', legenda: 'O que o desenho mostra.',
    credito: 'Autoria Própria', etiqueta: '' } },
  'pretextuais-ita': { defaults: { autor: '', autor2: '', titulo: '', curso: '', ano: '', orientador: '', coorientador: '',
    dedicatoria: '', agradecimentos: '', epigrafe: '', autorEpigrafe: '', resumo: '', palavrasChave: '',
    abstract: '', keywords: '', siglas: '', simbolos: '' } },
};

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
      { id: 'b8', tipo: 'equacao', dados: { latex: 'x = 3', numerada: 'sim', etiqueta: 'eq:x' } },
      { id: 'b9', tipo: 'prancha', dados: { tema: 'escuro', mostrarTitulo: true,
        numero: 'Prancha 1', titulo: 'Estudo', linhas: [linhaPrancha] } },
      { id: 'b10', tipo: 'tabela', dados: { legenda: 'Dados.', credito: '', etiqueta: 'tab:d',
        listrada: true, tabela: { linhas: [['A'], ['1']] } } },
      { id: 'b11', tipo: 'referencia', dados: { bibtex: '@misc{silva2020,\n  author = {SILVA, João}\n}',
        chave: 'silva2020', autor: 'SILVA, João',
        titulo: 'Obra', ano: '2020', detalhes: 'São Paulo: Ed.' } },
      { id: 'b12', tipo: 'figura', dados: { imagem: 'figs/mapa.png', legenda: 'Mapa.',
        credito: '', etiqueta: 'fig:mapa' }, coluna: 'nota' },
      { id: 'b13', tipo: 'pretextuais-ita', dados: { ...registry['pretextuais-ita'].defaults } },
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
    [null, null, null, null, 'nota', null, null, null, null, null, null, 'nota', null]);
  // Nada de numeração congelada: número de figura/página é derivado na
  // renderização, nunca gravado.
  for (const b of p.blocks) assert.equal(Object.hasOwn(b, 'numero'), false);
  // Não muta o documento.
  assert.equal(doc.blocks.length, 13);
});

test('serializar cobre todos os tipos do registry (nenhum tipo ficou de fora)', () => {
  const doc = docCompleto();
  const serializados = new Set(serializar(doc).blocks.map((b) => b.tipo));
  for (const tipo of Object.keys(registry)) {
    assert.ok(serializados.has(tipo), `tipo ${tipo} ausente no documento de teste`);
  }
});

// ---------------------------------------------------------------------------
// Validação
// ---------------------------------------------------------------------------

test('validar aceita um projeto serializado de todos os tipos', () => {
  const r = validar(serializar(docCompleto()), registry);
  assert.deepEqual(r, { ok: true, erros: [] });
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
    blocks: base.blocks.map((b: { id?: string; }) => (b.id === 'b3'
      ? { id: 'b3', tipo: 'paragrafo', dados: {} } : b)),
  }, registry);
  assert.equal(semCampo.ok, false);
  assert.match(semCampo.erros.join('\n'), /b3 \(paragrafo\): campos obrigatórios ausentes: texto/);

  const colunaRuim = validar({
    ...base,
    blocks: base.blocks.map((b: { id?: string; }) => (b.id === 'b3' ? { ...b, coluna: 'rodape' } : b)),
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
  const comFigura = (imagem: string) => ({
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
  assert.equal(projeto.blocks?.[0]?.dados?.credito, 'Autoria Própria');
  assert.ok(alteracoes.some((a) => a.includes('versao 1 -> 2')));
  // O original não muda: migração trabalha em cópia.
assert.equal((legado as Record<string, unknown>).versao, undefined);
  assert.equal((legado.blocks[0].dados as Record<string, unknown>).credito, undefined);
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
  const linhas = projeto.blocks![0].dados!.linhas;
  assert.equal(Array.isArray(linhas), true);
  assert.equal(linhas.length, 1);
  assert.equal(linhas[0].figura.imagem, 'figs/antiga.png');
  assert.equal(linhas[0].figura.credito, 'Fonte X');
  assert.equal(linhas[0].codigo.codigo, 'x = 1');
  assert.equal(linhas[0].codigo.linguagem, 'Python');
  assert.equal(projeto.blocks![0].dados!.mostrarTitulo, true);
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
  const entrada = (r.doc!.blocks[0].dados as Record<string, any>).bibtex;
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
  assert.match(projeto.blocks![0].dados!.bibtex, /@misc\{souza2019,/);
  assert.ok(!projeto.blocks![0].dados!.bibtex.includes('chave2026'));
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
  assert.equal(Array.isArray((r.doc!.blocks[0].dados as Record<string, any>).linhas), true);
  assert.equal((r.doc!.blocks[0].dados as Record<string, any>).linhas[0].figura.imagem, 'figs/a.png');
  assert.equal((r.doc!.blocks[1].dados as Record<string, any>).tabela.linhas[1][0], '1');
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
  delete (legado as Partial<typeof legado>).estilo;
  delete (legado as Partial<typeof legado>).metadadosAcademicos;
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
