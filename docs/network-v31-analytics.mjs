import {validate,archiveRows,compare,summarize} from './network-v3-core.mjs';
export const VERSION='v1.3.1';
const sum=rows=>rows.reduce((n,r)=>n+BigInt(r.weight),0n);
export function distribution(snapshot){
 const x=validate(snapshot),total=sum(x.ranked),top=x.ranked.slice(0,x.seats),outside=x.ranked.slice(x.seats);
 return [ {key:'top',weight:sum(top),count:top.length},{key:'outside',weight:sum(outside),count:outside.length} ].map(r=>({...r,weight:r.weight.toString(),bps:total===0n?null:Number(r.weight*10000n/total)}));
}
export function cutoffProgress(weight,cutoff){
 const w=BigInt(weight),c=BigInt(cutoff);
 if(c===0n)return null;
 const bps=w*10000n/c;
 return {bps:bps.toString(),barBps:Number(bps>10000n?10000n:bps)};
}
export function dailyWindow(raw,days,name){
 if(![7,30,90].includes(days))throw Error('Invalid window');
 const ordered=archiveRows(raw);if(!ordered.length)return [];
 const end=Date.parse(ordered[0].observed.slice(0,10)+'T00:00:00Z');
 const start=end-(days-1)*86400000;
 return ordered.filter(x=>Date.parse(x.observed)>=start).reverse().map(x=>{
 const s=summarize(x,name);return {date:x.observed.slice(0,10),offset:(Date.parse(x.observed.slice(0,10)+'T00:00:00Z')-start)/86400000,rank:s.candidate?.rank??null,weight:s.candidate?.weight??null,cutoff:s.cutoff,lag:s.lag,voters:s.candidate?.voters??null,active:x.active.includes(name)};
 });
}
export function movements(a,b,limit=5){
 const d=compare(a,b);
 const cmp=(a,b)=>BigInt(a.weightChange)>BigInt(b.weightChange)?-1:BigInt(a.weightChange)<BigInt(b.weightChange)?1:a.name.localeCompare(b.name);
 return {...d,gainers:d.changes.filter(r=>BigInt(r.weightChange)>0n).sort(cmp).slice(0,limit),losers:d.changes.filter(r=>BigInt(r.weightChange)<0n).sort((a,b)=>-cmp(a,b)).slice(0,limit)};
}
