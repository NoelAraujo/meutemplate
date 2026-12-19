-- PROTOTIPO: identidade por ocorrencia. Cada palavra/formula do fonte recebe, so na memoria do
-- motor (process_input_buffer), um caractere privado ATIVO que grava um atributo e nao cria no.
marcasMT={attr=marcasAttr,lista={},porArquivo={},ignora={}}
local M=marcasMT
local BASE,FIM,LIMITE=0xF0001,0xF0000,0x10FFFD-0xF0001
local U=utf8.char
local function set(s) local t={} for w in s:gmatch('%S+') do t[w]=true end return t end
local LITERAL=set'verbatim verbatim* Verbatim BVerbatim LVerbatim lstlisting minted comment filecontents filecontents* tikzpicture pgfpicture axis'
local MATH=set'equation equation* align align* gather gather* multline multline* eqnarray eqnarray* displaymath math flalign flalign*'
local TEXTO=set'caption caption* part part* chapter chapter* section section* subsection subsection* subsubsection subsubsection* paragraph paragraph* textbf textit emph texttt textsf textrm textsl textup textmd footnote sidenote marginnote title author'
local OPACO=set'url href label ref eqref pageref nameref autoref cref Cref cite citep citet citeonline nocite bibliography bibliographystyle input include includegraphics index glossary hspace vspace hspace* vspace* setlength addtolength setcounter addtocounter usepackage RequirePackage documentclass pagestyle thispagestyle color textcolor definecolor fontsize selectlanguage foreignlanguage rule raisebox SI si num ang qty unit tikz newcolumntype hyperref write immediate openout special directlua newlength newcounter linespread geometry hypersetup lstinline mintinline'
local DEF=set'def gdef edef xdef newcommand renewcommand providecommand DeclareRobustCommand newenvironment renewenvironment NewDocumentCommand RenewDocumentCommand let newtheorem'
-- Devolve inserts[linha]={{col,texto},...}; col em bytes, 1-based, inserir ANTES dele.
local function varrer(s,arquivo)
 local ins,linha,ini={},1,1
 local i,n=1,#s
 local pilha={{texto=true}}          -- contexto de cada grupo {}
 local mat=nil                       -- '$','$$','\\(','\\[' ou ambiente
 local function topo() return pilha[#pilha] end
 local function por(col,t) ins[linha]=ins[linha] or {}; table.insert(ins[linha],{col-ini+1,t}) end
 local function marcar(tipo,pos,len,onde)
  if #M.lista>=LIMITE then return end
  M.lista[#M.lista+1]={arquivo,linha,pos-ini,tipo,len or 0}
  por(onde or pos,U(BASE+#M.lista-1))
 end
 local function pular(ate) -- avanca i ate 'ate' contando linhas
  while i<ate do if s:byte(i)==10 then linha=linha+1; ini=i+1 end i=i+1 end
 end
 local function grupo(p,a,f) -- fim do grupo balanceado que abre em p
  local d,q=0,p
  while q<=n do local c=s:sub(q,q)
   if c=='\\' then q=q+1 elseif c=='%' then q=(s:find('\n',q,true) or n)
   elseif c==a then d=d+1 elseif c==f then d=d-1; if d==0 then return q+1 end end
   q=q+1 end
  return n+1
 end
 do local _,e=s:find('descontarLinhasMT%(%d+%) end}') if not e then _,e=s:find('\n\\begin%s*{document}') end if e then pular(e+1) end end
 while i<=n do
  local c=s:sub(i,i)
  if c=='%' then pular((s:find('\n',i,true) or n+1))
  elseif c=='\n' then pular(i+1)
  elseif c=='\\' then
   local nome=s:match('^%a+%*?',i+1)
   if not nome then
    local d=s:sub(i+1,i+1)
    i=i+2
    if d=='\n' then i=i-1 end
    if (d=='(' or d=='[') and not mat and not topo().opaco then mat='\\'..d; marcar('m',i)
    elseif d==')' or d==']' then if mat=='\\(' or mat=='\\[' then mat=nil end
    elseif d=='\\' then if s:sub(i,i)=='*' then i=i+1 end
     if s:sub(i,i)=='[' then pular(grupo(i,'[',']')) end end
   elseif nome=='begin' or nome=='end' then
    local env,fim=s:match('^%s*{([^}]*)}()',i+1+#nome)
    if not env then i=i+1+#nome
    else
     pular(fim)
     if nome=='end' then if mat==env then mat=nil end
     elseif LITERAL[env] then local a=s:find('\\end{'..env..'}',i,true) pular(a or n+1)
     elseif MATH[env] then mat=env; marcar('m',i)
     else while s:sub(i,i)=='[' or s:sub(i,i)=='{' do pular(grupo(i,s:sub(i,i),s:sub(i,i)=='[' and ']' or '}')) end end
    end
   elseif nome:match('^verb%*?$') then local d=s:sub(i+1+#nome,i+1+#nome) local a=s:find(d,i+2+#nome,true) pular((a or n)+1)
   else
    local GERA={caption=1,ref=1,eqref=1,autoref=1,pageref=1,section=1,subsection=1,subsubsection=1,chapter=1}
    if GERA[nome] and not mat and not topo().opaco then
     marcar('c',i,#nome+1)
     local q=i+1+#nome
     while s:sub(q,q)=='[' do q=grupo(q,'[',']') end
     if s:sub(q,q)=='{' and (nome:match('ref$')) then por(grupo(q,'{','}'),U(FIM)) end
    end
    i=i+1+#nome
    if DEF[nome] then
     if s:match('^%s*\\%a+',i) then local _,e=s:find('^%s*\\%a+',i) pular(e+1)
      local _,h=s:find('^[^{\n]*',i) pular(h+1) end
     while s:match('^%s*[%[{]',i) do local p=s:find('[%[{]',i) pular(grupo(p,s:sub(p,p),s:sub(p,p)=='[' and ']' or '}')) end
    else
     while s:sub(i,i):match('[%[(]') and not mat do local a=s:sub(i,i) pular(grupo(i,a,a=='[' and ']' or ')')) end
     local p=s:match('^%s*(){',i)
     if p then topo().prox=OPACO[nome] and 'opaco' or TEXTO[nome] and 'texto' or 'outro'; pular(p)
     else local _,e=s:find('^%s*=?%s*[-+]?[%d.]+%a*',i) if e then pular(e+1) end end
    end
   end
  elseif c=='{' then
   local t=topo() local k=t.prox t.prox=nil
   local novo={texto=t.texto,opaco=t.opaco,arg=k}
   if k=='opaco' then novo.opaco=true novo.texto=false elseif k=='outro' then novo.texto=false end
   pilha[#pilha+1]=novo i=i+1
  elseif c=='}' then
   local k=topo().arg
   if #pilha>1 then pilha[#pilha]=nil end
   i=i+1
   if k and s:sub(i,i)=='{' then topo().prox=k end -- segundo argumento do mesmo comando
  elseif c=='$' then
   if topo().opaco then i=i+1
   elseif mat=='$' then mat=nil i=i+1
   elseif mat=='$$' then mat=nil i=i+2
   elseif mat then i=i+1
   elseif s:sub(i,i+1)=='$$' then mat='$$' i=i+2 marcar('m',i)
   else mat='$' i=i+1 marcar('m',i) end
  elseif not mat and topo().texto and (c:match('%a') or c:byte()>=0xC3) then
   local e=i
   while e<=n and (s:sub(e,e):match("[%w'-]") or s:byte(e)>=0x80) do e=e+1 end
   local p=utf8.offset(s,2,i) or e
   local antes=s:sub(math.max(1,i-40),i-1):match('(%S)%s*$')
   if p<e then marcar('t',i,e-i,p) por(e,U(FIM))
   elseif antes and antes:match('[%w,;:.]') and not s:sub(math.max(1,i-40),i-1):match('\\%a+%s*$') then marcar('t',i,e-i) por(e,U(FIM)) end
   i=e
  elseif c:match('%w') then local _,e=s:find('^%w+',i) i=e+1
  else i=i+1 end
 end
 return ins
end

function M.varrerTudo()
 local lfs=require('lfs')
 local arqs={}
 local function dir(p)
  for f in lfs.dir(p) do if f:sub(1,1)~='.' and f~='_mt.tex' then
   local c=p=='.' and f or p..'/'..f
   local m=lfs.attributes(c,'mode')
   if m=='directory' then dir(c)
   elseif f:match('%.tex$') then local h=io.open(c,'rb'); arqs[c]=h:read('*a'):gsub('\r\n','\n'); h:close()
   elseif f:match('%.sty$') or f:match('%.cls$') then local h=io.open(c,'rb'); arqs[c]=h:read('*a'); h:close() end
  end end
 end
 dir('.')
 for _,t in pairs(arqs) do for _,cmd in ipairs{'newtcblisting','lstnewenvironment','DefineVerbatimEnvironment','NewTCBListing','newtcbexternalizetcolorbox','newminted'} do
  for nome in t:gmatch('\\'..cmd..'%*?%s*%b[]%s*{([^}]*)}') do LITERAL[nome]=true end
  for nome in t:gmatch('\\'..cmd..'%*?%s*{([^}]*)}') do LITERAL[nome]=true end end end
 local nomes={} for c in pairs(arqs) do if c:match('%.tex$') then nomes[#nomes+1]=c end end table.sort(nomes)
 for _,c in ipairs(nomes) do M.porArquivo[c]=varrer(arqs[c],c) end
 tex.print(string.format('\\newcount\\mtn \\mtn=0 \\loop\\ifnum\\mtn<%d \\advance\\mtn1 \\mtdefine\\repeat',#M.lista))
end
function M.ligar()
 luatexbase.add_to_callback('process_input_buffer',function(linha)
  local ins=M.porArquivo[((status.filename or ''):gsub('^%./',''))]
  local l=ins and ins[status.linenumber]
  if not l then return linha end
  local p,u={},1
  for _,x in ipairs(l) do p[#p+1]=linha:sub(u,x[1]-1); p[#p+1]=x[2]; u=x[1] end
  p[#p+1]=linha:sub(u)
  return table.concat(p)
 end,'meutemplate.marcas')
end

function M.limpar(s)
 local r,i={},1
 while i<=#s do
  local e=s:match('^\\333\\[2][0-7][0-7]\\33[4-7]()',i)
  if e then i=s:match('^\\%d%d%d()',e) or s:match('^\\.()',e) or e+1 else r[#r+1]=s:sub(i,i); i=i+1 end
 end
 tex.sprint(-2,table.concat(r))
end
