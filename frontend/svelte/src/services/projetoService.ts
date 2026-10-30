import { idDeNome } from '../../../src/ui/armazem.mts';
import { requisicao, requisicaoJson, erroDaResposta } from './apiClient.ts';
import { CONFIG } from './config.ts';
import { LATENCIA, MENSAGEM } from '../constants.ts';
import { simularLatencia } from './latencia.ts';

interface ProjetoResumo {
  id: string;
  nome: string;
  modificado: string;
  blocos: number;
}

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
  #projetos: ProjetoResumo[] = [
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
      return (dados.projetos || []).map((p: { id: string; modificado?: number; blocos?: number }) => ({
        id: p.id,
        nome: p.id,
        modificado: formatarModificado(p.modificado),
        blocos: p.blocos ?? 0
      }));
    }
    await simularLatencia(LATENCIA.LISTAR);
    return [...this.#projetos];
  }

  /**
   * Cria um projeto no disco. `ndjson` é o conteúdo completo do documento
   * (serializado por projeto.mjs/paraNDJSON). Retorna {id, nome, revisao}.
   */
  async criar(nome: string, ndjson: string) {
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
    await simularLatencia(LATENCIA.CRIAR);
    const id = idDeNome(nome);
    const projeto = { id, nome, modificado: 'Agora', blocos: contarBlocos(ndjson) || 1 };
    this.#projetos.unshift(projeto);
    return projeto;
  }

  /**
   * Abre um projeto. No modo real devolve { id, texto, revisao } — `texto` é o
   * NDJSON bruto que quem chama deve passar para o motor (abrir de projeto.mjs).
   */
  async carregar(id: string) {
    if (this.#usarReal()) {
      const res = await requisicao(`/api/projetos/${encodeURIComponent(id)}`);
      if (!res.ok) throw await erroDaResposta(res);
      const revisao = (res.headers.get('ETag') || '').replace(/"/g, '') || null;
      return { id, texto: await res.text(), revisao };
    }
    await simularLatencia(LATENCIA.CARREGAR);
    const projeto = this.#projetos.find((p) => p.id === id);
    if (!projeto) throw new Error('Projeto não encontrado');
    return { id, nome: projeto.nome, texto: null, revisao: null };
  }

  /**
   * Salva o documento. `dados.ndjson` é o corpo NDJSON; `dados.revisao` é a
   * revisão aberta (If-Match) — se o arquivo mudou no disco, o backend
   * responde 409 e o erro sai com `conflito: true`.
   */
  async salvar(id: string, { ndjson, revisao }: { ndjson: string; revisao: string | null }) {
    if (this.#usarReal()) {
      const headers: Record<string, string> = revisao ? { 'If-Match': `"${revisao}"` } : {};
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
    await simularLatencia(LATENCIA.SALVAR);
    const idx = this.#projetos.findIndex((p) => p.id === id);
    if (idx === -1) throw new Error(MENSAGEM.PROJETO_NAO_ENCONTRADO);
    this.#projetos[idx] = { ...this.#projetos[idx], modificado: 'Agora' };
    return { salvo: true, revisao: null };
  }

  async excluir(id: string): Promise<void | any> {
    if (this.#usarReal()) {
      const res = await requisicao(`/api/projetos/${encodeURIComponent(id)}`, { metodo: 'DELETE' });
      if (!res.ok) throw await erroDaResposta(res);
      return res.json();
    }
    await simularLatencia(LATENCIA.EXCLUIR);
    this.#projetos = this.#projetos.filter((p) => p.id !== id);
  }

  /** Renomeia a pasta do projeto. Retorna {id} com o novo id gerado. */
  async renomear(id: string, novoNome: string) {
    if (this.#usarReal()) {
      const res = await requisicaoJson(`/api/projetos/${encodeURIComponent(id)}/renomear`, {
        metodo: 'POST',
        corpo: { nome: novoNome }
      });
      return res; // {id: novoId}
    }
    await simularLatencia(LATENCIA.RENOMEAR);
    const projeto = this.#projetos.find((p) => p.id === id);
    if (projeto) {
      projeto.nome = novoNome;
      return { id: projeto.id };
    }
    return { id };
  }
}

function formatarModificado(mtime: number | undefined): string {
  if (typeof mtime !== 'number') return 'Desconhecido';
  return new Date(mtime * 1000).toLocaleString('pt-BR');
}

function contarBlocos(ndjson: string): number {
  if (typeof ndjson !== 'string') return 0;
  return Math.max(0, ndjson.split('\n').filter((l) => l.trim()).length - 1);
}

export const projetoService = new ProjetoService();
