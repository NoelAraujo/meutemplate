/**
 * Liga o código LaTeX da tela aos blocos do documento.
 *
 * O `.tex` do modo lado a lado é o mesmo da exportação, com um comentário
 * `% meutemplate:bloco` em volta de cada bloco. O comentário não muda a
 * compilação. Editar o miolo de um bloco atualiza esse bloco; editar a folha
 * gera o código de novo. Sem os marcadores, a folha não é substituída.
 */
import { ESCALAS_DA_CAPA } from '../blocks/capa-tipografia.mts';
import { paraLaTeX } from '../inline.ts';
import { palavraDaParte } from '../blocks/parte.mts';
import { TIPO_BLOCO } from '../constants.ts';
import type { BlocoEstado } from '../state.ts';
import { parseLatex } from '../latex/parser.mts';
import { importarBlocoLatex } from '../latex/blocos.mts';
import { criarContexto } from '../latex/tipos.mts';
import { textoInline } from '../latex/texto.mts';
import { lerGrupo, pularEspacos } from '../latex/leitura.mts';

export interface TrechoFonte {
  tipo: 'bloco' | 'solto';
  id?: string;
  texto: string;
  campoVazio?: { campo: string; pos: number };
}

export interface ResultadoFonte {
  blocks: BlocoEstado[];
  avisos: string[];
  mudou: boolean;
}

const COMANDO_ESTRUTURAL = /^\\(?:gridstart|gridmid|gridend|clearpage|cleardoublepage|newpage|nocite|referencias|input|include|makeatletter|makeatother)\b/;

export function soltoRelevante(texto: string): string {
  const linhas = texto.split('\n').map((linha) => linha.trim()).filter((linha) => {
    if (!linha || linha.startsWith('%')) return false;
    if (COMANDO_ESTRUTURAL.test(linha)) return false;
    if (linha === '\\fi' || linha.startsWith('\\ifx\\') || linha.startsWith('\\let\\')
      || linha.startsWith('\\global\\') || linha.startsWith('\\reserved@')) return false;
    return true;
  });
  return linhas.join('\n').trim();
}

/** Separa preâmbulo, trechos do corpo e o que vem depois de `\end{document}`. */
export function partirFonte(tex: string): { preambulo: string; trechos: TrechoFonte[]; posfacio: string } {
  const inicio = /\\begin\s*\{document\}/u.exec(tex);
  if (!inicio) return { preambulo: '', trechos: partirCorpo(tex), posfacio: '' };
  const depois = inicio.index + inicio[0].length;
  const fim = /\\end\s*\{document\}/u.exec(tex.slice(depois));
  const corte = fim ? depois + fim.index : tex.length;
  return {
    preambulo: tex.slice(0, depois),
    trechos: partirCorpo(tex.slice(depois, corte)),
    posfacio: tex.slice(corte),
  };
}

function partirCorpo(corpo: string): TrechoFonte[] {
  const trechos: TrechoFonte[] = [];
  let solto: string[] = [];
  let bloco: { id: string; linhas: string[] } | null = null;
  const guardarSolto = (): void => {
    if (!solto.length) return;
    trechos.push({ tipo: 'solto', texto: solto.join('\n') });
    solto = [];
  };
  for (const linha of corpo.split('\n')) {
    const abre = /^% meutemplate:bloco id=(\S+)\s*$/u.exec(linha);
    const fecha = /^% meutemplate:fim id=(\S+)\s*$/u.exec(linha);
    if (bloco) {
      if (fecha && fecha[1] === bloco.id) {
        trechos.push({ tipo: 'bloco', id: bloco.id, texto: bloco.linhas.join('\n').trim() });
        bloco = null;
      } else if (abre) {
        trechos.push({ tipo: 'bloco', id: bloco.id, texto: bloco.linhas.join('\n').trim() });
        bloco = { id: abre[1], linhas: [] };
      } else bloco.linhas.push(linha);
      continue;
    }
    if (abre) {
      guardarSolto();
      bloco = { id: abre[1], linhas: [] };
      continue;
    }
    solto.push(linha);
  }
  if (bloco) trechos.push({ tipo: 'bloco', id: bloco.id, texto: bloco.linhas.join('\n').trim() });
  guardarSolto();
  return trechos;
}

function clonar(bloco: BlocoEstado): BlocoEstado {
  return {
    id: bloco.id,
    tipo: bloco.tipo,
    dados: { ...bloco.dados },
    ...(bloco.coluna ? { coluna: bloco.coluna } : {}),
    ...(bloco.arquivo ? { arquivo: bloco.arquivo } : {}),
  };
}

function desembrulhar(fragmento: string): string {
  const comentario = fragmento.trim().match(/^\\begin\{comment\}\s*([\s\S]*?)\s*\\end\{comment\}$/u);
  return (comentario ? comentario[1] : fragmento).trim();
}

function textoDeParagrafos(latex: string): string {
  const ctx = criarContexto(false);
  return latex.split(/\n\s*\n/u).map((parte) => textoInline(parte.trim(), ctx)).filter((parte) => parte.length).join('\n\n');
}

function lerDoisGrupos(texto: string, comando: string): { a: string; b: string; fim: number } | null {
  const achado = new RegExp(`\\\\${comando}(?![A-Za-z@])\\s*\\{`, 'u').exec(texto);
  if (!achado || achado.index !== 0) return null;
  const primeiro = lerGrupo(texto, achado.index + achado[0].length - 1);
  if (!primeiro) return null;
  const segundo = lerGrupo(texto, pularEspacos(texto, primeiro.fim));
  if (!segundo) return null;
  return { a: primeiro.conteudo, b: segundo.conteudo, fim: segundo.fim };
}

function semQuebraDePagina(texto: string): string {
  return texto.trim().replace(/^(?:\\(?:clearpage|cleardoublepage|newpage)\s*)+/u, '').trim();
}

function etiquetaNoFim(texto: string, fim: number): string {
  const resto = texto.slice(fim).trim();
  return /^\\label\{([^{}]*)\}/u.exec(resto)?.[1] ?? '';
}

export const CAMPOS_INICIAIS_EDITAVEIS = [
  'titulo', 'subtitulo', 'resumo', 'abstract', 'dedicatoria', 'agradecimentos',
  'epigrafe', 'autorEpigrafe', 'palavrasChave', 'keywords', 'orientador', 'coorientador', 'curso', 'cidade',
] as const;

/** Só aceita uma alteração contida em um campo de texto reconhecido.
 * Nunca reinterpreta os comandos que montam as páginas iniciais como parágrafos. */
function atualizarCampoInicial(bloco: BlocoEstado, base: TrechoFonte, trecho: TrechoFonte): BlocoEstado | null {
  const antes = base.texto;
  const agora = trecho.texto;
  const candidatos = [];
  for (const campo of CAMPOS_INICIAIS_EDITAVEIS) {
    const valor = bloco.dados[campo];
    if (typeof valor !== 'string') continue;
    const original = paraLaTeX(valor.trim());
    const vazio = base.campoVazio?.campo === campo ? base.campoVazio.pos : -1;
    if (!original && vazio < 0) continue;
    const tamanho = original.length + agora.length - antes.length;
    if (tamanho < 0) continue;
    for (let i = original ? antes.indexOf(original) : vazio; i >= 0; i = original ? antes.indexOf(original, i + original.length) : -1) {
      if (antes.slice(0, i) !== agora.slice(0, i)
        || antes.slice(i + original.length) !== agora.slice(i + tamanho)) continue;
      const novo = agora.slice(i, i + tamanho);
      const texto = textoInline(novo, criarContexto(false));
      if (paraLaTeX(texto) !== novo.trim()) continue;
      candidatos.push({ campo, texto, pos: i });
    }
  }
  if (candidatos.length !== 1) return null;
  const { campo, texto, pos } = candidatos[0];
  if (!texto) trecho.campoVazio = { campo, pos };
  return { ...clonar(bloco), dados: { ...bloco.dados, [campo]: texto } };
}

function atualizarBloco(bloco: BlocoEstado, fragmento: string, anterior = ''): BlocoEstado | null {
  const tex = semQuebraDePagina(desembrulhar(fragmento));
  if (!tex) {
    if (bloco.tipo === TIPO_BLOCO.PARAGRAFO) return { ...clonar(bloco), dados: { ...bloco.dados, texto: '' } };
    return null;
  }
  if (bloco.tipo === TIPO_BLOCO.CAPITULO) return inversoCapitulo(tex, bloco);
  if (bloco.tipo === TIPO_BLOCO.SECAO || bloco.tipo === TIPO_BLOCO.SUBSECAO
    || bloco.tipo === TIPO_BLOCO.SUBSUBSECAO || bloco.tipo === TIPO_BLOCO.SUBSUBSUBSECAO) {
    return inversoSecao(tex, bloco);
  }
  if (bloco.tipo === TIPO_BLOCO.PARAGRAFO) {
    if (/\\(?:begin|chapterhead|subheading|mtoSubtitulo|chapter|section)\b/u.test(tex)) return null;
    // O exportador acrescenta "Figura~" e similares às referências. Ao
    // editar outra palavra do parágrafo, não grave esse nome uma segunda vez.
    const original = String(bloco.dados.texto ?? '');
    const corpo = tex.replace(/([\p{L}]+)~(\\ref\{[^{}]+\})/gu, (completo, nome, ref) =>
      anterior.includes(completo) && original.includes(ref) && !original.includes(completo) && !original.includes(nome + ' ' + ref) ? ref : completo);
    return { ...clonar(bloco), dados: { ...bloco.dados, texto: textoDeParagrafos(corpo) } };
  }
  if (bloco.tipo === TIPO_BLOCO.NOTA_LATERAL) return inversoNota(tex, bloco);
  if (bloco.tipo === TIPO_BLOCO.EQUACAO) return inversoEquacao(tex, bloco);
  if (bloco.tipo === TIPO_BLOCO.CITACAO) return inversoCitacao(tex, bloco);
  if (bloco.tipo === TIPO_BLOCO.CODIGO) return inversoCodigo(tex, bloco);
  if (bloco.tipo === TIPO_BLOCO.LISTA) return inversoLista(tex, bloco);
  if (bloco.tipo === TIPO_BLOCO.CAPA) return inversoCapa(tex, bloco, semQuebraDePagina(desembrulhar(anterior)));
  return null;
}

function inversoCapitulo(tex: string, bloco: BlocoEstado): BlocoEstado | null {
  const semNumero = /^\\mtoSemNumero\{([\s\S]*)\}$/u.exec(tex);
  const corpo = semNumero ? semNumero[1].trim() : tex;
  const grupos = lerDoisGrupos(corpo, 'chapterhead');
  if (!grupos) return null;
  const numero = grupos.a.trim();
  const etiqueta = etiquetaNoFim(corpo, grupos.fim);
  // Na parte, o primeiro grupo é o rótulo ("Parte I"), que o editor gera: não é número de capítulo.
  const parte = !!palavraDaParte(bloco.dados);
  const dados: Record<string, unknown> = {
    ...bloco.dados,
    ...(parte ? {} : { numero }),
    titulo: textoInline(grupos.b, criarContexto(false)),
  };
  if (numero === '') dados.semNumero = true;
  else delete dados.semNumero;
  if (etiqueta) dados.etiqueta = etiqueta;
  else delete dados.etiqueta;
  return { ...clonar(bloco), dados };
}

function inversoSecao(tex: string, bloco: BlocoEstado): BlocoEstado | null {
  const semNumero = /^\\mtoSemNumero\{([\s\S]*)\}$/u.exec(tex);
  const corpo = semNumero ? semNumero[1].trim() : tex;
  const sub = lerDoisGrupos(corpo, 'subheading');
  let titulo = '';
  let etiqueta = '';
  if (sub) {
    titulo = sub.b;
    etiqueta = etiquetaNoFim(corpo, sub.fim);
  } else {
    const nivel = /\\mtoSubtitulo\{\d+\}\s*\{/u.exec(corpo);
    if (!nivel || nivel.index !== 0) return null;
    const primeiro = lerGrupo(corpo, nivel.index + nivel[0].length - 1);
    if (!primeiro) return null;
    const segundo = lerGrupo(corpo, pularEspacos(corpo, primeiro.fim));
    if (!segundo) return null;
    titulo = segundo.conteudo;
    etiqueta = etiquetaNoFim(corpo, segundo.fim);
  }
  return {
    ...clonar(bloco),
    dados: { ...bloco.dados, titulo: textoInline(titulo, criarContexto(false)), ...(etiqueta ? { etiqueta } : {}) },
  };
}

function inversoNota(tex: string, bloco: BlocoEstado): BlocoEstado | null {
  const achado = /^\\begin\{sideblock\}(?:\[([\s\S]*?)\])?\s*([\s\S]*?)\\end\{sideblock\}\s*$/u.exec(tex);
  if (!achado) return null;
  const ragged = /^\{\\raggedright\s*([\s\S]*?)\\par\}\s*$/u.exec(achado[2].trim());
  return {
    ...clonar(bloco),
    dados: {
      ...bloco.dados,
      titulo: textoInline(achado[1] ?? '', criarContexto(false)),
      corpo: textoDeParagrafos(ragged ? ragged[1] : achado[2]),
      ...(ragged ? { alinhamento: 'esquerda' } : {}),
    },
  };
}

function inversoEquacao(tex: string, bloco: BlocoEstado): BlocoEstado | null {
  const display = /^\\\[\s*([\s\S]*?)\s*\\\]$/u.exec(tex);
  if (display) {
    return { ...clonar(bloco), dados: { ...bloco.dados, latex: display[1].trim(), numerada: 'nao' } };
  }
  const lado = /^\\sideequation\{([\s\S]*)\}\s*$/u.exec(tex);
  if (lado) return { ...clonar(bloco), dados: { ...bloco.dados, latex: lado[1].trim() } };
  const ambiente = /^\\begin\{(equation\*?)\}([\s\S]*)\\end\{\1\}\s*$/u.exec(tex);
  if (!ambiente) return null;
  const etiqueta = /\\label\{([^{}]*)\}/u.exec(ambiente[2])?.[1] ?? '';
  const latex = ambiente[2].replace(/\\label\{[^{}]*\}/u, '').trim();
  return {
    ...clonar(bloco),
    dados: {
      ...bloco.dados,
      latex,
      numerada: ambiente[1].endsWith('*') ? 'nao' : 'sim',
      ...(etiqueta ? { etiqueta } : {}),
    },
  };
}

function inversoCitacao(tex: string, bloco: BlocoEstado): BlocoEstado | null {
  const achado = /^\\begin\{pullquote\}\s*([\s\S]*?)\s*\\end\{pullquote\}\s*$/u.exec(tex);
  if (!achado) return null;
  return { ...clonar(bloco), dados: { ...bloco.dados, texto: textoDeParagrafos(achado[1]) } };
}

function inversoCodigo(tex: string, bloco: BlocoEstado): BlocoEstado | null {
  const ambiente = /\\begin\{codigo\}(?:\[([^\]]*)\])?\n?([\s\S]*?)\\end\{codigo\}/u.exec(tex);
  if (!ambiente) return null;
  const titulo = /\\codigotitulo\{([\s\S]*?)\}/u.exec(tex);
  return {
    ...clonar(bloco),
    dados: {
      ...bloco.dados,
      codigo: ambiente[2].replace(/\s+$/u, ''),
      linguagem: ambiente[1] ?? bloco.dados.linguagem ?? '',
      ...(titulo ? { titulo: textoInline(titulo[1], criarContexto(false)) } : {}),
    },
  };
}

function inversoLista(tex: string, bloco: BlocoEstado): BlocoEstado | null {
  const novos = blocosDoTexto(tex, () => bloco.id).filter((item) => item.tipo === TIPO_BLOCO.LISTA);
  if (novos.length !== 1) return null;
  return { ...clonar(bloco), dados: { ...bloco.dados, ...novos[0].dados } };
}

const TEXTOS_DA_CAPA = ['etiqueta', 'titulo', 'subtitulo', 'descricao', 'data'];
const TIPOGRAFIA_DA_CAPA = ['fonte', ...Object.keys(ESCALAS_DA_CAPA)];

/**
 * A capa muda só no que mudou no código. O `.tex` não diz tudo o que o bloco
 * guarda (a imagem, as quebras de linha do título), e reler a capa inteira o perderia.
 */
function inversoCapa(tex: string, bloco: BlocoEstado, anterior: string): BlocoEstado | null {
  const ler = (codigo: string): Record<string, unknown> | undefined =>
    blocosDoTexto(codigo, () => bloco.id).find((item) => item.tipo === TIPO_BLOCO.CAPA)?.dados;
  const antes = ler(anterior);
  const agora = ler(tex);
  if (!antes || !agora) return null;
  const dados: Record<string, unknown> = { ...bloco.dados };
  const plano = (v: unknown): string => String(v ?? '').replace(/\s+/gu, ' ').trim();
  for (const lido of TEXTOS_DA_CAPA) {
    if (plano(antes[lido]) === plano(agora[lido])) continue;
    // Sem subtítulo, o leitor toma a autoria por ele: o campo certo é o que tinha aquele texto.
    const dono = plano(antes[lido]) && plano(bloco.dados[lido]) !== plano(antes[lido])
      ? TEXTOS_DA_CAPA.find((campo) => plano(bloco.dados[campo]) === plano(antes[lido])) : undefined;
    dados[dono ?? lido] = agora[lido] ?? '';
  }
  for (const campo of TIPOGRAFIA_DA_CAPA) {
    if (antes[campo] !== agora[campo]) dados[campo] = agora[campo] ?? '';
  }
  const cabecalho = (codigo: string): string | undefined => {
    const comando = /\\renewcommand\{\\mtoNuwellCabecalho\}(?=\{)/u.exec(codigo);
    return comando ? lerGrupo(codigo, comando.index + comando[0].length)?.conteudo : undefined;
  };
  const novo = cabecalho(tex);
  if (novo !== undefined && novo !== cabecalho(anterior)) dados.cabecalho = textoInline(novo, criarContexto(false));
  return { ...clonar(bloco), dados };
}

function blocosDoTexto(texto: string, gerarId: () => string): BlocoEstado[] {
  let documento;
  try {
    documento = parseLatex(`\\documentclass{article}\n\\begin{document}\n${texto}\n\\end{document}\n`);
  } catch {
    return [];
  }
  return documento.blocos.filter((bloco) => bloco.tipo !== 'latex').map((bloco) => {
    const importado = importarBlocoLatex(bloco, gerarId());
    return {
      id: importado.id,
      tipo: importado.tipo,
      dados: importado.dados,
      ...(importado.coluna ? { coluna: importado.coluna } : {}),
    };
  });
}

function blocosNovos(texto: string, gerarId: () => string, idPreferido?: string): BlocoEstado[] {
  const especifico = atualizarBloco(
    { id: idPreferido || gerarId(), tipo: TIPO_BLOCO.PARAGRAFO, dados: { texto: '' } },
    texto,
  );
  if (especifico && especifico.tipo === TIPO_BLOCO.PARAGRAFO && !/\\begin\s*\{/u.test(texto)) {
    if (idPreferido) especifico.id = idPreferido;
    return [especifico];
  }
  const lidos = blocosDoTexto(texto, gerarId);
  if (idPreferido && lidos[0] && !lidos.some((bloco) => bloco.id === idPreferido)) lidos[0].id = idPreferido;
  return lidos;
}

function igual(a: BlocoEstado, b: BlocoEstado): boolean {
  return a.id === b.id && a.tipo === b.tipo && (a.coluna ?? '') === (b.coluna ?? '')
    && (a.arquivo ?? '') === (b.arquivo ?? '')
    && JSON.stringify(a.dados) === JSON.stringify(b.dados);
}

/**
 * Aplica o código editado em cima dos blocos atuais.
 * `antes` é o código que a folha gerou; `agora` é o que está no painel.
 */
export function aplicarFonte(
  atual: readonly BlocoEstado[],
  antes: readonly TrechoFonte[],
  agora: readonly TrechoFonte[],
  gerarId: () => string,
): ResultadoFonte {
  const idsAntes = new Set(antes.filter((trecho) => trecho.tipo === 'bloco').map((trecho) => trecho.id!));
  const marcadoresAgora = agora.filter((trecho) => trecho.tipo === 'bloco');
  // Uma citação isolada pode ser o único conteúdo do arquivo.
  const apenasCitacoes = atual.filter(bloco => idsAntes.has(bloco.id)).every(bloco =>
    bloco.tipo === TIPO_BLOCO.PARAGRAFO
    && /^\s*(?:\\cite(?:online)?\{[^{}]+\}\s*)+$/u.test(String(bloco.dados.texto ?? '')));
  if (idsAntes.size > 0 && marcadoresAgora.length === 0 && !apenasCitacoes) {
    return {
      blocks: atual.map(clonar),
      avisos: ['O arquivo ficou sem conteúdo. A folha não foi alterada.'],
      mudou: false,
    };
  }

  const avisos: string[] = [];
  const porId = new Map(atual.map((bloco) => [bloco.id, bloco]));
  const base = new Map(antes.filter((trecho) => trecho.tipo === 'bloco').map((trecho) => [trecho.id!, trecho]));
  const soltosAntes = antes.filter((trecho) => trecho.tipo === 'solto').map((trecho) => soltoRelevante(trecho.texto));
  const sequencia: BlocoEstado[] = [];
  let indiceSolto = 0;

  const adotar = (bloco: BlocoEstado): void => {
    sequencia.push(bloco);
  };

  for (const trecho of agora) {
    if (trecho.tipo === 'solto') {
      const relevante = soltoRelevante(trecho.texto);
      const anterior = soltosAntes[indiceSolto] ?? '';
      indiceSolto += 1;
      if (relevante && relevante !== anterior) {
        const novos = blocosNovos(relevante, gerarId);
        if (novos.length) novos.forEach(adotar);
        else avisos.push('Um trecho fora dos blocos não entrou na folha.');
      }
      continue;
    }
    const existente = porId.get(trecho.id!);
    const anterior = base.get(trecho.id!);
    if (existente && anterior?.texto.trim() === trecho.texto.trim()) {
      adotar(clonar(existente));
      continue;
    }
    if (existente && existente.tipo.startsWith('pretextuais')) {
      const editado = anterior && atualizarCampoInicial(existente, anterior, trecho);
      if (editado) {
        adotar(editado);
        continue;
      }
      adotar(clonar(existente));
      avisos.push('Não identifiquei o campo nas páginas iniciais. Edite esse trecho na folha.');
      continue;
    }
    if (existente) {
      const atualizado = atualizarBloco(existente, trecho.texto, anterior?.texto);
      if (atualizado) {
        adotar(atualizado);
        continue;
      }
      const novos = blocosNovos(desembrulhar(trecho.texto), gerarId, trecho.id);
      if (novos.length && novos.some((bloco) => bloco.tipo !== existente.tipo || JSON.stringify(bloco.dados) !== JSON.stringify(existente.dados))) {
        novos.forEach(adotar);
        continue;
      }
      adotar(clonar(existente));
      avisos.push('Não consegui ler uma alteração e mantive o bloco na folha.');
      continue;
    }
    const criados = blocosNovos(desembrulhar(trecho.texto), gerarId, trecho.id);
    if (criados.length) criados.forEach(adotar);
    else avisos.push('Não consegui criar um bloco a partir de um trecho novo.');
  }

  const saida: BlocoEstado[] = [];
  let cursor = 0;
  let ultimoMarcado = 0;
  for (const bloco of atual) {
    if (!idsAntes.has(bloco.id)) {
      saida.push(clonar(bloco));
      continue;
    }
    if (cursor < sequencia.length) {
      saida.push(sequencia[cursor]);
      cursor += 1;
      ultimoMarcado = saida.length;
    }
  }
  if (cursor < sequencia.length) saida.splice(ultimoMarcado, 0, ...sequencia.slice(cursor));

  const mudou = saida.length !== atual.length || saida.some((bloco, indice) => !igual(bloco, atual[indice]));
  return { blocks: saida, avisos: [...new Set(avisos)], mudou };
}
