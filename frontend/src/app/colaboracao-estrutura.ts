// filepath: web/src/app/colaboracao-estrutura.ts
// ============================================================================
// COLABORAÇÃO — estrutura compartilhada: inserir, mover e apêndices/anexos.
//
// O estado de UI e as pontas do orquestrador chegam pelo contexto; assim a
// publicação da ordem pode ser testada no Node com dois Y.Docs reais e um
// transporte simulado, sem importar o estado que lê `location`.
// ============================================================================

import { blocks } from '../blocks/registry.ts';
import { TIPO_BLOCO } from '../constants.ts';
import { ORIGEM_LOCAL } from '../cola/doc.ts';
import type { BlocoDocumento } from '../cola/doc.ts';
import { publicarEstrutura } from '../cola/estrutura.ts';
import { noModoColaborativo } from '../cola/modo.ts';
import { paragrafoInicialDeAnalise } from '../referencias/paragrafo-analise.mts';
import { esquemaPosTextual } from '../perfis/pos-textuais.mts';
import * as st from '../state.ts';
import { escaparSeletor } from '../ui/seletores.mts';
import type { DestinoPosTextual } from '../ui/inserter-inline.ts';
import type { DepsDaColaboracao } from './colaboracao-tipos.ts';

type EstadoDaColaboracao = typeof import('./estado.ts').estado;
type SalaDaEstrutura = NonNullable<EstadoDaColaboracao['salaColaborativa']>;

/** O marcador que o UNIP grava em `dados._posTextual` para achar apêndices/anexos. */
interface PosTextualMarcado {
  id?: string;
  campo?: string;
  grupo?: string;
  letra?: string;
  tipoElemento?: string;
  marcador?: boolean;
}

/** O mínimo que a estrutura lê do estado, do orquestrador e da folha. */
export interface ContextoDaEstrutura {
  estado: Pick<EstadoDaColaboracao, 'salaColaborativa'>;
  deps: Pick<DepsDaColaboracao, 'renderizar' | 'revelarBloco'>;
  elPaginas: Element;
}

/** Reproduz no Y.Doc alterações locais de ordem/quantidade dos blocos. */
export function publicarEstruturaNoDoc(
  sala: Pick<SalaDaEstrutura, 'editavel' | 'sessao'> | null | undefined,
  blocosLocais: readonly BlocoDocumento[],
): boolean {
  if (!sala?.editavel) return false;
  publicarEstrutura(sala.sessao!.doc, blocosLocais);
  return true;
}

/** A próxima letra (A -> B, Z -> AA), para o extra seguinte do perfil. */
export function proximaLetraPosTextual(atual: string): string {
  const chars = [...atual];
  let i = chars.length - 1;
  while (i >= 0 && chars[i] === 'Z') { chars[i] = 'A'; i -= 1; }
  if (i < 0) chars.unshift('A'); else chars[i] = String.fromCharCode(chars[i].charCodeAt(0) + 1);
  return chars.join('');
}

/** Primeira letra livre depois da primeira do esquema (A na UNIP, USP e ITA). */
export function letraLivrePosTextual(usadas: Iterable<string | undefined>, primeira: string): string {
  const usados = new Set(usadas);
  let letra = proximaLetraPosTextual(String(primeira).toLocaleUpperCase('pt-BR'));
  while (usados.has(letra)) letra = proximaLetraPosTextual(letra);
  return letra;
}

export function criarEstruturaColaborativa(contexto: ContextoDaEstrutura) {
  const { deps, elPaginas } = contexto;

  function publicarEstruturaColaborativa() {
    return publicarEstruturaNoDoc(contexto.estado.salaColaborativa, st.doc.blocks);
  }

  function inserirBlocoEstrutural(tipo: string, indice: number) {
    if (!contexto.estado.salaColaborativa?.editavel || !(blocks as Record<string, { defaults: Record<string, any> }>)[tipo]) return null;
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
    if (noModoColaborativo()) contexto.estado.salaColaborativa!.sessao!.doc.transact(inserir, ORIGEM_LOCAL);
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
    if (!['apendice', 'anexo'].includes(tipoElemento!) || (noModoColaborativo() && !contexto.estado.salaColaborativa?.editavel)) return;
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
      if (noModoColaborativo()) contexto.estado.salaColaborativa!.sessao!.doc.transact(ligar, ORIGEM_LOCAL);
      else ligar();
      deps.renderizar({ inspetor: true });
      revelar(`[data-pos-textual-grupo="${escaparSeletor(grupoDoEmbutido)}"]`);
      const titulo = elPaginas.querySelector(`[data-id="${escaparSeletor(idPre)}"][data-campo="${escaparSeletor(tituloDoEmbutido)}"]`);
      if (titulo) (titulo as HTMLElement).focus({ preventScroll: true });
      return;
    }

    // Os extras começam DEPOIS do primeiro elemento, que é o embutido no bloco
    // pré-textual (`esquema.primeira`: "A" na UNIP, na USP e no ITA).
    const letra = letraLivrePosTextual(marcadores.map((pos) => pos.letra), String(esquema.primeira));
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
    if (noModoColaborativo()) contexto.estado.salaColaborativa!.sessao!.doc.transact(criar, ORIGEM_LOCAL);
    else criar();
    deps.renderizar({ inspetor: true });
    revelar(`[data-id="${escaparSeletor(id)}"][data-nome]`);
    const titulo = elPaginas.querySelector(`[data-id="${escaparSeletor(id)}"][data-campo="titulo"]`);
    if (titulo) (titulo as HTMLElement).focus({ preventScroll: true });
  }

  function moverBlocoEstrutural(id: string, indice: number) {
    if (!contexto.estado.salaColaborativa?.editavel) return false;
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

  return {
    publicarEstruturaColaborativa,
    inserirBlocoEstrutural,
    inserirBlocoNoPosTextual,
    adicionarElementoPosTextual,
    moverBlocoEstrutural,
  };
}
