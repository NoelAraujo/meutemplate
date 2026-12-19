-- Põe as marcas das fórmulas nas linhas que o TeX lê (tabela em /marcas.lua, gerada por marcas.js).
local M=marcasMT
function M.ligar()
 luatexbase.add_to_callback('process_input_buffer',function(linha)
  local arquivo=M.arquivos[((status.filename or ''):gsub('^%./',''))]
  local l=arquivo and arquivo[status.linenumber]
  -- Um \read no meio da linha passa por aqui com o número dela: só vale se o texto for o esperado.
  if not l or (linha:gsub('%s+$',''))~=l[1] then return linha end
  local p,u={},1
  for i=2,#l do p[#p+1]=linha:sub(u,l[i][1]); p[#p+1]=l[i][2]; u=l[i][1]+1 end
  p[#p+1]=linha:sub(u)
  return table.concat(p)
 end,'meutemplate.marcas')
end
-- O hyperref já escreveu o marcador do PDF em UTF-16 octal: tira dele os caracteres das marcas.
function M.limpar(s)
 local r,i={},1
 while i<=#s do
  local e=s:match('^\\333\\[2][0-7][0-7]\\33[4-7]()',i)
  if e then i=s:match('^\\%d%d%d()',e) or s:match('^\\.()',e) or e+1 else r[#r+1]=s:sub(i,i); i=i+1 end
 end
 tex.sprint(-2,table.concat(r))
end
