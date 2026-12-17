#!/usr/bin/env python3
"""Regressão real no Chromium: Prancha, contornos, largura e PNG/LaTeX.

Execute: python3 tests/prancha-grafico.browser.py
Requer Playwright e Google Chrome (CHROME pode substituir o executável).
Usa um Vite isolado e um documento de teste; não altera projetos salvos.
"""
import base64
import os
import socket
import subprocess
import tempfile
import time
import urllib.request
from pathlib import Path

from playwright.sync_api import sync_playwright

FRONTEND = Path(__file__).resolve().parents[1]


def main():
    with socket.socket() as sock:
        sock.bind(('127.0.0.1', 0))
        porta = sock.getsockname()[1]
    with tempfile.TemporaryFile() as log:
        servidor = subprocess.Popen(
            ['node', 'node_modules/vite/bin/vite.js', '--host', '127.0.0.1',
             '--port', str(porta), '--strictPort'], cwd=FRONTEND,
            stdout=log, stderr=subprocess.STDOUT,
        )
        try:
            url = f'http://127.0.0.1:{porta}'
            for _ in range(100):
                if servidor.poll() is not None:
                    log.seek(0)
                    raise RuntimeError(log.read().decode())
                try:
                    urllib.request.urlopen(url, timeout=.3).close()
                    break
                except OSError:
                    time.sleep(.1)
            else:
                raise RuntimeError('Vite não iniciou')
            with sync_playwright() as pw:
                browser = pw.chromium.launch(
                    executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'),
                    args=['--no-sandbox'], headless=True,
                )
                page = browser.new_page()
                page.goto(url)
                page.wait_for_function('window.__artbook')
                for perfil in ['fapesp-regular', 'tg-ita', 'tcc-unip']:
                    page.evaluate("""perfil=>{
                        const seletor=document.querySelector('#estilo-documento');
                        seletor.value=perfil;seletor.dispatchEvent(new Event('change',{bubbles:true}));
                    }""", perfil)
                    page.wait_for_function('(perfil)=>document.documentElement.dataset.perfilDocumento===perfil', arg=perfil)
                    page.wait_for_selector('#ribbon-editor')
                    botao = page.locator('[data-ribbon-target="inserir:prancha"]')
                    botao.first.wait_for(state='attached')
                    assert botao.count() == 1
                    assert botao.inner_text() == 'Figura com subfiguras'
                    botao.click()
                    criado = page.evaluate("""async()=>{
                        const st=await import('/src/state.ts');
                        return structuredClone(st.blocoPorId(st.selecao));
                    }""")
                    assert criado['tipo'] == 'prancha', criado
                    assert len(criado['dados']['linhas']) == 2, criado
                    assert all(l['codigo'] is None for l in criado['dados']['linhas']), criado
                    seletor = f'#paginas .figura-composta-editor[data-id="{criado["id"]}"]'
                    page.locator(seletor).wait_for()
                    assert page.locator(seletor+' .subfigura').count() == 2
                    page.locator(seletor+' .subfigura').first.click()
                    # Clicar na aba que já está aberta recolhe o painel.
                    if not page.locator('#inspetor').is_visible():
                        page.click('#tab-inspetor')
                    assert page.locator('#inspetor [data-voltar-prancha]').count() == 0
                    titulo = page.locator('#inspetor input[data-key="titulo"]')
                    titulo.fill('Título geral da composição')
                    page.wait_for_function("""id=>{
                        const legenda=document.querySelector(`#paginas .figura-composta[data-id="${id}"] .legenda-composta > .texto`);
                        return legenda?.textContent==='Título geral da composição';
                    }""", arg=criado['id'])
                    separador = page.locator(seletor+' .legenda-composta > .travessao')
                    assert separador.is_visible()
                    assert separador.inner_text() == (' – ' if perfil == 'tg-ita' else ' - ')
                    tipo = page.locator(f'#inspetor select[data-key="linhas.{criado["dados"]["linhas"][0]["id"]}.figura.tipo"]')
                    assert tipo.count() == 1
                    assert set(tipo.locator('option').evaluate_all('(opcoes)=>opcoes.map(o=>o.value)')) == {'imagem','equacao','tikz','grafico'}
                    page.locator(seletor+' .subfigura').nth(1).click()
                    assert page.locator('#inspetor input[data-key="titulo"]').input_value() == 'Título geral da composição'
                    page.locator(seletor+' [data-prancha-act="adicionar-figura"]').click()
                    assert page.locator(seletor+' .subfigura').count() == 3
                    assert page.locator(seletor+' .subfigura-letra').all_text_contents() == ['(a)','(b)','(c)']
                page.evaluate("""()=>{
                    const seletor=document.querySelector('#estilo-documento');
                    seletor.value='artbook';seletor.dispatchEvent(new Event('change',{bubbles:true}));
                }""")
                page.wait_for_function('document.documentElement.dataset.perfilDocumento==="artbook"')
                assert page.locator('[data-ribbon-target="inserir:prancha"]').inner_text() == 'Prancha (página inteira)'
                print('OK: botão de figura com subfiguras nos templates acadêmicos, edição das partes e inclusão de (c); Artbook preservado')
                page.evaluate("""async () => {
                    const st = await import('/src/state.ts');
                    const {normalizarPrancha} = await import('/src/blocks/prancha.mts');
                    const {fatiasDaPranchaComposta} = await import('/src/blocks/registry/prancha-composta.ts');
                    const {criarFiguraPlot} = await import('/src/ui/figura-plot.mts');
                    const block = {id:'teste-prancha',tipo:'prancha',dados:{titulo:'Mapa',linhas:[
                        {id:'mapa',figura:{tipo:'grafico',equacaoLatex:'z=x^2-y^2',
                            grafico:{tipo:'contour_map',altura:60,opcoes:{enforce1to1:false}},
                            legendaFigura:'Contornos',etiqueta:'fig:mapa'}},
                        {id:'tikz',figura:{tipo:'tikz',tikz:'\\\\begin{tikzpicture}\\\\end{tikzpicture}'}}
                    ]}};
                    normalizarPrancha(block);
                    if (block.dados.linhas[0].figura.grafico.opcoes.enforce1to1 !== false)
                        throw new Error('normalização descartou false');
                    st.doc.blocks.push(block);
                    document.documentElement.dataset.composicao = 'uma-coluna';
                    const css = document.createElement('link');css.rel='stylesheet';css.href='/css/academico.css';
                    const carregado = new Promise(r=>css.onload=r);document.head.append(css);await carregado;
                    const root = document.createElement('div');
                    root.style='position:fixed;top:0;left:0;width:600px;background:white;z-index:10000';
                    const montar = () => root.innerHTML=fatiasDaPranchaComposta(block,{numeros:new Map()})[0].html;
                    montar();document.body.append(root);
                    window.fixture={block,root,montar,satelite:criarFiguraPlot({paginas:root})};
                }""")
                page.wait_for_function("""() => {
                    const q=fixture.root.querySelector('.equacao-plot');
                    const no=q.querySelector('.plot-vivo');
                    return no?.dataset.plotAssinatura && Math.abs(no._fullLayout.width-q.clientWidth)<1;
                }""")
                dados = page.evaluate("""() => {
                    const q=fixture.root.querySelector('.equacao-plot'),no=q.querySelector('.plot-vivo');
                    const partes=[...fixture.root.querySelectorAll('.subfigura')].map(el=>el.getBoundingClientRect());
                    return {painel:q.clientWidth,plot:no._fullLayout.width,
                        centros:partes.map(r=>r.top+r.height/2),
                        contornos:no.querySelectorAll('.contour path').length,
                        escala:no.layout.xaxis.scaleanchor,razao:no.layout.xaxis.scaleratio,
                        restricao:no.layout.xaxis.constrain,
                        placeholder:fixture.root.querySelector('.subfigura-tikz').textContent};
                }""")
                assert 280 <= dados['painel'] <= 300, dados
                assert dados['contornos'] > 0, dados
                assert abs(dados['centros'][0]-dados['centros'][1]) < 1, dados
                assert not dados.get('escala') and not dados.get('razao') and not dados.get('restricao'), dados
                assert 'TikZ' in dados['placeholder'], dados
                print('OK: painel ocupa a célula, tem contornos e false remove escala 1:1; partes centralizadas verticalmente')

                # A largura pode mudar sem reconstruir as folhas.
                page.evaluate("fixture.root.style.width='450px'")
                page.wait_for_function("""() => {
                    const q=fixture.root.querySelector('.equacao-plot'),no=q.querySelector('.plot-vivo');
                    return q.clientWidth>200 && q.clientWidth<230 && Math.abs(no?._fullLayout?.width-q.clientWidth)<1;
                }""")
                page.evaluate("""() => {
                    fixture.block.dados.linhas[0].figura.figuraLargura='75%';fixture.montar();
                }""")
                page.wait_for_function("""() => {
                    const q=fixture.root.querySelector('.equacao-plot'),no=q.querySelector('.plot-vivo');
                    return q.clientWidth>150 && q.clientWidth<180 && Math.abs(no?._fullLayout?.width-q.clientWidth)<1;
                }""")
                print('OK: Plotly acompanha o redimensionamento e a largura relativa de 75%')

                resultado = page.evaluate("""async () => {
                    const {exportarFiguras} = await import('/src/ui/figura-export.mts');
                    const {toTeXDaFiguraComposta} = await import('/src/blocks/registry/prancha-tex.ts');
                    const imagens=[];
                    const guardarImagem=async blob=>{
                        const bytes=new Uint8Array(await blob.arrayBuffer());
                        if (bytes[0]!==137 || bytes[1]!==80 || bytes.length<1000) throw new Error('PNG inválido');
                        const imagem=await createImageBitmap(blob);
                        const canvas=document.createElement('canvas');canvas.width=imagem.width;canvas.height=imagem.height;
                        const ctx=canvas.getContext('2d');ctx.drawImage(imagem,0,0);
                        const pixels=ctx.getImageData(0,0,canvas.width,canvas.height).data,cores=new Set();
                        for(let i=0;i<pixels.length;i+=400)cores.add(`${pixels[i]},${pixels[i+1]},${pixels[i+2]}`);
                        const hash=[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].join(',');
                        imagens.push({width:imagem.width,height:imagem.height,cores:cores.size,hash});
                        imagem.close();return `imagens/mapa-${imagens.length}.png`;
                    };
                    const opcoes={paginas:fixture.root,guardarImagem};
                    const primeiro=await exportarFiguras({blocks:[fixture.block]},opcoes);
                    const cache=await exportarFiguras({blocks:[fixture.block]},opcoes);
                    const f=fixture.block.dados.linhas[0].figura;
                    // Exporta imediatamente, enquanto o nó vivo ainda usa false.
                    f.grafico.opcoes.enforce1to1=true;
                    const atualizado=await exportarFiguras({blocks:[fixture.block]},opcoes);
                    return {primeiro,cache,atualizado,imagens,tex:toTeXDaFiguraComposta(fixture.block)};
                }""")
                assert resultado['primeiro']['geradas'] == 1, resultado
                assert resultado['cache']['prontas'] == 1, resultado
                assert resultado['atualizado']['geradas'] == 1, resultado
                assert all(i['cores'] > 20 for i in resultado['imagens']), resultado
                assert resultado['imagens'][0]['hash'] != resultado['imagens'][1]['hash'], resultado
                assert 470 < resultado['imagens'][0]['width'] < 550, resultado
                assert r'\includegraphics[width=0.75\linewidth]{imagens/mapa-2.png}' in resultado['tex'], resultado
                print('OK: PNG colorido em 300dpi, cache e exportação imediata com opções atualizadas')
                print('OK: LaTeX inclui o PNG correto com largura relativa à subfigura')

                # Simula apenas a resposta do compilador externo. Rasterização,
                # salvamento e atualização da célula usam o código real do site.
                page.route('https://tikzjax.com/v1/fonts.css', lambda route: route.fulfill(
                    content_type='text/css', body='', headers={'Access-Control-Allow-Origin': '*'}))
                page.route('https://tikzjax.com/v1/tikzjax.js', lambda route: route.fulfill(
                    content_type='application/javascript', headers={'Access-Control-Allow-Origin': '*'}, body='''
                    window.onload=async function(){
                        for(const script of document.querySelectorAll('script[type="text/tikz"]')){
                            const out=document.createElement('div');
                            out.innerHTML='<svg xmlns="http://www.w3.org/2000/svg" width="100" height="80"><rect width="100" height="80" fill="blue"/></svg>';
                            script.replaceWith(out);
                        }
                    };'''))
                tikz = page.evaluate("""async () => {
                    const {criarTikzAutomatico}=await import('/src/tikz/automatico.ts');
                    let png='';
                    const automatico=criarTikzAutomatico({status:()=>{},renderizar:()=>{},guardarImagem:async arquivo=>{
                        if(arquivo.type!=='image/png')throw new Error('TikZ não gerou PNG');
                        png=btoa(String.fromCharCode(...new Uint8Array(await arquivo.arrayBuffer())));
                        return 'imagens/tikz-teste.png';
                    }});
                    await automatico.verificar();
                    return {png,figura:fixture.block.dados.linhas[1].figura};
                }""")
                assert tikz['figura'].get('imagem') == 'imagens/tikz-teste.png', tikz
                assert tikz['figura']['tikz'], tikz
                page.route('**/imagens/tikz-teste.png', lambda route: route.fulfill(
                    content_type='image/png', body=base64.b64decode(tikz['png'])))
                page.evaluate('fixture.montar()')
                page.wait_for_function("""() => {
                    const img=fixture.root.querySelector('.subfigura-tikz img');
                    return img?.complete && img.naturalWidth>0;
                }""")
                print('OK: TikZ é rasterizado e inserido na subfigura sem informar um caminho manual')

                page.evaluate("""async () => {
                    const {htmlDaPrancha}=await import('/src/blocks/registry/prancha-folha.ts');
                    document.documentElement.dataset.composicao='duas-colunas';
                    fixture.root.innerHTML=htmlDaPrancha(fixture.block,{numeros:new Map()});
                }""")
                page.wait_for_function("""() => {
                    const q=fixture.root.querySelector('.equacao-plot'),no=q.querySelector('.plot-vivo');
                    return q.clientWidth>330 && q.clientWidth<345 && Math.abs(no?._fullLayout?.width-q.clientWidth)<1;
                }""")
                tex_artbook = page.evaluate("""async () => {
                    const {toTeXDaPrancha}=await import('/src/blocks/registry/prancha-tex.ts');
                    return toTeXDaPrancha(fixture.block);
                }""")
                assert r'\includegraphics[width=0.75\linewidth]{imagens/mapa-2.png}' in tex_artbook, tex_artbook
                print('OK: Prancha Artbook preserva o layout e a exportação de PNG')
                page.evaluate('fixture.satelite.destruir();fixture.root.remove()')
                browser.close()
        finally:
            servidor.terminate()
            try:
                servidor.wait(timeout=5)
            except subprocess.TimeoutExpired:
                servidor.kill()
                servidor.wait()


if __name__ == '__main__':
    main()
