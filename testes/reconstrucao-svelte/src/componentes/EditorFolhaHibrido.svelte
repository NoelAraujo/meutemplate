<script>
  import { docStore } from '../stores/documentoStore.svelte.js';
  import { FORMATO_PAGINA, TIPO_BLOCO, COLUNA } from '../constants.js';
  import { criarSortable } from '../acoes/sortable.js';

  function aoDigitar(id, e) {
    docStore.atualizarBloco(id, { texto: e.target.innerText });
  }

  const sortableFolha = criarSortable({
    handle: '.alca-arraste',
    filtro: '[contenteditable="true"], input, textarea, button, a',
    onReordenar: (oldIndex, newIndex) => docStore.reordenarBlocos(oldIndex, newIndex)
  });

  function classeFormato(formato) {
    return formato === FORMATO_PAGINA.TG_ITA ? 'formato-tgita' : 'formato-artbook';
  }
</script>

<main class="area-bancada">
  <div class="folha-envelope">
    <div
      class="folha-papel {classeFormato(docStore.formatoPagina)}"
      id="folha-artbook"
    >
      <!-- Fólio Superior Fiel ao artbook.cls -->
      <header class="folio-topo">
        <div class="folio-spread">
          <span class="folio-badge-num">1</span>
          <span class="folio-capitulo-nome">{docStore.nomeProjeto}</span>
        </div>
        <div class="folio-regua"></div>
      </header>

      <!-- Mancha Tipográfica do Livro Reordenável com SortableJS -->
      <div class="mancha-conteudo" use:sortableFolha>
        {#each docStore.blocos as b (b.id)}
          <div
            class="bloco-artbook tipo-{b.tipo}"
            class:lado-nota={b.coluna === COLUNA.NOTA}
            class:selecionado={docStore.blocoSelecionadoId === b.id}
            onclick={() => docStore.selecionarBloco(b.id)}
            data-bloco-id={b.id}
            role="article"
          >
            <div class="alca-arraste" title="Arrastar bloco para reordenar no livro">⠿</div>
            {#if b.tipo === TIPO_BLOCO.CAPITULO}
              <div class="capitulo-bloco">
                <span class="capitulo-etiqueta">CAPÍTULO 1</span>
                <h1 class="capitulo-titulo">{b.titulo}</h1>
                <div class="capitulo-fio"></div>
              </div>

            {:else if b.tipo === TIPO_BLOCO.SECAO}
              <div class="secao-bloco">
                <h2 class="secao-titulo">{b.titulo}</h2>
              </div>

            {:else if b.tipo === TIPO_BLOCO.PARAGRAFO}
              <p
                class="paragrafo-corpo"
                contenteditable="true"
                oninput={(e) => aoDigitar(b.id, e)}
              >{b.texto}</p>

            {:else if b.tipo === TIPO_BLOCO.FIGURA}
              <figure class="figura-bloco">
                <div class="figura-quadro">
                  <div class="figura-placeholder">
                    <span class="figura-icone">📐</span>
                    <span>[Figura: {b.arquivo || 'esquema_vetorial.svg'}]</span>
                  </div>
                </div>
                <figcaption class="figura-legenda-texto">
                  <strong>Figura 1.1</strong> — {b.legenda}
                  <span class="figura-fonte">Fonte: {b.credito}.</span>
                </figcaption>
              </figure>

            {:else if b.tipo === TIPO_BLOCO.EQUACAO}
              <div class="equacao-container">
                <div class="equacao-formula">
                  <code>{b.expressao}</code>
                </div>
                {#if b.numero}
                  <span class="equacao-rotulo">({b.numero})</span>
                {/if}
              </div>

            {:else if b.tipo === TIPO_BLOCO.CITACAO}
              <blockquote class="citacao-longa">
                <p>"{b.texto}"</p>
                <cite>({b.autor}, {b.ano})</cite>
              </blockquote>

            {:else}
              <div class="cartao-codigo">
                <div class="codigo-topo">
                  <span>julia</span>
                  <span>algoritmo.jl</span>
                </div>
                <pre><code>function discretizar(malha, refinamento)
    println("Calculando nós estruturais...")
    return malha * refinamento
end</code></pre>
              </div>
            {/if}
          </div>
        {/each}
      </div>

      <!-- Rodapé da Folha com Nota de Rodapé e Badge Mostarda -->
      <footer class="folha-rodape">
        <div class="rodape-fio"></div>
        <div class="rodape-nota">
          <span class="badge-mostarda">*</span>
          <span class="nota-texto">Exemplo renderizado com geometria proporcional do artbook.cls (176×240mm).</span>
        </div>
      </footer>
    </div>
  </div>
</main>

<style>
  .area-bancada {
    flex: 1;
    background: var(--ui-fundo);
    overflow-y: auto;
    padding: 40px 20px;
    display: flex;
    justify-content: center;
  }
  .folha-envelope {
    filter: drop-shadow(0 2px 8px rgba(0,0,0,0.12)) drop-shadow(0 18px 40px rgba(0,0,0,0.18));
  }
  .folha-papel {
    background: #ffffff;
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    position: relative;
    color: var(--ink);
    font-family: 'TeX Gyre Heros', Helvetica, Arial, sans-serif;
  }
  /* Geometria real do artbook: 176x240mm */
  .folha-papel.formato-artbook {
    width: 620px;
    min-height: 845px;
    padding: 38px 45px 34px 45px;
  }
  /* Geometria A4: TG ITA */
  .folha-papel.formato-tgita {
    width: 720px;
    min-height: 1018px;
    padding: 50px 60px;
  }

  /* Fólio Superior */
  .folio-topo {
    margin-bottom: 24px;
  }
  .folio-spread {
    display: flex;
    align-items: center;
    gap: 12px;
    margin-bottom: 6px;
  }
  .folio-badge-num {
    background: var(--mustard);
    color: #ffffff;
    font-size: 11px;
    font-weight: 700;
    padding: 2px 7px;
    border-radius: 3px;
  }
  .folio-capitulo-nome {
    font-size: 10px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: var(--notegray);
  }
  .folio-regua {
    height: 0.8px;
    background: var(--rulegray);
    width: 100%;
  }

  /* Mancha de Conteúdo */
  .mancha-conteudo {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 16px;
  }

  /* Bloco Selecionado e Coluna de Notas */
  .bloco-artbook {
    position: relative;
    padding: 6px 8px 6px 24px;
    border-radius: 4px;
    border: 1px dashed transparent;
    transition: background 0.12s, border-color 0.12s;
  }
  .bloco-artbook:hover {
    border-color: #e2e8f0;
  }
  .bloco-artbook:hover .alca-arraste,
  .bloco-artbook.selecionado .alca-arraste {
    opacity: 0.7;
  }
  .bloco-artbook.selecionado {
    border-color: var(--mustard);
    background: rgba(198, 138, 30, 0.04);
  }
  .alca-arraste {
    position: absolute;
    left: 4px;
    top: 6px;
    width: 16px;
    height: 20px;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 13px;
    color: var(--ui-suave);
    cursor: grab;
    opacity: 0;
    transition: opacity 0.15s;
    user-select: none;
  }
  .alca-arraste:hover {
    opacity: 1 !important;
    color: var(--mustard);
  }
  :global(.mancha-conteudo .arrastando-fantasma) {
    opacity: 0.3 !important;
    background: var(--ui-acento-fraco) !important;
    border: 1.5px dashed var(--mustard) !important;
  }
  :global(.mancha-conteudo .arrastando) {
    opacity: 0.9 !important;
    cursor: grabbing !important;
  }
  :global(.mancha-conteudo .arrastando-ativo) {
    box-shadow: 0 10px 30px rgba(0, 0, 0, 0.18) !important;
    background: #ffffff !important;
    border-radius: 4px;
  }
  /* Coluna de Notas Lateral (Grade 0.7 leitura e 0.3 notas) */
  .bloco-artbook.lado-nota {
    width: 40%;
    margin-left: auto;
    border-left: 2px solid var(--mustard);
    padding-left: 10px;
    font-size: 11px;
    color: var(--notegray);
  }

  /* Tipos de Blocos */
  .capitulo-bloco {
    margin: 10px 0 16px;
  }
  .capitulo-etiqueta {
    font-size: 11px;
    font-weight: 700;
    color: var(--mustard);
    letter-spacing: 0.1em;
    display: block;
    margin-bottom: 4px;
  }
  .capitulo-titulo {
    font-size: 26px;
    font-weight: 700;
    line-height: 1.15;
    margin: 0 0 12px;
    color: var(--ink);
  }
  .capitulo-fio {
    height: 1.5px;
    background: var(--ink);
    width: 100%;
  }

  .secao-titulo {
    font-size: 17px;
    font-weight: 700;
    margin: 0;
    color: var(--ink);
  }

  .paragrafo-corpo {
    font-size: 13.5px;
    line-height: 1.55;
    margin: 0;
    text-align: justify;
    color: var(--ink);
    outline: none;
  }

  /* Figura */
  .figura-bloco {
    margin: 8px 0;
  }
  .figura-quadro {
    background: #f8fafc;
    border: 1px solid #e2e8f0;
    border-radius: 4px;
    overflow: hidden;
  }
  .figura-placeholder {
    height: 140px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 6px;
    color: var(--notegray);
    font-size: 12px;
  }
  .figura-icone {
    font-size: 24px;
  }
  .figura-legenda-texto {
    font-size: 11.5px;
    color: var(--ink);
    margin-top: 6px;
    line-height: 1.4;
  }
  .figura-fonte {
    display: block;
    font-size: 10.5px;
    color: var(--notegray);
    margin-top: 2px;
  }

  /* Equação */
  .equacao-container {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 10px 16px;
    background: #fcfbf9;
    border-top: 0.5px solid #eee;
    border-bottom: 0.5px solid #eee;
  }
  .equacao-formula {
    flex: 1;
    text-align: center;
  }
  .equacao-formula code {
    font-size: 15px;
    font-family: "TeX Gyre Heros", monospace;
    color: var(--ink);
  }
  .equacao-rotulo {
    font-size: 12px;
    color: var(--notegray);
  }

  /* Citação Longa (ABNT / Artbook) */
  .citacao-longa {
    margin: 8px 0 8px 30px;
    padding-left: 12px;
    border-left: 3px solid var(--mustard);
    font-size: 12px;
    line-height: 1.45;
    color: var(--notegray);
  }
  .citacao-longa cite {
    display: block;
    text-align: right;
    font-weight: 600;
    margin-top: 4px;
  }

  /* Cartão de Código com degradê do .cls */
  .cartao-codigo {
    background: linear-gradient(180deg, var(--codetop) 0%, var(--codebottom) 100%);
    border: 1px solid var(--rulegray);
    border-left: 4px solid var(--mustard);
    border-radius: 4px;
    padding: 8px 12px;
    margin: 6px 0;
  }
  .codigo-topo {
    display: flex;
    justify-content: space-between;
    font-size: 10px;
    font-weight: 700;
    text-transform: uppercase;
    color: var(--mustard);
    margin-bottom: 6px;
  }
  pre {
    margin: 0;
  }
  pre code {
    font-size: 11.5px;
    font-family: monospace;
    color: var(--ink);
    line-height: 1.4;
  }

  /* Rodapé */
  .folha-rodape {
    margin-top: 28px;
  }
  .rodape-fio {
    height: 0.8px;
    background: var(--mustard);
    width: 35%;
    margin-bottom: 6px;
  }
  .rodape-nota {
    display: flex;
    align-items: baseline;
    gap: 5px;
    font-size: 10px;
    color: var(--notegray);
  }
  .badge-mostarda {
    color: var(--mustard);
    font-weight: 700;
  }
</style>
