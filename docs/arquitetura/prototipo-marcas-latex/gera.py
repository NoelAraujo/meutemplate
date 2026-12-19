import json,sys,os,re
n=sys.argv[1];a,b=[json.load(open(f'{n}B-{m}/arvore.json')) for m in('sem','com')]
off=int(os.environ['OFF']);M=b['marcas'];d=sum(abs(l[k]-m[k])>.002 for p,q in zip(a['pages'],b['pages']) for l,m in zip(p['lines'],q['lines']) for k in('x','y','width'))
print('diferenças de layout',d,[len(x['pages']) for x in(a,b)])
for i,p in enumerate(b['pages']):
  for l in p['lines']:
    t=l['text'].replace(' ','');k=0
    for j,c in l['ids']:
      s=t[k:k+c];k+=c
      if j and M[j-1][3]=='c':
        f,ln,col,_,le=M[j-1];ln-=off if f=='main.tex' else 0
        src=open(f'{n}/{f}','rb').read().split(b'\n')[ln-1][col:col+34].decode(errors='replace')
        print('pág',i+1,repr(s),'←',f'{f}:{ln}:{col}',src)
