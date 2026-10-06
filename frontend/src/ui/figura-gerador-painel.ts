// filepath: web/src/ui/figura-gerador-painel.ts
// ============================================================================
// WIRING do painel "Gerar figura" — busca no catálogo de nuvem, monta o
// formulário da capacidade escolhida, chama a rota e insere o resultado como
// bloco FIGURA no documento.
//
// A lógica pura (HTML do formulário, leitura/validação dos campos, corpo do
// pedido, classificação da resposta, mensagens de erro) mora em
// `figura-gerador.mts` e é testada sem DOM. Aqui só existe DOM e `fetch` — a
// divisão é a regra da casa (`.mts` puro × `.ts` de wiring).
//
// Por que o botão é injetado em vez de morar no `editor.html`: a barra é
// território de `menus-barra.mts` (ele casa `.barra-menu-trigger[aria-controls]`),
// e um botão avulso não entra nesse contrato — assim o painel não depende de
// editar HTML nenhum para existir.
// ============================================================================

import { TIPO_BLOCO } from '../constants.ts';
import {
  classificarResposta,
  corpoDaRequisicao,
  filtrarCatalogo,
  htmlDoFormulario,
  lerValores,
  mensagemDeErro,
  urlDaCapacidade,
  PREFIXO_NUVEM,
  type ItemCapacidade,
} from './figura-gerador.mts';
import { criarDadosFigura, indiceInsercao, type EstadoDaMidia } from './midia.ts';

export interface OpcoesDoGerador {
  /** Estado do documento — o mesmo contrato que `inicializarMidia` recebe. */
  st: EstadoDaMidia & {
    selecao?: string | null;
    doc: { blocks: Array<{ id: string }> };
  };
  renderizar: (opcoes?: { inspetor?: boolean }) => void;
  /** Sobe o PNG para o armazém do projeto e devolve `imagens/<hash>.png`. */
  guardarImagem: (arquivo: File | Blob) => Promise<string | null | undefined>;
  rolarAteBloco?: (el: Element, comportamento?: ScrollBehavior) => void;
  avisoRapido?: (texto: string, duracao?: number) => void;
  /** Onde pendurar o botão de abrir. Padrão: `header.barra`. */
  ancora?: Element | null;
}

/**
 * Rasteriza o SVG que o serviço devolveu.
 *
 * Existe porque `POST /api/imagens` aceita SÓ PNG/JPEG e responde 415 para SVG:
 * sem este passo a figura vetorial não entra no documento (e no PDF). O serviço
 * manda SVG autocontido (sem recurso externo), então desenhar num `<canvas>` e
 * exportar PNG é suficiente — e não depende da rede, ao contrário do
 * `pngDoTikz`, que busca as fontes do TikZ na internet.
 */
async function rasterizarSvg(svg: string): Promise<Blob> {
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
  try {
    const imagem = new Image();
    const carregada = new Promise<void>((resolve, reject) => {
      imagem.onload = () => resolve();
      imagem.onerror = () => reject(new Error('O desenho vetorial não pôde ser lido.'));
    });
    imagem.src = url;
    await carregada;
    // SVG sem `width`/`height` chega com naturalWidth 0; o `viewBox` é o plano B.
    const largura = imagem.naturalWidth || 800;
    const altura = imagem.naturalHeight || 600;
    const escala = Math.min(2, 4096 / Math.max(largura, altura));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(largura * escala));
    canvas.height = Math.max(1, Math.round(altura * escala));
    const contexto = canvas.getContext('2d');
    if (!contexto) throw new Error('Sem contexto 2D para rasterizar a figura.');
    // Fundo branco: a figura entra numa folha branca e o PDF não lida bem com
    // transparência em traço fino.
    contexto.fillStyle = '#ffffff';
    contexto.fillRect(0, 0, canvas.width, canvas.height);
    contexto.drawImage(imagem, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error('Falha ao gerar o PNG.'))),
        'image/png',
      );
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Lê o catálogo de capacidades.
 *
 * Devolve `null` quando a instalação é self-host (o backend responde 403/404 em
 * `/api/cloud/v1/*`): isso NÃO é erro, é o modo normal do editor offline — o
 * painel avisa e segue vivo em vez de derrubar o boot.
 */
async function carregarCatalogo(): Promise<ItemCapacidade[] | null> {
  try {
    const resposta = await fetch(`${PREFIXO_NUVEM}/capacidades`, {
      credentials: 'same-origin',
      headers: { accept: 'application/json' },
    });
    if (!resposta.ok) return null;
    const dados = await resposta.json();
    return Array.isArray(dados?.capacidades) ? (dados.capacidades as ItemCapacidade[]) : [];
  } catch {
    return null;
  }
}

export function criarGeradorDeFiguras({
  st,
  renderizar,
  guardarImagem,
  rolarAteBloco,
  avisoRapido,
  ancora,
}: OpcoesDoGerador): void {
  // Elemento por `querySelector` direto, sem o helper `$` de `app/dom.ts`: este
  // módulo é carregado durante o boot e cai em ciclo de import — o `$` chegaria
  // `undefined` e o erro apareceria longe daqui (armadilha documentada).
  const alvo = (ancora as Element | null) ?? document.querySelector('header.barra');
  if (!alvo) {
    console.warn('figura-gerador: não achei a barra para pendurar o botão.');
    return;
  }

  const botao = document.createElement('button');
  botao.type = 'button';
  botao.dataset.geradorFiguras = '1';
  botao.className = 'barra-acao';
  botao.textContent = 'Gerar figura';
  botao.title = 'Gerar figura a partir dos recursos de nuvem';
  botao.style.cssText = 'margin-inline-start:8px;padding:6px 12px;border-radius:8px;'
    + 'border:1px solid currentColor;background:transparent;color:inherit;font:inherit;cursor:pointer';
  alvo.appendChild(botao);

  let dialogo: HTMLDialogElement | null = null;
  let catalogo: ItemCapacidade[] | null = null;
  let escolhido: ItemCapacidade | null = null;
  /** O PNG pronto para inserir (rasterizado, quando o serviço devolveu SVG). */
  let figura: Blob | null = null;
  let ultimoJson: unknown = null;

  const el = <T extends HTMLElement>(seletor: string): T => {
    const achado = dialogo?.querySelector<T>(seletor);
    if (!achado) throw new Error(`figura-gerador: elemento ausente no painel: ${seletor}`);
    return achado;
  };

  function montarDialogo(): HTMLDialogElement {
    const d = document.createElement('dialog');
    d.dataset.geradorFiguras = '1';
    d.style.cssText = 'width:min(980px,94vw);max-height:88vh;overflow:auto;padding:20px;border-radius:12px';
    d.innerHTML = `
      <div style="display:flex;align-items:center;gap:12px;justify-content:space-between">
        <h2 style="margin:0;font-size:18px">Gerar figura</h2>
        <button type="button" data-fechar style="border:0;background:transparent;font:inherit;cursor:pointer">Fechar</button>
      </div>
      <p data-aviso class="ajuda" style="margin:8px 0"></p>
      <input type="search" data-busca placeholder="Pesquisar recurso (ex.: ecg, molécula, gráfico)" autocomplete="off"
        style="width:100%;padding:8px 10px;border-radius:8px;border:1px solid #ccc;font:inherit">
      <div style="display:grid;grid-template-columns:minmax(220px,300px) 1fr;gap:16px;margin-top:12px">
        <div data-lista role="listbox" style="max-height:52vh;overflow:auto;border:1px solid #ddd;border-radius:8px"></div>
        <div>
          <div data-form></div>
          <div data-erros class="ajuda" style="color:#b3261e;white-space:pre-line"></div>
          <div style="display:flex;gap:8px;align-items:center;margin-top:10px;flex-wrap:wrap">
            <button type="button" data-gerar>Gerar</button>
            <label class="ajuda">Legenda
              <input type="text" data-legenda style="font:inherit;padding:4px 6px;border-radius:6px;border:1px solid #ccc">
            </label>
            <button type="button" data-inserir disabled>Inserir no documento</button>
          </div>
          <div data-previa style="margin-top:12px"></div>
        </div>
      </div>`;
    d.querySelector('[data-fechar]')?.addEventListener('click', () => d.close());
    d.addEventListener('close', () => { figura = null; });
    return d;
  }

  function desenharLista(busca = ''): void {
    const lista = el<HTMLElement>('[data-lista]');
    const itens = filtrarCatalogo(catalogo, busca);
    if (!itens.length) {
      lista.innerHTML = '<div class="ajuda" style="padding:10px">Nenhum recurso encontrado.</div>';
      return;
    }
    // Agrupa por área só para leitura: a ordem do catálogo já vem por área.
    let areaAtual = '';
    const partes: string[] = [];
    for (const item of itens) {
      if (item.area && item.area !== areaAtual) {
        areaAtual = item.area;
        partes.push(`<div class="ajuda" style="padding:6px 10px;font-weight:600">${areaAtual}</div>`);
      }
      const ativo = escolhido?.id === item.id;
      partes.push(`<button type="button" role="option" aria-selected="${ativo}" data-item="${item.id}"
        style="display:block;width:100%;text-align:left;padding:6px 10px;border:0;background:${ativo ? '#eee' : 'transparent'};font:inherit;cursor:pointer">
        ${item.titulo || item.id}</button>`);
    }
    lista.innerHTML = partes.join('');
    for (const b of lista.querySelectorAll<HTMLButtonElement>('[data-item]')) {
      b.addEventListener('click', () => {
        const item = (catalogo || []).find((i) => i.id === b.dataset.item) || null;
        escolher(item);
      });
    }
  }

  function escolher(item: ItemCapacidade | null): void {
    escolhido = item;
    figura = null;
    ultimoJson = null;
    el<HTMLElement>('[data-erros]').textContent = '';
    el<HTMLElement>('[data-previa]').innerHTML = '';
    el<HTMLButtonElement>('[data-inserir]').disabled = true;
    el<HTMLElement>('[data-form]').innerHTML = item
      ? htmlDoFormulario(item)
      : '<div class="ajuda">Escolha um recurso na lista.</div>';
    const legenda = el<HTMLInputElement>('[data-legenda]');
    legenda.value = item?.titulo || '';
    desenharLista(el<HTMLInputElement>('[data-busca]').value);
  }

  async function gerar(): Promise<void> {
    const erros = el<HTMLElement>('[data-erros]');
    const previa = el<HTMLElement>('[data-previa]');
    const botaoInserir = el<HTMLButtonElement>('[data-inserir]');
    erros.textContent = '';
    previa.innerHTML = '';
    figura = null;
    ultimoJson = null;
    botaoInserir.disabled = true;

    if (!escolhido) { erros.textContent = 'Escolha um recurso primeiro.'; return; }
    const url = urlDaCapacidade(escolhido);
    if (!url) { erros.textContent = 'Este recurso não declara rota.'; return; }

    const { valores, erros: faltas } = lerValores(el<HTMLElement>('[data-form]'), escolhido);
    if (faltas.length) { erros.textContent = faltas.join('\n'); return; }

    const gerar = el<HTMLButtonElement>('[data-gerar]');
    gerar.disabled = true;
    gerar.textContent = 'Gerando…';
    try {
      const resposta = await fetch(url, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(corpoDaRequisicao(escolhido, valores)),
      });
      const tipo = resposta.headers.get('content-type') || '';
      const classe = classificarResposta(escolhido, tipo);

      if (!resposta.ok && classe !== 'imagem-png' && classe !== 'imagem-svg') {
        const corpo = await resposta.text();
        erros.textContent = mensagemDeErro(resposta.status, corpo);
        return;
      }

      if (classe === 'imagem-png') {
        figura = await resposta.blob();
        const src = URL.createObjectURL(figura);
        previa.innerHTML = `<img alt="Prévia da figura gerada" src="${src}" style="max-width:100%;border:1px solid #ddd;border-radius:8px">`;
        botaoInserir.disabled = false;
        return;
      }
      if (classe === 'imagem-svg') {
        const svg = await resposta.text();
        figura = await rasterizarSvg(svg);
        const src = URL.createObjectURL(figura);
        previa.innerHTML = `<img alt="Prévia da figura gerada" src="${src}" style="max-width:100%;border:1px solid #ddd;border-radius:8px">`;
        botaoInserir.disabled = false;
        return;
      }
      if (classe === 'json') {
        ultimoJson = await resposta.json();
        previa.innerHTML = `<pre style="max-height:32vh;overflow:auto;background:#f6f6f6;padding:10px;border-radius:8px;font-size:12px">${
          JSON.stringify(ultimoJson, null, 2).replace(/[<>&]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c] as string))
        }</pre><div class="ajuda">Resultado numérico: ainda não vira figura sozinho.</div>`;
        return;
      }
      erros.textContent = mensagemDeErro(resposta.status, await resposta.text());
    } catch (erro) {
      erros.textContent = `Não foi possível falar com o serviço: ${erro instanceof Error ? erro.message : String(erro)}`;
    } finally {
      gerar.disabled = false;
      gerar.textContent = 'Gerar';
    }
  }

  async function inserir(): Promise<void> {
    const erros = el<HTMLElement>('[data-erros]');
    if (!figura) { erros.textContent = 'Gere a figura antes de inserir.'; return; }
    const inserirBtn = el<HTMLButtonElement>('[data-inserir]');
    inserirBtn.disabled = true;
    try {
      if (avisoRapido) avisoRapido('Salvando a figura no projeto…');
      const caminho = await guardarImagem(new File([figura], 'figura-gerada.png', { type: 'image/png' }));
      if (!caminho) { erros.textContent = 'A imagem não pôde ser guardada no projeto.'; return; }
      const legenda = el<HTMLInputElement>('[data-legenda]').value.trim();
      const indice = indiceInsercao(st.doc.blocks, st.selecao);
      const novoId = st.insertBlockAt(
        indice,
        TIPO_BLOCO.FIGURA,
        criarDadosFigura(caminho, legenda || undefined),
      );
      renderizar({ inspetor: true });
      const elemento = novoId ? document.querySelector(`[data-id="${novoId}"]`) : null;
      if (elemento && rolarAteBloco) rolarAteBloco(elemento, 'smooth');
      if (avisoRapido) avisoRapido('Figura inserida no documento');
      dialogo?.close();
    } catch (erro) {
      erros.textContent = `Erro ao inserir: ${erro instanceof Error ? erro.message : String(erro)}`;
      inserirBtn.disabled = false;
    }
  }

  async function abrir(): Promise<void> {
    if (!dialogo) {
      dialogo = montarDialogo();
      document.body.appendChild(dialogo);
      el<HTMLInputElement>('[data-busca]').addEventListener('input', (e) => {
        desenharLista((e.target as HTMLInputElement).value);
      });
      el<HTMLButtonElement>('[data-gerar]').addEventListener('click', () => { void gerar(); });
      el<HTMLButtonElement>('[data-inserir]').addEventListener('click', () => { void inserir(); });
    }
    const aviso = el<HTMLElement>('[data-aviso]');
    if (catalogo === null) {
      aviso.textContent = 'Carregando recursos…';
      catalogo = await carregarCatalogo();
      if (catalogo === null) {
        aviso.textContent = 'Recursos de nuvem indisponíveis nesta instalação (modo self-host).';
        el<HTMLElement>('[data-lista]').innerHTML = '';
        el<HTMLElement>('[data-form]').innerHTML = '';
        if (!dialogo.open) dialogo.showModal();
        return;
      }
      aviso.textContent = `${catalogo.length} recursos disponíveis.`;
    }
    if (!escolhido) desenharLista('');
    if (!dialogo.open) dialogo.showModal();
  }

  botao.addEventListener('click', () => { void abrir(); });
}
