// filepath: web/src/ui/inspetor-secoes.test.mjs
//
// As seções do formulário extraídas do inspetor também são HTML puro e rodam
// no Node: material, referência e pré-textuais recebem o contexto pronto.
import test from 'node:test';
import assert from 'node:assert/strict';

import { htmlDoMaterial } from './inspetor-material.mts';
import { htmlDaReferencia } from './inspetor-referencia.mts';
import { htmlDosPretextuais } from './inspetor-pretextuais.mts';

const CARTAO = { html: () => '' };

test('htmlDoMaterial: bloco comum nasce fechado, sem grupo e com os controles desativados', () => {
  const bloco = { id: 'b1', tipo: 'paragrafo', dados: {} };
  const html = htmlDoMaterial(bloco, {
    abertos: new Set(),
    blocos: [bloco],
    metadadosAcademicos: {},
  });
  assert.match(html, /<details class="grupo-campos material-secao" data-grupo="material">/);
  assert.match(html, /<span class="insp-resumo">sem marcação<\/span>/);
  assert.match(html, /data-sem-grupo/);
  assert.match(html, /data-material-grupo="tipo" disabled>/);
  assert.match(html, /data-material-acao="grupo-dup"[^>]* disabled>/);
});

test('htmlDoMaterial: grupo abre a seção, mostra a contagem e libera os controles', () => {
  const bloco = { id: 'b1', tipo: 'paragrafo', dados: { _grupo: 'exercicio-x', _papel: 'enunciado' } };
  const outro = { id: 'b2', tipo: 'paragrafo', dados: { _grupo: 'exercicio-x' } };
  const html = htmlDoMaterial(bloco, {
    abertos: new Set(),
    blocos: [bloco, outro],
    metadadosAcademicos: {},
  });
  assert.match(html, /data-grupo="material" open>/);
  assert.match(html, /<span class="insp-resumo">exercicio-x · 2<\/span>/);
  assert.match(html, /2 bloco\(s\) neste exercício/);
  assert.match(html, /<option value="enunciado" selected>Enunciado<\/option>/);
  assert.ok(!html.includes('data-material-grupo="tipo" disabled>'));
  assert.ok(!html.includes('data-material-acao="grupo-dup" title="Duplicar o exercício inteiro, com IDs novos" disabled>'));
});

test('htmlDoMaterial: bloco pré-textual não tem a seção de material', () => {
  const bloco = { id: 'b1', tipo: 'pretextuais-ita', dados: {} };
  assert.equal(htmlDoMaterial(bloco, {
    abertos: new Set(),
    blocos: [bloco],
    metadadosAcademicos: {},
  }), '');
});

test('htmlDaReferencia: mostra a chave reconhecida, os controles e a prévia', () => {
  const bibtex = '@book{livro, author={Autor}, title={Título}, year={2024}}';
  const bloco = {
    id: 'r1', tipo: 'referencia',
    dados: { bibtex, chave: 'livro', modoReferencia: 'bibtex' },
  };
  const def = {
    fields: [
      { key: 'bibtex', label: 'BibTeX', tipo: 'area' },
      { key: 'titulo', label: 'Título', tipo: 'texto' },
    ],
  };
  const html = htmlDaReferencia(bloco, def, { cartaoDeImagem: CARTAO });
  assert.match(html, /<span data-bibtex-resumo><code>\\cite\{livro\}<\/code><\/span>/);
  assert.match(html, /data-referencia-tipo="livro"/);
  assert.match(html, /data-referencia-tipo="bibtex" aria-pressed="true"/);
  assert.match(html, /<label>BibTeX<\/label><textarea data-key="bibtex" rows="4">/);
  assert.match(html, /<div class="referencia-previa"><span class="inspetor-rotulo">Prévia da referência<\/span><p data-referencia-previa><\/p><\/div>/);
});

test('htmlDaReferencia: sem campo bibtex no registry não duplica o campo', () => {
  const bloco = {
    id: 'r1', tipo: 'referencia',
    dados: { bibtex: '@book{livro, title={Título}}', chave: 'livro', modoReferencia: 'bibtex' },
  };
  const html = htmlDaReferencia(bloco, {
    fields: [{ key: 'titulo', label: 'Título', tipo: 'texto' }],
  }, { cartaoDeImagem: CARTAO });
  assert.ok(!html.includes('data-key="bibtex"'));
  assert.match(html, /data-referencia-previa/);
});

test('htmlDosPretextuais: o perfil USP/IFSC ganha os catálogos oficiais', () => {
  const bloco = { id: 'p1', tipo: 'pretextuais-usp-ifsc', dados: {} };
  const html = htmlDosPretextuais(bloco, {
    abertos: new Set(),
    perfilDocumento: 'usp-ifsc',
    destaques: undefined,
    blocos: [],
    numeros: () => new Map(),
  });
  assert.match(html, /data-pretextual-destacar aria-pressed="false">Realçar campos editáveis/);
  assert.match(html, /data-grupo="catalogo-area"/);
  assert.match(html, /data-grupo="catalogo-opcao"/);
  assert.match(html, /data-grupo="catalogo-unidade"/);
  assert.ok(!html.includes('data-grupo="unip-curso"'));
});

test('htmlDosPretextuais: destaques e seções abertas entram pelo contexto', () => {
  const bloco = { id: 'p1', tipo: 'pretextuais-usp-ifsc', dados: {} };
  const html = htmlDosPretextuais(bloco, {
    abertos: new Set(['catalogo-area']),
    perfilDocumento: 'usp-ifsc',
    destaques: 'todos',
    blocos: [],
    numeros: () => new Map(),
  });
  assert.match(html, /aria-pressed="true">Ocultar realce adicional/);
  assert.match(html, /data-grupo="catalogo-area" open>/);
});

test('htmlDosPretextuais: UNIP monta os grupos próprios e abre o primeiro sozinho', () => {
  const bloco = { id: 'p1', tipo: 'pretextuais-unip', dados: {} };
  const html = htmlDosPretextuais(bloco, {
    abertos: new Set(),
    perfilDocumento: 'tcc-unip',
    destaques: undefined,
    blocos: [],
    numeros: () => new Map(),
  });
  assert.match(html, /data-grupo="unip-curso" open>/);
  assert.match(html, /data-grupo="unip-orientacao"/);
  assert.match(html, /data-grupo="unip-ficha"/);
  assert.match(html, /data-grupo="unip-pre-textuais"/);
  assert.match(html, /data-grupo="unip-listas"/);
  assert.match(html, /data-grupo="unip-pos-textuais"/);
  assert.match(html, /data-unip-curso-select/);
});

test('htmlDosPretextuais: UNIFESP e ITA têm blocos próprios', () => {
  const unifesp = htmlDosPretextuais({
    id: 'p1', tipo: 'pretextuais-unifesp', dados: {},
  }, {
    abertos: new Set(),
    perfilDocumento: 'tese-unifesp',
    destaques: undefined,
    blocos: [],
    numeros: () => new Map(),
  });
  assert.match(unifesp, /data-grupo="unifesp-pre-textuais" open>/);
  assert.match(unifesp, /data-grupo="unifesp-listas"/);
  assert.match(unifesp, /data-grupo="unifesp-ia"/);
  assert.match(unifesp, /data-key="temDeclaracaoIA" checked/);

  const ita = htmlDosPretextuais({
    id: 'p1', tipo: 'pretextuais-ita', dados: {},
  }, {
    abertos: new Set(),
    perfilDocumento: 'tg-ita',
    destaques: undefined,
    blocos: [],
    numeros: () => new Map(),
  });
  assert.match(ita, /data-pretextual-curso/);
  assert.match(ita, /data-adicionar-pos-textual="apendice"/);
});

test('htmlDosPretextuais: o ITA monta o mapa das páginas, na ordem real', () => {
  const ita = htmlDosPretextuais({
    id: 'p1', tipo: 'pretextuais-ita', dados: {
      temErrata: true, temFolhaRegistro: true, temListaSiglas: true, temListaSimbolos: true,
    },
  }, {
    abertos: new Set(), perfilDocumento: 'tg-ita', destaques: undefined, blocos: [], numeros: () => new Map(),
  });
  for (const chave of ['curso', 'orientadorTitulacao', 'temCoorientador', 'frenteVerso',
    'temDedicatoria', 'temAgradecimentos', 'temEpigrafe', 'temErrata', 'temListaFiguras', 'temListaTabelas',
    'temListaSiglas', 'temListaSimbolos', 'temApendice', 'temAnexo', 'temGlossario', 'temFolhaRegistro']) {
    assert.match(ita, new RegExp(`data-key="${chave}"`), chave);
  }
  // Titulação e gênero no MESMO menu (padrão do Curso): o gênero vai em data-genero-key.
  assert.match(ita, /data-key="orientadorTitulacao" data-genero-key="orientadorGenero"/);
  assert.match(ita, /<optgroup label="Orientadora">/);
  const ordem = [...ita.matchAll(/data-pagina="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(ordem, ['capa', 'rosto', 'ficha', 'aprovacao', 'dedicatoria', 'agradecimentos', 'epigrafe',
    'resumo', 'abstract', 'lista-figuras', 'lista-tabelas', 'lista-siglas', 'lista-simbolos', 'sumario', 'errata',
    'apendice', 'anexo', 'glossario', 'registro']);
  assert.match(ita, /data-abrir-subtela="siglas"/);
  assert.match(ita, /data-abrir-subtela="simbolos"/);
  assert.match(ita, /data-gerar-abstract/);
  assert.match(ita, /data-traducao-status/);
  assert.match(ita, /data-adicionar-pos-textual="anexo"/);
  assert.match(ita, /data-pretextual-destacar/);
  assert.match(ita, /data-pretextual-remover/);
  assert.doesNotMatch(ita, /larguraColunaSimbolosMm|tamanhoFonteSiglasPt|Largura da coluna|Tamanho do texto/);
  assert.doesNotMatch(ita, /text-transform|data-grupo="pretextual-/);
  // O rodapé vem depois das páginas, não no topo.
  assert.ok(ita.indexOf('data-pretextual-remover') > ita.indexOf('data-pagina="registro"'));
});

test('htmlDosPretextuais: coorientador só mostra os controles quando ligado', () => {
  const montar = (dados) => htmlDosPretextuais({ id: 'p1', tipo: 'pretextuais-ita', dados }, {
    abertos: new Set(), perfilDocumento: 'tg-ita', destaques: undefined, blocos: [], numeros: () => new Map(),
  });
  assert.doesNotMatch(montar({ temCoorientador: false }), /coorientadorGenero/);
  assert.match(montar({ temCoorientador: true }), /coorientadorGenero/);
});

test('htmlDosPretextuais: numeros só é chamado quando o bloco é o ITA', () => {
  let chamadas = 0;
  const numeros = () => { chamadas += 1; return new Map(); };
  const base = {
    abertos: new Set(), destaques: undefined, blocos: [], numeros,
  };
  htmlDosPretextuais({ id: 'p1', tipo: 'pretextuais-usp-ifsc', dados: {} }, {
    ...base, perfilDocumento: 'usp-ifsc',
  });
  assert.equal(chamadas, 0);
  htmlDosPretextuais({ id: 'p1', tipo: 'pretextuais-ita', dados: {} }, {
    ...base, perfilDocumento: 'tg-ita',
  });
  assert.equal(chamadas, 1);
});
