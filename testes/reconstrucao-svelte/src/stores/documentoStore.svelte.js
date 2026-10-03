import {
  STATUS_SALVAMENTO,
  FORMATO_PAGINA,
  ABA_PAINEL,
  TIPO_BLOCO,
  COLUNA,
  ESTADO_VOIP
} from '../constants.js';
import { projetoService } from '../services/projetoService.js';
import { CONFIG } from '../services/config.js';
import { obterMotor } from '../motor/motorReal.js';

/**
 * Store reativa do Documento.
 * Responsável pelo estado local da UI; persistência e colaboração
 * devem ser conduzidas pelos serviços correspondentes.
 */
class DocumentoStore {
  nomeProjeto = $state('TCC Engenharia 2026');
  statusSalvamento = $state(STATUS_SALVAMENTO.SALVO);
  formatoPagina = $state(FORMATO_PAGINA.ARTBOOK);
  zoom = $state(100);
  abaPainel = $state(ABA_PAINEL.ESTRUTURA);
  blocoSelecionadoId = $state(1);
  proximoId = $state(6);

  #motor = null;
  #desinscreverMotor = null;

  blocos = $state([
    { id: 1, tipo: TIPO_BLOCO.CAPITULO, titulo: 'Introdução e Objetivos', nivel: 1 },
    { id: 2, tipo: TIPO_BLOCO.PARAGRAFO, texto: 'Este trabalho propõe um modelo matemático para análise estrutural de componentes aeroespaciais.', coluna: COLUNA.TEXTO },
    { id: 3, tipo: TIPO_BLOCO.FIGURA, legenda: 'Esquema cinemático do elemento.', arquivo: 'imagens/esquema.png', credito: 'Produção própria.' },
    { id: 4, tipo: TIPO_BLOCO.EQUACAO, expressao: '\\nabla \\times \\mathbf{E} = -\\frac{\\partial \\mathbf{B}}{\\partial t}', numero: '1.1' },
    { id: 5, tipo: TIPO_BLOCO.CITACAO, autor: 'SILVA, J.', ano: '2024', texto: 'A precisão numérica depende da discretização adequada.' }
  ]);

  salaColaboracao = $state(null);
  projetoAtivoId = $state(null);
  projetoRevisao = $state(null);

  get blocoSelecionado() {
    return this.blocos.find((b) => b.id === this.blocoSelecionadoId) || null;
  }

  async ligarMotor(motor) {
    if (this.#motor) return;
    this.#motor = motor;
    this.#desinscreverMotor = motor.on('change', () => {
      this.blocos = motor.blocosParaUI();
    });
    motor.inicializar(this.blocos);
  }

  async carregarProjeto(id) {
    if (!id) return;
    const resposta = await projetoService.carregar(id);
    this.projetoAtivoId = id;
    this.nomeProjeto = resposta.nome || id;
    if (resposta.texto) {
      // Modo real: o NDJSON entra no motor Vanilla, que vira a fonte de
      // verdade; a UI recebe a projeção (dados espalhados no topo) para que
      // árvore/inspetor mostrem o mesmo conteúdo.
      const motor = await obterMotor();
      const aberto = motor.carregarNDJSON(resposta.texto);
      if (!aberto.ok) throw new Error(aberto.erros.join('; '));
      this.projetoRevisao = resposta.revisao;
      this.blocos = motor.blocosParaUI();
      const estilo = motor.documento().estilo?.id;
      if (estilo && Object.values(FORMATO_PAGINA).includes(estilo)) {
        this.trocarFormato(estilo);
      }
      this.statusSalvamento = STATUS_SALVAMENTO.SALVO;
    }
  }

  selecionarBloco(id) {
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

  reordenarBlocos(oldIndex, newIndex) {
    if (oldIndex === newIndex || oldIndex < 0 || newIndex < 0) return;
    if (oldIndex >= this.blocos.length || newIndex >= this.blocos.length) return;

    if (this.#motor) {
      const novo = [...this.blocos];
      const [removido] = novo.splice(oldIndex, 1);
      novo.splice(newIndex, 0, removido);
      this.#motor.reordenar(novo.map((b) => b.id));
      this.blocos = this.#motor.blocosParaUI();
      this.marcarAlterado();
      return;
    }

    const novoArray = [...this.blocos];
    const [removido] = novoArray.splice(oldIndex, 1);
    novoArray.splice(newIndex, 0, removido);
    this.blocos = novoArray;
    this.marcarAlterado();
  }

  adicionarBloco(tipo) {
    if (this.#motor) {
      // Defaults reais do registry, como a paleta do editor.
      const idReal = this.#motor.adicionarBloco(tipo);
      this.blocos = this.#motor.blocosParaUI();
      this.blocoSelecionadoId = idReal;
      this.marcarAlterado();
      return;
    }

    const novo = this.#criarBlocoVazio(tipo);
    this.blocos.push(novo);
    this.blocoSelecionadoId = novo.id;
    this.marcarAlterado();
  }

  /** Paleta agrupada por categoria (igual ao #paleta do editor real). */
  paleta() {
    if (this.#motor) return this.#motor.paleta();
    return [{ nome: 'Blocos', tipos: PALETA_BLOCOS.map((i) => ({ tipo: i.tipo, label: i.rotulo, title: '' })) }];
  }

  removerBloco(id) {
    const idx = this.blocos.findIndex((b) => b.id === id);
    if (idx === -1) return;

    if (this.#motor) {
      this.#motor.removerBloco(id);
      this.blocos = this.#motor.blocosParaUI();
      if (this.blocoSelecionadoId === id) {
        this.blocoSelecionadoId = this.blocos[idx]?.id ?? this.blocos[0]?.id ?? null;
      }
      this.marcarAlterado();
      return;
    }

    this.blocos = this.blocos.filter((b) => b.id !== id);
    if (this.blocoSelecionadoId === id) {
      this.blocoSelecionadoId = this.blocos[idx] ? this.blocos[idx].id : this.blocos[0]?.id || null;
    }
    this.marcarAlterado();
  }

  atualizarBloco(id, patch) {
    if (this.#motor) {
      const tipo = this.blocos.find((b) => b.id === id)?.tipo;
      for (const [campo, valor] of Object.entries(patch)) {
        if (campo === 'coluna') {
          this.#motor.definirColuna(id, valor === COLUNA.NOTA ? 'nota' : 'texto');
          continue;
        }
        this.#motor.atualizarDados(id, this.#mapearCampoReal(campo, tipo), valor);
      }
      this.blocos = this.#motor.blocosParaUI();
      this.marcarAlterado();
      return;
    }

    const idx = this.blocos.findIndex((b) => b.id === id);
    if (idx === -1) return;

    this.blocos[idx] = { ...this.blocos[idx], ...patch };
    this.marcarAlterado();
  }

  marcarAlterado() {
    this.statusSalvamento = STATUS_SALVAMENTO.EDITANDO;
  }

  async salvar() {
    this.statusSalvamento = STATUS_SALVAMENTO.SALVANDO;
    try {
      if (CONFIG.USE_MOCK_BACKEND === false && this.projetoAtivoId) {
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
      } else {
        await this.#simularPersistencia();
      }
      this.statusSalvamento = STATUS_SALVAMENTO.SALVO;
    } catch {
      this.statusSalvamento = STATUS_SALVAMENTO.CONFLITO;
    }
  }

  iniciarSalaColaborativa() {
    this.salaColaboracao = {
      id: 'sala-' + Math.random().toString(36).slice(2, 7),
      estado: ESTADO_VOIP.ATIVO,
      participantes: 2
    };
  }

  encerrarSalaColaborativa() {
    this.salaColaboracao = null;
  }

  trocarFormato(formato) {
    if (!Object.values(FORMATO_PAGINA).includes(formato)) return;
    this.formatoPagina = formato;
    // O adapter fixa data-perfil-documento/data-composicao pelo catálogo real.
    if (this.#motor) this.#motor.definirPerfil(formato);
  }

  trocarAba(aba) {
    if (!Object.values(ABA_PAINEL).includes(aba)) return;
    this.abaPainel = aba;
  }

  #mapearCampoReal(campo, tipo) {
    if (campo === 'arquivo' && tipo === TIPO_BLOCO.FIGURA) return 'imagem';
    if (campo === 'expressao' && tipo === TIPO_BLOCO.EQUACAO) return 'latex';
    return campo;
  }

  #criarBlocoVazio(tipo) {
    const id = this.proximoId++;
    const base = { id, tipo, coluna: COLUNA.TEXTO };

    switch (tipo) {
      case TIPO_BLOCO.PARAGRAFO:
        return { ...base, texto: 'Novo parágrafo editável.' };
      case TIPO_BLOCO.SECAO:
      case TIPO_BLOCO.CAPITULO:
        return { ...base, titulo: 'Novo Título', nivel: 1 };
      case TIPO_BLOCO.FIGURA:
        return { ...base, legenda: 'Legenda da nova figura.', arquivo: '', credito: '' };
      case TIPO_BLOCO.EQUACAO:
        return { ...base, expressao: 'f(x) = x^2', numero: '' };
      case TIPO_BLOCO.CITACAO:
        return { ...base, texto: '', autor: '', ano: '' };
      default:
        return { ...base, texto: '' };
    }
  }

  #simularPersistencia() {
    return new Promise((resolve) => setTimeout(resolve, 400));
  }
}

export const docStore = new DocumentoStore();
