// filepath: web/src/paginar/paginas.ts
// ============================================================================
// PÁGINAS — dos maços de fatias às folhas numeradas.
//
// `distribuirColuna` enche UMA coluna (`{ itens, rodape, notas, usado }`),
// cortando blocos que não cabem e respeitando `\needspace`; `montarPaginas` junta
// as duas colunas de cada capítulo em folhas (é onde a prancha vira folha inteira
// e a página vazia de abertura é descartada); `numerarFolios` escreve os dois
// textos de fólio (o número e o intervalo do modo revista).
// ============================================================================

import { esc } from '../esc.ts';
import { CLASSE_CSS, TIPO_BLOCO } from '../constants.ts';
import { registrarDiagnostico } from '../diagnostico.mts';
import { medir, medirLote, pxDe } from './medidas.ts';
import { espacosDe, vao, vaoEntre } from './espacos.ts';
import { agrupar, comporCapitulo, ehPerfilEditorial, tituloDeContinuacao } from './editorial.ts';
import type { Fatia, MedidasPagina } from './tipos.ts';

/** Fixa largura, altura e entrelinha em cada fatia — é o que `fatiar` usa. */
function medirFatias(fatias: Fatia[], largura: number, linha: number): void {
  if (!fatias.length) return;
  const alturas = medirLote(fatias.map((f) => f.html), largura);
  for (let i = 0; i < fatias.length; i++) {
    const f = fatias[i];
    f.largura = largura;
    f.altura = alturas[i];
    f.linhaAltura = f.linhaAltura || linha;
  }
}

/** Altura do rodapé de notas: ele empurra o texto, então entra na conta. */
function alturaRodape(notas: any[], largura: number): number {
  if (!notas.length) return 0;
  // O HTML tem de ser o MESMO que `preencherColuna` desenha (app.js): badge
  // colado no texto, sem espaço — quem separa os dois é o `margin-right` de
  // `.rodape .badge`. Com um espaço a mais aqui, a medida saía maior que o
  // desenho e a última palavra da nota podia quebrar em linha diferente.
  const html = `<div class="rodape"><div class="regua"></div>${
    notas.map((nt) => `<div class="${CLASSE_CSS.NOTA}"><span class="badge">${nt.n}</span><span class="texto">${nt.html ?? esc(nt.texto)}</span></div>`).join('')
  }</div>`;
  return medir(html, largura).altura;
}

/**
 * O bloco não coube: tenta cortá-lo em `espaco`. Em caso de corte, empurra a
 * `parte` para a página e deixa o `resto` na fila de fatias.
 * @returns o novo índice em `fatias` (ou `null` se não houve corte)
 */
function cortarParaCaber({ fatia, pag, gap, espaco, largura, linha, fatias, indice }: {
  fatia: Fatia;
  pag: any;
  gap: number;
  espaco: number;
  largura: number;
  linha: number;
  fatias: Fatia[];
  indice: number;
}): number | null {
  const corte = fatia.fatiar ? fatia.fatiar(espaco) : null;
  if (!corte) return null;
  corte.parte.largura = largura;
  corte.parte.altura = medir(corte.parte.html, largura).altura;
  corte.parte.linhaAltura = corte.parte.linhaAltura || linha;
  pag.itens.push({ f: corte.parte, gap });
  pag.usado += gap + corte.parte.altura;
  pag.notas.push(...(corte.parte.notas || []).filter((nt: any) => !pag.notas.some((j: any) => j.n === nt.n)));
  pag.rodape = pag.notas.slice();
  if (!corte.resto) return indice + 1;
  corte.resto.largura = largura;
  corte.resto.altura = medir(corte.resto.html, largura).altura;
  corte.resto.linhaAltura = corte.resto.linhaAltura || linha;
  fatias[indice] = corte.resto;
  return indice;
}

/**
 * Distribui UMA coluna em páginas de coluna (`{ itens, rodape, notas, usado }`),
 * intercalando a folha inteira da prancha quando ela aparece.
 */
function distribuirColuna({ fatias, largura, capPrimeira, M, espacos, avisos, ancoras, posicoesPoster, colunasPorPagina = 1, flutuar = false, maxColunas = 0, parcial = false }: {
  fatias: Fatia[];
  largura: number;
  capPrimeira: number;
  M: MedidasPagina;
  espacos: any;
  avisos: string[];
  ancoras?: Map<string, { pagina: number; y: number }>;
  posicoesPoster?: Map<string, { pagina: number; y: number }>;
  colunasPorPagina?: number;
  /** Figura e tabela flutuam (`[tbp]` do LaTeX): o que não cabe espera e o texto segue. */
  flutuar?: boolean;
  /** Para depois de N colunas; o que sobrar volta em `resto` (composição editorial). */
  maxColunas?: number;
  /** A coluna é menor que a página: o que não cabe não é forçado nela. */
  parcial?: boolean;
}): any[] & { resto?: Fatia[] } {
  medirFatias(fatias, largura, M.linha);
  const adiados: Fatia[] = [];
  const ehFlutuante = (x: Fatia): boolean => x.tipo === TIPO_BLOCO.FIGURA || x.tipo === TIPO_BLOCO.TABELA;
  const saidas: any[] = [];
  let i = 0;
  let guarda = 0;
  const posicoesAplicadas = new Set<string>();

  while (i < fatias.length || adiados.length) {
    if (maxColunas && saidas.length >= maxColunas) break;
    // Página nova: o que ficou esperando abre a página, na ordem em que apareceu.
    if (adiados.length) { fatias.splice(i, 0, ...adiados.splice(0)); }
    guarda += 1;
    if (guarda > 20000) { avisos.push('paginação interrompida (laço)'); break; }
    const primeiraPagina = saidas.length === 0;
    const capacidade = saidas.length < colunasPorPagina ? capPrimeira : M.manchaH;
    const pag: any = { itens: [], rodape: [], notas: [], usado: 0 };
    let avancou = false;
    let esperaAncora = false;

    while (i < fatias.length) {
      let f = fatias[i];
      const id = f.id || f.base?.id || '';
      const posicaoPoster = !posicoesAplicadas.has(id) ? posicoesPoster?.get(id) : undefined;
      const ancora = posicaoPoster || ancoras?.get(f.blocoLateral);
      if (ancora && ancora.pagina > saidas.length) {
        esperaAncora = true;
        break;
      }

      // As folhas pré-textuais são páginas inteiras do modelo institucional:
      // fecham o fluxo anterior e entram sem ocupar a mancha de texto.
      if (f.paginaEspecial) {
        if (pag.itens.length || pag.notas.length) break;
        pag.paginaEspecial = f.paginaEspecial;
        i += 1;
        break;
      }

      // Prancha: não ocupa coluna nenhuma. Ela fecha a página corrente e sai
      // como folha inteira logo depois — como a fila de pranchas do .cls.
      if (f.prancha) {
        if (!saidas.length && !pag.itens.length) {
          // Abre a página do cabeçalho de capítulo, para ele não se perder.
          saidas.push({ itens: [], rodape: [], notas: [], usado: 0 });
        }
        // O id do bloco vai junto: a lista de blocos agrupa por página por ele.
        pag.pranchaDepois = { ...f.prancha, origemId: f.base?.id ?? f.id };
        i += 1;
        break;
      }

      if (f.novaPagina && pag.itens.length) break;

      const anterior = pag.itens.length ? pag.itens[pag.itens.length - 1].f : null;
      // A tabela `espacos` está em pontos (como o .cls); a conta de encaixe
      // é em px. Sem esta conversão o vão entraria 0,75x menor.
      const gapPt = anterior
        ? vaoEntre(espacos, anterior, f)
        // No fluxo entre colunas, as duas colunas começam na mesma altura.
        : (primeiraPagina && colunasPorPagina !== 2 ? (espacos[f.tipo ?? '']?.antes ?? 0) : 0);
      const gapNatural = pxDe(`${gapPt}pt`);
      const gap = ancora && ancora.pagina === saidas.length
        ? Math.max(anterior ? gapNatural : 0, ancora.y - pag.usado) : gapNatural;

      const novas = (f.notas || []).filter((nt: any) => !pag.notas.some((j: any) => j.n === nt.n));
      const hRodape = alturaRodape(pag.notas.concat(novas), largura);
      const disponivel = capacidade - pag.usado - hRodape;

      // Exercício que não cabe no que sobrou da coluna, mas cabe inteiro na próxima,
      // vai para ela. Maior que uma coluna, ele corre normalmente.
      if (colunasPorPagina > 1 && f.grupoNaColuna && anterior && anterior.grupoNaColuna !== f.grupoNaColuna) {
        let alturaDoGrupo = 0;
        for (let j = i; j < fatias.length && fatias[j].grupoNaColuna === f.grupoNaColuna; j += 1) {
          if (j > i) alturaDoGrupo += pxDe(`${vao(espacos, fatias[j - 1].tipo ?? '', fatias[j].tipo ?? '')}pt`);
          alturaDoGrupo += fatias[j].altura ?? 0;
        }
        const capacidadeDaProxima = saidas.length + 1 < colunasPorPagina ? capPrimeira : M.manchaH;
        if (gap + alturaDoGrupo > disponivel && alturaDoGrupo <= capacidadeDaProxima) break;
      }

      // \needspace{n\baselineskip}: o bloco só entra se, além dele, ainda
      // couberem n linhas do que vem depois (é o que impede um título de
      // seção de ficar sozinho no pé da página). Se não houver nada depois,
      // a exigência cai — em TeX o efeito seria só uma página a mais.
      // A legenda já acompanha a foto editorial, que pode fechar a página.
      const ajustarFoto = !!f.ajustarFoto;
      const precisa = ancora || ajustarFoto ? 0 : espacos[f.tipo ?? '']?.precisaDepois || 0;
      const exigido = (precisa && i < fatias.length - 1) ? precisa * M.linha : 0;

      if (flutuar && adiados.length && ehFlutuante(f)) {
        adiados.push(f);
        i += 1;
        continue;
      }

      // A edição compacta permite reduzir a foto no pé da página.
      // Mede a legenda junto e preserva a largura salva para a próxima edição.
      if (f.altura! + gap + exigido > disponivel && pag.itens.length &&
          ajustarFoto) {
        for (const mm of [58, 52, 46, 40, 36]) {
          const html = f.html.replace(' data-ajustar-foto', ` style="--rose-foto:${mm}mm"`);
          const { altura } = medir(html, largura);
          if (altura + gap + exigido <= disponivel) {
            f = { ...f, html, altura };
            break;
          }
        }
      }

      if (f.altura! + gap + exigido <= disponivel) {
        if (posicaoPoster) posicoesAplicadas.add(id);
        pag.itens.push({ f, gap });
        pag.usado += gap + f.altura!;
        pag.notas.push(...novas);
        pag.rodape = pag.notas.slice();
        i += 1;
        avancou = true;
        continue;
      }

      // Flutuante que não coube no que sobrou: espera a próxima página e o texto
      // que vem depois preenche esta (o `[tbp]` do LaTeX). Uma flutuante que já
      // espera segura as seguintes, para a ordem não se inverter.
      if (flutuar && ehFlutuante(f) && pag.itens.length && f.altura! <= M.manchaH) {
        adiados.push(f);
        i += 1;
        continue;
      }

      // não coube: tenta cortar
      const novoIndice = cortarParaCaber({
        fatia: f, pag, gap, espaco: disponivel - gap,
        largura, linha: M.linha, fatias, indice: i,
      });
      if (novoIndice !== null) {
        if (posicaoPoster) posicoesAplicadas.add(id);
        i = novoIndice;
        avancou = true;
        break;              // a página encheu
      }

      // A reserva em linhas pode ser menor que uma citação indivisível.
      // Se nem o começo do bloco coube, leve os títulos para a próxima
      // coluna. Deixe pelo menos um item para garantir avanço.
      while (!ancora && !posicoesPoster?.size && !adiados.length && pag.itens.length > 1) {
        const ultimo = pag.itens.at(-1);
        if (ultimo.f !== fatias[i - 1] || ultimo.f.notas?.length) break;
        if (!ultimo.f.ficaComProximo && ![TIPO_BLOCO.SECAO, TIPO_BLOCO.SUBSECAO, TIPO_BLOCO.SUBSUBSECAO,
          TIPO_BLOCO.SUBSUBSUBSECAO].includes(ultimo.f.tipo)) break;
        pag.itens.pop();
        pag.usado -= ultimo.gap + ultimo.f.altura;
        i -= 1;
      }

      if (parcial && !avancou && pag.itens.length === 0) break;
      if (!avancou && pag.itens.length === 0) {
        // Cabe na próxima folha, mas não abaixo do bloco escolhido nesta.
        if (gap > gapNatural && f.altura! <= M.manchaH) {
          esperaAncora = true;
          break;
        }
        // O parágrafo passa da folha por UMA linha: a regra de viúva recusou o
        // corte acima, e inteiro ele perderia essa linha na borda. Cede mais uma:
        // a folha seguinte recebe duas.
        const comDuasLinhas = cortarParaCaber({
          fatia: f, pag, gap, espaco: disponivel - gap - (f.linhaAltura || M.linha),
          largura, linha: M.linha, fatias, indice: i,
        });
        if (comDuasLinhas !== null) {
          if (posicaoPoster) posicoesAplicadas.add(id);
          i = comDuasLinhas;
          break;
        }
        // não cabe nem numa página vazia: coloca assim mesmo (o .cls deixaria
        // estourar a caixa) e avisa — com o caminho da solução quando ele
        // existe: a figura tem campo de largura no painel.
        const dica = f.tipo === TIPO_BLOCO.FIGURA
          ? ': diminua a imagem (campo "Largura do desenho") ou divida-a'
          : ': diminua ou divida o conteúdo';
        avisos.push(`bloco "${f.nome || f.tipo}" é mais alto que a coluna (${Math.round(f.altura!)}px > ${Math.round(capacidade)}px)${dica}`);
        pag.itens.push({ f, gap: 0 });
        if (posicaoPoster) posicoesAplicadas.add(id);
        pag.usado += f.altura!;
        pag.notas.push(...novas);
        pag.rodape = pag.notas.slice();
        i += 1;
      }
      break;                // fecha a página e continua na próxima
    }
    // Título que sobrou no fim da coluna, antes de um corte, vai junto.
    while (i < fatias.length && pag.itens.length > 1 && pag.itens.at(-1).f.ficaComProximo
      && pag.itens.at(-1).f === fatias[i - 1]) {
      const ultimo = pag.itens.pop();
      pag.usado -= ultimo.gap + ultimo.f.altura;
      i -= 1;
    }

    if (!esperaAncora && !pag.itens.length && !pag.pranchaDepois && !pag.paginaEspecial && i < fatias.length) break;  // segurança
    // Página vazia entre DUAS pranchas seguidas não existe: no .cls as duas saem
    // coladas. A figura na dobra depende disso — as duas metades têm de ficar
    // vizinhas, e a coluna de notas atravessa as duas.
    const entrePranchas = !pag.itens.length && !pag.notas.length
      && !!saidas[saidas.length - 1]?.prancha;
    if (!entrePranchas) saidas.push(pag);
    if (pag.pranchaDepois) {
      // A folha da prancha entra na fila desta coluna também, para as duas
      // colunas casarem na hora de montar as páginas.
      saidas.push({ itens: [], rodape: [], notas: [], usado: 0, prancha: pag.pranchaDepois });
    }
  }
  const paginadas: any[] & { resto?: Fatia[] } = saidas.length ? saidas : [{ itens: [], rodape: [], usado: 0 }];
  if (maxColunas) paginadas.resto = [...adiados, ...fatias.slice(i)];
  return paginadas;
}

/**
 * Junta as duas colunas de cada capítulo em folhas. É aqui que a prancha vira
 * folha inteira e que a página vazia de abertura é descartada.
 */
export function montarPaginas({ capitulos, M, registry, avisos, composicao = 'duas-colunas', perfil = '', frenteVerso = false, fluxoEntreColunas = false, livro = '' }: any): any[] {
  const paginas: any[] = [];
  const estiloRaiz = getComputedStyle(document.documentElement);
  const abaixoCapituloPx = pxDe(estiloRaiz.getPropertyValue('--abaixo-capitulo') || '11.5pt');
  const mTopoPosterPx = composicao === 'poster' ? pxDe(estiloRaiz.getPropertyValue('--m-topo') || '0mm') : 0;
  const vaoColunasPoster = composicao === 'poster' ? pxDe(estiloRaiz.getPropertyValue('--poster-coluna-gap') || '0mm') : 0;

  for (const cap of capitulos) {
    // FRENTE E VERSO: a seção primária começa no ANVERSO (o manual da UNIP exige;
    // a NBR 14724:2024 5.2.2 admite). Sem o interruptor, o `if` não existe e a
    // seção começa em página nova, como nos modelos só-frente.
    if (frenteVerso && cap.cabecalho && paginas.length % 2 === 1) {
      paginas.push({ itens: [], rodape: [], notas: [], usado: 0, semFolio: true, contaFolha: false, paginaEmBrancoUnip: true });
    }
    // A folha divisória vem ANTES do conteúdo da seção primária e ocupa a folha
    // inteira. `semFolio` a deixa CONTADA e não numerada, que é o que a norma
    // UNIFESP 2.4.3 pede ("estas também são contadas, porém não são numeradas").
    if (cap.divisoria) {
      paginas.push({
        capitulo: null,
        divisoria: true,
        semFolio: true,
        nota: { itens: [], rodape: [] },
        // A fatia vai embrulhada em `{ f }`, como todas as outras: quem lê a
        // página (o `atualizarPaginasReferenciadas`, o DOM) espera esse campo.
        texto: { itens: [{
          f: {
            id: `divisoria-${cap.cabecalho?.id || paginas.length}`,
            tipo: TIPO_BLOCO.PARAGRAFO,
            nome: 'Página divisória',
            html: cap.divisoria,
            notas: [], fatiar: null,
          },
          gap: 0,
        }], rodape: [] },
      });
    }
    // altura do cabeçalho de capítulo (se houver)
    let alturaCabecalho = 0;
    let htmlCabecalho: string | null = null;
    if (cap.cabecalho) {
      htmlCabecalho = cap.cabecalho.html as string;
      if (ehPerfilEditorial(perfil)) {
        // A classe vai no próprio título: o medidor não enxerga o resto da folha.
        const variante = cap.texto.some((f: Fatia) => f.editorial?.papel === 'subtitulo') ? 'capitulo-rosto'
          : cap.texto.some((f: Fatia) => f.atributos?.includes('data-destino-sumario')) ? 'capitulo-sumario' : '';
        if (variante) htmlCabecalho = htmlCabecalho.replace('class="capitulo', `class="capitulo ${variante}`);
        // Folha sem título (um álbum, por exemplo) não reserva altura de cabeçalho.
        // O elemento continua na folha: o bloco segue listado e selecionável.
        if (!cap.cabecalho.tituloTexto) htmlCabecalho = htmlCabecalho.replace('class="capitulo', 'class="capitulo sem-titulo');
      }
      const oculto = htmlCabecalho!.includes('capitulo sem-titulo');
      alturaCabecalho = oculto ? 0 : medir(htmlCabecalho!, M.manchaW).altura + abaixoCapituloPx;
      if (composicao === 'poster') {
        alturaCabecalho -= mTopoPosterPx;
      }
    }
    const colunasPoster = composicao === 'poster' ? 3 : 1;
    const capPrimeira = M.manchaH - alturaCabecalho;
    // A tabela de vãos é a da COMPOSIÇÃO: a do livro (registry) ou a medida no
    // modelo do ITA (`espacos-academico.mts`). Uma consulta por capítulo.
    const espacos = espacosDe(registry, composicao, perfil);

    const larguraTexto = composicao === 'poster' ? (M.manchaW - vaoColunasPoster * (colunasPoster - 1)) / colunasPoster
      : composicao === 'uma-coluna' ? M.manchaW : M.colTexto;
    const posicoesPoster = new Map<string, { pagina: number; y: number }>();
    if (composicao === 'poster') {
      for (const f of cap.texto as Fatia[]) {
        const p = f.posicaoPoster;
        const id = f.id || f.base?.id;
        if (p && id) posicoesPoster.set(id, {
          pagina: Math.max(0, p.pagina - 1 - paginas.length) * 3 + p.coluna - 1,
          y: p.topo,
        });
      }
    }
    const editorial = ehPerfilEditorial(perfil);
    // O sumário é sempre de uma coluna: os números entram depois da paginação,
    // e uma fatia composta já teria o HTML fechado.
    const temSumario = editorial && cap.texto.some((f: Fatia) => f.atributos?.includes('data-destino-sumario'));
    const layout = temSumario ? { ...cap.cabecalho?.layout, colunas: '1', larguraLateral: 0 } : cap.cabecalho?.layout ?? {};
    const cabecalhoLivro = editorial && cap.cabecalho
      ? { livro, secao: layout.tituloCorrente || cap.cabecalho.tituloTexto } : undefined;
    // `semCabecalho` e `semFolio` valem para a folha que abre o capítulo.
    const paginaDoLivro = (abre: boolean): Record<string, unknown> => ({
      cabecalhoLivro: !cabecalhoLivro || (abre && layout.semCabecalho) ? undefined
        : { ...cabecalhoLivro, continuacao: !abre && perfil === 'rose-editorial-a4' },
      ...(editorial && abre && layout.semFolio ? { semFolio: true } : {}),
    });
    const contexto = { M, espacos, avisos, distribuir: distribuirColuna };
    // No A4 editorial a página é composta aqui (colunas equilibradas e faixas);
    // um capítulo de uma coluna segue o fluxo comum, na largura inteira.
    if (perfil === 'rose-editorial-a4' && fluxoEntreColunas && (layout.colunas !== '1' || layout.larguraLateral)
      && !cap.texto.some((f: Fatia) => f.paginaEspecial || f.prancha)) {
      const continuacao = cabecalhoLivro && cap.cabecalho.tituloTexto ? tituloDeContinuacao(cap.cabecalho.tituloTexto) : '';
      const alturaContinuacao = continuacao ? medir(continuacao, M.manchaW).altura + abaixoCapituloPx : 0;
      const compostas = comporCapitulo({
        fatias: cap.texto, layout, cabecalho: htmlCabecalho, alturaCabecalho, alturaContinuacao, ctx: contexto,
      });
      compostas.forEach((pagina, indice) => {
        const abre = indice === 0;
        paginas.push({
          secaoDocumento: 'conteudo',
          capitulo: abre ? (pagina.semCabecalho ? null : htmlCabecalho) : continuacao || null,
          capituloId: abre && cap.cabecalho ? cap.cabecalho.id : undefined,
          ...paginaDoLivro(abre),
          nota: { itens: [], rodape: [] }, texto: pagina,
        });
      });
      continue;
    }
    const umaColuna = perfil === 'rose-editorial-a4' && layout.colunas === '1';
    const fatiasDoTexto = editorial ? agrupar(cap.texto, {
      larguraColuna: umaColuna ? M.manchaW : larguraTexto, larguraTotal: umaColuna ? M.manchaW : larguraTexto,
      duasColunas: false, ctx: contexto,
    }) : cap.texto;
    const textoDistribuido = distribuirColuna({ fatias: fatiasDoTexto, largura: umaColuna ? M.manchaW : larguraTexto, capPrimeira, M, espacos, avisos,
      colunasPorPagina: fluxoEntreColunas && !umaColuna ? 2 : colunasPoster, posicoesPoster,
      // A foto que não cabe espera a próxima folha e o texto preenche esta.
      flutuar: composicao === 'uma-coluna' && (perfil === 'tg-ita' || perfil === 'tese-ita' || perfil === 'rose-editorial-14x21') });
    const texto: any[] = [];
    const notaNoFluxo: any[] = [];
    if (composicao === 'poster') {
      for (let i = 0; i < textoDistribuido.length; i += 3) {
        const colunas = Array.from({ length: 3 }, (_, c) => textoDistribuido[i + c]
          || { itens: [], rodape: [], notas: [], usado: 0 });
        texto.push({ itens: colunas.flatMap((c) => c.itens), rodape: [], colunasPoster: colunas });
      }
    } else if (fluxoEntreColunas && !umaColuna) {
      // A coluna de texto é a da esquerda nesta composição. Prancha e folha especial
      // fecham a folha corrente: a direita fica vazia e o texto segue depois delas.
      const vazia = () => ({ itens: [], rodape: [], notas: [], usado: 0 });
      let esquerda: any = null;
      for (const coluna of textoDistribuido) {
        if (coluna.prancha || coluna.paginaEspecial) {
          if (esquerda) { texto.push(esquerda); notaNoFluxo.push(vazia()); esquerda = null; }
          texto.push(coluna);
        } else if (!esquerda) {
          esquerda = coluna;
        } else {
          texto.push(esquerda); notaNoFluxo.push(coluna); esquerda = null;
        }
      }
      if (esquerda) { texto.push(esquerda); notaNoFluxo.push(vazia()); }
    } else texto.push(...textoDistribuido);
    const ancoras = new Map<string, { pagina: number; y: number }>();
    let paginaTexto = 0;
    const idsTexto = new Set(cap.texto.map((f: Fatia) => f.id || f.base?.id));
    const todasNotasVinculadas = !fluxoEntreColunas && cap.nota.every((f: Fatia) => idsTexto.has(f.blocoLateral));
    if (cap.cabecalho) ancoras.set(cap.cabecalho.id, { pagina: 0, y: 0 });
    for (const pagina of texto) {
      if (pagina.prancha || pagina.paginaEspecial) continue;
      // A reserva vazia antes de uma prancha inicial será descartada.
      if (!pagina.itens.length && !cap.cabecalho && todasNotasVinculadas) continue;
      let y = 0;
      for (const { f, gap } of pagina.itens) {
        y += gap;
        const id = f.id || f.base?.id;
        if (id && !ancoras.has(id)) ancoras.set(id, { pagina: paginaTexto, y });
        y += f.altura || 0;
      }
      paginaTexto += 1;
    }
    // Notas vinculadas seguem a ordem visual dos blocos escolhidos.
    cap.nota.sort((a: Fatia, b: Fatia) => {
      const pa = ancoras.get(a.blocoLateral) || { pagina: 0, y: 0 };
      const pb = ancoras.get(b.blocoLateral) || { pagina: 0, y: 0 };
      return pa.pagina - pb.pagina || pa.y - pb.y;
    });
    const colunas = composicao !== 'duas-colunas'
      ? {
        nota: [{ itens: [], rodape: [], notas: [], usado: 0 }],
        texto,
      }
      : {
        nota: fluxoEntreColunas ? notaNoFluxo
          : distribuirColuna({ fatias: cap.nota, largura: M.colNota, capPrimeira, M, espacos, avisos, ancoras }),
        texto,
      };
    // A prancha ocupa a folha inteira: a coluna de notas NÃO gasta uma página
    // nela — o conteúdo dela atravessa a prancha e continua depois.
    let iNota = 0;
    let primeira = true;
    for (const tp of colunas.texto) {
      if (tp.paginaEspecial) {
        if (frenteVerso) {
          const proximaParidade = (paginas.length + 1) % 2 === 0 ? 'par' : 'impar';
          const alvo = tp.paginaEspecial.paridadeAlvo || 'impar';
          // 'qualquer': a folha segue na próxima, par ou ímpar. O guia UNIP
          // (3.2.1.14) manda o sumário começar no anverso e concluir no verso.
          if (alvo !== 'qualquer' && proximaParidade !== alvo) paginas.push({
            itens: [], rodape: [], notas: [], usado: 0, semFolio: true, contaFolha: false, paginaEmBrancoUnip: true,
            nota: { itens: [], rodape: [] }, texto: { itens: [], rodape: [] },
          });
        }
        paginas.push({ paginaEspecial: tp.paginaEspecial, nota: { itens: [], rodape: [] }, texto: { itens: [], rodape: [] } });
        continue;
      }
      if (tp.prancha) {
        // A figura na dobra é UMA imagem partida entre as duas páginas do par:
        // a ímpar recebe a metade esquerda e a par a direita. Se a primeira
        // metade cair numa página par, no livro as duas saem trocadas — é o
        // que este aviso diz (o editor não inventa uma página para consertar).
        if (tp.prancha.dobra === 'esquerda' && (paginas.length + 1) % 2 === 0) {
          avisos.push('a figura na dobra começa numa página par: no livro as metades saem trocadas '
            + '(a página da esquerda mostra a metade direita). Encaixe a prancha numa página ímpar.');
        }
        // Página inteira: sem colunas. As duas entram vazias para a folha ter a
        // MESMA forma das outras (o resto do app percorre `p.nota`/`p.texto`).
        paginas.push({
          prancha: tp.prancha, semFolio: tp.prancha.escuro, numero: 0,
          nota: { itens: [], rodape: [] }, texto: { itens: [], rodape: [] },
        });
        continue;
      }
      const nota = colunas.nota[iNota] || { itens: [], rodape: [] };
      const cabecalho = primeira ? htmlCabecalho : null;
      if (!tp.itens.length && !cabecalho && todasNotasVinculadas && !tp.colunasPoster) continue;
      // Página sem nada NÃO é página: ela nasce quando o capítulo abre com uma
      // prancha (o `distribuir` reserva a folha do cabeçalho antes dela) e o
      // cabeçalho não existe. O número do fólio também não pode andar por causa
      // dela — é o mesmo motivo pelo qual o `.cls` não cria página vazia.
      if (!tp.itens.length && !nota.itens.length && !nota.rodape?.length && !cabecalho && !tp.colunasPoster) continue;
      iNota += 1;
      // Norma UNIFESP 2.6: "a página de início de cada seção é contada, porém
      // NÃO é numerada" — e, com divisórias, "estas também são contadas, porém
      // não são numeradas". O `semFolio` só esconde o número; a contagem segue.
      const abreSecao = !!cabecalho && primeira;
      // Cabeçalho CORRENTE da UNIFESP (norma 2.6, "se quiser"): as folhas de
      // continuação imprimem o nome da seção e a página no alto, à direita. A
      // folha de abertura não o leva — ela já traz o próprio título.
      const corrente = (perfil === 'tese-ita' || perfil === 'tg-ita')
        ? (!abreSecao ? cap.cabecalho?.marcaCorrente : undefined)
        : (perfil === 'tese-unifesp' || perfil === 'nuwell-report') && !abreSecao && cap.cabecalho?.tituloSecao
          ? cap.cabecalho.tituloSecao : undefined;
      paginas.push({
        secaoDocumento: cap.cabecalho?.id === '__referencias' ? 'bibliografia' : 'conteudo',
        capitulo: cabecalho,
        capituloId: cabecalho ? cap.cabecalho.id : undefined,
        // ita.cls: a folha que abre o capítulo é `plain` (sem cabeçalho nem número), mas conta.
        semFolio: (perfil === 'tese-unifesp' || perfil === 'tese-ita' || perfil === 'tg-ita') && abreSecao ? true : undefined,
        cabecalhoCorrente: corrente,
        ...(editorial ? paginaDoLivro(abreSecao) : {}),
        nota, texto: tp,
      });
      primeira = false;
    }
    while (iNota < colunas.nota.length) {
      const nota = colunas.nota[iNota++];
      if (!nota.itens.length && !nota.rodape?.length) continue;
      paginas.push({ secaoDocumento: cap.cabecalho?.id === '__referencias' ? 'bibliografia' : 'conteudo', nota, texto: { itens: [], rodape: [] } });
    }
  }

  return paginas;
}

/**
 * Numeração dos fólios. O `.cls` numera TODA página com o próprio número
 * (l.195): é o desenho da página par, que o editor chama de modo página simples.
 *
 * Saem DOIS textos por página, porque quem escolhe qual mostrar é o modo de
 * exibição — e essa escolha é do CSS, para trocar de modo não precisar
 * repaginar (ver o bloco `.folio` no `artbook.css`):
 *
 *   folioSimples -> o PRÓPRIO número (n). É o que o `.cls` faz e o que o modo
 *                   página simples mostra.
 *   folio        -> o fólio de abertura ("n-1–n" na par), que só existe no modo
 *                   revista do editor: com as duas páginas lado a lado, o
 *                   intervalo diz o que a página sozinha não diria. NÃO tem
 *                   equivalente na classe — é convenção de tela.
 *
 * Página sem fólio (prancha escura, `\thispagestyle{empty}`) não leva nenhum dos
 * dois: nem régua, nem número.
 */
export function numerarFolios(paginas: any[], perfil = ''): void {
  const total = paginas.length;
  const romano = (valor: number): string => {
    const pares: Array<[number, string]> = [[1000, 'm'], [900, 'cm'], [500, 'd'], [400, 'cd'], [100, 'c'], [90, 'xc'], [50, 'l'], [40, 'xl'], [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']];
    let n = valor;
    let resultado = '';
    for (const [valorSimbolo, simbolo] of pares) while (n >= valorSimbolo) { resultado += simbolo; n -= valorSimbolo; }
    return resultado;
  };
  // Contador de FÓLIO, separado do número da página. A capa é a "parte externa"
  // do trabalho: ela existe, é a página 1 para a navegação, mas NÃO entra na
  // contagem da numeração. A NBR 14724:2024 §5.3 e o modelo do ITA ("todas as
  // folhas, a partir da folha de rosto, inclusive, devem ser contadas") e a
  // norma da UNIFESP 2.6 ("a folha de rosto e o seu verso são contadas... a
  // indicação de número deverá figurar a partir da folha iii") dizem o mesmo:
  // contar começa no ROSTO. Quem não conta se marca com `contaFolha: false`.
  let folioContado = 0;
  paginas.forEach((p, idx) => {
    const n = idx + 1;
    p.numero = n;
    p.paridade = n % 2 === 0 ? 'par' : 'impar';
    // No livro, a capa é a página 1, embora o número fique oculto.
    if (perfil.startsWith('rose-editorial-')) folioContado = n;
    else if (p.contaFolha !== false && !(p.paginaEspecial && p.paginaEspecial.contaFolha === false)) folioContado += 1;
    if (perfil === 'tcc-unip') {
      if (p.paginaEspecial) {
        p.folio = ''; p.folioSimples = '';
        return;
      }
      const contadasAntes = paginas.slice(0, idx).reduce((soma: number, anterior: any) => {
        // A folha em branco de paridade tem `contaFolha: false` e NAO entra na
        // conta — e o que o manual da UNIP pede ("nao contar o verso").
        if (anterior.contaFolha === false) return soma;
        if (anterior.paginaEspecial) return soma + (anterior.paginaEspecial.contaFolha === false ? 0 : 1);
        return soma + 1;
      }, 0);
      const numeroImpressao = contadasAntes + 1;
      p.numeroImpresso = numeroImpressao;
      p.folioSimples = String(numeroImpressao);
      p.folio = String(numeroImpressao);
      if (p.semFolio) { p.folio = ''; p.folioSimples = ''; }
      return;
    }
    if (p.paginaEspecial) {
      if (p.paginaEspecial.semFolio) { p.folio = ''; p.folioSimples = ''; return; }
      p.folio = romano(folioContado);
      p.folioSimples = p.folio;
      return;
    }
    // A página pode já ter sido marcada como sem fólio (prancha escura, que usa
    // \thispagestyle{empty}): aí ela não leva régua nem número.
    if (p.semFolio) { p.folio = ''; p.folioSimples = ''; return; }
    // A folha de continuação da UNIFESP leva o número no CABEÇALHO CORRENTE, e
    // não no canto: guarda o número e não deixa o fólio aparecer duas vezes.
    if (p.cabecalhoCorrente) {
      p.numeroCorrente = `${folioContado}`;
      if (perfil === 'tese-unifesp' || perfil === 'tese-ita' || perfil === 'tg-ita') {
        p.folio = ''; p.folioSimples = '';
        return;
      }
    }
    if (perfil.startsWith("rose-editorial-")) p.numeroImpresso = folioContado;
    p.folioSimples = `${folioContado}`;
    if (folioContado % 2 === 0) p.folio = `${folioContado - 1}–${folioContado}`;
    else if (folioContado === total) p.folio = `${folioContado}`;
    // Ímpar com a página seguinte sem fólio: o par sai nela (modo revista).
    else if (paginas[idx + 1]?.semFolio) p.folio = `${folioContado}–${folioContado + 1}`;
    else p.folio = '';
  });
  registrarDiagnostico('paginador', 'numeracao-folios', {
    total: paginas.length,
    paginas: paginas.map((p) => ({
      numero: p.numero,
      id: p.paginaEspecial?.id || (p.prancha ? 'prancha' : (p.capituloId || 'texto')),
      folio: p.folioSimples,
      semFolio: Boolean(p.paginaEspecial?.semFolio || p.semFolio),
    })),
  });
}
