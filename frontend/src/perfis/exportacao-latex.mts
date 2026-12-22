// ============================================================================
// PACOTE LaTeX POR PERFIL — a leitura do contrato `exportacao-latex.json`.
//
// O MESMO JSON é lido pelo backend (`serve.py::_exportar_pacote`), que monta o
// `.zip`: aqui ficam o preâmbulo e as opções da classe; lá, os arquivos e o
// README. Uma origem só — foi uma lista duplicada de perfis que fez o card da
// USP não aplicar nada (ver `app.ts::sincronizarOpcoesDoEstilo`).
//
// Este módulo é PURO: nada de DOM, nada de rede. Ele só responde "qual é o
// pacote deste perfil" e "quais opções a classe leva neste documento".
// ============================================================================

import manifesto from '../../exportacao-latex.json' with { type: 'json' };

/** Onde os arquivos da classe moram, relativo à raiz do repositório. */
export interface ArquivosDeClasse {
  pasta: string;
  /**
   * Lista explícita relativa a `pasta`: o artbook leva a classe e o pacote
   * `atividade-folha.sty`; os perfis da página limpa levam só o mesmo pacote.
   */
  arquivos?: readonly string[];
  /** `true` = todos os arquivos da pasta (as classes vendorizadas). */
  todos?: boolean;
}

/** Como a classe recebe o GRAU, quando ela exige isso (a `ita.cls` exige). */
export interface OpcoesDeGrau {
  /** Campo do documento que diz o grau (folha de rosto da tese). */
  campo: string;
  /** Opção da classe quando o campo começa por "tese". */
  tese: string;
  /** Opção da classe quando o campo começa por "dissertação". */
  dissertacao: string;
}

export interface PacoteDePerfil {
  /** O id do perfil (a chave no manifesto). */
  perfil: string;
  classe: string;
  opcoes: readonly string[];
  opcoesDeGrau?: OpcoesDeGrau;
  motor: string;
  /** Linhas que entram logo depois do `\documentclass` (inputenc, fontenc…). */
  posClasse: readonly string[];
  arquivosDeClasse: ArquivosDeClasse;
  /** Adaptadores NOSSOS (em `referencia/adaptadores/`), sem o `.sty`. */
  adaptadores: readonly string[];
  /** O pacote leva a pasta `fonts/` (só a classe do editor usa as fontes OTF). */
  fontes: boolean;
  /** `na-classe`: quem carrega a abntex2cite é a própria classe (artbook). */
  citacao: 'na-classe' | 'adaptador';
  /** Pacotes do TeX Live que o pacote exportado exige. */
  dependencias: readonly string[];
  /** `true` = o `.tex` é uma aproximação declarada, e o README diz isso. */
  aproximado: boolean;
  observacoes: string;
}

interface Manifesto {
  versao: number;
  perfis: Record<string, Omit<PacoteDePerfil, 'perfil'>>;
}

const CATALOGO = manifesto as unknown as Manifesto;

/** O perfil que não tem pacote próprio cai no Artbook (o mesmo do `PERFIL_PADRAO`). */
export const PERFIL_DO_PACOTE_PADRAO = 'artbook';

/** Os ids que têm pacote — o teste confronta esta lista com o catálogo. */
export function perfisComPacote(): string[] {
  return Object.keys(CATALOGO.perfis);
}

/** O pacote do perfil, ou `null` se o perfil não tem entrada no manifesto. */
export function pacoteDoPerfil(idPerfil: unknown): PacoteDePerfil | null {
  const id = String(idPerfil ?? '').trim() || PERFIL_DO_PACOTE_PADRAO;
  const entrada = CATALOGO.perfis[id];
  if (!entrada) return null;
  return {
    perfil: id,
    ...entrada,
    opcoes: [...(entrada.opcoes || [])],
    posClasse: [...(entrada.posClasse || [])],
    // O manifesto também lista, em `adaptadores`, o pacote compartilhado
    // `../atividade-lacunas`: o backend copia `referencia/adaptadores/<nome>.sty`
    // para a raiz do .zip e é por esse mesmo caminho que ele vai junto em todos
    // os perfis. Não é adaptador de perfil — não entra como `\usepackage` do
    // preâmbulo (a classe/adaptador carrega, ou `exportar.ts` o carrega quando
    // o documento usa lacuna/caixa nova).
    adaptadores: [...(entrada.adaptadores || [])].filter((nome) => !nome.startsWith('../')),
    arquivosDeClasse: {
      ...entrada.arquivosDeClasse,
      ...(entrada.arquivosDeClasse?.arquivos
        ? { arquivos: [...entrada.arquivosDeClasse.arquivos] } : {}),
    },
    dependencias: [...(entrada.dependencias || [])],
  };
}

/** Sem acento e em minúsculas: "TESE", "Tese de Doutorado" e "tese" batem. */
function semAcento(valor: string): string {
  return valor.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

/** O primeiro valor não vazio do campo, em qualquer bloco do documento. */
function campoDoDocumento(doc: DocumentoComCampos | null | undefined, campo: string): string {
  for (const bloco of doc?.blocks || []) {
    const valor = bloco?.dados?.[campo];
    if (typeof valor === 'string' && valor.trim()) return valor;
  }
  return '';
}

/** O mínimo que `opcoesDaClasse` precisa enxergar do documento. */
export interface DocumentoComCampos {
  blocks?: readonly { dados?: Record<string, unknown> }[];
}

/**
 * As opções do `\documentclass` para ESTE documento.
 *
 * O caso dinâmico é o ITA: a `ita.cls` exige o grau na opção (`tg`, `msc`,
 * `dsc`, `quali`), e o grau está na folha de rosto — no campo que o manifesto
 * declara (`opcoesDeGrau`). Sem o manifesto, o grau seria adivinhação; com ele,
 * a regra fica em um lugar só e o teste a exercita.
 */
export function opcoesDaClasse(
  pacote: PacoteDePerfil,
  doc: DocumentoComCampos | null | undefined,
): string[] {
  const soFrente = (doc?.blocks || []).some((b) => b?.dados?.frenteVerso === false);
  const base = soFrente ? pacote.opcoes.filter((opcao) => opcao !== 'twoside') : [...pacote.opcoes];
  const regra = pacote.opcoesDeGrau;
  if (!regra) return base;
  const valor = semAcento(campoDoDocumento(doc, regra.campo));
  const grau = valor.startsWith('tese') ? regra.tese
    : valor.startsWith('dissert') ? regra.dissertacao
      : '';
  if (!grau) return base;
  // A opção do grau SUBSTITUI a padrão — a classe só aceita um grau por vez.
  const doGrau = new Set([regra.tese, regra.dissertacao]);
  return [grau, ...base.filter((opcao) => !doGrau.has(opcao))];
}
