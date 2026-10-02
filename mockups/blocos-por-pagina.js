// Mockup independente: as páginas são grupos manuais para experimentar a
// navegação. A paginação automática do editor principal não é usada aqui.

const STORAGE_KEY = 'artbook-mockup-blocos-por-pagina-v1';

const BLOCKS = {
  b1: { kind: 'chapter', icon: 'T', label: 'Capítulo', summary: 'A forma de ver', body: 'A forma de ver' },
  b2: { kind: 'text', icon: '¶', label: 'Parágrafo', summary: 'Toda página começa…', body: 'Toda página começa com uma escolha: o que merece atenção e o que pode ficar em silêncio. O espaço entre as ideias também faz parte da história.' },
  b3: { kind: 'image', icon: '▧', label: 'Figura', summary: 'Luz sobre papel', body: 'Figura 1 · Luz sobre papel' },
  b4: { kind: 'section', icon: '§', label: 'Seção', summary: 'Um ritmo para a leitura', body: 'Um ritmo para a leitura' },
  b5: { kind: 'text', icon: '¶', label: 'Parágrafo', summary: 'Uma boa estrutura…', body: 'Uma boa estrutura dá ao leitor uma direção clara. Os blocos podem mudar de lugar, mas o caminho entre eles precisa continuar legível.' },
  b6: { kind: 'quote', icon: '“', label: 'Citação', summary: 'A página é um espaço…', body: 'A página é um espaço que organiza o olhar antes mesmo de começar a leitura.' },
  b7: { kind: 'code', icon: '</>', label: 'Código', summary: 'page.blocks.map(…)', body: 'const paginas = documento.map((pagina) =>\n  pagina.blocks.map(renderizarBloco));' },
  b8: { kind: 'text', icon: '¶', label: 'Parágrafo', summary: 'Cada bloco encontra…', body: 'Cada bloco encontra seu lugar na sequência. Mover uma ideia para outra página pode mudar o ritmo de todo o documento.' },
};

const EXAMPLE_PAGES = [
  { id: 'p1', title: 'Abertura', blocks: ['b1', 'b2', 'b3'] },
  { id: 'p2', title: 'Argumento', blocks: ['b4', 'b5', 'b6'] },
  { id: 'p3', title: 'Notas finais', blocks: ['b7', 'b8'] },
];

const pageList = document.querySelector('#page-list');
const sheetGrid = document.querySelector('#sheet-grid');
const destination = document.querySelector('#move-destination');
const announcement = document.querySelector('#announcement');
const canvas = document.querySelector('#canvas');

const cloneExample = () => EXAMPLE_PAGES.map((page) => ({ ...page, blocks: [...page.blocks] }));

function loadPages() {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (!Array.isArray(stored) || !stored.length) return cloneExample();
    const pageIds = new Set();
    const blockIds = new Set();
    for (const page of stored) {
      if (!page || typeof page.id !== 'string' || typeof page.title !== 'string'
        || !Array.isArray(page.blocks) || pageIds.has(page.id)) return cloneExample();
      pageIds.add(page.id);
      for (const id of page.blocks) {
        if (!Object.hasOwn(BLOCKS, id) || blockIds.has(id)) return cloneExample();
        blockIds.add(id);
      }
    }
    return blockIds.size === Object.keys(BLOCKS).length ? stored : cloneExample();
  } catch {
    return cloneExample();
  }
}

function savePages() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(pages)); } catch { /* modo privado */ }
}

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function pageName(page, index) {
  return `Página ${String(index + 1).padStart(2, '0')} · ${page.title}`;
}

let pages = loadPages();
let selectedId = 'b1';
let currentPageId = pages.find((page) => page.blocks.includes(selectedId))?.id || pages[0].id;
let draggingId = null;
const dropMarker = node('li', 'drop-marker', 'Soltar bloco aqui');
dropMarker.setAttribute('aria-hidden', 'true');

function renderSidebar() {
  const fragment = document.createDocumentFragment();
  pages.forEach((page, index) => {
    const group = node('section', 'page-group');
    group.dataset.pageId = page.id;

    const header = node('button', 'page-header');
    header.type = 'button';
    header.dataset.pageId = page.id;
    header.append(node('span', 'page-number', String(index + 1).padStart(2, '0')));
    const meta = node('span', 'page-meta');
    meta.append(node('strong', '', page.title));
    meta.append(node('small', '', `${page.blocks.length} ${page.blocks.length === 1 ? 'bloco' : 'blocos'}`));
    header.append(meta, node('span', 'page-chevron', '›'));
    group.append(header);

    const list = node('ol', 'block-list');
    list.setAttribute('aria-label', `Blocos da ${pageName(page, index)}`);
    page.blocks.forEach((id) => {
      const block = BLOCKS[id];
      const row = node('li', 'block-row');
      row.dataset.id = id;
      row.dataset.kind = block.kind;
      row.draggable = true;
      row.tabIndex = 0;
      row.setAttribute('role', 'button');
      row.setAttribute('aria-label', `${block.label}: ${block.summary}. Arraste para mover.`);
      row.append(node('span', 'grip', '⠿'), node('span', 'block-icon', block.icon));
      const copy = node('span', 'block-copy');
      copy.append(node('strong', '', block.label), node('small', '', block.summary));
      row.append(copy);
      list.append(row);
    });
    group.append(list);
    if (!page.blocks.length) group.append(node('p', 'empty-slot', 'Solte um bloco nesta página'));
    fragment.append(group);
  });
  pageList.replaceChildren(fragment);
  document.querySelector('#document-count').textContent = `${Object.keys(BLOCKS).length} blocos · ${pages.length} páginas`;

  const previousDestination = destination.value;
  destination.replaceChildren(node('option', '', 'Escolha uma página'));
  destination.firstElementChild.value = '';
  pages.forEach((page, index) => {
    const option = node('option', '', pageName(page, index));
    option.value = page.id;
    destination.append(option);
  });
  destination.value = pages.some((page) => page.id === previousDestination) ? previousDestination : '';
  updateSelection();
}

function paperBlock(id) {
  const block = BLOCKS[id];
  const element = node('section', `paper-block paper-block--${block.kind}`);
  element.dataset.blockId = id;
  if (block.kind === 'chapter') {
    element.append(node('p', 'block-kicker', 'Capítulo 01'), node('h3', '', block.body));
  } else if (block.kind === 'section') {
    element.append(node('p', 'block-kicker', 'Seção'), node('h4', '', block.body));
  } else if (block.kind === 'image') {
    const art = node('div', 'figure-art');
    art.setAttribute('aria-hidden', 'true');
    art.append(node('span'));
    element.append(art, node('p', 'figure-caption', block.body));
  } else if (block.kind === 'quote') {
    element.append(node('blockquote', '', block.body));
  } else if (block.kind === 'code') {
    element.append(node('pre', '', block.body));
  } else {
    element.append(node('p', '', block.body));
  }
  return element;
}

function renderSheets(displayPages = pages) {
  const fragment = document.createDocumentFragment();
  displayPages.forEach((page, index) => {
    const card = node('article', 'sheet-card');
    card.dataset.pageId = page.id;
    const label = node('div', 'sheet-label');
    label.append(node('strong', '', pageName(page, index)));
    label.append(node('span', '', `${page.blocks.length} ${page.blocks.length === 1 ? 'bloco' : 'blocos'}`));
    card.append(label);

    const paper = node('div', 'sheet-paper');
    const masthead = node('div', 'paper-masthead');
    masthead.append(node('span', '', 'ARTBOOK / DOCUMENTO'), node('span', '', page.title));
    paper.append(masthead);
    const content = node('div', 'paper-content');
    if (page.blocks.length) page.blocks.forEach((id) => content.append(paperBlock(id)));
    else content.append(node('div', 'paper-empty', 'Esta página está vazia.\nArraste um bloco para cá.'));
    paper.append(content);
    const footer = node('div', 'paper-footer');
    footer.append(node('span', '', 'artbook'), node('span', '', String(index + 1).padStart(2, '0')));
    paper.append(footer);
    card.append(paper);
    fragment.append(card);
  });
  sheetGrid.replaceChildren(fragment);
  updateSelection();
}

function updateSelection() {
  pageList.querySelectorAll('.page-group').forEach((group) => {
    group.classList.toggle('is-current', group.dataset.pageId === currentPageId);
  });
  pageList.querySelectorAll('.block-row').forEach((row) => {
    row.classList.toggle('is-selected', row.dataset.id === selectedId);
  });
  sheetGrid.querySelectorAll('.sheet-card').forEach((card) => {
    card.classList.toggle('is-current', card.dataset.pageId === currentPageId);
  });
  sheetGrid.querySelectorAll('.paper-block').forEach((block) => {
    block.classList.toggle('is-selected', block.dataset.blockId === selectedId);
    block.classList.toggle('is-preview-move', block.dataset.blockId === draggingId);
  });
}

function showPage(pageId) {
  currentPageId = pageId;
  updateSelection();
  sheetGrid.querySelector(`.sheet-card[data-page-id="${pageId}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function selectBlock(id) {
  if (!BLOCKS[id]) return;
  selectedId = id;
  const page = pages.find((item) => item.blocks.includes(id));
  if (page) showPage(page.id);
}

function renderAll() {
  renderSidebar();
  renderSheets();
}

function previewPagesFromSidebar() {
  return pages.map((page) => {
    const group = [...pageList.querySelectorAll('.page-group')].find((item) => item.dataset.pageId === page.id);
    const blocks = [];
    for (const child of group.querySelector('.block-list').children) {
      if (child === dropMarker) blocks.push(draggingId);
      else if (child.classList.contains('block-row') && child.dataset.id !== draggingId) blocks.push(child.dataset.id);
    }
    return { ...page, blocks };
  });
}

function positionMarker(group, pointerY) {
  const list = group.querySelector('.block-list');
  const rows = [...list.querySelectorAll('.block-row')].filter((row) => row.dataset.id !== draggingId);
  const before = rows.find((row) => pointerY < row.getBoundingClientRect().top + row.getBoundingClientRect().height / 2) || null;
  if (dropMarker.parentElement === list && dropMarker.nextElementSibling === before) return;
  list.insertBefore(dropMarker, before);
  pageList.querySelectorAll('.is-drop-target').forEach((item) => item.classList.remove('is-drop-target'));
  group.classList.add('is-drop-target');
  currentPageId = group.dataset.pageId;
  renderSheets(previewPagesFromSidebar());
}

function finishDrag() {
  if (!draggingId) return;
  draggingId = null;
  dropMarker.remove();
  pageList.querySelectorAll('.is-drop-target').forEach((item) => item.classList.remove('is-drop-target'));
  pageList.querySelectorAll('.is-dragging').forEach((item) => item.classList.remove('is-dragging'));
  renderSheets();
}

pageList.addEventListener('click', (event) => {
  const row = event.target.closest('.block-row');
  if (row) { selectBlock(row.dataset.id); return; }
  const header = event.target.closest('.page-header');
  if (header) showPage(header.dataset.pageId);
});

pageList.addEventListener('keydown', (event) => {
  const row = event.target.closest('.block-row');
  if (!row || !['Enter', ' '].includes(event.key)) return;
  event.preventDefault();
  selectBlock(row.dataset.id);
});

pageList.addEventListener('dragstart', (event) => {
  const row = event.target.closest('.block-row');
  if (!row) return;
  draggingId = row.dataset.id;
  selectedId = draggingId;
  event.dataTransfer.effectAllowed = 'move';
  event.dataTransfer.setData('text/plain', draggingId);
  requestAnimationFrame(() => row.classList.add('is-dragging'));
  updateSelection();
});

pageList.addEventListener('dragover', (event) => {
  if (!draggingId) return;
  const group = event.target.closest('.page-group');
  if (!group) return;
  event.preventDefault();
  event.dataTransfer.dropEffect = 'move';
  positionMarker(group, event.clientY);
});

pageList.addEventListener('drop', (event) => {
  if (!draggingId) return;
  const group = event.target.closest('.page-group');
  if (!group) return;
  event.preventDefault();
  positionMarker(group, event.clientY);
  const movedId = draggingId;
  const targetPage = group.dataset.pageId;
  pages = previewPagesFromSidebar();
  draggingId = null;
  dropMarker.remove();
  currentPageId = targetPage;
  savePages();
  renderAll();
  const index = pages.findIndex((page) => page.id === targetPage);
  announcement.textContent = `${BLOCKS[movedId].label} movido para ${pageName(pages[index], index)}.`;
});

pageList.addEventListener('dragend', finishDrag);

sheetGrid.addEventListener('click', (event) => {
  const block = event.target.closest('.paper-block');
  if (block) selectBlock(block.dataset.blockId);
});

document.querySelector('#add-page-button').addEventListener('click', () => {
  const page = { id: `p${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, title: 'Nova página', blocks: [] };
  pages.push(page);
  currentPageId = page.id;
  savePages();
  renderAll();
  showPage(page.id);
  announcement.textContent = `${pageName(page, pages.length - 1)} adicionada.`;
});

document.querySelector('#move-button').addEventListener('click', () => {
  const targetPage = pages.find((page) => page.id === destination.value);
  if (!targetPage) { destination.focus(); return; }
  const sourcePage = pages.find((page) => page.blocks.includes(selectedId));
  if (!sourcePage || sourcePage.id === targetPage.id) return;
  sourcePage.blocks.splice(sourcePage.blocks.indexOf(selectedId), 1);
  targetPage.blocks.push(selectedId);
  currentPageId = targetPage.id;
  savePages();
  renderAll();
  showPage(targetPage.id);
  const index = pages.indexOf(targetPage);
  announcement.textContent = `${BLOCKS[selectedId].label} movido para ${pageName(targetPage, index)}.`;
});

document.querySelector('#reset-button').addEventListener('click', () => {
  pages = cloneExample();
  selectedId = 'b1';
  currentPageId = pages[0].id;
  destination.value = '';
  savePages();
  renderAll();
  canvas.scrollTo({ top: 0, behavior: 'smooth' });
  announcement.textContent = 'Exemplo restaurado.';
});

renderAll();
