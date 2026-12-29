// filepath: web/src/inline.ts
// ============================================================================
// Sintaxe inline do editor -> HTML, no vocabulário do artbook.cls.
//
//   **negrito**   ->  \textbf{}       <b>
//   *itálico*     ->  \emph{}         <em>
//   `código`      ->  \texttt{}       <code>
//   ==keyterm==   ->  \keyterm{}      negrito + sublinhado (l.279 do .cls)
//   __sublinhado__->  \uline{}        sublinhado (ulem, já carregado pelo .cls)
//   ~~riscado~~   ->  \sout{}         riscado (ulem)
//   ~nota~        ->  \footnote{}     marcador mostarda + nota no pé da página
//   \footnote{n}  ->  \footnote{}     mesmo destino: vale para quem vem do LaTeX
//   $x=3$         ->  $x=3$           equação no meio da linha (MathLive)
//   $$x=3$$       ->  \[x=3\]         equação em linha própria, centralizada
//   \cite{a}      ->  (Silva, 2020)   citação autor-data (ABNT NBR 10520:2023)
//   \citeonline{a}->  Silva (2020)    citação como parte da frase
//   \ref{fig:x}   ->  Figura 2        referência cruzada dinâmica
//   \eqref{eq:x}  ->  (3)             referência a equação
//   {{água}}      ->  ______          lacuna numerada (aluno); a resposta (professor)
//   {{água|letras}} ->  uma caixinha por letra
//   {{água|40}}   ->  largura fixa de 40 mm
//
// Duas razões para existir:
//
// 1. O texto que o usuário digita é texto puro; sem isso não haveria como
//    produzir os negritos/itálicos que o .cls usa o tempo todo.
// 2. O paginador precisa QUEBRAR um parágrafo no meio de uma página. Quebrar
//    HTML já montado é frágil (uma tag aberta que fica sem fechar); quebrando a
//    lista de PALAVRAS e remontando o HTML de cada fatia, cada pedaço sai
//    fechado e correto — inclusive no meio de um trecho em negrito.
// ============================================================================

import { htmlMatematica } from './matematica.ts';
import { RE_CITACAO, textoDaCitacaoMultipla } from './bibliografia.ts';
import { textoDaCitacaoNumerica } from './bibliografia-vancouver.mts';
import type { Referencia } from './bibliografia.ts';
import type { EstiloCitacao } from './perfis/estilo-citacao.mts';
import { chamadaEhNumerica } from './perfis/estilo-citacao.mts';
import { COLUNA, TIPO_BLOCO } from './constants.ts';
import { esc } from './esc.ts';
import { tamanhoInline, tamanhoInlineParaTeX } from './tamanhos-inline.mts';
import { fonteInline, fonteInlineParaTeX, type FonteInlineId } from './fontes-inline.mts';

/**
 * Comandos LaTeX que o editor entende no meio do texto. A regra é a MESMA do
 * `bibliografia.ts` — duas regras fariam o `\cite` do parser e o da varredura
 * de citadas discordarem.
 */
const RE_CITE_INI = new RegExp('^' + RE_CITACAO.source);
const RE_REF_INI = /^\\(eqref|ref)\{([^}]*)\}/;
const CMD_FOOTNOTE = '\\footnote';

/** Índice do `}` que fecha o `{` em `ini`, contando aninhamento (`\cite{}` dentro
 *  de `\footnote{}`). -1 quando não fecha. */
function fecharChaves(txt: string, ini: number): number {
    let prof = 0;
    for (let k = ini; k < txt.length; k++) {
        if (txt[k] === '{') prof++;
        else if (txt[k] === '}' && --prof === 0) return k;
    }
    return -1;
}

/** As marcas de formatação de um trecho inline (negrito, itálico…). */
export interface MarcasInline {
    fonte?: FonteInlineId;
    /** Tamanho do trecho, em pt (`\\tamanho{14}{…}`). */
    tamanho?: number;
    b?: boolean;
    i?: boolean;
    mono?: boolean;
    key?: boolean;
    u?: boolean;
    s?: boolean;
}

/** Um delimitador da sintaxe inline, incluindo nota, equação e exibição. */
export interface Marca extends MarcasInline {
    fn?: boolean;
    mat?: boolean;
    exibicao?: boolean;
}

// Ordem importa: '**' antes de '*', '$$' antes de '$' e '==' antes de '='.
const DELIMITADORES: Array<[string, Marca]> = [
    ['**', { b: true }],
    ['==', { key: true }],
    ['__', { u: true }],          // sublinhado
    ['`',  { mono: true }],
    ['*',  { i: true }],
    ['~~', { s: true }],          // riscado
    ['~',  { fn: true }],
    ['$$', { mat: true, exibicao: true }],
    ['$',  { mat: true }],
];

/** Uma lacuna de atividade: `{{resposta}}`, `{{resposta|letras}}`, `{{resposta|40}}`. */
export interface Lacuna {
    resposta: string;
    letras: boolean;
    /** Largura fixa em mm; sem ela a lacuna acompanha o tamanho da resposta. */
    largura: number | null;
    /** Número impresso sobre a lacuna (1, 2, 3…), na ordem do exercício. */
    n: number;
    /** O texto exato entre `{{` e `}}`, para devolver à marcação sem perda. */
    fonte: string;
}

/** Um pedaço do texto analisado (literal, nota, equação, citação ou referência). */
export interface Pedaco extends MarcasInline {
    txt?: string;
    fn?: number;
    nota?: string;
    mat?: number;
    tex?: string;
    exibicao?: boolean;
    cit?: { chaves: string[]; online: boolean };
    ref?: string;
    eq?: boolean;
    lacuna?: Lacuna;
}

/** Uma palavra (a unidade de quebra do paginador). */
export interface Palavra extends Pedaco {
    espaco: string;
    espacoAntes: boolean;
}

/** Contador mutável de notas ou de equações. */
export interface Contador {
    prox: number;
}

/** Rótulo de referência cruzada (figura, tabela, equação…). */
export interface Rotulo {
    tipo?: string;
    numero?: string | number;
    nome?: string;
}

/** Contexto de render: dono do texto, modo literal e tabelas de resolução. */
export interface ContextoRender {
    origem?: { id?: string; campo?: string } | null;
    literal?: boolean;
    citacoes?: ReadonlyMap<string, Referencia> | null;
    /** Só no estilo Vancouver: chave da obra -> número da chamada. */
    numerosCitacao?: ReadonlyMap<string, number> | null;
    /** Qual sistema de chamada o perfil usa (ver `perfis/estilo-citacao.mts`). */
    estiloCitacao?: EstiloCitacao | null;
    rotulos?: ReadonlyMap<string, Rotulo> | null;
    /** Versão do professor: a lacuna mostra a resposta. No aluno ela sai em branco. */
    gabarito?: boolean;
}

/**
 * data-* que ligam uma equação desenhada ao bloco que a contém. Sem isso o
 * editor de equação não saberia QUAL `$...$` foi clicado (o índice é a ordem
 * de varredura no campo, a mesma do parser e do `trocarMatematica`).
 */
function atributosMat(indice: number, origem: ContextoRender['origem']): string {
    if (!origem || !origem.id) return '';
    return ` data-id="${esc(origem.id)}" data-campo="${esc(origem.campo || COLUNA.TEXTO)}" data-mat="${indice}"`;
}

/**
 * Quebra o texto em "pedaços" com marcas, notas e equações.
 * @param texto
 * @param contador numeração contínua das notas (mutado)
 * @param contadorMat ordem das equações no CAMPO (mutado)
 */
export function analisar(
    texto: unknown,
    contador: Contador = { prox: 1 },
    contadorMat: Contador = { prox: 0 },
    contadorLacuna: Contador = { prox: 1 },
): { pedacos: Pedaco[]; temNota: boolean; temMat: boolean } {
    const fonte = String(texto ?? '');
    // A análise só depende do texto e de onde os três contadores começam; o que
    // ela faz com eles é avançá-los. Repaginar re-analisava todo bloco a cada render.
    const chave = `${contador.prox}|${contadorMat.prox}|${contadorLacuna.prox}|${fonte}`;
    const guardada = analisesGuardadas.get(chave);
    if (guardada) {
        contador.prox += guardada.dNotas;
        contadorMat.prox += guardada.dMat;
        contadorLacuna.prox += guardada.dLacunas;
        return { pedacos: [...guardada.pedacos], temNota: guardada.temNota, temMat: guardada.temMat };
    }
    const pedacos: Pedaco[] = [];
    contadorDeLacunas = contadorLacuna;
    const antes = { notas: contador.prox, mat: contadorMat.prox, lacunas: contadorLacuna.prox };
    varrer(fonte, {}, pedacos, contador, contadorMat, 0);
    const resultado = {
        pedacos,
        temNota: pedacos.some((p) => p.fn != null),
        temMat: pedacos.some((p) => p.mat != null),
    };
    if (fonte.length <= LIMITE_TEXTO_GUARDADO) {
        if (analisesGuardadas.size >= LIMITE_ANALISES) analisesGuardadas.delete(analisesGuardadas.keys().next().value as string);
        analisesGuardadas.set(chave, {
            pedacos: [...pedacos], temNota: resultado.temNota, temMat: resultado.temMat,
            dNotas: contador.prox - antes.notas, dMat: contadorMat.prox - antes.mat, dLacunas: contadorLacuna.prox - antes.lacunas,
        });
    }
    return resultado;
}

interface AnaliseGuardada {
    pedacos: Pedaco[]; temNota: boolean; temMat: boolean; dNotas: number; dMat: number; dLacunas: number;
}
const analisesGuardadas = new Map<string, AnaliseGuardada>();
const LIMITE_ANALISES = 4000;
const LIMITE_TEXTO_GUARDADO = 20000;

/** Numeração das lacunas da análise em curso (a análise é síncrona). */
let contadorDeLacunas: Contador = { prox: 1 };

/**
 * Lê o que há entre `{{` e `}}`. `resposta|letras`, `resposta|40` (mm) e as duas
 * juntas (`resposta|letras|40`). Vazio, com quebra de linha ou sem fechar: não é
 * lacuna e o texto segue como está.
 */
export function lerLacuna(fonte: string): Omit<Lacuna, 'n'> | null {
    if (!fonte.trim() || /[\n\r]/.test(fonte)) return null;
    const [resposta, ...opcoes] = fonte.split('|');
    if (!resposta.trim()) return null;
    let letras = false;
    let largura: number | null = null;
    for (const opcao of opcoes.map((o) => o.trim().toLowerCase())) {
        if (opcao === 'letras') letras = true;
        else if (/^\d+(\.\d+)?$/.test(opcao)) largura = Math.max(5, Math.min(170, Number(opcao)));
    }
    return { resposta: resposta.trim(), letras, largura, fonte };
}

/** Até que profundidade a marcação inline é re-escaneada (`**` dentro de `*`…). */
const LIMITE_DE_PROFUNDIDADE = 4;

/**
 * O que fazer com o MIOLO de um delimitador, conforme o tipo da marca.
 *
 * Três destinos possíveis: nota de rodapé, equação, ou um trecho que desce um
 * nível (ou vira texto, no limite de profundidade). Cada caso RETORNA em vez de
 * encadear `else if` — antes isso era uma cadeia de quatro ramos dentro do laço
 * de `varrer`, que já tem o seu próprio fluxo de `continue`/`break`.
 */
function emitirMiolo({ dentro, marca, marcas, saida, contador, contadorMat, prof }: {
    dentro: string;
    marca: Marca;
    marcas: MarcasInline;
    saida: Pedaco[];
    contador: Contador;
    contadorMat: Contador;
    prof: number;
}): void {
    if (marca.fn) {
        saida.push({ fn: contador.prox++, nota: dentro });
        return;
    }
    if (marca.mat) {
        // `$...$` vazio não conta: é assim que o parser e o `trocarMatematica`
        // ficam de acordo sobre qual equação é a de índice n.
        if (dentro.length) {
            saida.push({ mat: contadorMat.prox, tex: dentro.trim(), exibicao: !!marca.exibicao });
            contadorMat.prox += 1;
        }
        return;
    }
    if (prof < LIMITE_DE_PROFUNDIDADE) {
        varrer(dentro, { ...marcas, ...marca } as MarcasInline, saida, contador, contadorMat, prof + 1);
        return;
    }
    saida.push({ txt: dentro, ...marcas, ...marca } as Pedaco);
}

/** `\\fonte{id}{…}` e `\\tamanho{pt}{…}`: a tipografia de um trecho. */
const RE_TIPOGRAFIA = /^\\(fonte|tamanho)\{([a-z]+|[\d.]+)\}\{/;
function marcaDeTipografia([, comando, valor]: RegExpExecArray): MarcasInline | null {
    if (comando === 'fonte') return fonteInline(valor) ? { fonte: valor as FonteInlineId } : null;
    const tamanho = tamanhoInline(valor);
    return tamanho ? { tamanho } : null;
}

function varrer(
    txt: string,
    marcas: MarcasInline,
    saida: Pedaco[],
    contador: Contador,
    contadorMat: Contador,
    prof: number,
): void {
    let i = 0;
    let buffer = '';
    const despejar = (): void => {
        if (buffer) { saida.push({ txt: buffer, ...marcas }); buffer = ''; }
    };
    while (i < txt.length) {
        let casou = false;
        // Comando LaTeX (`\cite{}`, `\ref{}`): fica na marcação como está — o
        // `.tex` exportado leva o comando literal, que é o que o `abntex2cite` e o
        // `\ref` do LaTeX sabem resolver.
        if (txt[i] === '\\') {
            const alvo = txt.slice(i);
            const fonte = RE_TIPOGRAFIA.exec(alvo);
            const marca = fonte && marcaDeTipografia(fonte);
            if (fonte && marca && prof < LIMITE_DE_PROFUNDIDADE) {
                const inicio = fonte[0].length - 1;
                const fim = fecharChaves(alvo, inicio);
                if (fim >= inicio) {
                    despejar();
                    varrer(alvo.slice(inicio + 1, fim), { ...marcas, ...marca }, saida, contador, contadorMat, prof + 1);
                    i += fim + 1;
                    continue;
                }
            }
            const cite = RE_CITE_INI.exec(alvo);
            if (cite) {
                const chaves = cite[2].split(',').map((c) => c.trim()).filter(Boolean);
                if (chaves.length && !/^https?:\/\//iu.test(cite[2].trim())) {
                    despejar();
                    saida.push({ cit: { chaves, online: cite[1] === 'citeonline' } });
                } else {
                    buffer += cite[0];
                }
                i += cite[0].length;
                continue;
            }
            const ref = RE_REF_INI.exec(alvo);
            if (ref) {
                despejar();
                saida.push({ ref: ref[2].trim(), eq: ref[1] === 'eqref' });
                i += ref[0].length;
                continue;
            }
            // `\footnote{}` usa a mesma peça que `~nota~`; a chave é casada por
            // aninhamento, porque a nota pode conter `\cite{}`/`$...$` dentro.
            if (alvo.startsWith(CMD_FOOTNOTE + '{')) {
                const fim = fecharChaves(alvo, CMD_FOOTNOTE.length);
                if (fim > CMD_FOOTNOTE.length) {
                    despejar();
                    saida.push({ fn: contador.prox++, nota: alvo.slice(CMD_FOOTNOTE.length + 1, fim) });
                    i += fim + 1;
                    continue;
                }
            }
        }
        if (txt.startsWith('{{', i)) {
            const fim = txt.indexOf('}}', i + 2);
            const lacuna = fim > i + 2 ? lerLacuna(txt.slice(i + 2, fim)) : null;
            if (lacuna) {
                despejar();
                saida.push({ lacuna: { ...lacuna, n: contadorDeLacunas.prox++ } });
                i = fim + 2;
                continue;
            }
        }
        for (const [delim, marca] of DELIMITADORES) {
            if (!txt.startsWith(delim, i)) continue;
            let fim = txt.indexOf(delim, i + delim.length);
            // `***x***` e `**a *b***`: o itálico de dentro fecha antes do negrito.
            if (delim === '**' && fim > 0 && txt[fim + 2] === '*'
                && txt.slice(i + 2, fim).split('*').length % 2 === 0) fim += 1;
            // delim vazio ("****") ou sem par: trata como texto comum.
            if (fim <= i + delim.length) continue;
            const dentro = txt.slice(i + delim.length, fim);
            despejar();
            emitirMiolo({ dentro, marca, marcas, saida, contador, contadorMat, prof });
            i = fim + delim.length;
            casou = true;
            break;
        }
        if (!casou) { buffer += txt[i]; i += 1; }
    }
    despejar();
}

/** Texto de uma referência cruzada: "Figura 2", "Tabela 1", "(3)". */
function textoDaReferencia(rotulo: string, eq: boolean, rotulos: ReadonlyMap<string, Rotulo> | null | undefined): string {
    const alvo = rotulos?.get(rotulo);
    if (!alvo) return '??';                       // mesma promessa do LaTeX
    if (eq || alvo.tipo === TIPO_BLOCO.EQUACAO) return `(${alvo.numero})`;
    return `${alvo.nome} ${alvo.numero}`.trim();
}

/** Letras da resposta em caixinhas; o espaço entre palavras vira um vão. */
function caixinhas(resposta: string, mostrar: boolean): string {
    const palavrasDaResposta = resposta.normalize('NFC').toLocaleUpperCase('pt-BR').split(/\s+/).filter(Boolean);
    return palavrasDaResposta.map((palavra) => '<span class="lacuna-palavra">'
        + [...palavra].map((letra) => `<span class="lacuna-letra">${mostrar ? esc(letra) : ''}</span>`).join('')
        + '</span>').join('<span class="lacuna-vao"></span>');
}

/**
 * HTML de uma lacuna. `data-lacuna` guarda o texto exato, para o vaivém
 * DOM -> marcação devolver `{{...}}` sem perder a resposta (no aluno a resposta
 * não aparece na tela, mas continua no documento). `contenteditable=false`
 * faz a lacuna ser editada como uma peça só, como a equação.
 */
function htmlDaLacuna(l: Lacuna, gabarito: boolean): string {
    // Sem largura fixa, a lacuna mede a resposta (em caracteres, entre 7 e 41).
    const medida = l.largura != null ? `--largura-lacuna:${l.largura}mm`
        : `--tamanho:${Math.min(40, Math.max(6, l.resposta.length)) + 1}`;
    const numero = `<sup class="lacuna-n">${l.n}</sup>`;
    const miolo = l.letras
        ? caixinhas(l.resposta, gabarito)
        : `<span class="lacuna-texto">${gabarito ? esc(l.resposta) : ''}</span>`;
    return `<span class="lacuna${l.letras ? ' lacuna-em-letras' : ''}${gabarito ? ' lacuna-resolvida' : ''}"`
        + ` data-lacuna="${esc(l.fonte)}" contenteditable="false" style="${medida}">${numero}${miolo}</span>`;
}

/** HTML de um pedaço (sem os espaços — quem junta é `html`). */
function htmlDoPedaco(p: Pedaco, ctx: ContextoRender | null): string {
    const origem = ctx?.origem || null;
    // Citação e referência levam a FONTE num data-*: o vaivém DOM -> marcação
    // (`editar.js`) devolve o comando LaTeX, e não o texto que a tela mostrou.
    // Sem isso, digitar uma letra depois congelaria "(Silva, 2020)" no lugar de
    // `\cite{silva2020}` — e a referência deixaria de acompanhar a numeração.
    if (p.cit) {
        const chaves = p.cit.chaves.join(',');
        // Estilo numérico (Vancouver na UNIFESP, ABNT numerado na USP): a
        // chamada é o NÚMERO, não o autor. O `data-cite` continua guardando a
        // chave, então editar depois da folha devolve `\cite{chave}` e a
        // numeração acompanha.
        // Quem decide é o ESTILO do perfil, e não o mapa estar preenchido: o
        // mapa de números existe nos dois (sai da ordem de citação), mas no
        // autor-data quem manda na chamada é o sobrenome.
        const numeros = ctx?.numerosCitacao;
        const texto = chamadaEhNumerica(ctx?.estiloCitacao) && numeros?.size
            ? textoDaCitacaoNumerica(p.cit.chaves, numeros, ctx?.estiloCitacao === 'numerico-colchetes')
            : textoDaCitacaoMultipla(p.cit.chaves, p.cit.online, ctx?.citacoes);
        return `<span class="cit" data-cite="${esc(chaves)}"`
            + `${p.cit.online ? ' data-citeonline="1"' : ''} contenteditable="false">`
            + `${esc(texto)}</span>`;
    }
    if (p.ref != null) {
        return `<span class="ref" data-ref="${esc(p.ref)}"`
            + `${p.eq ? ' data-refeq="1"' : ''} contenteditable="false">`
            + `${esc(textoDaReferencia(p.ref, !!p.eq, ctx?.rotulos))}</span>`;
    }
    if (p.lacuna) return htmlDaLacuna(p.lacuna, !!ctx?.gabarito);
    if (p.fn != null) {
        return `<sup class="fnmark">${p.fn}</sup>`;
    }
    if (p.mat != null) {
        // `bloco: false`: dentro do parágrafo a equação é um `<span>` com display
        // de bloco quando é `$$...$$`. Um `<div>` dentro de `<p>` seria HTML
        // inválido e o navegador quebraria o parágrafo em dois.
        return htmlMatematica(p.tex ?? '', {
            exibicao: !!p.exibicao,
            bloco: false,
            atributos: atributosMat(p.mat, origem),
            numero: '',
        });
    }
    let s = esc(p.txt);
    // As tags são as mesmas que o `execCommand` do navegador produz e reconhece
    // (`<b>`, `<em>`, `<u>`, `<s>`): é isso que faz a barra de formato saber se o
    // trecho selecionado já está em negrito.
    if (p.mono) s = `<code>${s}</code>`;
    if (p.i)    s = `<em>${s}</em>`;
    if (p.b)    s = `<b>${s}</b>`;
    if (p.u)    s = `<u>${s}</u>`;
    if (p.s)    s = `<s>${s}</s>`;
    if (p.key)  s = `<span class="keyterm">${s}</span>`;
    if (p.fonte) s = `<span data-fonte-inline="${p.fonte}">${s}</span>`;
    if (p.tamanho) s = `<span data-tamanho-inline="${p.tamanho}" style="--tamanho-inline:${p.tamanho}pt">${s}</span>`;
    return s;
}

/**
 * Transforma a lista de pedaços numa lista de PALAVRAS (a unidade de quebra do
 * paginador). Cada palavra guarda de que lado tinha espaço, para o HTML
 * remontado não colar palavras.
 */
export function palavras(pedacos: Pedaco[]): Palavra[] {
    const itens: Palavra[] = [];
    let espaco = '';           // espaço EXATO que vinha antes da próxima palavra
    for (const p of pedacos) {
        // Nota e equação são atômicas: não se parte uma equação entre linhas por
        // causa de um espaço dentro do LaTeX.
        if (p.fn != null || p.mat != null || p.cit || p.ref != null || p.lacuna) {
            itens.push({ ...p, espaco, espacoAntes: !!espaco });
            espaco = '';
            continue;
        }
        const partes = String(p.txt ?? '').split(/(\s+)/);
        for (const parte of partes) {
            if (parte === '') continue;
            if (/^\s+$/.test(parte)) { espaco += parte; continue; }
            itens.push({ ...p, txt: parte, espaco, espacoAntes: !!espaco });
            espaco = '';
        }
    }
    return itens;
}

/** HTML de um intervalo de palavras (a base de `html`, e o que o paginador
 *  usa para remontar cada fatia). */
export function htmlDePalavras(
    itens: Palavra[],
    de = 0,
    ate: number = itens.length,
    ctx: ContextoRender | null = null,
): string {
    const literal = !!ctx?.literal;
    let out = '';
    for (let k = de; k < ate; k += 1) {
        const it = itens[k];
        // O espaço entre palavras é o do texto original; o marcador de nota fica
        // colado na palavra anterior (como o \footnote do TeX).
        // No modo literal o espaço exato volta (vários espaços, quebra de linha);
        // no modo TeX ele vira um espaço simples, que é o que o LaTeX faria.
        if (k > de) {
            if (literal) out += it.espaco || '';
            else if (it.espacoAntes) out += ' ';
        } else if (literal && de === 0) {
            // Começo do parágrafo no modo literal: o espaço da frente é a
            // indentação que o usuário digitou. Numa sobra de quebra de página
            // (de > 0) ele não volta, porque no alto da página não haveria o que
            // indentar — é o mesmo que o TeX faz com a cola do começo da página.
            out += it.espaco || '';
        }
        out += htmlDoPedaco(it, ctx);
    }
    return out;
}

/**
 * HTML dos pedaços inteiros (títulos, notas, legendas, itens de lista).
 * @param ctx { origem, literal, citacoes, rotulos } — o contexto de render: quem
 *   é o dono do texto (para as equações clicáveis), se o modo é literal, e as
 *   tabelas para resolver `\cite{}` e `\ref{}`.
 */
export function html(pedacos: Pedaco[], ctx: ContextoRender | null = null): string {
    return htmlDePalavras(palavras(pedacos), 0, undefined, ctx);
}

/** Tira a tipografia de trecho e deixa o texto; `so` limita a um dos comandos. */
export function semTipografia(txt: string, so?: 'fonte' | 'tamanho', profundidade = 0): string {
    if (profundidade >= LIMITE_DE_PROFUNDIDADE) return txt;
    let saida = '';
    for (let i = 0; i < txt.length;) {
        const fonte = txt[i] === '\\' ? RE_TIPOGRAFIA.exec(txt.slice(i)) : null;
        if (fonte && (!so || fonte[1] === so) && marcaDeTipografia(fonte)) {
            const inicio = i + fonte[0].length - 1;
            const fim = fecharChaves(txt, inicio);
            if (fim >= inicio) {
                saida += semTipografia(txt.slice(inicio + 1, fim), so, profundidade + 1);
                i = fim + 1;
                continue;
            }
        }
        saida += txt[i++];
    }
    return saida;
}

/** Texto puro, para rótulos de lista/paleta (sem marcação). */
const textosSimples = new Map<string, string>();

export function textoSimples(marcado: unknown): string {
    const fonte = String(marcado ?? '');
    const guardado = textosSimples.get(fonte);
    if (guardado !== undefined) return guardado;
    const simples = textoSimplesSemGuarda(fonte);
    if (fonte.length <= 20000) {
        if (textosSimples.size >= 4000) textosSimples.delete(textosSimples.keys().next().value as string);
        textosSimples.set(fonte, simples);
    }
    return simples;
}

function textoSimplesSemGuarda(marcado: unknown): string {
    return semTipografia(String(marcado ?? '')).replace(/\s+/g, ' ')
        .replace(/\*\*(.+?)\*\*/g, '$1')
        .replace(/==(.+?)==/g, '$1')
        .replace(/__(.+?)__/g, '$1')
        .replace(/~~(.+?)~~/g, '$1')
        .replace(/`(.+?)`/g, '$1')
        .replace(/\*(.+?)\*/g, '$1')
        .replace(/~(.+?)~/g, '[$1]')
        .replace(/\$\$([^$]+?)\$\$/g, '$1')
        .replace(/\$([^$\n]+?)\$/g, '$1')
        .replace(/\\(?:citeonline|cite)\{([^}]*)\}/g, '($1)')
        .replace(/\\(?:eqref|ref)\{([^}]*)\}/g, '[$1]')
        .replace(/\\footnote\{([^}]*)\}/g, '[$1]')
        .replace(/\{\{[^}\n]+\}\}/g, '[…]');
}

/**
 * Escapa o que o LaTeX trataria como comando. O texto da folha é prosa: um `%`
 * ou um `&` solto quebraria a compilação. O que é LaTeX de verdade entra pelos
 * comandos que o editor conhece (`$...$`, `\\cite{}`, `\\ref{}`), que passam
 * intactos.
 */
export function escaparLaTeX(texto: unknown): string {
    return String(texto ?? '').replace(/[\\{}$&#%_^~]/g, (c) => (
        { '\\': '\\textbackslash{}', '{': '\\{', '}': '\\}',
          '$': '\\$', '&': '\\&', '#': '\\#', '%': '\\%',
          '_': '\\_', '^': '\\textasciicircum{}', '~': '\\textasciitilde{}' }[c] ?? c
    ));
}

/** Um renderizador de texto literal para TeX (o padrão é `escaparLaTeX`). */
export type RenderizadorTexto = (texto: string, escapar: (t: unknown) => string) => string;

/**
 * Opções do `.tex`: `gabarito` diz se a resposta da lacuna aparece (professor)
 * ou fica em branco (aluno). O padrão é professor, como no render HTML
 * (`ctx.gabarito !== false`).
 */
export interface OpcoesLaTeX {
    gabarito?: boolean;
}

/**
 * Converte a marcação inline no LaTeX equivalente.
 *
 * Existe porque o `.tex` exportado NÃO pode levar `**negrito**`: em LaTeX isso
 * são dois asteriscos literais. Cada marca vira o comando do `.cls`:
 * `**` -> `\\textbf`, `*` -> `\\emph`, `__` -> `\\uline`, `~~` -> `\\sout`,
 * `==` -> `\\keyterm`, crase -> `\\texttt`, `~nota~` -> `\\footnote`.
 * Citação, referência cruzada e equação passam como estão: já são LaTeX.
 *
 * ATENÇÃO: comando que não for tratado aqui some do .tex — o `p.txt` do
 * marcador é undefined. Já aconteceu com `\\cite` dentro do crédito.
 * `renderizarTexto` transforma só os trechos literais; a tabela o usa para
 * inserir pontos de quebra em palavras longas, inclusive dentro de negrito.
 */
export function paraLaTeX(
    marcado: unknown,
    renderizarTexto: RenderizadorTexto = escaparLaTeX,
    opcoes: OpcoesLaTeX = {},
): string {
    // Também é usada como callback de Array.map, que passa o índice no segundo
    // argumento. Só uma função explícita substitui a conversão padrão.
    if (typeof renderizarTexto !== 'function') renderizarTexto = escaparLaTeX;
    const gabarito = opcoes?.gabarito !== false;
    const { pedacos } = analisar(marcado, { prox: 1 }, { prox: 0 });
    return pedacos.map((p) => {
        if (p.fn != null) return `\\footnote{${paraLaTeX(p.nota, renderizarTexto, opcoes)}}`;
        if (p.mat != null) return p.exibicao ? `\\[ ${p.tex ?? ''} \\]` : `$${p.tex ?? ''}$`;
        if (p.cit) {
            const comando = p.cit.online ? 'citeonline' : 'cite';
            return `\\${comando}{${p.cit.chaves.join(',')}}`;
        }
        if (p.ref != null) return `\\${p.eq ? 'eqref' : 'ref'}{${p.ref}}`;
        // A lacuna vira macro do pacote `atividade-lacunas.sty`: o aluno recebe
        // o interruptor `\mtoGabaritoNao` (traço vazio / letras em branco) e o
        // professor usa o padrão do pacote (resposta em `gabaritocor`).
        if (p.lacuna) {
            const resposta = escaparLaTeX(p.lacuna.resposta);
            const comando = p.lacuna.letras
                ? `\\mtoLacunaLetras{${resposta}}{${p.lacuna.n}}`
                : `\\mtoLacuna{${resposta}}{${p.lacuna.n}}{${p.lacuna.largura ?? 30}mm}`;
            return gabarito ? comando : `{\\mtoGabaritoNao${comando}}`;
        }
        let t = renderizarTexto(p.txt ?? '', escaparLaTeX);
        if (p.mono) t = `\\texttt{${t}}`;
        if (p.i)    t = `\\emph{${t}}`;
        if (p.b)    t = `\\textbf{${t}}`;
        if (p.u)    t = `\\uline{${t}}`;
        if (p.s)    t = `\\sout{${t}}`;
        if (p.key)  t = `\\keyterm{${t}}`;
        if (p.fonte) t = fonteInlineParaTeX(p.fonte, t);
        if (p.tamanho) t = tamanhoInlineParaTeX(p.tamanho, t);
        return t;
    }).join('');
}

/**
 * Divide um texto em parágrafos: linha em branco separa (como o \par do TeX);
 * uma quebra simples vira espaço.
 */
export function paragrafos(texto: unknown, literal = false): string[] {
    const bruto = String(texto ?? '');
    if (!bruto.trim()) return [];
    // Modo literal: o texto é UM parágrafo, com os espaços e as quebras de linha
    // exatamente onde foram digitados (o CSS usa `white-space: pre-wrap`).
    if (literal) return [bruto];
    const partes = bruto
        .split(/\n\s*\n/)
        .map((p) => p.replace(/\s*\n\s*/g, ' ').trim());
    // O último pedaço vazio FICA: é o parágrafo que o usuário abriu com Enter no
    // fim do texto. Os vazios do meio (impossíveis depois do split) saem.
    return partes.filter((p, i) => p.length > 0 || i === partes.length - 1);
}
