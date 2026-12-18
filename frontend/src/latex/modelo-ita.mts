/**
 * Reconhece um trabalho escrito na `ita.cls` e lê dele os dados das folhas pré-textuais:
 * autor, curso, orientação, resumo, epígrafe, siglas… Eles preenchem o bloco pré-textual do
 * perfil (TG ITA ou Tese ITA) em vez de entrarem como parágrafos soltos no texto.
 *
 * A assinatura é a própria classe: `\documentclass[tg]{ita}`. O que foi lido é apagado do
 * corpo por espaços do mesmo tamanho, para as posições (arquivo:linha) continuarem valendo;
 * o que não foi reconhecido permanece no corpo e segue o caminho comum do parser.
 */
import { encontrarAmbiente, lerArgumentos } from './leitura.mts';
import type { Ambiente } from './leitura.mts';
import { expandirMacros } from './macros.mts';
import { lerTabela, TABELA_INTERNA } from './tabular.mts';
import { textoInline } from './texto.mts';
import { criarContexto } from './tipos.mts';
import type { AvisoParser } from './tipos.mts';

export type PerfilIta = 'tg-ita' | 'tese-ita';

export interface ModeloReconhecido {
  perfil: PerfilIta | 'tcc-unip';
  /** Campos do bloco pré-textual do perfil; só os que o projeto preencheu. */
  dados: Record<string, unknown>;
}

export interface LeituraDoModelo {
  modelo: ModeloReconhecido;
  /** O corpo sem os trechos que foram para as folhas pré-textuais. */
  corpo: string;
  /** Com a posição no texto original (sem macros expandidas). */
  avisos: AvisoParser[];
  citacoes: string[];
}

const CLASSE = /\\documentclass(?:\s*\[([^\]]*)\])?\s*\{\s*([^}]+?)\s*\}/u;
const OPCAO_TG = /^tg(?:fem)?$/u;

/** Opções da classe (`tg`, `dscfem`, `eng`…), ou `null` quando o trabalho não usa a `ita.cls`. */
function opcoesDaClasse(preambulo: string): string[] | null {
  const classe = CLASSE.exec(preambulo);
  if (!classe || classe[2].split('/').pop() !== 'ita') return null;
  return (classe[1] ?? '').split(',').map((opcao) => opcao.trim()).filter(Boolean);
}

// ---------------------------------------------------------------------------
// Leitura de valores
// ---------------------------------------------------------------------------

interface Chamada { obrigatorios: string[]; opcionais: string[]; inicio: number; fim: number }

/** Todas as chamadas de `\nome` com a quantidade de argumentos dada; definições (`{\nome}`) ficam fora. */
function chamadas(texto: string, nome: string, quantidade: number): Chamada[] {
  return [...texto.matchAll(new RegExp(`(?<!\\{\\s*)\\\\${nome}(?![A-Za-z@])`, 'gu'))].flatMap((achado) => {
    const lido = lerArgumentos(texto, achado.index + achado[0].length, quantidade);
    return lido.obrigatorios.length === quantidade ? [{ ...lido, inicio: achado.index }] : [];
  });
}

/** Como no TeX, a última chamada é a que vale. */
const ultimaChamada = (texto: string, nome: string, quantidade: number): Chamada | undefined =>
  chamadas(texto, nome, quantidade).at(-1);

const ENFASE = /\$[^$]*\$|\\(?:textit|emph|textbf|textsl|texttt|underline|uline)(?=\s*\{)|\\(?:itshape|bfseries|slshape|ttfamily|em|it|bf|sl|tt)(?![A-Za-z])/gu;

/** `Prof$^\textnormal{a}$.`, como o modelo oficial manda escrever “Profa.”. */
const ORDINAL_COMO_FORMULA = /\$\^\{?\\(?:textnormal|textrm|textup|text|mathrm)\s*\{([ao])\}\}?\$/gu;

/** As folhas pré-textuais são texto puro: a ênfase apareceria como asteriscos. A matemática fica. */
const semEnfase = (tex: string, manterItalico = false): string => tex.replace(ORDINAL_COMO_FORMULA, '$1').replace(ENFASE, (trecho) => {
  if (trecho.startsWith('$')) return trecho;
  // Nos textos corridos (resumo, abstract…) o itálico fica: vira `*x*`, que o campo desenha em `<em>`.
  if (manterItalico && /^\\(?:textit|emph)$/u.test(trecho)) return trecho;
  return /^\\(?:text|emph|underline|uline)/u.test(trecho) ? '\\text' : '\\relax ';
});

/** Converte trechos de TeX em texto dos campos, juntando avisos e citações do caminho. */
export function criarLeitor(macros: string) {
  const avisos: AvisoParser[] = [];
  const citacoes = new Set<string>();

  /** `null` quando o trecho tem algo que não cabe num campo de texto (figura, equação numerada). */
  const converter = (tex: string, origem: number, manterItalico = false): string | null => {
    const ctx = criarContexto(false);
    const texto = textoInline(semEnfase(expandirMacros(tex, macros).texto, manterItalico), ctx);
    if (ctx.sobras.length) return null;
    avisos.push(...ctx.avisos.map((aviso) => ({ ...aviso, origem })));
    ctx.citacoes.forEach((chave) => citacoes.add(chave));
    return texto;
  };
  const linha = (tex: string | undefined, origem = 0): string => converter(tex ?? '', origem) ?? '';
  /** Texto corrido: cada linha em branco (ou `\par`) separa um parágrafo. */
  const paragrafos = (tex: string, origem: number): string | null => {
    const partes = tex.split(/\n[^\S\n]*\n|\\par(?![A-Za-z])/u).map((parte) => converter(parte, origem, true));
    return partes.includes(null) ? null : partes.filter(Boolean).join('\n\n');
  };
  return { linha, paragrafos, avisos, citacoes };
}
export type Leitor = ReturnType<typeof criarLeitor>;

// ---------------------------------------------------------------------------
// Identificação: autor, curso, orientação, data
// ---------------------------------------------------------------------------

const generoDe = (texto: string, comando: string): 'feminino' | 'masculino' =>
  (ultimaChamada(texto, comando, 1)?.obrigatorios[0].trim() === 'fem' ? 'feminino' : 'masculino');

/** `Prof$^\textnormal{a}$.~Dra.` → `doutor`; '' quando o tratamento não diz a titulação. */
export function titulacaoDe(tratamento: string): string {
  if (/\bDr/u.test(tratamento)) return 'doutor';
  if (/\bM(?:e|a|s|sc|Sc)\b/u.test(tratamento)) return 'mestre';
  if (/\bEsp/u.test(tratamento)) return 'especialista';
  return /\bProf/u.test(tratamento) ? 'professor' : '';
}

const TRATAMENTOS: Record<string, [masculino: string, feminino: string]> = {
  doutor: ['Prof. Dr.', 'Profa. Dra.'], mestre: ['Prof. Me.', 'Profa. Ma.'],
  especialista: ['Prof. Esp.', 'Profa. Esp.'], professor: ['Prof.', 'Profa.'],
};

/** Tratamento e nome numa linha só, para as folhas que não têm campo de titulação. */
function nomeComTratamento(chamada: Chamada, feminino: boolean, leitor: Leitor): string {
  const [tratamento, nome] = chamada.obrigatorios;
  const titulacao = TRATAMENTOS[titulacaoDe(tratamento)]?.[feminino ? 1 : 0];
  return [titulacao ?? leitor.linha(tratamento, chamada.inicio), leitor.linha(nome, chamada.inicio)].filter(Boolean).join(' ');
}

/** Orientador ou coorientador; `{}` quando o comando não aparece ou veio vazio. */
function lerOrientacao(
  texto: string, papel: 'orientador' | 'coorientador', perfil: PerfilIta, leitor: Leitor,
): Record<string, unknown> {
  const comando = papel === 'orientador' ? 'advisor' : 'coadvisor';
  const chamada = ultimaChamada(texto, comando, 3);
  const nome = chamada && leitor.linha(chamada.obrigatorios[1], chamada.inicio);
  if (!chamada || !nome) return {};
  const genero = generoDe(texto, `${comando}gender`);
  const titulacao = titulacaoDe(chamada.obrigatorios[0]);
  const palavra = leitor.linha(chamada.opcionais[0], chamada.inicio);
  // "Coorientador(a)" é o que o editor escreve sozinho; "Coorientadora" (sem hífen) é escolha do autor e se guarda.
  const padraoDaPalavra = /^(?:co-)?orientadora?$/iu;
  return {
    // A folha do TG escreve a titulação sozinha; a da tese só imprime o campo do nome.
    [papel]: perfil === 'tg-ita' && titulacao ? nome : nomeComTratamento(chamada, genero === 'feminino', leitor),
    [`${papel}Genero`]: genero,
    ...(perfil === 'tg-ita' && titulacao ? { [`${papel}Titulacao`]: titulacao } : {}),
    ...(perfil === 'tese-ita' && genero === 'feminino' ? { [`${papel}Vinculo`]: papel === 'orientador' ? 'Orientadora' : 'Coorientadora' } : {}),
    ...(palavra && !padraoDaPalavra.test(palavra) ? { [`${papel}Vinculo`]: palavra } : {}),
    ...(papel === 'coorientador' ? { temCoorientador: true } : {}),
    // 3.º argumento de `\advisor`/`\coadvisor`: a instituição, impressa "(ITA)".
    ...(perfil === 'tg-ita' && leitor.linha(chamada.obrigatorios[2], chamada.inicio)
      ? { [`${papel}Instituicao`]: leitor.linha(chamada.obrigatorios[2], chamada.inicio) } : {}),
  };
}

/** Coordenação do curso, CDU e gênero do autor: o que a folha de aprovação e a de rosto do TG imprimem. */
function lerExtrasTg(texto: string, perfil: PerfilIta, leitor: Leitor): Record<string, unknown> {
  if (perfil !== 'tg-ita') return {};
  const coordenacao = ultimaChamada(texto, 'bosscourse', 2);
  const nomeCoordenacao = coordenacao && leitor.linha(coordenacao.obrigatorios[1], coordenacao.inicio)
    ? nomeComTratamento(coordenacao, generoDe(texto, 'bosscoursegender') === 'feminino', leitor) : '';
  const cdu = ultimaChamada(texto, 'cdu', 1);
  const numeroCdu = cdu ? leitor.linha(cdu.obrigatorios[0], cdu.inicio) : '';
  const genero = ultimaChamada(texto, 'authorgender', 1)?.obrigatorios[0].trim();
  return {
    ...(nomeCoordenacao ? { coordenador: nomeCoordenacao, coordenadorGenero: generoDe(texto, 'bosscoursegender') } : {}),
    ...(numeroCdu ? { cdu: numeroCdu } : {}),
    ...(genero === 'fem' ? { autorGenero: 'feminino' } : genero === 'masc' ? { autorGenero: 'masculino' } : {}),
  };
}

function lerAutores(texto: string, leitor: Leitor): string[] {
  // Pacote exportado por este editor: `\mtoautores` traz todos, e `\author` só o primeiro.
  const varios = ultimaChamada(texto, 'mtoautores', 5);
  if (varios) return leitor.linha(varios.obrigatorios[0], varios.inicio).split(/;\s*/u).filter(Boolean);
  const autor = ultimaChamada(texto, 'author', 2);
  if (!autor) return [];
  return autor.obrigatorios.join(' ').split(/\\and(?![A-Za-z])/u).map((nome) => leitor.linha(nome, autor.inicio)).filter(Boolean);
}

function lerData(texto: string, leitor: Leitor): Record<string, unknown> {
  const data = ultimaChamada(texto, 'date', 3);
  if (!data) return {};
  const [dia, mes, ano] = data.obrigatorios.map((parte) => leitor.linha(parte, data.inicio));
  return {
    ...(ano ? { ano } : {}),
    ...(dia && mes ? { dataAprovacao: `${dia} de ${mes}` } : {}),
  };
}

/** A folha do TG tem endereço e cidade em campos separados, por autor; a da tese, um campo só. */
function lerEndereco(texto: string, perfil: PerfilIta, leitor: Leitor): Record<string, unknown> {
  const chamada = ultimaChamada(texto, 'itaauthoraddress', 3);
  if (!chamada) return {};
  const [rua, cep, cidade] = chamada.obrigatorios.map((parte) => leitor.linha(parte, chamada.inicio));
  const local = [cep, cidade].filter(Boolean).join(', ');
  if (perfil === 'tg-ita') return { ...(rua ? { enderecoAutor1: rua } : {}), ...(local ? { localAutor1: local } : {}) };
  const endereco = [rua, local].filter(Boolean).join('\n');
  return endereco ? { enderecoAutor: endereco } : {};
}

function lerAssuntos(texto: string, leitor: Leitor): Record<string, unknown> {
  const assuntos = chamadas(texto, 'kwcip', 1).map((chamada) => leitor.linha(chamada.obrigatorios[0], chamada.inicio)).filter(Boolean);
  if (!assuntos.length) return {};
  return { fichaAssuntos: assuntos.join('\n'), assuntosCip: assuntos.map((assunto, i) => `${i + 1}. ${assunto}.`).join(' ') };
}

/** Textos que a `ita.cls` escreve sozinha e que, nas folhas do editor, nascem como dissertação. */
function textosDoGrau(opcoes: readonly string[], curso: string, area: string): Record<string, unknown> {
  const programa = `no Programa de Pós-Graduação em ${curso || '[programa]'}, Área de ${area || '[área de concentração]'}.`;
  if (opcoes.some((opcao) => opcao.startsWith('dsc'))) {
    return {
      tipoTrabalho: 'Tese',
      natureza: 'Tese apresentada à Pró-Reitoria de Pós-Graduação e Pesquisa do Instituto Tecnológico de Aeronáutica, '
        + `como parte dos requisitos para obtenção do título de Doutor em Ciências ${programa}`,
      linhaAprovacao: 'Tese aprovada em sua versão final pelos abaixo assinados:',
    };
  }
  if (opcoes.some((opcao) => opcao.startsWith('quali'))) {
    return {
      tipoTrabalho: 'Exame de Qualificação',
      natureza: 'Exame de Qualificação submetido à avaliação, como parte dos requisitos para obtenção do título de '
        + `Doutor em Ciências ${programa}`,
    };
  }
  return { tipoTrabalho: 'Dissertação' };
}

function lerIdentificacao(texto: string, perfil: PerfilIta, opcoes: readonly string[], leitor: Leitor): Record<string, unknown> {
  const simples = (comando: string): string => {
    const chamada = ultimaChamada(texto, comando, 1);
    return chamada ? leitor.linha(chamada.obrigatorios[0], chamada.inicio) : '';
  };
  const autores = lerAutores(texto, leitor);
  // `\author{Felipe}{Marques Sampaio}`: o segundo argumento é o sobrenome (composto, às vezes).
  const chamadaAutor = ultimaChamada(texto, 'author', 2);
  const autorSobrenome = chamadaAutor && autores.length === 1 ? leitor.linha(chamadaAutor.obrigatorios[1], chamadaAutor.inicio) : '';
  const titulo = simples('title');
  const curso = simples('course');
  const area = simples('area');
  const reitor = perfil === 'tese-ita' ? ultimaChamada(texto, 'boss', 2) : undefined;
  const nomeDoReitor = reitor ? nomeComTratamento(reitor, generoDe(texto, 'bossgender') === 'feminino', leitor) : '';
  return {
    ...(autores.length ? { autores } : {}),
    ...(autorSobrenome ? { autorSobrenome } : {}),
    ...(titulo ? { titulo } : {}),
    ...(curso ? { curso } : {}),
    ...(area ? { area } : {}),
    ...lerOrientacao(texto, 'orientador', perfil, leitor),
    ...lerOrientacao(texto, 'coorientador', perfil, leitor),
    ...(nomeDoReitor ? { reitor: nomeDoReitor } : {}),
    ...lerData(texto, leitor),
    ...lerEndereco(texto, perfil, leitor),
    ...lerAssuntos(texto, leitor),
    ...lerExtrasTg(texto, perfil, leitor),
    ...(perfil === 'tese-ita' ? textosDoGrau(opcoes, curso, area) : {}),
  };
}

// ---------------------------------------------------------------------------
// Folhas escritas no corpo: resumo, dedicatória, epígrafe, listas, registro
// ---------------------------------------------------------------------------

/** Corpo do documento em que cada trecho lido vira espaço. */
export class Corpo {
  texto: string;
  readonly inicio: number;
  constructor(texto: string, inicio: number) { this.texto = texto; this.inicio = inicio; }

  apagar(inicio: number, fim: number): void {
    this.texto = this.texto.slice(0, inicio) + this.texto.slice(inicio, fim).replace(/[^\n]/gu, ' ') + this.texto.slice(fim);
  }

  /** Fim da parte pré-textual: o primeiro capítulo. */
  get fimDoInicio(): number {
    const capitulo = /\\(?:mainmatter|chapter)(?![A-Za-z])/u.exec(this.texto);
    return capitulo ? capitulo.index : 0;
  }

  ambiente(nome: RegExp, limite = this.texto.length): (Ambiente & { inicio: number }) | null {
    for (const abertura of this.texto.slice(0, limite).matchAll(/\\begin\s*\{([A-Za-z]+\*?)\}/gu)) {
      const ambiente = nome.test(abertura[1]) ? encontrarAmbiente(this.texto, abertura.index) : null;
      if (ambiente) return { ...ambiente, inicio: abertura.index };
    }
    return null;
  }
}

/** Ambiente de texto corrido → campo; vazio ou com algo que não cabe no campo, devolve ''. */
function tomarTexto(corpo: Corpo, nome: string, leitor: Leitor): string {
  const ambiente = corpo.ambiente(new RegExp(`^${nome}$`, 'u'));
  if (!ambiente) return '';
  const texto = leitor.paragrafos(ambiente.corpo, corpo.inicio + ambiente.inicio);
  if (texto === null) return '';
  corpo.apagar(ambiente.inicio, ambiente.fim);
  return texto;
}

/** A classe não tem ambiente de epígrafe: o modelo a escreve num `flushright` antes do primeiro capítulo. */
function tomarEpigrafe(corpo: Corpo, leitor: Leitor): Record<string, unknown> {
  const ambiente = corpo.ambiente(/^flushright$/u, corpo.fimDoInicio);
  if (!ambiente) return { temEpigrafe: false };
  const conteudo = ambiente.corpo
    .replace(/\\(?:begin|end)\s*\{spacing\}(?:\s*\{[\d.]*\})?|\\mbox\s*\{\s*\}|\\vfill(?![A-Za-z])/gu, ' ');
  // O autor vem depois do travessão ou, sem ele, num `\textsc` que fecha o texto.
  const assinatura = /(?:---|—|\\textemdash(?![A-Za-z]))\s*(?=\\textsc|[^-\n]*\s*$)|\\par\s*(?=\\textsc\s*\{[^{}]*\}\s*$)/u.exec(conteudo);
  const origem = corpo.inicio + ambiente.inicio;
  const linhas = (tex: string): string | null => {
    const partes = tex.replace(/[{}]\s*$|^\s*\{(?=\\(?:sffamily|itshape|em)(?![A-Za-z]))/gu, ' ')
      .split(/\\\\(?:\[[^\]]*\])?|\\par(?![A-Za-z])/u).map((parte) => leitor.paragrafos(parte, origem));
    return partes.includes(null) ? null : partes.filter(Boolean).join('\n');
  };
  const epigrafe = linhas(assinatura ? conteudo.slice(0, assinatura.index) : conteudo);
  const autor = assinatura ? leitor.linha(conteudo.slice(assinatura.index + assinatura[0].length), origem) : '';
  if (epigrafe === null) return { temEpigrafe: false };
  corpo.apagar(ambiente.inicio, ambiente.fim);
  return epigrafe ? { temEpigrafe: true, epigrafe, autorEpigrafe: autor } : { temEpigrafe: false };
}

/** `\listofabbreviations` seguido da tabela: uma linha "SIGLA — significado" por entrada. */
function tomarListaDupla(corpo: Corpo, comando: RegExp, leitor: Leitor): string {
  const achado = comando.exec(corpo.texto);
  if (!achado) return '';
  const inicio = achado.index + achado[0].length;
  const resto = corpo.texto.slice(inicio);
  const seguinte = /\S/u.exec(resto);
  const ambiente = seguinte && encontrarAmbiente(corpo.texto, inicio + seguinte.index);
  if (!ambiente || !TABELA_INTERNA.test(ambiente.nome)) return '';
  const linhas = (lerTabela(ambiente)?.linhas ?? []).map((celulas) =>
    celulas.map((celula) => leitor.linha(celula, corpo.inicio + inicio)).filter(Boolean).join(' — '));
  corpo.apagar(achado.index, ambiente.fim);
  return linhas.filter(Boolean).join('\n');
}

/** Campos da Folha de Registro (`\itaFRD`) que o editor tem; os da Biblioteca ficam em branco. */
function tomarRegistro(corpo: Corpo, leitor: Leitor): Record<string, unknown> {
  const pedida = /(?<!\{\s*)\\itaFRD(?![A-Za-z])/u.exec(corpo.texto);
  const ler = (nome: string, quantidade = 1): string[] => {
    const chamada = ultimaChamada(corpo.texto, nome, quantidade);
    if (!chamada) return [];
    corpo.apagar(chamada.inicio, chamada.fim);
    return chamada.obrigatorios.map((valor) => leitor.linha(valor, corpo.inicio + chamada.inicio));
  };
  const [orgao] = ler('FRDitaorgaointerno');
  const [autor] = ler('FRDitapalavrasautor');
  const [indexacao] = ler('FRDitapalavrasresult');
  const [apresentacao] = ler('FRDitapalavraapresentacao');
  const [abrangencia, sigilo] = ler('FRDitaOpcoes', 2);
  ['FRDitadata', 'FRDitadocnro', 'FRDitaresumo'].forEach((nome) => ler(nome));
  if (pedida) corpo.apagar(pedida.index, pedida.index + pedida[0].length);
  const marcar = (sim: boolean): string => (sim ? '( X )' : '( )');
  return {
    ...(pedida ? { temFolhaRegistro: true } : {}),
    ...(orgao ? { registroOrgaoInterno: orgao } : {}),
    ...(autor ? { palavrasChave: autor } : {}),
    ...(indexacao ? { registroPalavrasResult: indexacao } : {}),
    ...(apresentacao ? { registroApresentacao: apresentacao } : {}),
    ...(abrangencia === 'I' ? { registroNacional: '( ) Nacional     ( X ) Internacional' } : {}),
    ...(sigilo === 'R' || sigilo === 'S'
      ? { registroSigilo: `( ) OSTENSIVO     ${marcar(sigilo === 'R')} RESERVADO     ${marcar(sigilo === 'S')} SECRETO` } : {}),
  };
}

function tomarFolhas(corpo: Corpo, leitor: Leitor): Record<string, unknown> {
  // O marcador do PDF vem antes da epígrafe no modelo oficial e não é texto do trabalho.
  for (const marcador of [...corpo.texto.matchAll(/\\ifhyperref(?![A-Za-z])[\s\S]*?\\fi(?![A-Za-z])/gu)]) {
    if (/^\\ifhyperref\s*\\pdfbookmark/u.test(marcador[0])) corpo.apagar(marcador.index, marcador.index + marcador[0].length);
  }
  const registro = tomarRegistro(corpo, leitor);
  const palavras = (comando: string): string => {
    const chamada = ultimaChamada(corpo.texto, comando, 1);
    if (!chamada) return '';
    corpo.apagar(chamada.inicio, chamada.fim);
    return leitor.linha(chamada.obrigatorios[0], corpo.inicio + chamada.inicio);
  };
  const palavrasChave = palavras('keywords');
  const keywords = palavras('englishkeywords');
  const dedicatoria = tomarTexto(corpo, 'itadedication', leitor);
  const agradecimentos = tomarTexto(corpo, 'itathanks', leitor);
  const resumo = tomarTexto(corpo, 'abstract', leitor);
  const abstract = tomarTexto(corpo, 'englishabstract', leitor);
  const siglas = tomarListaDupla(corpo, /\\listofabbreviations(?![A-Za-z])/u, leitor);
  const simbolos = tomarListaDupla(corpo, /\\listofsymbols?(?![A-Za-z])/u, leitor);
  const tem = (comando: string): boolean => new RegExp(`\\\\${comando}(?![A-Za-z])`, 'u').test(corpo.texto);
  return {
    ...registro,
    ...(palavrasChave ? { palavrasChave } : {}),
    ...(keywords ? { keywords } : {}),
    temDedicatoria: !!dedicatoria, ...(dedicatoria ? { dedicatoria } : {}),
    temAgradecimentos: !!agradecimentos, ...(agradecimentos ? { agradecimentos } : {}),
    ...tomarEpigrafe(corpo, leitor),
    ...(resumo ? { resumo } : {}),
    ...(abstract ? { abstract } : {}),
    ...(siglas ? { siglas } : {}),
    ...(simbolos ? { simbolos } : {}),
    // Lista que o trabalho não pede fica desligada; pedida, o editor a monta sozinho.
    ...(tem('listoffigures') ? {} : { temListaFiguras: false }),
    ...(tem('listoftables') ? {} : { temListaTabelas: false }),
  };
}

// ---------------------------------------------------------------------------
// Entrada
// ---------------------------------------------------------------------------

/** O que o projeto informa e o editor não tem onde guardar: melhor avisar do que sumir com o dado. */
function avisoDoQueNaoCabe(texto: string, perfil: PerfilIta, leitor: Leitor): AvisoParser[] {
  const nomes = (comando: string, quantidade: number, nome: number): string[] => chamadas(texto, comando, quantidade)
    .map(({ obrigatorios, inicio }) => leitor.linha(obrigatorios[nome], inicio)).filter(Boolean);
  const banca = nomes('examiner', 4, 1);
  // No TG a coordenação e o CDU têm campo (`lerExtrasTg`); na tese, só o CDU segue sem.
  const coordenador: string[] = [];
  const cdu = perfil === 'tg-ita' ? [] : nomes('cdu', 1, 0);
  const partes = [
    ...(banca.length ? [`banca: ${banca.join(', ')}`] : []),
    ...(coordenador.length ? [`coordenação do curso: ${coordenador.at(-1)}`] : []),
    ...(cdu.length ? [`CDU: ${cdu.at(-1)}`] : []),
  ];
  const primeira = /\\(?:examiner|bosscourse|cdu)(?![A-Za-z])/u.exec(texto);
  if (!partes.length) return [];
  return [{
    codigo: 'dado_sem_campo', mensagem: 'As folhas do ITA no editor ainda não têm campo para estes dados; eles não foram importados.',
    trecho: partes.join(' · '), origem: primeira?.index ?? 0,
  }];
}

/**
 * Lê o modelo do ITA; `null` quando a classe é outra. `original` é o documento sem comentários,
 * e `[inicioCorpo, fimCorpo)` o trecho entre `\begin{document}` e `\end{document}`.
 */
export function lerModeloIta(
  original: string, inicioCorpo: number, fimCorpo: number, macros: string,
): LeituraDoModelo | null {
  const preambulo = original.slice(0, inicioCorpo);
  const opcoes = opcoesDaClasse(preambulo);
  if (!opcoes) return null;
  const perfil: PerfilIta = opcoes.some((opcao) => OPCAO_TG.test(opcao)) ? 'tg-ita' : 'tese-ita';
  const leitor = criarLeitor(macros);
  const corpo = new Corpo(original.slice(inicioCorpo, fimCorpo), inicioCorpo);
  const texto = original.slice(0, fimCorpo);
  const dados = { ...lerIdentificacao(texto, perfil, opcoes, leitor), ...tomarFolhas(corpo, leitor) };
  const avisos = [...leitor.avisos, ...avisoDoQueNaoCabe(texto, perfil, leitor)];
  // No pacote exportado pelo editor os metadados vêm dentro do corpo.
  for (const [comando, quantidade] of COMANDOS_DE_IDENTIFICACAO) {
    for (const { inicio, fim } of chamadas(corpo.texto, comando, quantidade)) corpo.apagar(inicio, fim);
  }
  return { modelo: { perfil, dados }, corpo: corpo.texto, avisos, citacoes: [...leitor.citacoes] };
}

const COMANDOS_DE_IDENTIFICACAO: ReadonlyArray<[comando: string, argumentos: number]> = [
  ['authorgender', 1], ['advisorgender', 1], ['coadvisorgender', 1], ['bossgender', 1], ['bosscoursegender', 1],
  ['course', 1], ['area', 1], ['author', 2], ['mtoautores', 5], ['itaauthoraddress', 3], ['title', 1],
  ['advisor', 3], ['coadvisor', 3], ['boss', 2], ['bosscourse', 2], ['kwcip', 1], ['examiner', 4], ['date', 3], ['cdu', 1],
];
