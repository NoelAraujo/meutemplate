importScripts('busytex_biber.js','busytex_pipeline.js');
const url = nome => new URL(nome, self.location.href).href;
async function ler(nome) {
  const r = await fetch(url(nome));
  if (!r.ok) throw Error('Falha ao carregar ' + nome);
  return r.text();
}
self.onmessage = async ({data:{files,main}}) => {
  try {
    const principal = files.find(f=>f.path===main);
    const fonte = new TextDecoder().decode(principal.contents);
    const [hook,capture,ornamentos,sonda] = await Promise.all(['captura.tex','capture.lua','ornamentos.lua','medidas.tex'].map(ler));
    principal.contents = new TextEncoder().encode(fonte.replace(/\\begin\s*\{document\}/,()=>hook.replace('\\input{medidas.tex}',()=>sonda+'\n')));
    const packs = [url(/\\documentclass(?:\[[^\]]*\])?\{(?:article|book|report|letter)\}/.test(fonte) && !/\\(?:usepackage|RequirePackage|input|include)\b/.test(fonte) ? 'texlive-basic.js' : 'texlive-extra.js')];
    const engine = new BusytexPipeline(url('busytex.js'),url('busytex.wasm'),packs,packs,[],()=>{},()=>{},true,BusytexPipeline.ScriptLoaderWorker,url('biber.js'),url('biber.wasm'),url('biber.data'));
    const module = await engine.Module;
    module.FS.writeFile('/capture.lua',capture);
    module.FS.writeFile('/ornamentos.lua',ornamentos);
    const run = engine._run_cmd.bind(engine);
    engine._run_cmd = (mod,fs,cmd,...rest) => {
      if(cmd[0].startsWith('lua')) cmd=[cmd[0],'-draftmode',...cmd.slice(1)];
      return run(mod,fs,cmd,...rest);
    };
    const result = await engine.compile(files,main,null,null,true,true,'silent','luahbtex_bibtex8',packs,'',false);
    const last = result.logs.at(-1);
    const fs=(await engine.Module).FS;
    if(result.exit_code || !fs.analyzePath('arvore.json').exists) throw Error((last.log||last.stdout||last.stderr||result.log).slice(-1400));
    const {pages}=JSON.parse(fs.readFile('arvore.json',{encoding:'utf8'}));
    if (!pages.length || result.pdf?.length) throw Error('Não foi possível extrair a paginação.');
    const medidas = {}, fontes = {}, cores = {};
    for (const [,key,value] of last.log.matchAll(/^MT:([\w-]+)=(-?\d+)/gm))
      medidas[key] = Number((Number(value)*72/72.27/65536).toFixed(4));
    for (const [,key,value] of last.log.matchAll(/^MF:(\w+)=(.+)$/gm)) fontes[key] = value.trim();
    for (const [,key,value] of last.log.matchAll(/^MC:(\w+)=([a-f0-9]{6})$/gim)) cores[key] = value;
    medidas.entrelinha = medidas['corpo-ent'];
    medidas['m-base'] = medidas['papel-h'] - medidas['m-topo'] - medidas['mancha-h'];
    if (medidas['col-texto'] >= medidas['mancha-w'] - 1) {
      if (/\\(?:sidenote|marginnote|marginpar|begin\{margin)/.test(fonte))
        medidas['mancha-w'] += medidas['col-nota'] + medidas.gutter;
      else medidas.gutter = medidas['col-nota'] = 0;
    }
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
    postMessage({pages,medidas,fontes,cores});
  } catch(e) { postMessage({erro:String(e.stack||e)}); }
};
