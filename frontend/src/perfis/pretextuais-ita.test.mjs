import test from 'node:test';
import assert from 'node:assert/strict';
import { instalarDomFalso } from '../test-dom.mts';
instalarDomFalso();
const {
  gerarPaginasPretextuaisIta, normalizarAutores, adicionarAutor, removerAutor,
  paginaFolhaRegistroIta, atualizarPaginasReferenciadas, PAGINA_FOLHA_REGISTRO_ITA,
} = await import('./pretextuais-ita.mts');

const bloco = (tipo, id, dados) => ({ tipo, id, dados });

test('gera a estrutura-base do pré-textual, sem listas de figuras/tabelas vazias', () => {
  const paginas = gerarPaginasPretextuaisIta({ blocks: [] });
  assert.deepEqual(paginas.map((p) => p.id), [
    'capa', 'rosto', 'ficha', 'aprovacao', 'dedicatoria', 'agradecimentos',
    'epigrafe', 'resumo', 'abstract', 'sumario',
  ]);
  assert.equal(paginas.some((p) => p.id === 'lista-figuras'), false);
  assert.equal(paginas.some((p) => p.id === 'lista-tabelas'), false);
});

test('cria listas automaticamente conforme as figuras e tabelas atuais do documento', () => {
  const blocos = [
    bloco('figura', 'f1', { legenda: 'Fluxo da metodologia', imagem: 'fluxo.png' }),
    bloco('figura', 'f-vazia', { legenda: '', imagem: '' }),
    bloco('figura', 'f-placeholder', { legenda: 'O que o desenho mostra.', imagem: '' }),
    bloco('tabela', 't1', { legenda: 'Métricas dos modelos', tabela: { linhas: [['Modelo'], ['XGBoost']] } }),
  ];
  const paginas = gerarPaginasPretextuaisIta({ blocks: blocos });
  const figuras = paginas.find((p) => p.id === 'lista-figuras');
  const tabelas = paginas.find((p) => p.id === 'lista-tabelas');
  assert.ok(figuras);
  assert.ok(tabelas);
  assert.match(figuras.html, /Fluxo da metodologia/);
  assert.doesNotMatch(figuras.html, /f-vazia/);
  assert.doesNotMatch(figuras.html, /f-placeholder/);
  assert.match(tabelas.html, /Métricas dos modelos/);
  assert.ok(paginas.findIndex((p) => p.id === 'lista-figuras') < paginas.findIndex((p) => p.id === 'lista-tabelas'));
});

test('sumário segue capítulos e seções atuais, e campos do trabalho escapam HTML', () => {
  const dados = { titulo: '<Ataque>', autor: 'Ana & Beto', curso: 'Engenharia Aeronáutica', ano: '2026' };
  const paginas = gerarPaginasPretextuaisIta({
    blocks: [
      bloco('capitulo', 'c1', { titulo: 'Introdução' }),
      bloco('secao', 's1', { titulo: 'Objetivos' }),
    ],
    dados,
  });
  const sumario = paginas.find((p) => p.id === 'sumario');
  assert.match(sumario.html, /Introdução/);
  assert.match(sumario.html, /Objetivos/);
  assert.match(paginas[0].html, /&lt;Ataque&gt;/);
  assert.match(paginas[0].html, /Ana &amp; Beto/);
  assert.doesNotMatch(paginas[0].html, /<Ataque>/);
});

test('lista opcional de siglas aparece quando tem conteúdo', () => {
  const paginas = gerarPaginasPretextuaisIta({ blocks: [], dados: {
    siglas: 'ITA — Instituto Tecnológico de Aeronáutica', simbolos: 'λ — parâmetro de regularização',
  } });
  assert.match(paginas.find((p) => p.id === 'lista-siglas')?.html || '', /Instituto Tecnológico/);
  assert.match(paginas.find((p) => p.id === 'lista-simbolos')?.html || '', /parâmetro de regularização/);
});

test('listas de siglas e símbolos são vivas, só leitura, com fonte fixa e largura automática', () => {
  const blocks = [
    { id: 'c1', tipo: 'capitulo', dados: { titulo: 'Intro' } },
    { id: 'p1', tipo: 'paragrafo', dados: { texto: 'O Global Navigation Satellite System (GNSS) orienta.' } },
  ];
  const paginas = gerarPaginasPretextuaisIta({ blocks, dados: {
    siglasSignificados: { GNSS: 'sistema global' },
    simbolosDescricoes: { '\\alpha': 'ângulo de ataque' },
    larguraColunaSimbolosMm: 99, tamanhoFonteSiglasPt: 20,
  } });
  const simbolos = paginas.find((p) => p.id === 'lista-simbolos').html;
  const siglas = paginas.find((p) => p.id === 'lista-siglas').html;
  assert.match(simbolos, /class="mat" data-tex="\\alpha" contenteditable="false"/);
  assert.match(simbolos, /ângulo de ataque/);
  assert.match(siglas, /Sistema global/);
  assert.match(siglas, /--ita-tamanho-fonte-siglas:12pt/);
  assert.doesNotMatch(simbolos, /--ita-largura-coluna-simbolos:99mm/);
  assert.doesNotMatch(siglas + simbolos, /data-campo="(siglas|simbolos)\./);
  assert.doesNotMatch(siglas + simbolos, /adicionar-linha-lista/);
});

test('autores têm uma linha por pessoa, preservam compatibilidade e param em cinco', () => {
  assert.deepEqual(normalizarAutores({ autores: ['Ana\nSilva', 'Beto', 'Cris', 'Dani', 'Eli', 'Extra'] }),
    ['Ana Silva', 'Beto', 'Cris', 'Dani', 'Eli']);
  assert.deepEqual(normalizarAutores({ autor: 'Ana', autor2: 'Beto' }), ['Ana', 'Beto']);
  assert.deepEqual(adicionarAutor(['Ana']), ['Ana', '']);
  assert.equal(adicionarAutor(['Ana', 'Beto', 'Cris', 'Dani', 'Eli']).length, 5);
  assert.deepEqual(removerAutor(['Ana', 'Beto'], 1), ['Ana']);
  assert.deepEqual(removerAutor(['Ana'], 0), ['Ana']);
});

test('páginas expõem edição inline e controles limitados de autores, sem campos de inspetor', () => {
  const pagina = gerarPaginasPretextuaisIta({ id: 'pre-1', blocks: [], dados: { autores: ['Ana'] } })[0].html;
  assert.match(pagina, /data-campo="autores\.0"[^>]*contenteditable="true"/);
  assert.match(pagina, /data-pretextual-act="adicionar-autor"/);
  assert.doesNotMatch(pagina, /data-key=/);
  const cinco = gerarPaginasPretextuaisIta({ id: 'pre-1', blocks: [], dados: { autores: ['A', 'B', 'C', 'D', 'E'] } })[0].html;
  assert.match(cinco, /data-pretextual-act="adicionar-autor"[^>]*disabled/);
});

test('indica campos em branco e deixa a data da aprovação editável na folha IV', () => {
  const paginas = gerarPaginasPretextuaisIta({ id: 'pre-1', blocks: [], dados: {} });
  const capa = paginas.find((p) => p.id === 'capa').html;
  const aprovacao = paginas.find((p) => p.id === 'aprovacao').html;
  assert.match(capa, /data-campo="titulo"[^>]*data-pretextual-pendente="true"/);
  assert.doesNotMatch(gerarPaginasPretextuaisIta({ id: 'pre-1', dados: { titulo: 'Meu TCC' } })
    .find((p) => p.id === 'capa').html, /data-campo="titulo"[^>]*data-pretextual-pendente="true"/);
  assert.match(aprovacao, /data-campo="dataAprovacao"[^>]*data-pretextual-pendente="true"/);
  assert.match(aprovacao, /data-placeholder="XX de \[mês\]"/);
});

test('o campo curso do ITA tem catálogo oficial (o menu vem do catálogo, não do atributo)', async () => {
  const { catalogoDeCurso } = await import('./cursos.mts');
  const catalogo = catalogoDeCurso('tg-ita', 'curso');
  assert.ok(catalogo, 'o perfil tg-ita precisa ter o catálogo do campo curso');
  // OITO cursos profissionais. A lista que existia aqui tinha SEIS e estava
  // incompleta: faltavam Engenharia de Energia e Engenharia de Sistemas
  // (conferido na página oficial em 2026-10-06). O "Curso Fundamental" e os
  // Programas de Formação Complementar não entram: não são curso concluído.
  assert.equal(catalogo.itens.length, 8);
  assert.ok(catalogo.itens.includes('Curso de Engenharia Aeronáutica'));
  assert.ok(catalogo.itens.includes('Curso de Engenharia Aeroespacial'));
  assert.ok(catalogo.itens.includes('Curso de Engenharia Eletrônica'));
  assert.ok(catalogo.itens.includes('Curso de Engenharia Mecânica-Aeronáutica'));
  assert.ok(catalogo.itens.includes('Curso de Engenharia Civil-Aeronáutica'));
  assert.ok(catalogo.itens.includes('Curso de Engenharia de Computação'));
  assert.ok(catalogo.itens.includes('Curso de Engenharia de Energia'));
  assert.ok(catalogo.itens.includes('Curso de Engenharia de Sistemas'));
  assert.doesNotMatch(catalogo.itens.join('\n'), /Curso Fundamental|PFC-/u,
    'o Curso Fundamental e os PFCs não são curso de graduação concluído');

  // O campo continua na capa (é ele que o menu encontra pelo `data-campo`).
  const paginas = gerarPaginasPretextuaisIta({ id: 'pre-1', blocks: [], dados: {} });
  const capa = paginas.find((p) => p.id === 'capa').html;
  assert.match(capa, /data-campo="curso"/);
});

test('coorientador é opcional: exibe botão quando inativo e campo com remover quando ativo', async () => {
  const { temCoorientadorAtivo } = await import('./pretextuais-ita.mts');
  assert.equal(temCoorientadorAtivo({}), false);
  assert.equal(temCoorientadorAtivo({ temCoorientador: true }), true);
  assert.equal(temCoorientadorAtivo({ temCoorientador: false, coorientador: 'Prof. Dr. Fulano' }), false);
  assert.equal(temCoorientadorAtivo({ coorientador: 'Prof. Dr. Fulano' }), true);

  // Inativo
  const semCo = gerarPaginasPretextuaisIta({ id: 'pre-1', blocks: [], dados: { temCoorientador: false } });
  const rostoSem = semCo.find((p) => p.id === 'rosto').html;
  const fichaSem = semCo.find((p) => p.id === 'ficha').html;
  const aprovSem = semCo.find((p) => p.id === 'aprovacao').html;
  assert.match(rostoSem, /data-pretextual-act="adicionar-coorientador"/);
  assert.doesNotMatch(fichaSem, /Coorientador/);
  assert.doesNotMatch(aprovSem, /Coorientador/);

  // Ativo
  const comCo = gerarPaginasPretextuaisIta({ id: 'pre-1', blocks: [], dados: { temCoorientador: true, coorientador: 'Profa. Dra. Maria' } });
  const rostoCom = comCo.find((p) => p.id === 'rosto').html;
  const fichaCom = comCo.find((p) => p.id === 'ficha').html;
  const aprovCom = comCo.find((p) => p.id === 'aprovacao').html;
  assert.match(rostoCom, /data-pretextual-act="remover-coorientador"/);
  assert.match(rostoCom, /Profa\. Dra\. Maria/);
  assert.match(fichaCom, /Coorientador:/);
  assert.match(aprovCom, /Coorientador/);
});

test('páginas opcionais (dedicatória, agradecimentos, epígrafe) podem ser desativadas sem folhas fantasmas', async () => {
  // Todas ativas (padrão)
  const padrao = gerarPaginasPretextuaisIta({ id: 'pre-1', blocks: [], dados: {} });
  const idsPadrao = padrao.map((p) => p.id);
  assert.ok(idsPadrao.includes('dedicatoria'));
  assert.ok(idsPadrao.includes('agradecimentos'));
  assert.ok(idsPadrao.includes('epigrafe'));
  assert.equal(idsPadrao.includes('folha-em-branco'), false);
  assert.equal(idsPadrao[7], 'resumo');

  // Desativar dedicatória
  const semDed = gerarPaginasPretextuaisIta({ id: 'pre-1', blocks: [], dados: { temDedicatoria: false } });
  const idsSemDed = semDed.map((p) => p.id);
  assert.equal(idsSemDed.includes('dedicatoria'), false);
  assert.ok(idsSemDed.includes('agradecimentos'));
  assert.ok(idsSemDed.includes('epigrafe'));
  assert.equal(idsSemDed.includes('folha-em-branco'), false);
  assert.equal(idsSemDed[4], 'agradecimentos');
  assert.equal(idsSemDed[6], 'resumo');

  // Desativar todas as 3 opcionais
  const semTodas = gerarPaginasPretextuaisIta({
    id: 'pre-1', blocks: [],
    dados: { temDedicatoria: false, temAgradecimentos: false, temEpigrafe: false },
  });
  const idsSemTodas = semTodas.map((p) => p.id);
  assert.equal(idsSemTodas.includes('dedicatoria'), false);
  assert.equal(idsSemTodas.includes('agradecimentos'), false);
  assert.equal(idsSemTodas.includes('epigrafe'), false);
  assert.equal(idsSemTodas.includes('folha-em-branco'), false);
  assert.equal(idsSemTodas[4], 'resumo');
});

test('formata autores conforme regras ABNT e Modelo_TG.pdf (sobrenome em maiúsculas na referência)', async () => {
  const { formatarNomeReferencia, formatarAutoresReferencia } = await import('./pretextuais-ita-folhas.mts');
  assert.equal(formatarNomeReferencia('Carlos Eduardo dos Santos'), 'SANTOS, Carlos Eduardo dos');
  assert.equal(formatarNomeReferencia('Carlos Eduardo dos Santos', { maiusculas: false }), 'Santos, Carlos Eduardo dos');
  assert.equal(formatarNomeReferencia('João da Silva Filho'), 'SILVA FILHO, João da');
  assert.equal(formatarNomeReferencia('Santos, Carlos Eduardo'), 'SANTOS, Carlos Eduardo');
  assert.equal(formatarNomeReferencia('Alan Turing'), 'TURING, Alan');

  const autores = ['Carlos Eduardo dos Santos', 'Maria Aparecida da Silva'];
  assert.equal(
    formatarAutoresReferencia(autores),
    'SANTOS, Carlos Eduardo dos; SILVA, Maria Aparecida da',
  );

  const paginas = gerarPaginasPretextuaisIta({
    id: 'pre-1', blocks: [],
    dados: {
      autores,
      titulo: 'Análise Estrutural',
      curso: 'Curso de Engenharia Aeronáutica',
      ano: '2026',
    },
  });
  const ficha = paginas.find((p) => p.id === 'ficha').html;
  // Na referência bibliográfica, sobrenomes em maiúsculas e graduação no curso
  assert.match(ficha, /SANTOS, Carlos Eduardo dos; SILVA, Maria Aparecida da/);
  assert.match(ficha, /Trabalho de Conclusão de Curso\. \(Graduação em Engenharia Aeronáutica\)/);
  // Na ficha CIP, primeiro autor com inicial maiúscula
  assert.match(ficha, /Santos, Carlos Eduardo dos\./);
});

test('curso adapta prefixo na capa e remove na folha de rosto conforme Modelo_TG.pdf', () => {
  const paginas = gerarPaginasPretextuaisIta({
    id: 'pre-1', blocks: [],
    dados: { curso: 'Curso de Engenharia Civil-Aeronáutica' },
  });
  const capa = paginas.find((p) => p.id === 'capa').html;
  const rosto = paginas.find((p) => p.id === 'rosto').html;

  // Capa mantém "Curso de Engenharia..."
  assert.match(capa, /Curso de Engenharia Civil-Aeronáutica/);
  // Folha de rosto exibe apenas "Engenharia Civil-Aeronáutica" (sem o prefixo "Curso de")
  assert.match(rosto, /class="curso-rosto"[^>]*>.*Engenharia Civil-Aeronáutica/);
  assert.doesNotMatch(rosto, /class="curso-rosto"[^>]*>.*Curso de Engenharia/);
});

test('atualizarPaginasReferenciadas injeta contagem total de folhas na ficha catalográfica', async () => {
  const { atualizarPaginasReferenciadas } = await import('./pretextuais-ita.mts');
  const paginas = gerarPaginasPretextuaisIta({
    id: 'pre-1', blocks: [],
    dados: { titulo: 'Trabalho Exemplo' },
  });
  // 10 páginas pré-textuais geradas (capa, rosto, ficha, aprovacao, dedicatoria, agradecimentos, epigrafe, resumo, abstract, sumario)
  atualizarPaginasReferenciadas(paginas);
  const ficha = paginas.find((p) => p.id === 'ficha').paginaEspecial.html;
  assert.match(ficha, /data-campo="folhas"[^>]*>10<\/span>/);
});



test('gênero e titulação do orientador aparecem nas três folhas sem alterar o nome', () => {
  for (const [genero, papel, titulo] of [
    ['masculino', 'Orientador', 'Prof. Dr.'],
    ['feminino', 'Orientadora', 'Profa. Dra.'],
  ]) {
    const dados = { orientador: 'Alex Silva', orientadorGenero: genero, orientadorTitulacao: 'doutor' };
    const paginas = gerarPaginasPretextuaisIta({ id: 'pre', blocks: [], dados });
    for (const id of ['rosto', 'ficha', 'aprovacao']) {
      // O "a" de "Profa." sai elevado (`<sup>a</sup>`), como na ita.cls.
      const html = paginas.find(p => p.id === id).paginaEspecial.html.replace('<sup>a</sup>', 'a');
      assert.ok(html.includes(papel), id);
      assert.ok(html.includes(titulo), id);
      assert.ok(html.includes('Alex Silva'), id);
      assert.ok(!html.includes('Orientador(a)'), id);
    }
    assert.equal(dados.orientador, 'Alex Silva');
  }
});

test('nome legado com titulação continua intacto e sem prefixo automático', () => {
  const paginas = gerarPaginasPretextuaisIta({ blocks: [], dados: { orientador: 'Profa. Dra. Ana Silva' } });
  const rosto = paginas.find(p => p.id === 'rosto').paginaEspecial.html;
  assert.equal(rosto.split('Profa. Dra.').length - 1, 1);
});

test('Folha de Registro: os doze campos saem dos dados do trabalho e sem fólio', () => {
  const dados = {
    titulo: 'Palmeiras: estrutura e dados', autores: ['Ana Clara Oliveira', 'Lucas Pereira Santos'],
    curso: 'Curso de Engenharia de Computação', ano: '2026',
    orientador: 'Marina Costa', orientadorGenero: 'feminino', orientadorTitulacao: 'doutor',
    coorientador: 'João Souza', palavrasChave: '1. Palmeiras. 2. Dados.', resumo: 'Resumo do trabalho.',
    // A folha nasce DESLIGADA (as pós-textuais opcionais); aqui se testa o
    // FORMULÁRIO, então ela é ligada de propósito.
    temFolhaRegistro: true,
  };
  const pagina = paginaFolhaRegistroIta({ id: 'pre', dados });
  assert.equal(pagina.id, PAGINA_FOLHA_REGISTRO_ITA);
  assert.equal(pagina.titulo, 'Folha de Registro do Documento');
  assert.equal(pagina.paginaEspecial.semFolio, true);
  const html = pagina.paginaEspecial.html;
  // Os rótulos do formulário oficial (2.Folha_de_registro_(TG).doc).
  for (const rotulo of ['FOLHA DE REGISTRO DO DOCUMENTO', '1. CLASSIFICAÇÃO/TIPO', '2. DATA',
    '3. REGISTRO N°', '4. N° DE PÁGINAS', '5. TÍTULO E SUBTÍTULO', '6. AUTOR(ES)',
    '7. INSTITUIÇÃO(ÕES)/ÓRGÃO(S) INTERNO(S)/DIVISÃO(ÕES)', '8. PALAVRAS-CHAVE SUGERIDAS PELO AUTOR',
    '9. PALAVRAS-CHAVE RESULTANTES DE INDEXAÇÃO', '10. APRESENTAÇÃO', '11. RESUMO',
    '12. GRAU DE SIGILO']) {
    assert.ok(html.includes(rotulo), `faltou o rótulo: ${rotulo}`);
  }
  // Os valores vêm dos dados, e a instituição e as opções são fixas do modelo.
  for (const valor of ['Palmeiras: estrutura e dados', 'Ana Clara Oliveira', 'Lucas Pereira Santos',
    'Engenharia de Computação', 'Marina Costa', 'João Souza', 'Resumo do trabalho.',
    'Instituto Tecnológico de Aeronáutica - ITA', '( X ) OSTENSIVO', '( X ) Nacional',
    'doc.pt@ita.br']) {
    assert.ok(html.includes(valor), `faltou o valor: ${valor}`);
  }
  // A caixa é a do modelo: quatro colunas, cabeçalho e campos 5-12 em colspan=4.
  assert.match(html, /table-layout|folha-registro/u);
  assert.equal((html.match(/colspan="4"/gu) || []).length, 9);
  // Orientadora vira "Profa. Dra." como nas outras folhas.
  assert.ok(html.includes('Prof<sup>a</sup>. Dra.'));
});

test('Folha de Registro: o interruptor do inspetor desliga a folha', () => {
  assert.equal(paginaFolhaRegistroIta({ id: 'pre', dados: { temFolhaRegistro: false } }), null);
  assert.equal(paginaFolhaRegistroIta({ id: 'pre', dados: {} }), null,
    'campo ausente vale DESLIGADO, como o padrão do catálogo');
  assert.ok(paginaFolhaRegistroIta({ id: 'pre', dados: { temFolhaRegistro: true } }));
});

test('Folha de Registro: não entra no sumário', () => {
  const paginas = gerarPaginasPretextuaisIta({
    blocks: [bloco('capitulo', 'c1', { titulo: 'Introdução' })],
    dados: { temFolhaRegistro: true },
  });
  const sumario = paginas.find((p) => p.id === 'sumario');
  assert.doesNotMatch(sumario.html, /Folha de Registro/u);
  assert.equal(paginas.some((p) => p.id === PAGINA_FOLHA_REGISTRO_ITA), false);
});

test('Folha de Registro: o campo 4 recebe o total sem contar a própria folha', () => {
  const pagina = paginaFolhaRegistroIta({ id: 'pre', dados: { temFolhaRegistro: true } });
  pagina.numero = 12;
  const paginas = [{ numero: 1 }, { numero: 11 }, { numero: 12, paginaEspecial: pagina.paginaEspecial }];
  atualizarPaginasReferenciadas(paginas);
  assert.match(pagina.paginaEspecial.html, /data-campo="paginasRegistro"[^>]*>2</u);
  assert.doesNotMatch(pagina.paginaEspecial.html, /data-pretextual-pendente="true"[^>]*data-campo="paginasRegistro"/u);
});

test('Folha de Registro: valor já digitado não é sobrescrito pelo paginador', () => {
  const pagina = paginaFolhaRegistroIta({ id: 'pre', dados: { temFolhaRegistro: true, paginasRegistro: '99' } });
  pagina.numero = 3;
  atualizarPaginasReferenciadas([{ numero: 1 }, { numero: 2 }, { numero: 3, paginaEspecial: pagina.paginaEspecial }]);
  assert.match(pagina.paginaEspecial.html, /data-campo="paginasRegistro"[^>]*>99</u);
});

test('errata é opcional, nasce desligada e fica DEPOIS do sumário', () => {
  // Ordem da Tabela 3.1 do modelo do ITA: a errata é o último elemento
  // pré-textual, depois do Sumário — diferente da ABNT e da UNIP, que a põem
  // logo após a folha de rosto.
  const semErrata = gerarPaginasPretextuaisIta({ blocks: [] });
  assert.equal(semErrata.some((p) => p.id === 'errata'), false);

  const comErrata = gerarPaginasPretextuaisIta({
    blocks: [], dados: { temErrata: true, errata: 'Folha 32, linha 3 — leia-se "publicar-se"' },
  });
  const ids = comErrata.map((p) => p.id);
  assert.equal(ids[ids.length - 1], 'errata');
  assert.equal(ids[ids.indexOf('sumario') + 1], 'errata');
  const pagina = comErrata.find((p) => p.id === 'errata');
  assert.match(pagina.html, /Errata/);
  assert.match(pagina.html, /Folha 32, linha 3/);
  assert.match(pagina.html, /data-campo="errata\.0\.codigo"/);
});

// NBR 6027:2012 §5.2 — "recomenda-se alinhá-los pela margem do indicativo mais
// extenso". O modelo do TG cumpre a recomendação: medidos no `4.Modelo_TG.pdf`
// (`x` em mm a partir da borda da folha), os títulos dos níveis 2 e 3 começam
// AMBOS em 46,95, com o indicativo recuando por nível (30,01 → 34,25).
const { margensDosIndicativos, larguraDoIndicativo } = await import('./pretextuais-ita.mts');

const MANCHA_MM = 30;
const RECUO = { secao: 0, subsecao: 4.2, subsubsecao: 8.4 };

test('a margem do sumário reproduz a do modelo quando os indicativos são os dele', () => {
  const itens = [
    { tipo: 'capitulo', numero: '1' }, { tipo: 'secao', numero: '1.1' },
    { tipo: 'subsecao', numero: '1.1.1' }, { tipo: 'capitulo', numero: '5' },
    { tipo: 'secao', numero: '5.4' }, { tipo: 'subsecao', numero: '5.4.8' },
  ];
  const { larguras } = margensDosIndicativos(itens);
  const xTitulo = (nivel) => MANCHA_MM + RECUO[nivel] + larguras[nivel];
  assert.ok(Math.abs(xTitulo('secao') - 46.95) <= 0.1, `seção em ${xTitulo('secao')}`);
  assert.ok(Math.abs(xTitulo('subsecao') - 46.95) <= 0.1, `subseção em ${xTitulo('subsecao')}`);
});

test('a margem alinha os títulos de todos os níveis e nunca deixa o indicativo invadir', () => {
  for (const numeros of [
    ['1', '1.1', '1.1.1', '1.1.1.1'],
    ['10', '10.11', '10.11.12', '10.11.12.13'],
    ['1', '1.1'],
    ['1', '1.1', '1.1.1', '1.1.1.1', '10.11.12.13'],
  ]) {
    const itens = numeros.map((numero) => ({
      tipo: { 1: 'capitulo', 2: 'secao', 3: 'subsecao', 4: 'subsubsecao' }[numero.split('.').length],
      numero,
    }));
    const { larguras } = margensDosIndicativos(itens);
    const posicoes = Object.keys(RECUO).map((nivel) => MANCHA_MM + RECUO[nivel] + larguras[nivel]);
    assert.equal(new Set(posicoes.map((x) => x.toFixed(2))).size, 1,
      `os títulos não alinharam em ${numeros.join(' ')}: ${posicoes.join(' ')}`);
    const xTitulo = posicoes[0];
    for (const item of itens) {
      if (item.tipo === 'capitulo') continue;
      const fimDoIndicativo = MANCHA_MM + RECUO[item.tipo] + larguraDoIndicativo(item.numero);
      assert.ok(fimDoIndicativo <= xTitulo,
        `${item.numero} termina em ${fimDoIndicativo} e o título começa em ${xTitulo}`);
    }
  }
});

test('TG: CDU, instituição dos orientadores e coordenação do curso saem nas folhas', () => {
  const dados = {
    orientador: 'Alex Silva', orientadorGenero: 'feminino', orientadorTitulacao: 'doutor', orientadorInstituicao: 'ITA',
    coordenador: 'Prof. Dr. Davi Nunes', cdu: '681.3', autores: ['Ana Lima'], autorGenero: 'feminino', curso: 'Engenharia da Computação',
  };
  const paginas = gerarPaginasPretextuaisIta({ id: 'pre', blocks: [], dados });
  const html = (id) => paginas.find(p => p.id === id).paginaEspecial.html;
  assert.match(html('rosto'), /CDU[\s\S]*681\.3/u);
  assert.match(html('rosto'), /Alex Silva[\s\S]*\(ITA\)/u);
  assert.match(html('aprovacao'), /Alex Silva[\s\S]*\(ITA\)/u);
  assert.match(html('aprovacao'), /Davi Nunes[\s\S]*Coordenador do Curso de Engenharia da Computação/u);
  assert.match(html('aprovacao'), /Autora/u);
  const sem = gerarPaginasPretextuaisIta({ id: 'pre', blocks: [], dados: { orientador: 'Alex' } });
  assert.ok(!sem.find(p => p.id === 'rosto').paginaEspecial.html.includes('CDU'), 'sem CDU, sem a linha');
});

test('a ficha usa o sobrenome composto que o autor escreveu', async () => {
  const { formatarNomeReferencia } = await import('./pretextuais-ita-folhas.mts');
  assert.equal(formatarNomeReferencia('Felipe Marques Sampaio', { maiusculas: false, sobrenome: 'Marques Sampaio' }), 'Marques Sampaio, Felipe');
  assert.equal(formatarNomeReferencia('Felipe Marques Sampaio', { maiusculas: false }), 'Sampaio, Felipe Marques');
});

test('o resumo mostra *x* em itálico e deixa 2*3*4 como está', () => {
  const paginas = gerarPaginasPretextuaisIta({ id: 'p', blocks: [], dados: { resumo: 'Um *layout* bom e 2*3*4.' } });
  const html = paginas.find((p) => p.id === 'resumo').paginaEspecial.html;
  assert.ok(html.includes('Um <em>layout</em> bom e 2*3*4.'), html);
});
