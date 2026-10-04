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
//
// Rotas: serve.py (GET/POST /api/projetos, GET/PUT/DELETE /api/projetos/{id},
// POST /api/projetos/{id}/renomear, POST /api/exportar, GET /api/status).
// ============================================================================

import { serializar, paraNDJSON, abrir } from '../projeto.mts';
import type { DocumentoSerializavel } from '../projeto.mts';
import { blocks } from '../blocks/registry.ts';
import { gerarBib, gerarTeX } from '../exportar.ts';
import type { BlocoExportavel, NumerosDaExportacao } from '../exportar.ts';
import { noModoColaborativo } from '../cola/modo.ts';
import { registrarDiagnostico } from '../diagnostico.mts';

const API = '/api/projetos';
const ESPERA_AUTO_SALVAR = 1200; // ms depois da última alteração
const CHAVE_PROJETO = 'artbook-projeto-atual'; // { id, revisao }

// ---------------------------------------------------------------------------
// Contratos
// ---------------------------------------------------------------------------

/** Estado do chip da barra; cada um tem rótulo e dica próprios. */
type EstadoSalvamento = 'sem-projeto' | 'salvo' | 'pendente' | 'salvando' | 'erro' | 'conflito' | 'offline';

/** O projeto aberto, como o localStorage o lembra. */
interface ProjetoAberto { id: string; revisao: string | null; }

/** Um projeto na listagem do servidor. */
interface ItemProjeto { id: string; blocos?: number; modificado: number; revisao?: string | null; }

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
const PASTA_CURTA = 'projetos'; // nas mensagens: o caminho inteiro fica no topo da janela
let listaCache: ItemProjeto[] = [];
let ordenacao: string | undefined = 'data';

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T;
const rotaProjeto = (id: string): string => `${API}/${encodeURIComponent(id)}`;
const instantaneo = (doc: DocumentoSerializavel): string => paraNDJSON(serializar(doc));
const temAlteracoes = (): boolean => app !== null && instantaneo(app.getDoc()) !== ultimoSalvo;

/** Id do projeto aberto, ou null. O envio de imagem usa: a imagem vai para dentro dele. */
export const idProjetoAberto = (): string | null => projeto?.id ?? null;

/** Espelho do `_id_de_nome` do serve.py, para a prévia "será criado em…". */
export function idDeNome(nome: string): string {
  return String(nome).normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^[-_]+|[-_]+$/g, '').slice(0, 50);
}

function lembrar(): void {
  try {
    if (projeto) localStorage.setItem(CHAVE_PROJETO, JSON.stringify(projeto));
    else localStorage.removeItem(CHAVE_PROJETO);
  } catch { /* sem localStorage: só não reabre sozinho */ }
}

function lembrado(): ProjetoAberto | null {
  try { return JSON.parse(localStorage.getItem(CHAVE_PROJETO) || 'null'); } catch { return null; }
}

// ---------------------------------------------------------------------------
// Servidor
// ---------------------------------------------------------------------------

class ErroApi extends Error {
  status: number;
  constructor(mensagem: string, status: number) { super(mensagem); this.status = status; }
}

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
    throw new ErroApi('Sem conexão com o servidor do editor. O serve.py ainda está rodando?', 0);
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
    throw new ErroApi((dados as { erro?: string } | null)?.erro || `Erro ${resposta.status} do servidor`, resposta.status);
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
// Chip da barra
// ---------------------------------------------------------------------------

const ROTULOS: Record<EstadoSalvamento, string> = {
  'sem-projeto': 'não salvo',
  salvo: 'salvo',
  pendente: 'editando…',
  salvando: 'salvando…',
  erro: 'erro ao salvar',
  conflito: 'conflito',
  offline: 'sem salvar',
};

function definirEstado(novo: EstadoSalvamento, detalhe = ''): void {
  estado = novo;
  detalheEstado = detalhe;
  const el = $('status-salvamento');
  el.dataset.estado = novo;
  // Documento vazio e sem projeto: não há o que salvar, não há o que avisar.
  const vazio = novo === 'sem-projeto' && !app?.getDoc().blocks.length;
  el.textContent = vazio ? '' : ROTULOS[novo];
  $('projeto-nome').textContent = projeto ? projeto.id : 'sem projeto';
  const revisao = $('projeto-revisao');
  revisao.hidden = !projeto?.revisao;
  revisao.textContent = projeto?.revisao ? `rev. ${projeto.revisao.slice(0, 7)}` : '';
  revisao.title = projeto?.revisao ? `Revisão ${projeto.revisao}` : '';

  const onde = projeto ? `${pasta}/${projeto.id}/projeto.ndjson` : '';
  const dicas: Record<EstadoSalvamento, string> = {
    'sem-projeto': 'Este documento ainda não está em nenhum projeto. Use "salvar" para dar um nome a ele.',
    salvo: `Salvo em ${onde}`,
    pendente: 'Alterações serão salvas em instantes.',
    salvando: `Gravando ${onde}…`,
    erro: `Não foi possível salvar: ${detalhe}`,
    conflito: 'O arquivo mudou fora do editor. Clique em "salvar" para decidir.',
    offline: motivoOffline,
  };
  $('projeto-chip').title = `${dicas[novo]}${projeto?.revisao ? `\nRevisão ${projeto.revisao}` : ''}`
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

function fecharTopo(): void {
  const m = pilha.at(-1);
  if (!m) return;
  if (m.aoFechar) m.aoFechar(); else fecharModal(m.id);
}

/**
 * Pergunta com botões. `botoes[0]` é a resposta de cancelar (Esc, clique fora).
 * @param {{titulo: string, texto: string, botoes: {valor: any, rotulo: string, principal?: boolean, perigo?: boolean}[]}} p
 */
function confirmar({ titulo, texto, botoes }: { titulo: string; texto: string; botoes: BotaoConfirmar[] }): Promise<any> {
  return new Promise((resolver) => {
    $('confirmar-titulo').textContent = titulo;
    $('confirmar-texto').textContent = texto;
    const caixa = $('confirmar-botoes');
    caixa.replaceChildren();
    const fim = (valor: any) => { fecharModal('modal-confirmar'); resolver(valor); };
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
  executar: (nome: string, marcada: boolean) => any;
}): Promise<any> {
  return new Promise((resolver) => {
    const form = $<HTMLFormElement>('form-nome');
    const campo = $<HTMLInputElement>('nome-campo');
    const erro = $('nome-erro');
    const caixa = $<HTMLInputElement>('nome-copiar');
    const rotuloOpcao = $('nome-opcao');
    const confirmarBtn = $<HTMLButtonElement>('nome-confirmar');

    $('nome-titulo').textContent = titulo;
    confirmarBtn.textContent = botao;
    campo.value = inicial;
    erro.hidden = true;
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
      fecharModal('modal-nome');
      resolver(valor);
    };

    campo.oninput = atualizar;
    caixa.onchange = atualizar;
    $('nome-cancelar').onclick = () => fim(null);
    form.onsubmit = async (e) => {
      e.preventDefault();
      if (!idDeNome(campo.value)) return;
      confirmarBtn.disabled = true;
      erro.hidden = true;
      try {
        fim(await executar(campo.value.trim(), caixa.checked));
      } catch (falha) {
        erro.textContent = (falha as Error).message;
        erro.hidden = false;
        confirmarBtn.disabled = false;
        campo.focus();
        campo.select();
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
  if (!projeto) { definirEstado(servidorOk ? 'sem-projeto' : 'offline'); return; }
  if (estado === 'conflito' || estado === 'salvando') return;
  if (!temAlteracoes()) {
    if (estado === 'pendente') definirEstado('salvo');
    return;
  }
  definirEstado('pendente');
  clearTimeout(timer ?? undefined);
  timer = setTimeout(() => { salvarAgora(); }, ESPERA_AUTO_SALVAR);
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
      const { revisao } = await api<string>('PUT', rotaProjeto(alvo.id), {
        corpo: texto,
        ndjson: true,
        revisao: forcar ? null : alvo.revisao,
      });
      if (projeto !== alvo) return true; // trocou de projeto no meio do caminho
      alvo.revisao = revisao;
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
      const falha = e as ErroApi;
      registrarDiagnostico('persistencia', 'falha-salvamento', {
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
    texto: `${PASTA_CURTA}/${id}/projeto.ndjson foi alterado (por outra aba ou outro programa) depois que você o abriu. `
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

/** Botão "salvar" / Ctrl+S. */
async function salvar(): Promise<void> {
  if (noModoColaborativo()) return;
  if (!servidorOk) { await avisar('Não dá para salvar agora', motivoOffline); return; }
  if (!projeto) { await salvarComo(); return; }
  const aberto = projeto;
  if (estado === 'conflito') { await resolverConflito(); return; }
  if (await salvarAgora()) avisoRapido(`Salvo em ${aberto.id}/projeto.ndjson`);
  else if (estado === 'erro') await avisar('Não foi possível salvar', detalheEstado);
}

/** Cria um projeto com o documento da tela. Resolve true se salvou. */
async function salvarComo(): Promise<boolean> {
  if (noModoColaborativo()) return false;
  if (!servidorOk) { await avisar('Não dá para salvar agora', motivoOffline); return false; }
  const doc = app!.getDoc();
  const id = await pedirNome({
    titulo: projeto ? `Salvar “${projeto.id}” como…` : 'Salvar como projeto',
    botao: 'salvar',
    inicial: projeto ? `${projeto.id}-copia` : '',
    previa: (id) => `Será salvo em ${PASTA_CURTA}/${id}/projeto.ndjson`,
    executar: async (nome) => {
      const conteudo = serializar(doc);
      const texto = paraNDJSON(conteudo);
      const { dados } = await api<{ id: string; revisao: string }>('POST', `${API}?nome=${encodeURIComponent(nome)}`, {
        corpo: texto, ndjson: true,
      });
      clearTimeout(timer ?? undefined);
      projeto = { id: dados.id, revisao: dados.revisao };
      ultimoSalvo = texto;
      lembrar();
      definirEstado('salvo');
      return dados.id;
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

/** Abre um projeto do disco. Se o arquivo estiver com problema, nada muda na tela. */
async function abrirProjeto(id: string, { semGuarda = false }: { semGuarda?: boolean } = {}): Promise<boolean> {
  if (noModoColaborativo()) return false;
  if (projeto?.id === id && !semGuarda) {
    fecharModal('modal-projetos');
    return true;
  }
  if (!semGuarda && !(await podeTrocarDocumento())) return false;

  let resposta: { dados: string; revisao: string | null };
  try {
    resposta = await api<string>('GET', rotaProjeto(id));
  } catch (e) {
    await avisar(`Não foi possível abrir “${id}”`, (e as Error).message);
    return false;
  }
  const r = abrir(resposta.dados, blocks);
  if (!r.ok || !r.doc) {
    await avisar(`“${id}” tem problemas`,
      `${PASTA_CURTA}/${id}/projeto.ndjson não pôde ser aberto: ${r.erros.join('; ')}. O documento da tela não foi alterado.`);
    return false;
  }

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
  definirEstado('salvo');
  fecharModal('modal-projetos');
  avisoRapido(`“${id}” aberto`);
  return true;
}

async function novoProjeto(): Promise<void> {
  if (noModoColaborativo()) return;
  if (!servidorOk) { await avisar('Não dá para criar projetos agora', motivoOffline); return; }
  const doc = app!.getDoc();
  const n = doc.blocks.length;
  const id = await pedirNome({
    titulo: 'Novo projeto',
    botao: 'criar',
    // Sem projeto aberto, o caso comum é "quero salvar o que já escrevi".
    opcao: n ? { rotulo: `levar os ${n} ${n === 1 ? 'bloco' : 'blocos'} da tela`, marcada: !projeto } : null,
    previa: (id, copiar) => {
      const onde = `Será criado em ${PASTA_CURTA}/${id}/`;
      if (!n || copiar) return onde;
      return projeto
        ? `${onde} — começa vazio; “${projeto.id}” fica salvo como está.`
        : `${onde} — começa vazio; o documento da tela, que não está salvo, será descartado.`;
    },
    executar: async (nome, copiar) => {
      // Grava o projeto aberto antes de sair dele.
      if (projeto && temAlteracoes() && !(await salvarAgora({ perguntar: false }))) {
        throw new Error(`Não foi possível salvar “${projeto.id}” antes de criar o novo: ${detalheEstado || 'conflito'}.`);
      }
      const atual = app!.getDoc();
      const novo = copiar ? atual : {
        blocks: [], literal: false, nocite: false,
        estilo: atual.estilo, metadadosAcademicos: atual.metadadosAcademicos,
      };
      const conteudo = serializar(novo);
      const texto = paraNDJSON(conteudo);
      const { dados } = await api<{ id: string; revisao: string }>('POST', `${API}?nome=${encodeURIComponent(nome)}`, {
        corpo: texto, ndjson: true,
      });
      clearTimeout(timer ?? undefined);
      projeto = { id: dados.id, revisao: dados.revisao };
      ultimoSalvo = texto;
      lembrar();
      if (!copiar) await app!.carregar(novo);
      definirEstado('salvo');
      return dados.id;
    },
  });
  if (!id) return;
  fecharModal('modal-projetos');
  avisoRapido(`Projeto “${id}” criado`);
}

// ---------------------------------------------------------------------------
// Janela de projetos
// ---------------------------------------------------------------------------

async function abrirJanelaProjetos(): Promise<void> {
  if (noModoColaborativo()) return;
  abrirModal('modal-projetos');
  $<HTMLInputElement>('busca-projetos').value = '';
  $('projetos-pasta').textContent = pasta;
  const aviso = $('projetos-aviso');
  aviso.hidden = servidorOk;
  aviso.textContent = servidorOk ? '' : motivoOffline;
  $<HTMLButtonElement>('projetos-novo').disabled = !servidorOk;
  $<HTMLButtonElement>('projetos-salvar-como').disabled = !servidorOk || !app!.getDoc().blocks.length;
  await carregarLista();
  if (!$('modal-projetos').hidden) $<HTMLInputElement>('busca-projetos').focus();
}

async function carregarLista(): Promise<void> {
  const lista = $('lista-projetos');
  lista.replaceChildren(estadoVazio('Carregando…'));
  if (!servidorOk) { lista.replaceChildren(); return; }
  try {
    const { dados } = await api<{ projetos?: ItemProjeto[] }>('GET', API);
    listaCache = dados?.projetos || [];
  } catch (e) {
    lista.replaceChildren(estadoVazio((e as Error).message));
    return;
  }
  desenharLista();
  await verificarImagensOrfas();
}

function formatarBytes(b: number): string {
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(0)} KB`;
  return `${(b / (1024 * 1024)).toFixed(1)} MB`;
}

async function verificarImagensOrfas(): Promise<void> {
  const container = $('projetos-orfas-container');
  if (!container || !servidorOk) return;
  try {
    const { dados } = await api<{ totalOrfas?: number; totalBytes?: number }>('GET', '/api/imagens/orfas');
    if (dados?.totalOrfas && dados.totalOrfas > 0) {
      $('projetos-orfas-info').textContent =
        `🧹 ${dados.totalOrfas} imagem(ns) não utilizada(s) em disco (${formatarBytes(dados.totalBytes ?? 0)}).`;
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

function estadoVazio(texto: string, dica = ''): HTMLElement {
  const el = document.createElement('div');
  el.className = 'projetos-vazio';
  el.textContent = texto;
  if (dica) {
    const p = document.createElement('small');
    p.textContent = dica;
    el.append(p);
  }
  return el;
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

function desenharLista(): void {
  const lista = $('lista-projetos');
  const busca = $<HTMLInputElement>('busca-projetos').value.trim().toLowerCase();
  const itens = listaCache
    .filter((p) => p.id.toLowerCase().includes(busca))
    .sort((a, b) => (ordenacao === 'data' ? b.modificado - a.modificado : a.id.localeCompare(b.id)));

  if (!listaCache.length) {
    lista.replaceChildren(estadoVazio('Nenhum projeto ainda.',
      'Crie um com “+ novo projeto” ou guarde o que está na tela com “salvar documento atual como…”.'));
    return;
  }
  if (!itens.length) {
    lista.replaceChildren(estadoVazio(`Nenhum projeto com “${busca}”.`));
    return;
  }
  lista.replaceChildren(...itens.map(cartao));
}

function cartao(p: ItemProjeto): HTMLElement {
  const atual = projeto?.id === p.id;
  const el = document.createElement('div');
  el.className = 'card-projeto' + (atual ? ' atual' : '');
  el.setAttribute('role', 'listitem');

  const abrirBtn = document.createElement('button');
  abrirBtn.type = 'button';
  abrirBtn.className = 'card-projeto-abrir';
  abrirBtn.title = atual ? 'Este é o projeto aberto' : `Abrir “${p.id}”`;
  const nome = document.createElement('span');
  nome.className = 'card-projeto-nome';
  nome.textContent = p.id;
  const meta = document.createElement('span');
  meta.className = 'card-projeto-meta';
  meta.textContent = `${p.blocos ?? 0} ${p.blocos === 1 ? 'bloco' : 'blocos'} · editado ${quando(p.modificado)}`;
  abrirBtn.append(nome, meta);
  if (atual) {
    const selo = document.createElement('span');
    selo.className = 'card-projeto-selo';
    selo.textContent = 'aberto';
    abrirBtn.append(selo);
  }
  abrirBtn.addEventListener('click', () => abrirProjeto(p.id));

  const acoes = document.createElement('div');
  acoes.className = 'card-projeto-acoes';
  const renomearBtn = document.createElement('button');
  renomearBtn.type = 'button';
  renomearBtn.textContent = 'renomear';
  renomearBtn.addEventListener('click', () => renomear(p));
  const excluirBtn = document.createElement('button');
  excluirBtn.type = 'button';
  excluirBtn.className = 'perigo';
  excluirBtn.textContent = 'excluir';
  excluirBtn.addEventListener('click', () => excluir(p));
  acoes.append(renomearBtn, excluirBtn);

  el.append(abrirBtn, acoes);
  return el;
}

async function renomear(p: ItemProjeto): Promise<void> {
  const novoId = await pedirNome({
    titulo: `Renomear “${p.id}”`,
    botao: 'renomear',
    inicial: p.id,
    previa: (id) => `A pasta passa a ser ${PASTA_CURTA}/${id}/`,
    executar: async (nome) => {
      // Grava o que estiver pendente antes de a pasta mudar de nome.
      if (projeto?.id === p.id && temAlteracoes() && !(await salvarAgora({ perguntar: false }))) {
        throw new Error(`Salve “${p.id}” antes de renomear: ${detalheEstado || 'o arquivo mudou fora do editor'}.`);
      }
      const { dados } = await api<{ id: string }>('POST', `${rotaProjeto(p.id)}/renomear`, { corpo: { nome } });
      return dados.id;
    },
  });
  if (!novoId) return;
  if (projeto?.id === p.id) {
    projeto.id = novoId;
    lembrar();
    definirEstado(estado, detalheEstado);
  }
  avisoRapido(`Renomeado para “${novoId}”`);
  await carregarLista();
}

async function excluir(p: ItemProjeto): Promise<void> {
  const ok = await confirmar({
    titulo: `Excluir “${p.id}”?`,
    texto: `A pasta ${PASTA_CURTA}/${p.id}/ será apagada do disco, com o projeto.ndjson, as imagens e a cópia de segurança. `
      + 'Isto não pode ser desfeito.'
      + (projeto?.id === p.id ? ' O documento continua na tela, mas sem projeto.' : ''),
    botoes: [
      { valor: false, rotulo: 'cancelar' },
      { valor: true, rotulo: 'excluir', perigo: true },
    ],
  });
  if (!ok) return;
  try {
    // O projeto aberto continua na tela: as imagens dele não podem sumir junto.
    await api('DELETE', rotaProjeto(p.id) + (projeto?.id === p.id ? '?manter-imagens=1' : ''));
  } catch (e) {
    await avisar(`Não foi possível excluir “${p.id}”`, (e as Error).message);
    return;
  }
  if (projeto?.id === p.id) {
    clearTimeout(timer ?? undefined);
    projeto = null;
    ultimoSalvo = null;
    lembrar();
    definirEstado('sem-projeto');
  }
  avisoRapido(`“${p.id}” excluído`);
  await carregarLista();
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
  const doc = app!.getDoc();
  if (!doc.blocks.length) { await avisar('Nada para exportar', 'O documento está vazio.'); return; }
  const nome = projeto?.id || 'capitulo';
  const botao = $<HTMLButtonElement>('exportar-latex');
  botao.disabled = true;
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
    let resposta: Response;
    try {
      resposta = await fetch('/api/exportar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nome,
          projeto: projeto?.id ?? null,
          tex: gerarTeX(doc, app!.getCtx().numeros),
          bib: gerarBib(doc),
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
    await avisar('Não foi possível exportar', (e as Error).message);
  } finally {
    botao.disabled = false;
  }
}

// ---------------------------------------------------------------------------
// Inicialização
// ---------------------------------------------------------------------------

/** Ao recarregar a página, reabre o projeto em que a pessoa estava. */
async function restaurarUltimoProjeto(): Promise<void> {
  const anterior = lembrado();
  if (!anterior?.id) { definirEstado('sem-projeto'); return; }
  registrarDiagnostico('persistencia', 'restauracao-iniciada');
  let resposta: { dados: string; revisao: string | null };
  try {
    resposta = await api<string>('GET', rotaProjeto(anterior.id));
  } catch {
    registrarDiagnostico('persistencia', 'falha-restauracao');
    projeto = null;
    lembrar();
    definirEstado('sem-projeto');
    avisoRapido(`O projeto “${anterior.id}” não está mais na pasta de projetos`);
    return;
  }
  const r = abrir(resposta.dados, blocks);
  if (!r.ok || !r.doc) {
    registrarDiagnostico('persistencia', 'documento-restaurado-invalido');
    projeto = null; lembrar(); definirEstado('sem-projeto'); return;
  }

  if (resposta.revisao === anterior.revisao) {
    registrarDiagnostico('persistencia', 'restauracao-revisao-igual');
    // O disco está como a gente deixou: o que está na tela (localStorage) é o
    // mais novo — pode ter edições dos últimos segundos antes de fechar a aba.
    projeto = { id: anterior.id, revisao: resposta.revisao };
    ultimoSalvo = instantaneo(r.doc);
    definirEstado('salvo');
    agendarAutoSalvar();
    return;
  }
  // O arquivo mudou desde a última vez: o disco manda.
  registrarDiagnostico('persistencia', 'restauracao-revisao-alterada');
  projeto = { id: anterior.id, revisao: resposta.revisao };
  ultimoSalvo = instantaneo(r.doc);
  lembrar();
  await app!.carregar(r.doc);
  definirEstado('salvo');
}

function ligarEventos(): void {
  $('projeto-chip').addEventListener('click', abrirJanelaProjetos);
  $('salvar-projeto').addEventListener('click', salvar);
  $('exportar-latex').addEventListener('click', exportarLatex);

  $('projetos-fechar').addEventListener('click', () => fecharModal('modal-projetos'));
  $('projetos-novo').addEventListener('click', novoProjeto);
  $('projetos-salvar-como').addEventListener('click', salvarComo);
  $('projetos-orfas-limpar')?.addEventListener('click', limparImagensOrfas);
  $<HTMLInputElement>('busca-projetos').addEventListener('input', desenharLista);
  document.querySelectorAll<HTMLElement>('#modal-projetos [data-ordenar]').forEach((btn) => {
    btn.addEventListener('click', () => {
      ordenacao = btn.dataset.ordenar;
      document.querySelectorAll<HTMLElement>('#modal-projetos [data-ordenar]')
        .forEach((b) => b.classList.toggle('ativo', b === btn));
      desenharLista();
    });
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
    try {
      fetch(rotaProjeto(aberto.id), {
        method: 'PUT',
        keepalive: true,
        headers: { 'Content-Type': 'application/json', 'If-Match': `"${aberto.revisao}"` },
        body: instantaneo(app!.getDoc()),
      });
    } catch { /* corpo grande demais para keepalive: fica a confirmação */ }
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
    motivoOffline = (e as ErroApi).status === 404 ? MENSAGEM_SERVIDOR_ANTIGO : MENSAGEM_SEM_SERVIDOR;
  }
  if (!servidorOk) {
    definirEstado('offline');
    return;
  }
  if (opcoes.restaurar !== false) await restaurarUltimoProjeto();
}
