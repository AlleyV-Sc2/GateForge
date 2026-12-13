"use strict";
/* ============================================================ .ZAX / CObject TEXT FORMAT (Lionheart)
   Every Lionheart text resource (.zax maps, .txt, .can, …) is a dump of the same tree:
       TypeName
       {
           Key=Value
           Key=TypeName          ← nested object when the next line is "{"
           {
               …
           }
       }
   Tabs are cosmetic, nesting is by braces, keys may contain spaces, values may be empty.
   Parsed to plain nodes {type, f:[[key,value],…]} with every leaf kept as the raw string
   (no number coercion), so nothing is lost. Read as latin-1 (byte = char, lossless). */
const LHZ = {
  latin1(u8){
    let s=''; const CH=0x8000;
    for(let i=0;i<u8.length;i+=CH) s+=String.fromCharCode.apply(null, u8.subarray(i,i+CH));
    return s;
  },
  parse(text){
    const raw=text.split(/\r\n|\r|\n/), L=[];
    for(const l of raw){ let k=0; while(k<l.length && l.charCodeAt(k)===9) k++; const s=k?l.slice(k):l; if(s!=='') L.push(s); }
    if(L.length<2 || L[1]!=='{') throw new Error('not a Lionheart text resource');
    const root={type:L[0], f:[]}, stack=[root];
    let p=2;
    while(p<L.length && stack.length){
      const line=L[p++], cur=stack[stack.length-1];
      if(line==='}'){ stack.pop(); continue; }
      const eq=line.indexOf('=');
      if(eq<0) continue;                                    // tolerate stray lines
      const key=line.slice(0,eq), val=line.slice(eq+1);
      if(L[p]==='{'){ p++; const node={type:val, f:[]}; cur.f.push([key,node]); stack.push(node); }
      else cur.f.push([key,val]);
    }
    if(stack.length) throw new Error('unbalanced braces');
    return root;
  },
  get(node,key){ if(!node||!node.f) return undefined; for(const kv of node.f) if(kv[0]===key) return kv[1]; return undefined; },
  all(node,key){ const o=[]; if(node&&node.f) for(const kv of node.f) if(kv[0]===key) o.push(kv[1]); return o; },
  index(node){ const m=new Map(); if(node&&node.f) for(const kv of node.f) if(!m.has(kv[0])) m.set(kv[0],kv[1]); return m; },
  num(v,def){ const x=parseFloat(v); return Number.isFinite(x)?x:def; },
  isNode(v){ return !!(v && typeof v==='object' && v.f); },
};
if(typeof module!=='undefined') module.exports={LHZ};
