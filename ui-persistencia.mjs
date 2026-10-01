// filepath: web/ui-persistencia.mjs
// ============================================================================
// UI DE PERSISTÊNCIA — modais, botões e salvamento automático
//
// Responsabilidades:
// - Gerenciar modais (novo, abrir, salvar como, sobrescrever, erro)
// - Comunicação com a API do servidor
// - Salvamento automático com debounce
// - Detecção de conflitos com hash
// - Estados visuais (salvando, salvo, erro)
//
// Clean Code:
// - Funções pequenas e focadas
// - Early returns para reduzir nesting
// - Separação clara de responsabilidades
// - Sem efeitos colaterais ocultos
// ============================================================================

import { serializar, abrir } from './projeto.mjs';
import { blocks } from './blocks/registry.js';

// ---------------------------------------------------------------------------
// Configuração
// ---------------------------------------------------------------------------

const API_BASE = '/api/projetos';
const DELAY_AUTO_SALVAR = 3000; // ms
const HASH_LOCALSTORAGE = 'artbook-ultimo-hash';

// ---------------------------------------------------------------------------
// Estado local
// ---------------------------------------------------------------------------

let idProjetoAtual = null;
let hashProjetoAtual = null;
let debounceTimer = null;
let estaSalvando = false;
let listaProjetosCache = [];
let ordenacaoAtual = 'data'; // 'data' ou 'nome'

// ---------------------------------------------------------------------------
// Utilitários
// ---------------------------------------------------------------------------

/**
 * Gera hash SHA-256 de uma string.
 */
async function hashDeString(texto) {
  const encoder = new TextEncoder();
  const data = encoder.encode(texto);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Mostra um modal.
 */
function mostrarModal(id) {
  const modal = document.getElementById(id);
  if (modal) modal.hidden = false;
}

/**
 * Esconde um modal.
 */
function esconderModal(id) {
  const modal = document.getElementById(id);
  if (modal) modal.hidden = true;
}

/**
 * Mostra erro em modal.
 */
function mostrarErro(mensagem) {
  document.getElementById('mensagem-erro').textContent = mensagem;
  mostrarModal('modal-erro');
}

/**
 * Atualiza o status de salvamento na UI.
 */
function atualizarStatusSalvamento(estado) {
  const status = document.getElementById('status-salvamento');
  if (!status) return;

  status.className = 'status-salvamento';
  status.hidden = false;

  switch (estado) {
    case 'salvando':
      status.classList.add('salvando');
      status.textContent = 'salvando…';
      break;
    case 'salvo':
      status.classList.add('salvo');
      status.textContent = 'salvo';
      setTimeout(() => {
        status.hidden = true;
      }, 2000);
      break;
    case 'erro':
      status.classList.add('erro');
      status.textContent = 'erro ao salvar';
      break;
    default:
      status.hidden = true;
  }
}

/**
 * Faz requisição fetch com tratamento de erro.
 */
async function fetchAPI(url, options = {}) {
  try {
    const resposta = await fetch(url, options);
    if (!resposta.ok) {
      const erro = await resposta.json();
      throw new Error(erro.erro || `Erro ${resposta.status}`);
    }
    return await resposta.json();
  } catch (e) {
    throw new Error(e.message || 'Erro de conexão');
  }
}

// ---------------------------------------------------------------------------
// Operações de projeto
// ---------------------------------------------------------------------------

/**
 * Lista todos os projetos disponíveis.
 */
async function listarProjetos() {
  try {
    const dados = await fetchAPI(`${API_BASE}`);
    return dados.projetos || [];
  } catch (e) {
    mostrarErro(`Erro ao listar projetos: ${e.message}`);
    return [];
  }
}

/**
 * Cria um novo projeto.
 */
async function criarProjeto(nome) {
  try {
    const dados = await fetchAPI(`${API_BASE}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nome }),
    });
    return dados.id;
  } catch (e) {
    mostrarErro(`Erro ao criar projeto: ${e.message}`);
    return null;
  }
}

/**
 * Abre um projeto do servidor.
 */
async function abrirProjetoDoServidor(id) {
  try {
    const dados = await fetchAPI(`${API_BASE}/${id}`);
    const resultado = abrir(dados, blocks);
    
    if (!resultado.ok) {
      mostrarErro(`Erro ao abrir projeto: ${resultado.erros.join(', ')}`);
      return null;
    }
    
    return resultado.doc;
  } catch (e) {
    mostrarErro(`Erro ao abrir projeto: ${e.message}`);
    return null;
  }
}

/**
 * Salva o projeto atual no servidor.
 */
async function salvarProjetoNoServidor(doc, id = idProjetoAtual) {
  if (!id) {
    mostrarErro('Nenhum projeto aberto para salvar');
    return false;
  }

  if (estaSalvando) return false;
  estaSalvando = true;
  atualizarStatusSalvamento('salvando');

  try {
    const projeto = serializar(doc);
    const novoHash = await hashDeString(JSON.stringify(projeto));

    // Detectar conflito
    if (hashProjetoAtual && hashProjetoAtual !== novoHash) {
      const hashAnterior = localStorage.getItem(HASH_LOCALSTORAGE);
      if (hashAnterior && hashAnterior !== hashProjetoAtual) {
        mostrarErro('Conflito: o projeto foi alterado externamente. Abra novamente para ver as mudanças.');
        atualizarStatusSalvamento('erro');
        return false;
      }
    }

    await fetchAPI(`${API_BASE}/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(projeto),
    });

    hashProjetoAtual = novoHash;
    localStorage.setItem(HASH_LOCALSTORAGE, novoHash);
    atualizarStatusSalvamento('salvo');
    return true;
  } catch (e) {
    mostrarErro(`Erro ao salvar: ${e.message}`);
    atualizarStatusSalvamento('erro');
    return false;
  } finally {
    estaSalvando = false;
  }
}

/**
 * Salva o projeto como um novo nome.
 */
async function salvarProjetoComo(doc, nome) {
  try {
    const id = await criarProjeto(nome);
    if (!id) return false;

    const projeto = serializar(doc);
    await fetchAPI(`${API_BASE}/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(projeto),
    });

    idProjetoAtual = id;
    const hash = await hashDeString(JSON.stringify(projeto));
    hashProjetoAtual = hash;
    localStorage.setItem(HASH_LOCALSTORAGE, hash);

    atualizarStatusSalvamento('salvo');
    return true;
  } catch (e) {
    mostrarErro(`Erro ao salvar como: ${e.message}`);
    return false;
  }
}

/**
 * Deleta um projeto.
 */
async function deletarProjeto(id) {
  try {
    await fetchAPI(`${API_BASE}/${id}`, { method: 'DELETE' });
    return true;
  } catch (e) {
    mostrarErro(`Erro ao deletar projeto: ${e.message}`);
    return false;
  }
}

// ---------------------------------------------------------------------------
// Salvamento automático com debounce
// ---------------------------------------------------------------------------

/**
 * Agenda salvamento automático com debounce.
 */
function agendarAutoSalvar(doc) {
  if (debounceTimer) {
    clearTimeout(debounceTimer);
  }

  debounceTimer = setTimeout(async () => {
    if (idProjetoAtual) {
      await salvarProjetoNoServidor(doc);
    }
  }, DELAY_AUTO_SALVAR);
}

/**
 * Cancela o salvamento automático pendente.
 */
function cancelarAutoSalvar() {
  if (debounceTimer) {
    clearTimeout(debounceTimer);
    debounceTimer = null;
  }
}

// ---------------------------------------------------------------------------
// Renderização da lista de projetos
// ---------------------------------------------------------------------------

/**
 * Renderiza a lista de projetos no modal de abrir.
 */
async function renderizarListaProjetos() {
  const container = document.getElementById('lista-projetos-abrir');
  if (!container) return;

  container.innerHTML = '<p class="dica">Carregando projetos…</p>';

  const projetos = await listarProjetos();
  listaProjetosCache = projetos;

  if (projetos.length === 0) {
    container.innerHTML = `
      <div class="card-projeto-vazio">
        <div class="card-projeto-vazio-icone">📁</div>
        <p>Nenhum projeto encontrado.</p>
        <p style="font-size: 12px; margin-top: 8px;">Crie um novo projeto para começar.</p>
      </div>
    `;
    return;
  }

  aplicarFiltrosERenderizar();
}

/**
 * Aplica filtros e ordenação e renderiza a lista.
 */
function aplicarFiltrosERenderizar() {
  const container = document.getElementById('lista-projetos-abrir');
  const busca = document.getElementById('busca-projetos')?.value.toLowerCase() || '';
  
  let projetosFiltrados = listaProjetosCache.filter((proj) => 
    proj.nome.toLowerCase().includes(busca) || 
    proj.id.toLowerCase().includes(busca)
  );

  // Ordenar
  projetosFiltrados.sort((a, b) => {
    if (ordenacaoAtual === 'data') {
      return b.modificado - a.modificado; // Mais recente primeiro
    } else {
      return a.nome.localeCompare(b.nome);
    }
  });

  container.innerHTML = '';

  for (const proj of projetosFiltrados) {
    const data = new Date(proj.modificado * 1000);
    const dataFormatada = data.toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
    const horaFormatada = data.toLocaleTimeString('pt-BR', {
      hour: '2-digit',
      minute: '2-digit',
    });

    const card = document.createElement('div');
    card.className = 'card-projeto';
    card.innerHTML = `
      <div class="card-projeto-cabecalho">
        <div class="card-projeto-icone">📄</div>
        <div class="card-projeto-titulo">
          <div class="card-projeto-nome" title="${proj.nome}">${proj.nome}</div>
          <div class="card-projeto-id">${proj.id}</div>
        </div>
      </div>
      <div class="card-projeto-meta">
        <div class="card-projeto-meta-item">
          <span class="card-projeto-meta-icone">📅</span>
          <span>${dataFormatada} às ${horaFormatada}</span>
        </div>
        <div class="card-projeto-meta-item">
          <span class="card-projeto-meta-icone">🔢</span>
          <span>Versão ${proj.versao}</span>
        </div>
      </div>
      <div class="card-projeto-acoes">
        <button class="card-projeto-botao abrir" data-id="${proj.id}">Abrir</button>
        <button class="card-projeto-botao deletar" data-id="${proj.id}">Deletar</button>
      </div>
    `;

    card.addEventListener('click', (e) => {
      if (e.target.classList.contains('abrir')) {
        e.stopPropagation();
        handleAbrirProjeto(proj.id);
      } else if (e.target.classList.contains('deletar')) {
        e.stopPropagation();
        handleDeletarProjeto(proj.id, proj.nome);
      } else {
        // Clicar no card abre o projeto
        handleAbrirProjeto(proj.id);
      }
    });

    container.appendChild(card);
  }

  if (projetosFiltrados.length === 0) {
    container.innerHTML = `
      <div class="card-projeto-vazio">
        <div class="card-projeto-vazio-icone">🔍</div>
        <p>Nenhum projeto encontrado com "${busca}".</p>
      </div>
    `;
  }
}

// ---------------------------------------------------------------------------
// Handlers de eventos
// ---------------------------------------------------------------------------

/**
 * Handler para criar novo projeto.
 */
async function handleNovoProjeto() {
  const input = document.getElementById('nome-projeto');
  const nome = input.value.trim();

  if (!nome) {
    mostrarErro('Digite um nome para o projeto');
    return;
  }

  const id = await criarProjeto(nome);
  if (!id) return;

  idProjetoAtual = id;
  hashProjetoAtual = null;
  localStorage.removeItem(HASH_LOCALSTORAGE);

  esconderModal('modal-novo-projeto');
  input.value = '';

  // Notificar o app.js para limpar o documento
  window.dispatchEvent(new CustomEvent('projeto-novo', { detail: { id } }));
}

/**
 * Handler para abrir projeto.
 */
async function handleAbrirProjeto(id) {
  const doc = await abrirProjetoDoServidor(id);
  if (!doc) return;

  idProjetoAtual = id;
  const projeto = serializar(doc);
  hashProjetoAtual = await hashDeString(JSON.stringify(projeto));
  localStorage.setItem(HASH_LOCALSTORAGE, hashProjetoAtual);

  esconderModal('modal-abrir-projeto');

  // Notificar o app.js para carregar o documento
  window.dispatchEvent(new CustomEvent('projeto-aberto', { detail: { id, doc } }));
}

/**
 * Handler para deletar projeto.
 */
async function handleDeletarProjeto(id, nome) {
  if (!confirm(`Tem certeza que deseja deletar o projeto "${nome}"? Esta ação não pode ser desfeita.`)) {
    return;
  }

  const sucesso = await deletarProjeto(id);
  if (sucesso) {
    // Remover da cache e re-renderizar
    listaProjetosCache = listaProjetosCache.filter((p) => p.id !== id);
    aplicarFiltrosERenderizar();
  }
}

/**
 * Handler para salvar projeto.
 */
async function handleSalvarProjeto(doc) {
  if (!idProjetoAtual) {
    // Se não tem projeto aberto, abre modal de salvar como
    mostrarModal('modal-salvar-como');
    return;
  }

  await salvarProjetoNoServidor(doc);
}

/**
 * Handler para salvar como.
 */
async function handleSalvarComo(doc) {
  const input = document.getElementById('nome-salvar-como');
  const nome = input.value.trim();

  if (!nome) {
    mostrarErro('Digite um nome para o projeto');
    return;
  }

  const sucesso = await salvarProjetoComo(doc, nome);
  if (sucesso) {
    esconderModal('modal-salvar-como');
    input.value = '';
  }
}

/**
 * Handler para exportar LaTeX.
 */
async function handleExportarLatex(doc, ctx) {
  if (!idProjetoAtual) {
    mostrarErro('Salve o projeto antes de exportar');
    return;
  }

  try {
    const dados = await fetchAPI(`${API_BASE}/${idProjetoAtual}/export`);
    if (dados.erro) {
      mostrarErro(dados.erro);
      return;
    }

    // TODO: Baixar o arquivo ZIP
    mostrarErro('Exportação ainda não implementada no frontend');
  } catch (e) {
    mostrarErro(`Erro ao exportar: ${e.message}`);
  }
}

// ---------------------------------------------------------------------------
// Inicialização
// ---------------------------------------------------------------------------

/**
 * Inicializa a UI de persistência.
 */
export function inicializarPersistencia(getDoc, getCtx) {
  // Botão: novo projeto
  document.getElementById('novo-projeto')?.addEventListener('click', () => {
    mostrarModal('modal-novo-projeto');
    document.getElementById('nome-projeto').focus();
  });

  // Botão: abrir projeto
  document.getElementById('abrir-projeto')?.addEventListener('click', async () => {
    mostrarModal('modal-abrir-projeto');
    await renderizarListaProjetos();
  });

  // Botão: salvar projeto
  document.getElementById('salvar-projeto')?.addEventListener('click', () => {
    const doc = getDoc();
    handleSalvarProjeto(doc);
  });

  // Botão: exportar LaTeX
  document.getElementById('exportar-latex')?.addEventListener('click', () => {
    const doc = getDoc();
    const ctx = getCtx();
    handleExportarLatex(doc, ctx);
  });

  // Modal: novo projeto
  document.getElementById('novo-cancelar')?.addEventListener('click', () => {
    esconderModal('modal-novo-projeto');
    document.getElementById('nome-projeto').value = '';
  });

  document.getElementById('novo-confirmar')?.addEventListener('click', () => {
    handleNovoProjeto();
  });

  document.getElementById('nome-projeto')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') handleNovoProjeto();
    if (e.key === 'Escape') {
      esconderModal('modal-novo-projeto');
      document.getElementById('nome-projeto').value = '';
    }
  });

  // Modal: abrir projeto
  document.getElementById('abrir-cancelar')?.addEventListener('click', () => {
    esconderModal('modal-abrir-projeto');
  });

  // Busca de projetos
  document.getElementById('busca-projetos')?.addEventListener('input', () => {
    aplicarFiltrosERenderizar();
  });

  // Ordenação de projetos
  document.getElementById('ordenar-data')?.addEventListener('click', () => {
    ordenacaoAtual = 'data';
    document.querySelectorAll('.filtro-botao').forEach((btn) => btn.classList.remove('ativo'));
    document.getElementById('ordenar-data').classList.add('ativo');
    aplicarFiltrosERenderizar();
  });

  document.getElementById('ordenar-nome')?.addEventListener('click', () => {
    ordenacaoAtual = 'nome';
    document.querySelectorAll('.filtro-botao').forEach((btn) => btn.classList.remove('ativo'));
    document.getElementById('ordenar-nome').classList.add('ativo');
    aplicarFiltrosERenderizar();
  });

  // Modal: salvar como
  document.getElementById('salvar-como-cancelar')?.addEventListener('click', () => {
    esconderModal('modal-salvar-como');
    document.getElementById('nome-salvar-como').value = '';
  });

  document.getElementById('salvar-como-confirmar')?.addEventListener('click', () => {
    const doc = getDoc();
    handleSalvarComo(doc);
  });

  document.getElementById('nome-salvar-como')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      const doc = getDoc();
      handleSalvarComo(doc);
    }
    if (e.key === 'Escape') {
      esconderModal('modal-salvar-como');
      document.getElementById('nome-salvar-como').value = '';
    }
  });

  // Modal: sobrescrever
  document.getElementById('sobrescrever-cancelar')?.addEventListener('click', () => {
    esconderModal('modal-sobrescrever');
  });

  document.getElementById('sobrescrever-confirmar')?.addEventListener('click', () => {
    // TODO: Implementar sobrescrever
    esconderModal('modal-sobrescrever');
  });

  // Modal: erro
  document.getElementById('erro-fechar')?.addEventListener('click', () => {
    esconderModal('modal-erro');
  });

  // Fechar modais ao clicar fora
  document.querySelectorAll('.modal').forEach((modal) => {
    modal.addEventListener('click', (e) => {
      if (e.target === modal) {
        modal.hidden = true;
      }
    });
  });

  // Atalhos de teclado
  document.addEventListener('keydown', (e) => {
    // Ctrl+S: salvar
    if (e.ctrlKey && e.key === 's') {
      e.preventDefault();
      const doc = getDoc();
      handleSalvarProjeto(doc);
    }
    // Ctrl+O: abrir
    if (e.ctrlKey && e.key === 'o') {
      e.preventDefault();
      mostrarModal('modal-abrir-projeto');
      renderizarListaProjetos();
    }
    // Ctrl+N: novo
    if (e.ctrlKey && e.key === 'n') {
      e.preventDefault();
      mostrarModal('modal-novo-projeto');
      document.getElementById('nome-projeto').focus();
    }
  });
}

// ---------------------------------------------------------------------------
// Exportações para uso pelo app.js
// ---------------------------------------------------------------------------

export {
  agendarAutoSalvar,
  cancelarAutoSalvar,
  salvarProjetoNoServidor,
  idProjetoAtual,
  hashProjetoAtual,
};
