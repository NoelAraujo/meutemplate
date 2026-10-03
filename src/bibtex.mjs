// Leitura de uma única entrada BibTeX para alimentar citações e referência ABNT.
// O texto original fica guardado no documento e segue intacto para o .bib.

function lerValor(texto, inicio) {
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
export function analisarBibTeX(texto) {
  const fonte = String(texto ?? '').trim();
  const cabecalho = fonte.match(/^@([a-z]+)\s*([({])/i);
  if (!cabecalho) return null;
  const fechamento = cabecalho[2] === '{' ? '}' : ')';
  const inicio = cabecalho[0].length;
  const virgula = fonte.indexOf(',', inicio);
  if (virgula < 0) return null;
  const chave = fonte.slice(inicio, virgula).trim();
  if (!chave) return null;
  const campos = {};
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
    campos[campo[1].toLowerCase()] = valor.valor.trim();
    i = valor.proximo;
    while (/\s/.test(fonte[i] || '')) i++;
    if (fonte[i] === ',') i++;
    else if (fonte[i] !== fechamento) return null;
  }
  return null;
}

const campo = (dados, nome) => String(dados[nome] ?? '').trim();

/** Converte os campos editoriais mais comuns para a linha complementar da ABNT. */
export function detalhesABNTBibTeX({ tipo, campos = {} }) {
  const get = (nome) => campo(campos, nome);
  const partes = [];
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

/** Campos que o modelo já usa para citações e lista ABNT. */
export function dadosDaEntradaBibTeX(entrada) {
  if (!entrada) return null;
  const c = entrada.campos;
  const fonteAutores = campo(c, 'author') || campo(c, 'editor');
  const autor = fonteAutores.split(/\s+and\s+/i).map((nome) => {
    const partes = nome.split(',').map((parte) => parte.trim());
    if (partes.length > 1) return `${partes[0]}, ${partes.slice(1).join(' ')}`;
    const palavras = nome.trim().split(/\s+/).filter(Boolean);
    if (palavras.length < 2) return palavras[0] || '';
    let inicioSobrenome = palavras.length - 1;
    while (inicioSobrenome > 0 && /^(da|das|de|do|dos|van|von|del|della|la|le)$/i.test(palavras[inicioSobrenome - 1])) {
      inicioSobrenome--;
    }
    return `${palavras.slice(inicioSobrenome).join(' ')}, ${palavras.slice(0, inicioSobrenome).join(' ')}`;
  }).filter(Boolean).join('; ');
  const data = campo(c, 'year') || campo(c, 'date');
  const ano = data.match(/\b\d{4}\b/)?.[0] || '';
  return {
    chave: entrada.chave,
    autor,
    titulo: campo(c, 'title'),
    ano,
    detalhes: detalhesABNTBibTeX(entrada),
  };
}

/** Entrada simples para referências antigas que ainda não têm o texto BibTeX original. */
export function bibTeXLegado(ref = {}) {
  const safe = (v) => String(v ?? '').replace(/[{}]/g, '').trim();
  const campos = [
    ['author', ref.autor], ['title', ref.titulo], ['year', ref.ano], ['note', ref.detalhes],
  ].filter(([, v]) => safe(v));
  const largura = Math.max(0, ...campos.map(([k]) => k.length));
  return `@misc{${safe(ref.chave) || 'semchave'},\n`
    + campos.map(([k, v]) => `  ${k.padEnd(largura)} = {${safe(v)}}`).join(',\n')
    + '\n}';
}
