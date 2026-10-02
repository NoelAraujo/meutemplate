// filepath: web/src/ui/inspetor.js
// ============================================================================
// O INSPETOR — o formulário do bloco selecionado.
//
// Ele é montado a partir de `def.fields` no registry: cada tipo de bloco declara
// seus campos e o inspetor só sabe desenhar cinco formas (texto, área, escolha,
// alternância, arquivo). Tipo novo no registry não exige mexer aqui.
//
// ARMADILHA: o inspetor NÃO pode ser redesenhado enquanto se digita — o campo
// perderia o foco e o cursor. Por isso a digitação só chama `agendar()` (o
// redesenho adiado do app); `desenhar()` é chamado quando a SELEÇÃO muda.
//
// O estado do documento vem do `state.js` direto. O que é do app — a lista de
// etiquetas, o redesenho adiado e o envio de imagem — chega pronto.
//
// Os campos saem em SEÇÕES DOBRÁVEIS (Conteúdo / Aparência / Crédito /
// Referência). Quem decide a seção de cada campo é o `./grupos.js`, pela chave:
// nenhum bloco do registry precisa declarar grupo. Bloco de um campo só sai
// plano, sem cabeçalho.
// ============================================================================

import * as st from '../state.js';
import { blocks } from '../blocks/registry.js';
import { COLUNA, DATA_ATTR, TIPO_BLOCO } from '../constants.js';
import { esc } from '../esc.js';
import { GRUPOS_ABERTOS_PADRAO, agruparEmSecoes } from './grupos.js';
import { ACOES_INLINE, calcularEstatisticasTexto, htmlEstatisticas, htmlBarraSintaxe } from './inspetor-stats.mjs';

/**
 * @param {object} opts
 * @param {HTMLElement} opts.elInspetor
 * @param {HTMLElement} opts.paginas       folhas editáveis
 * @param {() => Map} opts.rotulos       etiquetas do documento (do paginador)
 * @param {() => void} opts.agendar      redesenho adiado, para a digitação
 * @param {(opts?: object) => void} opts.redesenhar
 * @param {(id: string, campo: string, input: HTMLElement) => void} opts.aoEscolherImagem
 * @returns {{desenhar: () => void}}
 */
export function criarInspetor({ elInspetor, paginas, rotulos, agendar, redesenhar, aoEscolherImagem }) {
  let versaoImagem = 0;

  function urlSeguraImagem(caminho) {
    try {
      const url = new URL(caminho, document.baseURI);
      return ['http:', 'https:'].includes(url.protocol) ? url.href : null;
    } catch { return null; }
  }

  function cartaoImagem(caminho, campo) {
    const url = urlSeguraImagem(caminho);
    const preview = url
      ? `<img class="inspetor-imagem-preview" src="${esc(url)}" alt="Prévia da figura">`
      : '<div class="ajuda">Caminho da imagem inválido.</div>';
    const original = url
      ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">Ver original</a>` : '';
    return `<div class="inspetor-imagem" data-imagem-cartao>`
      + preview
      + '<div class="inspetor-imagem-meta" aria-live="polite">Carregando dimensões e tamanho…</div>'
      + '<div class="inspetor-imagem-acoes">'
      + `<button type="button" data-upload-select="${esc(campo)}">Trocar imagem</button>`
      + original + '</div></div>';
  }

  function carregarMetadadosImagem(caminho, versao) {
    const cartao = elInspetor.querySelector('[data-imagem-cartao]');
    if (!cartao) return;
    const meta = cartao.querySelector('.inspetor-imagem-meta');
    const preview = cartao.querySelector('img');
    const url = urlSeguraImagem(caminho);
    if (!url || !preview) { meta.textContent = 'Imagem indisponível'; return; }

    let dimensoes = 'dimensões indisponíveis';
    let tamanho = 'tamanho indisponível';
    const atual = () => versao === versaoImagem && cartao.isConnected;
    const mostrar = () => { if (atual()) meta.textContent = `${dimensoes} · ${tamanho}`; };
    const pronta = () => {
      dimensoes = preview.naturalWidth && preview.naturalHeight
        ? `${preview.naturalWidth} × ${preview.naturalHeight} px` : 'imagem não encontrada';
      mostrar();
    };
    preview.addEventListener('load', pronta, { once: true });
    preview.addEventListener('error', pronta, { once: true });
    if (preview.complete) pronta();
    fetch(url, { method: 'HEAD' }).then((resposta) => {
      const bytes = Number(resposta.headers.get('Content-Length'));
      if (resposta.ok && Number.isFinite(bytes) && bytes > 0) {
        tamanho = `${(bytes / 1024).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} KB`;
      }
      mostrar();
    }).catch(mostrar);
  }

  function atualizarEstatisticas() {
    const b = st.blocoPorId(st.selecao);
    const cartao = elInspetor.querySelector('.inspetor-stats');
    if (cartao && b && (b.tipo === TIPO_BLOCO.PARAGRAFO || b.tipo === TIPO_BLOCO.CITACAO)) {
      cartao.outerHTML = htmlEstatisticas(calcularEstatisticasTexto(b.dados.texto));
    }
  }
  /** Lista as etiquetas do documento, para copiar no `\ref{}` do texto. */
  function ajudaEtiquetas() {
    const atuais = rotulos();
    if (!atuais.size) {
      return '<div class="campo"><label>Etiquetas</label><div class="ajuda">'
        + 'Nenhuma etiqueta ainda. Preencha a <b>Etiqueta</b> aqui e cite no texto com '
        + '<code>\\ref{fig:x}</code> (ou <code>\\eqref{eq:x}</code> em equação).</div></div>';
    }
    const lista = [...atuais.entries()]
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

  /** O controle de duas posições da coluna (só em bloco que aceita as duas). */
  function campoColuna(def, b) {
    if (!def.trocaColuna) return '';
    const atual = b.coluna || def.colunaPadrao;
    return '<div class="campo"><label>Coluna</label><div class="colunas">'
      + `<button data-coluna="texto" aria-pressed="${atual === COLUNA.TEXTO}">texto principal</button>`
      + `<button data-coluna="nota" aria-pressed="${atual === COLUNA.NOTA}">notas laterais</button>`
      + '</div></div>';
  }

  /** O HTML de UM campo, conforme o `tipo` declarado no registry. */
  function campoHTML(f, v) {
    const ajuda = f.dica ? `<div class="ajuda">${f.dica}</div>` : '';
    if (f.tipo === 'area') {
      const linhas = Math.min(24, Math.max(4, String(v).split('\n').length + 1));
      return `<div class="campo"><label>${esc(f.label)}</label>`
        + `<textarea data-key="${f.key}" rows="${linhas}">${esc(v)}</textarea>${ajuda}</div>`;
    }
    if (f.tipo === 'escolha') {
      return `<div class="campo"><label>${esc(f.label)}</label>`
        + `<select class="campo" data-key="${f.key}">`
        + (f.opcoes || []).map(([val, rot]) => `<option value="${esc(val)}"${String(v) === String(val) ? ' selected' : ''}>${esc(rot)}</option>`).join('')
        + `</select>${ajuda}</div>`;
    }
    if (f.tipo === 'alternancia') {
      return '<div class="campo"><label class="campo-opcao">'
        + `<input type="checkbox" data-key="${esc(f.key)}"${v === true ? ' checked' : ''}> ${esc(f.label)}`
        + `</label>${ajuda}</div>`;
    }
    if (f.tipo === 'arquivo') {
      return `<div class="campo"><label>${esc(f.label)}</label>`
        + (v ? cartaoImagem(String(v), f.key)
          : `<button type="button" data-upload-select="${esc(f.key)}">Escolher imagem</button>`)
        + `<input type="file" accept="image/*" hidden data-upload-key="${esc(f.key)}">`
        + (v ? `<div class="ajuda">${esc(v)}</div>` : '')
        + `${ajuda}</div>`;
    }
    return `<div class="campo"><label>${esc(f.label)}</label>`
      + `<input type="text" data-key="${f.key}" value="${esc(v)}">${ajuda}</div>`;
  }

  function desenhar() {
    const versao = ++versaoImagem;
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
    const temInline = def.fields.some((f) => f.inline) || b.tipo === TIPO_BLOCO.PRANCHA;
    let html = `<p class="vazio"><b>${esc(def.label)}</b></p>`;

    if (temInline) {
      html += '<div class="ajuda" style="margin-bottom:8px">'
        + (def.dicaInline || 'O texto deste bloco é editado na folha: clique nele e digite. '
          + 'Enter começa outro parágrafo.')
        + '</div>';
    }
    if (b.tipo === TIPO_BLOCO.PARAGRAFO || b.tipo === TIPO_BLOCO.CITACAO) {
      html += htmlEstatisticas(calcularEstatisticasTexto(b.dados.texto));
    }
    if (b.tipo === TIPO_BLOCO.REFERENCIA) {
      html += '<div class="ajuda" style="margin-bottom:8px">A entrada só aparece na página de '
        + 'Referências se alguém a citar no texto com <code>\\cite{' + esc(b.dados.chave || 'chave')
        + '}</code>.</div>';
    }
    // Itens na ordem em que devem aparecer DENTRO da seção; o agrupador só
    // distribui. A ajuda das etiquetas é do campo `etiqueta`, por isso entra
    // como item dele em vez de solta no topo.
    const itens = [];
    if (def.fields.some((f) => f.key === 'etiqueta')) {
      itens.push({ chave: 'etiqueta', html: ajudaEtiquetas() });
    }
    const coluna = campoColuna(def, b);
    if (coluna) itens.push({ chave: 'coluna', html: coluna });
    for (const f of campos) itens.push({ chave: f.key, html: campoHTML(f, b.dados[f.key] ?? '') });

    html += agruparEmSecoes(itens, abertos);
    const textoComAtalhos = b.tipo === TIPO_BLOCO.PARAGRAFO || b.tipo === TIPO_BLOCO.CITACAO || b.tipo === TIPO_BLOCO.NOTA_LATERAL;
    if (textoComAtalhos) {
      html += htmlBarraSintaxe();
    }
    // A legenda de marcação inline é cartão de referência, não campo: fica fora
    // das seções, no fim.
    if (!textoComAtalhos) html += ajudaInline();
    elInspetor.innerHTML = html;
    if (b.tipo === TIPO_BLOCO.FIGURA && b.dados.imagem) carregarMetadadosImagem(b.dados.imagem, versao);
  }

  function aoEditarCampo(e) {
    const campo = e.target.closest('[data-key]');
    if (!campo) return;
    const b = st.blocoPorId(st.selecao);
    if (!b) return;
    if (campo.type === 'checkbox') st.checkpoint();
    st.updateDados(b.id, campo.dataset.key, campo.type === 'checkbox' ? campo.checked : campo.value);
    agendar();
  }

  // Seções abertas. Precisa sobreviver ao `desenhar()`, senão trocar de bloco
  // fecharia tudo de novo. `toggle` NÃO borbulha: o ouvinte é na captura.
  let abertos = new Set(GRUPOS_ABERTOS_PADRAO);
  elInspetor.addEventListener('toggle', () => {
    abertos = new Set(
      [...elInspetor.querySelectorAll('.grupo-campos[open]')].map((d) => d.dataset.grupo),
    );
  }, true);

  elInspetor.addEventListener('input', aoEditarCampo);

  // O texto da folha atualiza o state sem reconstruir o inspetor. Atualizamos
  // apenas este cartão, depois do listener de input do editor em #paginas.
  document.addEventListener('input', (e) => {
    if (paginas.contains(e.target) && e.target.closest?.('[data-id]')?.dataset.id === st.selecao) {
      atualizarEstatisticas();
    }
  });

  // Preserva o caret da folha no clique dos atalhos, como a barra de formato.
  elInspetor.addEventListener('mousedown', (e) => {
    if (e.target.closest('button[data-ins-acao]')) e.preventDefault();
  });

  elInspetor.addEventListener('click', (e) => {
    const atalho = e.target.closest('button[data-ins-acao]');
    if (atalho) {
      const acao = ACOES_INLINE.find((item) => item.id === atalho.dataset.insAcao);
      const selecao = window.getSelection();
      const range = selecao?.rangeCount ? selecao.getRangeAt(0) : null;
      const inicio = range?.startContainer.nodeType === Node.TEXT_NODE
        ? range.startContainer.parentElement : range?.startContainer;
      const campo = inicio?.closest?.('[data-campo][contenteditable="true"]');
      if (!acao || !campo || !paginas.contains(campo) || campo.dataset.id !== st.selecao
          || !campo.contains(range.endContainer) || campo.hasAttribute(DATA_ATTR.TEX)) return;

      const prefixo = document.createTextNode(acao.prefixo);
      const sufixo = document.createTextNode(acao.sufixo);
      const conteudo = range.collapsed ? document.createTextNode(acao.exemplo) : range.extractContents();
      const trecho = document.createDocumentFragment();
      trecho.append(prefixo, conteudo, sufixo);
      range.insertNode(trecho);
      const novaSelecao = document.createRange();
      novaSelecao.setStartAfter(prefixo);
      novaSelecao.setEndBefore(sufixo);
      selecao.removeAllRanges();
      selecao.addRange(novaSelecao);
      campo.focus({ preventScroll: true });
      campo.dispatchEvent(new Event('input', { bubbles: true }));
      return;
    }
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
    redesenhar({ inspetor: true });
  });

  elInspetor.addEventListener('change', (e) => {
    const input = e.target.closest('[data-upload-key]');
    if (input && st.selecao) aoEscolherImagem(st.selecao, input.dataset.uploadKey, input);
  });

  return { desenhar };
}
