import * as st from '../state.ts';
import { esc } from '../blocks/registry/comum.ts';
import {
  emOrdemDeData, instanteDaData, lerEventos, lerEventosLivres, MAXIMO_DE_EVENTOS, MINIMO_DE_EVENTOS,
  modeloLinhaDoTempo, serializarEventos, textoDosEventos, type EventoSalvo,
} from '../blocks/linha-do-tempo.mts';
import { agendarAutoSalvar } from './persistencia.mts';

/** Uma linha da tabela. Pode estar em branco: só vai para o documento com texto. */
interface LinhaDaTabela extends EventoSalvo {
  id: number;
  /** O último nome salvo: apagar o texto todo não apaga o evento. */
  reserva: string;
}

type Dados = Record<string, unknown>;

const DESENHOS = [
  ['vertical', 'Vertical', '<path d="M4 1v14M8 4h7M8 12h7"/><circle cx="4" cy="4" r="1.8"/><circle cx="4" cy="12" r="1.8"/>'],
  ['datas-a-esquerda', 'Datas à esquerda', '<path d="M7 1v14M10.5 4H16M10.5 12H16M0 4h3.5M0 12h3.5"/><circle cx="7" cy="4" r="1.8"/><circle cx="7" cy="12" r="1.8"/>'],
  ['horizontal', 'Horizontal', '<path d="M1 6h14M2 11h4M10 11h4"/><circle cx="4" cy="6" r="1.8"/><circle cx="12" cy="6" r="1.8"/>'],
] as const;
const DISTANCIAS = [['sequencia', 'Igual entre eventos', ''], ['proporcional', 'Conforme as datas', '']] as const;
const ICONE_X = '<svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M3 3l8 8M11 3l-8 8" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>';
const ICONE_ALCA = `<svg width="8" height="14" viewBox="0 0 8 14" fill="currentColor" aria-hidden="true">${
  [3, 7, 11].map((y) => `<circle cx="2" cy="${y}" r="1.1"/><circle cx="6" cy="${y}" r="1.1"/>`).join('')}</svg>`;

const umaLinha = (texto: string) => texto.replace(/\s*\n\s*/gu, ' ');
/** A barra vertical separa os campos no documento; dentro de um campo ela o partiria. */
const semBarra = (texto: string) => umaLinha(texto).replace(/\|/gu, '/');
const normal = (texto: unknown) => serializarEventos(lerEventos(texto));

/**
 * O PAINEL da linha do tempo: opções do desenho, tabela de eventos (ou texto),
 * legenda e crédito.
 *
 * Mora em `.area`, fora do papel, ancorado na figura (regras do `AGENTS.md`):
 *   - coordenadas de CONTEÚDO de `.area` (rect + scroll), nunca da viewport;
 *   - sem clamp na janela: o painel rola junto com a folha;
 *   - à DIREITA da figura; sem espaço, à esquerda; sem lateral, abaixo dela.
 *
 * Quem digita grava no estado a cada tecla, e a folha é redesenhada na pausa.
 * O painel só é remontado quando o documento muda POR FORA (desfazer, Inspetor,
 * sala), para nunca tirar o cursor do lugar.
 */
export function criarPainelLinhaDoTempo({ paginas, area, renderizar, podeEditar }: {
  paginas: HTMLElement;
  area: HTMLElement;
  renderizar: () => unknown;
  podeEditar: () => boolean;
}) {
  const painel = document.createElement('div');
  painel.id = 'lt-painel';
  painel.className = 'lt-painel';
  painel.hidden = true;
  painel.setAttribute('role', 'dialog');
  painel.setAttribute('aria-label', 'Editar linha do tempo');
  area.append(painel);

  let blocoId: string | null = null;
  let linhas: LinhaDaTabela[] = [];
  let proximoId = 0;
  let escolhida: number | null = null;
  let modoTexto = false;
  let fechado = false;
  let apagado: { indice: number; linha: LinhaDaTabela } | null = null;
  /** O campo cuja digitação já tem um passo no desfazer. */
  let sessao = '';
  let valorAoEntrar = '';
  let opcoesMontadas = '';
  let espera: ReturnType<typeof setTimeout> | undefined;

  const q = <T extends HTMLElement>(seletor: string) => painel.querySelector<T>(seletor);
  const criarLinha = (evento: EventoSalvo = { rotulo: '', data: '', marco: false }): LinhaDaTabela => (
    { ...evento, id: ++proximoId, reserva: evento.rotulo });
  const noDocumento = (linha: LinhaDaTabela) => !!(linha.rotulo.trim() || linha.reserva || linha.data.trim());
  const textoDaTabela = () => serializarEventos(linhas.filter(noDocumento).map((linha) => (
    { rotulo: linha.rotulo.trim() || linha.reserva, data: linha.data.trim(), marco: linha.marco })));
  const linhaDe = (el: Element | null) => {
    const id = Number(el?.closest<HTMLElement>('.lt-linha')?.dataset.ltId);
    return linhas.find((linha) => linha.id === id) ?? null;
  };
  const blocoSelecionado = () => {
    const bloco = st.blocoPorId(st.selecao);
    return bloco?.tipo === 'linha-do-tempo' ? bloco : null;
  };
  const dadosDoBloco = (): Dados => (st.blocoPorId(blocoId)?.dados ?? {}) as Dados;
  const opcoesDe = (d: Dados) => JSON.stringify(
    [d.escala, d.orientacao, d.mostrarDatas, d.ocultarAviso, d.legenda, d.credito].map((valor) => valor ?? null));

  // --- gravação -------------------------------------------------------------
  /** `campo` identifica uma digitação contínua: ela é UM passo do desfazer. */
  function gravar(valores: Dados, campo = ''): void {
    const dados = dadosDoBloco();
    const mudancas = Object.entries(valores).filter(([chave, valor]) => (
      chave === 'eventos' ? normal(dados.eventos) !== normal(valor) : dados[chave] !== valor));
    if (!mudancas.length) return;
    if (!campo || sessao !== campo) st.checkpoint();
    sessao = campo;
    for (const [chave, valor] of mudancas) st.updateDados(blocoId, chave, valor);
    opcoesMontadas = opcoesDe(dadosDoBloco());
    agendarAutoSalvar();
    clearTimeout(espera);
    if (campo) espera = setTimeout(redesenhar, 200);
    else redesenhar();
  }
  const gravarTabela = (campo = '') => gravar({ eventos: textoDaTabela() }, campo);
  function redesenhar(): void {
    st.salvar();
    renderizar();
    marcarNaFolha();
    posicionar();
  }

  /** Relê o documento se alguém mudou os eventos por fora desta tabela. */
  function sincronizar(): boolean {
    const salvo = normal(dadosDoBloco().eventos);
    if (salvo === normal(textoDaTabela())) return false;
    linhas = lerEventos(salvo).map(criarLinha);
    escolhida = null;
    apagado = null;
    sessao = '';
    return true;
  }

  // --- montagem -------------------------------------------------------------
  const opcoes = (chave: string, atual: string, lista: ReadonlyArray<readonly [string, string, string]>, nome: string) => (
    `<span class="lt-nome">${nome}</span><div class="lt-escolha" role="radiogroup" aria-label="${nome}">`
    + lista.map(([valor, texto, icone]) => `<button type="button" role="radio" data-lt-opcao="${chave}" data-lt-valor="${valor}"`
      + ` aria-checked="${valor === atual}" tabindex="${valor === atual ? 0 : -1}">`
      + (icone ? `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true">${icone}</svg>` : '')
      + `${texto}</button>`).join('')
    + '</div>');

  function htmlDaLinha(linha: LinhaDaTabela, indice: number): string {
    const nome = esc(linha.rotulo || `evento ${indice + 1}`);
    const minimo = noDocumento(linha) && linhas.filter(noDocumento).length <= MINIMO_DE_EVENTOS;
    return `<div class="lt-linha" role="listitem" data-lt-id="${linha.id}">`
      + `<button type="button" class="lt-alca" data-lt-act="alca" title="Arraste para mover, ou use Alt com as setas" aria-label="Mover ${nome}: use Alt com as setas">${ICONE_ALCA}</button>`
      + `<button type="button" class="lt-icone" data-lt-act="marco" aria-pressed="${linha.marco}" aria-label="Marco: ${nome}" title="${linha.marco ? 'Marco (círculo cheio). Clique para voltar a evento comum' : 'Destacar como marco (círculo cheio)'}">`
      + `<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="5" fill="${linha.marco ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.5"/></svg></button>`
      + `<input type="text" data-lt-campo="data" value="${esc(linha.data)}" placeholder="Data" autocomplete="off" spellcheck="false" aria-label="Data do evento ${indice + 1}">`
      + `<textarea data-lt-campo="rotulo" rows="1" placeholder="Nome do evento" aria-label="Nome do evento ${indice + 1}">${esc(linha.rotulo)}</textarea>`
      + `<button type="button" class="lt-icone lt-apagar" data-lt-act="apagar" aria-label="Apagar ${nome}" title="${minimo ? `A figura precisa de pelo menos ${MINIMO_DE_EVENTOS} eventos` : 'Apagar'}"${minimo ? ' disabled' : ''}>${ICONE_X}</button>`
      + '<div class="lt-linha-aviso" hidden></div></div>';
  }

  function montar(): void {
    const dados = dadosDoBloco();
    const modelo = modeloLinhaDoTempo(dados);
    const foco = focoAtual();
    const rolagem = painel.scrollTop;
    opcoesMontadas = opcoesDe(dados);
    painel.innerHTML = `<div class="lt-topo"><strong>Linha do tempo</strong><button type="button" class="lt-icone" data-lt-act="fechar" aria-label="Fechar painel" title="Fechar">${ICONE_X}</button></div>`
      + `<div class="lt-opcoes">${opcoes('orientacao', modelo.orientacao, DESENHOS, 'Desenho')}`
      + opcoes('escala', modelo.escala, DISTANCIAS, 'Distância')
      + `<label class="lt-caixa"><input type="checkbox" data-lt-caixa="mostrarDatas"${modelo.mostrarDatas ? ' checked' : ''}> Mostrar as datas</label></div>`
      + (modoTexto
        ? `<div class="lt-texto"><textarea data-lt-texto rows="8" spellcheck="false" aria-label="Eventos, um por linha">${esc(textoDosEventos(linhas.filter(noDocumento)))}</textarea>`
          + '<p>Um evento por linha: Nome | data | marco. O marco é opcional.</p></div>'
        : '<div class="lt-cabecalho" aria-hidden="true"><span></span><span title="Marco">●</span><span>Data</span><span>Evento</span></div>'
          + `<div class="lt-tabela" role="list" aria-label="Eventos">${linhas.map(htmlDaLinha).join('')}</div>`)
      + '<div class="lt-rodape">'
      + (modoTexto ? '<span></span>' : `<button type="button" class="lt-botao" data-lt-act="adicionar"${linhas.length >= MAXIMO_DE_EVENTOS ? ` disabled title="A figura cabe até ${MAXIMO_DE_EVENTOS} eventos"` : ''}>+ Evento</button>`)
      + `<button type="button" class="lt-link" data-lt-act="texto">${modoTexto ? 'Voltar para a tabela' : 'Editar como texto'}</button></div>`
      + '<div class="lt-avisos"></div>'
      + '<div class="lt-identificacao">'
      + `<label for="lt-legenda">Legenda</label><input type="text" id="lt-legenda" data-lt-dado="legenda" value="${esc(String(dados.legenda ?? ''))}">`
      + `<label for="lt-credito">Crédito</label><input type="text" id="lt-credito" data-lt-dado="credito" value="${esc(String(dados.credito ?? ''))}"></div>`;
    painel.querySelectorAll<HTMLTextAreaElement>('.lt-linha textarea').forEach(ajustarAltura);
    atualizarAvisos();
    escolher(escolhida);
    painel.scrollTop = rolagem;
    foco?.();
  }

  /** Navegador sem `field-sizing`: a altura do nome é ajustada na mão. */
  function ajustarAltura(campo: HTMLTextAreaElement): void {
    if (CSS.supports('field-sizing', 'content')) return;
    campo.style.height = 'auto';
    campo.style.height = `${campo.scrollHeight + 2}px`;
  }

  /** Devolve quem recoloca o foco (e o cursor) depois de remontar. */
  function focoAtual(): (() => void) | null {
    const ativo = document.activeElement as HTMLElement | null;
    if (!ativo || !painel.contains(ativo)) return null;
    const atributo = ['data-lt-campo', 'data-lt-act', 'data-lt-dado', 'data-lt-caixa', 'data-lt-texto']
      .find((nome) => ativo.hasAttribute(nome));
    const escolha = ativo.dataset.ltOpcao;
    if (!atributo && !escolha) return null;
    const seletor = escolha ? `[data-lt-opcao="${escolha}"][aria-checked="true"]` : `[${atributo}="${ativo.getAttribute(atributo!)}"]`;
    const linhaAtiva = ativo.closest('.lt-linha');
    const posicao = linhaAtiva ? [...painel.querySelectorAll('.lt-linha')].indexOf(linhaAtiva) : -1;
    const texto = ativo instanceof HTMLTextAreaElement || (ativo instanceof HTMLInputElement && ativo.type === 'text') ? ativo : null;
    const cursor = texto ? [texto.selectionStart ?? 0, texto.selectionEnd ?? 0] : null;
    return () => {
      const raiz = posicao < 0 ? painel : painel.querySelectorAll<HTMLElement>('.lt-linha')[posicao];
      const novo = raiz?.querySelector<HTMLElement>(seletor);
      novo?.focus({ preventScroll: true });
      if (cursor && (novo instanceof HTMLTextAreaElement || novo instanceof HTMLInputElement)) novo.setSelectionRange(cursor[0], cursor[1]);
    };
  }

  function atualizarAvisos(): void {
    const caixa = q('.lt-avisos');
    if (!caixa) return;
    const modelo = modeloLinhaDoTempo(dadosDoBloco());
    const pelasDatas = modelo.escala === 'proporcional';
    // Data pela metade não é erro enquanto o cursor ainda está nela.
    const digitando = (document.activeElement as HTMLElement | null)?.dataset.ltCampo === 'data'
      ? linhaDe(document.activeElement) : null;
    let semData = 0;
    for (const linha of linhas) {
      const ruim = pelasDatas && noDocumento(linha) && instanteDaData(linha.data) === null;
      if (ruim) semData += 1;
      const recado = q(`[data-lt-id="${linha.id}"] .lt-linha-aviso`);
      if (!recado) continue;
      recado.hidden = !ruim || linha === digitando;
      recado.textContent = linha.data.trim() ? 'Não reconheci esta data. Use 25/02/1991, 02/1991 ou 1991.' : 'Falta a data.';
    }
    const partes: string[] = [];
    if (apagado) partes.push('<div class="lt-desfazer" role="status">Evento apagado<button type="button" data-lt-act="desfazer">Desfazer</button></div>');
    if (modelo.erro) partes.push(`<p class="lt-recado" role="status">${esc(modelo.erro)}</p>`);
    else if (semData && !digitando) {
      partes.push(`<p class="lt-recado" role="status">${semData === 1 ? 'Um evento está' : `${semData} eventos estão`} sem data reconhecida. Enquanto isso, a distância fica igual entre todos.</p>`);
    } else if (modelo.aviso && !modelo.ilustrativo && !semData) partes.push(`<p class="lt-recado" role="status">${esc(modelo.aviso)}</p>`);
    if (pelasDatas && !modelo.erro && emOrdemDeData(linhas.filter(noDocumento))) {
      partes.push('<p class="lt-recado">A lista não está na ordem das datas. <button type="button" class="lt-link" data-lt-act="ordenar">Ordenar</button></p>');
    }
    if (modelo.ilustrativo) {
      partes.push(`<div class="lt-recado">${modelo.orientacao === 'horizontal' && modelo.eventos.length > 4
        ? 'Com mais de quatro eventos, a horizontal continua na linha de baixo e a distância deixa de seguir as datas.'
        : 'Há datas muito próximas. Abri espaço entre elas para dar leitura.'}`
        + `<label class="lt-caixa"><input type="checkbox" data-lt-caixa="ocultarAviso"${dadosDoBloco().ocultarAviso === true ? '' : ' checked'}> Avisar isso na figura impressa</label></div>`);
    }
    const html = partes.join('');
    if (caixa.dataset.html !== html) { caixa.innerHTML = html; caixa.dataset.html = html; }
  }

  // --- ligação com a figura --------------------------------------------------
  const figura = () => (blocoId ? paginas.querySelector<HTMLElement>(`.linha-do-tempo[data-id="${CSS.escape(blocoId)}"]`) : null);

  function marcarNaFolha(): void {
    paginas.querySelectorAll('.lt-escolhido').forEach((el) => el.classList.remove('lt-escolhido'));
    if (painel.hidden || escolhida === null) return;
    const indice = linhas.filter(noDocumento).findIndex((linha) => linha.id === escolhida);
    if (indice >= 0) figura()?.querySelector(`[data-lt-evento="${indice}"]`)?.classList.add('lt-escolhido');
  }

  function escolher(id: number | null): void {
    escolhida = id;
    painel.querySelectorAll<HTMLElement>('.lt-linha').forEach((el) => el.classList.toggle('lt-atual', Number(el.dataset.ltId) === id));
    marcarNaFolha();
  }

  function focar(linha: LinhaDaTabela | undefined, campo: 'data' | 'rotulo'): void {
    const alvo = linha && q<HTMLInputElement | HTMLTextAreaElement>(`[data-lt-id="${linha.id}"] [data-lt-campo="${campo}"]`);
    if (!alvo) return;
    alvo.focus({ preventScroll: true });
    alvo.select();
    // Rola só o painel: `scrollIntoView` levaria a folha junto.
    const caixa = alvo.getBoundingClientRect();
    const limite = painel.getBoundingClientRect();
    if (caixa.bottom > limite.bottom - 8) painel.scrollTop += caixa.bottom - limite.bottom + 16;
    else if (caixa.top < limite.top + 8) painel.scrollTop -= limite.top - caixa.top + 16;
  }

  function posicionar(): void {
    const alvo = painel.hidden ? null : figura()?.getBoundingClientRect();
    if (!alvo) return;
    const caixa = area.getBoundingClientRect();
    const x = alvo.left - caixa.left + area.scrollLeft;
    const y = alvo.top - caixa.top + area.scrollTop;
    const largura = painel.offsetWidth;
    const cabeDireita = x - area.scrollLeft + alvo.width + largura + 16 < area.clientWidth;
    const cabeEsquerda = x - largura - 12 >= 0;
    const esquerda = cabeDireita ? x + alvo.width + 12 : cabeEsquerda ? x - largura - 12
      : Math.max(0, Math.min(x, area.scrollLeft + area.clientWidth - largura - 12));
    painel.style.left = `${Math.round(esquerda)}px`;
    painel.style.top = `${Math.round(cabeDireita || cabeEsquerda ? Math.max(0, y - 4) : y + alvo.height + 12)}px`;
    painel.style.maxHeight = `${Math.max(200, area.clientHeight - 24)}px`;
  }

  function atualizar(): void {
    const bloco = blocoSelecionado();
    if (!bloco || !podeEditar()) {
      const estava = !painel.hidden;
      painel.hidden = true;
      blocoId = null;
      escolhida = null;
      if (estava) marcarNaFolha();
      return;
    }
    if (bloco.id !== blocoId) {
      blocoId = bloco.id;
      linhas = lerEventos(bloco.dados?.eventos).map(criarLinha);
      escolhida = null;
      modoTexto = false;
      fechado = false;
      apagado = null;
      sessao = '';
      montar();
    } else if (sincronizar() || opcoesMontadas !== opcoesDe(dadosDoBloco())) {
      sessao = '';
      montar();
    }
    painel.hidden = fechado;
    marcarNaFolha();
    posicionar();
  }

  // --- ações ----------------------------------------------------------------
  function inserir(indice: number): void {
    // Uma linha em branco por vez: a que já existe recebe o cursor.
    const vazia = linhas.find((linha) => !noDocumento(linha));
    if (!vazia && linhas.length >= MAXIMO_DE_EVENTOS) return;
    const linha = vazia ?? criarLinha();
    if (!vazia) linhas.splice(indice, 0, linha);
    apagado = null;
    escolhida = linha.id;
    montar();
    focar(linha, 'data');
  }

  function mover(linha: LinhaDaTabela, passo: number): void {
    const de = linhas.indexOf(linha);
    const para = de + passo;
    if (para < 0 || para >= linhas.length) return;
    linhas.splice(para, 0, ...linhas.splice(de, 1));
    gravarTabela();
    montar();
  }

  const acoes: Record<string, (linha: LinhaDaTabela | null) => void> = {
    fechar() { fechado = true; escolhida = null; atualizar(); },
    adicionar() { inserir(linhas.length); },
    marco(linha) {
      if (!linha) return;
      linha.marco = !linha.marco;
      gravarTabela();
      montar();
    },
    apagar(linha) {
      if (!linha) return;
      const indice = linhas.indexOf(linha);
      const salvo = noDocumento(linha);
      if (salvo && linhas.filter(noDocumento).length <= MINIMO_DE_EVENTOS) return;
      linhas.splice(indice, 1);
      apagado = salvo ? { indice, linha } : null;
      escolhida = null;
      gravarTabela();
      montar();
      (q('[data-lt-act="desfazer"]') ?? q('[data-lt-act="adicionar"]'))?.focus({ preventScroll: true });
    },
    desfazer() {
      if (!apagado) return;
      const { indice, linha } = apagado;
      linhas.splice(indice, 0, linha);
      apagado = null;
      escolhida = linha.id;
      gravarTabela();
      montar();
      focar(linha, 'rotulo');
    },
    ordenar() {
      const ordenados = emOrdemDeData(linhas.filter(noDocumento));
      if (!ordenados) return;
      linhas = [...ordenados, ...linhas.filter((linha) => !noDocumento(linha))];
      gravarTabela();
      montar();
    },
    texto() {
      modoTexto = !modoTexto;
      linhas = lerEventos(dadosDoBloco().eventos).map(criarLinha);
      escolhida = null;
      apagado = null;
      montar();
      if (modoTexto) q('[data-lt-texto]')?.focus({ preventScroll: true });
    },
  };

  painel.addEventListener('click', (evento) => {
    const botao = (evento.target as Element).closest<HTMLButtonElement>('button');
    if (!botao || botao.disabled) return;
    // Remontar tira o botão da página ANTES de o clique chegar ao documento, e
    // quem fecha coisas em "clique fora" não o reconheceria como do painel.
    setTimeout(() => {
      if (!podeEditar() || !blocoId || !botao.isConnected) return;
      const { ltOpcao, ltValor, ltAct } = botao.dataset;
      const indice = linhas.findIndex((linha) => linha === linhaDe(botao));
      if (sincronizar()) montar();
      if (ltOpcao) { gravar({ [ltOpcao]: ltValor }); montar(); q(`[data-lt-opcao="${ltOpcao}"][data-lt-valor="${ltValor}"]`)?.focus({ preventScroll: true }); }
      else if (ltAct) acoes[ltAct]?.(linhas[indice] ?? null);
    }, 0);
  });

  painel.addEventListener('change', (evento) => {
    const caixa = evento.target as HTMLInputElement;
    const chave = caixa.dataset.ltCaixa;
    if (!chave || !podeEditar()) return;
    // O documento guarda a dispensa do aviso; a caixa mostra o contrário.
    gravar({ [chave]: chave === 'ocultarAviso' ? !caixa.checked : caixa.checked });
    atualizarAvisos();
    q(`[data-lt-caixa="${chave}"]`)?.focus({ preventScroll: true });
  });

  painel.addEventListener('input', (evento) => {
    const campo = evento.target as HTMLInputElement | HTMLTextAreaElement;
    if (!podeEditar()) return;
    if (campo.dataset.ltDado) {
      gravar({ [campo.dataset.ltDado]: campo.value }, campo.dataset.ltDado);
      return;
    }
    if (campo.hasAttribute('data-lt-texto')) {
      linhas = lerEventosLivres(campo.value).map(criarLinha);
      gravarTabela('texto');
      atualizarAvisos();
      return;
    }
    const chave = campo.dataset.ltCampo as 'data' | 'rotulo' | undefined;
    if (!chave) return;
    const indice = linhas.findIndex((linha) => linha === linhaDe(campo));
    const digitado = semBarra(campo.value);
    if (sincronizar()) {
      // A sala mudou a lista no meio da digitação: a tecla vale na lista nova.
      if (!linhas[indice]) { montar(); return; }
      linhas[indice][chave] = digitado;
      escolhida = linhas[indice].id;
      montar();
    }
    const linha = linhas[indice];
    if (!linha) return;
    linha[chave] = digitado;
    if (campo instanceof HTMLTextAreaElement) ajustarAltura(campo);
    apagado = null;
    gravarTabela(`${chave}-${linha.id}`);
    atualizarAvisos();
  });

  painel.addEventListener('focusin', (evento) => {
    const campo = evento.target as HTMLElement;
    if (campo instanceof HTMLInputElement || campo instanceof HTMLTextAreaElement) valorAoEntrar = campo.value;
    const linha = linhaDe(campo);
    if (linha && linha.id !== escolhida) escolher(linha.id);
  });
  painel.addEventListener('focusout', (evento) => {
    const campo = evento.target as HTMLTextAreaElement;
    const linha = linhaDe(campo);
    sessao = '';
    if (linha && campo.dataset.ltCampo === 'rotulo') {
      if (linha.rotulo.trim()) linha.reserva = linha.rotulo.trim();
      else if (linha.reserva) { linha.rotulo = linha.reserva; campo.value = linha.reserva; }
    }
    // Depois do foco chegar ao destino: é ele quem diz se a data está pronta.
    if (campo.dataset.ltCampo) setTimeout(atualizarAvisos, 0);
  });

  /** Colar várias linhas (planilha, e-mail) cria um evento por linha. */
  painel.addEventListener('paste', (evento) => {
    const campo = evento.target as HTMLElement;
    const linha = linhaDe(campo);
    const texto = evento.clipboardData?.getData('text/plain') ?? '';
    if (!linha || !podeEditar() || !/\n/u.test(texto.trim())) return;
    evento.preventDefault();
    const indice = linhas.indexOf(linha);
    const novas = lerEventosLivres(texto).map(criarLinha);
    linhas.splice(noDocumento(linha) ? indice + 1 : indice, noDocumento(linha) ? 0 : 1, ...novas);
    escolhida = novas.at(-1)?.id ?? null;
    apagado = null;
    gravarTabela();
    montar();
    focar(novas.at(-1), 'rotulo');
  });

  painel.addEventListener('keydown', (evento) => {
    const alvo = evento.target as HTMLElement;
    // Num botão do painel, Delete chegaria ao atalho que apaga o bloco selecionado.
    if (evento.key === 'Delete' || evento.key === 'Backspace') { evento.stopPropagation(); return; }
    if (evento.isComposing) return;
    if (evento.key === 'Escape') {
      evento.preventDefault();
      evento.stopPropagation();
      if (!(alvo instanceof HTMLTextAreaElement || (alvo instanceof HTMLInputElement && alvo.type === 'text'))) { acoes.fechar(null); return; }
      if (alvo.value !== valorAoEntrar) {
        alvo.value = valorAoEntrar;
        alvo.dispatchEvent(new Event('input', { bubbles: true }));
      }
      alvo.blur();
      return;
    }
    if (alvo.dataset.ltOpcao && /^Arrow(?:Left|Right|Up|Down)$/u.test(evento.key)) {
      evento.preventDefault();
      const irmaos = [...alvo.parentElement!.children] as HTMLElement[];
      const passo = evento.key === 'ArrowRight' || evento.key === 'ArrowDown' ? 1 : -1;
      irmaos[(irmaos.indexOf(alvo) + passo + irmaos.length) % irmaos.length].click();
      return;
    }
    const linha = linhaDe(alvo);
    if (!linha) return;
    if (evento.altKey && (evento.key === 'ArrowUp' || evento.key === 'ArrowDown')) {
      evento.preventDefault();
      if (!podeEditar()) return;
      const campo = alvo.dataset.ltCampo as 'data' | 'rotulo' | undefined;
      mover(linha, evento.key === 'ArrowUp' ? -1 : 1);
      if (campo) focar(linha, campo);
      else q(`[data-lt-id="${linha.id}"] .lt-alca`)?.focus({ preventScroll: true });
      return;
    }
    if (evento.key === 'Enter' && alvo.dataset.ltCampo) {
      evento.preventDefault();
      if (alvo.dataset.ltCampo === 'data') focar(linha, 'rotulo');
      else if (podeEditar()) inserir(linhas.indexOf(linha) + 1);
    }
  });

  painel.addEventListener('pointerdown', (evento) => {
    const alca = (evento.target as Element).closest<HTMLElement>('.lt-alca');
    const linha = linhaDe(alca);
    const item = alca?.closest<HTMLElement>('.lt-linha');
    if (!linha || !item || evento.button !== 0 || !podeEditar()) return;
    evento.preventDefault();
    alca!.focus({ preventScroll: true });
    const lista = item.parentElement!;
    item.classList.add('lt-arrastando');
    const arrastar = (e: PointerEvent) => {
      const seguinte = [...lista.children].filter((el) => el !== item).find((el) => {
        const caixa = el.getBoundingClientRect();
        return e.clientY < caixa.top + caixa.height / 2;
      }) ?? null;
      if (item.nextElementSibling !== seguinte) lista.insertBefore(item, seguinte);
    };
    const soltar = () => {
      window.removeEventListener('pointermove', arrastar);
      window.removeEventListener('pointerup', soltar);
      window.removeEventListener('pointercancel', soltar);
      item.classList.remove('lt-arrastando');
      if (!item.isConnected) return;
      const ordem = [...lista.children].map((el) => Number((el as HTMLElement).dataset.ltId));
      linhas.sort((a, b) => ordem.indexOf(a.id) - ordem.indexOf(b.id));
      escolhida = linha.id;
      gravarTabela();
      montar();
      q(`[data-lt-id="${linha.id}"] .lt-alca`)?.focus({ preventScroll: true });
    };
    window.addEventListener('pointermove', arrastar);
    window.addEventListener('pointerup', soltar);
    window.addEventListener('pointercancel', soltar);
  });

  // --- quando reler o documento ---------------------------------------------
  // `setTimeout(0)` e não microtarefa: microtarefas rodam ENTRE os ouvintes do
  // mesmo evento, e o painel leria o estado antes de o editor mudar a seleção.
  document.addEventListener('click', (evento) => {
    const alvo = evento.target as Element;
    if (painel.contains(alvo)) return;
    const naFolha = paginas.contains(alvo) ? alvo.closest<HTMLElement>('.linha-do-tempo') : null;
    const indice = Number(naFolha && alvo.closest<HTMLElement>('[data-lt-evento]')?.dataset.ltEvento || NaN);
    setTimeout(() => {
      if (naFolha) fechado = false;
      atualizar();
      const linha = linhas.filter(noDocumento)[indice];
      if (!linha || painel.hidden || naFolha?.dataset.id !== blocoId || modoTexto) return;
      escolher(linha.id);
      // No toque, o foco abriria o teclado por cima da figura.
      if (!matchMedia('(pointer: coarse)').matches) focar(linha, 'rotulo');
    }, 0);
  }, true);
  document.addEventListener('keyup', () => { setTimeout(atualizar, 0); });
  // A folha foi redesenhada (desfazer, Inspetor, sala): a figura é outro nó.
  let quadro = 0;
  const observador = new MutationObserver(() => {
    if (quadro || (!blocoId && !blocoSelecionado())) return;
    quadro = requestAnimationFrame(() => { quadro = 0; atualizar(); });
  });
  observador.observe(paginas, { childList: true, subtree: true });
  window.addEventListener('resize', posicionar);

  atualizar();
}
