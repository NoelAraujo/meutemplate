// Páginas pré-textuais da TESE do ITA (pós-graduação) — `ita.cls`.
//
// Ordem conferida contra `testes/mockup-tcc/Tese_ITA_Pos/tese.pdf`; a medida de
// tinta de cada folha é do `conferir-pretextuais-gerados.py`, que roda ESTE
// gerador e compara com o PDF do modelo.
import test from 'node:test';
import assert from 'node:assert/strict';
import { instalarDomFalso } from '../test-dom.mts';
instalarDomFalso();
const { gerarPaginasPretextuaisTeseIta } = await import('./pretextuais-tese-ita.mts');

const gerar = (dados = {}, extras = {}) => gerarPaginasPretextuaisTeseIta({
  id: 'b1',
  blocks: [
    { tipo: 'capitulo', id: 'c1', dados: { titulo: 'Introdução' } },
    { tipo: 'secao', id: 's1', dados: { titulo: 'Objetivo' } },
  ],
  numeros: new Map([['c1', '1'], ['s1', '1.1']]),
  dados,
  temReferencias: true,
  ...extras,
});

test('a pós não tem capa: a primeira folha é a de rosto, seguida do verso', () => {
  const ids = gerar().map((p) => p.id);
  assert.deepEqual(ids.slice(0, 2), ['rosto', 'verso']);
  assert.equal(ids.includes('capa'), false);
  assert.equal(ids.includes('ficha'), false);
});

test('folhas obrigatórias: rosto, verso, resumo, abstract e sumário', () => {
  const ids = gerar().map((p) => p.id);
  for (const id of ['rosto', 'verso', 'resumo', 'abstract', 'sumario']) {
    assert.ok(ids.includes(id), `faltou ${id}`);
  }
});

test('a banca sai na própria folha de rosto, com orientador e coorientador', () => {
  const rosto = gerar({ autores: ['Maria Silva'], orientador: 'Prof. Dr. A', temCoorientador: true, coorientador: 'Profa. Dra. B' })
    .find((p) => p.id === 'rosto').paginaEspecial.html;
  assert.match(rosto, /ita-rosto-natureza/);
  assert.match(rosto, /data-campo="orientador"/);
  assert.match(rosto, /data-campo="coorientador"/);
  assert.match(rosto, /ita-banca-item/);
  // A folha de aprovação separada é do TG, não da pós.
  assert.equal(/ita-rosto-aprovacao[^>]*>/.test(rosto), true);
});

test('o autor não vai dentro de <p>: um <div> ali fecha o parágrafo e desloca a folha', () => {
  // Regressão: `<p class="ita-rosto-autor"><div>…</div></p>` faz o navegador
  // fechar o `<p>` antes do `<div>`, e a folha de rosto inteira descia ~10 mm.
  const rosto = gerar({ autores: ['Maria Silva'] }).find((p) => p.id === 'rosto').paginaEspecial.html;
  assert.equal(/<p class="ita-rosto-autor"/.test(rosto), false);
  assert.match(rosto, /<div class="ita-rosto-autor">/);
});

test('o verso traz CIP, referência bibliográfica e cessão de direitos', () => {
  const verso = gerar().find((p) => p.id === 'verso').paginaEspecial.html;
  assert.match(verso, /ita-cip/);
  assert.match(verso, /Dados Internacionais de Catalogação/);
  assert.match(verso, /REFERÊNCIA BIBLIOGRÁFICA/);
  assert.match(verso, /CESSÃO DE DIREITOS/);
  assert.match(verso, /ita-cesso-assinatura/);
});

test('dedicatória, agradecimentos e epígrafe nascem desligadas', () => {
  const ids = gerar().map((p) => p.id);
  for (const id of ['dedicatoria', 'agradecimentos', 'epigrafe']) assert.equal(ids.includes(id), false);
  const ligadas = gerar({ temDedicatoria: true, temAgradecimentos: true, temEpigrafe: true }).map((p) => p.id);
  for (const id of ['dedicatoria', 'agradecimentos', 'epigrafe']) assert.ok(ligadas.includes(id), `faltou ${id}`);
});

test('nenhuma folha pré-textual exibe fólio', () => {
  const paginas = gerar({ temDedicatoria: true, temErrata: true, errata: 'Folha 12 — leia-se assim' });
  for (const p of paginas) assert.equal(p.paginaEspecial.semFolio, true, `${p.id} com fólio`);
});

test('sumário lista os elementos textuais com o gancho que o paginador preenche', () => {
  const sumario = gerar().find((p) => p.id === 'sumario').paginaEspecial.html;
  assert.match(sumario, /class="nivel-1"/);
  assert.match(sumario, /class="nivel-2"/);
  assert.match(sumario, /<b data-ref-page="c1"><\/b>/);
  assert.match(sumario, /Referências/);
  // Pré-textuais NÃO entram no sumário (NBR 6027:2012 §6.3).
  assert.equal(/Resumo/.test(sumario), false);
});

test('errata é opcional e fica depois do sumário, como no TG do ITA', () => {
  const paginas = gerar({ temErrata: true, errata: 'Folha 32, linha 3 — leia-se "publicar-se"' });
  const ids = paginas.map((p) => p.id);
  assert.equal(ids[ids.length - 1], 'errata');
  assert.equal(ids[ids.indexOf('sumario') + 1], 'errata');
  assert.match(paginas.at(-1).paginaEspecial.html, /Folha 32, linha 3/);
});

test('as listas de figuras e tabelas acompanham o documento', () => {
  const comFigura = gerar({}, { blocks: [
    { tipo: 'figura', id: 'f1', dados: { legenda: 'Fluxo', imagem: 'x.png' } },
  ], numeros: new Map([['f1', 'Figura 1.1']]) }).map((p) => p.id);
  assert.ok(comFigura.includes('lista-figuras'));
  assert.equal(gerar().some((p) => p.id === 'lista-figuras'), false);
});

// A Folha de Registro da PÓS é o `\itaFRD` do `ita.cls` (l.1216), a última folha
// do `tese.tex`. Mesmo formulário do TG — doze campos —, desenho do cls.
test('a folha de registro da pós tem os doze campos do \\itaFRD', async () => {
  const { htmlFolhaRegistroTeseIta } = await import('./pretextuais-ita-folhas.mts');
  const dados = {
    autores: ['Maria das Graças Silva'], titulo: 'Uma Abordagem', ano: '2015',
    tipoTrabalho: 'Tese', resumo: 'Resumo da tese.', palavrasChave: 'cupim. concreto.',
    paginasRegistro: '120', registroOrgaoInterno: 'ITA – IEP',
  };
  const html = htmlFolhaRegistroTeseIta({ dados, ed: (campo, valor) => String(valor ?? '') });
  // Os doze rótulos numerados, na ordem do formulário.
  const rotulos = [...html.matchAll(/rotulo-campo">([^<]+)</g)].map((m) => m[1]);
  assert.deepEqual(rotulos, [
    '1. CLASSIFICAÇÃO/TIPO', '2. DATA', '3. DOCUMENTO Nº', '4. Nº DE PÁGINAS',
    '5. TÍTULO E SUBTÍTULO:', '6. AUTOR(ES):',
    '7. INSTITUIÇÃO(ÕES)/ÓRGÃO(S) INTERNO(S)/DIVISÃO(ÕES):',
    '8. PALAVRAS-CHAVE SUGERIDAS PELO AUTOR(A):',
    '9. PALAVRAS-CHAVE RESULTANTES DE INDEXAÇÃO:', '10. APRESENTAÇÃO:',
    '11. RESUMO:', '12. GRAU DE SIGILO:',
  ]);
  // O desenho é o do cls: a moldura `.ita-frd` e o resumo com a altura medida.
  assert.match(html, /class="ita-frd"/);
  assert.match(html, /class="valor resumo"/);
  assert.match(html, /class="campo grau-sigilo"/);
  // A classificação sai do TIPO do trabalho, como no cls (TG=TC, mestre=DM, doutor=TD).
  assert.match(html, /class="classificacao">TD</);
  assert.match(htmlFolhaRegistroTeseIta({ dados: { ...dados, tipoTrabalho: 'Dissertação' }, ed: () => '' }),
    /class="classificacao">DM</);
  // Os campos 2 e 3 são da Biblioteca: saem em branco, com a instrução.
  assert.equal((html.match(/deixe em branco/g) || []).length, 2);
});

test('listas de siglas e símbolos da tese são vivas, só leitura, sem "(opcional)"', () => {
  const blocks = [{ tipo: 'capitulo', id: 'c1', dados: { titulo: 'Intro', texto: 'O Instituto Tecnológico de Aeronáutica (ITA) e a velocidade $v$.' } }];
  const paginas = gerar({ temListaSiglas: true, temListaSimbolos: true, siglas: 'ITA — Instituto Tecnológico de Aeronáutica', simbolos: '$v$ — velocidade', dedicatoria: 'x', temDedicatoria: true }, { blocks });
  const html = paginas.map((p) => p.html).join('\n');
  assert.doesNotMatch(html, /\(opcional\)|— opcional/);
  assert.doesNotMatch(html, /data-campo="(siglas|simbolos)/);
  const sig = paginas.find((p) => p.id === 'lista-siglas');
  assert.ok(sig && /<b>ITA<\/b>/.test(sig.html));
  const sim = paginas.find((p) => p.id === 'lista-simbolos');
  assert.ok(sim); assert.match(sim.html, /--ita-largura-coluna-simbolos:[\d.]+mm/);
});
