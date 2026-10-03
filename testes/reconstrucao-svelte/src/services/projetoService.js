import { requisicaoJson } from './apiClient.js';
import { CONFIG } from './config.js';

/**
 * Serviço de projetos.
 * Prioriza a API real (`/api/projetos`) quando `USE_MOCK_BACKEND` é false;
 * caso contrário, usa mocks controlados para a Fase 0.
 */
class ProjetoService {
  #projetos = [
    { id: 'tcc-aero-2026', nome: 'TCC Engenharia Aeroespacial 2026', modificado: 'Hoje às 11:40', blocos: 48 },
    { id: 'artigo-simulacao', nome: 'Artigo Simulação Estrutural FEM', modificado: 'Ontem', blocos: 22 },
    { id: 'relatorio-estagio', nome: 'Relatório Final de Estágio', modificado: 'Há 3 dias', blocos: 15 }
  ];

  #usarReal() {
    return CONFIG.USE_MOCK_BACKEND === false;
  }

  async listar() {
    if (this.#usarReal()) {
      const dados = await requisicaoJson('/api/projetos');
      // Normaliza a resposta do backend para o formato usado pela UI.
      return dados.map((p) => ({
        id: p.id || p.nome,
        nome: p.nome,
        modificado: p.modificado || 'Desconhecido',
        blocos: p.blocos || p.blocks?.length || 0
      }));
    }
    await this.#latencia(80);
    return [...this.#projetos];
  }

  async criar(nome) {
    if (this.#usarReal()) {
      return requisicaoJson('/api/projetos', {
        metodo: 'POST',
        corpo: { nome }
      });
    }
    await this.#latencia(120);
    const id = nome.toLowerCase().replace(/[^a-z0-9]/g, '-');
    const projeto = { id, nome, modificado: 'Agora', blocos: 1 };
    this.#projetos.unshift(projeto);
    return projeto;
  }

  async carregar(id) {
    if (this.#usarReal()) {
      return requisicaoJson(`/api/projetos/${id}`);
    }
    await this.#latencia(100);
    const projeto = this.#projetos.find((p) => p.id === id);
    if (!projeto) throw new Error('Projeto não encontrado');
    return projeto;
  }

  async salvar(id, dados) {
    if (this.#usarReal()) {
      return requisicaoJson(`/api/projetos/${id}`, {
        metodo: 'PUT',
        corpo: dados
      });
    }
    await this.#latencia(100);
    const idx = this.#projetos.findIndex((p) => p.id === id);
    if (idx === -1) throw new Error('Projeto não encontrado');
    this.#projetos[idx] = { ...this.#projetos[idx], ...dados };
    return this.#projetos[idx];
  }

  async excluir(id) {
    if (this.#usarReal()) {
      return requisicaoJson(`/api/projetos/${id}`, { metodo: 'DELETE' });
    }
    await this.#latencia(100);
    this.#projetos = this.#projetos.filter((p) => p.id !== id);
  }

  async renomear(id, novoNome) {
    if (this.#usarReal()) {
      return requisicaoJson(`/api/projetos/${id}/renomear`, {
        metodo: 'POST',
        corpo: { nome: novoNome }
      });
    }
    await this.#latencia(100);
    const projeto = this.#projetos.find((p) => p.id === id);
    if (projeto) projeto.nome = novoNome;
  }

  #latencia(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}

export const projetoService = new ProjetoService();
