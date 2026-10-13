// ============================================================================
// PRÉ-TEXTUAIS DO ITA EM LaTeX — quem imprime as folhas é a `ita.cls`.
//
// DECISÃO DE DESENHO: onde a classe oferece a folha, quem a imprime é ELA.
// `\maketitle` monta a capa do TG, a folha de rosto da tese e o VERSO com o CIP
// a partir dos metadados (`\author`, `\advisor`, `\course`, `\area`, `\cdu`,
// `\date`, `\examiner`, `\kwcip`…) — é o que o modelo oficial faz
// (`testes/mockup-tcc/Tese_ITA_Pos/tese.tex`, l.60-152). Reescrever essas folhas
// em TeX nosso seria repetir pior o que a classe já mediu.
//
// Então este módulo emite: (1) os METADADOS e (2) as folhas que dependem do
// texto do autor, nas macros da própria classe:
//
//   \maketitle                                        capa/rosto + CIP
//   \begin{itadedication}…\end{itadedication}         dedicatória
//   \begin{itathanks}…\end{itathanks}                 agradecimentos
//   epígrafe (a classe não tem ambiente: o modelo escreve a página na mão)
//   \begin{abstract}…  + \keywords{}                  resumo
//   \begin{englishabstract}… + \englishkeywords{}     abstract
//   \listoffigures \listoftables \listofabbreviations \listofsymbols
//   \tableofcontents
//
// O `\frontmatter`/`\mainmatter` fica com o bloco: os pré-textuais abrem o
// frontmatter e fecham com `\mainmatter`, senão o primeiro capítulo continuaria
// com fólio romano.
//
// BUURACO DECLARADO: a folha de REGISTRO do TG (`\itaFRD` + `\FRDita*`) precisa
// de data, número do documento e órgão interno, que o editor não coleta; e a
// ERRATA não existe no modelo do ITA. Nenhuma das duas é emitida ainda.
// ============================================================================

import { paraLaTeX } from '../inline.ts';
import { normalizarAutores, temCoorientadorAtivo } from './pretextuais-ita.mts';
import { apresentacaoOrientador } from './orientacao-ita.mts';

/** Os dados do bloco de pré-textuais, como o editor os guarda. */
export interface DadosPretextuaisIta {
  [campo: string]: unknown;
}

function texto(valor: unknown): string {
  return valor == null ? '' : String(valor).trim();
}

/** Uma entrada por linha (as listas de siglas/símbolos e as palavras-chave). */
function linhas(valor: unknown): string[] {
  const bruto = Array.isArray(valor) ? valor.map(texto) : texto(valor).split(/\r?\n/u);
  return bruto.map((linha) => linha.trim()).filter(Boolean);
}

/**
 * Nome completo → (nome, sobrenome), como a `ita.cls` pede em `\author`.
 * O modelo oficial passa `\author{Maria das Graças}{Silva}`: o sobrenome é a
 * última palavra, o resto é o nome.
 */
export function nomeESobrenome(nome: unknown): [string, string] {
  const partes = texto(nome).split(/\s+/u).filter(Boolean);
  if (!partes.length) return ['', ''];
  if (partes.length === 1) return [partes[0], ''];
  return [partes.slice(0, -1).join(' '), partes[partes.length - 1]];
}

/**
 * `\author{nome}{sobrenome}` do PRIMEIRO autor (é o que a classe guarda) e,
 * com mais de um, `\mtoautores` — o adaptador troca por todos as formas em que
 * a classe imprime o autor (capa, CIP, referência, cessão, aprovação), como a
 * folha mostra. Vazio não vira comando (a classe imprimiria nada).
 */
function linhaAuthor(dados: DadosPretextuaisIta): string {
  const autores = normalizarAutores(dados.autores ?? dados).map(texto).filter(Boolean);
  const [nome, sobrenome] = nomeESobrenome(autores[0]);
  if (!nome) return '';
  const linha = `\\author{${paraLaTeX(nome)}}{${paraLaTeX(sobrenome)}}\n`;
  if (autores.length < 2) return linha;
  const tex = autores.map((autor) => paraLaTeX(autor));
  const referencia = autores.map((autor) => {
    const [n, s] = nomeESobrenome(autor);
    return s ? `\\MakeUppercase{${paraLaTeX(s)}}, ${paraLaTeX(n)}` : paraLaTeX(n);
  }).join('; ');
  const assinaturas = tex.map((autor) => `${autor}\\par Autor(a)`)
    .join('\\vspace*{\\stretch{1}}\\par\\hspace{3cm}\\hrulefill\\hspace{3cm}\\par ');
  const cessao = tex.map((autor) => `\\rule{75mm}{0.2mm}\\\\{\\normalsize ${autor}}\\par\\vspace{2\\baselineskip}`).join('');
  return linha + `\\mtoautores{${tex.join('; ')}}{${tex.join(' \\\\ ')}}{${referencia}}{${assinaturas}}{${cessao}}\n`;
}

/** "15 de dezembro de 2026" → ['15', 'dezembro', '2026']; o resto, só o ano. */
function partesDaData(data: string, ano: string): [string, string, string] {
  const m = /^\s*(\d{1,2})\s+de\s+([\p{L}]+)(?:\s+de\s+(\d{4}))?\s*$/u.exec(data);
  return m ? [m[1], m[2], m[3] || ano] : ['', '', ano];
}

/** Bloco de metadados que a `\maketitle` consome. */
function metadados(dados: DadosPretextuaisIta, perfil: string): string {
  // A classe já escreve "Curso de" antes do nome (`\courseof\ \itaworkcourse`
  // e as frases da ficha): o valor "Curso de Engenharia…" saía "Curso de Curso de".
  const curso = texto(dados.curso).replace(/^curso\s+de\s+/iu, '');
  const area = texto(dados.area);
  const titulo = texto(dados.titulo);
  const orientador = texto(dados.orientador);
  const coorientador = texto(dados.coorientador);
  // No TG a folha escreve "Orientadora / Profa. Dra. Marina Costa": papel com
  // gênero e titulação (`apresentacaoOrientador`). A tese mostra só o vínculo
  // e o nome. O vínculo escrito pelo autor, quando há, sempre vence.
  const tg = perfil === 'tg-ita';
  const apOrientador = apresentacaoOrientador({ ...dados, orientacaoPessoa: 'orientador' } as never);
  const apCoorientador = apresentacaoOrientador({ ...dados, orientacaoPessoa: 'coorientador' } as never);
  const orientadorVinculo = texto(dados.orientadorVinculo) || (tg ? apOrientador.papel : 'Orientador');
  const coorientadorVinculo = texto(dados.coorientadorVinculo) || (tg ? apCoorientador.papel : 'Coorientador');
  const orientadorTitulo = tg ? apOrientador.titulo : '';
  const coorientadorTitulo = tg ? apCoorientador.titulo : '';
  const [dia, mes, anoData] = partesDaData(texto(dados.dataAprovacao), texto(dados.ano));
  const reitor = texto(dados.reitor);
  const reitorVinculo = texto(dados.reitorVinculo);
  const ano = texto(dados.ano);
  const endereco = linhas(dados.enderecoAutor).join(', ');
  const local = texto(dados.local) || 'São José dos Campos';

  // Gênero: a classe flexiona "Orientador(a)"/"Coorientador(a)" e o nome do
  // autor na cessão pelo `\*gender`; sem ele saía tudo no feminino. O editor
  // guarda o do orientador e do coorientador; o do autor não é coletado, e a
  // folha usa a forma genérica — no masculino, como "NOME DO AUTOR" da tese.
  const genero = (valor: unknown) => (valor === 'feminino' ? 'fem' : 'masc');
  const variosAutores = normalizarAutores(dados.autores ?? dados).map(texto).filter(Boolean).length > 1;
  const generos = `\\authorgender{masc}\n\\advisorgender{${genero(dados.orientadorGenero)}}\n`
    + `\\coadvisorgender{${genero(dados.coorientadorGenero)}}\n`
    // Com mais de um autor, os textos da cessão no plural neutro da folha.
    + (variosAutores
      ? '\\gdef\\itacipauthorname{NOME DO(S) AUTOR(ES):}\n'
        + '\\gdef\\itacesdirtgtextbabel{É concedida ao Instituto Tecnológico de Aeronáutica permissão para reproduzir cópias deste trabalho de graduação e para emprestar ou vender cópias somente para propósitos acadêmicos e científicos. O(s) autor(es) reserva(m) outros direitos de publicação e nenhuma parte deste trabalho de graduação pode ser reproduzida sem a autorização do(s) autor(es).}\n'
      : '');

  return '% --- metadados: quem monta a capa/rosto/ficha é a ita.cls ---\n'
    + generos
    + (curso ? `\\course{${paraLaTeX(curso)}}\n` : '')
    + (area ? `\\area{${paraLaTeX(area)}}\n` : '')
    + linhaAuthor(dados)
    + (endereco || local ? `\\itaauthoraddress{${paraLaTeX(endereco)}}{}{${paraLaTeX(local)}}\n` : '')
    + (titulo ? `\\title{${paraLaTeX(titulo)}}\n` : '')
    // A PALAVRA vem do editor (o campo de vínculo): `\advisor[palavra]{}{nome}{}`
    // imprime a palavra do autor no lugar do default da classe, que é flexionado
    // por gênero e sai "Orientadora" para um orientador homem — o editor não
    // coleta gênero, e adivinhar seria pior que respeitar o que a pessoa escreveu.
    + (orientador ? `\\advisor[${paraLaTeX(orientadorVinculo)}]{${paraLaTeX(orientadorTitulo)}}{${paraLaTeX(orientador)}}{}\n` : '')
    + (temCoorientadorAtivo(dados as never) && coorientador
      ? `\\coadvisor[${paraLaTeX(coorientadorVinculo)}]{${paraLaTeX(coorientadorTitulo)}}{${paraLaTeX(coorientador)}}{}\n` : '')
    // A `\thethesistitlepage` imprime `\@boss` SEMPRE (l.502) e ele só existe
    // depois de `\boss` chamado — sem esta linha o `\maketitle` morre em
    // "Undefined control sequence". Quem assina a aprovação na folha de rosto do
    // ITA é o Pró-Reitor, que é o campo `reitor` do editor; por isso ele NÃO
    // entra também como `\examiner` (apareceria duas vezes na mesma folha).
    // Sem o campo, a linha sai vazia — o editor não coleta esse dado ainda.
    + `\\boss[${paraLaTeX(reitorVinculo)}]{}{${paraLaTeX(reitor)}}\n`
    // A folha de rosto do TG imprime TAMBÉM `\@bosscourse` (o coordenador do
    // curso) e quebra se `\bosscourse` nunca foi chamado. O editor não coleta
    // esse nome: a linha sai vazia em vez de receber um nome errado (buraco
    // declarado — inventar aqui seria pior que a linha em branco).
    + '\\bosscourse{}{}\n'
    + linhas(dados.fichaAssuntos).map((assunto) => `\\kwcip{${paraLaTeX(assunto)}}\n`).join('')
    // A folha de rosto da TESE imprime só o ano; a do TG imprime mês e dia —
    // que o editor ainda não coleta (buraco declarado no cabeçalho).
    + (anoData || ano ? `\\date{${paraLaTeX(dia)}}{${paraLaTeX(mes)}}{${paraLaTeX(anoData || ano)}}\n` : '')
    + '\\frontmatter\n';
}

/** A epígrafe: a classe não tem ambiente, então sai como no modelo oficial. */
function epigrafe(dados: DadosPretextuaisIta): string {
  const citacao = texto(dados.epigrafe);
  const autor = texto(dados.autorEpigrafe);
  if (!citacao) return '';
  return '\\thispagestyle{empty}\n'
    + '\\begin{flushright}\n\\begin{spacing}{1}\n\\mbox{}\\vfill\n'
    + `{\\sffamily\\itshape\n${paraLaTeX(citacao)}\\par}\n`
    + (autor ? `\\par\\textsc{${paraLaTeX(autor)}}\n` : '')
    + '\\end{spacing}\n\\end{flushright}\n\n';
}

/** Uma folha de resumo/abstract com as palavras-chave da classe. */
function resumo(dados: DadosPretextuaisIta): string {
  const partes: string[] = [];
  const resumoPt = texto(dados.resumo);
  if (resumoPt) {
    partes.push(`\\begin{abstract}\n\\noindent\n${paraLaTeX(resumoPt)}\n\\end{abstract}\n`);
    const chaves = linhas(dados.palavrasChave).join('; ');
    if (chaves) partes.push(`\\keywords{${paraLaTeX(chaves)}}\n`);
    partes.push('\n');
  }
  const resumoEn = texto(dados.abstract);
  if (resumoEn) {
    partes.push(`\\begin{englishabstract}\n\\noindent\n${paraLaTeX(resumoEn)}\n\\end{englishabstract}\n`);
    const chaves = linhas(dados.keywords).join('; ');
    if (chaves) partes.push(`\\englishkeywords{${paraLaTeX(chaves)}}\n`);
    partes.push('\n');
  }
  return partes.join('');
}

/** Listas de abreviaturas e símbolos — as macros da classe imprimem o título. */
function listas(dados: DadosPretextuaisIta): string {
  const siglas = linhas(dados.siglas);
  const simbolos = linhas(dados.simbolos);
  const partes: string[] = [];
  if (siglas.length) {
    partes.push('\\listofabbreviations\n',
      ...siglas.map((linha) => `${paraLaTeX(linha)}\\par\n`), '\n');
  }
  if (simbolos.length) {
    partes.push('\\listofsymbols\n',
      ...simbolos.map((linha) => `${paraLaTeX(linha)}\\par\n`), '\n');
  }
  return partes.join('');
}

/**
 * Os pré-textuais do ITA em TeX, prontos para entrar no corpo do documento.
 *
 * `perfil` é `tg-ita` ou `tese-ita`: muda só o que a classe decide sozinha
 * (`\maketitle` escolhe a capa do TG ou a folha de rosto da tese pela opção da
 * classe) e as folhas opcionais que o editor liga por perfil.
 */
export function texDosPretextuaisIta(dados: DadosPretextuaisIta = {}, perfil = 'tese-ita'): string {
  const temDedicatoria = texto(dados.dedicatoria) && dados.temDedicatoria !== false;
  const temAgradecimentos = texto(dados.agradecimentos) && dados.temAgradecimentos !== false;
  const temEpigrafe = texto(dados.epigrafe) && dados.temEpigrafe !== false;
  const temResumo = !!texto(dados.resumo) || !!texto(dados.abstract);

  return '% ===== pré-textuais (a ita.cls imprime as folhas) =====\n'
    + metadados(dados, perfil)
    + '\\maketitle\n\n'
    + (temDedicatoria ? `\\begin{itadedication}\n${paraLaTeX(texto(dados.dedicatoria))}\n\\end{itadedication}\n\n` : '')
    + (temAgradecimentos ? `\\begin{itathanks}\n${paraLaTeX(texto(dados.agradecimentos))}\n\\end{itathanks}\n\n` : '')
    + (temEpigrafe ? epigrafe(dados) : '')
    + (temResumo ? resumo(dados) : '')
    + '\\listoffigures\n\\listoftables\n\n'
    + listas(dados)
    + '\\tableofcontents\n\n'
    // Fecha os pré-textuais: sem isto o primeiro capítulo seguiria com fólio
    // romano (o `\frontmatter` foi emitido antes do `\maketitle`).
    + '\\mainmatter\n';
}
