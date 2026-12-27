// filepath: web/src/blocks/registry/blocos/figura.ts
import { escaparLaTeX, paragrafos, textoSimples, paraLaTeX } from '../../../inline.ts';
import { COLUNA, TIPO_CAMPO, TIPO_BLOCO } from '../../../constants.ts';
import { CAMPO_ETIQUETA, campoLarguraImagem, attr, attrEtiqueta, comMarcas, creditoDe, esc, normalizarEtiquetaLatex } from '../comum.ts';
import { fonteTeX, identificacaoAcima, identificacaoTeX, perfilAbnt } from '../legenda-tex.ts';
import { attrMedidas, larguraDaFigura, recorteDaFigura, opcoesDaImagem, legendaHTML, identificacaoIlustracaoUnipHTML, fonteIlustracaoUnipHTML, ehFonteAutoriaPropria } from '../desenho.ts';
import { perfilDoIta } from '../../figura-composta.mts';
import type { DefinicaoBloco } from '../comum.ts';
import { defaultsDoTipo } from '../../catalogo.mts';
import { gabaritoImpresso, type Material } from '../../../material.mts';

// --- \begin{sidefigure} + \sidecaption (l.368-389) ----------------------
export const figura: DefinicaoBloco = {
  categoria: 'ilustracao',
  label: 'Figura',
  fields: (b) => [
    { key: 'imagem', label: 'Imagem', tipo: 'arquivo', dica: 'escolha uma imagem do computador' },
    campoLarguraImagem('Largura do desenho (% da coluna)'),
    { key: 'legenda', label: 'Legenda', tipo: TIPO_CAMPO.AREA, inline: true },
    { key: 'credito', label: 'Crédito', tipo: TIPO_CAMPO.TEXTO,
      dica: 'aceita \\citeonline{chave} — ex.: Adaptado de \\citeonline{backus1978}. Vazio: sai sem crédito' },
    ...(ehFonteAutoriaPropria(creditoDe(b)) ? [{ key: 'anoFonte', label: 'Ano da fonte (autoria própria)', tipo: TIPO_CAMPO.TEXTO,
      dica: 'Preenchido automaticamente com o ano atual; pode ser alterado.' }] : []),
    CAMPO_ETIQUETA,
  ],
  defaults: defaultsDoTipo(TIPO_BLOCO.FIGURA),
  colunaPadrao: COLUNA.TEXTO,
  trocaColuna: true,
  espacos: { antes: 10, depois: 10 },
  precisaDepois: 4,          // \needspace{4\baselineskip} (l.384)
  fatias: (b, ctx) => {
    const rotulo = ctx.numeros?.get(b.id) || 'Figura';
    const img = String(b.dados?.imagem || '').trim();
    // A largura é um TETO (`max-width`), e não uma largura fixa: assim uma
    // imagem menor que a coluna não é esticada — o campo só diminui.
    const largura = larguraDaFigura(b.dados ?? {});
    const estilo = largura < 1 ? ` style="max-width:${(largura * 100).toFixed(4)}%"` : '';
    // O teto de largura mora só na moldura: repeti-lo na imagem o aplicava duas vezes
    // (70% de 70%) e a figura saía com metade do tamanho pedido.
    const recorte = recorteDaFigura(b.dados ?? {});
    const larguraPx = Number(b.dados?.imagemLargura) || 0;
    const alturaPx = Number(b.dados?.imagemAltura) || 0;
    // O recorte só se desenha com a proporção da imagem à mão: a caixa leva a
    // proporção da parte que sobra e a imagem inteira é deslocada dentro dela.
    const cortada = recorte && larguraPx > 0 && alturaPx > 0 ? recorte : null;
    const visivelX = cortada ? 1 - cortada.e - cortada.d : 1;
    const visivelY = cortada ? 1 - cortada.c - cortada.b : 1;
    const estiloCaixa = cortada ? ` style="aspect-ratio:${((larguraPx * visivelX) / (alturaPx * visivelY)).toFixed(5)}"` : '';
    // Onde a composição corta a foto (fileira, largura da página), o foco diz o que fica.
    const foco = /^\s*(\d{1,3}%)\s+(\d{1,3}%)\s*$/u.exec(String(b.dados?.focoFoto ?? ''));
    const estiloImagem = cortada
      ? ` style="width:${(100 / visivelX).toFixed(4)}%;left:${(-cortada.e / visivelX * 100).toFixed(4)}%;top:${(-cortada.c / visivelY * 100).toFixed(4)}%"`
      : foco ? ` style="object-position:${foco[1]} ${foco[2]}"` : '';
    const dentro = img
      ? `<div class="figura-imagem-wrap${cortada ? ' figura-recortada' : largura < 1 ? ' figura-escalada' : ''}"${estiloCaixa}><img src="${esc(img)}" alt="${esc(textoSimples(b.dados?.legenda || ''))}"${estiloImagem}${attrMedidas(b.dados ?? {})} onerror="this.closest('.figura-imagem-wrap')?.classList.add('ausente')"><div class="aviso-imagem-ausente" aria-live="polite"><span class="icone-alerta">⚠</span> <span class="texto-alerta">Imagem não encontrada</span><code class="caminho-alerta">${esc(img)}</code> <span class="detalhe-alerta">Não está guardada neste navegador.</span> <button type="button" class="reparar-imagens" data-reparar-imagens>Reparar imagens</button></div></div>`
      : `<div class="sem-imagem">(figura)<button type="button" class="figura-escolher-imagem" data-figura-upload="${esc(b.id)}">Escolher imagem</button></div>`;
    const legenda = paragrafos(b.dados?.legenda, ctx.literal)
      .map((p) => comMarcas({ texto: p, ctx, bloco: b, campo: 'legenda' }))
      .join(ctx.literal ? '\n' : ' ');
    const legendaHTMLDaFigura = ctx.documento?.estilo?.id === 'tcc-unip'
      ? identificacaoIlustracaoUnipHTML({ bloco: b, ctx, rotulo: esc(rotulo), texto: legenda })
      : legendaHTML({ bloco: b, ctx, rotulo: esc(rotulo), texto: legenda });
    const fonteHTMLDaFigura = ctx.documento?.estilo?.id === 'tcc-unip'
      ? fonteIlustracaoUnipHTML({ bloco: b, ctx }) : '';
    // A identificação ACOMPANHA AS MARGENS DA ILUSTRAÇÃO (NBR 14724:2024 §5.8):
    // os dois modelos oficiais medidos — o TG do ITA (`4.Modelo_TG.pdf` p.26/40/42)
    // e o `.docx` da UNIFESP (p.24/26/27/28) — começam a legenda no x da imagem
    // (Δ ≤ 0,33 mm), não na mancha. Por isso a moldura leva o MESMO teto de
    // largura da imagem e envolve os dois: a caixa da legenda passa a ser a caixa
    // da ilustração. Sem a moldura a legenda atravessava a mancha inteira.
    // No ITA quem manda é a `ita.cls`: a legenda sai da moldura e usa a mancha.
    const perfil = ctx.documento?.estilo?.id;
    const editorial = perfil === 'rose-editorial-14x21' || perfil === 'rose-editorial-a4';
    const legendaNaMancha = editorial || perfilDoIta(perfil);
    const ajustar = perfil === 'rose-editorial-14x21' && img && !cortada ? ' data-ajustar-foto' : '';
    const moldura = `<div class="figura-moldura"${estilo}>`;
    // Na UNIP a figura é um FLUTUANTE do LaTeX: o mockup medido marca
    // `unip-float`, que no CSS é o vão de `--unip-float-gap` (7,9701 pt) acima e
    // abaixo. Sem a classe a figura saía com o vão dos outros perfis.
    const classeFloat = ctx.documento?.estilo?.id === 'tcc-unip' ? ' unip-float' : '';
    return [{
      tipo: TIPO_BLOCO.FIGURA, id: b.id, nome: 'Figura', campoNota: 'legenda',
      html: `<figure class="figura${classeFloat}"${ajustar}${editorial && /^(esquerda|direita)$/u.test(String(b.dados?.figuraPosicao ?? '')) ? ` data-lado="${b.dados?.figuraPosicao}"` : ''}${attr(b, figura)}${attrEtiqueta(b)}>${moldura}`
        + (ctx.documento?.estilo?.id === 'tcc-unip' ? legendaHTMLDaFigura + dentro + fonteHTMLDaFigura : dentro + (legendaNaMancha ? '' : legendaHTMLDaFigura))
        + `</div>${legendaNaMancha ? legendaHTMLDaFigura : ''}</figure>`,
      notas: [], fatiar: null, ajustarFoto: !!ajustar,
    }];
  },
  toTeX: (b, ctx = {}) => {
    const material = (ctx as { material?: Material } | undefined)?.material;
    const gabarito = typeof ctx.gabarito === 'boolean' ? ctx.gabarito
      : material ? gabaritoImpresso(material) : true;
    const etiqueta = normalizarEtiquetaLatex(b.dados?.etiqueta);
    const credito = creditoDe(b);
    const legenda = paraLaTeX(b.dados?.legenda || '', escaparLaTeX, { gabarito });
    // `\refstepcounter{figure}` + `\label{}`: é o que faz o número da figura
    // ser dinâmico no PDF, como é na folha. A legenda usa `\thefigure`.
    // Com crédito, usa o `\sidecaption` do .cls e redefine
    // `\sidecaptioncredit` (l.367), que é o crédito oficial dele. Sem
    // crédito, escreve a linha à mão para não sobrar o travessão.
    const linha = credito
      ? `  \\renewcommand{\\sidecaptioncredit}{${paraLaTeX(credito, escaparLaTeX, { gabarito })}}\n`
        + `  \\sidecaption[Figura \\thefigure]{${legenda}}\n`
      : '  {\\justifying\\footnotesize\\color{notegray}%\n'
        + '   \\noindent\\textbf{\\textit{\\uline{Figura \\thefigure}}}\\par\n'
        + `   \\vspace{2pt}\\leftskip=\\captionlegendindent\\relax ${legenda}\\par}\n`;
    // Figura sem imagem não gera `\includegraphics{}` (que o LaTeX recusa):
    // sai só a legenda, para o documento continuar compilando.
    const imagem = String(b.dados?.imagem || '').trim();
    // A fração só aparece quando o autor DIMINUIU a figura: sem ela o `.tex`
    // segue com o `\includegraphics{}` de sempre (o tamanho do arquivo), e o
    // documento que já existia continua saindo igual.
    const largura = larguraDaFigura(b.dados ?? {});
    const recorte = recorteDaFigura(b.dados ?? {});
    const opcao = opcoesDaImagem(recorte, largura < 1 ? `${largura}\\linewidth` : recorte ? '\\linewidth' : '');
    if (perfilAbnt(ctx.perfil)) {
      // Perfis ABNT: imagem e identificação numa caixa da LARGURA DA IMAGEM — a
      // legenda começa no x da ilustração (NBR 14724 §5.8), como a
      // `.figura-moldura` da folha. Acima (UNIP) ou abaixo (ITA, UNIFESP).
      const identificacao = identificacaoTeX({ perfil: ctx.perfil, bloco: b, tipo: 'figura', rotulo: 'Figura~\\thefigure', titulo: legenda, gabarito });
      const acima = identificacaoAcima(ctx.perfil, 'figura');
      if (perfilDoIta(ctx.perfil)) {
        return '\\begin{sidefigure}\n'
          + '  \\refstepcounter{figure}' + (etiqueta ? `\\label{${etiqueta}}` : '') + '\n'
          + (imagem ? `  \\includegraphics${opcoesDaImagem(recorte, `${largura}\\linewidth`)}{${imagem}}\\par\n` : '')
          + `  ${identificacao}\n\\end{sidefigure}`;
      }
      return '\\begin{sidefigure}\n'
        + '  \\refstepcounter{figure}' + (etiqueta ? `\\label{${etiqueta}}` : '') + '\n'
        + `  \\begin{minipage}{${largura}\\linewidth}\n`
        + (acima ? `  ${identificacao}\n` : '')
        + (imagem ? `  {\\centering\\includegraphics${opcoesDaImagem(recorte, '\\linewidth')}{${imagem}}\\par}\n` : '')
        + (acima ? '' : `  ${identificacao}\n`)
        + (fonteTeX(ctx.perfil, b, 'figura', gabarito) ? `  ${fonteTeX(ctx.perfil, b, 'figura', gabarito)}\n` : '')
        + '  \\end{minipage}\n'
        + '\\end{sidefigure}';
    }
    return `\\begin{sidefigure}\n`
      + '  \\refstepcounter{figure}'
      + (etiqueta ? `\\label{${etiqueta}}` : '') + '\n'
      + (imagem ? `  \\includegraphics${opcao}{${imagem}}\n` : '')
      + linha
      + '\\end{sidefigure}';
  },
  resumo: (b, ctx) => `${ctx.numeros?.get(b.id) || ''} ${String(textoSimples(b.dados?.legenda)).slice(0, 40)}`,
};
