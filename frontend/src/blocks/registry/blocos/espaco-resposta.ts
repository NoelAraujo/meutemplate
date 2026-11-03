// filepath: web/src/blocks/registry/blocos/espaco-resposta.ts
import { paragrafos, textoSimples, paraLaTeX } from '../../../inline.ts';
import { COLUNA, TIPO_CAMPO, TIPO_BLOCO } from '../../../constants.ts';
import { attr, comMarcas, editavel, esc } from '../comum.ts';
import type { DefinicaoBloco } from '../comum.ts';
import { defaultsDoTipo } from '../../catalogo.mts';
import { gabaritoImpresso, materialDoDocumento, type Material } from '../../../material.mts';

/**
 * ESPAÇO PARA RESPOSTA — as atividades são resolvidas NO PAPEL.
 *
 * O bloco reserva linhas pautadas para o aluno escrever à mão na folha
 * impressa. Não é campo de resposta do site: não há nada para digitar aqui, e
 * o paginador mede a altura exata (linhas x 9 mm) como a de qualquer bloco.
 *
 * A altura NÃO pode ser cortada no meio: `fatiar: null` mantém o espaço
 * inteiro, e o paginador o leva para a folha seguinte quando não couber.
 *
 * O GABARITO (`resposta`) é o único texto dentro do espaço: é do professor, e
 * não do aluno. Quem decide se ele aparece é `material.mts`. A altura é a mesma
 * com e sem gabarito, para as duas versões terem o mesmo layout; só um gabarito
 * maior que o espaço faz a caixa crescer, porque cortar a resposta seria pior.
 */

/** Quantidade de linhas pedida no bloco, entre 1 e 30 (o padrão é 6). */
export function linhasDaResposta(dados: Record<string, unknown> | undefined): number {
  const bruto = Number.parseInt(String(dados?.linhas ?? ''), 10);
  if (!Number.isFinite(bruto)) return 6;
  return Math.max(1, Math.min(30, bruto));
}

export type EstiloResposta = 'linhas' | 'quadriculado' | 'caixa';

export function estiloDaResposta(dados: Record<string, unknown> | undefined): EstiloResposta {
  const estilo = dados?.estilo;
  return estilo === 'quadriculado' || estilo === 'caixa' ? estilo : 'linhas';
}

/** Linhas em SVG vetorial para sobreviver à impressão com fundos desativados. */
function svgResposta(linhas: number, estilo: EstiloResposta, colunas: number): string {
  if (estilo === 'caixa') return '';
  const horizontais = estilo === 'linhas'
    ? Array.from({ length: linhas }, (_, i) => `M0 ${((i + 1) * 100 / linhas).toFixed(3)}H100`)
    : Array.from({ length: Math.ceil(linhas * 9 / 5) + 1 }, (_, i) => `M0 ${(i * 5 / (linhas * 9) * 100).toFixed(3)}H100`);
  const verticais = estilo === 'quadriculado'
    ? Array.from({ length: colunas + 1 }, (_, i) => `M${(i * 100 / colunas).toFixed(3)} 0V100`)
    : [];
  return `<svg class="pauta-svg" aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none">`
    + `<path d="${[...horizontais, ...verticais].join(' ')}"></path></svg>`;
}

function textoDoGabarito(dados: Record<string, unknown> | undefined): string {
  return String(dados?.resposta ?? '').trim();
}

/**
 * O gabarito no LaTeX. Fora da versão ele continua no `.tex`, como comentário:
 * a exportação não apaga conteúdo. É `%` e não `comment` porque o bloco inteiro
 * pode já estar dentro de um `comment`, que não aninha.
 */
function gabaritoEmLaTeX(texto: string, material: Material | undefined): { dentro: string; fora: string } {
  if (!texto) return { dentro: '', fora: '' };
  if (material && !gabaritoImpresso(material)) {
    const linhas = texto.split('\n').map((linha) => `% ${linha}`).join('\n');
    return { dentro: '', fora: `% Gabarito, fora desta versão:\n${linhas}\n` };
  }
  return { dentro: paragrafos(texto).map((p) => paraLaTeX(p)).join('\\par '), fora: '' };
}

export const espacoResposta: DefinicaoBloco = {
  categoria: 'exercicios',
  label: 'Espaço para resposta',
  fields: [
    { key: 'rotulo', label: 'Rótulo', tipo: TIPO_CAMPO.TEXTO, inline: true },
    { key: 'linhas', label: 'Linhas/quadros (1 a 30)', tipo: TIPO_CAMPO.TEXTO },
    { key: 'estilo', label: 'Aparência do espaço', tipo: TIPO_CAMPO.ESCOLHA,
      opcoes: [['linhas', 'Linhas pautadas'], ['quadriculado', 'Quadriculado'], ['caixa', 'Caixa em branco']] },
    { key: 'resposta', label: 'Gabarito dentro do espaço (some na versão do aluno)', tipo: TIPO_CAMPO.AREA, inline: true },
  ],
  defaults: defaultsDoTipo(TIPO_BLOCO.ESPACO_RESPOSTA),
  colunaPadrao: COLUNA.TEXTO,
  espacos: { antes: 4, depois: 4 },
  fatias: (b, ctx) => {
    const linhas = linhasDaResposta(b.dados);
    const rotulo = String(b.dados?.rotulo ?? '').trim();
    const estilo = estiloDaResposta(b.dados);
    const material = materialDoDocumento(ctx?.documento?.metadadosAcademicos);
    const layoutFolha = ctx?.documento?.estilo?.id === 'artbook' && material.somenteExercicios
      ? material.layout : '';
    const colunasGrade = layoutFolha === 'uma-coluna' ? 36 : layoutFolha === 'duas-colunas' ? 17 : 27;
    const gabarito = gabaritoImpresso(material) ? textoDoGabarito(b.dados) : '';
    const htmlGabarito = gabarito
      ? `<div class="gabarito"${editavel(b, 'resposta')}>`
        + paragrafos(gabarito, !!ctx?.literal).map((p) => `<p>${comMarcas({ texto: p, ctx: ctx ?? {}, bloco: b, campo: 'resposta' })}</p>`).join('')
        + '</div>'
      : '';
    return [{
      tipo: TIPO_BLOCO.ESPACO_RESPOSTA, id: b.id, nome: 'Espaço para resposta',
      campoNota: 'rotulo',
      html: `<div class="espaco-resposta"${attr(b, espacoResposta)} data-estilo="${estilo}" style="--linhas-resposta:${linhas}">`
        + (rotulo ? `<div class="rotulo"${editavel(b, 'rotulo')}>${esc(rotulo)}</div>` : '')
        + `<div class="linhas">${svgResposta(linhas, estilo, colunasGrade)}${htmlGabarito}</div></div>`,
      notas: [], fatiar: null,
    }];
  },
  toTeX: (b, ctx) => {
    const { dentro, fora } = gabaritoEmLaTeX(textoDoGabarito(b.dados), (ctx as { material?: Material } | undefined)?.material);
    const linhas = linhasDaResposta(b.dados);
    const rotulo = String(b.dados?.rotulo ?? '').trim();
    const estilo = estiloDaResposta(b.dados);
    // `\rule` e `\vspace` são LaTeX puro: o pacote de qualquer perfil compila
    // sem depender de macro nova na classe.
    const altura = `${linhas * 9}mm`;
    let espaco: string;
    if (estilo === 'caixa') {
      // O `\\strut` dá largura à caixa vazia (sem ele o `\\parbox` sai estreito) e a mesma
      // primeira linha com e sem gabarito.
      espaco = `\\noindent\\fbox{\\parbox[t][${altura}][t]{.98\\linewidth}{\\small\\strut ${dentro}}}\\par`;
    } else if (estilo === 'quadriculado') {
      const colunas = 20;
      const especificacao = `@{\\extracolsep{\\fill}}${'|c'.repeat(colunas)}|`;
      const linha = `\\rule{0pt}{9mm}${' &'.repeat(colunas - 1)} \\\\ \\hline`;
      espaco = `\\noindent\\begin{tabular*}{\\linewidth}{${especificacao}}\\hline\n`
        + Array.from({ length: linhas }, () => linha).join('\n')
        + '\n\\end{tabular*}\\par';
    } else {
      const pauta = Array.from({ length: linhas },
        () => '\\vspace{6mm}\\noindent\\rule{\\linewidth}{0.4pt}\\par').join('\n');
      espaco = `\\vspace{3mm}\n${pauta}`;
    }
    // Nas linhas e no quadriculado, o gabarito é uma caixa de altura zero, e o espaço
    // é desenhado por cima dela. Guardar \\prevdepth mantém a entrelinha do que vem
    // depois: a altura é a mesma com ou sem resposta.
    const sobreposto = dentro && estilo !== 'caixa'
      ? `\\par\\dimen0=\\prevdepth\\nointerlineskip\\vbox to 0pt{\\hsize=\\linewidth\\parindent=0pt\\small ${dentro}\\vss}\\prevdepth=\\dimen0\\relax\n`
      : '';
    return `${fora}\\par\\noindent${rotulo ? `{\\small ${paraLaTeX(rotulo)}}\\par\n` : ''}${sobreposto}${espaco}`;
  },
  resumo: (b) => {
    const rotulo = textoSimples(b.dados?.rotulo || '') || 'Resposta';
    return `${rotulo} · ${linhasDaResposta(b.dados)} linha(s)`;
  },
};
