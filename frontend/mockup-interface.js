import { desenhoDoSimbolo } from './src/ui/ribbon-icones.mts'

const $ = s => document.querySelector(s)
const icon = name => name ? `<svg class="icon" viewBox="0 0 16 16" aria-hidden="true">${desenhoDoSimbolo(name)}</svg>` : ''
const btn = (name, symbol, label=name, active=false) =>
  `<button title="${name}" aria-label="${name}" data-do="${name}" class="${active?'active':''}">${icon(symbol)}${label}</button>`
const select = items => `<select aria-label="${items[0]}">${items.map(i=>`<option>${i}</option>`).join('')}</select>`
const sep = '<span class="sep"></span>'
const tabs = {
  Arquivo:'Novo:file-earmark-plus;Abrir:folder;Salvar:floppy;Importar:files;Exportar:file-text;Imprimir:printer',
  Início:'',
  Inserir:'Capítulo:type-h1;Seção:type-h2;Figura:image;Tabela:table;Equação:calculator;Citação:quote;Código:code;Nota:journal-text',
  Layout:'Papel:file;Margens:layout-text-window;Colunas:columns;Espaçamento:arrows-vertical;Numeração:list-ol',
  Revisão:'Comentários:chat-text;Comparar:layout-split;Citações:quote;Ortografia:card-checklist;Sugestões:pen',
  Exibir:'Estrutura:diagram-3;Páginas:files;Inspetor:sliders;Foco:layout-split;Ampliar:search;Restaurar:file',
  Aparência:'Fundos:images;Cores:palette;Tipografia:type;Restaurar:arrow-counterclockwise',
  IA:'Reescrever:pencil;Resumir:journal-text;Explicar:lightbulb;Traduzir:book'
}
const panels = {Buscar:'search',Inspetor:'sliders',Aparência:'palette'}
const structureModes = {Sumário:'list-ol',Blocos:'list-ul',Figuras:'image',Páginas:'files'}
const sections = ['Introdução','Área de estudo','Dinâmica das ondas','Transporte de sedimentos','Considerações finais']
const scenes = {noronha:'Noronha',oceano:'Luar',neve:'Neve',aurora:'Aurora',floresta:'Floresta',vidraca:'Chuva',koi:'Carpas',nuvens:'Nuvens',nebulosa:'Nebulosa',incenso:'Incenso',fluxo:'Fluxo',astrolabio:'Astrolábio',lareira:'Lareira'}
let panel='', structureMode='Sumário', zoom=100, background='Padrão', currentPage=15
const commands = str => str.split(';').map(pair=>btn(...pair.split(':'))).join('')
function ribbon(name){
  $('nav').innerHTML=Object.keys(tabs).map(t=>btn(t,null,t,t===name)).join('')+'<div class="push"></div>'+btn('Foco','layout-split','')
  $('#tools').innerHTML=tabs[name]?commands(tabs[name]):
    btn('Desfazer','arrow-counterclockwise','')+btn('Refazer','arrow-clockwise','')+sep+
    select(['Corpo do texto','Título','Subtítulo','Legenda'])+select(['Latin Modern','Hanken Grotesk','Georgia'])+select([12,10,11,14,16,18,24])+sep+
    btn('Negrito',null,'<b>B</b>')+btn('Itálico',null,'<i>I</i>')+btn('Sublinhado',null,'<u>U</u>')+sep+
    ['justify','list-ul','list-ol','quote'].map((i,n)=>btn(['Justificar','Lista','Numeração','Citação'][n],i,'',!n)).join('')+
    sep+btn('Comentar','chat-square-text')+'<div class="push"></div>'+btn('Inspetor','sliders')
}
const entry = (title,page,child=false)=>`<button class="${child?'child ':''}${page===15?'active':''}" data-page="${page}">${title}<span class="num push">${page}</span></button>`
const titleForPage = page => page===1?'Atlas do litoral brasileiro':page===3?'Resumo':page===4?'Sumário':page<9?'Introdução':page<13?'Área de estudo':page<24?'Dinâmica das ondas':page<34?'Transporte de sedimentos':page<38?'Considerações finais':page<41?'Referências':'Apêndice A'
function pageThumb(page){
  const type=page%7, title=titleForPage(page)
  const lines='<i class="mini-line"></i><i class="mini-line med"></i><i class="mini-line"></i><i class="mini-line short"></i>'
  let body=type===1||type===4?`<i class="mini-figure ${type===4?'map':''}"></i><i class="mini-caption"></i>${lines}`:
    type===2?`${lines}<i class="mini-equation"></i>${lines}`:
    type===5?`${lines}<i class="mini-figure table"></i>${lines}`:`${lines}<i class="mini-figure"></i><i class="mini-caption"></i>${lines}`
  if(page===1)body='<i class="mini-figure map"></i><i class="mini-title short"></i><i class="mini-line med"></i>'
  if(page===4)body='<i class="mini-line"></i><i class="mini-line med"></i><i class="mini-line short"></i><i class="mini-line"></i><i class="mini-line med"></i><i class="mini-line short"></i><i class="mini-line"></i>'
  return `<button class="page-card ${page===currentPage?'active':''}" data-page="${page}" aria-label="Abrir página ${page}: ${title}"><span class="mini-page"><i class="mini-head"></i><i class="mini-title ${page%2?'':'short'}"></i>${body}</span><span class="page-label">${String(page).padStart(2,'0')} · ${title}</span></button>`
}
function setPage(page){
  currentPage=Number(page)
  document.querySelectorAll('[data-page]').forEach(el=>el.classList.toggle('active',Number(el.dataset.page)===currentPage))
  $('footer button').textContent=`Página ${currentPage} de 42`
  $('.running span').textContent=`Oceanografia　 /　 ${currentPage}`
  const title=titleForPage(currentPage)
  $('article h1').textContent=title
  $('.chapter').textContent=currentPage<5?'TRABALHO DE CONCLUSÃO':`Capítulo ${currentPage<9?'01':currentPage<13?'02':currentPage<24?'03':currentPage<34?'04':'05'}`
  if(currentPage!==15){
    const copy={
      'Atlas do litoral brasileiro':'Trabalho de conclusão de curso · Oceanografia · Universidade Federal de Pernambuco',
      'Resumo':'Este trabalho analisa a dinâmica costeira e os processos que transformam o litoral brasileiro. A investigação combina observações de campo, cartas náuticas e dados de ondas.',
      'Sumário':'Apresentação　········································　03\nIntrodução　············································　05\nÁrea de estudo　······································　09\nDinâmica das ondas　································　13',
      'Introdução':'A zona costeira reúne processos físicos que atuam em diferentes escalas de tempo. Ventos, marés e variações do relevo submarino influenciam a forma como a energia das ondas alcança a praia.',
      'Área de estudo':'O trecho analisado está situado no litoral de Pernambuco, entre recifes costeiros e praias abertas ao Atlântico. A batimetria local controla a propagação das ondas antes da chegada à linha de costa.',
      'Dinâmica das ondas':'Ao se aproximar da costa, a onda começa a sentir o fundo. A diminuição da profundidade reduz sua velocidade e encurta a distância entre as cristas. A frente de onda se curva ao longo dos bancos de areia.',
      'Transporte de sedimentos':'A movimentação dos sedimentos responde à direção de chegada das ondas e às correntes junto à costa. O balanço entre erosão e deposição muda de uma estação para outra.',
      'Considerações finais':'Os resultados indicam que a forma do fundo e a orientação da costa organizam a distribuição da energia das ondas. Essas relações ajudam a interpretar as mudanças observadas na praia.',
      'Referências':'ALMEIDA, L. R. Processos costeiros no Nordeste brasileiro. Recife: Editora Maré, 2022.\n\nSILVA, M. P.; COSTA, R. A. Morfodinâmica de praias tropicais. Revista Brasileira de Oceanografia, v. 18, n. 2, p. 44–61, 2021.',
      'Apêndice A':'Dados complementares de campo\n\nAs medições foram realizadas em intervalos regulares ao longo do perfil praial. As cotas e observações foram reunidas para consulta e conferência.'
    }
    const paragraphs=$('article').querySelectorAll('p')
    paragraphs[0].textContent=copy[title]||copy['Dinâmica das ondas']
    paragraphs[1].textContent=currentPage<9?'A organização deste trabalho apresenta o contexto, os objetivos e os procedimentos adotados para compreender as mudanças na linha de costa.':copy['Transporte de sedimentos']
    $('article figure').hidden=![4,10,15,21,28,35,41].includes(currentPage)
    $('article h3').textContent=currentPage===15?'3.1　Refração':`${currentPage<9?'1':currentPage<13?'2':currentPage<24?'3':currentPage<34?'4':'5'}.${currentPage%4+1}　${currentPage%2?'Observações':'Análise dos dados'}`
  } else {
    $('article p').textContent='Ao se aproximar da costa, a onda começa a sentir o fundo. A diminuição da profundidade reduz sua velocidade e encurta a distância entre as cristas. A frente de onda se curva ao longo dos bancos de areia, acompanhando o relevo submerso.'
    $('article figure').hidden=false
    $('article h3').textContent='3.1　Refração'
  }
}
function tree(){
  const children=[['Contexto','Objetivos'],['Localização','Batimetria'],['Refração','Difração','Arrebentação'],['Deriva litorânea'],['Síntese']]
  return '<small>Pré-textuais</small><div class="tree">'+entry('Capa',1)+entry('Resumo',3)+entry('Sumário',4)+'<small>Capítulos</small>'+
    sections.map((title,i)=>`<details ${i===2?'open':''}><summary>${i+1}　${title}</summary><div>${children[i].map((c,j)=>entry(`${i+1}.${j+1}　${c}`,[5,9,15,24,34][i]+3*j,true)).join('')}</div></details>`).join('')+
    '<small>Pós-textuais</small>'+entry('Referências',38)+entry('Apêndice A',41)+'</div><div class="add">'+btn('Adicionar bloco','file-earmark-plus')+'</div>'
}
function blockList(){
  const blocks=[['Título','Dinâmica das ondas',15],['Parágrafo','A onda começa a sentir o fundo…',15],['Figura','Formação da crista',15],['Subtítulo','3.1　Refração',15],['Parágrafo','A porção que alcança primeiro águas rasas…',16],['Equação','Velocidade de propagação',18],['Tabela','Altura significativa das ondas',21]]
  return '<small>Blocos do documento</small><div class="tree">'+blocks.map(([type,label,page])=>`<button data-page="${page}">${icon(({Título:'type-h1',Parágrafo:'text-paragraph',Figura:'image',Subtítulo:'type-h2',Equação:'calculator',Tabela:'table'})[type])}<span>${label}</span><span class="num push">${type}</span></button>`).join('')+'</div>'
}
function figureList(){
  return '<small>Figuras e tabelas</small><div class="tree">'+[['Figura 2.1','Mapa batimétrico',10],['Figura 3.1','Formação da crista',15],['Figura 3.2','Perfis de onda',18],['Tabela 3.1','Altura significativa',21],['Figura 4.1','Deriva litorânea',28]].map(([kind,label,page])=>`<button data-page="${page}">${icon(kind==='Tabela 3.1'?'table':'image')}<span>${kind}　${label}</span><span class="num push">${page}</span></button>`).join('')+'</div>'
}
function pageGallery(){
  return '<div class="page-summary"><strong>42 páginas</strong><span>·</span><span>prévia do documento</span></div><div class="page-grid">'+Array.from({length:42},(_,i)=>pageThumb(i+1)).join('')+'</div>'
}
function structureContent(){
  if(structureMode==='Sumário')return tree()
  if(structureMode==='Blocos')return blockList()
  if(structureMode==='Figuras')return figureList()
  return pageGallery()
}
function side(name){
  panel=name
  $('#rail').innerHTML=Object.entries(structureModes).map(([label,symbol])=>`<button title="${label}" aria-label="${label}" data-mode="${label}" class="${name==='Estrutura'&&structureMode===label?'active':''}">${icon(symbol)}</button>`).join('')+'<span class="rail-sep"></span>'+Object.entries(panels).map(([p,i])=>(p==='Aparência'?'<div style="margin-top:auto"></div>':'')+btn(p,i,'',p===name)).join('')
  const aside=$('aside')
  aside.hidden=!name
  if(!name)return
  let body=''
  switch(name){
    case 'Estrutura':body=structureContent();break
    case 'Buscar':body='<input placeholder="Buscar no atlas…" aria-label="Busca"><div class="tree">'+sections.map((s,i)=>entry(s,[5,9,15,24,34][i])).join('')+'</div>';break
    case 'Inspetor':body='<small>Bloco selecionado</small>'+select(['Parágrafo','Título','Legenda'])+'<small>Alinhamento</small>'+select(['Justificado','À esquerda','Centralizado'])+'<small>Entrelinhas</small>'+select(['1,5 linha','Simples','Duplo'])+'<small>Recuo</small><input value="1,25 cm">';break
    case 'Aparência':body='<small>Mesa de trabalho</small><div class="row">'+['Padrão','Sálvia','Grafite'].map(c=>btn(c,null,c,c===background)).join('')+'</div><small>Fundos · prévias</small><div class="gallery">'+Object.entries(scenes).map(([key,n])=>btn(n,null,`<img alt="" src="./src/ui/ambientes/previas/${key}.webp">${n}`,background===n)).join('')+'</div>';break
  }
  aside.innerHTML='<h2 class="row">'+(name==='Estrutura'?structureMode:name)+'<span class="push"></span>'+btn('Fechar',null,'×')+'</h2>'+body
  aside.scrollTop=0
  if(name==='Buscar'){
    $('aside input').focus()
    $('aside input').oninput=e=>document.querySelectorAll('.tree button').forEach(b=>b.hidden=!b.textContent.toLowerCase().includes(e.target.value.toLowerCase()))
  }
  if(name==='Estrutura'&&structureMode==='Páginas')$('aside .page-card.active')?.scrollIntoView({block:'center'})
}
const dialog=$('dialog')
function theme(name,description,header,ink,blue,accent,surface,rail,canvas,selection,line){
  return {name,description,swatches:[header,accent,canvas],vars:{
    header,'header-ink':ink,blue,accent,surface,rail,canvas,selection,line,
    'selection-border':selection,hover:'color-mix(in srgb, '+blue+' 8%, transparent)',muted:'#596574'
  }}
}
const palettes={
  pdf:theme('PDF · Acrobat','Barras brancas e mesa cinza','#ffffff','#242424','#1456cc','#d52b22','#ffffff','#fafafa','#e6e6e6','#e5efff','#dedede'),
  docs:theme('Google Docs','Controles arredondados em azul suave','#f8fafd','#202124','#0b57d0','#1967d2','#f8fafd','#edf2fa','#f8fafd','#d3e3fd','#d9dfe8'),
  word:theme('Word','Faixa azul e ferramentas agrupadas','#185abd','#ffffff','#174d99','#185abd','#f3f5f8','#e9eef5','#e2e5ea','#dceaff','#d5dbe4')
}
function applyPalette(key,save=true){
  const palette=palettes[key]
  if(!palette)return
  for(const [name,value] of Object.entries(palette.vars))document.body.style.setProperty('--'+name,value)
  document.body.dataset.theme=key
  if(save)try{localStorage.setItem('mockup-interface-palette',key)}catch{}
}
function choosePalette(){
  dialog.classList.add("chooser")
  dialog.innerHTML='<h2 class="row">Estilo da interface<span class="push"></span>'+btn('Fechar janela',null,'×')+'</h2><div class="theme-options">'+Object.entries(palettes).map(([key,palette])=>`<button class="theme-option" aria-pressed="${key===document.body.dataset.theme}" data-theme="${key}"><span><strong>${palette.name}</strong><span class="theme-description">${palette.description}</span></span><span class="theme-swatches" aria-hidden="true">${palette.swatches.map(color=>`<i style="background:${color}"></i>`).join('')}</span></button>`).join('')+'</div>'
  dialog.show()
  dialog.querySelector('[aria-pressed=true]').focus()
}
dialog.addEventListener('close',()=>dialog.classList.remove('chooser'))
document.addEventListener('click',e=>{
  if(dialog.open && dialog.classList.contains('chooser') && !dialog.contains(e.target)){
    dialog.close()
    dialog.classList.remove('chooser')
    if(e.target.closest('[data-do="Cores"]'))e.stopPropagation()
  }
},true)
document.addEventListener('keydown',e=>{
  if(e.key==='Escape' && dialog.open && dialog.classList.contains('chooser')){
    e.stopImmediatePropagation()
    dialog.close()
  }
})
let initial='pdf'
try{
  const saved=localStorage.getItem('mockup-interface-palette')
  if(Object.hasOwn(palettes,saved))initial=saved
}catch{}
applyPalette(initial,false)
function popup(name){
  const choices={Exportar:'PDF:file-text;LaTeX:file-code;Word:file', 'Adicionar bloco':tabs.Inserir,Tipografia:'Latin Modern:type;Hanken Grotesk:type;Georgia:type'}
  dialog.innerHTML='<h2 class="row">'+name+'<span class="push"></span>'+btn('Fechar janela',null,'×')+'</h2>'+
    (choices[name]?commands(choices[name]):'<p>Prévia da ferramenta no Atlas do litoral. O documento de exemplo permanece intacto.</p>'+btn('Fechar janela',null,'Voltar ao atlas'))
  if(!dialog.open)dialog.showModal()
}
function scale(n){
  zoom=Math.min(160,Math.max(60,n))
  $('#sheet').style.zoom=zoom/100
  $('#zoom').textContent=zoom+'%'
}
document.querySelectorAll('[data-icon]').forEach(b=>b.prepend(document.createRange().createContextualFragment(icon(b.dataset.icon))))
document.addEventListener('click',e=>{
  const b=e.target.closest('button')
  if(!b)return
  const action=b.dataset.do
  if(b.dataset.theme){applyPalette(b.dataset.theme)
    dialog.querySelectorAll('[data-theme]').forEach(option=>option.setAttribute('aria-pressed',option===b))
    return}
  if(b.dataset.mode){
    const same=panel==='Estrutura'&&structureMode===b.dataset.mode
    if(same){side('');return}
    structureMode=b.dataset.mode;side('Estrutura');return
  }
  if(b.dataset.page){
    setPage(b.dataset.page)
    $('#scroll').scrollTop=0
    if(innerWidth<=850)side('')
    return
  }
  if(action==='Fechar janela')return dialog.close()
  if(action==='Cores')return choosePalette()
  if(['Latin Modern','Georgia','Hanken Grotesk'].includes(action)){
    $('article').style.fontFamily=action==='Latin Modern'?'Roman':action==='Georgia'?'Georgia':'Hanken'
    return dialog.close()
  }
  if(b.closest('#rail'))return side(panel===action?'':action)
  if(action in tabs){
    ribbon(action)
    if(action==='Aparência')side(action)
    return
  }
  if(action in panels)return side(action)
  if(action==='Estrutura'||action==='Páginas'||action==='Elementos'){
    structureMode=action==='Páginas'?'Páginas':action==='Elementos'?'Figuras':'Sumário'
    return side('Estrutura')
  }
  if(action==='Fundos')return side('Aparência')
  const key=Object.keys(scenes).find(k=>scenes[k]===action)
  if(key||['Padrão','Sálvia','Grafite'].includes(action)){
    background=action
    $('#desk').style.background=key?`center / cover url("./src/ui/ambientes/previas/${key}.webp")`:({Sálvia:'#9eaea2',Grafite:'#333d39'})[action]||''
    document.querySelectorAll('aside button').forEach(el=>el.classList.toggle('active',el===b))
    return
  }
  const note=$('#note')
  switch(action){
    case 'Fechar':return side('')
    case 'Foco':{
      const focus=document.body.classList.toggle('focus')
      side(focus||innerWidth<=850?'':'Estrutura')
      return
    }
    case 'Ampliar':return scale(zoom+10)
    case 'Reduzir':return scale(zoom-10)
    case 'Restaurar':return scale(100)
    case 'Resolver':note.hidden=true;$('mark').style.background='transparent';$('header [data-do="Comentários"]').innerHTML=icon('chat-text')+'0';return
    case 'Comentários':case 'Comentar':
      note.hidden=action==='Comentários'&&!note.hidden&&innerWidth>1180
      if(!note.hidden)note.scrollIntoView({block:'nearest'})
      return
    case 'Responder':
      b.parentNode.insertAdjacentHTML('beforebegin','<input aria-label="Resposta" placeholder="Escreva aqui…">')
      b.textContent='Enviar';b.dataset.do='Enviar';$('#note input').focus();return
    case 'Enviar':{
      const input=$('#note input')
      if(!input.value.trim())return
      const p=document.createElement('p')
      p.textContent='ML · '+input.value
      input.replaceWith(p);b.textContent=b.dataset.do='Responder';return
    }
    case 'Negrito':case 'Itálico':case 'Sublinhado':case 'Justificar':case 'Lista':case 'Numeração':b.classList.toggle('active');return
    default:popup(action)
  }
})
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!dialog.open){document.body.classList.remove('focus');side('')}})
ribbon('Início')
side(innerWidth>850?'Estrutura':'')

// Gravura em camadas, com hachuras que seguem a curvatura da onda.
function engrave(){
  let seed=47
  const random=()=> (seed=seed*16807%2147483647)/2147483647
  let svg=''
  const path=(d,fill='none',stroke='none',width=1)=>svg+=`<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${width}"/>`
  const dot=(x,y,r,c)=>svg+=`<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`
  const ink='#144c50', sea='#39827f', cream='#fcf6e3'
  dot(462,89,55,'#e16b41')
  for(let i=0;i<50;i++){
    const y=i*3+2
    path(`M0 ${y}H600`,'none',y<70?'#cebea2':cream,.35+i/65)
  }
  for(let i=0;i<4;i++){
    const x=300+random()*92,y=28+random()*40
    path(`M${x} ${y}q6 -2 10 4q4 -8 13 -7q-10 1 -13 10z`,ink)
  }
  path('M350 155L403 146L434 140L466 145L491 129L513 123L538 94L547 90L556 98L574 112L600 115V161Z','#76988a')
  path('M425 158L500 142L527 137L550 120L573 126L600 97V160Z',ink)
  path('M0 151H600V263H0Z',sea)
  for(let i=0;i<270;i++)path(`M${random()*600} ${152+random()*110}h${3+random()*70}`,'none',random()<.5?cream:ink,random()*1.7)
  path('M-5 157C138 159 147 16 255 50Q285 58 303 93C221 60 239 256 607 188V270H-5Z',ink)
  for(let i=0;i<80;i++){
    const t=i/80,y=159+112*t
    path(`M-2 ${y}C${153+100*t} ${y-10} ${134+92*t} ${-9+250*t} ${285-44*t} ${73+193*t}`,'none',i%5===0?cream:i%3?sea:'#8bc1ae',.5+random()*1.7)
  }
  path('M259 82C237 169 390 237 603 187V267H310Q186 152 259 82Z',ink)
  for(let i=0;i<37;i++){
    const t=i/37
    path(`M${258-24*Math.sin(t*3)} ${87+110*t}Q${271+30*t} ${238+55*t} 605 ${190+90*t}`,'none',i%4?sea:cream,.6+random()*1.5)
  }
  for(let j=0;j<2;j++){
    for(let i=0;i<620;i++){
      const t=random(),x=j?260+t*350:65+249*t
      const y=j?99+105*(1-Math.exp(-7*t))+9*Math.sin(10*t):139-97*Math.exp(-(((t-.69)*2.55)**2))
      const size=2+6*t
      dot(x,y+(random()-.5)*size*4,random()*size,cream)
      dot(x+random()*16,y-random()*32,random()*1.7,cream)
      if(i%4===0)dot(x,y+random()*20,random()*1.6,sea)
    }
  }
  // Lábio da onda projetado sobre a face escura.
  path('M213 55Q279 23 309 101Q283 70 253 88L226 104Q260 67 213 55',ink)
  for(let i=0;i<13;i++){
    path(`M211 ${51+i*2}Q274 ${32+i*2.3} 303 ${96+i*.4}`,'none',i%3?sea:cream,1.2)
  }
  for(let i=0;i<200;i++){
    const t=random()
    dot(210+t*104,49-13*Math.sin(t*3.14)+56*t**3+random()*14-7,random()*5,cream)
  }
  for(let i=0;i<16;i++)path(`M-2 ${236+i*2}q66 -28 159 13t194 6`,'none',i%2?ink:cream,1.6)
  svg+='<filter id="grain"><feTurbulence baseFrequency=".6" numOctaves="3" stitchTiles="stitch"/></filter><rect width="600" height="263" filter="url(#grain)" opacity=".19"/>'
  $('#sea').innerHTML=svg
}
engrave()
