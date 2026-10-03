// filepath: web/testes/benchmark-svelte/main.js
import { mount, unmount } from 'svelte';
import ListaSvelte from './ListaSvelte.svelte';
import { ListaVanilla } from './lista-vanilla.js';

// Gerador de dados de blocos do Artbook
export function gerarBlocos(qtd = 1000) {
  const tipos = ['paragrafo', 'figura', 'equacao', 'citacao', 'secao', 'tabela'];
  const blocos = [];
  for (let i = 1; i <= qtd; i++) {
    const tipo = tipos[i % tipos.length];
    blocos.push({
      id: i,
      tipo,
      texto: `Conteúdo do bloco ${i} (${tipo}) demonstrando texto acadêmico e medições de parágrafos.`,
      ordem: i,
      revisao: 1,
      ativo: i % 3 === 0
    });
  }
  return blocos;
}

function obterMemoriaHeap() {
  if (window.performance && window.performance.memory) {
    return {
      usedJSHeap: window.performance.memory.usedJSHeapSize,
      totalJSHeap: window.performance.memory.totalJSHeapSize
    };
  }
  return { usedJSHeap: 0, totalJSHeap: 0 };
}

function forcarReflow(container) {
  void container.offsetHeight;
}

function aguardarProximoFrame() {
  return new Promise((resolve) => requestAnimationFrame(resolve));
}

export async function rodarTesteVanilla(container, qtd = 1000) {
  const blocos = gerarBlocos(qtd);
  container.innerHTML = '';

  const memInicial = obterMemoriaHeap();

  // 1. Montagem Inicial
  const t0 = performance.now();
  const lista = new ListaVanilla(container);
  lista.setDados(blocos);
  forcarReflow(container);
  const tMontagem = performance.now() - t0;

  const memMontado = obterMemoriaHeap();

  // 2. Mutação em massa (500 itens)
  const t1 = performance.now();
  for (let i = 1; i <= Math.min(500, qtd); i++) {
    lista.alternarBloco(i);
  }
  forcarReflow(container);
  const tMutacao = performance.now() - t1;
  const ativosVanilla = container.querySelectorAll('.bloco-item.ativo').length;

  // 3. Busca / Filtragem
  const t2 = performance.now();
  lista.setBusca('figura');
  forcarReflow(container);
  const tBusca = performance.now() - t2;
  const filtradosVanilla = container.querySelectorAll('.bloco-item').length;

  // Resetar busca
  lista.setBusca('');
  forcarReflow(container);

  const memDurante = obterMemoriaHeap();

  // 4. Desmontagem / Limpeza
  const t3 = performance.now();
  lista.destruir();
  forcarReflow(container);
  const tDestruicao = performance.now() - t3;

  const memFinal = obterMemoriaHeap();

  const verificado = ativosVanilla > 0 && filtradosVanilla > 0 && filtradosVanilla < qtd;

  return {
    tipo: 'Vanilla JS',
    qtd,
    tMontagemMs: Number(tMontagem.toFixed(2)),
    tMutacaoMs: Number(tMutacao.toFixed(2)),
    tBuscaMs: Number(tBusca.toFixed(2)),
    tDestruicaoMs: Number(tDestruicao.toFixed(2)),
    tTotalMs: Number((tMontagem + tMutacao + tBusca + tDestruicao).toFixed(2)),
    heapUsadoAntesMB: Number((memInicial.usedJSHeap / (1024 * 1024)).toFixed(2)),
    heapUsadoMontadoMB: Number((memMontado.usedJSHeap / (1024 * 1024)).toFixed(2)),
    heapUsadoDuranteMB: Number((memDurante.usedJSHeap / (1024 * 1024)).toFixed(2)),
    heapUsadoFinalMB: Number((memFinal.usedJSHeap / (1024 * 1024)).toFixed(2)),
    deltaHeapMB: Number(((memMontado.usedJSHeap - memInicial.usedJSHeap) / (1024 * 1024)).toFixed(2)),
    verificado
  };
}

export async function rodarTesteSvelte(container, qtd = 1000) {
  const blocos = gerarBlocos(qtd);
  container.innerHTML = '';

  const memInicial = obterMemoriaHeap();

  // 1. Montagem Inicial
  const t0 = performance.now();
  const app = mount(ListaSvelte, {
    target: container,
    props: { blocos }
  });
  await aguardarProximoFrame();
  forcarReflow(container);
  const tMontagem = performance.now() - t0;

  const memMontado = obterMemoriaHeap();

  // 2. Mutação reativa em massa (500 itens)
  const t1 = performance.now();
  app.alternarBlocos(500);
  await aguardarProximoFrame();
  forcarReflow(container);
  const tMutacao = performance.now() - t1;
  const ativosSvelte = container.querySelectorAll('.bloco-item.ativo').length;

  // 3. Busca / Filtragem
  const t2 = performance.now();
  app.setBusca('figura');
  await aguardarProximoFrame();
  forcarReflow(container);
  const tBusca = performance.now() - t2;
  const filtradosSvelte = container.querySelectorAll('.bloco-item').length;

  app.setBusca('');
  await aguardarProximoFrame();
  forcarReflow(container);

  const memDurante = obterMemoriaHeap();

  // 4. Desmontagem / Limpeza
  const t3 = performance.now();
  await unmount(app);
  container.innerHTML = '';
  forcarReflow(container);
  const tDestruicao = performance.now() - t3;

  const memFinal = obterMemoriaHeap();

  const verificado = ativosSvelte > 0 && filtradosSvelte > 0 && filtradosSvelte < qtd;

  return {
    tipo: 'Svelte 5',
    qtd,
    tMontagemMs: Number(tMontagem.toFixed(2)),
    tMutacaoMs: Number(tMutacao.toFixed(2)),
    tBuscaMs: Number(tBusca.toFixed(2)),
    tDestruicaoMs: Number(tDestruicao.toFixed(2)),
    tTotalMs: Number((tMontagem + tMutacao + tBusca + tDestruicao).toFixed(2)),
    heapUsadoAntesMB: Number((memInicial.usedJSHeap / (1024 * 1024)).toFixed(2)),
    heapUsadoMontadoMB: Number((memMontado.usedJSHeap / (1024 * 1024)).toFixed(2)),
    heapUsadoDuranteMB: Number((memDurante.usedJSHeap / (1024 * 1024)).toFixed(2)),
    heapUsadoFinalMB: Number((memFinal.usedJSHeap / (1024 * 1024)).toFixed(2)),
    deltaHeapMB: Number(((memMontado.usedJSHeap - memInicial.usedJSHeap) / (1024 * 1024)).toFixed(2)),
    verificado
  };
}

// Expor no window para o script de automação Playwright
window.__benchmark = {
  rodarTesteVanilla,
  rodarTesteSvelte,
  gerarBlocos,
  diagnosticarSvelte: () => {
    const container = document.getElementById('benchmark-area');
    return {
      filhos: container.children.length,
      itens: container.querySelectorAll('.bloco-item').length,
      html: container.innerHTML.slice(0, 200)
    };
  }
};

// Configurar interface manual do navegador se aberta diretamente
document.addEventListener('DOMContentLoaded', () => {
  const container = document.getElementById('benchmark-area');
  const tabelaCorpo = document.getElementById('resultados-corpo');
  const btnVanilla = document.getElementById('btn-rodar-vanilla');
  const btnSvelte = document.getElementById('btn-rodar-svelte');
  const btnAmbos = document.getElementById('btn-rodar-ambos');
  const inputQtd = document.getElementById('input-qtd');
  const statusEl = document.getElementById('status-execucao');

  function adicionarLinha(res) {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><strong>${res.tipo}</strong></td>
      <td>${res.qtd}</td>
      <td>${res.tMontagemMs} ms</td>
      <td>${res.tMutacaoMs} ms</td>
      <td>${res.tBuscaMs} ms</td>
      <td>${res.tDestruicaoMs} ms</td>
      <td><strong>${res.tTotalMs} ms</strong></td>
      <td>+${res.deltaHeapMB} MB (${res.heapUsadoMontadoMB} MB)</td>
    `;
    tabelaCorpo.appendChild(tr);
  }

  async function executar(tipo) {
    const qtd = Number(inputQtd.value) || 1000;
    statusEl.textContent = `Executando teste ${tipo} com ${qtd} itens...`;
    await aguardarProximoFrame();

    let res;
    if (tipo === 'vanilla') {
      res = await rodarTesteVanilla(container, qtd);
    } else {
      res = await rodarTesteSvelte(container, qtd);
    }
    adicionarLinha(res);
    statusEl.textContent = `Concluído: ${res.tipo} finalizou em ${res.tTotalMs} ms.`;
    return res;
  }

  btnVanilla?.addEventListener('click', () => executar('vanilla'));
  btnSvelte?.addEventListener('click', () => executar('svelte'));
  btnAmbos?.addEventListener('click', async () => {
    await executar('vanilla');
    await aguardarProximoFrame();
    await executar('svelte');
  });
});
