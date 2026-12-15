// Seletor de templates: o modal em que se escolhe a formatação do documento.
//
// Mesmo desenho da janela de Projetos: à esquerda as INSTITUIÇÕES (com a marca
// e a contagem), à direita a busca e a lista dos templates. Quem decide o que é grupo,
// ícone e cor é o catálogo (`perfis/documento.mts`) — aqui só há DOM, e a
// busca/filtro saem de `seletor-templates.mts` (puros e testados).
//
// O modal entra na MESMA pilha de janelas do resto do editor
// (`abrirModal`/`fecharModal`), então o Esc e o clique fora funcionam igual.
//
// O acesso ao DOM é por `document.getElementById`, e NÃO pelo helper `$` do
// `app/dom.ts`: este módulo é importado por `app.ts`, que também importa
// `dom.ts`, e durante a avaliação do módulo o `const $` ainda pode estar
// indefinido — o `$<T>(sel)!` do TypeScript não protege em runtime (ver
// AGENTS.md).

import { gerarPrevia } from './previa-template.mts';
import { tipoPretextualDoPerfil } from '../perfis/pretextual-do-perfil.mts';
import { abrirModal, fecharModal } from './persistencia.mts';
import {
  filtrarTemplates,
  instituicoesDoCatalogo,
  totalDeTemplates,
  type GrupoDeTemplates,
} from './seletor-templates.mts';
import { catalogoPadrao, type CatalogoDePerfis, type IdentidadeDeGrupo, type PerfilDocumento } from '../perfis/documento.mts';

export interface OpcoesDoSeletor {
  /** Catálogo a apresentar; por padrão, o embutido. */
  catalogo?: CatalogoDePerfis;
  /** Chamado quando o usuário confirma um template. */
  aoEscolher: (id: string) => void | Promise<void>;
}

export interface SeletorDeTemplates {
  /** Abre (ou redesenha) o modal, marcando `ativo` como o template em uso. */
  abrir(ativo?: string): void;
}

const MODAL = 'modal-templates';

const esc = (texto: string): string => texto
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;');

/**
 * A marca do grupo: o logo OFICIAL da instituição quando existe, senão o
 * desenho de reserva do catálogo (o grupo Autoral não é instituição). A
 * moldura é a mesma nos dois casos, para os cartões ficarem parelhos mesmo com
 * logos de proporções bem diferentes (o do UNIP é horizontal; o do ITA, um
 * escudo).
 */
function marcaDoGrupo({ logo, icone, cor, fundo }: IdentidadeDeGrupo): string {
  const conteudo = logo
    ? `<img src="${esc(logo)}" alt="" loading="lazy" decoding="async">`
    : icone;
  // `--grupo-fundo` é a superfície que torna o logo legível (o do UNIP é
  // amarelo e só se lê sobre o azul); sem ela, o CSS usa a superfície neutra.
  const estilo = `--grupo-cor: ${esc(cor)}${fundo ? `; --grupo-fundo: ${esc(fundo)}` : ''}`;
  return `<span class="template-icone" style="${estilo}" aria-hidden="true">${conteudo}</span>`;
}

/** Um item da barra lateral: a marca pequena, o nome e a contagem (como "Todos" e "Recentes" em Projetos). */
function itemDaLateral(
  { grupo, rotulo, total, identidade, contemAtivo, marcado }:
  { grupo: string; rotulo: string; total: number; identidade: IdentidadeDeGrupo | null; contemAtivo: boolean; marcado: boolean },
): string {
  const marca = identidade ? marcaDoGrupo(identidade) : '';
  return `<button type="button" class="projetos-item template-item" data-grupo="${esc(grupo)}" aria-pressed="${marcado}"
    title="${grupo ? `Ver os templates de ${esc(grupo)}` : 'Ver todos os templates'}">
    ${marca}<span class="projetos-item-nome">${esc(rotulo)}</span>
    ${contemAtivo ? '<span class="template-item-uso" title="Template em uso" aria-label="Template em uso"></span>' : ''}
    <span class="projetos-item-n">${total}</span>
  </button>`;
}

function cartaoDoTemplate(perfil: PerfilDocumento, ativo: string): string {
  const emUso = perfil.id === ativo;
  return `<button type="button" class="template-cartao${emUso ? ' em-uso' : ''}"
    data-template="${esc(perfil.id)}" aria-pressed="false">
    <span class="template-nome">${esc(perfil.nome)}</span>
    <span class="template-descricao">${esc(perfil.descricao)}</span>
    <span class="template-marca">${emUso ? 'em uso' : ''}</span>
  </button>`;
}

/** O resultado agrupado, com o rótulo do grupo e a contagem. */
function listaDeGrupos(grupos: readonly GrupoDeTemplates[], ativo: string, comTitulo: boolean): string {
  return grupos.map(({ grupo, templates }) => `<section class="template-grupo${templates[0]?.familia === 'poster' ? ' template-grupo-poster' : ''}" aria-label="${esc(grupo)}">
    ${comTitulo ? `<h3 class="template-grupo-titulo">${esc(grupo)}<span>${templates.length}</span></h3>` : ''}
    <div class="template-grupo-cartoes">${templates.map((p) => cartaoDoTemplate(p, ativo)).join('')}</div>
  </section>`).join('');
}

/**
 * Cria o seletor amarrado ao modal já presente no `editor.html`.
 *
 * A instituição e a busca filtram a lista. A prévia só altera o documento
 * quando a pessoa confirma a escolha.
 */
export function criarSeletorDeTemplates({ catalogo = catalogoPadrao, aoEscolher }: OpcoesDoSeletor): SeletorDeTemplates {
  // Falhar cedo e com o nome do elemento: o `editor.html` é fixo, então um
  // destes faltando é bug de marcação, não estado possível da aplicação.
  const porId = <T extends HTMLElement>(id: string): T => {
    const elemento = document.getElementById(id);
    if (!elemento) throw new Error(`o modal de templates precisa de #${id} no editor.html`);
    return elemento as T;
  };
  const modal = porId<HTMLElement>(MODAL);
  const busca = porId<HTMLInputElement>('templates-busca');
  const contagem = porId<HTMLElement>('templates-contagem');
  const vazio = porId<HTMLElement>('templates-vazio');
  const conteudo = porId<HTMLElement>('templates-conteudo');
  const lateral = porId<HTMLElement>('templates-grupos');
  const tituloDaVisao = porId<HTMLElement>('templates-visao-titulo');

  // Estado do modal. `grupo === ''` é "Todos".
  let grupo = '';
  let ativo = '';
  let ocupado = false;
  const total = catalogo.length;

  const folha = porId<HTMLIFrameElement>('previa-folha');
  const capa = porId<HTMLButtonElement>('previa-capa');
  const miolo = porId<HTMLButtonElement>('previa-miolo');
  const aplicar = porId<HTMLButtonElement>('previa-aplicar');
  const ampliar = porId<HTMLButtonElement>('previa-ampliar');
  const medidas = porId<HTMLElement>('previa-medidas');
  let selecionado: PerfilDocumento | undefined;
  let mostrarCapa = false;

  function ajustarCapa() {
    const papel = folha.contentDocument?.querySelector<HTMLElement>('.papel-pretextual');
    if (papel?.offsetWidth && folha.clientWidth) {
      papel.style.zoom = String(Math.min(1, folha.clientWidth / papel.offsetWidth));
    }
  }
  new ResizeObserver(ajustarCapa).observe(folha);
  folha.addEventListener('load', () => {
    const doc = folha.contentDocument;
    if (!doc || !selecionado || doc.documentElement.dataset.perfilDocumento !== selecionado.id) return;
    ajustarCapa();
    const estilo = getComputedStyle(doc.documentElement);
    const valor = (nome: string) => estilo.getPropertyValue('--' + nome).trim();
    const papel = doc.querySelector('.papel');
    if (!papel) return;
    const fonte = getComputedStyle(papel).fontFamily.split(',')[0].replace(/["']/g, '');
    const colunas = selecionado.familia === 'poster' ? 3 : selecionado.composicao === 'duas-colunas' ? 2 : 1;
    medidas.textContent = [fonte, valor('corpo'), 'Entrelinha ' + valor('entrelinha'),
      colunas === 1 ? '1 coluna' : colunas + ' colunas',
      'Margens superior e esquerda ' + valor('m-topo') + ' e ' + valor('m-lat')].join(' · ');
  });

  function exibir(perfil?: PerfilDocumento) {
    selecionado = perfil;
    for (const item of conteudo.querySelectorAll<HTMLElement>('[data-template]')) {
      item.setAttribute('aria-pressed', String(item.dataset.template === perfil?.id));
    }
    porId('previa-nome').textContent = perfil?.nome ?? 'Nenhum resultado';
    aplicar.disabled = ampliar.disabled = folha.hidden = !perfil;
    const atual = catalogo.find(p => p.id === ativo);
    aplicar.textContent = atual && perfil && atual.familia !== perfil.familia ? 'Criar novo projeto' : 'Aplicar';
    capa.hidden = miolo.hidden = !perfil || !tipoPretextualDoPerfil(perfil.id);
    mostrarCapa = mostrarCapa && !capa.hidden;
    capa.textContent = perfil?.id === 'tese-ita' || perfil?.id.startsWith('fapesp-') ? 'Folha de rosto' : 'Capa';
    capa.setAttribute('aria-pressed', String(mostrarCapa));
    miolo.setAttribute('aria-pressed', String(!mostrarCapa));
    const exemplo = perfil ? gerarPrevia(perfil, mostrarCapa) : '';
    if (folha.srcdoc !== exemplo) {
      medidas.textContent = '';
      folha.srcdoc = exemplo;
    }
  }

  function expandir(sim: boolean) {
    modal.classList.toggle('previa-expandida', sim);
    ampliar.textContent = sim ? 'Voltar à lista' : 'Ampliar';
  }
  ampliar.onclick = () => expandir(!modal.classList.contains('previa-expandida'));
  capa.onclick = () => { mostrarCapa = true; exibir(selecionado); };
  miolo.onclick = () => { mostrarCapa = false; exibir(selecionado); };
  aplicar.onclick = () => { if (selecionado) void escolher(selecionado.id); };
  porId('previa-cancelar').onclick = () => fecharModal(MODAL);

  function desenhar(): void {
    const termo = busca.value;
    // Com busca, a lateral mostra quantos templates de cada instituição casam.
    const casam = new Map(filtrarTemplates(catalogo, { busca: termo }).map((g) => [g.grupo, g.templates.length] as const));
    const instituicoes = instituicoesDoCatalogo(catalogo, ativo);
    const totalCasam = [...casam.values()].reduce((soma, n) => soma + n, 0);
    lateral.innerHTML = itemDaLateral({
      grupo: '', rotulo: 'Todos', total: totalCasam, identidade: null,
      contemAtivo: false, marcado: grupo === '',
    }) + instituicoes.map((i) => itemDaLateral({
      grupo: i.grupo, rotulo: i.grupo, total: casam.get(i.grupo) ?? 0, identidade: i.identidade,
      contemAtivo: i.contemAtivo, marcado: grupo === i.grupo,
    })).join('');
    const grupos = filtrarTemplates(catalogo, { busca: termo, grupo: grupo || null });
    const quantos = totalDeTemplates(grupos);
    tituloDaVisao.textContent = grupo ? grupo : 'Todos os templates';
    conteudo.innerHTML = quantos ? listaDeGrupos(grupos, ativo, !grupo) : '';
    contagem.textContent = termo.trim() || grupo
      ? `${quantos} ${quantos === 1 ? 'template' : 'templates'}${termo.trim() ? ' encontrados' : ''}`
      : `${instituicoes.length} instituições · ${total} templates`;
    vazio.hidden = quantos > 0;
    const visiveis = grupos.flatMap(g => g.templates);
    exibir(visiveis.find(p => p.id === selecionado?.id) ?? visiveis.find(p => p.id === ativo) ?? visiveis[0]);
    porId('templates-palco').scrollTop = 0;
  }

  async function escolher(id: string): Promise<void> {
    if (ocupado) return;
    ocupado = true;
    try {
      fecharModal(MODAL);
      await aoEscolher(id);
    } finally {
      ocupado = false;
    }
  }

  lateral.addEventListener('click', (evento) => {
    const item = (evento.target as HTMLElement).closest<HTMLElement>('[data-grupo]');
    if (!item) return;
    grupo = item.dataset.grupo ?? '';
    desenhar();
  });
  conteudo.addEventListener('click', (evento) => {
    const cartao = (evento.target as HTMLElement).closest<HTMLElement>('[data-template]');
    if (cartao) exibir(catalogo.find(p => p.id === cartao.dataset.template));
  });
  conteudo.addEventListener('keydown', (evento: KeyboardEvent) => {
    if (evento.key !== 'ArrowDown' && evento.key !== 'ArrowUp') return;
    const cartoes = [...conteudo.querySelectorAll<HTMLElement>('.template-cartao')];
    const atual = cartoes.indexOf(document.activeElement as HTMLElement);
    if (atual < 0) return;
    evento.preventDefault();
    const passo = evento.key === 'ArrowDown' ? 1 : -1;
    const proximo = cartoes[(atual + passo + cartoes.length) % cartoes.length];
    proximo?.focus();
    proximo?.click();
  });
  busca.addEventListener('input', desenhar);
  porId<HTMLButtonElement>('templates-fechar').addEventListener('click', () => fecharModal(MODAL));
  porId<HTMLButtonElement>('templates-limpar').addEventListener('click', () => {
    busca.value = '';
    desenhar();
    busca.focus();
  });
  // Clique no fundo escuro fecha; o clique dentro do cartão não chega aqui.
  modal.addEventListener('click', (evento) => { if (evento.target === modal) fecharModal(MODAL); });

  return {
    abrir(qual = ''): void {
      ativo = qual;
      selecionado = undefined;
      mostrarCapa = false;
      expandir(false);
      // Abre na instituição do template em uso (ou em "Todos").
      grupo = catalogo.find((p) => p.id === qual)?.grupo ?? '';
      busca.value = '';
      desenhar();
      // Abrir duas vezes (duplo clique no menu) não empilha outra janela.
      if (!modal.hidden) return;
      abrirModal(MODAL);
      busca.focus();
    },
  };
}
