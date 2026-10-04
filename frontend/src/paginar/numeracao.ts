// filepath: web/src/paginar/numeracao.ts
// ============================================================================
// NUMERAÇÃO E CITAÇÕES — o que o documento "conta" antes de paginar.
//
// Numeração dinâmica, como o LaTeX: capítulos, seções, figuras, programas,
// tabelas e equações ganham número na ordem em que aparecem, e cada `etiqueta`
// do usuário vira um rótulo resolvível por `\ref{}`. Em paralelo, decide-se
// quais referências entram na lista e com que ano (2020a/2020b), como o
// abntex2-alf. Nada aqui toca o DOM — só lê `doc`/`registry`.
// ============================================================================

import { TIPO_BLOCO } from '../constants.ts';
import { chavesCitadas, desambiguar, chaveDeOrdem } from '../bibliografia.ts';
import { normalizarFigura } from '../math/figuras.ts';
import { linhasComFigura } from '../blocks/prancha.mts';
import { letraDaSubfigura } from '../perfis/figura-composta-ita.mts';

/**
 * Todos os textos do documento, para descobrir quais referências foram citadas.
 * Percorre os dados de TODO bloco (menos os `referencia`, para que uma citação
 * escrita dentro de uma referência não conte).
 */
function textosDoDocumento(blocks: any[]): string[] {
  const textos: string[] = [];
  const visitar = (v: any): void => {
    if (typeof v === 'string') textos.push(v);
    else if (v && typeof v === 'object') Object.values(v).forEach(visitar);
  };
  for (const b of blocks) if (b.tipo !== TIPO_BLOCO.REFERENCIA) visitar(b.dados);
  return textos;
}

/**
 * Numeração dinâmica, como o LaTeX: capítulos, seções, figuras, programas,
 * tabelas e equações ganham número na ordem em que aparecem, e cada `etiqueta`
 * do usuário vira um rótulo resolvível por `\ref{}`.
 */
export function numerarBlocos(doc: any): { numeros: Map<string, string>; rotulos: Map<string, any> } {
  const numeros = new Map<string, string>();
  const prefixo = new Map<string, string>();
  // rótulo escrito pelo usuário -> { tipo, nome, numero }: é o que resolve
  // `\ref{fig:x}` no texto e o `\label{}` do .tex exportado.
  const rotulos = new Map<string, any>();
  // No Artbook, flutuantes e equações correm pelo documento inteiro. O perfil
  // TG ITA também mantém a contagem de programas global, mas reinicia figuras,
  // tabelas e equações em cada capítulo, como o exemplo 4.1 do modelo.
  const contagem: Record<string, number> = { capitulo: 0, secao: 0, subsecao: 0, subsubsecao: 0, figura: 0, programa: 0, equacao: 0, tabela: 0 };
  const tgIta = doc.estilo?.id === 'tg-ita';
  const tccUnip = doc.estilo?.id === 'tcc-unip';
  const contagemPorCapitulo: Record<string, number> = { figura: 0, equacao: 0, tabela: 0 };
  const contagensPosTextuais = new Map<string, any>();

  /** Etiqueta escrita pelo usuário -> o que o `\ref{}` resolve. */
  const registrarRotulo = (etiqueta: any, tipo: string, nome: string, numero: string, id: string): void => {
    const chave = String(etiqueta || '').trim();
    if (chave) rotulos.set(chave, { tipo, nome, numero, id });
  };
  const prefixoAtual = (): string => {
    for (let i = doc.blocks.length - 1; i >= 0; i -= 1) {
      const p = prefixo.get(doc.blocks[i].id);
      if (p) return p;
    }
    return '1';
  };
  /**
   * O prefixo das seções de um capítulo, em ordem de precedência:
   *   1. o campo "Prefixo das seções", quando o autor o preenche (é o que
   *      permite "Aula 01" → seções "01.1");
   *   2. o NÚMERO escrito no capítulo — se o autor troca "1" por "4" à mão, as
   *      seções acompanham ("4.1"), que é o que se espera do número visível;
   *   3. a contagem na ordem do livro, quando não há número nem prefixo.
   */
  const prefixoDoCapitulo = (b: any): string => {
    const escrito = String(b.dados.prefixo || '').trim();
    if (escrito) return escrito;
    return String(b.dados.numero || '').trim() || String(contagem.capitulo);
  };
  const proximoNumero = (tipo: string): string => {
    contagem[tipo] += 1;
    if (!tgIta) return String(contagem[tipo]);
    contagemPorCapitulo[tipo] += 1;
    return `${prefixoAtual()}.${contagemPorCapitulo[tipo]}`;
  };
  const numeroDeSecaoPosTextual = (b: any, nivel: string): string | null => {
    const pos = b.dados?._posTextual;
    if (!pos) return null;
    const campo = pos.campo === 'conteudoAnexo' ? 'anexo' : 'apendice';
    const letra = String(pos.letra || 'A').toLocaleUpperCase('pt-BR');
    const chave = `${campo}:${letra}`;
    const contagemPos = contagensPosTextuais.get(chave)
      || { secao: 0, subsecao: 0, subsubsecao: 0 };
    if (nivel === 'secao') {
      contagemPos.secao += 1;
      contagemPos.subsecao = 0;
      contagemPos.subsubsecao = 0;
    } else if (nivel === 'subsecao') {
      contagemPos.subsecao += 1;
      contagemPos.subsubsecao = 0;
    } else {
      contagemPos.subsubsecao += 1;
    }
    contagensPosTextuais.set(chave, contagemPos);
    const prefixoPos = `${letra}.${contagemPos.secao}`;
    if (nivel === 'secao') return prefixoPos;
    if (nivel === 'subsecao') return `${prefixoPos}.${contagemPos.subsecao}`;
    return `${prefixoPos}.${contagemPos.subsecao}.${contagemPos.subsubsecao}`;
  };

  /**
   * Como cada tipo NUMERADO se conta. Tipo fora desta tabela não é numerado —
   * parágrafo, citação, nota lateral e referência não entram no índice.
   * Uma tabela (e não uma cadeia de `else if`) porque acrescentar um tipo
   * numerado passa a ser uma entrada aqui, sem tocar no laço.
   */
  const numeradores: Record<string, (b: any) => void> = {
    capitulo(b) {
      contagem.capitulo += 1;
      contagem.secao = 0;
      contagem.subsecao = 0;
      contagem.subsubsecao = 0;
      if (tgIta) {
        contagemPorCapitulo.figura = 0;
        contagemPorCapitulo.equacao = 0;
        contagemPorCapitulo.tabela = 0;
      }
      prefixo.set(b.id, prefixoDoCapitulo(b));
      numeros.set(b.id, b.dados.numero || String(contagem.capitulo));
    },
    secao(b) {
      const pos = numeroDeSecaoPosTextual(b, 'secao');
      if (pos) { numeros.set(b.id, pos); return; }
      contagem.secao += 1;
      contagem.subsecao = 0;
      contagem.subsubsecao = 0;
      numeros.set(b.id, `${prefixoAtual()}.${contagem.secao}`);
    },
    subsecao(b) {
      const pos = numeroDeSecaoPosTextual(b, 'subsecao');
      if (pos) { numeros.set(b.id, pos); return; }
      contagem.subsecao += 1;
      contagem.subsubsecao = 0;
      numeros.set(b.id, `${prefixoAtual()}.${contagem.secao}.${contagem.subsecao}`);
    },
    subsubsecao(b) {
      const pos = numeroDeSecaoPosTextual(b, 'subsubsecao');
      if (pos) { numeros.set(b.id, pos); return; }
      contagem.subsubsecao += 1;
      numeros.set(b.id, `${prefixoAtual()}.${contagem.secao}.${contagem.subsecao}.${contagem.subsubsecao}`);
    },
    figura(b) {
      const numero = proximoNumero('figura');
      numeros.set(b.id, `Figura ${numero}`);
      registrarRotulo(b.dados.etiqueta, 'figura', 'Figura', numero, b.id);
    },
    codigo(b) {
      contagem.programa += 1;
      numeros.set(b.id, `Programa ${contagem.programa}`);
    },
    prancha(b) {
      if (tgIta) {
        const figuras = linhasComFigura(b.dados);
        if (figuras.length) {
          const numero = proximoNumero('figura');
          numeros.set(b.id, `Figura ${numero}`);
          figuras.forEach((linha, i) => {
            const parte = figuras.length > 1 ? `${numero}(${letraDaSubfigura(i)})` : numero;
            numeros.set(`${b.id}:${linha.id}:figura`, `Figura ${parte}`);
            registrarRotulo(linha.figura?.etiqueta, 'figura', 'Figura', parte, b.id);
          });
        }
        for (const linha of b.dados.linhas || []) {
          if (linha.codigo) numeros.set(`${b.id}:${linha.id}:codigo`, `Programa ${++contagem.programa}`);
        }
        return;
      }
      // A prancha não recebe número próprio: ela numera as figuras e os
      // programas que estão DENTRO dela, com chave composta. A etiqueta da
      // célula vira rótulo do documento, como a do bloco Figura.
      for (const linha of b.dados.linhas || []) {
        if (linha.figura) {
          const numero = proximoNumero('figura');
          numeros.set(`${b.id}:${linha.id}:figura`, `Figura ${numero}`);
          registrarRotulo(linha.figura.etiqueta, 'figura', 'Figura',
            numero, b.id);
        }
        if (linha.codigo) {
          contagem.programa += 1;
          numeros.set(`${b.id}:${linha.id}:codigo`, `Programa ${contagem.programa}`);
        }
      }
    },
    tabela(b) {
      const numero = proximoNumero('tabela');
      numeros.set(b.id, `Tabela ${numero}`);
      registrarRotulo(b.dados.etiqueta, 'tabela', 'Tabela', numero, b.id);
    },
    equacao(b) {
      // Com figura, o bloco vira FIGURA na folha e entra na MESMA contagem das
      // outras (o bloco Figura e as células de prancha): é o que faz o "Figura
      // N" da legenda bater com o resto do livro. O número da equação deixa de
      // existir aqui — a equação agora é a legenda, não um display numerado.
      if (normalizarFigura(b.dados.figura)) {
        const numero = proximoNumero('figura');
        numeros.set(b.id, `Figura ${numero}`);
        registrarRotulo(b.dados.etiqueta, 'figura', 'Figura', numero, b.id);
        return;
      }
      // No Artbook, equação só ganha número se for para ser citada: rótulo
      // preenchido ou "numerada = sim". No TG ITA, todas são numeradas.
      const numerada = String(b.dados.numerada || 'nao') === 'sim'
        || String(b.dados.rotulo || '').trim() !== '';
      if (!tgIta && !numerada) { numeros.set(b.id, ''); return; }
      const numero = proximoNumero('equacao');
      numeros.set(b.id, numero);
      registrarRotulo(b.dados.etiqueta, 'equacao', 'Equação', numero, b.id);
    },
  };

  for (const b of doc.blocks) {
    if (tccUnip && b.dados?._posTextual?.marcador) continue;
    numeradores[b.tipo]?.(b);
  }
  return { numeros, rotulos };
}

/**
 * Quais referências entram na lista e com que ano. Só as CITADAS entram (é o
 * que o BibTeX faz), em ordem alfabética de sobrenome, com 2020a/2020b para
 * obras do mesmo autor no mesmo ano — o comportamento do abntex2-alf.
 */
export function montarCitacoes(doc: any): { refsCitadas: any[]; citacoes: Map<string, any> } {
  const todasAsRefs = doc.blocks
    .filter((b: any) => b.tipo === TIPO_BLOCO.REFERENCIA)
    .map((b: any) => ({ ...b.dados, id: b.id }));
  const citadas = new Set(chavesCitadas(textosDoDocumento(doc.blocks)));
  // `\nocite{*}` (o botão "listar todas"): entra tudo, citado ou não.
  const refsCitadas = todasAsRefs
    .filter((r: any) => doc.nocite || citadas.has(String(r.chave || '').trim()))
    .sort((a: any, b: any) => chaveDeOrdem(a).localeCompare(chaveDeOrdem(b), 'pt-BR'));
  const anosDesambiguados = desambiguar(refsCitadas);
  const citacoes = new Map<string, any>();
  for (const r of refsCitadas) {
    const chave = String(r.chave || '').trim();
    if (chave) citacoes.set(chave, { ...r, ano: anosDesambiguados.get(chave) || r.ano });
  }
  return { refsCitadas, citacoes };
}
