// filepath: web/src/app.js
// ============================================================================
// BANCADA — monta a paleta, a lista, o inspetor e desenha as folhas paginadas.
//
// Divisão de trabalho:
//   paginar.js  decide o que cai em cada página (mede e distribui)
//   registry.js descreve cada tipo de bloco e como virar HTML/LaTeX
//   state.js    guarda os blocos, a seleção e o desfazer
//   app.js      (este) liga tudo à tela
//
// Duas armadilhas que valem saber:
//  * o inspetor NÃO é redesenhado enquanto se digita (perderia o foco). Por
//    isso `renderizar()` recebe `{ inspetor: true }` só quando a seleção muda.
//  * as medidas só valem depois que a TeX Gyre Heros carregou. Medir com a
//    fonte de fallback daria páginas erradas — daí o `document.fonts.load`.
// ============================================================================

import { blocks } from './blocks/registry.ts';
import { novaLinhaPrancha, normalizarPrancha } from './blocks/prancha.mts';
import { executarAcaoDaTabela, modeloDaTabela } from './blocks/tabela.mts';
import { paginar, limparCacheDeMedidas, pxDe } from './paginar.ts';
import type { PaginaFinal, Rotulo, Nota, Fatia } from './paginar.ts';
import {
  CHAVE_ZOOM, ZOOM_MAX, ZOOM_MIN, normalizarZoomSalvo, zoomDeLargura, zoomDePagina,
  zoomSalvo as zoomSalvoDe,
} from './zoom.mts';
import * as st from './state.ts';
import { exemploPalmeiras } from './exemplo.ts';
import { criarEditor } from './editar.ts';
import type { InfoNota, MapaNotas, SelecaoLocal, CursorRemoto, ComposicaoColaborativa } from './editar.ts';
import { criarEditorMatematico, FONTES_MATEMATICAS } from './matematica.ts';
import { criarBarraDeFormato } from './formatar.ts';
import { criarPaleta } from './ui/palette.ts';
import { criarListasDeBlocos } from './ui/listas.ts';
import { criarInspetor } from './ui/inspetor.ts';
import { criarInserterInline, dividirParagrafoNaBorda, destinoDaPaleta } from './ui/inserter-inline.ts';
import type { PosTextual } from './ui/inserter-inline.ts';
import { atualizarEmpilhamentoPretextuais } from './ui/empilhar-pretextuais.mts';
import { COLUNA, CLASSE_CSS, TIPO_BLOCO, TIPO_LINHA_PRANCHA } from './constants.ts';
import { esc } from './esc.ts';
import { gerarBib, gerarTeX, referenciasCitadas } from './exportar.ts';
import { inicializarPersistencia, agendarAutoSalvar, idProjetoAberto, avisoRapido } from './ui/persistencia.mts';
import type { BlocoArquivo } from './projeto.mts';
import type { BlocoDoc } from './state.ts';
import type { DocGenerico } from './ui/persistencia.mts';
import { inicializarMidia } from './ui/midia.ts';
import { exportarFiguras } from './ui/figura-export.mts';
import { Y } from '../vendor/cola/cola.mjs';
import {
  ORIGEM_LOCAL, inserirBloco as inserirBlocoCola, blocos as mapaBlocosCola,
  lerBlocks as lerBlocosCola, meta as metaCola, textoDe as textoCola,
  idsNaOrdem as idsNaOrdemCola,
} from './cola/doc.ts';
import { entrarNaSala, sortearSala } from './cola/sala.ts';
import { deltaDeTexto } from './cola/ponte.mts';
import { publicarEstrutura } from './cola/estrutura.ts';
import { publicarCampo, publicarColuna, valoresIguais } from './cola/dados.ts';
import { definirModoColaborativo, noModoColaborativo } from './cola/modo.ts';
import { criarCanalFiguras, LIMITE_FIGURA_BYTES } from './cola/figuras.ts';
import { CONFIGURACAO_WEBP_FIGURA, comprimirFiguraWebp } from './cola/compressao-figura.ts';
import { caminhoFiguraP2P, criarResolutorFigurasP2P, hashDaFiguraP2P } from './cola/figuras-editor.mts';
import { catalogoPadrao, resolverPerfil, estiloDoPerfil } from './perfis/documento.mts';
import type { Perfil } from './perfis/documento.mts';
import { criarAtivadorPerfis } from './perfis/ativacao.mts';
import { registrarDiagnostico } from './diagnostico.mts';
import { normalizarAutores, adicionarAutor, removerAutor } from './perfis/pretextuais-ita.mts';

const URL_SINALIZADOR_CONFIGURADA = import.meta.env?.VITE_SINALIZADOR_WS_URL || '';

const $ = <T extends Element = HTMLElement>(sel: string) => document.querySelector<T>(sel)!;

const elBarra    = $('.barra');
const elStatus   = $('#status');
const elEstilo = $<HTMLSelectElement>('#estilo-documento');
const elBanner   = $('#erro-modulo');
const elPaleta   = $('#paleta');
const elLista    = $('#lista-blocos');
const elPainelPretextuais = $('#painel-pretextuais');
const elListaPretextuais = $('#lista-pretextuais');
const elListaRefs = $('#lista-referencias');
const elContagem = $('#contagem');
const elInspetor = $('#inspetor')!;
const elPaginas  = $('#paginas')!;
const elVazio    = $('#vazio');
const elArea     = $('.area')!;

/**
 * O que a ÚLTIMA renderização decidiu e os painéis leem depois.
 *
 * Os três andam juntos porque descrevem o mesmo desenho: a numeração dos blocos,
 * as etiquetas `\label{}` e o mapa das notas de rodapé. Eram três `let` soltos
 * atualizados em dois lugares diferentes (`renderizar` e `desenharFolhas`), e
 * uma atualização parcial deixaria a lista numerando por uma paginação e o
 * inspetor mostrando as etiquetas de outra. Como valor único, troca-se de uma vez.
 */
const estadoDaTela = {
  numeros: new Map<string, string>(),
  /**
   * número da nota -> { texto, id do bloco, campo, índice dentro do campo }.
   * É o que permite editar a nota no pé da página e gravar de volta no `~...~`
   * certo do texto.
   */
  notas: new Map<number, InfoNota>() as MapaNotas,
  /** etiqueta -> { tipo, nome, numero }: as etiquetas `\label{}` do documento. */
  rotulos: new Map<string, Rotulo>(),
  /** As páginas do último desenho completo: a lista de blocos agrupa por elas. */
  paginas: [] as PaginaFinal[],
};

/** Célula escolhida; os botões de estrutura atuam nessa posição. */
let celulaTabela: { id: string | null; linha?: number; coluna?: number } | null = null;
/**
 * Célula escolhida DENTRO de uma prancha: `{ id, linha, tipo }` ou null.
 * Com ela o inspetor mostra os campos daquela figura/código em vez dos da
 * prancha inteira. Quem grava é o `updateDados`, pelo caminho
 * `linhas.<linha>.<tipo>.<campo>`.
 */
let celulaPrancha: { id: string; linha: string; tipo: string } | null = null;
/** Bloco que está piscando na folha: { id, ate } (ver `pintarPiscada`). */
let piscada: { id: string; ate: number } | null = null;
/** Editores criados adiante, quando as funções de desenho já existem. */
let editorMat: ReturnType<typeof criarEditorMatematico> | null = null;
let editor: ReturnType<typeof criarEditor> | null = null;
let inserterInline: ReturnType<typeof criarInserterInline> | null = null;
let salaColaborativa: SalaColaborativa | null = null;
st.observarDados(({ bloco, campo, escopo }) => publicarAlteracaoLocal(bloco!, campo, escopo));
let diagnosticoCursorPublicacao: {
  cursor: SelecaoLocal | null; editavel: boolean; motivo: string | null; tamanhoTexto?: number;
} | null = null;
type SessaoCola = Awaited<ReturnType<typeof entrarNaSala>>;

interface SalaColaborativa {
  editavel: boolean;
  hidratada: boolean;
  copiaLocalPronta: boolean;
  criar: boolean;
  sessao: SessaoCola | null;
  aoUpdate: ((update: unknown, origem: string) => void) | null;
  aoAwareness?: () => void;
  convite?: string;
  limiteParticipantes?: number;
  canalFiguras?: ReturnType<typeof criarCanalFiguras>;
}

const figurasP2P = criarResolutorFigurasP2P();
let carregarCodecWebp: Promise<NonNullable<typeof window.encodeWebpWasm>> | null = null;
let undoColaborativo: Y.UndoManager | null = null;
let atualizacoesTextoColaborativo = 0;
const identidadesTextoColaborativo = new WeakMap<object, number>();
let proximaIdentidadeTexto = 1;
const parametrosColaboracao = new URLSearchParams(location.search);
const conviteColaboracao = parametrosColaboracao.get('cola');
if (conviteColaboracao) definirModoColaborativo(true);

function diagnosticarPerfil(evento: { modulo?: string; etapa?: string; perfil?: unknown; [x: string]: unknown }) {
  const fila = window.__artbookPerfisDiagnostico ||= [];
  fila.push({ instante: new Date().toISOString(), ...evento });
  if (fila.length > 100) fila.splice(0, fila.length - 100);
  const { modulo, etapa, perfil, ...detalhes } = evento;
  registrarDiagnostico(modulo || 'perfil-documento', etapa || 'evento', { perfil, ...detalhes });
  const metodo = evento.etapa?.startsWith('falha') ? 'warn' : 'info';
  console[metodo]?.('[perfil-documento]', evento);
}

function fixarPerfilNaTela(perfil: Perfil) {
  document.documentElement.dataset.perfilDocumento = perfil.id;
  document.documentElement.dataset.composicao = perfil.composicao;
  if (elEstilo) elEstilo.value = perfil.id;
  paleta?.desenhar();
}

function sincronizarPerfilDoDocumento() {
  const perfil = resolverPerfil(catalogoPadrao, st.doc.estilo) || catalogoPadrao[0];
  if (document.documentElement.dataset.perfilDocumento === perfil.id) return;
  fixarPerfilNaTela(perfil);
  limparCacheDeMedidas();
}

async function prepararEstilosDoPerfil(perfil: Perfil) {
  const links: Promise<void>[] = [];
  for (const css of perfil.css) {
    if (css === 'css/artbook.css') continue; // já é a folha base do editor
    let link = document.querySelector<HTMLLinkElement>(`link[data-perfil-css="${css}"]`);
    if (link?.dataset.carregado === 'sim') continue;
    if (!link) {
      link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = css;
      link.dataset.perfilCss = css;
      document.head.appendChild(link);
    }
    const folha = link;
    links.push(new Promise<void>((resolve, reject) => {
      folha.addEventListener('load', () => { folha.dataset.carregado = 'sim'; resolve(); }, { once: true });
      folha.addEventListener('error', () => {
        folha.remove();
        reject(new Error(`não foi possível carregar ${css}`));
      }, { once: true });
      // A folha pode ter terminado de carregar entre a consulta e os listeners.
      if ([...document.styleSheets].some((s) => s.href === folha.href)) {
        folha.dataset.carregado = 'sim'; resolve();
      }
    }));
  }
  await Promise.all(links);
  return perfil;
}

const ativarPerfil = criarAtivadorPerfis({
  catalogo: catalogoPadrao,
  preparar: prepararEstilosDoPerfil,
  lerAtual: () => resolverPerfil(catalogoPadrao, document.documentElement.dataset.perfilDocumento)
    || catalogoPadrao.find((p) => p.id === 'artbook'),
  aplicar: (perfil: Perfil) => {
    const anterior = resolverPerfil(catalogoPadrao, document.documentElement.dataset.perfilDocumento)
      || catalogoPadrao.find((p) => p.id === 'artbook');
    fixarPerfilNaTela(perfil);
    st.definirEstilo(estiloDoPerfil(perfil));
    limparCacheDeMedidas();
    if (!renderizar({ inspetor: true })) {
      st.undo();
      fixarPerfilNaTela(anterior!);
      limparCacheDeMedidas();
      renderizar({ inspetor: true });
      throw new Error('a composição rejeitou o perfil solicitado');
    }
    if (salaColaborativa?.editavel) {
      salaColaborativa.sessao!.doc.transact(() => {
        metaCola(salaColaborativa!.sessao!.doc).set('estilo', estiloDoPerfil(perfil));
      }, ORIGEM_LOCAL);
    }
    st.salvar();
    agendarAutoSalvar();
    status(perfil.nome, 'ok', `Formatação: ${perfil.nome}`);
  },
  restaurar: (anterior) => {
    const perfil = resolverPerfil(catalogoPadrao, anterior?.id) || catalogoPadrao[0];
    fixarPerfilNaTela(perfil);
    limparCacheDeMedidas();
    renderizar({ inspetor: true });
  },
  registrar: diagnosticarPerfil,
});

elEstilo?.addEventListener('change', async () => {
  elEstilo.disabled = true;
  const pedido = elEstilo.value;
  diagnosticarPerfil({ modulo: 'perfil-documento', etapa: 'selecao', perfil: pedido });
  const resultado = await ativarPerfil(pedido);
  elEstilo.disabled = noModoColaborativo() && !salaColaborativa?.editavel;
  if (!resultado.ok) {
    const anterior = resolverPerfil(catalogoPadrao, document.documentElement.dataset.perfilDocumento);
    elEstilo.value = anterior?.id || 'artbook';
    avisoRapido(resultado.obsoleta ? 'A seleção foi substituída por uma mais recente.'
      : `Não foi possível mudar a formatação: ${resultado.erro || resultado.perfil}.`, 6000);
  }
});

// ---------------------------------------------------------------------------
// Diagnóstico
// ---------------------------------------------------------------------------
function mostrarErro(msg: string) {
  if (elBanner) elBanner.hidden = false;
  if (elStatus) { elStatus.textContent = 'erro'; elStatus.className = 'status status-erro'; elStatus.title = msg; }
  console.error('[artbook]', msg);
}
function status(texto: string, classe: string, titulo = '') {
  if (!elStatus) return;
  elStatus.textContent = texto;
  elStatus.className = `status status-${classe}`;
  elStatus.title = titulo;
}

function atualizarStatusColaboracao() {
  const indicador = $('#status-colaboracao');
  if (!indicador) return;
  const sessao = salaColaborativa?.sessao;
  const ativo = noModoColaborativo();
  indicador.hidden = !ativo;
  if (!ativo) return;

  const pares = sessao?.pares() ?? 0;
  const abas = sessao?.abasLocais() ?? 0;
  const copiaPronta = !!salaColaborativa?.copiaLocalPronta;
  const projetoPronto = !!salaColaborativa?.hidratada;
  let estado = 'conectando';
  let texto = 'conectando · carregando cópia local';
  const limite = salaColaborativa?.limiteParticipantes;
  if (limite) {
    estado = 'erro';
    texto = `sala cheia · limite ${limite}`;
  } else if (sessao && copiaPronta && !projetoPronto) {
    estado = 'aguardando';
    texto = `${pares} ${pares === 1 ? 'par' : 'pares'} · aguardando projeto`;
  } else if (sessao && copiaPronta && projetoPronto) {
    estado = 'pronto';
    texto = `${pares} ${pares === 1 ? 'par' : 'pares'} · cópia local pronta`;
  }
  indicador.dataset.estado = estado;
  indicador.textContent = texto;
  indicador.title = [
    `Sala: ${sessao?.nome ?? 'conectando'}`,
    `Pares WebRTC: ${pares}`,
    `Abas deste navegador: ${abas}`,
    `Cópia local: ${copiaPronta ? 'carregada' : 'carregando'}`,
    `Projeto compartilhado: ${projetoPronto ? 'disponível' : 'aguardando um par'}`,
    ...(limite ? [`Limite de participantes: ${limite}`] : []),
].join(' · ');
}

function instalarDesfazerColaborativo(docCompartilhado: Y.Doc) {
  undoColaborativo?.destroy();
  // A raiz existe também numa sala vazia e inclui os futuros blocos e textos.
  const escopo = mapaBlocosCola(docCompartilhado);
  undoColaborativo = new Y.UndoManager(escopo, {
    trackedOrigins: new Set([ORIGEM_LOCAL]),
    captureTimeout: 500,
});
}

async function hidratarEstadoColaborativo(sessao: SessaoCola) {
  const meta = metaCola(sessao.doc);
  if (meta.get('conteudoInicializado') !== true) return false;

  const estiloRemoto = (meta.get('estilo') as { id?: string; versao?: unknown } | undefined) || estiloDoPerfil(catalogoPadrao[0]);
  const perfil = resolverPerfil(catalogoPadrao, estiloRemoto) || catalogoPadrao[0];
  try {
    await prepararEstilosDoPerfil(perfil);
  } catch (erro) {
    diagnosticarPerfil({ modulo: 'perfil-documento', etapa: 'falha-estilo-remoto', perfil: perfil.id,
    mensagem: String((erro as { message?: string })?.message || erro).slice(0, 180) });
    return false;
  }
  if (salaColaborativa?.sessao !== sessao) return false;
  const estiloAtualizado = (meta.get('estilo') as { id?: string; versao?: unknown } | undefined) || estiloDoPerfil(catalogoPadrao[0]);
  if (estiloAtualizado.id !== estiloRemoto.id || estiloAtualizado.versao !== estiloRemoto.versao) {
    return hidratarEstadoColaborativo(sessao);
  }

  if (!salaColaborativa?.hidratada) {
    st.carregarDocumento({
      blocks: lerBlocosCola(sessao.doc),
      literal: !!meta.get('literal'),
      nocite: !!meta.get('nocite'),
      estilo: estiloDoPerfil(perfil),
    });
    fixarPerfilNaTela(perfil);
    limparCacheDeMedidas();
    instalarDesfazerColaborativo(sessao.doc);
    salaColaborativa!.hidratada = true;
    salaColaborativa!.editavel = true;
    editor?.atualizarLeitura();
    atualizarBotaoLiteral();
    renderizar({ inspetor: true });
    atualizarCursoresRemotos(sessao);
    status('sala colaborativa', 'ok', `Sala ${sessao.nome}; ${sessao.pares()} par(es) conectado(s).`);
    atualizarStatusColaboracao();
    return true;
  }

  const remotos = lerBlocosCola(sessao.doc);
  const locais = st.doc.blocks;
  const estruturaMudou = remotos.length !== locais.length
    || remotos.some((bloco, indice) => bloco.id !== locais[indice]?.id || bloco.tipo !== locais[indice]?.tipo);
  if (estruturaMudou) {
    const selecao = st.selecao;
    st.carregarDocumento({
      blocks: remotos,
      literal: !!meta.get('literal'),
      nocite: !!meta.get('nocite'),
      estilo: estiloDoPerfil(perfil),
    });
    fixarPerfilNaTela(perfil);
    limparCacheDeMedidas();
    if (selecao && remotos.some((bloco) => bloco.id === selecao)) st.selecionar(selecao);
    instalarDesfazerColaborativo(sessao.doc);
    renderizar({ inspetor: true });
    atualizarCursoresRemotos(sessao);
    return true;
  }

  let mudouTexto = false;
  let mudouSelecionado = false;
  const estiloMudou = st.doc.estilo?.id !== perfil.id || st.doc.estilo?.versao !== perfil.versao;
  if (estiloMudou) {
    st.definirEstilo(estiloDoPerfil(perfil), { semHistorico: true });
    fixarPerfilNaTela(perfil);
    limparCacheDeMedidas();
  }
  for (const blocoRemoto of remotos) {
    const local = st.blocoPorId(blocoRemoto.id);
    if (!local || local.tipo !== blocoRemoto.tipo) continue;
    for (const [campo, valor] of Object.entries(blocoRemoto.dados)) {
      if (valoresIguais(local.dados[campo], valor)) continue;
      st.updateDados(local.id, campo, structuredClone(valor), { remoto: true });
      registrarDiagnostico('cola-dados', 'campo-recebido', {
    id: local.id, tipo: local.tipo, campo,
});
      mudouTexto = true;
      if (local.id === st.selecao) mudouSelecionado = true;
    }
    if (local.coluna !== blocoRemoto.coluna) {
      if (blocoRemoto.coluna == null) delete local.coluna;
      else local.coluna = blocoRemoto.coluna;
      mudouTexto = true;
      if (local.id === st.selecao) mudouSelecionado = true;
    }
  }
  if (estiloMudou) renderizar({ inspetor: true });
  else if (mudouTexto) {
    editor?.redesenharRemoto();
    if (mudouSelecionado && !elInspetor.contains(document.activeElement)) inspetorUI.desenhar();
  }
  atualizarCursoresRemotos(sessao);
  return mudouTexto || estiloMudou;
}

/** Reproduz no Y.Doc alterações locais de ordem/quantidade dos blocos. */
function publicarEstruturaColaborativa() {
  if (!salaColaborativa?.editavel) return false;
  publicarEstrutura(salaColaborativa.sessao!.doc, st.doc.blocks);
  return true;
}

function inserirBlocoEstrutural(tipo: string, indice: number) {
  if (!salaColaborativa?.editavel || !(blocks as Record<string, { defaults: Record<string, any> }>)[tipo]) return null;
  const id = st.insertBlockAt(indice, tipo, structuredClone((blocks as Record<string, { defaults: Record<string, any> }>)[tipo].defaults));
  publicarEstruturaColaborativa();
  renderizar({ inspetor: true });
  return id;
}

function inserirBlocoNoPosTextual(tipo: string | undefined, indice: number, destino: PosTextual | null | undefined, defaults: Record<string, any>) {
  if (!destino || !['conteudoApendice', 'conteudoAnexo'].includes(destino.campo!)
      || tipo === TIPO_BLOCO.REFERENCIA
      || [TIPO_BLOCO.PRETEXTUAIS_ITA, TIPO_BLOCO.PRETEXTUAIS_UNIP].includes(tipo!)) return false;
  const estrutura = st.blocoPorId(destino.id);
  if (!estrutura || estrutura.tipo !== TIPO_BLOCO.PRETEXTUAIS_UNIP) return false;
  let id;
  const inserir = () => {
    id = st.insertBlockAt({ indice, tipo, dados: structuredClone(defaults), semHistorico: true });
    const novo = st.blocoPorId(id);
    if (novo) novo.dados._posTextual = { id: estrutura.id, campo: destino.campo,
    grupo: destino.grupo || (destino.campo === 'conteudoApendice' ? '__apendice-unip' : '__anexo-unip'),
    letra: destino.letra || 'A', tipoElemento: destino.tipoElemento || (destino.campo === 'conteudoApendice' ? 'apendice' : 'anexo') };
    if (noModoColaborativo()) publicarEstruturaColaborativa();
  };
  st.checkpoint();
  if (noModoColaborativo()) salaColaborativa!.sessao!.doc.transact(inserir, ORIGEM_LOCAL);
  else inserir();
  renderizar({ inspetor: true });
  const bloco = elPaginas.querySelector(`[data-id="${id}"][data-nome]`);
  if (bloco) revelarBloco(bloco);
  const campo = elPaginas.querySelector(`[data-id="${id}"][data-campo][contenteditable="true"]`);
  if (campo) {
    (campo as HTMLElement).focus({ preventScroll: true });
    const faixa = document.createRange();
    faixa.selectNodeContents(campo);
    faixa.collapse(false);
    const selecao = window.getSelection();
    selecao?.removeAllRanges();
    selecao?.addRange(faixa);
  }
  return true;
}

function adicionarElementoPosTextual(tipoElemento: string | undefined) {
  if (!['apendice', 'anexo'].includes(tipoElemento!) || (noModoColaborativo() && !salaColaborativa?.editavel)) return;
  let pre = st.doc.blocks.find((b) => b.tipo === TIPO_BLOCO.PRETEXTUAIS_UNIP);
  const usados = new Set(st.doc.blocks.map((b) => b.dados?._posTextual)
    .filter((pos) => pos?.marcador && pos.tipoElemento === tipoElemento).map((pos) => pos.letra));
  let letra = 'B';
  while (usados.has(letra)) {
    const chars = [...letra];
    let i = chars.length - 1;
    while (i >= 0 && chars[i] === 'Z') { chars[i] = 'A'; i -= 1; }
    if (i < 0) chars.unshift('A'); else chars[i] = String.fromCharCode(chars[i].charCodeAt(0) + 1);
    letra = chars.join('');
  }
  const campo = tipoElemento === 'apendice' ? 'conteudoApendice' : 'conteudoAnexo';
  let id;
  const criar = () => {
    if (!pre) {
      const preId = st.insertBlockAt({ indice: 0, tipo: TIPO_BLOCO.PRETEXTUAIS_UNIP,
    dados: structuredClone((blocks as Record<string, { defaults: Record<string, any> }>)[TIPO_BLOCO.PRETEXTUAIS_UNIP].defaults), semHistorico: true });
      pre = st.blocoPorId(preId) ?? undefined;
    }
    id = st.insertBlockAt({ indice: st.doc.blocks.length, tipo: TIPO_BLOCO.CAPITULO,
    dados: { ...structuredClone((blocks as Record<string, { defaults: Record<string, any> }>)[TIPO_BLOCO.CAPITULO]?.defaults || {}),
        titulo: `Título do ${tipoElemento}` }, semHistorico: true });
    const marcador = st.blocoPorId(id);
    if (marcador) marcador.dados._posTextual = {
    id: pre!.id, campo, grupo: id, letra, tipoElemento, marcador: true,
};
    st.updateDados(pre!.id, tipoElemento === 'apendice' ? 'temApendice' : 'temAnexo', true);
    if (noModoColaborativo()) publicarEstruturaColaborativa();
  };
  st.checkpoint();
  if (noModoColaborativo()) salaColaborativa!.sessao!.doc.transact(criar, ORIGEM_LOCAL);
  else criar();
  renderizar({ inspetor: true });
  const titulo = elPaginas.querySelector(`[data-id="${id}"][data-campo="titulo"]`);
  if (titulo) (titulo as HTMLElement).focus({ preventScroll: true });
}

function moverBlocoEstrutural(id: string, indice: number) {
  if (!salaColaborativa?.editavel) return false;
  const atual = st.doc.blocks.findIndex((bloco) => bloco.id === id);
  if (atual < 0) return false;
  const destino = Math.max(0, Math.min(Math.trunc(indice), st.doc.blocks.length - 1));
  if (atual !== destino) {
    st.checkpoint();
    const [bloco] = st.doc.blocks.splice(atual, 1);
    st.doc.blocks.splice(destino, 0, bloco);
  }
  publicarEstruturaColaborativa();
  renderizar({ inspetor: true });
  return true;
}

function publicarAlteracaoLocal(bloco: BlocoDoc, campo: string, escopo = 'dados') {
  if (!salaColaborativa?.editavel) return 0;
  const doc = salaColaborativa.sessao!.doc;
  const operacoes = escopo === 'bloco' ? publicarColuna(doc, bloco) : publicarCampo(doc, bloco, campo);
  if (textoCola(doc, bloco.id, campo)) atualizacoesTextoColaborativo += operacoes;
  if (operacoes) registrarDiagnostico('cola-dados', 'campo-publicado', {
    id: bloco.id, tipo: bloco.tipo, campo, escopo, campoDeTopo: campo.split('.')[0], operacoes,
  });
  return operacoes;
}

function codificarPosicaoCursor(texto: Y.Text, indice: number) {
  const posicao = Y.createRelativePositionFromTypeIndex(texto, indice, 0);
  return btoa(String.fromCharCode(...Y.encodeRelativePosition(posicao)));
}

function decodificarPosicaoCursor(texto: Y.Text, codificada: string, doc: Y.Doc) {
  try {
    const bytes = Uint8Array.from(atob(codificada), (caractere) => caractere.charCodeAt(0));
    const relativa = Y.decodeRelativePosition(bytes);
    const absoluta = Y.createAbsolutePositionFromRelativePosition(relativa, doc);
    return absoluta?.type === texto ? absoluta.index : null;
  } catch {
    return null;
  }
}

function publicarCursorColaborativo(cursor: SelecaoLocal | null) {
  const sessao = salaColaborativa?.sessao;
  const editavel = !!salaColaborativa?.editavel;
  diagnosticoCursorPublicacao = { cursor, editavel, motivo: null };
  if (!editavel || !cursor) {
    diagnosticoCursorPublicacao.motivo = !editavel ? 'sala-nao-editavel' : 'selecao-fora-do-campo';
    sessao?.provider.awareness.setLocalStateField('cursor', null);
    return;
  }
  const texto = textoCola(sessao!.doc, cursor.id!, cursor.campo);
  if (!texto) {
    diagnosticoCursorPublicacao.motivo = 'texto-colaborativo-ausente';
    sessao!.provider.awareness.setLocalStateField('cursor', null);
    return;
  }
  const limitar = (indice: number) => Math.max(0, Math.min(texto.length, Math.trunc(indice)));
  sessao!.provider.awareness.setLocalStateField('cursor', {
    id: cursor.id,
    campo: cursor.campo,
    ancora: codificarPosicaoCursor(texto, limitar(cursor.ancora ?? 0)),
    cabeca: codificarPosicaoCursor(texto, limitar(cursor.cabeca ?? 0)),
  });
  diagnosticoCursorPublicacao = { ...diagnosticoCursorPublicacao, motivo: 'publicado', tamanhoTexto: texto.length };
}

function atualizarCursoresRemotos(sessao: SessaoCola) {
  if (salaColaborativa?.sessao !== sessao) return;
  const awareness = sessao.provider.awareness;
  const cursores = [];
  for (const [clientId, estado] of awareness.getStates()) {
    if (clientId === awareness.clientID || !estado?.cursor) continue;
    const cursor = estado.cursor as { id: string; campo?: string; ancora: string; cabeca: string };
    const texto = textoCola(sessao.doc, cursor.id, cursor.campo);
    if (!texto) continue;
    const ancora = decodificarPosicaoCursor(texto, cursor.ancora, sessao.doc);
    const cabeca = decodificarPosicaoCursor(texto, cursor.cabeca, sessao.doc);
    if (ancora == null || cabeca == null) continue;
    const usuario = estado.usuario || {};
    cursores.push({
      clientId,
      id: cursor.id,
      campo: cursor.campo,
      ancora,
      cabeca,
      nome: String(usuario.nome || `Editor ${clientId}`).slice(0, 40),
      cor: typeof usuario.cor === 'string' && /^hsl\([0-9.]+ 72% 40%\)$/.test(usuario.cor)
        ? usuario.cor : `hsl(${(clientId * 137.508) % 360} 72% 40%)`,
    });
  }
  editor?.mostrarCursoresRemotos(cursores);
}

function identidadeColaborativa() {
  const bytes = crypto.getRandomValues(new Uint32Array(1));
  const valor = bytes[0];
  return {
    nome: `Editor ${valor.toString(36).slice(-4).toUpperCase()}`,
    cor: `hsl(${valor % 360} 72% 40%)`,
  };
}

function iniciarComposicaoColaborativa(id: string, campo: string | undefined, _valor: string, inicio: number, fim: number): ComposicaoColaborativa | null {
  if (!salaColaborativa?.editavel) return null;
  const ytext = textoCola(salaColaborativa.sessao!.doc, id, campo);
  if (!ytext || inicio > ytext.length || fim > ytext.length) return null;
  return {
    id,
    campo,
    base: ytext.toString(),
    remocaoOriginal: fim - inicio,
    inicio: Y.createRelativePositionFromTypeIndex(ytext, inicio, -1),
    fim: Y.createRelativePositionFromTypeIndex(ytext, fim, -1),
};
}

function finalizarComposicaoColaborativa(composicao: ComposicaoColaborativa, id: string, campo: string | undefined, valor: string) {
  if (!salaColaborativa?.editavel || composicao.id !== id || composicao.campo !== campo) return false;
  const sessao = salaColaborativa.sessao!;
  const ytext = textoCola(sessao.doc, id, campo);
  if (!ytext) return false;
  const delta = deltaDeTexto(composicao.base, valor);
  if (delta.remover === 0 && delta.inserir === '') return true;
  // As posições relativas preservam a intenção do cursor ao longo de updates
// recebidos durante a composição. Assoc=-1 ancora no caractere anterior:
// uma inserção remota simultânea no mesmo limite fica depois do texto local.
// Se o usuário iniciou a composição sobre seleção, a substituição local
// remove o intervalo mapeado inteiro; inserts remotos que surgiram DENTRO
// dessa seleção durante a composição seguem a política local-wins.
const inicio = Y.createAbsolutePositionFromRelativePosition(composicao.inicio, sessao.doc);
  const fim = Y.createAbsolutePositionFromRelativePosition(composicao.fim, sessao.doc);
  if (!inicio || !fim || inicio.type !== ytext || fim.type !== ytext || fim.index < inicio.index) {
    console.warn('[cola] posição IME deixou de existir; composição não aplicada', { id, campo });
    return false;
  }
  if (delta.remover !== composicao.remocaoOriginal) {
    console.warn('[cola] delta IME divergiu da seleção capturada; composição não aplicada', {
      id, campo, delta, intervalo: [inicio.index, fim.index],
    });
    return false;
  }
  ytext.doc?.transact(() => {
    if (fim.index > inicio.index) ytext.delete(inicio.index, fim.index - inicio.index);
    if (delta.inserir) ytext.insert(inicio.index, delta.inserir);
  }, ORIGEM_LOCAL);
  atualizacoesTextoColaborativo += Number(fim.index > inicio.index) + Number(delta.inserir.length > 0);
  void hidratarEstadoColaborativo(sessao).catch((erro) => {
    registrarDiagnostico('cola', 'falha-hidratacao-composicao', {
      mensagem: String(erro?.message || erro).slice(0, 180),
    });
  });
  return true;
}

function atualizarCanalFiguras(evento: { tipo: string; [campo: string]: any }) {
  if (evento.tipo === 'diagnostico') {
    if (/erro|rejeitado|limite|falha/.test(evento.evento || '')) {
      registrarDiagnostico('cola-figuras', evento.evento || 'falha', {
        peerId: evento.peerId, hash: evento.hash, bytes: evento.bytes,
        mensagem: evento.mensagem, estado: evento.estado,
      });
    }
    return;
  }
  if (evento.tipo === 'referencias') {
    const canal = salaColaborativa?.canalFiguras;
    if (!canal) return;
    for (const [hash] of evento.figuras || []) {
      canal.solicitarFigura(hash).catch((erro: Error) => registrarDiagnostico('cola-figuras', 'falha-pedido', {
        hash, mensagem: String(erro?.message || erro).slice(0, 180),
      }));
    }
    return;
  }
  if (evento.tipo === 'local' || evento.tipo === 'recebida') {
    figurasP2P.definir(evento.hash, evento.blob);
    registrarDiagnostico('cola-figuras', evento.tipo === 'local' ? 'figura-local-pronta' : 'figura-recebida', {
      hash: evento.hash, bytes: evento.blob?.size, mime: evento.blob?.type,
    });
    renderizar({ inspetor: true });
  }
}

async function iniciarSala({ sala, projetoId, urlSinalizacao, criar = false, iceServers = [] }: { sala?: string | null; projetoId: string; urlSinalizacao?: string | null; criar?: boolean; iceServers?: ReadonlyArray<Record<string, unknown>> }) {
  if (salaColaborativa?.sessao) await sairDaSala();
  definirModoColaborativo(true);
  salaColaborativa = {
    editavel: false, hidratada: false, copiaLocalPronta: false,
    criar, sessao: null, aoUpdate: null,
  };
  editor?.atualizarLeitura();
  atualizarBotoesSala();
  atualizarStatusColaboracao();
  status('conectando', 'carregando', `Conectando à sala ${sala}…`);

  try {
    const sessao = await entrarNaSala({
      projetoId,
      sala: sala ?? undefined,
      urlSinalizacao: urlSinalizacao ?? undefined,
      iceServers,
      usarIndexeddb: true,
      identidade: identidadeColaborativa(),
      aoExcederCapacidade: ({ maximum }: { maximum?: number }) => {
        if (!salaColaborativa) return;
        salaColaborativa.limiteParticipantes = maximum;
        salaColaborativa.editavel = false;
        editor?.atualizarLeitura();
        atualizarStatusColaboracao();
        atualizarBotoesSala();
        status('sala cheia', 'erro', `A sala já atingiu o limite de ${maximum} participantes.`);
      },
    });
    salaColaborativa.sessao = sessao;
    window.dispatchEvent(new CustomEvent('artbook:sala-voz', { detail: {
      ativa: true,
      topico: sessao.topico,
      peerId: crypto.randomUUID(),
      urlSinalizacao: sessao.urlSinalizacao,
      iceServers: sessao.iceServers,
      nome: sessao.provider.awareness.getLocalState()?.usuario?.nome || 'Editor',
    } }));
    salaColaborativa.aoAwareness = () => atualizarCursoresRemotos(sessao);
    sessao.provider.awareness.on('change', salaColaborativa.aoAwareness);
    salaColaborativa.convite = new URL(location.href).href;
    salaColaborativa.canalFiguras = criarCanalFiguras({
      doc: sessao.doc, sala: sessao.nome, urlSinalizacao: sessao.urlSinalizacao,
      aoAtualizar: atualizarCanalFiguras,
    });
    for (const [hash] of salaColaborativa.canalFiguras.referencias.entries()) {
      salaColaborativa.canalFiguras.solicitarFigura(hash).catch((erro: Error) => registrarDiagnostico('cola-figuras', 'falha-pedido-inicial', {
        hash, mensagem: String(erro?.message || erro).slice(0, 180),
      }));
    }
    sessao.provider.on('status', atualizarStatusColaboracao);
    sessao.provider.on('peers', () => {
      if (noModoColaborativo()) {
        status('sala colaborativa', 'ok', `Sala ${sessao.nome}; ${sessao.pares()} par(es) conectado(s).`);
        atualizarStatusColaboracao();
      }
    });
    await sessao.quandoCopiaLocal();
    salaColaborativa.copiaLocalPronta = true;
    atualizarStatusColaboracao();
    const meta = metaCola(sessao.doc);
    if (!sessao.compatibilidade().ok) throw new Error(sessao.compatibilidade().motivo);

    if (criar && meta.get('conteudoInicializado') !== true) {
      const blocosIniciais = structuredClone(st.doc.blocks);
      sessao.doc.transact(() => {
      blocosIniciais.forEach((bloco, indice) => inserirBlocoCola(sessao.doc, bloco, indice));
        meta.set('literal', !!st.doc.literal);
        meta.set('nocite', !!st.doc.nocite);
        meta.set('estilo', estiloDoPerfil(resolverPerfil(catalogoPadrao, st.doc.estilo) || catalogoPadrao[0]));
        meta.set('conteudoInicializado', true);
      }, ORIGEM_LOCAL);
    }

    const aoUpdate = (_update: unknown, origem: string) => {
      if (origem === ORIGEM_LOCAL) return;
      void hidratarEstadoColaborativo(sessao).catch((erro) => {
        registrarDiagnostico('cola', 'falha-hidratacao-remota', {
          mensagem: String(erro?.message || erro).slice(0, 180),
        });
      });
    };
    salaColaborativa.aoUpdate = aoUpdate;
    sessao.doc.on('update', aoUpdate);
    if (!await hidratarEstadoColaborativo(sessao)) {
      salaColaborativa.editavel = false;
      editor?.atualizarLeitura();
      status('aguardando', 'offline', 'A cópia compartilhada ainda não chegou. Esta página está em modo de leitura.');
      atualizarStatusColaboracao();
    }
    window.__artbookCollab = apiColaboracaoTeste;
    atualizarBotoesSala();
    return sessao;
  } catch (erro) {
    registrarDiagnostico('cola', 'falha-iniciar-sala', {
    sala, projetoId, urlSinalizacao, criar,
    mensagem: (erro as Error | null)?.message || String(erro),
});
    await sairDaSala({ limparUrl: !conviteColaboracao && !criar });
    const aviso = `Falha ao conectar na sala (${urlSinalizacao}): ${(erro as Error | null)?.message || erro}`;
    status('falha na sala', 'erro', aviso);
    throw erro;
  }
}

async function conviteParaCompartilhar(link: string | URL) {
  const convite = new URL(link);
  const local = ['localhost', '127.0.0.1', '[::1]'];
  if (!local.includes(convite.hostname)) return convite.href;
  try {
    const resposta = await fetch('/__artbook/colaboracao');
    if (!resposta.ok) return convite.href;
    const rede = await resposta.json();
    if (!rede) return convite.href;
    const compartilhavel = new URL(rede.urlEditor);
    compartilhavel.search = convite.search;
    const sinalizacao = new URL(convite.searchParams.get('sinalizacao')!);
    if (local.includes(sinalizacao.hostname)
      && sinalizacao.port === new URL(rede.urlSinalizacaoLocal).port) {
      compartilhavel.searchParams.set('sinalizacao', rede.urlSinalizacao);
    }
    return compartilhavel.href;
  } catch { return convite.href; }
}

async function configuracaoTempoReal(): Promise<{ urlSinalizacao: string; iceServers: ReadonlyArray<Record<string, unknown>> }> {
  try {
    const resposta = await fetch('/api/config');
    if (resposta.ok) {
      const dados = await resposta.json();
      return {
        urlSinalizacao: dados.sinalizadorWsUrl || '',
        iceServers: Array.isArray(dados.iceServers) ? dados.iceServers : [],
      };
    }
  } catch { /* Servidor antigo sem /api/config: usa os defaults locais. */ }
  return { urlSinalizacao: '', iceServers: [] };
}

async function criarSalaColaborativa(urlSinalizacao = null) {
  let rede = null;
  let iceServers: ReadonlyArray<Record<string, unknown>> = [];
  if (!urlSinalizacao) {
    try {
      const resposta = await fetch('/__artbook/colaboracao');
      if (resposta.ok) rede = await resposta.json();
    } catch { /* Servidores sem acesso LAN usam o endereço da página. */ }
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
    const configurada = await configuracaoTempoReal();
    const urlConfigurada = URL_SINALIZADOR_CONFIGURADA || configurada.urlSinalizacao;
    iceServers = configurada.iceServers;
    urlSinalizacao = rede
      ? (local ? rede.urlSinalizacaoLocal : rede.urlSinalizacao)
      : urlConfigurada
        || `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.hostname}:8766`;
  }
  const sala = sortearSala();
  const projetoId = `artbook-${sala}`;
  registrarDiagnostico('cola', 'criando-sala', { sala, projetoId, urlSinalizacao });
  const sessao = await iniciarSala({ sala, projetoId, urlSinalizacao, criar: true, iceServers });
  const convite = new URL(location.href);
  convite.searchParams.set('cola', sessao.nome);
  convite.searchParams.set('projeto', projetoId);
  convite.searchParams.set('sinalizacao', urlSinalizacao!);
  convite.searchParams.delete('papel');
  // A própria aba que criou a sala também precisa conseguir voltar para ela
  // após F5. Sem guardar o convite na URL, o host recarrega como documento
  // local e precisa criar outra sala para retomar a colaboração.
  history.replaceState(history.state, '', convite);
  const compartilhavel = rede ? new URL(rede.urlEditor) : new URL(convite);
  compartilhavel.search = convite.search;
  if (rede) compartilhavel.searchParams.set('sinalizacao', rede.urlSinalizacao);
  salaColaborativa!.convite = compartilhavel.href;
  registrarDiagnostico('cola', 'sala-criada', { sala: sessao.nome, link: compartilhavel.href });
  return { sala: sessao.nome, link: compartilhavel.href };
}

async function entrarPeloConvite() {
  const urlSinalizacao = parametrosColaboracao.get('sinalizacao');
  const projetoId = parametrosColaboracao.get('projeto');
  registrarDiagnostico('cola', 'lendo-convite', {
    sala: conviteColaboracao,
    projetoId,
    urlSinalizacao,
  });
  if (!urlSinalizacao || !projetoId) throw new Error('O link da sala está incompleto (faltam parâmetros na URL).');
  const { iceServers } = await configuracaoTempoReal();
  return iniciarSala({
    sala: conviteColaboracao,
    projetoId,
    urlSinalizacao,
    criar: false,
    iceServers,
  });
}

async function sairDaSala({ limparUrl = true } = {}) {
  const atual = salaColaborativa;
  if (!atual) return;
  window.dispatchEvent(new CustomEvent('artbook:sala-voz', { detail: { ativa: false } }));
  await atual.canalFiguras?.fechar();
  if (atual.sessao) {
    if (atual.aoAwareness) atual.sessao.provider.awareness.off('change', atual.aoAwareness);
    if (atual.aoUpdate) atual.sessao.doc.off('update', atual.aoUpdate);
    await atual.sessao.sair();
  }
  editor?.mostrarCursoresRemotos([]);
  undoColaborativo?.destroy();
  undoColaborativo = null;
  salaColaborativa = null;
  atualizarBotoesSala();
  definirModoColaborativo(false);
  atualizarStatusColaboracao();
  st.carregarDocumento({
    blocks: structuredClone(st.doc.blocks), literal: st.doc.literal, nocite: st.doc.nocite,
  });
  st.salvar();
  editor?.atualizarLeitura();
  if (limparUrl) {
    const url = new URL(location.href);
    if (url.searchParams.has('cola')) {
      ['cola', 'projeto', 'sinalizacao'].forEach((chave) => url.searchParams.delete(chave));
      history.replaceState(null, '', url);
    }
  }
  renderizar({ inspetor: true });
  agendarAutoSalvar();
  status('modo local', 'ok', 'A sala foi encerrada.');
}

const apiColaboracaoTeste = {
    criarSala: criarSalaColaborativa,
    entrarNaSala: entrarPeloConvite,
    sairDaSala,
    estado: () => ({
        ativo: noModoColaborativo(),
        editavel: !!salaColaborativa?.editavel,
        diagnosticoSelecaoLocal: editor?.diagnosticoSelecaoLocal() ?? null,
        diagnosticoCursorPublicacao,
        sala: salaColaborativa?.sessao?.nome ?? null,
        pares: salaColaborativa?.sessao?.pares() ?? 0,
        awareness: salaColaborativa?.sessao
            ? [...salaColaborativa.sessao.provider.awareness.getStates()].map(([clientId, estado]) => ({
                clientId, usuario: estado.usuario || null, cursor: estado.cursor || null,
            })) : [],
        paresFiguras: salaColaborativa?.canalFiguras?.conexoes() ?? 0,
        limiteParticipantes: salaColaborativa?.limiteParticipantes ?? null,
        hashesFiguras: salaColaborativa?.canalFiguras
            ? [...salaColaborativa.canalFiguras.referencias.keys()] : [],
        atualizacoesTexto: atualizacoesTextoColaborativo,
    }),
    metricas: async () => {
        const sessao = salaColaborativa?.sessao;
        if (!sessao)
            return null;
        const doc = sessao.doc;
        let bytesIndexedDBUpdates = null;
        let registrosIndexedDB = null;
        const db = sessao.persistencia?.db;
        if (db) {
            const tx = db.transaction(['updates'], 'readonly');
            const req = tx.objectStore('updates').getAll();
            const linhas = await new Promise<{ byteLength?: number; length?: number }[]>((resolve, reject) => {
                req.onsuccess = () => resolve(req.result as { byteLength?: number; length?: number }[]);
                req.onerror = () => reject(req.error);
                tx.onabort = () => reject(tx.error || new Error('Leitura IndexedDB cancelada'));
            });
            registrosIndexedDB = linhas.length;
            bytesIndexedDBUpdates = linhas.reduce((soma, item) => soma + (item?.byteLength ?? item?.length ?? 0), 0);
        }
        const storage = await navigator.storage?.estimate?.().catch(() => null);
        return {
            bytesUpdateYjs: Y.encodeStateAsUpdate(doc).byteLength,
            bytesStateVector: Y.encodeStateVector(doc).byteLength,
            structs: [...doc.store.clients.values()].reduce((soma, itens) => soma + itens.length, 0),
            clientesComStructs: doc.store.clients.size,
            bytesIndexedDBUpdates,
            registrosIndexedDB,
            heapJS: (performance as any).memory?.usedJSHeapSize ?? null,
            storageUsoOrigem: storage?.usage ?? null,
            storageCotaOrigem: storage?.quota ?? null,
        };
    },
    identidadeTexto: (id: string) => {
        const texto = salaColaborativa?.sessao
            ? textoCola(salaColaborativa.sessao.doc, id, 'texto')
            : null;
        if (!texto)
            return null;
        if (!identidadesTextoColaborativo.has(texto)) {
            identidadesTextoColaborativo.set(texto, proximaIdentidadeTexto++);
        }
        return identidadesTextoColaborativo.get(texto);
    },
    textoCompartilhado: (id: string) => salaColaborativa?.sessao
        ? textoCola(salaColaborativa.sessao.doc, id, 'texto')?.toString() ?? null
        : null,
    textoLocal: (id: string) => String(st.blocoPorId(id)?.dados?.texto ?? ''),
    desconectar: () => salaColaborativa?.sessao?.desconectar(),
    reconectar: () => salaColaborativa?.sessao?.reconectar(),
    // Ferramentas focadas para validar operações estruturais entre editores.
    inserirBloco: inserirBlocoEstrutural,
    moverBloco: moverBlocoEstrutural,
    ordem: () => salaColaborativa?.sessao
        ? idsNaOrdemCola(salaColaborativa.sessao.doc)
        : st.doc.blocks.map((bloco) => bloco.id),
    ordemLocal: () => st.doc.blocks.map((bloco) => bloco.id),
};
window.__artbookCollab = apiColaboracaoTeste;

function atualizarBotoesSala() {
  const colaborar = $('#colaborar');
  const sair = $('#sair-colaboracao');
  const compartilharFigura = $('#adicionar-figura-colaborativa');
  if (!colaborar || !sair) return;
  const ativo = !!salaColaborativa?.sessao;
  colaborar.textContent = ativo ? 'Copiar convite' : 'Criar sala de colaboração';
  sair.hidden = !ativo;
  if (compartilharFigura) {
    compartilharFigura.hidden = !ativo;
    (compartilharFigura as HTMLButtonElement).disabled = !salaColaborativa?.editavel
    || !salaColaborativa?.canalFiguras || !!salaColaborativa?.limiteParticipantes;
  }
  const bloqueado = noModoColaborativo();
  $<HTMLButtonElement>('#projeto-chip').disabled = bloqueado;
  $<HTMLButtonElement>('#salvar-projeto').disabled = bloqueado;
  $<HTMLButtonElement>('#literal').disabled = bloqueado;
  $<HTMLButtonElement>('#exemplo').disabled = bloqueado;
  $<HTMLButtonElement>('#limpar').disabled = bloqueado;
  const estruturalBloqueado = bloqueado && !salaColaborativa?.editavel;
  if (elPaleta.inert !== estruturalBloqueado) {
    diagnosticarInsercao('bloqueio-paleta-alterado', { bloqueada: estruturalBloqueado });
  }
  elPaleta.inert = estruturalBloqueado;
  if (elEstilo) elEstilo.disabled = bloqueado && !salaColaborativa?.editavel;
  elLista.inert = estruturalBloqueado;
  elListaRefs.inert = estruturalBloqueado;
  elInspetor.inert = estruturalBloqueado;
  elPaginas.querySelectorAll('button, input, select, textarea').forEach((el) => {
    if ((el as HTMLButtonElement).dataset.disabledRegra === undefined) (el as HTMLButtonElement).dataset.disabledRegra = String((el as HTMLButtonElement).disabled);
    (el as HTMLButtonElement).disabled = estruturalBloqueado || (el as HTMLButtonElement).dataset.disabledRegra === 'true';
  });
  atualizarStatusColaboracao();
}
/**
 * Aviso de layout do navegador, não falha do editor.
 *
 * "ResizeObserver loop completed with undelivered notifications" nasce quando um
 * observador gera novas medições enquanto entrega as anteriores. Aqui quem faz
 * isso é o `ResizeObserver` INTERNO do MathLive, medindo o teclado virtual
 * enquanto ele abre — medido no navegador, a `.area` e o `--zoom` não mudam
 * nesse momento, então o encaixe do editor não tem culpa. Vai para o console
 * como aviso e NÃO acende o banner de erro.
 */
const ehAvisoDeLayout = (msg: string) => /ResizeObserver loop/i.test(String(msg || ''));

window.addEventListener('error', (e) => {
  const msg = `${e.message || e} (${e.filename || '?'}:${e.lineno || '?'})`;
  if (ehAvisoDeLayout(msg)) { console.warn('[artbook]', msg); return; }
  mostrarErro(msg);
});
window.addEventListener('unhandledrejection', (e) => mostrarErro(`Promise rejeitada: ${e.reason?.message || e.reason}`));
$('#erro-fechar')?.addEventListener('click', () => { elBanner.hidden = true; });

// ---------------------------------------------------------------------------
// Paleta
// ---------------------------------------------------------------------------
function diagnosticarInsercao(evento: string, dados: Record<string, unknown> = {}) {
  registrarDiagnostico('insercao', evento, {
    editor: document.documentElement.dataset.editorSvelte === 'sim' ? 'svelte' : 'vanilla',
    colaborativo: noModoColaborativo(),
    editavel: !noModoColaborativo() || !!salaColaborativa?.editavel,
    paletaInerte: elPaleta.inert,
    paletaConectada: elPaleta.isConnected,
    quantidade: st.doc.blocks.length,
    selecionado: st.selecao,
    ...dados,
});
}

// A captura permite reconhecer um clique que não chegou ao handler do botão.
elPaleta.addEventListener('click', (e) => {
  const botao = (e.target as HTMLElement).closest<HTMLElement>('button');
  if (botao) diagnosticarInsercao('clique-paleta', {
    tipo: botao.dataset.tipo || TIPO_BLOCO.PRETEXTUAIS_ITA,
  });
}, true);

const paleta = criarPaleta({
  elPaleta,
  pretextuaisAtivo: () => ['tg-ita', 'tcc-unip'].includes(document.documentElement.dataset.perfilDocumento!),
  perfilPretextual: () => document.documentElement.dataset.perfilDocumento ?? 'artbook',
  aoAdicionarPosTextual: adicionarElementoPosTextual,
  aoInserirPretextuais() {
    diagnosticarInsercao('pretextuais-iniciados');
    const unip = document.documentElement.dataset.perfilDocumento === 'tcc-unip';
    const tipo = unip ? TIPO_BLOCO.PRETEXTUAIS_UNIP : TIPO_BLOCO.PRETEXTUAIS_ITA;
    const existente = st.doc.blocks.find((bloco) => bloco.tipo === tipo);
    if (existente) {
      st.selecionar(existente.id);
      renderizar({ inspetor: true });
      avisoRapido('A estrutura pré-textual já está no documento; listas e sumário foram atualizados.');
      return;
    }
    let id;
    if (noModoColaborativo()) {
      id = inserirBlocoEstrutural(tipo, 0);
    } else {
      id = st.insertBlockAt(0, tipo, structuredClone((blocks as Record<string, { defaults: Record<string, any> }>)[tipo].defaults));
    }
    if (!id) return;
    st.salvar();
    agendarAutoSalvar();
    renderizar({ inspetor: true });
    diagnosticarPerfil({ modulo: unip ? 'pretextuais-unip' : 'pretextuais-ita', etapa: 'insercao-lote', perfil: unip ? 'tcc-unip' : 'tg-ita',
      paginas: elPaginas.querySelectorAll('.papel-pretextual').length,
      listasFiguras: elPaginas.querySelectorAll('.papel-pretextual-lista-figuras').length,
      listasTabelas: elPaginas.querySelectorAll('.papel-pretextual-lista-tabelas').length });
    elListaPretextuais.querySelector(`li[data-id="${id}"]`)?.scrollIntoView({ block: 'nearest' });
    avisoRapido(unip
      ? 'Elementos pré-textuais inseridos. Preencha os campos diretamente nas folhas.'
      : 'Páginas pré-textuais inseridas. Preencha os campos no painel à direita.');
  },
  aoAdicionar(tipo, defaults) {
    if (noModoColaborativo() && !salaColaborativa?.editavel) return;
    diagnosticarInsercao('adicao-iniciada', { tipo });
    try {
      const destino = destinoDaPaleta({ paginas: elPaginas, area: elArea,
        blocos: st.doc.blocks, selecao: st.selecao });
      diagnosticarInsercao('destino-na-vista', { tipo, ...destino, scrollAntes: elArea.scrollTop });
      if (inserirBlocoNoPosTextual(tipo, destino.indice, destino.posTextual, defaults)) return;
      const corte = dividirParagrafoNaBorda({ paginas: elPaginas, blocos: st.doc.blocks,
        divisao: destino.divisao, notas: estadoDaTela.notas, literal: st.doc.literal });
      st.checkpoint();
      let id;
      const inserir = () => {
        if (corte) {
          st.updateDados(corte.bloco.id, 'texto', corte.antes);
          st.insertBlockAt({ indice: destino.indice, tipo: TIPO_BLOCO.PARAGRAFO,
            dados: { ...structuredClone(corte.bloco.dados), texto: corte.depois },
            coluna: corte.bloco.coluna, semHistorico: true });
        }
        id = st.insertBlockAt({ indice: destino.indice, tipo, dados: defaults, semHistorico: true });
        if (noModoColaborativo()) publicarEstruturaColaborativa();
      };
      if (noModoColaborativo()) salaColaborativa!.sessao!.doc.transact(inserir, ORIGEM_LOCAL);
      else inserir();
      piscada = null;
      const renderizado = renderizar({ inspetor: true });
      elLista.querySelector(`li[data-id="${st.selecao}"]`)?.scrollIntoView({ block: 'nearest' });
      // A bibliografia é desenhada no fim; adicioná-la não muda a página lida.
      const alvo = tipo !== TIPO_BLOCO.REFERENCIA ? alvosDoBloco(id)[0] : null;
      if (alvo) revelarBloco(alvo);
      elPaginas.querySelector<HTMLElement>(`[data-id="${id}"][data-campo][contenteditable="true"]`)?.focus({ preventScroll: true });
      diagnosticarInsercao(renderizado ? 'adicao-concluida' : 'falha-renderizacao', {
        tipo, id, scrollDepois: elArea.scrollTop,
      });
    } catch (erro) {
      diagnosticarInsercao('falha-adicao', { tipo, erro: String((erro as Error | null)?.message || erro) });
      throw erro;
    }
  },
});
paleta.desenhar();
diagnosticarInsercao('paleta-pronta', { botoes: elPaleta.querySelectorAll('button').length });

// ---------------------------------------------------------------------------
// Render
// ---------------------------------------------------------------------------
let _agendado: ReturnType<typeof setTimeout> | undefined;

/**
 * Redesenha em 120 ms (digitar não precisa paginar a cada tecla).
 *
 * SEMPRE pelo `redesenharComCaret` do editor: este caminho também atende às
 * edições do inspetor, e um redesenho pendente pode cair bem no instante em que
 * o usuário começou a digitar na folha. Redesenhar sem guardar o cursor ali
 * destruiria o campo em edição — e o texto digitado depois disso se perderia.
 */
function agendar() {
  clearTimeout(_agendado);
  _agendado = setTimeout(() => {
    if (editor) editor.redesenharComCaret();
    else renderizar();
  }, 120);
}

function renderizar({ inspetor = false, documentoTemporario = null, seguir = null }: { inspetor?: boolean; documentoTemporario?: BlocoDoc[] | null; seguir?: string | null } = {}) {
  const previa = documentoTemporario !== null;
  // Um desenho explícito já resolve o que o editor tinha agendado.
  editor?.cancelarPendente();
  // Nada de reconstruir o DOM com um arrasto em andamento: o Sortable perde o
  // elemento que está na mão dele. A prévia redesenha só as FOLHAS — com o
  // documento que o arrasto está propondo, blocos novos inclusive; ao soltar, o
  // arrasto grava e faz o desenho completo.
  if (listas.estaArrastando() && !previa) return false;
  let resultado;
  try {
    // A prévia desenha o documento PROPOSTO; o documento de verdade só é tocado
    // na soltura (o plano do arrasto o aplica de uma vez).
    if (!previa) aplicarMedidasConhecidas();
    const fonteDesenho = previa ? { ...st.doc, blocks: documentoTemporario } : st.doc;
    const docDoDesenho = {
      ...fonteDesenho,
      blocks: figurasP2P.prepararBlocos(fonteDesenho.blocks),
    };
    docDoDesenho.blocks.forEach(normalizarPrancha);
    docDoDesenho.blocks.forEach((bloco) => {
      if (bloco.tipo === TIPO_BLOCO.TABELA && typeof bloco.dados.tabela === 'string') {
        bloco.dados.tabela = modeloDaTabela(bloco.dados.tabela);
      }
    });
    // ANTES de paginar: as imagens que esta sessão já mediu ganham o seu
    // `width`/`height` no documento. O paginador mede cada bloco antes de a
    // imagem carregar, e sem as dimensões um `<img>` mede 46px (a legenda)
    // enquanto a folha desenha 613px — a última figura da página saía cortada.
    const perfil = resolverPerfil(catalogoPadrao, st.doc.estilo) || catalogoPadrao[0];
    resultado = paginar(docDoDesenho, blocks, { composicao: perfil.composicao });
    if (resultado?.avisos?.length) diagnosticarPerfil({
      modulo: 'composicao', etapa: 'avisos-paginacao', perfil: perfil.id,
      paginas: resultado.paginas.length, avisos: resultado.avisos.slice(0, 8),
    });
  } catch (err) {
    // A paginação falhou (bloco quebrado, por exemplo). Os painéis ainda são
    // desenhados: sem isso o usuário não teria como chegar ao bloco culpado
    // para consertá-lo, porque o inspetor ficaria vazio.
    const perfil = resolverPerfil(catalogoPadrao, st.doc.estilo) || catalogoPadrao[0];
    diagnosticarPerfil({ modulo: 'composicao', etapa: 'falha-composicao', perfil: perfil.id,
    erro: String((err as Error | null)?.message || err).slice(0, 180) });
    mostrarErro(`paginação (${perfil.nome}): ${err && (err as Error).message || err}`);
    if (!previa) {
      listas.desenhar();
      if (inspetor) inspetorUI.desenhar();
    }
    return false;
  }
  estadoDaTela.numeros = resultado.numeros;
  estadoDaTela.rotulos = resultado.rotulos || new Map();
  if (resultado.avisos.length) {
    console.warn('[artbook]', ...resultado.avisos);
    avisarPaginacao(resultado.avisos);
  }
  // Gancho de depuração: o comparar.py e o console do navegador leem daqui o
  // que o paginador decidiu (alturas medidas, vãos, capacidade de cada folha).
  window.__artbook = resultado;

  // Quem está com uma linha na MÃO manda mais que o "olhe aqui" da piscada: ela
  // é de um clique anterior (a da lista acende por 1,9 s) e, reaplicada a cada
  // desenho, puxaria a folha de volta para o bloco clicado — no meio do arrasto e
  // na soltura, justamente quando o autor está olhando para onde o bloco vai.
  if (previa) piscada = null;

  desenharFolhas(resultado.paginas);
  editor?.reposicionarCursoresRemotos();
  atualizarBotoesSala();
  editor?.atualizarLeitura();
  marcarCelulasTabela();
  // Prévia do arrasto: o desenho já está na folha, mas quem está com o bloco na
  // mão pode tê-lo levado para outra página — e a vista ficaria na de origem.
  if (previa) {
    const alvo = seguir ? alvosDoBloco(seguir)[0] : null;
    if (alvo) garantirNaVista(alvo);
    return;
  }
  estadoDaTela.paginas = resultado.paginas;
  desenharPainelReferencias();
  // O painel de equação aponta para um nó que acabou de ser trocado: reancora
  // (ou fecha, se a equação sumiu) em vez de deixar a caixa apontando para o
  // nada. Ele NÃO fecha a cada tecla digitada no texto, só quando a âncora some.
  editorMat?.reancorar();
  listas.desenhar();
  if (inspetor) inspetorUI.desenhar();
  elVazio.hidden = st.doc.blocks.length > 0;
  const quantidadeBlocosEditaveis = st.doc.blocks.filter((bloco) => ![
    TIPO_BLOCO.PRETEXTUAIS_ITA, TIPO_BLOCO.PRETEXTUAIS_UNIP,
].includes(bloco.tipo)).length;
  elContagem.textContent = quantidadeBlocosEditaveis ? `(${quantidadeBlocosEditaveis})` : '';
  st.salvar();
  // Grava o projeto aberto se o documento mudou (ui/persistencia.mjs compara).
  agendarAutoSalvar();
  // Depois de desenhar: aprende o tamanho das imagens que ainda não têm, para a
  // PRÓXIMA paginação já contar com elas.
  observarImagens();
  return true;
}

// ---------------------------------------------------------------------------
// O tamanho das imagens (e por que ele importa para a paginação)
// ---------------------------------------------------------------------------
// O paginador mede cada bloco num `#medidor` invisível, ANTES de a imagem
// carregar. Sem dimensões conhecidas, um `<img>` não tem altura: a Figura mede
// 46px (a legenda) e desenha 613px. O paginador então acha que tudo coube, e a
// última figura da página aparece CORTADA no pé — foi o defeito relatado.
//
// A defesa é escrever `width`/`height` no `<img>` (o navegador reserva a
// proporção antes de carregar). As dimensões vêm de dois lugares:
//   1. do ARQUIVO, na hora de subir a imagem (`guardarImagem`) — o caminho
//      normal, que já deixa a primeira paginação certa;
//   2. do PRÓPRIO desenho, quando a imagem carrega — é o que conserta documento
//      antigo (ou vindo de outro lugar), com UM redesenho.
// `src` identifica a imagem: o servidor grava com nome derivado do conteúdo, e
// o mesmo arquivo vale para todo bloco que o use.

/** Dimensões já conhecidas nesta sessão: `src` → { largura, altura }. */
const medidasPorImagem = new Map<string, { largura: number; altura: number }>();

/** O desenho já pediu um redesenho para aprender este `src`? (evita laço) */
const aprendizadosEmCurso = new Set();

/** Guarda as dimensões de uma imagem que a sessão acabou de conhecer. */
function memorizarMedidas(src: string, largura: number, altura: number) {
  if (!src || !(largura > 0) || !(altura > 0)) return;
  medidasPorImagem.set(String(src), { largura: Math.round(largura), altura: Math.round(altura) });
}

/** O bloco/célula dono de um `<img>` da folha, com o caminho do campo. */
function donoDaImagem(img: Element) {
  const alvo = img.closest<HTMLElement>('[data-id]');
  if (!alvo) return null;
  const celula = img.closest<HTMLElement>('[data-celula-linha]');
  const linha = celula?.dataset.celulaLinha;
  return {
    blocoId: alvo.dataset.id,
    campo: linha ? `linhas.${linha}.figura` : null,
  };
}

/** Os dados de figura (do bloco ou da célula) de um `<img>`, ou null. */
function dadosDaImagem(img: Element) {
  const dono = donoDaImagem(img);
  const bloco = dono && st.blocoPorId(dono.blocoId);
  if (!bloco) return null;
  if (!dono.campo) return bloco.tipo === TIPO_BLOCO.FIGURA ? bloco.dados : null;
  return st.linhasDaPrancha(dono.blocoId ?? null)?.find((l) => `linhas.${l.id}.figura` === dono.campo)?.figura || null;
}

/** Grava as dimensões num bloco/célula (sem checkpoint: é dado derivado). */
function gravarMedidas(img: Element, medidas: { largura: number; altura: number } | undefined) {
  const dono = donoDaImagem(img);
  if (!dono || !medidas) return false;
  const prefixo = dono.campo ? `${dono.campo}.` : '';
  st.updateDados(dono.blocoId ?? null, `${prefixo}imagemLargura`, medidas.largura);
  st.updateDados(dono.blocoId ?? null, `${prefixo}imagemAltura`, medidas.altura);
  return true;
}

/** Uma figura (bloco ou célula) ainda sem as dimensões da imagem. */
function semMedidas(imagem: string, dados: Record<string, any> | null) {
  if (!imagem || !dados) return false;
  return !(Number(dados.imagemLargura) > 0 && Number(dados.imagemAltura) > 0);
}

/**
 * Injeta no documento as dimensões que a sessão já conhece — roda ANTES de
 * paginar, para o primeiro desenho depois de subir uma imagem já sair certo.
 */
function aplicarMedidasConhecidas() {
  const aplicar = (imagem: string, dados: Record<string, any>) => {
    if (!semMedidas(imagem, dados)) return;
    const medidas = medidasPorImagem.get(String(imagem));
    if (medidas) {
      dados.imagemLargura = medidas.largura;
      dados.imagemAltura = medidas.altura;
    }
  };
  for (const b of st.doc.blocks) {
    if (b.tipo === TIPO_BLOCO.FIGURA) {
      aplicar(String(b.dados.imagem || '').trim(), b.dados);
    } else if (b.tipo === TIPO_BLOCO.PRANCHA) {
      for (const linha of b.dados.linhas || []) {
        if (linha?.figura) aplicar(String(linha.figura.imagem || '').trim(), linha.figura);
      }
    }
  }
}

/**
 * Olha as imagens da folha que ainda não têm dimensões: as que já carregaram
 * ensinam agora (e pedem UM redesenho), as outras ensinam quando carregarem.
 */
function observarImagens() {
  for (const img of elPaginas.querySelectorAll('.figura img, .prancha-figura img')) {
    const src = img.getAttribute('src') || '';
    const dados = dadosDaImagem(img);
    if (!semMedidas(src, dados)) continue;
    if (medidasPorImagem.has(src)) continue;
    if ((img as HTMLImageElement).complete) {
      // `complete` também é verdadeiro para imagem quebrada: o `naturalWidth`
      // zero é que diz que não há o que aprender (e o aviso já está na folha).
      if (!(img as HTMLImageElement).naturalWidth || !(img as HTMLImageElement).naturalHeight) continue;
      memorizarMedidas(src, (img as HTMLImageElement).naturalWidth, (img as HTMLImageElement).naturalHeight);
      if (!gravarMedidas(img, medidasPorImagem.get(src))) continue;
      if (aprendizadosEmCurso.has(src)) continue;
      aprendizadosEmCurso.add(src);
      // A paginação desta passagem contou com a altura errada: refaz uma vez.
      limparCacheDeMedidas();
      queueMicrotask(() => renderizar());
      continue;
    }
    img.addEventListener('load', () => {
      if (!(img as HTMLImageElement).naturalWidth || !(img as HTMLImageElement).naturalHeight) return;
      memorizarMedidas(src, (img as HTMLImageElement).naturalWidth, (img as HTMLImageElement).naturalHeight);
      const dono = donoDaImagem(img);
      const bloco = dono && st.blocoPorId(dono.blocoId);
      if (!bloco) return;
      gravarMedidas(img, medidasPorImagem.get(src));
      if (aprendizadosEmCurso.has(src)) return;
      aprendizadosEmCurso.add(src);
      limparCacheDeMedidas();
      renderizar();
    }, { once: true });
  }
}

/**
 * Avisa na tela o que a paginação reclamou (bloco mais alto que a coluna, por
 * exemplo). Antes isso ia só para o console, e o autor descobria o problema
 * vendo a figura cortada na folha. Repetição do MESMO aviso não vira spam: só a
 * mensagem nova aparece.
 */
let ultimoAvisoDePaginacao = '';
function avisarPaginacao(avisos: string[]) {
  const texto = avisos.join(' · ');
  if (!texto || texto === ultimoAvisoDePaginacao) return;
  ultimoAvisoDePaginacao = texto;
  avisoRapido(`Paginação: ${texto}`, 8000);
}

// ---------------------------------------------------------------------------
// Folhas de papel
// ---------------------------------------------------------------------------
/**
 * O fólio (régua + número) de uma folha. Página sem número sai sem nada.
 *
 * Os DOIS textos vão para o DOM e o CSS mostra o que o modo pede (ver `.folio`
 * no `artbook.css`): no modo página simples vale o PRÓPRIO número
 * (`folioSimples`); no revista, o fólio de abertura (`folio`). Assim alternar o
 * modo não custa uma repaginação.
 */
function folioHTML(p: Pick<PaginaFinal, "folio" | "folioSimples">) {
  return `<div class="folio" aria-hidden="true"><div class="regua"></div>`
    + `<div class="numero"><span class="revista">${esc(p.folio)}</span>`
    + `<span class="simples">${esc(p.folioSimples)}</span></div></div>`;
}

function desenharFolhas(paginas: PaginaFinal[]) {
  inserterInline?.fechar();
  elPaginas.innerHTML = '';
  const frag = document.createDocumentFragment();
  // Documento sem bloco nenhum: o papel aparece assim mesmo, em branco. É o
  // chão onde o usuário vai começar, e o aviso de "folha em branco" mora
  // DENTRO dele (o `#vazio` é movido para a mancha no fim do laço).
  const emBranco = paginas.length === 0;
  const lista = emBranco
    ? [{ numero: 1, paridade: 'impar', folio: '', folioSimples: '',
         nota: { itens: [], rodape: [] }, texto: { itens: [], rodape: [] } }]
    : paginas;
  for (const p of lista) {
    const sec = document.createElement('section');
    sec.className = 'papel';
    sec.dataset.paridade = p.paridade;
    sec.dataset.pagina = String(p.numero);
    sec.dataset.estiloDocumento = document.documentElement.dataset.perfilDocumento || 'artbook';

    if (p.paginaEmBrancoUnip) {
      sec.classList.add('papel-em-branco-unip');
      frag.appendChild(sec);
      continue;
    }

    if (p.paginaEspecial) {
      sec.classList.add('papel-pretextual', `papel-pretextual-${p.paginaEspecial.id}`);
      sec.innerHTML = folioHTML(p)
        + `<article class="pagina-pretextual ${p.paginaEspecial.classes || ''}" data-id="${esc(p.paginaEspecial.blocoId || '')}" data-nome="${esc(p.paginaEspecial.titulo || 'Páginas pré-textuais · TG ITA')}" aria-label="${p.paginaEspecial.id}">${p.paginaEspecial.html}</article>`;
      frag.appendChild(sec);
      continue;
    }

    // O tema da prancha define o fundo e a presença do fólio.
    if (p.prancha) {
      sec.classList.add('papel-prancha');
      const escura = p.prancha.escuro;
      sec.classList.add(escura ? 'papel-prancha-escura' : 'papel-prancha-clara');
      // Sangrada: o conteúdo ocupa o papel todo, por baixo das margens da mancha
      // (é o `sangrar` do `.cls`), e a página não leva fólio.
      if (p.prancha.sangrar) sec.classList.add('papel-prancha-sangrada');
      const raio = Number(p.prancha.raio) || 0.62;
      const alturaPapelMm = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--papel-h')) || 240;
      sec.style.setProperty('--prancha-raio', `${(raio * alturaPapelMm).toFixed(2)}mm`);
      sec.innerHTML = (escura ? '<div class="prancha-fundo"></div>' : '')
        + (escura || p.prancha.sangrar ? '' : folioHTML(p))
        + `<div class="prancha-conteudo">${p.prancha.html}</div>`;
      frag.appendChild(sec);
      continue;
    }

    sec.innerHTML = folioHTML(p)
      + `<div class="mancha">${p.capitulo || ''}<div class="grade">`
      + `<div class="coluna coluna-nota"></div><div class="coluna coluna-texto"></div>`
      + '</div></div>';
    preencherColuna(sec.querySelector('.coluna-nota'), p.nota);
    preencherColuna(sec.querySelector('.coluna-texto'), p.texto);
    if (emBranco) sec.querySelector('.mancha')?.prepend(elVazio);
    frag.appendChild(sec);
  }
  elPaginas.appendChild(frag);
  for (const papel of elPaginas.querySelectorAll('.papel-prancha')) {
    const area = papel.querySelector('.prancha-conteudo');
    const conteudo = papel.querySelector('.prancha-editor');
    if (conteudo && area && conteudo.getBoundingClientRect().height > area.getBoundingClientRect().height) {
      const aviso = document.createElement('div');
      aviso.className = 'prancha-aviso';
      aviso.textContent = 'O conteúdo excede esta página. Divida as linhas em outra prancha.';
      papel.appendChild(aviso);
    }
  }
  estadoDaTela.notas = colherNotas(lista);
  marcarSelecao();

  // A lupa reserva a altura do fluxo simples e das aberturas de revista.
  const vao = 8; // mm entre folhas (igual ao .paginas .papel do artbook.css)
  const alturaPapelMm = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--papel-h')) || 240;
  const altura = lista.length * alturaPapelMm + (lista.length - 1) * vao;
  document.documentElement.style.setProperty('--altura-livro', `${altura}mm`);
  const aberturas = Math.ceil(lista.length / 2);
  const alturaRevista = aberturas * alturaPapelMm + (aberturas - 1) * vao;
  document.documentElement.style.setProperty('--altura-revista', `${alturaRevista}mm`);
  // As coordenadas usadas pela inserção precisam refletir a bancada final.
  // Esperar o MutationObserver deixava as páginas iniciais abertas durante
  // revelarBloco(), que então rolava milhares de pixels além do destino.
  atualizarEmpilhamentoPretextuais();
  pintarPiscada();          // reaplica o destaque com as páginas já recolhidas
}

/**
 * Mapa das notas de rodapé desenhadas: número -> onde ela mora na marcação.
 * O índice é a ordem de aparição dentro do CAMPO (o `~...~` de ordem `indice`),
 * que é o que o `editar.js` precisa para trocar só aquela nota.
 */
function colherNotas(paginas: PaginaFinal[]): MapaNotas {
  const mapa = new Map();
  const porBloco = new Map();
  for (const pag of paginas) {
    for (const coluna of [pag.nota, pag.texto]) {
      for (const { f } of coluna?.itens || []) {
        for (const nt of f.notas || []) {
          if (mapa.has(nt.n)) continue;
          const vistos = porBloco.get(f.id) || [];
          mapa.set(nt.n, {
            texto: nt.texto,
            id: f.id,
            campo: f.campoNota || COLUNA.TEXTO,
            indice: vistos.length,
          });
          vistos.push(nt.n);
          porBloco.set(f.id, vistos);
        }
      }
    }
  }
  return mapa;
}

/**
 * Caixinha das referências: diz quantas entram na lista e oferece o
 * `\nocite{*}`. Ela existe para responder "por que não apareceu a página de
 * Referências?" sem o usuário ter de adivinhar.
 */
function desenharPainelReferencias() {
  const painel = $('#painel-referencias');
  const total = st.doc.blocks.filter((b) => b.tipo === TIPO_BLOCO.REFERENCIA).length;
  painel.hidden = total === 0;
  if (!total) return;
  $<HTMLInputElement>('#refs-todas').checked = !!st.doc.nocite;
  const citadas = referenciasCitadas(st.doc).length;
  let texto;
  if (st.doc.nocite) {
    texto = `${total} referência(s), todas listadas (<code>\\nocite{*}</code>).`;
  } else if (citadas === 0) {
    texto = `${total} referência(s), nenhuma citada — a página de Referências aparece `
      + `quando alguém cita. Escreva <code>\\cite{chave}</code> no texto.`;
  } else {
    texto = `${citadas} de ${total} citada(s). Só as citadas entram na página de Referências.`;
  }
  $('#refs-resumo').innerHTML = texto;
}

$('#refs-todas').addEventListener('change', () => {
  st.alternarNocite();
  renderizar({ inspetor: true });
});

/** O elemento da célula escolhida da prancha, ou null. */
function elementoDaCelulaPrancha() {
  if (!celulaPrancha) return null;
  return elPaginas.querySelector(`[data-celula-tipo="${celulaPrancha.tipo}"]`
    + `[data-celula-linha="${celulaPrancha.linha}"]`);
}

/** O elemento está DENTRO de outro que também carrega o id deste bloco? */
function dentroDoMesmoBloco(el: Element, id: string | null | undefined) {
  for (let pai = el.parentElement; pai; pai = pai.parentElement) {
    if (pai.dataset?.id === id) return true;
  }
  return false;
}

/**
 * Os elementos da folha que representam um bloco — UM por bloco.
 *
 * Dentro de uma PRANCHA o `data-id` se repete de propósito: o editor, cada
 * linha e cada célula levam o id da prancha, porque é ele que diz a qual bloco
 * elas pertencem. Marcar todos acendia a página inteira (era o "destaque
 * amarelo em todos os objetos"): o realce do bloco é do elemento MAIS EXTERNO.
 *
 * E quando o autor escolheu uma CÉLULA (clique na figura ou no código, na folha
 * ou na lista da esquerda), quem acende é ela — não a página toda.
 */
function alvosDoBloco(id: string | null | undefined) {
  if (!id) return [];
  const celula = celulaPrancha?.id === id ? elementoDaCelulaPrancha() : null;
  if (celula) return [celula];
  return [...elPaginas.querySelectorAll('[data-id][data-nome]')]
    .filter((el) => (el as HTMLElement).dataset.id === id && !dentroDoMesmoBloco(el, id));
}

/** Realce do bloco selecionado na folha, sem reconstruir as páginas. */
function marcarSelecao() {
  elPaginas.querySelectorAll('[data-sel]').forEach((el: { removeAttribute: (arg0: string) => any; }) => el.removeAttribute('data-sel'));
  // A célula também se solta quando não há mais bloco selecionado.
  marcarCelulasPrancha();
  for (const el of alvosDoBloco(st.selecao)) el.setAttribute('data-sel', '1');
}

/** Duas células são a mesma? (o `undefined` da lista vale como "nenhuma") */
type CelulaPrancha = { id: string; linha: string; tipo: string };

function mesmaCelula(a: CelulaPrancha | null | undefined, b: CelulaPrancha | null | undefined) {
  if (!a || !b) return !a && !b;
  return a.id === b.id && a.linha === b.linha && a.tipo === b.tipo;
}

/** Troca a célula escolhida. Devolve `true` se algo mudou. */
function definirCelulaPrancha(nova: CelulaPrancha | null | undefined) {
  if (mesmaCelula(celulaPrancha, nova)) return false;
  celulaPrancha = nova ?? null;
  return true;
}

/**
 * Realce da célula escolhida. A célula some quando o bloco selecionado deixa de
 * ser a prancha dela (é o que evita o painel da célula voltar sozinho depois).
 */
function marcarCelulasPrancha() {
  elPaginas.querySelectorAll('[data-celula-sel]')
    .forEach((el: { removeAttribute: (arg0: string) => any; }) => el.removeAttribute('data-celula-sel'));
  if (celulaPrancha && celulaPrancha.id !== st.selecao) celulaPrancha = null;
  if (!celulaPrancha) return;
  elementoDaCelulaPrancha()?.setAttribute('data-celula-sel', '1');
}

function preencherColuna(coluna: Element | null, dados: { itens: { f: Fatia; gap: number }[]; rodape?: Nota[] } | undefined) {
  if (!coluna || !dados || !dados.itens.length) return;
  const fluxo = document.createElement('div');
  fluxo.className = 'fluxo';
  for (const { f, gap } of dados.itens) {
    const tpl = document.createElement('template');
    tpl.innerHTML = f.html.trim();
    const el = tpl.content.firstElementChild;
    if (!el) continue;
    // O vão é o MESMO número que o paginador usou para decidir o encaixe.
(el as HTMLElement).style.marginTop = `${gap}px`;
    (el as HTMLElement).style.marginBottom = '0px';
    fluxo.appendChild(el);
  }
  coluna.appendChild(fluxo);

  if (dados.rodape && dados.rodape.length) {
    const rod = document.createElement('div');
    rod.className = 'rodape';
    rod.innerHTML = '<div class="regua"></div>' + dados.rodape.map((nt) => (
      `<div class="nota"><span class="badge">${esc(nt.n)}</span>`
      + `<span class="texto" data-nota="${esc(nt.n)}" data-campo="nota"`
      + ` contenteditable="true" spellcheck="false">${nt.texto}</span></div>`
    )).join('');
    coluna.appendChild(rod);
  }
}

// ---------------------------------------------------------------------------
// Lista de blocos
// ---------------------------------------------------------------------------
// O desenho das duas listas, o clique de seleção/mover/duplicar/excluir e o
// arrasto ficam em `ui/listas.js`. Aqui só se ligam as pontas que são do app:
// a numeração (que vem do paginador), quais referências estão citadas, e o
// redesenho/realce da folha.
const listas = criarListasDeBlocos({
  elLista,
  elPainelPretextuais,
  elListaPretextuais,
  elListaRefs,
  numeros: () => estadoDaTela.numeros,
  paginas: () => estadoDaTela.paginas,
  referenciasCitadas: () => referenciasCitadas(st.doc),
  celulaAtual: () => celulaPrancha,
  redesenhar: (opts) => renderizar(opts),
  previsualizarDocumento: (blocos, opts) => renderizar({
    documentoTemporario: blocos as BlocoDoc[], seguir: opts?.seguir ?? null,
  }),
  destacar: (id) => destacarNaFolha(id),
  irParaPagina: (numero) => rolarAtePagina(numero),
  selecionarCelula: (id, linha, tipo) => selecionarCelulaDaLinha(id, linha, tipo),
  aoMudarEstrutura: publicarEstruturaColaborativa,
  aoAdicionarPosTextual: adicionarElementoPosTextual,
});

/**
 * Escolhe uma célula a partir da BARRA LATERAL: seleciona a prancha e abre o
 * painel daquela célula — o mesmo estado que clicar nela na folha produz.
 */
function selecionarCelulaDaLinha(pranchaId: string | null | undefined, linhaId: string | null | undefined, tipo: string | null | undefined) {
  st.selecionar(pranchaId ?? null);
  definirCelulaPrancha(linhaId ? { id: pranchaId!, linha: linhaId, tipo: tipo! } : null);
  // Selecionar não muda a composição. Trocar as folhas aqui interrompia a
  // rolagem e invalidava os nós que o navegador de páginas estava observando.
  listas.desenhar();
  inspetorUI.desenhar();
  marcarSelecao();
  destacarNaFolha(pranchaId);
}

// Clicar num bloco dentro da folha também seleciona. Dentro de um trecho
// editável NÃO redeselha: o `focusin` do editar.js já selecionou o bloco, e
// reconstruir as páginas aqui mataria o cursor antes da primeira letra.
elPaginas.addEventListener('click', (e) => {
  const acaoPretextual = (e.target as Element).closest<HTMLElement>('[data-pretextual-act]');
  if (acaoPretextual) {
    e.preventDefault();
    e.stopImmediatePropagation();
    if (noModoColaborativo() && !salaColaborativa?.editavel) return;
    const bloco = st.blocoPorId(acaoPretextual.dataset.id);
    if (!bloco || ![TIPO_BLOCO.PRETEXTUAIS_ITA, TIPO_BLOCO.PRETEXTUAIS_UNIP].includes(bloco.tipo)) return;
    const act = acaoPretextual.dataset.pretextualAct;
    if (act === 'adicionar-linha-lista') {
      const campo = acaoPretextual.dataset.campoLista;
      if (!['abreviaturas', 'siglas', 'simbolos'].includes(campo!)) return;
      const atual = String(bloco.dados[campo!] || '').trimEnd();
      const linhasAtuais = atual ? atual.split(/\r?\n/u).length : 0;
      st.checkpoint();
      st.updateDados(bloco.id, campo!, `${atual}${atual ? '\n' : ''} — `);
      publicarEstruturaColaborativa();
      renderizar();
      requestAnimationFrame(() => elPaginas.querySelector<HTMLElement>(`[data-campo="${campo}.${linhasAtuais}.codigo"]`)?.focus());
      return;
    }
    if (act === 'adicionar-autor' || act === 'remover-autor') {
      const autores = normalizarAutores(bloco.dados);
      const seguintes = act === 'adicionar-autor'
        ? adicionarAutor(autores)
        : removerAutor(autores, Number(acaoPretextual.dataset.autorIndice));
      if (seguintes.length === autores.length && seguintes.every((autor: string, i: number) => autor === autores[i])) return;
      st.checkpoint();
      st.updateDados(bloco.id, 'autores', seguintes);
      publicarEstruturaColaborativa();
      diagnosticarPerfil({ modulo: 'pretextuais-ita', etapa: act,
        perfil: 'tg-ita', quantidadeAutores: seguintes.length });
      renderizar({ inspetor: true });
      const novoIndice = act === 'adicionar-autor' ? seguintes.length - 1 : null;
      if (novoIndice != null) requestAnimationFrame(() => {
        elPaginas.querySelector<HTMLElement>(`.papel-pretextual-capa [data-campo="autores.${novoIndice}"]`)?.focus();
      });
      return;
    }

    if (act === 'adicionar-coorientador') {
      st.checkpoint();
      st.updateDados(bloco.id, 'temCoorientador', true);
      publicarEstruturaColaborativa();
      renderizar({ inspetor: true });
      requestAnimationFrame(() => {
        elPaginas.querySelector<HTMLElement>('.papel-pretextual-folha-de-rosto [data-campo="coorientador"]')?.focus();
      });
      return;
    }

    if (act === 'remover-coorientador') {
      st.checkpoint();
      st.updateDados(bloco.id, 'temCoorientador', false);
      st.updateDados(bloco.id, 'coorientador', '');
      publicarEstruturaColaborativa();
      renderizar({ inspetor: true });
      return;
    }

    if (act === 'desativar-dedicatoria') {
      registrarDiagnostico('pretextual', 'acao-ocultar-folha', { pagina: 'dedicatoria', blocoId: bloco.id });
      st.checkpoint();
      st.updateDados(bloco.id, 'temDedicatoria', false);
      st.salvar();
      publicarEstruturaColaborativa();
      renderizar({ inspetor: true });
      return;
    }

    if (act === 'desativar-agradecimentos') {
      registrarDiagnostico('pretextual', 'acao-ocultar-folha', { pagina: 'agradecimentos', blocoId: bloco.id });
      st.checkpoint();
      st.updateDados(bloco.id, 'temAgradecimentos', false);
      st.salvar();
      publicarEstruturaColaborativa();
      renderizar({ inspetor: true });
      return;
    }

    if (act === 'desativar-epigrafe') {
      registrarDiagnostico('pretextual', 'acao-ocultar-folha', { pagina: 'epigrafe', blocoId: bloco.id });
      st.checkpoint();
      st.updateDados(bloco.id, 'temEpigrafe', false);
      st.salvar();
      publicarEstruturaColaborativa();
      renderizar({ inspetor: true });
      return;
    }
  }
  if ((e.target as Element).closest('[data-prancha-act], .prancha-opcoes, [data-tabela-act]')) return;
  const alvo = (e.target as Element).closest<HTMLElement>('[data-id]');
  if (!alvo) return;
  // A célula da prancha é escolhida MESMO quando o clique cai num trecho
// editável (legenda, código): o painel da direita troca, mas as páginas NÃO
// são reconstruídas — isso mataria o cursor antes da primeira letra. Clique
// na imagem (não focável) também chega por aqui.
const celula = (e.target as Element).closest<HTMLElement>('[data-celula-tipo]');
  const nova = celula
    ? { id: alvo.dataset.id!, linha: celula.dataset.celulaLinha!, tipo: celula.dataset.celulaTipo! }
    : null;
  if ((e.target as Element).closest('[data-campo]')) {
    // O `focusin` do editar.js já selecionou o bloco; aqui só troca a célula.
    if (definirCelulaPrancha(nova)) {
      marcarCelulasPrancha();
      inspetorUI.desenhar();
    }
    return;
  }
  st.selecionar(alvo.dataset.id ?? null);
  // DEPOIS de selecionar o bloco: o realce de célula descarta a escolha cujo
  // bloco não é o selecionado, e é isso que mantém os dois em sincronia.
  definirCelulaPrancha(nova);
  renderizar({ inspetor: true });
  // A linha pode estar em qualquer uma das duas listas (fluxo ou referências).
  (elLista.querySelector(`li[data-id="${alvo.dataset.id}"]`)
    || elListaRefs.querySelector(`li[data-id="${alvo.dataset.id}"]`))
    ?.scrollIntoView({ block: 'nearest' });
});

elInspetor.addEventListener('click', (e) => {
  const botao = (e.target as HTMLElement).closest<HTMLElement>('[data-pretextual-destacar]');
  if (!botao) return;
  const ativo = document.documentElement.dataset.pretextualDestaques !== 'todos';
  document.documentElement.dataset.pretextualDestaques = ativo ? 'todos' : 'pendentes';
  botao.setAttribute('aria-pressed', String(ativo));
  botao.textContent = ativo ? 'Ocultar realce adicional' : 'Realçar campos editáveis';
  diagnosticarPerfil({ modulo: 'pretextuais-ita', etapa: 'realce-campos', perfil: 'tg-ita', ativo });
});

elPaginas.addEventListener('input', (e) => {
  if (!(e.target as Element).closest('[data-pretextual-direct], .tabela-lista-unip [contenteditable="true"]')) return;
  if (document.documentElement.dataset.pretextualDestaques !== 'todos') return;
  document.documentElement.dataset.pretextualDestaques = 'pendentes';
  const botao = elInspetor.querySelector('[data-pretextual-destacar]');
  if (botao) {
    botao.setAttribute('aria-pressed', 'false');
    botao.textContent = 'Realçar campos editáveis';
  }
});

// Foco numa célula de prancha (clique ou Tab) também a escolhe. O microtask
// espera o `focusin` do editar.js, que é quem seleciona o bloco.
elPaginas.addEventListener('focusin', (e) => {
  const celula = (e.target as HTMLElement).closest<HTMLElement>('[data-celula-tipo]');
  if (!celula) return;
  const nova = {
    id: celula.dataset.id!,
    linha: celula.dataset.celulaLinha!,
    tipo: celula.dataset.celulaTipo!,
  };
  queueMicrotask(() => {
    if (st.selecao !== nova.id || !definirCelulaPrancha(nova)) return;
    marcarCelulasPrancha();
    inspetorUI.desenhar();
  });
});

function marcarCelulasTabela() {
  elPaginas.querySelectorAll('.tabela-celula-selecionada')
    .forEach((celula) => celula.classList.remove('tabela-celula-selecionada'));
  if (!celulaTabela) return;
  const { id, linha, coluna } = celulaTabela;
  if (st.selecao !== id) return;
  elPaginas.querySelector(`.tabela[data-id="${id}"] [data-tabela-linha="${linha}"][data-tabela-coluna="${coluna}"]`)
    ?.classList.add('tabela-celula-selecionada');
}

elPaginas.addEventListener('focusin', (e) => {
  const celula = (e.target as HTMLElement).closest<HTMLElement>('[data-tabela-celula]');
  if (!celula) return;
  const id = celula.dataset.id;
  celulaTabela = {
    id: id ?? null,
    linha: Number(celula.dataset.tabelaLinha),
    coluna: Number(celula.dataset.tabelaColuna),
  };
  // O editor seleciona o bloco no mesmo focusin, depois deste listener.
  queueMicrotask(marcarCelulasTabela);
});

elPaginas.addEventListener('click', (e) => {
  const botao = (e.target as Element).closest<HTMLElement>('[data-tabela-act]');
  if (!botao || (botao as HTMLButtonElement).disabled) return;
  const id = botao.closest<HTMLElement>('.tabela')?.dataset.id;
  const bloco = st.blocoPorId(id);
  if (!bloco || bloco.tipo !== TIPO_BLOCO.TABELA) return;
  const resultado = executarAcaoDaTabela(bloco.dados.tabela, botao.dataset.tabelaAct!, celulaTabela?.id === id ? celulaTabela : null);
  if (!resultado) return;
  st.checkpoint();
  st.updateDados(id ?? null, 'tabela', resultado.tabela);
  celulaTabela = { id: id ?? null, ...resultado.celula };
  st.selecionar(id ?? null);
  renderizar({ inspetor: true });
  const alvo = celulaTabela!;
  elPaginas.querySelector<HTMLElement>(`.tabela[data-id="${id}"] [data-tabela-linha="${alvo.linha}"][data-tabela-coluna="${alvo.coluna}"]`)?.focus({ preventScroll: true });
});

elPaginas.addEventListener('click', (e) => {
  const botao = (e.target as Element).closest<HTMLElement>('[data-prancha-act]');
  if (!botao) return;
  if (botao.dataset.pranchaAct === 'escolher-imagem') {
    botao.parentElement?.querySelector<HTMLElement>('[data-prancha-upload]')?.click();
    return;
  }
  const id = botao.closest<HTMLElement>('.prancha-editor')?.dataset.id;
  const b = st.blocoPorId(id);
  if (!b || b.tipo !== TIPO_BLOCO.PRANCHA) return;
  const linhas = b.dados.linhas;
  const indice = linhas.findIndex((linha: { id?: string }) => linha.id === botao.dataset.linha);
  const acao = botao.dataset.pranchaAct!;
  if (acao === 'subir' && indice <= 0) return;
  if (acao === 'descer' && (indice < 0 || indice === linhas.length - 1)) return;
  if (acao.startsWith('remover-') && acao !== 'remover-titulo' && indice < 0) return;
  st.checkpoint();
  if (acao === 'adicionar-titulo') {
    b.dados.mostrarTitulo = true;
  } else if (acao === 'remover-titulo') {
    b.dados.mostrarTitulo = false;
    b.dados.numero = '';
    b.dados.titulo = '';
  } else if (acao.startsWith('adicionar-')) {
    linhas.push(novaLinhaPrancha(acao.slice('adicionar-'.length)));
  } else if (acao === 'subir' || acao === 'descer') {
    const outro = indice + (acao === 'subir' ? -1 : 1);
    [linhas[indice], linhas[outro]] = [linhas[outro], linhas[indice]];
  } else if (acao === 'remover-figura' || acao === 'remover-codigo') {
    linhas[indice][acao.slice('remover-'.length)] = null;
    if (!linhas[indice].figura && !linhas[indice].codigo) linhas.splice(indice, 1);
  }
  for (const campo of ['linhas', 'mostrarTitulo', 'numero', 'titulo']) {
    st.updateDados(id ?? null, campo, b.dados[campo]);
  }
  st.selecionar(id ?? null);
  renderizar({ inspetor: true });
});

async function guardarImagem(arquivo: File | Blob): Promise<string | null> {
  if (!arquivo) return null;
  if (!arquivo.type.startsWith('image/')) throw new Error('Escolha um arquivo de imagem.');
  if (noModoColaborativo()) {
    const canal = salaColaborativa?.canalFiguras;
    if (!canal) throw new Error('O canal P2P de figuras ainda não está pronto.');
    if (arquivo.size > LIMITE_FIGURA_BYTES) {
      throw new Error(`A imagem original deve ter até ${Math.round(LIMITE_FIGURA_BYTES / 1024 / 1024)} MiB para ser compactada com segurança.`);
    }
    carregarCodecWebp ||= import('./cola/codec/webp-entry.js').then(() => window.encodeWebpWasm);
    const codificar = await carregarCodecWebp;
    const conversao = await comprimirFiguraWebp(arquivo, codificar, CONFIGURACAO_WEBP_FIGURA);
    if (conversao.arquivo.size > LIMITE_FIGURA_BYTES) {
      throw new Error('A figura WebP compactada excede o limite de transferência de 16 MiB.');
    }
    const referencia = await canal.publicarFigura(conversao.arquivo);
    const caminho = caminhoFiguraP2P(referencia.hash);
    memorizarMedidas(caminho, conversao.largura, conversao.altura);
    registrarDiagnostico('cola-figuras', 'compressao-publicacao', {
      hash: referencia.hash, mime: conversao.arquivo.type,
      bytesOriginais: conversao.bytesOriginais, bytesCompactados: conversao.bytesCompactados,
      qualidade: conversao.qualidade, metodo: conversao.metodo,
      duracaoMs: conversao.duracaoMs,
    });
    return caminho;
  }
  if (arquivo.size > 40 * 1024 * 1024) throw new Error('A imagem deve ter no máximo 40 MB.');
  let imagem: Blob = arquivo;
  // O TAMANHO da imagem é medido sempre, mesmo quando o arquivo sobe como está:
  // é ele que faz a paginação contar com a figura certa antes de a imagem
  // carregar (ver `observarImagens`). Decodificar também serve à conversão.
  const bitmap = await createImageBitmap(arquivo);
  try {
    if (arquivo.type !== 'image/png' && arquivo.type !== 'image/jpeg') {
      const tela = document.createElement('canvas');
      tela.width = bitmap.width;
      tela.height = bitmap.height;
      const contexto = tela.getContext('2d');
      if (!contexto) throw new Error('Não foi possível converter a imagem.');
      contexto.drawImage(bitmap, 0, 0);
      imagem = await new Promise((resolve, reject) => tela.toBlob(
        (blob) => blob ? resolve(blob) : reject(new Error('Não foi possível converter a imagem.')),
        'image/png',
      ));
    }
    if (imagem.size > 40 * 1024 * 1024) throw new Error('A imagem convertida excede 40 MB.');
    const resposta = await fetch('/api/imagens', {
      method: 'POST',
      // Com projeto aberto, o servidor grava a imagem dentro da pasta dele.
      headers: { 'X-Artbook-Upload': '1', 'X-Artbook-Projeto': idProjetoAberto() ?? '', 'Content-Type': imagem.type },
      body: imagem,
    });
    if (!resposta.headers.get('Content-Type')?.includes('application/json')) {
      throw new Error('Este servidor não aceita imagens. Abra o editor com ./web/abrir.sh e use o endereço mostrado.');
    }
    let dados;
    try {
      dados = await resposta.json();
    } catch {
      throw new Error('O servidor respondeu com dados inválidos. Reinicie o editor com ./web/abrir.sh.');
    }
    if (!resposta.ok || !dados.url) throw new Error(dados.erro || 'Não foi possível salvar a imagem.');
    memorizarMedidas(dados.url, bitmap.width, bitmap.height);
    return dados.url;
  } finally {
    bitmap.close();
  }
}

$('#adicionar-figura-colaborativa')?.addEventListener('click', () => {
  $<HTMLInputElement>('#arquivo-figura-colaborativa')?.click();
});

$('#arquivo-figura-colaborativa')?.addEventListener('change', async (evento) => {
  const input = evento.currentTarget as HTMLInputElement;
  const arquivo = input.files?.[0];
  input.value = '';
  if (!arquivo || !salaColaborativa?.editavel) return;
  try {
    status('compactando figura', 'aviso', 'Preparando WebP q40 para transferência P2P.');
    const caminho = await guardarImagem(arquivo);
    const hash = hashDaFiguraP2P(caminho);
    if (!hash) throw new Error('A publicação P2P não devolveu uma referência válida.');
    const id = inserirBlocoEstrutural(TIPO_BLOCO.FIGURA, st.doc.blocks.length);
    if (!id) throw new Error('Não foi possível inserir o bloco Figura no documento compartilhado.');
    st.checkpoint();
    st.updateDados(id, 'imagem', caminho);
    const registro = mapaBlocosCola(salaColaborativa!.sessao!.doc).get(id);
    if (!registro) throw new Error('O bloco Figura não apareceu no Y.Doc.');
    salaColaborativa!.sessao!.doc.transact(() => {
      const dados = registro.get('dados');
      if (dados instanceof Y.Map) dados.set('imagem', caminho);
    }, ORIGEM_LOCAL);
    renderizar({ inspetor: true });
    status('figura compartilhada', 'ok', 'A referência está no documento; os bytes seguem pelo canal P2P.');
    registrarDiagnostico('cola-figuras', 'bloco-inserido', { id, hash });
  } catch (erro) {
    registrarDiagnostico('cola-figuras', 'falha-publicar-pela-ui', {
    nomeErro: (erro as Error | null)?.name || 'Error', mensagem: String((erro as Error | null)?.message || erro).slice(0, 240),
});
    status('falha ao compartilhar figura', 'erro', String((erro as Error | null)?.message || erro));
    avisoRapido(`Não foi possível compartilhar a figura: ${(erro as Error | null)?.message || erro}`, 7000);
  }
});

async function aoEscolherImagem(id: string | null | undefined, campo: string | undefined, input: HTMLInputElement) {
  const arquivo = input.files?.[0];
  input.value = '';
  if (!arquivo) return;
  try {
    status('salvando imagem', 'aviso');
    const caminho = await guardarImagem(arquivo);
    if (!st.blocoPorId(id)) return;
    st.checkpoint();
    st.updateDados(id ?? null, campo!, caminho);
    renderizar({ inspetor: st.selecao === id });
    status('ok', 'ok', 'Imagem salva em ' + caminho);
  } catch (erro) {
    status('erro na imagem', 'erro', (erro as Error).message);
    window.alert('Não foi possível inserir a imagem: ' + (erro as Error).message);
  }
}

elPaginas.addEventListener('change', (e) => {
  const input = (e.target as Element).closest<HTMLInputElement>('[data-prancha-upload]');
  if (!input) return;
  const id = input.closest<HTMLElement>('.prancha-editor')?.dataset.id;
  if (id) aoEscolherImagem(id, input.dataset.pranchaUpload!, input);
});

elPaginas.addEventListener('change', (e) => {
  const campo = (e.target as Element).closest<HTMLInputElement>('[data-prancha-key]');
  if (!campo) return;
  const id = campo.closest<HTMLElement>('.prancha-editor')?.dataset.id;
  const b = st.blocoPorId(id);
  if (!b || b.tipo !== TIPO_BLOCO.PRANCHA) return;
  st.checkpoint();
  st.updateDados(id ?? null, campo.dataset.pranchaKey!, campo.value);
  st.selecionar(id ?? null);
  // O inspetor mostra os MESMOS campos: sem este desenho o `<select>` de lá
  // ficaria com o valor antigo até a próxima troca de seleção.
  inspetorUI.desenhar();
  agendar();
});

/**
 * Faz o bloco piscar na folha e rola até ele.
 *
 * É a sincronia pedida: clicar na lista da esquerda tem de chamar o olho para
 * o lugar certo do texto, mesmo que o bloco esteja em outra página ou fora da
 * tela. O realce de seleção (contorno mostarda) marca; a piscada avisa.
 */
function destacarNaFolha(id: string | null | undefined) {
  if (!id) return;
  piscada = { id, ate: Date.now() + 1900 };
  const primeiro = alvosDoBloco(id)[0];
  if (primeiro) rolarAteBloco(primeiro, 'auto');
  pintarPiscada();
}

/** O bloco está inteiro dentro da área visível do papel? */
function visivelNaArea(el: Element) {
  const r = el.getBoundingClientRect();
  const a = elArea.getBoundingClientRect();
  return r.top >= a.top - 2 && r.bottom <= a.bottom + 2;
}

/**
 * Rola a área do papel até o bloco ficar no meio dela.
 *
 * A conta é feita à mão, com retângulos, em vez de `scrollIntoView`: assim o
 * alvo é só a área do papel (o `scrollIntoView` mexe em todo ancestral que
 * rola) e o `transform: scale` do zoom entra sozinho, porque os retângulos já
 * vêm na escala da tela.
 */
function rolarAteBloco(el: Element, comportamento: ScrollBehavior = 'smooth') {
  const r = el.getBoundingClientRect();
  const a = elArea.getBoundingClientRect();
  const alvo = elArea.scrollTop + (r.top - a.top) + r.height / 2 - a.height / 2;
  elArea.scrollTo({ top: Math.max(0, alvo), behavior: comportamento });
}

/** Mostra o bloco recém-criado sem recentralizar a folha quando ele já cabe na vista. */
function revelarBloco(el: Element) {
  const r = el.getBoundingClientRect();
  const a = elArea.getBoundingClientRect();
  let deslocamento = 0;
  if (r.top < a.top) deslocamento = r.top - a.top;
  else if (r.bottom > a.bottom) {
    // Um componente maior que a vista precisa mostrar seu início, não o fim.
    deslocamento = r.height > a.height ? r.top - a.top : r.bottom - a.bottom;
  }
  if (deslocamento) {
    elArea.scrollTo({ top: Math.max(0, elArea.scrollTop + deslocamento), behavior: 'auto' });
  }
}

/**
 * A FOLHA ACOMPANHA O ARRASTO: traz para a vista o bloco que está na mão do
 * autor — e, com ele, a página em que ele vai cair.
 *
 * A prévia redesenha as folhas a cada passo do gesto, mas o desenho sozinho não
 * bastava: quem arrastava uma figura da prancha para outra página continuava
 * olhando a página de origem, e só via o resultado depois de soltar. Seguir o
 * bloco pelo CENTRO a cada passo seria pior — ele anda junto com o ponteiro e a
 * folha viveria escorregando; por isso só se mexe quando ele sai de vista, e a
 * página inteira (quando cabe na área) é que entra: é a unidade que o autor
 * perde de vista. Num zoom em que a página não cabe, centra-se o bloco.
 *
 * Idempotente de propósito: com o alvo já visível não há rolagem, e repetir a
 * chamada com o desenho parado não move nada.
 */
function garantirNaVista(el: Element) {
  if (visivelNaArea(el)) return;
  const a = elArea.getBoundingClientRect();
  const pagina = el.closest('.papel')?.getBoundingClientRect();
  if (pagina && pagina.height <= a.height) {
    elArea.scrollTo({ top: Math.max(0, elArea.scrollTop + pagina.top - a.top - 8), behavior: 'auto' });
    return;
  }
  rolarAteBloco(el, 'auto');
}

/** Rola a área do papel até o topo da folha `numero` (cabeçalho da lista). */
function rolarAtePagina(numero: number | string) {
  const folha = elPaginas.querySelector(`.papel[data-pagina="${numero}"]`);
  if (!folha) return;
  const r = folha.getBoundingClientRect();
  const a = elArea.getBoundingClientRect();
  elArea.scrollTo({ top: Math.max(0, elArea.scrollTop + r.top - a.top - 20), behavior: 'smooth' });
}

/**
 * (Re)aplica a piscada nos nós atuais. Chamada também a cada desenho, porque o
 * redesenho troca os elementos: sem isso, qualquer desenho pendente (o atraso
 * de 450 ms da digitação, por exemplo) apagaria a piscada no meio dela.
 */
function pintarPiscada() {
  if (!piscada) return;
  if (Date.now() > piscada.ate) { piscada = null; return; }
  const alvos = alvosDoBloco(piscada.id);
  // O desenho troca os nós e cancela a rolagem suave que estava em curso
  // (a animação perde o alvo). Se o bloco saiu de vista, rola de novo — sem
  // animação, para não brigar com o que já andou.
  if (alvos[0] && !visivelNaArea(alvos[0])) rolarAteBloco(alvos[0], 'auto');
  for (const el of alvos) {
    if (el.classList.contains('piscando')) continue;
    el.classList.add('piscando');
    el.addEventListener('animationend', () => el.classList.remove('piscando'), { once: true });
  }
}

/**
 * Seleção vinda do foco na folha: mexe só na lista, no inspetor e no realce.
 * Nada de `renderizar()` — as páginas não podem ser trocadas agora.
 */
function selecionarDoEditor(id: string | null | undefined) {
  if (!id || st.selecao === id) return;
  st.selecionar(id);
  diagnosticarInsercao('selecao-na-folha', { id });
  listas.desenhar();
  inspetorUI.desenhar();
  marcarSelecao();
}

// ---------------------------------------------------------------------------
// Inspetor
// ---------------------------------------------------------------------------
// O formulário do bloco selecionado (campos declarados no registry), a digitação
// que só AGENDA o redesenho, e os botões de coluna/upload ficam em
// `ui/inspetor.js`. Aqui se ligam as pontas que são do app.
const inspetorUI = criarInspetor({
  elInspetor,
  paginas: elPaginas,
  rotulos: () => estadoDaTela.rotulos,
  numeros: () => estadoDaTela.numeros,
  celulaPrancha: () => celulaPrancha,
  aoVoltarParaPrancha() {
    if (!definirCelulaPrancha(null)) return;
    marcarCelulasPrancha();
    inspetorUI.desenhar();
  },
  agendar,
  redesenhar: (opts) => renderizar(opts),
  aoEscolherImagem,
  registrarDiagnostico: (evento: unknown) => diagnosticarPerfil(evento as { [x: string]: unknown }),
  aoAdicionarPosTextual: adicionarElementoPosTextual,
});

// ---------------------------------------------------------------------------
// Arrastar para reordenar
// ---------------------------------------------------------------------------
// O SortableJS e a trava de "arrasto termina com um clique" vivem em
// `ui/listas.js`, junto com as listas que ele reordena.


// ---------------------------------------------------------------------------
// Modo literal: preserva espaços e quebras de linha como digitados
// ---------------------------------------------------------------------------
const elLiteral = $('#literal');

function atualizarBotaoLiteral() {
  const ligado = !!st.doc.literal;
  elLiteral.setAttribute('aria-pressed', String(ligado));
  elLiteral.setAttribute('aria-checked', String(ligado));
  $('#valor-literal').textContent = ligado ? 'Quebras exatas' : 'Parágrafos LaTeX';
  elLiteral.title = ligado
    ? 'Texto literal LIGADO: espaços múltiplos e quebras de linha ficam onde você digitou. '
        + 'Clique para compor como o LaTeX (espaços colapsam, linha em branco separa parágrafos).'
    : 'Texto literal DESLIGADO: compõe como o LaTeX — espaços colapsam e linha em branco '
        + 'separa parágrafos. Clique para preservar o que você digita, com espaços e quebras.';
}

elLiteral.addEventListener('click', () => {
  st.alternarLiteral();
  atualizarBotaoLiteral();
  renderizar({ inspetor: true });
});

// ---------------------------------------------------------------------------
// Edição na folha (editar.js): clique no texto e digite
// ---------------------------------------------------------------------------
editor = criarEditor({
  paginas: elPaginas,
  redesenhar: () => renderizar(),
  notas: () => estadoDaTela.notas,
  aoSelecionar: selecionarDoEditor,
  aoIniciarComposicao: iniciarComposicaoColaborativa,
  aoFinalizarComposicao: finalizarComposicaoColaborativa,
  aoSelecao: publicarCursorColaborativo,
  podeEditar: () => !noModoColaborativo() || !!salaColaborativa?.editavel,
});

// Barra de formato na seleção (negrito, itálico, sublinhado, riscado…).
const barraFormato = criarBarraDeFormato({ paginas: elPaginas, area: elArea });

// Editor de equação (MathLive): clique numa equação da folha abre o painel.
editorMat = criarEditorMatematico({
  paginas: elPaginas,
  redesenhar: () => renderizar(),
  aoSelecionar: selecionarDoEditor,
});

// O guia vive fora da folha para não afetar a paginação. A posição vem do
// bloco desenhado, mas a inserção usa a ordem real de st.doc.blocks.
inserterInline = criarInserterInline({
  paginas: elPaginas,
  area: elArea,
  blocos: () => st.doc.blocks,
  aoAdicionar(tipo: string | undefined, indice: number, divisao: { id?: string; corte: number } | null | undefined, posTextual: PosTextual | null | undefined) {
    if (noModoColaborativo() && !salaColaborativa?.editavel) return;
    if (inserirBlocoNoPosTextual(tipo, indice, posTextual, (blocks as Record<string, { defaults: Record<string, any> }>)[tipo!]?.defaults || {})) return;
    diagnosticarInsercao('inline-iniciada', { origem: 'inline', tipo, indice, divisao,
    anterior: st.doc.blocks[indice - 1]?.id ?? null,
    posterior: st.doc.blocks[indice]?.id ?? null, scrollAntes: elArea.scrollTop });
    const corte = dividirParagrafoNaBorda({ paginas: elPaginas, blocos: st.doc.blocks,
      divisao, notas: estadoDaTela.notas, literal: st.doc.literal });
    diagnosticarInsercao('inline-corte', { tipo, divisao, corteAplicado: !!corte });
    st.checkpoint();
    let id: string | null | undefined;
    const inserir = () => {
      if (corte) {
        st.updateDados(corte.bloco.id, 'texto', corte.antes);
        st.insertBlockAt({ indice, tipo: TIPO_BLOCO.PARAGRAFO,
          dados: { ...structuredClone(corte.bloco.dados), texto: corte.depois },
          coluna: corte.bloco.coluna, semHistorico: true });
      }
      id = st.insertBlockAt({ indice, tipo, dados: structuredClone((blocks as Record<string, { defaults: Record<string, any> }>)[tipo!].defaults), semHistorico: true });
      if (noModoColaborativo()) publicarEstruturaColaborativa();
    };
    if (noModoColaborativo()) salaColaborativa!.sessao!.doc.transact(inserir, ORIGEM_LOCAL);
    else inserir();
    piscada = null;
    renderizar({ inspetor: true });
    const bloco = elPaginas.querySelector(`[data-id="${id}"][data-nome]`);
    if (bloco) revelarBloco(bloco);
    const posicao = st.doc.blocks.findIndex((b) => b.id === id);
    diagnosticarInsercao('inline-concluida', { origem: 'inline', tipo, id, indice: posicao,
    anterior: st.doc.blocks[posicao - 1]?.id ?? null,
    posterior: st.doc.blocks[posicao + 1]?.id ?? null,
    pagina: (bloco?.closest('.papel') as HTMLElement | null)?.dataset.pagina ?? null,
    scrollDepois: elArea.scrollTop });
    if (tipo === TIPO_BLOCO.EQUACAO) { editorMat.abrirBloco(id!); return; }
    const campo = (tipo === TIPO_BLOCO.NOTA_LATERAL
      ?
        elPaginas.querySelector(`[data-id="${id}"][data-campo="corpo"][contenteditable="true"]`)
      : null) || elPaginas.querySelector(`[data-id="${id}"][data-campo][contenteditable="true"]`);
    if (campo) {
      (campo as HTMLElement).focus({ preventScroll: true });
      const selecao = window.getSelection();
      const faixa = document.createRange();
      faixa.selectNodeContents(campo);
      selecao?.removeAllRanges();
      selecao?.addRange(faixa);
    } else {
      elInspetor.querySelector<HTMLElement>('input[data-key], textarea[data-key]')?.focus({ preventScroll: true });
    }
  },
});

// ---------------------------------------------------------------------------
// Zoom
// ---------------------------------------------------------------------------
// Duas noções de "caber", escolhidas no menu "Exibição" da barra. A conta das
// duas mora em `zoom.mjs` (pura, com teste de Node); aqui só se lê o CSS, se
// escolhe o modo e se escreve `--zoom`.
//
// O zoom é MEMÓRIA: mora numa chave própria do `localStorage` (a do LEITOR, como
// a página em que ele parou) e volta no F5. Sem isso o recarregamento caía
// sempre no encaixe padrão, e a folha em outro tamanho estragava também o
// retorno à posição de leitura — a área visível passava a cobrir outra parte da
// página.
let zoom = 1;
/** 'largura' | 'pagina' | null — `null` é o zoom livre (depois do +/−). */
let modoDeEncaixe: string | null = 'largura';

function lerZoomSalvo() {
  try { return normalizarZoomSalvo(localStorage.getItem(CHAVE_ZOOM)); }
  catch { return { modo: null, zoom: null, valido: false }; }   // modo privado
}

const zoomSalvo = lerZoomSalvo();
if (zoomSalvo.valido) {
  modoDeEncaixe = zoomSalvo.modo;                 // null = livre
  if (zoomSalvo.zoom != null) zoom = zoomSalvo.zoom;
}

function gravarZoom() {
  try { localStorage.setItem(CHAVE_ZOOM, zoomSalvoDe({ modo: modoDeEncaixe, zoom })); }
  catch { /* cota cheia ou modo privado: o zoom funciona sem lembrar */ }
}

function aplicarZoom() {
  zoom = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, zoom));
  document.documentElement.style.setProperty('--zoom', String(zoom));
  const v = $('#zoom-val');
  if (v) v.textContent = `${Math.round(zoom * 100)}%`;
  pintarMenuDeZoom();
  gravarZoom();
  // Quem guarda a POSIÇÃO de leitura (o navegador de páginas) precisa saber que
  // o tamanho da folha mudou: o alvo de rolagem dele foi calculado no zoom
  // antigo. Aviso, e não chamada direta, porque o app.js não conhece o widget.
  window.dispatchEvent(new CustomEvent('artbook:zoom', { detail: { zoom, modo: modoDeEncaixe } }));
}

/** O gatilho diz o modo ativo (ou "livre"), e o item ativo mostra a ampliação
 *  que ele produziu — sem isso o menu não responde "em que modo eu estou?". */
function pintarMenuDeZoom() {
  const ROTULO = { largura: 'Largura', pagina: 'Página inteira' };
  const elModo = $('#zoom-modo');
  if (elModo) elModo.textContent = ROTULO[modoDeEncaixe as keyof typeof ROTULO] || 'livre';
  for (const [id, modo] of [['#zoom-largura', 'largura'], ['#zoom-pagina', 'pagina']]) {
    const botao = $(id);
    if (!botao) continue;
    const ativo = modoDeEncaixe === modo ? 'true' : 'false';
    botao.setAttribute('aria-checked', ativo);
    botao.setAttribute('aria-pressed', ativo);
    const valor = $(`#valor-zoom-${modo}`);
    if (valor) valor.textContent = modoDeEncaixe === modo ? `${Math.round(zoom * 100)}%` : '—';
  }
}

/** Medidas do alvo, lidas do `:root` do artbook.css — uma verdade só. */
function medidasDaFolha() {
  const raiz = getComputedStyle(document.documentElement);
  return {
    papelW: pxDe(raiz.getPropertyValue('--papel-w')),
    papelH: pxDe(raiz.getPropertyValue('--papel-h')),
    gap: pxDe(raiz.getPropertyValue('--spread-gap')),
    revista: document.documentElement.dataset.revista === 'sim',
  };
}

/** O espaço útil da área de trabalho, descontado o padding (e a barra de
 *  rolagem, que já sai do `clientWidth`). */
function espacoDaArea() {
  const estilos = getComputedStyle(elArea);
  return {
    largura: elArea.clientWidth - parseFloat(estilos.paddingLeft) - parseFloat(estilos.paddingRight),
    altura: elArea.clientHeight - parseFloat(estilos.paddingTop) - parseFloat(estilos.paddingBottom),
  };
}

/**
 * Encaixa a folha no modo pedido (o ativo, por padrão).
 *
 * "Encaixar na largura" é PREENCHER, não só caber: numa janela larga o alvo
 * cresce para ocupar o espaço que sobra (até o teto do zoom) e numa estreita
 * encolhe. O alvo é a folha — ou a ABERTURA inteira, em revista, que é o que se
 * lê lado a lado.
 *
 * "Página inteira" é o menor entre caber na largura e caber na altura de UMA
 * folha, nos dois modos de exibição: em revista ele mostra uma página toda (a
 * companheira fica fora do quadro). Mirar a abertura aqui seria o mesmo número
 * do encaixe na largura em quase toda janela, e o item pareceria morto.
 */
function encaixar(modo = modoDeEncaixe) {
  modoDeEncaixe = modo;
  if (!modo) { pintarMenuDeZoom(); return; }
  const folha = medidasDaFolha();
  const area = espacoDaArea();
  const ajustado = modo === 'pagina'
    ? zoomDePagina({ largura: area.largura, altura: area.altura,
      papelW: folha.papelW, papelH: folha.papelH, min: ZOOM_MIN, max: ZOOM_MAX })
    : zoomDeLargura({ largura: area.largura, ...folha, min: ZOOM_MIN, max: ZOOM_MAX });
  if (ajustado === zoom) { pintarMenuDeZoom(); return; }
  zoom = ajustado;
  aplicarZoom();
}

/** O zoom passou a ser escolha à mão: o encaixe deixa de mandar. */
function zoomLivre(incremento: number) {
  modoDeEncaixe = null;
  zoom += incremento;
  aplicarZoom();
}

$('#zoom-mais').addEventListener('click', () => zoomLivre(0.1));
$('#zoom-menos').addEventListener('click', () => zoomLivre(-0.1));
$('#zoom-largura').addEventListener('click', () => encaixar('largura'));
$('#zoom-pagina').addEventListener('click', () => encaixar('pagina'));
// Aplica já o que veio da memória: com zoom LIVRE o número tem de valer antes
// do primeiro desenho (com modo de encaixe, o `encaixar()` do boot recalcula).
aplicarZoom();
let larguraObservada: number | undefined;
let alturaObservada: number | undefined;
let encaixeAgendado = false;
new ResizeObserver(([entrada]) => {
  // Escrever --zoom dentro do callback pode mudar o tamanho observado de novo
  // no mesmo ciclo de layout e disparar o erro de loop do ResizeObserver.
  const largura = entrada.contentRect.width;
  const altura = entrada.contentRect.height;
  if (largura === larguraObservada && altura === alturaObservada) return;
  larguraObservada = largura;
  alturaObservada = altura;
  if (encaixeAgendado || !modoDeEncaixe) return;
  encaixeAgendado = true;
  requestAnimationFrame(() => {
    encaixeAgendado = false;
    if (modoDeEncaixe) encaixar();
  });
}).observe(elArea);
window.addEventListener('artbook:revista', (evento) => {
  if (modoDeEncaixe) encaixar();
  const numero = (evento as CustomEvent).detail?.pagina;
  if (!numero) return;
  requestAnimationFrame(() => {
    const folha = elPaginas.querySelector(`.papel[data-pagina="${numero}"]`);
    if (!folha) return;
    const area = elArea.getBoundingClientRect();
    const papel = folha.getBoundingClientRect();
    elArea.scrollTop += papel.top - area.top - 20;
  });
});

// ---------------------------------------------------------------------------
// Ações da barra
// ---------------------------------------------------------------------------
$('#colaborar').addEventListener('click', async () => {
  try {
    if (salaColaborativa?.sessao) {
      // Após F5, o endereço do anfitrião ainda pode ser localhost. O convite
      // copiado precisa recuperar o endereço da LAN sem trocar a sala.
      const link = await conviteParaCompartilhar(salaColaborativa.convite || location.href);
      salaColaborativa.convite = link;
      try {
        await navigator.clipboard.writeText(link);
        avisoRapido('Convite copiado. Envie o link para quem vai editar.');
      } catch {
        window.prompt('Copie este link para compartilhar a sala:', link);
      }
      return;
    }
    const convite = await criarSalaColaborativa();
    try { await navigator.clipboard.writeText(convite.link); }
    catch { window.prompt('Sala criada. Copie e envie este link:', convite.link); }
    status('sala criada', 'ok', `Sala ${convite.sala}; o convite está pronto para compartilhar.`);
  } catch (erro) {
    status('falha na sala', 'erro', (erro as Error).message || String(erro));
    window.alert(`Não foi possível iniciar a sala: ${(erro as Error | null)?.message || erro}`);
  }
});

$('#sair-colaboracao').addEventListener('click', async () => {
  try { await sairDaSala(); }
  catch (erro) { status('falha ao sair', 'erro', (erro as Error).message || String(erro)); }
});

$('#exemplo').addEventListener('click', async () => {
  if (st.doc.blocks.length && !confirm('Substituir o documento atual pelo exemplo TG ITA sobre palmeiras?')) return;
  const documento = exemploPalmeiras();
  if (!await prepararDocumento(documento)) {
    avisoRapido('Não foi possível carregar o estilo TG ITA.');
    return;
  }
  st.substituir(documento.blocks);
  st.definirEstilo(documento.estilo, { semHistorico: true });
  st.doc.literal = documento.literal;
  st.doc.nocite = documento.nocite;
  st.doc.metadadosAcademicos = documento.metadadosAcademicos;
  piscada = null;
  sincronizarPerfilDoDocumento();
  limparCacheDeMedidas();
  atualizarBotaoLiteral();
  if (!renderizar({ inspetor: true })) {
    st.undo();
    sincronizarPerfilDoDocumento();
    limparCacheDeMedidas();
    atualizarBotaoLiteral();
    renderizar({ inspetor: true });
    return;
  }
  elArea.scrollTo({ top: 0, behavior: 'auto' });
  status('exemplo TG ITA', 'ok', 'Documento demonstrativo sobre palmeiras.');
});

$('#limpar').addEventListener('click', () => {
  if (!st.doc.blocks.length) return;
  if (!confirm('Apagar todos os blocos?')) return;
  st.limpar();
  renderizar({ inspetor: true });
});

$('#imprimir').addEventListener('click', () => window.print());

function baixar(nome: string, texto: BlobPart, tipo: string) {
  const blob = new Blob([texto], { type: `${tipo};charset=utf-8` });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = nome;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

/**
 * Gera (e sobe) os PNGs das figuras de equação que ainda não estão em dia.
 *
 * É o passo que faz o `.tex` sair com o GRÁFICO no lugar da equação, igual à
 * folha: cada bloco Equação com figura vira uma imagem em `imagens/`, e o
 * pacote a leva junto. O que já está em dia (mesma assinatura) não é refeito.
 *
 * Devolve o resultado: quantas gerou, quantas já estavam prontas e as falhas —
 * uma figura que não pôde ser gerada NÃO impede a exportação, ela cai no
 * comportamento antigo (a equação).
 */
async function garantirFigurasParaExportar() {
  const resultado = await exportarFiguras(st.doc, {
    paginas: elPaginas,
    guardarImagem,
    aviso: (msg) => console.warn('[artbook]', msg),
  });
  if (resultado.geradas) {
    // O caminho do PNG vive no documento: salva para ele não se perder.
    st.salvar();
    agendarAutoSalvar();
  }
  return resultado;
}

/** Avisa (sem travar a exportação) das figuras que não puderam ser geradas. */
function avisarFigurasQueFalharam(resultado: { geradas?: number; prontas?: number; falhas: { motivo?: string }[] }) {
  if (!resultado.falhas.length) return;
  const quantas = resultado.falhas.length;
  avisoRapido(`Sem a figura de ${quantas === 1 ? 'uma equação' : `${quantas} equações`}: `
    + `${resultado.falhas[0].motivo} — no .tex ${quantas === 1 ? 'ela sai' : 'elas saem'} como equação.`,
  6000);
}

$('#tex').addEventListener('click', async () => {
  status('gerando as figuras…', 'aviso');
  const figuras = await garantirFigurasParaExportar();
  avisarFigurasQueFalharam(figuras);
  baixar('capitulo.tex', gerarTeX(st.doc, estadoDaTela.numeros), 'text/x-tex');
  status('ok', 'ok', figuras.geradas ? `capitulo.tex baixado (+${figuras.geradas} figura(s))` : 'capitulo.tex baixado');
});

// O .bib anda junto com o .tex: `\cite{}` só resolve com o arquivo ao lado.
$('#bib').addEventListener('click', () => baixar('referencias.bib', gerarBib(st.doc), 'text/plain'));

// A exportação (.tex e .bib) fica em `exportar.js`: lá ela não toca no DOM,
// então o arquivo gerado pode ser testado no Node (exportar.test.mjs).


// ---------------------------------------------------------------------------
// Teclado
// ---------------------------------------------------------------------------
/**
 * O campo de imagem do que está selecionado, ou null.
 *
 * "Selecionar a imagem" é clicar nela: o clique seleciona o bloco Figura ou a
 * célula da prancha. A célula escolhida manda — é a figura que está sob o
 * cursor —; sem ela, vale o bloco Figura.
 */
function imagemSelecionada() {
  const b = st.blocoPorId(st.selecao);
  if (!b) return null;
  if (celulaPrancha?.id === b.id && celulaPrancha.tipo === TIPO_LINHA_PRANCHA.FIGURA) {
    const chave = `linhas.${celulaPrancha.linha}.figura.imagem`;
    return String(st.lerDados(b, chave) || '').trim() ? { id: b.id, chave } : null;
  }
  if (b.tipo === TIPO_BLOCO.FIGURA && String(b.dados.imagem || '').trim()) {
    return { id: b.id, chave: 'imagem' };
  }
  return null;
}

/** O foco está num campo que digita? Então a tecla é dele, não do editor. */
function digitando() {
  const el = document.activeElement;
  return !!el && ((el as HTMLElement).isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName));
}

/**
 * Delete (ou Backspace) com uma imagem selecionada LIMPA a imagem.
 *
 * O bloco fica onde está: o que sai é o arquivo, e o `✕` continua sendo o
 * caminho para remover a linha/célula inteira. Com a célula da prancha
 * escolhida, limpa só aquela figura do modelo.
 */
function limparImagemSelecionada() {
  if (noModoColaborativo() || digitando()) return false;
  const alvo = imagemSelecionada();
  if (!alvo) return false;
  st.checkpoint();
  st.updateDados(alvo.id, alvo.chave, '');
  renderizar({ inspetor: true });
  status('imagem removida', 'ok', 'Ctrl+Z traz a imagem de volta.');
  return true;
}

document.addEventListener('keydown', (e) => {
  const mod = e.ctrlKey || e.metaKey;
  if (!mod) {
    if ((e.key === 'Delete' || e.key === 'Backspace') && limparImagemSelecionada()) e.preventDefault();
    return;
  }
  if (e.key === 'z' || e.key === 'Z') {
    e.preventDefault();
    if (noModoColaborativo()) {
      if (e.shiftKey) undoColaborativo?.redo();
      else undoColaborativo?.undo();
      return;
    }
    (e.shiftKey ? st.redo() : st.undo());
    sincronizarPerfilDoDocumento();
    atualizarBotaoLiteral();
    renderizar({ inspetor: true });
  } else if (e.key === 'y' || e.key === 'Y') {
    e.preventDefault();
    if (noModoColaborativo()) { undoColaborativo?.redo(); return; }
    st.redo();
    sincronizarPerfilDoDocumento();
    atualizarBotaoLiteral();
    renderizar({ inspetor: true });
  }
});

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------
async function carregarFontes() {
  const cargas = [
    '10pt "TeX Gyre Heros"',
    '700 10pt "TeX Gyre Heros"',
    'italic 10pt "TeX Gyre Heros"',
    '700 italic 10pt "TeX Gyre Heros"',
    // as do desenho das equações (KaTeX, embutidas no MathLive vendorizado)
    ...FONTES_MATEMATICAS,
  ].map((f) => document.fonts.load(f).catch(() => {}));
  await Promise.all(cargas);
  await document.fonts.ready;
}

/**
 * Retorna o documento atual para o módulo de persistência.
 */
function getDoc() {
  return st.doc;
}

/**
 * Retorna o contexto atual (números, rótulos) para exportação.
 */
function getCtx() {
  return {
    numeros: estadoDaTela.numeros,
    rotulos: estadoDaTela.rotulos,
  };
}

async function prepararDocumento(doc: DocGenerico) {
  const perfil = resolverPerfil(catalogoPadrao, doc?.estilo);
  if (!perfil) return false;
  try { await prepararEstilosDoPerfil(perfil); return true; }
  catch (erro) {
    diagnosticarPerfil({ modulo: 'perfil-documento', etapa: 'falha-carregamento-css', perfil: perfil.id,
    erro: String((erro as Error | null)?.message || erro).slice(0, 180) });
    return false;
  }
}

/**
 * Troca o documento da tela por um projeto aberto do disco. O histórico de
 * desfazer recomeça: Ctrl+Z não pode trazer de volta o projeto anterior.
 */
async function carregarDocumento(doc: DocGenerico) {
  const perfil = resolverPerfil(catalogoPadrao, doc.estilo);
  if (!perfil) {
    diagnosticarPerfil({ modulo: 'perfil-documento', etapa: 'abertura-recusada', perfil: doc.estilo?.id || 'desconhecido' });
    return false;
  }
  try {
    await prepararEstilosDoPerfil(perfil);
  } catch (erro) {
    diagnosticarPerfil({ modulo: 'perfil-documento', etapa: 'falha-carregamento-css', perfil: perfil.id,
    erro: String((erro as Error | null)?.message || erro).slice(0, 180) });
    return false;
  }
  const anterior = structuredClone(st.doc);
  const perfilAnterior = resolverPerfil(catalogoPadrao, st.doc.estilo) || catalogoPadrao[0];
  st.carregarDocumento(doc as Parameters<typeof st.carregarDocumento>[0]);
  fixarPerfilNaTela(perfil);
  limparCacheDeMedidas();
  atualizarBotaoLiteral();
  if (!renderizar({ inspetor: true })) {
    st.carregarDocumento(anterior);
    fixarPerfilNaTela(perfilAnterior);
    limparCacheDeMedidas();
    renderizar({ inspetor: true });
    diagnosticarPerfil({ modulo: 'perfil-documento', etapa: 'falha-abertura-composicao', perfil: perfil.id });
    return false;
  }
  return true;
}

(async function boot() {
  try {
    st.carregar(blocks);
    const perfilPersistido = resolverPerfil(catalogoPadrao, st.doc.estilo);
    const perfilInicial = perfilPersistido || catalogoPadrao[0];
    await prepararEstilosDoPerfil(perfilInicial);
    fixarPerfilNaTela(perfilInicial);
    if (!perfilPersistido) {
      diagnosticarPerfil({ modulo: 'perfil-documento', etapa: 'perfil-indisponivel', perfil: st.doc.estilo?.id || 'desconhecido' });
      avisoRapido('Este documento pede uma formatação que não está instalada. Selecione Artbook, TG ITA ou TCC UNIP para continuar.');
    }
    // Sem isso, a primeira paginação mediria com Arial/DejaVu e as páginas
    // sairiam com alturas erradas.
    await carregarFontes();
    limparCacheDeMedidas();
    atualizarBotaoLiteral();
    encaixar();
    listas.ligarArrasto();
    renderizar({ inspetor: true });
    // As famílias de matemática só entram na fila quando a primeira equação é
    // desenhada. Sem este segundo passe, uma equação medida com a fonte de
    // fallback ficaria com altura errada na paginação.
    await document.fonts.ready;
    limparCacheDeMedidas();
    renderizar();
    status('ok', 'ok', `${perfilInicial.nome} · ${st.doc.blocks.length} bloco(s)`);
    // Inicializar UI de persistência
    await inicializarPersistencia({
      getDoc, getCtx, carregar: carregarDocumento, preparar: prepararDocumento,
      garantirFiguras: garantirFigurasParaExportar,
      restaurar: !conviteColaboracao,
    });
    if (conviteColaboracao) {
      try { await entrarPeloConvite(); }
      catch (erro) { status('falha na sala', 'erro', (erro as Error).message || String(erro)); }
    }
    // Gestão de mídia: colar (Ctrl+V) e arrastar/soltar imagens
    inicializarMidia({
      area: elArea,
      st,
      renderizar,
      rolarAteBloco,
      guardarImagem,
      avisoRapido,
    });
  } catch (err) {
    mostrarErro(`Falha no boot: ${err && (err as Error).message || err}`);
  }
}());
