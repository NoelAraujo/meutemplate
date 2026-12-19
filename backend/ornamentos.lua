-- Coordenadas em sp até a serialização. Dimensões "running" herdam a caixa.
local unit=72/72.27/65536
local colors={}
local stack=node.subtype('pdf_colorstack')
local function color(data)
 local r,g,b=data:match('([%d.]+) +([%d.]+) +([%d.]+) +rg')
 if not r then
  local c,m,y,k=data:match('([%d.]+) +([%d.]+) +([%d.]+) +([%d.]+) +k')
  if not c then return nil end
  r,g,b=1-c-k,1-m-k,1-y-k
 end
 local function channel(x) return math.floor(math.max(0,math.min(1,tonumber(x) or 0))*255+.5) end
 return string.format('%02x%02x%02x',channel(r),channel(g),channel(b))
end
return function(n,box,x,y,vertical,rules)
 if n.id==node.id('whatsit') and n.subtype==stack and n.stack==0 then
  if n.command==1 then colors[#colors+1]=color(n.data or '') or false
  elseif n.command==2 then table.remove(colors)
  elseif n.command==0 then colors[math.max(1,#colors)]=color(n.data or '') or false end
 elseif n.id==node.id('rule') and n.subtype==0 then
  local function dim(v,parent) if v==-1073741824 then return parent or 0 end return v end
  local w=dim(n.width,box.width)
  local h=dim(n.height,box.height)
  local d=dim(n.depth,box.depth)
  if w>0 and h+d>0 then
   rules[#rules+1]=string.format('[%.3f,%.3f,%.3f,%.3f]',72+x*unit,72+(vertical and y or y-h)*unit,w*unit,(h+d)*unit)
  end
 end
 return colors[#colors] or ''
end
