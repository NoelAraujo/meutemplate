// filepath: web/src/app/lista.ts
// ============================================================================
// A LISTA DE BLOCOS (barra lateral) E AS INTERAÇÕES NA FOLHA.
//
// O desenho das duas listas (fluxo e referências) com o clique de
// seleção/mover/duplicar/excluir, mais os cliques na folha: atalhos
// pré-textuais, ações de tabela e de prancha, foco numa célula e a escolha de
// célula a partir da barra lateral.
//
// Fábrica: precisa do redesenho, do agendador, da colaboração, das folhas e das
// imagens — e o inspetor chega por callback porque é criado DEPOIS desta seção
// no ponto de entrada.
// ============================================================================

import { elArea, elInspetor, elLista, elListaRefs, elPaginas } from './dom.ts';
import { escaparSeletor } from '../ui/seletores.mts';
import { estado } from './estado.ts';
import * as st from '../state.ts';
import { novaLinhaPrancha } from '../blocks/prancha.mts';
import type { LinhaPrancha } from '../blocks/prancha.mts';
import { criarEdicaoCronograma } from './cronograma.ts';
import { criarEdicaoLinhaDoTempo } from './linha-do-tempo.ts';
import { criarPainelLinhaDoTempo } from '../ui/linha-tempo-painel.ts';
import { executarAcaoDaTabela } from '../blocks/tabela.mts';
import { criarControlesTabela } from '../ui/tabela-controles.ts';
import { TIPO_BLOCO } from '../constants.ts';
import { normalizarAutores, adicionarAutor, removerAutor } from '../perfis/pretextuais-ita.mts';
import { noModoColaborativo } from '../cola/modo.ts';
import { confirmar } from '../ui/persistencia.mts';
import { registrarDiagnostico } from '../diagnostico.mts';
import { criarListasDeBlocos } from '../ui/listas.ts';
import { criarModosEstrutura } from '../ui/estrutura-modos.mts';
import { moverBlocoPara } from '../ui/mover-bloco.mts';
import { blocks } from '../blocks/registry.ts';
import { diagnosticarInsercao } from './diagnostico.ts';
import { celulaPranchaDe, definirCelulaPrancha, destacarNaFolha, destacarArrastoNaFolha, marcarCelulasPrancha, marcarSelecao, rolarAtePagina } from './selecao.ts';
import { referenciasCitadas } from '../exportar.ts';
import type { BlocoEstado } from '../state.ts';
import type { criarColaboracao } from './colaboracao.ts';
import type { criarFolhas } from './folhas.ts';
import type { criarImagens } from './imagens.ts';

/** O que a lista de blocos e as interações na folha precisam do orquestrador. */
export interface DepsDaLista {
  renderizar(opcoes?: { inspetor?: boolean; documentoTemporario?: BlocoEstado[] | null; seguir?: string | null }): boolean | undefined;
  agendar(): void;
  colaboracao: ReturnType<typeof criarColaboracao>;
  folhas: ReturnType<typeof criarFolhas>;
  imagens: ReturnType<typeof criarImagens>;
  desenharInspetor(): void;
  diagnosticarPerfil(evento: { modulo?: string; etapa?: string; perfil?: unknown; [x: string]: unknown }): void;
}

export function criarLista(deps: DepsDaLista) {
const listas = criarListasDeBlocos({
  elLista,
  elListaRefs,
  numeros: () => estado.tela.numeros,
  paginas: () => estado.tela.paginas,
  referenciasCitadas: () => referenciasCitadas(st.doc),
  celulaAtual: () => estado.celulaPrancha,
  redesenhar: (opts) => deps.renderizar(opts),
  previsualizarDocumento: (blocos, opts) => deps.renderizar({
    documentoTemporario: blocos as BlocoEstado[], seguir: opts?.seguir ?? null,
  }),
  destacar: (id) => destacarNaFolha(id),
  destacarArrasto: destacarArrastoNaFolha,
  irParaPagina: (numero) => rolarAtePagina(numero),
  selecionarCelula: (id, linha, tipo) => selecionarCelulaDaLinha(id, linha, tipo),
  aoMudarEstrutura: deps.colaboracao.publicarEstruturaColaborativa,
});

const modosEstrutura = criarModosEstrutura({
  elNav: document.getElementById('estrutura-nav'),
  elVista: document.getElementById('estrutura-vista'),
  elLista,
  numeros: () => estado.tela.numeros,
  paginas: () => estado.tela.paginas,
  selecionarBloco: (id) => {
    st.selecionar(id);
    definirCelulaPrancha(null);
    listas.atualizarSelecao();
    modosEstrutura.atualizarSelecao();
    deps.desenharInspetor();
    marcarSelecao();
    destacarNaFolha(id);
  },
  irParaPagina: (numero) => rolarAtePagina(numero),
});

const listasComModos = {
  ...listas,
  desenhar: () => {
    listas.desenhar();
    modosEstrutura.atualizar();
  },
  atualizarSelecao: () => {
    listas.atualizarSelecao();
    modosEstrutura.atualizarSelecao();
  },
};

/**
 * Escolhe uma célula a partir da BARRA LATERAL: seleciona a prancha e abre o
 * painel daquela célula — o mesmo estado que clicar nela na folha produz.
 */
function selecionarCelulaDaLinha(pranchaId: string | null | undefined, linhaId: string | null | undefined, tipo: string | null | undefined) {
  st.selecionar(pranchaId ?? null);
  definirCelulaPrancha(celulaPranchaDe(pranchaId, linhaId, tipo));
  // Selecionar não muda a composição. Trocar as folhas aqui interrompia a
  // rolagem e invalidava os nós que o navegador de páginas estava observando.
  listas.atualizarSelecao();
  deps.desenharInspetor();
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
    if (noModoColaborativo() && !estado.salaColaborativa?.editavel) return;
    const bloco = st.blocoPorId(acaoPretextual.dataset.id);
    if (!bloco || (bloco.tipo !== TIPO_BLOCO.PRETEXTUAIS_ITA && bloco.tipo !== TIPO_BLOCO.PRETEXTUAIS_UNIP)) return;
    const act = acaoPretextual.dataset.pretextualAct;
    if (act === 'adicionar-linha-lista') {
      const campo = acaoPretextual.dataset.campoLista;
      if (!['abreviaturas', 'siglas', 'simbolos', 'errata'].includes(campo!)) return;
      const atual = String(bloco.dados[campo!] || '').trimEnd();
      const linhasAtuais = atual ? atual.split(/\r?\n/u).length : 0;
      st.checkpoint();
      st.updateDados(bloco.id, campo!, `${atual}${atual ? '\n' : ''} — `);
      deps.colaboracao.publicarEstruturaColaborativa();
      deps.renderizar();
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
      deps.colaboracao.publicarEstruturaColaborativa();
      deps.diagnosticarPerfil({ modulo: 'pretextuais-ita', etapa: act,
        perfil: 'tg-ita', quantidadeAutores: seguintes.length });
      deps.renderizar({ inspetor: true });
      const novoIndice = act === 'adicionar-autor' ? seguintes.length - 1 : null;
      if (novoIndice != null) requestAnimationFrame(() => {
        elPaginas.querySelector<HTMLElement>(`.papel-pretextual-capa [data-campo="autores.${novoIndice}"]`)?.focus();
      });
      return;
    }

    if (act === 'adicionar-coorientador') {
      st.checkpoint();
      st.updateDados(bloco.id, 'temCoorientador', true);
      deps.colaboracao.publicarEstruturaColaborativa();
      deps.renderizar({ inspetor: true });
      requestAnimationFrame(() => {
        elPaginas.querySelector<HTMLElement>('.papel-pretextual-folha-de-rosto [data-campo="coorientador"]')?.focus();
      });
      return;
    }

    if (act === 'remover-coorientador') {
      st.checkpoint();
      st.updateDados(bloco.id, 'temCoorientador', false);
      st.updateDados(bloco.id, 'coorientador', '');
      deps.colaboracao.publicarEstruturaColaborativa();
      deps.renderizar({ inspetor: true });
      return;
    }

    if (act === 'desativar-errata') {
      registrarDiagnostico('pretextual', 'acao-ocultar-folha', { pagina: 'errata', blocoId: bloco.id });
      st.checkpoint();
      st.updateDados(bloco.id, 'temErrata', false);
      st.salvar();
      deps.colaboracao.publicarEstruturaColaborativa();
      deps.renderizar({ inspetor: true });
      return;
    }

    if (act === 'desativar-dedicatoria') {
      registrarDiagnostico('pretextual', 'acao-ocultar-folha', { pagina: 'dedicatoria', blocoId: bloco.id });
      st.checkpoint();
      st.updateDados(bloco.id, 'temDedicatoria', false);
      st.salvar();
      deps.colaboracao.publicarEstruturaColaborativa();
      deps.renderizar({ inspetor: true });
      return;
    }

    if (act === 'desativar-agradecimentos') {
      registrarDiagnostico('pretextual', 'acao-ocultar-folha', { pagina: 'agradecimentos', blocoId: bloco.id });
      st.checkpoint();
      st.updateDados(bloco.id, 'temAgradecimentos', false);
      st.salvar();
      deps.colaboracao.publicarEstruturaColaborativa();
      deps.renderizar({ inspetor: true });
      return;
    }

    if (act === 'desativar-epigrafe') {
      registrarDiagnostico('pretextual', 'acao-ocultar-folha', { pagina: 'epigrafe', blocoId: bloco.id });
      st.checkpoint();
      st.updateDados(bloco.id, 'temEpigrafe', false);
      st.salvar();
      deps.colaboracao.publicarEstruturaColaborativa();
      deps.renderizar({ inspetor: true });
      return;
    }
  }
  if ((e.target as Element).closest('[data-prancha-act], .prancha-opcoes, [data-tabela-act], [data-cronograma-act], [data-cronograma-periodo], .cronograma-ferramentas')) return;
  const alvo = (e.target as Element).closest<HTMLElement>('[data-id]');
  if (!alvo) return;
  // A célula da prancha é escolhida MESMO quando o clique cai num trecho
// editável (legenda, código): o painel da direita troca, mas as páginas NÃO
// são reconstruídas — isso mataria o cursor antes da primeira letra. Clique
// na imagem (não focável) também chega por aqui.
const celula = (e.target as Element).closest<HTMLElement>('[data-celula-tipo]');
  const nova = celula
    ? celulaPranchaDe(alvo.dataset.id, celula.dataset.celulaLinha, celula.dataset.celulaTipo)
    : null;
  if ((e.target as Element).closest('[data-campo]')) {
    // O `focusin` do editar.js já selecionou o bloco; aqui só troca a célula. Clicar de novo no
    // bloco já selecionado não passa por lá, e a lista pode ter sido rolada para longe.
    if (alvo.dataset.id) listas.revelarNaLista(alvo.dataset.id);
    if (definirCelulaPrancha(nova)) {
      marcarCelulasPrancha();
      deps.desenharInspetor();
    }
    return;
  }
  st.selecionar(alvo.dataset.id ?? null);
  // DEPOIS de selecionar o bloco: o realce de célula descarta a escolha cujo
  // bloco não é o selecionado, e é isso que mantém os dois em sincronia.
  definirCelulaPrancha(nova);
  const origem = e.target as Element;
  const figura = origem.closest<HTMLElement>('figure.figura, [data-celula-tipo="figura"]');
  if (figura && document.documentElement.hasAttribute('data-edicao-fluida')
      && !origem.closest('button, input, textarea, select, a, [contenteditable], [data-tex]')
      && (window.getSelection()?.isCollapsed ?? true)) {
    // Um caret antigo não deve voltar ao parágrafo no próximo redesenho.
    window.getSelection()?.removeAllRanges();
    figura.tabIndex = -1;
    figura.focus({ preventScroll: true });
  }
  // Selecionar não muda a composição das folhas; evita repaginar o livro inteiro.
  listas.atualizarSelecao();
  deps.desenharInspetor();
  marcarSelecao();
});

elInspetor.addEventListener('click', (e) => {
  const botao = (e.target as HTMLElement).closest<HTMLElement>('[data-pretextual-destacar]');
  if (!botao) return;
  const ativo = document.documentElement.dataset.pretextualDestaques !== 'todos';
  document.documentElement.dataset.pretextualDestaques = ativo ? 'todos' : 'pendentes';
  botao.setAttribute('aria-pressed', String(ativo));
  botao.textContent = ativo ? 'Ocultar realce adicional' : 'Realçar campos editáveis';
  deps.diagnosticarPerfil({ modulo: 'pretextuais-ita', etapa: 'realce-campos', perfil: 'tg-ita', ativo });
});

// A lista da Estrutura não mostra o bloco pré-textual: quem o remove é o painel dele.
elInspetor.addEventListener('click', async (e) => {
  if (!(e.target as HTMLElement).closest('[data-pretextual-remover]') || !st.selecao) return;
  if (noModoColaborativo() && !estado.salaColaborativa?.editavel) return;
  const alvo = st.selecao;
  // Apaga capa, resumo, listas e o que foi digitado nelas: pede confirmação.
  const ok = await confirmar({
    titulo: 'Remover as páginas pré-textuais?',
    texto: 'Capa, folha de rosto, resumo, listas e tudo o que foi preenchido nelas saem do documento. Dá para desfazer com Ctrl+Z.',
    botoes: [{ valor: false, rotulo: 'cancelar' }, { valor: true, rotulo: 'remover', principal: true }],
  });
  if (!ok || st.selecao !== alvo) return;
  st.removeBlock(alvo);
  deps.colaboracao.publicarEstruturaColaborativa();
  deps.renderizar({ inspetor: true });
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
  const nova = celulaPranchaDe(celula.dataset.id, celula.dataset.celulaLinha, celula.dataset.celulaTipo);
  if (!nova) return;
  queueMicrotask(() => {
    if (st.selecao !== nova.id || !definirCelulaPrancha(nova)) return;
    marcarCelulasPrancha();
    deps.desenharInspetor();
  });
});

function marcarCelulasTabela() {
  elPaginas.querySelectorAll('.tabela-celula-selecionada')
    .forEach((celula) => celula.classList.remove('tabela-celula-selecionada'));
  if (!estado.celulaTabela) return;
  const { id, linha, coluna } = estado.celulaTabela;
  if (st.selecao !== id) return;
  elPaginas.querySelector(`.tabela[data-id="${escaparSeletor(id)}"] [data-tabela-linha="${escaparSeletor(linha)}"][data-tabela-coluna="${escaparSeletor(coluna)}"]`)
    ?.classList.add('tabela-celula-selecionada');
}

elPaginas.addEventListener('focusin', (e) => {
  const celula = (e.target as HTMLElement).closest<HTMLElement>('[data-tabela-celula]');
  if (!celula) return;
  const id = celula.dataset.id;
  estado.celulaTabela = {
    id: id ?? null,
    linha: Number(celula.dataset.tabelaLinha),
    coluna: Number(celula.dataset.tabelaColuna),
  };
  // O editor seleciona o bloco no mesmo focusin, depois deste listener.
  queueMicrotask(marcarCelulasTabela);
});

criarEdicaoCronograma(elPaginas, () => deps.renderizar({ inspetor: true }));
criarEdicaoLinhaDoTempo(elPaginas, () => deps.renderizar({ inspetor: true }));
// A barra e a lista da linha do tempo vivem num card flutuante, fora da folha.
criarPainelLinhaDoTempo({
  paginas: elPaginas,
  area: elPaginas.closest<HTMLElement>('.area') ?? document.body,
});

function executarAcaoTabela(id: string | undefined, acao: string): void {
  if (noModoColaborativo() && !estado.salaColaborativa?.editavel) return;
  const bloco = st.blocoPorId(id);
  if (!bloco || bloco.tipo !== TIPO_BLOCO.TABELA) return;
  const selecionada = estado.celulaTabela && estado.celulaTabela.id === id
    && estado.celulaTabela.linha !== undefined && estado.celulaTabela.coluna !== undefined
    ? { linha: estado.celulaTabela.linha, coluna: estado.celulaTabela.coluna } : null;
  const resultado = executarAcaoDaTabela(bloco.dados.tabela, acao, selecionada);
  if (!resultado) return;
  st.checkpoint();
  st.updateDados(id ?? null, 'tabela', resultado.tabela);
  estado.celulaTabela = { id: id ?? null, ...resultado.celula };
  st.selecionar(id ?? null);
  deps.renderizar({ inspetor: true });
  const alvo = estado.celulaTabela!;
  elPaginas.querySelector<HTMLElement>(`.tabela[data-id="${escaparSeletor(id)}"] [data-tabela-linha="${escaparSeletor(alvo.linha)}"][data-tabela-coluna="${escaparSeletor(alvo.coluna)}"]`)?.focus({ preventScroll: true });
}

elPaginas.addEventListener('click', (e) => {
  const botao = (e.target as Element).closest<HTMLButtonElement>('[data-tabela-act]');
  if (!botao || botao.disabled) return;
  executarAcaoTabela(botao.closest<HTMLElement>('.tabela')?.dataset.id, botao.dataset.tabelaAct!);
});

criarControlesTabela({ paginas: elPaginas, area: elArea, aoExecutar: executarAcaoTabela });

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
  const linhas = b.dados.linhas as LinhaPrancha[];
  const indice = linhas.findIndex((linha) => linha.id === botao.dataset.linha);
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
    linhas[indice][acao === 'remover-figura' ? 'figura' : 'codigo'] = null;
    if (!linhas[indice].figura && !linhas[indice].codigo) linhas.splice(indice, 1);
  }
  for (const campo of ['linhas', 'mostrarTitulo', 'numero', 'titulo']) {
    st.updateDados(id ?? null, campo, b.dados[campo]);
  }
  st.selecionar(id ?? null);
  deps.renderizar({ inspetor: true });
});


// Celular: o bloco segurado e solto em outro ponto da folha (o gesto mora no
// ui/mobile-editor.mts, que não encosta no estado). UM passo do desfazer, como
// o arrasto da lista; o bloco movido fica selecionado.
elPaginas.addEventListener('artbook:mover-bloco', (e) => {
  const { id, alvo, depois } = (e as CustomEvent<{ id: string; alvo: string; depois: boolean }>).detail;
  if (noModoColaborativo() && !estado.salaColaborativa?.editavel) return;
  if (!blocoDoFluxo(id) || !blocoDoFluxo(alvo)) return;
  const novos = moverBlocoPara(st.doc.blocks, id, alvo, depois);
  if (!novos) return;
  st.aplicarBlocos(novos, { selecao: id });
  definirCelulaPrancha(null);
  deps.colaboracao.publicarEstruturaColaborativa();
  deps.renderizar({ inspetor: true });
});

/** Só os blocos que correm no fluxo do livro trocam de lugar pela folha. */
function blocoDoFluxo(id: string | undefined): boolean {
  const bloco = st.blocoPorId(id);
  if (!bloco || bloco.tipo === TIPO_BLOCO.PRETEXTUAIS_ITA || bloco.tipo === TIPO_BLOCO.PRETEXTUAIS_UNIP) return false;
  return !(blocks as Record<string, { foraDoFluxo?: boolean } | undefined>)[bloco.tipo]?.foraDoFluxo;
}

elPaginas.addEventListener('change', (e) => {
  const input = (e.target as Element).closest<HTMLInputElement>('[data-prancha-upload]');
  if (!input) return;
  const id = input.closest<HTMLElement>('.prancha-editor')?.dataset.id;
  if (id) deps.imagens.aoEscolherImagem(id, input.dataset.pranchaUpload!, input);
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
  deps.desenharInspetor();
  deps.agendar();
});

/**
 * Faz o bloco piscar na folha e rola até ele.
 *
 * É a sincronia pedida: clicar na lista da esquerda tem de chamar o olho para
 * o lugar certo do texto, mesmo que o bloco esteja em outra página ou fora da
 * tela. O realce de seleção (contorno mostarda) marca; a piscada avisa.
 */
function selecionarDoEditor(id: string | null | undefined) {
  if (id === undefined || st.selecao === id) return;
  st.selecionar(id);
  if (id === null) definirCelulaPrancha(null);
  else diagnosticarInsercao('selecao-na-folha', { id });
  listas.atualizarSelecao();
  deps.desenharInspetor();
  marcarSelecao();
}


  return {
    listas: listasComModos,
    marcarCelulasTabela,
    selecionarDoEditor,
  };
}
