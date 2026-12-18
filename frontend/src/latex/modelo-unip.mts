/**
 * Reconhece uma monografia no modelo da UNIP (`article` + preâmbulo abnTeX2, com as folhas
 * escritas à mão nos `\input`) e lê delas os dados do bloco `pretextuais-unip`: autores, título,
 * cidade e ano da capa; natureza e orientação da folha de rosto; agradecimentos, epígrafe,
 * resumo, abstract e a lista de siglas.
 *
 * Diferente do ITA, a UNIP não tem classe própria: a assinatura é o conteúdo. Uma capa com
 * "UNIVERSIDADE PAULISTA" antes do primeiro capítulo (ou do sumário) é o que reconhece o modelo.
 * Cada folha é um trecho entre `\newpage`/`\clearpage`; o que foi lido vira espaço do mesmo
 * tamanho (as posições arquivo:linha continuam valendo) e o que não foi reconhecido segue o
 * caminho comum do parser.
 */
import { encontrarAmbiente } from './leitura.mts';
import { Corpo, criarLeitor, titulacaoDe } from './modelo-ita.mts';
import type { Leitor, LeituraDoModelo } from './modelo-ita.mts';
import type { AvisoParser } from './tipos.mts';

const UNIVERSIDADE = /UNIVERSIDADE\s+PAULISTA/iu;
const QUEBRA_DE_FOLHA = /\\(?:newpage|clearpage|cleardoublepage)(?![A-Za-z])/gu;
/** Onde a parte pré-textual termina: o sumário ou o primeiro título numerado. */
const FIM_DO_INICIO = /\\tableofcontents(?![A-Za-z])|\\(?:chapter|section)(?![A-Za-z*])/u;
const GRAUS: Record<string, string> = { bacharel: 'bacharelado', licenciad: 'licenciatura', 'tecnólog': 'tecnologia', tecnolog: 'tecnologia' };

interface Folha { inicio: number; fim: number; tex: string }

/** As folhas do começo do corpo, separadas pelas quebras de página. */
function folhasDoInicio(corpo: Corpo): Folha[] {
  const limite = FIM_DO_INICIO.exec(corpo.texto)?.index ?? corpo.texto.length;
  const folhas: Folha[] = [];
  let inicio = 0;
  const fechar = (fim: number): void => {
    const tex = corpo.texto.slice(inicio, fim);
    if (/\S/u.test(tex.replace(/\\thispagestyle\s*\{[^}]*\}/gu, ''))) folhas.push({ inicio, fim, tex });
  };
  for (const quebra of corpo.texto.slice(0, limite).matchAll(QUEBRA_DE_FOLHA)) {
    fechar(quebra.index);
    inicio = quebra.index + quebra[0].length;
  }
  fechar(limite);
  return folhas;
}

/** O que a folha mostra, linha a linha: comandos de espaçamento e de corpo saem, `\\` e `\par` quebram. */
function linhasDaFolha(tex: string, leitor: Leitor, origem: number): string[] {
  const limpo = tex
    .replace(/\\(?:begin|end)\s*\{(?:center|flushright|flushleft|minipage)\}(?:\s*\[[^\]]*\])?(?:\s*\{[^{}]*\})?/gu, '\n\n')
    .replace(/\\parbox\s*(?:\[[^\]]*\])?\s*\{[^{}]*\}\s*\{/gu, '\n\n{')
    .replace(/\\(?:vspace|hspace|vskip|hskip)\*?\s*(?:\{[^{}]*\}|[-\d.]+\s*[a-z]+)/gu, '\n')
    .replace(/\\hspace\*\s*\{\\fill\}|\\(?:vfill|hfill|selectfont|singlespacing|onehalfspacing|doublespacing|noindent|centering)(?![A-Za-z])/gu, ' ')
    .replace(/\\(?:linespread|thispagestyle|setlength)\s*\{[^{}]*\}(?:\s*\{[^{}]*\})?/gu, ' ')
    .replace(/\\(?:tiny|scriptsize|footnotesize|small|normalsize|large|Large|LARGE|huge|Huge)(?![A-Za-z])/gu, ' ')
    .replace(/\\(?:uppercase|MakeUppercase)\s*\{([^{}]*)\}/gu, (_, miolo: string) => miolo.toUpperCase())
    .replace(/\\\\(?:\[[^\]]*\])?|\\par(?![A-Za-z])/gu, '\n')
    .replace(/\n[^\S\n]*(?=\n)/gu, '\n');
  return limpo.split('\n').map((linha) => leitor.linha(linha.trim(), origem).trim()).filter((linha) => /[^\s{}]/u.test(linha));
}

interface Capa { autores: string[]; titulo: string; subtitulo: string; cidade: string; ano: string }

function lerCapa(linhas: string[]): Capa {
  const resto = linhas.filter((linha) => !UNIVERSIDADE.test(linha));
  const ano = /^\d{4}$/u.test(resto.at(-1) ?? '') ? resto.pop()! : '';
  const cidade = resto.length > 1 || ano ? (resto.pop() ?? '') : '';
  // O título é a linha mais longa; os autores vêm antes dele e o subtítulo, depois.
  const posicao = resto.reduce((maior, linha, i) => (linha.length > resto[maior].length ? i : maior), 0);
  return {
    autores: resto.slice(0, posicao), titulo: resto[posicao] ?? '', subtitulo: resto.slice(posicao + 1).join(' '), cidade, ano,
  };
}

/** "Prof. Dr. Fulano" → nome e titulação do editor; o gênero vem de "Orientadora"/"Profa.". */
function lerPessoa(papel: 'orientador' | 'coorientador', texto: string, rotulo: string): Record<string, unknown> {
  const nomeCompleto = texto.replace(/^[^:]*:\s*/u, '').trim();
  if (!nomeCompleto) return {};
  const feminino = /^(?:co-?)?orientadora\b/iu.test(rotulo) || /^Profa\./u.test(nomeCompleto);
  const titulacao = titulacaoDe(nomeCompleto);
  const nome = nomeCompleto.replace(/^(?:Profa?\.?\s*)?(?:(?:Dra?|Ma|Me|Esp)\.?\s*)?/u, '').trim() || nomeCompleto;
  return {
    [papel]: titulacao ? nome : nomeCompleto,
    [`${papel}Genero`]: feminino ? 'feminino' : 'masculino',
    ...(titulacao ? { [`${papel}Titulacao`]: titulacao } : {}),
    ...(papel === 'coorientador' ? { temCoorientador: true } : {}),
  };
}

function lerFolhaDeRosto(linhas: string[]): Record<string, unknown> {
  const natureza = linhas.find((linha) => /^Trabalho de Conclus[ãa]o/iu.test(linha)) ?? '';
  const grau = /t[ií]tulo de\s+([A-Za-zÀ-ÿ]+)/iu.exec(natureza)?.[1]?.toLowerCase() ?? '';
  const chave = Object.keys(GRAUS).find((prefixo) => grau.startsWith(prefixo));
  const curso = /\bem\s+(.+?)\.?\s*$/u.exec(natureza)?.[1] ?? '';
  const pessoa = (papel: 'orientador' | 'coorientador', exp: RegExp): Record<string, unknown> => {
    const linha = linhas.find((l) => exp.test(l));
    return linha ? lerPessoa(papel, linha, linha.split(':')[0]) : {};
  };
  return {
    ...(natureza ? { natureza } : {}),
    ...(chave && curso ? { curso } : {}),
    ...pessoa('orientador', /^Orientador(?:a)?\s*:/iu),
    ...pessoa('coorientador', /^Co-?orientador(?:a)?\s*:/iu),
  };
}

/** Texto depois de um `\section*{TÍTULO}` na folha, sem os comandos de página. */
function depoisDoTitulo(tex: string, titulo: RegExp): string | null {
  const achado = new RegExp(`\\\\section\\*?\\s*\\{(?:\\\\[A-Za-z]+\\s*\\{)?\\s*${titulo.source}[^}]*\\}*`, 'iu').exec(tex);
  return achado ? tex.slice(achado.index + achado[0].length) : null;
}

const semControle = (tex: string): string => tex.replace(/\\thispagestyle\s*\{[^}]*\}/gu, ' ');

/** Resumo/abstract: o ambiente `resumo*` (ou o texto solto) e a linha de palavras-chave. */
function lerResumo(tex: string, leitor: Leitor, origem: number, rotulo: RegExp): { texto: string; palavras: string } {
  const miolo = semControle(tex);
  const ambiente = /\\begin\s*\{([A-Za-z]*resumo[A-Za-z]*|abstract)\}/u.exec(miolo);
  const dentro = ambiente ? encontrarAmbiente(miolo, ambiente.index)?.corpo ?? miolo : miolo;
  const fora = ambiente ? miolo.replace(dentro, '') : '';
  const palavrasTex = new RegExp(`\\\\noindent\\s*(?:${rotulo.source})\\s*:?\\s*([^\\n]*(?:\\n(?!\\s*\\n)[^\\n]*)*)`, 'iu').exec(fora || miolo)
    ?? new RegExp(`(?:${rotulo.source})\\s*:\\s*([^\\n]*)`, 'iu').exec(miolo);
  const palavras = palavrasTex ? leitor.linha(palavrasTex[1], origem).replace(/\.\s*$/u, '') : '';
  const paragrafos = leitor.paragrafos(dentro.replace(palavrasTex?.[0] ?? '', ''), origem);
  return { texto: paragrafos ?? '', palavras };
}

/** `\begin{list}…\item[SIGLA] significado…` → uma linha "SIGLA — significado" por entrada. */
function lerListaDeSiglas(tex: string, leitor: Leitor, origem: number): string {
  const ambiente = /\\begin\s*\{(?:list|description)\}/u.exec(tex);
  const corpo = ambiente ? encontrarAmbiente(tex, ambiente.index)?.corpo ?? '' : '';
  return corpo.split(/\\item(?![A-Za-z])/u).slice(1).map((item) => {
    const rotulo = /^\s*\[((?:[^\][]|\{[^}]*\})*)\]\s*([\s\S]*)$/u.exec(item);
    return rotulo ? [leitor.linha(rotulo[1], origem), leitor.linha(rotulo[2], origem)].filter(Boolean).join(' — ') : leitor.linha(item, origem);
  }).filter(Boolean).join('\n');
}

/** Epígrafe: citação numa `minipage` dentro de um `flushright`, com a autoria depois de um `\hfill`. */
function lerEpigrafe(tex: string, leitor: Leitor, origem: number): { epigrafe: string; autor: string } | null {
  const ambiente = /\\begin\s*\{flushright\}/u.exec(tex);
  if (!ambiente) return null;
  const dentro = (encontrarAmbiente(tex, ambiente.index)?.corpo ?? '').replace(/\\begin\s*\{minipage\}\s*(?:\[[^\]]*\])?\s*\{[^{}]*\}|\\end\s*\{minipage\}/gu, ' ');
  const assinatura = /\\par\s*(?:\\vspace\s*\{[^}]*\}\s*)?\\hfill\s*([^\n]*)\s*$/u.exec(dentro.trimEnd()) ?? /\\hfill\s*([^\n]*)\s*$/u.exec(dentro.trimEnd());
  const citacao = (assinatura ? dentro.slice(0, assinatura.index) : dentro).split(/\\\\(?:\[[^\]]*\])?|\\par(?![A-Za-z])/u)
    .map((parte) => leitor.linha(parte, origem)).filter(Boolean).join(' ');
  return citacao ? { epigrafe: citacao, autor: assinatura ? leitor.linha(assinatura[1], origem) : '' } : null;
}

const aviso = (codigo: string, mensagem: string, trecho: string, origem: number): AvisoParser => ({ codigo, mensagem, trecho, origem });

/**
 * Lê o modelo da UNIP; `null` quando o corpo não começa com a capa da universidade.
 * `original` é o documento sem comentários, e `[inicioCorpo, fimCorpo)` o trecho do `document`.
 */
export function lerModeloUnip(
  original: string, inicioCorpo: number, fimCorpo: number, macros: string,
): LeituraDoModelo | null {
  const corpo = new Corpo(original.slice(inicioCorpo, fimCorpo), inicioCorpo);
  const folhas = folhasDoInicio(corpo);
  const capa = folhas.find((folha) => UNIVERSIDADE.test(folha.tex));
  if (!capa) return null;

  const leitor = criarLeitor(macros);
  const avisos: AvisoParser[] = [];
  const dados: Record<string, unknown> = {};
  const origemDe = (folha: Folha): number => inicioCorpo + folha.inicio;
  const lidas: Folha[] = [];
  let tituloDaCapa = '';

  for (const folha of folhas) {
    const origem = origemDe(folha);
    const plano = semControle(folha.tex);
    if (folha === capa && !/Trabalho de Conclus[ãa]o/iu.test(plano)) {
      const lida = lerCapa(linhasDaFolha(folha.tex, leitor, origem));
      tituloDaCapa = lida.titulo;
      Object.assign(dados, {
        ...(lida.autores.length ? { autores: lida.autores } : {}), ...(lida.titulo ? { titulo: lida.titulo } : {}),
        ...(lida.subtitulo ? { subtitulo: lida.subtitulo } : {}), ...(lida.cidade ? { cidade: lida.cidade } : {}), ...(lida.ano ? { ano: lida.ano } : {}),
      });
      lidas.push(folha);
    } else if (/\\includepdf\b/u.test(plano) && !/\\section/u.test(plano)) {
      const arquivo = /\\includepdf\s*(?:\[[^\]]*\])?\s*\{([^}]*)\}/u.exec(plano)?.[1] ?? 'PDF';
      avisos.push(aviso('folha_em_pdf', `A folha "${arquivo}" é um PDF e não foi importada; o editor gera esta folha a partir dos dados.`, arquivo, origem));
      lidas.push(folha);
    } else if (/Trabalho de Conclus[ãa]o/iu.test(plano) && /Orientador|apresentad/iu.test(plano)) {
      const linhas = linhasDaFolha(folha.tex, leitor, origem);
      const rosto = lerFolhaDeRosto(linhas);
      Object.assign(dados, rosto);
      if (!dados.titulo) {
        const titulo = linhas.reduce((maior, linha) => (linha.length > maior.length && !/^Trabalho de/iu.test(linha) ? linha : maior), '');
        if (titulo) dados.titulo = titulo;
      }
      lidas.push(folha);
    } else if (depoisDoTitulo(plano, /AGRADECIMENTOS/u) !== null) {
      const texto = leitor.paragrafos(depoisDoTitulo(plano, /AGRADECIMENTOS/u) ?? '', origem);
      if (texto) { Object.assign(dados, { temAgradecimentos: true, agradecimentos: texto }); lidas.push(folha); }
    } else if (/\\begin\s*\{flushright\}/u.test(plano)) {
      const lida = lerEpigrafe(plano, leitor, origem);
      if (lida) {
        Object.assign(dados, { temEpigrafe: true, epigrafe: lida.epigrafe, autorEpigrafe: lida.autor });
        // O `\nocite` da epígrafe fica no corpo: é ele que põe a obra na bibliografia.
        const nocite = /\\nocite\s*\{[^}]*\}/u.exec(folha.tex);
        corpo.apagar(folha.inicio, nocite ? folha.inicio + nocite.index : folha.fim);
      }
    } else if (depoisDoTitulo(plano, /RESUMO/u) !== null) {
      const lida = lerResumo(depoisDoTitulo(plano, /RESUMO/u) ?? '', leitor, origem, /Palavras[- ]chave/u);
      if (lida.texto) { Object.assign(dados, { resumo: lida.texto, ...(lida.palavras ? { palavrasChave: lida.palavras } : {}) }); lidas.push(folha); }
    } else if (depoisDoTitulo(plano, /ABSTRACT/u) !== null) {
      const lida = lerResumo(depoisDoTitulo(plano, /ABSTRACT/u) ?? '', leitor, origem, /Key\s*words|Keywords/u);
      if (lida.texto) { Object.assign(dados, { abstract: lida.texto, ...(lida.palavras ? { keywords: lida.palavras } : {}) }); lidas.push(folha); }
    } else if (/\\(?:lstlistoflistings|listoffigures|listoftables)(?![A-Za-z])/u.test(plano) && !/\\begin\s*\{(?:list|description)\}/u.test(plano)) {
      lidas.push(folha);
    } else if (/LISTA DE (?:ABREVIATURAS|SIGLAS)/iu.test(plano) && /\\begin\s*\{(?:list|description)\}/u.test(plano)) {
      const siglas = lerListaDeSiglas(plano, leitor, origem);
      if (siglas) { Object.assign(dados, { temSiglas: true, siglas }); lidas.push(folha); }
    }
  }
  // A capa reconhecida sem título (só texto solto) não é motivo de apagar a folha.
  if (!dados.titulo && !tituloDaCapa) return null;

  const resto = corpo.texto;
  const lista = (comando: string): boolean => new RegExp(`\\\\${comando}(?![A-Za-z])`, 'u').test(resto.slice(0, FIM_DO_INICIO.exec(resto)?.index ?? resto.length));
  dados.temListaFiguras = lista('listoffigures');
  dados.temListaTabelas = lista('listoftables');
  if (lista('lstlistoflistings')) {
    avisos.push(aviso('dado_sem_campo', 'A lista de listagens não tem campo nas folhas da UNIP; ela não foi importada.', '\\lstlistoflistings', inicioCorpo));
  }
  for (const folha of lidas) corpo.apagar(folha.inicio, folha.fim);
  return { modelo: { perfil: 'tcc-unip', dados }, corpo: corpo.texto, avisos: [...leitor.avisos, ...avisos], citacoes: [...leitor.citacoes] };
}
