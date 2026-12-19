-- Captura a geometria da composição (glifos, figuras, filetes e cores) para JSON.
-- O mesmo arquivo serve ao worker BusyTeX (frontend) e à medição nativa (backend).
local ids={h=node.id('hlist'),v=node.id('vlist'),g=node.id('glyph'),gl=node.id('glue'),k=node.id('kern'),r=node.id('rule'),d=node.id('disc'),m=node.id('math'),mk=node.id('margin_kern')}
local pages={}
imagesMT={}
local figures, rules
local ornament=dofile(ORN)
local unit=72/72.27/65536
local mathId=0
local function esc(s) return (s:gsub('\\','\\\\'):gsub('"','\\"'):gsub('[\r\n]',' '):gsub('%c',' ')) end
local originX,originY
local encodings={}
local texGlyphs={angbracketleft=0x27e8,angbracketright=0x27e9}
local ligatures={ [0xfb00]='ff',[0xfb01]='fi',[0xfb02]='fl',
 [0xfb03]='ffi',[0xfb04]='ffl',[0xfb05]='st',[0xfb06]='st' }
local function unicode(cp)
 return ligatures[cp] or utf8.char(cp)
end
local function fromToUnicode(value)
 if type(value)=='number' then return unicode(value) end
 if type(value)~='string' or #value==0 or #value%4~=0 or value:find('[^%x]') then return end
 local result={}
 local high
 for part in value:gmatch('....') do
  local cp=tonumber(part,16)
  if cp>=0xd800 and cp<=0xdbff then
   if high then return end
   high=cp
  elseif cp>=0xdc00 and cp<=0xdfff then
   if not high then return end
   result[#result+1]=unicode(0x10000+(high-0xd800)*0x400+cp-0xdc00)
   high=nil
  elseif high then return
  else result[#result+1]=unicode(cp) end
 end
 if not high then return table.concat(result) end
end
local function encodingFile(name)
 if name:match('^zplm[rb]7y$') or name:match('^cmsy%d+$') then return 'texmsym.enc' end
 if name:match('^zplm[rb]7m$') or name:match('^cmmi%d+$') then return 'texmital.enc' end
 if name:match('^cmex%d+$') then return 'texmext.enc' end
 if name:match('^zplm[rb]7t$') or name:match('^ppl[rb]9t$') or name:match('^cmr%d+$') then return '7t.enc' end
end
local function legacyGlyph(name,cp)
 local file=encodingFile(name)
 if not file then return end
 if not encodings[file] then
  local mapping={}
  local path=kpse.find_file(file,'enc files')
  local handle=path and io.open(path,'r')
  if handle then
   local content=handle:read('*a'):gsub('%%[^\n]*','')
   handle:close()
   local vector=content:match('%[(.-)%]') or ''
   local agl=fonts and fonts.encodings and fonts.encodings.agl
   local unicodes=agl and agl.unicodes or {}
   local slot=0
   for glyph in vector:gmatch('/([^%s%[%]]+)') do
    mapping[slot]=texGlyphs[glyph] or unicodes[glyph]
    slot=slot+1
   end
  end
  encodings[file]=mapping
 end
 local mapped=encodings[file][cp]
 if mapped then return unicode(mapped) end
end
-- Fontes de 8 bits sem tabela: as ligaduras ficam em 11–15 (OT1) ou 27–31 (T1), sem conflito entre as duas.
local ligaduras8={[11]='ff',[12]='fi',[13]='fl',[14]='ffi',[15]='ffl',[27]='ff',[28]='fi',[29]='fl',[30]='ffi',[31]='ffl'}
local pontuacaoT1={[16]='“',[17]='”',[18]='„',[19]='«',[20]='»',[21]='–',[22]='—'}
local function glyph8(nome,cp)
 if nome:match('^tc') then return cp==136 and '•' or nil end
 return ligaduras8[cp] or ((nome:match('^ec') or nome:match('8t$')) and pontuacaoT1[cp]) or nil
end
local function glyphText(f,cp)
 local ch=f.characters[cp]
 return fromToUnicode(ch and ch.tounicode) or legacyGlyph(f.name,cp) or glyph8(f.name,cp)
  or (cp>=32 and unicode(cp) or '�')
end
-- Origem de cada letra. O LuaTeX sabe de que arquivo e linha do .tex ela veio (os dados do
-- SyncTeX, sem gravar o arquivo dele) e a que parágrafo pertence; o editor usa isso para ligar a
-- página ao código e para recompor um parágrafo editado na largura que o documento deu a ele.
local direto=node.direct
local arquivos={}
local entrelinhas={}
local parAtributo, ordemAtributo, mathOrdAtributo, parId
local mathOrdPorId={}
local mathContagem={}
local ordenarFormulas
local comprimentos={}
-- Ordem de cada fórmula em linha dentro da mesma (arquivo, linha) do fonte: 0,1,2…
-- Corre também no hpack (legenda de uma linha é uma hbox, sem quebra de parágrafo); quem já tem ordem fica.
ordenarFormulas=function(head)
 for m in node.traverse_id(ids.m,head) do
  if m.subtype==0 and node.get_attribute(m,mathOrdAtributo)==nil then
   local arq,lin=direto.get_synctex_fields(direto.todirect(m))
   if arq and arq~=0 then
    local chave=arq..':'..lin
    local o=mathContagem[chave] or 0
    mathContagem[chave]=o+1
    node.set_attribute(m,mathOrdAtributo,o)
   end
  end
 end
end
if luatexbase and luatexbase.new_attribute and tex.set_synctex_mode then
 tex.set_synctex_mode(2)
 parAtributo=luatexbase.new_attribute('meutemplate.paragrafo')
 ordemAtributo=luatexbase.new_attribute('meutemplate.ordem')
 mathOrdAtributo=luatexbase.new_attribute('meutemplate.mathord')
 parId=0
 local function anotarArquivo() arquivos[tex.get_synctex_tag()]=status.filename end
 luatexbase.add_to_callback('insert_local_par',anotarArquivo,'meutemplate.arquivo')
 luatexbase.add_to_callback('hpack_filter',function(head) ordenarFormulas(head); return true end,'meutemplate.mathord')
 luatexbase.add_to_callback('pre_linebreak_filter',function(head)
  anotarArquivo()
  parId=parId+1
  entrelinhas[parId]=tex.baselineskip.width
  -- Índices lógicos, antes da hifenização e da separação em linhas e fontes.
  -- Não contam espaços (glue) nem os hífens acrescentados pela composição.
  local ordem=0
  for n in node.traverse_id(ids.g,head) do
   ordem=ordem+1
   node.set_attribute(n,parAtributo,parId)
   node.set_attribute(n,ordemAtributo,ordem)
  end
  comprimentos[parId]=ordem
  ordenarFormulas(head)
  return true
 end,'meutemplate.paragrafo')
end
-- Quem injeta código no arquivo principal avisa quantas linhas acrescentou, para a origem valer no original.
local descontos={}
function descontarLinhasMT(n) if parAtributo then descontos[tex.get_synctex_tag()]=n end end
local LINHA=1 -- subtipo da hlist que é uma linha de parágrafo
local linhaId=0
-- A caixa de texto da linha: descontados \leftskip e \rightskip, com o alinhamento que eles pedem.
local function caixaDaLinha(n,x)
 linhaId=linhaId+1
 local linha={id=linhaId,esquerda=x,direita=x+n.width}
 local soltaEsquerda,soltaDireita
 for g in node.traverse_id(ids.gl,n.list) do
  if g.subtype==8 then linha.esquerda=linha.esquerda+g.width; soltaEsquerda=g.stretch>0
  elseif g.subtype==9 then linha.direita=linha.direita-g.width; soltaDireita=g.stretch>0 end
 end
 linha.alinha=soltaEsquerda and (soltaDireita and 'c' or 'r') or (soltaDireita and 'l' or 'j')
 return linha
end
-- Hífen de quebra: o \discretionary partido fica vazio logo depois dele. O subtipo 2 é o hífen escrito no texto.
local function hifenDeQuebra(n)
 local depois=n.next
 -- O microtype põe um ajuste de margem entre o hífen e a quebra.
 while depois and (depois.id==ids.mk or depois.id==ids.k) do depois=depois.next end
 return depois and depois.id==ids.d and depois.subtype~=2 and not depois.pre and not depois.replace
end
local function imagemDaCaixa(n)
 -- No worker cada imagem recebe um atributo próprio (a mesma imagem pode
 -- aparecer várias vezes e em páginas diferentes); na medição nativa o
 -- índice do nó coincide com a ordem de inserção em imagesMT.
 if imageAttrMT then return imagesMT[node.has_attribute(n,imageAttrMT)] end
 return imagesMT[n.index]
end
local function walk(box,x,y,acc,formula,linha)
 local vertical=box.id==ids.v
 for n in node.traverse(box.list) do
  local advance=0
  local color=ornament(n,box,x,y,vertical,rules)
  if n.id==ids.r and n.subtype==2 then
   local im=imagemDaCaixa(n)
   if im then
    local pagina=im.page and string.format(',"page":%d',im.page) or ''
    figures[#figures+1]=string.format('{"name":"%s"%s,"x":%.3f,"y":%.3f,"w":%.3f,"h":%.3f}',esc(im.name),pagina,(originX+x)*unit,(originY+y-(vertical and 0 or im.h))*unit,im.w*unit,im.h*unit)
   end
  elseif n.id==ids.m then
   if n.subtype==0 then mathId=mathId+1; formula=mathId; mathOrdPorId[mathId]=mathOrdAtributo and node.get_attribute(n,mathOrdAtributo) or nil else formula=nil end
   advance=n.surround or 0
  end
  if n.id==ids.h or n.id==ids.v then
   local shift=n.shift or 0
   local baseline=y+(vertical and n.height or shift)
   if n.list then
    local nx=x+(vertical and shift or 0)
    walk(n,nx,baseline-(n.id==ids.v and n.height or 0),acc,formula,parAtributo and n.id==ids.h and n.subtype==LINHA and caixaDaLinha(n,nx) or linha)
   end
   advance=vertical and n.height+n.depth or n.width
  elseif n.id==ids.g then
   local f=font.getfont(n.font)
   local arquivo,fonte
   if parAtributo then arquivo,fonte=direto.get_synctex_fields(direto.todirect(n)) end
   -- Letras dentro de caixas na linha (chamada de nota, \mbox) não têm o atributo: vale o da linha.
   if linha and parAtributo then linha.par=linha.par or node.get_attribute(n,parAtributo) end
   acc[#acc+1]={id=marcasMT and node.get_attribute(n,marcasMT.attr),ordem=ordemAtributo and node.get_attribute(n,ordemAtributo),linha=linha,arquivo=arquivo,fonte=fonte,hifen=parAtributo and hifenDeQuebra(n),x=x+n.xoffset,y=y-n.yoffset,color=color,text=glyphText(f,n.char),width=n.width,size=f.size,formula=formula,font=f.name,fontName=f.psname or f.fullname or f.name,fontId=n.font}
   advance=n.width
  elseif n.id==ids.d and n.replace then
   advance=walk({list=n.replace,glue_order=box.glue_order,glue_sign=box.glue_sign,glue_set=box.glue_set},x,y,acc,formula,linha)-x
  elseif n.id==ids.gl then advance=n.width
   if box.glue_order==n.stretch_order and box.glue_sign==1 then
    advance=advance+box.glue_set*n.stretch
   elseif box.glue_order==n.shrink_order and box.glue_sign==2 then
    advance=advance-box.glue_set*n.shrink
   end
  elseif n.id==ids.k then advance=n.kern
  elseif n.id==ids.r then advance=vertical and n.height+n.depth or n.width end
  if vertical then y=y+advance else x=x+advance end
 end
 return x
end
-- Soma a letra à origem do trecho: por arquivo, quantas letras e entre que linhas do fonte.
local function somarOrigem(trecho,g)
 trecho.hifen=g.hifen
 if marcasMT then trecho.ids=trecho.ids or {}; local u=trecho.ids[#trecho.ids]; local k=utf8.len(g.text) or 1
  if u and u[1]==(g.id or 0) then u[2]=u[2]+k else trecho.ids[#trecho.ids+1]={g.id or 0,k} end end
 if g.ordem then
  trecho.inicio=trecho.inicio or g.ordem
  trecho.fim=g.ordemFim or g.ordem
 end
 if not g.arquivo or g.arquivo==0 then return end
 local o=trecho.origens[g.arquivo]
 if not o then trecho.origens[g.arquivo]={n=1,de=g.fonte,ate=g.fonte}; return end
 o.n=o.n+1
 if g.fonte<o.de then o.de=g.fonte end
 if g.fonte>o.ate then o.ate=g.fonte end
end
local function origemEmJson(v)
 local saida=''
 local linha=v.linha
 if linha and linha.par then
  saida=string.format(',"par":%d,"row":%d,"box":[%.3f,%.3f,"%s",%.3f]',linha.par,linha.id,
   (linha.esquerda+originX)*unit,(linha.direita+originX)*unit,linha.alinha,(entrelinhas[linha.par] or 0)*unit)
 end
 if linha and linha.par and v.inicio then
  saida=saida..string.format(',"glyphRange":[%d,%d,%d]',v.inicio,v.fim,comprimentos[linha.par])
 end
 if v.hifen then saida=saida..',"hyphen":true' end
 if v.ids then local q={} for _,u in ipairs(v.ids) do q[#q+1]='['..u[1]..','..u[2]..']' end saida=saida..',"ids":['..table.concat(q,',')..']' end
 local arquivo,maior,desconto
 for tag,o in pairs(v.origens) do
  if arquivos[tag] and (not maior or o.n>maior.n) then arquivo,maior,desconto=arquivos[tag],o,descontos[tag] or 0 end
 end
 if arquivo then saida=saida..string.format(',"source":["%s",%d,%d]',esc(arquivo),math.max(1,maior.de-desconto),math.max(1,maior.ate-desconto)) end
 return saida
end
-- Nos logotipos TeX o E fica abaixo da linha e o A de LaTeX é menor e elevado.
-- A ordem dos nós ainda é a de leitura (até no E espelhado de XeTeX). Depois
-- da ordenação por coordenadas, essas letras virariam linhas independentes.
local function fimDoLogo(glifos,i)
 local base=glifos[i]
 if base.text~='X' and base.text~='L' and base.text~='T' then return end
 local em=base.size
 local function letra(j,texto)
  local g=glifos[j]
  if not g or g.linha~=base.linha or g.formula~=base.formula or g.text~=texto then return false end
  local dx=g.x-base.x
  local dy=g.y-base.y
  if dx<0 or dx>5*em then return false end
  if texto=='E' or texto=='Ǝ' then return g.size==em and dy>0.08*em and dy<0.5*em end
  if texto=='A' then return dy<0 and dy>-0.5*em and g.size<em end
  return math.abs(dy)<0.03*em and g.size==em
 end
 local j=i
 local nome=''
 if base.text=='X' then
  if not letra(j+1,'E') and not letra(j+1,'Ǝ') then return end
  nome='Xe'
  j=j+2
 end
 if letra(j,'L') and letra(j+1,'A') then
  nome=nome..'La'
  j=j+2
 end
 if letra(j,'T') and letra(j+1,'E') and letra(j+2,'X') then
  return j+2,nome..'TeX'
 end
end

local function reunirLogos(glifos)
 local i,destino=1,1
 while i<=#glifos do
  local g=glifos[i]
  local fim,nome=fimDoLogo(glifos,i)
  if fim then
   local ultimo=glifos[fim]
   g.text=nome
   g.width=ultimo.x+ultimo.width-g.x
   g.ordemFim=ultimo.ordem
   g.hifen=ultimo.hifen
  end
  glifos[destino]=g
  destino=destino+1
  i=(fim or i)+1
 end
 for j=#glifos,destino,-1 do glifos[j]=nil end
end

-- Expoente ou chamada de nota entre duas letras da mesma linha de base: o trecho acaba ali, para o
-- texto do parágrafo ficar na ordem de leitura. Acento composto fica sobre a letra, e não no vão.
local function interrompido(leitura,prev,g)
 for i=prev.leitura+1,g.leitura-1 do
  local meio=leitura[i].x+leitura[i].width/2
  if leitura[i].linha==g.linha and meio>=prev.x+prev.width and meio<=g.x then return true end
 end
end

local function groupGlyphs(glyphs)
 reunirLogos(glyphs)
 local leitura={}
 for i,g in ipairs(glyphs) do g.leitura=i; leitura[i]=g end
 -- Comparator with a tolerance is not transitive (and can scramble rows in
 -- table.sort). Sort exact coordinates, then cluster baselines in a second pass.
 table.sort(glyphs,function(a,b) if a.y==b.y then return a.x<b.x end return a.y<b.y end)
 local rows={}
 for _,g in ipairs(glyphs) do
  local row=rows[#rows]
  if not row or math.abs(row.y-g.y)>32768 then
   row={y=g.y,glyphs={}}; rows[#rows+1]=row
  else
   row.y=(row.y*#row.glyphs+g.y)/(#row.glyphs+1)
  end
  row.glyphs[#row.glyphs+1]=g
 end
 local lines={}
 for _,row in ipairs(rows) do
  table.sort(row.glyphs,function(a,b) return a.x<b.x end)
  local prev
  for _,g in ipairs(row.glyphs) do
   if not prev or g.x-prev.x-prev.width>g.size or prev.formula~=g.formula or prev.color~=g.color or prev.fontId~=g.fontId or prev.linha~=g.linha or interrompido(leitura,prev,g) then
    prev={x=g.x,y=g.y,color=g.color,text=g.text,width=g.width,size=g.size,formula=g.formula,font=g.font,fontName=g.fontName,fontId=g.fontId,linha=g.linha,origens={}}; lines[#lines+1]=prev
   else
    local gap=g.x-(prev.x+prev.width)
    if gap>prev.size*0.18 then prev.text=prev.text..' ' end
    prev.text=prev.text..g.text
    prev.width=(g.x-prev.x)+g.width
   end
   prev.leitura=g.leitura
   somarOrigem(prev,g)
  end
 end
 return lines
end
function dumpbox(b)
 figures={}
 rules={}
 originX,originY=pdf.getorigin()
 originX=(originX or 4736287)+tex.hoffset
 originY=(originY or 4736287)+tex.voffset
 -- O worker passa a caixa no filtro pre_shipout; a medição nativa usa ShipoutBox.
 b=b or tex.box['ShipoutBox']
 if not b then return end; local lines={}; walk(b,0,b.id==ids.h and b.height or 0,lines)
 lines=groupGlyphs(lines)
 local a={}
 for _,v in ipairs(lines) do
  a[#a+1]=string.format(
   '{"color":"%s","formula":%d%s,"x":%.3f,"y":%.3f,"width":%.3f,"text":"%s","size":%.3f,"font":"%s","fontName":"%s"%s}',
   v.color,v.formula or 0,(v.formula and mathOrdPorId[v.formula]) and string.format(',"mathOrd":%d',mathOrdPorId[v.formula]) or '',(v.x+originX)*unit,(v.y+originY)*unit,v.width*unit,
   esc(v.text),v.size*unit,esc(v.font),esc(v.fontName),origemEmJson(v))
 end
 pages[#pages+1]=string.format('{"width":%.3f,"height":%.3f,"figures":[%s],"rules":[%s],"lines":[%s]}',tex.pagewidth/65536*72/72.27,tex.pageheight/65536*72/72.27,table.concat(figures,','),table.concat(rules,','),table.concat(a,','))
end
-- Grava uma única vez ao fim da execução (a última passagem prevalece).
local function gravarArvore()
 local f=io.open('arvore.json','w')
 if not f then return end
 f:write('{"pages":[',table.concat(pages,','),']')
 if marcasMT then local q={} for _,m in ipairs(marcasMT.lista) do q[#q+1]=string.format('["%s",%d,%d,"%s",%d]',esc(m[1]),m[2],m[3],m[4],m[5]) end f:write(',"marcas":[',table.concat(q,','),']') end
 f:write('}')
 f:close()
end
luatexbase.add_to_callback('stop_run',gravarArvore,'mt.save')
