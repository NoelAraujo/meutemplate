/**
 * Estado da ligação entre a folha e os arquivos de um projeto LaTeX importado.
 * A lógica é pura e mora em `latex/projeto-vivo.mts`; aqui ficam o documento aberto,
 * a última leitura dos arquivos e as imagens que ainda precisam de versão para a folha.
 */
import * as st from '../state.ts';
import { arquivosDoProjeto, escreverArquivo, temArquivosOriginais } from '../latex/arquivos-projeto.mts';
import {
  casarLeituras, casarPorOrigem, codigoParaFolha, faixasDosLidos, folhaParaCodigo, lerProjeto, origensDe,
  type BlocoLido, type ImagensDoProjeto, type Leitura,
} from '../latex/projeto-vivo.mts';
import { aplicarTroca, edicaoSegura, trocaPorOrigem } from '../latex/formula-origem-edicao.mts';
import { pretextuaisGerados } from '../latex/pretextuais-gerados.mts';
import { formulaImpressa } from '../latex/formula-impressa.mts';
import { trechoImpresso } from '../latex/captura-argumentos.mts';
import { codigoNaLinha, deslocarFonte, deslocarMapa, diferenca, linhaNoCodigo, linhasDaFonte, mapearLinhas, type FonteDaLinha, type LinhaImpressa, type Trecho } from '../latex/linhas-impressas.mts';
import { blocoDaPeca, pecasDoBloco, reunirParagrafos, trocarPecas, type Peca, type Posicao } from '../latex/paragrafo-impresso.mts';
import type { Faixa } from '../latex/faixas.mts';
import { mimeDaImagem, MIME_TIKZ } from '../latex/imagens.mts';
import type { FonteLinha } from '../latex/projeto.mts';
import { guardarImagensImportadas } from './importar-latex-imagens.mts';
import { gravarImagemNaPastaDoProjeto, lerArquivoGuardado } from './persistencia.mts';

interface Importacao {
  arquivoPrincipal?: string;
  imagens?: ImagensDoProjeto;
  origensBlocos?: Record<string, FonteLinha>;
  desatualizada?: boolean;
}

export interface Resultado {
  avisos: string[]; folhaMudou: boolean; codigoMudou: boolean;
  /** Onde a edição da folha caiu no código. */
  onde?: Trecho;
}
const NADA: Resultado = { avisos: [], folhaMudou: false, codigoMudou: false };

export function criarProjetoVivo(aoChegarImagem: () => void) {
  let lidos: BlocoLido[] = [];
  /** Texto de cada arquivo na última leitura: se mudou por fora (desfazer, outro projeto), relê. */
  let vista: Map<string, string | undefined> | null = null;
  let incompleto = false;
  let recusados = new Set<string>();
  /** O texto de cada trecho impresso das páginas compiladas, e o de cada parágrafo, para ver o que mudou. */
  let linhas = new Map<string, string>();
  let paragrafos = new Map<string, string>();
  /** De que ponto do `.tex` veio cada trecho impresso; refeito quando algum texto muda. */
  let mapa: Map<string, Trecho> | null = null;
  let gerados = new Map<string, Trecho | null>();
  let preparando = false;
  const semConversao = new Set<string>();

  const importacao = (): Importacao => (st.doc.metadadosAcademicos?.importacaoLatex ?? {}) as Importacao;
  const anotar = (novo: Importacao): void => {
    st.doc.metadadosAcademicos = { ...st.doc.metadadosAcademicos, importacaoLatex: { ...importacao(), ...novo } };
  };
  const ativo = (): boolean => temArquivosOriginais(st.doc.blocks);
  const compilado = (): boolean => !!st.doc.metadadosAcademicos?.folhasLatex;
  const principal = (): string => {
    const declarado = importacao().arquivoPrincipal ?? '';
    const arquivos = arquivosDoProjeto(st.doc.blocks);
    return arquivos.has(declarado) ? declarado
      : [...arquivos.values()].find((a) => /\\documentclass/u.test(a.texto ?? ''))?.caminho ?? [...arquivos.keys()][0] ?? '';
  };
  const textos = (): Map<string, string | undefined> =>
    new Map([...arquivosDoProjeto(st.doc.blocks)].map(([caminho, { texto }]) => [caminho, texto]));
  const iguais = (a: Map<string, string | undefined>, b: Map<string, string | undefined>): boolean =>
    a.size === b.size && [...a].every(([caminho, texto]) => b.has(caminho) && b.get(caminho) === texto);
  const ler = (blocos: readonly st.BlocoEstado[] = st.doc.blocks): Leitura =>
    lerProjeto(blocos, principal(), importacao().imagens ?? {}, st.novoIdBloco);
  const guardar = (blocos: st.BlocoEstado[]): void => {
    st.aplicarBlocos(blocos, { selecao: st.selecao, semHistorico: true });
    st.agendarSalvar();
  };
  const fixar = (novos: BlocoLido[]): void => {
    lidos = novos;
    incompleto = false;
    vista = textos();
    anotar({ origensBlocos: origensDe(novos) });
  };
  const retratar = (bloco: st.BlocoEstado): void => {
    const pecas = pecasDoBloco(bloco);
    for (const { id, texto } of pecas) linhas.set(id, texto);
    if (pecas.length) paragrafos.set(bloco.id, String(bloco.dados.texto ?? ''));
  };
  const retratarLinhas = (): void => {
    gerados = pretextuaisGerados(st.doc.blocks);
    linhas = new Map();
    paragrafos = new Map();
    st.doc.blocks.forEach(retratar);
    mapa = null;
  };
  const mapaDasLinhas = (): Map<string, Trecho> => {
    mapa ??= mapearLinhas(st.doc.blocks.filter(b => !gerados.has(b.id)).flatMap(pecasDoBloco).filter(({ id }) => linhas.has(id))
      .map(({ id, pos: { par, glifos, pagina, y, fonte, hifen } }): LinhaImpressa => ({ id, texto: linhas.get(id)!, par, glifos, pagina, y, fonte, hifen })), textos(), principal());
    return mapa;
  };
  /** De onde veio o parágrafo inteiro: do primeiro ao último trecho dele no mesmo arquivo. */
  const trechoDoParagrafo = (bloco: st.BlocoEstado, achar: (id: string) => Trecho | undefined): Trecho | undefined => {
    const trechos = pecasDoBloco(bloco).map(({ id }) => achar(id)).filter((t) => t !== undefined);
    if (trechos.length < 2) return trechos[0];
    const { arquivo } = trechos[0];
    const juntos = trechos.filter((t) => t.arquivo === arquivo);
    return { arquivo, de: Math.min(...juntos.map(({ de }) => de)), ate: Math.max(...juntos.map(({ ate }) => ate)) };
  };
  /** Mantém a origem das linhas impressas em dia quando o arquivo ganha ou perde linhas. */
  const acompanhar = (blocos: st.BlocoEstado[], caminho: string, antes: string, depois: string): st.BlocoEstado[] => blocos.map((bloco) => {
    const pos = bloco.dados.posLatex as (Posicao & { pecas?: Peca[] }) | undefined;
    if (!pos) return bloco;
    const mover = <T extends { fonte?: FonteDaLinha }>(parte: T): T => {
      const fonte = parte.fonte && deslocarFonte(parte.fonte, caminho, antes, depois);
      return fonte === parte.fonte ? parte : { ...parte, fonte };
    };
    const pecas = pos.pecas?.map(mover);
    const posLatex = pecas?.some((peca, i) => peca !== pos.pecas![i]) ? { ...pos, pecas } : mover(pos);
    return posLatex === pos ? bloco : { ...bloco, dados: { ...bloco.dados, posLatex } };
  });
  /** Leva ao documento o texto novo de alguns trechos impressos. */
  const escreverPecas = (novos: ReadonlyMap<string, string>): void => {
    for (const id of new Set([...novos.keys()].map(blocoDaPeca))) {
      const bloco = st.doc.blocks.find((b) => b.id === id);
      if (!bloco) continue;
      const { texto, posLatex } = trocarPecas(bloco, novos);
      st.updateDados(id, 'texto', texto);
      st.updateDados(id, 'posLatex', posLatex);
      retratar(bloco);
    }
  };
  /** Compilado antes de o compilador informar a origem das linhas: basta recompilar uma vez. */
  const semOrigem = (): boolean => !st.doc.blocks.some((b) => pecasDoBloco(b).some(({ pos }) => pos.fonte));
  /** O primeiro arquivo que mudou e o trecho novo dele. */
  const ondeMudou = (antes: Map<string, string | undefined>): Trecho | undefined => {
    for (const [arquivo, texto] of textos()) {
      const velho = antes.get(arquivo);
      if (texto === undefined || velho === undefined || texto === velho) continue;
      const { de, ateDepois } = diferenca(velho, texto);
      return { arquivo, de, ate: ateDepois };
    }
    return undefined;
  };

  /** Deixa a última leitura de acordo com os arquivos do documento. Devolve se a folha ganhou blocos. */
  function garantir(): boolean {
    const agora = textos();
    if (vista && iguais(vista, agora)) return false;
    vista = agora;
    recusados = new Set();
    if (compilado()) {
      // Projeto importado quando cada linha impressa era um bloco.
      const reunidos = reunirParagrafos(st.doc.blocks);
      const juntou = reunidos !== st.doc.blocks;
      if (juntou) guardar(reunidos);
      retratarLinhas();
      return juntou;
    }
    let leitura: Leitura;
    try { leitura = ler(); } catch { incompleto = true; return false; }
    const casados = casarPorOrigem(leitura.blocos, st.doc.blocks, importacao().origensBlocos ?? {});
    if (casados.novos.size) {
      guardar(codigoParaFolha(st.doc.blocks, casados.lidos.filter((b) => !casados.novos.has(b.id)), casados.lidos));
    }
    fixar(casados.lidos);
    void prepararImagens(leitura.semImagem);
    return casados.novos.size > 0;
  }

  /** Relê os arquivos já gravados no documento e leva a diferença à folha. */
  function reler(): Resultado {
    if (compilado()) { gerados = pretextuaisGerados(st.doc.blocks); vista = textos(); anotar({ desatualizada: true }); st.agendarSalvar(); return { ...NADA, codigoMudou: true }; }
    let leitura: Leitura;
    try { leitura = ler(); } catch {
      incompleto = true;
      vista = textos();
      st.agendarSalvar();
      return { ...NADA, codigoMudou: true, avisos: ['O código ainda está incompleto. A folha espera o resto.'] };
    }
    const novos = casarLeituras(lidos, leitura.blocos);
    const folha = codigoParaFolha(st.doc.blocks, lidos, novos);
    const folhaMudou = folha.length !== st.doc.blocks.length || folha.some((bloco, i) => bloco !== st.doc.blocks[i]);
    if (folhaMudou) guardar(folha);
    else st.agendarSalvar();
    fixar(novos);
    void prepararImagens(leitura.semImagem);
    return { ...NADA, codigoMudou: true, folhaMudou };
  }

  /** Converte as imagens e os desenhos que o código passou a citar. */
  async function prepararImagens(pedidas: Leitura['semImagem']): Promise<void> {
    const novas = pedidas.filter(({ chave }) => !semConversao.has(chave));
    if (preparando || !novas.length) return;
    preparando = true;
    const documento = importacao().arquivoPrincipal;
    try {
      const arquivos = arquivosDoProjeto(st.doc.blocks);
      const entradas: Record<string, (typeof novas)[number]['imagem']> = {};
      for (const { chave, imagem } of novas) {
        semConversao.add(chave);
        if (imagem.mime === MIME_TIKZ) { entradas[chave] = imagem; continue; }
        const asset = arquivos.get(chave)?.asset;
        const dados = asset ? await lerArquivoGuardado(asset) : null;
        const mime = dados && mimeDaImagem(chave, dados);
        if (dados && mime) entradas[chave] = { mime, dados };
      }
      const { urls, dimensoes, blobsPorNome } = await guardarImagensImportadas(entradas, { modoLocal: true });
      for (const [nome, blob] of blobsPorNome) await gravarImagemNaPastaDoProjeto(`imagens/${nome}`, blob);
      if (!urls.size || importacao().arquivoPrincipal !== documento) return;
      anotar({ imagens: { ...importacao().imagens, ...Object.fromEntries([...urls].map(([chave, url]) => [chave, { url, ...dimensoes.get(chave) }])) } });
      for (const chave of urls.keys()) semConversao.delete(chave);
      if (reler().folhaMudou) aoChegarImagem();
    } catch { /* a figura fica sem arquivo, como na importação */ } finally { preparando = false; }
  }

  return {
    ativo, compilado, principal, garantir,
    desatualizado: (): boolean => compilado() && (!!importacao().desatualizada || semOrigem()),
    semOrigem: (): boolean => compilado() && semOrigem(),
    temRecusas: (): boolean => recusados.size > 0,
    textos,
    faixas(caminho: string, texto: string): Faixa[] {
      if (!compilado()) return incompleto ? [] : faixasDosLidos(lidos, caminho, texto);
      // Sumário e cabeçalhos repetem trechos do corpo: no editor, cada ponto do código é de uma linha só.
      let fim = -1;
      const faixas: Faixa[] = [];
      const navegacao = new Map(mapaDasLinhas());
      for (const [id, comando] of gerados) if (comando) navegacao.set(id, comando);
      for (const faixa of [...navegacao].filter(([, t]) => t.arquivo === caminho).map(([id, { de, ate }]) => ({ id: blocoDaPeca(id), de, ate }))
        .sort((a, b) => a.de - b.de || b.ate - a.ate)) {
        if (faixa.de < fim) continue;
        fim = faixa.ate;
        // As linhas seguidas de um parágrafo são uma faixa só; uma nota de rodapé no meio dele o divide.
        if (faixas.at(-1)?.id === faixa.id) faixas.at(-1)!.ate = fim; else faixas.push(faixa);
      }
      return faixas;
    },
    arquivoDoBloco(id: string): string | null {
      return (compilado() ? this.trechoDaLinha(id)?.arquivo : lidos.find((b) => b.id === id)?.fonte?.arquivo) ?? null;
    },
    /** De onde veio um parágrafo, ou só um trecho impresso dele, inclusive os que repetem um título no sumário. */
    trechoDaLinha(id: string): Trecho | undefined {
      const bloco = compilado() ? st.doc.blocks.find((b) => b.id === blocoDaPeca(id)) : undefined;
      if (!bloco) return undefined;
      if (gerados.has(bloco.id)) return gerados.get(bloco.id) ?? undefined;
      const arquivos = textos();
      const achado = trechoDoParagrafo(bloco, (peca) => (id === bloco.id || id === peca ? trechoImpresso(peca, mapaDasLinhas(), linhas, arquivos) : undefined));
      if (achado) return achado;
      const fonte = pecasDoBloco(bloco).find((peca) => peca.pos.fonte && (id === bloco.id || id === peca.id))?.pos.fonte;
      return fonte && linhasDaFonte(fonte, arquivos);
    },
    /** Código → folha. */
    escrever(caminho: string, texto: string): Resultado {
      garantir();
      const antes = arquivosDoProjeto(st.doc.blocks).get(caminho)?.texto;
      if (antes === texto) return NADA;
      const formula = compilado() && antes !== undefined ? formulaImpressa(st.doc.blocks.filter(b => !gerados.has(b.id)), caminho, antes, texto) : undefined;
      const linha = formula === undefined && compilado() && antes !== undefined ? codigoNaLinha(antes, texto, caminho, mapaDasLinhas(), linhas) : null;
      // A mudança atravessa linhas impressas: procura no parágrafo inteiro.
      const paragrafo = formula === undefined && !linha && compilado() && antes !== undefined ? codigoNaLinha(antes, texto, caminho, new Map(st.doc.blocks.flatMap((b) => {
        const trecho = paragrafos.has(b.id) && trechoDoParagrafo(b, (id) => mapa?.get(id));
        return trecho ? [[b.id, trecho]] : [];
      })), paragrafos) : null;
      const blocos = escreverArquivo(st.doc.blocks, caminho, texto);
      guardar(compilado() && antes !== undefined ? acompanhar(blocos, caminho, antes, texto) : blocos);
      if (mapa && antes !== undefined) mapa = deslocarMapa(mapa, caminho, antes, texto);
      if (linha) {
        escreverPecas(new Map([...(linha.limpar ?? []).map((id): [string, string] => [id, '']), [linha.id, linha.texto]]));
        const trecho = mapa?.get(linha.id);
        if (trecho) mapa!.set(linha.id, { ...trecho, vazioEm: linha.vazioEm });
      }
      const atualizado = formula ?? paragrafo;
      if (atualizado) {
        st.updateDados(atualizado.id, 'texto', atualizado.texto);
        if (formula) st.updateDados(formula.id, 'posLatex', formula.posLatex);
        retratar(st.doc.blocks.find((b) => b.id === atualizado.id)!);
      }
      const r = reler();
      return linha || atualizado ? { ...r, folhaMudou: true } : r;
    },
    /** Arquivo criado, renomeado, movido ou excluído. */
    trocarArquivos(blocos: st.BlocoEstado[], novoPrincipal?: string): Resultado {
      garantir();
      st.checkpoint();
      if (novoPrincipal) anotar({ arquivoPrincipal: novoPrincipal });
      guardar(blocos);
      semConversao.clear();
      return reler();
    },
    /** Folha → código. */
    sincronizarFolha(): Resultado {
      const folhaMudou = garantir();
      if (incompleto) return { ...NADA, folhaMudou };
      const antesDaFolha = textos();
      if (compilado()) {
        let blocos = st.doc.blocks;
        const avisos: string[] = [];
        for (const bloco of st.doc.blocks) {
          if (gerados.has(bloco.id)) continue;
          const antes = paragrafos.get(bloco.id);
          const agora = String(bloco.dados.texto ?? '');
          if (antes === undefined || antes.trim() === agora.trim()) continue;
          const fontes = new Map([...arquivosDoProjeto(blocos)].map(([c, a]) => [c, a.texto]));
          const origem = (id: string): Trecho | undefined => (blocos === st.doc.blocks ? trechoImpresso(id, mapaDasLinhas(), linhas, antesDaFolha) : undefined);
          const mudadas = pecasDoBloco(bloco).filter(({ id, texto }) => linhas.get(id) !== texto);
          // Fórmula com origem (arquivo, linha, ordem): só o intervalo dela muda; sem intervalo seguro, não escreve.
          const formula = mudadas.length > 0 && mudadas.every((m) => m.pos.origem && m.pos.formula !== undefined && m.pos.formula === mudadas[0].pos.formula)
            ? mudadas[0].pos : undefined;
          if (formula) {
            const interno = pecasDoBloco(bloco).filter((p) => p.pos.formula === formula.formula).map((p) => p.texto).join('')
              .trim().replace(/^\$(.*)\$$/su, '$1');
            const irmas = st.doc.blocks.flatMap((b) => pecasDoBloco(b).filter((p) => p.pos.formula !== undefined && p.pos.origem).map((p) => p.pos.origem!));
            const t = edicaoSegura(formula.origem!, irmas, interno) ? trocaPorOrigem(fontes, formula.origem!, interno) : null;
            if (t) blocos = escreverArquivo(blocos, t.arquivo, aplicarTroca(fontes.get(t.arquivo)!, t));
            else { recusados.add(bloco.id); avisos.push('Não gravei esta fórmula no .tex (vários fragmentos, nome de função, várias linhas ou $$). O texto digitado foi mantido; faça a edição no código.'); }
            if (t) retratar(bloco);
            continue;
          }
          const onde = mudadas.length === 1 ? origem(mudadas[0].id) : undefined;
          // Dentro de um trecho impresso, o lugar é exato; se a edição atravessa linhas, vale o parágrafo.
          const troca = (onde && linhaNoCodigo(fontes, linhas.get(mudadas[0].id)!, mudadas[0].texto, onde))
            ?? linhaNoCodigo(fontes, antes, agora, trechoDoParagrafo(bloco, origem));
          if (troca) {
            const fonte = arquivosDoProjeto(blocos).get(troca.arquivo)!.texto!;
            blocos = escreverArquivo(blocos, troca.arquivo, fonte.slice(0, troca.de) + troca.texto + fonte.slice(troca.ate));
          }
          else { recusados.add(bloco.id); avisos.push('Não encontrei no .tex de onde vem esta linha. Faça a edição no código.'); }
          retratar(bloco);
        }
        const codigoMudou = blocos !== st.doc.blocks;
        if (codigoMudou) {
          mapa = null;
          anotar({ desatualizada: true });
          guardar(blocos);
          vista = textos();
        }
        return { avisos: [...new Set(avisos)], codigoMudou, folhaMudou, onde: ondeMudou(antesDaFolha) };
      }
      const r = folhaParaCodigo(st.doc.blocks, lidos, (blocos) => ler(blocos).blocos, recusados);
      for (const chave of r.recusados) recusados.add(chave);
      if (r.mudou) { guardar(r.blocos); fixar(r.lidos); }
      return { avisos: r.avisos, codigoMudou: r.mudou, folhaMudou, onde: r.mudou ? ondeMudou(antesDaFolha) : undefined };
    },
    /** Depois de desfazer ou trocar de documento. */
    esquecer(): void { vista = null; },
  };
}
