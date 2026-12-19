-- Captura a geometria da composição (glifos, figuras, filetes e cores) para JSON.
-- O mesmo arquivo serve ao worker BusyTeX (frontend) e à medição nativa (backend).
local ids={h=node.id('hlist'),v=node.id('vlist'),g=node.id('glyph'),gl=node.id('glue'),k=node.id('kern'),r=node.id('rule'),d=node.id('disc'),m=node.id('math')}
local pages={}
imagesMT={}
local figures, rules
local ornament=dofile('/ornamentos.lua')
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
local function glyphText(f,cp)
 local ch=f.characters[cp]
 return fromToUnicode(ch and ch.tounicode) or legacyGlyph(f.name,cp)
  or (cp>=32 and unicode(cp) or '�')
end
local function imagemDaCaixa(n)
 -- No worker cada imagem recebe um atributo próprio (a mesma imagem pode
 -- aparecer várias vezes e em páginas diferentes); na medição nativa o
 -- índice do nó coincide com a ordem de inserção em imagesMT.
 if imageAttrMT then return imagesMT[node.has_attribute(n,imageAttrMT)] end
 return imagesMT[n.index]
end
local function walk(box,x,y,acc,formula)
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
   if n.subtype==0 then mathId=mathId+1; formula=mathId else formula=nil end
   advance=n.surround or 0
  end
  if n.id==ids.h or n.id==ids.v then
   local shift=n.shift or 0
   local baseline=y+(vertical and n.height or shift)
   if n.list then walk(n,x+(vertical and shift or 0),baseline-(n.id==ids.v and n.height or 0),acc,formula) end
   advance=vertical and n.height+n.depth or n.width
  elseif n.id==ids.g then
   local f=font.getfont(n.font)
   acc[#acc+1]={x=x+n.xoffset,y=y-n.yoffset,color=color,text=glyphText(f,n.char),width=n.width,size=f.size,formula=formula,font=f.name,fontName=f.psname or f.fullname or f.name,fontId=n.font}
   advance=n.width
  elseif n.id==ids.d and n.replace then
   advance=walk({list=n.replace,glue_order=box.glue_order,glue_sign=box.glue_sign,glue_set=box.glue_set},x,y,acc,formula)-x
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
local function groupGlyphs(glyphs)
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
   if not prev or g.x-prev.x-prev.width>g.size or prev.formula~=g.formula or prev.color~=g.color or prev.fontId~=g.fontId then
    prev={x=g.x,y=g.y,color=g.color,text=g.text,width=g.width,size=g.size,formula=g.formula,font=g.font,fontName=g.fontName,fontId=g.fontId}; lines[#lines+1]=prev
   else
    local gap=g.x-(prev.x+prev.width)
    if gap>prev.size*0.18 then prev.text=prev.text..' ' end
    prev.text=prev.text..g.text
    prev.width=(g.x-prev.x)+g.width
   end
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
   '{"color":"%s","formula":%d,"x":%.3f,"y":%.3f,"width":%.3f,"text":"%s","size":%.3f,"font":"%s","fontName":"%s"}',
   v.color,v.formula or 0,(v.x+originX)*unit,(v.y+originY)*unit,v.width*unit,
   esc(v.text),v.size*unit,esc(v.font),esc(v.fontName))
 end
 pages[#pages+1]=string.format('{"width":%.3f,"height":%.3f,"figures":[%s],"rules":[%s],"lines":[%s]}',tex.pagewidth/65536*72/72.27,tex.pageheight/65536*72/72.27,table.concat(figures,','),table.concat(rules,','),table.concat(a,','))
end
-- Grava uma única vez ao fim da execução (a última passagem prevalece).
local function gravarArvore()
 local f=io.open('arvore.json','w')
 if not f then return end
 f:write('{"pages":[',table.concat(pages,','),']}')
 f:close()
end
luatexbase.add_to_callback('stop_run',gravarArvore,'mt.save')
