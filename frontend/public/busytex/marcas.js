/**
 * Identidade das fórmulas: acha cada uma no fonte e diz ao TeX onde pôr a marca dela.
 *
 * A marca é um caractere privado ativo que o Lua insere na linha só na memória do motor. Ele grava um
 * atributo e não cria nó, então a composição não muda; e, por ser um token, atravessa argumentos,
 * macros e os arquivos de sumário. Cada letra impressa sabe assim de que fórmula veio, mesmo quando o
 * SyncTeX só informa a linha em que o argumento fecha (legendas).
 *
 * Posições em UTF-16, as mesmas do editor de código. `de`/`ate` delimitam o interior, sem `$` nem `\begin`.
 */
const LITERAIS_MT='verbatim verbatim* Verbatim BVerbatim LVerbatim lstlisting minted comment filecontents filecontents* tikzpicture pgfpicture axis'.split(' ');
/** Uma lista só: a marca entra depois da abertura. */
const EXIBICAO_MT=new Set('equation equation* displaymath math'.split(' '));
/** Cada célula é um grupo: a marca envolve o ambiente. */
const ALINHADOS_MT=new Set('align align* alignat alignat* flalign flalign* gather gather* multline multline* eqnarray eqnarray*'.split(' '));
/** Comandos cujo primeiro grupo não é texto; os seguintes são. */
const PRIMEIRO_OPACO_MT=new Set('href textcolor foreignlanguage raisebox hyperref colorbox parbox'.split(' '));
const OPACOS_MT=new Set(('url path label ref eqref pageref nameref autoref cref Cref cite citep citet citeonline nocite bibliography bibliographystyle input include '
  +'includegraphics index glossary gls hspace hspace* vspace vspace* setlength addtolength setcounter addtocounter usepackage RequirePackage pagestyle '
  +'color definecolor colorlet fontsize selectlanguage rule SI si num ang qty unit pu ce chemfig tikz tikzset pgfplotsset lstset sisetup hypersetup '
  +'newcolumntype write immediate openout special directlua DeclareMathOperator DeclarePairedDelimiter newtheorem newcommand renewcommand providecommand '
  +'DeclareRobustCommand newenvironment renewenvironment NewDocumentCommand RenewDocumentCommand ProvideDocumentCommand NewDocumentEnvironment newtcolorbox newtcbtheorem').split(' '));
const PRIMITIVAS_DEF_MT=new Set(['def','gdef','edef','xdef']);
const CERCADOS_MT=new Set(['verb','verb*','lstinline','mintinline']);
const FECHA_MT={'[':']','{':'}'};
const LIMITE_MARCAS_MT=20000;

const fimDaLinhaMT=(s,i)=>{const q=s.indexOf('\n',i);return q<0?s.length:q+1;};

/** Posição depois do grupo que abre em `i`. */
function fimDoGrupoMT(s,i) {
  const a=s[i],f=FECHA_MT[a];
  let nivel=0;
  for(let q=i;q<s.length;q++) {
    const c=s[q];
    if(c==='\\') q++;
    else if(c==='%') q=fimDaLinhaMT(s,q)-1;
    else if(c===a) nivel++;
    else if(c===f&&--nivel===0) return q+1;
  }
  return s.length;
}

/** Onde a matemática aberta em `i` fecha, ou -1. Um `$` dentro de `\text{…}` é outra fórmula, não o fim desta. */
function fimDaMatematicaMT(s,i,fecho) {
  let nivel=0;
  while(i<s.length) {
    const c=s[i];
    if(nivel===0&&s.startsWith(fecho,i)) return i;
    if(c==='\\') i+=2;
    else if(c==='%') i=fimDaLinhaMT(s,i);
    else if(c==='{') { nivel++; i++; }
    else if(c==='}') { if(--nivel<0) return -1; i++; }
    else if(c==='$') {
      if(nivel===0) return -1;
      const f=fimDaMatematicaMT(s,i+1,'$');
      if(f<0) return -1;
      i=f+1;
    }
    else if(c==='\n'&&/^\n[ \t\r]*\n/.test(s.slice(i,i+200))) return -1;
    else i++;
  }
  return -1;
}

/** As fórmulas de um arquivo a partir de `i`, com os pontos em que as marcas entram: `antes` e, nos alinhamentos, `depois`. */
function acharFormulasMT(s,i=0,literais=LITERAIS_MT) {
  const achadas=[], literal=new Set(literais);
  const formula=(de,fecho)=>{
    const ate=fimDaMatematicaMT(s,de,fecho);
    if(ate<0) return false;
    if(s.slice(de,ate).trim()) achadas.push({de,ate,antes:de,bloco:fecho!=='$'&&fecho!=='\\)'&&fecho!=='\\end{math}'});
    i=ate+fecho.length;
    return true;
  };
  const grupos=(quantos=Infinity)=>{
    for(;;) {
      const p=i+/^[ \t\r]*\n?[ \t]*/.exec(s.slice(i,i+200))[0].length;
      if(s[p]==='[') i=fimDoGrupoMT(s,p);
      else if(s[p]==='{'&&quantos-->0) i=fimDoGrupoMT(s,p);
      else return;
    }
  };
  while(i<s.length) {
    const c=s[i];
    if(c==='%') { i=fimDaLinhaMT(s,i); continue; }
    if(c==='$') {
      const cerca=s[i+1]==='$'?'$$':'$';
      if(!formula(i+cerca.length,cerca)) i+=cerca.length;
      continue;
    }
    if(c!=='\\') { i++; continue; }
    const nome=/^[a-zA-Z@]+\*?/.exec(s.slice(i+1,i+80))?.[0];
    if(!nome) {
      const d=s[i+1], de=i+2;
      i=de;
      if(d==='('||d==='[') { if(!formula(de,d==='('?'\\)':'\\]')) i=de; }
      else if(d==='\\') { if(s[i]==='*') i++; if(s[i]==='[') i=fimDoGrupoMT(s,i); }
      continue;
    }
    const comando=i;
    i+=1+nome.length;
    if(nome==='begin'||nome==='end') {
      const m=/^[ \t]*\{([^}\n]*)\}/.exec(s.slice(i,i+120));
      if(!m) continue;
      i+=m[0].length;
      const ambiente=m[1], fecho=`\\end{${ambiente}}`;
      if(nome==='end') { if(ambiente==='document') break; continue; }
      if(literal.has(ambiente)) { const f=s.indexOf(fecho,i); i=f<0?s.length:f+fecho.length; }
      else if(EXIBICAO_MT.has(ambiente)) { const de=i; if(!formula(de,fecho)) i=de; }
      else if(ALINHADOS_MT.has(ambiente)) {
        if(ambiente.startsWith('alignat')&&s[i]==='{') i=fimDoGrupoMT(s,i);
        const de=i, ate=fimDaMatematicaMT(s,de,fecho);
        if(ate<0) continue;
        i=ate+fecho.length;
        achadas.push({de,ate,antes:comando,depois:i,bloco:true});
      }
      else while(s[i]==='['||s[i]==='{') i=fimDoGrupoMT(s,i);
    } else if(CERCADOS_MT.has(nome)) {
      if(s[i]==='[') i=fimDoGrupoMT(s,i);
      if(nome==='mintinline'&&s[i]==='{') i=fimDoGrupoMT(s,i);
      if(s[i]==='{') i=fimDoGrupoMT(s,i);
      else { const f=s.indexOf(s[i],i+1); i=f<0?s.length:f+1; }
    } else if(PRIMITIVAS_DEF_MT.has(nome)) {
      const f=s.indexOf('{',i);
      i=f<0?s.length:fimDoGrupoMT(s,f);
    } else if(OPACOS_MT.has(nome)) {
      if(s[i]==='*') i++;
      const m=/^\s*\\[a-zA-Z@]+/.exec(s.slice(i,i+120));
      if(m&&/command|Command/.test(nome)) i+=m[0].length;
      grupos();
    } else if(PRIMEIRO_OPACO_MT.has(nome)) grupos(1);
    else while(s[i]==='[') i=fimDoGrupoMT(s,i);
  }
  return achadas;
}

/** Ambientes literais que o próprio projeto define. */
function literaisDoProjetoMT(textos) {
  const nomes=[...LITERAIS_MT];
  for(const t of textos)
    for(const [,nome] of t.matchAll(/\\(?:newtcblisting|lstnewenvironment|DefineVerbatimEnvironment|NewTCBListing|newminted)\*?\s*(?:\[[^\]]*\]\s*)*\{([^}]*)\}/g)) nomes.push(nome);
  return nomes;
}

const letraMT=id=>String.fromCodePoint(0xF0000+id); // 0 é o fim
const textoLuaMT=s=>'"'+s.replace(/[\\"\u0000-\u001f]/g,c=>'\\'+String(c.charCodeAt(0)).padStart(3,'0'))+'"';

/**
 * Marcas de um projeto. `formulas[id-1]` é `[arquivo, de, ate]`; `lua` é a tabela que o motor lê.
 * As linhas do principal contam do arquivo original: quem injeta código soma `deslocamento`.
 */
function marcarFormulas(files,main,inicioDoCorpo,deslocamento) {
  const pasta=main.slice(0,main.lastIndexOf('/')+1), codificador=new TextEncoder();
  const textos=new Map();
  for(const f of [...files].sort((a,b)=>a.path<b.path?-1:a.path>b.path?1:0)) {
    if(!/\.(tex|ltx|sty|cls)$/i.test(f.path)) continue;
    try { textos.set(f.path,new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(f.contents)); } catch { /* o LuaTeX também não lê outra codificação */ }
  }
  const literais=literaisDoProjetoMT(textos.values());
  const formulas=[], blocos=[], tabelas=[];
  for(const [arquivo,texto] of textos) {
    if(!/\.(tex|ltx)$/i.test(arquivo)) continue;
    const pontos=[];
    for(const {de,ate,antes,depois,bloco} of acharFormulasMT(texto,arquivo===main?inicioDoCorpo:0,literais)) {
      const id=formulas.push([arquivo,de,ate]);
      pontos.push([antes,letraMT(id)]);
      if(bloco) blocos.push(`[${id}]=${depois===undefined?'"lista"':'"alinhado"'}`);
      if(depois!==undefined) pontos.push([depois,letraMT(0)]);
    }
    if(!pontos.length) continue;
    // O que segue \begin{document} na mesma linha vai para uma linha própria (ver compilar.js).
    const quebra=arquivo===main&&/^[^\n]*\S/.test(texto.slice(inicioDoCorpo))?inicioDoCorpo:-1;
    const linhas=new Map();
    let inicio=0, numero=1, p=0;
    while(p<pontos.length) {
      const q=texto.indexOf('\n',inicio), fim=q<0?texto.length:q;
      const corta=quebra>=inicio&&quebra<=fim, base=corta?quebra:inicio;
      const nesta=[];
      while(p<pontos.length&&pontos[p][0]<=fim) { nesta.push(pontos[p]); p++; }
      if(nesta.length) linhas.set(numero+(arquivo===main?deslocamento:0)+(quebra>=0&&base>=quebra?1:0),
        [texto.slice(base,fim).trimEnd(),nesta.map(([pos,letra])=>[codificador.encode(texto.slice(base,pos)).length,letra])]);
      inicio=fim+1; numero++;
    }
    const doCorpo=arquivo.startsWith(pasta)?arquivo.slice(pasta.length):'../'.repeat(pasta.split('/').length-1)+arquivo;
    tabelas.push(`[${textoLuaMT(doCorpo)}]={${[...linhas].map(([n,[linha,marcas]])=>
      `[${n}]={${textoLuaMT(linha)},${marcas.map(([col,letra])=>`{${col},"${letra}"}`).join(',')}}`).join(',')}}`);
  }
  if(!formulas.length||formulas.length>LIMITE_MARCAS_MT) return null;
  return {formulas,lua:`marcasMT={attr=marcasAttrMT,bloco={${blocos.join(',')}},arquivos={${tabelas.join(',\n')}}}\n`};
}
