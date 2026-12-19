// filepath: web/src/app/colaboracao-hidratacao.ts
// ============================================================================
// COLABORAÇÃO — hidratação do estado local a partir do Y.Doc da sala.
// ============================================================================

import { Y } from '../../vendor/cola/cola.mjs';
import { TIPO_BLOCO } from '../constants.ts';
import { carregarPacoteCuda } from '../blocks/cuda-loader.mts';
import { limparCacheDeMedidas } from '../paginar.ts';
import * as st from '../state.ts';
import { ORIGEM_LOCAL, blocos as mapaBlocosCola, lerBlocks as lerBlocosCola, meta as metaCola } from '../cola/doc.ts';
import { valoresIguais } from '../cola/dados.ts';
import { catalogoPadrao, resolverPerfil, estiloDoPerfil } from '../perfis/documento.mts';
import { registrarDiagnostico } from '../diagnostico.mts';
import { estado } from './estado.ts';
import type { SessaoCola } from './estado.ts';
import { status } from './diagnostico.ts';
import { elInspetor } from './dom.ts';
import { atualizarStatusColaboracao } from './colaboracao-status.ts';
import type { DepsDaColaboracao } from './colaboracao-tipos.ts';

/** O Y.Doc guarda `coluna` ausente como `null`; o estado usa `undefined`. */
const blocosDaSala = (doc: Parameters<typeof lerBlocosCola>[0]) => lerBlocosCola(doc)
  .map(({ coluna, ...bloco }) => ({ ...bloco, coluna: coluna ?? undefined }));

export interface DependenciasHidratacao {
  deps: DepsDaColaboracao;
  atualizarCursoresRemotos(sessao: SessaoCola): void;
}

export function criarHidratacaoColaborativa({ deps, atualizarCursoresRemotos }: DependenciasHidratacao) {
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

  return { hidratarEstadoColaborativo };
}
