import { requisicao, requisicaoJson } from './apiClient.js';
import { CONFIG } from './config.js';

/**
 * Serviço de projetos.
 * Prioriza a API real (`/api/projetos`) quando `USE_MOCK_BACKEND` é false;
 * caso contrário, usa mocks controlados para a Fase 0.
 *
 * Contrato real (backend/serve.py):
 * - GET    /api/projetos                  → { projetos: [...] } JSON
 * - GET    /api/projetos/{id}             → NDJSON + ETag "<revisao>"
 * - POST   /api/projetos?nome=<nome>      → corpo NDJSON → 201 {id, revisao}
 * - PUT    /api/projetos/{id}             → corpo NDJSON + If-Match "<revisao>"
 * - POST   /api/projetos/{id}/renomear    → JSON {nome} → {id: novoId}
 * - DELETE /api/projetos/{id}             → {deletado: true}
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
      return (dados.projetos || []).map((p) => ({
        id: p.id,
        nome: p.id,
        modificado: formatarModificado(p.modificado),
        blocos: p.blocos ?? 0
      }));
    }
    await this.#latencia(80);
    return [...this.#projetos];
  }

  /**
   * Cria um projeto no disco. `ndjson` é o conteúdo completo do documento
   * (serializado por projeto.mjs/paraNDJSON). Retorna {id, nome, revisao}.
   */
  async criar(nome, ndjson) {
    if (this.#usarReal()) {
      const res = await requisicao(`/api/projetos?nome=${encodeURIComponent(nome)}`, {
        metodo: 'POST',
        corpo: ndjson,
        ndjson: true
      });
      if (!res.ok) throw await erroDaResposta(res);
      const dados = await res.json();
      return {
        id: dados.id,
        nome: dados.id,
        revisao: dados.revisao,
        modificado: 'Agora',
        blocos: contarBlocos(ndjson)
      };
    }
    await this.#latencia(120);
    const id = nome.toLowerCase().replace(/[^a-z0-9]/g, '-');
    const projeto = { id, nome, modificado: 'Agora', blocos: contarBlocos(ndjson) || 1 };
    this.#projetos.unshift(projeto);
    return projeto;
  }

  /**
   * Abre um projeto. No modo real devolve { id, texto, revisao } — `texto` é o
   * NDJSON bruto que quem chama deve passar para o motor (abrir de projeto.mjs).
   */
  async carregar(id) {
    if (this.#usarReal()) {
      const res = await requisicao(`/api/projetos/${encodeURIComponent(id)}`);
      if (!res.ok) throw await erroDaResposta(res);
      const revisao = (res.headers.get('ETag') || '').replace(/"/g, '') || null;
      return { id, texto: await res.text(), revisao };
    }
    await this.#latencia(100);
    const projeto = this.#projetos.find((p) => p.id === id);
    if (!projeto) throw new Error('Projeto não encontrado');
    return { id, nome: projeto.nome, texto: null, revisao: null };
  }

  /**
   * Salva o documento. `dados.ndjson` é o corpo NDJSON; `dados.revisao` é a
   * revisão aberta (If-Match) — se o arquivo mudou no disco, o backend
   * responde 409 e o erro sai com `conflito: true`.
   */
  async salvar(id, { ndjson, revisao }) {
    if (this.#usarReal()) {
      const headers = revisao ? { 'If-Match': `"${revisao}"` } : {};
      const res = await requisicao(`/api/projetos/${encodeURIComponent(id)}`, {
        metodo: 'PUT',
        corpo: ndjson,
        ndjson: true,
        headers
      });
      if (!res.ok) throw await erroDaResposta(res);
      const dados = await res.json();
      return { salvo: dados.salvo, revisao: dados.revisao };
    }
    await this.#latencia(100);
    const idx = this.#projetos.findIndex((p) => p.id === id);
    if (idx === -1) throw new Error('Projeto não encontrado');
    this.#projetos[idx] = { ...this.#projetos[idx], modificado: 'Agora' };
    return { salvo: true, revisao: null };
  }

  async excluir(id) {
    if (this.#usarReal()) {
      const res = await requisicao(`/api/projetos/${encodeURIComponent(id)}`, { metodo: 'DELETE' });
      if (!res.ok) throw await erroDaResposta(res);
      return res.json();
    }
    await this.#latencia(100);
    this.#projetos = this.#projetos.filter((p) => p.id !== id);
  }

  /** Renomeia a pasta do projeto. Retorna {id} com o novo id gerado. */
  async renomear(id, novoNome) {
    if (this.#usarReal()) {
      const res = await requisicaoJson(`/api/projetos/${encodeURIComponent(id)}/renomear`, {
        metodo: 'POST',
        corpo: { nome: novoNome }
      });
      return res; // {id: novoId}
    }
    await this.#latencia(100);
    const projeto = this.#projetos.find((p) => p.id === id);
    if (projeto) {
      projeto.nome = novoNome;
      return { id: projeto.id };
    }
    return { id };
  }

  #latencia(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}

async function erroDaResposta(res) {
  let corpo;
  try { corpo = await res.json(); } catch { corpo = null; }
  const erro = new Error(corpo?.erro || `HTTP ${res.status}`);
  if (res.status === 409) erro.conflito = true;
  return erro;
}

function formatarModificado(mtime) {
  if (typeof mtime !== 'number') return 'Desconhecido';
  return new Date(mtime * 1000).toLocaleString('pt-BR');
}

function contarBlocos(ndjson) {
  if (typeof ndjson !== 'string') return 0;
  return Math.max(0, ndjson.split('\n').filter((l) => l.trim()).length - 1);
}

export const projetoService = new ProjetoService();
