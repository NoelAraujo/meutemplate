// Ações da folha que mexem em VÁRIOS blocos: duplicar, gerar o gabarito e os
// modelos que o professor guarda. A conta é pura (`acoes-folha.mts`); aqui ficam
// o armazenamento local, o diálogo e o redesenho.
import * as st from '../state.ts';
import { textoSimples } from '../inline.ts';
import {
  CHAVE_MODELOS_SALVOS, blocosDoGabarito, duplicarFolha, guardarModelo, inserirModeloSalvo, lerModelosSalvos,
  nomeDoModelo, removerModelo, type BlocoDeFolha, type ModeloSalvo,
} from './acoes-folha.mts';
import type { AcaoDaFolha } from './barra-folha.mts';

const esc = (t: string): string => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] as string));

const lerModelos = (): ModeloSalvo[] => {
  try { return lerModelosSalvos(localStorage.getItem(CHAVE_MODELOS_SALVOS)); } catch { return []; }
};
const gravarModelos = (lista: readonly ModeloSalvo[]): boolean => {
  try { localStorage.setItem(CHAVE_MODELOS_SALVOS, JSON.stringify(lista)); return true; } catch { return false; }
};

/** Uma mensagem curta no pé da tela (não rouba o foco, some sozinha). */
export function avisarNaFolha(texto: string): void {
  document.getElementById('folha-aviso')?.remove();
  const el = document.createElement('div');
  el.id = 'folha-aviso';
  el.className = 'folha-aviso';
  el.setAttribute('role', 'status');
  el.textContent = texto;
  document.body.append(el);
  setTimeout(() => el.remove(), 4200);
}

/** O diálogo "Inserir modelo salvo": lista com Inserir e Excluir. */
function escolherModeloSalvo(): Promise<string | null> {
  return new Promise((resolver) => {
    const anterior = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const fundo = document.createElement('div');
    fundo.className = 'galeria-folha-fundo';
    const dialogo = document.createElement('div');
    dialogo.className = 'galeria-folha modelos-salvos';
    dialogo.setAttribute('role', 'dialog');
    dialogo.setAttribute('aria-modal', 'true');
    dialogo.setAttribute('aria-label', 'Modelos salvos');
    fundo.append(dialogo);
    const encerrar = (id: string | null) => {
      fundo.remove();
      document.removeEventListener('keydown', teclas, true);
      anterior?.focus?.();
      resolver(id);
    };
    const desenhar = () => {
      const modelos = lerModelos();
      dialogo.innerHTML = `<header><h2>Modelos salvos</h2><button type="button" class="galeria-folha-fechar" aria-label="Fechar">×</button></header>`
        + (modelos.length
          ? `<ul class="modelos-salvos-lista">${modelos.map((m) => `<li><div><strong>${esc(m.nome)}</strong>`
            + `<span>${m.blocos.length - 1} bloco${m.blocos.length - 1 === 1 ? '' : 's'} de conteúdo · ${esc(new Date(m.criadoEm).toLocaleDateString('pt-BR'))}</span></div>`
            + `<button type="button" data-inserir="${esc(m.id)}">Inserir</button>`
            + `<button type="button" data-excluir="${esc(m.id)}" aria-label="Excluir ${esc(m.nome)}">Excluir</button></li>`).join('')}</ul>`
          : '<p class="galeria-folha-dica">Nenhum modelo salvo ainda. Use “Salvar como modelo…” numa folha pronta.</p>')
        + '<p class="galeria-folha-dica">Os modelos ficam neste navegador. Esc fecha.</p>';
      dialogo.querySelector<HTMLElement>('[data-inserir], .galeria-folha-fechar')?.focus();
    };
    const teclas = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); encerrar(null); } };
    dialogo.addEventListener('click', (e) => {
      const alvo = e.target instanceof Element ? e.target.closest<HTMLElement>('button') : null;
      if (!alvo) return;
      if (alvo.classList.contains('galeria-folha-fechar')) encerrar(null);
      else if (alvo.dataset.inserir) encerrar(alvo.dataset.inserir);
      else if (alvo.dataset.excluir) { gravarModelos(removerModelo(lerModelos(), alvo.dataset.excluir)); desenhar(); }
    });
    fundo.addEventListener('mousedown', (e) => { if (e.target === fundo) encerrar(null); });
    document.addEventListener('keydown', teclas, true);
    document.body.append(fundo);
    desenhar();
  });
}

export interface OpcoesAcoesDaFolha {
  renderizar(opcoes?: { inspetor?: boolean }): unknown;
}

export function criarAcoesDaFolha({ renderizar }: OpcoesAcoesDaFolha) {
  const blocos = () => st.doc.blocks as unknown as BlocoDeFolha[];
  const instalar = (novos: BlocoDeFolha[], selecao: string): void => {
    st.aplicarBlocos(novos as unknown as Parameters<typeof st.aplicarBlocos>[0], { selecao });
    st.salvar();
    renderizar({ inspetor: true });
  };

  async function executar(acao: AcaoDaFolha, folhaId: string): Promise<void> {
    const folha = st.blocoPorId(folhaId);
    if (!folha || folha.tipo !== 'folha') return;
    if (acao === 'duplicar') {
      const r = duplicarFolha(blocos(), folhaId, st.novoIdBloco);
      if (r) { instalar(r.blocos, r.novaFolhaId); avisarNaFolha('Folha duplicada logo abaixo.'); }
    } else if (acao === 'gabarito') {
      const r = blocosDoGabarito(blocos(), folhaId, st.novoIdBloco);
      if (!r) return;
      if (!r.novaFolhaId) { avisarNaFolha('Sem respostas para listar: preencha o gabarito das questões ou das caixas de resposta.'); return; }
      instalar(r.blocos, r.novaFolhaId);
      avisarNaFolha(`Gabarito gerado com ${r.linhas.length} linha${r.linhas.length === 1 ? '' : 's'}. Ele some na versão do aluno.`);
    } else if (acao === 'salvar-modelo') {
      const sugestao = nomeDoModelo(textoSimples(String((folha.dados as Record<string, unknown>).titulo ?? '')), 'Minha folha');
      const nome = window.prompt('Nome do modelo:', sugestao);
      if (nome === null) return;
      const lista = guardarModelo(lerModelos(), blocos(), folhaId, nome, st.novoIdBloco);
      avisarNaFolha(lista && gravarModelos(lista) ? `Modelo “${nomeDoModelo(nome)}” salvo neste navegador.` : 'Não foi possível salvar o modelo.');
    } else if (acao === 'inserir-modelo') {
      const id = await escolherModeloSalvo();
      const modelo = id ? lerModelos().find((m) => m.id === id) : null;
      if (!modelo) return;
      const r = inserirModeloSalvo(blocos(), modelo, folhaId, st.novoIdBloco);
      instalar(r.blocos, r.novaFolhaId);
    }
  }

  return { executar };
}
