// filepath: web/src/app/colaboracao.ts
// ============================================================================
// COLABORAÇÃO EM TEMPO REAL — sala, awareness, cursores, undo compartilhado,
// canal de figuras P2P e a composição IME/acento.
//
// É a maior seção que vivia no `app.ts`. Virou fábrica porque depende de
// operações que são do orquestrador (redesenhar, revelar um bloco, avisar
// mudança de formatação) e o orquestrador depende dela — a injeção explícita é
// o que mantém o grafo de imports acíclico.
//
// O `apiColaboracaoTeste` continua sendo publicado em `window.__artbookCollab`:
// é a superfície que os testes de navegador dirigem.
// ============================================================================

import { blocks } from '../blocks/registry.ts';
import { limparCacheDeMedidas } from '../paginar.ts';
import * as st from '../state.ts';
import type { SelecaoLocal } from '../editar.ts';
import type { DestinoPosTextual } from '../ui/inserter-inline.ts';
import { TIPO_BLOCO } from '../constants.ts';
import { carregarPacoteCuda } from '../blocks/cuda-loader.mts';
import { paragrafoInicialDeAnalise } from '../referencias/paragrafo-analise.mts';
import { esquemaPosTextual } from '../perfis/pos-textuais.mts';
import { agendarAutoSalvar } from '../ui/persistencia.mts';
import type { BlocoEstado } from '../state.ts';
import { Y } from '../../vendor/cola/cola.mjs';
import { ORIGEM_LOCAL, inserirBloco as inserirBlocoCola, blocos as mapaBlocosCola, lerBlocks as lerBlocosCola, meta as metaCola, textoDe as textoCola, idsNaOrdem as idsNaOrdemCola } from '../cola/doc.ts';
import { entrarNaSala, sortearSala } from '../cola/sala.ts';
import { deltaDeTexto } from '../cola/ponte.mts';
import { publicarEstrutura } from '../cola/estrutura.ts';
import { publicarCampo, publicarColuna, valoresIguais } from '../cola/dados.ts';
import { definirModoColaborativo, noModoColaborativo } from '../cola/modo.ts';
import { criarCanalFiguras } from '../cola/figuras.ts';
import { catalogoPadrao, resolverPerfil, estiloDoPerfil } from '../perfis/documento.mts';
import type { PerfilDocumento } from '../perfis/documento.mts';
import { registrarDiagnostico } from '../diagnostico.mts';
import { estado } from './estado.ts';
import { diagnosticarInsercao, status } from './diagnostico.ts';
import type { SessaoCola } from './estado.ts';
import { $, elEstilo, elInspetor, elLista, elListaRefs, elPaginas, elPaleta } from './dom.ts';
import { escaparSeletor } from '../ui/seletores.mts';

/** Estado de uma composição IME em curso: o texto-base e as âncoras relativas
 *  que sobrevivem aos updates remotos recebidos durante a digitação. */
interface ComposicaoColaborativa {
  id: string;
  campo: string | undefined;
  base: string;
  remocaoOriginal: number;
  inicio: unknown;
  fim: unknown;
}

/** O marcador que o UNIP grava em `dados._posTextual` para achar apêndices/anexos. */
interface PosTextualMarcado {
  id?: string;
  campo?: string;
  grupo?: string;
  letra?: string;
  tipoElemento?: string;
  marcador?: boolean;
}

const URL_SINALIZADOR_CONFIGURADA = import.meta.env?.VITE_SINALIZADOR_WS_URL || '';

/**
 * Botão de menu obrigatório, pelo ID.
 *
 * Usa `getElementById` (e não o `$` de `app/dom.ts`) para não herdar o
 * `!` silencioso do helper nem a armadilha de import circular; se o botão
 * sumir numa refatoração, o erro nomeia o ID aqui em vez de estourar longe.
 */
function botaoDoMenu(id: string): HTMLButtonElement {
  const botao = document.getElementById(id);
  if (!botao) throw new Error(`colaboracao: botão #${id} não encontrado no editor.`);
  return botao as HTMLButtonElement;
}

/** O Y.Doc guarda `coluna` ausente como `null`; o estado usa `undefined`. */
const blocosDaSala = (doc: Parameters<typeof lerBlocosCola>[0]) => lerBlocosCola(doc)
  .map(({ coluna, ...bloco }) => ({ ...bloco, coluna: coluna ?? undefined }));

/** O que a colaboração precisa do ponto de entrada. */
export interface DepsDaColaboracao {
  renderizar(opcoes?: { inspetor?: boolean; documentoTemporario?: BlocoEstado[] | null; seguir?: string | null }): boolean | undefined;
  revelarBloco(el: Element): void;
  atualizarBotaoLiteral(): void;
  desenharInspetor(): void;
  diagnosticarPerfil(evento: { modulo?: string; etapa?: string; perfil?: unknown; [x: string]: unknown }): void;
  fixarPerfilNaTela(perfil: PerfilDocumento): void;
  prepararEstilosDoPerfil(perfil: PerfilDocumento): Promise<PerfilDocumento>;
  /** Falha visível para o usuário (o pacote opcional que não carregou, por ex.). */
  mostrarErro(mensagem: string): void;
}

export function criarColaboracao(deps: DepsDaColaboracao) {
function atualizarStatusColaboracao() {
  const indicador = $('#status-colaboracao');
  if (!indicador) return;
  const sessao = estado.salaColaborativa?.sessao;
  const ativo = noModoColaborativo();
  indicador.hidden = !ativo;
  if (!ativo) return;

  const pares = sessao?.pares() ?? 0;
  const abas = sessao?.abasLocais() ?? 0;
  const copiaPronta = !!estado.salaColaborativa?.copiaLocalPronta;
  const projetoPronto = !!estado.salaColaborativa?.hidratada;
  let rotulo = 'conectando';
  let texto = 'conectando · carregando cópia local';
  const limite = estado.salaColaborativa?.limiteParticipantes;
  if (limite) {
    rotulo = 'erro';
    texto = `sala cheia · limite ${limite}`;
  } else if (sessao && copiaPronta && !projetoPronto) {
    rotulo = 'aguardando';
    texto = `${pares} ${pares === 1 ? 'par' : 'pares'} · aguardando projeto`;
  } else if (sessao && copiaPronta && projetoPronto) {
    rotulo = 'pronto';
    texto = `${pares} ${pares === 1 ? 'par' : 'pares'} · cópia local pronta`;
  }
  indicador.dataset.estado = rotulo;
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
  estado.undoColaborativo?.destroy();
  // A raiz existe também numa sala vazia e inclui os futuros blocos e textos.
  const escopo = mapaBlocosCola(docCompartilhado);
  estado.undoColaborativo = new Y.UndoManager(escopo, {
    trackedOrigins: new Set([ORIGEM_LOCAL]),
    captureTimeout: 500,
});
  // Os botões Desfazer/Refazer da barra acompanham a pilha da sala.
  const avisar = () => document.dispatchEvent(new Event('artbook:historico'));
  estado.undoColaborativo.on('stack-item-added', avisar);
  estado.undoColaborativo.on('stack-item-popped', avisar);
  estado.undoColaborativo.on('stack-cleared', avisar);
  avisar();
}

async function hidratarEstadoColaborativo(sessao: SessaoCola) {
  const meta = metaCola(sessao.doc);
  if (meta.get('conteudoInicializado') !== true) return false;

  const estiloRemoto = (meta.get('estilo') as { id?: string; versao?: unknown } | undefined) || estiloDoPerfil(catalogoPadrao[0]);
  const perfil = resolverPerfil(catalogoPadrao, estiloRemoto) || catalogoPadrao[0];
  try {
    await deps.prepararEstilosDoPerfil(perfil);
  } catch (erro) {
    deps.diagnosticarPerfil({ modulo: 'perfil-documento', etapa: 'falha-estilo-remoto', perfil: perfil.id,
    mensagem: String((erro as { message?: string })?.message || erro).slice(0, 180) });
    return false;
  }
  if (estado.salaColaborativa?.sessao !== sessao) return false;
  const estiloAtualizado = (meta.get('estilo') as { id?: string; versao?: unknown } | undefined) || estiloDoPerfil(catalogoPadrao[0]);
  if (estiloAtualizado.id !== estiloRemoto.id || estiloAtualizado.versao !== estiloRemoto.versao) {
    return hidratarEstadoColaborativo(sessao);
  }

  if (!estado.salaColaborativa?.hidratada) {
    // A sala pode trazer um diagrama CUDA: o registry guarda só o stub, então o
    // renderer precisa chegar ANTES do primeiro desenho (senão a folha quebra).
    if (blocosDaSala(sessao.doc).some((bloco) => bloco.tipo === TIPO_BLOCO.DIAGRAMA_CUDA)) {
      try {
        await carregarPacoteCuda();
      } catch (erro) {
        deps.mostrarErro(`Não foi possível carregar o pacote CUDA: ${(erro as Error)?.message || erro}`);
        return false;
      }
    }
    st.carregarDocumento({
      blocks: blocosDaSala(sessao.doc),
      literal: !!meta.get('literal'),
      nocite: !!meta.get('nocite'),
      estilo: estiloDoPerfil(perfil),
    });
    deps.fixarPerfilNaTela(perfil);
    limparCacheDeMedidas();
    instalarDesfazerColaborativo(sessao.doc);
    estado.salaColaborativa!.hidratada = true;
    estado.salaColaborativa!.editavel = true;
    estado.editor?.atualizarLeitura();
    deps.atualizarBotaoLiteral();
    deps.renderizar({ inspetor: true });
    atualizarCursoresRemotos(sessao);
    status('sala colaborativa', 'ok', `Sala ${sessao.nome}; ${sessao.pares()} par(es) conectado(s).`);
    atualizarStatusColaboracao();
    return true;
  }

  const remotos = blocosDaSala(sessao.doc);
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
    deps.fixarPerfilNaTela(perfil);
    limparCacheDeMedidas();
    if (selecao && remotos.some((bloco) => bloco.id === selecao)) st.selecionar(selecao);
    instalarDesfazerColaborativo(sessao.doc);
    deps.renderizar({ inspetor: true });
    atualizarCursoresRemotos(sessao);
    return true;
  }

  let mudouTexto = false;
  let mudouSelecionado = false;
  const estiloMudou = st.doc.estilo?.id !== perfil.id || st.doc.estilo?.versao !== perfil.versao;
  if (estiloMudou) {
    st.definirEstilo(estiloDoPerfil(perfil), { semHistorico: true });
    deps.fixarPerfilNaTela(perfil);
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
  if (estiloMudou) deps.renderizar({ inspetor: true });
  else if (mudouTexto) {
    estado.editor?.redesenharRemoto();
    if (mudouSelecionado && !elInspetor.contains(document.activeElement)) deps.desenharInspetor();
  }
  atualizarCursoresRemotos(sessao);
  return mudouTexto || estiloMudou;
}

/** Reproduz no Y.Doc alterações locais de ordem/quantidade dos blocos. */
function publicarEstruturaColaborativa() {
  if (!estado.salaColaborativa?.editavel) return false;
  publicarEstrutura(estado.salaColaborativa.sessao!.doc, st.doc.blocks);
  return true;
}

function inserirBlocoEstrutural(tipo: string, indice: number) {
  if (!estado.salaColaborativa?.editavel || !(blocks as Record<string, { defaults: Record<string, any> }>)[tipo]) return null;
  const id = st.insertBlockAt(indice, tipo, structuredClone((blocks as Record<string, { defaults: Record<string, any> }>)[tipo].defaults));
  publicarEstruturaColaborativa();
  deps.renderizar({ inspetor: true });
  return id;
}

function inserirBlocoNoPosTextual(tipo: string | undefined, indice: number, destino: DestinoPosTextual | null | undefined, defaults: Record<string, any>) {
  if (!tipo || !destino || !['conteudoApendice', 'conteudoAnexo'].includes(destino.campo)
      || tipo === TIPO_BLOCO.REFERENCIA
      || tipo === TIPO_BLOCO.PRETEXTUAIS_ITA || tipo === TIPO_BLOCO.PRETEXTUAIS_UNIP
      || tipo === TIPO_BLOCO.PRETEXTUAIS_UNIFESP) return false;
  const estrutura = st.blocoPorId(destino.id);
  if (!estrutura || estrutura.tipo !== TIPO_BLOCO.PRETEXTUAIS_UNIP) return false;
  const posTextual = {
    id: estrutura.id,
    campo: destino.campo,
    grupo: destino.grupo || (destino.campo === 'conteudoApendice' ? '__apendice-unip' : '__anexo-unip'),
    letra: destino.letra || 'A',
    tipoElemento: destino.tipoElemento || (destino.campo === 'conteudoApendice' ? 'apendice' : 'anexo'),
  };
  let id;
  const inserir = () => {
    id = st.insertBlockAt({ indice, tipo, dados: structuredClone(defaults), semHistorico: true });
    const novo = st.blocoPorId(id);
    if (novo) novo.dados._posTextual = posTextual;
    const textoInicial = novo ? paragrafoInicialDeAnalise(tipo, String(novo.dados.etiqueta || '')) : null;
    if (textoInicial && id) {
      const paragrafoId = st.insertBlockAt({ indice, tipo: TIPO_BLOCO.PARAGRAFO,
        dados: { texto: textoInicial, _posTextual: posTextual }, semHistorico: true });
      const paragrafo = st.blocoPorId(paragrafoId);
      if (paragrafo) paragrafo.dados._posTextual = posTextual;
      st.selecionar(id);
    }
    if (noModoColaborativo()) publicarEstruturaColaborativa();
  };
  st.checkpoint();
  if (noModoColaborativo()) estado.salaColaborativa!.sessao!.doc.transact(inserir, ORIGEM_LOCAL);
  else inserir();
  deps.renderizar({ inspetor: true });
  const bloco = elPaginas.querySelector(`[data-id="${escaparSeletor(id)}"][data-nome]`);
  if (bloco) deps.revelarBloco(bloco);
  const campo = elPaginas.querySelector(`[data-id="${escaparSeletor(id)}"][data-campo][contenteditable="true"]`);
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

/**
 * Acrescenta um apêndice (ou um anexo) ao trabalho.
 *
 * O PRIMEIRO de cada tipo é o A — e o A não é um bloco novo: ele mora no bloco
 * pré-textual (`temApendice`/`tituloApendice`/`conteudoApendice`), que é a folha
 * que o perfil sabe imprimir. Criar um marcador aqui daria um "APÊNDICE B"
 * órfão: a letra B pressupõe um A que não existe, e `gerarPaginasPosTextuaisUnip`
 * ainda ESCONDE os extras enquanto o A não estiver ligado — o autor clicava em
 * "Novo apêndice" e recebia um B sem A nenhum. Por isso o primeiro clique LIGA
 * o A (e o título dele já fica editável na folha); do segundo em diante nasce um
 * marcador com a letra livre seguinte.
 *
 * Nos dois caminhos a folha nova entra na VISTA: ela nasce no fim do documento,
 * e sem rolar o autor clica e não vê nada acontecer.
 */
function adicionarElementoPosTextual(tipoElemento: string | undefined) {
  if (!['apendice', 'anexo'].includes(tipoElemento!) || (noModoColaborativo() && !estado.salaColaborativa?.editavel)) return;
  // Quem diz o bloco pré-textual, os grupos e a identificação do PRIMEIRO
  // elemento é o esquema do perfil (`perfis/pos-textuais.mts`) — a MESMA tabela
  // que a skill da IA e o validador leem. Antes isto era a UNIP escrita à mão, e
  // por isso o ITA (que usa o mesmo mecanismo) não tinha como entrar.
  const esquema = esquemaPosTextual(document.documentElement.dataset.perfilDocumento);
  if (!esquema || !esquema.marcador) return;
  const ehApendice = tipoElemento === 'apendice';
  const campo = ehApendice ? 'conteudoApendice' : 'conteudoAnexo';
  const ligado = ehApendice ? 'temApendice' : 'temAnexo';
  const tituloDoEmbutido = ehApendice ? 'tituloApendice' : 'tituloAnexo';
  const grupoDoEmbutido = ehApendice ? esquema.apendice : esquema.anexo;
  let pre = st.doc.blocks.find((b) => b.tipo === esquema.bloco);
  const marcadores = st.doc.blocks
    .map((b) => b.dados?._posTextual as PosTextualMarcado | undefined)
    .filter((pos): pos is PosTextualMarcado => !!pos?.marcador && pos.tipoElemento === tipoElemento);
  const ehPrimeiro = pre?.dados?.[ligado] !== true && !marcadores.length;
  /** Cria o bloco pré-textual se o documento ainda não tiver um. */
  const garantirPretextual = (): void => {
    if (pre) return;
    const preId = st.insertBlockAt({ indice: 0, tipo: esquema.bloco,
      dados: structuredClone((blocks as Record<string, { defaults: Record<string, any> }>)[esquema.bloco].defaults), semHistorico: true });
    pre = st.blocoPorId(preId) ?? undefined;
  };
  /** Traz para a vista a folha que acabou de nascer (o alvo pode não existir
   *  num documento ainda sem conteúdo — aí não há folha para mostrar).
   *
   *  Revela o PAPEL inteiro, e não o cabeçalho: revelando só o título, a conta
   *  do `revelarBloco` encosta o título na borda de baixo da vista e o corpo da
   *  página fica fora dela — o autor vê que algo aconteceu, mas não o apêndice. */
  const revelar = (seletor: string): void => {
    const folha = elPaginas.querySelector<HTMLElement>(seletor);
    const alvo = folha?.closest<HTMLElement>('.papel') ?? folha;
    if (alvo) deps.revelarBloco(alvo);
  };

  st.checkpoint();
  if (ehPrimeiro) {
    let idPre = '';
    const ligar = () => {
      garantirPretextual();
      idPre = pre!.id;
      st.updateDados(idPre, ligado, true);
      if (noModoColaborativo()) publicarEstruturaColaborativa();
    };
    if (noModoColaborativo()) estado.salaColaborativa!.sessao!.doc.transact(ligar, ORIGEM_LOCAL);
    else ligar();
    deps.renderizar({ inspetor: true });
    revelar(`[data-pos-textual-grupo="${escaparSeletor(grupoDoEmbutido)}"]`);
    const titulo = elPaginas.querySelector(`[data-id="${escaparSeletor(idPre)}"][data-campo="${escaparSeletor(tituloDoEmbutido)}"]`);
    if (titulo) (titulo as HTMLElement).focus({ preventScroll: true });
    return;
  }

  /** A próxima letra (A -> B, Z -> AA), para o extra seguinte do perfil. */
  const proxima = (atual: string): string => {
    const chars = [...atual];
    let i = chars.length - 1;
    while (i >= 0 && chars[i] === 'Z') { chars[i] = 'A'; i -= 1; }
    if (i < 0) chars.unshift('A'); else chars[i] = String.fromCharCode(chars[i].charCodeAt(0) + 1);
    return chars.join('');
  };
  // Os extras começam DEPOIS do primeiro elemento, que é o embutido no bloco
  // pré-textual (`esquema.primeira`: "A" na UNIP, na USP e no ITA).
  const usados = new Set(marcadores.map((pos) => pos.letra));
  let letra = proxima(String(esquema.primeira).toLocaleUpperCase('pt-BR'));
  while (usados.has(letra)) letra = proxima(letra);
  let id;
  const criar = () => {
    garantirPretextual();
    id = st.insertBlockAt({ indice: st.doc.blocks.length, tipo: TIPO_BLOCO.CAPITULO,
    dados: { ...structuredClone((blocks as Record<string, { defaults: Record<string, any> }>)[TIPO_BLOCO.CAPITULO]?.defaults || {}),
        titulo: `Título do ${tipoElemento}` }, semHistorico: true });
    const marcador = st.blocoPorId(id);
    if (marcador) marcador.dados._posTextual = {
    id: pre!.id, campo, grupo: id, letra, tipoElemento, marcador: true,
};
    st.updateDados(pre!.id, ligado, true);
    if (noModoColaborativo()) publicarEstruturaColaborativa();
  };
  if (noModoColaborativo()) estado.salaColaborativa!.sessao!.doc.transact(criar, ORIGEM_LOCAL);
  else criar();
  deps.renderizar({ inspetor: true });
  revelar(`[data-id="${escaparSeletor(id)}"][data-nome]`);
  const titulo = elPaginas.querySelector(`[data-id="${escaparSeletor(id)}"][data-campo="titulo"]`);
  if (titulo) (titulo as HTMLElement).focus({ preventScroll: true });
}

function moverBlocoEstrutural(id: string, indice: number) {
  if (!estado.salaColaborativa?.editavel) return false;
  const atual = st.doc.blocks.findIndex((bloco) => bloco.id === id);
  if (atual < 0) return false;
  const destino = Math.max(0, Math.min(Math.trunc(indice), st.doc.blocks.length - 1));
  if (atual !== destino) {
    st.checkpoint();
    const [bloco] = st.doc.blocks.splice(atual, 1);
    st.doc.blocks.splice(destino, 0, bloco);
  }
  publicarEstruturaColaborativa();
  deps.renderizar({ inspetor: true });
  return true;
}

function publicarAlteracaoLocal(bloco: BlocoEstado, campo: string, escopo = 'dados') {
  if (!estado.salaColaborativa?.editavel) return 0;
  const doc = estado.salaColaborativa.sessao!.doc;
  const operacoes = escopo === 'bloco' ? publicarColuna(doc, bloco) : publicarCampo(doc, bloco, campo);
  if (textoCola(doc, bloco.id, campo)) estado.atualizacoesTextoColaborativo += operacoes;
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
  const sessao = estado.salaColaborativa?.sessao;
  const editavel = !!estado.salaColaborativa?.editavel;
  estado.diagnosticoCursorPublicacao = { cursor, editavel, motivo: null };
  if (!editavel || !cursor) {
    estado.diagnosticoCursorPublicacao.motivo = !editavel ? 'sala-nao-editavel' : 'selecao-fora-do-campo';
    sessao?.provider.awareness.setLocalStateField('cursor', null);
    return;
  }
  const texto = textoCola(sessao!.doc, cursor.id!, cursor.campo);
  if (!texto) {
    estado.diagnosticoCursorPublicacao.motivo = 'texto-colaborativo-ausente';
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
  estado.diagnosticoCursorPublicacao = { ...estado.diagnosticoCursorPublicacao, motivo: 'publicado', tamanhoTexto: texto.length };
}

function atualizarCursoresRemotos(sessao: SessaoCola) {
  if (estado.salaColaborativa?.sessao !== sessao) return;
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
  estado.editor?.mostrarCursoresRemotos(cursores);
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
  if (!estado.salaColaborativa?.editavel) return null;
  const ytext = textoCola(estado.salaColaborativa.sessao!.doc, id, campo);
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

/** O editor devolve o token opaco que `iniciarComposicaoColaborativa` criou. */
function ehComposicaoColaborativa(valor: unknown): valor is ComposicaoColaborativa {
  return typeof valor === 'object' && valor !== null
    && 'id' in valor && 'campo' in valor && 'base' in valor && 'remocaoOriginal' in valor;
}

function finalizarComposicaoColaborativa(composicao: unknown, id: string, campo: string | undefined, valor: string) {
  if (!ehComposicaoColaborativa(composicao)) return false;
  if (!estado.salaColaborativa?.editavel || composicao.id !== id || composicao.campo !== campo) return false;
  const sessao = estado.salaColaborativa.sessao!;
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
  estado.atualizacoesTextoColaborativo += Number(fim.index > inicio.index) + Number(delta.inserir.length > 0);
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
    const canal = estado.salaColaborativa?.canalFiguras;
    if (!canal) return;
    for (const [hash] of evento.figuras || []) {
      canal.solicitarFigura(hash).catch((erro: Error) => registrarDiagnostico('cola-figuras', 'falha-pedido', {
        hash, mensagem: String(erro?.message || erro).slice(0, 180),
      }));
    }
    return;
  }
  if (evento.tipo === 'local' || evento.tipo === 'recebida') {
    estado.figurasP2P.definir(evento.hash, evento.blob);
    registrarDiagnostico('cola-figuras', evento.tipo === 'local' ? 'figura-local-pronta' : 'figura-recebida', {
      hash: evento.hash, bytes: evento.blob?.size, mime: evento.blob?.type,
    });
    deps.renderizar({ inspetor: true });
  }
}

async function iniciarSala({ sala, projetoId, urlSinalizacao, criar = false, iceServers = [] }: { sala?: string | null; projetoId: string; urlSinalizacao?: string | null; criar?: boolean; iceServers?: readonly RTCIceServer[] }) {
  if (estado.salaColaborativa?.sessao) await sairDaSala();
  definirModoColaborativo(true);
  estado.salaColaborativa = {
    editavel: false, hidratada: false, copiaLocalPronta: false,
    criar, sessao: null, aoUpdate: null,
  };
  estado.editor?.atualizarLeitura();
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
        if (!estado.salaColaborativa) return;
        estado.salaColaborativa.limiteParticipantes = maximum;
        estado.salaColaborativa.editavel = false;
        estado.editor?.atualizarLeitura();
        atualizarStatusColaboracao();
        atualizarBotoesSala();
        status('sala cheia', 'erro', `A sala já atingiu o limite de ${maximum} participantes.`);
      },
    });
    estado.salaColaborativa.sessao = sessao;
    window.dispatchEvent(new CustomEvent('artbook:sala-voz', { detail: {
      ativa: true,
      topico: sessao.topico,
      peerId: crypto.randomUUID(),
      urlSinalizacao: sessao.urlSinalizacao,
      iceServers: sessao.iceServers,
      nome: sessao.provider.awareness.getLocalState()?.usuario?.nome || 'Editor',
    } }));
    estado.salaColaborativa.aoAwareness = () => atualizarCursoresRemotos(sessao);
    sessao.provider.awareness.on('change', estado.salaColaborativa.aoAwareness);
    estado.salaColaborativa.convite = new URL(location.href).href;
    estado.salaColaborativa.canalFiguras = criarCanalFiguras({
      doc: sessao.doc, sala: sessao.nome, urlSinalizacao: sessao.urlSinalizacao,
      aoAtualizar: atualizarCanalFiguras,
    });
    for (const [hash] of estado.salaColaborativa.canalFiguras.referencias.entries()) {
      estado.salaColaborativa.canalFiguras.solicitarFigura(hash).catch((erro: Error) => registrarDiagnostico('cola-figuras', 'falha-pedido-inicial', {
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
    estado.salaColaborativa.copiaLocalPronta = true;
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
    estado.salaColaborativa.aoUpdate = aoUpdate;
    sessao.doc.on('update', aoUpdate);
    if (!await hidratarEstadoColaborativo(sessao)) {
      estado.salaColaborativa.editavel = false;
      estado.editor?.atualizarLeitura();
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
    await sairDaSala({ limparUrl: !estado.conviteColaboracao && !criar });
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

async function configuracaoTempoReal(): Promise<{ urlSinalizacao: string; iceServers: readonly RTCIceServer[] }> {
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
  let iceServers: readonly RTCIceServer[] = [];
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
  estado.salaColaborativa!.convite = compartilhavel.href;
  registrarDiagnostico('cola', 'sala-criada', { sala: sessao.nome, link: compartilhavel.href });
  return { sala: sessao.nome, link: compartilhavel.href };
}

async function entrarPeloConvite() {
  const urlSinalizacao = estado.parametrosColaboracao.get('sinalizacao');
  const projetoId = estado.parametrosColaboracao.get('projeto');
  registrarDiagnostico('cola', 'lendo-convite', {
    sala: estado.conviteColaboracao,
    projetoId,
    urlSinalizacao,
  });
  if (!urlSinalizacao || !projetoId) throw new Error('O link da sala está incompleto (faltam parâmetros na URL).');
  const { iceServers } = await configuracaoTempoReal();
  return iniciarSala({
    sala: estado.conviteColaboracao,
    projetoId,
    urlSinalizacao,
    criar: false,
    iceServers,
  });
}

async function sairDaSala({ limparUrl = true } = {}) {
  const atual = estado.salaColaborativa;
  if (!atual) return;
  window.dispatchEvent(new CustomEvent('artbook:sala-voz', { detail: { ativa: false } }));
  await atual.canalFiguras?.fechar();
  if (atual.sessao) {
    if (atual.aoAwareness) atual.sessao.provider.awareness.off('change', atual.aoAwareness);
    if (atual.aoUpdate) atual.sessao.doc.off('update', atual.aoUpdate);
    await atual.sessao.sair();
  }
  estado.editor?.mostrarCursoresRemotos([]);
  estado.undoColaborativo?.destroy();
  estado.undoColaborativo = null;
  document.dispatchEvent(new Event('artbook:historico'));
  estado.salaColaborativa = null;
  atualizarBotoesSala();
  definirModoColaborativo(false);
  atualizarStatusColaboracao();
  st.carregarDocumento({
    blocks: structuredClone(st.doc.blocks), literal: st.doc.literal, nocite: st.doc.nocite,
  });
  st.salvar();
  estado.editor?.atualizarLeitura();
  if (limparUrl) {
    const url = new URL(location.href);
    if (url.searchParams.has('cola')) {
      ['cola', 'projeto', 'sinalizacao'].forEach((chave) => url.searchParams.delete(chave));
      history.replaceState(null, '', url);
    }
  }
  deps.renderizar({ inspetor: true });
  agendarAutoSalvar();
  status('modo local', 'ok', 'A sala foi encerrada.');
}

const apiColaboracaoTeste = {
    criarSala: criarSalaColaborativa,
    entrarNaSala: entrarPeloConvite,
    sairDaSala,
    estado: () => ({
        ativo: noModoColaborativo(),
        editavel: !!estado.salaColaborativa?.editavel,
        diagnosticoSelecaoLocal: estado.editor?.diagnosticoSelecaoLocal() ?? null,
        diagnosticoCursorPublicacao: estado.diagnosticoCursorPublicacao,
        sala: estado.salaColaborativa?.sessao?.nome ?? null,
        pares: estado.salaColaborativa?.sessao?.pares() ?? 0,
        awareness: estado.salaColaborativa?.sessao
            ? [...estado.salaColaborativa.sessao.provider.awareness.getStates()].map(([clientId, estado]) => ({
                clientId, usuario: estado.usuario || null, cursor: estado.cursor || null,
            })) : [],
        paresFiguras: estado.salaColaborativa?.canalFiguras?.conexoes() ?? 0,
        limiteParticipantes: estado.salaColaborativa?.limiteParticipantes ?? null,
        hashesFiguras: estado.salaColaborativa?.canalFiguras
            ? [...estado.salaColaborativa.canalFiguras.referencias.keys()] : [],
        atualizacoesTexto: estado.atualizacoesTextoColaborativo,
    }),
    metricas: async () => {
        const sessao = estado.salaColaborativa?.sessao;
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
        const texto = estado.salaColaborativa?.sessao
            ? textoCola(estado.salaColaborativa.sessao.doc, id, 'texto')
            : null;
        if (!texto)
            return null;
        if (!estado.identidadesTextoColaborativo.has(texto)) {
            estado.identidadesTextoColaborativo.set(texto, estado.proximaIdentidadeTexto++);
        }
        return estado.identidadesTextoColaborativo.get(texto);
    },
    textoCompartilhado: (id: string) => estado.salaColaborativa?.sessao
        ? textoCola(estado.salaColaborativa.sessao.doc, id, 'texto')?.toString() ?? null
        : null,
    textoLocal: (id: string) => String(st.blocoPorId(id)?.dados?.texto ?? ''),
    desconectar: () => estado.salaColaborativa?.sessao?.desconectar(),
    reconectar: () => estado.salaColaborativa?.sessao?.reconectar(),
    // Ferramentas focadas para validar operações estruturais entre editores.
    inserirBloco: inserirBlocoEstrutural,
    moverBloco: moverBlocoEstrutural,
    ordem: () => estado.salaColaborativa?.sessao
        ? idsNaOrdemCola(estado.salaColaborativa.sessao.doc)
        : st.doc.blocks.map((bloco) => bloco.id),
    ordemLocal: () => st.doc.blocks.map((bloco) => bloco.id),
};
window.__artbookCollab = apiColaboracaoTeste;

let controlesDaFolhaBloqueados = false;

function atualizarBotoesSala() {
  const colaborar = $('#colaborar');
  const sair = $('#sair-colaboracao');
  const compartilharFigura = $('#adicionar-figura-colaborativa');
  if (!colaborar || !sair) return;
  const ativo = !!estado.salaColaborativa?.sessao;
  // O rótulo mora num <span> PRÓPRIO: escrever no botão apagaria o ícone que o
  // shell Svelte desenhou — era o defeito de "Criar sala de colaboração" virar
  // uma coluna de uma palavra por linha (ver svelte/src/menus/menus-da-barra.ts).
  const rotuloColaborar = colaborar.querySelector<HTMLElement>('.barra-menu-rotulo') ?? colaborar;
  rotuloColaborar.textContent = ativo ? 'Copiar convite' : 'Criar sala de colaboração';
  sair.hidden = !ativo;
  if (compartilharFigura) {
    compartilharFigura.hidden = !ativo;
    (compartilharFigura as HTMLButtonElement).disabled = !estado.salaColaborativa?.editavel
    || !estado.salaColaborativa?.canalFiguras || !!estado.salaColaborativa?.limiteParticipantes;
  }
  const bloqueado = noModoColaborativo();
  botaoDoMenu('projeto-chip').disabled = bloqueado;
  botaoDoMenu('salvar-menu').disabled = bloqueado;
  botaoDoMenu('literal').disabled = bloqueado;
  botaoDoMenu('exemplo').disabled = bloqueado;
  botaoDoMenu('exemplo-atividades').disabled = bloqueado;
  botaoDoMenu('limpar').disabled = bloqueado;
  const estruturalBloqueado = bloqueado && !estado.salaColaborativa?.editavel;
  if (elPaleta.inert !== estruturalBloqueado) {
    diagnosticarInsercao('bloqueio-paleta-alterado', { bloqueada: estruturalBloqueado });
  }
  elPaleta.inert = estruturalBloqueado;
  if (elEstilo) elEstilo.disabled = bloqueado && !estado.salaColaborativa?.editavel;
  elLista.inert = estruturalBloqueado;
  elListaRefs.inert = estruturalBloqueado;
  elInspetor.inert = estruturalBloqueado;
  // Só há o que mexer nos controles da folha enquanto estão (ou acabaram de
  // estar) bloqueados: o laço passava por todos eles a cada desenho, à toa. Um
  // controle novo guarda o `disabled` de origem na primeira vez que o bloqueio o alcança.
  if (estruturalBloqueado || controlesDaFolhaBloqueados) {
    elPaginas.querySelectorAll('button, input, select, textarea').forEach((el) => {
      if ((el as HTMLButtonElement).dataset.disabledRegra === undefined) (el as HTMLButtonElement).dataset.disabledRegra = String((el as HTMLButtonElement).disabled);
      (el as HTMLButtonElement).disabled = estruturalBloqueado || (el as HTMLButtonElement).dataset.disabledRegra === 'true';
    });
    controlesDaFolhaBloqueados = estruturalBloqueado;
  }
  atualizarStatusColaboracao();
}
  return {
    atualizarStatusColaboracao,
    docCompartilhado: () => estado.salaColaborativa?.sessao?.doc ?? null,
    publicarEstruturaColaborativa,
    inserirBlocoEstrutural,
    inserirBlocoNoPosTextual,
    adicionarElementoPosTextual,
    moverBlocoEstrutural,
    publicarAlteracaoLocal,
    publicarCursorColaborativo,
    iniciarComposicaoColaborativa,
    finalizarComposicaoColaborativa,
    iniciarSala,
    criarSalaColaborativa,
    conviteParaCompartilhar,
    entrarPeloConvite,
    sairDaSala,
    atualizarBotoesSala,
  };
}
