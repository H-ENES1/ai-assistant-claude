# SPDX-License-Identifier: AGPL-3.0-or-later
import json, numpy as np, hashlib, re
R=json.load(open('oz.json')); K=json.load(open('k55.json'))
for r in K:
    if r['nc']: continue
    r['src']='k'+r['m']; R.append(r)
R=[r for r in R if r['type'] not in('translate','rewrite')]
F=['lp','code','terse','q','list','short','cx','specL','hasPrev','prevL','prevLast','qs']
T=['explain','writing','data_analysis','code_fix','short_qa','research','math','code_write','file_create','summarize']
for r in R: r['f']['qs']=r['f']['short']*(r['type'] in('short_qa','math','research','explain'))*r['f']['q']
def g(r): return r['id'] if r['src']=='wild' or r['src'][0]=='k' else r['id'].replace('ae35','ae').replace('aeop','ae')
S=['wild','ae35','aeop','khaiku','ksonnet','kopus']
src=np.array([r['src'] for r in R]); y=np.array([np.log(r['o']) for r in R])
w=np.array([dict(wild=1,ae35=.5,aeop=.5,khaiku=.7,ksonnet=1.2,kopus=1.2)[s] for s in src])
A=np.array([[1]+[r['f'][k] for k in F]+[1.*(r['type']==t) for t in T]+[1.*(r['src']==s) for s in S[1:]] for r in R],float)
P=np.array([0]+[3]*len(F)+[6]*len(T)+[.5]*5,float)
def fit(m): W=w[m][:,None]; return np.linalg.solve(A[m].T@(A[m]*W)+np.diag(P),A[m].T@(y[m]*w[m]))
fold=np.array([int(hashlib.md5(g(r).encode()).hexdigest(),16)%5 for r in R]); p=np.zeros(len(y)); c0=np.zeros(len(y))
for f in range(5):
    m=fold!=f; b=fit(m); p[~m]=A[~m]@b
    for s in S: c0[(~m)&(src==s)]=y[m&(src==s)].mean()
old=np.array([r['mu'] for r in R]); 
for s in S:
    k=src==s; print(s,k.sum(),'yeni sd %.2f'%(y-p)[k].std(),'eski %.2f'%(y-old)[k].std(),'sabit %.2f'%(y-c0)[k].std())
hp=np.array([r['f']['hasPrev']==1 for r in R]); print('geçmişli',hp.sum(),'yeni %.2f eski %.2f sabit %.2f'%((y-p)[hp].std(),(y-old)[hp].std(),(y-c0)[hp].std()))
b=fit(np.ones(len(y),bool)); names=['c']+F+T+S[1:]; print({k:round(float(v),3) for k,v in zip(names,b)})
e=y-p; print('tür sd',{t:(int(sum(r['type']==t for r in R)),round(float(e[[r['type']==t for r in R]].std()),2)) for t in T})
sh=np.array([r['f']['short'] for r in R]); print('kısa istem sd',round(e[sh>.7].std(),2),(sh>.7).sum(),'uzun',round(e[sh<=0].std(),2))
json.dump({'b':{k:float(v) for k,v in zip(names,b)}},open('b.json','w'))
