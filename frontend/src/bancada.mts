// filepath: web/src/bancada.mjs
// ============================================================================
// BANCADA — o estado da interface: tema, painéis laterais e a largura do
// painel esquerdo (arrastável até 25% do espaço horizontal).
//
// Módulo PURO: não toca no DOM nem no localStorage. Recebe lixo e devolve
// estado válido, para o módulo de DOM (`bancada.js`) ficar só com a ligação —
// e para isto rodar no Node (ver bancada.test.mjs).
//
// O estado NÃO é do livro: tema e painel são da bancada, então não entram no
// `projeto.ndjson` (ver PERSISTENCIA-CHECKLIST.md). Moram numa chave própria.
// ============================================================================

/** Valores de `data-tema` no `<html>`. */
export const TEMA = Object.freeze({ CLARO: 'claro', ESCURO: 'escuro' } as const);

/** Valores de `data-painel` no `<html>`. */
export const PAINEL = Object.freeze({ ABERTO: 'aberto', RECOLHIDO: 'recolhido' } as const);

/** Valores de `data-revista` no `<html>`. */
export const REVISTA = Object.freeze({ SIM: 'sim', NAO: 'nao' } as const);

/** Chave do `localStorage`. Versionada: mudou a forma, muda a chave. */
export const CHAVE_BANCADA = 'artbook-bancada-v1';

/* --- REDIMENSIONAMENTO DO PAINEL ESQUERDO --------------------------------
   O painel esquerdo (Estrutura / Inserir / Inspetor) é arrastável pela borda.
   Estes três números são a regra inteira; o módulo de DOM
   (`bancada.js`/`bancada.ts`) só mede a bancada e chama a função pura. */

/** Largura padrão do painel, em px — a mesma de `--ui-painel-esq`. */
export const LARGURA_ESQ_PADRAO = 280;

/** Menor largura utilizável: abaixo disto os campos não caberiam. */
export const LARGURA_ESQ_MIN = 232;

/**
 * Teto do arrasto: 25% do espaço horizontal da bancada. É o que o usuário pediu
 * como limite — a folha nunca perde mais de um quarto da largura para o menu.
 */
export const LARGURA_ESQ_FRACAO_MAX = 0.25;

export type Tema = (typeof TEMA)[keyof typeof TEMA];
export type Painel = (typeof PAINEL)[keyof typeof PAINEL];
export type Revista = (typeof REVISTA)[keyof typeof REVISTA];

/** O estado da bancada, já saneado. */
export interface EstadoBancada {
  tema: Tema;
  painel: Painel;
  painelEsq: Painel;
  /** Largura do painel esquerdo em px (a chave só grava; o teto é ao vivo). */
  larguraEsq: number;
  revista: Revista;
}

export const BANCADA_PADRAO: EstadoBancada = Object.freeze({
  tema: TEMA.CLARO,        // Editorial claro é o padrão
  painel: PAINEL.ABERTO,
  painelEsq: PAINEL.ABERTO,
  larguraEsq: LARGURA_ESQ_PADRAO,
  // Revista desligada: o padrão é a grade simétrica, igual ao .cls.
  revista: REVISTA.NAO,
});

/** Só os valores conhecidos passam; qualquer outra coisa volta ao padrão. */
function umDe<T extends string>(valor: unknown, permitidos: Readonly<Record<string, T>>, padrao: T): T {
  return Object.values(permitidos).find((v) => v === valor) ?? padrao;
}

/**
 * Estado válido a partir de qualquer entrada: objeto, `null`, string de JSON
 * quebrada ou um valor de outra versão.
 */
export function normalizarBancada(bruto: unknown): EstadoBancada {
  const objeto = typeof bruto === 'string' ? tentarJson(bruto) : bruto;
  if (!objeto || typeof objeto !== 'object') return { ...BANCADA_PADRAO };
  const registro = objeto as Record<string, unknown>;
  return {
    tema: umDe(registro.tema, TEMA, BANCADA_PADRAO.tema),
    painel: umDe(registro.painel, PAINEL, BANCADA_PADRAO.painel),
    painelEsq: umDe(registro.painelEsq, PAINEL, BANCADA_PADRAO.painelEsq),
    larguraEsq: larguraValida(registro.larguraEsq),
    revista: umDe(registro.revista, REVISTA, BANCADA_PADRAO.revista),
  };
}

/**
 * Largura salva, ou o padrão. O teto NÃO é aplicado aqui: ele depende da
 * bancada de agora (25% da largura disponível), que só o DOM conhece — quem
 * desenha chama `redimensionarPainelEsq`, que prende ao teto vivo.
 *
 * Só número finito e positivo passa: `Number('')`, `Number([])` e `Number(null)`
 * são 0, e um painel de 0px seria pior que o padrão.
 */
function larguraValida(valor: unknown): number {
  return typeof valor === 'number' && Number.isFinite(valor) && valor > 0
    ? valor
    : LARGURA_ESQ_PADRAO;
}

/** Os limites do arrasto para uma bancada de `espaco` px de largura. */
export function limitesPainelEsq(espaco: number): { min: number; max: number } {
  const largura = Number.isFinite(espaco) && espaco > 0 ? espaco : 0;
  const max = Math.floor(largura * LARGURA_ESQ_FRACAO_MAX);
  // Numa bancada estreita o teto pode cair abaixo do mínimo: aí o mínimo cede,
  // senão o painel ficaria maior que o próprio limite (regra invertida).
  return { min: Math.min(LARGURA_ESQ_MIN, max), max };
}

/**
 * Nova largura do painel esquerdo, presa entre o mínimo e 25% da bancada.
 * Não muta a entrada. `espaco` é a largura disponível para a bancada inteira
 * (painel + folha), não a da janela: é o que o usuário vê dividido.
 */
export function redimensionarPainelEsq(estado: EstadoBancada, largura: number, espaco: number): EstadoBancada {
  const { min, max } = limitesPainelEsq(espaco);
  const pedida = Number.isFinite(largura) ? largura : LARGURA_ESQ_PADRAO;
  return { ...estado, larguraEsq: Math.round(Math.min(Math.max(pedida, min), max)) };
}

function tentarJson(texto: string): unknown {
  try {
    return JSON.parse(texto);
  } catch {
    return null;
  }
}

/** O outro tema. Não muta a entrada. */
export function alternarTema(estado: EstadoBancada): EstadoBancada {
  return {
    ...estado,
    tema: estado.tema === TEMA.ESCURO ? TEMA.CLARO : TEMA.ESCURO,
  };
}

/** O painel direito aberto ou recolhido. Não muta a entrada. */
export function alternarPainel(estado: EstadoBancada): EstadoBancada {
  return {
    ...estado,
    painel: estado.painel === PAINEL.RECOLHIDO ? PAINEL.ABERTO : PAINEL.RECOLHIDO,
  };
}

/** O painel está recolhido? Atalho para não repetir a comparação na tela. */
export function painelRecolhido(estado: EstadoBancada): boolean {
  return estado.painel === PAINEL.RECOLHIDO;
}

/** O painel esquerdo alterna sem alterar o estado do painel direito. */
export function alternarPainelEsq(estado: EstadoBancada): EstadoBancada {
  return {
    ...estado,
    painelEsq: estado.painelEsq === PAINEL.RECOLHIDO ? PAINEL.ABERTO : PAINEL.RECOLHIDO,
  };
}

export function painelEsqRecolhido(estado: EstadoBancada): boolean {
  return estado.painelEsq === PAINEL.RECOLHIDO;
}

/** Modo revista ligado/desligado. Não muta a entrada. */
export function alternarRevista(estado: EstadoBancada): EstadoBancada {
  return {
    ...estado,
    revista: estado.revista === REVISTA.SIM ? REVISTA.NAO : REVISTA.SIM,
  };
}

/** O modo revista está ligado? */
export function revistaLigada(estado: EstadoBancada): boolean {
  return estado.revista === REVISTA.SIM;
}

/** O tema escuro está ligado? */
export function temaEscuro(estado: EstadoBancada): boolean {
  return estado.tema === TEMA.ESCURO;
}

/** Rótulo do botão de tema: ele diz para onde o clique LEVA. */
export function rotuloDoTema(estado: EstadoBancada): Tema {
  return temaEscuro(estado) ? TEMA.CLARO : TEMA.ESCURO;
}

/** Atributos que o `<html>` recebe para tema, painéis e revista. */
export function atributosDaBancada(estado: EstadoBancada): {
  'data-tema': Tema;
  'data-painel': Painel;
  'data-painel-esq': Painel;
  'data-revista': Revista;
} {
  return {
    'data-tema': estado.tema,
    'data-painel': estado.painel,
    'data-painel-esq': estado.painelEsq,
    'data-revista': estado.revista,
  };
}

/**
 * Letra do bloco para a marca do trilho ("Código" -> "C").
 * Vazio quando não há rótulo, para o trilho não mentir.
 *
 * Indexa por PONTO DE CÓDIGO (`[...texto]`), não por unidade UTF-16: com
 * `texto[0]`, um caractere fora do BMP devolvia meio par substituto —
 * `letraDoBloco('🔬 Laboratório')` dava `'\ud83d'`, que o navegador desenha
 * como �. Limite que fica: uma sequência de grafemas (bandeira, emoji com ZWJ)
 * ainda cede só o primeiro ponto de código.
 */
export function letraDoBloco(rotulo: unknown): string {
  const texto = String(rotulo ?? '').trim();
  return texto ? [...texto][0].toUpperCase() : '';
}

