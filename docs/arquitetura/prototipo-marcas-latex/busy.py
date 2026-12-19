import sys,json,base64,pathlib,time
from playwright.sync_api import sync_playwright
src,main=sys.argv[1],sys.argv[2]+'.tex'
P=pathlib.Path(__file__).resolve().parents[3]/'frontend/public/busytex'
cap=open('captura.lua').read().replace("dofile(ORN)","dofile('/ornamentos.lua')")
hook=(P/'captura.tex').read_text()
m=open('hookm.tex').read().replace('../marcas.lua','mtmarcas.lua')
js=(P/'compilar.js').read_text().replace('const {pages}=JSON.parse','const {pages,marcas}=JSON.parse').replace('postMessage({pages,','postMessage({marcas,pages,')
files=[(str(f.relative_to(src)),f.read_bytes()) for f in pathlib.Path(src).rglob('*') if f.is_file()]
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/chromium-browser',args=['--no-sandbox'])
    for modo in('sem','com'):
        c=b.new_context(service_workers='block');pg=c.new_page()
        c.route('**/busytex/capture.lua*',lambda r:r.fulfill(body=cap,content_type='text/plain'))
        c.route('**/busytex/compilar.js*',lambda r:r.fulfill(body=js,content_type='text/javascript'))
        fs=list(files)
        if modo=='com':
            c.route('**/busytex/captura.tex*',lambda r:r.fulfill(body=m+hook,content_type='text/plain'))
            fs.append(('mtmarcas.lua',open('marcas.lua','rb').read()))
        pg.goto('http://127.0.0.1:5200/busytex/captura.tex')
        pg.set_content('<p>x</p>') if False else None
        r=pg.evaluate('''async([fs,main])=>{const w=new Worker('/busytex/compilar.js');const files=fs.map(([path,b])=>({path,contents:Uint8Array.from(atob(b),c=>c.charCodeAt(0))}));
          const prog=[];const go=()=>new Promise(ok=>{const t=performance.now();w.onerror=e=>ok({erro:e.message});w.onmessage=({data})=>{if(data.progresso){prog.push(data.progresso);return}data.ms=performance.now()-t;ok(data)};w.postMessage({main,files:files.map(f=>({...f}))})});
          const a=await go();return {...a,prog}}''',[[ (n,base64.b64encode(d).decode()) for n,d in fs],main])
        print(modo,'ERRO '+r['erro'][-1500:] if r.get('erro') else 'ok',round(r.get('ms',0)/1000,1),'s',[x for x in r['prog'] if 'passagem' in x], r.get('avisos'))
        d=pathlib.Path(f'{src}B-{modo}');d.mkdir(exist_ok=True)
        if not r.get('erro'): (d/'arvore.json').write_text(json.dumps({'pages':r['pages'],'marcas':r.get('marcas')},ensure_ascii=False))
        c.close()
