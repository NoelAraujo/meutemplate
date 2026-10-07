// ============================================================================
// CATÁLOGO DE CURSOS E PROGRAMAS POR TEMPLATE — com a PROCEDÊNCIA de cada lista.
//
// Cada template acadêmico tem um campo em que o autor nomeia o CURSO (na
// graduação) ou o PROGRAMA/ÁREA (na pós). Este módulo é a fonte única dessas
// listas: o menu que aparece no campo (`ui/comodidades-campos.mts`) e o seletor
// do inspetor leem daqui, pelo par (perfil do documento, campo do bloco).
//
// POR QUE A PROCEDÊNCIA MORA AQUI, ao lado da lista:
// curso e programa ABREM E FECHAM, mudam de nome e mudam de campus. Uma lista
// sem data e sem link envelhece em silêncio — o autor escolhe no menu um curso
// que a instituição extinguiu e o trabalho sai errado sem ninguém perceber. Por
// isso cada catálogo carrega `fonte.url` (a página OFICIAL que lista aquilo),
// `fonte.verificadoEm` (a data da última conferência HUMANA contra essa página)
// e uma `nota` dizendo o que muda e o que NÃO entrou na lista.
//
// ISTO É REGISTRO NOSSO, NÃO TELA: nada de `fonte`, `nota`, `unidade` ou
// `cidade` é exibido ao autor do trabalho. O menu mostra só o título e os itens;
// o resto existe para quem mantém o produto ler no código (e em
// `docs/arquitetura/CURSOS-E-PROGRAMAS.md`) quando e contra o quê a lista foi
// conferida.
//
// AO REVER UMA LISTA: confira na fonte, atualize `itens`/`verificadoEm` e
// registre o mesmo em `docs/arquitetura/CURSOS-E-PROGRAMAS.md` — o teste
// `perfis/cursos.test.mjs` cobra a coerência entre o código e o documento.
import { CIDADES_UNIP, CURSOS_UNIP_POR_CIDADE } from './cursos-unip-localidades.mts';
//
// O QUE ESTÁ CONFERIDO (2026-10-06) E O QUE NÃO ESTÁ: cada `nota` diz. As
// dúvidas conhecidas: (a) as áreas de concentração de vários programas da
// UNIFESP são renderizadas por JavaScript e não puderam ser lidas; (b) o número
// de programas do ITA oscila entre "cinco" e "seis" nas próprias páginas; (c) a
// lista da UNIP muda a cada processo seletivo e não foi comparada item a item.
// ============================================================================

export interface FonteDeCursos {
  /** URL da página OFICIAL que lista os cursos/programas. */
  readonly url: string;
  /** Data (AAAA-MM-DD) da última conferência humana contra essa página. */
  readonly verificadoEm: string;
  /** O que muda, o que NÃO entrou na lista, e o que ainda não foi confirmado. */
  readonly nota: string;
}

/**
 * O filtro em CASCATA de um catálogo: quando outro campo do bloco já tem valor,
 * só os itens daquele valor aparecem.
 *
 * Exemplo real: na UNIFESP quem escolhe **São José dos Campos** não quer ver os
 * programas da Escola Paulista de Medicina no meio da lista. O `campo` diz quem
 * manda (hoje sempre `cidade`) e `porValor` diz quais itens existem em cada
 * valor dele.
 *
 * Um item que não aparece em NENHUMA lista de `porValor` é considerado
 * desconhecido e continua visível em qualquer valor — a regra é NUNCA esconder
 * uma opção que pode ser válida; o que não foi mapeado ainda não filtra.
 */
export interface FiltroDeCatalogo {
  readonly campo: string;
  readonly porValor: Readonly<Record<string, readonly string[]>>;
  /** Se falso, itens sem nenhuma cidade mapeada também ficam ocultos. */
  readonly manterItensSemMapa?: boolean;
}

export interface CatalogoDeCursos {
  /** Título do menu suspenso. */
  readonly titulo: string;
  readonly instituicao: string;
  /** Unidade, campus ou escola — o que distingue dois cursos de mesmo nome. */
  readonly unidade: string;
  /** Cidade (ou cidades, quando o campo é justamente o que escolhe o campus). */
  readonly cidade: string;
  readonly nivel: 'graduação' | 'pós-graduação';
  /** Os nomes EXATOS como a instituição os escreve (é o que sai impresso). */
  readonly itens: readonly string[];
  /** O filtro em cascata, quando o catálogo depende de outro campo. */
  readonly filtro?: FiltroDeCatalogo;
  readonly fonte: FonteDeCursos;
}

/**
 * Os itens que o menu deve mostrar, dado o valor atual do campo que filtra.
 *
 * Sem filtro, ou com o campo vazio, ou com um valor que o catálogo não conhece:
 * devolve a lista INTEIRA. Com valor conhecido: devolve os itens daquele valor
 * mais os que não estão mapeados em nenhum (os "desconhecidos"), na ordem
 * canônica de `itens` — o menu não pode reordenar a cada troca de cidade.
 */
export function itensVisiveis(catalogo: CatalogoDeCursos, valorDoFiltro: unknown): readonly string[] {
  const filtro = catalogo.filtro;
  if (!filtro) return catalogo.itens;
  const valor = String(valorDoFiltro ?? '').trim();
  const normalizar = (texto: string): string => texto.normalize('NFD')
    .replace(/[\u0300-\u036f]/gu, '').trim().replace(/\s+/gu, ' ').toLocaleLowerCase('pt-BR');
  const chave = valor
    ? Object.keys(filtro.porValor).find((item) => normalizar(item) === normalizar(valor))
    : undefined;
  const daqueleValor = chave ? filtro.porValor[chave] : undefined;
  if (!daqueleValor) return catalogo.itens;
  const mapeados = new Set(Object.values(filtro.porValor).flat());
  const permitidos = new Set(daqueleValor);
  return catalogo.itens.filter((item) => permitidos.has(item)
    || (filtro.manterItensSemMapa !== false && !mapeados.has(item)));
}

// ---------------------------------------------------------------------------
// UNIP — graduação
// ---------------------------------------------------------------------------

/**
 * Cursos de graduação da UNIP. A UNIP é uma REDE NACIONAL: o mesmo curso não
 * existe em todas as localidades, e a página oficial separa "Curso Superior
 * Tradicional" de "Curso Superior de Tecnologia" (os dois sob "Graduação").
 */
const CURSOS_UNIP: readonly string[] = [
  'Administração',
  'Análise e Desenvolvimento de Sistemas',
  'Arquitetura e Urbanismo',
  'Artes Visuais',
  'Automação Industrial',
  'Biomedicina',
  'Ciência da Computação',
  'Ciências Biológicas (Bacharelado)',
  'Ciências Biológicas (Licenciatura)',
  'Ciências Contábeis',
  'Ciências Econômicas',
  'Comércio Exterior',
  'Comunicação Institucional',
  'Design',
  'Design de Interiores',
  'Design de Moda',
  'Design de Produto',
  'Design Gráfico',
  'Direito',
  'Educação Física (Bacharelado)',
  'Educação Física (Licenciatura)',
  'Empreendedorismo',
  'Enfermagem',
  'Engenharia Aeronáutica',
  'Engenharia Agrícola',
  'Engenharia Ambiental',
  'Engenharia Civil',
  'Engenharia da Computação',
  'Engenharia de Controle e Automação (Mecatrônica)',
  'Engenharia de Petróleo',
  'Engenharia de Produção',
  'Engenharia de Produção Mecânica',
  'Engenharia Elétrica (Eletrônica)',
  'Engenharia Elétrica (Eletrotécnica)',
  'Engenharia Mecânica',
  'Estética e Cosmética',
  'Farmácia',
  'Filosofia',
  'Física',
  'Fisioterapia',
  'Fotografia',
  'Gastronomia',
  'Geografia',
  'Gestão Ambiental',
  'Gestão Comercial',
  'Gestão da Produção Industrial',
  'Gestão da Qualidade',
  'Gestão da Tecnologia da Informação',
  'Gestão de Cooperativas',
  'Gestão de Negócios Imobiliários',
  'Gestão de Recursos Humanos',
  'Gestão de Segurança Privada',
  'Gestão de Serviços Jurídicos, Notariais e de Registro',
  'Gestão de Startups e Empreendedorismo Digital',
  'Gestão de Turismo',
  'Gestão do Agronegócio',
  'Gestão Financeira',
  'Gestão Hospitalar',
  'Gestão Portuária',
  'Gestão Pública',
  'História',
  'Jogos Digitais',
  'Jornalismo',
  'Letras (Bacharelado em Língua Portuguesa e Língua Inglesa)',
  'Letras (Bacharelado) Tradutor e Intérprete',
  'Letras (Licenciatura em Língua Portuguesa e Língua Espanhola)',
  'Letras (Licenciatura em Língua Portuguesa e Língua Inglesa)',
  'Letras (Licenciatura em Língua Portuguesa)',
  'Logística',
  'Manutenção Industrial',
  'Marketing',
  'Matemática',
  'Mediação',
  'Medicina',
  'Medicina Veterinária',
  'Mídias Sociais Digitais',
  'Nutrição',
  'Odontologia',
  'Pedagogia',
  'Petróleo e Gás',
  'Processos Gerenciais',
  'Produção Audiovisual',
  'Propaganda e Marketing',
  'Psicologia',
  'Publicidade e Propaganda',
  'Química',
  'Radiologia',
  'Redes de Computadores',
  'Relações Internacionais',
  'Secretariado',
  'Secretariado Executivo',
  'Segurança da Informação',
  'Segurança do Trabalho',
  'Serviço Social',
  'Sistemas de Informação',
  'Sistemas Embarcados',
  'Sociologia',
  'Turismo',
].sort((a, b) => a.localeCompare(b, 'pt-BR'));

// ---------------------------------------------------------------------------
// ITA — graduação e pós-graduação
// ---------------------------------------------------------------------------

/**
 * Cursos de graduação do ITA. A lista anterior tinha SEIS e estava incompleta:
 * faltavam Engenharia de Energia e Engenharia de Sistemas (conferido em
 * 2026-10-06 na página oficial). O "Curso Fundamental" (os dois primeiros anos)
 * e os Programas de Formação Complementar (PFC) NÃO entram: não são curso de
 * graduação concluído.
 */
const CURSOS_ITA_GRADUACAO: readonly string[] = [
  'Curso de Engenharia Aeronáutica',
  'Curso de Engenharia Aeroespacial',
  'Curso de Engenharia Civil-Aeronáutica',
  'Curso de Engenharia de Computação',
  'Curso de Engenharia de Energia',
  'Curso de Engenharia de Sistemas',
  'Curso de Engenharia Eletrônica',
  'Curso de Engenharia Mecânica-Aeronáutica',
];

/** Programas de pós-graduação do ITA, como o instituto os nomeia. */
const PROGRAMAS_ITA_POS: readonly string[] = [
  'Pós-Graduação em Engenharia Aeronáutica e Mecânica (PG/EAM)',
  'Pós-Graduação em Engenharia Eletrônica e Computação (PG/EEC)',
  'Pós-Graduação em Engenharia de Infraestrutura Aeronáutica (PG/EIA)',
  'Pós-Graduação em Ciências e Tecnologias Espaciais (PG/CTE)',
  'Pós-Graduação em Física (PG/FIS)',
  'Pós-Graduação em Pesquisa Operacional (PG/PO)',
];

// ---------------------------------------------------------------------------
// USP IFSC — pós-graduação
// ---------------------------------------------------------------------------

/**
 * O Programa de Pós-Graduação em Física do IFSC tem TRÊS áreas de concentração
 * desde 2019 (conferido em 2026-10-06). O Pacote USPSC 3.2, que este template
 * reproduz, ainda carrega os nomes ANTERIORES (Física Aplicada e Física Básica)
 * e as antigas "opções" — por isso os dois catálogos abaixo são separados e as
 * notas explicam a diferença: mudar o nome da área muda o que sai impresso.
 */
const AREAS_IFSC: readonly string[] = [
  'Física Teórica e Experimental',
  'Física Biomolecular',
  'Física Computacional',
];

/** As "opções" que existiram até 2019 e que o Pacote USPSC 3.2 ainda imprime. */
const OPCOES_IFSC_HISTORICAS: readonly string[] = [
  'Física Computacional',
  'Física Biomolecular',
];

/** As cidades de campus da UNIFESP, para o campo `cidade` do template. */
const CIDADES_UNIFESP: readonly string[] = [
  'São Paulo',
  'Guarulhos',
  'Osasco',
  'Diadema',
  'São José dos Campos',
  'Santos',
];

/** As unidades da UNIFESP (o campo `unidade` sai impresso na folha). */
const UNIDADES_UNIFESP: readonly string[] = [
  'Escola Paulista de Medicina',
  'Escola Paulista de Enfermagem',
  'Instituto das Cidades',
  'Escola de Filosofia, Letras e Ciências Humanas',
  'Escola Paulista de Política, Economia e Negócios',
  'Instituto de Ciências Ambientais, Químicas e Farmacêuticas',
  'Instituto de Ciência e Tecnologia',
  'Instituto de Saúde e Sociedade',
  'Instituto do Mar',
];

/**
 * Os programas de pós-graduação da UNIFESP. A lista é a UNIÃO de duas fontes
 * oficiais, porque nenhuma sozinha cobre tudo:
 *
 *   - o índice `https://ppg.unifesp.br/` (título de cada programa), que é o
 *     canônico e a origem da maioria dos nomes;
 *   - o mapa "Os sete campi" da Apresentação Institucional 2024, que lista
 *     programas que o índice não expõe com nome legível.
 *
 * Onde o índice mostra "PPG em X", a sigla foi ABERTA para "Programa de
 * Pós-Graduação em X", que é a forma que a folha de rosto espera.
 *
 * NÃO entraram os que só aparecem pela sigla (PPG DCH, PPG-DDI, PPG DMIP, PPG
 * PECMA, PPG Guarulhos): sigla na capa é pior do que a pessoa digitar o nome. A
 * nota da fonte diz onde encontrá-los.
 */
const PROGRAMAS_UNIFESP: readonly string[] = [
  'Programa de Pós-Graduação em Administração Pública em Rede (PROFIAP)',
  'Programa de Pós-Graduação em Análise Ambiental Integrada',
  'Programa de Pós-Graduação em Biodiversidade e Ecologia Marinha e Costeira',
  'Programa de Pós-Graduação em Biologia Molecular',
  'Programa de Pós-Graduação em Bioprodutos e Bioprocessos',
  'Programa de Pós-Graduação em Biotecnologia (PPG-BT Interunidades)',
  'Programa de Pós-Graduação em Cardiologia',
  'Programa de Pós-Graduação em Ciência Cirúrgica Interdisciplinar',
  'Programa de Pós-Graduação em Ciência da Computação',
  'Programa de Pós-Graduação em Ciência e Tecnologia da Sustentabilidade',
  'Programa de Pós-Graduação em Ciências da Saúde Aplicadas à Reumatologia',
  'Programa de Pós-Graduação em Ciências do Movimento Humano e Reabilitação',
  'Programa de Pós-Graduação em Ciências Farmacêuticas',
  'Programa de Pós-Graduação em Ciências Sociais',
  'Programa de Pós-Graduação em Cirurgia Translacional',
  'Programa de Pós-Graduação em Economia e Desenvolvimento',
  'Programa de Pós-Graduação em Educação',
  'Programa de Pós-Graduação em Educação e Saúde na Infância e Adolescência',
  'Programa de Pós-Graduação em Endocrinologia',
  'Programa de Pós-Graduação em Enfermagem',
  'Programa de Pós-Graduação em Engenharia Biomédica',
  'Programa de Pós-Graduação em Engenharia e Ciência de Materiais',
  'Programa de Pós-Graduação em Engenharia Química',
  'Programa de Pós-Graduação em Farmacologia',
  'Programa de Pós-Graduação em Filosofia',
  'Programa de Pós-Graduação em Física',
  'Programa de Pós-Graduação em Gastroenterologia',
  'Programa de Pós-Graduação em História da Arte',
  'Programa de Pós-Graduação em Inovação Tecnológica',
  'Programa de Pós-Graduação em Letras',
  'Programa de Pós-Graduação em Matemática Pura e Aplicada',
  'Programa de Pós-Graduação em Medicina (Otorrinolaringologia)',
  'Programa de Pós-Graduação em Medicina Esportiva',
  'Programa de Pós-Graduação em Medicina Translacional',
  'Programa de Pós-Graduação em Nefrologia',
  'Programa de Pós-Graduação em Neurologia e Neurociências',
  'Programa de Pós-Graduação em Nutrição',
  'Programa de Pós-Graduação em Obstetrícia',
  'Programa de Pós-Graduação em Patologia',
  'Programa de Pós-Graduação em Pediatria e Ciências Aplicadas à Pediatria',
  'Programa de Pós-Graduação em Pesquisa Operacional (ITA–UNIFESP)',
  'Programa de Pós-Graduação em Pneumologia',
  'Programa de Pós-Graduação em Psicobiologia',
  'Programa de Pós-Graduação em Radiologia',
  'Programa de Pós-Graduação em Regeneração Tecidual',
  'Programa de Pós-Graduação em Saúde Baseada em Evidências',
  'Programa de Pós-Graduação em Saúde Coletiva',
  'Programa de Pós-Graduação em Saúde da Família',
  'Programa de Pós-Graduação em Serviço Social e Políticas Sociais',
  'Programa de Pós-Graduação em Urologia',
  'Programa Interdisciplinar em Ciência e Tecnologia do Mar',
  'Programa Interdisciplinar em Ciências da Saúde',
  'Mestrado Profissional em Educação Inclusiva (PROFEI)',
  'Mestrado Profissional em Ensino de História (PROFHISTÓRIA)',
  'Mestrado Profissional em Ensino em Ciências da Saúde',
  'Mestrado Profissional em Matemática em Rede Nacional (PROFMAT)',
].sort((a, b) => a.localeCompare(b, 'pt-BR'));

/**
 * Em que cidade cada programa da UNIFESP funciona — o que faz o menu do campo
 * `programa` mostrar só os da cidade já escolhida.
 *
 * BASE: as páginas de cada programa (a seção "Áreas de concentração confirmadas"
 * da conferência diz o campus de cada um) e o mapa "Os sete campi" da
 * Apresentação Institucional 2024. Os programas CLÍNICOS são da Escola Paulista
 * de Medicina, em São Paulo — é o bloco que o índice agrupa sob a EPM.
 *
 * O que NÃO está aqui aparece em qualquer cidade de propósito: a regra é nunca
 * esconder uma opção que pode ser válida, e um programa que ainda não foi
 * mapeado (hoje só o PPG Física) continua alcançável.
 */
const PROGRAMAS_POR_CIDADE: Readonly<Record<string, readonly string[]>> = Object.freeze({
  'São Paulo': Object.freeze([
    'Programa de Pós-Graduação em Biologia Molecular',
    'Programa de Pós-Graduação em Cardiologia',
    'Programa de Pós-Graduação em Ciência Cirúrgica Interdisciplinar',
    'Programa de Pós-Graduação em Ciências da Saúde Aplicadas à Reumatologia',
    'Programa de Pós-Graduação em Cirurgia Translacional',
    'Programa de Pós-Graduação em Endocrinologia',
    'Programa de Pós-Graduação em Enfermagem',
    'Programa de Pós-Graduação em Farmacologia',
    'Programa de Pós-Graduação em Gastroenterologia',
    'Programa de Pós-Graduação em Medicina (Otorrinolaringologia)',
    'Programa de Pós-Graduação em Medicina Esportiva',
    'Programa de Pós-Graduação em Medicina Translacional',
    'Programa de Pós-Graduação em Nefrologia',
    'Programa de Pós-Graduação em Neurologia e Neurociências',
    'Programa de Pós-Graduação em Nutrição',
    'Programa de Pós-Graduação em Obstetrícia',
    'Programa de Pós-Graduação em Patologia',
    'Programa de Pós-Graduação em Pediatria e Ciências Aplicadas à Pediatria',
    'Programa de Pós-Graduação em Pneumologia',
    'Programa de Pós-Graduação em Psicobiologia',
    'Programa de Pós-Graduação em Radiologia',
    'Programa de Pós-Graduação em Regeneração Tecidual',
    'Programa de Pós-Graduação em Saúde Baseada em Evidências',
    'Programa de Pós-Graduação em Saúde Coletiva',
    'Programa de Pós-Graduação em Urologia',
    'Mestrado Profissional em Educação Inclusiva (PROFEI)',
    'Mestrado Profissional em Ensino em Ciências da Saúde',
  ]),
  Guarulhos: Object.freeze([
    'Programa de Pós-Graduação em Ciências Sociais',
    'Programa de Pós-Graduação em Educação',
    'Programa de Pós-Graduação em Educação e Saúde na Infância e Adolescência',
    'Programa de Pós-Graduação em Filosofia',
    'Programa de Pós-Graduação em História da Arte',
    'Programa de Pós-Graduação em Letras',
    'Mestrado Profissional em Ensino de História (PROFHISTÓRIA)',
  ]),
  Osasco: Object.freeze([
    'Programa de Pós-Graduação em Administração Pública em Rede (PROFIAP)',
    'Programa de Pós-Graduação em Economia e Desenvolvimento',
  ]),
  Diadema: Object.freeze([
    'Programa de Pós-Graduação em Análise Ambiental Integrada',
    'Programa de Pós-Graduação em Ciência e Tecnologia da Sustentabilidade',
    'Programa de Pós-Graduação em Ciências Farmacêuticas',
    'Programa de Pós-Graduação em Engenharia Química',
  ]),
  'São José dos Campos': Object.freeze([
    'Programa de Pós-Graduação em Biotecnologia (PPG-BT Interunidades)',
    'Programa de Pós-Graduação em Ciência da Computação',
    'Programa de Pós-Graduação em Engenharia Biomédica',
    'Programa de Pós-Graduação em Engenharia e Ciência de Materiais',
    'Programa de Pós-Graduação em Inovação Tecnológica',
    'Programa de Pós-Graduação em Matemática Pura e Aplicada',
    'Programa de Pós-Graduação em Pesquisa Operacional (ITA–UNIFESP)',
    'Mestrado Profissional em Matemática em Rede Nacional (PROFMAT)',
  ]),
  Santos: Object.freeze([
    'Programa de Pós-Graduação em Biodiversidade e Ecologia Marinha e Costeira',
    'Programa de Pós-Graduação em Bioprodutos e Bioprocessos',
    'Programa de Pós-Graduação em Ciências do Movimento Humano e Reabilitação',
    'Programa de Pós-Graduação em Saúde da Família',
    'Programa de Pós-Graduação em Serviço Social e Políticas Sociais',
    'Programa Interdisciplinar em Ciência e Tecnologia do Mar',
    'Programa Interdisciplinar em Ciências da Saúde',
  ]),
});

/** As unidades da UNIFESP que ficam em cada cidade (o campo `unidade`). */
const UNIDADES_POR_CIDADE: Readonly<Record<string, readonly string[]>> = Object.freeze({
  // O Instituto das Cidades é da Zona Leste, que é a cidade de São Paulo.
  'São Paulo': Object.freeze([
    'Escola Paulista de Medicina',
    'Escola Paulista de Enfermagem',
    'Instituto das Cidades',
  ]),
  Guarulhos: Object.freeze(['Escola de Filosofia, Letras e Ciências Humanas']),
  Osasco: Object.freeze(['Escola Paulista de Política, Economia e Negócios']),
  Diadema: Object.freeze(['Instituto de Ciências Ambientais, Químicas e Farmacêuticas']),
  'São José dos Campos': Object.freeze(['Instituto de Ciência e Tecnologia']),
  Santos: Object.freeze(['Instituto de Saúde e Sociedade', 'Instituto do Mar']),
});

// ---------------------------------------------------------------------------
// A tabela: perfil do documento -> campo do bloco -> catálogo
// ---------------------------------------------------------------------------

/** Atalho para não repetir instituição/unidade/cidade em cada campo. */
const unifesp = (extra: {
  titulo: string; unidade: string; cidade: string; itens: readonly string[];
  nota: string; porCidade?: Readonly<Record<string, readonly string[]>>;
}): CatalogoDeCursos => Object.freeze({
  titulo: extra.titulo,
  instituicao: 'Universidade Federal de São Paulo (UNIFESP)',
  unidade: extra.unidade,
  cidade: extra.cidade,
  nivel: 'pós-graduação',
  itens: extra.itens,
  // A UNIFESP tem campus em seis cidades e o MESMO campo de estudo pode existir
  // em mais de uma; escolher a cidade estreita a lista.
  ...(extra.porCidade ? { filtro: Object.freeze({ campo: 'cidade', porValor: extra.porCidade }) } : {}),
  fonte: Object.freeze({
    url: 'https://ppg.unifesp.br/',
    verificadoEm: '2026-10-06',
    nota: extra.nota,
  }),
});

/** Atalho para os catálogos de graduação e localidades da rede UNIP. */
const unip = (extra: {
  titulo: string; unidade: string; cidade: string; itens: readonly string[];
  nota: string; porCidade?: Readonly<Record<string, readonly string[]>>;
}): CatalogoDeCursos => Object.freeze({
  titulo: extra.titulo,
  instituicao: 'Universidade Paulista (UNIP)',
  unidade: extra.unidade,
  cidade: extra.cidade,
  nivel: 'graduação',
  itens: extra.itens,
  ...(extra.porCidade ? { filtro: Object.freeze({ campo: 'cidade', porValor: extra.porCidade }) } : {}),
  fonte: Object.freeze({
    url: 'https://www.unip.br/cursos/graduacao/index.aspx',
    verificadoEm: '2026-10-06',
    nota: extra.nota,
  }),
});

/**
 * Os catálogos da USP, compartilhados pelos dois templates dela (o bloco
 * pré-textual é o mesmo; o que muda é a língua).
 */
const CATALOGOS_USP: Readonly<Record<string, CatalogoDeCursos>> = Object.freeze({

    area: Object.freeze({
      titulo: 'Áreas de concentração · Pós-Graduação em Física (IFSC/USP)',
      instituicao: 'Universidade de São Paulo (USP)',
      unidade: 'Instituto de Física de São Carlos (IFSC)',
      cidade: 'São Carlos',
      nivel: 'pós-graduação',
      itens: AREAS_IFSC,
      fonte: Object.freeze({
        url: 'https://www4.ifsc.usp.br/pos/apresentacao-do-programa/',
        verificadoEm: '2026-10-06',
        nota: 'São TRÊS áreas desde 2019 (o ingresso é por área). O Pacote USPSC 3.2, que este template reproduz, '
          + 'ainda traz os nomes ANTERIORES — Física Aplicada e Física Básica —, que não são mais áreas do programa; '
          + 'um projeto que siga o modelo do pacote pode precisar deles.',
      }),
    }),
    opcao: Object.freeze({
      titulo: 'Opções (nomes usados até 2019) · IFSC/USP',
      instituicao: 'Universidade de São Paulo (USP)',
      unidade: 'Instituto de Física de São Carlos (IFSC)',
      cidade: 'São Carlos',
      nivel: 'pós-graduação',
      itens: OPCOES_IFSC_HISTORICAS,
      fonte: Object.freeze({
        url: 'https://www4.ifsc.usp.br/pos/apresentacao-do-programa/',
        verificadoEm: '2026-10-06',
        nota: 'O programa NÃO tem mais "opções": desde 2019 elas viraram ÁREAS de concentração. Esta lista existe '
          + 'porque o Pacote USPSC 3.2 ainda tem o comando \\opcao e o modelo o imprime. Se o seu projeto não vem do '
          + 'pacote, deixe o campo vazio.',
      }),
    }),
    unidade: Object.freeze({
      titulo: 'Unidade · IFSC/USP',
      instituicao: 'Universidade de São Paulo (USP)',
      unidade: 'Instituto de Física de São Carlos (IFSC)',
      cidade: 'São Carlos',
      nivel: 'pós-graduação',
      itens: Object.freeze(['Instituto de Física de São Carlos']),
      fonte: Object.freeze({
        url: 'https://www4.ifsc.usp.br/pos/',
        verificadoEm: '2026-10-06',
        nota: 'O template é o do IFSC e tem campus único em São Carlos; a lista tem um item para fixar a grafia '
          + 'oficial da unidade na ficha catalográfica.',
      }),
    }),
});

const CATALOGOS: Readonly<Record<string, Readonly<Record<string, CatalogoDeCursos>>>> = Object.freeze({
  'tcc-unip': Object.freeze({
    cidade: unip({
      titulo: 'Cidades com campus ou polo · UNIP',
      unidade: 'Campi e polos da UNIP',
      cidade: 'várias cidades no Brasil',
      itens: CIDADES_UNIP,
      nota: 'Cidades obtidas pela API oficial usada no filtro da página de graduação; nomes iguais em estados diferentes '
        + 'foram reunidos. A relação cidade × curso é um retrato das ofertas retornadas em 2026-10-06.',
    }),
    curso: unip({
      titulo: 'Cursos de graduação · UNIP',
      unidade: 'Campi e polos da UNIP',
      cidade: 'campi e polos em várias cidades',
      itens: CURSOS_UNIP,
      porCidade: CURSOS_UNIP_POR_CIDADE,
      nota: 'A página separa cursos tradicionais e de tecnologia. O mapa usa as ofertas por cidade da API oficial '
        + 'consumida por esta página, somando cursos de todos os campi/polos e modalidades, consultada em 2026-10-06. '
        + 'Cursos sem oferta retornada no snapshot ficam sem cidade mapeada e continuam visíveis para não descartar '
        + 'opções sem confirmação.',
    }),
  }),
  'tg-ita': Object.freeze({
    curso: Object.freeze({
      titulo: 'Cursos de graduação · ITA',
      instituicao: 'Instituto Tecnológico de Aeronáutica (ITA)',
      unidade: 'ITA — campus do DCTA',
      cidade: 'São José dos Campos',
      nivel: 'graduação',
      itens: CURSOS_ITA_GRADUACAO,
      fonte: Object.freeze({
        url: 'https://www.ita.br/grad/cursosdagraduacao',
        verificadoEm: '2026-10-06',
        nota: 'Não entram o "Curso Fundamental" (os dois primeiros anos, sem diploma de engenheiro) nem os Programas '
          + 'de Formação Complementar (PFC-F, PFC-I, PFC-B, PFC-C, PFC-D), que são certificações. O campus é único.',
      }),
    }),
  }),
  'tese-ita': Object.freeze({
    curso: Object.freeze({
      titulo: 'Programas de pós-graduação · ITA',
      instituicao: 'Instituto Tecnológico de Aeronáutica (ITA)',
      unidade: 'ITA — campus do DCTA',
      cidade: 'São José dos Campos',
      nivel: 'pós-graduação',
      itens: PROGRAMAS_ITA_POS,
      fonte: Object.freeze({
        url: 'https://www.ita.br/posgrad',
        verificadoEm: '2026-10-06',
        nota: 'As páginas de mestrado e doutorado falam em "cinco programas" e o índice lista SEIS (o PG/PO é em '
          + 'associação com a UNIFESP) — a contagem NÃO está confirmada. Não entraram as áreas de concentração do '
          + 'PG/EIA (a página não as expõe) nem os mestrados profissionais (MP-Safety, MP-Comp, MP-PROFNIT).',
      }),
    }),
  }),
  // Os DOIS templates da USP (português e inglês) compartilham o bloco
  // pré-textual e, por isso, os MESMOS catálogos: o layout é um só.
  'usp-ifsc': CATALOGOS_USP,
  'usp-ifsc-en': CATALOGOS_USP,
  'tese-unifesp': Object.freeze({
    cidade: unifesp({
      titulo: 'Cidades com campus · UNIFESP',
      unidade: 'UNIFESP',
      cidade: 'várias — a unidade escolhida define a cidade',
      itens: CIDADES_UNIFESP,
      nota: 'São SETE campi: São Paulo (Escola Paulista de Medicina, Escola Paulista de Enfermagem e Reitoria), '
        + 'São Paulo/Zona Leste (Instituto das Cidades, em implementação), Guarulhos, Osasco, Diadema, '
        + 'São José dos Campos e Baixada Santista (Santos). NÃO há campus em Bauru.',
    }),
    unidade: unifesp({
      titulo: 'Unidades e escolas · UNIFESP',
      unidade: 'UNIFESP',
      cidade: 'São Paulo, Guarulhos, Osasco, Diadema, São José dos Campos e Santos',
      itens: UNIDADES_UNIFESP,
      porCidade: UNIDADES_POR_CIDADE,
      nota: 'O mesmo campo de estudo pode existir em mais de um campus. A Escola Paulista de Medicina e a de '
        + 'Enfermagem ficam em São Paulo; a EFLCH em Guarulhos; a EPPEN em Osasco; o ICAQF em Diadema; o ICT em '
        + 'São José dos Campos; o ISS e o IMAR na Baixada Santista.',
    }),
    programa: unifesp({
      titulo: 'Programas de pós-graduação · UNIFESP',
      unidade: 'UNIFESP',
      cidade: 'São Paulo, Guarulhos, Osasco, Diadema, São José dos Campos e Santos',
      itens: PROGRAMAS_UNIFESP,
      porCidade: PROGRAMAS_POR_CIDADE,
      nota: 'A lista é a UNIÃO do índice https://ppg.unifesp.br/ com o mapa "Os sete campi" da Apresentação '
        + 'Institucional 2024 (as colunas de graduação e pós do PDF se embaralham na extração, então o CAMPUS de '
        + 'cada programa deve ser conferido na página do próprio programa). Vários programas expõem o nome só pela '
        + 'sigla (PPG DCH, PPG-DDI, PPG DMIP, PPG PECMA, PPG Guarulhos) e ficaram FORA do menu: confira o índice e '
        + 'digite o nome nesses casos. As áreas de concentração de boa parte dos programas são renderizadas por '
        + 'JavaScript e NÃO foram confirmadas; não existe PPG de História nem de "Ciências Ambientais" (o de Diadema '
        + 'é Análise Ambiental Integrada).',
    }),
  }),
});

/**
 * O valor atual do campo que FILTRA o catálogo (na UNIFESP, a cidade), lido dos
 * dados do bloco pré-textual. Vazio quando o catálogo não tem filtro ou quando o
 * campo ainda não foi preenchido — e aí o menu sai inteiro.
 *
 * Mora aqui, e não na tela, porque é a MESMA leitura que o menu e o inspetor
 * fazem: duas cópias divergiriam.
 */
export function valorDoFiltro(catalogo: CatalogoDeCursos, dados: Record<string, unknown> | undefined): string {
  const campo = catalogo.filtro?.campo;
  if (!campo) return '';
  return String(dados?.[campo] ?? '');
}

/** O catálogo do campo naquele perfil, ou `null` quando o campo não tem lista. */
export function catalogoDeCurso(perfil: unknown, campo: unknown): CatalogoDeCursos | null {
  const doPerfil = CATALOGOS[String(perfil ?? '')];
  if (!doPerfil) return null;
  return doPerfil[String(campo ?? '')] ?? null;
}

/** Todos os catálogos de um perfil (para o inspetor montar os seletores). */
export function catalogosDoPerfil(perfil: unknown): Array<{ campo: string; catalogo: CatalogoDeCursos }> {
  const doPerfil = CATALOGOS[String(perfil ?? '')];
  if (!doPerfil) return [];
  return Object.entries(doPerfil).map(([campo, catalogo]) => ({ campo, catalogo }));
}

/** Todos os catálogos — a matéria-prima do registro em `docs/`. */
export function todosOsCatalogos(): Array<{ perfil: string; campo: string; catalogo: CatalogoDeCursos }> {
  return Object.entries(CATALOGOS).flatMap(([perfil, campos]) =>
    Object.entries(campos).map(([campo, catalogo]) => ({ perfil, campo, catalogo })));
}
