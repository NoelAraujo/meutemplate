// filepath: web/src/blocks/registry/blocos/espaco-resposta.ts
import { escaparLaTeX, paragrafos, textoSimples, paraLaTeX } from '../../../inline.ts';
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
 *
 * Os campos novos (rótulo flutuante, altura em mm, papel, campo ao lado e
 * caixa de desenho) são OPCIONAIS e não entram em `defaults`: projetos antigos
 * não os têm e continuam abrindo com o HTML de antes. A folha de atividade
 * futura pode impor `papel`; por ora ele só prevalece sobre `estilo`.
 */

/** Quantidade de linhas pedida no bloco, entre 1 e 30 (o padrão é 6). */
export function linhasDaResposta(dados: Record<string, unknown> | undefined): number {
  const bruto = Number.parseInt(String(dados?.linhas ?? ''), 10);
  if (!Number.isFinite(bruto)) return 6;
  return Math.max(1, Math.min(30, bruto));
}

export type EstiloResposta = 'linhas' | 'quadriculado' | 'caixa';

/** Papel imposto pela folha de atividade; `herdar` deixa `estilo` mandar. */
export type PapelResposta = 'herdar' | 'branco' | 'pautado' | 'quadriculado';

/** Aceita o booleano do inspetor e também textos de projetos/CLI antigos. */
function ligado(valor: unknown): boolean {
  return valor === true || valor === 'sim' || valor === 'true' || valor === 1 || valor === '1';
}

export function papelDaResposta(dados: Record<string, unknown> | undefined): PapelResposta {
  const papel = dados?.papel;
  return papel === 'branco' || papel === 'pautado' || papel === 'quadriculado' || papel === 'herdar'
    ? papel : 'herdar';
}

/**
 * A altura em mm, quando o campo existir e for numérico (10 a 250).
 * Ausente ou inválido devolve `null`, e o bloco volta à conta linhas × 9 mm.
 */
export function alturaDaResposta(dados: Record<string, unknown> | undefined): number | null {
  const bruto = dados?.alturaMm;
  if (bruto === undefined || bruto === null || String(bruto).trim() === '') return null;
  const numero = Number(String(bruto).trim().replace(',', '.'));
  if (!Number.isFinite(numero)) return null;
  return Math.max(10, Math.min(250, numero));
}

/** `lado` é um texto opcional; vazio (ou ausente) mantém uma caixa só. */
export function temLadoDaResposta(dados: Record<string, unknown> | undefined): boolean {
  const lado = dados?.lado;
  return lado === true || (typeof lado === 'string' && lado.trim() !== '');
}

export function estiloDaResposta(dados: Record<string, unknown> | undefined): EstiloResposta {
  // Desenho é caixa em branco de borda sólida, sem pauta, venha o papel que vier.
  if (ligado(dados?.desenho)) return 'caixa';
  // `papel` é sinônimo de `estilo` e prevalece quando não é "herdar".
  const papel = papelDaResposta(dados);
  if (papel === 'branco') return 'caixa';
  if (papel === 'pautado') return 'linhas';
  if (papel === 'quadriculado') return 'quadriculado';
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

function textoDoGabarito(dados: Record<string, unknown> | undefined, campo = 'resposta'): string {
  return String(dados?.[campo] ?? '').trim();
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
    { key: 'rotuloFlutuante', label: 'Rótulo flutuante sobre a borda', tipo: 'alternancia' },
    { key: 'alturaMm', label: 'Altura em mm (10 a 250; substitui linhas × 9 mm)', tipo: TIPO_CAMPO.TEXTO,
      dica: 'Deixe vazio para usar as linhas. Em mm, de 10 a 250.' },
    { key: 'papel', label: 'Papel do espaço', tipo: TIPO_CAMPO.ESCOLHA,
      opcoes: [['herdar', 'Herdar da aparência'], ['branco', 'Branco'], ['pautado', 'Pautado'], ['quadriculado', 'Quadriculado']],
      dica: 'Prevalece sobre a aparência quando diferente de "herdar".' },
    { key: 'lado', label: 'Segundo campo ao lado (preencha qualquer texto para ativar)', tipo: TIPO_CAMPO.TEXTO,
      dica: 'Preenchido, cria dois campos iguais lado a lado.' },
    { key: 'rotuloLado', label: 'Rótulo do campo ao lado', tipo: TIPO_CAMPO.TEXTO, inline: true },
    { key: 'respostaLado', label: 'Gabarito do campo ao lado (some na versão do aluno)', tipo: TIPO_CAMPO.AREA, inline: true },
    { key: 'desenho', label: 'Caixa de desenho (sem pauta, borda sólida)', tipo: 'alternancia' },
  ],
  defaults: defaultsDoTipo(TIPO_BLOCO.ESPACO_RESPOSTA),
  colunaPadrao: COLUNA.TEXTO,
  espacos: { antes: 4, depois: 4 },
  fatias: (b, ctx) => {
    const linhas = linhasDaResposta(b.dados);
    const rotulo = String(b.dados?.rotulo ?? '').trim();
    const rotuloLado = String(b.dados?.rotuloLado ?? '').trim();
    const estilo = estiloDaResposta(b.dados);
    const desenho = ligado(b.dados?.desenho);
    const rotuloFlutuante = ligado(b.dados?.rotuloFlutuante);
    const papelBruto = String(b.dados?.papel ?? '').trim();
    const lado = temLadoDaResposta(b.dados);
    // Desenho sem alturaMm cai no padrão 60 mm; alturaMm sempre vence linhas × 9.
    const altura = alturaDaResposta(b.dados) ?? (desenho ? 60 : null);
    const material = materialDoDocumento(ctx?.documento?.metadadosAcademicos);
    const layoutFolha = ctx?.documento?.estilo?.id === 'artbook' && material.somenteExercicios
      ? material.layout : '';
    const colunasGrade = layoutFolha === 'uma-coluna' ? 36 : layoutFolha === 'duas-colunas' ? 17 : 27;
    const gabaritoVisivel = gabaritoImpresso(material);
    const svg = svgResposta(linhas, estilo, colunasGrade);
    const htmlGabarito = (campo: string) => {
      const gabarito = gabaritoVisivel ? textoDoGabarito(b.dados, campo) : '';
      if (!gabarito) return '';
      return `<div class="gabarito"${editavel(b, campo)}>`
        + paragrafos(gabarito, !!ctx?.literal).map((p) => `<p>${comMarcas({ texto: p, ctx: ctx ?? {}, bloco: b, campo })}</p>`).join('')
        + '</div>';
    };
    const htmlRotulo = (texto: string, campo: string) => (texto
      ? `<div class="rotulo"${editavel(b, campo)}>${esc(texto)}</div>` : '');
    const conteudoCaixa = (textoRotulo: string, campoRotulo: string, campoResposta: string) =>
      htmlRotulo(textoRotulo, campoRotulo)
      + `<div class="linhas">${svg}${htmlGabarito(campoResposta)}</div>`;
    const estilos = `--linhas-resposta:${linhas}${altura == null ? '' : `;--altura-resposta:${altura}mm`}`;
    // Atributos novos só quando o campo está de fato preenchido: bloco antigo
    // sai byte a byte como antes.
    const extras = (papelBruto ? ` data-papel="${esc(papelBruto)}"` : '')
      + (rotuloFlutuante ? ' data-rotulo-flutuante="sim"' : '')
      + (desenho ? ' data-desenho="sim"' : '')
      + (altura == null ? '' : ' data-altura-fixa="sim"')
      + (lado ? ' data-lado="sim"' : '');
    const html = lado
      ? `<div class="espaco-resposta espaco-resposta-duplo"${attr(b, espacoResposta)} data-estilo="${estilo}"${extras} style="${estilos}">`
        + `<div class="espaco-resposta-caixa">${conteudoCaixa(rotulo, 'rotulo', 'resposta')}</div>`
        + `<div class="espaco-resposta-caixa">${conteudoCaixa(rotuloLado, 'rotuloLado', 'respostaLado')}</div>`
        + '</div>'
      : `<div class="espaco-resposta"${attr(b, espacoResposta)} data-estilo="${estilo}"${extras} style="${estilos}">`
        + conteudoCaixa(rotulo, 'rotulo', 'resposta') + '</div>';
    return [{
      tipo: TIPO_BLOCO.ESPACO_RESPOSTA, id: b.id, nome: 'Espaço para resposta',
      campoNota: 'rotulo',
      html,
      notas: [], fatiar: null,
    }];
  },
  toTeX: (b, ctx) => {
    const material = (ctx as { material?: Material } | undefined)?.material;
    const gabaritoVisivel = material ? gabaritoImpresso(material) : true;
    const { dentro, fora } = gabaritoEmLaTeX(textoDoGabarito(b.dados), material);
    const linhas = linhasDaResposta(b.dados);
    const rotulo = String(b.dados?.rotulo ?? '').trim();
    // Campos novos: quando nenhum deles está preenchido o bloco é ANTIGO e o
    // `.tex` tem de sair byte a byte como antes (o teste guarda a string).
    const desenho = ligado(b.dados?.desenho);
    const rotuloFlutuante = ligado(b.dados?.rotuloFlutuante);
    const lado = temLadoDaResposta(b.dados);
    const alturaNova = alturaDaResposta(b.dados);
    const papelNovo = papelDaResposta(b.dados) !== 'herdar';
    const temCamposNovos = desenho || rotuloFlutuante || lado || alturaNova !== null || papelNovo;
    if (!temCamposNovos) {
      // A fase antiga só conhece `estilo`: qualquer regra nova aqui mudaria o
      // `.tex` dos projetos que já existem.
      const estilo = estiloDaResposta({ estilo: b.dados?.estilo });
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
      // depois: a altura é a mesma com e sem resposta.
      const sobreposto = dentro && estilo !== 'caixa'
        ? `\\par\\dimen0=\\prevdepth\\nointerlineskip\\vbox to 0pt{\\hsize=\\linewidth\\parindent=0pt\\small ${dentro}\\vss}\\prevdepth=\\dimen0\\relax\n`
        : '';
      return `${fora}\\par\\noindent${rotulo ? `{\\small ${paraLaTeX(rotulo)}}\\par\n` : ''}${sobreposto}${espaco}`;
    }
    // Versão nova (campos opcionais): o pacote `atividade-lacunas.sty` desenha
    // a caixa com altura em mm, papel (pautado/quadriculado/branco), rótulo
    // flutuante, par lado a lado e desenho sem pauta.
    const estilo = estiloDaResposta(b.dados);
    const altura = alturaNova ?? (desenho ? 60 : linhas * 9);
    const flutuante = rotuloFlutuante ? 's' : 'n';
    const opcoesLaTeX = { gabarito: gabaritoVisivel };
    const rotuloTeX = (texto: string) => (texto ? paraLaTeX(texto, escaparLaTeX, opcoesLaTeX) : '');
    const lateral = lado
      ? gabaritoEmLaTeX(textoDoGabarito(b.dados, 'respostaLado'), material)
      : { dentro: '', fora: '' };
    const caixa = (largura: string, rotuloCaixa: string, gabaritoCaixa: string) =>
      `\\mtoRespostaCaixa{${largura}}{${altura}mm}{${linhas}}{${estilo}}{${flutuante}}`
      + `{${rotuloTeX(rotuloCaixa)}}{${gabaritoCaixa}}`;
    if (lado) {
      return `${fora}${lateral.fora}\\par\\noindent`
        + `${caixa('.48\\linewidth', rotulo, dentro)}\\hfill`
        + `${caixa('.48\\linewidth', String(b.dados?.rotuloLado ?? '').trim(), lateral.dentro)}`
        + '\\par\n';
    }
    return `${fora}\\par\\noindent${caixa('\\linewidth', rotulo, dentro)}\\par\n`;
  },
  resumo: (b) => {
    const rotulo = textoSimples(b.dados?.rotulo || '') || 'Resposta';
    return `${rotulo} · ${linhasDaResposta(b.dados)} linha(s)`;
  },
};
