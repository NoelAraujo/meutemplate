import { TAMANHOS_INLINE, permiteTamanhoInline } from '../tamanhos-inline.mts';
import { abrirMenuTipografia, type OpcaoTipografia } from './menu-tipografia.ts';
import { campoDeTamanhoDaCapa, escalaDaCapa, TAMANHO_CAPA } from '../blocks/capa-tipografia.mts';
import { campoAceitaFormato } from '../formatar.ts';
import { entreCampos, textoEntreCampos } from './selecao-fluida.ts';
import { mount, unmount } from 'svelte';
import BuscaRibbon from '../../svelte/src/componentes/BuscaRibbon.svelte';
import { obterComandosInsercao } from './comandos-insercao.ts';
import { MENUS, itensPlanos } from '../../svelte/src/menus/menus-da-barra.ts';
import { comandoPrincipal, desenhoUnicoDoSimbolo, iconeColorido, simboloDoComando, tonsDoComando, type ComandoRibbon, type SimboloRibbon } from './ribbon-icones.mts';
import { fonteInline, FONTES_INLINE, permiteFonteInline } from '../fontes-inline.mts';
import * as st from '../state.ts';
import { blocks } from '../blocks/registry.ts';
import { alvosDoBloco, destacarNaFolha, marcarSelecao, rolarAteBloco } from '../app/selecao.ts';
type Comando = ComandoRibbon & {
    rotulo: string;
    formato?: boolean;
    submenu?: boolean;
    soIcone?: boolean;
    tipografia?: 'fonte' | 'tamanho';
};
const ICONE_CADEADO = '<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path fill="currentColor" d="M8 1a2 2 0 0 1 2 2v4H6V3a2 2 0 0 1 2-2m3 6V3a3 3 0 0 0-6 0v4a2 2 0 0 0-2 2v5a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2M5 8h6a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1"/></svg>';
function tipografiaDoModelo(): { fonte: string; tamanho: string } {
    const estiloRaiz = getComputedStyle(document.documentElement);
    const papel = document.querySelector<HTMLElement>('#paginas .papel');
    const mancha = estiloRaiz.getPropertyValue('--mancha-font').trim();
    const familiaBruta = mancha || (papel ? getComputedStyle(papel).fontFamily : '') || 'TeX Gyre Heros';
    const fonte = familiaBruta.split(',')[0].replace(/["']/g, '').trim() || 'Fonte';
    const corpo = estiloRaiz.getPropertyValue('--corpo').trim();
    const matchPt = corpo.match(/([\d.]+)\s*pt/i);
    let tamanho = '';
    if (matchPt) {
        const pt = Math.round(Number(matchPt[1]) * 10) / 10;
        const arredondado = Math.abs(pt - Math.round(pt)) <= 0.1 ? String(Math.round(pt)) : String(pt).replace('.', ',');
        tamanho = `${arredondado} pt`;
    } else if (papel) {
        const px = parseFloat(getComputedStyle(papel).fontSize);
        if (px > 0) tamanho = `${Math.round(px * 0.75)} pt`;
    }
    return { fonte, tamanho: tamanho || '12 pt' };
}
const tamanhoEmPt = (el: Element): number => parseFloat(getComputedStyle(el).fontSize) * .75;
const escreverPt = (pt: number): string => `${String(Math.round(pt * 10) / 10).replace('.', ',')} pt`;
/** "Tamanho do modelo" e a lista em pt, dentro dos limites; `valor` diz o que gravar. */
function opcoesDeTamanho(atual: number, min: number, max: number, valor: (pt: number) => string): OpcaoTipografia[] {
    return [{ valor: '', nome: 'Tamanho do modelo' }, ...TAMANHOS_INLINE.filter((pt) => pt >= min && pt <= max)
        .map((pt) => ({ valor: valor(pt), nome: escreverPt(pt), atual: Math.abs(pt - atual) < .05 }))];
}
type Grupo = {
    categoria: string;
    titulo: string;
    comandos: Comando[];
};
const alvo = (seletor: string, rotulo: string): Comando => ({ seletor, rotulo });
const inserir = (tipo: string, rotulo: string): Comando => ({ insercao: tipo, rotulo });
const categoriasEditor = ['Arquivo', 'Início', 'Inserir', 'Referências', 'Layout', 'Ensino', 'Revisão', 'Exibir', 'Aparência', 'IA'];

/** Roteamento explícito dos itens de inserção para suas abas e grupos no ribbon. */
const DESTINO_INSERCAO: Record<string, { categoria: string; titulo: string }> = {
    capitulo: { categoria: 'Inserir', titulo: 'Estrutura' },
    pretextuais: { categoria: 'Inserir', titulo: 'Estrutura' },
    apendice: { categoria: 'Inserir', titulo: 'Estrutura' },
    anexo: { categoria: 'Inserir', titulo: 'Estrutura' },
    secao: { categoria: 'Inserir', titulo: 'Texto' },
    paragrafo: { categoria: 'Inserir', titulo: 'Texto' },
    lista: { categoria: 'Inserir', titulo: 'Texto' },
    citacao: { categoria: 'Inserir', titulo: 'Texto' },
    equacao: { categoria: 'Inserir', titulo: 'Texto' },
    'nota-lateral': { categoria: 'Inserir', titulo: 'Texto' },
    figura: { categoria: 'Inserir', titulo: 'Ilustrações e dados' },
    tabela: { categoria: 'Inserir', titulo: 'Ilustrações e dados' },
    'linha-do-tempo': { categoria: 'Inserir', titulo: 'Ilustrações e dados' },
    cronograma: { categoria: 'Inserir', titulo: 'Ilustrações e dados' },
    codigo: { categoria: 'Inserir', titulo: 'Ilustrações e dados' },
    prancha: { categoria: 'Inserir', titulo: 'Ilustrações e dados' },
    cientifico: { categoria: 'Inserir', titulo: 'Recursos científicos' },
    referencia: { categoria: 'Referências', titulo: 'Inserir' },
    indice: { categoria: 'Referências', titulo: 'Inserir' },
    'exercicio-proposto': { categoria: 'Ensino', titulo: 'Inserir' },
    'exercicio-resolvido': { categoria: 'Ensino', titulo: 'Inserir' },
    questao: { categoria: 'Ensino', titulo: 'Inserir' },
    'espaco-resposta': { categoria: 'Ensino', titulo: 'Inserir' },
    folha: { categoria: 'Ensino', titulo: 'Inserir' },
};

/** Roteamento explícito dos comandos de menu (id -> aba e grupo no ribbon). */
const DESTINO_MENU: Record<string, { categoria: string; titulo: string; rotulo?: string }> = {
    // Arquivo
    'salvar-menu': { categoria: 'Arquivo', titulo: 'Projeto' },
    'abrir-projetos': { categoria: 'Arquivo', titulo: 'Projeto' },
    'abrir-arquivo-projeto': { categoria: 'Arquivo', titulo: 'Projeto' },
    'baixar-projeto': { categoria: 'Arquivo', titulo: 'Projeto' },
    'importar-latex': { categoria: 'Arquivo', titulo: 'Projeto' },
    imprimir: { categoria: 'Arquivo', titulo: 'Exportação' },
    'exportar-latex': { categoria: 'Arquivo', titulo: 'Exportação' },
    tex: { categoria: 'Arquivo', titulo: 'Exportação' },
    bib: { categoria: 'Arquivo', titulo: 'Exportação' },
    exemplo: { categoria: 'Arquivo', titulo: 'Exemplos e limpeza' },
    'exemplo-atividades': { categoria: 'Arquivo', titulo: 'Exemplos e limpeza', rotulo: 'Exemplo de atividades' },
    limpar: { categoria: 'Arquivo', titulo: 'Exemplos e limpeza' },
    // Referências
    'citacao-autor-data': { categoria: 'Referências', titulo: 'Estilo de citação', rotulo: 'Autor-data (ABNT)' },
    'citacao-numerico': { categoria: 'Referências', titulo: 'Estilo de citação', rotulo: 'Numérico [1]' },
    'revisar-citacoes': { categoria: 'Referências', titulo: 'Conferência' },
    'auditar-bibliografia': { categoria: 'Referências', titulo: 'Conferência' },
    'rascunho-analise-automatica': { categoria: 'Referências', titulo: 'Conferência', rotulo: 'Parágrafo de análise ao inserir' },
    // Layout
    'abrir-templates': { categoria: 'Layout', titulo: 'Modelo' },
    'css-do-projeto': { categoria: 'Layout', titulo: 'Modelo', rotulo: 'Editar CSS' },
    revista: { categoria: 'Layout', titulo: 'Páginas' },
    'folha-unica': { categoria: 'Layout', titulo: 'Páginas' },
    'empilhar-pretextuais': { categoria: 'Layout', titulo: 'Empilhar', rotulo: 'Pré-textuais' },
    'empilhar-capitulos': { categoria: 'Layout', titulo: 'Empilhar', rotulo: 'Capítulos' },
    'empilhar-pos-textuais': { categoria: 'Layout', titulo: 'Empilhar', rotulo: 'Pós-textuais' },
    'sincronizar-empilhamento': { categoria: 'Layout', titulo: 'Empilhar', rotulo: 'Sincronizar' },
    literal: { categoria: 'Layout', titulo: 'Modo LaTeX' },
    'modo-latex': { categoria: 'Layout', titulo: 'Modo LaTeX' },
    // Ensino
    'material-professor': { categoria: 'Ensino', titulo: 'Versão' },
    'material-aluno': { categoria: 'Ensino', titulo: 'Versão' },
    'comparar-versoes': { categoria: 'Ensino', titulo: 'Versão' },
    'material-somente-exercicios': { categoria: 'Ensino', titulo: 'Filtro' },
    'material-somente-texto-principal': { categoria: 'Ensino', titulo: 'Filtro' },
    'material-layout-uma-coluna': { categoria: 'Ensino', titulo: 'Folha de exercícios' },
    'material-layout-duas-colunas': { categoria: 'Ensino', titulo: 'Folha de exercícios' },
    'material-aluno-dica': { categoria: 'Ensino', titulo: 'Ocultar para o aluno', rotulo: 'Dicas' },
    'material-aluno-resolucao': { categoria: 'Ensino', titulo: 'Ocultar para o aluno', rotulo: 'Resoluções' },
    'material-aluno-orientacao': { categoria: 'Ensino', titulo: 'Ocultar para o aluno', rotulo: 'Orientações' },
    'material-aluno-enunciado': { categoria: 'Ensino', titulo: 'Ocultar para o aluno', rotulo: 'Enunciados' },
    // Revisão
    'modo-editar': { categoria: 'Revisão', titulo: 'Edição' },
    'modo-sugerir': { categoria: 'Revisão', titulo: 'Edição' },
    'comentar-trecho': { categoria: 'Revisão', titulo: 'Edição' },
    'proxima-revisao': { categoria: 'Revisão', titulo: 'Edição' },
    'fluxo-revisao-abrir': { categoria: 'Revisão', titulo: 'Fluxo' },
    colaborar: { categoria: 'Revisão', titulo: 'Colaboração' },
    'adicionar-figura-colaborativa': { categoria: 'Revisão', titulo: 'Colaboração' },
    'sair-colaboracao': { categoria: 'Revisão', titulo: 'Colaboração' },
    // Exibir
    'zoom-largura': { categoria: 'Exibir', titulo: 'Zoom' },
    'zoom-pagina': { categoria: 'Exibir', titulo: 'Zoom' },
    'reguas-pagina': { categoria: 'Exibir', titulo: 'Réguas e medidas' },
    'reguas-margens': { categoria: 'Exibir', titulo: 'Réguas e medidas' },
    'reguas-medir': { categoria: 'Exibir', titulo: 'Réguas e medidas' },
    'reguas-unidade': { categoria: 'Exibir', titulo: 'Réguas e medidas' },
    'etiqueta-ao-clicar': { categoria: 'Exibir', titulo: 'Etiquetas LaTeX', rotulo: 'Duplo clique' },
    'etiqueta-ao-passar': { categoria: 'Exibir', titulo: 'Etiquetas LaTeX', rotulo: 'Ao passar o mouse' },
    // Aparência (exclusiva: sem duplicar com Exibir)
    tema: { categoria: 'Aparência', titulo: 'Visual' },
    'barra-modo-convencional': { categoria: 'Aparência', titulo: 'Barra de ferramentas' },
    'barra-modo-ribbon-compacto': { categoria: 'Aparência', titulo: 'Barra de ferramentas' },
    'barra-modo-ribbon-grande': { categoria: 'Aparência', titulo: 'Barra de ferramentas' },
    'edicao-fluida': { categoria: 'Aparência', titulo: 'Leitura' },
    'blocos-sempre-abertos': { categoria: 'Aparência', titulo: 'Leitura', rotulo: 'Estrutura sempre aberta' },
    // IA
    'ia-copiar': { categoria: 'IA', titulo: 'Edição com a IA que você usa' },
    'ia-colar': { categoria: 'IA', titulo: 'Edição com a IA que você usa' },
    'ia-atualizar-arquivos': { categoria: 'IA', titulo: 'Arquivos do agente' },
};

function catalogo(): Grupo[] {
    const grupos: Grupo[] = [
        { categoria: 'Início', titulo: 'Área de transferência', comandos: [{ rotulo: 'Colar', clipboard: 'colar', principal: true }, { rotulo: 'Copiar', clipboard: 'copiar' }] },
        { categoria: 'Início', titulo: 'Formatação', comandos: [
            { seletor: '#fmt-barra [aria-controls="fmt-fontes"]', rotulo: 'Fonte', formato: true, tipografia: 'fonte' },
            { rotulo: 'Tamanho da fonte', formato: true, tipografia: 'tamanho' },
            { seletor: '[data-fmt="bold"]', rotulo: 'Negrito', formato: true },
            { seletor: '[data-fmt="italic"]', rotulo: 'Itálico', formato: true },
            { seletor: '[data-fmt="underline"]', rotulo: 'Sublinhado', formato: true },
        ] },
        { categoria: 'Início', titulo: 'Texto', comandos: [{ ...inserir('paragrafo', 'Parágrafo'), principal: true }, { ...inserir('secao', 'Título'), submenu: true, simbolo: 'type-h1', principal: true }, { ...inserir('lista', 'Lista'), principal: true }] },
        { categoria: 'Início', titulo: 'Documento', comandos: [alvo('#abrir-templates', 'Template'), alvo('#modo-latex', 'Código LaTeX')] },
        { categoria: 'Início', titulo: 'Zoom', comandos: [alvo('#zoom-largura', 'Na largura'), alvo('#zoom-pagina', 'Página inteira')] },
        { categoria: 'Início', titulo: 'Painéis', comandos: [{ rotulo: 'Inspetor', painel: 'inspetor' }] },
        { categoria: 'Exibir', titulo: 'Painéis', comandos: [{ rotulo: 'Estrutura', painel: 'estrutura' }, { rotulo: 'Inspetor', painel: 'inspetor' }] },
        { categoria: 'Aparência', titulo: 'Visual', comandos: [{ rotulo: 'Cores e fundos', aparencia: true }] },
    ];

    const porChave = new Map<string, Grupo>(grupos.map(g => [`${g.categoria}\0${g.titulo}`, g]));
    const obterGrupo = (categoria: string, titulo: string): Grupo => {
        const chave = `${categoria}\0${titulo}`;
        let grupo = porChave.get(chave);
        if (!grupo) {
            grupo = { categoria, titulo, comandos: [] };
            porChave.set(chave, grupo);
            grupos.push(grupo);
        }
        return grupo;
    };

    for (const item of obterComandosInsercao()?.listar() ?? []) {
        const destino = DESTINO_INSERCAO[item.id] ?? { categoria: 'Inserir', titulo: item.grupo };
        obterGrupo(destino.categoria, destino.titulo).comandos.push({
            insercao: item.id, rotulo: item.rotulo, submenu: item.submenu,
        });
    }
    for (const menu of MENUS) {
        const categoriaPadrao = ({ Documento: 'Layout', Exibição: 'Exibir', Colaboração: 'Revisão' } as Record<string, string>)[menu.rotulo] ?? menu.rotulo;
        let tituloSecao = menu.rotulo;
        for (const item of itensPlanos(menu.itens)) {
            if (typeof item !== 'object') continue;
            if ('secao' in item) {
                tituloSecao = item.secao.replace(/\s*·\s*$/, '');
            } else if ('id' in item && 'rotulo' in item) {
                const destino = DESTINO_MENU[item.id];
                const categoria = destino?.categoria ?? categoriaPadrao;
                const titulo = destino?.titulo ?? tituloSecao;
                const rotulo = destino?.rotulo ?? item.rotulo.replace(/…$/, '');
                obterGrupo(categoria, titulo).comandos.push(alvo('#' + item.id, rotulo));
            }
        }
    }
    // Atalho útil de exportação .bib direto na aba Referências.
    obterGrupo('Referências', 'Exportação').comandos.push(alvo('#bib', 'Bibliografia'));

    const ordem = categoriasEditor;
    return grupos.sort((a, b) => ordem.indexOf(a.categoria) - ordem.indexOf(b.categoria));
}
export interface RibbonEditor {
    destruir(): void;
    selecionarCategoria(nome: string): void;
}
/** Os proxies acionam os nós reais. Histórico, validação e capacidades continuam no editor. */
export function montarRibbonEditor(): RibbonEditor {
    if (document.getElementById('ribbon-editor'))
        throw Error('Ribbon já montado');
    const barra = document.querySelector('.barra');
    if (!barra)
        throw Error('Ribbon: .barra não encontrada');
    const controller = new AbortController(), { signal } = controller;
    const root = document.createElement('section');
    root.id = 'ribbon-editor';
    root.className = 'ribbon-editor';
    root.setAttribute('aria-label', 'Ferramentas do documento');
    const categorias = document.createElement('nav');
    categorias.className = 'ribbon-categorias';
    categorias.setAttribute('aria-label', 'Categorias de ferramentas');
    const shell = document.createElement('div');
    shell.className = 'ribbon-faixa-shell';
    const faixa = document.createElement('div');
    faixa.id = 'ribbon-faixa';
    faixa.className = 'ribbon-faixa';
    faixa.tabIndex = 0;
    faixa.setAttribute('aria-label', 'Todos os grupos de ferramentas');
    function seta(lado: string) { const b = document.createElement('button'); b.type = 'button'; b.className = 'ribbon-seta ribbon-' + lado; b.setAttribute('aria-label', lado === 'anterior' ? 'Ferramentas anteriores' : 'Próximas ferramentas'); b.setAttribute('aria-controls', faixa.id); b.innerHTML = `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="${lado === 'anterior' ? 'm10 3.5-4.5 4.5 4.5 4.5' : 'm6 3.5 4.5 4.5-4.5 4.5'}"/></svg>`; return b; }
    const anterior = seta('anterior'), proxima = seta('proxima');
    shell.append(anterior, faixa, proxima);
    root.append(shell);
    // As abas moram na linha do projeto, logo depois da marca: uma linha a menos acima da folha.
    barra.querySelector('.ribbon-categorias')?.remove();
    const marca = barra.querySelector('.barra-marca');
    if (!marca) throw Error('Ribbon: .barra-marca não encontrada');
    marca.after(categorias);
    // Tamanho do ribbon: compacto (uma linha, ícones pequenos) ou grande (estilo Word).
    // A escolha é controlada pela seção "Barra de ferramentas" (Aparência / Exibição).
    const CHAVE_TAMANHO = 'meutemplate-ribbon-tamanho';
    function aplicarTamanho(valor: 'grande' | 'compacto', salvar: boolean): void {
        document.documentElement.dataset.ribbonTamanho = valor;
        if (salvar) {
            try { localStorage.setItem(CHAVE_TAMANHO, valor); } catch { /* armazenamento indisponível */ }
            document.dispatchEvent(new CustomEvent('meutemplate:ribbon-tamanho', { detail: valor }));
        }
        requestAnimationFrame(() => atualizarSetas());
    }
    document.addEventListener('meutemplate:definir-ribbon-tamanho', (e) => {
        const valor = (e as CustomEvent<'grande' | 'compacto'>).detail;
        if (valor === 'grande' || valor === 'compacto') aplicarTamanho(valor, false);
    }, { signal });
    barra.after(root);
    document.getElementById('ribbon-carregando')?.remove();
    document.documentElement.dataset.ribbonEditor = 'sim';
    const comandos = new Map<HTMLButtonElement, Comando>();
    /**
     * O botão que um comando aciona. Seletores de atributo (`[data-fmt="bold"]`)
     * varrem o documento inteiro, e `sincronizar` roda a cada render: guarda o
     * achado enquanto ele continua na página.
     */
    const alvosAchados = new Map<string, HTMLButtonElement>();
    function acharAlvo(seletor: string): HTMLButtonElement | null {
        const guardado = alvosAchados.get(seletor);
        if (guardado?.isConnected) return guardado;
        const achado = document.querySelector<HTMLButtonElement>(seletor);
        if (achado) alvosAchados.set(seletor, achado); else alvosAchados.delete(seletor);
        return achado;
    }
    let grupos = catalogo();
    let seqIcone = 0;
    function desenharGrupos(): void {
    comandos.clear(); faixa.replaceChildren();
    for (const grupo of grupos) {
        if (!grupo.comandos.length) continue;
        const card = document.createElement('section');
        card.className = 'ribbon-grupo';
        card.dataset.categoria = grupo.categoria;
        if (grupo.categoria === 'Início' && grupo.titulo === 'Painéis') card.classList.add('ribbon-inspetor');
        if (grupo.titulo === 'Formatação') card.classList.add('ribbon-formatacao');
        card.setAttribute('aria-label', grupo.categoria + ': ' + grupo.titulo);
        const h = document.createElement('h2');
        h.className = 'ribbon-grupo-titulo';
        h.textContent = grupo.titulo;
        const tools = document.createElement('div');
        tools.className = 'ribbon-grupo-ferramentas';
        const pilha = document.createElement('div');
        pilha.className = 'ribbon-pilha';
        for (const c of grupo.comandos) {
            const principal = comandoPrincipal(c);
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'ribbon-ferramenta ' + (principal ? 'ribbon-ferramenta-principal' : 'ribbon-ferramenta-pequena');
            const simbolo = simboloDoComando(c);
            const colorido = iconeColorido(simbolo);
            const tons = tonsDoComando(c);
            const sufixo = ++seqIcone;
            b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" data-icone-colorido="${colorido ? 'sim' : 'nao'}" style="--ribbon-icone-cor:${tons.claro};--ribbon-icone-cor-escuro:${tons.escuro}">${desenhoUnicoDoSimbolo(simbolo, sufixo)}</svg>`;
            if (c.soIcone) {
                b.setAttribute('aria-label', c.rotulo);
                b.dataset.soIcone = 'sim';
            } else {
                const label = document.createElement('span');
                label.textContent = c.rotulo;
                b.append(label);
            }
            if (c.tipografia) {
                b.setAttribute('aria-label', c.rotulo);
                b.dataset.ribbonTipografia = c.tipografia;
                if (c.tipografia === 'fonte') {
                    b.setAttribute('aria-controls', 'fmt-fontes');
                    b.setAttribute('aria-expanded', 'false');
                }
                b.innerHTML = '<span class="ribbon-tipografia-valor"></span><span class="ribbon-tipografia-indicador" aria-hidden="true"></span>';
            }
            else if (c.formato) {
                b.setAttribute('aria-label', c.rotulo);
                b.innerHTML = ({ Negrito: '<b>N</b>', Itálico: '<i>I</i>', Sublinhado: '<u>S</u>' } as Record<string,string>)[c.rotulo];
            }
            b.title = c.rotulo;
            b.dataset.ribbonTarget = c.seletor ?? (c.tipografia ? `tipografia:${c.tipografia}` : c.insercao ? `inserir:${c.insercao}` : c.clipboard ? `clipboard:${c.clipboard}` : c.aparencia ? 'aparencia' : `painel:${c.painel}`);
            if (c.submenu) { b.setAttribute('aria-haspopup', 'dialog'); b.setAttribute('aria-expanded', 'false'); }
            comandos.set(b, c);
            (principal ? tools : pilha).append(b);
        }
        if (pilha.childElementCount)
            tools.append(pilha);
        card.append(h, tools);
        faixa.append(card);
    }
    }
    desenharGrupos();
    let tamanhoSalvo: string | null = null;
    try { tamanhoSalvo = localStorage.getItem(CHAVE_TAMANHO); } catch { /* sem armazenamento */ }
    aplicarTamanho(tamanhoSalvo === 'grande' ? 'grande' : 'compacto', false);
    const tabs: HTMLButtonElement[] = [];
    const movimento = (): ScrollBehavior => matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth';
    let categoriaAtual = 'Início';
    let recolhido = false;
    let animacao: Animation | null = null;
    function definirRecolhimento(fechar: boolean): void {
        if (recolhido === fechar) return;
        const alturaAtual = shell.hidden ? 0 : shell.getBoundingClientRect().height;
        animacao?.cancel();
        recolhido = fechar;
        shell.hidden = false;
        shell.inert = fechar;
        if (fechar) obterComandosInsercao()?.fechar();
        for (const tab of tabs) tab.setAttribute('aria-expanded', String(!fechar && tab.textContent === categoriaAtual));
        if (matchMedia('(prefers-reduced-motion:reduce)').matches) {
            shell.hidden = fechar;
            shell.style.removeProperty('overflow');
            return;
        }
        const alturaFinal = fechar ? 0 : shell.scrollHeight;
        shell.style.overflow = 'hidden';
        animacao = shell.animate([
            { height: `${alturaAtual}px`, opacity: fechar ? 1 : 0 },
            { height: `${alturaFinal}px`, opacity: fechar ? 0 : 1 },
        ], { duration: 180, easing: 'cubic-bezier(.22,1,.36,1)' });
        animacao.onfinish = () => {
            shell.hidden = recolhido;
            shell.style.removeProperty('overflow');
            animacao = null;
        };
    }
    function atualizarGrupos(): void {
        for (const grupo of faixa.querySelectorAll<HTMLElement>('.ribbon-grupo')) {
            grupo.hidden = grupo.dataset.categoria !== categoriaAtual ||
                !grupo.querySelector('.ribbon-ferramenta:not([hidden])');
        }
        atualizarSetas();
    }
    function selecionarCategoria(nome: string, expandir = true): void {
        if (categoriaAtual !== nome) {
            obterComandosInsercao()?.fechar();
            faixa.scrollLeft = 0;
        }
        categoriaAtual = nome;
        for (const tab of tabs) {
            const ativa = tab.textContent === nome;
            tab.setAttribute('aria-pressed', String(ativa));
            tab.setAttribute('aria-expanded', String(ativa && (expandir || !recolhido)));
            if (ativa) tab.scrollIntoView({block:'nearest', inline:'nearest'});
        }
        atualizarGrupos();
        if (expandir) definirRecolhimento(false);
    }
    for (const nome of categoriasEditor) {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = nome;
        b.setAttribute('aria-pressed', 'false');
        b.setAttribute('aria-controls', faixa.id);
        let estavaRecolhidoNoPrimeiroClique = false;
        b.addEventListener('click', e => {
            if (e.detail > 1) return;
            estavaRecolhidoNoPrimeiroClique = recolhido;
            selecionarCategoria(nome);
        }, { signal });
        b.addEventListener('dblclick', e => {
            e.preventDefault();
            if (!estavaRecolhidoNoPrimeiroClique) definirRecolhimento(true);
        }, { signal });
        categorias.append(b);
        tabs.push(b);
    }
    categorias.addEventListener('keydown', e => {
        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key))
            return;
        const i = tabs.indexOf(document.activeElement as HTMLButtonElement);
        if (i < 0)
            return;
        e.preventDefault();
        const n = e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : (i + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
        tabs[n].focus();
        selecionarCategoria(tabs[n].textContent ?? 'Início');
    }, { signal });
    function abrirPainel(nome: string) {
        const tab = document.getElementById('tab-' + nome);
        if (tab?.getAttribute('aria-selected') !== 'true' || document.documentElement.dataset.painelEsq === 'recolhido')
            tab?.click();
    }
    // Também nas abas: trocar de categoria não pode apagar a seleção do texto.
    categorias.addEventListener('mousedown', e => e.preventDefault(), { signal });
    root.addEventListener('mousedown', e => {
        const b = e.target instanceof Element ? e.target.closest<HTMLElement>('.ribbon-ferramenta') : null;
        if (b)
            e.preventDefault();
    }, { signal });
    let selecaoSalva: Range | null = null;
    let campoSalvo: HTMLElement | null = null;
    function guardarSelecao(): void {
        const selecao = window.getSelection();
        if (!selecao?.rangeCount)
            return;
        const range = selecao.getRangeAt(0);
        const no = entreCampos(range) ? range.startContainer : range.commonAncestorContainer;
        const el = no instanceof Element ? no : no.parentElement;
        const campo = el?.closest<HTMLElement>('#paginas [contenteditable="true"][data-campo]');
        if (campo) {
            selecaoSalva = range.cloneRange();
            campoSalvo = campo;
        }
        else if (!(el && root.contains(el))) {
            selecaoSalva = null;
            campoSalvo = null;
        }
        sincronizar();
    }
    document.addEventListener('selectionchange', guardarSelecao, { signal });
    const feedback = document.createElement('p');
    feedback.className = 'ribbon-feedback';
    feedback.setAttribute('role', 'status');
    feedback.hidden = true;
    root.append(feedback);
    let feedbackTimer: ReturnType<typeof setTimeout> | undefined;
    async function transferir(acao: 'copiar' | 'colar'): Promise<void> {
        const range = selecaoSalva?.cloneRange(), campo = campoSalvo;
        if (!range || !campo?.isConnected)
            return;
        try {
            if (acao === 'copiar') {
                await navigator.clipboard.writeText(entreCampos(range) ? textoEntreCampos(range) : range.toString());
                return;
            }
            const texto = await navigator.clipboard.readText();
            if (!campo.isConnected || (!entreCampos(range) && !campo.contains(range.commonAncestorContainer)))
                return;
            campo.focus({ preventScroll: true });
            const selecao = window.getSelection();
            selecao?.removeAllRanges();
            selecao?.addRange(range);
            // O modo de sugestões intercepta o mesmo evento paste usado pelo teclado.
            const dados = new DataTransfer();
            dados.setData('text/plain', texto);
            if (!campo.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: dados })))
                return;
            if (!campo.dispatchEvent(new InputEvent('beforeinput', { bubbles: true, cancelable: true, inputType: 'insertFromPaste', data: texto })))
                return;
            if (entreCampos(range)) return;
            range.deleteContents();
            const no = document.createTextNode(texto);
            range.insertNode(no);
            range.setStartAfter(no);
            range.collapse(true);
            selecao?.removeAllRanges();
            selecao?.addRange(range);
            campo.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertFromPaste', data: texto }));
            guardarSelecao();
        }
        catch {
            feedback.textContent = acao === 'copiar' ? 'Permita o acesso à área de transferência ou use Ctrl+C no texto selecionado.' : 'Permita o acesso à área de transferência ou use Ctrl+V no texto.';
            feedback.hidden = false;
            clearTimeout(feedbackTimer);
            feedbackTimer = setTimeout(() => { feedback.hidden = true; }, 7000);
        }
    }
    /** O corpo do trecho selecionado, em pt, quando ali se pode mudá-lo. */
    function tamanhoDaSelecao(): number | null {
        if (!selecaoSalva || selecaoSalva.collapsed || !campoSalvo?.isConnected || !campoAceitaFormato(campoSalvo.dataset.campo)
            || !permiteTamanhoInline(document.documentElement.dataset.perfilDocumento)) return null;
        // A seleção pode começar no fim da palavra anterior, ou no elemento que envolve
        // o trecho: vale a primeira letra selecionada de fato.
        const { startContainer: inicio, startOffset, commonAncestorContainer: raiz } = selecaoSalva;
        const nos = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT);
        let el: Element | null = null;
        for (let no: Node | null = raiz.nodeType === Node.TEXT_NODE ? raiz : nos.nextNode(); no && !el; no = nos.nextNode()) {
            const resto = no === inicio ? no.nodeValue?.slice(startOffset) : no.nodeValue;
            if (selecaoSalva.intersectsNode(no) && resto?.trim()) el = no.parentElement;
        }
        return el ? tamanhoEmPt(el) : null;
    }
    /** O texto da capa onde está o cursor: ali a fonte e o tamanho são do autor, no Inspetor. */
    function campoDaCapa(): HTMLElement | null {
        return campoSalvo?.isConnected && campoSalvo.closest('.papel-capa-editorial') ? campoSalvo : null;
    }
    function abrirTipografiaDaCapa(b: HTMLButtonElement, tipo: 'fonte' | 'tamanho', alvo: HTMLElement): void {
        const id = alvo.dataset.id, texto = alvo.dataset.campo;
        const dados = st.blocoPorId(id)?.dados;
        if (!id || !texto || !dados) return;
        const gravar = (campo: string) => (valor: string) => {
            document.dispatchEvent(new CustomEvent('meutemplate:tipografia-da-capa', { detail: { id, texto, campo, valor } }));
        };
        if (tipo === 'fonte') {
            abrirMenuTipografia(b, 'Fonte da capa', FONTES_INLINE.map(({ id: fonte, nome, familia }) => ({
                valor: familia ? fonte : '', nome, familia, atual: String(dados.fonte || 'padrao') === fonte,
            })), gravar('fonte'));
            return;
        }
        const campo = campoDeTamanhoDaCapa(texto);
        const atual = tamanhoEmPt(alvo);
        const doModelo = atual / escalaDaCapa(dados, campo);
        const limites = [TAMANHO_CAPA.min, TAMANHO_CAPA.max].map((porcento) => doModelo * porcento / 100);
        abrirMenuTipografia(b, 'Tamanho do texto da capa', opcoesDeTamanho(atual, limites[0], limites[1],
            (pt) => String(Number((pt / doModelo * 100).toFixed(2)))), gravar(campo));
    }
    function acionarComando(b: HTMLButtonElement, c: Comando): void {
        const naCapa = c.tipografia ? campoDaCapa() : null;
        if (c.tipografia && naCapa) {
            abrirTipografiaDaCapa(b, c.tipografia, naCapa);
            return;
        }
        if (c.tipografia === 'tamanho') {
            abrirMenuTipografia(b, 'Tamanho do trecho selecionado', opcoesDeTamanho(tamanhoDaSelecao() ?? 0, 0, Infinity, String), (valor) => {
                document.dispatchEvent(new CustomEvent('meutemplate:tamanho-do-trecho', { detail: valor }));
            });
            return;
        }
        if (c.insercao) {
            void obterComandosInsercao()?.executar(c.insercao, b).catch(erro => {
                feedback.textContent = erro instanceof Error ? erro.message : String(erro); feedback.hidden = false;
            });
            return;
        }
        if (c.clipboard) {
            void transferir(c.clipboard);
            return;
        }
        if (c.aparencia) {
            document.dispatchEvent(new Event('meutemplate:aparencia-abrir'));
            return;
        }
        if (c.painel)
            abrirPainel(c.painel);
        if (c.tipografia === 'fonte' && c.seletor) {
            acharAlvo(c.seletor)?.dispatchEvent(new CustomEvent('meutemplate:fontes-ribbon', { detail: b }));
            return;
        }
        if (c.seletor)
            acharAlvo(c.seletor)?.click();
    }
    faixa.addEventListener('click', e => {
        const alvoDoClique = e.target instanceof Element ? e.target : null;
        const b = alvoDoClique?.closest<HTMLButtonElement>('.ribbon-ferramenta');
        const c = b && !b.disabled ? comandos.get(b) : undefined;
        if (b && c) acionarComando(b, c);
    }, { signal });
    function atualizarSetas() {
        anterior.disabled = faixa.scrollLeft <= 2;
        proxima.disabled = faixa.scrollLeft >= faixa.scrollWidth - faixa.clientWidth - 2;
        shell.classList.toggle('tem-anterior', !anterior.disabled);
        shell.classList.toggle('tem-proxima', !proxima.disabled);
    }
    function sincronizar() {
        const insercao = obterComandosInsercao();
        const disponiveis = new Set(insercao?.listar().map(item => item.id));
        const { fonte: fonteModelo, tamanho: tamanhoModelo } = tipografiaDoModelo();
        const perfilAtual = document.documentElement.dataset.perfilDocumento;
        const fontesLivres = document.documentElement.dataset.fontesInline === 'sim'
            || (document.documentElement.dataset.fontesInline !== 'nao' && permiteFonteInline(perfilAtual));
        const noSelecao = selecaoSalva?.commonAncestorContainer;
        const elSelecao = noSelecao ? (noSelecao instanceof Element ? noSelecao : noSelecao.parentElement) : null;
        const idFonteSelecao = elSelecao?.closest<HTMLElement>('[data-fonte-inline]')?.dataset.fonteInline;
        const fonteAtual = fontesLivres && idFonteSelecao && idFonteSelecao !== 'padrao'
            ? (fonteInline(idFonteSelecao)?.nome ?? fonteModelo)
            : fonteModelo;
        const naCapa = campoDaCapa();
        for (const [b, c] of comandos) {
            if (c.tipografia && naCapa) {
                const ehFonte = c.tipografia === 'fonte';
                const atual = ehFonte ? getComputedStyle(naCapa).fontFamily.split(',')[0].replace(/["']/g, '').trim()
                    : escreverPt(tamanhoEmPt(naCapa));
                const valor = b.querySelector('.ribbon-tipografia-valor');
                const indicador = b.querySelector('.ribbon-tipografia-indicador');
                if (valor) valor.textContent = atual;
                if (indicador) indicador.textContent = '▾';
                b.hidden = false;
                b.disabled = false;
                b.dataset.fixo = 'nao';
                b.title = ehFonte ? 'Fonte da capa' : 'Tamanho deste texto da capa';
                b.setAttribute('aria-label', `${ehFonte ? 'Fonte' : 'Tamanho'} da capa: ${atual}`);
                continue;
            }
            if (c.tipografia === 'tamanho') {
                const valor = b.querySelector('.ribbon-tipografia-valor');
                const indicador = b.querySelector('.ribbon-tipografia-indicador');
                const daSelecao = tamanhoDaSelecao();
                const tamanho = daSelecao ? escreverPt(daSelecao) : tamanhoModelo;
                if (valor) valor.textContent = tamanho;
                b.hidden = false;
                b.disabled = !daSelecao;
                if (permiteTamanhoInline(perfilAtual)) {
                    if (indicador) indicador.textContent = '▾';
                    b.dataset.fixo = 'nao';
                    b.title = daSelecao ? 'Tamanho do trecho selecionado' : `Tamanho do modelo (${tamanho}). Selecione um trecho para alterar.`;
                    b.setAttribute('aria-label', `Tamanho da fonte: ${tamanho}`);
                } else {
                    if (indicador) indicador.innerHTML = ICONE_CADEADO;
                    b.dataset.fixo = 'sim';
                    b.title = `Tamanho da fonte fixado pelo modelo (${tamanho}). Não pode ser alterado neste template.`;
                    b.setAttribute('aria-label', `Tamanho da fonte: ${tamanho} (fixado pelo modelo)`);
                }
                continue;
            }
            if (c.tipografia === 'fonte') {
                const valor = b.querySelector('.ribbon-tipografia-valor');
                const indicador = b.querySelector('.ribbon-tipografia-indicador');
                if (valor) valor.textContent = fonteAtual;
                b.hidden = false;
                if (!fontesLivres) {
                    if (indicador) indicador.innerHTML = ICONE_CADEADO;
                    b.disabled = true;
                    b.dataset.fixo = 'sim';
                    b.title = `Fonte fixada pelo modelo (${fonteAtual}). Não pode ser alterada neste template.`;
                    b.setAttribute('aria-label', `Fonte: ${fonteAtual} (fixada pelo modelo)`);
                } else {
                    const alvo = c.seletor ? acharAlvo(c.seletor) : null;
                    if (indicador) indicador.textContent = '▾';
                    b.disabled = !alvo || alvo.disabled || !!document.getElementById('fmt-barra')?.hidden;
                    b.dataset.fixo = 'nao';
                    b.title = b.disabled ? `Fonte do modelo (${fonteAtual}). Selecione um trecho para alterar.` : (alvo?.title || 'Fonte do trecho selecionado');
                    b.setAttribute('aria-label', 'Fonte');
                }
                continue;
            }
            if (c.insercao) { b.disabled = !insercao?.permitido(); b.hidden = !disponiveis.has(c.insercao); continue; }
            if (c.clipboard) {
                b.disabled = !campoSalvo?.isConnected || !selecaoSalva || (c.clipboard === 'copiar' && selecaoSalva.collapsed) || !navigator.clipboard;
                continue;
            }
            if (!c.seletor)
                continue;
            const alvo = acharAlvo(c.seletor);
            b.disabled = !alvo || alvo.disabled || !!(c.formato && document.getElementById('fmt-barra')?.hidden);
            b.hidden = !!alvo?.hidden;
            const marcado = alvo?.getAttribute('aria-checked') ?? alvo?.getAttribute('aria-pressed');
            if (marcado != null)
                b.setAttribute('aria-pressed', marcado);
            else
                b.removeAttribute('aria-pressed');
            b.title = alvo?.title || c.rotulo;
        }
        atualizarGrupos();
    }
    anterior.addEventListener('click', () => { faixa.scrollBy({ left: -faixa.clientWidth * .75, behavior: movimento() }); }, { signal });
    proxima.addEventListener('click', () => { faixa.scrollBy({ left: faixa.clientWidth * .75, behavior: movimento() }); }, { signal });
    faixa.addEventListener('scroll', atualizarSetas, { signal, passive: true });
    faixa.addEventListener('wheel', e => {
        if (e.shiftKey && Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
            e.preventDefault();
            faixa.scrollLeft += e.deltaY;
        }
    }, { signal, passive: false });
    const observer = new MutationObserver(sincronizar);
    for (const alvo of document.querySelectorAll('#mobile-editor-menus,#fmt-barra'))
        observer.observe(alvo, { subtree: true, childList: true, attributes: true, attributeFilter: ['disabled', 'hidden', 'aria-checked', 'aria-pressed', 'title'] });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-perfil-documento', 'data-fontes-inline'] });
    document.addEventListener('meutemplate:insercao-atualizada', () => {
        grupos = catalogo(); desenharGrupos(); sincronizar(); selecionarCategoria(categoriaAtual, false);
    }, { signal });
    for (const evento of ['artbook:historico', 'artbook:documento-renderizado']) document.addEventListener(evento, sincronizar, { signal });
    const hostBusca = document.createElement('div');
    hostBusca.className = 'ribbon-busca';
    const exportarPdf = barra.querySelector('#foco-exportar-pdf');
    if (exportarPdf) exportarPdf.before(hostBusca);
    else barra.append(hostBusca);
    const TIPOS_TITULO = new Set(['capitulo', 'secao', 'subsecao', 'subsubsecao', 'subsubsubsecao', 'exercicio-titulo']);
    function textoDoBloco(dados: Record<string, unknown> | undefined): string {
        if (!dados) return '';
        const partes: string[] = [];
        for (const campo of ['titulo', 'subtitulo', 'texto', 'legenda', 'itens', 'enunciado', 'codigo', 'latex', 'autor', 'autores', 'chave', 'eventos', 'descricao']) {
            const v = dados[campo];
            if (typeof v === 'string' && v.trim()) partes.push(v.trim());
            else if (Array.isArray(v)) partes.push(v.filter((x): x is string => typeof x === 'string').join(' '));
        }
        const linhas = (dados.tabela as { linhas?: unknown[][] } | undefined)?.linhas;
        if (Array.isArray(linhas)) {
            partes.push(linhas.flat().filter((x): x is string => typeof x === 'string').join(' '));
        }
        return partes.join(' · ').replace(/\s+/gu, ' ').trim();
    }
    type ItemDocumento = {
        tipo: 'titulo' | 'texto';
        chave: string;
        blocoId: string;
        nome: string;
        textoBusca: string;
        grupo: string;
        simbolo: SimboloRibbon;
    };
    function listarBlocosDocumento(): ItemDocumento[] {
        const reg = blocks as Record<string, { label?: string } | undefined>;
        const saida: ItemDocumento[] = [];
        for (const bloco of st.doc.blocks) {
            if (bloco.tipo.startsWith('arquivo-') || bloco.tipo.startsWith('pasta-') || bloco.tipo.startsWith('pretextuais-')) continue;
            const texto = textoDoBloco(bloco.dados);
            if (!texto) continue;
            const ehTitulo = TIPOS_TITULO.has(bloco.tipo);
            const rotuloTipo = reg[bloco.tipo]?.label ?? bloco.tipo;
            const titulo = typeof bloco.dados?.titulo === 'string' && bloco.dados.titulo.trim()
                ? bloco.dados.titulo.trim()
                : texto.slice(0, 72);
            saida.push({
                tipo: ehTitulo ? 'titulo' : 'texto',
                chave: `doc-${bloco.id}`,
                blocoId: bloco.id,
                nome: titulo,
                textoBusca: texto,
                grupo: rotuloTipo,
                simbolo: simboloDoComando({ insercao: bloco.tipo }),
            });
        }
        return saida;
    }
    function irParaBloco(blocoId: string): void {
        st.selecionar(blocoId);
        marcarSelecao();
        destacarNaFolha(blocoId);
        const noFolha = alvosDoBloco(blocoId)[0] as HTMLElement | undefined;
        if (noFolha) {
            rolarAteBloco(noFolha, 'smooth');
            const editavel = noFolha.matches('[contenteditable="true"]')
                ? noFolha
                : noFolha.querySelector<HTMLElement>('[contenteditable="true"]');
            editavel?.focus({ preventScroll: true });
        } else {
            document.querySelector<HTMLElement>(`#lista-blocos li[data-id="${blocoId}"]`)?.click();
        }
    }
    const busca = mount(BuscaRibbon, {
        target: hostBusca,
        props: {
            listar() {
                sincronizar();
                return Array.from(comandos, ([botao, comando]) => {
                    const grupo = botao.closest<HTMLElement>('.ribbon-grupo')!;
                    return {
                        nome: comando.rotulo, botao, aba: grupo.dataset.categoria!,
                        grupo: grupo.querySelector('.ribbon-grupo-titulo')?.textContent ?? '',
                    };
                }).filter(item => !item.botao.hidden);
            },
            listarDocumento: listarBlocosDocumento,
            executar({ aba, botao }: { aba: string; botao: HTMLButtonElement }) {
                selecionarCategoria(aba);
                botao.scrollIntoView({ block: 'nearest', inline: 'nearest' });
                botao.click();
            },
            irParaBloco,
        },
    });
    const resize = new ResizeObserver(atualizarSetas);
    resize.observe(faixa);
    sincronizar();
    selecionarCategoria('Início');
    void document.fonts?.ready.then(() => { if (!signal.aborted) atualizarSetas(); });
    return { selecionarCategoria, destruir() { animacao?.cancel(); controller.abort(); clearTimeout(feedbackTimer); observer.disconnect(); resize.disconnect(); void unmount(busca); hostBusca.remove(); root.remove(); categorias.remove(); delete document.documentElement.dataset.ribbonEditor; } };
}
