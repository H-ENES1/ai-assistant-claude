// SPDX-License-Identifier: AGPL-3.0-or-later
// veri.mjs çıktısındaki her istemin özellikleri (metin yalnızca fit.py ile incelemek için yerelde kalır; oz.json depoya girmez)
import fs from "fs";
const E="../../extension/lib/"; const [N,L,C,TK]=await Promise.all(["forecast.js","length.js","classify.js","tokens.js"].map(x=>import(E+x)));
const zero={outputAdjust:()=>({mean:0,sd:0})}; const R=JSON.parse(fs.readFileSync("veri.json")); const out=[];
for(const x of R){const cls=C.classify(x.q,{attachments:[]}),pt=TK.estimateTokens(x.q),len=L.lengthFeatures(x.q,cls,{promptTokens:pt,prev:x.prev}),p=N.outputPrior(cls,{promptTokens:pt,len},zero);out.push({src:x.src,t:x.q,y:Math.log(x.o),mu:p.mu,sd:p.sd,type:cls.type,conf:cls.confidence,...len,np:x.prev.length,pvar:x.prev.length>1?Math.sqrt(x.prev.map(Math.log).reduce((s,v,i,a)=>s+(v-a.reduce((q,w)=>q+w,0)/a.length)**2,0)/x.prev.length):0});}
fs.writeFileSync("oz.json",JSON.stringify(out));
