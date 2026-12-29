// ============================================================================
// A LISTA DOS MENUS DA BARRA — fonte única do que aparece em cada menu.
//
// Antes isto era HTML solto no `editor.html`: acrescentar um item era editar
// markup em um arquivo, o ícone em outro e torcer para o `id` bater com o que o
// módulo de comportamento procura. Aqui o item é UMA entrada, e quem desenha é
// `componentes/MenusDaBarra.svelte`.
//
// A fronteira que continua valendo: este arquivo diz o que APARECE (rótulo,
// atalho, ícone, papel, estado inicial). O COMPORTAMENTO continua nos módulos de
// sempre, ligado por `id` — `app/barra.ts`, `ui/persistencia.mts`,
// `ui/menus-barra.mts`, `ui/editar-com-ia.mts`. Por isso nenhum `id` daqui pode
// ser renomeado sem mexer no módulo que o escuta.
//
// O `id` do menu também define o do gatilho: `menu-exportar` → `abrir-menu-exportar`
// (é a convenção que o `ui/menus-barra.mts` usa para amarrar gatilho e popover).
//
// QUEM ESCREVE NO ITEM: os filhos de um item (o ícone e o `<span>`) pertencem ao
// componente. Nada de `botao.textContent = …`, que apaga os dois e deixa um nó de
// texto solto — na grade ele cai na coluna de 15px do ícone e o rótulo vira uma
// palavra por linha (foi o que aconteceu com "Criar sala de colaboração"). Quem
// precisa trocar o rótulo escreve no `<span class="barra-menu-rotulo">`; quem
// precisa trocar o valor escreve no span com `id` (`valor-*`).
// ============================================================================

/** Traçado de cada ícone, em viewBox 24×24. `fill`/`stroke` vêm do CSS
 *  (`.menu-icone`), então a cor segue o tema via `currentColor`. */
export const ICONES: Record<string, string> = {
  'icone-salvar': '<path d="M12 3v9m0 0 3.5-3.5M12 12 8.5 8.5"/><path d="M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/>',
  'icone-pasta': '<path d="M3 7.5A2.5 2.5 0 0 1 5.5 5h3.2l2 2.5h7.8A2.5 2.5 0 0 1 21 10v7.5a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5z"/>',
  'icone-pacote': '<path d="M3.5 8 12 4l8.5 4v8L12 20l-8.5-4z"/><path d="M3.5 8 12 12l8.5-4M12 12v8"/>',
  'icone-codigo': '<path d="M6 3h7.5L18 7.5V21H6z"/><path d="M13.5 3v4.5H18"/><path d="m11 12.5-2.5 2.5L11 17.5m3 0 2.5-2.5L14 12.5"/>',
  'icone-referencia': '<path d="M12 6.5C9.9 5 7.5 4.5 4.5 4.5v13c3 0 5.4.5 7.5 2 2.1-1.5 4.5-2 7.5-2v-13c-3 0-5.4.5-7.5 2z"/><path d="M12 6.5v13"/>',
  'icone-impressora': '<path d="M7 8.5V3.5h10v5"/><path d="M5 8.5h14a2 2 0 0 1 2 2V16h-3.5"/><path d="M5 16H3v-5.5a2 2 0 0 1 2-2"/><path d="M6.5 14h11v6.5h-11z"/>',
  'icone-template': '<path d="M4 5h16v14H4z"/><path d="M4 9.5h16M10.5 9.5V19"/>',
  'icone-texto': '<path d="m6 19 6-14 6 14"/><path d="M9 13.5h6"/>',
  'icone-exemplo': '<path d="M12 3.5l1.9 5.1 5.1 1.9-5.1 1.9L12 17.5l-1.9-5.1L5 10.5l5.1-1.9z"/><path d="M18.5 16.5v4M16.5 18.5h4"/>',
  'icone-lixo': '<path d="M4.5 7h15"/><path d="M9.5 7V4.5h5V7"/><path d="m6.5 7 .9 13h9.2l.9-13"/><path d="M10.5 11v5.5m3-5.5v5.5"/>',
  'icone-largura': '<path d="M6 4.5v15M18 4.5v15"/><path d="M9 12h6"/><path d="m11 9.5-2.5 2.5L11 14.5m2-5 2.5 2.5L13 14.5"/>',
  'icone-pagina': '<path d="M5 3.5h14v17H5z"/><path d="M8.5 8h7M8.5 12h7M8.5 16h4"/>',
  'icone-comparar': '<path d="M4 4h7v16H4zM13 4h7v16h-7z"/><path d="M6.5 8h2M6.5 12h2M15.5 8h2M15.5 12h2M15.5 16h2"/>',
  'icone-lua': '<path d="M20 14.8A8.5 8.5 0 0 1 9.2 4a8.5 8.5 0 1 0 10.8 10.8z"/>',
  'icone-lado-a-lado': '<path d="M3.5 5h7.5v14H3.5zM13 5h7.5v14H13z"/>',
  'icone-empilhar': '<path d="M8 3.5h9.5v12H8z"/><path d="M5.5 6.5v14h11"/>',
  'icone-pilha-inicio': '<path d="M10 6h11v15H10zM8 3h10M7 6v12"/><path d="M3.5 17V5m-2 2 2-2 2 2"/>',
  'icone-pilha-fim': '<path d="M10 6h11v15H10zM8 3h10M7 6v12"/><path d="M3.5 5v12m-2-2 2 2 2-2"/>',
  'icone-arvore-expandida': '<rect x="10" y="3" width="11" height="6" rx="1"/><rect x="10" y="15" width="11" height="6" rx="1"/><path d="M3 4v14h7M3 6h7"/>',
  'icone-mouse-clique': '<rect x="6" y="2.5" width="12" height="19" rx="6"/><path d="M12 3v7M6 10h12"/><path d="M9 5.5v2" stroke-width="3"/>',
  'icone-cursor-passagem': '<path d="m7 3 12 10-6 1-3 6zM3 6H1.5M4 2.5 2.5 1M3 10l-1.5 1.5"/>',
  'icone-convite': '<path d="M12 3.5v9m0-9L8.5 7M12 3.5 15.5 7"/><path d="M5 13.5v5A2.5 2.5 0 0 0 7.5 21h9a2.5 2.5 0 0 0 2.5-2.5v-5"/>',
  'icone-imagem-mais': '<path d="M4 5.5h16v13H4z"/><path d="m4 15 4.5-4.5 4 4 2.5-2.5 5 5"/><path d="M8.5 9.5h.01"/><path d="M17.5 3v4m-2-2h4"/>',
  'icone-sair': '<path d="M14.5 4H18a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3.5"/><path d="M4 12h11"/><path d="m11.5 8.5 3.5 3.5-3.5 3.5"/>',
  'icone-copiar': '<path d="M9 9h10.5v11.5H9z"/><path d="M5 15.5V4.5h10"/>',
  'icone-lapis': '<path d="M4.5 19.5h4L19 9l-4-4L4.5 15.5z"/><path d="m13 7 4 4"/>',
  'icone-sugerir': '<path d="M12 4.5v9M7.5 9h9"/><path d="M7.5 18.5h9"/>',
  'icone-comentario': '<path d="M4.5 5h15v10.5H11l-4.5 4v-4h-2z"/>',
  'icone-proxima': '<path d="M5 12h13"/><path d="m13.5 7.5 4.5 4.5-4.5 4.5"/>',
  'icone-colar': '<path d="M9 4.5h6v3H9z"/><path d="M6.5 6H5v15h14V6h-1.5"/><path d="M9 12h6M9 16h4"/>',
  'icone-regua': '<rect x="2.5" y="7" width="19" height="10" rx="1.5"/><path d="M6.5 7v4M10 7v2.5M14 7v2.5M17.5 7v4"/>',
  'icone-margens': '<rect x="4.5" y="2.5" width="15" height="19" rx="1.5"/><path d="M8.5 3v18M15.5 3v18M5 7h14M5 17h14" stroke-dasharray="2 2"/>',
  'icone-paquimetro': '<path d="M3.5 6v12M20.5 6v12M6.5 12h11M9.5 9l-3 3 3 3M14.5 9l3 3-3 3"/>',
  'icone-unidade': '<path d="M4.5 8h15m-3-3 3 3-3 3M19.5 16h-15m3-3-3 3 3 3"/>',
};

export type PapelDeItem = 'menuitem' | 'menuitemcheckbox' | 'menuitemradio';

/** O texto da ponta direita: atalho (`Ctrl+S`), extensão (`.zip`) ou estado
 *  (`ativo`, `Desligado`). Com `id`, é este nó que os módulos de comportamento
 *  atualizam. */
export interface ValorDoItem {
  texto: string;
  id?: string;
}

export interface ItemDeMenu {
  id: string;
  rotulo: string;
  icone: keyof typeof ICONES | string;
  valor?: ValorDoItem;
  papel?: PapelDeItem;
  /** Estado inicial de `aria-checked`/`aria-pressed` (checkbox e radio). */
  marcado?: boolean;
  titulo?: string;
  perigo?: boolean;
  oculto?: boolean;
  desabilitado?: boolean;
}

/** Título de seção dentro do menu. `extraId` é para o pedaço que o código
 *  reescreve — hoje só o `Encaixe · Largura`. */
export interface SecaoDeMenu {
  secao: string;
  id?: string;
  extraId?: { id: string; texto: string };
}

/** Aviso/ação que não é item de menu (status da sala, bloqueio da IA). */
export interface NotaDeMenu {
  nota: {
    id: string;
    texto?: string;
    classe: string;
    papel?: 'status';
    aoVivo?: boolean;
    oculto?: boolean;
  };
}

export interface SubmenuDeMenu {
  submenu: string;
  id?: string;
  /** Símbolo do catálogo Fluent Color (`ribbon-icones.mts`). */
  simbolo?: string;
  itens: EntradaDeMenu[];
}

export type EntradaDeMenu = ItemDeMenu | SecaoDeMenu | NotaDeMenu | SubmenuDeMenu | 'separador';

export interface MenuDaBarra {
  /** Id do popover. O gatilho vira `abrir-<id>`. */
  id: string;
  rotulo: string;
  /** `aria-label` do popover, quando difere do rótulo do gatilho. */
  aria?: string;
  /** Id do ponto de presença desenhado no gatilho (só a Colaboração usa). */
  indicador?: string;
  itens: EntradaDeMenu[];
}

const ehSecao = (e: EntradaDeMenu): e is SecaoDeMenu => typeof e === 'object' && 'secao' in e;
const ehNota = (e: EntradaDeMenu): e is NotaDeMenu => typeof e === 'object' && 'nota' in e;
const ehSubmenu = (e: EntradaDeMenu): e is SubmenuDeMenu => typeof e === 'object' && 'submenu' in e;

/** Achata submenus preservando a ordem dos itens (usado pelo ribbon e pelos testes). */
export function itensPlanos(entradas: EntradaDeMenu[]): EntradaDeMenu[] {
  const saida: EntradaDeMenu[] = [];
  for (const entrada of entradas) {
    if (ehSubmenu(entrada)) {
      saida.push({ secao: entrada.submenu, ...(entrada.id ? { id: entrada.id } : {}) });
      saida.push(...itensPlanos(entrada.itens));
    } else {
      saida.push(entrada);
    }
  }
  return saida;
}

export { ehSecao, ehNota, ehSubmenu };

export const MENUS: MenuDaBarra[] = [
  {
    id: 'menu-exportar',
    rotulo: 'Arquivo',
    itens: [
      {
        id: 'salvar-menu', rotulo: 'Salvar', icone: 'icone-salvar', valor: { texto: 'Ctrl+S' },
        titulo: 'Forçar a gravação agora — o editor salva sozinho enquanto você escreve',
      },
      { id: 'abrir-projetos', rotulo: 'Abrir projetos…', icone: 'icone-pasta', valor: { texto: 'Ctrl+O' } },
      {
        id: 'abrir-arquivo-projeto', rotulo: 'Abrir arquivo de projeto…', icone: 'icone-pasta', valor: { texto: '.meutemplate' },
        titulo: 'Abrir um projeto recebido num arquivo único, com textos e fotos',
      },
      {
        id: 'baixar-projeto', rotulo: 'Baixar projeto', icone: 'icone-salvar', valor: { texto: '.meutemplate' },
        titulo: 'Um arquivo com os textos e as fotos, para enviar a alguém ou levar a outro computador',
      },
      {
        id: 'importar-latex', rotulo: 'Importar modelo LaTeX…', icone: 'icone-pacote', valor: { texto: '.tex / .zip' },
        titulo: 'Importar modelo do ITA ou da UNIP (.tex ou .zip)',
      },
      { id: 'css-do-projeto', rotulo: 'Editar CSS…', icone: 'icone-pacote', titulo: 'Editar CSS do documento' },
      'separador',
      {
        submenu: 'Exportar',
        simbolo: 'box',
        itens: [
          {
            id: 'exportar-latex', rotulo: 'Pacote LaTeX', icone: 'icone-pacote', valor: { texto: '.zip' },
            titulo: 'Pacote compilável com classe, fontes e imagens',
          },
          { id: 'tex', rotulo: 'Código LaTeX', icone: 'icone-codigo', valor: { texto: '.tex' }, titulo: 'Baixa o .tex dos blocos atuais' },
          { id: 'bib', rotulo: 'Bibliografia', icone: 'icone-referencia', valor: { texto: '.bib' }, titulo: 'Baixa o referencias.bib das entradas de Referência' },
        ],
      },
      'separador',
      { id: 'imprimir', rotulo: 'Imprimir / PDF', icone: 'icone-impressora', valor: { texto: 'Ctrl+P' }, titulo: 'Imprimir as folhas ou salvar em PDF' },
    ],
  },
  {
    id: 'menu-documento',
    rotulo: 'Documento',
    itens: [
      {
        id: 'abrir-templates', rotulo: 'Template…', icone: 'icone-template',
        valor: { id: 'valor-template', texto: 'Artbook' }, titulo: 'Escolher a formatação do documento',
      },
      'separador',
      {
        id: 'literal', rotulo: 'Texto Literal', icone: 'icone-texto', papel: 'menuitemcheckbox',
        valor: { id: 'valor-literal', texto: 'Parágrafos LaTeX' }, titulo: 'Preserva espaços e quebras de linha exatas',
      },
      {
        id: 'modo-latex', rotulo: 'Código LaTeX ao lado', icone: 'icone-codigo', papel: 'menuitemcheckbox',
        valor: { id: 'valor-modo-latex', texto: 'Desligado' },
        titulo: 'Divide a tela entre o código LaTeX e a folha. Os dois lados editam o mesmo documento.',
      },
      'separador',
      {
        submenu: 'Referências',
        id: 'secao-citacao',
        simbolo: 'quotes',
        itens: [
          {
            id: 'citacao-autor-data', rotulo: 'Autor-data (ABNT)', icone: 'icone-referencia', papel: 'menuitemradio',
            marcado: true, valor: { id: 'valor-citacao-autor-data', texto: 'ativo' },
            titulo: 'Sistema ABNT autor-data: a chamada mostra o sobrenome e o ano, e a lista fica em ordem alfabética',
          },
          {
            id: 'citacao-numerico', rotulo: 'Numérico [1]', icone: 'icone-referencia', papel: 'menuitemradio',
            valor: { id: 'valor-citacao-numerico', texto: '—' },
            titulo: 'Sistema numérico: a chamada mostra o número, e a lista é numerada na ordem de citação',
          },
        ],
      },
      {
        submenu: 'Ensino e versões',
        id: 'secao-material',
        simbolo: 'chalkboard-teacher',
        itens: [
          {
            id: 'material-professor', rotulo: 'Versão do professor', icone: 'icone-referencia', papel: 'menuitemradio',
            marcado: true, valor: { id: 'valor-material-professor', texto: 'ativo' },
            titulo: 'Material completo: inclui dicas, resoluções e orientações',
          },
          {
            id: 'material-aluno', rotulo: 'Versão do aluno', icone: 'icone-texto', papel: 'menuitemradio',
            valor: { id: 'valor-material-aluno', texto: '—' },
            titulo: 'Omite dica, resolução e orientação ao professor (configurável no projeto)',
          },
          {
            id: 'comparar-versoes', rotulo: 'Comparar versões', icone: 'icone-comparar', papel: 'menuitemcheckbox',
            valor: { id: 'valor-comparar-versoes', texto: 'Desligado' },
            titulo: 'Mostra lado a lado a versão do aluno e a do professor, sem alterar o documento',
          },
          'separador',
          {
            id: 'material-somente-exercicios', rotulo: 'Somente exercícios', icone: 'icone-pagina', papel: 'menuitemcheckbox',
            valor: { id: 'valor-material-somente-exercicios', texto: 'Desligado' },
            titulo: 'A folha, a impressão e o .tex trazem só os grupos de exercício, sem o texto corrido',
          },
          {
            id: 'material-somente-texto-principal', rotulo: 'Somente texto principal', icone: 'icone-texto', papel: 'menuitemcheckbox',
            valor: { id: 'valor-material-somente-texto-principal', texto: 'Desligado' },
            titulo: 'Oculta os exercícios na folha e mantém o texto principal',
          },
          'separador',
          { secao: 'Folha de exercícios · Artbook' },
          {
            id: 'material-layout-uma-coluna', rotulo: 'Uma coluna · A4', icone: 'icone-pagina', papel: 'menuitemradio',
            marcado: true, valor: { id: 'valor-material-layout-uma-coluna', texto: 'ativo' },
            titulo: 'Uma coluna em folha A4 quando “Somente exercícios” estiver ligado',
          },
          {
            id: 'material-layout-duas-colunas', rotulo: 'Duas colunas · A4', icone: 'icone-pagina', papel: 'menuitemradio',
            valor: { id: 'valor-material-layout-duas-colunas', texto: '—' },
            titulo: 'Duas colunas equilibradas em folha A4 quando “Somente exercícios” estiver ligado',
          },
          'separador',
          { secao: 'Na versão do aluno' },
          {
            id: 'material-aluno-dica', rotulo: 'Ocultar dicas', icone: 'icone-texto', papel: 'menuitemcheckbox',
            marcado: true, valor: { id: 'valor-material-aluno-dica', texto: 'oculta' },
          },
          {
            id: 'material-aluno-resolucao', rotulo: 'Ocultar resoluções', icone: 'icone-texto', papel: 'menuitemcheckbox',
            marcado: true, valor: { id: 'valor-material-aluno-resolucao', texto: 'oculta' },
          },
          {
            id: 'material-aluno-orientacao', rotulo: 'Ocultar orientações', icone: 'icone-texto', papel: 'menuitemcheckbox',
            marcado: true, valor: { id: 'valor-material-aluno-orientacao', texto: 'oculta' },
            titulo: 'Ocultar orientações ao professor na versão do aluno',
          },
          {
            id: 'material-aluno-enunciado', rotulo: 'Ocultar enunciados', icone: 'icone-texto', papel: 'menuitemcheckbox',
            valor: { id: 'valor-material-aluno-enunciado', texto: 'mostra' },
          },
        ],
      },
      {
        submenu: 'Exemplos',
        simbolo: 'file-arrow-down',
        itens: [
          { id: 'exemplo', rotulo: 'Exemplo ITA (radar)', icone: 'icone-exemplo', titulo: 'Carrega um documento TG ITA de engenharia (radar / antenas)' },
          { id: 'exemplo-atividades', rotulo: 'Exemplo de atividades', icone: 'icone-exemplo', titulo: 'Carrega um documento Artbook com cinco folhas de atividade (ciclo da água)' },
        ],
      },
      'separador',
      { id: 'limpar', rotulo: 'Limpar texto', icone: 'icone-lixo', perigo: true, titulo: 'Esvazia o documento' },
    ],
  },
  {
    id: 'menu-revisao',
    rotulo: 'Revisão',
    itens: [
      // Comportamento em `ui/modo-sugerir.ts` (ligado por id).
      { secao: 'Edição' },
      {
        id: 'modo-editar', rotulo: 'Editar diretamente', icone: 'icone-lapis', papel: 'menuitemradio', marcado: true,
        valor: { id: 'valor-modo-editar', texto: 'ativo' }, titulo: 'As mudanças entram direto no texto',
      },
      {
        id: 'modo-sugerir', rotulo: 'Sugerir alterações', icone: 'icone-sugerir', papel: 'menuitemradio',
        valor: { id: 'valor-modo-sugerir', texto: '—' }, titulo: 'As mudanças viram sugestões que precisam ser aceitas',
      },
      {
        id: 'comentar-trecho', rotulo: 'Comentar trecho', icone: 'icone-comentario',
        valor: { texto: 'Ctrl+Alt+M' }, titulo: 'Abre um comentário no trecho selecionado da folha',
      },
      {
        id: 'proxima-revisao', rotulo: 'Próxima revisão', icone: 'icone-proxima',
        valor: { id: 'valor-proxima-revisao', texto: '0' }, titulo: 'Abre a próxima sugestão ou comentário pendente',
      },
      'separador',
      { id: 'revisar-citacoes', rotulo: 'Revisar citações', icone: 'icone-texto', titulo: 'Verifica se figuras, equações e tabelas foram citadas antes de aparecer' },
      { id: 'fluxo-revisao-abrir', rotulo: 'Fluxo de revisão', icone: 'icone-comentario', titulo: 'Comentar bloco inteiro, carimbar, aprovar capítulo e enviar para revisão' },
      { id: 'auditar-bibliografia', rotulo: 'Auditar bibliografia', icone: 'icone-texto', titulo: 'Aponta referências não citadas, chaves quebradas e campos faltando' },
      {
        id: 'rascunho-analise-automatica', rotulo: 'Parágrafo de análise', icone: 'icone-empilhar',
        papel: 'menuitemcheckbox', marcado: true,
        valor: { id: 'valor-rascunho-analise-automatica', texto: 'Ligado' },
        titulo: 'Insere antes do objeto um parágrafo inicial com a referência para você completar',
      },
    ],
  },
  {
    id: 'menu-exibicao',
    rotulo: 'Exibição',
    itens: [
      {
        submenu: 'Barra de ferramentas',
        simbolo: 'layout',
        itens: [
          {
            id: 'barra-modo-convencional', rotulo: 'Menu convencional', icone: 'icone-template',
            papel: 'menuitemradio', valor: { id: 'valor-barra-modo-convencional', texto: '—' },
            titulo: 'Menus suspensos tradicionais no topo e painel Inserir na lateral esquerda',
          },
          {
            id: 'barra-modo-ribbon-compacto', rotulo: 'Ribbon compacto', icone: 'icone-template',
            papel: 'menuitemradio', marcado: true, valor: { id: 'valor-barra-modo-ribbon-compacto', texto: 'ativo' },
            titulo: 'Faixa de ferramentas compacta em uma linha com abas por categoria',
          },
          {
            id: 'barra-modo-ribbon-grande', rotulo: 'Ribbon expandido', icone: 'icone-template',
            papel: 'menuitemradio', valor: { id: 'valor-barra-modo-ribbon-grande', texto: '—' },
            titulo: 'Faixa de ferramentas completa com ícones grandes e grupos nomeados',
          },
        ],
      },
      {
        submenu: 'Zoom',
        simbolo: 'arrow-left-right',
        itens: [
          { secao: 'Zoom ·', extraId: { id: 'zoom-modo', texto: 'Largura' } },
          {
            id: 'zoom-largura', rotulo: 'Encaixar na largura', icone: 'icone-largura', papel: 'menuitemradio', marcado: true,
            valor: { id: 'valor-zoom-largura', texto: 'ativo' },
            titulo: 'Encaixar a folha ou a abertura de revista na largura disponível',
          },
          {
            id: 'zoom-pagina', rotulo: 'Página inteira', icone: 'icone-pagina', papel: 'menuitemradio',
            valor: { id: 'valor-zoom-pagina', texto: '—' }, titulo: 'Uma página inteira de cada vez',
          },
        ],
      },
      {
        submenu: 'Páginas e empilhamento',
        id: 'menu-exibicao-paginas',
        simbolo: 'columns',
        itens: [
          {
            id: 'revista', rotulo: 'Páginas lado a lado', icone: 'icone-lado-a-lado', papel: 'menuitemcheckbox',
            valor: { id: 'valor-revista', texto: 'Desligado' }, titulo: 'Espelha as colunas nas páginas pares',
          },
          {
            id: 'folha-unica', rotulo: 'Uma folha por vez', icone: 'icone-pagina', papel: 'menuitemcheckbox',
            valor: { id: 'valor-folha-unica', texto: 'Desligado' },
            titulo: 'Mostra só a página de interesse, com as demais empilhadas atrás',
          },
          'separador',
          {
            id: 'empilhar-pretextuais', rotulo: 'Empilhar pré-textuais', icone: 'icone-pilha-inicio', papel: 'menuitemcheckbox',
            valor: { id: 'valor-empilhar-pretextuais', texto: 'Desligado' },
            titulo: 'Mantém a capa e a abertura do primeiro capítulo em foco',
          },
          {
            id: 'empilhar-capitulos', rotulo: 'Empilhar capítulos', icone: 'icone-pilha-inicio', papel: 'menuitemcheckbox',
            valor: { id: 'valor-empilhar-capitulos', texto: 'Desligado' },
            titulo: 'Mostra a primeira página de cada capítulo e permite abrir cada pilha separadamente',
          },
          {
            id: 'empilhar-pos-textuais', rotulo: 'Empilhar pós-textuais', icone: 'icone-pilha-fim', papel: 'menuitemcheckbox',
            valor: { id: 'valor-empilhar-pos-textuais', texto: 'Desligado' },
            titulo: 'Mantém a primeira folha de Referências como capa dos elementos pós-textuais',
          },
          {
            id: 'sincronizar-empilhamento', rotulo: 'Sincronizar folha e LaTeX', icone: 'icone-pilha-inicio', papel: 'menuitemcheckbox',
            valor: { id: 'valor-sincronizar-empilhamento', texto: 'Desligado' },
            titulo: 'Vincula rolagem, seleção e empilhamento. Desligue para navegar de forma independente sem interromper as atualizações do conteúdo.',
          },
        ],
      },
      {
        submenu: 'Réguas e medidas',
        simbolo: 'regua-linha',
        itens: [
          {
            id: 'reguas-pagina', rotulo: 'Réguas', icone: 'icone-regua', papel: 'menuitemcheckbox',
            valor: { id: 'valor-reguas-pagina', texto: 'Desligado' },
            titulo: 'Exibe réguas somente leitura nas laterais de cada folha (1 página ou lado a lado)',
          },
          {
            id: 'reguas-margens', rotulo: 'Cotas das bordas', icone: 'icone-margens', papel: 'menuitemcheckbox',
            valor: { id: 'valor-reguas-margens', texto: 'Desligado' },
            titulo: 'Mostra as medidas reais das margens e da área útil sobre a folha',
          },
          {
            id: 'reguas-medir', rotulo: 'Medir trecho', icone: 'icone-paquimetro', papel: 'menuitemcheckbox',
            valor: { id: 'valor-reguas-medir', texto: 'Desligado' },
            titulo: 'Arraste sobre qualquer parte da página para medir dimensões livres (Esc sai)',
          },
          {
            id: 'reguas-unidade', rotulo: 'Unidade da régua', icone: 'icone-unidade',
            valor: { id: 'valor-reguas-unidade', texto: 'cm' },
            titulo: 'Alterna a unidade das réguas e cotas entre centímetros (cm) e milímetros (mm)',
          },
        ],
      },
      {
        submenu: 'Etiquetas LaTeX',
        simbolo: 'hand-index',
        itens: [
          { id: 'etiqueta-ao-clicar', rotulo: 'Duplo clique no objeto', icone: 'icone-mouse-clique', papel: 'menuitemradio', marcado: true },
          { id: 'etiqueta-ao-passar', rotulo: 'Ao passar o mouse', icone: 'icone-cursor-passagem', papel: 'menuitemradio' },
        ],
      },
      'separador',
      {
        id: 'edicao-fluida', rotulo: 'Edição fluida', icone: 'icone-texto', papel: 'menuitemcheckbox',
        valor: { id: 'valor-edicao-fluida', texto: 'Ligada' },
        titulo: 'Escrever na folha como num editor de texto: Enter cria o bloco seguinte e só o bloco atual fica em destaque',
      },
      { id: 'tema', rotulo: 'Tema escuro', icone: 'icone-lua', papel: 'menuitemcheckbox', valor: { id: 'valor-tema', texto: 'Desligado' } },
      {
        id: 'blocos-sempre-abertos', rotulo: 'Estrutura sempre aberta', icone: 'icone-arvore-expandida',
        papel: 'menuitemcheckbox', valor: { id: 'valor-blocos-sempre-abertos', texto: 'Desligado' },
        titulo: 'Mantém capítulos, seções e páginas abertos no painel Estrutura',
      },
    ],
  },
  {
    id: 'menu-colaboracao',
    rotulo: 'Colaboração',
    indicador: 'colaboracao-indicador',
    itens: [
      { secao: 'Edição em equipe' },
      { nota: { id: 'status-colaboracao', classe: 'status-colaboracao', papel: 'status', aoVivo: true, oculto: true } },
      { id: 'colaborar', rotulo: 'Criar sala', icone: 'icone-convite', titulo: 'Criar uma sala de colaboração ou copiar o convite' },
      {
        id: 'adicionar-figura-colaborativa', rotulo: 'Compartilhar figura', icone: 'icone-imagem-mais',
        oculto: true, desabilitado: true, titulo: 'Compartilhar uma figura com os participantes da sala',
      },
      {
        id: 'sair-colaboracao', rotulo: 'Sair da sala', icone: 'icone-sair', oculto: true, perigo: true,
        titulo: 'Sair da sala e voltar ao modo local',
      },
    ],
  },
  {
    id: 'menu-ia',
    rotulo: 'IA',
    aria: 'Edição com IA',
    itens: [
      { secao: 'Edição com a IA que você usa' },
      { id: 'ia-copiar', rotulo: 'Copiar trecho para a IA…', icone: 'icone-copiar' },
      { id: 'ia-colar', rotulo: 'Colar resposta da IA…', icone: 'icone-colar' },
      'separador',
      { secao: 'Arquivos do agente' },
      {
        id: 'ia-atualizar-arquivos', rotulo: 'Atualizar agente', icone: 'icone-codigo',
        titulo: 'Grava a CLI Python e as instruções/skills mais recentes direto na pasta deste projeto',
      },
      { nota: { id: 'ia-bloqueio-sala', texto: 'Saia da sala para editar com IA.', classe: 'ia-bloqueio-sala', oculto: true } },
    ],
  },
];
