import { paragrafosEditados } from './latex/paragrafo-impresso.mts';
import { esc } from './blocks/registry/comum.ts';
import { avaliarLimiteFapesp, avisoLimiteFapesp, type LimiteFapesp } from './perfis/limite-fapesp.mts';
// filepath: web/src/paginar.ts
// ============================================================================
// O PAGINADOR — distribui os blocos em folhas de 176x240mm.
//
// Por que existe: o `artbook.cls` não é uma coluna de texto. É uma grade de
// duas colunas independentes (paracol) que quebram em páginas, com um fólio no
// topo de cada folha e notas de rodapé que empurram o texto. Fazer isso com CSS
// (multi-column/overflow) não dá: o navegador não pagina. Então a conta é feita
// aqui, em milímetros e pontos tirados do próprio CSS (ver `medidas()`), e o
// resultado é uma lista de páginas que o app.js desenha.
//
// Como a medida é feita: um `#medidor` invisível, com a largura exata da coluna,
// recebe o HTML do bloco e devolve offsetHeight/getBoundingClientRect. Como o
// medidor NUNCA é escalado (o zoom do editor é um `transform`, que não mexe no
// layout), a medida que o paginador usa é a mesma que o navegador desenha.
//
// Regras copiadas do .cls:
//   * \clearpage antes de cada \chapterhead -> capítulo abre página.
//   * \needspace -> um título de seção não fica órfão no pé (10 \baselineskip);
//     um sideblock precisa de 3, pullquote/sidefigure de 4, código de 6.
//   * widowpenalty/clubpenalty = 10000 -> nenhum parágrafo deixa 1 linha sozinha.
//   * \footnoteplacement{p} -> a nota vai no pé da PÁGINA, numeração contínua.
//   * \addvspace -> o vão entre dois blocos é o MAIOR dos dois (ver `espacos`).
//
// Este arquivo é só a MONTAGEM: `paginar()` encadeia as etapas, na mesma ordem
// de antes. Cada etapa tem o seu módulo em `paginar/` — medidas (`pxDe`,
// `medidas`, o medidor), fatias (os cortes), numeração/citações, espaços, e a
// montagem de capítulos e páginas. Os contratos ficam em `paginar/tipos.ts`.
// ============================================================================

import { medidas } from './paginar/medidas.ts';
import { blocosVisiveis, ehGrupoDeExercicio, gabaritoImpresso, grupoDoMaterial, materialDoDocumento, nomeDoGrupo } from './material.mts';
import { numerarBlocos, montarCitacoes } from './paginar/numeracao.ts';
import { escolhaDeCitacao, estiloDeCitacao } from './perfis/estilo-citacao.mts';
import { frenteVersoAtivo, montarCapitulos } from './paginar/capitulos.ts';
import { montarPaginas, numerarFolios } from './paginar/paginas.ts';
import { preencherIndice } from './paginar/indice.ts';
import { atualizarPaginasReferenciadas } from './perfis/pretextuais-ita.mts';
import { COLUNA } from './constants.ts';
import { medir as medirPerf } from './perf.mts';

export { pxDe, medir, limparCacheDeMedidas } from './paginar/medidas.ts';
export { medidas };
export { fatiaDePalavras, fatiaDeLinhas, fatiaDeItens, fatiaDeLinhasDeTabela } from './paginar/fatias.ts';
export { limparEspacos } from './paginar/espacos.ts';
export type { Fatia, MedidasPagina, Nota, Rotulo, PaginaFinal } from './paginar/tipos.ts';export { analisar, palavras } from './inline.ts';

/** As folhas alternam par/ímpar pela numeração global (a capa é 1, ímpar). */
function paridadeDaFolha(numero: number): 'par' | 'impar' {
  return numero % 2 === 0 ? 'par' : 'impar';
}

export function paginar(doc: any, registry: any, { composicao = 'duas-colunas' }: { composicao?: string } = {}): {
  paginas: any[];
  limiteFapesp: LimiteFapesp | null;
  avisos: string[];
  numeros: Map<string, string>;
  rotulos: Map<string, any>;
  citacoes: Map<string, any>;
} {
  const M = medidas();
  const avisos: string[] = [];
  const contadorNotas = { prox: 1 };

  // Blocos ocultos continuam no projeto e na lista do editor, mas não entram
  // em nenhuma conta da folha: paginação, numeração, citações e pós-textuais.
  // O mesmo vale para o que a VERSÃO do material omite (dica, resolução,
  // orientação na versão do aluno) e para o recorte "somente exercícios" —
  // quem decide é `material.mts`, e a decisão é só do autor.
  const material = materialDoDocumento(doc.metadadosAcademicos);
  const composicaoFolha = material.somenteExercicios && doc.estilo?.id === 'artbook'
    ? material.layout : composicao;
  const docVisivel = {
    ...doc,
    blocks: blocosVisiveis(doc.blocks || [], material),
  };
  // Duas colunas iguais correm como um texto só: a esquerda enche e continua na
  // direita, depois na folha seguinte. Um bloco com coluna escolhida à mão desliga o
  // fluxo no documento: quem escolheu está montando a página, e as colunas são dele.
  const folhaDeExercicios = composicaoFolha === 'duas-colunas' && material.somenteExercicios && doc.estilo?.id === 'artbook';
  const colunaEscolhida = docVisivel.blocks.some((b: any) => b.coluna && b.coluna !== registry[b.tipo]?.colunaPadrao);
  const fluxoEntreColunas = (folhaDeExercicios || doc.estilo?.id === 'pagina-duas-colunas') && !colunaEscolhida;
  const colunaDoGrupo = new Map<string, string>();
  if (folhaDeExercicios && !fluxoEntreColunas) {
    let proximaColuna: string = COLUNA.TEXTO;
    for (const bloco of docVisivel.blocks) {
      const grupo = nomeDoGrupo(bloco);
      if (!grupo || colunaDoGrupo.has(grupo) || !ehGrupoDeExercicio(grupoDoMaterial(material, grupo))) continue;
      // O exercício é a unidade de composição: seus blocos continuam juntos.
      // Uma coluna já escolhida pelo autor vale para o grupo inteiro; sem escolha,
      // os grupos alternam entre as duas colunas da folha.
      const escolhida = docVisivel.blocks.find((membro: any) => nomeDoGrupo(membro) === grupo
        && (membro.coluna === COLUNA.TEXTO || membro.coluna === COLUNA.NOTA))?.coluna;
      const coluna = escolhida || proximaColuna;
      colunaDoGrupo.set(grupo, coluna);
      proximaColuna = coluna === COLUNA.TEXTO ? COLUNA.NOTA : COLUNA.TEXTO;
    }
  }
  const { numeros, rotulos } = medirPerf('paginar.numerarBlocos', () => numerarBlocos(docVisivel));
  const estiloCitacao = estiloDeCitacao(docVisivel.estilo?.id, escolhaDeCitacao(docVisivel.metadadosAcademicos));
  const { refsCitadas, citacoes, numerosCitacao } = medirPerf('paginar.montarCitacoes', () => montarCitacoes(docVisivel, estiloCitacao));
  // `literal` vale para todo o documento: é o botão "texto literal" do editor.
  // `numerosCitacao` só existe no estilo Vancouver (chamada numérica); no
  // autor-data ele fica vazio e as citações seguem como sempre.
  const contadorLacunas = { prox: 1 };
  const gabarito = gabaritoImpresso(materialDoDocumento(docVisivel.metadadosAcademicos));
  const ctx = { numeros, contadorNotas, contadorLacunas, gabarito, literal: !!docVisivel.literal, citacoes, numerosCitacao, estiloCitacao, rotulos, documento: docVisivel, refsCitadas };
  const total = Number(docVisivel.metadadosAcademicos?.folhasLatex);
  const temPosicaoLatex = (b: any) => !!b.dados?.posLatex;
  if (Number.isInteger(total) && total > 0 && total <= 500 && docVisivel.blocks.some(temPosicaoLatex)) {
    const paginas = Array.from({ length: total }, (_, i) => ({
      numero: i + 1, paridade: paridadeDaFolha(i + 1), semFolio: true, htmlLatex: '',
      texto: { itens: [], rodape: [] }, nota: { itens: [], rodape: [] },
    }));
    const tracos = docVisivel.metadadosAcademicos?.tracosLatex;
    if (typeof tracos === 'string') {
      let folhas;
      try { folhas = JSON.parse(tracos); } catch { folhas = []; }
      paginas.forEach((pagina, i) => {
        if (!Array.isArray(folhas?.[i])) return;
        for (const linha of folhas[i]) {
          if (!Array.isArray(linha) || linha.length !== 4 || !linha.every(Number.isFinite)) continue;
          const [x,y,w,h] = linha;
          pagina.htmlLatex += '<span aria-hidden="true" style="position:absolute;pointer-events:none;background:currentColor;left:'
            + x + 'pt;top:' + y + 'pt;width:' + w + 'pt;height:' + h + 'pt"></span>';
        }
      });
    }
    // Parágrafo editado na prévia volta a correr dentro da coluna (ver `paragrafo-impresso.mts`).
    const editados = paragrafosEditados(docVisivel.blocks.flatMap((b: any) => (b.tipo === 'paragrafo' && b.dados.posLatex?.width > 0
      ? [{ id: b.id, texto: String(b.dados.texto ?? ''), pos: b.dados.posLatex }] : [])));
    const emFluxo = new Map(editados.flatMap((p) => p.partes.map((parte) => [parte.id, { ...parte, html: '', familia: '', corpo: '' }] as const)));
    for (const bloco of docVisivel.blocks) {
      if (!temPosicaoLatex(bloco)) continue;
      const { pagina, x, y, size, width, color, font, bold, smallcaps, italico, mono } = bloco.dados.posLatex;
      if (bloco.tipo === 'figura' && Number.isInteger(pagina) && paginas[pagina]) {
        const { w, h } = bloco.dados.posLatex;
        if ([x,y,w,h].every(Number.isFinite) && /^imagens\/[a-zA-Z0-9_.-]+$/u.test(bloco.dados.imagem)) {
          paginas[pagina].htmlLatex += '<figure class="figura" data-id="' + esc(bloco.id)
            + '" style="position:absolute;margin:0;left:' + x + 'pt;top:' + y + 'pt;width:' + w + 'pt;height:' + h
            + 'pt"><img style="width:100%;height:100%" src="' + esc(bloco.dados.imagem)
            + '" alt="' + esc(bloco.dados.legenda) + '"></figure>';
        }
        continue;
      }
      if (![x,y,size].every(Number.isFinite) || !Number.isInteger(pagina) || !paginas[pagina]) continue;
      const html = registry.paragrafo.fatias(bloco, ctx).map((f: any) => f.html).join('');
      const fonte = typeof font === 'string' ? font : '';
      const familia = /cursor/i.test(fonte) ? 'cursor'
        : mono || /(?:mono|cmtt|lmtt)/i.test(fonte) ? 'mono'
        : /(?:palladio|palatino|pagella|ppl|qpl|pazo)/i.test(fonte) ? 'palatino'
        : /(?:nimbussan|helvetica|heros|phv|qhv)/i.test(fonte) ? 'sans'
        : /(?:cmr|lmr|latinmodernroman)/i.test(fonte) ? 'romana' : '';
      const estilo = 'left:' + x + 'pt;--base-latex:' + y + 'pt;--altura-base-latex:' + (size * .83)
        + 'pt;font-size:calc(var(--corpo) * ' + size / 9.9626 + ');'
        + (typeof color === 'string' && /^[a-f0-9]{6}$/i.test(color) ? 'color:#' + color + ';' : '')
        + (italico ? 'font-style:italic;' : '') + (bold ? 'font-weight:700;' : '')
        + (smallcaps ? 'font-variant-caps:small-caps;' : '')
        + (fonte.includes('+onum') ? 'font-variant-numeric:oldstyle-nums;' : '');
      const largura = Number.isFinite(width) && width > 0 ? ' data-largura-latex="' + width + '"' : '';
      const { original, hifen } = bloco.dados.posLatex;
      const editada = (typeof original === 'string' && original !== bloco.dados.texto
        ? ' data-original-latex="' + esc(original) + '"' : '')
        + (hifen ? ' data-hifen' : '');
      const parte = emFluxo.get(bloco.id);
      const marcacao = '<div class="linha-latex" data-fonte-latex="' + familia + '"'
        + largura + editada + ' style="' + estilo + (parte?.sobe ? 'vertical-align:' + parte.sobe + 'pt;' : '') + '">' + html + '</div>';
      if (parte) Object.assign(parte, { html: marcacao, familia, corpo: 'font-size:calc(var(--corpo) * ' + size / 9.9626 + ');' });
      else paginas[pagina].htmlLatex += marcacao;
    }
    for (const p of editados) {
      if (!paginas[p.pagina]) continue;
      const base = emFluxo.get(p.base)!;
      paginas[p.pagina].htmlLatex += '<div class="par-latex" data-fonte-latex="' + base.familia + '" data-altura-latex="' + p.linhas * p.entrelinha
        + '" data-fim-latex="' + (p.y + (p.linhas - 1) * p.entrelinha) + '" style="left:' + p.x + 'pt;--base-latex:' + p.y + 'pt;width:' + p.largura
        + 'pt;text-indent:' + p.recuo + 'pt;line-height:' + p.entrelinha + 'pt;text-align:' + p.alinhamento + ';' + base.corpo + '">'
        + p.partes.map(({ id, espaco }) => (espaco ? ' ' : '') + emFluxo.get(id)!.html).join('') + '</div>';
    }
    // Quem não tem coordenadas precisa de fluxo próprio, sem deslocar as folhas importadas.
    const semCoordenadas = docVisivel.blocks.filter((b: any) => !temPosicaoLatex(b));
    if (semCoordenadas.length) {
      const fluxo = paginar({ ...docVisivel, blocks: semCoordenadas,
        metadadosAcademicos: { ...docVisivel.metadadosAcademicos, folhasLatex: undefined } }, registry, { composicao });
      avisos.push(...fluxo.avisos);
      for (const folha of fluxo.paginas) {
        const numero = paginas.length + 1;
        paginas.push({ ...folha, numero, paridade: paridadeDaFolha(numero) });
      }
    }
    return { paginas, avisos, numeros, rotulos, citacoes, limiteFapesp: null };
  }
  const capitulos = medirPerf('paginar.montarCapitulos', () => montarCapitulos({
    doc: docVisivel, registry, ctx, contadorNotas, refsCitadas, citacoes, numerosCitacao, estiloCitacao, rotulos,
    composicao: composicaoFolha, colunaDoGrupo, fluxoEntreColunas,
  }));
  const perfil = docVisivel.estilo?.id || '';
  // Frente e verso: quem responde é o interruptor do bloco pré-textual (o padrão
  // vem da instituição). É o MESMO caminho para os quatro perfis.
  const frenteVerso = frenteVersoAtivo(docVisivel);
  const paginas = medirPerf('paginar.montarPaginas', () => montarPaginas({ capitulos, M, registry, avisos, composicao: composicaoFolha, perfil, frenteVerso, fluxoEntreColunas }));
  numerarFolios(paginas, perfil);
  atualizarPaginasReferenciadas(paginas, { numeroImpresso: perfil === 'tcc-unip' });
  // As páginas de cada cabeçalho do índice: só agora toda folha tem número.
  preencherIndice(paginas, docVisivel);

  const limiteFapesp = avaliarLimiteFapesp(perfil, paginas);
  const aviso = avisoLimiteFapesp(limiteFapesp);
  if (aviso) avisos.push(aviso);
  return { paginas, avisos, numeros, rotulos, citacoes, limiteFapesp };
}
