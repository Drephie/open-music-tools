"""Takes the right hand and forearm out of the MakeHuman body:  python3 -I extract.py <folder with the files> hand.json
The files are from https://github.com/makehumancommunity/mpfb2 (commit 30c159e, all CC0), under src/mpfb/data/:
3dobjs/base.obj, rigs/standard/weights.default.json (saved as weights.json), and from targets/macrodetails/ the six
<african|asian|caucasian>-<female|male>-young.target.gz (saved without "-young"), mixed in equal parts.
hand.json: V points, F faces, W which bones move each point, J the joints. In mm: X to the little finger, Y from the wrist
to the middle knuckle, Z out of the back of the hand."""
import sys,json,gzip,collections,math
D=sys.argv[1]; V=[];F=[];g='';G=collections.defaultdict(set)
for l in open(D+'/base.obj'):
    if l.startswith('v '): V.append([float(x) for x in l.split()[1:4]])
    elif l.startswith('g '): g=l[2:].strip()
    elif l.startswith('f '):
        f=[int(s.split('/')[0])-1 for s in l.split()[1:]]
        if g=='body': F.append(f)
        elif g.startswith('joint-r-'): G[g[8:]]|=set(f)
for n in ('african-female','african-male','asian-female','asian-male','caucasian-female','caucasian-male'):
    for l in gzip.open(f'{D}/{n}.target.gz','rt'):
        if l.strip() and l[0]!='#':
            a,x,y,z=l.split(); v=V[int(a)]; v[0]+=float(x)/6; v[1]+=float(y)/6; v[2]+=float(z)/6
c=lambda n:[sum(V[i][k] for i in G[n])/len(G[n]) for k in range(3)]
N=['thumb','index','middle','ring','little']
J={'wrist':c('hand'),'elbow':c('elbow')}; J.update({n:[c(f'finger-{i+1}-{k}') for k in (1,2,3,4)] for i,n in enumerate(N)})
W=collections.defaultdict(lambda:collections.defaultdict(float))
for b,L in json.load(open(D+'/weights.json'))['weights'].items():
    if not b.endswith('.R'): continue
    b=b[:-2]
    if b.startswith('finger'): m=N[int(b[6])-1]+str(int(b[8])-1)
    elif b=='wrist' or b.startswith('metacarpal'): m='hand'
    elif b.startswith('lowerarm'): m='arm'
    else: continue
    for i,w in L: W[i][m]+=w
F=[f for f in F if all(i in W and sum(W[i].values())>.9 for i in f)]
# hand axes: X to the little finger, Y wrist -> middle knuckle, Z out of the back; 186 mm from wrist to middle fingertip along the bones
sub=lambda a,b:[a[k]-b[k] for k in range(3)]; dot=lambda a,b:sum(x*y for x,y in zip(a,b)); ln=lambda a:math.sqrt(dot(a,a)); un=lambda a:[x/ln(a) for x in a]
cr=lambda a,b:[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
o=J['wrist']; Y=un(sub(J['middle'][0],o)); X=sub(J['little'][0],J['index'][0]); d=dot(X,Y); X=un([X[k]-d*Y[k] for k in range(3)]); Z=cr(X,Y)
m=J['middle']; k=186/(ln(sub(m[0],o))+sum(ln(sub(m[i+1],m[i])) for i in range(3)))
to=lambda p:[round(dot(sub(p,o),A)*k,2) for A in (X,Y,Z)]
ids=sorted({i for f in F for i in f}); at={i:n for n,i in enumerate(ids)}
out={'V':[to(V[i]) for i in ids],'F':[[at[i] for i in f] for f in F],'W':[{b:round(w/sum(W[i].values()),3) for b,w in W[i].items()} for i in ids],'J':{n:(to(p) if n in('wrist','elbow') else [to(q) for q in p]) for n,p in J.items()}}
json.dump(out,open(sys.argv[2],'w'),separators=(',',':'))
print(len(ids),'points',len(F),'faces'); print(json.dumps(out['J']))
