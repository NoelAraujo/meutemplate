import * as st from '../state.ts';
import { estado } from '../app/estado.ts';
import { extrair } from '../ia/extrair.mts';
import { normalizar } from '../ia/normalizar.mts';
import { montarPacote, resumoTamanho } from '../ia/pacote.mts';
import { selecionarTrecho } from '../ia/trecho.mts';
import { comparar } from '../ia/comparar.mts';
import { realcarAlteracoesIA } from './realce-ia.mts';
import { aplicarRespostaIA } from './aplicar-resposta-ia.mts';
import { assinaturaDoTrecho, trechoMudou, type ExportacaoPendente } from '../ia/aplicar.mts';
import { paraNDJSON, serializar } from '../projeto.mts';
import { atualizarArquivosAgente, avisoRapido } from './persistencia.mts';

const CHAVE_PENDENTE = 'artbook.ia.exportacao-pendente.v1';
const LIMITE_TOKENS_PADRAO = 24_000;

type Bloco = (typeof st.doc.blocks)[number];
type Revisao = {
  ids: string[];
  originais: Bloco[];
  novos: Bloco[];
  pendente: ExportacaoPendente | null;
  mudou: boolean;
  comparacao: ReturnType<typeof comparar>;
  erros: string[];
  reparos: string[];
  avisos: string[];
  aplicar?: () => void | Promise<void>;
  aoAplicar?: () => void;
};

// O menu da IA é DESENHADO pelo shell Svelte, junto dos outros quatro — a lista
// está em `svelte/src/menus/menus-da-barra.ts`. Aqui fica só o comportamento,
// ligado pelos mesmos ids de sempre.
const modal = document.createElement('div');
modal.className = 'modal ia-modal';
modal.hidden = true;
modal.setAttribute('role', 'presentation');
modal.innerHTML = `
  <section class="modal-conteudo modal-grande" role="dialog" aria-modal="true" aria-labelledby="ia-titulo">
    <div class="modal-topo"><div><h2 id="ia-titulo"></h2><p id="ia-subtitulo" class="modal-sub"></p></div>
      <button class="modal-x" type="button" aria-label="Fechar">✕</button></div>
    <div class="ia-corpo" id="ia-corpo"></div>
    <div class="modal-botoes" id="ia-botoes"></div>
  </section>`;
document.body.append(modal);
const titulo = modal.querySelector<HTMLElement>('#ia-titulo')!;
const subtitulo = modal.querySelector<HTMLElement>('#ia-subtitulo')!;
const corpo = modal.querySelector<HTMLElement>('#ia-corpo')!;
const botoes = modal.querySelector<HTMLElement>('#ia-botoes')!;
const botaoFechar = modal.querySelector<HTMLButtonElement>('.modal-x')!;
/** Falha cedo e com o nome do elemento: quem desenha o menu é o shell Svelte
 *  (`svelte/src/menus/menus-da-barra.ts`), então um id fora de sincronia aqui
 *  seria um `null` silencioso longe da causa. */
function doMenuIa<T extends HTMLElement = HTMLElement>(id: string): T {
  const achado = document.getElementById(id);
  if (!achado) throw new Error(`O menu da IA precisa de #${id} (ver svelte/src/menus/menus-da-barra.ts).`);
  return achado as T;
}
const botaoCopiarMenu = doMenuIa<HTMLButtonElement>('ia-copiar');
const botaoColarMenu = doMenuIa<HTMLButtonElement>('ia-colar');
const botaoAtualizarArquivos = doMenuIa<HTMLButtonElement>('ia-atualizar-arquivos');
const avisoSala = doMenuIa('ia-bloqueio-sala');
let revisaoAtual: Revisao | null = null;

function emSala(): boolean {
  const status = document.getElementById('status-colaboracao');
  return !!estado.salaColaborativa?.sessao || (!!status && !status.hidden);
}
function sincronizarSala(): void {
  const bloqueado = emSala();
  botaoCopiarMenu.disabled = bloqueado;
  botaoColarMenu.disabled = bloqueado;
  avisoSala.hidden = !bloqueado;
}
const statusSala = document.getElementById('status-colaboracao');
if (statusSala) new MutationObserver(sincronizarSala).observe(statusSala, { attributes: true, attributeFilter: ['hidden'] });
new MutationObserver(sincronizarSala).observe(document.documentElement, { attributes: true, attributeFilter: ['data-colaboracao'] });
sincronizarSala();

function abrirModal(nome: string, descricao: string): void {
  titulo.textContent = nome;
  subtitulo.textContent = descricao;
  corpo.replaceChildren();
  botoes.replaceChildren();
  modal.hidden = false;
  modal.querySelector<HTMLButtonElement>('.modal-x')?.focus();
}
function fecharModal(): void { modal.hidden = true; revisaoAtual = null; }
botaoFechar.addEventListener('click', fecharModal);
modal.addEventListener('pointerdown', (evento) => { if (evento.target === modal) fecharModal(); });
modal.addEventListener('keydown', (evento) => { if (evento.key === 'Escape') { evento.preventDefault(); fecharModal(); } });

function botao(texto: string, acao: () => void | Promise<void>, classe = ''): HTMLButtonElement {
  const el = document.createElement('button');
  el.type = 'button';
  el.textContent = texto;
  if (classe) el.className = classe;
  el.addEventListener('click', () => { void acao(); });
  return el;
}
function selecionarOpcao<T extends string>(label: string, options: Array<{ value: T; text: string }>, value: T): HTMLSelectElement {
  const rotulo = document.createElement('label');
  rotulo.textContent = label;
  const select = document.createElement('select');
  select.className = 'ia-select';
  for (const option of options) {
    const item = document.createElement('option'); item.value = option.value; item.textContent = option.text; select.append(item);
  }
  select.value = value;
  rotulo.append(select); corpo.append(rotulo);
  return select;
}
function blocoAtual(id = st.selecao): Bloco | undefined { return st.doc.blocks.find((bloco) => bloco.id === id); }
function idsDaSelecao(tipo: string, idAncora = st.selecao): string[] {
  const blocos = st.doc.blocks;
  if (tipo === 'documento') return selecionarTrecho(blocos, { tipo: 'documento' });
  const selecionado = blocoAtual(idAncora);
  if (!selecionado) return [];
  if (tipo === 'selecionado') return selecionarTrecho(blocos, { tipo: 'blocos', ids: [selecionado.id] });
  const indice = blocos.findIndex(({ id }) => id === selecionado.id);
  let capitulo: Bloco | undefined;
  let secao: Bloco | undefined;
  for (let i = indice; i >= 0; i -= 1) {
    if (!capitulo && blocos[i].tipo === 'capitulo') capitulo = blocos[i];
    if (!secao && blocos[i].tipo === 'secao') secao = blocos[i];
  }
  const alvo = tipo === 'capitulo' ? capitulo : secao;
  if (!alvo) return [];
  return selecionarTrecho(blocos, { tipo: tipo as 'capitulo' | 'secao', id: alvo.id });
}
function tituloBloco(bloco: Bloco): string {
  const campo = bloco.dados.titulo ?? bloco.dados.texto ?? bloco.dados.nome ?? bloco.tipo;
  const valor = String(campo ?? '').replace(/\s+/gu, ' ').trim();
  return valor ? `${bloco.tipo}: ${valor.slice(0, 70)}` : bloco.tipo;
}

function montarDialogoCopia(forcado?: { tipo: 'capitulo' | 'secao'; id: string }): void {
  if (emSala()) return;
  abrirModal('Copiar para a IA', 'O texto será enviado ao serviço de IA que você escolher ao colar.');
  const opcoes: Array<{ value: 'documento' | 'capitulo' | 'secao' | 'selecionado'; text: string }> = [
    { value: 'documento', text: 'Documento inteiro' },
  ];
  if (idsDaSelecao('capitulo', forcado?.id).length) opcoes.push({ value: 'capitulo', text: 'Capítulo atual' });
  if (idsDaSelecao('secao', forcado?.id).length) opcoes.push({ value: 'secao', text: 'Seção atual' });
  if (blocoAtual(forcado?.id)) opcoes.push({ value: 'selecionado', text: 'Bloco selecionado' });
  const valorInicial = forcado && opcoes.some((item) => item.value === forcado.tipo) ? forcado.tipo : opcoes.at(-1)!.value;
  const select = selecionarOpcao('Trecho', opcoes, valorInicial);
  const limiteLabel = document.createElement('label');
  limiteLabel.textContent = 'Avisar acima desta estimativa de tokens';
  const limite = document.createElement('input'); limite.type = 'number'; limite.min = '1'; limite.step = '1000'; limite.value = sessionStorage.getItem('artbook.ia.limite-tokens') || String(LIMITE_TOKENS_PADRAO); limite.className = 'ia-numero';
  limite.addEventListener('change', () => sessionStorage.setItem('artbook.ia.limite-tokens', String(Math.max(1, Number(limite.value) || LIMITE_TOKENS_PADRAO))));
  limiteLabel.append(limite); corpo.append(limiteLabel);
  const resumo = document.createElement('p'); resumo.className = 'ia-medida'; corpo.append(resumo);
  const texto = document.createElement('textarea'); texto.className = 'ia-pacote'; texto.readOnly = true; texto.setAttribute('aria-label', 'Pacote para copiar'); corpo.append(texto);
  const passo = document.createElement('p'); passo.className = 'ia-passo'; passo.textContent = '1. Cole no ChatGPT, Claude ou Gemini. 2. Escreva seu pedido no fim. 3. Copie a resposta inteira e volte aqui.'; corpo.append(passo);
  const atualizar = (): string[] => {
    const ids = idsDaSelecao(select.value, forcado?.id);
    if (!ids.length) throw new Error('Este trecho não está mais disponível. Escolha outra seleção.');
    const perfil = st.doc.estilo?.id || 'artbook';
    texto.value = montarPacote({ doc: st.doc, idsDoTrecho: ids, perfil });
    resumo.textContent = resumoTamanho(texto.value, Number(limite.value));
    resumo.classList.toggle('ia-contexto-alto', resumo.textContent.includes('considere escolher um trecho menor'));
    return ids;
  };
  select.addEventListener('change', () => { try { atualizar(); } catch (erro) { resumo.textContent = (erro as Error).message; } });
  try { atualizar(); } catch (erro) { resumo.textContent = (erro as Error).message; }
  botoes.append(
    botao('Cancelar', fecharModal),
    botao('Copiar', async () => {
      try {
        const ids = atualizar();
        const assinatura = await assinaturaDoTrecho(st.doc.blocks.filter(({ id }) => ids.includes(id)));
        const pacote = texto.value;
        try {
          await navigator.clipboard.writeText(pacote);
          sessionStorage.setItem(CHAVE_PENDENTE, JSON.stringify({ ids, assinatura, instante: Date.now() }));
          passo.textContent = 'Copiado. Cole no ChatGPT, Claude ou Gemini, escreva o pedido no fim e traga a resposta inteira de volta.';
          fecharModal();
        } catch {
          texto.focus(); texto.select();
          sessionStorage.setItem(CHAVE_PENDENTE, JSON.stringify({ ids, assinatura, instante: Date.now() }));
          passo.textContent = 'O navegador não liberou a cópia automática. O texto está selecionado: use Ctrl+C (ou ⌘C) e depois cole no serviço de IA.';
          botoes.replaceChildren(botao('Fechar', fecharModal));
        }
      } catch (erro) { resumo.textContent = (erro as Error).message; }
    }, 'principal'),
  );
}

function pendenteSalvo(): ExportacaoPendente | null {
  try {
    const valor = JSON.parse(sessionStorage.getItem(CHAVE_PENDENTE) || 'null') as { ids?: unknown; assinatura?: unknown } | null;
    if (!valor || !Array.isArray(valor.ids) || valor.ids.some((id) => typeof id !== 'string') || typeof valor.assinatura !== 'string') return null;
    return { ids: valor.ids as string[], assinatura: valor.assinatura };
  } catch { return null; }
}
function referenciasExistentes(blocos: readonly Bloco[]): string[] {
  return blocos.filter(({ tipo }) => tipo === 'referencia').map(({ dados }) => String(dados.chave ?? '')).filter(Boolean);
}
function imagensExistentes(blocos: readonly Bloco[]): string[] {
  const saida: string[] = [];
  for (const bloco of blocos) {
    const imagem = bloco.tipo === 'figura' ? bloco.dados.imagem : null;
    if (typeof imagem === 'string' && imagem) saida.push(imagem);
    if (Array.isArray(bloco.dados.linhas)) for (const linha of bloco.dados.linhas) {
      const imagemLinha = linha && typeof linha === 'object' ? (linha as { figura?: { imagem?: unknown } }).figura?.imagem : null;
      if (typeof imagemLinha === 'string' && imagemLinha) saida.push(imagemLinha);
    }
  }
  return saida;
}
function erroComoTexto(problema: { mensagem: string; paraIA?: string }): string { return problema.paraIA ? `${problema.mensagem} ${problema.paraIA}` : problema.mensagem; }
function prepararRevisao(raw: string): Revisao {
  const pendente = pendenteSalvo();
  const ids = [...(pendente?.ids ?? st.doc.blocks.map(({ id }) => id))];
  const originais = ids.flatMap((id) => { const bloco = st.doc.blocks.find((item) => item.id === id); return bloco ? [bloco] : []; });
  const fora = st.doc.blocks.filter(({ id }) => !ids.includes(id));
  const extraido = raw.trim() ? extrair(raw) : { objetos: [], cabecalho: null, problemas: [] };
  const normalizado = normalizar(extraido, {
    perfil: st.doc.estilo?.id || 'artbook', novoId: st.novoIdBloco,
    idsDoTrecho: ids, idsForaDoTrecho: fora.map(({ id }) => id),
    imagensDoProjeto: imagensExistentes(st.doc.blocks), chavesDeReferencia: referenciasExistentes(st.doc.blocks),
  });
  const mudou = pendente ? true : false;
  const comparacao = comparar(originais, normalizado.blocos);
  return {
    ids, originais, novos: normalizado.blocos as Bloco[], pendente, mudou, comparacao,
    erros: [...extraido.problemas.filter(({ codigo }) => codigo !== 'texto-extra').map(({ mensagem, paraIA }) => erroComoTexto({ mensagem, paraIA })), ...normalizado.erros.map(({ mensagem, paraIA }) => erroComoTexto({ mensagem, paraIA }))],
    reparos: [...extraido.problemas.filter(({ codigo }) => codigo === 'texto-extra').map(({ mensagem }) => mensagem), ...normalizado.reparos.map(({ mensagem }) => mensagem)],
    avisos: normalizado.avisos.map(({ mensagem }) => mensagem),
  };
}

function listaProblemas(secao: string, itens: string[], classe: string, recolhida = false): HTMLElement | null {
  if (!itens.length) return null;
  const box = document.createElement('details'); box.className = `ia-problemas ${classe}`; box.open = !recolhida;
  const sumario = document.createElement('summary'); sumario.textContent = `${secao} (${itens.length})`; box.append(sumario);
  const lista = document.createElement('ul'); for (const item of itens) { const li = document.createElement('li'); li.textContent = item; lista.append(li); }
  box.append(lista); return box;
}
function desenharComparacao(revisao: Revisao): void {
  const { comparacao } = revisao;
  const lista = document.createElement('div'); lista.className = 'ia-mudancas';
  const adicionar = (rotulo: string, ids: string[], tipo: 'antes' | 'depois' | 'ambos') => {
    for (const id of ids) {
      const antes = revisao.originais.find((bloco) => bloco.id === id);
      const depois = revisao.novos.find((bloco) => bloco.id === id);
      const linha = document.createElement('article'); linha.className = `ia-mudanca ia-${tipo}`;
      const descricao = comparacao.movidos.includes(id) && comparacao.alterados.some((item) => item.id === id) ? 'Movido e alterado' : rotulo;
      const tituloLinha = document.createElement('strong'); tituloLinha.textContent = `${descricao} · ${tituloBloco(depois || antes!)}`; linha.append(tituloLinha);
      if (tipo === 'ambos') {
        const campos = comparacao.alterados.find((item) => item.id === id)?.campos ?? [];
        const detalhes = document.createElement('p'); detalhes.textContent = campos.map(({ campo, antes: a, depois: d }) => `${campo}: “${a}” → “${d}”`).join(' · '); linha.append(detalhes);
      }
      lista.append(linha);
    }
  };
  adicionar('Alterado', comparacao.alterados.map(({ id }) => id), 'ambos');
  adicionar('Movido', comparacao.movidos.filter((id) => !comparacao.alterados.some((item) => item.id === id)), 'ambos');
  adicionar('Adicionado', comparacao.adicionados, 'depois');
  adicionar('Removido', comparacao.removidos, 'antes');
  if (!lista.childElementCount) { const nada = document.createElement('p'); nada.textContent = 'Nenhuma diferença em relação ao trecho atual.'; lista.append(nada); }
  corpo.append(lista);
}
function exibirRevisao(
  revisao: Revisao,
  { titulo: tituloDialogo = 'Revisar resposta da IA', descricao }:
    { titulo?: string; descricao?: string } = {},
): void {
  revisaoAtual = revisao;
  abrirModal(tituloDialogo, descricao || (revisao.pendente
    ? 'A resposta será conferida contra o trecho que você copiou.'
    : 'Sem cópia pendente: a resposta será tratada como substituição do documento inteiro.'));
  if (revisao.pendente) {
    void trechoMudou(st.doc.blocks, revisao.pendente).then((mudou) => {
      revisao.mudou = mudou;
      const alerta = corpo.querySelector<HTMLElement>('.ia-trecho-mudou');
      if (mudou && !alerta) { const p = document.createElement('p'); p.className = 'modal-aviso ia-trecho-mudou'; p.textContent = 'Você mudou este trecho depois de copiar. Aplicar substituirá as mudanças feitas desde então.'; corpo.prepend(p); }
    });
  }
  if (revisao.erros.length) corpo.append(listaProblemas('Erros', revisao.erros, 'ia-erro')!);
  if (revisao.reparos.length) corpo.append(listaProblemas('Reparos', revisao.reparos, 'ia-reparo', true)!);
  if (revisao.avisos.length) corpo.append(listaProblemas('Avisos', revisao.avisos, 'ia-aviso')!);
  if (revisao.comparacao.remocaoEmMassa || revisao.comparacao.apagamentoTotal) {
    const removidos = revisao.comparacao.removidos.length;
    const alerta = document.createElement('p'); alerta.className = 'modal-aviso';
    alerta.textContent = revisao.comparacao.apagamentoTotal ? `A resposta está vazia e removerá todos os ${removidos} blocos do trecho.` : `A resposta removerá ${removidos} blocos do trecho. Confirme para aplicar.`;
    corpo.append(alerta);
  }
  if (revisao.mudou) { const alerta = document.createElement('p'); alerta.className = 'modal-aviso ia-trecho-mudou'; alerta.textContent = 'Você mudou este trecho depois de copiar. Aplicar substituirá essas mudanças.'; corpo.prepend(alerta); }
  desenharComparacao(revisao);
  if (revisao.erros.length) {
    const correcao = [...revisao.erros, ...revisao.reparos].join('\n');
    botoes.append(botao('Copiar correções para a IA', async () => {
      try { await navigator.clipboard.writeText(correcao); } catch { const campo = document.createElement('textarea'); campo.value = correcao; campo.className = 'ia-pacote'; corpo.append(campo); campo.focus(); campo.select(); }
    }));
  }
  const requerConfirmacao = revisao.comparacao.confirmacaoObrigatoria;
  let confirmou = false;
  if (requerConfirmacao) {
    const label = document.createElement('label'); label.className = 'ia-confirmacao'; const check = document.createElement('input'); check.type = 'checkbox';
    label.append(check, document.createTextNode('Entendo que esses blocos serão removidos.')); corpo.append(label);
    check.addEventListener('change', () => { confirmou = check.checked; aplicarBotao.disabled = revisao.erros.length > 0 || !confirmou; });
  }
  const aplicarBotao = botao('Aplicar', async () => {
    if (!revisaoAtual || (requerConfirmacao && !confirmou) || revisao.erros.length) return;
    try {
      if (revisao.aplicar) {
        await revisao.aplicar();
        realcarAlteracoesIA(revisao.originais, st.doc.blocks);
      }
      else {
        aplicarRespostaIA(revisao.ids, revisao.novos);
      }
      revisao.aoAplicar?.();
      sessionStorage.removeItem(CHAVE_PENDENTE);
      fecharModal();
    } catch (erro) {
      const p = document.createElement('p'); p.className = 'modal-aviso'; p.textContent = (erro as Error).message; corpo.prepend(p);
    }
  }, 'principal');
  aplicarBotao.disabled = revisao.erros.length > 0 || requerConfirmacao;
  botoes.append(botao('Cancelar', fecharModal), aplicarBotao);
}

/** Abre a comparação F3 para uma recuperação de arquivo externo. O estado
 * atual só muda quando a pessoa escolhe Aplicar; `aoAplicar` permite à
 * persistência adotar o projeto recuperado e salvá-lo com backup do arquivo. */
export function revisarRecuperacao(
  blocos: readonly Bloco[],
  { titulo: nomeProjeto, reparos = [], avisos = [], erros = [], aplicar, aoAplicar }:
    { titulo: string; reparos?: string[]; avisos?: string[]; erros?: string[]; aplicar: () => void | Promise<void>; aoAplicar: () => void },
): void {
  if (emSala()) return;
  const originais = [...st.doc.blocks];
  const novos = structuredClone(blocos) as Bloco[];
  const revisao: Revisao = {
    ids: originais.map(({ id }) => id), originais, novos,
    pendente: null, mudou: false, comparacao: comparar(originais, novos),
    erros, reparos, avisos,
    aplicar,
    aoAplicar,
  };
  exibirRevisao(revisao, {
    titulo: `Revisar recuperação · ${nomeProjeto}`,
    descricao: 'O documento atual continua na tela até você aplicar esta versão recuperada.',
  });
}
function montarDialogoCola(): void {
  if (emSala()) return;
  abrirModal('Colar resposta da IA', 'Cole a resposta inteira para conferir reparos, avisos e mudanças antes de aplicar.');
  const entrada = document.createElement('textarea'); entrada.className = 'ia-resposta'; entrada.placeholder = 'Cole aqui a resposta completa da IA…'; entrada.setAttribute('aria-label', 'Resposta da IA'); corpo.append(entrada);
  botoes.append(botao('Cancelar', fecharModal), botao('Conferir', () => {
    const revisao = prepararRevisao(entrada.value);
    exibirRevisao(revisao);
  }, 'principal'));
  entrada.focus();
}

const listaBlocos = document.getElementById('lista-blocos');
function acrescentarAcoesDeCabecalho(): void {
  if (!listaBlocos) return;
  for (const linha of listaBlocos.querySelectorAll<HTMLElement>('li.nivel.cap[data-id], li.nivel.sec[data-id]')) {
    // O botão fica dentro de `.rot`; como a lista é observada com `subtree`,
    // procurá-lo apenas como filho direto fazia o observer inseri-lo de novo
    // a cada mutação, mantendo o navegador ocupado indefinidamente.
    if (linha.querySelector('.ia-editar-topico')) continue;
    const id = linha.dataset.id!;
    const bloco = blocoAtual(id);
    if (!bloco || (bloco.tipo !== 'capitulo' && bloco.tipo !== 'secao')) continue;
    const acao = document.createElement('button');
    acao.type = 'button';
    acao.className = 'icone ia-editar-topico';
    acao.textContent = '✦';
    acao.title = 'Editar este trecho com IA';
    acao.setAttribute('aria-label', `Editar ${bloco.tipo === 'capitulo' ? 'capítulo' : 'seção'} com IA`);
    acao.addEventListener('click', (evento) => {
      evento.preventDefault(); evento.stopPropagation();
      montarDialogoCopia({ tipo: bloco.tipo === 'capitulo' ? 'capitulo' : 'secao', id });
    });
    linha.querySelector<HTMLElement>(':scope > .rot')?.append(acao);
  }
}
if (listaBlocos) {
  new MutationObserver(acrescentarAcoesDeCabecalho).observe(listaBlocos, { childList: true, subtree: true });
  acrescentarAcoesDeCabecalho();
}

botaoCopiarMenu.addEventListener('click', () => montarDialogoCopia());
botaoColarMenu.addEventListener('click', montarDialogoCola);
botaoAtualizarArquivos.addEventListener('click', async () => {
  botaoAtualizarArquivos.disabled = true;
  try {
    const resultado = await atualizarArquivosAgente(paraNDJSON(serializar(st.doc)));
    avisoRapido(resultado.atualizados
      ? `${resultado.atualizados} arquivos do agente atualizados em ${resultado.pasta}.`
      : `Os arquivos do agente em ${resultado.pasta} já estão atualizados.`);
  } catch (erro) {
    avisoRapido((erro as Error).message || 'Não foi possível atualizar os arquivos do agente.', 5000);
  } finally {
    botaoAtualizarArquivos.disabled = false;
  }
});
