// filepath: web/src/app/colaboracao.ts
// ============================================================================
// COLABORAÇÃO EM TEMPO REAL — fiação dos módulos extraídos.
//
// A sala WebRTC vive em `colaboracao-sala.ts`; awareness/cursores em
// `colaboracao-awareness.ts`; composição IME em `colaboracao-ime.ts`;
// estrutura (inserir/mover/apêndices) em `colaboracao-estrutura.ts`;
// hidratação em `colaboracao-hidratacao.ts`; status e botões nos seus
// módulos; e a API de teste em `colaboracao-api.ts`, único lugar que publica
// `window.__artbookCollab`.
//
// Este arquivo continua sendo a fábrica que o orquestrador chama: a injeção
// explícita de `deps` mantém o grafo de imports acíclico.
// ============================================================================

import type { BlocoEstado } from '../state.ts';
import { estado } from './estado.ts';
import { publicarCampo, publicarColuna } from '../cola/dados.ts';
import { textoDe as textoCola } from '../cola/doc.ts';
import { registrarDiagnostico } from '../diagnostico.mts';
import { elPaginas } from './dom.ts';
import { atualizarStatusColaboracao } from './colaboracao-status.ts';
import { criarBotoesDaSala } from './colaboracao-botoes.ts';
import { criarAwarenessColaborativa } from './colaboracao-awareness.ts';
import { criarImeColaborativo } from './colaboracao-ime.ts';
import { criarEstruturaColaborativa } from './colaboracao-estrutura.ts';
import { criarHidratacaoColaborativa } from './colaboracao-hidratacao.ts';
import { criarSalaColaborativa } from './colaboracao-sala.ts';
import { criarApiColaboracaoTeste, publicarApiColaboracaoTeste } from './colaboracao-api.ts';
import type { DepsDaColaboracao } from './colaboracao-tipos.ts';

export type { DepsDaColaboracao } from './colaboracao-tipos.ts';

export function criarColaboracao(deps: DepsDaColaboracao) {
  const awareness = criarAwarenessColaborativa(estado);
  const hidratacao = criarHidratacaoColaborativa({
    deps,
    atualizarCursoresRemotos: awareness.atualizarCursoresRemotos,
  });
  const ime = criarImeColaborativo(estado, {
    hidratarEstadoColaborativo: hidratacao.hidratarEstadoColaborativo,
  });
  const estrutura = criarEstruturaColaborativa({ estado, deps, elPaginas });
  const botoes = criarBotoesDaSala();
  const sala = criarSalaColaborativa({
    deps,
    hidratarEstadoColaborativo: hidratacao.hidratarEstadoColaborativo,
    atualizarCursoresRemotos: awareness.atualizarCursoresRemotos,
    atualizarBotoesSala: botoes.atualizarBotoesSala,
  });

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

  const apiColaboracaoTeste = criarApiColaboracaoTeste(estado, {
    criarSalaColaborativa: sala.criarSalaColaborativa,
    entrarPeloConvite: sala.entrarPeloConvite,
    sairDaSala: sala.sairDaSala,
    inserirBlocoEstrutural: estrutura.inserirBlocoEstrutural,
    moverBlocoEstrutural: estrutura.moverBlocoEstrutural,
  });
  publicarApiColaboracaoTeste(apiColaboracaoTeste);

  return {
    atualizarStatusColaboracao,
    docCompartilhado: () => estado.salaColaborativa?.sessao?.doc ?? null,
    publicarEstruturaColaborativa: estrutura.publicarEstruturaColaborativa,
    inserirBlocoEstrutural: estrutura.inserirBlocoEstrutural,
    inserirBlocoNoPosTextual: estrutura.inserirBlocoNoPosTextual,
    adicionarElementoPosTextual: estrutura.adicionarElementoPosTextual,
    moverBlocoEstrutural: estrutura.moverBlocoEstrutural,
    publicarAlteracaoLocal,
    publicarCursorColaborativo: awareness.publicarCursorColaborativo,
    iniciarComposicaoColaborativa: ime.iniciarComposicaoColaborativa,
    finalizarComposicaoColaborativa: ime.finalizarComposicaoColaborativa,
    iniciarSala: sala.iniciarSala,
    criarSalaColaborativa: sala.criarSalaColaborativa,
    conviteParaCompartilhar: sala.conviteParaCompartilhar,
    entrarPeloConvite: sala.entrarPeloConvite,
    sairDaSala: sala.sairDaSala,
    atualizarBotoesSala: botoes.atualizarBotoesSala,
  };
}
