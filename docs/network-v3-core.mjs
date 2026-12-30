import * as C from './intelligence-core.mjs';
export const FORMAT='anatolianode-network-v3';
export const ARCHIVE='https://raw.githubusercontent.com/anatolianode/anatolianode-toolkit/main/data/network-v3-daily.json';
export const ratio=(n,d)=>d===0n?null:Number(n*10000n/d);
export function totalRoot(n){const s=BigInt(n).toString().padStart(19,'0');return s.slice(0,-18)+(s.slice(-18).replace(/0+$/,'')?'.'+s.slice(-18).replace(/0+$/,''):'')}
export function validate(x){
 if(x?.format!==FORMAT||x.chain!==C.CHAIN||x.genesis!==C.GENESIS||typeof x.observed!=='string'||!Number.isFinite(Date.parse(x.observed))||![x.height,x.finalized,x.round,x.seats].every(C.uint)||x.finalized>x.height||x.seats<1||x.seats>500||typeof x.synced!=='boolean'||!Array.isArray(x.ranked)||x.ranked.length<x.seats||x.ranked.length>1000||!Array.isArray(x.active)||x.active.length!==x.seats||x.active.some(n=>!C.validName(n))||new Set(x.active).size!==x.active.length)throw Error('Invalid network snapshot');
 const names=new Set();let last=null;
 const ranked=x.ranked.map((r,i)=>{if(!C.validName(r?.name)||names.has(r.name)||r.round!==x.round||r.rank!==i+1||!C.uint(r.voters)||r.cutoff!==(i<x.seats))throw Error('Invalid ranked row');const w=C.amount(r.weight);if(last!==null&&w>last)throw Error('Invalid ranking order');last=w;names.add(r.name);return {name:r.name,rank:r.rank,round:r.round,voters:r.voters,weight:w.toString(),cutoff:r.cutoff}});
 return {format:FORMAT,chain:C.CHAIN,genesis:C.GENESIS,observed:new Date(x.observed).toISOString(),height:x.height,finalized:x.finalized,round:x.round,seats:x.seats,synced:x.synced,ranked,active:[...x.active]};
}
export async function capture({read=C.read,rankings=C.getRankings,now=()=>new Date()}={}){
 const before=C.status(await read(C.RELAY,'/network/status'));
 const list=await rankings();
 const roster=C.roster(await read(C.RELAY,'/round/validators'));
 const after=C.status(await read(C.RELAY,'/network/status'));
 if(before.round!==after.round||before.seats!==after.seats||list.round!==after.round||list.seats!==after.seats||roster.round!==after.round||after.height<before.height||after.finalized<before.finalized)throw Error('Round or height changed during capture; retry manually.');
 return validate({format:FORMAT,chain:C.CHAIN,genesis:C.GENESIS,observed:now().toISOString(),height:after.height,finalized:after.finalized,round:after.round,seats:after.seats,synced:after.synced,ranked:list.ranked,active:roster.names});
}
export function summarize(x,name){
 x=validate(x);const total=x.ranked.reduce((s,r)=>s+BigInt(r.weight),0n),top=x.ranked.slice(0,x.seats).reduce((s,r)=>s+BigInt(r.weight),0n);
 const candidate=x.ranked.find(r=>r.name===name);const active=x.active.includes(name);
 const gap=candidate&&x.ranked.length>x.seats?C.seatScenario(candidate,x.ranked,x.seats):null;
 return {round:x.round,height:x.height,finalized:x.finalized,lag:x.height-x.finalized,synced:x.synced,seats:x.seats,ranked:x.ranked.length,active:x.active.length,cutoff: x.ranked[x.seats-1].weight,total:total.toString(),topShareBps:ratio(top,total),candidate:candidate?{...candidate,active,strictGap:gap?.strictGap??null}:null};
}
export function compare(a,b){
 a=validate(a);b=validate(b);if(Date.parse(b.observed)<=Date.parse(a.observed))throw Error('Observations must be ordered');
 const prior=new Map(a.ranked.map(r=>[r.name,r])),activeA=new Set(a.active),activeB=new Set(b.active);
 const changes=b.ranked.filter(r=>prior.has(r.name)).map(r=>{const p=prior.get(r.name);return {name:r.name,rankChange:p.rank-r.rank,weightChange:(BigInt(r.weight)-BigInt(p.weight)).toString(),voterChange:r.voters-p.voters}});
 const entered=b.ranked.filter(r=>!prior.has(r.name)).map(r=>r.name),left=a.ranked.filter(r=>!b.ranked.some(q=>q.name===r.name)).map(r=>r.name);
 return {from:a.observed,to:b.observed,lagChange:(b.height-b.finalized)-(a.height-a.finalized),cutoffChange:(BigInt(b.ranked[b.seats-1].weight)-BigInt(a.ranked[a.seats-1].weight)).toString(),entered,left,activeEntered:b.active.filter(n=>!activeA.has(n)),activeLeft:a.active.filter(n=>!activeB.has(n)),changes};
}
export function observations(x,previous){
 const s=summarize(x,'');const rows=[];
 if(!s.synced)rows.push({code:'UNSYNCED',level:'REVIEW'});
 if(previous){const p=validate(previous);if(x.height<p.height||x.finalized<p.finalized)rows.push({code:'HEIGHT_REGRESSION',level:'REVIEW'});if(s.lag-(p.height-p.finalized)>=50)rows.push({code:'LAG_INCREASE',level:'REVIEW'});if(s.seats!==p.seats)rows.push({code:'SEATS_CHANGED',level:'INFO'});}
 return rows;
}
export function archiveRows(raw){if(!Array.isArray(raw)||raw.length>100)throw Error('Invalid daily archive');const seen=new Set();return raw.map(validate).sort((a,b)=>Date.parse(b.observed)-Date.parse(a.observed)).filter(x=>{const day=x.observed.slice(0,10);if(seen.has(day))return false;seen.add(day);return true;});}
