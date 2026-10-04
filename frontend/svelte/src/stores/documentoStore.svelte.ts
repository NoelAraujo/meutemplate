import {
  STATUS_SALVAMENTO,
  FORMATO_PAGINA,
  ABA_PAINEL,
  TIPO_BLOCO,
  COLUNA,
  PALETA_BLOCOS,
  LATENCIA
} from '../constants.ts';
import { projetoService } from '../services/projetoService.ts';
import { CONFIG } from '../services/config.ts';
import { simularLatencia } from '../services/latencia.ts';
import { obterMotor } from '../motor/motorReal.ts';
import type { MotorVanillaAdapter, BlocoUI } from '../motor/adapterVanilla.ts';

type AbaPainel = (typeof ABA_PAINEL)[keyof typeof ABA_PAINEL];
type FormatoPagina = (typeof FORMATO_PAGINA)[keyof typeof FORMATO_PAGINA];

/** Conteúdo inicial do protótipo (antes de abrir qualquer projeto). */
const BLOCOS_INICIAIS = [
  { id: 1, tipo: TIPO_BLOCO.CAPITULO, titulo: 'Introdução e Objetivos', nivel: 1 },
  { id: 2, tipo: TIPO_BLOCO.PARAGRAFO, texto: 'Este trabalho propõe um modelo matemático para análise estrutural de componentes aeroespaciais.', coluna: COLUNA.TEXTO },
  { id: 3, tipo: TIPO_BLOCO.FIGURA, legenda: 'Esquema cinemático do elemento.', arquivo: 'imagens/esquema.png', credito: 'Produção própria.' },
  { id: 4, tipo: TIPO_BLOCO.EQUACAO, expressao: '\\nabla \\times \\mathbf{E} = -\\frac{\\partial \\mathbf{B}}{\\partial t}', numero: '1.1' },
  { id: 5, tipo: TIPO_BLOCO.CITACAO, autor: 'SILVA, J.', ano: '2024', texto: 'A precisão numérica depende da discretização adequada.' }
];

/** Campos iniciais por tipo — tabela no lugar de um switch de criação. */
const CAMPOS_POR_TIPO = {
  [TIPO_BLOCO.PARAGRAFO]: { texto: 'Novo parágrafo editável.' },
  [TIPO_BLOCO.SECAO]: { titulo: 'Novo Título', nivel: 1 },
  [TIPO_BLOCO.CAPITULO]: { titulo: 'Novo Título', nivel: 1 },
  [TIPO_BLOCO.FIGURA]: { legenda: 'Legenda da nova figura.', arquivo: '', credito: '' },
  [TIPO_BLOCO.EQUACAO]: { expressao: 'f(x) = x^2', numero: '' },
  [TIPO_BLOCO.CITACAO]: { texto: '', autor: '', ano: '' }
};

/** Move um item de posição devolvendo uma lista nova (sem mutar a original). */
function moverItem<T>(lista: T[], oldIndex: number, newIndex: number): T[] {
  const nova = [...lista];
  const [removido] = nova.splice(oldIndex, 1);
  nova.splice(newIndex, 0, removido);
  return nova;
}

/**
 * Store reativa do Documento.
 * Responsável pelo estado local da UI; persistência e colaboração
 * devem ser conduzidas pelos serviços correspondentes.
 */
class DocumentoStore {
  nomeProjeto = $state<string>('TCC Engenharia 2026');
  statusSalvamento = $state<string>(STATUS_SALVAMENTO.SALVO);
  formatoPagina = $state<FormatoPagina>(FORMATO_PAGINA.ARTBOOK);
  abaPainel = $state<AbaPainel>(ABA_PAINEL.ESTRUTURA);
  blocoSelecionadoId = $state<string | number | null>(1);
  proximoId = $state<number>(BLOCOS_INICIAIS.length + 1);

  #motor: MotorVanillaAdapter | null = null;
  #desinscreverMotor: (() => void) | null = null;

  blocos = $state<BlocoUI[]>(BLOCOS_INICIAIS.map((b) => ({ ...b })));

  projetoAtivoId = $state<string | null>(null);
  projetoRevisao = $state<string | null>(null);

  get blocoSelecionado() {
    return this.blocos.find((b) => b.id === this.blocoSelecionadoId) || null;
  }

  async ligarMotor(motor: MotorVanillaAdapter): Promise<void> {
    if (this.#motor) return;
    this.#motor = motor;
    this.#desinscreverMotor = motor.on('change', () => {
      this.blocos = motor.blocosParaUI();
    });
    motor.inicializar(this.blocos);
  }

  async carregarProjeto(id: string | null): Promise<void> {
    if (!id) return;
    const resposta = await projetoService.carregar(id);
    this.projetoAtivoId = id;
    this.nomeProjeto = resposta.nome || id;
    if (!resposta.texto) return;
    // Modo real: o NDJSON entra no motor Vanilla, que vira a fonte de
    // verdade; a UI recebe a projeção (dados espalhados no topo) para que
    // árvore/inspetor mostrem o mesmo conteúdo.
    const motor = await obterMotor();
    const aberto = motor.carregarNDJSON(resposta.texto);
    if (!aberto.ok) throw new Error((aberto.erros || []).join('; '));
    this.projetoRevisao = resposta.revisao;
    this.blocos = motor.blocosParaUI();
    const estilo = motor.documento().estilo?.id;
    if (estilo && Object.values(FORMATO_PAGINA).includes(estilo)) {
      this.trocarFormato(estilo);
    }
    this.statusSalvamento = STATUS_SALVAMENTO.SALVO;
  }

  selecionarBloco(id: string | number): void {
    this.blocoSelecionadoId = id;
    if (this.#motor) this.#motor.selecionar(id);
  }

  inserirPretextuais() {
    if (!this.#motor) return null;
    const id = this.#motor.inserirPretextuais();
    this.blocos = this.#motor.blocosParaUI();
    this.blocoSelecionadoId = id;
    this.marcarAlterado();
    return id;
  }

  reordenarBlocos(oldIndex: number, newIndex: number): void {
    if (oldIndex === newIndex || oldIndex < 0 || newIndex < 0) return;
    if (oldIndex >= this.blocos.length || newIndex >= this.blocos.length) return;

    const reordenados = moverItem(this.blocos, oldIndex, newIndex);
    if (this.#motor) {
      this.#motor.reordenar(reordenados.map((b) => b.id));
      this.blocos = this.#motor.blocosParaUI();
    } else {
      this.blocos = reordenados;
    }
    this.marcarAlterado();
  }

  adicionarBloco(tipo: string): void {
    if (this.#motor) {
      // Defaults reais do registry, como a paleta do editor.
      const idReal = this.#motor.adicionarBloco(tipo);
      this.blocos = this.#motor.blocosParaUI();
      this.blocoSelecionadoId = idReal;
      this.marcarAlterado();
      return;
    }

    const novo = this.#criarBlocoVazio(tipo);
    this.blocos = [...this.blocos, novo];
    this.blocoSelecionadoId = novo.id;
    this.marcarAlterado();
  }

  /** Paleta agrupada por categoria (igual ao #paleta do editor real). */
  paleta() {
    if (this.#motor) return this.#motor.paleta();
    return [{
      nome: 'Blocos',
      tipos: PALETA_BLOCOS.map((i) => ({ tipo: i.tipo, label: i.rotulo, title: '' }))
    }];
  }

  removerBloco(id: string | number): void {
    const idx = this.blocos.findIndex((b) => b.id === id);
    if (idx === -1) return;

    if (this.#motor) {
      this.#motor.removerBloco(id);
      this.blocos = this.#motor.blocosParaUI();
    } else {
      this.blocos = this.blocos.filter((b) => b.id !== id);
    }
    if (this.blocoSelecionadoId === id) {
      this.blocoSelecionadoId = this.blocos[idx]?.id ?? this.blocos[0]?.id ?? null;
    }
    this.marcarAlterado();
  }

  atualizarBloco(id: string | number, patch: Record<string, unknown>): void {
    if (!this.#motor) {
      const idx = this.blocos.findIndex((b) => b.id === id);
      if (idx === -1) return;
      this.blocos[idx] = { ...this.blocos[idx], ...patch };
      this.marcarAlterado();
      return;
    }

    const tipo = this.blocos.find((b) => b.id === id)?.tipo;
    for (const [campo, valor] of Object.entries(patch)) {
      if (campo === 'coluna') {
        this.#motor.definirColuna(id, valor === COLUNA.NOTA ? COLUNA.NOTA : COLUNA.TEXTO);
        continue;
      }
      this.#motor.atualizarDados(id, this.#mapearCampoReal(campo, tipo), valor);
    }
    this.blocos = this.#motor.blocosParaUI();
    this.marcarAlterado();
  }

  marcarAlterado() {
    this.statusSalvamento = STATUS_SALVAMENTO.EDITANDO;
  }

  async salvar() {
    this.statusSalvamento = STATUS_SALVAMENTO.SALVANDO;
    try {
      await this.#persistir();
      this.statusSalvamento = STATUS_SALVAMENTO.SALVO;
    } catch {
      this.statusSalvamento = STATUS_SALVAMENTO.CONFLITO;
    }
  }

  trocarFormato(formato: string): void {
    if (!Object.values(FORMATO_PAGINA).includes(formato)) return;
    this.formatoPagina = formato;
    // O adapter fixa data-perfil-documento/data-composicao pelo catálogo real.
    if (this.#motor) this.#motor.definirPerfil(formato);
  }

  trocarAba(aba: string): void {
    if (!Object.values(ABA_PAINEL).includes(aba)) return;
    this.abaPainel = aba;
  }

  async #persistir() {
    if (CONFIG.USE_MOCK_BACKEND !== false || !this.projetoAtivoId) {
      return simularLatencia(LATENCIA.SALVAR_PROTOTIPO);
    }
    const motor = await obterMotor();
    // Se o motor nunca foi montado, o doc real ainda está vazio: semeia
    // com o modelo da UI. Depois de montado, `state.doc` é a verdade.
    if (motor.documento().blocks.length === 0) {
      motor.inicializar(this.blocos);
    }
    const { revisao } = await projetoService.salvar(this.projetoAtivoId, {
      ndjson: motor.serializarNDJSON(),
      revisao: this.projetoRevisao
    });
    this.projetoRevisao = revisao;
  }

  #mapearCampoReal(campo: string, tipo: string | undefined): string {
    if (campo === 'arquivo' && tipo === TIPO_BLOCO.FIGURA) return 'imagem';
    if (campo === 'expressao' && tipo === TIPO_BLOCO.EQUACAO) return 'latex';
    return campo;
  }

  #criarBlocoVazio(tipo: string): BlocoUI {
    const id = this.proximoId++;
    const campos = CAMPOS_POR_TIPO[tipo] || { texto: '' };
    return { id, tipo, coluna: COLUNA.TEXTO, ...campos };
  }
}

export const docStore = new DocumentoStore();
