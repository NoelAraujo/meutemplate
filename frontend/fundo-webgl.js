// O Canvas 2D fornece os objetos e partículas. O passe final calcula luz e materiais.
export function criarFundoGL(base, aoPerderContexto, signal) {
  const tela = document.createElement('canvas');
  const gl = tela.getContext('webgl2', { alpha: false, antialias: false, depth: false });
  if (!gl || !gl.createShader) return null;
  const vertex = `#version 300 es
  void main(){
    vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
    gl_Position = vec4(p*2.-1.,0.,1.);
  }`;
  const fragment = `#version 300 es
  precision highp float;
  uniform vec2 size, mouse, placement;
  uniform float t, veil, heightCSS;
  uniform int scene;
  uniform sampler2D layer;
  out vec4 color;

  float hash(vec2 p){
    vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
    q+=dot(q,q.yzx+33.33);
    return fract((q.x+q.y)*q.z);
  }
  float noise2d(vec2 p){
    vec2 i=floor(p), f=fract(p);
    f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
               mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
  }
  const mat2 turn=mat2(.8,.6,-.6,.8);
  float fbm(vec2 p){
    float a=.52, v=0.;
    for(int i=0;i<5;i++){
      v+=a*noise2d(p);
      p=turn*p*2.07+13.5;
      a*=.5;
    }
    return v;
  }
  // Ondas em direções cruzadas. A inclinação determina a direção refletida.
  vec2 slope(vec2 p,float footprint){
    vec2 grad=vec2(0.);
    float freq=.8, speed=.82, amp=.115;
    vec2 dir=vec2(.4,.9165);
    for(int i=0;i<14;i++){
      float phase=freq*dot(p,dir)+speed*t+float(i)*37.21;
      float weight=1.-smoothstep(.4,3.,freq*footprint);
      float wave=sin(phase);
      grad+=weight*amp*dir*cos(phase)*(1.+.48*wave);
      p+=.16*wave*dir/freq;
      dir=mat2(-.737,.676,-.676,-.737)*dir;
      freq*=1.49; speed*=1.19; amp*=.91;
    }
    return grad;
  }
  vec3 ocean(vec2 uv,vec2 p){
    float h=.46-uv.y;
    float dx=(uv.x-.73)*size.x/size.y-.04*mouse.x;
    vec2 moon=vec2(dx,h-.235);
    float r=length(moon);
    vec3 silver=vec3(.86,.93,1.);
    if(h>0.){
      vec3 sky=mix(vec3(.31,.41,.54),vec3(.018,.041,.097),1.-exp(-h*6.));
      sky+=silver*(.28*exp(-r*8.)+.44*exp(-r*36.));
      sky+=smoothstep(.998,1.,hash(floor(p*380.)))*.55*smoothstep(.04,.35,h);
      float rock=fbm(moon*96.)+.35*fbm(moon*265.);
      sky=mix(sky,vec3(1.,.99,.92)*(.74+.4*rock),1.-smoothstep(.032,.034,r));
      vec2 q=vec2(p.x,h*2.8)*4.-vec2(t*.023,0.);
      float clouds=fbm(q+fbm(q*1.4+t*.012));
      sky=mix(sky,vec3(.095,.14,.21)+.21*exp(-r*5.),smoothstep(.45,.72,clouds)*.86);
      return sky;
    }
    float d=max(.001,-h);
    vec2 pos=vec2(p.x,1.)*2.8/d;
    vec2 g=slope(pos,2.8/(size.y*d*d));
    vec3 n=normalize(vec3(-g.x,1.,-g.y));
    vec3 ray=normalize(vec3(p.x,-d,1.));
    vec3 refl=reflect(ray,n);
    vec3 light=normalize(vec3(p.x-dx,.235,1.));
    float fresnel=.045+.955*pow(1.-clamp(-dot(ray,n),0.,1.),5.);
    float l=length(refl-light);
    vec3 sea=mix(vec3(.014,.066,.099),vec3(.29,.42,.56)*exp(-1.75*abs(refl.y)),fresnel);
    sea+=silver*(.14*exp(-l*5.)+1.8*exp(-l*l*260.)+.36*exp(-l*l*40.))*(.4+fresnel);
    sea+=vec3(.03,.17,.17)*smoothstep(.22,.43,length(g))*d;
    return mix(vec3(.24,.33,.45)+.18*exp(-abs(dx)*9.)+.062*noise2d(vec2(p.x*22.,d*390.-t)),sea,smoothstep(0.,.11,d));
  }
  // Integra a emissão de baixo para cima ao longo da linha de visão.
  // A faixa se dobra no plano horizontal, projetando vários arcos na mesma coluna.
  // Primitiva do perfil exponencial para integrar sem degraus nas dobras.
  float perfil(float d){
    return sign(d)*(1.-exp(-abs(d)*14.))/14.;
  }
  vec3 cortina(vec2 p){
    vec3 luz=vec3(0.);
    float time=t*.085;
    float x=(p.x+.025*mouse.x)/(1.-.25*p.y);
    float vento=x+.052*sin(3.7*x+time)+.04*sin(time*.48);
    float raio=noise2d(vec2(vento*232.+time*4.,time*1.7));
    float feixe=noise2d(vec2(vento*45.-time,time*.8));
    float energia=.34+.66*noise2d(vec2(vento*5.+time*.67,8.));
    float anterior=0.;
    for(int i=0;i<28;i++){
      float h=float(i)/27.;
      float y=p.y+.42*h;
      vec2 q=vec2(vento*3.3,y*5.);
      float u=q.x+.63*sin(q.y*2.6-time*.7+q.x*.8)+.26*sin(q.y*5.+time+q.x);
      float dobra=noise2d(vec2(u*2.+time,q.y*1.6))-.5;
      float d=q.y-1.83-.54*sin(u+time*.6)-.21*sin(2.7*u-time)-.32*dobra;
      if(i==0){ anterior=d; continue; }
      float delta=d-anterior;
      float faixa=abs(delta)<.0001 ? exp(-abs(d)*14.) :
        (perfil(d)-perfil(anterior)+.24*(perfil(d+.53)-perfil(anterior+.53)))/delta;
      anterior=d;
      float densidade=faixa*(.37+feixe*.49+raio*.57)*energia;
      vec3 cor=mix(vec3(.31,1.,.47),vec3(.045,.73,.61),smoothstep(.05,.41,h));
      cor=mix(cor,vec3(.54,.13,.68),smoothstep(.23,.74,h));
      luz+=cor*(1.+1.35*exp(-h*18.))*densidade*exp(-h*(4.5-energia*1.6))*(1.-smoothstep(.7,1.,h));
    }
    return 1.-exp(-luz*.88);
  }

  vec3 fiorde(vec2 uv){
    float agua=max(uv.y-.68,0.);
    vec2 q=uv;
    if(agua>0.){
      vec2 onda=vec2(uv.x*16.,agua*230.);
      float a=noise2d(onda+vec2(t*.35,-t*1.3))-.5;
      float b=noise2d(onda*vec2(2.,2.7)+t*.86)-.5;
      q.y=.68-agua*1.62+(a+.46*b)*(.012+.25*agua);
      q.x+=b*(.005+.04*agua);
    }
    float x=(q.x-.5)*size.x/size.y;
    vec3 ceu=mix(vec3(.012,.024,.076),vec3(.13,.265,.34),pow(max(q.y*1.47,0.),2.));
    ceu+=texture(layer,q).rgb*(agua>0. ? .18 : .86);
    ceu+=cortina(vec2(x,q.y));
    // Encostas distantes e cristas iluminadas pela aurora.
    for(int i=0;i<3;i++){
      float z=float(i);
      float u=x*5.+z*15.+mouse.x*z*.045;
      float rocha=fbm(vec2(u,8.));
      float margem=smoothstep(.06,.64,abs(q.x-.54));
      float topo=.626+.058*z-(.12+.09*z)*margem-.24*(rocha-.43);
      float d=q.y-topo;
      if(d>0.){
        float faceta=fbm(vec2((u+d*4.)*6.,q.y*14.));
        float neve=1.-smoothstep(.0,.057,d+.08*(faceta-.54)+.035*z);
        ceu=vec3(.009,.027,.054)+vec3(.08,.145,.18)*exp(-z*1.55)*(.5+faceta);
        ceu+=vec3(.34,.55,.64)*neve*faceta;
      }
    }
    if(agua>0.){
      ceu=ceu*(.69-agua)+vec3(.005,.019,.036);
      ceu+=vec3(.08,.17,.18)*exp(-agua*180.);
    }
    return ceu;
  }

  // Bancos de cúmulos em planos verticais. A distância até cada plano
  // reduz igualmente largura, altura e velocidade aparente da nuvem.
  vec3 ceuNoronha(vec2 q){
    vec2 tela=vec2(q.x,.456-q.y);
    float altura=max(0.,tela.y);
    vec3 azul=mix(vec3(.065,.366,.684),vec3(.765,.898,.97),exp(-5.1*altura));
    azul+=vec3(.115,.09,.047)*exp(-2.6*length(tela-vec2(.59,.57)));
    vec2 cirros=tela*4.-vec2(t*.009,0.);
    float fio=fbm(cirros*vec2(1.,2.6)+fbm(cirros*1.7));
    vec3 ceu=azul+vec3(.13,.12,.085)*smoothstep(.48,.76,fio);
    for(int i=0;i<5;i++){
      float z=29.*pow(.51,float(i));
      vec2 p=tela*z+vec2(-t*.035+mouse.x*.04+float(i)*8.51+1.42,-.64);
      if(p.y<-.48 || p.y>1.46) continue;
      vec2 centro=vec2(floor(p.x/4.4)*4.4+2.2,0.);
      float id=hash(centro+float(i)*17.);
      vec2 local=p-centro;
      local.x+=.49*(hash(centro+13.)-.5);
      local.y+=.44*(id-.5)+.057*sin(3.5*local.x+id*20.);
      local/=mix(.65,1.16,hash(centro+25.));
      float volume=-1.;
      // Lobos de tamanhos diferentes compartilhando uma base de condensação.
      for(int j=0;j<7;j++){
        float k=float(j);
        float a=hash(vec2(id*37.,k));
        float b=hash(vec2(k,id*53.));
        float x=(k-3.)*.267+.24*(b-.5);
        float raio=(.15+.29*a)*(.74+.46*id)*(1.-.39*abs(x));
        vec2 v=local-vec2(x,raio*(.38+.65*b));
        volume=max(volume,raio-length(v));
      }
      if(volume<-.19) continue;
      vec2 u=p*4.2;
      float massa=fbm(u+vec2(.012*t,0.));
      float detalhe=fbm(u*4.1+2.*massa);
      float borda=volume+.30*(massa-.5)+.108*(detalhe-.5);
      float cobertura=smoothstep(-.043,.045,borda)*smoothstep(-.105,.055,local.y+.14*(massa-.5));
      float luz=smoothstep(.0,.49,local.y+.36*(massa-.48)+.16*(detalhe-.5));
      float prata=exp(-abs(borda)*17.)*smoothstep(.02,.28,local.y);
      vec3 cor=mix(vec3(.65,.746,.846),vec3(1.,.992,.964),luz);
      cor+=.23*(massa-.5)+.12*(detalhe-.5)+.13*prata;
      ceu=mix(ceu,cor,cobertura*exp(-.023*z));
    }
    float bruma=fbm(tela*vec2(12.,38.)-vec2(.017*t,0.));
    return mix(ceu,vec3(.93,.954,.98),smoothstep(.44,.71,bruma)*.63*exp(-altura*15.));
  }

  // Células de espuma alongadas pela perspectiva.
  float renda(vec2 p){
    vec2 id=floor(p), f=fract(p);
    float a=8.,b=8.;
    for(int i=-1;i<=1;i++) for(int j=-1;j<=1;j++){
      vec2 k=vec2(i,j);
      vec2 v=k+vec2(hash(id+k),hash(id+k+31.))-f;
      float d=dot(v,v);
      b=min(b,max(a,d)); a=min(a,d);
    }
    return 1.-smoothstep(.015,.155,sqrt(b)-sqrt(a));
  }

  float faseOnda(float z,float x){
    float curva=x*1.7+.57*sin(4.3*x+t*.43)+1.08*fbm(vec2(x*9.,t*.36));
    return log(z+.026)*8.3-t*1.42+curva;
  }

  // A ponta do costão desvia a frente de onda. A perturbação refletida
  // perde energia à medida que se afasta das pedras.
  vec2 ondasCostao(vec2 uv,float aspect){
    vec2 r=uv-vec2(.157,.504);
    r.x*=aspect*.48;
    float raio=length(r);
    float peso=(1.-smoothstep(.014,.162,raio))*smoothstep(.465,.507,uv.y);
    float arco=faseOnda(.048,-.343*aspect)+log(1.+raio/.074)*8.3;
    return vec2(arco,peso);
  }

  // Mede a distância até a transição entre água e pedra na máscara real.
  // O deslocamento lateral inclui os vãos entre os blocos menores.
  float margemCostao(vec2 uv,float lado,float turbulencia){
    float dist=.065;
    for(int i=1;i<=14;i++){
      float passo=float(i)*.0035;
      vec2 dir=vec2(.24+turbulencia*.35,1.);
      vec2 amostra=uv-lado*passo*dir;
      if(amostra.y<.481 || amostra.x>.174) break;
      float alfa=texture(layer,amostra).a;
      if((alfa-.5)*lado>0.){
        dist=passo; break;
      }
    }
    return dist;
  }

  float alcanceOnda(float x,float tempo){
    float fase=tempo*.98+1.6*x+.38*sin(4.*x+tempo*.45);
    return .048*sin(fase)+.012*sin(fase*2.1+x*4.);
  }

  vec3 praia(vec2 uv){
    float aspect=size.x/size.y;
    float x=(uv.x-.5)*aspect;
    float y=uv.y;
    float d=y-.456;
    vec2 q=vec2(x,y);
    vec4 pedra=texture(layer,uv);
    if(d<-.002 && pedra.a<.001) return ceuNoronha(q);
    float linha=.765-.135*(uv.x-.5)+.024*sin(uv.x*6.);
    float mare=alcanceOnda(x,t);
    float banco=fbm(q*vec2(8.,24.));
    float faixa=y-linha+.023*(banco-.5)+.018*(fbm(q*14.)-.5);
    float profundidade=mare-faixa;

    vec3 areia=vec3(.954,.846,.66);
    float filme=0.;
    float recuo=0.;
    if(y>.545){
      // Reconstrói o alcance recente na areia. O brilho escoa primeiro,
      // enquanto os grãos ainda retêm umidade por alguns segundos.
      float umida=1., recente=1.;
      if(profundidade<0.){
        float distancia=-profundidade;
        umida=exp(-distancia*53.);
        recente=exp(-distancia*134.);
        float anterior=mare;
        for(int i=1;i<=18;i++){
          float idade=float(i)*.4;
          float passada=alcanceOnda(x,t-idade);
          // Interpola o instante em que a borda deixou cada ponto.
          float fracao=clamp((passada-faixa)/max(.0001,passada-anterior),0.,1.);
          float segundos=idade-.4*fracao;
          float coberta=smoothstep(-.013,.001,passada-faixa)*(1.-smoothstep(5.,7.2,segundos));
          umida=max(umida,coberta*exp(-segundos*.31));
          recente=max(recente,coberta*exp(-segundos*.93));
          anterior=passada;
        }
      }
      recuo=smoothstep(-.006,.014,alcanceOnda(x,t-.32)-mare);
      float textura=fbm(q*48.+banco*2.);
      float grao=hash(gl_FragCoord.xy);
      areia=mix(areia,vec3(.788,.651,.483),umida);
      areia+=.115*(banco-.5)+.052*(textura-.5)+.105*(grao-.5);
      float detrito=hash(floor(q*vec2(318.,470.)));
      areia-=smoothstep(.982,1.,detrito)*(.26+.18*textura);
      vec2 cel=q*vec2(39.,68.);
      vec2 centro=floor(cel);
      float s=hash(centro);
      vec2 local=fract(cel)-.25-.5*vec2(hash(centro+4.),hash(centro-3.));
      local.y+=local.x*(s-.86)*3.;
      float raio=.034+.113*hash(centro+9.);
      if(s>.86){
        areia-=.23*(1.-smoothstep(.0,raio*1.45,length(local+vec2(.036,-.037))));
        vec3 casca=mix(vec3(.54,.375,.25),vec3(1.,.975,.89),hash(centro+8.));
        areia=mix(areia,casca+.16*(local.x-local.y)/raio,1.-smoothstep(raio*.62,raio,length(local)));
      }
      // Reflexo difuso condicionado à umidade, sem faixas de brilho.
      filme=recente*(.82+.18*textura);
      vec3 ceuRefletido=mix(vec3(.61,.78,.88),vec3(.97,.95,.88),banco);
      areia=mix(areia,ceuRefletido,filme*(.26+.23*recuo));
    }
    if(profundidade<-.006) return areia;
    // A elevação desloca a superfície projetada. A mesma fase controla
    // a inclinação iluminada, o movimento orbital e a quebra da onda.
    float z=max(d,.002);
    float quebra=smoothstep(.042,.135,z)*(1.-smoothstep(.19,.34,z))
                 *smoothstep(.025,.115,profundidade);
    float faseMar=faseOnda(z,x);
    vec2 desvio=vec2(0.);
    if(uv.x<.43 && y>.465 && y<.68){
      desvio=ondasCostao(uv,aspect);
      faseMar+=desvio.y*.87*sin(desvio.x-faseMar);
    }
    float grupo=.58+.42*noise2d(vec2(x*4.7+t*.24,t*.32));
    float amplitude=quebra*grupo;
    float faseLocal=faseMar;
    for(int i=0;i<4;i++){
      faseLocal=faseMar+amplitude*(.61*cos(faseLocal)+.14*cos(2.*faseLocal));
    }
    float altura=cos(faseLocal);
    float declive=sin(faseLocal)+.41*sin(2.*faseLocal);
    float nivel=z+(faseLocal-faseMar)*(z+.026)/8.3;
    vec2 mar=vec2(x,1.)*.86/nivel;
    vec2 grad=slope(mar,.86/(size.y*nivel*nivel));
    float retornoCostao=desvio.y*(sin(desvio.x)+.45*sin(desvio.x*2.3));
    grad+=vec2(.11,.16)*retornoCostao;
    float onda=grad.y+.47*grad.x;
    vec2 vento=vec2(x*46.,log(nivel+.025)*47.-t*1.86);
    float ondula=fbm(vento+2.7*grad);
    float brilho=noise2d(vento*vec2(5.,1.5)+mouse.x*.55);
    vec3 agua=mix(vec3(.042,.247,.405),vec3(.027,.693,.682),smoothstep(.0,.165,z));
    float fundo=fbm(q*vec2(7.,22.)+.22*grad);
    agua*=.77+.43*fundo;
    agua-=vec3(.014,.159,.104)*smoothstep(.52,.79,fundo)*smoothstep(.04,.13,z);
    float raso=1.-smoothstep(.0,.135,profundidade);
    agua=mix(agua,areia*vec3(.74,1.03,1.11),raso*.86);
    float lamina=smoothstep(.0,.051,profundidade);
    agua+=(vec3(.30,.38,.37)*onda+.19*(ondula-.48))*(.25+.75*lamina);
    agua*=1.-.42*amplitude*declive;
    agua+=vec3(.02,.125,.10)*amplitude*max(0.,altura);
    float reflexoSol=onda+.66*(ondula-.5)+brilho*.125+.055*mouse.x-.18*declive*amplitude;
    agua+=vec3(1.,.989,.91)*smoothstep(.36,.52,reflexoSol)*(.32+.68*brilho)*lamina;

    // A espuma se comprime no topo e se dispersa atrás da crista.
    // Na areia, a lâmina de água avança e recua com a maré.
    float borda=1.-smoothstep(.0,.096,profundidade);
    float arrasto=.006*amplitude*sin(faseLocal);
    float retorno=mare*.52*(1.-smoothstep(.005,.15,linha-y));
    vec2 fluxo=vec2(x+.007*sin(11.*x+faseLocal)*amplitude,
                    mix(y,nivel,.59)-arrasto-retorno);
    fluxo+=.005*vec2(sin(t+17.*x+32.*nivel),cos(13.*x-t*.81))+grad*.004;
    vec2 celulas=fluxo*vec2(39.,95.);
    celulas+=.84*vec2(noise2d(celulas*1.3+t*.25),noise2d(celulas*.94-t*.33));
    float bolha=fbm(celulas+1.8*noise2d(celulas*.64+t*.27));
    float rede=renda(celulas*1.86+2.6*bolha+vec2(.28*sin(t+faseLocal),.16*cos(t)));
    float topo=altura+.69*(bolha-.5)+.48*(ondula-.5);
    float rompimento=smoothstep(.68,1.02,topo)*smoothstep(.31,.8,amplitude);
    float rastro=smoothstep(-.86,.04,altura)*(1.-smoothstep(-.6,.0,declive));
    float espuma=rompimento*(.39+.81*bolha+.21*rede);
    espuma+=rastro*quebra*smoothstep(.37,.72,bolha)*(.41+.56*rede);
    float lavagem=borda*(smoothstep(.51,.72,bolha+.19*borda)+.45*rede);
    espuma=max(espuma,lavagem*(1.-.62*recuo));
    espuma+=(.54+.45*bolha)*(1.-.67*recuo)*exp(-abs(profundidade)*293.);
    agua=mix(areia,agua,.15+.85*lamina);
    vec3 branca=vec3(.924,.989,1.)*(.74+.42*bolha+.08*rede-.11*declive*quebra);
    agua=mix(agua,branca,clamp(espuma,0.,1.));
    vec3 cor=mix(areia,agua,smoothstep(-.002,.002,profundidade));
    if(d<.002) cor=mix(ceuNoronha(q),cor,smoothstep(-.002,.002,d));
    // Reflexo fragmentado pelas ondulações, sem contorno na linha d'água.
    float distancia=y-.466;
    if(distancia>0. && distancia<.15){
      float ripple=noise2d(vec2(x*24.,distancia*367.-t*1.35))-.5;
      vec2 espelho=vec2(uv.x+ripple*(.018+distancia*.95),
                        .46-distancia*1.45+.047*(ondula-.5)+ripple*.025);
      vec4 refletido=texture(layer,espelho);
      float reflexo=refletido.a*exp(-32.*distancia);
      vec3 corRefletida=mix(vec3(.048,.156,.204),refletido.rgb,.48*smoothstep(.17,.21,uv.x));
      cor=mix(cor,corRefletida,reflexo*(.44+.27*ripple));
    }
    if(pedra.a>.01){
      float detalhe=fbm(q*vec2(204.,172.))-.5;
      float longe=smoothstep(.14,.168,uv.x);
      vec3 pedraCor=pedra.rgb*(1.+detalhe*mix(.48,.16,longe));
      pedraCor=mix(pedraCor,vec3(.43,.57,.66),longe*.125);
      float marola=noise2d(vec2(x*62.,t*.81));
      float limite=.466+.004*(marola-.5)+.003*(ondula-.5)+.002*onda;
      float umida=smoothstep(limite-.013,limite,y)*longe;
      pedraCor=mix(pedraCor,vec3(.035,.134,.185),umida*.61);
      float visivel=1.-longe*smoothstep(limite-.004,limite,y);
      cor=mix(cor,pedraCor,pedra.a*visivel);
    }
    if(uv.x<.211 && y>.46 && y<.63){
      float lado=pedra.a>.5 ? -1. : 1.;
      float dist=margemCostao(uv,lado,ondula-.5);
      float bordaPedra=dist*lado;
      // Linha média do pé da encosta. Evita projetar espuma na vegetação
      // ou nas ilhas distantes ao atravessar frestas na máscara.
      float costa=.548-.29*uv.x+.003*sin(uv.x*89.);
      float faixa=y-costa;
      float zona=(1.-smoothstep(.146,.172,uv.x))*smoothstep(-.036,-.014,faixa)
                *(1.-smoothstep(.014,.044,dist));
      float faseBate=faseOnda(costa-.456,x)+.29*sin(x*38.+t);
      float pulso=cos(faseBate);
      float impacto=smoothstep(.19,.985,pulso);
      float recuo=smoothstep(.0,.85,-sin(faseBate));
      float turbilhao=fbm(vec2(x*68.,y*110.)+grad*.46+vec2(t*.38,t*.84));
      float subida=.001+impacto*(.003+.024*turbilhao);
      float nivelLocal=bordaPedra+subida+.006*(turbilhao-.5);
      float banho=smoothstep(-.004,.003,nivelLocal);
      vec3 molhada=cor*vec3(.59,.68,.76)+vec3(.01,.036,.057);
      vec3 contato=lado>0. ? cor : mix(molhada,agua*.84,banho);
      float turbulencia=(.035+.82*impacto+.31*recuo)*exp(-max(nivelLocal,0.)*69.);
      float jato=smoothstep(.39,.75,turbilhao+.17*rede)*impacto;
      float salpico=jato*exp(-abs(nivelLocal)*89.);
      zona*=1.-smoothstep(.025,.086,pedra.g-pedra.b);
      float espumaLocal=banho*turbulencia*(.28+.69*bolha+.42*rede)+salpico;
      contato=mix(contato,branca,clamp(espumaLocal,0.,1.));
      // Pequenas frentes refletidas abrem-se a partir do ponto de impacto.
      float anel=cos(faseBate+faixa*108.+.62*bolha);
      float volta=smoothstep(.0,.012,faixa)*(1.-smoothstep(.021,.072,faixa));
      contato+=vec3(.09,.15,.15)*volta*anel*bolha;
      cor=mix(cor,contato,zona);
    }
    return cor;
  }

  void main(){
    vec2 uv=gl_FragCoord.xy/size;
    uv.y=1.-uv.y;
    vec2 p=(uv-.5)*vec2(size.x/size.y,1.);
    if(scene==3 || scene==6) p.x=(uv.x-placement.x)*size.x/size.y;
    vec3 c=scene==9?vec3(0.):texture(layer,uv).rgb;
    if(scene==12){
      c=praia(uv);
    }else if(scene==9){
      c=ocean(uv,p);
    }else if(scene==0){
      float mist=fbm(p*6.+vec2(0.,-t*.018));
      c=c*vec3(.96,1.,1.08)+vec3(.085,.12,.14)*smoothstep(.45,.85,mist);
    }else if(scene==1){
      vec2 q=p*10.;
      vec2 bend=vec2(fbm(q+t*.22),fbm(q-t*.17+7.))-.5;
      c=texture(layer,uv+bend*.009).rgb;
      float caustic=abs(noise2d(q+2.*bend)-.5);
      c+=vec3(.23,.48,.39)*exp(-caustic*29.)*(.15+max(bend.x,0.));
    }else if(scene==2){
      float fog=fbm(p*vec2(4.,10.)-vec2(t*.035,0.));
      float shaft=fbm(vec2((p.x-.42*p.y)*12.+.05*t,1.));
      c+=vec3(1.,.87,.64)*pow(shaft,5.)*(1.-uv.y);
      c=mix(c,vec3(.74,.84,.88),smoothstep(.42,.8,fog)*.34*exp(-14.*p.y*p.y));
    }else if(scene==3){
      vec2 q=vec2(p.x/placement.y,1.-40./heightCSS-uv.y);
      float y=max(q.y,0.);
      vec2 fl=vec2(q.x*12.,y*5.-t*1.8);
      float wind=fbm(fl*.73)-.5;
      q.x+=y*(wind*.65-mouse.x*.3);
      float heat=fbm(fl+wind*2.)+.18-.96*abs(q.x)*2.7-y*1.6;
      heat*=smoothstep(-.027,.03,q.y);
      c+=vec3(1.,.21,.018)*smoothstep(.025,.25,heat);
      c+=vec3(.7,.75,.12)*smoothstep(.2,.46,heat)+vec3(.4,.36,.73)*smoothstep(.4,.65,heat);
      c+=vec3(.12,.09,.08)*smoothstep(.55,.85,wind+.5)*exp(-abs(q.x)*6.)*y;
    }else if(scene==4){
      vec2 q=vec2(p.x,uv.y*1.9)*3.-vec2(t*.022,0.);
      float cloud=fbm(q+fbm(q*1.7+t*.013))-.28*uv.y;
      float edge=smoothstep(.37,.55,cloud);
      vec3 shade=mix(vec3(1.,.64,.41),vec3(.24,.18,.35),smoothstep(.38,.57,cloud));
      c=mix(c,shade,edge*.93*(1.-smoothstep(.76,.9,uv.y)));
    }else if(scene==5){
      vec2 lamp=vec2((uv.x-.8)*size.x/size.y,uv.y-.24);
      float cone=1.-smoothstep(.02+max(lamp.y,0.)*.38,.055+max(lamp.y,0.)*.84,abs(lamp.x+.12*lamp.y));
      float nuvem=fbm(p*vec2(3.2,7.)-vec2(t*.016,0.));
      c+=vec3(.095,.145,.22)*smoothstep(.33,.79,nuvem)*(1.-smoothstep(.24,.58,uv.y));
      float bruma=fbm(p*vec2(4.,22.)-vec2(t*.033,0.));
      float vale=exp(-pow(abs(uv.y-.63)*8.,2.));
      c+=vec3(.085,.115,.14)*vale*smoothstep(.31,.75,bruma)*(1.-smoothstep(.14,.36,c.b));
      float grao=fbm(p*vec2(33.,133.))-.5;
      c+=grao*.092*smoothstep(.81,.88,uv.y);
      // A armação bloqueia parte da luz dispersa junto ao vidro.
      float exterior=smoothstep(.047,.105,length(lamp*vec2(1.38,1.)));
      c+=vec3(.26,.17,.073)*cone*smoothstep(.065,.15,lamp.y)*exp(-max(lamp.y,0.)*3.);
      float haze=fbm(p*5.-vec2(t*.07,0.));
      c+=vec3(1.,.68,.34)*exp(-length(lamp)*5.)*(.085+.22*haze)*mix(.24,1.,exterior);
    }else if(scene==6){
      float y=1.-55./heightCSS-uv.y;
      vec2 q=vec2(p.x*4.,y*2.-t*.27);
      float drift=fbm(q+vec2(t*.12,0.))-.5;
      float x=p.x+max(y,0.)*(drift*.86+mouse.x*.12);
      float fold=fbm(vec2(x*13.,y*4.-t*.55)+drift*3.)-.5;
      float line=abs(x+fold*y*.34)/(.003+max(y,0.)*.11);
      c+=vec3(.68,.79,.93)*exp(-line*1.7)*smoothstep(0.,.08,y)*(1.-y)*.8;
    }else if(scene==7){
      vec2 q=p*3.+mouse*.04+vec2(.007*t,0.);
      float dust=fbm(q+fbm(q*2.));
      float gas=fbm(q*3.+dust*4.);
      c*=.44+1.7*smoothstep(.32,.72,gas);
      c+=mix(vec3(.94,.36,.17),vec3(.19,.64,.92),dust)*pow(gas,3.)*smoothstep(.34,.7,dust);
    }else if(scene==8){
      c=fiorde(uv);
    }else{
      vec2 stepUV=1./size;
      vec3 glow=vec3(0.);
      for(int i=0;i<12;i++){
        float a=float(i)*2.4;
        glow+=texture(layer,uv+vec2(cos(a),sin(a))*stepUV*(1.+float(i)*.65)).rgb;
      }
      c+=max(glow/12.-.085,0.)*.85;
      if(scene==10) c*=.8+.46*noise2d(p*5.+t*.13);
    }
    c*=1.-.37*dot(uv-.5,uv-.5);
    c+=(hash(gl_FragCoord.xy)-.5)*.014;
    color=vec4(mix(c,vec3(.024,.047,.078),veil),1.);
  }`;
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      console.warn(gl.getShaderInfoLog(shader));
      return null;
    }
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.warn(gl.getProgramInfoLog(program));
    return null;
  }
  gl.useProgram(program);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
  for (const param of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
    gl.texParameteri(gl.TEXTURE_2D, param, gl.LINEAR);
  for (const param of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
    gl.texParameteri(gl.TEXTURE_2D, param, gl.CLAMP_TO_EDGE);
  const u = Object.fromEntries(['size','mouse','scene','t','veil','heightCSS','placement'].map(k => [k, gl.getUniformLocation(program,k)]));
  tela.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
  tela.setAttribute('aria-hidden','true');
  base.after(tela);
  tela.addEventListener('webglcontextlost', () => { tela.hidden = true; aoPerderContexto(); }, { signal });
  signal.addEventListener('abort', () => {
    tela.remove();
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  }, { once: true });
  const cenas = ['vidraca','koi','floresta','lareira','nuvens','neve','incenso','nebulosa','aurora','oceano','astrolabio','fluxo','noronha'];
  return (nome, tempo, x, y, veu, eixo = .5, escalaFogo = 1) => {
    const escala = Math.min(1, Math.sqrt(1450000 / (base.width * base.height)));
    const w = Math.round(base.width * escala), h = Math.round(base.height * escala);
    if (tela.width !== w || tela.height !== h) {
      tela.width = w; tela.height = h;
      gl.viewport(0,0,w,h);
    }
    if (nome !== "oceano") gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,base);
    gl.uniform2f(u.size,w,h);
    gl.uniform2f(u.mouse,x,y);
    gl.uniform2f(u.placement,eixo,escalaFogo);
    gl.uniform1i(u.scene,cenas.indexOf(nome));
    gl.uniform1f(u.t,tempo);
    gl.uniform1f(u.heightCSS,base.clientHeight || h);
    gl.uniform1f(u.veil,veu);
    gl.drawArrays(gl.TRIANGLES,0,3);
  };
}
