import { criarRastreadorLiteral, lerArgumentos, linhasDe, posicaoComentario } from './leitura.mts';
import type { Trecho } from './linhas-impressas.mts';
import { pecasDoBloco, type Posicao } from './paragrafo-impresso.mts';

type Bloco = Parameters<typeof pecasDoBloco>[0];
type Comando = Trecho & { nome: string; linha: number };
const auxiliares = new Map([
  ['toc', 'tableofcontents'], ['lof', 'listoffigures'], ['lot', 'listoftables'],
  ['lol', 'lstlistoflistings'], ['loa', 'listofalgorithms'],
  ['nls', 'printnomenclature'], ['gls', 'printglossary'], ['acr', 'printacronyms'],
]);
const titulos = new Map([
  ['contents', 'tableofcontents'], ['table of contents', 'tableofcontents'], ['sumário', 'tableofcontents'],
  ['list of figures', 'listoffigures'], ['lista de figuras', 'listoffigures'], ['lista de ilustrações', 'listoffigures'],
  ['list of tables', 'listoftables'], ['lista de tabelas', 'listoftables'],
]);

function comandos(blocos: readonly Bloco[]) {
  const lista: Comando[] = [];
  const extensoes = new Map(auxiliares);
  const nomes = new Map([['listoflistings', 'lstlistoflistings']]);
  const fontes: { arquivo: string; texto: string }[] = [];
  const registrar = (ext: string, nome: string) => {
    if (!/^[\w-]+$/u.test(ext) || /^(tex|ltx|sty|cls|bib|aux)$/iu.test(ext)) return;
    const chave = extensoes.get(ext) ?? nome;
    extensoes.set(ext, chave);
    nomes.set(nome, chave);
  };
  // As definições podem vir depois do arquivo principal na ordem do projeto.
  for (const { tipo, dados } of blocos) {
    if (tipo !== 'arquivo' || typeof dados.texto !== 'string' || typeof dados.caminho !== 'string') continue;
    const arquivo = dados.caminho;
    if (!/\.(tex|ltx|sty|cls)$/iu.test(arquivo)) continue;
    const literal = criarRastreadorLiteral();
    const texto = linhasDe(dados.texto).map(linha => {
      const corte = literal(linha) ? 0 : posicaoComentario(linha);
      return corte < 0 ? linha : linha.slice(0, corte) + linha.slice(corte).replace(/[^\r\n]/g, ' ');
    }).join('');
    const declaracoes = /(?<!\\)\\(newlistof|newfloat|DeclareFloatingEnvironment|DeclareNewTOC|newcommand|renewcommand|providecommand)(?![a-zA-Z@])\*?/gu;
    for (const m of texto.matchAll(declaracoes)) {
      const tipo = m[1];
      const { obrigatorios: [nome, segundo, terceiro], opcionais } = lerArgumentos(texto, m.index + m[0].length,
        tipo === 'newfloat' ? 3 : tipo.startsWith('Declare') ? 1 : 2);
      if (!nome) continue;
      if (tipo === 'newlistof' && segundo) registrar(segundo, 'listof' + nome);
      if (tipo === 'newfloat' && terceiro) registrar(terceiro, 'listof:' + nome);
      if (tipo === 'DeclareNewTOC') registrar(nome, 'listof' + nome);
      if (tipo === 'DeclareFloatingEnvironment') {
        const ext = /\bfileext\s*=\s*\{?([\w-]+)/u.exec(opcionais.join(','))?.[1];
        registrar(ext ?? 'lo' + nome, 'listof' + nome + 's');
      }
      const aux = /\\@starttoc\s*\{([\w-]+)\}/u.exec(segundo ?? '');
      if (aux && nome.startsWith('\\')) registrar(aux[1], nome.slice(1));
    }
    if (/\.(tex|ltx)$/iu.test(arquivo)) fontes.push({ arquivo, texto });
  }
  for (const { arquivo, texto } of fontes) {
    let inicio = 0;
    const corpo = texto.indexOf('\\begin{document}');
    for (const [i, linha] of linhasDe(texto).entries()) {
      const base = inicio;
      inicio += linha.length;
      for (const m of linha.matchAll(/(?<!\\)\\([a-zA-Z@]+)\*?/gu)) {
        const de = base + m.index;
        if (de < corpo || /\\(?:(?:re)?newcommand|providecommand|def)\s*\{?\s*$/u.test(linha.slice(0, m.index))) continue;
        let nome = m[1];
        let ate = de + m[0].length;
        if (nome === 'printglossary') {
          const opcoes = /^\s*\[([^\]]*)\]/u.exec(texto.slice(ate));
          if (opcoes) {
            ate += opcoes[0].length;
            if (/\btype\s*=\s*(?:acronym|\\acronymtype)/u.test(opcoes[1])) nome = 'printacronyms';
          }
        } else if (nome === 'listof') {
          const args = lerArgumentos(texto, ate, 2);
          if (args.obrigatorios.length !== 2) continue;
          nome += ':' + args.obrigatorios[0];
          ate = args.fim;
        } else if (!nomes.has(nome) && !/^(?:maketitle|tableofcontents|lstlistoflistings|listof[A-Za-z]+|imprimircapa|imprimirfolhaderosto|printnomenclature|printglossar(?:y|ies)|printacronyms)$/u.test(nome)) continue;
        lista.push({ arquivo, linha: i + 1, nome: nomes.get(nome) ?? nome, de, ate });
      }
    }
  }
  return { lista, extensoes };
}

/** A entrada do .lof é uma cópia. Só a legenda no corpo é editável.
 * null protege uma entrada reconhecida mesmo sem comando inequívoco. */
export function pretextuaisGerados(blocos: readonly Bloco[]): Map<string, Trecho | null> {
  const { lista, extensoes } = comandos(blocos);
  const gerados = new Map<string, Trecho | null>();
  const recentes = new Map<string, Comando>();
  const paginas = new Map<number, Set<string>>();
  for (const bloco of blocos) {
    const pos = bloco.dados.posLatex as (Posicao & { pecas?: Posicao[] }) | undefined;
    if (!pos) continue;
    for (const parte of pos.pecas ?? [pos]) {
      const nome = extensoes.get(parte.fonte?.[0]?.split('.').at(-1) ?? '');
      if (!nome) continue;
      const nomes = paginas.get(parte.pagina) ?? new Set<string>();
      nomes.add(nome);
      paginas.set(parte.pagina, nomes);
    }
  }
  for (const bloco of blocos) {
    if (!bloco.dados.posLatex || bloco.tipo !== 'paragrafo') continue;
    const titulo = titulos.get(String(bloco.dados.texto).trim().replace(/\s+/gu, ' ').toLowerCase());
    for (const { pos } of pecasDoBloco(bloco)) {
      const { fonte } = pos;
      const arquivo = fonte?.[0] ?? '';
      const auxiliar = extensoes.get(arquivo.split('.').at(-1) ?? '');
      const diretos = fonte && !auxiliar ? lista.filter(c => (arquivo === c.arquivo || arquivo.endsWith('/' + c.arquivo))
        && c.linha >= fonte[1] && c.linha <= fonte[2]) : [];
      const direto = diretos.find(c => c.nome === titulo) ?? (diretos.length === 1 ? diretos[0] : undefined);
      // Capturas antigas podem atribuir ao título a linha de uma legenda.
      // Só usamos o nome como alternativa se não há origem ou se o título
      // está na mesma página que as entradas do auxiliar correspondente.
      const nome = auxiliar ?? direto?.nome ?? (!fonte || paginas.get(pos.pagina)?.has(titulo ?? '') ? titulo : undefined);
      if (!nome) continue;
      const candidatos = lista.filter(c => c.nome === nome ||
        (c.nome === 'printglossaries' && (nome === 'printglossary' || nome === 'printacronyms')));
      if (!auxiliar && !candidatos.length) continue;
      const comando = direto ?? recentes.get(nome) ?? (candidatos.length === 1 ? candidatos[0] : null);
      if (comando) recentes.set(nome, comando);
      gerados.set(bloco.id, comando);
      break;
    }
  }
  return gerados;
}
