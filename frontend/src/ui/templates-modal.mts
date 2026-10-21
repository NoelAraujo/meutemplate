// Seletor de templates: o modal em que se escolhe a formatação do documento.
//
// Dois níveis: primeiro as INSTITUIÇÕES em cartões quadrados (com o ícone do
// grupo), depois os templates daquela instituição. Quem decide o que é grupo,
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

import { abrirModal, fecharModal } from './persistencia.mts';
import {
  filtrarTemplates,
  instituicoesDoCatalogo,
  totalDeTemplates,
  type GrupoDeTemplates,
  type InstituicaoDeTemplates,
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

/** O cartão quadrado de uma instituição (primeiro nível). */
function cartaoDaInstituicao({ grupo, total, identidade, contemAtivo }: InstituicaoDeTemplates): string {
  return `<button type="button" class="instituicao-cartao${contemAtivo ? ' em-uso' : ''}"
    data-grupo="${esc(grupo)}" title="Ver os templates de ${esc(grupo)}">
    ${marcaDoGrupo(identidade)}
    <span class="instituicao-nome">${esc(grupo)}</span>
    <span class="instituicao-conta">${total} ${total === 1 ? 'template' : 'templates'}</span>
    ${contemAtivo ? '<span class="instituicao-selo">em uso</span>' : ''}
  </button>`;
}

/** A grade do primeiro nível: uma instituição por cartão. */
function gradeDeInstituicoes(instituicoes: readonly InstituicaoDeTemplates[], total: number): string {
  const todos = `<button type="button" class="instituicao-cartao instituicao-todos"
    data-grupo="" title="Ver todos os templates">
    <span class="template-icone" aria-hidden="true"><svg viewBox="0 0 108 108">
      <rect x="20" y="20" width="28" height="28" rx="6" fill="none" stroke="currentColor" stroke-width="6"/>
      <rect x="60" y="20" width="28" height="28" rx="6" fill="none" stroke="currentColor" stroke-width="6"/>
      <rect x="20" y="60" width="28" height="28" rx="6" fill="none" stroke="currentColor" stroke-width="6"/>
      <rect x="60" y="60" width="28" height="28" rx="6" fill="none" stroke="currentColor" stroke-width="6"/>
    </svg></span>
    <span class="instituicao-nome">Todos</span>
    <span class="instituicao-conta">${total} templates</span>
  </button>`;
  return `<div class="instituicoes" role="list">${todos}${instituicoes.map(cartaoDaInstituicao).join('')}</div>`;
}

/** O cartão de um template (segundo nível). */
function cartaoDoTemplate(perfil: PerfilDocumento, ativo: string): string {
  const emUso = perfil.id === ativo;
  const poster = perfil.familia === 'poster';
  const classes = `template-cartao${poster ? ' template-cartao-poster' : ''}${emUso ? ' em-uso' : ''}`;
  const previa = poster ? `<span class="poster-miniatura poster-miniatura--${esc(perfil.id)}" aria-hidden="true">
    <span class="poster-mini-papel">
      <span class="poster-mini-cabecalho"><b>Título do estudo</b><i>Autores · Instituição</i></span>
      <span class="poster-mini-colunas">
        <span class="poster-mini-coluna"><i>INTRODUÇÃO</i><u></u><u></u><u></u><i>MÉTODOS</i><u></u><u></u><u></u></span>
        <span class="poster-mini-coluna"><i>RESULTADOS</i><u></u><u></u><u></u><span class="poster-mini-grafico"><b></b><b></b><b></b><b></b></span><u></u></span>
        <span class="poster-mini-coluna"><i>DISCUSSÃO</i><u></u><u></u><u></u><i>CONCLUSÃO</i><u></u><u></u><u></u></span>
      </span>
    </span>
  </span>` : '';
  return `<button type="button" class="${classes}"
    role="option" aria-selected="${emUso}"${emUso ? ' aria-current="true"' : ''}
    data-template="${esc(perfil.id)}" title="Usar ${esc(perfil.nome)}">
    ${previa}
    <span class="template-nome">${esc(perfil.nome)}</span>
    <span class="template-descricao">${esc(perfil.descricao)}</span>
    <span class="template-marca">${emUso ? 'em uso' : 'usar'}</span>
  </button>`;
}

/** O resultado agrupado, com o rótulo do grupo e a contagem. */
function listaDeGrupos(grupos: readonly GrupoDeTemplates[], ativo: string): string {
  return grupos.map(({ grupo, templates }) => `<section class="template-grupo${templates[0]?.familia === 'poster' ? ' template-grupo-poster' : ''}" aria-label="${esc(grupo)}">
    <h3 class="template-grupo-titulo">${esc(grupo)}<span>${templates.length}</span></h3>
    <div class="template-grupo-cartoes${templates[0]?.familia === 'poster' ? ' template-grupo-cartoes-poster' : ''}">${templates.map((p) => cartaoDoTemplate(p, ativo)).join('')}</div>
  </section>`).join('');
}

/**
 * Cria o seletor amarrado ao modal já presente no `editor.html`.
 *
 * Nível 1 mostra as instituições; escolher uma (ou "Todos") abre o nível 2 com
 * a lista daquele grupo. A busca vale nos dois níveis: no primeiro, filtra os
 * cartões de instituição; no segundo, os templates.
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
  const palco = porId<HTMLElement>('templates-palco');
  const conteudo = porId<HTMLElement>('templates-conteudo');
  const voltar = porId<HTMLButtonElement>('templates-voltar');

  // Estado do modal. `grupo === null` é o primeiro nível (instituições);
  // `''` é "Todos" no segundo nível.
  let nivel: 'instituicoes' | 'templates' = 'instituicoes';
  let grupo: string | null = null;
  let ativo = '';
  let ocupado = false;
  const instituicoes = (): InstituicaoDeTemplates[] => instituicoesDoCatalogo(catalogo, ativo);
  const total = catalogo.length;

  /** A busca reduz o que aparece em cada nível; vazio = tudo. */
  function instituicoesVisiveis(): InstituicaoDeTemplates[] {
    const termo = busca.value.trim();
    if (!termo) return instituicoes();
    // Uma instituição aparece se o próprio nome casa ou se algum template dela
    // casa — quem digita "tese" quer achar a instituição que tem a tese.
    const comTemplate = new Set(filtrarTemplates(catalogo, { busca: termo }).map((g) => g.grupo));
    const nomeCasa = (nome: string): boolean => nome.toLocaleLowerCase().includes(termo.toLocaleLowerCase());
    return instituicoes().filter((i) => comTemplate.has(i.grupo) || nomeCasa(i.grupo));
  }

  function desenhar(): void {
    if (nivel === 'instituicoes') {
      const visiveis = instituicoesVisiveis();
      palco.dataset.nivel = 'instituicoes';
      voltar.hidden = true;
      conteudo.innerHTML = visiveis.length ? gradeDeInstituicoes(visiveis, total) : '';
      const filtro = busca.value.trim();
      contagem.textContent = filtro
        ? `${visiveis.length} de ${instituicoes().length} instituições`
        : `${instituicoes().length} instituições · ${total} templates`;
      vazio.hidden = visiveis.length > 0;
      return;
    }
    const filtroGrupo = grupo === '' ? null : grupo;
    const grupos = filtrarTemplates(catalogo, { busca: busca.value, grupo: filtroGrupo });
    const quantos = totalDeTemplates(grupos);
    palco.dataset.nivel = 'templates';
    voltar.hidden = false;
    voltar.textContent = grupo ? `‹ ${grupo}` : '‹ Instituições';
    conteudo.innerHTML = quantos ? listaDeGrupos(grupos, ativo) : '';
    contagem.textContent = quantos === total ? `${total} templates` : `${quantos} de ${total} templates`;
    vazio.hidden = quantos > 0;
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

  conteudo.addEventListener('click', (evento) => {
    const alvo = evento.target as HTMLElement;
    const instituicao = alvo.closest<HTMLElement>('[data-grupo]');
    if (instituicao) {
      grupo = instituicao.dataset.grupo ?? null;
      nivel = 'templates';
      busca.value = '';
      desenhar();
      return;
    }
    const cartao = alvo.closest<HTMLElement>('[data-template]');
    if (cartao) void escolher(cartao.dataset.template!);
  });
  conteudo.addEventListener('keydown', (evento: KeyboardEvent) => {
    if (evento.key !== 'ArrowDown' && evento.key !== 'ArrowUp') return;
    const cartoes = [...conteudo.querySelectorAll<HTMLElement>('.template-cartao')];
    const atual = cartoes.indexOf(document.activeElement as HTMLElement);
    if (atual < 0) return;
    evento.preventDefault();
    const passo = evento.key === 'ArrowDown' ? 1 : -1;
    cartoes[(atual + passo + cartoes.length) % cartoes.length]?.focus();
  });
  // O "voltar" NÃO limpa a busca: o caminho natural é filtrar ("tese") para
  // descobrir quais instituições têm o modelo, entrar numa e voltar.
  voltar.addEventListener('click', () => {
    nivel = 'instituicoes';
    grupo = null;
    desenhar();
    busca.focus();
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
      // Abrir sempre no primeiro nível: a pergunta é "de qual instituição?".
      nivel = 'instituicoes';
      grupo = null;
      busca.value = '';
      desenhar();
      // Abrir duas vezes (duplo clique no menu) não empilha outra janela.
      if (!modal.hidden) return;
      abrirModal(MODAL);
      busca.focus();
    },
  };
}
