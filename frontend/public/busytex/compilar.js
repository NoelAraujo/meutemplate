importScripts('busytex_biber.js','busytex_pipeline.js','suplementos.js','marcas.js');

// O biber original achata os caminhos dos arquivos de bibliografia na raiz do
// diretório de trabalho, o que quebra projetos com subpastas. Reimplementamos o
// run preservando a subpasta e validando o caminho; o original continua sendo a
// referência de contrato (retorno do .bbl ou null).
if (typeof BusytexBiber!=='undefined' && !BusytexBiber.prototype.__mtPaths) {
  BusytexBiber.prototype.run=async function(bcf_path,files,verbose_args=[]) {
    this.last_output=''; const Module=await this.instantiate(),FS=Module.FS;
    FS.chdir(this.work_dir);
    for(const {path,contents} of files) {
      if(path.startsWith('/')||path.split('/').includes('..')) throw Error('Caminho de bibliografia inválido');
      const destino=this.work_dir+'/'+path, pasta=destino.slice(0,destino.lastIndexOf('/'));
      if(path.includes('/')) FS.mkdirTree(pasta);
      FS.writeFile(destino,contents);
    }
    const bcf=bcf_path.slice(bcf_path.lastIndexOf('/')+1),bbl=bcf.replace(/\.bcf$/,'.bbl');
    const argv=[this.bin_biber,'--output-format=bbl',`--outfile=${bbl}`,'--nolog',...verbose_args,bcf];
    const linha='$ biber '+argv.slice(1).join(' ');
    this.last_output+=linha+'\n';
    this.print(linha);
    let code=0; try{code=Module.callMain(argv)}catch(e){code=typeof e.status==='number'?e.status:1;}
    if(code!==0)return null;
    const out=this.work_dir+'/'+bbl;
    return FS.analyzePath(out).exists?FS.readFile(out,{encoding:'utf8'}):null;
  };
  BusytexBiber.prototype.__mtPaths=true;
}

const url = nome => new URL(nome, self.location.href).href;
const EXTENSOES_AUXILIARES = /\.(aux|bbl|bcf|toc|lof|lot|out|idx|ind|lol|loa|gls|glo|acn|acr|nav|snm|run\.xml)$/i;
// Depois de uma passagem incremental, estes avisos do log ainda pedem outra passagem.
const AVISOS_QUE_PEDEM_NOVA_PASSAGEM = /Please \(re\)run Biber|Label\(s\) may have changed|Rerun to get cross-references right/i;
const CAPTURA_DESATIVADA = 'imagesMT={} function dumpbox() end';

let motor, anterior, fila = Promise.resolve();
let incremental = false;

function mesmosBytes(a,b) {
  return !!a && !!b && a.length===b.length && a.every((v,i)=>v===b[i]);
}

/** Lê os auxiliares gerados pelo TeX (exceto os que vieram no ZIP original). */
function capturarAuxiliares(fs,raiz,entradas) {
  const saida=new Map();
  function visitar(dir) {
    for(const nome of fs.readdir(dir)) {
      if(nome==='.'||nome==='..') continue;
      const caminho=dir+'/'+nome, stat=fs.stat(caminho);
      if(fs.isDir(stat.mode)) visitar(caminho);
      else {
        const relativo=caminho.slice(raiz.length+1);
        if(EXTENSOES_AUXILIARES.test(relativo)&&!entradas.has(relativo)) saida.set(relativo,fs.readFile(caminho));
      }
    }
  }
  visitar(raiz); return saida;
}

/**
 * Só reaproveita os auxiliares quando a mudança é texto comum dentro de um .tex:
 * o preâmbulo do principal e qualquer outro arquivo precisam ser idênticos. Um
 * comando novo (ou uma chave) pode mudar a paginação e não é seguro reaproveitar.
 */
function podeReaproveitarCompilacao(files,main,decoder) {
  if(!anterior||anterior.main!==main||anterior.entradas.size!==files.length) return false;
  for(const f of files) {
    const old=anterior.entradas.get(f.path);
    if(mesmosBytes(old,f.contents)) continue;
    if(!old||!f.path.endsWith('.tex')) return false;
    const a=decoder.decode(old),b=decoder.decode(f.contents);
    if(f.path===main&&a.split('\\begin{document}')[0]!==b.split('\\begin{document}')[0]) return false;
    let i=0,j=0;
    while(i<a.length&&a[i]===b[i])i++;
    while(j<Math.min(a.length,b.length)-i&&a[a.length-1-j]===b[b.length-1-j])j++;
    if(!/^[\p{L}\p{N} .,!?-]*$/u.test(a.slice(i,a.length-j)+b.slice(i,b.length-j))||/\\[a-zA-Z@]*$/.test(a.slice(0,i))) return false;
  }
  return true;
}

function auxiliaresMudaram(atual,anterior) {
  if(!anterior) return true;
  for(const k of new Set([...atual.keys(),...anterior.keys()])) {
    // run.xml é metadado do logreq (flags de execução do Biber), não entra na composição.
    if(/\.run\.xml$/i.test(k)) continue;
    if(!mesmosBytes(atual.get(k),anterior.get(k))) return true;
  }
  return false;
}

function logPediuRerun(log,padroes) {
  for(const p of padroes||[]) {
    // O nome do pacote aparece no log em todo carregamento; só o aviso pede outra passagem.
    if(p==='rerunfilecheck') { if(/Package rerunfilecheck Warning:/.test(log)) return true; continue; }
    if(log.includes(p)) return true;
  }
  return false;
}

function lerMedidas(log) {
  const medidas = {};
  for (const [,key,value] of log.matchAll(/^MT:([\w-]+)=(-?\d+)/gm))
    medidas[key] = Number((Number(value)*72/72.27/65536).toFixed(4));
  return medidas;
}

function lerFontes(log) {
  const fontes = {};
  for (const [,key,value] of log.matchAll(/^MF:(\w+)=(.+)$/gm)) fontes[key] = value.trim();
  return fontes;
}

function lerCores(log) {
  const cores = {};
  for (const [,key,value] of log.matchAll(/^MC:(\w+)=([a-f0-9]{6})$/gim)) cores[key] = value;
  // color/xcolor básico expõe o operador do PDF (rg, g, k), não um HTML pronto.
  for (const [,key,valores,operador] of log.matchAll(/^MP:(\w+)=([\d. ]+) (rg|g|k)\b/gm)) {
    const partes = valores.trim().split(/\s+/);
    if (!partes.length || !partes.every(p => /^\d*\.?\d+$/.test(p))) continue;
    let canais = partes.map(Number);
    if (canais.some(v => v > 1)) continue;
    if (operador === 'g' && canais.length === 1) canais = [canais[0],canais[0],canais[0]];
    else if (operador === 'k' && canais.length === 4) canais = canais.slice(0,3).map(v => Math.max(0, 1 - v - canais[3]));
    else if (operador !== 'rg' || canais.length !== 3) continue;
    cores[key] = canais.map(v => Math.round(v*255).toString(16).padStart(2,'0').toUpperCase()).join('');
  }
  return cores;
}

function completarMedidas(medidas,fonte) {
  medidas.entrelinha = medidas['corpo-ent'];
  medidas['m-base'] = medidas['papel-h'] - medidas['m-topo'] - medidas['mancha-h'];
  if (medidas['col-texto'] >= medidas['mancha-w'] - 1) {
    if (/\\(?:sidenote|marginnote|marginpar|begin\{margin(?:figure|table)\})/.test(fonte))
      medidas['mancha-w'] += medidas['col-nota'] + medidas.gutter;
    else medidas.gutter = medidas['col-nota'] = 0;
  }
  return medidas;
}

/** Recupera, das linhas "= ...", a expressão LaTeX original das equações em bloco. */
function aplicarEquacoesNasLinhas(pages,fonte) {
  const equacoes = new Map();
  for (const [,expr,lhs] of fonte.matchAll(/(?<!\\)\$(\s*(\w+)\s*=[^$\n]{1,500})\$/g)) {
    if (!equacoes.has(lhs)) equacoes.set(lhs,[]);
    equacoes.get(lhs).push(expr);
  }
  for (let i=pages.length-1;i>=0;i--) {
    const {lines}=pages[i];
    for (let j=lines.length-1;j>0;j--) {
      const fila=equacoes.get(lines[j-1].text.trim());
      if (lines[j].text.startsWith('=') && fila?.length) lines[j].latex=fila.pop();
    }
  }
  return pages;
}

/** Troca o número da marca pela fórmula do fonte: arquivo e intervalo do interior dela. */
function apontarFormulas(pages,formulas) {
  for (const {lines} of pages) for (const linha of lines) {
    const alvo=formulas?.[linha.mark-1];
    if (alvo) linha.origem={arquivo:alvo[0],de:alvo[1],ate:alvo[2],id:linha.mark};
    delete linha.mark;
  }
}

async function ler(nome) {
  const r = await fetch(url(nome));
  if (!r.ok) throw Error('Falha ao carregar ' + nome);
  return r.text();
}

self.onmessage = event => {
  fila=fila.then(()=>compilar(event.data)).catch(e=>postMessage({erro:String(e.stack||e),id:event.data?.id}));
};

async function compilar({files,main,id}) {
  const inicio = Date.now();
  const emitirProgresso = (etapa, texto, opcoes = {}) => {
    postMessage({
      progresso: opcoes.legado ?? texto,
      progressoEstruturado: {
        etapa,
        fase: opcoes.fase ?? 'compilacao',
        texto,
        ...(opcoes.passagem != null ? {passagem: opcoes.passagem} : {}),
        ...(opcoes.limitePassagens != null ? {limitePassagens: opcoes.limitePassagens} : {}),
        ...(opcoes.porcentagem != null ? {porcentagem: opcoes.porcentagem} : {}),
        tempo: Date.now() - inicio,
      },
      id,
    });
  };
  try {
    emitirProgresso('preparacao', 'Preparando o compilador…', {fase: 'preparacao', legado: 'Preparando o compilador'});
    if (!Array.isArray(files) || typeof main !== 'string' || !main.trim()) throw Error('Arquivo principal inválido.');
    const principal = files.find(f=>f.path===main);
    if (!principal) throw Error(`Arquivo principal não encontrado no ZIP: ${main}`);
    if (!/\.tex$/i.test(main) || !principal.contents) throw Error(`Arquivo principal LaTeX inválido: ${main}`);
    const decoder = new TextDecoder();
    const encoder = new TextEncoder();
    const pasta = main.slice(0,main.lastIndexOf('/')+1);
    const avisos = [];
    files = files.filter(f=>f.path!==pasta+'arvore.json');
    const presentes = new Set(files.map(f=>f.path));
    // Os intervalos das fórmulas valem no texto que o editor guarda, antes de qualquer ajuste daqui.
    const originais = files.map(f=>({...f}));
    let projeto = '';
    for (const f of files.filter(f=>/\.(tex|sty|cls)$/i.test(f.path))) {
      const original = decoder.decode(f.contents);
      const texto = original.replace(/\\usepackage\[pdftex\]\{graphicx\}/g,'\\usepackage{graphicx}');
      if (texto!==original) f.contents=encoder.encode(texto);
      projeto += texto+'\n';
    }
    const extras = [];
    if (/portug(?:ues|es)|brazil/i.test(projeto)) extras.push('portuges.ldf','portuguese.ldf','brazil.ldf','brazilian.ldf');
    if (/abntex2/i.test(projeto)) extras.push('abntex2cite.sty','abntex2-num.bst','abntex2-alf.bst','abntex2-options.bib','abntex2.cls','abntex2abrev.sty');
    if (/inslrmin/.test(projeto)) extras.push('inslrmin.sty');
    for (const nome of extras) {
      if (presentes.has(pasta+nome)) continue;
      files.push({path:pasta+nome,contents:encoder.encode(await ler('../tex-suplementos/'+nome))});
    }
    if (/\{uarial\}/.test(projeto) && !presentes.has(pasta+'uarial.sty')) {
      files.push({path:pasta+'uarial.sty',contents:encoder.encode('\\RequirePackage{tgheros}\n')});
      avisos.push('Arial indisponível. Foi usada TeX Gyre Heros.');
    }
    const fonte = decoder.decode(principal.contents);
    const inicio = /^(?:[^%\n]|\\%)*?(\\begin\s*\{document\})/m.exec(fonte);
    if (!inicio) throw Error('Não encontrei o início do documento em '+main);
    const offset = inicio.index+inicio[0].length-inicio[1].length;
    const [hook,capture,ornamentos,sonda] = await Promise.all(['captura.tex','capture.lua','ornamentos.lua','medidas.tex'].map(ler));
    if(typeof adicionarSuplementos==='function') await adicionarSuplementos(files,projeto,pasta,url);
    const compat = /\\pdfcompresslevel\b/.test(projeto) ? '\\RequirePackage{luatex85}\n' : '';
    const injetado = hook.replace('\\input{medidas.tex}',()=>sonda+'\n');
    const corpo = fonte.slice(offset+inicio[1].length);
    const quebras = texto => texto.split('\n').length - 1;
    const fonteOriginal = new TextDecoder('utf-8',{ignoreBOM:true}).decode(originais.find(f=>f.path===main).contents);
    const inicioOriginal = fonteOriginal.length-corpo.length;
    let marcas = null;
    if (typeof marcarFormulas==='function' && fonteOriginal.endsWith(corpo)) {
      const [gancho,marcar] = await Promise.all(['marcas.tex','marcar.lua'].map(ler));
      marcas = marcarFormulas(originais,main,inicioOriginal,quebras(compat+gancho+injetado));
      if (marcas) Object.assign(marcas,{marcar,gancho:gancho.replace('MTTOTAL',String(marcas.formulas.length))});
    }
    const prepararPrincipal = () => {
      const antes = compat + (marcas?.gancho ?? '') + injetado;
      // Com marcas, o que vem na mesma linha de \begin{document} começa uma linha: a coluna dele é conhecida.
      const quebra = marcas && /^[^\n]*\S/.test(corpo) ? '%\n' : '';
      // As linhas acrescentadas aqui deslocariam a origem que a captura informa para cada linha impressa.
      const desconto = `\\directlua{if descontarLinhasMT then descontarLinhasMT(${quebras(antes+quebra)}) end}`;
      principal.contents = encoder.encode(compat + fonte.slice(0,offset) + (marcas?.gancho ?? '') + injetado + desconto + quebra + corpo);
    };
    prepararPrincipal();
    emitirProgresso('motor', 'Carregando o motor LaTeX…', {fase: 'preparacao'});
    const packs = [url('mini/texlive-mini.js')];
    const engine = motor ??= new BusytexPipeline(url('mini/busytex.js'),url('mini/busytex.wasm'),packs,packs,[],()=>{},()=>{},true,BusytexPipeline.ScriptLoaderWorker,url('biber.js'),url('biber.wasm'),url('biber.data'));
    const module = await engine.Module;
    module.FS.writeFile('/capture.lua',capture);
    module.FS.writeFile('/ornamentos.lua',ornamentos);
    if (marcas) {
      module.FS.writeFile('/marcas.lua',marcas.lua);
      module.FS.writeFile('/marcar.lua',marcas.marcar);
    }
    // _run_cmd original: o método é trocado abaixo, então guardamos a referência antes.
    const run = BusytexPipeline.prototype._run_cmd.bind(engine);
    // O máximo real de passagens TeX é a inicial + o laço de rerun do pipeline.
    const limitePassagensCompleta = 1 + (Number(engine.max_tex_passes) || 3);
    const biberOriginal = typeof BusytexPipeline.prototype._run_biber === 'function'
      ? BusytexPipeline.prototype._run_biber.bind(engine) : null;
    if (biberOriginal) {
      engine._run_biber = async (...args) => {
        emitirProgresso('biber', 'Processando bibliografia (Biber)…');
        return await biberOriginal(...args);
      };
    }
    let passagem = 0;
    const estado = {passagens:0,anteriorAux:null,needsRerun:false,estavel:false,capturada:false,ultimoResultado:null};
    const iniciarPassagens = () => {
      passagem=0;
      estado.passagens=0; estado.anteriorAux=null; estado.needsRerun=false;
      estado.estavel=false; estado.capturada=false; estado.ultimoResultado=null;
    };
    // A decisão de nova passagem passa a ser a estabilização dos auxiliares (e
    // não a simples presença do nome do pacote no log).
    engine._needs_rerun = () => estado.needsRerun;
    engine._run_cmd = (mod,fs,cmd,...rest) => {
      if(cmd[0].startsWith('lua')) {
        const finalPedido=cmd.includes('--output-format=pdf');
        if(!incremental&&finalPedido&&estado.estavel&&estado.capturada&&estado.ultimoResultado?.exit_code===0&&fs.analyzePath('arvore.json').exists)
          return {exit_code:estado.ultimoResultado.exit_code,log:estado.ultimoResultado.log||''};
        passagem++;
        estado.passagens++;
        const limite = incremental ? 1 : limitePassagensCompleta;
        emitirProgresso('passagem',
          incremental ? 'Recompilando com as referências anteriores…' : `Passagem ${passagem} de até ${limite}`,
          {passagem, limitePassagens: limite,
            legado: incremental?'Recompilando com as referências anteriores…':'Compondo as páginas · passagem '+passagem});
        const inicial=!incremental&&estado.passagens===1;
        const capturar=incremental||!inicial||finalPedido;
        if(capturar&&fs.analyzePath('arvore.json').exists) fs.unlink('arvore.json');
        fs.writeFile('/capture.lua',capturar?capture:CAPTURA_DESATIVADA);
        cmd=cmd.filter(arg=>arg!=='-synctex=1');
        cmd=[cmd[0],'-draftmode',...cmd.slice(1)];
        const resultado=run(mod,fs,cmd,...rest);
        if(!incremental) {
          const aux=capturarAuxiliares(fs,engine.project_dir,entradas);
          const mudou=auxiliaresMudaram(aux,estado.anteriorAux);
          const precisaRerun=logPediuRerun(resultado.log||'',engine.rerun_patterns);
          estado.anteriorAux=aux;
          estado.ultimoResultado=resultado;
          estado.needsRerun=mudou||precisaRerun;
          estado.estavel=estado.passagens>1&&!mudou&&!precisaRerun;
          estado.capturada=capturar&&fs.analyzePath('arvore.json').exists;
        } else {
          estado.ultimoResultado=resultado;
          estado.capturada=capturar;
        }
        return resultado;
      }
      const comando = cmd[0] || '';
      if (comando.startsWith('makeindex')) {
        emitirProgresso('indice', 'Gerando o índice (makeindex)…');
      } else if (comando.startsWith('bibtex')) {
        emitirProgresso('bibtex', 'Processando bibliografia (BibTeX)…');
      } else if (comando.startsWith('xdvipdfmx')) {
        emitirProgresso('captura', 'Gerando o PDF…');
      }
      return run(mod,fs,cmd,...rest);
    };
    emitirProgresso('compilacao', 'Compilando LaTeX…', {legado: 'Compilando LaTeX'});
    const entradas=new Map(files.map(f=>[f.path,f.contents]));
    const completa=async()=>{ iniciarPassagens(); return engine.compile(files,main,null,null,true,true,'silent','luahbtex_bibtex8',packs,'',false); };
    let result;
    if(podeReaproveitarCompilacao(files,main,decoder)) {
      incremental=true;
      iniciarPassagens();
      const seed=Array.from(anterior.auxiliares,([path,contents])=>({path,contents}));
      try {
        const tentativa=await engine.compile([...files,...seed],main,false,false,false,false,'silent','luahbtex_bibtex8',packs,'',false);
        const aux=capturarAuxiliares(module.FS,engine.project_dir,entradas);
        const mudaram=[...new Set([...aux.keys(),...anterior.auxiliares.keys()])].some(k=>!mesmosBytes(aux.get(k),anterior.auxiliares.get(k)));
        const log=tentativa.logs?.at(-1)?.log||'';
        if(!tentativa.exit_code&&!mudaram&&!AVISOS_QUE_PEDEM_NOVA_PASSAGEM.test(log)&&module.FS.analyzePath('arvore.json').exists) result=tentativa;
      } finally { incremental=false; }
    }
    if(!result) result=await completa();
    if(result.exit_code&&marcas) {
      // As marcas não podem impedir a compilação, nem aparecer na mensagem de um erro do documento.
      console.warn('Compilação com marcas de fórmula falhou; repetindo sem elas.',String(result.logs?.at(-1)?.log||result.log||'').split(/^!  ==> /m)[0].slice(-1500));
      marcas=null;
      prepararPrincipal();
      entradas.set(main,principal.contents);
      result=await completa();
    }
    const last = result.logs?.at(-1) || {};
    const fs=(await engine.Module).FS;
    if(result.exit_code || !fs.analyzePath('arvore.json').exists) throw Error(String(last.log||last.stdout||last.stderr||result.log||`Compilação encerrou com código ${result.exit_code}.`).split(/^!  ==> /m)[0].split(/Here is how much of LuaTeX/m)[0].trim().slice(-1100));
    emitirProgresso('captura', 'Lendo a paginação…', {fase: 'pos-processamento'});
    const {pages}=JSON.parse(fs.readFile('arvore.json',{encoding:'utf8'}));
    if (!pages.length || result.pdf?.length) throw Error('Não foi possível extrair a paginação.');
    emitirProgresso('pos-processamento', 'Calculando medidas, fontes e cores…', {fase: 'pos-processamento'});
    const saida = String(last.log || '');
    const medidas = completarMedidas(lerMedidas(saida),fonte);
    const fontes = lerFontes(saida);
    const cores = lerCores(saida);
    aplicarEquacoesNasLinhas(pages,fonte);
    apontarFormulas(pages,marcas?.formulas);
    anterior={main,entradas,auxiliares:capturarAuxiliares(fs,engine.project_dir,entradas)};
    emitirProgresso('finalizacao', 'Finalizando a importação…', {fase: 'pos-processamento'});
    postMessage({pages,medidas,fontes,cores,avisos,id});
  } catch(e) { postMessage({erro:String(e.stack||e),id}); }
}
