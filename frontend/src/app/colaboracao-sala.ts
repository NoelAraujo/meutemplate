// filepath: web/src/app/colaboracao-sala.ts
// ============================================================================
// COLABORAÇÃO — ciclo de vida da sala: criar, entrar, convite e sair.
//
// Mantém a mesma ordem de renderizar/status/diagnóstico do código original;
// a hidratação e a atualização de cursores chegam por injeção para o módulo
// não importar de volta a fiação do `colaboracao.ts`.
// ============================================================================

import * as st from '../state.ts';
import { ORIGEM_LOCAL, inserirBloco as inserirBlocoCola, meta as metaCola } from '../cola/doc.ts';
import { entrarNaSala, sortearSala } from '../cola/sala.ts';
import { definirModoColaborativo, noModoColaborativo } from '../cola/modo.ts';
import { criarCanalFiguras } from '../cola/figuras.ts';
import { catalogoPadrao, resolverPerfil, estiloDoPerfil } from '../perfis/documento.mts';
import { registrarDiagnostico } from '../diagnostico.mts';
import { estado } from './estado.ts';
import type { SessaoCola } from './estado.ts';
import { status } from './diagnostico.ts';
import { agendarAutoSalvar } from '../ui/persistencia.mts';
import { atualizarStatusColaboracao } from './colaboracao-status.ts';
import type { DepsDaColaboracao } from './colaboracao-tipos.ts';

const URL_SINALIZADOR_CONFIGURADA = import.meta.env?.VITE_SINALIZADOR_WS_URL || '';

/** Evento entregue pelo canal de figuras P2P (diagnóstico e referências). */
interface EventoDaColaboracao {
  tipo: string;
  [campo: string]: any;
}

export interface DependenciasSala {
  deps: DepsDaColaboracao;
  hidratarEstadoColaborativo(sessao: SessaoCola): Promise<boolean>;
  atualizarCursoresRemotos(sessao: SessaoCola): void;
  atualizarBotoesSala(): void;
}

export function criarSalaColaborativa({
  deps, hidratarEstadoColaborativo, atualizarCursoresRemotos, atualizarBotoesSala,
}: DependenciasSala) {

  function atualizarCanalFiguras(evento: EventoDaColaboracao) {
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

  function identidadeColaborativa() {
    const bytes = crypto.getRandomValues(new Uint32Array(1));
    const valor = bytes[0];
    return {
      nome: `Editor ${valor.toString(36).slice(-4).toUpperCase()}`,
      cor: `hsl(${valor % 360} 72% 40%)`,
    };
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

  return { iniciarSala, criarSalaColaborativa, conviteParaCompartilhar, entrarPeloConvite, sairDaSala };
}
