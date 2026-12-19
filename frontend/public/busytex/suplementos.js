// Catálogo local de suplementos do BusyTeX. Nenhum nome vindo do documento vira
// uma URL: os pedidos saem sempre de listas fixas abaixo.
const PASTA_CATALOGO = 'tex-suplementos/catalogo/';
const ESTILOS_FONTE = ['Regular','Bold','Italic','BoldItalic'];
const LOTE_DOWNLOADS = 8;

async function adicionarSuplementos(files, projeto, pasta, url) {
  const presentes = new Set(files.map(f => f.path));
  const pedidos = new Set();
  const texto = projeto.replace(/(?<!\\)%[^\n]*/g, '');
  const pedir = (...nomes) => nomes.forEach(n => pedidos.add(n));
  function familia(nome, extensao = 'otf', estilos = ESTILOS_FONTE) {
    for (const estilo of estilos) pedir(nome + '-' + estilo + '.' + extensao);
  }
  if (/\b(?:bibstyle|citestyle|style)\s*=\s*\{?apa\b/i.test(texto)) {
    pedir('apa.bbx','apa.cbx','apa.dbx','apa.lua','english-apa.lbx','american-apa.lbx','british-apa.lbx');
    for (const lang of ['brazilian','portuguese','spanish','french','german','ngerman','italian','dutch']) {
      if (texto.includes(lang)) pedir(lang + '-apa.lbx');
    }
  }
  if (/\bclassicthesis\b/.test(texto)) {
    pedir('classicthesis.sty','classicthesis-arsclassica.sty','classicthesis-linedheaders.sty','classicthesis-plain.sty',
      'DejaVuSansMono.ttf','DejaVuSansMono-Bold.ttf','DejaVuSansMono-Oblique.ttf','DejaVuSansMono-BoldOblique.ttf');
  }
  if (/eulerchapternumbers\s*=\s*true|euler-math|Euler-Math/.test(texto)) pedir('Euler-Math.otf','euler-math.sty');
  if (/libertinus/i.test(texto)) {
    pedir('libertinus.sty','libertinus-otf.sty','LibertinusMath-Regular.otf','LibertinusMono-Regular.otf',
      'LibertinusSerif-Semibold.otf','LibertinusSerif-SemiboldItalic.otf','LibertinusKeyboard-Regular.otf',
      'LibertinusSerifDisplay-Regular.otf','LibertinusSerifInitials-Regular.otf');
    familia('LibertinusSerif'); familia('LibertinusSans','otf',['Regular','Bold','Italic']);
  }
  if (/FiraMono/.test(texto)) familia('FiraMono','otf',['Regular','Bold','Oblique','BoldOblique']);
  if (/\bCabin\b/.test(texto)) familia('Cabin');
  if (/EBGaramond/.test(texto)) familia('EBGaramond');
  for (const n of ['algorithm','algorithmic','algorithmicx','algpseudocode','algcompatible','algc','algpascal','algmatlab','mathpartir']) {
    if (texto.includes(n)) pedir(n + '.sty');
  }
  const nomes = [...pedidos].filter(n => !presentes.has(pasta + n));
  for (let i = 0; i < nomes.length; i += LOTE_DOWNLOADS) {
    files.push(...await Promise.all(nomes.slice(i, i + LOTE_DOWNLOADS).map(async nome => {
      const resp = await fetch(url('../' + PASTA_CATALOGO + nome));
      if (!resp.ok) throw Error('Falha ao carregar ' + nome);
      return { path: pasta + nome, contents: new Uint8Array(await resp.arrayBuffer()) };
    })));
  }
}
