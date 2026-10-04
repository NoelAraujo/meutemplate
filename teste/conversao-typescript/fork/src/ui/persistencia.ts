// filepath: web/src/ui/persistencia.mjs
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

import { serializar, paraNDJSON, abrir } from '../projeto.mjs';
import { blocks } from '../blocks/registry.js';
import { gerarBib, gerarTeX } from '../exportar.js';
import { noModoColaborativo } from '../cola/modo.js';
import { registrarDiagnostico } from '../diagnostico.mjs';

const API = '/api/projetos';
const ESPERA_AUTO_SALVAR = 1200; // ms depois da última alteração
const CHAVE_PROJETO = 'artbook-projeto-atual'; // { id, revisao }

// ---------------------------------------------------------------------------
// Estado
// ---------------------------------------------------------------------------

let app: { getDoc: any; preparar?: any; carregar: any; garantirFiguras?: any; getCtx: any; } | null = null;            // { getDoc, getCtx, carregar } vindos do app.js
let projeto: { id: any; revisao: any; } | null = null;        // { id, revisao } do arquivo aberto, ou null
let ultimoSalvo: null = null;    // NDJSON do que está no disco: diz se há alteração
let estado = 'sem-projeto';
let detalheEstado = '';
let timer: number | null | undefined = null;
let salvando: Promise<boolean> | null = null;       // Promise do salvamento em curso
let servidorOk = true;     // false: sem servidor, ou um serve.py sem as rotas
let motivoOffline = '';    // a mensagem que explica o servidorOk = false
let pasta = 'projetos';    // caminho absoluto, vindo do /api/status
const PASTA_CURTA = 'projetos'; // nas mensagens: o caminho inteiro fica no topo da janela
let listaCache: any = [];
let ordenacao = 'data';

const $ = (id: string) => document.getElementById(id);
const rotaProjeto = (id: string | number | boolean) => `${API}/${encodeURIComponent(id)}`;
const instantaneo = (doc: any) => paraNDJSON(serializar(doc));
const temAlteracoes = () => !!app && instantaneo(app.getDoc()) !== ultimoSalvo;

/** Id do projeto aberto, ou null. O envio de imagem usa: a imagem vai para dentro dele. */
export const idProjetoAberto = () => projeto?.id ?? null;

/** Espelho do `_id_de_nome` do serve.py, para a prévia "será criado em…". */
export function idDeNome(nome: any) {
  return String(nome).normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^[-_]+|[-_]+$/g, '').slice(0, 50);
}

function lembrar() {
  try {
    if (projeto) localStorage.setItem(CHAVE_PROJETO, JSON.stringify(projeto));
    else localStorage.removeItem(CHAVE_PROJETO);
  } catch { /* sem localStorage: só não reabre sozinho */ }
}

function lembrado() {
  try { return JSON.parse(localStorage.getItem(CHAVE_PROJETO) || 'null'); } catch { return null; }
}

// ---------------------------------------------------------------------------
// Servidor
// ---------------------------------------------------------------------------

class ErroApi extends Error {
  status: any;
  constructor(mensagem: string | undefined, status: number) { super(mensagem); this.status = status; }
}

/** Fetch da API. Devolve JSON de controle ou NDJSON de projeto + revisão. */
async function api(metodo: any, url: any, { corpo, revisao, ndjson = false }: any = {}) {
  const headers: { "Content-Type"?: string; "If-Match"?: string } = {};
  if (corpo !== undefined) headers['Content-Type'] = ndjson
    ? 'application/x-ndjson' : 'application/json';
  if (revisao) headers['If-Match'] = `"${revisao}"`;
  let resposta;
  try {
    resposta = await fetch(url, {
      method: metodo,
      headers,
      body: corpo === undefined ? undefined : (ndjson ? corpo : JSON.stringify(corpo)),
    });
  } catch {
    registrarDiagnostico('persistencia', 'falha-rede', { metodo, rota: url.startsWith(API) ? 'projetos' : 'outra' });
    throw new ErroApi('Sem conexão com o servidor do editor. O serve.py ainda está rodando?', 0);
  }
  let dados = null;
  try {
    dados = (resposta.headers.get('Content-Type') || '').startsWith('application/x-ndjson')
      ? await resposta.text() : await resposta.json();
  } catch { /* corpo vazio ou HTML */ }
  if (!resposta.ok) {
    registrarDiagnostico('persistencia', 'resposta-http-erro', {
      metodo,
      status: resposta.status,
      rota: url.startsWith(API) ? 'projetos' : 'outra',
    });
    throw new ErroApi(dados?.erro || `Erro ${resposta.status} do servidor`, resposta.status);
  }
  const etag = resposta.headers.get('ETag');
  const revisaoResposta = etag ? etag.replaceAll('"', '') : dados?.revisao ?? null;
  registrarDiagnostico('persistencia', 'resposta-http-ok', {
    metodo,
    rota: url.startsWith(API) ? 'projetos' : 'outra',
    temRevisao: Boolean(revisaoResposta),
  });
  return { dados, revisao: revisaoResposta };
}

const MENSAGEM_SERVIDOR_ANTIGO =
  'O servidor que está rodando é de uma versão antiga e não sabe salvar projetos. '
  + 'Pare-o (Ctrl+C no terminal dele) e rode ./web/abrir.sh de novo.';
const MENSAGEM_SEM_SERVIDOR =
  'O editor não conseguiu falar com o servidor. Rode ./web/abrir.sh e recarregue a página.';

// ---------------------------------------------------------------------------
// Chip da barra
// ---------------------------------------------------------------------------

const ROTULOS = {
  'sem-projeto': 'não salvo',
  salvo: 'salvo',
  pendente: 'editando…',
  salvando: 'salvando…',
  erro: 'erro ao salvar',
  conflito: 'conflito',
  offline: 'sem salvar',
};

function definirEstado(novo: any, detalhe = '') {
  estado = novo;
  detalheEstado = detalhe;
  const el = $('status-salvamento');
  // @ts-expect-error TS(18047): 'el' is possibly 'null'.
  el.dataset.estado = novo;
  // Documento vazio e sem projeto: não há o que salvar, não há o que avisar.
  const vazio = novo === 'sem-projeto' && !app?.getDoc().blocks.length;
  // @ts-expect-error TS(18047): 'el' is possibly 'null'.
  el.textContent = vazio ? '' : (ROTULOS as any)[novo];
  // @ts-expect-error TS(2531): Object is possibly 'null'.
  $('projeto-nome').textContent = projeto ? projeto.id : 'sem projeto';
  const revisao = $('projeto-revisao');
  // @ts-expect-error TS(18047): 'revisao' is possibly 'null'.
  revisao.hidden = !projeto?.revisao;
  // @ts-expect-error TS(18047): 'revisao' is possibly 'null'.
  revisao.textContent = projeto?.revisao ? `rev. ${projeto.revisao.slice(0, 7)}` : '';
  // @ts-expect-error TS(18047): 'revisao' is possibly 'null'.
  revisao.title = projeto?.revisao ? `Revisão ${projeto.revisao}` : '';

  const onde = projeto ? `${pasta}/${projeto.id}/projeto.ndjson` : '';
  const dicas = {
    'sem-projeto': 'Este documento ainda não está em nenhum projeto. Use "salvar" para dar um nome a ele.',
    salvo: `Salvo em ${onde}`,
    pendente: 'Alterações serão salvas em instantes.',
    salvando: `Gravando ${onde}…`,
    erro: `Não foi possível salvar: ${detalhe}`,
    conflito: 'O arquivo mudou fora do editor. Clique em "salvar" para decidir.',
    offline: motivoOffline,
  };
  // @ts-expect-error TS(2531): Object is possibly 'null'.
  $('projeto-chip').title = `${(dicas as any)[novo]}${projeto?.revisao ? `\nRevisão ${projeto.revisao}` : ''}`
    + '\n\nClique para abrir a janela de projetos (Ctrl+O).';
}

// ---------------------------------------------------------------------------
// Janelas (modais)
// ---------------------------------------------------------------------------

/** Janelas abertas, da de baixo para a de cima. Esc fecha a do topo. */
const pilha: any = [];

function abrirModal(id: string, aoFechar = null) {
  if (pilha.some((m: { id: string; }) => m.id === id)) return;
  // @ts-expect-error TS(2531): Object is possibly 'null'.
  $(id).hidden = false;
  pilha.push({ id, aoFechar, foco: document.activeElement });
}

function fecharModal(id: string) {
  const i = pilha.findIndex((m: { id: string; }) => m.id === id);
  if (i < 0) return;
  const [m] = pilha.splice(i, 1);
  // @ts-expect-error TS(2531): Object is possibly 'null'.
  $(id).hidden = true;
  if (m.foco && document.contains(m.foco)) m.foco.focus?.();
}

function fecharTopo() {
  const m = pilha.at(-1);
  if (!m) return;
  if (m.aoFechar) m.aoFechar(); else fecharModal(m.id);
}

/**
 * Pergunta com botões. `botoes[0]` é a resposta de cancelar (Esc, clique fora).
 * @param {{titulo: string, texto: string, botoes: {valor: any, rotulo: string, principal?: boolean, perigo?: boolean}[]}} p
 */
function confirmar({ titulo, texto, botoes }: { titulo: string; texto: string; botoes: { valor: any; rotulo: string; principal?: boolean; perigo?: boolean; }[]; }) {
  return new Promise((resolver) => {
    // @ts-expect-error TS(2531): Object is possibly 'null'.
    $('confirmar-titulo').textContent = titulo;
    // @ts-expect-error TS(2531): Object is possibly 'null'.
    $('confirmar-texto').textContent = texto;
    const caixa = $('confirmar-botoes');
    // @ts-expect-error TS(18047): 'caixa' is possibly 'null'.
    caixa.replaceChildren();
    const fim = (valor: unknown) => { fecharModal('modal-confirmar'); resolver(valor); };
    let foco = null;
    for (const b of botoes) {
      const el = document.createElement('button');
      el.type = 'button';
      el.textContent = b.rotulo;
      if (b.principal) el.classList.add('principal');
      if (b.perigo) el.classList.add('perigo');
      el.addEventListener('click', () => fim(b.valor));
      // @ts-expect-error TS(18047): 'caixa' is possibly 'null'.
      caixa.append(el);
      if (b.principal || b.perigo || !foco) foco = el;
    }
    // @ts-expect-error TS(2345): Argument of type '() => void' is not assignable to... Remove this comment to see the full error message
    abrirModal('modal-confirmar', () => fim(botoes[0].valor));
    // @ts-expect-error TS(18047): 'foco' is possibly 'null'.
    foco.focus();
  });
}

const avisar = (titulo: string, texto: string) => confirmar({ titulo, texto, botoes: [{ valor: true, rotulo: 'ok', principal: true }] });

let timerAviso: number | null | undefined = null;
/**
 * Mensagem curta no rodapé, que some sozinha. Para o que não pede decisão.
 *
 * `ms` existe para quem precisa de mais tempo do que os 2,8s padrão: um aviso
 * de paginação é texto para ler, e não um "salvo!".
 */
export function avisoRapido(texto: any, ms = 2800) {
  const el = $('aviso-rapido');
  // @ts-expect-error TS(18047): 'el' is possibly 'null'.
  el.textContent = texto;
  // @ts-expect-error TS(18047): 'el' is possibly 'null'.
  el.hidden = false;
  // @ts-expect-error TS(2345): Argument of type 'number | null | undefined' is no... Remove this comment to see the full error message
  clearTimeout(timerAviso);
  // @ts-expect-error TS(18047): 'el' is possibly 'null'.
  timerAviso = setTimeout(() => { el.hidden = true; }, ms);
}

/**
 * Janela de nome (novo projeto, salvar como, renomear). `executar(nome, marcada)`
 * faz o trabalho; se lançar, a mensagem aparece DENTRO da janela, que continua
 * aberta para a pessoa corrigir o nome. Resolve com o retorno de `executar`, ou
 * null se cancelar.
 */
function pedirNome({ titulo, botao, inicial = '', previa, opcao = null, executar }: any) {
  return new Promise((resolver) => {
    const form = $('form-nome');
    const campo = $('nome-campo');
    const erro = $('nome-erro');
    const caixa = $('nome-copiar');
    const rotuloOpcao = $('nome-opcao');
    const confirmarBtn = $('nome-confirmar');

    // @ts-expect-error TS(2531): Object is possibly 'null'.
    $('nome-titulo').textContent = titulo;
    // @ts-expect-error TS(18047): 'confirmarBtn' is possibly 'null'.
    confirmarBtn.textContent = botao;
    (campo as any).value = inicial;
    // @ts-expect-error TS(18047): 'erro' is possibly 'null'.
    erro.hidden = true;
    // @ts-expect-error TS(18047): 'rotuloOpcao' is possibly 'null'.
    rotuloOpcao.hidden = !opcao;
    if (opcao) {
      // @ts-expect-error TS(18047): 'rotuloOpcao' is possibly 'null'.
      rotuloOpcao.lastChild.textContent = ` ${opcao.rotulo}`;
      (caixa as any).checked = opcao.marcada;
    }

    const atualizar = () => {
      const id = idDeNome((campo as any).value);
      // @ts-expect-error TS(2531): Object is possibly 'null'.
      $('nome-previa').textContent = id ? previa(id, (caixa as any).checked) : 'Use ao menos uma letra ou número.';
      (confirmarBtn as any).disabled = !id;
    };
    const fim = (valor: unknown) => {
      // @ts-expect-error TS(18047): 'form' is possibly 'null'.
      form.onsubmit = null;
      fecharModal('modal-nome');
      resolver(valor);
    };

    // @ts-expect-error TS(18047): 'campo' is possibly 'null'.
    campo.oninput = atualizar;
    // @ts-expect-error TS(18047): 'caixa' is possibly 'null'.
    caixa.onchange = atualizar;
    // @ts-expect-error TS(2531): Object is possibly 'null'.
    $('nome-cancelar').onclick = () => fim(null);
    // @ts-expect-error TS(18047): 'form' is possibly 'null'.
    form.onsubmit = async (e) => {
      e.preventDefault();
      if (!idDeNome((campo as any).value)) return;
      (confirmarBtn as any).disabled = true;
      // @ts-expect-error TS(18047): 'erro' is possibly 'null'.
      erro.hidden = true;
      try {
        fim(await executar((campo as any).value.trim(), (caixa as any).checked));
      } catch (falha) {
        // @ts-expect-error TS(18047): 'erro' is possibly 'null'.
        erro.textContent = (falha as any).message;
        // @ts-expect-error TS(18047): 'erro' is possibly 'null'.
        erro.hidden = false;
        (confirmarBtn as any).disabled = false;
        // @ts-expect-error TS(18047): 'campo' is possibly 'null'.
        campo.focus();
        // @ts-expect-error TS(18047): 'campo' is possibly 'null'.
        campo.select();
      }
    };

    atualizar();
    // @ts-expect-error TS(2345): Argument of type '() => void' is not assignable to... Remove this comment to see the full error message
    abrirModal('modal-nome', () => fim(null));
    // @ts-expect-error TS(18047): 'campo' is possibly 'null'.
    campo.focus();
    // @ts-expect-error TS(18047): 'campo' is possibly 'null'.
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
export function agendarAutoSalvar() {
  if (noModoColaborativo()) return;
  if (!app) return;
  if (!projeto) { definirEstado(servidorOk ? 'sem-projeto' : 'offline'); return; }
  if (estado === 'conflito' || estado === 'salvando') return;
  if (!temAlteracoes()) {
    if (estado === 'pendente') definirEstado('salvo');
    return;
  }
  definirEstado('pendente');
  // @ts-expect-error TS(2345): Argument of type 'number | null | undefined' is no... Remove this comment to see the full error message
  clearTimeout(timer);
  timer = setTimeout(() => { salvarAgora(); }, ESPERA_AUTO_SALVAR);
}

/**
 * Grava o projeto aberto já. `forcar` ignora a revisão (sobrescreve o disco).
 * `perguntar: false` deixa o conflito só no estado, para quem chama decidir
 * (sem abrir uma janela por cima de outra).
 */
async function salvarAgora({ forcar = false, perguntar = true } = {}) {
  if (noModoColaborativo()) return false;
  // @ts-expect-error TS(2345): Argument of type 'number | null | undefined' is no... Remove this comment to see the full error message
  clearTimeout(timer);
  timer = null;
  if (!projeto) return false;
  if (salvando) {
    await salvando;
    if (!temAlteracoes() && !forcar) return true;
  }

  // @ts-expect-error TS(18047): 'app' is possibly 'null'.
  const conteudo = serializar(app.getDoc());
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
  salvando = (async () => {
    try {
      const { revisao } = await api('PUT', rotaProjeto(alvo.id), {
        corpo: texto,
        ndjson: true,
        revisao: forcar ? null : alvo.revisao,
      });
      if (projeto !== alvo) return true; // trocou de projeto no meio do caminho
      projeto.revisao = revisao;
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
      registrarDiagnostico('persistencia', 'falha-salvamento', {
    status: Number((e as any)?.status || 0),
    nomeErro: (e as any)?.name || 'Error',
    duracaoMs: Math.round(performance.now() - inicioSalvamento),
});
      if ((e as any).status === 409) {
        definirEstado('conflito');
        if (perguntar) resolverConflito();
      } else {
        definirEstado('erro', (e as any).message);
        avisoRapido(`Não foi possível salvar: ${(e as any).message}`);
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

async function resolverConflito() {
  // @ts-expect-error TS(18047): 'projeto' is possibly 'null'.
  const id = projeto.id;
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
async function salvar() {
  if (noModoColaborativo()) return;
  if (!servidorOk) { await avisar('Não dá para salvar agora', motivoOffline); return; }
  if (!projeto) { await salvarComo(); return; }
  if (estado === 'conflito') { await resolverConflito(); return; }
  if (await salvarAgora()) avisoRapido(`Salvo em ${projeto.id}/projeto.ndjson`);
  else if (estado === 'erro') await avisar('Não foi possível salvar', detalheEstado);
}

/** Cria um projeto com o documento da tela. Resolve true se salvou. */
async function salvarComo() {
  if (noModoColaborativo()) return false;
  if (!servidorOk) { await avisar('Não dá para salvar agora', motivoOffline); return false; }
  // @ts-expect-error TS(18047): 'app' is possibly 'null'.
  const doc = app.getDoc();
  const id = await pedirNome({
    titulo: projeto ? `Salvar “${projeto.id}” como…` : 'Salvar como projeto',
    botao: 'salvar',
    inicial: projeto ? `${projeto.id}-copia` : '',
    previa: (id: any) => `Será salvo em ${PASTA_CURTA}/${id}/projeto.ndjson`,
    executar: async (nome: any) => {
      const conteudo = serializar(doc);
      const texto = paraNDJSON(conteudo);
      const { dados } = await api('POST', `${API}?nome=${encodeURIComponent(nome)}`, {
        corpo: texto, ndjson: true,
      });
      // @ts-expect-error TS(2345): Argument of type 'number | null | undefined' is no... Remove this comment to see the full error message
      clearTimeout(timer);
      projeto = { id: dados.id, revisao: dados.revisao };
      ultimoSalvo = texto;
      lembrar();
      definirEstado('salvo');
      return dados.id;
    },
  });
  if (!id) return false;
  avisoRapido(`Salvo como “${id}”`);
  // @ts-expect-error TS(2531): Object is possibly 'null'.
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
async function podeTrocarDocumento() {
  // @ts-expect-error TS(18047): 'app' is possibly 'null'.
  const doc = app.getDoc();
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
async function abrirProjeto(id: any, { semGuarda = false } = {}) {
  if (noModoColaborativo()) return false;
  if (projeto?.id === id && !semGuarda) {
    fecharModal('modal-projetos');
    return true;
  }
  if (!semGuarda && !(await podeTrocarDocumento())) return false;

  let resposta;
  try {
    resposta = await api('GET', rotaProjeto(id));
  } catch (e) {
    await avisar(`Não foi possível abrir “${id}”`, (e as any).message);
    return false;
  }
  const r = abrir(resposta.dados, blocks);
  if (!r.ok) {
    await avisar(`“${id}” tem problemas`,
      `${PASTA_CURTA}/${id}/projeto.ndjson não pôde ser aberto: ${r.erros.join('; ')}. O documento da tela não foi alterado.`);
    return false;
  }

  // @ts-expect-error TS(18047): 'app' is possibly 'null'.
  if (app.preparar && !(await app.preparar(r.doc))) {
    await avisar(`“${id}” não foi aberto`, 'A apresentação escolhida não pôde ser preparada. O documento atual continua aberto.');
    return false;
  }

  // @ts-expect-error TS(2345): Argument of type 'number | null | undefined' is no... Remove this comment to see the full error message
  clearTimeout(timer);
  projeto = { id, revisao: resposta.revisao };
  // Antes de carregar: o carregar() renderiza, e a renderização compara com isto.
  ultimoSalvo = instantaneo(r.doc);
  lembrar();
  // @ts-expect-error TS(18047): 'app' is possibly 'null'.
  if (app.carregar) await app.carregar(r.doc);
  definirEstado('salvo');
  fecharModal('modal-projetos');
  avisoRapido(`“${id}” aberto`);
  return true;
}

async function novoProjeto() {
  if (noModoColaborativo()) return;
  if (!servidorOk) { await avisar('Não dá para criar projetos agora', motivoOffline); return; }
  // @ts-expect-error TS(18047): 'app' is possibly 'null'.
  const doc = app.getDoc();
  const n = doc.blocks.length;
  const id = await pedirNome({
    titulo: 'Novo projeto',
    botao: 'criar',
    // Sem projeto aberto, o caso comum é "quero salvar o que já escrevi".
    opcao: n ? { rotulo: `levar os ${n} ${n === 1 ? 'bloco' : 'blocos'} da tela`, marcada: !projeto } : null,
    previa: (id: any, copiar: any) => {
      const onde = `Será criado em ${PASTA_CURTA}/${id}/`;
      if (!n || copiar) return onde;
      return projeto
        ? `${onde} — começa vazio; “${projeto.id}” fica salvo como está.`
        : `${onde} — começa vazio; o documento da tela, que não está salvo, será descartado.`;
    },
    executar: async (nome: any, copiar: any) => {
      // Grava o projeto aberto antes de sair dele.
      if (projeto && temAlteracoes() && !(await salvarAgora({ perguntar: false }))) {
        throw new Error(`Não foi possível salvar “${projeto.id}” antes de criar o novo: ${detalheEstado || 'conflito'}.`);
      }
      // @ts-expect-error TS(18047): 'app' is possibly 'null'.
      const atual = app.getDoc();
      const novo = copiar ? atual : {
        blocks: [], literal: false, nocite: false,
        estilo: atual.estilo, metadadosAcademicos: atual.metadadosAcademicos,
      };
      const conteudo = serializar(novo);
      const texto = paraNDJSON(conteudo);
      const { dados } = await api('POST', `${API}?nome=${encodeURIComponent(nome)}`, {
        corpo: texto, ndjson: true,
      });
      // @ts-expect-error TS(2345): Argument of type 'number | null | undefined' is no... Remove this comment to see the full error message
      clearTimeout(timer);
      projeto = { id: dados.id, revisao: dados.revisao };
      ultimoSalvo = texto;
      lembrar();
      // @ts-expect-error TS(18047): 'app' is possibly 'null'.
      if (!copiar) await app.carregar(novo);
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

async function abrirJanelaProjetos() {
  if (noModoColaborativo()) return;
  abrirModal('modal-projetos');
  ($('busca-projetos') as any).value = '';
  // @ts-expect-error TS(2531): Object is possibly 'null'.
  $('projetos-pasta').textContent = pasta;
  const aviso = $('projetos-aviso');
  // @ts-expect-error TS(18047): 'aviso' is possibly 'null'.
  aviso.hidden = servidorOk;
  // @ts-expect-error TS(18047): 'aviso' is possibly 'null'.
  aviso.textContent = servidorOk ? '' : motivoOffline;
  ($('projetos-novo') as any).disabled = !servidorOk;
  // @ts-expect-error TS(18047): 'app' is possibly 'null'.
  ($('projetos-salvar-como') as any).disabled = !servidorOk || !app.getDoc().blocks.length;
  await carregarLista();
  // @ts-expect-error TS(2531): Object is possibly 'null'.
  if (!$('modal-projetos').hidden) $('busca-projetos').focus();
}

async function carregarLista() {
  const lista = $('lista-projetos');
  // @ts-expect-error TS(18047): 'lista' is possibly 'null'.
  lista.replaceChildren(estadoVazio('Carregando…'));
  // @ts-expect-error TS(18047): 'lista' is possibly 'null'.
  if (!servidorOk) { lista.replaceChildren(); return; }
  try {
    const { dados } = await api('GET', API);
    listaCache = dados?.projetos || [];
  } catch (e) {
    // @ts-expect-error TS(18047): 'lista' is possibly 'null'.
    lista.replaceChildren(estadoVazio((e as any).message));
    return;
  }
  desenharLista();
  await verificarImagensOrfas();
}

function formatarBytes(b: number) {
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(0)} KB`;
  return `${(b / (1024 * 1024)).toFixed(1)} MB`;
}

async function verificarImagensOrfas() {
  const container = $('projetos-orfas-container');
  if (!container || !servidorOk) return;
  try {
    const { dados } = await api('GET', '/api/imagens/orfas');
    if (dados?.totalOrfas > 0) {
      // @ts-expect-error TS(2531): Object is possibly 'null'.
      $('projetos-orfas-info').textContent =
        `🧹 ${dados.totalOrfas} imagem(ns) não utilizada(s) em disco (${formatarBytes(dados.totalBytes)}).`;
      container.hidden = false;
    } else {
      container.hidden = true;
    }
  } catch {
    container.hidden = true;
  }
}

async function limparImagensOrfas() {
  const container = $('projetos-orfas-container');
  const ok = await confirmar({
    titulo: 'Limpar imagens não utilizadas?',
    texto: 'Todas as imagens que não estão referenciadas em nenhum projeto serão removidas do disco. Esta ação não pode ser desfeita.',
    botoes: [
      // @ts-expect-error TS(2353): Object literal may only specify known properties, ... Remove this comment to see the full error message
      { texto: 'cancelar' },
      // @ts-expect-error TS(2353): Object literal may only specify known properties, ... Remove this comment to see the full error message
      { texto: 'limpar imagens', principal: true, perigoso: true, valor: true },
    ],
  });
  if (!ok) return;
  try {
    const resposta = await fetch('/api/imagens/limpar-orfas', {
      method: 'POST',
      headers: { 'X-Artbook-Upload': '1' },
    });
    if (!resposta.ok) throw new Error(`Erro ${resposta.status}`);
    const dados = await resposta.json();
    // @ts-expect-error TS(18047): 'container' is possibly 'null'.
    container.hidden = true;
    avisoRapido(`${dados.totalRemovidas} imagem(ns) removida(s) (${formatarBytes(dados.bytesLiberados)} liberados)`);
  } catch (e) {
    await avisar('Erro ao limpar imagens', (e as any).message);
  }
}

function estadoVazio(texto: string | null, dica = '') {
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

function quando(segundos: number) {
  const data = new Date(segundos * 1000);
  // @ts-expect-error TS(2363): The right-hand side of an arithmetic operation mus... Remove this comment to see the full error message
  const min = Math.round((Date.now() - data) / 60000);
  if (min < 1) return 'agora';
  if (min < 60) return `há ${min} min`;
  if (min < 24 * 60) return `há ${Math.round(min / 60)} h`;
  if (min < 48 * 60) return 'ontem';
  return data.toLocaleDateString('pt-BR');
}

function desenharLista() {
  const lista = $('lista-projetos');
  const busca = ($('busca-projetos') as any).value.trim().toLowerCase();
  const itens = listaCache
    .filter((p: { id: string; }) => p.id.toLowerCase().includes(busca))
    .sort((a: { modificado: number; id: string; }, b: { modificado: number; id: any; }) => (ordenacao === 'data' ? b.modificado - a.modificado : a.id.localeCompare(b.id)));

  if (!listaCache.length) {
    // @ts-expect-error TS(18047): 'lista' is possibly 'null'.
    lista.replaceChildren(estadoVazio('Nenhum projeto ainda.',
      'Crie um com “+ novo projeto” ou guarde o que está na tela com “salvar documento atual como…”.'));
    return;
  }
  if (!itens.length) {
    // @ts-expect-error TS(18047): 'lista' is possibly 'null'.
    lista.replaceChildren(estadoVazio(`Nenhum projeto com “${busca}”.`));
    return;
  }
  // @ts-expect-error TS(18047): 'lista' is possibly 'null'.
  lista.replaceChildren(...itens.map(cartao));
}

function cartao(p: { id: string | null; blocos: number; modificado: any; }) {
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

async function renomear(p: any) {
  const novoId = await pedirNome({
    titulo: `Renomear “${p.id}”`,
    botao: 'renomear',
    inicial: p.id,
    previa: (id: any) => `A pasta passa a ser ${PASTA_CURTA}/${id}/`,
    executar: async (nome: any) => {
      // Grava o que estiver pendente antes de a pasta mudar de nome.
      if (projeto?.id === p.id && temAlteracoes() && !(await salvarAgora({ perguntar: false }))) {
        throw new Error(`Salve “${p.id}” antes de renomear: ${detalheEstado || 'o arquivo mudou fora do editor'}.`);
      }
      const { dados } = await api('POST', `${rotaProjeto(p.id)}/renomear`, { corpo: { nome } });
      return dados.id;
    },
  });
  if (!novoId) return;
  if (projeto?.id === p.id) {
    // @ts-expect-error TS(18047): 'projeto' is possibly 'null'.
    projeto.id = novoId;
    lembrar();
    definirEstado(estado, detalheEstado);
  }
  avisoRapido(`Renomeado para “${novoId}”`);
  await carregarLista();
}

async function excluir(p: any) {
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
    await avisar(`Não foi possível excluir “${p.id}”`, (e as any).message);
    return;
  }
  if (projeto?.id === p.id) {
    // @ts-expect-error TS(2345): Argument of type 'number | null | undefined' is no... Remove this comment to see the full error message
    clearTimeout(timer);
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
async function exportarLatex() {
  if (!servidorOk) { await avisar('Não dá para exportar agora', motivoOffline); return; }
  // @ts-expect-error TS(18047): 'app' is possibly 'null'.
  const doc = app.getDoc();
  if (!doc.blocks.length) { await avisar('Nada para exportar', 'O documento está vazio.'); return; }
  const nome = projeto?.id || 'capitulo';
  const botao = $('exportar-latex');
  (botao as any).disabled = true;
  try {
    // ANTES do .tex: as figuras de equação viram PNG e vão para `imagens/` do
    // projeto — é o que faz o pacote levar o gráfico (e não a equação) e o PDF
    // sair igual à folha. Sem servidor não há como subir imagem, e aí o `.tex`
    // sai com a equação, como antes.
    // @ts-expect-error TS(18047): 'app' is possibly 'null'.
    if (servidorOk && app.garantirFiguras) {
      // @ts-expect-error TS(18047): 'app' is possibly 'null'.
      const figuras = await app.garantirFiguras();
      if (figuras?.falhas?.length) {
        avisoRapido(`Sem a figura de ${figuras.falhas.length} equação(ões): `
          + `${figuras.falhas[0].motivo} — no .tex elas saem como equação.`, 6000);
      }
    }
    let resposta;
    try {
      resposta = await fetch('/api/exportar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nome,
          projeto: projeto?.id ?? null,
          // @ts-expect-error TS(18047): 'app' is possibly 'null'.
          tex: gerarTeX(doc, app.getCtx().numeros),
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
    const faltando = JSON.parse(resposta.headers.get('X-Artbook-Faltando') || '[]');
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
    await avisar('Não foi possível exportar', (e as any).message);
  } finally {
    (botao as any).disabled = false;
  }
}

// ---------------------------------------------------------------------------
// Inicialização
// ---------------------------------------------------------------------------

/** Ao recarregar a página, reabre o projeto em que a pessoa estava. */
async function restaurarUltimoProjeto() {
  const anterior = lembrado();
  if (!anterior?.id) { definirEstado('sem-projeto'); return; }
  registrarDiagnostico('persistencia', 'restauracao-iniciada');
  let resposta;
  try {
    resposta = await api('GET', rotaProjeto(anterior.id));
  } catch {
    registrarDiagnostico('persistencia', 'falha-restauracao');
    projeto = null;
    lembrar();
    definirEstado('sem-projeto');
    avisoRapido(`O projeto “${anterior.id}” não está mais na pasta de projetos`);
    return;
  }
  const r = abrir(resposta.dados, blocks);
  if (!r.ok) {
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
  // @ts-expect-error TS(18047): 'app' is possibly 'null'.
  await app.carregar(r.doc);
  definirEstado('salvo');
}

function ligarEventos() {
  // @ts-expect-error TS(2531): Object is possibly 'null'.
  $('projeto-chip').addEventListener('click', abrirJanelaProjetos);
  // @ts-expect-error TS(2531): Object is possibly 'null'.
  $('salvar-projeto').addEventListener('click', salvar);
  // @ts-expect-error TS(2531): Object is possibly 'null'.
  $('exportar-latex').addEventListener('click', exportarLatex);

  // @ts-expect-error TS(2531): Object is possibly 'null'.
  $('projetos-fechar').addEventListener('click', () => fecharModal('modal-projetos'));
  // @ts-expect-error TS(2531): Object is possibly 'null'.
  $('projetos-novo').addEventListener('click', novoProjeto);
  // @ts-expect-error TS(2531): Object is possibly 'null'.
  $('projetos-salvar-como').addEventListener('click', salvarComo);
  $('projetos-orfas-limpar')?.addEventListener('click', limparImagensOrfas);
  // @ts-expect-error TS(2531): Object is possibly 'null'.
  $('busca-projetos').addEventListener('input', desenharLista);
  document.querySelectorAll('#modal-projetos [data-ordenar]').forEach((btn) => {
    btn.addEventListener('click', () => {
      ordenacao = (btn as any).dataset.ordenar;
      document.querySelectorAll('#modal-projetos [data-ordenar]')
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
    try {
      fetch(rotaProjeto(projeto.id), {
        method: 'PUT',
        keepalive: true,
        headers: { 'Content-Type': 'application/json', 'If-Match': `"${projeto.revisao}"` },
        // @ts-expect-error TS(18047): 'app' is possibly 'null'.
        body: instantaneo(app.getDoc()),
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
export async function inicializarPersistencia(opcoes: { getDoc: () => object; getCtx: () => object; carregar: (doc: object) => void; }) {
  app = opcoes;
  ligarEventos();
  try {
    const { dados } = await api('GET', '/api/status');
    servidorOk = !!dados?.projetos;
    motivoOffline = MENSAGEM_SERVIDOR_ANTIGO;
    if (dados?.pasta) pasta = dados.pasta;
  } catch (e) {
    // 404 no /api/status: serve.py anterior a ele. Sem resposta: sem servidor.
    servidorOk = false;
    motivoOffline = (e as any).status === 404 ? MENSAGEM_SERVIDOR_ANTIGO : MENSAGEM_SEM_SERVIDOR;
  }
  if (!servidorOk) {
    definirEstado('offline');
    return;
  }
  if ((opcoes as any).restaurar !== false) await restaurarUltimoProjeto();
}
