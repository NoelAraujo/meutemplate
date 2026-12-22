import * as st from '../state.ts';
import { analisar, html } from '../inline.ts';
import { ehCampoTextoCru } from '../constants.ts';
import { dadosDaEntradaBibTeX } from '../bibtex.mts';
import { textoDaCitacao, type Referencia } from '../bibliografia.ts';
import { consultarPagina, encontrarReferenciaExistente, entradaDosMetadados, linkPublico } from './referencia-web.mts';
import { chaveUnica, entradasBibtex, serializar } from './foco-inserir-referencias.ts';
import { comandosFolha, itensDosBlocos } from './latex-completar.mts';
import type { Rotulo } from '../paginar.ts';
import { CITACAO_ABERTA, adicionarReferenciasDaFonte, adicionarReferenciasDoBibtex, pareceFonteRemota } from './colar-bibtex.mts';
import { avisoRapido } from './persistencia.mts';
import { acharCitacoesAdjacentes, alternarEstiloCitacao, mesclarCitacoesAdjacentes } from '../citacoes/transformar.mts';
import './completar-folha.css';

type Item = { chave: string; detalhe: string };
const tags = new Map(Object.entries({ texttt: 'code', textbf: 'b', textit: 'i', emph: 'i', underline: 'u' }));
const normal = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

export function completarFolha(paginas: HTMLElement, area: HTMLElement, rotulos: () => Map<string, Rotulo>, permitido: () => boolean) {
  const menu = document.createElement('div');
  menu.className = 'completar-folha';
  menu.hidden = true;
  area.append(menu);
  let indice = 0;
  let botoes: HTMLButtonElement[] = [];
  let alvo: HTMLElement | null = null;
  let posicionar = () => {};
  /** Clique numa citação ou rótulo: o que se digita vai para a busca, não para a folha. */
  let digitaNaBusca = false;
  const visiveis = () => botoes.filter((b) => !b.hidden);
  function fechar() {
    paginas.removeAttribute('data-completando');
    menu.hidden = true;
    menu.querySelector('.completar-referencia-web')?.remove();
    alvo = null;
    digitaNaBusca = false;
    posicionar = () => {};
  }
  function campo(no: Node | null) {
    const el = no instanceof Element ? no : no?.parentElement;
    const c = el?.closest<HTMLElement>('[data-campo][contenteditable="true"]');
    return c && paginas.contains(c) && permitido() && !ehCampoTextoCru(c.dataset.campo)
      && !el?.closest('[data-tex], [data-nota], [data-tabela-celula], [data-pretextual-direct]') ? c : null;
  }
  function marcar(i: number) {
    const vis = visiveis();
    if (!vis.length) return;
    indice = ((i % vis.length) + vis.length) % vis.length;
    botoes.forEach((b) => b.setAttribute('aria-selected', 'false'));
    const b = vis[indice];
    b.setAttribute('aria-selected', 'true');
    const caixa = b.offsetParent instanceof HTMLElement ? b.offsetParent : b.parentElement;
    if (!caixa) return;
    if (b.offsetTop < caixa.scrollTop) caixa.scrollTop = b.offsetTop;
    if (b.offsetTop + b.offsetHeight > caixa.scrollTop + caixa.clientHeight)
      caixa.scrollTop = b.offsetTop + b.offsetHeight - caixa.clientHeight;
  }

  function trocar(c: HTMLElement, faixa: Range, novo: Node, voltar = 0, bib?: Record<string, unknown>) {
    fechar();
    if (!c.isConnected || !c.contains(faixa.startContainer) || !campo(c)) return;
    c.focus({ preventScroll: true });
    faixa.deleteContents();
    faixa.insertNode(novo);
    if (novo instanceof Text) faixa.setStart(novo, novo.length - voltar);
    else {
      // Chromium tende a continuar dentro do último span, perdendo a digitação
      // quando o editor serializa a chave. O editor já remove este separador.
      const saida = document.createTextNode('\u200b');
      novo.parentNode!.insertBefore(saida, novo.nextSibling);
      faixa.setStart(saida, 1);
    }
    faixa.collapse(true);
    const sel = getSelection();
    sel?.removeAllRanges();
    sel?.addRange(faixa);
    // O editor registra o checkpoint antes de ler o DOM. A obra entra no mesmo passo.
    c.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertReplacementText' }));
    if (bib) {
      const id = st.selecao;
      st.insertBlockAt({ indice: st.doc.blocks.length, tipo: 'referencia', dados: bib, semHistorico: true });
      st.selecionar(id);
      st.salvar();
    }
  }

  function abrir(c: HTMLElement, faixa: Range, cmd: string, filtro: string, ancora: () => DOMRect, prefixo = '', focarBusca = false, url?: string) {
    const cit = cmd === 'cite' || cmd === 'citeonline';
    const mapa = rotulos();
    const catalogo = cmd ? itensDosBlocos(st.doc.blocks) : null;
    const itens: Item[] = !catalogo ? comandosFolha.map(o => ({ chave: o.rotulo, detalhe: o.detalhe }))
      : cit ? [...catalogo.citacoes] : [...mapa].map(([chave, r]) => ({
        chave, detalhe: [r.nome, r.numero, st.blocoPorId(r.id)?.dados.legenda].filter(Boolean).join(' '),
      }));
    const buscaInicial = normal(filtro);
    const combina = (i: Item) => normal(i.chave + ' ' + i.detalhe).includes(buscaInicial);
    const lista = catalogo ? itens : itens.filter(combina);
    if (!lista.length && !cit) { fechar(); return; }
    if (catalogo && !cit && buscaInicial && !itens.some(combina)) { fechar(); return; }
    alvo = c;
    digitaNaBusca = focarBusca;
    paginas.setAttribute('data-completando', '');
    menu.hidden = false;
    menu.replaceChildren();
    delete menu.dataset.ancora;
    botoes = [];
    const listaEl = document.createElement('div');
    listaEl.className = 'completar-lista';
    let campoBusca: HTMLInputElement | null = null;
    const vazio = document.createElement('p');
    vazio.className = 'completar-vazio';
    vazio.hidden = true;
    vazio.textContent = cit ? 'Nenhuma referência encontrada.' : 'Nenhum rótulo encontrado.';
    if (catalogo) {
      const rotulo = cit ? 'Buscar referência' : 'Buscar rótulo';
      const caixa = document.createElement('label');
      caixa.className = 'completar-busca';
      const campo = document.createElement('input');
      campo.type = 'search';
      campo.autocomplete = 'off';
      campo.spellcheck = false;
      campo.placeholder = rotulo;
      campo.setAttribute('aria-label', rotulo);
      campo.value = filtro;
      campo.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
          e.preventDefault();
          marcar(indice + (e.key === 'ArrowUp' ? -1 : 1));
        } else if (e.key === 'Enter') {
          e.preventDefault();
          visiveis()[indice]?.click();
        }
      });
      const icone = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      icone.setAttribute('viewBox', '0 0 24 24');
      icone.setAttribute('aria-hidden', 'true');
      icone.innerHTML = '<circle cx="11" cy="11" r="6.5"></circle><path d="m16.2 16.2 4 4"></path>';
      caixa.append(campo, icone);
      campoBusca = campo;
      menu.append(caixa, vazio);
    }
    menu.append(listaEl);
    posicionar = () => {
      if (!c.isConnected) return fechar();
      const r = ancora(), a = area.getBoundingClientRect();
      const acima = r.bottom + menu.offsetHeight + 8 > a.bottom && r.top - a.top > a.bottom - r.bottom;
      const caixaBusca = menu.querySelector('.completar-busca');
      if (caixaBusca && !caixaBusca.hasAttribute('hidden')) menu.dataset.ancora = acima ? 'acima' : 'abaixo';
      else delete menu.dataset.ancora;
      const x = Math.max(6, Math.min(r.left - a.left, area.clientWidth - menu.offsetWidth - 6));
      menu.style.left = x + area.scrollLeft + 'px';
      menu.style.top = (acima ? r.top - menu.offsetHeight - 6 : r.bottom + 6) - a.top + area.scrollTop + 'px';
    };
    function filtrar() {
      const q = normal(campoBusca?.value ?? '');
      let obras = 0;
      for (const b of botoes) {
        if (b.dataset.acao === 'colar') continue;
        const ok = !q || (b.dataset.termo ?? '').includes(q);
        b.hidden = !ok;
        if (ok) obras += 1;
      }
      vazio.hidden = obras > 0;
      const vis = visiveis();
      const atual = vis.findIndex((b) => b.getAttribute('aria-selected') === 'true');
      if (atual >= 0) marcar(atual);
      else {
        const obra = vis.findIndex((b) => b.dataset.acao !== 'colar');
        marcar(obra >= 0 ? obra : 0);
      }
      posicionar();
    }
    campoBusca?.addEventListener('input', () => filtrar());
    function escolher(chave: string, bib?: Referencia) {
      if (!cmd) {
        trocar(c, faixa, document.createTextNode(chave + '{}'), 1);
        return;
      }
      const refs = new Map<string, Referencia>();
      for (const b of st.doc.blocks) if (b.tipo === 'referencia') refs.set(String(b.dados.chave), b.dados as Referencia);
      if (bib) refs.set(chave, bib);
      const caixa = document.createElement('template');
      caixa.innerHTML = html(analisar('\\' + cmd + '{' + prefixo + chave + '}').pedacos, { rotulos: mapa, citacoes: refs });
      const elemento = caixa.content.querySelector<HTMLElement>('[data-cite],[data-ref]');
      if (elemento) trocar(c, faixa, elemento, 0, bib && { ...bib });
    }
    if (cit && url) {
      const existentePorUrl = encontrarReferenciaExistente(st.doc.blocks, { url });
      if (existentePorUrl) {
        escolher(existentePorUrl);
        return;
      }
      const original = faixa.toString();
      const mensagem = document.createElement('div');
      mensagem.className = 'completar-lista completar-referencia-web';
      mensagem.setAttribute('role', 'status');
      mensagem.textContent = 'Consultando a página…';
      menu.replaceChildren(mensagem);
      posicionar();
      const atual = () => mensagem.isConnected && !menu.hidden && c.isConnected
        && c.contains(faixa.startContainer) && faixa.toString() === original;
      void consultarPagina(url).then(metadados => {
        if (!atual()) return;
        const entrada = entradaDosMetadados(metadados);
        if (!entrada.campos.title) throw new Error('A página não informou o título.');
        const jaExiste = encontrarReferenciaExistente(st.doc.blocks, {
          url: entrada.campos.url ?? url,
          doi: entrada.campos.doi,
          titulo: entrada.campos.title,
          ano: entrada.campos.year ?? entrada.campos.date,
        });
        if (jaExiste) {
          escolher(jaExiste);
          return;
        }
        const usadas = new Set(st.doc.blocks.filter(b => b.tipo === 'referencia').map(b => String(b.dados.chave ?? '')));
        entrada.chave = chaveUnica(entrada.chave, usadas);
        escolher(entrada.chave, { ...dadosDaEntradaBibTeX(entrada), bibtex: serializar(entrada) });
      }).catch((erro: unknown) => {
        if (!atual()) return;
        const motivo = erro instanceof Error ? erro.message : 'Não foi possível identificar a referência.';
        mensagem.textContent = motivo + ' Com o cursor dentro das chaves, pressione Enter para tentar novamente.';
        posicionar();
      });
      return;
    }
    function botao(nome: string, detalhe: string, executar: () => void) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = nome;
      const info = document.createElement('small');
      info.textContent = detalhe;
      b.append(info);
      b.dataset.termo = normal(nome + ' ' + detalhe);
      b.onmousedown = e => e.preventDefault();
      b.onclick = executar;
      botoes.push(b);
      listaEl.append(b);
      return b;
    }
    const atual = faixa.startContainer.childNodes[faixa.startOffset];
    const chaveAtual = atual instanceof HTMLElement ? atual.dataset.cite ?? atual.dataset.ref : undefined;
    if (cit) {
      const colar = botao('+ Colar BibTeX', 'Adicionar à bibliografia e citar', () => {
      const entrada = document.createElement('textarea');
      entrada.placeholder = '@article{chave, author = {...}, title = {...}, year = {...}}';
      entrada.setAttribute('aria-label', 'Entrada BibTeX');
      const previa = document.createElement('p');
      previa.setAttribute('role', 'status');
      const inserir = document.createElement('button');
      inserir.type = 'button';
      inserir.disabled = true;
      inserir.textContent = 'Adicionar ao .bib e citar';
      entrada.oninput = () => {
        inserir.disabled = true;
        try {
          const obras = entradasBibtex(entrada.value);
          if (obras.length !== 1) throw new Error('Cole uma obra por vez.');
          const dados = dadosDaEntradaBibTeX(obras[0])!;
          if (!dados.titulo) throw new Error('Informe o título da obra.');
          if (itens.some(i => i.chave === dados.chave)) throw new Error('Chave já cadastrada. Escolha a obra na lista ou altere a chave.');
          previa.textContent = textoDaCitacao(dados, cmd === 'citeonline') + ' · ' + dados.titulo;
          inserir.onclick = () => escolher(dados.chave, { ...dados, bibtex: entrada.value.trim() });
          inserir.disabled = false;
        } catch (erro) { previa.textContent = (erro as Error).message; }
        posicionar();
      };
      botoes = [];
      vazio.hidden = true;
      listaEl.replaceChildren(entrada, previa, inserir);
      menu.querySelector('.completar-busca')?.setAttribute('hidden', '');
      posicionar();
      entrada.focus({ preventScroll: true });
    });
      colar.dataset.acao = 'colar';
    }
    for (const i of lista) botao(i.chave, i.detalhe, () => escolher(i.chave));
    const escolhido = lista.findIndex(i => i.chave === chaveAtual);
    // O "Colar BibTeX" vem primeiro na lista; a seleção começa na primeira obra, não nele.
    const deslocamento = cit ? 1 : 0;
    const preferido = Math.min(botoes.length - 1, Math.max(0, escolhido) + deslocamento);
    if (escolhido >= 0) botoes[escolhido + deslocamento].prepend('✓ ');
    marcar(preferido);
    if (campoBusca) filtrar();
    else posicionar();
    if (focarBusca && campoBusca) requestAnimationFrame(() => {
      if (!menu.hidden) campoBusca.focus({ preventScroll: true });
    });
  }

  function sugerir(forcar = false) {
    const s = getSelection();
    const no = s?.anchorNode;
    const c = campo(no ?? null);
    if (!s?.isCollapsed || !c || !no || no.parentElement?.closest('[data-ref],[data-cite]')) return fechar();
    const cursor = s.getRangeAt(0).cloneRange();
    const faixa = cursor.cloneRange();
    const antes = no instanceof Text ? no.data.slice(0, s.anchorOffset) : '';
    const depois = no instanceof Text ? no.data.slice(s.anchorOffset) : '';
    const m = /\\(citeonline|cite|eqref|ref)\{([^{}\\]*)$/.exec(antes);
    const comando = /\\[a-z]*$/i.exec(antes);
    const trecho = m || comando;
    if (!trecho && !forcar) {
      fechar();
      if (/\\(?:textbf|textit|texttt|emph|underline|section|subsection|footnote)\{[^{}]*$/.test(antes))
        paginas.setAttribute('data-completando', '');
      return;
    }
    if (trecho) faixa.setStart(no, trecho.index);
    if (m && depois.startsWith('}')) faixa.setEnd(no, s.anchorOffset + 1);
    const partes = m?.[2].split(',') ?? [];
    const filtro = partes.pop()?.trim() ?? comando?.[0] ?? '';
    abrir(c, faixa, m?.[1] ?? '', filtro, () => cursor.getClientRects()[0] ?? c.getBoundingClientRect(),
      partes.length ? partes.join(',') + ',' : '');
  }

  function formatar() {
    const s = getSelection(), no = s?.anchorNode;
    const c = campo(no ?? null);
    if (!c || !s?.isCollapsed || !(no instanceof Text)) return;
    const m = /\\([a-z]+)\{([^{}]+)\}$/.exec(no.data.slice(0, s.anchorOffset));
    const tag = m && tags.get(m[1]);
    if (!m || !tag) return;
    const el = document.createElement(tag);
    el.textContent = m[2];
    const faixa = s.getRangeAt(0).cloneRange();
    faixa.setStart(no, m.index);
    trocar(c, faixa, el);
  }
  function consultarCitacao(s: Selection, no: Text, c: HTMLElement, abertura: RegExpExecArray, link: string): boolean {
    let url: string;
    try { url = linkPublico(link); }
    catch { return false; }
    let pos = s.anchorOffset;
    const complemento = abertura[2].trim() ? '' : link;
    const fecha = no.data[pos] === '}' ? '' : '}';
    if (complemento || fecha) {
      no.insertData(pos, complemento + fecha);
      pos += complemento.length;
      s.collapse(no, pos);
      c.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText' }));
      if (!no.isConnected) return true;
    }
    const cursor = s.getRangeAt(0).cloneRange();
    const faixa = cursor.cloneRange();
    faixa.setStart(no, abertura.index);
    faixa.setEnd(no, pos + 1);
    abrir(c, faixa, abertura[1], '', () => cursor.getClientRects()[0] ?? c.getBoundingClientRect(), '', false, url);
    return true;
  }

  function consultarLinkNoCursor(): boolean {
    const s = getSelection(), no = s?.anchorNode;
    const c = campo(no ?? null);
    if (!s?.isCollapsed || !(no instanceof Text) || !c) return false;
    const abertura = CITACAO_ABERTA.exec(no.data.slice(0, s.anchorOffset));
    return !!abertura && /^https?:\/\//iu.test(abertura[2].trim())
      && consultarCitacao(s, no, c, abertura, abertura[2].trim());
  }

  paginas.addEventListener('beforeinput', e => {
    if (e.data === '}' && e.cancelable && !e.isComposing && consultarLinkNoCursor()) {
      e.preventDefault();
    }
  }, true);
  paginas.addEventListener('input', e => {
    if ((e as InputEvent).isComposing) return;
    const s = getSelection(), no = s?.anchorNode;
    if (s?.isCollapsed && no instanceof Text && campo(no)) {
      const vazio = /\\(?:citeonline|cite)\{\s*\}$/u.exec(no.data.slice(0, s.anchorOffset));
      if (vazio) {
        s.collapse(no, s.anchorOffset - 1);
        sugerir();
        return;
      }
    }
    if ((e as InputEvent).data === '}') formatar();
    sugerir();
  });
  // BibTeX colado entre as chaves de um \cite{}: cadastra a obra e cita, como no campo "Colar BibTeX".
  paginas.addEventListener('paste', e => {
    const s = getSelection(), no = s?.anchorNode;
    const c = campo(no ?? null);
    if (!c || !s?.isCollapsed || !(no instanceof Text) || no.parentElement?.closest('[data-ref],[data-cite]')) return;
    const m = CITACAO_ABERTA.exec(no.data.slice(0, s.anchorOffset));
    const texto = e.clipboardData?.getData('text/plain') ?? '';
    if (m && !m[2].trim() && /^https?:\/\//iu.test(texto.trim()) && !pareceFonteRemota(texto)
        && consultarCitacao(s, no, c, m, texto.trim())) {
      e.preventDefault();
      e.stopImmediatePropagation();
      return;
    }
    if (!m) return;
    const bibtex = /^\s*@/.test(texto);
    if (!bibtex && !pareceFonteRemota(texto)) return;
    const faixa = document.createRange();
    faixa.setStart(no, m.index);
    faixa.setEnd(no, no.data[s.anchorOffset] === '}' ? s.anchorOffset + 1 : s.anchorOffset);
    const inserir = (chaves: string[]) => {
      const antes = m[2].split(',').map(k => k.trim()).filter(Boolean);
      const refs = new Map<string, Referencia>();
      for (const b of st.doc.blocks) if (b.tipo === 'referencia') refs.set(String(b.dados.chave), b.dados as Referencia);
      const caixa = document.createElement('template');
      caixa.innerHTML = html(analisar('\\' + m[1] + '{' + [...antes, ...chaves.filter((k, i) => !antes.includes(k) && chaves.indexOf(k) === i)].join(',') + '}').pedacos, { rotulos: rotulos(), citacoes: refs });
      const elemento = caixa.content.querySelector<HTMLElement>('[data-cite]');
      if (elemento) trocar(c, faixa, elemento);
    };
    if (bibtex) {
      const chaves = adicionarReferenciasDoBibtex(texto);
      if (!chaves) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      inserir(chaves);
      return;
    }
    e.preventDefault();
    e.stopImmediatePropagation();
    avisoRapido('Buscando referência…');
    const posColagem = s.anchorOffset;
    const deixarTexto = () => {
      avisoRapido('Não consegui buscar essa referência.');
      if (!no.isConnected) return;
      no.insertData(Math.min(posColagem, no.length), texto.trim());
      c.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertFromPaste' }));
    };
    void adicionarReferenciasDaFonte(texto).then(chaves => {
      if (!chaves) { deixarTexto(); return; }
      if (no.isConnected) inserir(chaves);
    }, deixarTexto);
  }, true);
  /** Sugestão discreta: citações coladas (`(A, 2020) (B, 2021)`) viram uma só (`(A, 2020; B, 2021)`). */
  function juntarAdjacentes(el: HTMLElement, c: HTMLElement) {
    const vazio = (n: Node | null) => n instanceof Text && /^[ \t~\u00a0\u200b]*$/.test(n.data);
    const ehCit = (n: Node | null): n is HTMLElement => n instanceof HTMLElement && n.matches('[data-cite]');
    const corrida = [el];
    for (const dir of ['previousSibling', 'nextSibling'] as const) {
      let n = el[dir];
      for (;;) {
        const alvo = vazio(n) ? n![dir] : n;
        if (!ehCit(alvo)) break;
        if (dir === 'previousSibling') corrida.unshift(alvo); else corrida.push(alvo);
        n = alvo[dir];
      }
    }
    if (corrida.length < 2) return;
    const texto = corrida.map(x => '\\' + (x.dataset.citeonline ? 'citeonline' : 'cite') + '{' + (x.dataset.cite ?? '') + '}').join(' ');
    const [sug] = acharCitacoesAdjacentes(texto);
    if (!sug || sug.inicio !== 0 || sug.fim !== texto.length) return;
    const botao = document.createElement('button');
    botao.type = 'button';
    botao.className = 'completar-alternar';
    botao.textContent = `Juntar ${corrida.length} citações em uma`;
    botao.addEventListener('click', ev => {
      ev.preventDefault();
      const refs = new Map<string, Referencia>();
      for (const b of st.doc.blocks) if (b.tipo === 'referencia') refs.set(String(b.dados.chave), b.dados as Referencia);
      const caixa = document.createElement('template');
      caixa.innerHTML = html(analisar(mesclarCitacoesAdjacentes(texto, [sug])).pedacos, { rotulos: rotulos(), citacoes: refs });
      const elemento = caixa.content.querySelector<HTMLElement>('[data-cite]');
      if (!elemento) return;
      const faixa = document.createRange();
      faixa.setStartBefore(corrida[0]);
      faixa.setEndAfter(corrida[corrida.length - 1]);
      trocar(c, faixa, elemento);
    });
    menu.append(botao);
  }
  paginas.addEventListener('click', e => {
    const el = (e.target as Element).closest<HTMLElement>('[data-ref],[data-cite]');
    const c = campo(el);
    if (!el || !c) return;
    const faixa = document.createRange();
    faixa.selectNode(el);
    const cmd = el.hasAttribute('data-ref') ? (el.dataset.refeq ? 'eqref' : 'ref')
      : (el.dataset.citeonline ? 'citeonline' : 'cite');
    const linha = [...el.getClientRects()].findIndex(r => e.clientY >= r.top && e.clientY <= r.bottom);
    abrir(c, faixa, cmd, '', () => el.getClientRects()[linha] ?? el.getBoundingClientRect(), '', true);
    if (cmd === 'ref' || cmd === 'eqref' || menu.hidden) return;
    // Alterna (Autor, 2020) ↔ Autor (2020) sem redigitar a citação.
    const alternar = document.createElement('button');
    alternar.type = 'button';
    alternar.className = 'completar-alternar';
    alternar.textContent = cmd === 'cite' ? 'Mudar para Autor (ano)' : 'Mudar para (Autor, ano)';
    alternar.addEventListener('click', ev => {
      ev.preventDefault();
      const refs = new Map<string, Referencia>();
      for (const b of st.doc.blocks) if (b.tipo === 'referencia') refs.set(String(b.dados.chave), b.dados as Referencia);
      const caixa = document.createElement('template');
      // alternarEstiloCitacao troca só o comando e preserva chaves/opcionais.
      const trocada = alternarEstiloCitacao('\\' + cmd + '{' + (el.dataset.cite ?? '') + '}');
      caixa.innerHTML = html(analisar(trocada).pedacos, { rotulos: rotulos(), citacoes: refs });
      const elemento = caixa.content.querySelector<HTMLElement>('[data-cite]');
      if (elemento) trocar(c, faixa, elemento);
    });
    menu.append(alternar);
    juntarAdjacentes(el, c);
  });
  document.addEventListener('pointerdown', e => {
    if (!menu.contains(e.target as Node)) fechar();
  }, true);
  document.addEventListener('focusin', e => {
    if (!menu.contains(e.target as Node) && e.target !== alvo) fechar();
  });
  window.addEventListener('resize', () => posicionar());
  menu.addEventListener('keydown', e => { if (e.key === 'Escape') { alvo?.focus(); fechar(); } });
  paginas.addEventListener('keydown', e => {
    if (e.isComposing || !campo(e.target as Node)) return;
    const consumir = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    if (['}', 'Enter', 'Tab'].includes(e.key) && consultarLinkNoCursor()) {
      consumir();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.code === 'Space') { consumir(); sugerir(true); return; }
    if (alvo && !e.shiftKey) {
      if (e.key === 'Escape') { consumir(); fechar(); return; }
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { consumir(); marcar(indice + (e.key === 'ArrowUp' ? -1 : 1)); return; }
      if (e.key === 'Enter' || e.key === 'Tab') { consumir(); visiveis()[indice]?.click(); return; }
      if (e.key.startsWith('Arrow') || e.key === 'Home' || e.key === 'End' || e.ctrlKey || e.metaKey) fechar();
    }
    const busca = menu.querySelector<HTMLInputElement>('.completar-busca input');
    const caixaBusca = busca?.closest<HTMLElement>('.completar-busca');
    if (alvo && digitaNaBusca && busca && caixaBusca && !caixaBusca.hidden
        && !e.ctrlKey && !e.metaKey && !e.altKey && (e.key === 'Backspace' || e.key.length === 1)) {
      consumir();
      busca.focus({ preventScroll: true });
      busca.value = e.key === 'Backspace' ? busca.value.slice(0, -1) : busca.value + e.key;
      busca.setSelectionRange(busca.value.length, busca.value.length);
      busca.dispatchEvent(new Event('input'));
      return;
    }
    if (!['}', 'Tab', 'ArrowRight', 'Enter'].includes(e.key)) return;
    const s = getSelection(), no = s?.anchorNode;
    if (!s?.isCollapsed || !(no instanceof Text) || no.data[s.anchorOffset] !== '}') return;
    if (!/\\[a-z]+\{[^{}]*$/.test(no.data.slice(0, s.anchorOffset))) return;
    consumir();
    s.collapse(no, s.anchorOffset + 1);
    fechar();
    formatar();
    if (/\\(?:(?:sub)?section|footnote)\{/.test(no.data)) {
      campo(no)?.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText' }));
    }
  }, true);
}
