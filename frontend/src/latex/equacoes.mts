/** Ambientes de matemática em display → bloco de equação. */
import { avisar } from './tipos.mts';
import type { Contexto, DadosEquacao } from './tipos.mts';
import { extrairComando } from './leitura.mts';
import type { Ambiente } from './leitura.mts';
import { adaptarRotuloLatex } from './rotulo.mts';

/** Ambiente → ambiente interno que mantém o alinhamento dentro de uma equação única ('' = nenhum). */
const AMBIENTES: Record<string, string> = {
  equation: '', displaymath: '', math: '', align: 'aligned', alignat: 'aligned', flalign: 'aligned', eqnarray: 'aligned',
  gather: 'gathered', multline: 'gathered',
};

const nomeBase = (nome: string): string => nome.replace('*', '');

export const ehAmbienteDeEquacao = (nome: string): boolean => Object.hasOwn(AMBIENTES, nomeBase(nome));

/** Linha em branco dentro da matemática é erro no TeX. */
const semLinhasVazias = (latex: string): string => latex.replace(/\n(?:[^\S\n]*\n)+/gu, '\n').trim();

/** Guarda a primeira etiqueta e aponta as demais para ela: o bloco do editor tem um número só. */
export function unificarEtiquetas(etiquetas: readonly string[], ctx: Contexto): string {
  const [principal = '', ...outras] = etiquetas.map(adaptarRotuloLatex).filter(Boolean);
  for (const outra of outras) ctx.etiquetasEquivalentes.set(outra, principal);
  if (outras.length) {
    avisar(ctx, 'etiquetas_unificadas',
      `O bloco tinha mais de uma etiqueta; as referências a ${outras.join(', ')} apontam para “${principal}”.`);
  }
  return principal;
}

function extrairTodos(latex: string, comando: string): { valores: string[]; resto: string } {
  const valores: string[] = [];
  let resto = latex;
  for (let achado = extrairComando(resto, comando); achado; achado = extrairComando(resto, comando)) {
    valores.push(achado.argumentos[0]);
    resto = achado.resto;
  }
  return { valores, resto };
}

export function equacaoSemNumero(latex: string): DadosEquacao {
  return { tipo: 'equacao', latex: semLinhasVazias(latex), numerada: false, etiqueta: '' };
}

export function converterEquacao(ambiente: Ambiente, ctx: Contexto): DadosEquacao {
  const nome = nomeBase(ambiente.nome);
  const envolver = AMBIENTES[nome];
  const rotulos = extrairTodos(ambiente.opcoes ? `[${ambiente.opcoes}]${ambiente.corpo}` : ambiente.corpo, 'label');
  const tags = extrairTodos(rotulos.resto, 'tag');
  if (tags.valores.length) {
    avisar(ctx, 'equacao_com_tag', 'A numeração manual (\\tag) não é importada; a equação recebe o número automático.', tags.valores.join(', '));
  }

  const semNumero = /\\(?:nonumber|notag)(?![A-Za-z])/gu;
  const suprimidas = tags.resto.match(semNumero)?.length ?? 0;
  const linhas = tags.resto.split('\\\\').filter((linha) => linha.trim()).length;
  let latex = tags.resto.replace(semNumero, '').replace(/\\intertext\s*\{([^{}]*)\}/gu, '\\text{$1}\\\\');
  if (nome === 'alignat') latex = latex.replace(/^\s*\{\d+\}/u, '');
  if (nome === 'eqnarray') latex = latex.replace(/&([^&\\]*)&/gu, '&$1');
  latex = semLinhasVazias(latex);

  const etiqueta = unificarEtiquetas(rotulos.valores, ctx);
  const ambienteNumerado = !ambiente.nome.endsWith('*') && nome !== 'displaymath' && nome !== 'math';
  return {
    tipo: 'equacao', etiqueta,
    latex: envolver ? `\\begin{${envolver}}${latex}\\end{${envolver}}` : latex,
    numerada: !!etiqueta || (ambienteNumerado && suprimidas < linhas),
  };
}
