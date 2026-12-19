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

import { textosSemRevisoes } from '../revisoes/conteudo.mts';
import { TIPO_BLOCO } from '../constants.ts';
import type { EstiloCitacao } from '../perfis/estilo-citacao.mts';
import { chavesCitadas, desambiguar, compararReferencias } from '../bibliografia.ts';
import { normalizarFigura } from '../math/figuras.ts';
import { palavraDaParte, romano } from '../blocks/parte.mts';
import { linhasComFigura } from '../blocks/prancha.mts';
import { letraDaSubfigura } from '../perfis/figura-composta-ita.mts';

/**
 * Todos os textos do documento, para descobrir quais referências foram citadas.
 * Percorre os dados de TODO bloco (menos os `referencia`, para que uma citação
 * escrita dentro de uma referência não conte).
 */
function textosDoDocumento(blocks: any[]): string[] {
  return blocks.filter(b => b.tipo !== TIPO_BLOCO.REFERENCIA).flatMap(b => textosSemRevisoes(b.dados));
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
  const contagem: Record<string, number> = { parte: 0, capitulo: 0, secao: 0, subsecao: 0, subsubsecao: 0, subsubsubsecao: 0, figura: 0, programa: 0, equacao: 0, tabela: 0, quadro: 0 };
  const tgIta = doc.estilo?.id === 'tg-ita';
  // A pós-graduação do ITA conta figura/tabela/equação por capítulo, como o TG
  // (o modelo traz "FIGURA 1.2" e "TABELA 4.1"). O UNIFESP conta tudo em
  // sequência contínua ("Figura 1", "Tabela 1", norma 3), como o Artbook.
  const numerarPorCapitulo = tgIta || doc.estilo?.id === 'tese-ita' || doc.estilo?.id === 'nuwell-report';
  const contagemPorCapitulo: Record<string, number> = { figura: 0, equacao: 0, tabela: 0, quadro: 0 };
  const contagensPosTextuais = new Map<string, any>();
  const contagemPorLetra = new Map<string, number>();

  /** Etiqueta escrita pelo usuário -> o que o `\ref{}` resolve. */
  // O template em inglês (USP IFSC-en) nomeia os objetos em inglês: "Figure 1",
  // e o `\ref` do texto também. Os demais seguem em português.
  const NOMES_EN: Record<string, string> = { Figura: 'Figure', Diagrama: 'Diagram', Tabela: 'Table', Quadro: 'Chart', Programa: 'Program', 'Equação': 'Equation' };
  const ingles = doc.estilo?.id === 'usp-ifsc-en';
  const N = (nome: string): string => (ingles ? NOMES_EN[nome] ?? nome : nome);
  const registrarRotulo = (etiqueta: any, tipo: string, nome: string, numero: string, id: string): void => {
    const chave = String(etiqueta || '').trim();
    if (chave) rotulos.set(chave, { tipo, nome: N(nome), numero, id });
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
  /**
   * Figura, tabela e equação de apêndice/anexo: onde a numeração recomeça por capítulo, ela
   * recomeça também por letra ("Figura A.1"), como a `ita.cls` faz depois do `\appendix`.
   */
  const proximoNumero = (tipo: string, b: any): string => {
    const pos = b.dados?._posTextual;
    if (numerarPorCapitulo && pos) {
      const letra = String(pos.letra || 'A').toLocaleUpperCase('pt-BR');
      const chave = `${pos.tipoElemento}:${letra}:${tipo}`;
      const ordem = (contagemPorLetra.get(chave) ?? 0) + 1;
      contagemPorLetra.set(chave, ordem);
      return `${letra}.${ordem}`;
    }
    contagem[tipo] += 1;
    if (!numerarPorCapitulo) return String(contagem[tipo]);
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
      || { secao: 0, subsecao: 0, subsubsecao: 0, subsubsubsecao: 0 };
    if (nivel === 'secao') {
      contagemPos.secao += 1;
      contagemPos.subsecao = 0;
      contagemPos.subsubsecao = 0;
      contagemPos.subsubsubsecao = 0;
    } else if (nivel === 'subsecao') {
      contagemPos.subsecao += 1;
      contagemPos.subsubsecao = 0;
      contagemPos.subsubsubsecao = 0;
    } else if (nivel === 'subsubsecao') {
      contagemPos.subsubsecao += 1;
      contagemPos.subsubsubsecao = 0;
    } else {
      contagemPos.subsubsubsecao += 1;
    }
    contagensPosTextuais.set(chave, contagemPos);
    const prefixoPos = `${letra}.${contagemPos.secao}`;
    if (nivel === 'secao') return prefixoPos;
    if (nivel === 'subsecao') return `${prefixoPos}.${contagemPos.subsecao}`;
    if (nivel === 'subsubsecao') return `${prefixoPos}.${contagemPos.subsecao}.${contagemPos.subsubsecao}`;
    return `${prefixoPos}.${contagemPos.subsecao}.${contagemPos.subsubsecao}.${contagemPos.subsubsubsecao}`;
  };

  /**
   * Como cada tipo NUMERADO se conta. Tipo fora desta tabela não é numerado —
   * parágrafo, citação, nota lateral e referência não entram no índice.
   * Uma tabela (e não uma cadeia de `else if`) porque acrescentar um tipo
   * numerado passa a ser uma entrada aqui, sem tocar no laço.
   */
  const numeradores: Record<string, (b: any) => void> = {
    capitulo(b) {
      if (b.dados?.semNumero) {
        numeros.set(b.id, '');
        return;
      }
      // A parte tem contagem própria: o capítulo seguinte continua de onde estava.
      if (palavraDaParte(b.dados)) {
        contagem.parte += 1;
        numeros.set(b.id, romano(contagem.parte));
        return;
      }
      contagem.capitulo += 1;
      contagem.secao = 0;
      contagem.subsecao = 0;
      contagem.subsubsecao = 0;
      contagem.subsubsubsecao = 0;
      if (numerarPorCapitulo) {
        contagemPorCapitulo.figura = 0;
        contagemPorCapitulo.equacao = 0;
        contagemPorCapitulo.tabela = 0;
        contagemPorCapitulo.quadro = 0;
      }
      prefixo.set(b.id, prefixoDoCapitulo(b));
      numeros.set(b.id, b.dados.numero || String(contagem.capitulo));
    },
    secao(b) {
      if (b.dados?.semNumero) { numeros.set(b.id, ''); return; }
      const pos = numeroDeSecaoPosTextual(b, 'secao');
      if (pos) { numeros.set(b.id, pos); return; }
      contagem.secao += 1;
      contagem.subsecao = 0;
      contagem.subsubsecao = 0;
      numeros.set(b.id, doc.estilo?.id?.startsWith('fapesp-') && contagem.capitulo === 0
        ? String(contagem.secao) : `${prefixoAtual()}.${contagem.secao}`);
    },
    subsecao(b) {
      if (b.dados?.semNumero) { numeros.set(b.id, ''); return; }
      const pos = numeroDeSecaoPosTextual(b, 'subsecao');
      if (pos) { numeros.set(b.id, pos); return; }
      contagem.subsecao += 1;
      contagem.subsubsecao = 0;
      numeros.set(b.id, `${prefixoAtual()}.${contagem.secao}.${contagem.subsecao}`);
    },
    subsubsecao(b) {
      if (b.dados?.semNumero) { numeros.set(b.id, ''); return; }
      const pos = numeroDeSecaoPosTextual(b, 'subsubsecao');
      if (pos) { numeros.set(b.id, pos); return; }
      contagem.subsubsecao += 1;
      contagem.subsubsubsecao = 0;
      numeros.set(b.id, `${prefixoAtual()}.${contagem.secao}.${contagem.subsecao}.${contagem.subsubsecao}`);
    },
    // O 5.º nível, que a NBR 6024 admite (a "seção quinária"): o contador é
    // próprio, e o indicativo é o do 4.º nível mais o dele.
    subsubsubsecao(b) {
      const pos = numeroDeSecaoPosTextual(b, 'subsubsubsecao');
      if (pos) { numeros.set(b.id, pos); return; }
      contagem.subsubsubsecao += 1;
      numeros.set(b.id, `${prefixoAtual()}.${contagem.secao}.${contagem.subsecao}.${contagem.subsubsecao}.${contagem.subsubsubsecao}`);
    },
    figura(b) {
      const numero = proximoNumero('figura', b);
      numeros.set(b.id, `${N('Figura')} ${numero}`);
      registrarRotulo(b.dados.etiqueta, 'figura', 'Figura', numero, b.id);
    },
    'linha-do-tempo'(b) {
      const numero = proximoNumero('figura', b);
      numeros.set(b.id, `${N('Figura')} ${numero}`);
      registrarRotulo(b.dados.etiqueta, 'figura', N('Figura'), numero, b.id);
    },
    'diagrama-cuda'(b) {
      // O autor escreveu "Diagrama", não "Figura": o número e o `\ref` usam o
      // MESMO nome que a legenda da folha (antes saía "Diagrama Figura 1").
      const numero = proximoNumero('figura', b);
      numeros.set(b.id, `${N('Diagrama')} ${numero}`);
      registrarRotulo(b.dados.etiqueta, 'figura', N('Diagrama'), numero, b.id);
    },
    codigo(b) {
      contagem.programa += 1;
      numeros.set(b.id, `${N('Programa')} ${contagem.programa}`);
    },
    prancha(b) {
      // Nos templates acadêmicos (ou prancha `noTexto`) a prancha é UMA figura composta;
      // Artbook em página inteira mantém a numeração individual das figuras.
      if (b.dados?.noTexto || (doc.estilo?.id && doc.estilo.id !== 'artbook')) {
        const figuras = linhasComFigura(b.dados);
        if (figuras.length) {
          const numero = proximoNumero('figura', b);
          numeros.set(b.id, `${N('Figura')} ${numero}`);
          registrarRotulo(b.dados?.etiqueta, 'figura', 'Figura', numero, b.id);
          figuras.forEach((linha, i) => {
            const parte = figuras.length > 1 ? `${numero}(${letraDaSubfigura(i)})` : numero;
            numeros.set(`${b.id}:${linha.id}:figura`, `${N('Figura')} ${parte}`);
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
          const numero = proximoNumero('figura', b);
          numeros.set(`${b.id}:${linha.id}:figura`, `${N('Figura')} ${numero}`);
          registrarRotulo(linha.figura.etiqueta, 'figura', 'Figura',
            numero, b.id);
        }
        if (linha.codigo) {
          contagem.programa += 1;
          numeros.set(`${b.id}:${linha.id}:codigo`, `Programa ${contagem.programa}`);
        }
      }
    },
    cronograma(b) {
      const numero = proximoNumero('tabela', b);
      numeros.set(b.id, `${N('Tabela')} ${numero}`);
      registrarRotulo(b.dados.etiqueta, 'tabela', 'Tabela', numero, b.id);
    },
    tabela(b) {
      const quadro = b.dados.tipoTabela === 'quadro';
      const nome = quadro ? 'Quadro' : 'Tabela';
      const numero = proximoNumero(quadro ? 'quadro' : 'tabela', b);
      numeros.set(b.id, `${N(nome)} ${numero}`);
      registrarRotulo(b.dados.etiqueta, 'tabela', nome, numero, b.id);
    },
    equacao(b) {
      // Com figura, o bloco vira FIGURA na folha e entra na MESMA contagem das
      // outras (o bloco Figura e as células de prancha): é o que faz o "Figura
      // N" da legenda bater com o resto do livro. O número da equação deixa de
      // existir aqui — a equação agora é a legenda, não um display numerado.
      if (normalizarFigura(b.dados.figura)) {
        const numero = proximoNumero('figura', b);
        numeros.set(b.id, `${N('Figura')} ${numero}`);
        registrarRotulo(b.dados.etiqueta, 'figura', 'Figura', numero, b.id);
        return;
      }
      // No Artbook, equação só ganha número se for para ser citada: rótulo
      // preenchido ou "numerada = sim". No TG ITA, todas são numeradas.
      const numerada = String(b.dados.numerada || 'nao') === 'sim'
        || String(b.dados.rotulo || '').trim() !== '';
      if (!numerarPorCapitulo && !numerada) { numeros.set(b.id, ''); return; }
      const numero = proximoNumero('equacao', b);
      numeros.set(b.id, numero);
      registrarRotulo(b.dados.etiqueta, 'equacao', 'Equação', numero, b.id);
    },
  };

  // Título não tem nome próprio na referência: como no LaTeX, `\ref` traz só o
  // número e quem escreve "Seção" ou "Capítulo" é o autor.
  const TITULOS = new Set<string>([TIPO_BLOCO.CAPITULO, TIPO_BLOCO.SECAO, TIPO_BLOCO.SUBSECAO,
    TIPO_BLOCO.SUBSUBSECAO, TIPO_BLOCO.SUBSUBSUBSECAO]);

  for (const b of doc.blocks) {
    // O capítulo que ABRE um apêndice/anexo extra não é capítulo numerado: quem
    // o identifica é a LETRA (APÊNDICE B), que sai do `_posTextual`. Antes esta
    // guarda era só do TCC UNIP — o ITA, que entrou no mesmo mecanismo, contava
    // o apêndice como "2 Introdução"-style.
    if (b.dados?._posTextual?.marcador) {
      registrarRotulo(b.dados.etiqueta, b.tipo, '', String(b.dados._posTextual.letra || ''), b.id);
      continue;
    }
    // O elemento A mora no bloco pré-textual, com a etiqueta ao lado do título.
    if (b.dados?.temApendice === true) registrarRotulo(b.dados.etiquetaApendice, TIPO_BLOCO.CAPITULO, '', 'A', b.id);
    if (b.dados?.temAnexo === true) registrarRotulo(b.dados.etiquetaAnexo, TIPO_BLOCO.CAPITULO, '', 'A', b.id);
    numeradores[b.tipo]?.(b);
    if (TITULOS.has(b.tipo)) registrarRotulo(b.dados?.etiqueta, b.tipo, '', numeros.get(b.id) ?? '', b.id);
  }
  // Exercícios correm pelo documento inteiro, com dois dígitos: "01 /".
  let exercicios = 0;
  for (const b of doc.blocks) {
    // Cada folha de atividade recomeça em 01: a prova do aluno tem a questão 1.
    if (b.tipo === 'folha') exercicios = 0;
    if (b.tipo === 'exercicio-titulo') numeros.set(b.id, String(++exercicios).padStart(2, '0'));
  }
  return { numeros, rotulos };
}

/**
 * Quais referências entram na lista e com que ano. Só as CITADAS entram (é o
 * que o BibTeX faz), em ordem alfabética de sobrenome, com 2020a/2020b para
 * obras do mesmo autor no mesmo ano — o comportamento do abntex2-alf.
 */
export function montarCitacoes(doc: any, estilo: EstiloCitacao = 'autor-data'): {
  refsCitadas: any[];
  citacoes: Map<string, any>;
  numerosCitacao: Map<string, number>;
} {
  const todasAsRefs = doc.blocks
    .filter((b: any) => b.tipo === TIPO_BLOCO.REFERENCIA)
    .map((b: any) => ({ ...b.dados, id: b.id }));
  // `chavesCitadas` devolve as chaves na ORDEM DE APARIÇÃO — é dela que sai a
  // numeração do estilo Vancouver.
  const naOrdemDeCitacao = chavesCitadas(textosDoDocumento(doc.blocks));
  const citadas = new Set(naOrdemDeCitacao);
  // `\nocite{*}` (o botão "listar todas"): entra tudo, citado ou não.
  const incluídas = todasAsRefs.filter((r: any) => doc.nocite || citadas.has(String(r.chave || '').trim()));
  const numerosCitacao = new Map<string, number>();
  const porChave = new Map(incluídas.map((r: any) => [String(r.chave || '').trim(), r]));
  // A numeração segue a ORDEM DE CITAÇÃO, e não a ordem em que as referências
  // foram cadastradas no documento: quem cita B antes de A tem B como "1".
  for (const chave of naOrdemDeCitacao) {
    if (porChave.has(chave) && !numerosCitacao.has(chave)) numerosCitacao.set(chave, numerosCitacao.size + 1);
  }
  // `\nocite{*}` lista obras que ninguém citou: elas entram depois, na ordem do
  // documento, para não roubar o número de quem foi citado.
  for (const r of incluídas) {
    const chave = String(r.chave || '').trim();
    if (chave && !numerosCitacao.has(chave)) numerosCitacao.set(chave, numerosCitacao.size + 1);
  }
  // AUTOR-DATA ordena por sobrenome (o `abntex2-alf`); NUMÉRICO mantém a ordem
  // de citação, e é ela que a lista de referências segue (norma 5.3) — vale para
  // os DOIS numéricos (Vancouver na UNIFESP, ABNT numerado na USP).
  const refsCitadas = estilo === 'autor-data'
    ? [...incluídas].sort(compararReferencias)
    : [...incluídas].sort((a: any, b: any) => (numerosCitacao.get(String(a.chave)) ?? 0) - (numerosCitacao.get(String(b.chave)) ?? 0));
  const anosDesambiguados = desambiguar(refsCitadas);
  const citacoes = new Map<string, any>();
  for (const r of refsCitadas) {
    const chave = String(r.chave || '').trim();
    if (chave) citacoes.set(chave, { ...r, ano: anosDesambiguados.get(chave) || r.ano });
  }
  return { refsCitadas, citacoes, numerosCitacao };
}
