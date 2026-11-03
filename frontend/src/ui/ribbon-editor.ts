import { obterComandosInsercao } from './comandos-insercao.ts';
import { MENUS } from '../../svelte/src/menus/menus-da-barra.ts';
import { comandoPrincipal, desenhoDoSimbolo, simboloDoComando, type ComandoRibbon } from './ribbon-icones.mts';
type Comando = ComandoRibbon & {
    rotulo: string;
    formato?: boolean;
    submenu?: boolean;
};
type Grupo = {
    categoria: string;
    titulo: string;
    comandos: Comando[];
};
const alvo = (seletor: string, rotulo: string): Comando => ({ seletor, rotulo });
const inserir = (tipo: string, rotulo: string): Comando => ({ insercao: tipo, rotulo });
function catalogo(): Grupo[] {
    const grupos: Grupo[] = [
        { categoria: 'Início', titulo: 'Área de transferência', comandos: [{ rotulo: 'Colar', clipboard: 'colar', principal: true }, { rotulo: 'Copiar', clipboard: 'copiar' }] },
        { categoria: 'Início', titulo: 'Histórico', comandos: [alvo('#desfazer', 'Desfazer'), alvo('#refazer', 'Refazer')] },
        { categoria: 'Início', titulo: 'Texto', comandos: [{ ...inserir('paragrafo', 'Parágrafo'), principal: true }, { ...inserir('secao', 'Título'), submenu: true, simbolo: 'type-h1', principal: true }, { ...inserir('lista', 'Lista'), principal: true }] },
        { categoria: 'Exibir', titulo: 'Painéis', comandos: [{ rotulo: 'Estrutura', painel: 'estrutura' }, { rotulo: 'Inserir', painel: 'inserir' }, { rotulo: 'Inspetor', painel: 'inspetor' }] },
        { categoria: 'Aparência', titulo: 'Suas cores', comandos: [{ rotulo: 'Personalizar cores', aparencia: true }] }
    ];
    const porGrupo = new Map<string, Grupo>();
    for (const item of obterComandosInsercao()?.listar() ?? []) {
        let grupo = porGrupo.get(item.grupo);
        if (!grupo) { grupo = { categoria: 'Inserir', titulo: item.grupo, comandos: [] }; porGrupo.set(item.grupo, grupo); grupos.push(grupo); }
        grupo.comandos.push({ insercao: item.id, rotulo: item.rotulo, submenu: item.submenu });
    }
    for (const menu of MENUS) {
        const categoria = ({ Documento: 'Layout', Exibição: 'Exibir', Colaboração: 'Revisão' } as Record<string, string>)[menu.rotulo] ?? menu.rotulo;
        let grupo: Grupo = { categoria, titulo: menu.rotulo, comandos: [] };
        const salvar = () => {
            if (grupo.comandos.length)
                grupos.push(grupo);
        };
        for (const item of menu.itens) {
            if (typeof item !== 'object')
                continue;
            if ('secao' in item) {
                salvar();
                grupo = { categoria, titulo: item.secao.replace(/\s*·\s*$/, ''), comandos: [] };
            }
            else if ('id' in item)
                grupo.comandos.push(alvo('#' + item.id, item.rotulo.replace(/…$/, '')));
        }
        salvar();
    }
    const ordem = ['Arquivo', 'Início', 'Inserir', 'Layout', 'Revisão', 'Exibir', 'Aparência', 'IA'];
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
    root.append(categorias, shell);
    barra.after(root);
    document.getElementById('ribbon-carregando')?.remove();
    document.documentElement.dataset.ribbonEditor = 'sim';
    const comandos = new Map<HTMLButtonElement, Comando>();
    let grupos = catalogo();
    function desenharGrupos(): void {
    comandos.clear(); faixa.replaceChildren();
    let categoriaAnterior: string | undefined;
    for (const grupo of grupos) {
        if (categoriaAnterior && categoriaAnterior !== grupo.categoria) {
            const separador = document.createElement('div');
            separador.className = 'ribbon-categoria-separador';
            separador.setAttribute('aria-hidden', 'true');
            faixa.append(separador);
        }
        categoriaAnterior = grupo.categoria;
        const card = document.createElement('section');
        card.className = 'ribbon-grupo';
        card.dataset.categoria = grupo.categoria;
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
            b.innerHTML = `<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">${desenhoDoSimbolo(simboloDoComando(c))}</svg>`;
            const label = document.createElement('span');
            label.textContent = c.rotulo;
            b.append(label);
            b.title = c.rotulo;
            b.dataset.ribbonTarget = c.seletor ?? (c.insercao ? `inserir:${c.insercao}` : c.clipboard ? `clipboard:${c.clipboard}` : c.aparencia ? 'aparencia' : `painel:${c.painel}`);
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
    const tabs: HTMLButtonElement[] = [];
    const movimento = (): ScrollBehavior => matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth';
    let categoriaAtual = 'Início';
    let recolhido = false;
    let animacao: Animation | null = null;
    const MARGEM_DA_SETA = 44;
    let rolagemProgramada = false;
    let rolagemTimer: ReturnType<typeof setTimeout> | undefined;
    let quadroRolagem = 0;
    let quadroDeslize = 0;
    let aoChegar: (() => void) | null = null;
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
    function marcarCategoria(nome: string): void {
        categoriaAtual = nome;
        for (const botao of tabs) botao.setAttribute('aria-expanded', String(!recolhido && botao.textContent === nome));
        for (const b of tabs)
            b.setAttribute('aria-pressed', String(b.textContent === nome));
        for (const c of faixa.querySelectorAll<HTMLElement>('.ribbon-grupo')) {
            const ativo = c.dataset.categoria === nome;
            c.classList.toggle('iluminado', ativo);
            c.classList.toggle('discreto', !ativo);
        }
    }
    /** Centraliza a categoria quando ela cabe; maior que a área útil, ela começa logo depois da seta. */
    function posicaoDaCategoria(nome: string): number | null {
        const visiveis = [...faixa.querySelectorAll<HTMLElement>('.ribbon-grupo')].filter(c => c.dataset.categoria === nome && !c.hidden);
        if (!visiveis.length)
            return null;
        const base = faixa.getBoundingClientRect().left - faixa.scrollLeft;
        const inicio = visiveis[0].getBoundingClientRect().left - base;
        const fim = visiveis[visiveis.length - 1].getBoundingClientRect().right - base;
        return fim - inicio <= faixa.clientWidth - 2 * MARGEM_DA_SETA ? (inicio + fim - faixa.clientWidth) / 2 : inicio - MARGEM_DA_SETA;
    }
    function pararDeslize(): void {
        cancelAnimationFrame(quadroDeslize);
        quadroDeslize = 0;
    }
    function chegou(): void {
        const acao = aoChegar;
        aoChegar = null;
        acao?.();
    }
    /** Mesmo relógio do CSS: a duração vira --ribbon-troca e a curva é a de --ribbon-curva. */
    function deslizar(destino: number, duracao: number): void {
        pararDeslize();
        const inicio = faixa.scrollLeft, percurso = destino - inicio;
        let comeco: number | null = null;
        const passo = (agora: number) => {
            comeco ??= agora;
            const t = Math.min(1, (agora - comeco) / duracao);
            const curva = t < .5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
            faixa.scrollLeft = inicio + percurso * curva;
            if (t < 1) {
                quadroDeslize = requestAnimationFrame(passo);
                return;
            }
            quadroDeslize = 0;
            soltarRolagem(120);
            chegou();
        };
        quadroDeslize = requestAnimationFrame(passo);
    }
    function soltarRolagem(espera: number): void {
        clearTimeout(rolagemTimer);
        rolagemTimer = setTimeout(() => { rolagemProgramada = false; }, espera);
    }
    function selecionarCategoria(nome: string, expandir = true, comportamento: ScrollBehavior = movimento(), depois?: () => void) {
        // Outra escolha do autor desfaz o que esperava a chegada; um reposicionamento automático, não.
        if (depois || comportamento !== 'auto')
            aoChegar = depois ?? null;
        if (expandir) definirRecolhimento(false);
        const left = posicaoDaCategoria(nome);
        const destino = left === null ? faixa.scrollLeft : Math.max(0, Math.min(left, faixa.scrollWidth - faixa.clientWidth));
        // Percurso longo pede mais tempo; a transição do destaque usa a mesma duração.
        const duracao = comportamento === 'smooth' ? Math.round(Math.min(620, 300 + Math.abs(destino - faixa.scrollLeft) * .1)) : 0;
        root.style.setProperty('--ribbon-troca', duracao + 'ms');
        marcarCategoria(nome);
        if (left === null) {
            chegou();
            return;
        }
        // A rolagem programada não pode trocar a aba escolhida pelo caminho.
        rolagemProgramada = true;
        clearTimeout(rolagemTimer);
        if (duracao) {
            deslizar(destino, duracao);
            return;
        }
        pararDeslize();
        faixa.scrollLeft = destino;
        soltarRolagem(120);
        chegou();
    }
    /** Deslizar à mão: vale a categoria da peça no centro da faixa, ou a primeira/última nas pontas. */
    function acompanharRolagem(): void {
        if (recolhido || rolagemProgramada)
            return;
        const visiveis = [...faixa.querySelectorAll<HTMLElement>('.ribbon-grupo')].filter(c => !c.hidden);
        if (!visiveis.length)
            return;
        let alvoDaRolagem = visiveis[0];
        if (faixa.scrollLeft + faixa.clientWidth >= faixa.scrollWidth - 2)
            alvoDaRolagem = visiveis[visiveis.length - 1];
        else if (faixa.scrollLeft > 2) {
            const caixa = faixa.getBoundingClientRect(), centro = caixa.left + caixa.width / 2;
            let menor = Infinity;
            for (const c of visiveis) {
                const r = c.getBoundingClientRect();
                const distancia = centro < r.left ? r.left - centro : centro > r.right ? centro - r.right : 0;
                if (distancia < menor) { menor = distancia; alvoDaRolagem = c; }
            }
        }
        if (alvoDaRolagem.dataset.categoria && alvoDaRolagem.dataset.categoria !== categoriaAtual)
            marcarCategoria(alvoDaRolagem.dataset.categoria);
    }
    for (const nome of [...new Set(grupos.map(g => g.categoria))]) {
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
    root.addEventListener('mousedown', e => {
        // Também fora da categoria ativa: trocar de categoria não pode apagar a seleção do texto.
        const b = e.target instanceof Element ? e.target.closest<HTMLElement>('.ribbon-ferramenta, .ribbon-grupo.discreto') : null;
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
        const no = range.commonAncestorContainer;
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
                await navigator.clipboard.writeText(range.toString());
                return;
            }
            const texto = await navigator.clipboard.readText();
            if (!campo.isConnected || !campo.contains(range.commonAncestorContainer))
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
    function acionarComando(b: HTMLButtonElement, c: Comando): void {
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
        if (c.seletor)
            document.querySelector<HTMLButtonElement>(c.seletor)?.click();
    }
    faixa.addEventListener('click', e => {
        const alvoDoClique = e.target instanceof Element ? e.target : null;
        const card = alvoDoClique?.closest<HTMLElement>('.ribbon-grupo');
        const outraCategoria = card?.classList.contains('discreto') ? card.dataset.categoria : undefined;
        const b = alvoDoClique?.closest<HTMLButtonElement>('.ribbon-ferramenta');
        const c = b && !b.disabled ? comandos.get(b) : undefined;
        if (!b || !c) {
            // Comando desativado ou espaço livre da peça: só traz a categoria para o centro.
            if (outraCategoria)
                selecionarCategoria(outraCategoria);
            return;
        }
        if (!outraCategoria) {
            acionarComando(b, c);
            return;
        }
        // O painel do submenu é posicionado uma vez, a partir do botão, e não segue a
        // rolagem: nesse caso ele só abre quando o botão termina de deslizar.
        if (c.submenu) {
            selecionarCategoria(outraCategoria, true, movimento(), () => acionarComando(b, c));
            return;
        }
        selecionarCategoria(outraCategoria);
        acionarComando(b, c);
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
        for (const [b, c] of comandos) {
            if (c.insercao) { b.disabled = !insercao?.permitido(); b.hidden = !disponiveis.has(c.insercao); continue; }
            if (c.clipboard) {
                b.disabled = !campoSalvo?.isConnected || !selecaoSalva || (c.clipboard === 'copiar' && selecaoSalva.collapsed) || !navigator.clipboard;
                continue;
            }
            if (!c.seletor)
                continue;
            const alvo = document.querySelector<HTMLButtonElement>(c.seletor);
            b.disabled = !alvo || alvo.disabled || !!(c.formato && document.getElementById('fmt-barra')?.hidden);
            b.hidden = !!alvo?.hidden;
            const marcado = alvo?.getAttribute('aria-checked') ?? alvo?.getAttribute('aria-pressed');
            if (marcado != null)
                b.setAttribute('aria-pressed', marcado);
            else
                b.removeAttribute('aria-pressed');
            b.title = alvo?.title || c.rotulo;
        }
        for (const card of faixa.querySelectorAll<HTMLElement>('.ribbon-grupo'))
            card.hidden = !card.querySelector('.ribbon-ferramenta:not([hidden])');
        atualizarSetas();
    }
    anterior.addEventListener('click', () => { assumirComAMao(); root.style.removeProperty('--ribbon-troca'); faixa.scrollBy({ left: -faixa.clientWidth * .75, behavior: movimento() }); }, { signal });
    proxima.addEventListener('click', () => { assumirComAMao(); root.style.removeProperty('--ribbon-troca'); faixa.scrollBy({ left: faixa.clientWidth * .75, behavior: movimento() }); }, { signal });
    faixa.addEventListener('scroll', () => {
        atualizarSetas();
        cancelAnimationFrame(quadroRolagem);
        quadroRolagem = requestAnimationFrame(acompanharRolagem);
    }, { signal, passive: true });
    // Quem pega a faixa com a mão assume o movimento: o deslize automático para ali.
    function assumirComAMao(): void {
        if (!quadroDeslize)
            return;
        pararDeslize();
        root.style.removeProperty('--ribbon-troca');
        soltarRolagem(0);
        chegou();
    }
    faixa.addEventListener('pointerdown', assumirComAMao, { signal, passive: true });
    faixa.addEventListener('wheel', assumirComAMao, { signal, passive: true });
    faixa.addEventListener('wheel', e => {
        if (e.shiftKey && Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
            e.preventDefault();
            faixa.scrollLeft += e.deltaY;
        }
    }, { signal, passive: false });
    const observer = new MutationObserver(sincronizar);
    for (const alvo of document.querySelectorAll('#mobile-editor-menus,#fmt-barra,.barra-historico'))
        observer.observe(alvo, { subtree: true, childList: true, attributes: true, attributeFilter: ['disabled', 'hidden', 'aria-checked', 'aria-pressed', 'title'] });
    document.addEventListener('meutemplate:insercao-atualizada', () => {
        grupos = catalogo(); desenharGrupos(); sincronizar(); selecionarCategoria(categoriaAtual, false, 'auto');
    }, { signal });
    for (const evento of ['artbook:historico', 'artbook:documento-renderizado']) document.addEventListener(evento, sincronizar, { signal });
    let larguraDaFaixa = faixa.clientWidth;
    const resize = new ResizeObserver(() => {
        atualizarSetas();
        if (faixa.clientWidth !== larguraDaFaixa && !recolhido) {
            larguraDaFaixa = faixa.clientWidth;
            selecionarCategoria(categoriaAtual, false, 'auto');
        }
    });
    resize.observe(faixa);
    sincronizar();
    requestAnimationFrame(() => selecionarCategoria('Início', true, 'auto'));
    // A fonte muda a largura das peças: reposiciona quando ela terminar de carregar.
    void document.fonts?.ready.then(() => { if (!signal.aborted && !recolhido) selecionarCategoria(categoriaAtual, false, 'auto'); });
    return { selecionarCategoria, destruir() { animacao?.cancel(); controller.abort(); clearTimeout(feedbackTimer); clearTimeout(rolagemTimer); cancelAnimationFrame(quadroRolagem); pararDeslize(); observer.disconnect(); resize.disconnect(); root.remove(); delete document.documentElement.dataset.ribbonEditor; } };
}
