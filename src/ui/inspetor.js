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
import { COLUNA } from '../constants.js';
import { esc } from '../esc.js';
import { GRUPOS_ABERTOS_PADRAO, agruparEmSecoes } from './grupos.js';

/**
 * @param {object} opts
 * @param {HTMLElement} opts.elInspetor
 * @param {() => Map} opts.rotulos       etiquetas do documento (do paginador)
 * @param {() => void} opts.agendar      redesenho adiado, para a digitação
 * @param {(opts?: object) => void} opts.redesenhar
 * @param {(id: string, campo: string, input: HTMLElement) => void} opts.aoEscolherImagem
 * @returns {{desenhar: () => void}}
 */
export function criarInspetor({ elInspetor, rotulos, agendar, redesenhar, aoEscolherImagem }) {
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
        + `<button type="button" data-upload-select="${esc(f.key)}">${v ? 'Trocar imagem' : 'Escolher imagem'}</button>`
        + `<input type="file" accept="image/*" hidden data-upload-key="${esc(f.key)}">`
        + (v ? `<div class="ajuda">${esc(v)}</div>` : '')
        + `${ajuda}</div>`;
    }
    return `<div class="campo"><label>${esc(f.label)}</label>`
      + `<input type="text" data-key="${f.key}" value="${esc(v)}">${ajuda}</div>`;
  }

  function desenhar() {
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
    // A legenda de marcação inline é cartão de referência, não campo: fica fora
    // das seções, no fim.
    html += ajudaInline();
    elInspetor.innerHTML = html;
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
    redesenhar({ inspetor: true });
  });

  elInspetor.addEventListener('change', (e) => {
    const input = e.target.closest('[data-upload-key]');
    if (input && st.selecao) aoEscolherImagem(st.selecao, input.dataset.uploadKey, input);
  });

  return { desenhar };
}
