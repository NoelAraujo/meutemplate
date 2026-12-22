// filepath: web/src/ui/armazem.mts
// ============================================================================
// ONDE OS PROJETOS MORAM — o contrato, e a pasta escolhida no computador.
//
// A persistência fala com um "armazém" e não sabe onde ele grava. Há dois:
//
// - o do servidor (serve.py, `projetos/` ao lado do editor), que fica em
//   persistencia.mts porque fala HTTP;
// - o da pasta local, aqui: a pessoa escolhe uma pasta do computador (File
//   System Access API, Chrome/Edge) e o editor grava nela direto, sem servidor
//   no meio. O arquivo fica onde outro programa (uma IA, o editor de texto, o
//   Git) também alcança.
//
// A pasta local segue a MESMA forma do serve.py, para um projeto poder passar
// de um lugar para o outro copiando a pasta:
//
//   <pasta>/<id>/projeto.ndjson          o projeto
//   <pasta>/<id>/projeto.ndjson.backup   a versão anterior, a cada gravação
//   <pasta>/<id>/imagens/<hash>.<ext>    as imagens que o projeto usa
//
// e a mesma revisão (sha256 dos bytes, 16 hex): o "arquivo mudou fora do
// editor" funciona igual nos dois lugares.
//
// Só lógica sobre os handles: sem DOM, sem IndexedDB, sem pedido de
// permissão (isso é pasta-local.mts). Os testes passam uma pasta em memória
// com a mesma forma.
// ============================================================================

import { parsear } from '../projeto.mts';
import { prepararInstrucoesProjetos, sincronizarInstrucoesPasta, sincronizarSkillsDosTemplates } from '../ia/pasta-instrucoes.mts';

export const ARQUIVO_PROJETO = 'projeto.ndjson';
export const ARQUIVO_COPIA = 'projeto.ndjson.backup';
export const PASTA_IMAGENS = 'imagens';

/** Mesma regra do NOME_IMAGEM do serve.py: as imagens que o projeto cita. */
const RE_IMAGEM = /imagens\/([A-Za-z0-9][A-Za-z0-9._-]*)/g;

// ---------------------------------------------------------------------------
// Contrato
// ---------------------------------------------------------------------------

/** Um projeto na listagem. `modificado` em segundos, como o serve.py manda. */
export interface ItemProjeto {
  id: string;
  blocos?: number;
  modificado: number;
  revisao?: string | null;
  /** O template do projeto (`p.id` do cabeçalho), quando se sabe. */
  perfil?: string | null;
  /** O projeto.ndjson existe mas não abre: o motivo. Só a pasta local lista assim. */
  erro?: string;
}

/**
 * Erro com o status HTTP equivalente: 400 nome inválido, 403 sem permissão,
 * 404 não existe, 409 conflito (já existe, ou o arquivo mudou por fora), 500.
 * A persistência decide pelo status, venha ele do servidor ou da pasta.
 */
export class ErroArmazem extends Error {
  status: number;
  constructor(mensagem: string, status: number) { super(mensagem); this.status = status; }
}

export interface Armazem {
  readonly tipo: 'servidor' | 'pasta';
  /** O que mostrar como "onde": caminho do servidor ou nome da pasta. */
  readonly nome: string;
  listar(): Promise<ItemProjeto[]>;
  ler(id: string): Promise<{ texto: string; revisao: string | null }>;
  /**
   * Impressão barata do arquivo (data de modificação e tamanho), sem ler o
   * conteúdo: o editor a consulta a cada segundo para notar mudanças feitas
   * por fora. Não é a revisão — só diz "olhe de novo". null: projeto sumiu.
   */
  carimbo(id: string): Promise<string | null>;
  criar(nome: string, texto: string): Promise<{ id: string; revisao: string | null }>;
  /** `esperada` null: sobrescreve sem conferir (o "manter a minha" do conflito). */
  gravar(id: string, texto: string, esperada: string | null): Promise<string | null>;
  renomear(id: string, nome: string): Promise<string>;
  excluir(id: string, opcoes?: { manterImagens?: boolean }): Promise<void>;
}

/** Espelho do `_id_de_nome` do serve.py: o id é o nome da pasta. */
export function idDeNome(nome: string): string {
  return String(nome).normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Za-z0-9_-]+/g, '-').replace(/^[-_]+|[-_]+$/g, '').slice(0, 50);
}

/** sha256 dos bytes, 16 hex — a mesma revisão do serve.py. */
export async function revisaoDe(dados: Uint8Array | string): Promise<string> {
  const bytes = typeof dados === 'string' ? new TextEncoder().encode(dados) : dados;
  const resumo = new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', bytes as BufferSource));
  return Array.from(resumo.slice(0, 8), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Os nomes de imagem que o texto do projeto cita, sem repetição. */
export function imagensCitadas(texto: string): string[] {
  return [...new Set(Array.from(String(texto).matchAll(RE_IMAGEM), (m) => m[1]))];
}

// ---------------------------------------------------------------------------
// Pasta local
// ---------------------------------------------------------------------------

/** O pedaço do FileSystemFileHandle que o armazém usa. */
export interface ArquivoLocal {
  readonly kind: 'file';
  readonly name: string;
  getFile(): Promise<Blob & { readonly lastModified: number }>;
  createWritable(): Promise<{ write(dados: Blob | BufferSource | string): Promise<void>; close(): Promise<void> }>;
}

/** O pedaço do FileSystemDirectoryHandle que o armazém usa. */
export interface PastaLocal {
  readonly kind: 'directory';
  readonly name: string;
  values(): AsyncIterable<ArquivoLocal | PastaLocal>;
  getDirectoryHandle(nome: string, opcoes?: { create?: boolean }): Promise<PastaLocal>;
  getFileHandle(nome: string, opcoes?: { create?: boolean }): Promise<ArquivoLocal>;
  removeEntry(nome: string, opcoes?: { recursive?: boolean }): Promise<void>;
}

export function suportaPastaDoNavegador(): boolean {
  return typeof globalThis.navigator?.storage?.getDirectory === 'function'
    && typeof (globalThis.FileSystemFileHandle?.prototype as Partial<ArquivoLocal> | undefined)?.createWritable
      === 'function';
}

/** Pasta privada da origem, acessível após recarregar e sem seletor. */
export async function abrirPastaDoNavegador(): Promise<PastaLocal | null> {
  if (!suportaPastaDoNavegador()) return null;
  try {
    const raiz = await navigator.storage.getDirectory();
    const pasta = await raiz.getDirectoryHandle('meutemplate-projetos', { create: true });
    return pasta as unknown as PastaLocal;
  } catch {
    return null;
  }
}

export interface OpcoesPasta {
  /**
   * Busca os bytes de `imagens/<nome>` quando o projeto cita uma imagem que a
   * pasta ainda não tem (o envio de imagem ainda passa pelo servidor). null
   * quando não acha; sem a função, as imagens não são trazidas.
   */
  buscarImagem?(nome: string): Promise<Blob | null>;
}

const nomeDoErro = (e: unknown): string => (e as { name?: string } | null)?.name || '';

/** DOMException do File System Access → status HTTP equivalente. */
function traduzir(e: unknown, contexto: string): ErroArmazem {
  if (e instanceof ErroArmazem) return e;
  const nome = nomeDoErro(e);
  if (nome === 'NotFoundError') return new ErroArmazem(`${contexto}: não encontrado na pasta.`, 404);
  if (nome === 'NotAllowedError' || nome === 'SecurityError') {
    return new ErroArmazem(`${contexto}: o navegador não deu permissão para usar a pasta.`, 403);
  }
  if (nome === 'QuotaExceededError') return new ErroArmazem(`${contexto}: o disco está cheio.`, 500);
  return new ErroArmazem(`${contexto}: ${(e as Error)?.message || String(e)}`, 500);
}

/** Nome de pasta aceitável como id: o mesmo filtro do `_caminho_projeto_seguro`. */
function conferirId(id: string): void {
  if (!id || id.startsWith('.') || /[\\/]/.test(id)) throw new ErroArmazem('Projeto não encontrado', 404);
}

async function existe(pasta: PastaLocal, nome: string): Promise<boolean> {
  try {
    await pasta.getDirectoryHandle(nome);
    return true;
  } catch (e) {
    // Um ARQUIVO com o nome também ocupa o lugar (mkdir falharia no serve.py).
    if (nomeDoErro(e) === 'TypeMismatchError') return true;
    if (nomeDoErro(e) === 'NotFoundError') return false;
    throw e;
  }
}

async function lerBytes(arquivo: ArquivoLocal): Promise<Uint8Array> {
  return new Uint8Array(await (await arquivo.getFile()).arrayBuffer());
}

async function escrever(pasta: PastaLocal, nome: string, dados: Blob | BufferSource | string): Promise<void> {
  // createWritable grava num arquivo à parte e só troca no close(): quem lê
  // no meio da gravação vê a versão anterior inteira, nunca meio arquivo.
  const saida = await (await pasta.getFileHandle(nome, { create: true })).createWritable();
  await saida.write(dados);
  await saida.close();
}

/** Tamanho do arquivo `nome` na pasta, ou null se não existe. */
async function tamanhoDe(pasta: PastaLocal, nome: string): Promise<number | null> {
  try {
    return (await (await pasta.getFileHandle(nome)).getFile()).size;
  } catch (e) {
    if (nomeDoErro(e) === 'NotFoundError') return null;
    throw e;
  }
}

/** Grava e RELÊ: a gravação só vale se o tamanho lido bate com o enviado. */
async function escreverConferindo(pasta: PastaLocal, nome: string, dados: Blob): Promise<void> {
  await escrever(pasta, nome, dados);
  const lido = await tamanhoDe(pasta, nome);
  if (lido !== dados.size) {
    throw new ErroArmazem(
      `A imagem “${nome}” não foi gravada por inteiro (esperado ${dados.size} bytes, lido ${lido ?? 0}). `
      + 'Pode faltar espaço no disco ou o navegador interrompeu a gravação; tente importar de novo.', 500);
  }
}

async function copiarPasta(origem: PastaLocal, destino: PastaLocal): Promise<void> {
  for await (const item of origem.values()) {
    if (item.kind === 'file') await escrever(destino, item.name, await item.getFile());
    else await copiarPasta(item, await destino.getDirectoryHandle(item.name, { create: true }));
  }
}

/** O projeto.ndjson de uma subpasta, ou null se ela não tem um. */
async function arquivoDoProjeto(pasta: PastaLocal): Promise<ArquivoLocal | null> {
  try {
    return await pasta.getFileHandle(ARQUIVO_PROJETO);
  } catch (e) {
    if (nomeDoErro(e) === 'NotFoundError' || nomeDoErro(e) === 'TypeMismatchError') return null;
    throw e;
  }
}

/** A pasta escolhida já é um projeto (tem o projeto.ndjson), e não a que os contém? */
export async function ehPastaDeProjeto(pasta: PastaLocal): Promise<boolean> {
  return Boolean(await arquivoDoProjeto(pasta));
}

const PASTA_E_UM_PROJETO = 'A pasta escolhida é um projeto só. Para criar, renomear ou excluir projetos, '
  + 'escolha em “Trocar pasta…” a pasta que os contém.';

/**
 * A raiz que o armazém enxerga. Se a pessoa escolheu a pasta de UM projeto, a
 * raiz passa a ter só ele (com o nome da própria pasta): abre e salva no lugar,
 * sem criar, mover ou apagar nada ao redor. Senão, é a própria pasta.
 */
export function raizDeProjetos(escolhida: PastaLocal): PastaLocal {
  const soUm = () => ehPastaDeProjeto(escolhida);
  const recusar = () => new ErroArmazem(PASTA_E_UM_PROJETO, 400);
  return {
    kind: 'directory',
    name: escolhida.name,
    async *values() {
      if (await soUm()) yield escolhida;
      else yield* escolhida.values();
    },
    async getDirectoryHandle(nome, opcoes) {
      if (!await soUm()) return escolhida.getDirectoryHandle(nome, opcoes);
      if (nome === escolhida.name) return escolhida;
      if (opcoes?.create) throw recusar();
      throw new DOMException(nome, 'NotFoundError');
    },
    getFileHandle: (nome, opcoes) => escolhida.getFileHandle(nome, opcoes),
    async removeEntry(nome, opcoes) {
      if (await soUm()) throw recusar();
      await escolhida.removeEntry(nome, opcoes);
    },
  };
}

export function criarArmazemPasta(escolhida: PastaLocal, opcoes: OpcoesPasta = {}): Armazem & {
  /** Traz para `<id>/imagens/` as imagens citadas que ainda não estão lá. */
  sincronizarImagens(id: string, texto: string): Promise<{ trazidas: string[]; faltando: string[] }>;
  /**
   * Grava `<id>/imagens/<nome>`. Se o arquivo já existe com o mesmo tamanho (e não é vazio),
   * nada é feito; vazio ou de outro tamanho (gravação interrompida) é reescrito, e `forcar`
   * reescreve sempre. Depois de gravar relê o arquivo e lança ErroArmazem (500) se o tamanho divergir.
   */
  gravarImagem(id: string, nome: string, dados: Blob, opcoes?: { forcar?: boolean }): Promise<void>;
  /**
   * Confere, sem escrever nada, as imagens citadas no texto: `ok` (existe e não é vazia),
   * `ausentes` (não existe, inclusive sem a pasta `imagens`) e `vazias` (tamanho 0).
   */
  auditarImagens(id: string, texto: string): Promise<{ ok: string[]; ausentes: string[]; vazias: string[] }>;
  /** Lê `<id>/imagens/<nome>`; null se ausente ou vazia. */
  lerImagem(id: string, nome: string): Promise<Blob | null>;
  /** Gera as instruções nos projetos que já existem na pasta escolhida. */
  prepararInstrucoes(): Promise<void>;
} {
  const raiz = raizDeProjetos(escolhida);

  // As skills dos templates (uma por template, na raiz) saem ao escolher a
  // pasta; uma pasta escolhida antes de elas existirem as recebe no primeiro
  // salvamento. Uma vez por sessão: o modelo delas não muda com o documento.
  let skillsDosTemplates: Promise<unknown> | null = null;
  // Na pasta de um projeto só elas não saem: descrevem a pasta que contém vários.
  const garantirSkillsDosTemplates = () => (skillsDosTemplates ??= ehPastaDeProjeto(escolhida)
    .then((soUm) => (soUm ? null : sincronizarSkillsDosTemplates(raiz)))
    .catch(() => {}));

  async function pastaDe(id: string): Promise<PastaLocal> {
    conferirId(id);
    try {
      return await raiz.getDirectoryHandle(id);
    } catch (e) {
      if (nomeDoErro(e) === 'TypeMismatchError') throw new ErroArmazem('Projeto não encontrado', 404);
      throw traduzir(e, `“${id}”`);
    }
  }

  async function sincronizarImagens(id: string, texto: string) {
    const trazidas: string[] = [];
    const faltando: string[] = [];
    const nomes = imagensCitadas(texto);
    if (!nomes.length || !opcoes.buscarImagem) return { trazidas, faltando };
    const imagens = await (await pastaDe(id)).getDirectoryHandle(PASTA_IMAGENS, { create: true });
    for (const nome of nomes) {
      // Existente e não vazio conta como presente; vazio (gravação interrompida) é tratado como ausente.
      if ((await tamanhoDe(imagens, nome)) ) continue;
      const dados = await opcoes.buscarImagem(nome).catch(() => null);
      if (!dados) { faltando.push(nome); continue; }
      await escreverConferindo(imagens, nome, dados);
      trazidas.push(nome);
    }
    return { trazidas, faltando };
  }

  return {
    tipo: 'pasta',
    nome: raiz.name,
    sincronizarImagens,
    async auditarImagens(id, texto) {
      const r = { ok: [] as string[], ausentes: [] as string[], vazias: [] as string[] };
      const nomes = imagensCitadas(texto);
      if (!nomes.length) return r;
      const pasta = await pastaDe(id);
      let imagens: PastaLocal | null = null;
      try {
        imagens = await pasta.getDirectoryHandle(PASTA_IMAGENS);
      } catch (e) {
        if (nomeDoErro(e) !== 'NotFoundError' && nomeDoErro(e) !== 'TypeMismatchError') throw traduzir(e, `“${id}/${PASTA_IMAGENS}”`);
      }
      for (const nome of nomes) {
        const tam = imagens ? await tamanhoDe(imagens, nome).catch(() => null) : null;
        if (tam === null) r.ausentes.push(nome);
        else if (tam === 0) r.vazias.push(nome);
        else r.ok.push(nome);
      }
      return r;
    },
    async lerImagem(id, nome) {
      if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/u.test(nome)) return null;
      try {
        const imagens = await (await pastaDe(id)).getDirectoryHandle(PASTA_IMAGENS);
        const arquivo = await (await imagens.getFileHandle(nome)).getFile();
        return arquivo.size ? arquivo : null;
      } catch (e) {
        if (nomeDoErro(e) === 'NotFoundError' || nomeDoErro(e) === 'TypeMismatchError') return null;
        throw traduzir(e, `“${id}/${PASTA_IMAGENS}/${nome}”`);
      }
    },
    async gravarImagem(id, nome, dados, opcoes) {
      if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/u.test(nome)) throw new ErroArmazem('Nome de imagem inválido', 400);
      try {
        const imagens = await (await pastaDe(id)).getDirectoryHandle(PASTA_IMAGENS, { create: true });
        if (!opcoes?.forcar && dados.size > 0 && (await tamanhoDe(imagens, nome)) === dados.size) return;
        await escreverConferindo(imagens, nome, dados);
      } catch (e) {
        throw traduzir(e, `“${id}/${PASTA_IMAGENS}/${nome}”`);
      }
    },
    prepararInstrucoes: async () => {
      // Um projeto só recebe os arquivos dele ao ser aberto.
      if (await ehPastaDeProjeto(escolhida)) return;
      await prepararInstrucoesProjetos(raiz);
      skillsDosTemplates = Promise.resolve();
    },

    async listar() {
      const itens: ItemProjeto[] = [];
      try {
        for await (const entrada of raiz.values()) {
          if (entrada.kind !== 'directory' || entrada.name.startsWith('.')) continue;
          const arquivo = await arquivoDoProjeto(entrada);
          if (!arquivo) continue;
          const conteudo = await arquivo.getFile();
          // Um projeto.ndjson que não abre continua na lista, marcado: sumir
          // sem aviso faria parecer que o trabalho se perdeu.
          const lido = parsear(await conteudo.text());
          if (!lido.ok) {
            itens.push({ id: entrada.name, modificado: conteudo.lastModified / 1000, blocos: 0, erro: String(lido.erro || 'o arquivo não abre') });
            continue;
          }
          itens.push({
            id: entrada.name,
            modificado: conteudo.lastModified / 1000,
            blocos: lido.projeto.blocks?.length ?? 0,
            perfil: lido.projeto.estilo?.id ?? null,
          });
        }
      } catch (e) {
        throw traduzir(e, 'Listar a pasta');
      }
      return itens;
    },

    async ler(id) {
      const pasta = await pastaDe(id);
      const arquivo = await arquivoDoProjeto(pasta).catch((e) => { throw traduzir(e, `“${id}”`); });
      if (!arquivo) throw new ErroArmazem('Projeto não encontrado', 404);
      const bytes = await lerBytes(arquivo).catch((e) => { throw traduzir(e, `“${id}”`); });
      const texto = new TextDecoder().decode(bytes);
      await sincronizarInstrucoesPasta(pasta, texto);
      return { texto, revisao: await revisaoDe(bytes) };
    },

    async carimbo(id) {
      try {
        const arquivo = await arquivoDoProjeto(await pastaDe(id));
        if (!arquivo) return null;
        const { lastModified, size } = await arquivo.getFile();
        return `${lastModified}-${size}`;
      } catch {
        return null;
      }
    },

    async criar(nome, texto) {
      const id = idDeNome(nome);
      if (!id) throw new ErroArmazem('Use ao menos uma letra ou número no nome.', 400);
      try {
        if (await existe(raiz, id)) throw new ErroArmazem(`Já existe um projeto chamado "${id}".`, 409);
        const pasta = await raiz.getDirectoryHandle(id, { create: true });
        await escrever(pasta, ARQUIVO_PROJETO, texto);
        await sincronizarInstrucoesPasta(pasta, texto);
        await garantirSkillsDosTemplates();
      } catch (e) {
        throw traduzir(e, `Criar “${id}”`);
      }
      return { id, revisao: await revisaoDe(texto) };
    },

    async gravar(id, texto, esperada) {
      const pasta = await pastaDe(id);
      try {
        const arquivo = await arquivoDoProjeto(pasta);
        const atual = arquivo ? await lerBytes(arquivo) : null;
        // A conferência do If-Match do serve.py: o editor diz qual revisão
        // abriu; se o disco está diferente, alguém mexeu por fora.
        if (esperada && atual && await revisaoDe(atual) !== esperada) {
          throw new ErroArmazem('O arquivo foi alterado fora deste editor.', 409);
        }
        if (atual) await escrever(pasta, ARQUIVO_COPIA, atual as BufferSource);
        await escrever(pasta, ARQUIVO_PROJETO, texto);
        await sincronizarInstrucoesPasta(pasta, texto);
        await garantirSkillsDosTemplates();
      } catch (e) {
        throw traduzir(e, `Salvar “${id}”`);
      }
      return revisaoDe(texto);
    },

    async renomear(id, nome) {
      const novoId = idDeNome(nome);
      if (!novoId) throw new ErroArmazem('Use ao menos uma letra ou número no nome.', 400);
      const origem = await pastaDe(id);
      if (novoId === id) return novoId;
      try {
        if (await existe(raiz, novoId)) throw new ErroArmazem(`Já existe um projeto chamado "${novoId}".`, 409);
        // Não há "mover pasta" em todos os navegadores: copia e apaga a antiga.
        // Se a cópia falhar no meio, a original continua intacta.
        const destino = await raiz.getDirectoryHandle(novoId, { create: true });
        try {
          await copiarPasta(origem, destino);
        } catch (e) {
          await raiz.removeEntry(novoId, { recursive: true }).catch(() => {});
          throw e;
        }
        await raiz.removeEntry(id, { recursive: true });
      } catch (e) {
        throw traduzir(e, `Renomear “${id}”`);
      }
      return novoId;
    },

    async excluir(id) {
      await pastaDe(id);
      try {
        await raiz.removeEntry(id, { recursive: true });
      } catch (e) {
        throw traduzir(e, `Excluir “${id}”`);
      }
    },
  };
}
