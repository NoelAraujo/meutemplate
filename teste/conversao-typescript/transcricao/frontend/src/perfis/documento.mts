// Catálogo puro de apresentações documentais. Para incluir outra faculdade,
// registre um perfil e seus CSS; o seletor e a persistência leem este catálogo.
export const PERFIL_PADRAO = 'artbook';
export const VERSAO_PERFIL = 1;

export interface Perfil {
  id: string;
  versao: number;
  nome: string;
  css: readonly string[];
  composicao: string;
  descricao: string;
}

export type CatalogoPerfis = readonly Perfil[];

/** Referência a um perfil: id solto ou objeto `{ id, versao }`. */
export type EstiloRef = { id?: unknown; versao?: unknown } | string | null | undefined;

const perfisBase = [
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

export function criarCatalogoPerfis(lista: unknown): CatalogoPerfis {
  if (!Array.isArray(lista) || !lista.length) throw new TypeError('catálogo de perfis vazio ou inválido');
  const ids = new Set();
  return Object.freeze(lista.map((origem) => {
    if (!origem || typeof origem !== 'object') throw new TypeError('perfil inválido');
    const id = String(origem.id ?? '');
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) throw new TypeError(`ID de perfil inválido: ${id}`);
    if (ids.has(id)) throw new TypeError(`ID de perfil duplicado: ${id}`);
    ids.add(id);
    if (!['duas-colunas', 'uma-coluna'].includes(origem.composicao)) {
      throw new TypeError(`composição inválida para ${id}`);
    }
    const css = Array.isArray(origem.css) ? origem.css.map(String) : [];
    if (!css.length || css.some((url: string) => !/^[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_.-]+)*\.css$/.test(url) || url.split('/').includes('..'))) {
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

export function idDoEstilo(valor: { id?: unknown } | string | null | undefined) {
  if (typeof valor === 'string') return valor;
  if (valor && typeof valor === 'object') return String(valor.id || '');
  return PERFIL_PADRAO;
}

export function resolverPerfil(catalogo: CatalogoPerfis, documento: { estilo?: EstiloRef } | EstiloRef): Perfil | null {
  const estilo = ((documento && typeof documento === 'object'
    ? (documento as { estilo?: EstiloRef }).estilo : undefined) ?? documento) as EstiloRef;
  const perfil = catalogo.find((item) => item.id === idDoEstilo(estilo));
  if (!perfil) return null;
  // Versões explícitas desconhecidas não devem cair silenciosamente num CSS
  // incompatível. Documentos antigos sem versão continuam resolvendo pelo ID.
  if (estilo && typeof estilo === 'object' && estilo.versao != null
      && Number(estilo.versao) !== perfil.versao) return null;
  return perfil;
}

export function validarSelecaoPerfil(catalogo: CatalogoPerfis, estilo: EstiloRef) {
  if (estilo == null) return { ok: true, perfil: catalogo.find((p) => p.id === PERFIL_PADRAO) };
  const id = idDoEstilo(estilo);
  const perfil = catalogo.find((p) => p.id === id);
  if (!perfil) return { ok: false, perfil: null, erro: `perfil “${id}” indisponível; o documento não foi alterado` };
  if (typeof estilo === 'object' && estilo && Number(estilo.versao) !== perfil.versao) {
    return { ok: false, perfil: null, erro: `versão ${estilo.versao} do perfil “${id}” não corresponde à versão disponível (${perfil.versao})` };
  }
  return { ok: true, perfil };
}

export function estiloDoPerfil(perfil: Readonly<Perfil>) { return { id: perfil.id, versao: perfil.versao }; }
