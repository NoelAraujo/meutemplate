import { tiposDoPerfil, type TipoCatalogo } from '../blocks/catalogo.mts';
import { montarInstrucoes, REGRAS_FOLHA_E_LACUNAS_DO_PACOTE } from './instrucoes.mts';

export interface BlocoPacote {
  id: string;
  tipo: string;
  dados: Record<string, unknown>;
  coluna?: string;
}

export interface DocumentoPacote {
  blocks: readonly BlocoPacote[];
}

export interface OpcoesPacote {
  doc: DocumentoPacote;
  /** Omitido ou vazio significa o documento inteiro. Os ids devem ser contíguos. */
  idsDoTrecho?: readonly string[];
  perfil: string;
}

/** Monta o pacote de texto que o aluno copia para o serviço de IA escolhido. */
export function montarPacote({ doc, idsDoTrecho, perfil }: OpcoesPacote): string {
  if (!Array.isArray(doc.blocks)) throw new TypeError('O documento não contém uma lista de blocos.');
  const trechoRecebido = selecionarTrecho(doc.blocks, idsDoTrecho);
  const catalogoPerfil = tiposDoPerfil(perfil);
  const porTipo = new Map(catalogoPerfil.map((tipo) => [tipo.tipo, tipo]));
  const trecho = trechoRecebido.map((bloco) => {
    const tipo = porTipo.get(bloco.tipo);
    if (!tipo) throw new Error(`O tipo ${bloco.tipo} não pertence ao perfil ${perfil}.`);
    // Inclui defaults omitidos pelo documento em memória para que a própria
    // exportação já siga o contrato completo que a IA deverá devolver.
    return { ...bloco, dados: { ...tipo.defaults, ...bloco.dados } };
  });

  const tiposDoTrecho = new Set(trecho.map(({ tipo }) => tipo));
  const tiposVisiveis = catalogoPerfil;
  const referencias = doc.blocks.filter(({ tipo }) => tipo === 'referencia');
  const secoes = [
    `INSTRUÇÕES\n${montarInstrucoes()}`,
    `TIPOS DE BLOCO\n${descreverTipos(tiposVisiveis, tiposDoTrecho)}`,
    `REGRAS DO PERFIL\n${regrasDoPerfil(perfil)}`,
    `REFERÊNCIAS DO PROJETO\n${descreverReferencias(referencias)}`,
    `TRECHO\n${trecho.map(serializarBlocoLegivel).join('\n')}`,
    'SEU PEDIDO:',
  ];
  return `${secoes.join('\n\n')}\n`;
}

/** Estimativa aproximada, independente do tokenizador de cada serviço. */
export function tamanhoEstimado(pacote: string): number {
  return Math.ceil(String(pacote).length / 4);
}

/** Resume o tamanho sem sugerir que a contagem de tokens é exata. */
export function resumoTamanho(pacote: string, limiteTokens: number): string {
  const caracteres = pacote.length;
  const tokens = tamanhoEstimado(pacote);
  const limite = Math.max(1, Number(limiteTokens) || 24_000);
  const aviso = tokens > limite
    ? ' · considere escolher um trecho menor; você ainda pode copiar'
    : '';
  return `${caracteres.toLocaleString('pt-BR')} caracteres · estimativa aproximada de ${tokens.toLocaleString('pt-BR')} tokens${aviso}`;
}

function selecionarTrecho(blocos: readonly BlocoPacote[], ids: readonly string[] | undefined): BlocoPacote[] {
  if (!ids?.length) return [...blocos];
  if (new Set(ids).size !== ids.length) throw new Error('A seleção contém ids repetidos.');
  const indices = ids.map((id) => blocos.findIndex((bloco) => bloco.id === id));
  if (indices.some((indice) => indice < 0)) throw new Error('Um ou mais ids do trecho não existem no documento.');
  const inicio = indices[0];
  if (indices.some((indice, offset) => indice !== inicio + offset)) {
    throw new Error('O trecho precisa conter blocos contíguos na ordem do documento.');
  }
  return blocos.slice(inicio, inicio + ids.length);
}

function descreverTipos(tipos: readonly TipoCatalogo[], completos: ReadonlySet<string>): string {
  return tipos.map((tipo) => {
    const linha = `- ${tipo.tipo} (${tipo.nome}): ${tipo.descricao}`;
    if (!completos.has(tipo.tipo)) return linha;
    const campos = tipo.campos.map((campo) => {
      const obrigatorio = campo.obrigatorio ? ', obrigatório' : '';
      const valores = campo.valores?.length ? `; valores: ${campo.valores.join(', ')}` : '';
      return `  - ${campo.chave} (${campo.tipo}${obrigatorio}${valores}): ${campo.descricao}`;
    });
    return [linha, ...campos].join('\n');
  }).join('\n');
}

const CITACAO_AUTORAL_RESUMO = 'Citações: o usuário escolhe autor-data "(SOBRENOME, 2020)" ou numérico "[1]" (m.citacao, linha 1 do arquivo). Escreva sempre \\cite{chave}; o editor monta a chamada e a lista — não digite "(Silva, 2020)" nem "[1]" à mão.';

function regrasDoPerfil(perfil: string): string {
  if (perfil.startsWith('poster-')) return [
    `Pôster acadêmico (${perfil}): folha de 90 × 120 cm, com três colunas de leitura.`,
    'Preserve dados._posterPosicao (página, coluna e topo em pixels do papel) nos blocos já posicionados pelo autor.',
    'O conteúdo segue de cima para baixo na coluna escolhida e continua na seguinte quando faltar espaço.',
    'Use seções curtas, texto legível e figuras; título e autores ficam no próprio pôster.',
  ].join('\n');
  if (perfil.startsWith('fapesp-')) return [
    `FAPESP (${perfil}): preserve o roteiro e edite identificação e resumos no bloco pretextuais-fapesp.`,
    perfil === 'fapesp-regular' ? 'Regular: 25 páginas de conteúdo, duas folhas PT/EN e espaço 1,5.' : 'Bolsas: 20 páginas e espaço duplo. Confira as normas específicas da modalidade.',
    'Resumos de até 20 linhas. Confira os anexos e preencha o orçamento no SAGe.',
  ].join('\n');
  if (perfil === 'tg-ita') {
    return [
      'TG ITA: figura primeiro; identificação e título abaixo no formato “Figura 4.1 – Título”.',
      'TG ITA: identificação e título da tabela acima da grade no formato “Tabela 4.1 – Título”.',
      'O editor gera numeração, identificação e travessão; não os digite no campo da legenda.',
      'Inclua citação da fonte em legendas de figuras e dados de tabelas que não sejam de produção própria.',
    ].join('\n');
  }
  if (perfil === 'tcc-unip') {
    return [
      'TCC UNIP: preserve a estrutura do modelo e preencha os campos acadêmicos no bloco pretextuais-unip.',
      'O editor controla layout, paginação, identificação e numeração; não os digite no conteúdo das legendas.',
      'Inclua a fonte de figuras e dados de tabelas que não sejam de produção própria e cite obras da lista fornecida.',
    ].join('\n');
  }
  if (perfil === 'tese-ita') {
    return [
      'Tese ITA (pós-graduação): folha de rosto, verso com a ficha catalográfica, resumo, listas e sumário vivem no bloco pretextuais-ita; a pós NÃO tem capa.',
      'Tese ITA (pós-graduação): figura primeiro; identificação e título abaixo, em caixa alta e travessão: “FIGURA 4.1 – Título”.',
      'Tese ITA (pós-graduação): identificação e título da tabela acima da grade, no mesmo formato.',
      'A numeração reinicia a cada capítulo (Figura 4.1, Tabela 4.1), como no TG ITA.',
      'O editor gera numeração, identificação e travessão; não os digite no campo da legenda.',
      'Inclua citação da fonte em legendas de figuras e dados de tabelas que não sejam de produção própria.',
    ].join('\n');
  }
  if (perfil === 'tese-unifesp') {
    return [
      'Tese UNIFESP: capa, folha de rosto, ficha, folha de identificação, aprovação e resumo estruturado vivem no bloco pretextuais-unifesp.',
      'Tese UNIFESP: o resumo é ESTRUTURADO em Objetivo, Métodos, Resultados e Conclusão (norma 4.1.12), e a declaração de uso de IA é obrigatória.',
      'Tese UNIFESP: a seção primária (nível 1) começa em página nova, em caixa alta, e a numeração é progressiva (1, 1.1, 1.1.1).',
      'Tese UNIFESP: a figura leva a FONTE logo abaixo da ilustração e a identificação depois dela, “Figura 1. Título”, em 10 pt.',
      'Tese UNIFESP: a tabela leva a identificação ACIMA da grade, “Tabela 1. Título”, e a fonte e as notas abaixo, em 10 pt.',
      'A numeração de figuras e tabelas é contínua no documento (Figura 1, Figura 2...), sem reiniciar por seção.',
      'O editor controla layout, paginação, identificação e numeração; não os digite no conteúdo das legendas.',
      'As referências seguem o estilo Vancouver (ICMJE), numeradas na ordem de citação; cite obras da lista fornecida.',
    ].join('\n');
  }
  if (perfil === 'usp-ifsc' || perfil === 'usp-ifsc-en') {
    const ingles = perfil === 'usp-ifsc-en';
    return [
      `USP IFSC: capa, folha de rosto, ficha catalográfica, errata, folha de aprovação, resumo/abstract, listas e sumário vivem no bloco pretextuais-usp-ifsc${ingles ? ' — e neste template o ABSTRACT vem antes do resumo' : ''}.`,
      'USP IFSC: a natureza do trabalho e o preâmbulo da folha de rosto saem dos campos preambulo, area, opcao, tipoTrabalho e tituloObtido do bloco; não escreva essa composição no corpo do texto.',
      'USP IFSC: a figura leva a identificação ACIMA da ilustração, "Figura 1 – Título", e a fonte logo abaixo dela.',
      'USP IFSC: a tabela leva a identificação ACIMA da grade, "Tabela 1 – Título", e a fonte abaixo.',
      'A numeração de figuras e tabelas é contínua no documento (Figura 1, Figura 2...), sem reiniciar por seção.',
      'O editor controla layout, paginação, identificação e numeração; não os digite no conteúdo das legendas.',
      'As referências seguem o sistema NUMÉRICO da ABNT (a classe carrega "abntex2-num-USPSC"), numeradas na ordem de citação; cite obras da lista fornecida.',
      'USP IFSC: o apêndice e o anexo são identificados por LETRA maiúscula ("APÊNDICE A – Título") e aceitam qualquer bloco dentro, com d._posTextual apontando para o bloco pretextuais-usp-ifsc.',
    ].join('\n');
  }
  if (perfil === 'artbook') {
    return [
      'Artbook: escreva conteúdo para um livro em duas colunas; o editor controla colunas, páginas e apresentação.',
      'Preencha a legenda no campo do bloco de figura ou tabela; não digite rótulos ou numeração automáticos.',
      'Preserve o crédito e cite as fontes usadas; não invente imagens nem referências.',
      CITACAO_AUTORAL_RESUMO,
      REGRAS_FOLHA_E_LACUNAS_DO_PACOTE,
    ].join('\n');
  }
  if (perfil === 'pagina-limpa') {
    return [
      'Página limpa (uma coluna): folha A4 sem capa, sumário ou pré-textuais — nada é obrigatório.',
      'Escreva o conteúdo em blocos comuns (parágrafo, lista, tabela, figura, código); a numeração de figuras/tabelas é automática.',
      'Não crie bloco pretextuais-*: este template não gera folhas pré-textuais.',
      CITACAO_AUTORAL_RESUMO,
      REGRAS_FOLHA_E_LACUNAS_DO_PACOTE,
    ].join('\n');
  }
  if (perfil === 'rose-editorial-a4' || perfil === 'rose-editorial-14x21') {
    return [
      `Livro Editorial em ${perfil === 'rose-editorial-a4' ? 'A4 com fluxo entre duas colunas' : '14 × 21 cm com uma coluna'}.`,
      'Preserve os IDs dos capítulos referenciados por destinoSumario. O editor calcula os fólios.',
      'A largura das figuras é relativa à coluna. Mantenha a legenda e o crédito junto à imagem.',
    ].join('\n');
  }
  if (perfil === 'pagina-duas-colunas') {
    return [
      'Página limpa (duas colunas iguais): folha A4 sem capa, sumário ou pré-textuais.',
      'Cada bloco pode ir para uma coluna: "coluna":"texto" (esquerda) ou "coluna":"nota" (direita); sem o campo, vai para a esquerda.',
      'As duas colunas têm a mesma largura (83,5 mm) — o conteúdo de uma não continua na outra.',
      'Não crie bloco pretextuais-*: este template não gera folhas pré-textuais.',
      CITACAO_AUTORAL_RESUMO,
      REGRAS_FOLHA_E_LACUNAS_DO_PACOTE,
    ].join('\n');
  }
  if (perfil === 'nuwell-report') {
    return [
      'Nuwell-Report: relatório técnico / white paper ilustrado em A4 (uma coluna, margens 24/25 mm, paleta mar #006C65, tinta #163447 e fundo #ECF5F3).',
      'Use capítulos, seções, parágrafos, figuras (inclusive figuras compostas com subfiguras no fluxo do texto), tabelas, equações e citações/destaques.',
      'Não crie bloco pretextuais-*: este template autoral não exige folhas pré-textuais institucionais.',
      CITACAO_AUTORAL_RESUMO,
      REGRAS_FOLHA_E_LACUNAS_DO_PACOTE,
    ].join('\n');
  }
  return `Perfil ${perfil}: preserve o perfil atual e não invente regras de apresentação.`;
}

function descreverReferencias(referencias: readonly BlocoPacote[]): string {
  if (!referencias.length) return 'Nenhuma referência cadastrada.';
  return referencias.map(({ dados }) => {
    const chave = texto(dados.chave) || '(sem chave)';
    const autor = texto(dados.autor) || '(autor ausente)';
    const ano = texto(dados.ano) || '(ano ausente)';
    const titulo = texto(dados.titulo) || '(título ausente)';
    return `- ${chave} | ${autor} | ${ano} | ${titulo}`;
  }).join('\n');
}

function serializarBlocoLegivel(bloco: BlocoPacote): string {
  const registro = {
    id: bloco.id,
    tipo: bloco.tipo,
    dados: bloco.dados,
    ...(bloco.coluna !== undefined ? { coluna: bloco.coluna } : {}),
  };
  return JSON.stringify(registro);
}

function texto(valor: unknown): string {
  return String(valor ?? '').trim();
}
