// As regras de paginação da Tese UNIFESP:
//  - página divisória (norma 2.4.3, exemplo 2): uma folha antes de cada seção
//    primária, com o título na parte inferior alinhado à direita;
//  - abertura de seção contada e NÃO numerada (norma 2.6);
//  - apêndice e anexo numerados em arábico (norma 4.3.1/4.3.2).
//
// A norma também diz que a folha divisória é CONTADA e NÃO numerada — é o
// `semFolio` com `contaFolha` ligado, o mesmo caminho das pré-textuais.
import test from 'node:test';
import assert from 'node:assert/strict';
import { instalarDomFalso, definirEscalaDeLinha } from './test-dom.mts';

// Mancha BAIXA de propósito: é o que faz a tabela comprida da seção partir
// entre folhas e dar uma folha de continuação de verdade.
instalarDomFalso({
  '--papel-w': '210mm', '--papel-h': '297mm', '--mancha-w': '160mm', '--mancha-h': '90mm',
  '--col-nota': '0mm', '--col-texto': '160mm', '--entrelinha': '20.7pt', '--nota-ent': '13.8pt',
});
definirEscalaDeLinha(1);
const { paginar, limparCacheDeMedidas } = await import('./paginar.ts');
const { blocks } = await import('./blocks/registry.ts');

const bloco = (id, tipo, dados) => ({ id, tipo, dados });

function documento({ divisorias, apendice = false }) {
  return [
    bloco('pre', 'pretextuais-unifesp', {
      temApendice: apendice, tituloApendice: apendice ? 'Questionário inicial' : '',
      conteudoApendice: apendice ? 'Perguntas aplicadas na pesquisa.' : '',
      autores: ['Nome do Autor'], titulo: 'Título', cidade: 'São Paulo', ano: '2026',
      unidade: 'Escola Paulista de Medicina', tipoTrabalho: 'Dissertação',
      tituloObtido: 'Mestre(a) em Ciências', temDeclaracaoIA: false,
      temListaFiguras: false, temListaTabelas: false, temAbreviaturas: false,
      temDivisorias: divisorias,
    }),
    bloco('c1', 'capitulo', { numero: '1', prefixo: '', titulo: 'Introdução' }),
    // Uma tabela comprida: é o que faz o capítulo PASSAR de uma página, para
    // haver folha de continuação (que segue numerada).
    bloco('t1', 'tabela', {
      legenda: 'Dados', credito: 'Autoria Própria', etiqueta: '', listrada: false,
      tabela: { linhas: [['A', 'B'], ...Array.from({ length: 120 }, (_, i) => [`linha ${i}`, `valor ${i}`])] },
    }),
    bloco('c2', 'capitulo', { numero: '2', prefixo: '', titulo: 'Métodos' }),
    bloco('p2', 'paragrafo', { texto: 'Texto dos métodos.' }),
  ];
}

const paginarUnifesp = (divisorias) => {
  limparCacheDeMedidas();
  return paginar({
    literal: false, nocite: false, estilo: { id: 'tese-unifesp', versao: 1 },
    blocks: documento({ divisorias }),
  }, blocks, { composicao: 'uma-coluna' });
};

test('a divisória sai antes de cada seção primária, com o título da seção', () => {
  const r = paginarUnifesp(true);
  const divisorias = r.paginas.filter((p) => p.divisoria);
  assert.equal(divisorias.length, 2, 'uma divisória por seção primária');
  for (const d of divisorias) {
    assert.equal(d.semFolio, true, 'a divisória é contada e NÃO numerada (norma 2.4.3)');
    const html = d.texto.itens.map((i) => i.f?.html ?? '').join('');
    assert.match(html, /class="unifesp-divisoria"/);
    assert.match(html, /class="unifesp-divisoria-titulo"/);
  }
  const textos = divisorias.map((d) => d.texto.itens.map((i) => i.f?.html ?? '').join(''));
  assert.match(textos[0], /1 Introdução/, 'a primeira divisória traz "1 Introdução"');
  assert.match(textos[1], /2 Métodos/, 'a segunda traz "2 Métodos"');

  // A divisória vem ANTES da primeira folha do capítulo a que pertence.
  for (const [i, pagina] of r.paginas.entries()) {
    if (!pagina.divisoria) continue;
    const seguinte = r.paginas.slice(i + 1).find((p) => p.capituloId);
    assert.ok(seguinte, 'depois da divisória vem a folha do capítulo');
    assert.ok(seguinte.numero > pagina.numero, 'a divisória é a folha anterior');
  }
});

test('sem a opção ligada não há divisória nenhuma', () => {
  const r = paginarUnifesp(false);
  assert.equal(r.paginas.some((p) => p.divisoria), false);
});

test('a divisória é CONTADA: a numeração segue depois dela', () => {
  const comDivisoria = paginarUnifesp(true);
  const semDivisoria = paginarUnifesp(false);
  const ultima = (r) => r.paginas[r.paginas.length - 1].numero;
  assert.equal(ultima(comDivisoria), ultima(semDivisoria) + 2,
    'as duas divisórias entram na contagem das folhas');
});

// Norma UNIFESP 2.6: "a página de início de cada seção é contada, porém NÃO é
// numerada" — a mesma leitura que vale para a folha divisória. O modelo oficial
// diverge (numera a abertura no pé e as continuações no cabeçalho); a decisão
// está registrada no §3.3 do checklist.
test('a primeira folha de cada seção é contada, mas não é numerada', () => {
  const r = paginarUnifesp(false);
  // Três aberturas: as duas seções do documento e REFERÊNCIAS, que no modelo
  // também é seção primária ("8 REFERÊNCIAS").
  const aberturas = r.paginas.filter((p) => p.capituloId);
  assert.deepEqual(aberturas.map((p) => p.capituloId), ['c1', 'c2', '__referencias']);
  for (const p of aberturas) {
    assert.equal(p.semFolio, true, `a abertura da seção (folha ${p.numero}) não pode exibir número`);
  }
  // As folhas seguintes da MESMA seção continuam numeradas.
  const corpo = r.paginas.filter((p) => !p.capituloId && !p.divisoria && p.texto?.itens?.length);
  assert.ok(corpo.length, 'há folhas de continuação');
  assert.ok(corpo.every((p) => !p.semFolio), 'as continuações seguem numeradas');
  // E a contagem não para: a última folha tem número.
  const ultima = r.paginas[r.paginas.length - 1];
  assert.ok(ultima.numero > 0, 'a numeração segue contando as aberturas');
});

// Norma UNIFESP 4.3.1: "Apêndice, identificado por números consecutivos,
// travessão e pelo respectivo título" — "Apêndice 1 – Questionário inicial".
test('o apêndice vira folha pós-textual, com o rótulo em arábico', () => {
  limparCacheDeMedidas();
  const r = paginar({
    literal: false, nocite: false, estilo: { id: 'tese-unifesp', versao: 1 },
    blocks: documento({ divisorias: false, apendice: true }),
  }, blocks, { composicao: 'uma-coluna' });
  // `p.capitulo` é o HTML do cabeçalho, não um objeto.
  const comApendice = r.paginas.filter((p) => String(p.capitulo || '').includes('Apêndice 1'));
  assert.equal(comApendice.length, 1, 'uma folha de apêndice');
  const html = comApendice[0].texto.itens.map((i) => i.f?.html ?? '').join('');
  assert.match(html, /Perguntas aplicadas na pesquisa/);
  // A folha traz o gancho que o inspetor usa para editar o conteúdo.
  assert.match(comApendice[0].texto.itens[0].f.html, /data-pos-textual-campo="conteudoApendice"/);
  // Sem o apêndice ligado, nenhuma folha dessas.
  limparCacheDeMedidas();
  const sem = paginar({
    literal: false, nocite: false, estilo: { id: 'tese-unifesp', versao: 1 },
    blocks: documento({ divisorias: false }),
  }, blocks, { composicao: 'uma-coluna' });
  assert.equal(sem.paginas.some((p) => String(p.capitulo || '').includes('Apêndice 1')), false);
});

// Norma UNIFESP 2.6: "se quiser poderá colocar o título de cada seção primária
// no cabeçalho antes do número da página". Os DOIS templates oficiais fazem
// isso nas folhas de CONTINUAÇÃO (Template_2 p.20/23/24; Template_1 p.20/21), e
// a folha que abre a seção não leva cabeçalho — ela já traz o próprio título.
test('as folhas de continuação levam o cabeçalho corrente, com a seção e a página', () => {
  const r = paginarUnifesp(false);
  const aberturas = r.paginas.filter((p) => p.capituloId);
  for (const p of aberturas) {
    assert.equal(p.cabecalhoCorrente, undefined, 'a abertura não leva cabeçalho corrente');
  }
  const continuacoes = r.paginas.filter((p) => p.cabecalhoCorrente);
  assert.ok(continuacoes.length, 'a tabela comprida dá folhas de continuação');
  for (const p of continuacoes) {
    assert.equal(p.numeroCorrente, String(Number(p.numeroCorrente)), 'o número do cabeçalho é arábico');
    assert.equal(p.folioSimples, '', 'o fólio do canto fica vazio: o número está no cabeçalho');
    assert.equal(p.folio, '');
  }
  // A seção do cabeçalho é a do capítulo a que a folha pertence.
  const introducao = continuacoes.filter((p) => p.cabecalhoCorrente === 'Introdução');
  assert.ok(introducao.length, 'as continuações da Introdução levam "Introdução"');
  // E a contagem segue: o número do cabeçalho é o da folha contada.
  assert.deepEqual(continuacoes.map((p) => Number(p.numeroCorrente)),
    continuacoes.map((p) => Number(p.numeroCorrente)).slice().sort((a, b) => a - b),
    'os números do cabeçalho crescem');
});

// A Folha de Registro fecha a Tese ITA — o `\itaFRD` é a última linha do
// `tese.tex` —, e não conta na numeração (quem preenche é a Biblioteca).
test('a folha de registro da Tese ITA é a última e não é numerada', () => {
  limparCacheDeMedidas();
  const r = paginar({
    literal: false, nocite: false, estilo: { id: 'tese-ita', versao: 1 },
    blocks: [
      bloco('pre', 'pretextuais-ita', {
        autores: ['Maria'], titulo: 'Tese', ano: '2026', tipoTrabalho: 'Tese', resumo: 'Resumo.',
        temFolhaRegistro: true,
      }),
      bloco('c1', 'capitulo', { numero: '1', prefixo: '', titulo: 'Introdução' }),
      bloco('p1', 'paragrafo', { texto: 'Texto.' }),
    ],
  }, blocks, { composicao: 'uma-coluna' });
  const ultima = r.paginas[r.paginas.length - 1];
  assert.equal(ultima.paginaEspecial?.id, '__registro', 'a folha de registro é a última');
  assert.equal(ultima.paginaEspecial?.semFolio, true, 'não conta na numeração visível');
  assert.match(ultima.paginaEspecial?.html ?? '', /class="ita-frd"/);
  // Com o interruptor desligado, não há folha de registro.
  limparCacheDeMedidas();
  const sem = paginar({
    literal: false, nocite: false, estilo: { id: 'tese-ita', versao: 1 },
    blocks: [
      bloco('pre', 'pretextuais-ita', { autores: ['Maria'], titulo: 'Tese', ano: '2026', temFolhaRegistro: false }),
      bloco('c1', 'capitulo', { numero: '1', prefixo: '', titulo: 'Introdução' }),
      bloco('p1', 'paragrafo', { texto: 'Texto.' }),
    ],
  }, blocks, { composicao: 'uma-coluna' });
  assert.equal(sem.paginas.some((p) => p.paginaEspecial?.id === '__registro'), false);
});
