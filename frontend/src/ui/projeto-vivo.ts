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
import { trechoImpresso } from '../latex/captura-argumentos.mts';
import { codigoNaLinha, deslocarFonte, deslocarMapa, diferenca, linhaNoCodigo, linhasDaFonte, mapearLinhas, type FonteDaLinha, type LinhaImpressa, type Trecho } from '../latex/linhas-impressas.mts';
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
  /** Nas páginas compiladas cada bloco é uma linha impressa; guarda o texto dela para ver o que mudou. */
  let linhas = new Map<string, string>();
  /** De que trecho do `.tex` veio cada linha impressa; refeito quando algum texto muda. */
  let mapa: Map<string, Trecho> | null = null;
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
  const retratarLinhas = (): void => {
    linhas = new Map(st.doc.blocks.filter((b) => b.dados.posLatex).map((b) => [b.id, String(b.dados.texto ?? '')]));
    mapa = null;
  };
  const mapaDasLinhas = (): Map<string, Trecho> => {
    mapa ??= mapearLinhas(st.doc.blocks.flatMap((b): LinhaImpressa[] => (linhas.has(b.id)
      ? [{ id: b.id, texto: linhas.get(b.id)!, ...(b.dados.posLatex as Pick<LinhaImpressa, 'par' | 'glifos' | 'pagina' | 'y' | 'fonte' | 'hifen'>) }] : [])), textos(), principal());
    return mapa;
  };
  /** Mantém a origem das linhas impressas em dia quando o arquivo ganha ou perde linhas. */
  const acompanhar = (blocos: st.BlocoEstado[], caminho: string, antes: string, depois: string): st.BlocoEstado[] => blocos.map((bloco) => {
    const pos = bloco.dados.posLatex as { fonte?: FonteDaLinha } | undefined;
    if (!pos?.fonte) return bloco;
    const fonte = deslocarFonte(pos.fonte, caminho, antes, depois);
    return fonte === pos.fonte ? bloco : { ...bloco, dados: { ...bloco.dados, posLatex: { ...pos, fonte } } };
  });
  /** Compilado antes de o compilador informar a origem das linhas: basta recompilar uma vez. */
  const semOrigem = (): boolean => !st.doc.blocks.some((b) => (b.dados.posLatex as { fonte?: unknown } | undefined)?.fonte);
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
    if (compilado()) { retratarLinhas(); return false; }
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
    if (compilado()) { vista = textos(); anotar({ desatualizada: true }); st.agendarSalvar(); return { ...NADA, codigoMudou: true }; }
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
      return [...mapaDasLinhas()].filter(([, t]) => t.arquivo === caminho).map(([id, { de, ate }]) => ({ id, de, ate }))
        .sort((a, b) => a.de - b.de || b.ate - a.ate)
        .filter((faixa) => { if (faixa.de < fim) return false; fim = faixa.ate; return true; });
    },
    arquivoDoBloco(id: string): string | null {
      return (compilado() ? this.trechoDaLinha(id)?.arquivo : lidos.find((b) => b.id === id)?.fonte?.arquivo) ?? null;
    },
    /** O trecho de uma linha impressa, inclusive as que repetem um título no sumário. */
    trechoDaLinha(id: string): Trecho | undefined {
      if (!compilado()) return undefined;
      const fonte = (st.doc.blocks.find((b) => b.id === id)?.dados.posLatex as { fonte?: FonteDaLinha } | undefined)?.fonte;
      return trechoImpresso(id, mapaDasLinhas(), linhas, textos()) ?? (fonte && linhasDaFonte(fonte, textos()));
    },
    /** Código → folha. */
    escrever(caminho: string, texto: string): Resultado {
      garantir();
      const antes = arquivosDoProjeto(st.doc.blocks).get(caminho)?.texto;
      if (antes === texto) return NADA;
      const linha = compilado() && antes !== undefined ? codigoNaLinha(antes, texto, caminho, mapaDasLinhas(), linhas) : null;
      const blocos = escreverArquivo(st.doc.blocks, caminho, texto);
      guardar(compilado() && antes !== undefined ? acompanhar(blocos, caminho, antes, texto) : blocos);
      if (mapa && antes !== undefined) mapa = deslocarMapa(mapa, caminho, antes, texto);
      if (linha) {
        for (const id of linha.limpar ?? []) {
          if (!linhas.get(id)) continue;
          st.updateDados(id, 'texto', '');
          linhas.set(id, '');
        }
        st.updateDados(linha.id, 'texto', linha.texto);
        linhas.set(linha.id, linha.texto);
        const trecho = mapa?.get(linha.id);
        if (trecho) mapa!.set(linha.id, { ...trecho, vazioEm: linha.vazioEm });
      }
      const r = reler();
      return linha ? { ...r, folhaMudou: true } : r;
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
          const antes = linhas.get(bloco.id);
          const agora = String(bloco.dados.texto ?? '');
          if (antes === undefined || antes.trim() === agora.trim()) continue;
          const troca = linhaNoCodigo(new Map([...arquivosDoProjeto(blocos)].map(([c, a]) => [c, a.texto])), antes, agora,
            blocos === st.doc.blocks ? trechoImpresso(bloco.id, mapaDasLinhas(), linhas, antesDaFolha) : undefined);
          if (troca) {
            const fonte = arquivosDoProjeto(blocos).get(troca.arquivo)!.texto!;
            blocos = escreverArquivo(blocos, troca.arquivo, fonte.slice(0, troca.de) + troca.texto + fonte.slice(troca.ate));
          }
          else { recusados.add(bloco.id); avisos.push('Não encontrei no .tex de onde vem esta linha. Faça a edição no código.'); }
          linhas.set(bloco.id, agora);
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
