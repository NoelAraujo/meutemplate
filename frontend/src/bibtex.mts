// Leitura de uma única entrada BibTeX para alimentar citações e referência ABNT.
// O texto original fica guardado no documento e segue intacto para o .bib.

export type CamposBibTeX = Record<string, string>;

export interface EntradaBibTeX {
  tipo: string;
  chave: string;
  campos: CamposBibTeX;
}

export interface DadosReferenciaBibTeX {
  chave?: string;
  autor?: string;
  titulo?: string;
  ano?: string;
  detalhes?: string;
}

interface ValorLido {
  valor: string;
  proximo: number;
}

function lerValor(texto: string, inicio: number): ValorLido | null {
  let i = inicio;
  while (/\s/.test(texto[i] || '')) i++;
  const abre = texto[i];
  if (abre === '{') {
    let nivel = 1;
    let valor = '';
    for (i++; i < texto.length; i++) {
      const c = texto[i];
      if (c === '\\' && i + 1 < texto.length) { valor += c + texto[++i]; continue; }
      if (c === '{') nivel++;
      if (c === '}' && --nivel === 0) return { valor, proximo: i + 1 };
      valor += c;
    }
    return null;
  }
  if (abre === '"') {
    let valor = '';
    for (i++; i < texto.length; i++) {
      if (texto[i] === '\\' && i + 1 < texto.length) { valor += texto[i] + texto[++i]; continue; }
      if (texto[i] === '"') return { valor, proximo: i + 1 };
      valor += texto[i];
    }
    return null;
  }
  const fim = texto.indexOf(',', i);
  const fecha = texto.indexOf('}', i);
  const limite = [fim, fecha].filter((n) => n >= 0).reduce((a, b) => Math.min(a, b), texto.length);
  return { valor: texto.slice(i, limite).trim(), proximo: limite };
}

/** Lê @tipo{chave, campo={valor}, ...}; devolve null enquanto a entrada estiver incompleta. */
export function analisarBibTeX(texto: string | null | undefined, aoLerCampo?: (nome: string, de: number, ate: number) => void): EntradaBibTeX | null {
  const fonte = String(texto ?? '').trim();
  const cabecalho = fonte.match(/^@([a-z]+)\s*([({])/i);
  if (!cabecalho) return null;
  const fechamento = cabecalho[2] === '{' ? '}' : ')';
  const inicio = cabecalho[0].length;
  const virgula = fonte.indexOf(',', inicio);
  if (virgula < 0) return null;
  const chave = fonte.slice(inicio, virgula).trim();
  if (!chave) return null;
  const campos: CamposBibTeX = {};
  let i = virgula + 1;
  while (i < fonte.length) {
    while (/[\s,]/.test(fonte[i] || '')) i++;
    if (fonte[i] === fechamento) {
      return { tipo: cabecalho[1].toLowerCase(), chave, campos };
    }
    const campo = fonte.slice(i).match(/^([\w-]+)\s*=/);
    if (!campo) return null;
    i += campo[0].length;
    const valor = lerValor(fonte, i);
    if (!valor) return null;
    const nome = campo[1].toLowerCase();
    campos[nome] = valor.valor.trim();
    if (aoLerCampo) {
      while (/\s/u.test(fonte[i] ?? '')) i++;
      const delimitado = fonte[i] === '{' || fonte[i] === '"';
      const de = i + Number(delimitado);
      aoLerCampo(nome, de, de + valor.valor.length);
    }
    i = valor.proximo;
    while (/\s/.test(fonte[i] || '')) i++;
    if (fonte[i] === ',') i++;
    else if (fonte[i] !== fechamento) return null;
  }
  return null;
}

const campo = (dados: CamposBibTeX, nome: string): string => String(dados[nome] ?? '').trim();

const ACENTOS_TEX: Record<string, string> = {
  "'": '\u0301', '`': '\u0300', '^': '\u0302', '"': '\u0308', '~': '\u0303', '=': '\u0304', '.': '\u0307',
  c: '\u0327', v: '\u030c', u: '\u0306', H: '\u030b', k: '\u0328', r: '\u030a',
};
const LETRAS_TEX: Record<string, string> = {
  ss: 'ß', o: 'ø', O: 'Ø', aa: 'å', AA: 'Å', ae: 'æ', AE: 'Æ', oe: 'œ', OE: 'Œ', l: 'ł', L: 'Ł', i: 'ı', j: 'ȷ',
};

/**
 * O texto de um campo BibTeX como se lê na referência: `MART{\'I}NEZ` → `MARTÍNEZ`,
 * `{HIN2Vec}` → `HIN2Vec`, `Morgan \& Claypool` → `Morgan & Claypool`. O texto
 * original continua guardado na entrada (o `.bib` não muda); só a exibição limpa.
 */
export function limparTeXDoBibTeX(valor: string, { manterChaves = false } = {}): string {
  let texto = String(valor ?? '');
  // \'{e}, \'e, {\'e}, \c{c}, \c c, \'{\i}: o acento vira diacrítico combinante.
  texto = texto.replace(/\\(['`^"~=.])\s*(?:\{\s*(\\[ij](?![A-Za-z])|[A-Za-z])\s*\}|(\\[ij](?![A-Za-z])|[A-Za-z]))/gu,
    (_t, acento: string, a: string | undefined, b: string | undefined) => {
      const letra = (a ?? b ?? '').replace(/^\\([ij])$/u, '$1');
      return `${letra}${ACENTOS_TEX[acento]}`;
    });
  texto = texto.replace(/\\([cvuHkr])(?:\s*\{\s*([A-Za-z])\s*\}|\s+([A-Za-z]))/gu,
    (_t, acento: string, a: string | undefined, b: string | undefined) => `${a ?? b}${ACENTOS_TEX[acento]}`);
  texto = texto.replace(/\\(ss|aa|AA|ae|AE|oe|OE|o|O|l|L)(?![A-Za-z])\s*(?:\{\})?/gu, (_t, nome: string) => LETRAS_TEX[nome]);
  texto = texto.replace(/\\([&%$#_{}])/gu, '$1').replace(/\\(?:textit|emph|textbf|textsc|texttt)\s*\{([^{}]*)\}/gu, '$1');
  // O que sobrou de chaves é proteção de maiúscula ({HIN2Vec}), sem efeito na leitura.
  return (manterChaves ? texto : texto.replace(/[{}]/gu, '')).normalize('NFC').replace(/\s+/gu, ' ').trim();
}

/** Converte os campos editoriais mais comuns para a linha complementar da ABNT. */
export function detalhesABNTBibTeX({ tipo, campos = {} }: Pick<EntradaBibTeX, 'tipo'> & { campos?: CamposBibTeX }): string {
  const get = (nome: string): string => limparTeXDoBibTeX(campo(campos, nome));
  const partes: string[] = [];
  const local = get('address') || get('location');
  const editora = get('publisher');
  const revista = get('journal') || get('journaltitle');
  const livro = get('booktitle');
  const volume = get('volume');
  const numero = get('number');
  const paginas = get('pages');
  const edicao = get('edition');
  const data = get('year') || get('date');
  const ano = data.match(/\b\d{4}\b/)?.[0] || '';
  if (revista) partes.push(revista);
  if (livro) partes.push(`In: ${livro}`);
  if (tipo === 'book' || tipo === 'inbook' || tipo === 'incollection' || tipo === 'inproceedings') {
    if (edicao) partes.push(`${edicao} ed.`);
    if (local && editora) partes.push(`${local}: ${editora}`);
    else if (editora) partes.push(editora);
    else if (local) partes.push(local);
  }
  if (volume) partes.push(`v. ${volume}`);
  if (numero) partes.push(`n. ${numero}`);
  if (paginas) partes.push(`p. ${paginas.replace(/--?/g, '–')}`);
  for (const nome of ['institution', 'school', 'organization', 'howpublished']) {
    const valor = get(nome);
    if (valor && !partes.includes(valor)) partes.push(valor);
  }
  for (const nome of ['doi', 'url', 'note']) {
    const valor = get(nome);
    if (valor) partes.push(`${nome === 'url' ? 'Disponível em' : nome.toUpperCase()}: ${valor}`);
  }
  if (ano) partes.push(ano);
  const acessado = get('urldate') || get('month');
  if (acessado) partes.push(`${get('urldate') ? 'Acesso em' : ''} ${acessado}`.trim());
  return partes.join('. ').replace(/\.\.(?=\s|$)/g, '.').replace(/\s+/g, ' ').trim();
}

/**
 * Os nomes de um campo author/editor, divididos no " and " do BibTeX, mas só
 * FORA de chaves: {{National Aeronautics and Space Administration}} é UM autor
 * (institucional). Dividir em todo " and " fazia a citação sair
 * "(Aeronautics; Administration}, 2024)".
 */
export function nomesDoBibTeX(valor: string): string[] {
  const nomes: string[] = [];
  let nivel = 0;
  let inicio = 0;
  for (let i = 0; i < valor.length; i++) {
    const c = valor[i];
    if (c === '{') nivel++;
    else if (c === '}') nivel = Math.max(0, nivel - 1);
    else if (nivel === 0 && /\s/u.test(c)) {
      const separador = /^\s+and\s+/iu.exec(valor.slice(i));
      if (separador) {
        nomes.push(valor.slice(inicio, i));
        i += separador[0].length - 1;
        inicio = i + 1;
      }
    }
  }
  nomes.push(valor.slice(inicio));
  return nomes.map((nome) => nome.trim()).filter(Boolean);
}

/** Campos que o modelo já usa para citações e lista ABNT. */
export function dadosDaEntradaBibTeX(entrada: EntradaBibTeX | null | undefined) {
  if (!entrada) return null;
  const c = entrada.campos;
  const fonteAutores = campo(c, 'author') || campo(c, 'editor');
  const autor = nomesDoBibTeX(fonteAutores).map((nome) => {
    // As chaves internas do BibTeX indicam uma autoria institucional inteira.
    if (/^\{.*\}$/u.test(nome)) return limparTeXDoBibTeX(nome.slice(1, -1));
    const partes = nome.split(',').map((parte) => parte.trim());
    if (partes.length > 1) return limparTeXDoBibTeX(`${partes[0]}, ${partes.slice(1).join(' ')}`);
    const palavras = nome.trim().split(/\s+/).filter(Boolean);
    if (palavras.length < 2) return limparTeXDoBibTeX(palavras[0] || '');
    let inicioSobrenome = palavras.length - 1;
    while (inicioSobrenome > 0 && /^(da|das|de|do|dos|van|von|del|della|la|le)$/i.test(palavras[inicioSobrenome - 1])) {
      inicioSobrenome--;
    }
    return limparTeXDoBibTeX(`${palavras.slice(inicioSobrenome).join(' ')}, ${palavras.slice(0, inicioSobrenome).join(' ')}`);
  }).filter(Boolean).join('; ');
  const data = campo(c, 'year') || campo(c, 'date');
  const ano = data.match(/\b\d{4}\b/)?.[0] || '';
  return {
    chave: entrada.chave,
    autor,
    titulo: limparTeXDoBibTeX(campo(c, 'title'), { manterChaves: true }),
    ano,
    detalhes: detalhesABNTBibTeX(entrada),
  };
}

/** Entrada simples para referências antigas que ainda não têm o texto BibTeX original. */
export function bibTeXLegado(ref: DadosReferenciaBibTeX = {}): string {
  const safe = (v: string | undefined): string => String(v ?? '').replace(/[{}]/g, '').trim();
  const candidatos: [string, string | undefined][] = [
    ['author', ref.autor], ['title', ref.titulo], ['year', ref.ano], ['note', ref.detalhes],
  ];
  const campos = candidatos.filter(([, valor]) => safe(valor));
  const largura = Math.max(0, ...campos.map(([k]) => k.length));
  return `@misc{${safe(ref.chave) || 'semchave'},\n`
    + campos.map(([k, v]) => `  ${k.padEnd(largura)} = {${safe(v)}}`).join(',\n')
    + '\n}';
}

const MESES_ABNT = ['jan.', 'fev.', 'mar.', 'abr.', 'maio', 'jun.', 'jul.', 'ago.', 'set.', 'out.', 'nov.', 'dez.'];
function dataABNT(valor: string): string {
  const iso = String(valor || '').match(/^(\d{4})-(\d{2})-(\d{2})$/u);
  if (!iso) return valor;
  const mes = MESES_ABNT[Number(iso[2]) - 1];
  return mes ? `${Number(iso[3])} ${mes} ${iso[1]}` : valor;
}

/** Marcação da referência para os materiais disponíveis nos formulários. */
export function entradaABNTBibTeX(entrada: EntradaBibTeX): string {
  const { tipo, campos } = entrada;
  const get = (nome: string): string => limparTeXDoBibTeX(campo(campos, nome));
  const autor = (dadosDaEntradaBibTeX(entrada)?.autor ?? '').split(/;\s*/u).map(nome => {
    const [sobrenome, ...resto] = nome.split(',');
    return [sobrenome.toLocaleUpperCase('pt-BR'), ...resto].join(',');
  }).join('; ');
  const destaque = (valor: string): string => {
    const [principal, ...subtitulo] = String(valor || '').split(':');
    return principal ? `**${principal.trim()}**${subtitulo.length ? `: ${subtitulo.join(':').trim()}` : ''}` : '';
  };
  const partes: string[] = [];
  const adicionar = (valor: string | undefined): void => { if (valor) partes.push(String(valor).replace(/[.\s]+$/u, '')); };
  const local = get('address') || get('location');
  const editora = get('publisher') || get('institution');
  const data = dataABNT(get('date')) || [get('month'), get('year')].filter(Boolean).join(' ');
  const imprenta = [local, editora].filter(Boolean).join(': ');
  const edicao = get('edition');
  const paginas = get('pages');
  const paginacao = paginas ? `p. ${paginas.replace(/--?/gu, '–')}` : '';
  const titulo = get('title');
  adicionar(autor);
  if (tipo === 'article') {
    adicionar(titulo);
    adicionar([destaque(get('journal') || get('journaltitle')), local,
      get('volume') && `v. ${get('volume')}`, get('number') && `n. ${get('number')}`,
      paginacao, data].filter(Boolean).join(', '));
  } else if (['mastersthesis', 'phdthesis', 'monography'].includes(tipo)) {
    adicionar(destaque(titulo));
    adicionar(get('year'));
    adicionar(get('pagetotal'));
    const descricao = get('type') || ({ mastersthesis: 'Dissertação', phdthesis: 'Tese', monography: 'Trabalho de Conclusão de Curso' })[tipo];
    adicionar([`${descricao}${get('school') ? ` – ${get('school')}` : ''}`,
      local, get('defenseyear') || get('year')].filter(Boolean).join(', '));
  } else if (['incollection', 'inbook', 'inproceedings'].includes(tipo)) {
    adicionar(titulo);
    if (tipo === 'inproceedings' && get('eventtitle')) {
      adicionar('In: ' + [get('eventtitle').toLocaleUpperCase('pt-BR'),
        get('eventnumber') && `${get('eventnumber').replace(/\.$/u, '')}.`,
        get('eventyear'), get('venue')].filter(Boolean).join(', '));
      adicionar(destaque(get('booktitle')));
    } else {
      const organizadores = nomesDoBibTeX(campo(campos, 'editor')).map(n => limparTeXDoBibTeX(n)).join('; ');
      adicionar(`In: ${organizadores ? `${organizadores}. ` : ''}${destaque(get('booktitle'))}`);
    }
    if (edicao) adicionar(/^\d+$/u.test(edicao) ? `${edicao}. ed.` : edicao);
    adicionar([imprenta, data].filter(Boolean).join(', '));
    adicionar(paginacao);
  } else {
    const norma = tipo === 'manual' && get('number');
    adicionar(destaque(norma ? `${get('number')}: ${titulo}` : titulo));
    if (edicao) adicionar(/^\d+$/u.test(edicao) ? `${edicao}. ed.` : edicao);
    if (tipo === 'misc' || tipo === 'online') adicionar(get('howpublished'));
    adicionar([imprenta, data].filter(Boolean).join(', '));
    if (tipo === 'techreport' && get('number')) adicionar(`(${get('number')})`);
    if (tipo === 'misc' || tipo === 'online') adicionar(get('medium'));
  }
  if (get('doi')) adicionar(`DOI: ${get('doi')}`);
  if (get('url')) adicionar(`Disponível em: ${get('url')}`);
  if (get('urldate')) adicionar(`Acesso em: ${dataABNT(get('urldate'))}`);
  adicionar(get('note'));
  return partes.length ? partes.join('. ') + '.' : '(referência vazia)';
}
