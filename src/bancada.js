// filepath: web/src/bancada.js
// ============================================================================
// BANCADA (ligação) — põe o estado de `bancada.mjs` na tela.
//
// Três controles, nada mais:
//   #tema            botão da barra: claro <-> escuro (Bancada escura)
//   #recolher-painel botão no título do painel direito: recolhe para o trilho
//   #abrir-painel    botão do trilho: devolve o painel
//
// O trilho mostra o bloco selecionado. Quem diz qual é o bloco é a lista da
// esquerda (`#lista-blocos`), e é ela que este módulo observa — assim nada aqui
// precisa conhecer o paginador nem o inspetor.
//
// Este arquivo NÃO é importado pelo app.js de propósito: a bancada é
// independente do documento. `index.html` carrega os dois módulos.
// ============================================================================

import {
  CHAVE_BANCADA,
  atributosDaBancada,
  alternarPainel,
  alternarRevista,
  alternarTema,
  letraDoBloco,
  normalizarBancada,
  painelRecolhido,
  revistaLigada,
  temaEscuro,
} from './bancada.mjs';

const $ = (seletor) => document.querySelector(seletor);

const elRaiz = document.documentElement;
const elTema = $('#tema');
const elRevista = $('#revista');
const elRecolher = $('#recolher-painel');
const elAbrir = $('#abrir-painel');
const elMarca = $('#trilho-marca');
const elRotulo = $('#trilho-rotulo');
const elLista = $('#lista-blocos');

/** Estado da bancada. Só `aplicar()` troca de valor. */
let estado = normalizarBancada(lerSalvo());

function lerSalvo() {
  try {
    return localStorage.getItem(CHAVE_BANCADA);
  } catch {
    return null;   // modo privado: sem persistência, e sem quebrar o boot
  }
}

function salvar() {
  try {
    localStorage.setItem(CHAVE_BANCADA, JSON.stringify(estado));
  } catch { /* cota cheia ou modo privado: a bancada funciona sem lembrar */ }
}

/** Um lugar só escreve no DOM: os dois atributos do `<html>` e os dois botões. */
function aplicar() {
  for (const [nome, valor] of Object.entries(atributosDaBancada(estado))) {
    elRaiz.setAttribute(nome, valor);
  }

  const escuro = temaEscuro(estado);
  $('#valor-tema').textContent = escuro ? 'Bancada escura' : 'Editorial claro';
  elTema.setAttribute('aria-pressed', String(escuro));
  elTema.setAttribute('aria-checked', String(escuro));
  elTema.title = escuro
    ? 'Voltar para a bancada clara (Editorial claro)'
    : 'Bancada escura: chrome grafite, a folha como única coisa clara da tela';

  const recolhido = painelRecolhido(estado);
  elRecolher.setAttribute('aria-expanded', String(!recolhido));
  elAbrir.setAttribute('aria-expanded', String(!recolhido));

  const revista = revistaLigada(estado);
  elRevista?.setAttribute('aria-pressed', String(revista));
  elRevista?.setAttribute('aria-checked', String(revista));
  $('#valor-revista').textContent = revista ? 'Ligado' : 'Desligado';
  if (elRevista) {
    elRevista.title = revista
      ? 'Modo revista LIGADO: nas páginas pares a coluna de leitura vai para a esquerda '
        + 'e a de notas para a direita. As ímpares não mudam. Clique para voltar à grade '
        + 'simétrica. (O PDF exportado continua simétrico: quem decide é o artbook.cls.)'
      : 'Modo revista: espelha as colunas nas páginas PARES — leitura à esquerda, notas à '
        + 'direita. As páginas ímpares ficam como estão.';
  }
  salvar();
}

/** O bloco selecionado, lido da lista da esquerda. */
function blocoSelecionado() {
  const linha = elLista?.querySelector('li[aria-selected="true"] .rot b');
  return linha?.textContent?.trim() ?? '';
}

/** O trilho diz o que está selecionado; sem isto ele é uma coluna anônima. */
function pintarTrilho() {
  const rotulo = blocoSelecionado();
  if (elMarca) elMarca.textContent = letraDoBloco(rotulo);
  if (elRotulo) elRotulo.textContent = rotulo;
  if (elMarca) elMarca.title = rotulo ? `Bloco selecionado: ${rotulo}` : 'Nenhum bloco selecionado';
}

elTema?.addEventListener('click', () => {
  estado = alternarTema(estado);
  aplicar();
});

elRevista?.addEventListener('click', () => {
  estado = alternarRevista(estado);
  aplicar();
});

elRecolher?.addEventListener('click', () => {
  estado = alternarPainel(estado);
  aplicar();
});

elAbrir?.addEventListener('click', () => {
  estado = alternarPainel(estado);
  aplicar();
});

// A lista é redesenhada a cada render: `childList` pega a troca de linhas e
// `aria-selected` pega a troca de seleção. O trilho fica FORA da lista, então
// escrever nele não redispara o observador.
if (elLista) {
  new MutationObserver(pintarTrilho).observe(elLista, {
    childList: true,
    subtree: true,
    attributeFilter: ['aria-selected'],
  });
}

aplicar();
pintarTrilho();
