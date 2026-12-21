import { escolherModeloDaFolha } from './galeria-modelos-folha.ts';
import { blocks } from '../blocks/registry.ts';
import { MINIMO_DE_EVENTOS, serializarEventos } from '../blocks/linha-do-tempo.mts';
import { novaFiguraComposta } from '../blocks/figura-composta.mts';
import { novaLinhaPrancha } from '../blocks/prancha.mts';
import { esc } from '../esc.ts';
import { vistaReferencia, enviarReferencia } from './foco-inserir-referencias.ts';

interface Vista { title: string; body: string; back?: string; }
export interface OpcoesInserirFoco {
  aoAdicionar(tipo: string, dados: Record<string, unknown>): void;
  guardarImagem?: (arquivo: File | Blob) => Promise<string | null>;
}
const insIcon = (d: string): string => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const insIcons: Record<string, string> ={
 capitulo:'<path d="M5 4h10l4 4v12H5z"/><path d="M9 11h6M9 15h4"/>',secao:'<path d="M6 6h12M6 12h8M6 18h5"/>',
 paragrafo:'<path d="M5 6h14M5 10h14M5 14h14M5 18h9"/>',lista:'<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="5" cy="6" r="1"/><circle cx="5" cy="12" r="1"/><circle cx="5" cy="18" r="1"/>',
 citacao:'<path d="M7 7h4v4c0 3-1.5 5-4 6M14 7h4v4c0 3-1.5 5-4 6"/>',equacao:'<path d="M19 6V4H5l8 8-8 8h14v-2"/>',
 figura:'<path d="M4 5.5h16v13H4z"/><path d="m4 15 4.5-4.5 4 4 2.5-2.5 5 5"/><path d="M8.5 9.5h.01"/>',tabela:'<path d="M4 5h16v14H4zM4 10h16M4 15h16M10 5v14"/>',
 codigo:'<path d="m9 8-4 4 4 4M15 8l4 4-4 4"/>',referencia:'<path d="M12 6.5C9.9 5 7.5 4.5 4.5 4.5v13c3 0 5.4.5 7.5 2 2.1-1.5 4.5-2 7.5-2v-13c-3 0-5.4.5-7.5 2z"/><path d="M12 6.5v13"/>'
};
Object.assign(insIcons, {
 pretextuais: '<path d="M8 3h12v15H8zM4 7v14h12M11 7h6M11 11h6M11 15h3"/>',
 cientifico: '<path d="M9 3h6M10 3v7l-6 9a1 1 0 0 0 1 2h14a1 1 0 0 0 1-2l-6-9V3M7 15h10"/>',
 cronograma: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4M17 3v4M3 10h18M6 14h6M12 18h6"/>',
 prancha: '<rect x="3" y="4" width="18" height="16" rx="1"/><path d="M12 4v16M3 12h18"/>',
 folha: '<rect x="4" y="3" width="16" height="18" rx="1"/><path d="M8 7h8M8 11h4M8 15h8M8 18h6"/>',
 'nota-lateral': '<path d="M4 5h10v14H4zM18 7h3M18 11h3M18 15h3M7 9h4M7 13h4"/>',
 'linha-do-tempo': '<path d="M3 12h18M6 9v6M12 6v12M18 9v6"/><circle cx="6" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="18" cy="12" r="1.5"/>',
 indice: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
 'objeto-3d': '<path d="m12 3 9 5v8l-9 5-9-5V8zM3 8l9 5 9-5M12 13v8"/>',
 apendice: '<path d="M5 3h10l4 4v14H5zM15 3v4h4M8 13h8M12 9v8"/>',
 anexo: '<path d="M5 3h10l4 4v14H5zM15 3v4h4M9 16l5-5a2 2 0 0 0-3-3l-4 4a3 3 0 0 0 4 4l4-4"/>',
});

Object.assign(insIcons, {
 questao: '<circle cx="6" cy="7" r="2"/><circle cx="6" cy="15" r="2"/><path d="M11 7h9M11 15h9"/>',
 'espaco-resposta': '<path d="M4 10h9M4 15h12M4 20h16M16 4l3 3m-6 3 6-6 2 2-6 6-3 1z"/>',
 'diagrama-cuda': '<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 3v3M15 3v3M9 18v3M15 18v3M3 9h3M3 15h3M18 9h3M18 15h3M10 10h4v4h-4z"/>',
 exercicio: '<rect x="5" y="5" width="14" height="16" rx="2"/><path d="M9 5V3h6v2M8 11l1.5 1.5L12 10M14 11h2M8 17h8"/>',
});

/** Desenho da paleta de inserção. O ribbon tem conjunto próprio, em `ribbon-icones.mts`. */
export function iconeDoBlocoInserir(tipo: string): string {
 const chave = tipo.startsWith('pretextuais-') ? 'pretextuais'
   : tipo.startsWith('exercicio-') ? 'exercicio'
   : /^sub(?:sub)*secao$/.test(tipo) ? 'secao' : tipo;
 return insIcons[chave] ?? insIcons.paragrafo;
}

/** Aparência compartilhada por todos os itens da paleta de inserção. */
export function conteudoDoItemInserir(tipo: string, rotulo: string, descricao: string, submenu = false): string {
 const icone = iconeDoBlocoInserir(tipo);
 return `${insIcon(icone)}<span><strong>${esc(rotulo)}</strong><small>${esc(descricao)}</small></span>${submenu ? '<span class="insert-chevron" aria-hidden="true">›</span>' : ''}`;
}

export const catalogoInserirFoco: Array<{cat:string;items:Array<{id:string;label:string;desc:string;sub?:boolean}>}> =[
 {cat:'Abertura',items:[{id:'capitulo',label:'Capítulo',desc:'Abre um capítulo do trabalho'}]},
 {cat:'Texto principal',items:[
  {id:'secao',label:'Seção',desc:'Seção, subseção e níveis seguintes',sub:true},
  {id:'paragrafo',label:'Parágrafo',desc:'Texto corrido do trabalho'},
  {id:'lista',label:'Lista',desc:'Com marcadores, numerada ou alfabética',sub:true},
  {id:'citacao',label:'Citação longa',desc:'Mais de três linhas, com recuo'},
  {id:'equacao',label:'Equação',desc:'Expressão matemática em LaTeX'}]},
 {cat:'Figuras, tabelas e código',items:[
  {id:'figura',label:'Figura',desc:'Do computador, por URL, TikZ ou composta',sub:true},
  {id:'linha-do-tempo',label:'Linha do tempo',desc:'Eventos em sequência, com datas ou marcos'},
  {id:'tabela',label:'Tabela',desc:'Escolha linhas e colunas iniciais',sub:true},
  {id:'codigo',label:'Código',desc:'Código-fonte com linguagem'}]},
 {cat:'Referências',items:[{id:'referencia',label:'Referência',desc:'Por DOI, BibTeX ou preenchendo os campos',sub:true}]}
];

const opt=(action:string,label:string,desc='')=>`<button type="button" class="fly-opt" data-fly="${action}"><span><strong>${label}</strong>${desc?`<small>${desc}</small>`:''}</span></button>`;
/**
 * O formulário do Foco (rótulo + data por linha) -> o campo `eventos` do bloco,
 * uma linha por evento: "Rótulo | data". Quem decide o desenho é o bloco.
 */
function eventosDaLinhaDoTempo(entradas: Array<{ rotulo: string; data: string }>): string {
  const eventos = entradas.map((entrada, indice) => {
    const rotulo = entrada.rotulo.trim();
    const data = entrada.data.trim();
    if (!rotulo) throw new Error(`Informe o nome do evento ${indice + 1}.`);
    return { rotulo, data, marco: false };
  });
  if (eventos.length < MINIMO_DE_EVENTOS || eventos.length > 6) {
    throw new Error(`A linha do tempo precisa ter de ${MINIMO_DE_EVENTOS} a 6 eventos `
      + '(depois você acrescenta mais na folha).');
  }
  return serializarEventos(eventos);
}

const views: Record<string, () => Vista> = {
 secao:()=>({title:'Seção',body:[1,2,3,4].map(n=>opt(`do:secao:${n}`,['Seção','Subseção','Subsubseção','Subsubsubseção'][n-1],['1.º nível · ex.: 1.3','2.º nível · ex.: 1.3.1','3.º nível · ex.: 1.3.1.1','4.º nível (5.º da NBR 6024)'][n-1])).join('')}),
 lista:()=>({title:'Lista',body:opt('do:lista:ul','Com marcadores','• item')+opt('do:lista:ol','Numerada','1. item')+opt('do:lista:a','Alfabética','a) item')}),
 figura:()=>({title:'Figura',body:opt('do:figura:arquivo','Do computador','PNG, JPEG, WebP ou SVG')+opt('view:figura-url','Por URL','Endereço de uma imagem na internet')+opt('view:figura-tikz','TikZ','Desenho escrito em LaTeX')+opt('view:figura-composta','Figura com subfiguras','Duas ou mais imagens, equações ou gráficos em (a), (b)…')}),
 'figura-url':()=>({title:'Figura por URL',back:'figura',body:`<form class="fly-form" data-form="figura-url"><label>Endereço da imagem<input type="url" required placeholder="https://…/imagem.png"></label><div class="fly-actions"><button class="primary" type="submit">Inserir figura</button></div></form>`}),
 'figura-tikz':()=>({title:'Figura TikZ',back:'figura',body:`<form class="fly-form" data-form="figura-tikz"><label>Código TikZ<textarea rows="6" required spellcheck="false">\\begin{tikzpicture}\n  \\draw[thick] (0,0) -- (3,0) -- (1.5,2) -- cycle;\n  \\node at (1.5,0.7) {área};\n\\end{tikzpicture}</textarea></label><p class="fly-hint">O desenho será compilado e salvo como imagem no projeto.</p><div class="fly-actions"><button class="primary" type="submit">Inserir figura</button></div></form>`}),
 'figura-linha-do-tempo':()=>({title:'Criar linha do tempo',body:`<form class="fly-form fly-timeline-form" data-form="figura-linha-do-tempo"><p class="fly-hint">Adicione os eventos na ordem em que devem aparecer.</p><div class="fly-timeline-head" aria-hidden="true"><span>Evento</span><span>Data ou marco</span><span></span></div><div class="fly-timeline-rows" data-timeline-rows>${[['Início','2024'],['Protótipo','2025'],['Entrega','2026']].map(([evento,data],indice)=>`<div class="fly-timeline-row" data-evento-linha role="group" aria-label="Evento ${indice+1}"><input data-evento-nome required maxlength="60" aria-label="Nome do evento ${indice+1}" value="${evento}"><input data-evento-data maxlength="32" aria-label="Data ou marco do evento ${indice+1}" value="${data}"><button type="button" data-timeline-remover aria-label="Remover evento ${indice+1}" title="Remover evento"${indice<2?' disabled':''}>×</button></div>`).join('')}</div><div class="fly-timeline-actions"><button type="button" class="fly-secondary" data-timeline-add>+ Adicionar evento</button><button class="primary" type="submit">Inserir linha do tempo</button></div></form>`}),
 'figura-composta':()=>({title:'Figura composta',back:'figura',body:`<p class="fly-hint">Escolha a disposição das subfiguras.</p><div class="fly-layouts">${([['1x2','2 lado a lado',2,1],['2x1','2 empilhadas',1,2],['1x3','3 lado a lado',3,1],['2x2','4 em grade',2,2]] as Array<[string,string,number,number]>).map(([id,l,c,r])=>`<button type="button" data-fly="do:figura:composta:${id}" aria-label="${l}"><span class="fly-layout" style="grid-template-columns:repeat(${c},1fr)">${Array.from({length:c*r},(_,i)=>`<i>${String.fromCharCode(97+i)}</i>`).join('')}</span><small>${l}</small></button>`).join('')}</div>`}),
 tabela:()=>({title:'Tabela',body:`<div class="fly-seg" role="radiogroup" aria-label="Tipo"><button type="button" role="radio" aria-checked="true" data-table-kind="tabela">Tabela</button><button type="button" role="radio" aria-checked="false" data-table-kind="quadro">Quadro</button></div><p class="fly-hint" data-table-hint>Tabela: dados numéricos (IBGE).</p><div class="fly-grid" role="grid" aria-label="Escolha linhas e colunas">${Array.from({length:8},(_,r)=>`<div role="row">${Array.from({length:8},(_,c)=>`<button type="button" role="gridcell" data-r="${r+1}" data-c="${c+1}" aria-label="${r+1} × ${c+1}"></button>`).join('')}</div>`).join('')}</div><p class="fly-size" aria-live="polite">Passe o mouse para escolher</p><div class="fly-divider"></div><form class="fly-form fly-inline" data-form="tabela"><label>Linhas<input type="number" min="1" max="50" value="3"></label><label>Colunas<input type="number" min="1" max="20" value="3"></label><button class="primary" type="submit">Inserir</button></form><label class="fly-check"><input type="checkbox" data-table-header checked> Primeira linha é cabeçalho</label>`}),

};
export const palavrasDaInsercao: Record<string,string> = {secao:'subseção subsubseção nível',lista:'marcadores numerada alfabética',figura:'imagem url tikz composta computador subfigura', 'linha-do-tempo':'timeline cronologia evento data marco',tabela:'quadro linhas colunas cabeçalho',referencia:'doi bibtex livro artigo site tese dissertação tcc norma bibliografia',equacao:'matemática latex',codigo:'programa linguagem'};

/** Catálogo e submenus do Foco ligados ao mesmo fluxo de inserção do editor. */
export function criarInserirFoco({aoAdicionar,guardarImagem}: OpcoesInserirFoco) {
  const flyout=document.createElement('div');
  flyout.className='insert-flyout foco-inserir-flyout';
  flyout.setAttribute('role','dialog');
  flyout.hidden=true;
  document.body.append(flyout);
  let ancora: HTMLButtonElement | null=null;
  let pilha: string[]=[];
  let paleta: HTMLElement | null=null;
  let tipoTabela='tabela';
  let versao=0;
  let ultimaBusca='';

  function fechar(focar=false) {
    versao++;
    flyout.hidden=true;
    delete flyout.dataset.ribbonMenu;
    delete flyout.dataset.menuLista;
    ancora?.setAttribute('aria-expanded','false');
    if (focar) ancora?.focus({preventScroll:true});
    ancora=null;pilha=[];
  }
  function posicionar() {
    if(flyout.hidden||!ancora) return;
    const r=ancora.getBoundingClientRect();
    const painel=paleta?.closest('.painel-esq')?.getBoundingClientRect();
    const mobile=window.matchMedia('(max-width: 680px)').matches;
    const largura=flyout.offsetWidth;
    const noRibbon=!!ancora.closest('#ribbon-editor');
    const lado=noRibbon?r.left:(painel?.right??r.right)+8;
    const esquerda=mobile?12:Math.max(12,Math.min(lado,innerWidth-largura-12));
    const topo=Math.max(12,Math.min(noRibbon?r.bottom+1:mobile?r.top:r.top-8,innerHeight-flyout.offsetHeight-12));
    flyout.style.left=`${esquerda}px`;
    flyout.style.top=`${topo}px`;
  }
  const VISTAS_DE_MENU = new Set(['secao', 'lista', 'figura', 'referencia']);
  function abrir(nome:string,push=true) {
    const ref=vistaReferencia(nome);
    const vista=ref?{title:ref.titulo,body:ref.html,back:ref.voltar}:views[nome]?.();
    if(!vista) return;
    versao++;
    if(push) pilha.push(nome);
    const noRibbon=!!ancora?.closest('#ribbon-editor');
    const menuSimples=noRibbon && !vista.back && VISTAS_DE_MENU.has(nome);
    const semCabecalho=noRibbon && !vista.back;
    flyout.dataset.ribbonMenu=noRibbon?'sim':'nao';
    flyout.dataset.menuLista=menuSimples?'sim':'nao';
    flyout.setAttribute('role',menuSimples?'menu':'dialog');
    flyout.setAttribute('aria-label',vista.title);
    flyout.classList.toggle('flyout-linha-do-tempo',nome==='figura-linha-do-tempo');
    const cabecalho=semCabecalho
      ? ''
      : `<div class="fly-head">${vista.back?'<button type="button" class="fly-back" data-fly="back" aria-label="Voltar">‹</button>':''}<strong>${esc(vista.title)}</strong><button type="button" class="fly-close" data-fly="close" aria-label="Fechar">×</button></div>`;
    flyout.innerHTML=`${cabecalho}<div class="fly-body">${vista.body}</div>`;
    flyout.hidden=false;
    if(nome==='tabela')tipoTabela='tabela';
    posicionar();
    // Em formulários foca o primeiro campo; em menus dropdown evita o anel azul forçado no clique do mouse.
    const campo=flyout.querySelector<HTMLElement>('.fly-body input, .fly-body textarea');
    if (campo) campo.focus({preventScroll:true});
    else if (!noRibbon) flyout.querySelector<HTMLElement>('.fly-body button')?.focus({preventScroll:true});
  }
  function adicionar(tipo:string,dados:Record<string,unknown>={}) {
    const def=(blocks as Record<string, {defaults: Record<string, unknown>}>)[tipo];
    if(!def) throw new Error(`Tipo de bloco indisponível: ${tipo}`);
    const base={...structuredClone(def.defaults),...dados};
    // A folha nasce já no modelo escolhido numa galeria (não num padrão que o usuário só descobre depois).
    if(tipo==='folha'&&dados.modelo===undefined){
      void escolherModeloDaFolha().then((modelo)=>{ if(modelo) aoAdicionar(tipo,{...base,modelo}); });
      return;
    }
    aoAdicionar(tipo,base);
  }
  function erro(mensagem:string) {
    let saida=flyout.querySelector<HTMLElement>('.fly-error');
    if(!saida){saida=document.createElement('p');saida.className='fly-error';saida.setAttribute('role','alert');flyout.querySelector('.fly-body')?.append(saida);}
    saida.textContent=mensagem;
  }
  function inserirTabela(linhas:number,colunas:number) {
    const cabecalho=flyout.querySelector<HTMLInputElement>('[data-table-header]')?.checked??true;
    const tipo=tipoTabela;
    fechar();
    adicionar('tabela',{tipoTabela:tipo,cabecalho,tabela:{linhas:Array.from({length:linhas},(_,r)=>Array.from({length:colunas},(_,c)=>cabecalho&&r===0?`Coluna ${c+1}`:''))}});
  }
  function atualizarAcoesLinhaDoTempo() {
    const quantidade=flyout.querySelectorAll('[data-evento-linha]').length;
    flyout.querySelectorAll<HTMLButtonElement>('[data-timeline-remover]').forEach((botao,indice)=>{
      botao.disabled=quantidade<=2;
      botao.setAttribute('aria-label',`Remover evento ${indice+1}`);
    });
    const adicionarEvento=flyout.querySelector<HTMLButtonElement>('[data-timeline-add]');
    if(adicionarEvento)adicionarEvento.disabled=quantidade>=6;
  }
  function pintar(r:number,c:number) {
    flyout.querySelectorAll<HTMLElement>('[data-r]').forEach(cell=>cell.classList.toggle('on',Number(cell.dataset.r)<=r&&Number(cell.dataset.c)<=c));
    const label=flyout.querySelector('.fly-size');if(label)label.textContent=`${r} ${r===1?'linha':'linhas'} × ${c} ${c===1?'coluna':'colunas'}`;
  }
  async function guardar(arquivo:File|Blob):Promise<string> {
    if(!guardarImagem)throw new Error('Não foi possível acessar o armazenamento de imagens.');
    const caminho=await guardarImagem(arquivo);
    if(!caminho)throw new Error('Não foi possível salvar a imagem.');
    return caminho;
  }
  const arquivo=document.createElement('input');arquivo.type='file';arquivo.accept='image/png,image/jpeg,image/webp,image/svg+xml';arquivo.hidden=true;document.body.append(arquivo);
  arquivo.addEventListener('change',()=>{
    const escolhido=arquivo.files?.[0];arquivo.value='';if(!escolhido)return;
    // Só cria o bloco depois que a imagem estiver guardada no projeto.
    void guardar(escolhido).then(imagem=>{fechar();adicionar('figura',{imagem});}).catch(e=>{
      if(flyout.hidden){flyout.innerHTML='<div class="fly-head"><strong>Figura</strong><button type="button" data-fly="close" aria-label="Fechar">×</button></div><div class="fly-body"></div>';flyout.hidden=false;flyout.setAttribute('aria-label','Erro ao inserir figura');flyout.style.left='74px';flyout.style.top='80px';}
      erro(e instanceof Error?e.message:String(e));
    });
  });
  function executar(tipo:string,opcao:string) {
    if(tipo==='secao'){fechar();adicionar(['secao','subsecao','subsubsecao','subsubsubsecao'][Number(opcao)-1]);}
    else if(tipo==='lista'){fechar();adicionar('lista',{marcada:opcao==='ul'?'sim':'nao',estiloNumeracao:opcao==='a'?'alfabetica':'numerica'});}
    else if(tipo==='figura'&&opcao==='arquivo'){arquivo.click();}
    else if(tipo==='figura'&&opcao.startsWith('composta:')){
      const layout=opcao.split(':')[1];
      const modelos:Record<string,string>={'1x2':'duas','2x1':'faixas','1x3':'grade-3x1','2x2':'grade-2x2'};
      const quantidade=layout==='2x2'?4:layout==='1x3'?3:2;
      fechar();adicionar('prancha',{...novaFiguraComposta(),modelo:modelos[layout],linhas:Array.from({length:quantidade},()=>novaLinhaPrancha('figura'))});
    }
  }
  flyout.addEventListener('click',e=>{
    const alvo=e.target instanceof Element?e.target:null;
    if(alvo?.closest('[data-timeline-add]')){
      const lista=flyout.querySelector<HTMLElement>('[data-timeline-rows]');
      const quantidade=lista?.querySelectorAll('[data-evento-linha]').length??0;
      if(!lista||quantidade>=6)return;
      const linha=document.createElement('div');linha.className='fly-timeline-row';linha.dataset.eventoLinha='';linha.setAttribute('role','group');linha.setAttribute('aria-label',`Evento ${quantidade+1}`);
      linha.innerHTML=`<input data-evento-nome required maxlength="60" aria-label="Nome do evento ${quantidade+1}"><input data-evento-data maxlength="32" aria-label="Data ou marco do evento ${quantidade+1}"><button type="button" data-timeline-remover aria-label="Remover evento ${quantidade+1}" title="Remover evento">×</button>`;
      lista.append(linha);atualizarAcoesLinhaDoTempo();linha.querySelector<HTMLInputElement>('[data-evento-nome]')?.focus();return;
    }
    if(alvo?.closest('[data-timeline-remover]')){alvo.closest('[data-evento-linha]')?.remove();atualizarAcoesLinhaDoTempo();return;}
    const tipo=alvo?.closest<HTMLElement>('[data-table-kind]');
    if(tipo){tipoTabela=tipo.dataset.tableKind??'tabela';flyout.querySelectorAll('[data-table-kind]').forEach(b=>b.setAttribute('aria-checked',String(b===tipo)));const dica=flyout.querySelector('[data-table-hint]');if(dica)dica.textContent=tipoTabela==='quadro'?'Quadro: informações textuais, com bordas fechadas.':'Tabela: dados numéricos (IBGE).';return;}
    const cell=alvo?.closest<HTMLElement>('[data-r]');if(cell){inserirTabela(Number(cell.dataset.r),Number(cell.dataset.c));return;}
    const acao=alvo?.closest<HTMLElement>('[data-fly]')?.dataset.fly;
    if(acao==='close')fechar(true);
    else if(acao==='back'){pilha.pop();abrir(pilha.at(-1)??'referencia',false);}
    else if(acao?.startsWith('view:'))abrir(acao.slice(5));
    else if(acao?.startsWith('do:')){const [,tipo,...opcoes]=acao.split(':');executar(tipo,opcoes.join(':'));}
  });
  for(const evento of ['pointerover','focusin'])flyout.addEventListener(evento,e=>{
    const cell=e.target instanceof Element?e.target.closest<HTMLElement>('[data-r]'):null;if(cell)pintar(Number(cell.dataset.r),Number(cell.dataset.c));
  });
  flyout.addEventListener('keydown',e=>{
    const cell=e.target instanceof Element?e.target.closest<HTMLElement>('[data-r]'):null;
    if(cell&&/^Arrow/.test(e.key)){e.preventDefault();const r=Number(cell.dataset.r)+(e.key==='ArrowDown'?1:e.key==='ArrowUp'?-1:0),c=Number(cell.dataset.c)+(e.key==='ArrowRight'?1:e.key==='ArrowLeft'?-1:0);flyout.querySelector<HTMLElement>(`[data-r="${Math.max(1,Math.min(8,r))}"][data-c="${Math.max(1,Math.min(8,c))}"]`)?.focus();return;}
    if((e.key==='ArrowDown'||e.key==='ArrowUp')&&flyout.dataset.menuLista==='sim'){
      const opcoes=[...flyout.querySelectorAll<HTMLButtonElement>('.fly-opt')];
      if(!opcoes.length)return;
      e.preventDefault();
      const atual=opcoes.indexOf(document.activeElement as HTMLButtonElement);
      const prox=atual<0?(e.key==='ArrowDown'?0:opcoes.length-1):(atual+(e.key==='ArrowDown'?1:-1)+opcoes.length)%opcoes.length;
      opcoes[prox]?.focus();
    }
  });
  flyout.addEventListener('submit',e=>{
    e.preventDefault();const form=e.target;if(!(form instanceof HTMLFormElement))return;
    const modo=form.dataset.form;
    if(modo==='tabela'){const valores=Array.from(form.querySelectorAll('input')).map(x=>Number(x.value));inserirTabela(Math.max(1,Math.min(50,valores[0])),Math.max(1,Math.min(20,valores[1])));return;}
    if(modo==='figura-linha-do-tempo'){
      try {
        const entradas=[...form.querySelectorAll<HTMLElement>('[data-evento-linha]')].map(linha=>({
          rotulo:linha.querySelector<HTMLInputElement>('[data-evento-nome]')?.value ?? '',
          data:linha.querySelector<HTMLInputElement>('[data-evento-data]')?.value ?? '',
        }));
        const eventos = eventosDaLinhaDoTempo(entradas);
        fechar();
        // O bloco é EDITÁVEL (barra na folha + inspetor); o TikZ do `.tex` sai
        // do mesmo modelo, então o PDF acompanha o que está na tela.
        adicionar('linha-do-tempo',{eventos});
      } catch (falha) { erro(falha instanceof Error ? falha.message : String(falha)); }
      return;
    }
    const atual=versao;
    const botao=form.querySelector<HTMLButtonElement>('[type="submit"]');if(botao?.disabled)return;if(botao)botao.disabled=true;
    void (async()=>{
      if(modo?.startsWith('ref-')){if(await enviarReferencia(form,dados=>adicionar('referencia',dados),
        e.submitter instanceof HTMLButtonElement && e.submitter.value === 'citar'
          ? chave => adicionar('paragrafo', { texto: '\\cite{' + chave + '}' })
          : undefined)&&atual===versao)fechar();return;}
      if(modo==='figura-url'){
        const url=form.querySelector('input')?.value.trim()??'';
        const resposta=await fetch(url,{signal:AbortSignal.timeout(30000)});
        if(!resposta.ok)throw new Error('Não foi possível baixar a imagem desse endereço.');
        const imagem=await guardar(await resposta.blob());if(atual!==versao)return;
        fechar();adicionar('figura',{imagem});
      }else if(modo==='figura-tikz'){
        const tikz=form.querySelector('textarea')?.value??'';
        const {compilarTikzParaPng}=await import('../tikz/editor.ts');
        const imagem=await guardar(await compilarTikzParaPng(tikz));if(atual!==versao)return;
        fechar();adicionar('figura',{imagem,tikz});
      }
    })().catch(e=>{if(atual===versao)erro(e instanceof Error?e.message:String(e));}).finally(()=>{if(botao?.isConnected)botao.disabled=false;});
  });
  document.addEventListener('pointerdown',e=>{
    if(!flyout.hidden&&e.target instanceof Node&&!flyout.contains(e.target)&&!ancora?.contains(e.target))fechar();
  });
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!flyout.hidden){e.preventDefault();e.stopPropagation();fechar(true);}});
  window.addEventListener('resize',posicionar);
  new ResizeObserver(posicionar).observe(flyout);
  new MutationObserver(()=>{if(document.documentElement.dataset.painelEsq==='recolhido'&&ancora?.closest('.painel-esq'))fechar();}).observe(document.documentElement,{attributes:true,attributeFilter:['data-painel-esq']});
  let observador: MutationObserver|null=null;
  function filtrar() {
    if(!paleta)return;
    const termo=ultimaBusca.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR');
    paleta.querySelectorAll<HTMLButtonElement>('.insert-item').forEach(b=>{
      const texto=(b.textContent+' '+(palavrasDaInsercao[b.dataset.tipo??'']??'')).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR');b.hidden=!!termo&&!texto.includes(termo);
    });
    paleta.querySelectorAll<HTMLElement>('.insert-cat').forEach(cat=>{
      let n=cat.nextElementSibling,visivel=false;while(n&&!n.classList.contains('insert-cat')){if(!n.hasAttribute('hidden'))visivel=true;n=n.nextElementSibling;}cat.hidden=!visivel;
    });
    const vazio=paleta.querySelector<HTMLElement>('.insert-empty');if(vazio)vazio.hidden=!!paleta.querySelector('.insert-item:not([hidden])');
  }
  function acionar(tipo:string,botao:HTMLButtonElement):boolean {
    const item=catalogoInserirFoco.flatMap(c=>c.items).find(it=>it.id===tipo);
    if(!item)return false;
    if(item.id==='linha-do-tempo'){
      if(ancora===botao){fechar(true);return true;}
      fechar();ancora=botao;botao.setAttribute('aria-expanded','true');abrir('figura-linha-do-tempo');return true;
    }
    if(!item.sub){fechar();adicionar(item.id);return true;}
    if(ancora===botao){fechar(true);return true;}
    fechar();ancora=botao;botao.setAttribute('aria-expanded','true');abrir(item.id);return true;
  }
  return {
    acionar,
    fechar,
    atualizarBusca: filtrar,
    desenhar(el:HTMLElement):Set<string> {
      fechar();paleta=el;el.classList.add('foco-inserir');
      const buscador=document.createElement('label');buscador.className='insert-search';
      buscador.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="6"/><path d="m15 15 5 5"/></svg><input type="search" id="insert-filter" placeholder="Buscar tipo de bloco" aria-label="Buscar tipo de bloco">';
      const input=buscador.querySelector('input')!;input.value=ultimaBusca;input.addEventListener('input',()=>{ultimaBusca=input.value;fechar();filtrar();});
      const cats=document.createElement('div');cats.className='insert-cats';
      cats.innerHTML=catalogoInserirFoco.map(cat=>`<p class="insert-cat">${cat.cat}</p>${cat.items.map(it=>`<button type="button" class="insert-item" data-tipo="${it.id}"${it.sub?' aria-haspopup="dialog" aria-expanded="false"':''}>${conteudoDoItemInserir(it.id,it.label,it.desc,it.sub)}</button>`).join('')}`).join('');
      const vazio=document.createElement('p');vazio.className='insert-empty';vazio.textContent='Nenhum bloco encontrado.';vazio.setAttribute('role','status');vazio.hidden=true;
      el.append(buscador,cats,vazio);
      cats.addEventListener('click',e=>{
        const b=e.target instanceof Element?e.target.closest<HTMLButtonElement>('.insert-item'):null;if(!b)return;
        acionar(b.dataset.tipo??'',b);
      });
      observador?.disconnect();
      const painel=el.closest('[role="tabpanel"]');
      if(painel){observador=new MutationObserver(()=>{if(painel.hasAttribute('hidden')&&ancora&&painel.contains(ancora))fechar();});observador.observe(painel,{attributes:true,attributeFilter:['hidden']});}
      filtrar();
      return new Set([...catalogoInserirFoco.flatMap(c=>c.items.map(it=>it.id)),'subsecao','subsubsecao','subsubsubsecao']);
    }
  };
}
