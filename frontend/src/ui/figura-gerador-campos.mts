// filepath: web/src/ui/figura-gerador-campos.mts
// ============================================================================
// A LEITURA DOS WIDGETS do painel de recursos de nuvem.
//
// O catálogo do serviço descreve cada campo com um `widget` (`pares`, `matriz`,
// `tabela`, `lista_objetos`, `lista_numerica`, `lista_textos`, `rotacao`…). O
// painel desenha um controle próprio para cada um — e este módulo é a parte
// PURA dessa conversa: texto digitado (ou colado do Excel) vira número, lista,
// matriz ou lista de objetos, sem tocar no DOM.
//
// Ele existe separado do `.ts` de wiring pelo motivo de sempre: o que decide o
// que o usuário quis dizer quando digita "1,5; 2,5" precisa de teste no Node, e
// o `<table>` que ele vê precisa de navegador. Misturar os dois deixaria a
// regra da vírgula decimal sem prova.
//
// A vírgula é o caso difícil e por isso mora aqui, documentada: em português ela
// é separador E marca decimal, e "1,5" tanto pode ser o número um e meio quanto
// a lista de dois itens. A regra abaixo é a do mockup, que já rodou com dados
// reais de planilha — ver `docs/arquitetura/BLOCOS-DE-NUVEM.md`.
// ============================================================================

/** Números que um widget "plano" aceita (o que a grade e o intervalo leem). */
export function numeroDoToken(token: unknown): number {
  return Number(String(token).trim().replace(/[,;]+$/, '').replace(',', '.'));
}

/**
 * Uma lista de números digitada à mão.
 *
 * A ordem das tentativas é a regra, não um detalhe:
 *
 *   1. `;` ou quebra de linha separam EXPLICITAMENTE — e aí a vírgula fica
 *      livre para ser decimal ("1,5; 2,5; 3" são três números);
 *   2. espaço separa itens ("12 15 11");
 *   3. um token com UMA vírgula é decimal ("2,1"); com várias, separa
 *      ("1,2,3" são três).
 *
 * Errado por natureza: "1,2" é ambíguo e a regra escolhe decimal. Quem quis
 * dois números separa com `;` ou espaço — e o resumo ao lado do campo mostra
 * quantos valores foram reconhecidos, para o engano aparecer na hora.
 */
export function lerListaNumerica(texto: unknown): number[] {
  const bruto = String(texto ?? '').trim();
  if (!bruto) return [];
  const validos = (partes: string[]): number[] =>
    partes.map(numeroDoToken).filter((n) => Number.isFinite(n));

  if (/[;\n]/.test(bruto)) {
    return validos(bruto.split(/[;\n]+/).flatMap((t) => t.trim().split(/\s+/)).filter(Boolean));
  }
  if (/\s/.test(bruto)) return validos(bruto.split(/\s+/).filter(Boolean));
  return (bruto.match(/,/g) || []).length === 1
    ? validos([bruto])
    : validos(bruto.split(',').filter((t) => t.trim() !== ''));
}

/** O caminho de volta: a lista vira o que o `<textarea>` mostra. */
export function escreverListaNumerica(valores: unknown): string {
  return (Array.isArray(valores) ? valores : []).join(', ');
}

/** Lista de textos: `;` ou quebra de linha separam (texto pode ter vírgula). */
export function lerListaTextos(texto: unknown): string[] {
  return String(texto ?? '')
    .split(/[;\n]+/)
    .map((t) => t.trim())
    .filter(Boolean);
}

/**
 * Colagem de bloco (Excel / LibreOffice): a LINHA separa registros; tabulação,
 * `;` ou `,` separam colunas.
 *
 * A tabulação vem primeiro de propósito: quando existe tab, é ela que separa —
 * e aí `1,5` continua sendo um número com vírgula decimal em vez de virar duas
 * colunas.
 */
export function lerBloco(texto: unknown): string[][] {
  return String(texto ?? '')
    .split(/\r?\n/)
    .map((linha) => {
      const separador = linha.includes('\t') ? /\t/ : linha.includes(';') ? /;/ : /,/;
      return linha.split(separador).map((c) => c.trim());
    })
    .filter((linha) => linha.some((c) => c !== ''));
}

/** O que uma linha vazia de uma grade tem em cada coluna, dado o tipo dela. */
export function celulaVazia(tipo: string): unknown {
  if (tipo === 'numero') return null;
  if (tipo === 'lista_numerica' || tipo === 'lista_textos') return [];
  return '';
}

/**
 * O valor inicial de uma célula, já no tipo da coluna.
 *
 * A grade devolve `null` onde o usuário não digitou nada, e o serviço recusa
 * `null` num campo numérico — a troca por `0` é do `obter` da grade, e mora
 * aqui para valer também no teste.
 */
export function valorDaCelula(tipo: string, bruto: unknown): unknown {
  if (tipo === 'numero') {
    if (bruto === null || bruto === undefined || bruto === '') return null;
    const n = typeof bruto === 'number' ? bruto : numeroDoToken(bruto);
    return Number.isFinite(n) ? n : null;
  }
  if (tipo === 'lista_numerica') {
    return Array.isArray(bruto) ? bruto.map((n) => numeroDoToken(n)) : lerListaNumerica(bruto);
  }
  if (tipo === 'lista_textos') {
    return Array.isArray(bruto) ? bruto.map(String) : lerListaTextos(bruto);
  }
  return bruto === null || bruto === undefined ? '' : String(bruto);
}

/**
 * Uma coluna de grade, como o catálogo a descreve (ou como o widget a inventa).
 *
 * `nome` é a chave do subcampo quando ela existe (`lista_objetos`): é o que
 * permite ler o `padrao` do catálogo, que nesse widget vem como lista de
 * OBJETOS (`[{"x": [...], "valores": [...]}]`) e não como lista de listas.
 *
 * `largura` é opcional e vira `min-width` na célula.
 */
export interface ColunaDaGrade {
  rotulo: string;
  tipo: string;
  nome?: string;
  largura?: string;
}

/** Uma linha de grade, já tipada. */
export type LinhaDaGrade = unknown[];

/**
 * As linhas iniciais de uma grade a partir do `padrao` do catálogo.
 *
 * Aceita as DUAS formas que o catálogo usa, e é essa a razão de a função
 * existir em vez de um `map` no lugar da chamada:
 *
 *   - lista de LISTAS (`matriz`, `tabela`, `pares`): a coluna é a posição;
 *   - lista de OBJETOS (`lista_objetos`): a coluna é o NOME do subcampo.
 *
 * Ler um objeto pela posição dava uma linha de células vazias — e o campo
 * obrigatório aparecia como "não preenchido" com o padrão bem ali na tela.
 *
 * Grade nunca nasce vazia: uma tabela sem nenhuma linha não tem onde clicar
 * para digitar, e o usuário fica preso. Sem padrão, entra uma linha em branco.
 */
export function linhasIniciais(valor: unknown, colunas: readonly ColunaDaGrade[]): LinhaDaGrade[] {
  const lista = Array.isArray(valor) && valor.length ? valor : null;
  if (!lista) return [colunas.map((c) => celulaVazia(c.tipo))];
  return lista.map((linha) => {
    if (linha && typeof linha === 'object' && !Array.isArray(linha)) {
      const registro = linha as Record<string, unknown>;
      return colunas.map((c) => (c.nome ? valorDaCelula(c.tipo, registro[c.nome]) : celulaVazia(c.tipo)));
    }
    const celulas = Array.isArray(linha) ? linha : [linha];
    return colunas.map((c, j) => valorDaCelula(c.tipo, celulas[j]));
  });
}

/**
 * As colunas de um widget estrutural a partir do campo do catálogo.
 *
 * `subcampos` (de `lista_objetos`) manda quando existe: cada subcampo é uma
 * coluna com o rótulo e o tipo dele. Sem subcampos, as colunas saem genéricas
 * (`C1`, `C2`…) com a largura da primeira linha do padrão — que é o caso de
 * `matriz` e `tabela`.
 */
export function colunasDoCampo(campo: {
  widget?: string;
  subcampos?: Array<{ nome: string; tipo?: string; rotulo?: string }>;
  padrao?: unknown;
}): ColunaDaGrade[] {
  const subcampos = Array.isArray(campo?.subcampos) ? campo.subcampos : [];
  if (subcampos.length) {
    return subcampos.map((sub) => ({
      rotulo: String(sub.rotulo || sub.nome || ''),
      tipo: String(sub.tipo || 'texto'),
      // `nome` é o que faz o `padrao` em forma de OBJETO ser lido certo.
      nome: String(sub.nome || ''),
    }));
  }
  const padrao = Array.isArray(campo?.padrao) ? campo.padrao : [];
  const primeira = Array.isArray(padrao[0]) ? padrao[0] : [];
  const largura = Math.max(2, primeira.length);
  const numerica = String(campo?.widget || '') === 'matriz';
  return Array.from({ length: largura }, (_, j) => ({
    rotulo: `C${j + 1}`,
    tipo: numerica ? 'numero' : 'texto',
  }));
}

/**
 * O par `x`/`y` do catálogo vira UMA grade de duas colunas — hoje nenhuma
 * capacidade declara os dois separados (as que têm pares usam um campo só, com
 * `widget: 'pares'`), e é por isso que este ajudante NÃO existe: a regra sem
 * usuário vira código morto que o próximo leitor acha que é contrato.
 */

/** Separa `[x, y]` das linhas de uma grade de pares. */
export function separarPares(linhas: readonly LinhaDaGrade[]): { x: number[]; y: number[] } {
  return {
    x: linhas.map((l) => valorDaCelula('numero', l[0]) as number),
    y: linhas.map((l) => valorDaCelula('numero', l[1]) as number),
  };
}

/**
 * Uma linha de grade vira um objeto, deixando de fora o que ficou vazio.
 *
 * É a conversão de `lista_objetos`: o serviço espera `{peso, nota}` e recusaria
 * `{"peso": null, "nota": ""}`. Campo vazio simplesmente não entra — o Pydantic
 * aplica o padrão do modelo.
 */
export function objetoDaLinha(
  linha: readonly unknown[],
  subcampos: ReadonlyArray<{ nome?: string; tipo?: string }> | null | undefined,
): Record<string, unknown> {
  const objeto: Record<string, unknown> = {};
  const lista = Array.isArray(subcampos) ? subcampos : [];
  lista.forEach((sub, j) => {
    const nome = String(sub?.nome ?? '');
    if (!nome) return;
    const valor = valorDaCelula(String(sub?.tipo || 'texto'), linha[j]);
    if (valor === null || valor === '' || (Array.isArray(valor) && !valor.length)) return;
    objeto[nome] = valor;
  });
  return objeto;
}

/**
 * As opções de uma checklist: `opcoes` quando existe, senão `valores`.
 *
 * O checklist da ABNT declara `opcoes`; um campo que só tem `valores` (enums)
 * aceita a mesma marcação múltipla. Uma lista só, para o widget não precisar
 * saber a diferença.
 */
export function opcoesDoChecklist(campo: {
  opcoes?: string[] | null;
  valores?: string[] | null;
} | null | undefined): string[] {
  const lista = campo?.opcoes ?? campo?.valores ?? [];
  return Array.isArray(lista) ? lista.map(String) : [];
}
