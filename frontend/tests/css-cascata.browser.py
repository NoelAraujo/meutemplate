#!/usr/bin/env python3
"""Runtime CSS cascade probe for Phase 0. Does not change app/CSS sources.

Reuses document()/preparar()/esperar_estavel()/abrir_servidor() from
css-camadas.browser.py via importlib. Results go to testes/css-camadas/cascata-fase0/.
"""
import argparse
import importlib.util
import json
import shutil
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve()
HELPER = HERE.with_name('css-camadas.browser.py')
SPEC = importlib.util.spec_from_file_location('css_camadas_helpers', HELPER)
H = importlib.util.module_from_spec(SPEC)
sys.modules[SPEC.name] = H
SPEC.loader.exec_module(H)

PERFIS = ['artbook', 'tese-ita', 'tese-unifesp', 'tcc-unip', 'usp-ifsc', 'pagina-limpa']
SAIDA = H.RAIZ / 'testes/css-camadas/cascata-fase0'

SNAPSHOT = r"""() => {
  const props = ['display','position','overflow','overflow-x','overflow-y','white-space','overflow-wrap','visibility','right','left','width','height'];
  const style = el => {
    if (!el) return null;
    const cs = getComputedStyle(el), out = {tag:el.tagName, id:el.id||'', class:typeof el.className==='string'?el.className:'', hidden:el.hidden, props:{}};
    for (const p of props) out.props[p] = cs.getPropertyValue(p);
    return out;
  };
  const one = s => style(document.querySelector(s));
  const many = s => [...document.querySelectorAll(s)].slice(0,6).map(style);
  const folio = many('.folio .numero');
  const code = one('#paginas .codigo pre');
  const targets = [
    ...[...document.querySelectorAll('.folio .numero .revista, .folio .numero .simples')].slice(0,12).map(el=>({kind:'folio',...style(el)})),
    ...['.app','.area','.nav-paginas','.inspetor-esquerdo','#mat-painel','#painel-pretextuais','.nav-paginas-zoom'].map(s=>({kind:s,...(one(s)||{missing:true})})),
    ...many('.painel-tab, .painel-tab-conteudo').map(el=>({kind:'tab-state',...el})),
    ...(code?[{kind:'print-code',...code}]:[{kind:'print-code',missing:true}]),
  ];
  const sheets = [...document.styleSheets].map((sheet,index)=>{
    let rules=-1, error='';
    try { rules=sheet.cssRules.length; } catch(e) { error=String(e); }
    const owner=sheet.ownerNode;
    return {index,href:sheet.href,ownerTag:owner?.tagName||'',ownerId:owner?.id||'',ownerClass:typeof owner?.className==='string'?owner.className:'',viteDevId:owner?.getAttribute?.('data-vite-dev-id')||'',media:sheet.media?.mediaText||'',disabled:sheet.disabled,rules,error};
  });
  const wanted = new Set(['display','position','overflow','overflow-x','overflow-y','white-space','overflow-wrap','visibility','right','left','width','height']);
  const candidates=[];
  function walk(rules, sheet, ancestors=[], active=true) {
    for (let i=0;i<rules.length;i++) {
      const r=rules[i], name=r.constructor?.name||'';
      if (r.selectorText && r.style) {
        for (const target of document.querySelectorAll('.folio .numero .revista, .folio .numero .simples, .app, .area, .nav-paginas, .inspetor-esquerdo, #mat-painel, #painel-pretextuais, .painel-tab, .painel-tab-conteudo, .nav-paginas-zoom, #paginas .codigo pre')) {
          let matches=false; try { matches=target.matches(r.selectorText); } catch {}
          if (!matches) continue;
          const declarations=[];
          for (const p of wanted) { const value=r.style.getPropertyValue(p); if (value) declarations.push({property:p,value,important:r.style.getPropertyPriority(p)==='important'}); }
          if (declarations.length) candidates.push({sheetIndex:sheet.index,href:sheet.href,ownerId:sheet.ownerId,viteDevId:sheet.viteDevId,selector:r.selectorText,ruleIndex:i,conditions:ancestors,conditionsActive:active,declarations,target:target.id||target.className?.toString?.()||target.tagName});
        }
      }
      if (r.cssRules) {
        let condition='';
        let conditionActive=active;
        if (name==='CSSMediaRule') { condition='@media '+(r.conditionText||''); conditionActive=active && matchMedia(r.conditionText).matches; }
        else if (name==='CSSSupportsRule') { condition='@supports '+(r.conditionText||''); try { conditionActive=active && CSS.supports(r.conditionText); } catch {} }
        else if (name==='CSSLayerBlockRule') condition='@layer '+(r.name||'');
        try { walk(r.cssRules,sheet,condition?[...ancestors,condition]:ancestors,conditionActive); } catch {}
      }
    }
  }
  for (let sheetIndex=0;sheetIndex<document.styleSheets.length;sheetIndex++) {
    const sheet=document.styleSheets[sheetIndex], meta=sheets[sheetIndex];
    try { walk(sheet.cssRules,meta); } catch {}
  }
  return {url:location.href,viewport:{width:innerWidth,height:innerHeight},dataset:{...document.documentElement.dataset},sheets,targets,folioCount:folio.length,folio,candidates};
}"""


def abrir_build(build_dir):
    with H.socket.socket() as sock:
        sock.bind(('127.0.0.1', 0))
        porta = sock.getsockname()[1]
    log = H.tempfile.TemporaryFile()
    dados = H.tempfile.mkdtemp(prefix='meutemplate-css-cascata-')
    ambiente = dict(H.os.environ, HOST='127.0.0.1', MEUTEMPLATE_MODE='selfhost',
                    MEUTEMPLATE_ENTERPRISE_URL='', MEUTEMPLATE_FRONTEND_DIR=str(build_dir),
                    MEUTEMPLATE_DATA_DIR=dados)
    # Produção usa o backend e seu fallback aos assets fonte (USP/página limpa).
    # Vite preview sozinho não reproduz esse fallback e distorce esses perfis.
    server = H.subprocess.Popen(
        [sys.executable, str(H.RAIZ / 'backend/serve.py'), str(porta)],
        cwd=H.RAIZ, env=ambiente, stdout=log, stderr=log)
    server.css_dados_dir = dados
    url = f'http://127.0.0.1:{porta}'
    for _ in range(100):
        try:
            with H.urllib.request.urlopen(url, timeout=1):
                return server, log, url
        except Exception:
            if server.poll() is not None:
                break
            H.time.sleep(.1)
    server.terminate()
    log.seek(0)
    mensagem = log.read().decode(errors='replace')
    log.close()
    shutil.rmtree(dados)
    raise RuntimeError(f'Backend do build não iniciou: {mensagem}')


def main(build_dir=None):
    SAIDA.mkdir(parents=True, exist_ok=True)
    for p in SAIDA.iterdir():
        if p.is_dir(): shutil.rmtree(p)
        else: p.unlink()
    server, log, url = abrir_build(build_dir) if build_dir else H.abrir_servidor()
    result = {'mode':'build' if build_dir else 'dev','url':url,'chrome':H.CHROME,'profiles':{},'notes':[
        'CSSOM candidate scan reports matching selectors and declarations, not a computed winner or full specificity calculation.',
        'Only document.styleSheets are enumerated; adoptedStyleSheets and ShadowRoot styles are not included in this sheet list.',
    ]}
    try:
        with sync_playwright() as pw:
            browser=pw.chromium.launch(executable_path=H.CHROME,args=['--no-sandbox','--font-render-hinting=none'],headless=True)
            result['browserVersion']=browser.version
            for profile in PERFIS:
                print('▸',profile,flush=True)
                ctx=browser.new_context(viewport={'width':1500,'height':1100},locale='pt-BR',timezone_id='America/Sao_Paulo')
                page=ctx.new_page()
                errors=[]
                page.on('pageerror',lambda e: errors.append(str(e)))
                page.goto(url)
                H.preparar(page,profile,'nao')
                screen=page.evaluate(SNAPSHOT)
                # Capture true paired-page state for folio selection as well.
                H.preparar(page,profile,'sim')
                paired=page.evaluate(SNAPSHOT)
                # Print media is applied without invoking a PDF/build path.
                page.emulate_media(media='print')
                printed=page.evaluate(SNAPSHOT)
                page.emulate_media(media='screen')
                desktop_nav=screen
                ctx.close()

                mobile_ctx=browser.new_context(viewport={'width':390,'height':844},device_scale_factor=2,is_mobile=True,has_touch=True,locale='pt-BR',timezone_id='America/Sao_Paulo')
                mobile=mobile_ctx.new_page()
                mobile.on('pageerror',lambda e: errors.append(str(e)))
                mobile.goto(url)
                H.preparar(mobile,profile,'nao')
                mobile_data=mobile.evaluate(SNAPSHOT)
                mobile_ctx.close()
                result['profiles'][profile]={'screen':screen,'paired':paired,'print':printed,'mobile':mobile_data,'pageErrors':errors}
            browser.close()
    finally:
        server.kill()
        server.wait()
        log.close()
        if getattr(server, 'css_dados_dir', None):
            shutil.rmtree(server.css_dados_dir)
    (SAIDA/'cascata.json').write_text(json.dumps(result,ensure_ascii=False,indent=2))
    print(f'JSON: {SAIDA}/cascata.json')

if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--saida', type=Path, default=SAIDA)
    parser.add_argument('--build-dir', type=Path, help='Inspecionar build existente via backend isolado, com fallback de assets da produção')
    parser.add_argument('--perfis', help='IDs separados por vírgula; padrão: seis perfis de diagnóstico')
    args = parser.parse_args()
    if args.perfis:
        PERFIS = args.perfis.split(',')
    SAIDA = args.saida.resolve()
    main(args.build_dir.resolve() if args.build_dir else None)
