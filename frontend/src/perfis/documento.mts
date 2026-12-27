// Catálogo puro de apresentações documentais. Para incluir outra faculdade,
// registre um perfil e seus CSS; o seletor e a persistência leem este catálogo.
import { pacoteDoPerfil } from './exportacao-latex.mts';

export const PERFIL_PADRAO = 'artbook';
export const VERSAO_PERFIL = 1;

/** Agrupamento usado quando o perfil não declara o seu. */
export const GRUPO_PADRAO = 'Geral';
/** O grupo dos templates autorais — os donos da classe `artbook.cls`. */
export const GRUPO_AUTORAL = 'Autoral';

export type ComposicaoDePerfil = 'duas-colunas' | 'uma-coluna' | 'poster';
export type FamiliaDePerfil = 'documento' | 'poster';

/**
 * Identidade visual de um grupo (instituição), usada nos cartões do seletor.
 *
 * `logo` é o ARQUIVO DO LOGO OFICIAL da instituição, guardado em
 * `frontend/imagens/instituicoes/` (baixado do site/manual de marca de cada
 * uma; ver `frontend/imagens/instituicoes/LEIA-ME.md`, que traz a origem e a
 * licença de cada arquivo). `icone` é o desenho de reserva, um SVG inline para
 * quem não tem logo — como o grupo Autoral, que não é instituição.
 *
 * `fundo` é a superfície em que o logo é desenhado, e NÃO é decoração: o logo
 * oficial do UNIP é amarelo (`#FFED00`), que tem 1,2:1 de contraste sobre o
 * papel claro — ilegível. Sobre o azul institucional dele o mesmo logo fica em
 * 7,2:1. Quem publica um logo claro declara aqui a superfície escura que o
 * torna legível; sem `fundo`, o cartão usa a superfície neutra do tema.
 */
export interface IdentidadeDeGrupo {
  /** Caminho do logo oficial, relativo à raiz do frontend. */
  logo: string | null;
  /** SVG inline de reserva, começando por `<svg`; herda `currentColor`. */
  icone: string;
  /** Cor do grupo (hex), na borda e no selo do cartão. */
  cor: string;
  /** Superfície do logo (hex), quando o logo exige fundo escuro. */
  fundo: string | null;
  /**
   * A cor dominante do logo, quando ele tem cor fixa no arquivo (o do UNIP é
   * amarelo). Serve para CONFERIR o contraste contra `fundo` — ver
   * `contrasteDoLogo` em `ui/seletor-templates.mts` e o teste que barra um logo
   * que não se lê. `null` quando o logo acompanha a cor do grupo (o escudo do
   * ITA é multicolor, o do UNIFESP tem cor própria dentro do PNG).
   */
  logoCor: string | null;
}

/** Um perfil validado do catálogo. */
export interface PerfilDocumento {
  id: string;
  versao: number;
  nome: string;
  /** Instituição ou tipo de trabalho: agrupa os templates na hora de escolher. */
  grupo: string;
  /** Famílias diferentes iniciam projetos separados; só a mesma família converte. */
  familia: FamiliaDePerfil;
  css: readonly string[];
  composicao: ComposicaoDePerfil;
  descricao: string;
  /** Termos extras de busca, além do nome e da descrição. */
  termos: readonly string[];
  /** Cara do grupo a que o perfil pertence. */
  identidade: IdentidadeDeGrupo;
  /**
   * O inspetor oferece a escolha de COLUNA para qualquer bloco, mesmo os que
   * não declaram `trocaColuna` no registry.
   *
   * Existe para as folhas de composição livre ("Página limpa · 2 colunas"): ali
   * as duas colunas são iguais e o autor decide onde cada bloco cai. Nos
   * templates acadêmicos fica desligado — a coluna estreita é de nota lateral,
   * e um parágrafo nela seria erro de composição.
   */
  colunasLivres?: boolean;
  /** Permite trocar a fonte dos trechos; ausente preserva a tipografia do modelo. */
  fontesLivres?: boolean;
}

export type CatalogoDePerfis = readonly PerfilDocumento[];

/** Um perfil ainda não validado, como o catálogo externo o entrega. */
export interface EntradaDePerfil {
  id?: unknown;
  versao?: unknown;
  nome?: unknown;
  grupo?: unknown;
  familia?: unknown;
  css?: unknown;
  composicao?: unknown;
  descricao?: unknown;
  termos?: unknown;
  identidade?: unknown;
  colunasLivres?: unknown;
  fontesLivres?: unknown;
}

/** O resultado de `validarSelecaoPerfil`. */
export type SelecaoPerfil =
  | { ok: true; perfil: PerfilDocumento }
  | { ok: false; perfil: null; erro: string };

/** Cor neutra dos grupos que não declaram identidade. */
const COR_NEUTRA = '#6B6459';

/**
 * Monograma de reserva: a inicial (ou as duas primeiras letras) do grupo num
 * retângulo de cantos arredondados, no espírito dos outros ícones.
 */
function monograma(nome: string): string {
  const iniciais = (nome.match(/[\p{L}\p{N}]/gu) ?? []).slice(0, 2).join('').toUpperCase() || '?';
  const tamanho = iniciais.length > 1 ? 40 : 48;
  return '<svg viewBox="0 0 108 108" aria-hidden="true">'
    + '<rect x="10" y="10" width="88" height="88" rx="18" fill="none" stroke="currentColor" stroke-width="5"/>'
    + `<text x="54" y="72" text-anchor="middle" font-family="'TeX Gyre Heros',Helvetica,Arial,sans-serif"`
    + ` font-size="${tamanho}" font-weight="700" fill="currentColor">${iniciais}</text></svg>`;
}

/**
 * Desenho de reserva de cada grupo: SVG de traço, `currentColor` para a cor vir
 * da identidade (`--grupo-cor`), viewBox 108×108. Só o Autoral usa isto — as
 * faculdades têm logo oficial em `logo`.
 */
const IDENTIDADES_BASE: Record<string, IdentidadeDeGrupo> = {
  // Livro aberto: o Artbook é autoral (feito por nós), não é instituição.
  Autoral: {
    logo: null,
    fundo: null,
    logoCor: null,
    cor: '#C68A1E',
    // O LEQUE DE TRÊS FOLHAS — o mesmo gesto do editor quando empilha as
    // pré-textuais. As duas de trás são a MESMA cor do grupo com véu (`.45` e
    // `.7`), então o desenho acompanha a cor do grupo em vez de cravar três
    // cores: mudar a cor do Autoral renova o símbolo junto. A da frente leva o
    // fundo da PLACA (sempre clara, por legibilidade), e é o que faz a de trás
    // aparecer — sem ele as três se confundiriam.
    icone: '<svg viewBox="0 0 24 24" aria-hidden="true">'
      + '<rect x="7" y="3.5" width="10.5" height="17" rx="1.5" transform="rotate(-16 6 20)"'
      + ' fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" opacity=".45"/>'
      + '<rect x="7" y="3.5" width="10.5" height="17" rx="1.5" transform="rotate(16 18 20)"'
      + ' fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" opacity=".7"/>'
      + '<rect x="6.75" y="3.25" width="10.5" height="17" rx="1.5"'
      + ' fill="var(--grupo-fundo, #fff)" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>'
      + '</svg>',
  },
  // As três faculdades usam o logo OFICIAL (arquivo baixado do site/manual de
  // marca de cada uma; ver frontend/imagens/instituicoes/LEIA-ME.md).
  ITA: { logo: 'imagens/instituicoes/ita.svg', cor: '#1F4E79', fundo: null, logoCor: null, icone: '' },
  // O logo do UNIP é amarelo: só se lê sobre o azul institucional (7,2:1).
  // Sobre o papel claro seriam 1,2:1, ou seja, ilegível.
  UNIP: {
    logo: 'imagens/instituicoes/unip.svg', cor: '#0B4C8C', fundo: '#0B4C8C',
    logoCor: '#FFED00', icone: '',
  },
  UNIFESP: { logo: 'imagens/instituicoes/unifesp.png', cor: '#0B7A4B', fundo: null, logoCor: null, icone: '' },
  // A marca oficial da USP (o símbolo com a sigla), do Wikimedia Commons, em
  // domínio público. Ver `imagens/instituicoes/LEIA-ME.md`, que traz a origem e
  // a licença de cada arquivo. O logo tem cor fixa no arquivo (quase preto), e é
  // ela que o teste de contraste confere contra a placa do cartão.
  USP: {
    logo: 'imagens/instituicoes/usp.svg',
    fundo: null,
    logoCor: '#1b181a',
    cor: '#1B3A6B',
    icone: '',
  },
};

/**
 * A marca do produto na barra: folha única flat azul com dobra e monograma "M"
 * (modelo D8), usada no cabeçalho do editor e no modal de projetos.
 */
export const ICONE_DA_MARCA = '<svg viewBox="0 0 28 28" aria-hidden="true">'
  + '<path d="M7.5 2.5h9.5l5.5 5.5v15a2.5 2.5 0 0 1-2.5 2.5h-12.5A2.5 2.5 0 0 1 5 23V5a2.5 2.5 0 0 1 2.5-2.5Z" fill="#2563EB"/>'
  + '<path d="M17 2.5v4.3a1.2 1.2 0 0 0 1.2 1.2h4.3L17 2.5Z" fill="#93C5FD"/>'
  + '<path d="M9.2 20V11.2h2l2.8 4.4 2.8-4.4h2V20h-2v-5.4l-2.8 4.2-2.8-4.2V20h-2Z" fill="#fff"/>'
  + '</svg>';

const ehComposicao = (valor: unknown): valor is ComposicaoDePerfil =>
  valor === 'duas-colunas' || valor === 'uma-coluna' || valor === 'poster';

const corValida = (valor: unknown): string | null =>
  typeof valor === 'string' && /^#[0-9a-fA-F]{6}$/.test(valor.trim()) ? valor.trim() : null;

/**
 * Valida o caminho de um logo: relativo, dentro de `imagens/`, sem `..` e com
 * extensão de imagem. Um logo com caminho inválido cai no desenho de reserva.
 */
function logoValido(valor: unknown): string | null {
  if (typeof valor !== 'string') return null;
  const caminho = valor.trim();
  return /^imagens\/[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_.-]+)*\.(?:svg|png|webp|jpg|jpeg)$/.test(caminho)
    ? caminho
    : null;
}

/**
 * Valida a identidade de um grupo. Sem identidade declarada (ou com valor
 * inválido), cai no monograma da inicial com a cor neutra — a interface nunca
 * fica sem ícone.
 */
function identidadeDoGrupo(grupo: string, bruta: unknown): IdentidadeDeGrupo {
  const declarada = bruta && typeof bruta === 'object'
    ? bruta as { icone?: unknown; cor?: unknown; logo?: unknown; fundo?: unknown; logoCor?: unknown }
    : null;
  const base = IDENTIDADES_BASE[grupo];
  const cor = corValida(declarada?.cor) ?? base?.cor ?? COR_NEUTRA;
  const logo = declarada && 'logo' in declarada ? logoValido(declarada.logo) : (base?.logo ?? null);
  const fundo = declarada && 'fundo' in declarada
    ? (declarada.fundo == null ? null : corValida(declarada.fundo))
    : (base?.fundo ?? null);
  const logoCor = declarada && 'logoCor' in declarada
    ? (declarada.logoCor == null ? null : corValida(declarada.logoCor))
    : (base?.logoCor ?? null);
  const icone = typeof declarada?.icone === 'string' ? declarada.icone.trim() : (base?.icone ?? '');
  // Um SVG inline sem estes cuidados não entra: é dado do catálogo, mas vai
  // para `innerHTML`.
  const seguro = icone.startsWith('<svg') && !/<script|on\w+\s*=/i.test(icone);
  // Com logo oficial, o desenho de reserva não é usado; sem ele, o grupo precisa
  // de alguma cara, e o monograma é o último recurso.
  return { logo, cor, fundo, logoCor, icone: seguro ? icone : (logo ? '' : monograma(grupo)) };
}

/**
 * Os grupos do catálogo, com identidade e perfis: um grupo entra pelas chaves
 * `grupos` (com a cara dele) e/ou `perfis` (que só apontam o nome do grupo).
 */
const GRUPOS: Array<{ id: string; nome: string; identidade: IdentidadeDeGrupo; perfis: EntradaDePerfil[] }> = [
  {
    id: 'autoral', nome: 'Autoral',
    identidade: IDENTIDADES_BASE.Autoral,
    perfis: [
      {
        id: 'artbook', fontesLivres: true, versao: 1, nome: 'Artbook',
        css: ['css/artbook.css'], composicao: 'duas-colunas',
        descricao: 'Livro em duas colunas independentes.',
        termos: ['livro', 'revista', 'editorial', 'apostila'],
      },
      {
        id: 'rose-editorial-a4', fontesLivres: false, versao: 1, nome: 'Livro Editorial · A4',
        css: ['css/rose-editorial.css'], composicao: 'duas-colunas',
        descricao: 'Duas colunas com fluxo contínuo, texto serifado e espaço para fotos e legendas.',
        termos: ['livro', 'editorial', 'a4', 'figuras', 'ilustrado'],
      },
      {
        id: 'rose-editorial-14x21', fontesLivres: false, versao: 1, nome: 'Livro Editorial · 14 × 21 cm',
        css: ['css/rose-editorial.css', 'css/rose-editorial-14x21.css'], composicao: 'uma-coluna',
        descricao: 'Formato compacto com uma coluna e margens espelhadas para encadernação.',
        termos: ['livro', 'editorial', '14x21', 'a5', 'figuras', 'ilustrado'],
      },
      {
        // Folha em branco, sem nada obrigatório: o usuário insere o que quiser.
        id: 'pagina-limpa', fontesLivres: true, versao: 1, nome: 'Página limpa · 1 coluna',
        css: ['css/academico.css', 'css/pagina-limpa.css'], composicao: 'uma-coluna',
        descricao: 'Folha A4 em branco, uma coluna, sem capa nem sumário: você adiciona o que precisar.',
        termos: ['limpa', 'simples', 'branca', 'a4', 'uma coluna', 'folha', 'anotação', 'resumo'],
      },
      {
        id: 'pagina-duas-colunas', fontesLivres: true, versao: 1, nome: 'Página limpa · 2 colunas',
        css: ['css/academico.css', 'css/pagina-limpa.css'], composicao: 'duas-colunas',
        colunasLivres: true,
        descricao: 'Folha A4 em branco com duas colunas iguais: cada bloco vai para a coluna que você escolher.',
        termos: ['limpa', 'simples', 'branca', 'a4', 'duas colunas', 'jornal', 'ficha', 'exercícios'],
      },
      {
        id: 'nuwell-report', fontesLivres: true, versao: 1, nome: 'Nuwell-Report',
        css: ['css/academico.css', 'css/nuwell-report.css'], composicao: 'uma-coluna',
        descricao: 'Relatório técnico e white paper ilustrado em A4 (1 coluna, paleta mar/tinta/fundo do Nuwell).',
        termos: ['nuwell', 'report', 'relatório', 'whitepaper', 'white paper', 'monografia', 'técnico', 'a4'],
      },
    ],
  },
  {
    id: 'ita', nome: 'ITA',
    identidade: IDENTIDADES_BASE.ITA,
    perfis: [
      {
        id: 'tg-ita', versao: 1, nome: 'TG ITA',
        css: ['css/academico.css', 'css/tg-ita.css'], composicao: 'uma-coluna',
        descricao: 'Trabalho de Graduação no formato visual do modelo do ITA.',
        termos: ['graduação', 'tg', 'ita', 'a4'],
      },
      {
        id: 'tese-ita', versao: 1, nome: 'Tese ITA',
        css: ['css/academico.css', 'css/tese-ita.css'], composicao: 'uma-coluna',
        descricao: 'Dissertação ou tese de pós-graduação no formato da classe ita.cls (Computer Modern, margens 30/20).',
        termos: ['dissertação', 'tese', 'mestrado', 'doutorado', 'pós-graduação', 'ita'],
      },
    ],
  },
  {
    id: 'unip', nome: 'UNIP',
    identidade: IDENTIDADES_BASE.UNIP,
    perfis: [
      {
        id: 'tcc-unip', versao: 1, nome: 'TCC UNIP',
        css: ['css/academico.css', 'css/tcc-unip.css'], composicao: 'uma-coluna',
        descricao: 'Trabalho acadêmico conforme o modelo TCC UNIP.',
        termos: ['tcc', 'unip', 'graduação', 'a4'],
      },
    ],
  },
  {
    id: 'unifesp', nome: 'UNIFESP',
    identidade: IDENTIDADES_BASE.UNIFESP,
    perfis: [
      {
        id: 'tese-unifesp', versao: 1, nome: 'Tese UNIFESP',
        css: ['css/academico.css', 'css/tese-unifesp.css'], composicao: 'uma-coluna',
        descricao: 'Dissertação ou tese conforme as Normas para formatação da Biblioteca UNIFESP (Arial 12, margens 30/20).',
        termos: ['dissertação', 'tese', 'mestrado', 'doutorado', 'pós-graduação', 'unifesp'],
      },
    ],
  },
  {
    id: 'usp', nome: 'USP', identidade: IDENTIDADES_BASE.USP,
    // Dois TEMPLATES, um por língua: o Pacote USPSC entrega o modelo do IFSC em
    // português e em inglês, e o que muda entre eles é o idioma do texto, o
    // estilo de citação numérico de cada língua e a ordem do resumo/abstract —
    // tudo o que o editor precisa saber para gerar as folhas. O layout é o
    // mesmo, então os dois compartilham o CSS.
    perfis: [
      {
        id: 'usp-ifsc', versao: 1, nome: 'USP IFSC (português)',
        css: ['css/academico.css', 'css/usp-ifsc.css'], composicao: 'uma-coluna',
        descricao: 'Dissertação ou tese no modelo do IFSC (Instituto de Física de São Carlos) — Pacote USPSC 3.2, em português.',
        termos: ['usp', 'ifsc', 'são carlos', 'dissertação', 'tese', 'mestrado', 'doutorado', 'pós-graduação', 'abntex2'],
      },
      {
        id: 'usp-ifsc-en', versao: 1, nome: 'USP IFSC (inglês)',
        css: ['css/academico.css', 'css/usp-ifsc.css'], composicao: 'uma-coluna',
        descricao: 'Dissertação ou tese no modelo do IFSC (Instituto de Física de São Carlos) — Pacote USPSC 3.2, em inglês.',
        termos: ['usp', 'ifsc', 'são carlos', 'thesis', 'dissertation', 'english', 'inglês', 'pós-graduação'],
      },
    ],
  },
  {
    id: 'fapesp', nome: 'FAPESP',
    // Marca oficial (bandeira + sigla) no azul institucional #014282, o mesmo do
    // portal bv.fapesp.br. Ver `imagens/instituicoes/LEIA-ME.md`.
    identidade: { logo: 'imagens/instituicoes/fapesp.svg', icone: '', cor: '#014282', fundo: null, logoCor: '#014282' },
    perfis: [
      { id: 'fapesp-regular', versao: 1, nome: 'FAPESP · Auxílio Regular',
        css: ['css/academico.css', 'css/fapesp.css'], composicao: 'uma-coluna',
        descricao: 'Modelo autoral baseado no roteiro FAPESP de março de 2025: Arial 12, espaço 1,5, duas folhas de rosto e até 25 páginas de conteúdo.',
        termos: ['fapesp', 'projeto', 'pesquisa', 'auxílio', 'regular', 'submissão', 'sage'] },
      { id: 'fapesp-bolsas', versao: 1, nome: 'FAPESP · Projeto para bolsa',
        css: ['css/academico.css', 'css/fapesp.css'], composicao: 'uma-coluna',
        descricao: 'Modelo autoral baseado no roteiro geral de bolsas: resumo de até 20 linhas, espaço duplo e até 20 páginas. Confira as exigências da modalidade.',
        termos: ['fapesp', 'bolsa', 'projeto', 'pesquisa', 'iniciação científica', 'mestrado', 'doutorado', 'submissão'] },
    ],
  },
  {
    id: 'posters', nome: 'Pôsteres acadêmicos',
    identidade: {
      logo: null, cor: '#24566B', fundo: null, logoCor: null,
      icone: '<svg viewBox="0 0 24 24" aria-hidden="true">'
        + '<rect x="5" y="2.5" width="14" height="19" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.5"/>'
        + '<path d="M8 7h8M8 10h3m2 0h3M8 13h3m2 0h3M8 16h3m2 0h3" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/>'
        + '</svg>',
    },
    perfis: [
      {
        id: 'poster-classico', versao: 1, nome: 'Pôster clássico', familia: 'poster',
        css: ['css/academico.css', 'css/poster-base.css', 'css/poster-classico.css'], composicao: 'poster',
        descricao: 'Faixa azul-marinho no título, três colunas e seções com hierarquia direta.',
        termos: ['pôster', 'poster', 'congresso', 'científico', 'três colunas', 'clássico'],
      },
      {
        id: 'poster-modular', versao: 1, nome: 'Pôster modular', familia: 'poster',
        css: ['css/academico.css', 'css/poster-base.css', 'css/poster-modular.css'], composicao: 'poster',
        descricao: 'Título em faixa clara, acento lateral verde e blocos de conteúdo destacados.',
        termos: ['pôster', 'poster', 'congresso', 'modular', 'verde', 'blocos'],
      },
      {
        id: 'poster-editorial', versao: 1, nome: 'Pôster editorial', familia: 'poster',
        css: ['css/academico.css', 'css/poster-base.css', 'css/poster-editorial.css'], composicao: 'poster',
        descricao: 'Título em tipografia serifada, composição arejada e detalhes em terracota.',
        termos: ['pôster', 'poster', 'editorial', 'serifada', 'terracota', 'pesquisa'],
      },
      {
        id: 'poster-dados', versao: 1, nome: 'Pôster de dados', familia: 'poster',
        css: ['css/academico.css', 'css/poster-base.css', 'css/poster-dados.css'], composicao: 'poster',
        descricao: 'Cabeçalho azul profundo, destaques gráficos e seções em cartões leves.',
        termos: ['pôster', 'poster', 'dados', 'gráficos', 'visualização', 'pesquisa'],
      },
    ],
  },
];

/** Os perfis de todos os grupos, na ordem em que os grupos aparecem. */
export const perfisBase: readonly EntradaDePerfil[] = GRUPOS.flatMap((grupo) =>
  grupo.perfis.map((perfil) => ({ ...perfil, grupo: perfil.grupo ?? grupo.nome, identidade: grupo.identidade })));

export function criarCatalogoPerfis(lista: readonly EntradaDePerfil[]): CatalogoDePerfis {
  if (!Array.isArray(lista) || !lista.length) throw new TypeError('catálogo de perfis vazio ou inválido');
  const ids = new Set<string>();
  return Object.freeze(lista.map((origem) => {
    if (!origem || typeof origem !== 'object') throw new TypeError('perfil inválido');
    const id = String(origem.id ?? '');
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) throw new TypeError(`ID de perfil inválido: ${id}`);
    if (ids.has(id)) throw new TypeError(`ID de perfil duplicado: ${id}`);
    ids.add(id);
    if (!ehComposicao(origem.composicao)) {
      throw new TypeError(`composição inválida para ${id}`);
    }
    const familia = origem.familia == null || origem.familia === '' ? 'documento' : String(origem.familia);
    if (familia !== 'documento' && familia !== 'poster') {
      throw new TypeError(`família inválida para ${id}`);
    }
    const css: string[] = Array.isArray(origem.css) ? (origem.css as unknown[]).map((valor) => String(valor)) : [];
    if (!css.length || css.some((url) => !/^[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_.-]+)*\.css$/.test(url) || url.split('/').includes('..'))) {
      throw new TypeError(`caminho CSS inválido no perfil ${id}`);
    }
    const versao = Number(origem.versao ?? VERSAO_PERFIL);
    if (!Number.isInteger(versao) || versao < 1) throw new TypeError(`versão inválida no perfil ${id}`);
    const termos = Array.isArray(origem.termos)
      ? (origem.termos as unknown[]).map((valor) => String(valor).trim()).filter(Boolean)
      : [];
    const grupo = String(origem.grupo ?? '').trim() || GRUPO_PADRAO;
    return Object.freeze({
      id, versao, nome: String(origem.nome || id), css: Object.freeze(css), grupo,
      familia: familia as FamiliaDePerfil,
      composicao: origem.composicao, descricao: String(origem.descricao || ''),
      termos: Object.freeze(termos),
      identidade: Object.freeze(identidadeDoGrupo(grupo, origem.identidade)),
      colunasLivres: origem.colunasLivres === true,
      fontesLivres: origem.fontesLivres === true,
    });
  }));
}

export const catalogoPadrao = criarCatalogoPerfis(perfisBase);

/**
 * O perfil aceita exportar LaTeX — pacote `.zip` e `.tex`.
 *
 * DECISÃO (2026-10-06): vale para TODO perfil que tenha pacote no contrato
 * `exportacao-latex.json` — hoje os sete. A pergunta mudou de dono:
 *
 *   - enquanto as classes não estavam versionadas, o portão era o grupo Autoral,
 *     porque o pacote embutia a `artbook.cls` fixa em qualquer perfil (não
 *     reproduzia o template escolhido) e as classes de terceiros não estavam no
 *     repositório;
 *   - agora as classes estão vendorizadas (com licença, procedência e hash no
 *     `LEIA-ME`), cada perfil tem adaptador e folhas pré-textuais em TeX, e o
 *     pacote de cada um COMPILA e foi medido contra o modelo oficial. Então a
 *     pergunta certa virou "este perfil tem pacote?", que é a mesma que o
 *     backend faz para montar o `.zip`.
 *
 * Perfil fora do catálogo (ou sem entrada no manifesto) continua sem exportar —
 * é o que a segunda tranca, nos handlers, protege.
 *
 * O `.bib` NÃO passa por aqui: é o dado do aluno, e sai em qualquer perfil.
 */
export function exportacaoLatexDisponivel(idPerfil: unknown): boolean {
  return pacoteDoPerfil(idPerfil) !== null;
}

export function idDoEstilo(valor: unknown): string {
  if (typeof valor === 'string') return valor;
  if (valor && typeof valor === 'object') return String((valor as { id?: unknown }).id || '');
  return PERFIL_PADRAO;
}

export function resolverPerfil(catalogo: CatalogoDePerfis, documento: unknown): PerfilDocumento | null {
  const cru = documento as { estilo?: unknown } | null | undefined;
  const estilo = cru?.estilo ?? documento;
  const perfil = catalogo.find((item) => item.id === idDoEstilo(estilo));
  if (!perfil) return null;
  const comVersao = estilo && typeof estilo === 'object' ? estilo as { versao?: unknown } : null;
  // Versões explícitas desconhecidas não devem cair silenciosamente num CSS
  // incompatível. Documentos antigos sem versão continuam resolvendo pelo ID.
  if (comVersao && comVersao.versao != null && Number(comVersao.versao) !== perfil.versao) return null;
  return perfil;
}

export function validarSelecaoPerfil(catalogo: CatalogoDePerfis, estilo: unknown): SelecaoPerfil {
  if (estilo == null) {
    const padrao = catalogo.find((p) => p.id === PERFIL_PADRAO);
    // Um catálogo sem o perfil padrão é erro de programação: reporte em vez de
    // devolver `perfil` indefinido para quem lê `.id` logo em seguida.
    return padrao
      ? { ok: true, perfil: padrao }
      : { ok: false, perfil: null, erro: `perfil “${PERFIL_PADRAO}” indisponível; o documento não foi alterado` };
  }
  const id = idDoEstilo(estilo);
  const perfil = catalogo.find((p) => p.id === id);
  if (!perfil) return { ok: false, perfil: null, erro: `perfil “${id}” indisponível; o documento não foi alterado` };
  const comVersao = typeof estilo === 'object' ? estilo as { versao?: unknown } : null;
  if (comVersao && Number(comVersao.versao) !== perfil.versao) {
    return { ok: false, perfil: null, erro: `versão ${comVersao.versao} do perfil “${id}” não corresponde à versão disponível (${perfil.versao})` };
  }
  return { ok: true, perfil };
}

export function estiloDoPerfil(perfil: PerfilDocumento): { id: string; versao: number } {
  return { id: perfil.id, versao: perfil.versao };
}
