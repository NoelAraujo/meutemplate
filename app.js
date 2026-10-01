// filepath: web/app.js
// ============================================================================
// BANCADA — monta a paleta, a lista, o inspetor e desenha as folhas paginadas.
//
// Divisão de trabalho:
//   paginar.js  decide o que cai em cada página (mede e distribui)
//   registry.js descreve cada tipo de bloco e como virar HTML/LaTeX
//   state.js    guarda os blocos, a seleção e o desfazer
//   app.js      (este) liga tudo à tela
//
// Duas armadilhas que valem saber:
//  * o inspetor NÃO é redesenhado enquanto se digita (perderia o foco). Por
//    isso `renderizar()` recebe `{ inspetor: true }` só quando a seleção muda.
//  * as medidas só valem depois que a TeX Gyre Heros carregou. Medir com a
//    fonte de fallback daria páginas erradas — daí o `document.fonts.load`.
// ============================================================================

import Sortable from './vendor/sortable/sortable.esm.js';
import { blocks, paletaPorCategoria } from './blocks/registry.js';
import { novaLinhaPrancha, normalizarPrancha } from './blocks/prancha.mjs';
import { executarAcaoDaTabela, modeloDaTabela } from './blocks/tabela.mjs';
import { paginar, limparCacheDeMedidas, pxDe } from './paginar.js';
import * as st from './state.js';
import { exemploAula01 } from './exemplo.js';
import { criarEditor } from './editar.js';
import { criarEditorMatematico, FONTES_MATEMATICAS } from './matematica.js';
import { criarBarraDeFormato } from './formatar.js';
import { bibtexDe, chavesCitadas, chaveDeOrdem } from './bibliografia.js';
import { COLUNA, CLASSE_CSS } from './constants.js';

const $ = (sel) => document.querySelector(sel);

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]
));

const elBarra    = $('.barra');
const elStatus   = $('#status');
const elBanner   = $('#erro-modulo');
const elPaleta   = $('#paleta');
const elLista    = $('#lista-blocos');
const elListaRefs = $('#lista-referencias');
const elContagem = $('#contagem');
const elInspetor = $('#inspetor');
const elPaginas  = $('#paginas');
const elVazio    = $('#vazio');
const elArea     = $('.area');

let numerosAtuais = new Map();
// número da nota de rodapé -> { texto, id do bloco, campo, índice dentro do
// campo }. Preenchido a cada desenho; é o que permite editar a nota no pé da
// página e gravar de volta no `~...~` certo do texto.
let notasInfo = new Map();
/** etiqueta -> { tipo, nome, numero }: as etiquetas \label{} do documento. */
let rotulosAtuais = new Map();
/** Célula escolhida; os botões de estrutura atuam nessa posição. */
let celulaTabela = null;
/** Bloco que está piscando na folha: { id, ate } (ver `pintarPiscada`). */
let piscada = null;
/** Editores criados adiante, quando as funções de desenho já existem. */
let editorMat = null;
let editor = null;

// ---------------------------------------------------------------------------
// Diagnóstico
// ---------------------------------------------------------------------------
function mostrarErro(msg) {
  if (elBanner) elBanner.hidden = false;
  if (elStatus) { elStatus.textContent = 'erro'; elStatus.className = 'status status-erro'; elStatus.title = msg; }
  console.error('[artbook]', msg);
}
function status(texto, classe, titulo = '') {
  if (!elStatus) return;
  elStatus.textContent = texto;
  elStatus.className = `status status-${classe}`;
  elStatus.title = titulo;
}
window.addEventListener('error', (e) => mostrarErro(`${e.message || e} (${e.filename || '?'}:${e.lineno || '?'})`));
window.addEventListener('unhandledrejection', (e) => mostrarErro(`Promise rejeitada: ${e.reason?.message || e.reason}`));
$('#erro-fechar')?.addEventListener('click', () => { elBanner.hidden = true; });

// ---------------------------------------------------------------------------
// Paleta
// ---------------------------------------------------------------------------
// A paleta sai agrupada por categoria: 11 botões soltos não dizem onde cada
// bloco cai no livro. A ordem dos grupos e dos tipos vem do registry.
paletaPorCategoria().forEach(({ nome, tipos }) => {
  const grupo = document.createElement('div');
  grupo.className = 'paleta-grupo';
  grupo.textContent = nome;
  elPaleta.appendChild(grupo);
  tipos.forEach(montarBotaoDaPaleta);
});

function montarBotaoDaPaleta(tipo) {
  const def = blocks[tipo];
  if (!def) return;
  const b = document.createElement('button');
  b.textContent = def.label;
  b.title = `${def.colunaPadrao === COLUNA.NOTA ? 'Coluna de notas' : 'Coluna de leitura'}`
    + (def.foraDoFluxo ? ' · fora do fluxo do livro' : '');
  b.addEventListener('click', () => {
    st.addBlock(tipo, structuredClone(def.defaults));
    renderizar({ inspetor: true });
    // rola até o bloco novo
    elLista.querySelector(`li[data-id="${st.selecao}"]`)?.scrollIntoView({ block: 'nearest' });
  });
  elPaleta.appendChild(b);
}

// ---------------------------------------------------------------------------
// Render
// ---------------------------------------------------------------------------
let _agendado = null;

/**
 * Redesenha em 120 ms (digitar não precisa paginar a cada tecla).
 *
 * SEMPRE pelo `redesenharComCaret` do editor: este caminho também atende às
 * edições do inspetor, e um redesenho pendente pode cair bem no instante em que
 * o usuário começou a digitar na folha. Redesenhar sem guardar o cursor ali
 * destruiria o campo em edição — e o texto digitado depois disso se perderia.
 */
function agendar() {
  clearTimeout(_agendado);
  _agendado = setTimeout(() => {
    if (editor) editor.redesenharComCaret();
    else renderizar();
  }, 120);
}

function renderizar({ inspetor = false } = {}) {
  // Um desenho explícito já resolve o que o editor tinha agendado.
  editor?.cancelarPendente();
  // Nada de reconstruir o DOM com um arrasto em andamento: o Sortable perde o
  // elemento que está na mão dele (o fantasma trava e o navegador estoura).
  // O pedido fica pendente e sai quando o arrasto termina.
  if (arrastando) { redesenhoPendente = true; return; }
  let resultado;
  try {
    st.doc.blocks.forEach(normalizarPrancha);
    st.doc.blocks.forEach((bloco) => {
      if (bloco.tipo === 'tabela' && typeof bloco.dados.tabela === 'string') {
        bloco.dados.tabela = modeloDaTabela(bloco.dados.tabela);
      }
    });
    resultado = paginar(st.doc, blocks);
  } catch (err) {
    // A paginação falhou (bloco quebrado, por exemplo). Os painéis ainda são
    // desenhados: sem isso o usuário não teria como chegar ao bloco culpado
    // para consertá-lo, porque o inspetor ficaria vazio.
    mostrarErro(`paginação: ${err && err.message || err}`);
    desenharLista();
    if (inspetor) desenharInspetor();
    return;
  }
  numerosAtuais = resultado.numeros;
  rotulosAtuais = resultado.rotulos || new Map();
  if (resultado.avisos.length) console.warn('[artbook]', ...resultado.avisos);
  // Gancho de depuração: o comparar.py e o console do navegador leem daqui o
  // que o paginador decidiu (alturas medidas, vãos, capacidade de cada folha).
  window.__artbook = resultado;

  desenharFolhas(resultado.paginas);
  marcarCelulasTabela();
  desenharPainelReferencias();
  // O painel de equação aponta para um nó que acabou de ser trocado: reancora
  // (ou fecha, se a equação sumiu) em vez de deixar a caixa apontando para o
  // nada. Ele NÃO fecha a cada tecla digitada no texto, só quando a âncora some.
  editorMat?.reancorar();
  desenharLista();
  if (inspetor) desenharInspetor();
  elVazio.hidden = st.doc.blocks.length > 0;
  elContagem.textContent = st.doc.blocks.length ? `(${st.doc.blocks.length})` : '';
  st.salvar();
}

// ---------------------------------------------------------------------------
// Folhas de papel
// ---------------------------------------------------------------------------
/** O fólio (régua + número) de uma folha. Página sem número sai sem nada. */
function folioHTML(p) {
  return `<div class="folio" aria-hidden="true"><div class="regua"></div>`
    + `<div class="numero">${esc(p.folio)}</div></div>`;
}

function desenharFolhas(paginas) {
  elPaginas.innerHTML = '';
  const frag = document.createDocumentFragment();
  // Documento sem bloco nenhum: o papel aparece assim mesmo, em branco. É o
  // chão onde o usuário vai começar, e o aviso de "folha em branco" mora
  // DENTRO dele (o `#vazio` é movido para a mancha no fim do laço).
  const emBranco = paginas.length === 0;
  const lista = emBranco
    ? [{ numero: 1, paridade: 'impar', folio: '',
         nota: { itens: [], rodape: [] }, texto: { itens: [], rodape: [] } }]
    : paginas;
  for (const p of lista) {
    const sec = document.createElement('section');
    sec.className = 'papel';
    sec.dataset.paridade = p.paridade;
    sec.dataset.pagina = String(p.numero);

    // O tema da prancha define o fundo e a presença do fólio.
    if (p.prancha) {
      sec.classList.add('papel-prancha');
      const escura = p.prancha.escuro;
      sec.classList.add(escura ? 'papel-prancha-escura' : 'papel-prancha-clara');
      const raio = Number(p.prancha.raio) || 0.62;
      sec.style.setProperty('--prancha-raio', `${(raio * 240).toFixed(2)}mm`);
      sec.innerHTML = (escura ? '<div class="prancha-fundo"></div>' : '')
        + (escura ? '' : folioHTML(p))
        + `<div class="prancha-conteudo">${p.prancha.html}</div>`;
      frag.appendChild(sec);
      continue;
    }

    sec.innerHTML = folioHTML(p)
      + `<div class="mancha">${p.capitulo || ''}<div class="grade">`
      + `<div class="coluna coluna-nota"></div><div class="coluna coluna-texto"></div>`
      + '</div></div>';
    preencherColuna(sec.querySelector('.coluna-nota'), p.nota);
    preencherColuna(sec.querySelector('.coluna-texto'), p.texto);
    if (emBranco) sec.querySelector('.mancha').prepend(elVazio);
    frag.appendChild(sec);
  }
  elPaginas.appendChild(frag);
  for (const papel of elPaginas.querySelectorAll('.papel-prancha')) {
    const area = papel.querySelector('.prancha-conteudo');
    const conteudo = papel.querySelector('.prancha-editor');
    if (conteudo && conteudo.getBoundingClientRect().height > area.getBoundingClientRect().height) {
      const aviso = document.createElement('div');
      aviso.className = 'prancha-aviso';
      aviso.textContent = 'O conteúdo excede esta página. Divida as linhas em outra prancha.';
      papel.appendChild(aviso);
    }
  }
  notasInfo = colherNotas(lista);
  marcarSelecao();
  pintarPiscada();          // o desenho trocou os nós: a piscada precisa voltar

  // Altura total empilhada (para a lupa saber quanto reservar na tela).
  const vao = 8; // mm entre folhas (igual ao .paginas .papel do artbook.css)
  const altura = lista.length * 240 + (lista.length - 1) * vao;
  document.documentElement.style.setProperty('--altura-livro', `${altura}mm`);
}

/**
 * Mapa das notas de rodapé desenhadas: número -> onde ela mora na marcação.
 * O índice é a ordem de aparição dentro do CAMPO (o `~...~` de ordem `indice`),
 * que é o que o `editar.js` precisa para trocar só aquela nota.
 */
function colherNotas(paginas) {
  const mapa = new Map();
  const porBloco = new Map();
  for (const pag of paginas) {
    for (const coluna of [pag.nota, pag.texto]) {
      for (const { f } of coluna.itens) {
        for (const nt of f.notas || []) {
          if (mapa.has(nt.n)) continue;
          const vistos = porBloco.get(f.id) || [];
          mapa.set(nt.n, {
            texto: nt.texto,
            id: f.id,
            campo: f.campoNota || COLUNA.TEXTO,
            indice: vistos.length,
          });
          vistos.push(nt.n);
          porBloco.set(f.id, vistos);
        }
      }
    }
  }
  return mapa;
}

/**
 * Caixinha das referências: diz quantas entram na lista e oferece o
 * `\nocite{*}`. Ela existe para responder "por que não apareceu a página de
 * Referências?" sem o usuário ter de adivinhar.
 */
function desenharPainelReferencias() {
  const painel = $('#painel-referencias');
  const total = st.doc.blocks.filter((b) => b.tipo === 'referencia').length;
  painel.hidden = total === 0;
  if (!total) return;
  $('#refs-todas').checked = !!st.doc.nocite;
  const citadas = referenciasCitadas().length;
  let texto;
  if (st.doc.nocite) {
    texto = `${total} referência(s), todas listadas (<code>\\nocite{*}</code>).`;
  } else if (citadas === 0) {
    texto = `${total} referência(s), nenhuma citada — a página de Referências aparece `
      + `quando alguém cita. Escreva <code>\\cite{chave}</code> no texto.`;
  } else {
    texto = `${citadas} de ${total} citada(s). Só as citadas entram na página de Referências.`;
  }
  $('#refs-resumo').innerHTML = texto;
}

$('#refs-todas').addEventListener('change', () => {
  st.alternarNocite();
  renderizar({ inspetor: true });
});

/** Realce do bloco selecionado na folha, sem reconstruir as páginas. */
function marcarSelecao() {
  elPaginas.querySelectorAll('[data-sel]').forEach((el) => el.removeAttribute('data-sel'));
  if (!st.selecao) return;
  elPaginas.querySelectorAll(`[data-id="${st.selecao}"][data-nome]`)
    .forEach((el) => el.setAttribute('data-sel', '1'));
}

function preencherColuna(coluna, dados) {
  if (!dados || !dados.itens.length) return;
  const fluxo = document.createElement('div');
  fluxo.className = 'fluxo';
  for (const { f, gap } of dados.itens) {
    const tpl = document.createElement('template');
    tpl.innerHTML = f.html.trim();
    const el = tpl.content.firstElementChild;
    if (!el) continue;
    // O vão é o MESMO número que o paginador usou para decidir o encaixe.
    el.style.marginTop = `${gap}px`;
    el.style.marginBottom = '0px';
    fluxo.appendChild(el);
  }
  coluna.appendChild(fluxo);

  if (dados.rodape && dados.rodape.length) {
    const rod = document.createElement('div');
    rod.className = 'rodape';
    rod.innerHTML = '<div class="regua"></div>' + dados.rodape.map((nt) => (
      `<div class="nota"><span class="badge">${esc(nt.n)}</span>`
      + `<span class="texto" data-nota="${esc(nt.n)}" data-campo="nota"`
      + ` contenteditable="true" spellcheck="false">${nt.texto}</span></div>`
    )).join('');
    coluna.appendChild(rod);
  }
}

// ---------------------------------------------------------------------------
// Lista de blocos
// ---------------------------------------------------------------------------
/**
 * Desenha as DUAS listas da barra: os blocos do fluxo do livro (na ordem do
 * livro) e, separadas, as referências — que não caem no meio do texto, viram a
 * página de Referências no fim.
 */
function desenharLista() {
  const ctx = { numeros: numerosAtuais };
  const citadas = new Set(referenciasCitadas().map((r) => r.chave));
  const doFluxo = st.doc.blocks.filter((b) => blocks[b.tipo] && !blocks[b.tipo].foraDoFluxo);
  const deFora = st.doc.blocks.filter((b) => blocks[b.tipo] && blocks[b.tipo].foraDoFluxo);

  elLista.innerHTML = '';
  const frag = document.createDocumentFragment();
  doFluxo.forEach((b, i) => frag.appendChild(linhaDeBloco(b, i + 1, ctx, citadas)));
  elLista.appendChild(frag);

  elListaRefs.innerHTML = '';
  const fragRefs = document.createDocumentFragment();
  deFora.forEach((b, i) => fragRefs.appendChild(linhaDeBloco(b, i + 1, ctx, citadas)));
  elListaRefs.appendChild(fragRefs);
}

/** Uma linha da lista de blocos (serve para as duas listas). */
function linhaDeBloco(b, ordem, ctx, citadas) {
  const def = blocks[b.tipo];
  let resumo = '';
  try { resumo = def.resumo ? def.resumo(b, ctx) : ''; } catch { resumo = ''; }
  // Na linha de uma referência, diga se ela está citada: sem citação, a entrada
  // NÃO aparece na página de Referências.
  let marca = '';
  if (b.tipo === 'referencia') {
    const citada = citadas.has(String(b.dados.chave || '').trim());
    marca = citada
      ? '<span class="marca marca-citada" title="Citada: entra na página de Referências">citada</span>'
      : '<span class="marca marca-nao" title="Ninguém citou esta chave: ela não entra na página de Referências">não citada</span>';
  }
  const li = document.createElement('li');
  li.dataset.id = b.id;
  li.setAttribute('aria-selected', String(b.id === st.selecao));
  li.innerHTML = `<span class="ord" title="Arraste para mover">${ordem}</span>`
    + `<span class="rot">${marca} <b>${esc(def.label)}</b> <span>${esc(resumo)}</span></span>`
    + '<span class="acoes">'
    + '<button class="icone" data-act="up"   title="Subir">↑</button>'
    + '<button class="icone" data-act="down" title="Descer">↓</button>'
    + '<button class="icone" data-act="dup"  title="Duplicar">⎘</button>'
    + '<button class="icone" data-act="del"  title="Excluir">✕</button>'
    + '</span>';
  return li;
}

function aoClicarNaLista(e) {
  if (arrastouRecentemente) return;
  const li = e.target.closest('li[data-id]');
  if (!li) return;
  const id = li.dataset.id;
  const act = e.target.closest('button[data-act]')?.dataset.act;
  if (!act) {
    st.selecionar(id);
    renderizar({ inspetor: true });
    destacarNaFolha(id);
    return;
  }
  if (act === 'up')   st.moveBlock(id, -1);
  if (act === 'down') st.moveBlock(id, +1);
  if (act === 'dup')  st.duplicateBlock(id);
  if (act === 'del')  st.removeBlock(id);
  renderizar({ inspetor: true });
  if (act !== 'del') destacarNaFolha(st.selecao);   // mover/duplicar: mostra onde foi parar
}

// As duas listas (fluxo e referências) respondem igual: selecionar, mover,
// duplicar, excluir.
elLista.addEventListener('click', aoClicarNaLista);
elListaRefs.addEventListener('click', aoClicarNaLista);

// Clicar num bloco dentro da folha também seleciona. Dentro de um trecho
// editável NÃO redeselha: o `focusin` do editar.js já selecionou o bloco, e
// reconstruir as páginas aqui mataria o cursor antes da primeira letra.
elPaginas.addEventListener('click', (e) => {
  if (e.target.closest('[data-prancha-act], .prancha-opcoes, [data-tabela-act]')) return;
  const alvo = e.target.closest('[data-id]');
  if (!alvo) return;
  if (e.target.closest('[data-campo]')) return;
  st.selecionar(alvo.dataset.id);
  renderizar({ inspetor: true });
  // A linha pode estar em qualquer uma das duas listas (fluxo ou referências).
  (elLista.querySelector(`li[data-id="${alvo.dataset.id}"]`)
    || elListaRefs.querySelector(`li[data-id="${alvo.dataset.id}"]`))
    ?.scrollIntoView({ block: 'nearest' });
});

function marcarCelulasTabela() {
  elPaginas.querySelectorAll('.tabela-celula-selecionada')
    .forEach((celula) => celula.classList.remove('tabela-celula-selecionada'));
  if (!celulaTabela) return;
  const { id, linha, coluna } = celulaTabela;
  if (st.selecao !== id) return;
  elPaginas.querySelector(`.tabela[data-id="${id}"] [data-tabela-linha="${linha}"][data-tabela-coluna="${coluna}"]`)
    ?.classList.add('tabela-celula-selecionada');
}

elPaginas.addEventListener('focusin', (e) => {
  const celula = e.target.closest?.('[data-tabela-celula]');
  if (!celula) return;
  const id = celula.dataset.id;
  celulaTabela = {
    id,
    linha: Number(celula.dataset.tabelaLinha),
    coluna: Number(celula.dataset.tabelaColuna),
  };
  // O editor seleciona o bloco no mesmo focusin, depois deste listener.
  queueMicrotask(marcarCelulasTabela);
});

elPaginas.addEventListener('click', (e) => {
  const botao = e.target.closest('[data-tabela-act]');
  if (!botao || botao.disabled) return;
  const id = botao.closest('.tabela')?.dataset.id;
  const bloco = st.blocoPorId(id);
  if (!bloco || bloco.tipo !== 'tabela') return;
  const resultado = executarAcaoDaTabela(bloco.dados.tabela, botao.dataset.tabelaAct,
    celulaTabela?.id === id ? celulaTabela : null);
  if (!resultado) return;
  st.checkpoint();
  st.updateDados(id, 'tabela', resultado.tabela);
  celulaTabela = { id, ...resultado.celula };
  st.selecionar(id);
  renderizar({ inspetor: true });
  const alvo = celulaTabela;
  elPaginas.querySelector(`.tabela[data-id="${id}"] [data-tabela-linha="${alvo.linha}"][data-tabela-coluna="${alvo.coluna}"]`)
    ?.focus({ preventScroll: true });
});

elPaginas.addEventListener('click', (e) => {
  const botao = e.target.closest('[data-prancha-act]');
  if (!botao) return;
  if (botao.dataset.pranchaAct === 'escolher-imagem') {
    botao.parentElement.querySelector('[data-prancha-upload]')?.click();
    return;
  }
  const id = botao.closest('.prancha-editor')?.dataset.id;
  const b = st.blocoPorId(id);
  if (!b || b.tipo !== 'prancha') return;
  const linhas = b.dados.linhas;
  const indice = linhas.findIndex((linha) => linha.id === botao.dataset.linha);
  const acao = botao.dataset.pranchaAct;
  if (acao === 'subir' && indice <= 0) return;
  if (acao === 'descer' && (indice < 0 || indice === linhas.length - 1)) return;
  if (acao.startsWith('remover-') && acao !== 'remover-titulo' && indice < 0) return;
  st.checkpoint();
  if (acao === 'adicionar-titulo') {
    b.dados.mostrarTitulo = true;
  } else if (acao === 'remover-titulo') {
    b.dados.mostrarTitulo = false;
    b.dados.numero = '';
    b.dados.titulo = '';
  } else if (acao.startsWith('adicionar-')) {
    linhas.push(novaLinhaPrancha(acao.slice('adicionar-'.length)));
  } else if (acao === 'subir' || acao === 'descer') {
    const outro = indice + (acao === 'subir' ? -1 : 1);
    [linhas[indice], linhas[outro]] = [linhas[outro], linhas[indice]];
  } else if (acao === 'remover-figura' || acao === 'remover-codigo') {
    linhas[indice][acao.slice('remover-'.length)] = null;
    if (!linhas[indice].figura && !linhas[indice].codigo) linhas.splice(indice, 1);
  }
  st.selecionar(id);
  renderizar({ inspetor: true });
});

async function guardarImagem(arquivo) {
  if (!arquivo) return null;
  if (!arquivo.type.startsWith('image/')) throw new Error('Escolha um arquivo de imagem.');
  if (arquivo.size > 40 * 1024 * 1024) throw new Error('A imagem deve ter no máximo 40 MB.');
  let imagem = arquivo;
  if (arquivo.type !== 'image/png' && arquivo.type !== 'image/jpeg') {
    const bitmap = await createImageBitmap(arquivo);
    try {
      const tela = document.createElement('canvas');
      tela.width = bitmap.width;
      tela.height = bitmap.height;
      const contexto = tela.getContext('2d');
      if (!contexto) throw new Error('Não foi possível converter a imagem.');
      contexto.drawImage(bitmap, 0, 0);
      imagem = await new Promise((resolve, reject) => tela.toBlob(
        (blob) => blob ? resolve(blob) : reject(new Error('Não foi possível converter a imagem.')),
        'image/png',
      ));
    } finally {
      bitmap.close();
    }
  }
  if (imagem.size > 40 * 1024 * 1024) throw new Error('A imagem convertida excede 40 MB.');
  const resposta = await fetch('/api/imagens', {
    method: 'POST',
    headers: { 'X-Artbook-Upload': '1', 'Content-Type': imagem.type },
    body: imagem,
  });
  if (!resposta.headers.get('Content-Type')?.includes('application/json')) {
    throw new Error('Este servidor não aceita imagens. Abra o editor com ./web/abrir.sh e use o endereço mostrado.');
  }
  let dados;
  try {
    dados = await resposta.json();
  } catch {
    throw new Error('O servidor respondeu com dados inválidos. Reinicie o editor com ./web/abrir.sh.');
  }
  if (!resposta.ok || !dados.url) throw new Error(dados.erro || 'Não foi possível salvar a imagem.');
  return dados.url;
}

async function aoEscolherImagem(id, campo, input) {
  const arquivo = input.files?.[0];
  input.value = '';
  if (!arquivo) return;
  try {
    status('salvando imagem', 'aviso');
    const caminho = await guardarImagem(arquivo);
    if (!st.blocoPorId(id)) return;
    st.checkpoint();
    st.updateDados(id, campo, caminho);
    renderizar({ inspetor: st.selecao === id });
    status('ok', 'ok', 'Imagem salva em ' + caminho);
  } catch (erro) {
    status('erro na imagem', 'erro', erro.message);
    window.alert('Não foi possível inserir a imagem: ' + erro.message);
  }
}

elPaginas.addEventListener('change', (e) => {
  const input = e.target.closest('[data-prancha-upload]');
  if (!input) return;
  const id = input.closest('.prancha-editor')?.dataset.id;
  if (id) aoEscolherImagem(id, input.dataset.pranchaUpload, input);
});

elPaginas.addEventListener('change', (e) => {
  const campo = e.target.closest('[data-prancha-key]');
  if (!campo) return;
  const id = campo.closest('.prancha-editor')?.dataset.id;
  const b = st.blocoPorId(id);
  if (!b || b.tipo !== 'prancha') return;
  st.checkpoint();
  st.updateDados(id, campo.dataset.pranchaKey, campo.value);
  st.selecionar(id);
  agendar();
});

/**
 * Faz o bloco piscar na folha e rola até ele.
 *
 * É a sincronia pedida: clicar na lista da esquerda tem de chamar o olho para
 * o lugar certo do texto, mesmo que o bloco esteja em outra página ou fora da
 * tela. O realce de seleção (contorno mostarda) marca; a piscada avisa.
 */
function destacarNaFolha(id) {
  if (!id) return;
  piscada = { id, ate: Date.now() + 1900 };
  const primeiro = elPaginas.querySelector(`[data-id="${id}"][data-nome]`);
  if (primeiro) rolarAteBloco(primeiro, 'smooth');
  pintarPiscada();
}

/** O bloco está inteiro dentro da área visível do papel? */
function visivelNaArea(el) {
  const r = el.getBoundingClientRect();
  const a = elArea.getBoundingClientRect();
  return r.top >= a.top - 2 && r.bottom <= a.bottom + 2;
}

/**
 * Rola a área do papel até o bloco ficar no meio dela.
 *
 * A conta é feita à mão, com retângulos, em vez de `scrollIntoView`: assim o
 * alvo é só a área do papel (o `scrollIntoView` mexe em todo ancestral que
 * rola) e o `transform: scale` do zoom entra sozinho, porque os retângulos já
 * vêm na escala da tela.
 */
function rolarAteBloco(el, comportamento = 'smooth') {
  const r = el.getBoundingClientRect();
  const a = elArea.getBoundingClientRect();
  const alvo = elArea.scrollTop + (r.top - a.top) + r.height / 2 - a.height / 2;
  elArea.scrollTo({ top: Math.max(0, alvo), behavior: comportamento });
}

/**
 * (Re)aplica a piscada nos nós atuais. Chamada também a cada desenho, porque o
 * redesenho troca os elementos: sem isso, qualquer desenho pendente (o atraso
 * de 450 ms da digitação, por exemplo) apagaria a piscada no meio dela.
 */
function pintarPiscada() {
  if (!piscada) return;
  if (Date.now() > piscada.ate) { piscada = null; return; }
  const alvos = elPaginas.querySelectorAll(`[data-id="${piscada.id}"][data-nome]`);
  // O desenho troca os nós e cancela a rolagem suave que estava em curso
  // (a animação perde o alvo). Se o bloco saiu de vista, rola de novo — sem
  // animação, para não brigar com o que já andou.
  if (alvos[0] && !visivelNaArea(alvos[0])) rolarAteBloco(alvos[0], 'auto');
  for (const el of alvos) {
    if (el.classList.contains('piscando')) continue;
    el.classList.add('piscando');
    el.addEventListener('animationend', () => el.classList.remove('piscando'), { once: true });
  }
}

/**
 * Seleção vinda do foco na folha: mexe só na lista, no inspetor e no realce.
 * Nada de `renderizar()` — as páginas não podem ser trocadas agora.
 */
function selecionarDoEditor(id) {
  if (!id || st.selecao === id) return;
  st.selecionar(id);
  desenharLista();
  desenharInspetor();
  marcarSelecao();
}

// ---------------------------------------------------------------------------
// Inspetor
// ---------------------------------------------------------------------------
function desenharInspetor() {
  const b = st.blocoPorId(st.selecao);
  if (!b) {
    elInspetor.innerHTML = '<p class="vazio">Clique num bloco da lista (ou numa folha) para editar.</p>'
      + ajudaInline();
    return;
  }
  const def = blocks[b.tipo];
  // Campos com `inline: true` são editados na própria folha: aqui não aparecem,
  // para não existirem dois lugares dizendo a mesma coisa.
  const campos = def.fields.filter((f) => !f.inline);
  const temInline = def.fields.some((f) => f.inline) || b.tipo === 'prancha';
  let html = `<p class="vazio"><b>${esc(def.label)}</b></p>`;

  if (temInline) {
    html += '<div class="ajuda" style="margin-bottom:8px">'
      + (def.dicaInline || 'O texto deste bloco é editado na folha: clique nele e digite. '
        + 'Enter começa outro parágrafo.')
      + '</div>';
  }
  if (b.tipo === 'referencia') {
    html += '<div class="ajuda" style="margin-bottom:8px">A entrada só aparece na página de '
      + 'Referências se alguém a citar no texto com <code>\\cite{' + esc(b.dados.chave || 'chave')
      + '}</code>.</div>';
  }
  if (def.fields.some((f) => f.key === 'etiqueta')) {
    html += ajudaEtiquetas();
  }

  if (def.trocaColuna) {
    const atual = b.coluna || def.colunaPadrao;
    html += '<div class="campo"><label>Coluna</label><div class="colunas">'
      + `<button data-coluna="texto" aria-pressed="${atual === COLUNA.TEXTO}">texto principal</button>`
      + `<button data-coluna="nota" aria-pressed="${atual === COLUNA.NOTA}">notas laterais</button>`
      + '</div></div>';
  }

  for (const f of campos) {
    const v = b.dados[f.key] ?? '';
    if (f.tipo === 'area') {
      const linhas = Math.min(24, Math.max(4, String(v).split('\n').length + 1));
      html += `<div class="campo"><label>${esc(f.label)}</label>`
        + `<textarea data-key="${f.key}" rows="${linhas}">${esc(v)}</textarea>`
        + (f.dica ? `<div class="ajuda">${f.dica}</div>` : '') + '</div>';
    } else if (f.tipo === 'escolha') {
      html += `<div class="campo"><label>${esc(f.label)}</label>`
        + `<select class="campo" data-key="${f.key}">`
        + (f.opcoes || []).map(([val, rot]) => `<option value="${esc(val)}"${String(v) === String(val) ? ' selected' : ''}>${esc(rot)}</option>`).join('')
        + '</select>'
        + (f.dica ? `<div class="ajuda">${f.dica}</div>` : '') + '</div>';
    } else if (f.tipo === 'alternancia') {
      html += `<div class="campo"><label class="campo-opcao">`
        + `<input type="checkbox" data-key="${esc(f.key)}"${v === true ? ' checked' : ''}> ${esc(f.label)}`
        + '</label>' + (f.dica ? `<div class="ajuda">${f.dica}</div>` : '') + '</div>';
    } else if (f.tipo === 'arquivo') {
      html += `<div class="campo"><label>${esc(f.label)}</label>`
        + `<button type="button" data-upload-select="${esc(f.key)}">${v ? 'Trocar imagem' : 'Escolher imagem'}</button>`
        + `<input type="file" accept="image/*" hidden data-upload-key="${esc(f.key)}">`
        + (v ? `<div class="ajuda">${esc(v)}</div>` : '')
        + (f.dica ? `<div class="ajuda">${f.dica}</div>` : '') + '</div>';
    } else {
      html += `<div class="campo"><label>${esc(f.label)}</label>`
        + `<input type="text" data-key="${f.key}" value="${esc(v)}">`
        + (f.dica ? `<div class="ajuda">${f.dica}</div>` : '') + '</div>';
    }
  }
  html += ajudaInline();
  elInspetor.innerHTML = html;
}

/** Lista as etiquetas do documento, para copiar no `\\ref{}` do texto. */
function ajudaEtiquetas() {
  if (!rotulosAtuais.size) {
    return '<div class="campo"><label>Etiquetas</label><div class="ajuda">'
      + 'Nenhuma etiqueta ainda. Preencha a <b>Etiqueta</b> aqui e cite no texto com '
      + '<code>\\ref{fig:x}</code> (ou <code>\\eqref{eq:x}</code> em equação).</div></div>';
  }
  const lista = [...rotulosAtuais.entries()]
    .map(([k, v]) => `<code>\\ref{${esc(k)}}</code> = ${esc(v.nome)} ${esc(v.numero)}`)
    .join('<br>');
  return `<div class="campo"><label>Etiquetas do documento</label><div class="ajuda">${lista}</div></div>`;
}

function ajudaInline() {
  return '<div class="campo"><label>Marcação inline</label><div class="ajuda">'
    + '<code>**negrito**</code> · <code>*itálico*</code> · <code>`código`</code> · '
    + '<code>==termo==</code> (negrito sublinhado, o <code>\\keyterm</code>) · '
    + '<code>~nota~</code> (nota de rodapé) · '
    + '<code>\\cite{chave}</code> · <code>\\citeonline{chave}</code> · '
    + '<code>\\ref{fig:x}</code></div></div>';
}

elInspetor.addEventListener('input', aoEditarCampo);
function aoEditarCampo(e) {
  const campo = e.target.closest('[data-key]');
  if (!campo) return;
  const b = st.blocoPorId(st.selecao);
  if (!b) return;
  if (campo.type === 'checkbox') st.checkpoint();
  st.updateDados(b.id, campo.dataset.key, campo.type === 'checkbox' ? campo.checked : campo.value);
  agendar();
}

elInspetor.addEventListener('click', (e) => {
  const escolher = e.target.closest('[data-upload-select]');
  if (escolher) {
    elInspetor.querySelector(`[data-upload-key="${escolher.dataset.uploadSelect}"]`)?.click();
    return;
  }
  const btn = e.target.closest('button[data-coluna]');
  if (!btn) return;
  const b = st.blocoPorId(st.selecao);
  if (!b) return;
  st.setColuna(b.id, btn.dataset.coluna);
  renderizar({ inspetor: true });
});

elInspetor.addEventListener('change', (e) => {
  const input = e.target.closest('[data-upload-key]');
  if (input && st.selecao) aoEscolherImagem(st.selecao, input.dataset.uploadKey, input);
});

// ---------------------------------------------------------------------------
// Arrastar para reordenar (SortableJS, vendorizado)
// ---------------------------------------------------------------------------
// Um arrasto termina com um clique; sem esta trava o bloco seria selecionado
// logo depois de solto, e o clique poderia cair num botão da linha.
let arrastouRecentemente = false;
/** Um arrasto está em andamento (ver a guarda no `renderizar`). */
let arrastando = false;
let redesenhoPendente = false;

function ligarArrasto() {
  const comum = {
    animation: 140,
    // `forceFallback`: o arrasto nativo do HTML5 desenha um fantasma que é uma
    // captura da tela e ignora as nossas classes de estilo. O fallback usa
    // eventos de ponteiro e desenha o clone com a cara do app.
    forceFallback: true,
    fallbackOnBody: true,      // o clone não fica preso no painel que rola
    fallbackTolerance: 3,      // tremor de clique não vira arrasto
    filter: '.acoes',          // os botões da linha não iniciam arrasto
    preventOnFilter: true,
    ghostClass: 'arrastando-fantasma',
    chosenClass: 'arrastando',
    dragClass: 'arrastando-ativo',
    onStart: () => { arrastando = true; },
    onEnd: () => {
      arrastando = false;
      arrastouRecentemente = true;
      setTimeout(() => { arrastouRecentemente = false; }, 250);
      // A ordem do livro são os DOIS grupos: o fluxo na ordem da lista, e as
      // referências depois (elas não caem no meio do texto).
      const ordem = [
        ...[...elLista.children].map((li) => li.dataset.id),
        ...[...elListaRefs.children].map((li) => li.dataset.id),
      ];
      st.reordenar(ordem);
      redesenhoPendente = false;
      renderizar({ inspetor: true });
    },
  };
  // Grupos diferentes: um parágrafo não pode ser solto dentro da lista de
  // referências, nem uma referência dentro do fluxo.
  Sortable.create(elLista, { ...comum, group: 'fluxo' });
  Sortable.create(elListaRefs, { ...comum, group: 'referencias' });
}

// ---------------------------------------------------------------------------
// Modo literal: preserva espaços e quebras de linha como digitados
// ---------------------------------------------------------------------------
const elLiteral = $('#literal');

function atualizarBotaoLiteral() {
  const ligado = !!st.doc.literal;
  elLiteral.setAttribute('aria-pressed', String(ligado));
  elLiteral.title = ligado
    ? 'Texto literal LIGADO: espaços múltiplos e quebras de linha ficam onde você digitou. '
      + 'Clique para compor como o LaTeX (espaços colapsam, linha em branco separa parágrafos).'
    : 'Texto literal DESLIGADO: compõe como o LaTeX — espaços colapsam e linha em branco '
      + 'separa parágrafos. Clique para preservar o que você digita, com espaços e quebras.';
}

elLiteral.addEventListener('click', () => {
  st.alternarLiteral();
  atualizarBotaoLiteral();
  renderizar({ inspetor: true });
});

// ---------------------------------------------------------------------------
// Edição na folha (editar.js): clique no texto e digite
// ---------------------------------------------------------------------------
editor = criarEditor({
  paginas: elPaginas,
  redesenhar: () => renderizar(),
  notas: () => notasInfo,
  aoSelecionar: selecionarDoEditor,
});

// Barra de formato na seleção (negrito, itálico, sublinhado, riscado…).
const barraFormato = criarBarraDeFormato({ paginas: elPaginas, area: elArea });

// Editor de equação (MathLive): clique numa equação da folha abre o painel.
editorMat = criarEditorMatematico({
  paginas: elPaginas,
  redesenhar: () => renderizar(),
  aoSelecionar: selecionarDoEditor,
});

// ---------------------------------------------------------------------------
// Zoom
// ---------------------------------------------------------------------------
const PAPEL_PX = 176 * 96 / 25.4;
let zoom = 1;
let modoEncaixe = true;

function aplicarZoom() {
  zoom = Math.min(2, Math.max(0.3, zoom));
  document.documentElement.style.setProperty('--zoom', String(zoom));
  const v = $('#zoom-val');
  if (v) v.textContent = `${Math.round(zoom * 100)}%`;
}

function encaixar() {
  const disponivel = elArea.clientWidth - 40; // padding do .area
  zoom = Math.min(1, disponivel / PAPEL_PX);
  aplicarZoom();
}

$('#zoom-mais').addEventListener('click', () => { modoEncaixe = false; zoom += 0.1; aplicarZoom(); });
$('#zoom-menos').addEventListener('click', () => { modoEncaixe = false; zoom -= 0.1; aplicarZoom(); });
$('#zoom-ajustar').addEventListener('click', () => { modoEncaixe = true; encaixar(); });
window.addEventListener('resize', () => { if (modoEncaixe) encaixar(); });

// ---------------------------------------------------------------------------
// Ações da barra
// ---------------------------------------------------------------------------
$('#exemplo').addEventListener('click', () => {
  if (st.doc.blocks.length && !confirm('Substituir o documento atual pelo exemplo (Aula 01)?')) return;
  st.substituir(exemploAula01());
  atualizarBotaoLiteral();
  renderizar({ inspetor: true });
});

$('#limpar').addEventListener('click', () => {
  if (!st.doc.blocks.length) return;
  if (!confirm('Apagar todos os blocos?')) return;
  st.limpar();
  renderizar({ inspetor: true });
});

$('#imprimir').addEventListener('click', () => window.print());

function baixar(nome, texto, tipo) {
  const blob = new Blob([texto], { type: `${tipo};charset=utf-8` });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = nome;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

$('#tex').addEventListener('click', () => baixar('capitulo.tex', gerarTeX(), 'text/x-tex'));

// O .bib anda junto com o .tex: `\cite{}` só resolve com o arquivo ao lado.
$('#bib').addEventListener('click', () => baixar('referencias.bib', gerarBib(), 'text/plain'));

/**
 * Referências que entram na lista, na ordem alfabética da ABNT: as citadas e,
 * com `\nocite{*}`, todas as declaradas.
 */
function referenciasCitadas() {
  const refs = st.doc.blocks.filter((b) => b.tipo === 'referencia').map((b) => ({ ...b.dados, id: b.id }));
  const citadas = new Set(chavesCitadas(st.doc.blocks
    .filter((b) => b.tipo !== 'referencia')
    .flatMap((b) => Object.values(b.dados).filter((v) => typeof v === 'string'))));
  return refs
    .filter((r) => st.doc.nocite || citadas.has(String(r.chave || '').trim()))
    .sort((a, b) => chaveDeOrdem(a).localeCompare(chaveDeOrdem(b), 'pt-BR'));
}

function gerarBib() {
  return bibtexDe(referenciasCitadas());
}

/** Monta o .tex com a MESMA estrutura do .cls: gridstart/…/gridmid/…/gridend. */
function gerarTeX() {
  const ctx = { numeros: numerosAtuais };
  const partes = [];
  let capitulo = null;
  // A grade (\gridstart...\gridend) cerca o corpo do capítulo nas duas colunas.
  // A prancha fecha a grade: seu ambiente precisa ser composto fora do
  // paracol e entra na fila de paginas da classe.
  const fecharCapitulo = () => {
    if (!capitulo) return;
    const vazio = !capitulo.nota.length && !capitulo.texto.length;
    if (!vazio) {
      if (capitulo.nota.length) partes.push('\\gridstart', ...capitulo.nota);
      else partes.push('\\gridstart');
      partes.push('\\gridmid', ...capitulo.texto, '\\gridend', '');
    }
    capitulo = null;
  };
  for (const b of st.doc.blocks) {
    const def = blocks[b.tipo];
    if (!def) continue;
    if (b.tipo === 'capitulo') {
      fecharCapitulo();
      partes.push(def.toTeX(b, ctx), '');
      capitulo = { nota: [], texto: [] };
      continue;
    }
    if (def.foraDaGrade) {
      fecharCapitulo();
      partes.push(def.toTeX(b, ctx), '');
      continue;
    }
    if (!capitulo) capitulo = { nota: [], texto: [] };
    const col = b.coluna || def.colunaPadrao;
    (col === COLUNA.NOTA ? capitulo.nota : capitulo.texto).push(def.toTeX(b, ctx), '');
  }
  fecharCapitulo();
  const refs = referenciasCitadas();
  const fim = refs.length
    ? `${st.doc.nocite ? '\\nocite{*}\n' : ''}`
      + `\n% Só entram na lista as obras citadas com \\cite{}. O arquivo\n`
      + `% referencias.bib tem de estar ao lado deste .tex.\n`
      + `\\referencias{referencias}\n`
    : '';
  // A classe enfileira pranchas para o próximo shipout. Se o documento contém
  // apenas pranchas, não há página de texto que dispare a fila; descarregá-la
  // aqui permite exportar uma prancha isolada sem criar uma folha em branco.
  const descarregarPranchas = st.doc.blocks.some((b) => b.tipo === 'prancha')
    ? '\n\\clearpage\n\\makeatletter\n'
      + '\\ifx\\prancha@pendentes\\@empty\\else\n'
      + '  \\global\\prancha@emitindotrue\n'
      + '  \\let\\reserved@a\\prancha@pendentes\n'
      + '  \\global\\let\\prancha@pendentes\\@empty\n'
      + '  \\reserved@a\n'
      + '  \\global\\prancha@emitindofalse\n'
      + '\\fi\n\\makeatother\n'
    : '';
  return '% Gerado pelo editor web/ do projeto. Compila com artbook.cls.\n'
    + '\\documentclass{artbook}\n'
    + (st.doc.blocks.some((b) => b.tipo === 'tabela') ? '\\usepackage{array}\n\\usepackage{seqsplit}\n' : '')
    + (st.doc.blocks.some((b) => b.tipo === 'tabela' && b.dados.listrada)
      ? '\\usepackage{colortbl}\n' : '')
    + '\n\\begin{document}\n\n'
    + partes.join('\n')
    + fim + descarregarPranchas
    + '\n\\end{document}\n';
}

// ---------------------------------------------------------------------------
// Teclado
// ---------------------------------------------------------------------------
document.addEventListener('keydown', (e) => {
  const mod = e.ctrlKey || e.metaKey;
  if (!mod) return;
  if (e.key === 'z' || e.key === 'Z') {
    e.preventDefault();
    (e.shiftKey ? st.redo() : st.undo());
    atualizarBotaoLiteral();
    renderizar({ inspetor: true });
  } else if (e.key === 'y' || e.key === 'Y') {
    e.preventDefault();
    st.redo();
    atualizarBotaoLiteral();
    renderizar({ inspetor: true });
  }
});

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------
async function carregarFontes() {
  const cargas = [
    '10pt "TeX Gyre Heros"',
    '700 10pt "TeX Gyre Heros"',
    'italic 10pt "TeX Gyre Heros"',
    '700 italic 10pt "TeX Gyre Heros"',
    // as do desenho das equações (KaTeX, embutidas no MathLive vendorizado)
    ...FONTES_MATEMATICAS,
  ].map((f) => document.fonts.load(f).catch(() => {}));
  await Promise.all(cargas);
  await document.fonts.ready;
}

(async function boot() {
  try {
    // Sem isso, a primeira paginação mediria com Arial/DejaVu e as páginas
    // sairiam com alturas erradas.
    await carregarFontes();
    limparCacheDeMedidas();
    st.carregar(blocks);
    atualizarBotaoLiteral();
    encaixar();
    ligarArrasto();
    renderizar({ inspetor: true });
    // As famílias de matemática só entram na fila quando a primeira equação é
    // desenhada. Sem este segundo passe, uma equação medida com a fonte de
    // fallback ficaria com altura errada na paginação.
    await document.fonts.ready;
    limparCacheDeMedidas();
    renderizar();
    status('ok', 'ok', `artbook · ${st.doc.blocks.length} bloco(s)`);
  } catch (err) {
    mostrarErro(`Falha no boot: ${err && err.message || err}`);
  }
}());
