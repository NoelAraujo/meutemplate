// Catálogo puro de apresentações documentais. Para incluir outra faculdade,
// registre um perfil e seus CSS; o seletor e a persistência leem este catálogo.
export const PERFIL_PADRAO = 'artbook';
export const VERSAO_PERFIL = 1;

export type ComposicaoDePerfil = 'duas-colunas' | 'uma-coluna';

/** Um perfil validado do catálogo. */
export interface PerfilDocumento {
  id: string;
  versao: number;
  nome: string;
  css: readonly string[];
  composicao: ComposicaoDePerfil;
  descricao: string;
}

export type CatalogoDePerfis = readonly PerfilDocumento[];

/** Um perfil ainda não validado, como o catálogo externo o entrega. */
export interface EntradaDePerfil {
  id?: unknown;
  versao?: unknown;
  nome?: unknown;
  css?: unknown;
  composicao?: unknown;
  descricao?: unknown;
}

/** O resultado de `validarSelecaoPerfil`. */
export type SelecaoPerfil =
  | { ok: true; perfil: PerfilDocumento }
  | { ok: false; perfil: null; erro: string };

const perfisBase: EntradaDePerfil[] = [
  {
    id: 'artbook', versao: 1, nome: 'Artbook',
    css: ['css/artbook.css'], composicao: 'duas-colunas',
    descricao: 'Livro em duas colunas independentes.',
  },
  {
    id: 'tg-ita', versao: 1, nome: 'TG ITA',
    css: ['css/academico.css', 'css/tg-ita.css'], composicao: 'uma-coluna',
    descricao: 'Trabalho de Graduação no formato visual do modelo do ITA.',
  },
  {
    id: 'tcc-unip', versao: 1, nome: 'TCC UNIP',
    css: ['css/academico.css', 'css/tcc-unip.css'], composicao: 'uma-coluna',
    descricao: 'Trabalho acadêmico conforme o modelo TCC UNIP.',
  },
];

const ehComposicao = (valor: unknown): valor is ComposicaoDePerfil =>
  valor === 'duas-colunas' || valor === 'uma-coluna';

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
    const css: string[] = Array.isArray(origem.css) ? (origem.css as unknown[]).map((valor) => String(valor)) : [];
    if (!css.length || css.some((url) => !/^[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_.-]+)*\.css$/.test(url) || url.split('/').includes('..'))) {
      throw new TypeError(`caminho CSS inválido no perfil ${id}`);
    }
    const versao = Number(origem.versao ?? VERSAO_PERFIL);
    if (!Number.isInteger(versao) || versao < 1) throw new TypeError(`versão inválida no perfil ${id}`);
    return Object.freeze({
      id, versao, nome: String(origem.nome || id), css: Object.freeze(css),
      composicao: origem.composicao, descricao: String(origem.descricao || ''),
    });
  }));
}

export const catalogoPadrao = criarCatalogoPerfis(perfisBase);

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
