// filepath: web/src/bancada.mjs
// ============================================================================
// BANCADA — o estado da interface: tema e painéis laterais.
//
// Módulo PURO: não toca no DOM nem no localStorage. Recebe lixo e devolve
// estado válido, para o módulo de DOM (`bancada.js`) ficar só com a ligação —
// e para isto rodar no Node (ver bancada.test.mjs).
//
// O estado NÃO é do livro: tema e painel são da bancada, então não entram no
// `projeto.json` (ver PERSISTENCIA-CHECKLIST.md). Moram numa chave própria.
// ============================================================================

/** Valores de `data-tema` no `<html>`. */
export const TEMA = { CLARO: 'claro', ESCURO: 'escuro' };

/** Valores de `data-painel` no `<html>`. */
export const PAINEL = { ABERTO: 'aberto', RECOLHIDO: 'recolhido' };

/** Valores de `data-revista` no `<html>`. */
export const REVISTA = { SIM: 'sim', NAO: 'nao' };

/** Chave do `localStorage`. Versionada: mudou a forma, muda a chave. */
export const CHAVE_BANCADA = 'artbook-bancada-v1';

export const BANCADA_PADRAO = Object.freeze({
  tema: TEMA.CLARO,        // Editorial claro é o padrão
  painel: PAINEL.ABERTO,
  painelEsq: PAINEL.ABERTO,
  // Revista desligada: o padrão é a grade simétrica, igual ao .cls.
  revista: REVISTA.NAO,
});

/** Só os valores conhecidos passam; qualquer outra coisa volta ao padrão. */
function umDe(valor, permitidos, padrao) {
  return Object.values(permitidos).includes(valor) ? valor : padrao;
}

/**
 * Estado válido a partir de qualquer entrada: objeto, `null`, string de JSON
 * quebrada ou um valor de outra versão.
 */
export function normalizarBancada(bruto) {
  const objeto = typeof bruto === 'string' ? tentarJson(bruto) : bruto;
  if (!objeto || typeof objeto !== 'object') return { ...BANCADA_PADRAO };
  return {
    tema: umDe(objeto.tema, TEMA, BANCADA_PADRAO.tema),
    painel: umDe(objeto.painel, PAINEL, BANCADA_PADRAO.painel),
    painelEsq: umDe(objeto.painelEsq, PAINEL, BANCADA_PADRAO.painelEsq),
    revista: umDe(objeto.revista, REVISTA, BANCADA_PADRAO.revista),
  };
}

function tentarJson(texto) {
  try {
    return JSON.parse(texto);
  } catch {
    return null;
  }
}

/** O outro tema. Não muta a entrada. */
export function alternarTema(estado) {
  return {
    ...estado,
    tema: estado.tema === TEMA.ESCURO ? TEMA.CLARO : TEMA.ESCURO,
  };
}

/** O painel direito aberto ou recolhido. Não muta a entrada. */
export function alternarPainel(estado) {
  return {
    ...estado,
    painel: estado.painel === PAINEL.RECOLHIDO ? PAINEL.ABERTO : PAINEL.RECOLHIDO,
  };
}

/** O painel está recolhido? Atalho para não repetir a comparação na tela. */
export function painelRecolhido(estado) {
  return estado.painel === PAINEL.RECOLHIDO;
}

/** O painel esquerdo alterna sem alterar o estado do painel direito. */
export function alternarPainelEsq(estado) {
  return {
    ...estado,
    painelEsq: estado.painelEsq === PAINEL.RECOLHIDO ? PAINEL.ABERTO : PAINEL.RECOLHIDO,
  };
}

export function painelEsqRecolhido(estado) {
  return estado.painelEsq === PAINEL.RECOLHIDO;
}

/** Modo revista ligado/desligado. Não muta a entrada. */
export function alternarRevista(estado) {
  return {
    ...estado,
    revista: estado.revista === REVISTA.SIM ? REVISTA.NAO : REVISTA.SIM,
  };
}

/** O modo revista está ligado? */
export function revistaLigada(estado) {
  return estado.revista === REVISTA.SIM;
}

/** O tema escuro está ligado? */
export function temaEscuro(estado) {
  return estado.tema === TEMA.ESCURO;
}

/** Rótulo do botão de tema: ele diz para onde o clique LEVA. */
export function rotuloDoTema(estado) {
  return temaEscuro(estado) ? 'claro' : 'escuro';
}

/** Atributos que o `<html>` recebe para tema, painéis e revista. */
export function atributosDaBancada(estado) {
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
export function letraDoBloco(rotulo) {
  const texto = String(rotulo ?? '').trim();
  return texto ? [...texto][0].toUpperCase() : '';
}

Object.freeze(TEMA);
Object.freeze(PAINEL);
Object.freeze(REVISTA);
