import json,sys,re
n,main=sys.argv[1],sys.argv[2]
a,b=[json.load(open(f'{n}-{m}/arvore.json')) for m in('sem','com')]
print('páginas',len(a['pages']),len(b['pages']),'marcas',len(b['marcas']))
import os
print('JSON KB',*[os.path.getsize(f'{n}-{m}/arvore.json')//1024 for m in('sem','com')])
dif=[];mx=0;tot=0
K=('text','font','size','color')
for i,(p,q) in enumerate(zip(a['pages'],b['pages'])):
    if len(p['lines'])!=len(q['lines']): dif.append((i+1,'n',len(p['lines']),len(q['lines'])));continue
    for l,m in zip(p['lines'],q['lines']):
        tot+=1
        mx=max(mx,*(abs(l[k]-m[k]) for k in('x','y','width')))
        if any(l[k]!=m[k] for k in K) or mx>0.002: dif.append((i+1,l['text'][:40],m['text'][:40],l['x']-m['x']));mx=0
print('peças',tot,'diferenças',len(dif),dif[:6],'desvio máx pt',mx)
OFF=int(os.environ.get('OFF','0'))
for m in b['marcas']:
    if m[0]==main+'.tex': m[1]-=OFF
fontes={}
def src(f):
    if f not in fontes: fontes[f]=open(f'{n}/{f}','rb').read().replace(b'\r\n',b'\n').split(b'\n')
    return fontes[f]
norm=lambda s:re.sub(r'[^\w]','',s).lower()
ok=ruim=sem=tl=0;ex=[];maths={};mt=ms=0;semex=[]
for pi,p in enumerate(b['pages']):
    for l in p['lines']:
        t=l['text'].replace(' ','');k=0
        # a 1a letra vem antes da marca: herda a identidade da seguinte
        u=l['ids']
        for z in range(len(u)-1):
            if not u[z][0] and u[z+1][0] and b['marcas'][u[z+1][0]-1][3]=='t': u[z][1]-=1;u[z+1][1]+=1
        l['ids']=[x for x in u if x[1]]
        for i,c in l['ids']:
            s=t[k:k+c];k+=c
            if l['formula']:
                mt+=c
                if i and b['marcas'][i-1][3]=='m': maths.setdefault(i,[]).append((pi+1,s))
                else: ms+=c; semex.append(('MATH',pi+1,s))
                continue
            tl+=c
            if not i: sem+=c; semex.append((pi+1,s)); continue
            f,ln,col,tp,le=b['marcas'][i-1]
            w=src(f)[ln-1][col:col+le].decode(errors='replace') if tp=='t' else None
            if w is not None and (norm(s) in norm(w)): ok+=c
            else: ruim+=c; ex.append((pi+1,s,w))
print('letras de texto',tl,'com origem certa',ok,'origem≠palavra',ruim,'sem origem',sem)
print('ex ruins',ex[:15])
print('letras em fórmula',mt,'sem id',ms,'fórmulas distintas',len(maths))
if len(sys.argv)>3:
    for i,v in maths.items(): print(b['marcas'][i-1][:3],src(b['marcas'][i-1][0])[b['marcas'][i-1][1]-1][b['marcas'][i-1][2]:][:22],v[:9])
    print('sem origem:',semex[:int(sys.argv[3])])
