# SPDX-License-Identifier: AGPL-3.0-or-later
# ozellik.mjs çıktısından (oz.json) LENGTH katsayılarını bulur → length.json
import json,numpy as np,sys
R=json.load(open('oz.json')); R=[r for r in R if r['src']!='aeop' and not r['echo']>0 and not(r['type'] in('translate','rewrite'))]
from sklearn.linear_model import Ridge
from sklearn.model_selection import KFold
y=np.array([r['y'] for r in R]);mu=np.array([r['mu'] for r in R]);wild=np.array([r['src']=='wild' for r in R]);hp=np.array([r['hasPrev'] for r in R])
C=[k for k in R[0] if k.startswith('c_')]
OLD=['lp','lp2','code','terse','q','list','short','lh','cx','specL','hasPrev','prevL','prevLast']
NEW=OLD+['spec','items','ands','qs']+C
types=['explain','writing','data_analysis','code_fix','short_qa','research','math','code_write','file_create','summarize']
def mat(F,ex=True):
    M=[[r[f] for f in F] for r in R]; M=np.array(M,float)
    if ex:
        sp=np.array([max(0,r['specL']+.9) if r['spec'] else 0 for r in R]); M=np.c_[M,sp]
    return np.c_[M,[[r['type']==t for t in types] for r in R]]
rob=lambda e:f"sd {e.std():.3f}  %10–90 {np.percentile(e,90)-np.percentile(e,10):.3f} → {np.exp(np.percentile(e,90)-np.percentile(e,10)):.2f}×"
def cv(X,al=8,seeds=(0,1,2)):
    P=np.zeros(len(y))
    for s in seeds:
        for a,b in KFold(5,shuffle=True,random_state=s).split(X): 
            m=Ridge(alpha=al).fit(X[a],y[a]); P[b]+=m.predict(X[b])/len(seeds)
    return P
import json; Z=1.2816
def r3(x): return round(float(x),3)
# gerçek kullanıcı (wild) hedef: ae örnekleri daha düşük ağırlık + kaynak kuklası
W=np.where(wild,1.0,0.6); X=np.c_[mat(NEW),(~wild).astype(float)]
def cvp(al,w=W,X=X):
    P=np.zeros(len(y))
    for s in range(4):
        for a,b in KFold(5,shuffle=True,random_state=s).split(X): P[b]+=Ridge(alpha=al).fit(X[a],y[a],sample_weight=w[a]).predict(X[b])/4
    return P
for al in(5,15,40): 
    e=y-cvp(al); print(al,'wild',rob(e[wild]),'ort',e[wild].mean().round(3),'ae',rob(e[~wild]))
al=15; m=Ridge(alpha=al).fit(X,y,sample_weight=W); e=y-cvp(al); names=NEW+['specBig']
VF=['lp','short','cx','hasPrev','spec','items','ands','lh']+C
V=np.array([[r[f] for f in VF]+[r['type']==t for t in types] for r in R],float); pm=m.predict(X); VV=np.c_[V,pm-6,(~wild).astype(float)]
# değişken belirsizlik: çapraz doğrulama
P=np.zeros(len(y)); lz=np.log(np.maximum(abs(e),.05))
for s in range(4):
    for a,b in KFold(5,shuffle=True,random_state=50+s).split(X): P[b]+=Ridge(alpha=100).fit(VV[a],lz[a],sample_weight=W[a]).predict(VV[b])/4
sa=np.exp(P); k=np.percentile((abs(e)/sa)[wild],80)/Z; sd=sa*k
for n,M in(('wild',wild),('ae',~wild)): print(n,'kapsama',(abs(e)<=Z*sd)[M].mean().round(3),'ortanca genişlik',np.exp(np.median(2*Z*sd[M])).round(2))
s0=np.percentile(abs(e)[wild],80)/Z; print('sabit sd wild',s0.round(3),np.exp(2*Z*s0).round(2))
cw=y-mu; print('bugünkü formül wild: kapsama',(abs(cw-0)<=Z*np.array([r['sd'] for r in R]))[wild].mean().round(3),'genişlik',np.exp(np.median(2*Z*np.array([r['sd'] for r in R])[wild])).round(2))
q=Ridge(alpha=100).fit(VV,lz,sample_weight=W); nb=len(names)
out=dict(c=r3(m.intercept_),b={n:r3(v) for n,v in zip(names,m.coef_[:nb])},type={t:r3(v) for t,v in zip(types,m.coef_[nb:-1])},
 v=dict(c=r3(q.intercept_+np.log(k)),mu=r3(q.coef_[-2]),b={n:r3(v) for n,v in zip(VF,q.coef_[:len(VF)])},type={t:r3(v) for t,v in zip(types,q.coef_[len(VF):-2])}))
json.dump(out,open('length.json','w'),indent=1); print('ae farkı',m.coef_[-1].round(2),'c',out['c'],'vc',out['v']['c'])
