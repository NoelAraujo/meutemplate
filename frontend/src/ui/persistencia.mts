import { resolverFigurasCompiladas } from '../latex/imagens.mts';
import { compilarNavegador, estimarDownloadLatex } from '../latex/compilar-navegador.mts';
import { formatarTempoDecorrido, percentualDoProgresso } from '../latex/progresso-compilacao.mts';
import { classificarFalhaCompilacao, ehCancelamento, ErroCompilacao } from '../latex/falhas-compilacao.mts';
import type { FaseFalha, FalhaCompilacao } from '../latex/falhas-compilacao.mts';
// filepath: web/src/ui/persistencia.mts
// ============================================================================
// UI DE PERSISTÊNCIA — projetos em disco, do ponto de vista de quem escreve.
//
// O modelo que a pessoa precisa ter na cabeça é um só: "estou editando o
// projeto X, e ele está salvo". Tudo aqui serve a isso:
//
// - O chip da barra mostra o nome do projeto aberto e o estado do arquivo
//   (salvo, editando…, salvando…, erro, conflito). Clicar nele abre a janela
//   de projetos — a única porta de entrada para abrir, criar, renomear e excluir.
// - Com um projeto aberto, cada alteração é gravada sozinha (debounce). O
//   "salvar" (Ctrl+S) só força a gravação já; sem projeto, ele pede um nome.
// - Nada substitui o documento da tela sem garantir que ele foi salvo ou que a
//   pessoa aceitou descartá-lo.
// - O servidor devolve uma revisão (hash do arquivo). Se o arquivo mudou por
//   fora (outra aba, outro programa), o editor pergunta antes de sobrescrever.
// - Ao recarregar a página, o último projeto volta aberto.
// - Ao voltar para a aba, o editor confere se o arquivo mudou (uma IA ou outro
//   programa pode tê-lo editado): sem alteração na tela, recarrega do disco;
//   com alteração, é conflito e a pessoa decide.
//
// ONDE os projetos moram é um "armazém" (armazem.mts): a pasta `projetos/` do
// servidor, ou uma pasta do computador escolhida na janela de projetos
// (Chrome/Edge). A escolha fica lembrada; o resto deste arquivo não muda com ela.
//
// Rotas: serve.py (GET/POST /api/projetos, GET/PUT/DELETE /api/projetos/{id},
// POST /api/projetos/{id}/renomear, POST /api/exportar, GET /api/status).
// ============================================================================

import { realcarAlteracoesIA } from './realce-ia.mts';
import { serializar, paraNDJSON } from '../projeto.mts';
import type { DocumentoSerializavel } from '../projeto.mts';
import { arquivosDoAgente, sincronizarInstrucoesPasta } from '../ia/pasta-instrucoes.mts';
import { decidirRecarga, perfilDoArquivo } from '../ia/recarregar.mts';
import * as st from '../state.ts';
import { gerarBib, gerarTeX } from '../exportar.ts';
import { extrairImagensEmbutidas } from './imagens-embutidas.mts';
import { pacoteDoPerfil } from '../perfis/exportacao-latex.mts';
import { catalogoPadrao, estiloDoPerfil, exportacaoLatexDisponivel, ICONE_DA_MARCA, resolverPerfil } from '../perfis/documento.mts';
import type { BlocoExportavel, NumerosDaExportacao } from '../exportar.ts';
import { noModoColaborativo } from '../cola/modo.ts';
import { TIPO_BLOCO } from '../constants.ts';
import { analisarZipLatex } from '../latex/cliente.mts';
import type { ResultadoAnalise } from '../latex/cliente.mts';
import { apontarImagens, blocosDoProjeto } from '../latex/blocos.mts';
import type { BlocoImportado, ResultadoImportacaoLatex } from '../latex/blocos.mts';
import { ehProjetoAnalisado } from '../latex/projeto.mts';
import type { ProjetoLatex } from '../latex/projeto.mts';
import { gerarCss, escoparCss } from '../latex/estilo.mts';
import { medirTitulos } from '../latex/estilo-titulos.mts';
import { blocosDosArquivos, ehEstrutural, temArquivosOriginais, zipDoProjeto } from '../latex/arquivos-projeto.mts';
import { semMetadadosDeImportacaoLatex } from '../latex/sumario.mts';
import { reunirParagrafos } from '../latex/paragrafo-impresso.mts';
import { chaveDaImagem } from '../latex/projeto-vivo.mts';
import { guardarImagensImportadas } from './importar-latex-imagens.mts';
import { registrarDiagnostico } from '../diagnostico.mts';
import { ErroArmazem, criarArmazemPasta, idDeNome, imagensCitadas, ehPastaDeProjeto, raizDeProjetos, abrirPastaDoNavegador, suportaPastaDoNavegador } from './armazem.mts';
import type { Armazem, ItemProjeto } from './armazem.mts';
import {
  escolherPastaLocal, lembrarPasta, pastaLembrada, suportaPastaLocal, temPermissao,
} from './pasta-local.mts';
import type { PastaEscolhida } from './pasta-local.mts';

export { idDeNome };

const API = '/api/projetos';
const ESPERA_AUTO_SALVAR = 1200; // ms depois da última alteração
const CHAVE_PROJETO = 'artbook-projeto-atual'; // { id, revisao }

// ---------------------------------------------------------------------------
// Contratos
// ---------------------------------------------------------------------------

/** Estado do chip da barra; cada um tem rótulo e dica próprios. */
type EstadoSalvamento = 'sem-projeto' | 'salvo' | 'pendente' | 'salvando' | 'erro' | 'conflito' | 'offline'
  | 'permissao';

/** O projeto aberto, como o localStorage o lembra. `onde`: em qual armazém. */
interface ProjetoAberto { id: string; revisao: string | null; onde?: Armazem['tipo'] | 'navegador'; }

/** Documento da tela: serve tanto ao `serializar` quanto à exportação. */
interface DocumentoDaTela {
  literal?: boolean;
  nocite?: boolean;
  estilo?: { id: string; versao: number } | null;
  metadadosAcademicos?: Record<string, unknown> | null;
  blocks: BlocoExportavel[];
}

/** O que a persistência usa do app.js. */
interface App {
  getDoc(): DocumentoDaTela;
  getCtx(): { numeros: NumerosDaExportacao };
  carregar(doc: DocumentoSerializavel): void | Promise<unknown>;
  preparar?(doc: DocumentoSerializavel): boolean | Promise<boolean>;
  garantirFiguras?(): Promise<{ falhas?: Array<{ motivo: string }> } | null | undefined>
    | { falhas?: Array<{ motivo: string }> } | null | undefined;
}

/** Opções do `inicializarPersistencia` (o app.js acrescenta `restaurar`). */
interface OpcoesPersistencia extends App { restaurar?: boolean; }

/** Botão da janela de confirmação. `valor` volta para quem perguntou. */
interface BotaoConfirmar { valor?: any; rotulo: string; principal?: boolean; perigo?: boolean; }

/** Janela modal aberta, na pilha. */
interface JanelaAberta { id: string; aoFechar: (() => void) | null; foco: HTMLElement | null; }

// ---------------------------------------------------------------------------
// Estado
// ---------------------------------------------------------------------------

let app: App | null = null;            // { getDoc, getCtx, carregar } vindos do app.js
let projeto: ProjetoAberto | null = null;        // { id, revisao } do arquivo aberto, ou null
let ultimoSalvo: string | null = null;    // NDJSON do que está no disco: diz se há alteração
let estado: EstadoSalvamento = 'sem-projeto';
let detalheEstado = '';
let timer: ReturnType<typeof setTimeout> | null = null;
let salvando: Promise<boolean> | null = null;       // Promise do salvamento em curso
let servidorOk = true;     // false: sem servidor, ou um serve.py sem as rotas
let motivoOffline = '';    // a mensagem que explica o servidorOk = false
let pasta = 'projetos';    // caminho absoluto, vindo do /api/status
let pastaEscolhida: PastaEscolhida | null = null; // a pasta do computador em uso, ou null
let acessoPasta = false;   // o navegador já deu permissão de escrita nela nesta sessão?
let restaurarPendente = false; // reabrir o último projeto assim que a permissão vier
let listaCache: ItemProjeto[] = [];
let ordenacao: string | undefined = 'data';
/** A janela de projetos: a visão e o template filtrados, o modo e o que está marcado. */
type VisaoProjetos = 'todos' | 'recentes' | 'problema';
let visaoProjetos: VisaoProjetos = 'todos';
let templateFiltrado: string | null = null;
const CHAVE_MODO_PROJETOS = 'artbook-projetos-modo';
let modoProjetos: 'grade' | 'lista' = (() => {
  try { return localStorage.getItem(CHAVE_MODO_PROJETOS) === 'lista' ? 'lista' : 'grade'; } catch { return 'grade'; }
})();
const marcadasProjetos = new Set<string>();

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T;
const rotaProjeto = (id: string): string => `${API}/${encodeURIComponent(id)}`;
const instantaneo = (doc: DocumentoSerializavel): string => paraNDJSON(serializar(doc));
const temAlteracoes = (): boolean => app !== null && instantaneo(app.getDoc()) !== ultimoSalvo;

/**
 * Id do projeto aberto no servidor, ou null. O envio de imagem usa: a imagem
 * vai para dentro dele. Na pasta local o servidor não tem o projeto: a imagem
 * vai para a espera dele, e o armazém traz a cópia para a pasta ao salvar.
 */
export const idProjetoAberto = (): string | null => (armazem.tipo === 'servidor' ? projeto?.id ?? null : null);

const urlsImagensProjetosLocais = new Map<string, string>();
const idsPastasImagens = new WeakMap<object, number>();
let proximoIdPastaImagens = 1;
function notificarProjetoProntoParaImagens(): void {
  window.dispatchEvent(new Event('artbook:projeto-pronto-imagens'));
}
window.addEventListener('beforeunload', () => {
  for (const url of urlsImagensProjetosLocais.values()) URL.revokeObjectURL(url);
  urlsImagensProjetosLocais.clear();
});

/** Versão síncrona em cache de `urlImagemProjetoLocal`; `null` se ainda não foi aberta. */
export function urlImagemProjetoLocalEmCache(caminho: string): string | null {
  const correspondencia = /^imagens\/([A-Za-z0-9][A-Za-z0-9._-]*)$/u.exec(caminho);
  if (armazem.tipo !== 'pasta' || !projeto || !pastaEscolhida || !acessoPasta || !correspondencia) return null;
  const idPasta = idsPastasImagens.get(pastaEscolhida);
  if (!idPasta) return null;
  return urlsImagensProjetosLocais.get(`${idPasta}/${projeto.id}/${caminho}`) ?? null;
}

/** Resolve uma imagem citada pelo projeto diretamente da pasta local selecionada. */
export async function urlImagemProjetoLocal(caminho: string): Promise<string | null> {
  const correspondencia = /^imagens\/([A-Za-z0-9][A-Za-z0-9._-]*)$/u.exec(caminho);
  if (armazem.tipo !== 'pasta' || !projeto || !pastaEscolhida || !acessoPasta || !correspondencia) return null;
  let idPasta = idsPastasImagens.get(pastaEscolhida);
  if (!idPasta) { idPasta = proximoIdPastaImagens++; idsPastasImagens.set(pastaEscolhida, idPasta); }
  const chave = `${idPasta}/${projeto.id}/${caminho}`;
  const existente = urlsImagensProjetosLocais.get(chave);
  if (existente) return existente;
  try {
    const pastaProjeto = await raizDeProjetos(pastaEscolhida).getDirectoryHandle(projeto.id);
    const pastaImagens = await pastaProjeto.getDirectoryHandle('imagens');
    const arquivo = await (await pastaImagens.getFileHandle(correspondencia[1])).getFile();
    const url = URL.createObjectURL(arquivo);
    urlsImagensProjetosLocais.set(chave, url);
    return url;
  } catch {
    return null;
  }
}

/**
 * A pasta local está em uso, mas sem permissão de escrita nesta sessão? Quem
 * gera imagem sozinho espera o `artbook:projeto-pronto-imagens` em vez de
 * citar no documento um arquivo que não pode gravar.
 */
export const pastaLocalSemPermissao = (): boolean => armazem.tipo === 'pasta' && !acessoPasta;

/**
 * Grava em `<pasta>/<id>/imagens/` uma imagem que o servidor já guardou, ANTES
 * de o documento citá-la. No servidor (ou sem projeto aberto) não há o que
 * fazer: o `/api/imagens` já pôs o arquivo no projeto ou na espera, e a espera
 * entra na pasta quando o projeto é criado.
 */
export async function gravarImagemNaPastaDoProjeto(caminho: string, dados: Blob): Promise<void> {
  if (armazem.tipo !== 'pasta' || !projeto) return;
  const correspondencia = /^imagens\/([A-Za-z0-9][A-Za-z0-9._-]*)$/u.exec(caminho);
  if (!correspondencia) throw new Error(`Caminho de imagem inesperado: ${caminho}`);
  if (!acessoPasta || !armazemPasta) throw new ErroArmazem(motivoIndisponivel(), 403);
  await armazemPasta.gravarImagem(projeto.id, correspondencia[1], dados);
}

/** Os bytes de um arquivo guardado em `imagens/`, da pasta do projeto ou do servidor. */
export async function lerArquivoGuardado(caminho: string): Promise<Uint8Array | null> {
  try {
    const resposta = await fetch(await urlImagemProjetoLocal(caminho) ?? caminho);
    // Sem o arquivo, um servidor de página única responde com a própria página.
    if (!resposta.ok || resposta.headers.get('Content-Type')?.startsWith('text/html')) return null;
    return new Uint8Array(await resposta.arrayBuffer());
  } catch { return null; }
}

export function baixarBytes(nome: string, dados: Uint8Array, tipo = 'application/octet-stream'): void {
  const url = URL.createObjectURL(new Blob([dados as BlobPart], { type: tipo }));
  const link = Object.assign(document.createElement('a'), { href: url, download: nome });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

/** ZIP do projeto LaTeX: os arquivos originais com as edições, ou o pacote gerado pelo editor. */
export async function baixarProjetoLatex(): Promise<void> {
  if (!temArquivosOriginais(st.doc.blocks)) { await exportarLatex(); return; }
  const { zip, faltando } = await zipDoProjeto(st.doc.blocks, lerArquivoGuardado);
  if (faltando.length) await avisar('Faltam arquivos no pacote', `Não encontrei no armazenamento: ${faltando.join(', ')}.`);
  baixarBytes(`${projeto?.id || 'projeto'}.zip`, zip, 'application/zip');
}

/** Inclui no pedido de exportação as imagens do projeto que só existem na pasta local. */
async function imagensLocaisParaExportacao(textoProjeto: string): Promise<Record<string, string>> {
  const saida: Record<string, string> = {};
  if (armazem.tipo !== 'pasta' || !projeto || !pastaEscolhida || !acessoPasta) return saida;
  const pastaProjeto = await raizDeProjetos(pastaEscolhida).getDirectoryHandle(projeto.id);
  let totalBytes = 0;
  for (const caminho of imagensCitadas(textoProjeto)) {
    const correspondencia = /^imagens\/([A-Za-z0-9][A-Za-z0-9._-]*)$/u.exec(caminho);
    if (!correspondencia) continue;
    let arquivo: Blob;
    try {
      const pastaImagens = await pastaProjeto.getDirectoryHandle('imagens');
      arquivo = await (await pastaImagens.getFileHandle(correspondencia[1])).getFile();
    } catch {
      // Se não estiver na pasta local, o servidor ainda pode encontrar a cópia
      // da área de espera ou do projeto que ele próprio armazena.
      continue;
    }
    totalBytes += arquivo.size;
    if (totalBytes > 30 * 1024 * 1024) {
      throw new Error('As imagens locais usadas no pacote LaTeX passam de 30 MiB. Reduza o tamanho dos arquivos e tente novamente.');
    }
    const bytes = new Uint8Array(await arquivo.arrayBuffer());
    let binario = '';
    for (let inicio = 0; inicio < bytes.length; inicio += 0x8000) {
      binario += String.fromCharCode(...bytes.subarray(inicio, inicio + 0x8000));
    }
    saida[correspondencia[1]] = btoa(binario);
  }
  return saida;
}

/** Atualiza os arquivos de IA diretamente dentro da pasta do projeto aberto. */
export async function atualizarArquivosAgente(textoProjeto: string): Promise<{ pasta: string; atualizados: number }> {
  if (!projeto) throw new Error('Salve ou abra um projeto antes de atualizar os arquivos do agente.');
  if (noModoColaborativo()) throw new Error('Saia da sala de colaboração para atualizar os arquivos do projeto.');
  if (!(await garantirAcesso())) throw new Error(motivoIndisponivel());

  if (armazem.tipo === 'pasta') {
    if (!pastaEscolhida) throw new Error('A pasta do projeto não está disponível. Abra novamente a pasta de projetos.');
    const destino = await raizDeProjetos(pastaEscolhida).getDirectoryHandle(projeto.id);
    const resultado = await sincronizarInstrucoesPasta(destino, textoProjeto);
    if (resultado.erros.length) {
      throw new Error(`Não foi possível gravar ${resultado.erros.map(({ arquivo }) => arquivo).join(', ')} na pasta do projeto.`);
    }
    return { pasta: `${pastaEscolhida.name}/${projeto.id}`, atualizados: resultado.criados.length + resultado.atualizados.length };
  }

  const arquivos = arquivosDoAgente(textoProjeto);
  const { dados } = await api<{ atualizados?: number }>('POST', `${rotaProjeto(projeto.id)}/agente`, { corpo: { arquivos } });
  return { pasta: `${pasta}/${projeto.id}`, atualizados: dados?.atualizados ?? Object.keys(arquivos).length };
}

function lembrar(): void {
  try {
    if (projeto) localStorage.setItem(CHAVE_PROJETO, JSON.stringify({ ...projeto, onde: ondeProjeto() }));
    else localStorage.removeItem(CHAVE_PROJETO);
  } catch { /* sem localStorage: só não reabre sozinho */ }
}

function lembrado(): ProjetoAberto | null {
  try { return JSON.parse(localStorage.getItem(CHAVE_PROJETO) || 'null'); } catch { return null; }
}

// ---------------------------------------------------------------------------
// Servidor
// ---------------------------------------------------------------------------

/** Fetch da API. Devolve JSON de controle ou NDJSON de projeto + revisão. */
async function api<T = unknown>(
  metodo: string,
  url: string,
  { corpo, revisao, ndjson = false }: { corpo?: unknown; revisao?: string | null; ndjson?: boolean } = {},
): Promise<{ dados: T; revisao: string | null }> {
  const headers: Record<string, string> = {};
  if (corpo !== undefined) headers['Content-Type'] = ndjson
    ? 'application/x-ndjson' : 'application/json';
  if (revisao) headers['If-Match'] = `"${revisao}"`;
  let resposta: Response;
  try {
    resposta = await fetch(url, {
      method: metodo,
      headers,
      body: corpo === undefined ? undefined : (ndjson ? (corpo as string) : JSON.stringify(corpo)),
    });
  } catch {
    registrarDiagnostico('persistencia', 'falha-rede', { metodo, rota: url.startsWith(API) ? 'projetos' : 'outra' });
    throw new ErroArmazem('Sem conexão com o servidor do editor. O serve.py ainda está rodando?', 0);
  }
  let dados: T | null = null;
  try {
    dados = ((resposta.headers.get('Content-Type') || '').startsWith('application/x-ndjson')
      ? await resposta.text() : await resposta.json()) as T;
  } catch { /* corpo vazio ou HTML */ }
  if (!resposta.ok) {
    registrarDiagnostico('persistencia', 'resposta-http-erro', {
      metodo,
      status: resposta.status,
      rota: url.startsWith(API) ? 'projetos' : 'outra',
    });
    throw new ErroArmazem((dados as { erro?: string } | null)?.erro || `Erro ${resposta.status} do servidor`, resposta.status);
  }
  const etag = resposta.headers.get('ETag');
  const revisaoResposta = etag ? etag.replaceAll('"', '') : ((dados as { revisao?: string } | null)?.revisao ?? null);
  registrarDiagnostico('persistencia', 'resposta-http-ok', {
    metodo,
    rota: url.startsWith(API) ? 'projetos' : 'outra',
    temRevisao: Boolean(revisaoResposta),
  });
  return { dados: dados as T, revisao: revisaoResposta };
}

const MENSAGEM_SERVIDOR_ANTIGO =
  'O servidor que está rodando é de uma versão antiga e não sabe salvar projetos. '
  + 'Pare-o (Ctrl+C no terminal dele) e rode ./web/abrir.sh de novo.';
const MENSAGEM_SEM_SERVIDOR =
  'O editor não conseguiu falar com o servidor. Rode ./web/abrir.sh e recarregue a página.';

// ---------------------------------------------------------------------------
// Armazéns: o servidor, ou a pasta do computador
// ---------------------------------------------------------------------------

/** O armazém do serve.py: a pasta `projetos/` ao lado do editor. */
const armazemServidor: Armazem = {
  tipo: 'servidor',
  get nome() { return pasta; },
  async listar() {
    const { dados } = await api<{ projetos?: ItemProjeto[] }>('GET', API);
    return dados?.projetos || [];
  },
  async ler(id) {
    const { dados, revisao } = await api<string>('GET', rotaProjeto(id));
    return { texto: dados, revisao };
  },
  // `fetch` direto, sem o `api()`: este roda a cada segundo, e cada chamada do
  // `api()` vira um registro de diagnóstico (que só guarda os 500 últimos).
  async carimbo(id) {
    try {
      const resposta = await fetch(`${rotaProjeto(id)}/carimbo`);
      if (!resposta.ok) return null;
      return ((await resposta.json()) as { carimbo?: string }).carimbo ?? null;
    } catch {
      return null;
    }
  },
  async criar(nome, texto) {
    const { dados } = await api<{ id: string; revisao: string }>('POST', `${API}?nome=${encodeURIComponent(nome)}`, {
      corpo: texto, ndjson: true,
    });
    return { id: dados.id, revisao: dados.revisao };
  },
  async gravar(id, texto, esperada) {
    const { revisao } = await api<string>('PUT', rotaProjeto(id), { corpo: texto, ndjson: true, revisao: esperada });
    return revisao;
  },
  async renomear(id, nome) {
    const { dados } = await api<{ id: string }>('POST', `${rotaProjeto(id)}/renomear`, { corpo: { nome } });
    return dados.id;
  },
  async excluir(id, { manterImagens = false } = {}) {
    await api('DELETE', rotaProjeto(id) + (manterImagens ? '?manter-imagens=1' : ''));
  },
};

/** A pasta local, quando escolhida; null no servidor. */
let armazemPasta: ReturnType<typeof criarArmazemPasta> | null = null;
let armazem: Armazem = armazemServidor;
let noNavegador = false;
const ondeProjeto = () => noNavegador ? 'navegador' : armazem.tipo;

/**
 * O envio de imagem ainda passa pelo servidor; a pasta local guarda uma cópia
 * de cada imagem que o projeto cita, buscada de lá.
 */
async function buscarImagemNoServidor(nome: string): Promise<Blob | null> {
  try {
    const resposta = await fetch(`/imagens/${encodeURIComponent(nome)}`);
    if (!resposta.ok || !(resposta.headers.get('Content-Type') || '').startsWith('image/')) return null;
    return await resposta.blob();
  } catch {
    return null;
  }
}

/** Completa `<pasta>/<id>/imagens/` em segundo plano: não atrasa o salvamento. */
function trazerImagensParaPasta(id: string, texto: string): Promise<{ trazidas: string[]; faltando: string[] } | null> {
  if (armazem !== armazemPasta || !armazemPasta) return Promise.resolve(null);
  return armazemPasta.sincronizarImagens(id, texto).then(({ trazidas, faltando }) => {
    if (trazidas.length || faltando.length) {
      registrarDiagnostico('persistencia', 'imagens-na-pasta', { trazidas: trazidas.length, faltando: faltando.length });
    }
    return { trazidas, faltando };
  }).catch(() => {
    // O próximo salvamento tenta de novo; a importação informa a falha local.
    return { trazidas: [], faltando: imagensCitadas(texto) };
  });
}

/** Dá para ler e gravar projetos agora? */
const disponivel = (): boolean => (armazem.tipo === 'pasta' ? acessoPasta : servidorOk);
const estadoIndisponivel = (): EstadoSalvamento => (armazem.tipo === 'pasta' ? 'permissao' : 'offline');
const motivoIndisponivel = (): string => (armazem.tipo === 'pasta'
  ? `Sem permissão para gravar na pasta “${armazem.nome}”. O navegador pede de novo a cada sessão: `
    + 'clique em “salvar” ou abra a janela de projetos (Ctrl+O) para permitir.'
  : motivoOffline);
/** Onde os projetos moram, nas mensagens curtas. */
const ondeCurto = (): string => noNavegador ? 'navegador' : armazem.tipo === 'pasta' ? armazem.nome : 'projetos';

/**
 * Pede a permissão da pasta, se faltar. O navegador só mostra o pedido dentro
 * de um clique (ou atalho) da pessoa: chame antes de qualquer outro `await`.
 */
async function garantirAcesso(): Promise<boolean> {
  if (armazem.tipo !== 'pasta' || acessoPasta) return disponivel();
  if (!pastaEscolhida || !(await temPermissao(pastaEscolhida, true))) return false;
  acessoPasta = true;
  registrarDiagnostico('persistencia', 'pasta-permitida');
  if (restaurarPendente) {
    restaurarPendente = false;
    await restaurarUltimoProjeto();
  } else {
    agendarAutoSalvar();
  }
  notificarProjetoProntoParaImagens();
  return true;
}

// ---------------------------------------------------------------------------
// Chip da barra
// ---------------------------------------------------------------------------

const ROTULOS: Record<EstadoSalvamento, string> = {
  'sem-projeto': 'não salvo · dê um nome',
  salvo: 'salvo',
  pendente: 'editando…',
  salvando: 'salvando…',
  erro: 'erro ao salvar',
  conflito: 'conflito',
  offline: 'sem salvar',
  permissao: 'sem acesso à pasta',
};

function definirEstado(novo: EstadoSalvamento, detalhe = ''): void {
  estado = novo;
  detalheEstado = detalhe;
  const el = $('status-salvamento');
  el.dataset.estado = novo;
  // Documento vazio e sem projeto: não há o que salvar, não há o que avisar.
  const vazio0 = (): boolean => !app?.getDoc().blocks.length;
  const vazio = novo === 'sem-projeto' && vazio0();
  el.textContent = vazio ? '' : ROTULOS[novo];
  const naoNomeado = !projeto && !vazio0();
  $('projeto-nome').textContent = projeto ? projeto.id : naoNomeado ? 'Sem nome' : 'sem projeto';
  $('projeto-nome').classList.toggle('sem-nome', naoNomeado);
  $('projeto-chip').classList.toggle('nao-salvo', naoNomeado);
  const salvarBtn = document.getElementById('projeto-salvar-nome');
  if (salvarBtn) salvarBtn.hidden = !naoNomeado || novo !== 'sem-projeto';
  const revisao = $('projeto-revisao');
  revisao.hidden = !projeto?.revisao;
  revisao.textContent = projeto?.revisao ? `rev. ${projeto.revisao.slice(0, 7)}` : '';
  revisao.title = projeto?.revisao ? `Revisão ${projeto.revisao}` : '';

  const onde = projeto ? `${armazem.nome}/${projeto.id}/projeto.ndjson` : '';
  const dicas: Record<EstadoSalvamento, string> = {
    'sem-projeto': 'Este documento ainda não está em nenhum projeto. Use "salvar" para dar um nome a ele.',
    salvo: `Salvo em ${onde}`,
    pendente: 'Alterações serão salvas em instantes.',
    salvando: `Gravando ${onde}…`,
    erro: `Não foi possível salvar: ${detalhe}`,
    conflito: 'O arquivo mudou fora do editor. Clique em "salvar" para decidir.',
    offline: motivoOffline,
    permissao: motivoIndisponivel(),
  };
  $('projeto-chip').title = `${projeto ? projeto.id + '\n' : ''}${dicas[novo]}${projeto?.revisao ? `\nRevisão ${projeto.revisao}` : ''}`
    + '\n\nClique para abrir a janela de projetos (Ctrl+O).';
}

// ---------------------------------------------------------------------------
// Janelas (modais)
// ---------------------------------------------------------------------------

/** Janelas abertas, da de baixo para a de cima. Esc fecha a do topo. */
const pilha: JanelaAberta[] = [];

function abrirModal(id: string, aoFechar: (() => void) | null = null): void {
  if (pilha.some((m) => m.id === id)) return;
  $(id).hidden = false;
  pilha.push({ id, aoFechar, foco: document.activeElement as HTMLElement | null });
}

function fecharModal(id: string): void {
  const i = pilha.findIndex((m) => m.id === id);
  if (i < 0) return;
  const [m] = pilha.splice(i, 1);
  $(id).hidden = true;
  if (m.foco && document.contains(m.foco)) m.foco.focus?.();
}

// A pilha é do editor inteiro: outras janelas (o seletor de templates, por
// exemplo) abrem e fecham por aqui, para o Esc e o clique fora valerem igual.
export { abrirModal, fecharModal };

function fecharTopo(): void {
  const m = pilha.at(-1);
  if (!m) return;
  if (m.aoFechar) m.aoFechar(); else fecharModal(m.id);
}

/**
 * Pergunta com botões. `botoes[0]` é a resposta de cancelar (Esc, clique fora).
 * @param {{titulo: string, texto: string, botoes: {valor: any, rotulo: string, principal?: boolean, perigo?: boolean}[]}} p
 */
export function confirmar({ titulo, texto, botoes, conteudo, largura }: {
  titulo: string; texto: string; botoes: BotaoConfirmar[]; conteudo?: HTMLElement; largura?: 'grande';
}): Promise<any> {
  return new Promise((resolver) => {
    $('confirmar-titulo').textContent = titulo;
    $('confirmar-texto').textContent = texto;
    const extra = $('confirmar-conteudo');
    extra.replaceChildren(...(conteudo ? [conteudo] : []));
    extra.hidden = !conteudo;
    $('modal-confirmar').querySelector('.modal-conteudo')?.classList.toggle('modal-grande', largura === 'grande');
    const caixa = $('confirmar-botoes');
    caixa.replaceChildren();
    const fim = (valor: any) => {
      fecharModal('modal-confirmar');
      extra.replaceChildren(); extra.hidden = true;
      $('modal-confirmar').querySelector('.modal-conteudo')?.classList.remove('modal-grande');
      resolver(valor);
    };
    let foco: HTMLButtonElement | null = null;
    for (const b of botoes) {
      const el = document.createElement('button');
      el.type = 'button';
      el.textContent = b.rotulo;
      if (b.principal) el.classList.add('principal');
      if (b.perigo) el.classList.add('perigo');
      el.addEventListener('click', () => fim(b.valor));
      caixa.append(el);
      if (b.principal || b.perigo || !foco) foco = el;
    }
    abrirModal('modal-confirmar', () => fim(botoes[0].valor));
    foco!.focus();
  });
}

const avisar = (titulo: string, texto: string): Promise<any> =>
  confirmar({ titulo, texto, botoes: [{ valor: true, rotulo: 'ok', principal: true }] });

let timerAviso: ReturnType<typeof setTimeout> | null = null;
/**
 * Mensagem curta no rodapé, que some sozinha. Para o que não pede decisão.
 *
 * `ms` existe para quem precisa de mais tempo do que os 2,8s padrão: um aviso
 * de paginação é texto para ler, e não um "salvo!".
 */
export function avisoRapido(texto: string, ms = 2800): void {
  const el = $('aviso-rapido');
  el.textContent = texto;
  el.hidden = false;
  clearTimeout(timerAviso ?? undefined);
  timerAviso = setTimeout(() => { el.hidden = true; }, ms);
}

/**
 * Janela de nome (novo projeto, salvar como, renomear). `executar(nome, marcada)`
 * faz o trabalho; se lançar, a mensagem aparece DENTRO da janela, que continua
 * aberta para a pessoa corrigir o nome. Resolve com o retorno de `executar`, ou
 * null se cancelar.
 */
function pedirNome({ titulo, botao, inicial = '', previa, opcao = null, executar }: {
  titulo: string;
  botao: string;
  inicial?: string;
  previa: (id: string, marcada: boolean) => string;
  opcao?: { rotulo: string; marcada: boolean } | null;
  executar: (nome: string, marcada: boolean, aoProgresso: (etapa: string, porcentagem: number) => void) => any;
}): Promise<any> {
  return new Promise((resolver) => {
    const form = $<HTMLFormElement>('form-nome');
    const campo = $<HTMLInputElement>('nome-campo');
    const erro = $('nome-erro');
    const caixa = $<HTMLInputElement>('nome-copiar');
    const rotuloOpcao = $('nome-opcao');
    const confirmarBtn = $<HTMLButtonElement>('nome-confirmar');
    const blocoProgresso = $('nome-progresso');

    const atualizarProgresso = (etapa: string, porcentagem: number): void => {
      blocoProgresso.hidden = false;
      atualizarBarraProgresso('nome-progresso-trilha', 'nome-progresso-barra', 'nome-progresso-etapa', etapa, porcentagem);
    };

    $('nome-titulo').textContent = titulo;
    confirmarBtn.textContent = botao;
    campo.value = inicial;
    erro.hidden = true;
    blocoProgresso.hidden = true;
    rotuloOpcao.hidden = !opcao;
    if (opcao) {
      rotuloOpcao.lastChild!.textContent = ` ${opcao.rotulo}`;
      caixa.checked = opcao.marcada;
    }

    const atualizar = () => {
      const id = idDeNome(campo.value);
      $('nome-previa').textContent = id ? previa(id, caixa.checked) : 'Use ao menos uma letra ou número.';
      confirmarBtn.disabled = !id;
    };
    const fim = (valor: any) => {
      form.onsubmit = null;
      blocoProgresso.hidden = true;
      fecharModal('modal-nome');
      resolver(valor);
    };

    campo.oninput = atualizar;
    caixa.onchange = atualizar;
    $('nome-cancelar').onclick = () => fim(null);
    let enviando = false;
    form.onsubmit = async (e) => {
      e.preventDefault();
      if (enviando || !idDeNome(campo.value)) return;
      enviando = true;
      confirmarBtn.disabled = true;
      confirmarBtn.textContent = 'Aguarde…';
      form.setAttribute('aria-busy', 'true');
      erro.hidden = true;
      blocoProgresso.hidden = true;
      try {
        fim(await executar(campo.value.trim(), caixa.checked, atualizarProgresso));
      } catch (falha) {
        blocoProgresso.hidden = true;
        erro.textContent = (falha as Error).message;
        erro.hidden = false;
        confirmarBtn.disabled = false;
        campo.focus();
        campo.select();
      } finally {
        enviando = false;
        confirmarBtn.textContent = botao;
        form.removeAttribute('aria-busy');
      }
    };

    atualizar();
    abrirModal('modal-nome', () => fim(null));
    campo.focus();
    campo.select();
  });
}

// ---------------------------------------------------------------------------
// Salvar
// ---------------------------------------------------------------------------

/**
 * Chamado a cada renderização do app.js. Só agenda gravação quando o documento
 * de fato difere do que está no disco (selecionar um bloco ou dar zoom não conta).
 */
export function agendarAutoSalvar(): void {
  if (noModoColaborativo()) return;
  if (!app) return;
  if (!projeto) { definirEstado(disponivel() ? 'sem-projeto' : estadoIndisponivel()); return; }
  if (estado === 'conflito' || estado === 'salvando') return;
  clearTimeout(timer ?? undefined);
  timer = setTimeout(() => {
    if (!temAlteracoes()) {
      if (estado === 'pendente') definirEstado('salvo');
      return;
    }
    definirEstado('pendente');
    salvarAgora();
  }, ESPERA_AUTO_SALVAR);
}

/**
 * Grava o projeto aberto já. `forcar` ignora a revisão (sobrescreve o disco).
 * `perguntar: false` deixa o conflito só no estado, para quem chama decidir
 * (sem abrir uma janela por cima de outra).
 */
async function salvarAgora({ forcar = false, perguntar = true }: { forcar?: boolean; perguntar?: boolean } = {}): Promise<boolean> {
  if (noModoColaborativo()) return false;
  clearTimeout(timer ?? undefined);
  timer = null;
  if (!projeto) return false;
  if (salvando) {
    await salvando;
    if (!temAlteracoes() && !forcar) return true;
  }

  const conteudo = serializar(app!.getDoc());
  const texto = paraNDJSON(conteudo);
  if (!forcar && texto === ultimoSalvo) {
    definirEstado('salvo');
    return true;
  }

  definirEstado('salvando');
  const alvo = projeto;
  const inicioSalvamento = performance.now();
  registrarDiagnostico('persistencia', 'salvamento-iniciado', {
    tamanhoBytes: new TextEncoder().encode(texto).byteLength,
    forcado: forcar,
  });
  salvando = (async (): Promise<boolean> => {
    try {
      const revisao = await armazem.gravar(alvo.id, texto, forcar ? null : alvo.revisao);
      if (projeto !== alvo) return true; // trocou de projeto no meio do caminho
      alvo.revisao = revisao;
      trazerImagensParaPasta(alvo.id, texto);
      ultimoSalvo = texto;
      lembrar();
      definirEstado('salvo');
      registrarDiagnostico('persistencia', 'salvamento-concluido', {
        duracaoMs: Math.round(performance.now() - inicioSalvamento),
        temRevisao: Boolean(revisao),
      });
      return true;
    } catch (e) {
      if (projeto !== alvo) return false;
      const falha = e as ErroArmazem;
      registrarDiagnostico('persistencia', 'falha-salvamento', {
        onde: armazem.tipo,
        status: Number(falha?.status || 0),
        nomeErro: falha?.name || 'Error',
        duracaoMs: Math.round(performance.now() - inicioSalvamento),
      });
      if (falha.status === 409) {
        definirEstado('conflito');
        if (perguntar) resolverConflito();
      } else {
        definirEstado('erro', falha.message);
        avisoRapido(`Não foi possível salvar: ${falha.message}`);
      }
      return false;
    } finally {
      salvando = null;
    }
  })();
  const ok = await salvando;
  // Editou enquanto gravava? Agenda a próxima rodada.
  if (ok && projeto === alvo && temAlteracoes()) agendarAutoSalvar();
  return ok;
}

async function resolverConflito(): Promise<void> {
  const id = projeto!.id;
  const escolha = await confirmar({
    titulo: 'O arquivo mudou fora do editor',
    texto: `${ondeCurto()}/${id}/projeto.ndjson foi alterado (por outra aba ou outro programa) depois que você o abriu. `
      + 'O salvamento automático está pausado até você decidir.',
    botoes: [
      { valor: 'depois', rotulo: 'agora não' },
      { valor: 'disco', rotulo: 'usar a do disco' },
      { valor: 'minha', rotulo: 'manter a minha', principal: true },
    ],
  });
  if (projeto?.id !== id) return;
  if (escolha === 'disco') await abrirProjeto(id, { semGuarda: true });
  else if (escolha === 'minha') await salvarAgora({ forcar: true });
}

/** "Salvar" do menu Arquivo / Ctrl+S. */
async function salvar(): Promise<void> {
  if (noModoColaborativo()) return;
  if (!(await garantirAcesso())) { await avisar('Não dá para salvar agora', motivoIndisponivel()); return; }
  if (!projeto) { await salvarComo(); return; }
  const aberto = projeto;
  if (estado === 'conflito') { await resolverConflito(); return; }
  if (await salvarAgora()) avisoRapido(`Salvo em ${aberto.id}/projeto.ndjson`);
  else if (estado === 'erro') await avisar('Não foi possível salvar', detalheEstado);
}

/** Cria um projeto com o documento da tela. Resolve true se salvou. */
async function salvarComo(inicial?: string): Promise<boolean> {
  if (noModoColaborativo()) return false;
  if (!(await garantirAcesso())) { await avisar('Não dá para salvar agora', motivoIndisponivel()); return false; }
  const doc = app!.getDoc();
  const id = await pedirNome({
    titulo: projeto ? `Salvar “${projeto.id}” como…` : 'Salvar como projeto',
    botao: 'salvar',
    inicial: inicial ?? (projeto ? `${projeto.id}-copia` : ''),
    previa: (id) => `Será salvo em ${ondeCurto()}/${id}/projeto.ndjson`,
    executar: async (nome) => {
      const conteudo = serializar(doc);
      const texto = paraNDJSON(conteudo);
      const criado = await armazem.criar(nome, texto);
      clearTimeout(timer ?? undefined);
      projeto = { id: criado.id, revisao: criado.revisao };
      ultimoSalvo = texto;
      lembrar();
      definirEstado('salvo');
      trazerImagensParaPasta(criado.id, texto);
      return criado.id;
    },
  });
  if (!id) return false;
  avisoRapido(`Salvo como “${id}”`);
  if (!$('modal-projetos').hidden) await carregarLista();
  return true;
}

// ---------------------------------------------------------------------------
// Trocar de documento
// ---------------------------------------------------------------------------

/**
 * Antes de substituir o documento da tela: grava o projeto aberto, ou pergunta
 * o que fazer com um documento que não está em projeto nenhum.
 */
async function podeTrocarDocumento(): Promise<boolean> {
  const doc = app!.getDoc();
  if (projeto) {
    if (!temAlteracoes() || await salvarAgora({ perguntar: false })) return true;
    return confirmar({
      titulo: 'Não foi possível salvar',
      texto: `As últimas alterações em “${projeto.id}” não foram gravadas no disco (${detalheEstado || 'conflito'}). `
        + 'Se continuar, elas serão perdidas.',
      botoes: [
        { valor: false, rotulo: 'cancelar' },
        { valor: true, rotulo: 'descartar e continuar', perigo: true },
      ],
    });
  }
  if (!doc.blocks.length) return true;
  const escolha = await confirmar({
    titulo: 'Guardar o documento atual?',
    texto: `O documento na tela (${doc.blocks.length} ${doc.blocks.length === 1 ? 'bloco' : 'blocos'}) `
      + 'não está salvo em nenhum projeto. Se continuar sem salvar, ele será substituído.',
    botoes: [
      { valor: 'cancelar', rotulo: 'cancelar' },
      { valor: 'descartar', rotulo: 'descartar', perigo: true },
      { valor: 'salvar', rotulo: 'salvar como projeto…', principal: true },
    ],
  });
  if (escolha === 'descartar') return true;
  if (escolha === 'salvar') return salvarComo();
  return false;
}

/** Entrega a versão reparada à revisão F3 sem substituir a tela de antemão. */
async function pedirRevisaoRecuperacao(
  id: string,
  resposta: { texto: string; revisao: string | null },
  recarga: Extract<ReturnType<typeof decidirRecarga>, { tipo: 'reparo' }>,
): Promise<void> {
  const ui = await import('./editar-com-ia.mts');
  ui.revisarRecuperacao(recarga.blocos as DocumentoDaTela['blocks'], {
    titulo: id,
    reparos: recarga.reparos.map(({ mensagem }) => mensagem),
    avisos: recarga.avisos.map(({ mensagem }) => mensagem),
    erros: recarga.erros.map(({ mensagem, paraIA }) => `${mensagem}${paraIA ? ` ${paraIA}` : ''}`),
    aplicar: async () => {
      const atual = app!.getDoc();
      const carregou = await app!.carregar({ ...atual, blocks: recarga.blocos });
      if (carregou === false) throw new Error('A versão recuperada não pôde ser desenhada. O documento atual continua aberto.');
    },
    aoAplicar: () => {
      clearTimeout(timer ?? undefined);
      projeto = { id, revisao: resposta.revisao };
      // A próxima gravação canônica deve passar pelo armazém: ele guarda
      // a versão original em .backup antes de substituir o arquivo.
      ultimoSalvo = null;
      lembrar();
      agendarAutoSalvar();
    },
  });
}

/** Abre um projeto do disco. Se o arquivo estiver com problema, nada muda na tela. */
/** Esqueleto da folha por cima da área de edição enquanto algo carrega. */
function folhaCarregando(ligado: boolean, texto = 'Abrindo o projeto…'): void {
  const el = document.getElementById('folha-carregando');
  if (!el) return;
  const rotulo = document.getElementById('folha-carregando-texto');
  if (rotulo) rotulo.textContent = texto;
  if (ligado) el.parentElement?.scrollTo(0, 0);
  el.hidden = !ligado;
  el.parentElement?.toggleAttribute('data-carregando', ligado);
}

async function abrirProjeto(id: string, opcoes: { semGuarda?: boolean } = {}): Promise<boolean> {
  try { return await abrirProjetoSemEsqueleto(id, opcoes); } finally { folhaCarregando(false); }
}

async function abrirProjetoSemEsqueleto(id: string, { semGuarda = false }: { semGuarda?: boolean } = {}): Promise<boolean> {
  if (noModoColaborativo()) return false;
  if (projeto?.id === id && !semGuarda) {
    fecharModal('modal-projetos');
    return true;
  }
  if (!semGuarda && !(await podeTrocarDocumento())) return false;

  folhaCarregando(true);
  let resposta: { texto: string; revisao: string | null };
  try {
    resposta = await armazem.ler(id);
  } catch (e) {
    folhaCarregando(false);
    await avisar(`Não foi possível abrir “${id}”`, (e as Error).message);
    return false;
  }
  // Recarregar o projeto aberto compara com o template da tela (trocá-lo por
  // fora passa pela revisão); abrir OUTRO projeto segue o template dele.
  const perfilDaTela = app!.getDoc().estilo?.id || 'artbook';
  const recarga = decidirRecarga(resposta.texto, {
    perfil: projeto?.id === id ? perfilDaTela : perfilDoArquivo(resposta.texto) ?? perfilDaTela,
    novoId: st.novoIdBloco,
  });
  if (recarga.tipo === 'falha') {
    const mensagens = recarga.problemas.map(({ mensagem, paraIA }) => `${mensagem}${paraIA ? ` ${paraIA}` : ''}`);
    await avisar(`“${id}” tem problemas`,
      `${ondeCurto()}/${id}/projeto.ndjson não pôde ser recuperado: ${mensagens.join('; ') || recarga.errosEstritos.join('; ')}. O documento da tela não foi alterado.`);
    return false;
  }

  if (recarga.tipo === 'reparo') {
    fecharModal('modal-projetos');
    await pedirRevisaoRecuperacao(id, resposta, recarga);
    return true;
  }

  const blocosAnteriores = projeto?.id === id ? structuredClone(app!.getDoc().blocks) : null;
  const r = { doc: recarga.doc };
  if (app!.preparar && !(await app!.preparar(r.doc))) {
    await avisar(`“${id}” não foi aberto`, 'A apresentação escolhida não pôde ser preparada. O documento atual continua aberto.');
    return false;
  }

  clearTimeout(timer ?? undefined);
  projeto = { id, revisao: resposta.revisao };
  // Antes de carregar: o carregar() renderiza, e a renderização compara com isto.
  ultimoSalvo = instantaneo(r.doc);
  lembrar();
  await app!.carregar(r.doc);
  if (blocosAnteriores) realcarAlteracoesIA(blocosAnteriores as st.BlocoEstado[], st.doc.blocks);
  notificarProjetoProntoParaImagens();
  definirEstado('salvo');
  fecharModal('modal-projetos');
  avisoRapido(recarga.avisos.length ? recarga.avisos.map((a) => a.mensagem).join('\n') : `“${id}” aberto`, recarga.avisos.length ? 12000 : 3000);
  return true;
}

/** Estrutura inicial vazia para que um projeto de pôster já abra como pôster. */
function blocosIniciaisDoPoster(): BlocoExportavel[] {
  const blocos: BlocoExportavel[] = [{
    id: st.novoIdBloco(), tipo: TIPO_BLOCO.CAPITULO,
    dados: { numero: '', prefixo: '', titulo: 'Título do pôster' },
  } as BlocoExportavel];
  const adicionar = (tipo: string, dados: Record<string, unknown>) => {
    blocos.push({ id: st.novoIdBloco(), tipo, dados } as BlocoExportavel);
  };
  adicionar(TIPO_BLOCO.PARAGRAFO, { texto: 'Autores · instituição' });
  for (const titulo of ['Introdução', 'Objetivo', 'Métodos', 'Resultados', 'Conclusão', 'Referências']) {
    adicionar(TIPO_BLOCO.SECAO, { titulo });
    adicionar(TIPO_BLOCO.PARAGRAFO, { texto: '' });
  }
  return blocos;
}

async function novoProjeto(modelo?: { id: string; nome: string }): Promise<void> {
  if (noModoColaborativo()) return;
  if (!(await garantirAcesso())) { await avisar('Não dá para criar projetos agora', motivoIndisponivel()); return; }
  const doc = app!.getDoc();
  const n = doc.blocks.length;
  const id = await pedirNome({
    titulo: modelo ? `Novo projeto · ${modelo.nome}` : 'Novo projeto',
    botao: 'criar',
    // Sem projeto aberto, o caso comum é "quero salvar o que já escrevi".
    opcao: n && !modelo ? { rotulo: `levar os ${n} ${n === 1 ? 'bloco' : 'blocos'} da tela`, marcada: !projeto } : null,
    previa: (id, copiar) => {
      const onde = `Será criado em ${ondeCurto()}/${id}/`;
      if (modelo) {
        if (!n) return `${onde} — começa vazio com ${modelo.nome}.`;
        if (projeto) return `${onde} — começa vazio com ${modelo.nome}; “${projeto.id}” continua salvo como está.`;
        return `${onde} — começa vazio com ${modelo.nome}; o documento da tela, que não está salvo, será descartado.`;
      }
      if (!n || copiar) return onde;
      return projeto
        ? `${onde} — começa vazio; “${projeto.id}” fica salvo como está.`
        : `${onde} — começa vazio; o documento da tela, que não está salvo, será descartado.`;
    },
    executar: async (nome, copiar) => {
      if (modelo && app!.preparar) {
        const rascunho = { blocks: [], estilo: { id: modelo.id, versao: 1 } } as DocumentoSerializavel;
        if (!(await app!.preparar(rascunho))) throw new Error(`Não foi possível preparar ${modelo.nome}.`);
      }
      // Grava o projeto aberto antes de sair dele.
      if (projeto && temAlteracoes() && !(await salvarAgora({ perguntar: false }))) {
        throw new Error(`Não foi possível salvar “${projeto.id}” antes de criar o novo: ${detalheEstado || 'conflito'}.`);
      }
      const atual = app!.getDoc();
      const novo = copiar ? atual : {
        blocks: modelo?.id.startsWith('poster-') ? blocosIniciaisDoPoster() : [], literal: false, nocite: false,
        estilo: modelo ? { id: modelo.id, versao: 1 } : atual.estilo,
        ...(modelo ? {} : { metadadosAcademicos: semMetadadosDeImportacaoLatex(atual.metadadosAcademicos) }),
      };
      const conteudo = serializar(novo);
      const texto = paraNDJSON(conteudo);
      const criado = await armazem.criar(nome, texto);
      clearTimeout(timer ?? undefined);
      projeto = { id: criado.id, revisao: criado.revisao };
      ultimoSalvo = texto;
      lembrar();
      if (!copiar) {
        const carregou = await app!.carregar(novo);
        if (carregou === false) throw new Error(`O projeto foi criado, mas ${modelo?.nome || 'o documento'} não pôde ser aberto.`);
      }
      definirEstado('salvo');
      trazerImagensParaPasta(criado.id, texto);
      return criado.id;
    },
  });
  if (!id) return;
  fecharModal('modal-projetos');
  avisoRapido(`Projeto “${id}” criado`);
}

/** Inicia um modelo de outra família sem converter o documento aberto. */
export function novoProjetoComTemplate(modelo: { id: string; nome: string }): Promise<void> {
  return novoProjeto(modelo);
}

// ---------------------------------------------------------------------------
// Janela de projetos
// ---------------------------------------------------------------------------

async function abrirJanelaProjetos(): Promise<void> {
  if (noModoColaborativo()) return;
  // Antes de tudo: o pedido de permissão da pasta só aparece dentro do clique.
  await garantirAcesso();
  abrirModal('modal-projetos');
  $<HTMLInputElement>('busca-projetos').value = '';
  visaoProjetos = 'todos';
  templateFiltrado = null;
  marcadasProjetos.clear();
  desenharOndeMora();
  await carregarLista();
  if (!$('modal-projetos').hidden) $<HTMLInputElement>('busca-projetos').focus();
}

/** A lateral da janela: onde os projetos moram, o estado disso e os ajustes para trocar. */
function desenharOndeMora(): void {
  const naPasta = armazem.tipo === 'pasta';
  const ok = disponivel();
  // O caminho completo vira `title`: na linha fica só o nome curto (`ondeCurto`),
  // porque o absoluto do servidor ocupava a largura toda do cabeçalho.
  $('projetos-onde').textContent = 'Salvando em';
  const pasta = $('projetos-pasta');
  pasta.textContent = noNavegador ? 'navegador' : `${ondeCurto()}/`;
  pasta.title = noNavegador ? 'Armazenamento do navegador' : armazem.nome;
  $('projetos-permitir').hidden = !naPasta || ok;
  const escolher = $<HTMLButtonElement>('projetos-escolher-pasta');
  escolher.hidden = !suportaPastaLocal();
  escolher.textContent = naPasta && !noNavegador ? 'Trocar pasta…' : 'Escolher pasta no computador…';
  const trocarLocal = $('projetos-usar-servidor');
  trocarLocal.hidden = naPasta ? !servidorOk : !suportaPastaDoNavegador();
  trocarLocal.textContent = naPasta ? 'Voltar para a pasta do editor' : 'Abrir projetos do navegador';
  const estadoLinha = $('projetos-estado');
  if (!ok) { estadoLinha.textContent = 'Sem acesso à pasta'; estadoLinha.dataset.nivel = 'aviso'; }
  else if (noNavegador) { estadoLinha.textContent = 'Salvando neste navegador'; estadoLinha.dataset.nivel = 'ok'; }
  else if (naPasta) { estadoLinha.textContent = 'Acompanhando o disco'; estadoLinha.dataset.nivel = 'ok'; }
  else { estadoLinha.textContent = 'Salvando no servidor'; estadoLinha.dataset.nivel = 'ok'; }
  const aviso = $('projetos-aviso');
  // Sem o seletor de pasta, dizer por quê: um botão que some sem explicação
  // faz parecer que o site não consegue ler os arquivos do computador.
  const semSeletor = !suportaPastaLocal() && !suportaPastaDoNavegador() && !naPasta;
  aviso.hidden = ok && !semSeletor;
  aviso.textContent = !ok ? motivoIndisponivel()
    : semSeletor ? 'Este navegador não deixa o site ler uma pasta do computador, então os projetos ficam no servidor. '
      + 'Para trabalhar numa pasta sua, abra o editor no Chrome ou no Edge (no Brave, ligue brave://flags/#file-system-access-api).'
      : '';
  $<HTMLButtonElement>('projetos-novo').disabled = !ok;
  $<HTMLButtonElement>('projetos-salvar-como').disabled = !ok || !app!.getDoc().blocks.length;
}

async function carregarLista(): Promise<void> {
  const lista = $('lista-projetos');
  // Esqueleto, não um "Carregando…": a janela nunca abre em branco.
  lista.setAttribute('aria-busy', 'true');
  lista.replaceChildren(...esqueletoDeLista());
  if (!disponivel()) { lista.replaceChildren(); lista.setAttribute('aria-busy', 'false'); return; }
  try {
    listaCache = await armazem.listar();
  } catch (e) {
    lista.replaceChildren(estadoVazio({
      titulo: 'Não foi possível listar os projetos',
      texto: (e as Error).message,
      acoes: [{ rotulo: 'Tentar de novo', aoClicar: () => { void carregarLista(); } }],
    }));
    lista.setAttribute('aria-busy', 'false');
    return;
  }
  for (const id of [...marcadasProjetos]) if (!listaCache.some((p) => p.id === id)) marcadasProjetos.delete(id);
  desenharLista();
  await verificarImagensOrfas();
  lista.setAttribute('aria-busy', 'false');
}

function formatarBytes(b: number): string {
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(0)} KB`;
  return `${(b / (1024 * 1024)).toFixed(1)} MB`;
}

async function verificarImagensOrfas(): Promise<void> {
  const container = $('projetos-orfas-container');
  if (!container) return;
  // As imagens órfãs são as do servidor; a pasta local não passa por ele.
  if (!servidorOk || armazem.tipo !== 'servidor') { container.hidden = true; return; }
  try {
    const { dados } = await api<{ totalOrfas?: number; totalBytes?: number }>('GET', '/api/imagens/orfas');
    if (dados?.totalOrfas && dados.totalOrfas > 0) {
      $('projetos-orfas-info').textContent =
        `${dados.totalOrfas} ${dados.totalOrfas === 1 ? 'imagem não utilizada' : 'imagens não utilizadas'} em disco (${formatarBytes(dados.totalBytes ?? 0)}).`;
      container.hidden = false;
    } else {
      container.hidden = true;
    }
  } catch {
    container.hidden = true;
  }
}

async function limparImagensOrfas(): Promise<void> {
  const container = $('projetos-orfas-container');
  const ok = await confirmar({
    titulo: 'Limpar imagens não utilizadas?',
    texto: 'Todas as imagens que não estão referenciadas em nenhum projeto serão removidas do disco. Esta ação não pode ser desfeita.',
    botoes: [
      { rotulo: 'cancelar' },
      { rotulo: 'limpar imagens', principal: true, perigo: true, valor: true },
    ],
  });
  if (!ok) return;
  try {
    const resposta = await fetch('/api/imagens/limpar-orfas', {
      method: 'POST',
      headers: { 'X-Artbook-Upload': '1' },
    });
    if (!resposta.ok) throw new Error(`Erro ${resposta.status}`);
    const dados = await resposta.json() as { totalRemovidas: number; bytesLiberados: number };
    container.hidden = true;
    avisoRapido(`${dados.totalRemovidas} imagem(ns) removida(s) (${formatarBytes(dados.bytesLiberados)} liberados)`);
  } catch (e) {
    await avisar('Erro ao limpar imagens', (e as Error).message);
  }
}

function estadoVazio({ icone = false, titulo, texto = '', acoes = [] }: {
  icone?: boolean;
  titulo: string;
  texto?: string;
  acoes?: Array<{ rotulo: string; principal?: boolean; aoClicar: () => void }>;
}): HTMLElement {
  const caixa = document.createElement('div');
  caixa.className = 'projetos-vazio';
  if (icone) {
    const marca = document.createElement('span');
    marca.className = 'projetos-vazio-icone';
    marca.setAttribute('aria-hidden', 'true');
    marca.innerHTML = ICONE_DA_MARCA;
    caixa.append(marca);
  }
  const forte = document.createElement('strong');
  forte.textContent = titulo;
  caixa.append(forte);
  if (texto) {
    const p = document.createElement('p');
    p.textContent = texto;
    caixa.append(p);
  }
  if (acoes.length) {
    const linha = document.createElement('div');
    linha.className = 'projetos-vazio-acoes';
    for (const acao of acoes) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = acao.rotulo;
      if (acao.principal) b.className = 'principal';
      b.addEventListener('click', acao.aoClicar);
      linha.append(b);
    }
    caixa.append(linha);
  }
  return caixa;
}

/** Cartões cinzentos enquanto a lista não chega (sem texto, é decoração). */
function esqueletoDeLista(quantas = 3): HTMLElement[] {
  return Array.from({ length: quantas }, () => {
    const el = document.createElement('div');
    el.className = 'cartao-projeto esqueleto';
    el.setAttribute('aria-hidden', 'true');
    const vitrine = document.createElement('div');
    vitrine.className = 'projeto-vitrine';
    const corpo = document.createElement('span');
    corpo.className = 'projeto-corpo esqueleto-texto';
    corpo.innerHTML = '<span class="esqueleto-barra"></span><span class="esqueleto-barra curta"></span>';
    el.append(vitrine, corpo);
    return el;
  });
}

function quando(segundos: number): string {
  const data = new Date(segundos * 1000);
  const min = Math.round((Date.now() - data.getTime()) / 60000);
  if (min < 1) return 'agora';
  if (min < 60) return `há ${min} min`;
  if (min < 24 * 60) return `há ${Math.round(min / 60)} h`;
  if (min < 48 * 60) return 'ontem';
  return data.toLocaleDateString('pt-BR');
}

const semAcento = (t: string): string => t.normalize('NFD').replace(/[̀-ͯ]/gu, '').toLowerCase();
const DIA_MS = 24 * 60 * 60 * 1000;

/** O template de um projeto: nome, cor e o desenho da miniatura. */
function templateDe(p: ItemProjeto): { nome: string; cor: string; tipo: 'texto' | 'capa' | 'poster' } {
  const perfil = catalogoPadrao.find((x) => x.id === p.perfil);
  if (!perfil) return { nome: p.perfil ? String(p.perfil) : 'Sem template', cor: '#185ABD', tipo: 'texto' };
  const tipo = perfil.composicao === 'poster' ? 'poster' : perfil.identidade.logo || perfil.grupo !== 'autoral' ? 'capa' : 'texto';
  return { nome: perfil.nome, cor: perfil.identidade.cor || '#185ABD', tipo };
}

/** A folha em miniatura, só com formas (o HTML é fixo; nada do projeto entra nele). */
function miniatura(p: ItemProjeto): HTMLElement {
  const el = document.createElement('div');
  el.setAttribute('aria-hidden', 'true');
  if (p.erro) {
    el.className = 'projeto-mini quebrado';
    el.innerHTML = '<b>!</b>';
    return el;
  }
  const { cor, tipo } = templateDe(p);
  el.style.setProperty('--cor', cor);
  if (tipo === 'poster') {
    el.className = 'projeto-mini poster';
    el.innerHTML = `<div class="cab"></div><div class="cols">${'<div><i class="s"></i><i></i><i></i><i class="c"></i><div class="cx"></div></div>'.repeat(3)}</div>`;
  } else if (tipo === 'capa') {
    el.className = 'projeto-mini capa';
    el.innerHTML = '<div class="brasao"></div><i class="f"></i><i class="t"></i><i class="t"></i><i class="f"></i>';
  } else {
    el.className = 'projeto-mini';
    el.innerHTML = '<i class="t"></i><i></i><i></i><i class="c"></i><div class="cx"></div><i class="s"></i><i></i><i></i><i></i><i class="c"></i>';
  }
  return el;
}

/**
 * A folha em miniatura sobre uma pilha de folhas: quanto maior o projeto, mais
 * folhas aparecem atrás (0, 1 ou 2). É só uma pista de tamanho; o número de
 * páginas não vem na listagem. As folhas de trás são decoração e a lista as
 * esconde (ver `.projeto-folha` no CSS).
 */
function pilhaDeFolhas(p: ItemProjeto): HTMLElement {
  const el = document.createElement('span');
  el.className = 'projeto-pilha';
  const atras = p.erro ? 0 : (p.blocos ?? 0) >= 60 ? 2 : (p.blocos ?? 0) >= 12 ? 1 : 0;
  for (let i = 0; i < atras; i += 1) {
    const folha = document.createElement('span');
    folha.className = 'projeto-folha';
    folha.setAttribute('aria-hidden', 'true');
    el.append(folha);
  }
  el.append(miniatura(p));
  return el;
}

/** Os projetos que a visão, o template e a busca deixam ver, na ordem escolhida. */
function projetosVisiveis(): ItemProjeto[] {
  const busca = semAcento($<HTMLInputElement>('busca-projetos').value.trim());
  const agora = Date.now();
  return listaCache
    .filter((p) => {
      if (visaoProjetos === 'problema') return Boolean(p.erro);
      if (visaoProjetos === 'recentes' && (p.erro || agora - p.modificado * 1000 > 7 * DIA_MS)) return false;
      if (templateFiltrado && p.perfil !== templateFiltrado) return false;
      return !busca || semAcento(`${p.id} ${templateDe(p).nome}`).includes(busca);
    })
    .sort((a, b) => {
      if (ordenacao === 'nome') return a.id.localeCompare(b.id, 'pt');
      if (ordenacao === 'blocos') return (b.blocos ?? 0) - (a.blocos ?? 0);
      return b.modificado - a.modificado;
    });
}

function itemDeNavegacao(rotulo: string, n: number, ativo: boolean, aoClicar: () => void,
  { cor, problema = false }: { cor?: string; problema?: boolean } = {}): HTMLElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'projetos-item' + (problema ? ' problema' : '');
  b.setAttribute('aria-pressed', String(ativo));
  if (cor) {
    const ponto = document.createElement('span');
    ponto.className = 'projetos-ponto';
    ponto.style.setProperty('--cor', cor);
    b.append(ponto);
  }
  const nome = document.createElement('span');
  nome.className = 'projetos-item-nome';
  nome.textContent = rotulo;
  const contagem = document.createElement('span');
  contagem.className = 'projetos-item-n';
  contagem.textContent = String(n);
  b.append(nome, contagem);
  b.addEventListener('click', aoClicar);
  return b;
}

function desenharNavegacao(): void {
  const agora = Date.now();
  const comProblema = listaCache.filter((p) => p.erro).length;
  const recentes = listaCache.filter((p) => !p.erro && agora - p.modificado * 1000 <= 7 * DIA_MS).length;
  if (visaoProjetos === 'problema' && !comProblema) visaoProjetos = 'todos';
  const escolher = (v: VisaoProjetos, t: string | null) => () => {
    visaoProjetos = v;
    templateFiltrado = t;
    desenharLista();
  };
  const visoes = [
    itemDeNavegacao('Todos', listaCache.length, visaoProjetos === 'todos' && !templateFiltrado, escolher('todos', null)),
    itemDeNavegacao('Recentes', recentes, visaoProjetos === 'recentes' && !templateFiltrado, escolher('recentes', null)),
  ];
  if (comProblema) {
    visoes.push(itemDeNavegacao('Com problema', comProblema, visaoProjetos === 'problema', escolher('problema', null), { problema: true }));
  }
  $('projetos-visoes').replaceChildren(...visoes);

  const porTemplate = new Map<string, ItemProjeto[]>();
  for (const p of listaCache) if (!p.erro && p.perfil) porTemplate.set(p.perfil, [...(porTemplate.get(p.perfil) ?? []), p]);
  const nav = $('projetos-templates');
  if (!porTemplate.size) { nav.replaceChildren(); return; }
  const rotulo = document.createElement('div');
  rotulo.className = 'projetos-nav-rotulo';
  rotulo.textContent = 'TEMPLATES';
  nav.replaceChildren(rotulo, ...[...porTemplate].map(([id, itens]) => itemDeNavegacao(
    templateDe(itens[0]).nome, itens.length, templateFiltrado === id,
    escolher('todos', templateFiltrado === id ? null : id), { cor: templateDe(itens[0]).cor },
  )));
}

function desenharContinuar(): void {
  const lugar = $('projetos-continuar');
  const busca = $<HTMLInputElement>('busca-projetos').value.trim();
  const ultimo = [...listaCache].filter((p) => !p.erro).sort((a, b) => b.modificado - a.modificado)[0];
  if (!ultimo || busca || templateFiltrado || visaoProjetos !== 'todos' || ultimo.id === projeto?.id) {
    lugar.replaceChildren();
    return;
  }
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'projetos-continuar';
  const mini = document.createElement('span');
  mini.className = 'projetos-continuar-mini';
  mini.append(miniatura(ultimo));
  const texto = document.createElement('span');
  texto.className = 'projetos-continuar-texto';
  const pequeno = document.createElement('small');
  pequeno.textContent = 'Continuar de onde parou';
  const nome = document.createElement('strong');
  nome.textContent = ultimo.id;
  texto.append(pequeno, nome);
  const quandoEl = document.createElement('span');
  quandoEl.className = 'projetos-continuar-quando';
  quandoEl.textContent = `${templateDe(ultimo).nome} · ${quando(ultimo.modificado)}`;
  const ir = document.createElement('span');
  ir.className = 'projetos-continuar-ir';
  ir.textContent = 'Abrir ›';
  b.append(mini, texto, quandoEl, ir);
  b.addEventListener('click', () => abrirProjeto(ultimo.id));
  lugar.replaceChildren(b);
}

function desenharSelecao(): void {
  const n = marcadasProjetos.size;
  $('projetos-faixa').dataset.selecao = n ? 'sim' : 'nao';
  $('projetos-lote').hidden = n === 0;
  $('projetos-lote-n').textContent = `${n} ${n === 1 ? 'selecionado' : 'selecionados'}`;
  $('lista-projetos').dataset.selecao = n ? 'sim' : 'nao';
}

function alternarMarca(id: string, cartao: HTMLElement, marca: HTMLElement): void {
  const marcada = !marcadasProjetos.has(id);
  if (marcada) marcadasProjetos.add(id); else marcadasProjetos.delete(id);
  cartao.classList.toggle('marcado', marcada);
  marca.setAttribute('aria-pressed', String(marcada));
  desenharSelecao();
}

function desenharLista(): void {
  const lista = $('lista-projetos');
  const itens = projetosVisiveis();
  const busca = $<HTMLInputElement>('busca-projetos').value.trim();

  // Sem projeto nenhum a barra SOME: as ações vão para o estado vazio, que é
  // onde a pessoa está olhando. Com projetos ela fica — inclusive quando a
  // busca não acha nada, porque é ali que se limpa a busca.
  const semProjetos = !listaCache.length;
  $('modal-projetos').dataset.vazio = semProjetos ? 'sim' : 'nao';
  lista.dataset.modo = modoProjetos;
  document.querySelectorAll<HTMLElement>('#modal-projetos [data-modo]').forEach((b) => {
    const ativo = b.dataset.modo === modoProjetos;
    b.classList.toggle('ativo', ativo);
    b.setAttribute('aria-pressed', String(ativo));
  });
  desenharNavegacao();
  desenharContinuar();
  desenharSelecao();

  const titulo = templateFiltrado ? templateDe(listaCache.find((p) => p.perfil === templateFiltrado) ?? { id: '', modificado: 0, perfil: templateFiltrado }).nome
    : visaoProjetos === 'recentes' ? 'Recentes' : visaoProjetos === 'problema' ? 'Com problema' : 'Todos os projetos';
  $('projetos-visao-titulo').textContent = titulo;
  $('projetos-subtitulo').textContent = semProjetos ? 'Nenhum projeto nesta pasta'
    : `${itens.length} de ${listaCache.length} · ordenados por ${{ nome: 'nome', blocos: 'tamanho' }[ordenacao ?? ''] ?? 'data'}`;

  if (semProjetos) {
    lista.replaceChildren(estadoVazio({
      icone: true,
      titulo: 'Nenhum projeto ainda',
      texto: armazem.tipo === 'pasta' && !noNavegador
        ? 'Crie um projeto novo ou salve como projeto o documento da tela. Se a pasta escolhida já tem projetos, '
          + 'cada subpasta com um projeto.ndjson aparece aqui; se ela mesma é um projeto, o editor a abre direto.'
        : 'Crie um projeto novo ou salve como projeto o documento que está na tela.',
      acoes: [
        { rotulo: 'Novo projeto', principal: true, aoClicar: () => { void novoProjeto(); } },
        { rotulo: 'Salvar como…', aoClicar: () => { void salvarComo(); } },
      ],
    }));
    return;
  }
  if (!itens.length) {
    lista.replaceChildren(estadoVazio({
      titulo: busca ? `Nada combina com “${busca}”` : 'Nada nesta visão',
      texto: 'A busca olha o nome do projeto e o do template.',
      acoes: [{
        rotulo: 'Limpar busca e filtros',
        aoClicar: () => {
          $<HTMLInputElement>('busca-projetos').value = '';
          visaoProjetos = 'todos';
          templateFiltrado = null;
          desenharLista();
          $<HTMLInputElement>('busca-projetos').focus();
        },
      }],
    }));
    return;
  }
  lista.replaceChildren(...itens.map(cartao));
}

function cartao(p: ItemProjeto): HTMLElement {
  const atual = projeto?.id === p.id;
  const marcado = marcadasProjetos.has(p.id);
  const el = document.createElement('div');
  el.className = 'cartao-projeto' + (atual ? ' atual' : '') + (marcado ? ' marcado' : '') + (p.erro ? ' quebrado' : '');
  el.setAttribute('role', 'listitem');

  const abrirBtn = document.createElement('button');
  abrirBtn.type = 'button';
  abrirBtn.className = 'linha-projeto-abrir';
  abrirBtn.title = p.erro ? `“${p.id}” não abre: ${p.erro}. Clique para ver o que está errado.`
    : atual ? 'Este é o projeto aberto' : `Abrir “${p.id}”`;
  const vitrine = document.createElement('span');
  vitrine.className = 'projeto-vitrine';
  vitrine.append(pilhaDeFolhas(p));
  const selos = document.createElement('span');
  selos.className = 'projeto-selos';
  if (atual || p.erro) {
    const selo = document.createElement('span');
    selo.className = 'linha-projeto-selo' + (p.erro ? ' erro' : '');
    selo.textContent = p.erro ? 'não abre' : 'Aberto';
    selos.append(selo);
  }
  vitrine.append(selos);
  const corpo = document.createElement('span');
  corpo.className = 'projeto-corpo';
  const nome = document.createElement('span');
  nome.className = 'linha-projeto-nome';
  nome.textContent = p.id;
  const meta = document.createElement('span');
  meta.className = 'linha-projeto-meta';
  meta.textContent = p.erro ? p.erro
    : `${templateDe(p).nome} · ${p.blocos ?? 0} ${p.blocos === 1 ? 'bloco' : 'blocos'} · ${quando(p.modificado)}`;
  corpo.append(nome, meta);
  abrirBtn.append(vitrine, corpo);
  abrirBtn.addEventListener('click', () => {
    // Com projetos marcados, o clique no cartão marca em vez de abrir.
    if (marcadasProjetos.size) alternarMarca(p.id, el, marca);
    else void abrirProjeto(p.id);
  });

  const marca = document.createElement('button');
  marca.type = 'button';
  marca.className = 'projeto-marca';
  marca.setAttribute('aria-pressed', String(marcado));
  marca.setAttribute('aria-label', `Selecionar “${p.id}”`);
  marca.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 13l4 4L19 7"/></svg>';
  marca.addEventListener('click', () => alternarMarca(p.id, el, marca));

  const acoes = document.createElement('div');
  acoes.className = 'linha-projeto-acoes';
  const renomearBtn = document.createElement('button');
  renomearBtn.type = 'button';
  renomearBtn.textContent = 'Renomear';
  renomearBtn.title = `Renomear “${p.id}”`;
  renomearBtn.setAttribute('aria-label', `Renomear “${p.id}”`);
  renomearBtn.addEventListener('click', () => renomear(p));
  const excluirBtn = document.createElement('button');
  excluirBtn.type = 'button';
  excluirBtn.className = 'perigo';
  excluirBtn.textContent = 'Excluir';
  excluirBtn.title = `Excluir “${p.id}”`;
  excluirBtn.setAttribute('aria-label', `Excluir “${p.id}”`);
  excluirBtn.addEventListener('click', () => excluir(p));
  acoes.append(renomearBtn, excluirBtn);

  el.append(abrirBtn, marca, acoes);
  return el;
}

async function renomear(p: ItemProjeto): Promise<void> {
  const novoId = await pedirNome({
    titulo: `Renomear “${p.id}”`,
    botao: 'renomear',
    inicial: p.id,
    previa: (id) => `A pasta passa a ser ${ondeCurto()}/${id}/`,
    executar: async (nome) => {
      if (idDeNome(nome) === p.id) {
        throw new Error(`O nome da pasta continua “${p.id}”. Use um nome diferente; espaços e acentos são convertidos no nome mostrado acima.`);
      }
      if (!(await garantirAcesso())) throw new Error(motivoIndisponivel());
      // Grava o que estiver pendente antes de a pasta mudar de nome.
      if (projeto?.id === p.id && temAlteracoes() && !(await salvarAgora({ perguntar: false }))) {
        throw new Error(`Salve “${p.id}” antes de renomear: ${detalheEstado || 'o arquivo mudou fora do editor'}.`);
      }
      // Uma gravação já iniciada precisa terminar ainda na pasta antiga.
      if (projeto?.id === p.id && salvando) await salvando;
      const renomeado = await armazem.renomear(p.id, nome);
      if (projeto?.id === p.id) {
        projeto = { ...projeto, id: renomeado };
        lembrar();
        definirEstado(estado, detalheEstado);
      }
      return renomeado;
    },
  });
  if (!novoId) return;
  avisoRapido(`Renomeado para “${novoId}”`);
  await carregarLista();
}

async function excluir(p: ItemProjeto): Promise<void> {
  await excluirVarios([p]);
}

async function excluirVarios(ps: ItemProjeto[]): Promise<void> {
  if (!ps.length) return;
  const um = ps.length === 1;
  const abertoEntre = ps.some((p) => projeto?.id === p.id);
  const ok = await confirmar({
    titulo: um ? `Excluir “${ps[0].id}”?` : `Excluir ${ps.length} projetos?`,
    texto: (um
      ? `A pasta ${ondeCurto()}/${ps[0].id}/ será apagada do disco, com o projeto.ndjson, as imagens e a cópia de segurança. `
      : `As pastas ${ps.map((p) => `${p.id}/`).join(', ')} serão apagadas de ${ondeCurto()}/, com os projetos, as imagens e as cópias de segurança. `)
      + 'Isto não pode ser desfeito.'
      + (abertoEntre ? ' A página será esvaziada: os blocos do projeto aberto saem da tela.' : ''),
    botoes: [
      { valor: false, rotulo: 'cancelar' },
      { valor: true, rotulo: um ? 'excluir' : `excluir ${ps.length}`, perigo: true },
    ],
  });
  if (!ok) return;
  const apagados: string[] = [];
  for (const p of ps) {
    try {
      // O projeto aberto continua na tela: as imagens dele não podem sumir junto.
      await armazem.excluir(p.id, { manterImagens: projeto?.id === p.id });
      apagados.push(p.id);
    } catch (e) {
      await avisar(`Não foi possível excluir “${p.id}”`, (e as Error).message);
      break;
    }
  }
  if (projeto && apagados.includes(projeto.id)) {
    clearTimeout(timer ?? undefined);
    projeto = null;
    ultimoSalvo = null;
    lembrar();
    // O projeto sumiu do disco: a página não pode seguir mostrando o que não
    // existe mais. Fica em branco (mesmo template), pronta para um novo projeto.
    const atual = app!.getDoc();
    await app!.carregar({
      blocks: [], literal: false, nocite: false,
      estilo: atual.estilo ?? null, metadadosAcademicos: {},
    } as DocumentoSerializavel);
    definirEstado('sem-projeto');
    fecharModal('modal-projetos');
  }
  for (const id of apagados) marcadasProjetos.delete(id);
  if (apagados.length) avisoRapido(apagados.length === 1 ? `“${apagados[0]}” excluído` : `${apagados.length} projetos excluídos`);
  await carregarLista();
}

// ---------------------------------------------------------------------------
// Trocar de lugar: a pasta do computador ou a do servidor
// ---------------------------------------------------------------------------

function usarPasta(escolhida: PastaEscolhida | null, privada = false): void {
  noNavegador = privada;
  pastaEscolhida = escolhida;
  armazemPasta = escolhida ? criarArmazemPasta(escolhida, { buscarImagem: buscarImagemNoServidor }) : null;
  armazem = armazemPasta ?? armazemServidor;
}

/** A pasta escolhida numa sessão anterior volta; a permissão pode pedir um clique. */
async function recuperarPasta(): Promise<void> {
  const lembrada = await pastaLembrada();
  if (!lembrada) return;
  usarPasta(lembrada);
  acessoPasta = await temPermissao(lembrada);
  registrarDiagnostico('persistencia', 'pasta-recuperada', { comPermissao: acessoPasta });
}

/** Ativa o armazenamento privado quando ainda não há uma pasta em uso. */
async function prepararArmazemNavegador(): Promise<void> {
  if (armazem !== armazemServidor || projeto) return;
  const privada = await abrirPastaDoNavegador();
  if (!privada || armazem !== armazemServidor || projeto) return;
  usarPasta(privada, true);
  acessoPasta = true;
  registrarDiagnostico('persistencia', 'armazem-do-navegador');
}

/** "escolher pasta no computador…" / "trocar pasta…". */
async function escolherPasta(): Promise<void> {
  let escolhida: PastaEscolhida | null;
  try {
    escolhida = await escolherPastaLocal();
  } catch (e) {
    await avisar('Não foi possível usar a pasta', (e as Error).message);
    return;
  }
  if (!escolhida) return;
  // O seletor em modo readwrite já pede a escrita; conferir cobre quem negou.
  if (!(await temPermissao(escolhida, true))) {
    await avisar('Sem permissão', `O navegador não deu permissão para gravar em “${escolhida.name}”.`);
    return;
  }
  await trocarArmazem(escolhida);
}

/**
 * Passa a salvar na pasta escolhida (null: volta para a do servidor). O que
 * estiver pendente é gravado antes onde estava; o documento da tela fica, e a
 * pessoa pode guardar uma cópia dele no lugar novo.
 */
async function trocarArmazem(destino: PastaEscolhida | null, privada = false): Promise<void> {
  if (projeto && temAlteracoes() && !(await salvarAgora({ perguntar: false }))) {
    const seguir = await confirmar({
      titulo: 'Não foi possível salvar',
      texto: `As últimas alterações em “${projeto.id}” não foram gravadas (${detalheEstado || 'conflito'}). `
        + 'Se trocar de pasta agora, elas ficam só na tela.',
      botoes: [
        { valor: false, rotulo: 'cancelar' },
        { valor: true, rotulo: 'trocar mesmo assim', perigo: true },
      ],
    });
    if (!seguir) return;
  }
  const anterior = projeto;
  const telaGravada = Boolean(anterior) && !temAlteracoes();
  clearTimeout(timer ?? undefined);
  timer = null;
  usarPasta(destino, privada);
  acessoPasta = Boolean(destino);
  if (destino && armazemPasta) {
    // Arquivos de apoio não podem impedir a troca de pasta nem salvar projetos.
    await armazemPasta.prepararInstrucoes().catch(() => {});
  }
  restaurarPendente = false;
  await lembrarPasta(privada ? null : destino);
  projeto = null;
  ultimoSalvo = null;
  lembrar();
  definirEstado(disponivel() ? 'sem-projeto' : estadoIndisponivel());
  registrarDiagnostico('persistencia', 'armazem-trocado', { para: armazem.tipo });
  desenharOndeMora();
  await carregarLista();
  // A pasta de um projeto só: abre direto, sem oferecer cópia do que estava na tela.
  if (destino && disponivel() && await ehPastaDeProjeto(destino).catch(() => false)) {
    await abrirProjeto(destino.name, { semGuarda: telaGravada });
    return;
  }
  if (anterior && app!.getDoc().blocks.length && disponivel()) {
    const levar = await confirmar({
      titulo: 'Levar o documento para cá?',
      texto: `“${anterior.id}” continua salvo onde estava. Quer salvar uma cópia dele em “${armazem.nome}”? `
        + 'Sem isso, o documento fica na tela, mas fora de qualquer projeto.',
      botoes: [
        { valor: false, rotulo: 'não, só trocar' },
        { valor: true, rotulo: 'salvar aqui…', principal: true },
      ],
    });
    if (levar) await salvarComo(anterior.id);
  }
}

// ---------------------------------------------------------------------------
// Mudanças feitas fora do editor
// ---------------------------------------------------------------------------

let conferindo = false;
/** A revisão que não abriu (arquivo com problema): avisa uma vez, não a cada foco. */
let revisaoRecusada: string | null = null;

/**
 * O arquivo mudou por fora (uma IA, um editor de texto, o Git)? Sem alteração
 * na tela, o disco manda e a tela recarrega; com alteração, é conflito, e a
 * pessoa decide.
 *
 * Devolve false quando NÃO conferiu (janela aberta, salvamento em curso…):
 * o vigia usa isso para tentar de novo no próximo tique, em vez de dar a
 * mudança por vista.
 */
async function conferirDisco(): Promise<boolean> {
  if (conferindo || noModoColaborativo() || !projeto || !disponivel() || pilha.length) return false;
  if (salvando || estado === 'salvando' || estado === 'conflito') return false;
  const alvo = projeto;
  conferindo = true;
  try {
    let lido: { texto: string; revisao: string | null };
    try {
      lido = await armazem.ler(alvo.id);
    } catch {
      return true; // sumiu ou sem rede: o próximo salvamento avisa
    }
    if (projeto !== alvo || !lido.revisao || lido.revisao === alvo.revisao || lido.revisao === revisaoRecusada) return true;
    registrarDiagnostico('persistencia', 'mudanca-externa', { onde: armazem.tipo, comAlteracoes: temAlteracoes() });
    if (temAlteracoes()) {
      clearTimeout(timer ?? undefined);
      definirEstado('conflito');
      await resolverConflito();
      return true;
    }
    if (await abrirProjeto(alvo.id, { semGuarda: true })) {
      revisaoRecusada = null;
      avisoRapido(`“${alvo.id}” mudou fora do editor e foi recarregado`, 4000);
    } else {
      revisaoRecusada = lido.revisao;
    }
    return true;
  } finally {
    conferindo = false;
  }
}

/**
 * O vigia do arquivo: com a aba visível, pergunta ao armazém o carimbo do
 * projeto aberto (data + tamanho, sem ler o conteúdo) a cada segundo. Assim a
 * edição de uma IA aparece na tela mesmo com o editor aberto ao lado do
 * terminal, sem precisar trocar de janela (o `focus` só cobre quem troca).
 *
 * Só chama `conferirDisco` quando o carimbo mudou E ficou igual por um tique:
 * quem grava o arquivo em partes (truncar, depois escrever) não faz a tela
 * abrir um arquivo pela metade. O salvamento do próprio editor também muda o
 * carimbo; aí o `conferirDisco` lê, vê a mesma revisão e não faz nada.
 */
const VIGIA_MS = 1000;
let vigia: { id: string; visto: string | null; candidato: string | null } | null = null;
let vigiando = false;

async function vigiarDisco(): Promise<void> {
  if (vigiando || document.visibilityState !== 'visible') return;
  if (noModoColaborativo() || !projeto || !disponivel()) { vigia = null; return; }
  const id = projeto.id;
  vigiando = true;
  try {
    const carimbo = await armazem.carimbo(id);
    if (projeto?.id !== id || carimbo === null) return;
    // Projeto recém-aberto (ou trocado): o que está no disco é o que a tela tem.
    if (vigia?.id !== id) { vigia = { id, visto: carimbo, candidato: null }; return; }
    if (carimbo === vigia.visto) { vigia.candidato = null; return; }
    if (carimbo !== vigia.candidato) { vigia.candidato = carimbo; return; } // ainda mudando
    if (await conferirDisco()) vigia = { id, visto: carimbo, candidato: null };
  } finally {
    vigiando = false;
  }
}

// ---------------------------------------------------------------------------
// Exportar
// ---------------------------------------------------------------------------

/**
 * Pacote LaTeX (.zip): o .tex e o .bib saem do mesmo código dos botões ".tex" e
 * ".bib"; o servidor junta artbook.cls, fontes e as imagens que o .tex usa.
 * Não precisa de projeto salvo: exporta o que está na tela.
 */
async function exportarLatex(): Promise<void> {
  if (!servidorOk) { await avisar('Não dá para exportar agora', motivoOffline); return; }
  // O item do menu já fica `disabled` quando o perfil não tem pacote; este é o
  // segundo cadeado (ver `exportacaoLatexDisponivel`).
  if (!exportacaoLatexDisponivel(document.documentElement.dataset.perfilDocumento)) {
    await avisar('Este template não tem pacote LaTeX',
      'O contrato de exportação não tem entrada para ele: use Imprimir / PDF.');
    return;
  }
  const doc = app!.getDoc();
  if (!doc.blocks.length) { await avisar('Nada para exportar', 'O documento está vazio.'); return; }
  const nome = projeto?.id || 'capitulo';
  const botao = $<HTMLButtonElement>('exportar-latex');
  botao.disabled = true;
  botao.classList.add('carregando');
  avisoRapido('Gerando o pacote LaTeX…', 60000);
  try {
    // ANTES do .tex: as figuras de equação viram PNG e vão para `imagens/` do
    // projeto — é o que faz o pacote levar o gráfico (e não a equação) e o PDF
    // sair igual à folha. Sem servidor não há como subir imagem, e aí o `.tex`
    // sai com a equação, como antes.
    if (servidorOk && app!.garantirFiguras) {
      const figuras = await app!.garantirFiguras();
      if (figuras?.falhas?.length) {
        avisoRapido(`Sem a figura de ${figuras.falhas.length} equação(ões): `
          + `${figuras.falhas[0].motivo} — no .tex elas saem como equação.`, 6000);
      }
    }
    // Figuras com a imagem EMBUTIDA no documento (`data:` URI) viram arquivos
    // em `imagens/` — sem isso o `\\includegraphics` procurava um arquivo com o
    // texto do URI e a figura saía vazia no PDF.
    const embutidas = await extrairImagensEmbutidas(gerarTeX(doc, app!.getCtx().numeros,
      pacoteDoPerfil(document.documentElement.dataset.perfilDocumento)));
    let resposta: Response;
    try {
      resposta = await fetch('/api/exportar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nome,
          projeto: idProjetoAberto(),
          imagensLocais: { ...await imagensLocaisParaExportacao(paraNDJSON(serializar(doc))), ...embutidas.imagens },
          tex: embutidas.tex,
          bib: gerarBib(doc),
          perfil: document.documentElement.dataset.perfilDocumento || 'artbook',
        }),
      });
    } catch {
      throw new Error('Sem conexão com o servidor do editor.');
    }
    if (!resposta.ok) {
      const erro = await resposta.json().catch(() => null);
      throw new Error(erro?.erro || `Erro ${resposta.status} do servidor`);
    }
    const faltando = JSON.parse(resposta.headers.get('X-Artbook-Faltando') || '[]') as string[];
    const url = URL.createObjectURL(await resposta.blob());
    const link = Object.assign(document.createElement('a'), { href: url, download: `${nome}.zip` });
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);

    if (faltando.length) {
      await avisar('Pacote baixado, mas faltam imagens',
        `O .tex usa ${faltando.length === 1 ? 'uma imagem que não existe' : 'imagens que não existem'} `
        + `na pasta do livro: ${faltando.join(', ')}. O LaTeX vai reclamar até elas serem colocadas no pacote.`);
    } else {
      avisoRapido(`${nome}.zip baixado — descompacte e rode xelatex capitulo.tex`);
    }
  } catch (e) {
    $('aviso-rapido').hidden = true;
    await avisar('Não foi possível exportar', (e as Error).message);
  } finally {
    // Quem manda no `disabled` é o perfil: reabilitar aqui reabriria a porta
    // se o template tivesse trocado durante o envio.
    botao.disabled = !exportacaoLatexDisponivel(document.documentElement.dataset.perfilDocumento);
    botao.classList.remove('carregando');
  }
}

// ---------------------------------------------------------------------------
// Importar projeto LaTeX (.zip)
// ---------------------------------------------------------------------------

const LIMITE_ZIP_LATEX = 256 * 1024 * 1024;
const LIMITE_CANDIDATOS_LATEX = 20;

interface ImportacaoLatexPreparada {
  fluxo?: ImportacaoLatexPreparada;
  css?: string;
  perfilCss?: string;
  projeto: ProjetoLatex;
  convertido: ResultadoImportacaoLatex;
  /** Como o projeto foi preparado: com a compilação do LaTeX ou pela análise do código-fonte. */
  modoImportacao?: 'compilado' | 'simplificado' | 'modelo';
  /** Por que a importação simplificada foi escolhida (o título da falha, quando veio de um erro). */
  motivoSimplificada?: string;
}

/** Abre o seletor de arquivos; `null` quando a pessoa cancela. */
async function escolherZipLatex(): Promise<File | null> {
  const seletor = Object.assign(document.createElement('input'), { type: 'file', accept: '.tex,.zip,application/zip' });
  seletor.hidden = true;
  document.body.append(seletor);
  return new Promise<File | null>((resolver) => {
    seletor.onchange = () => resolver(seletor.files?.[0] ?? null);
    seletor.addEventListener('cancel', () => resolver(null), { once: true });
    seletor.click();
  }).finally(() => seletor.remove());
}

function atualizarBarraProgresso(
  trilhaId: string,
  barraId: string,
  etapaId: string,
  etapa: string,
  porcentagem: number,
  texto?: string,
): void {
  const valor = Math.max(0, Math.min(100, Math.round(porcentagem)));
  const legenda = texto ?? `${etapa} (${valor}%)`;
  const trilha = $(trilhaId);
  trilha.setAttribute('aria-valuenow', String(valor));
  trilha.setAttribute('aria-valuetext', legenda);
  $(barraId).style.width = `${valor}%`;
  $(etapaId).textContent = legenda;
}

/** Analisa o ZIP num worker, com barra de progresso e opção de cancelar. */
async function analisarZipComProgresso(
  arquivo: File,
  carregarBytes: () => Promise<Uint8Array>,
  principal?: string,
): Promise<ResultadoAnalise> {
  const modal = 'modal-importacao-progresso';
  const controlador = new AbortController();
  const cancelar = (): void => { controlador.abort(); fecharModal(modal); };
  const botaoCancelar = $('importacao-progresso-cancelar');
  $('importacao-progresso-texto').textContent = principal
    ? `Convertendo ${principal} de ${arquivo.name}. Você pode cancelar esta operação.`
    : `Lendo e analisando ${arquivo.name}. Você pode cancelar esta operação.`;
  const progresso = (etapa: string, porcentagem: number): void =>
    atualizarBarraProgresso('importacao-progresso-trilha', 'importacao-progresso-barra', 'importacao-progresso-etapa', etapa, porcentagem);
  progresso('Lendo arquivo ZIP…', 6);
  botaoCancelar.addEventListener('click', cancelar, { once: true });
  abrirModal(modal, cancelar);
  botaoCancelar.focus();
  try {
    const bytes = await carregarBytes();
    if (controlador.signal.aborted) throw new DOMException('Importação cancelada.', 'AbortError');
    const resultado = await analisarZipLatex(bytes, principal, controlador.signal, ({ etapa, porcentagem }) => {
      progresso(etapa, porcentagem);
    });
    progresso('Análise concluída', 100);
    return resultado;
  } finally {
    botaoCancelar.removeEventListener('click', cancelar);
    if (!$(modal).hidden) fecharModal(modal);
  }
}

async function escolherPrincipalLatex(candidatos: string[]): Promise<string | null> {
  if (candidatos.length > LIMITE_CANDIDATOS_LATEX) {
    throw new Error(`O ZIP tem mais de ${LIMITE_CANDIDATOS_LATEX} documentos LaTeX completos. Exporte um ZIP menor ou renomeie o principal para main.tex.`);
  }
  return await confirmar({
    titulo: 'Qual arquivo é o documento principal?',
    texto: `Encontrei ${candidatos.length} arquivos LaTeX completos no ZIP. Escolha qual importar.`,
    botoes: [
      { valor: null, rotulo: 'cancelar' },
      ...candidatos.map((nome) => ({ valor: nome, rotulo: nome, principal: /(^|\/)main\.tex$/iu.test(nome) })),
    ],
  }) as string | null;
}

/** Pede consentimento antes de baixar o motor e compilar o ZIP. */
async function consentirCompilacaoLatex(): Promise<'compilar' | 'simplificado' | 'cancelar'> {
  let bytes = 0;
  try { bytes = await estimarDownloadLatex(); } catch { /* a compilação informa a falha de rede */ }
  const formatar = (n: number) => n >= 1024 ** 3 ? `${(n / 1024 ** 3).toFixed(1)} GB` : `${Math.ceil(n / 1024 ** 2)} MB`;
  const conexao = (navigator as any).connection;
  const velocidade = Number(conexao?.downlink) * 1024 * 1024 / 8;
  const tempo = velocidade > 0 && bytes > 0 ? Math.max(1, Math.ceil(bytes / velocidade)) : 0;
  const duracao = tempo ? (tempo >= 60 ? `${Math.ceil(tempo / 60)} min` : `${tempo} s`) : '';
  const texto = bytes > 0
    ? `Este ZIP precisa do compilador LaTeX para preservar a paginação e a formatação. O compilador será baixado neste navegador (${formatar(bytes)}${duracao ? `, cerca de ${duracao} na conexão atual` : ''}) e ficará disponível em cache para próximos projetos. Os arquivos do ZIP são processados localmente. Pacotes adicionais podem ser solicitados durante a compilação.`
    : 'O compilador principal já está disponível em cache. Arquivos adicionais podem ser baixados se este projeto precisar de pacotes LaTeX que ainda não estão instalados. A compilação e o processamento do ZIP ocorrem neste navegador.';
  return await confirmar({
    titulo: 'Compilar projeto LaTeX neste navegador?', texto,
    botoes: [
      { valor: 'cancelar', rotulo: 'cancelar' },
      { valor: 'simplificado', rotulo: 'importar simplificado' },
      { valor: 'compilar', rotulo: bytes ? 'baixar e compilar' : 'compilar', principal: true },
    ],
  }) as 'compilar' | 'simplificado' | 'cancelar';
}

/** Analisa e compila o ZIP depois do consentimento explícito. */
async function compilarComProgresso(arquivo: File, principal: string) {
  const modal = 'modal-importacao-progresso';
  const controle = new AbortController();
  const cancelar = () => controle.abort();
  const botao = $('importacao-progresso-cancelar');
  const trilha = $('importacao-progresso-trilha');
  const tempo = $('importacao-progresso-tempo');
  const aviso = $('importacao-progresso-aviso');
  const inicio = Date.now();
  let ultimoPercentual = 0;
  const mostrarTempo = () => { tempo.textContent = formatarTempoDecorrido(Date.now() - inicio); };
  $('importacao-progresso-titulo').textContent = 'Compilando projeto LaTeX';
  $('importacao-progresso-texto').textContent = `Compilando ${principal} localmente. O tempo depende das fontes, pacotes e tamanho do projeto.`;
  trilha.classList.add('andamento');
  tempo.hidden = false;
  aviso.hidden = false;
  mostrarTempo();
  atualizarBarraProgresso('importacao-progresso-trilha', 'importacao-progresso-barra',
    'importacao-progresso-etapa', 'Preparando compilador…', 3, 'Preparando compilador…');
  const cronometro = setInterval(mostrarTempo, 1000);
  botao.addEventListener('click', cancelar);
  abrirModal(modal, cancelar);
  botao.focus();
  try {
    return await compilarNavegador(arquivo, principal, controle.signal, (progresso) => {
      ultimoPercentual = Math.max(ultimoPercentual, percentualDoProgresso(progresso));
      atualizarBarraProgresso('importacao-progresso-trilha', 'importacao-progresso-barra',
        'importacao-progresso-etapa', progresso.texto, ultimoPercentual, progresso.texto);
    });
  } finally {
    clearInterval(cronometro);
    tempo.hidden = true;
    aviso.hidden = true;
    trilha.classList.remove('andamento');
    botao.removeEventListener('click', cancelar);
    fecharModal(modal);
    $('importacao-progresso-titulo').textContent = 'Analisando projeto LaTeX';
  }
}

type DecisaoFalhaCompilacao = 'tentar' | 'simplificado' | 'cancelar';

/**
 * Mostra o erro real da compilação (sem stack cru) e pergunta o que fazer.
 * Cancelar mantém o documento atual intacto; nada é criado antes da escolha.
 */
async function perguntarAposFalhaCompilacao(
  falha: FalhaCompilacao,
  podeSimplificar: boolean,
): Promise<DecisaoFalhaCompilacao> {
  const partes = [falha.resumo];
  if (falha.detalhe) partes.push('', 'Detalhe técnico:', falha.detalhe);
  partes.push('', podeSimplificar
    ? 'Você pode tentar compilar novamente, importar o projeto sem compilar o LaTeX (os blocos são reconhecidos pelo código-fonte, sem a paginação exata nem o CSS do LaTeX) ou cancelar. O documento aberto não foi alterado.'
    : 'Não há blocos reconhecidos pelo código-fonte para importar sem compilar. Você pode tentar novamente ou cancelar. O documento aberto não foi alterado.');
  const transitoria = ['motor', 'rede', 'tempo', 'desconhecida'].includes(falha.tipo);
  const tentar = falha.retentavel;
  const principal = tentar && (transitoria || !podeSimplificar)
    ? 'tentar' : podeSimplificar ? 'simplificado' : tentar ? 'tentar' : 'cancelar';
  const botoes: BotaoConfirmar[] = [{ valor: 'cancelar', rotulo: 'cancelar' }];
  if (podeSimplificar) botoes.push({ valor: 'simplificado', rotulo: 'importar simplificado' });
  if (tentar) botoes.push({ valor: 'tentar', rotulo: 'tentar novamente' });
  for (const botao of botoes) botao.principal = botao.valor === principal;
  return await confirmar({
    titulo: falha.titulo, texto: partes.join('\n'), botoes, largura: 'grande',
  }) as DecisaoFalhaCompilacao;
}

/** O que o compilador sabe da linha: parágrafo, caixa de texto e de que arquivo e linhas do `.tex` ela veio. */
function origemDaLinha({ par, row, box, source, hyphen, glyphRange, origem }: Record<string, any>): Record<string, unknown> {
  return {
    ...(par && row && Array.isArray(box) ? { par, fila: row, caixa: box } : {}),
    ...(Array.isArray(source) ? { fonte: source } : {}),
    ...(Array.isArray(glyphRange) ? { glifos: glyphRange } : {}),
    ...(hyphen ? { hifen: true } : {}),
    ...(origem ? { origem } : {}),
  };
}

/** Aproveita o resultado da compilação: valida o limite, gera CSS e blocos. Não grava nada. */
function prepararImportacaoCompilada(
  dados: Awaited<ReturnType<typeof compilarNavegador>>,
  analise: ProjetoLatex,
  convertido: ResultadoImportacaoLatex,
): ImportacaoLatexPreparada {
  if (!Array.isArray(dados.pages) || !dados.pages.length) {
    throw new ErroCompilacao('O compilador não retornou nenhuma página.', { codigo: 'sem-paginas' });
  }
  if (dados.pages.length > 500) {
    throw new ErroCompilacao('A paginação exata suporta até 500 páginas.', { codigo: 'limite-paginas' });
  }
  const resolverFigura = resolverFigurasCompiladas(dados.entradas, analise.arquivoPrincipal, analise.assets);
  const perfilCss = analise.modelo?.perfil ?? (dados.medidas['col-nota'] > 0 ? 'pagina-duas-colunas' : 'pagina-limpa');
  const blocks: BlocoImportado[] = [];
  for (const [pagina, folha] of dados.pages.entries()) {
    for (const fig of folha.figures ?? []) {
      const { x, y, w, h } = fig;
      const nome = String(fig.name).replace(/^\.\//u, '');
      const imagem = resolverFigura(nome, fig.page);
      if (!imagem || ![x,y,w,h].every(Number.isFinite)) {
        dados.avisos.push('Não foi possível posicionar a imagem ' + nome);
        continue;
      }
      blocks.push({ id: st.novoIdBloco(), tipo: TIPO_BLOCO.FIGURA,
        dados: { imagem, legenda: nome, posLatex: { pagina, x, y, w, h } } });
    }
    for (const linha of folha.lines) {
      const { x, y, size, font, text } = linha;
      if (![x,y,size].every(Number.isFinite) || typeof text !== 'string') throw Error('Linha inválida');
      blocks.push({ id: st.novoIdBloco(), tipo: TIPO_BLOCO.PARAGRAFO,
        // O hífen que o LaTeX pôs para quebrar a palavra é desenho, não texto.
        dados: { texto: (linha.hyphen ? text.slice(0, -1) : text).normalize('NFKC'), posLatex: { ...origemDaLinha(linha), pagina, x, y, formula: linha.formula, latex: linha.latex,
          width: linha.width, color: linha.color, font, bold: /\/B|bold/i.test(font), smallcaps: /\+smcp/.test(font),
          size, italico: /\/I:/.test(font), mono: /mono|cmtt/i.test(font) } } });
    }
  }
  // O compilador mede a página e o corpo; o estilo dos títulos vem de como eles foram impressos.
  const titulos = medirTitulos(convertido.blocks, blocks, dados.medidas);
  const css = gerarCss({
    medidas: { ...titulos.medidas, ...dados.medidas }, fontes: { ...titulos.fontes, ...dados.fontes },
    cores: { ...titulos.cores, ...dados.cores }, semNumero: titulos.semNumero, alinhamentos: titulos.alinhamentos,
  });
  if (titulos.palavraDaParte) {
    for (const { dados: campos } of convertido.blocks) if (campos.parte) campos.parte = titulos.palavraDaParte;
  }
  escoparCss(css);
  if (dados.avisos.length) avisoRapido([...new Set(dados.avisos)].join('\n'), 12000);
  if (blocks.length) {
    return {
      fluxo: { projeto: analise, convertido, perfilCss, css },
      projeto: analise,
      css: css.replace('text-indent: var(--recuo)', 'text-indent: 0pt'),
      perfilCss: 'pagina-limpa',
      convertido: { ...convertido, blocks: reunirParagrafos(blocks), origensBlocos: {},
        metadados: { ...convertido.metadados, folhasLatex: String(dados.pages.length),
          tracosLatex: JSON.stringify(dados.pages.map((p: { rules?: number[][] }) => p.rules ?? [])) } },
    };
  }
  return { projeto: analise, convertido, perfilCss, css };
}

/**
 * Compila e, se falhar, mostra o erro e deixa a pessoa tentar de novo ou
 * importar sem compilação. Devolve null só quando a pessoa cancela.
 */
async function importarCompilando(
  arquivo: File,
  analise: ProjetoLatex,
  convertido: ResultadoImportacaoLatex,
): Promise<ImportacaoLatexPreparada | null> {
  let fase: FaseFalha = 'compilacao';
  for (;;) {
    try {
      const dados = await compilarComProgresso(arquivo, analise.arquivoPrincipal);
      fase = 'pos-processamento';
      const preparada = prepararImportacaoCompilada(dados, analise, convertido);
      registrarDiagnostico('latex', 'compilacao-concluida', { paginas: dados.pages.length });
      return { ...preparada, modoImportacao: 'compilado' };
    } catch (erro) {
      if (ehCancelamento(erro)) {
        registrarDiagnostico('latex', 'compilacao-cancelada');
        throw erro;
      }
      const falha = classificarFalhaCompilacao(erro, { fase });
      registrarDiagnostico('latex', 'falha-compilacao', {
        tipo: falha.tipo,
        ...(falha.subtipo ? { subtipo: falha.subtipo } : {}),
        fase: falha.fase,
        ...(falha.detalhe ? { detalhe: falha.detalhe.slice(0, 240) } : {}),
      });
      const podeSimplificar = convertido.blocks.length > 0 && falha.simplificavel;
      const decisao = await perguntarAposFalhaCompilacao(falha, podeSimplificar);
      if (decisao === 'cancelar') return null;
      if (decisao === 'simplificado') {
        registrarDiagnostico('latex', 'importacao-simplificada', { motivo: falha.tipo });
        return {
          projeto: analise, convertido,
          modoImportacao: 'simplificado',
          motivoSimplificada: falha.titulo,
        };
      }
      fase = 'compilacao';
    }
  }
}

async function prepararImportacaoLatex(arquivo: File): Promise<ImportacaoLatexPreparada | null> {
  let bytesCache: Uint8Array | null = null;
  const carregarBytes = async (): Promise<Uint8Array> => {
    if (!bytesCache) bytesCache = new Uint8Array(await arquivo.arrayBuffer());
    return bytesCache;
  };
  let principal: string | undefined;
  for (;;) {
    const analise = await analisarZipComProgresso(arquivo, carregarBytes, principal);
    if (!ehProjetoAnalisado(analise)) {
      principal = await escolherPrincipalLatex(analise.candidatos) ?? undefined;
      if (!principal) return null;
      continue;
    }
    const convertido = blocosDoProjeto(analise, st.novoIdBloco);
    // Modelo institucional nativo reconhecido (ex.: TCC UNIP, TG/Tese ITA):
    // o parser estrutural já lê capa, pré-textuais e corpo — importa direto
    // sem pedir para baixar ou compilar com BusyTeX.
    if (analise.modelo && convertido.blocks.length > 0) {
      return { projeto: analise, convertido, modoImportacao: 'modelo' };
    }
    const escolhaCompilacao = await consentirCompilacaoLatex();
    if (escolhaCompilacao === 'cancelar') return null;
    if (escolhaCompilacao === 'simplificado') {
      if (!convertido.blocks.length) {
        await avisar('Nada para importar', 'A análise do ZIP não reconheceu blocos que possam ser importados. Verifique se o arquivo principal escolhido é o documento completo.');
        return null;
      }
      return { projeto: analise, convertido, modoImportacao: 'simplificado' };
    }
    return await importarCompilando(arquivo, analise, convertido);
  }
}

const estiloDoModelo = (id: string): { id: string; versao: number } | null => {
  const perfil = resolverPerfil(catalogoPadrao, id);
  return perfil && estiloDoPerfil(perfil);
};

function documentoImportado(
  blocks: BlocoImportado[], { projeto, convertido, css, perfilCss }: ImportacaoLatexPreparada, nomeDoZip: string,
): DocumentoSerializavel {
  const atual = app!.getDoc();
  const perfil = perfilCss ?? projeto.modelo?.perfil;
  return {
    blocks, literal: false, nocite: projeto.nociteTodos,
    // Modelo reconhecido no ZIP: o projeto já abre no tema dele, com a folha de rosto preenchida.
    estilo: perfil ? estiloDoModelo(perfil) ?? atual.estilo : atual.estilo,
    metadadosAcademicos: {
      ...(atual.metadadosAcademicos || {}),
      ...(convertido.metadados || {}),
      tracosLatex: convertido.metadados?.tracosLatex,
      folhasLatex: convertido.metadados?.folhasLatex,
      cssLatex: css,
      importacaoLatex: {
        perfilCss,
        cssOriginal: css,
        arquivoZip: nomeDoZip,
        arquivoPrincipal: projeto.arquivoPrincipal,
        importadoEm: new Date().toISOString(),
        comandosBibliograficos: projeto.comandosBibliograficos,
        usaBiblatex: projeto.usaBiblatex,
        origensBlocos: convertido.origensBlocos,
      },
    },
  } as DocumentoSerializavel;
}

/** Cada imagem do ZIP e a versão dela na folha, para reaplicar quando o código mudar. */
function anotarImagens(doc: DocumentoSerializavel, projeto: ProjetoLatex, urls: ReadonlyMap<string, string>,
  dimensoes: ReadonlyMap<string, { largura: number; altura: number }>): void {
  const imagens = Object.fromEntries(Object.entries(projeto.assets).flatMap(([caminho, imagem]) => {
    const url = urls.get(caminho);
    return url ? [[chaveDaImagem(caminho, imagem), { url, ...dimensoes.get(caminho) }]] : [];
  }));
  const metadados = doc.metadadosAcademicos as Record<string, any>;
  metadados.importacaoLatex = { ...metadados.importacaoLatex, imagens };
}

/**
 * Compila de novo os arquivos do projeto e troca as páginas pelo resultado. Os arquivos não
 * mudam; se a compilação falhar, as páginas atuais ficam.
 */
export async function recompilarProjetoLatex(): Promise<boolean> {
  const metadados = st.doc.metadadosAcademicos as Record<string, any>;
  const { arquivoPrincipal, arquivoZip } = metadados.importacaoLatex ?? {};
  const estruturais = st.doc.blocks.filter(ehEstrutural);
  try {
    const { zip } = await zipDoProjeto(estruturais, lerArquivoGuardado);
    const analise = await analisarZipLatex(zip, arquivoPrincipal);
    if (!ehProjetoAnalisado(analise)) throw new Error(`Não encontrei ${arquivoPrincipal} entre os documentos do projeto.`);
    const convertido = blocosDoProjeto(analise, st.novoIdBloco);
    const dados = await compilarComProgresso(new File([zip as BlobPart], 'projeto.zip', { type: 'application/zip' }), arquivoPrincipal);
    const preparada = prepararImportacaoCompilada(dados, analise, convertido);
    const { urls, dimensoes, blobsPorNome } = await guardarImagensImportadas(analise.assets, { modoLocal: true, entradas: analise.entradas });
    for (const [nome, blob] of blobsPorNome) await gravarImagemNaPastaDoProjeto(`imagens/${nome}`, blob);
    const doc = documentoImportado(apontarImagens(preparada.convertido.blocks, urls, dimensoes), preparada, arquivoZip ?? 'projeto.zip');
    anotarImagens(doc, analise, urls, dimensoes);
    doc.blocks = [...doc.blocks, ...estruturais] as typeof doc.blocks;
    doc.extrasCabecalho = st.doc.extrasCabecalho;
    if (await app!.carregar(doc) === false) throw new Error('As páginas foram compiladas, mas não consegui mostrá-las.');
    st.agendarSalvar();
    return true;
  } catch (erro) {
    if (ehCancelamento(erro)) return false;
    const falha = classificarFalhaCompilacao(erro, { fase: 'compilacao' });
    await avisar(falha.titulo, [falha.resumo, ...(falha.detalhe ? ['', 'Detalhe técnico:', falha.detalhe] : [])].join('\n'));
    return false;
  }
}

/** Cria o projeto novo com o conteúdo importado e o abre; devolve o id criado. */
async function criarProjetoImportado(
  nome: string,
  nomeDoZip: string,
  preparada: ImportacaoLatexPreparada,
  pastaPrivada: PastaEscolhida | null,
  aoProgresso?: (etapa: string, porcentagem: number) => void,
): Promise<string> {
  const anterior = armazem;
  const destino = pastaPrivada ? criarArmazemPasta(pastaPrivada) : armazemPasta;
  if (!destino) throw new Error('A pasta para guardar a importação não está disponível.');
  const salvarAnterior = async () => {
    if (armazem !== anterior) throw new Error('O armazenamento mudou durante a importação.');
    if (projeto && temAlteracoes() && !(await salvarAgora({ perguntar: false }))) {
      throw new Error(`Não foi possível salvar “${projeto.id}” antes da importação: ${detalheEstado || 'conflito'}.`);
    }
  };
  await salvarAnterior();
  const totalImagens = Object.keys(preparada.projeto.assets).length;
  aoProgresso?.(totalImagens ? `Preparando ${totalImagens} imagem(ns)…` : 'Montando documento…', 5);

  const { urls, dimensoes, blobsPorNome, falhas } = await guardarImagensImportadas(preparada.projeto.assets, {
    modoLocal: true, entradas: preparada.projeto.entradas,
    aoProgresso: (atual, total) => {
      const pct = 5 + Math.round((atual / Math.max(1, total)) * 55);
      aoProgresso?.(`Convertendo imagens (${atual}/${total})…`, pct);
    },
  });

  aoProgresso?.('Criando projeto…', 65);
  const doc = documentoImportado(apontarImagens(preparada.convertido.blocks, urls, dimensoes), preparada, nomeDoZip);
  anotarImagens(doc, preparada.projeto, urls, dimensoes);
  const originais = await blocosDosArquivos(preparada.projeto.entradas, preparada.projeto.pastasZip, st.novoIdBloco);
  doc.blocks = [...doc.blocks, ...originais.blocos] as typeof doc.blocks;
  const textoProjeto = paraNDJSON(serializar(doc));
  const criado = await destino.criar(nome, textoProjeto);

  let faltandoLocal = 0;
  for (const [caminho, bytes] of originais.assets) {
    blobsPorNome.set(caminho.slice('imagens/'.length), new Blob([bytes as BlobPart]));
  }
  if (blobsPorNome.size) {
    const entradas = [...blobsPorNome.entries()];
    let gravadas = 0;
    for (const [nomeArquivo, blob] of entradas) {
      gravadas += 1;
      aoProgresso?.(
        `Gravando arquivos na pasta (${gravadas}/${entradas.length})…`,
        65 + Math.round((gravadas / entradas.length) * 25),
      );
      try {
        await destino.gravarImagem(criado.id, nomeArquivo, blob);
      } catch {
        faltandoLocal += 1;
      }
    }
  }

  if (app!.preparar && !(await app!.preparar(doc))) {
    throw new Error('O projeto foi criado, mas a apresentação escolhida não pôde ser preparada.');
  }
  await salvarAnterior();
  aoProgresso?.('Abrindo documento…', 95);
  if (pastaPrivada) {
    usarPasta(pastaPrivada, true);
    acessoPasta = true;
  }
  clearTimeout(timer ?? undefined);
  projeto = { id: criado.id, revisao: criado.revisao };
  ultimoSalvo = textoProjeto;
  lembrar();
  if (await app!.carregar(doc) === false) throw new Error('O projeto foi criado, mas não consegui abrir o documento importado.');
  notificarProjetoProntoParaImagens();
  definirEstado('salvo');
  aoProgresso?.('Importação concluída', 100);
  fecharModal('modal-projetos');
  if (falhas.length) {
    await avisar('Imagens não convertidas',
      `Não consegui converter para PNG: ${falhas.join(', ')}. As figuras entraram sem arquivo; escolha uma imagem em cada bloco.`);
  }
  if (faltandoLocal) {
    await avisar('Projeto criado com arquivos pendentes',
      `${faltandoLocal} arquivo(s) não foram gravados na pasta local.`);
  }
  return criado.id;
}

let importacaoLatexEmCurso = false;

export async function importarLatex(recebido?: File): Promise<void> {
  if (importacaoLatexEmCurso) return;
  importacaoLatexEmCurso = true;
  try {
    await executarImportacaoLatex(recebido);
  } catch (erro) {
    // Última barreira: o clique que chama importarLatex não aguarda a promise.
    // Nenhuma falha pode virar unhandledrejection e acender o banner global.
    if (!ehCancelamento(erro)) {
      const mensagem = (erro as Error)?.message || String(erro);
      registrarDiagnostico('latex', 'falha-importacao-inesperada', { erro: mensagem.slice(0, 240) });
      try {
        await avisar('Não foi possível importar o projeto LaTeX', 'A importação falhou antes de concluir. Tente novamente; o documento aberto não foi alterado.');
      } catch { /* já registrado no diagnóstico */ }
    }
  } finally {
    importacaoLatexEmCurso = false;
  }
}

/**
 * Porteiro da importação: qualquer erro que escape das etapas com diálogo
 * (escolha do arquivo, verificação de armazenamento, abertura do seletor) vira
 * uma janela de erro, nunca uma promise rejeitada solta.
 */
async function executarImportacaoLatex(recebido?: File): Promise<void> {
  try {
    await importarLatexComDialogo(recebido);
  } catch (erro) {
    if (ehCancelamento(erro)) return;
    const mensagem = (erro as Error)?.message || String(erro);
    registrarDiagnostico('latex', 'falha-importacao-inesperada', { erro: mensagem.slice(0, 240) });
    await avisar('Não foi possível importar o projeto LaTeX', mensagem);
  }
}

async function importarLatexComDialogo(recebido?: File): Promise<void> {
  if (noModoColaborativo()) {
    await avisar('Importação indisponível na sala', 'Saia da edição colaborativa para importar um projeto LaTeX.');
    return;
  }
  let arquivo = recebido ?? await escolherZipLatex();
  if (!arquivo) return;
  if (!/\.(tex|zip)$/iu.test(arquivo.name)) {
    await avisar('Arquivo inválido', 'Escolha um arquivo .tex ou um projeto .zip.');
    return;
  }
  if (arquivo.size > LIMITE_ZIP_LATEX) {
    await avisar('Arquivo grande demais', 'O ZIP deve ter até 256 MB.');
    return;
  }
  const precisaPastaPrivada = armazem.tipo === 'servidor';
  const pastaPrivada = precisaPastaPrivada ? await abrirPastaDoNavegador() : null;
  if (precisaPastaPrivada && !pastaPrivada) {
    await avisar('Não dá para importar agora', 'O armazenamento deste navegador não está disponível. Escolha uma pasta para guardar o projeto.');
    return;
  }
  if (!precisaPastaPrivada && !(await garantirAcesso())) {
    await avisar('Não dá para importar agora', motivoIndisponivel());
    return;
  }

  const armazemDeOrigem = armazem;
  try {
    if (/\.tex$/iu.test(arquivo.name)) {
      const { zipSync } = await import('fflate');
      const zip = zipSync({ [arquivo.name]: new Uint8Array(await arquivo.arrayBuffer()) });
      arquivo = new File([new Uint8Array(zip)], arquivo.name, { type: 'application/zip' });
    }
    const preparada = await prepararImportacaoLatex(arquivo);
    if (!preparada) return;
    if (!projeto && app!.getDoc().blocks.length) {
      const continuar = await confirmar({
        titulo: 'O documento atual não está salvo',
        texto: 'Criar o projeto importado vai substituir o conteúdo atual da tela. Salve esse rascunho antes ou cancele a importação.',
        botoes: [{ valor: false, rotulo: 'cancelar' }, { valor: true, rotulo: 'continuar', principal: true }],
      });
      if (!continuar) return;
    }
    const nomeArquivo = arquivo.name;
    const total = preparada.convertido.metadados?.folhasLatex;
    const base = arquivo.name.replace(/\.(tex|zip)$/iu, '').trim();
    const id = await pedirNome({
      titulo: 'Criar projeto importado', botao: 'importar',
      inicial: total ? base.slice(0, 36) + '-' + total + '-paginas' : base,
      opcao: total ? { marcada: true, rotulo: 'Manter as ' + total + ' páginas do LaTeX' } : null,
      previa: (novoId, manter) => {
        const modo = total && manter ? 'Edição por linha. Figuras e fórmulas podem ficar incompletas. '
          : total ? 'Em blocos, o número de páginas pode mudar. ' : '';
        return modo + 'Será criado em ' + (pastaPrivada ? 'navegador' : ondeCurto()) + '/' + novoId + '/.';
      },
      executar: (nome, manter, aoProgresso) => {
        if (armazem !== armazemDeOrigem) throw new Error('O armazenamento mudou durante a importação.');
        return criarProjetoImportado(nome, nomeArquivo,
          !manter && preparada.fluxo ? preparada.fluxo : preparada, pastaPrivada, aoProgresso);
      },
    });
    if (id) {
      const nomeModelo = preparada.projeto.modelo?.perfil
        ? resolverPerfil(catalogoPadrao, preparada.projeto.modelo.perfil)?.nome
        : null;
      avisoRapido(
        preparada.modoImportacao === 'modelo'
          ? `Projeto “${id}” importado${nomeModelo ? ` (${nomeModelo})` : ''}`
          : preparada.modoImportacao === 'simplificado'
            ? `Projeto “${id}” importado sem compilar o LaTeX${preparada.motivoSimplificada ? ` (${preparada.motivoSimplificada})` : ''}`
            : `Projeto “${id}” importado`,
        8000,
      );
    }
  } catch (erro) {
    if (ehCancelamento(erro)) return;
    const mensagem = (erro as Error)?.message || String(erro);
    registrarDiagnostico('latex', 'falha-importacao-latex', { erro: mensagem.slice(0, 240) });
    await avisar('Não foi possível importar o projeto LaTeX', mensagem);
  }
}

// ---------------------------------------------------------------------------
// Inicialização
// ---------------------------------------------------------------------------

/** Ao recarregar a página, reabre o projeto em que a pessoa estava. */
async function restaurarUltimoProjeto(): Promise<void> {
  const anterior = lembrado();
  // Projeto de outro armazém (a pasta foi trocada ou esquecida): não reabre.
  if (!anterior?.id || (anterior.onde ?? 'servidor') !== ondeProjeto()) { definirEstado('sem-projeto'); return; }
  registrarDiagnostico('persistencia', 'restauracao-iniciada', { onde: armazem.tipo });
  let resposta: { texto: string; revisao: string | null };
  try {
    resposta = await armazem.ler(anterior.id);
  } catch {
    registrarDiagnostico('persistencia', 'falha-restauracao');
    projeto = null;
    lembrar();
    definirEstado('sem-projeto');
    avisoRapido(`O projeto “${anterior.id}” não está mais em ${ondeCurto()}`);
    return;
  }
  // Ao restaurar, a tela ainda não tem o projeto: vale o template do arquivo.
  const recarga = decidirRecarga(resposta.texto, {
    perfil: perfilDoArquivo(resposta.texto) ?? (app!.getDoc().estilo?.id || 'artbook'),
    novoId: st.novoIdBloco,
  });
  if (recarga.tipo === 'falha') {
    registrarDiagnostico('persistencia', 'documento-restaurado-invalido');
    projeto = null; lembrar(); definirEstado('sem-projeto'); return;
  }

  if (recarga.tipo === 'reparo') {
    registrarDiagnostico('persistencia', 'documento-restaurado-recuperavel');
    await pedirRevisaoRecuperacao(anterior.id, resposta, recarga);
    return;
  }
  const r = { doc: recarga.doc };
  if (recarga.avisos.length) avisoRapido(recarga.avisos.map((a) => a.mensagem).join('\n'), 12000);

  if (resposta.revisao === anterior.revisao) {
    registrarDiagnostico('persistencia', 'restauracao-revisao-igual');
    // O disco está como a gente deixou: o que está na tela (localStorage) é o
    // mais novo — pode ter edições dos últimos segundos antes de fechar a aba.
    projeto = { id: anterior.id, revisao: resposta.revisao };
    ultimoSalvo = instantaneo(r.doc);
    definirEstado('salvo');
    agendarAutoSalvar();
    notificarProjetoProntoParaImagens();
    return;
  }
  // O arquivo mudou desde a última vez: o disco manda.
  registrarDiagnostico('persistencia', 'restauracao-revisao-alterada');
  projeto = { id: anterior.id, revisao: resposta.revisao };
  ultimoSalvo = instantaneo(r.doc);
  lembrar();
  await app!.carregar(r.doc);
  notificarProjetoProntoParaImagens();
  definirEstado('salvo');
}

function ligarEventos(): void {
  $('projeto-chip').addEventListener('click', abrirJanelaProjetos);
  $('salvar-menu').addEventListener('click', salvar);
  document.getElementById('projeto-salvar-nome')?.addEventListener('click', () => { void salvar(); });
  $('exportar-latex').addEventListener('click', exportarLatex);
  $('importar-latex').addEventListener('click', () => importarLatex());

  $('projetos-fechar').addEventListener('click', () => fecharModal('modal-projetos'));
  $('projetos-novo').addEventListener('click', () => { void novoProjeto(); });
  $('projetos-salvar-como').addEventListener('click', () => salvarComo());
  $('projetos-escolher-pasta').addEventListener('click', escolherPasta);
  $('projetos-usar-servidor').addEventListener('click', async () => {
    if (armazem.tipo === 'pasta') {
      await trocarArmazem(null);
      return;
    }
    const privada = await abrirPastaDoNavegador();
    if (privada) await trocarArmazem(privada, true);
    else await avisar('Projetos do navegador indisponíveis', 'O navegador não conseguiu abrir o armazenamento local.');
  });
  $('projetos-permitir').addEventListener('click', async () => {
    if (!(await garantirAcesso())) { avisoRapido('O navegador não deu permissão para a pasta'); return; }
    desenharOndeMora();
    await carregarLista();
  });

  // Voltou para a aba (depois de pedir a uma IA, ou de editar no editor de
  // texto): confere se o arquivo mudou enquanto a pessoa estava fora.
  window.addEventListener('focus', () => { conferirDisco(); });
  // Com a aba à vista, o vigia nota a mudança sem precisar do foco.
  setInterval(() => { void vigiarDisco(); }, VIGIA_MS);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') conferirDisco();
  });
  $('projetos-orfas-limpar')?.addEventListener('click', limparImagensOrfas);
  $<HTMLInputElement>('busca-projetos').addEventListener('input', desenharLista);
  $<HTMLSelectElement>('projetos-ordem').addEventListener('change', (e) => {
    ordenacao = (e.target as HTMLSelectElement).value;
    desenharLista();
  });
  document.querySelectorAll<HTMLElement>('#modal-projetos [data-modo]').forEach((btn) => {
    btn.addEventListener('click', () => {
      modoProjetos = btn.dataset.modo === 'lista' ? 'lista' : 'grade';
      try { localStorage.setItem(CHAVE_MODO_PROJETOS, modoProjetos); } catch { /* o modo só não fica lembrado */ }
      desenharLista();
    });
  });
  $('projetos-lote-limpar').addEventListener('click', () => { marcadasProjetos.clear(); desenharLista(); });
  $('projetos-lote-excluir').addEventListener('click', () => {
    void excluirVarios(listaCache.filter((p) => marcadasProjetos.has(p.id)));
  });
  // "/" leva à busca, como nas listas de trabalho; digitando num campo, vale o texto.
  document.addEventListener('keydown', (e) => {
    if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || $('modal-projetos').hidden) return;
    if (pilha.at(-1)?.id !== 'modal-projetos') return;
    if (/^(INPUT|SELECT|TEXTAREA)$/u.test((document.activeElement as HTMLElement | null)?.tagName ?? '')) return;
    e.preventDefault();
    $<HTMLInputElement>('busca-projetos').focus();
  });

  // Clicar no fundo escuro fecha a janela de cima (a mesma coisa que Esc).
  document.querySelectorAll('.modal').forEach((modal) => {
    modal.addEventListener('mousedown', (e) => {
      if (e.target === modal && pilha.at(-1)?.id === modal.id) fecharTopo();
    });
  });

  // Captura: com uma janela aberta, Esc e os atalhos são dela, não da folha.
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && pilha.length) {
      e.preventDefault();
      e.stopPropagation();
      fecharTopo();
      return;
    }
    const mod = e.ctrlKey || e.metaKey;
    if (!mod) return;
    const tecla = e.key.toLowerCase();
    if (tecla === 's') {
      e.preventDefault();
      if (pilha.length) return;
      if (e.shiftKey) salvarComo(); else salvar();
    } else if (tecla === 'o') {
      e.preventDefault();
      if (!pilha.length) abrirJanelaProjetos();
    }
  }, true);

  // Fechar a aba com alteração ainda não gravada: tenta gravar (keepalive
  // deixa o pedido terminar mesmo com a página saindo) e pede confirmação.
  window.addEventListener('beforeunload', (e) => {
    if (noModoColaborativo() || !projeto || !temAlteracoes()) return;
    const aberto = projeto;
    // Na pasta local não há gravação que sobreviva à página saindo: fica só a
    // confirmação. No servidor, o keepalive deixa o PUT terminar.
    if (armazem.tipo === 'servidor') {
      try {
        fetch(rotaProjeto(aberto.id), {
          method: 'PUT',
          keepalive: true,
          headers: { 'Content-Type': 'application/x-ndjson', 'If-Match': `"${aberto.revisao}"` },
          body: instantaneo(app!.getDoc()),
        });
      } catch { /* corpo grande demais para keepalive: fica a confirmação */ }
    }
    e.preventDefault();
    e.returnValue = '';
  });
}

/**
 * @param {{getDoc: () => object, getCtx: () => object, carregar: (doc: object) => void}} opcoes
 *   `carregar` troca o documento da tela (e zera o desfazer).
 */
export async function inicializarPersistencia(opcoes: OpcoesPersistencia): Promise<void> {
  app = opcoes;
  ligarEventos();
  try {
    const { dados } = await api<{ projetos?: boolean; pasta?: string }>('GET', '/api/status');
    servidorOk = !!dados?.projetos;
    motivoOffline = MENSAGEM_SERVIDOR_ANTIGO;
    if (dados?.pasta) pasta = dados.pasta;
  } catch (e) {
    // 404 no /api/status: serve.py anterior a ele. Sem resposta: sem servidor.
    servidorOk = false;
    motivoOffline = (e as ErroArmazem).status === 404 ? MENSAGEM_SERVIDOR_ANTIGO : MENSAGEM_SEM_SERVIDOR;
  }
  await recuperarPasta();
  if (!servidorOk || lembrado()?.onde === 'navegador') await prepararArmazemNavegador();
  if (!disponivel()) {
    // Pasta sem permissão: o último projeto reabre quando ela vier (num clique).
    restaurarPendente = armazem.tipo === 'pasta' && opcoes.restaurar !== false;
    definirEstado(estadoIndisponivel());
    return;
  }
  if (opcoes.restaurar !== false) await restaurarUltimoProjeto();
}
