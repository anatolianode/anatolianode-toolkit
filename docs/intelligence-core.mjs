/** AnatoliaNode — public testnet, read-only; exact base-unit arithmetic. */
export const CHAIN=17668, GENESIS='355df584875be7a1f2d5c581afc3e6cb161e70fc9ea114922336139c16a9f454';
export const RELAY='https://api-testnet.iceroot.com/api', INDEXER='https://api-testnet.iceroot.com/indexer/api';
export const NETWORK={blockchain:'iceroot',network:'testnet'};
export const uint=n=>Number.isSafeInteger(n)&&n>=0;
export const amount=x=>{if(typeof x!=='string'||!/^\d{1,39}$/.test(x)||BigInt(x)>((1n<<128n)-1n))throw Error('Invalid unsigned base-unit amount');return BigInt(x)};
export const root=x=>{let n=amount(String(x)),s=n.toString().padStart(19,'0');return s.slice(0,-18)+ (s.slice(-18).replace(/0+$/,'')?'.'+s.slice(-18).replace(/0+$/,''):'')};
export const decimal=x=>{if(typeof x!=='string'||!/^\d{1,21}(\.\d{1,18})?$/.test(x))throw Error('Invalid tROOT decimal');const [a,b='']=x.split('.');return amount(a+b.padEnd(18,'0'))};
export const validName=x=>typeof x==='string'&&/^[a-z]{1,20}$/.test(x);
const hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
export function status(raw){
  const m=raw?.metadata,b=raw?.current_block_identifier,s=raw?.sync_status;
  if(m?.chain_id!==CHAIN||raw?.genesis_block_identifier?.hash!==GENESIS)throw Error('Unexpected chain identity');
  if(!uint(b?.index)||!hash(b.hash)||!uint(m.finalized_height)||m.finalized_height>b.index||s?.current_index!==b.index||!uint(m.round)||!uint(m.seats)||m.seats<1||m.seats>500)throw Error('Invalid status fields');
  return {height:b.index,hash:b.hash,finalized:m.finalized_height,round:m.round,seats:m.seats,synced:s.synced===true,release:typeof m.release==='string'?m.release.slice(0,100):null};
}
export function ranking(v){
  const r=v?.ranking;
  if(!validName(v?.name)||!uint(r?.round)||!uint(r?.rank)||r.rank<1||!uint(r.voters))throw Error('Invalid ranked validator');
  const cutoff=r.within_cutoff??r.seated;
  if(typeof cutoff!=='boolean')throw Error('Missing cutoff status');
  if(typeof r.within_cutoff==='boolean'&&typeof r.seated==='boolean'&&r.within_cutoff!==r.seated)throw Error('Cutoff alias differs');
  return {name:v.name,round:r.round,rank:r.rank,voters:r.voters,weight:amount(r.vote_weight).toString(),cutoff};
}
export function roster(raw){
  if(!uint(raw?.round)||!Array.isArray(raw.validators)||raw.validators.length<1||raw.validators.length>500)throw Error('Invalid roster');
  const names=raw.validators.map(v=>v.name);
  if(names.some(n=>!validName(n))||new Set(names).size!==names.length)throw Error('Duplicate or invalid roster names');
  return {round:raw.round,names};
}
export function compact(start,end,r,ro,source='live',observed=new Date().toISOString()){
  if(start.round!==end.round||r.round!==end.round||ro.round!==end.round||start.seats!==end.seats)throw Error('Round rolled over — retry later');
  if(ro.names.length!==end.seats||end.finalized<start.finalized)throw Error('Review roster or finality consistency');
  return {format:'anatolianode-intelligence-v1',source,observed,chain:CHAIN,genesis:GENESIS,name:r.name,height:end.height,hash:end.hash,finalized:end.finalized,round:end.round,seats:end.seats,synced:end.synced,rank:r.rank,voters:r.voters,weight:r.weight,cutoff:r.cutoff,active:ro.names.includes(r.name),release:end.release};
}
export function validateHistory(x){
  if(x?.format!=='anatolianode-intelligence-v1'||x.chain!==CHAIN||x.genesis!==GENESIS||!validName(x.name)||!Number.isFinite(Date.parse(x.observed))||![x.height,x.finalized,x.round,x.seats,x.rank,x.voters].every(uint)||x.finalized>x.height||x.rank<1||x.seats<1||x.seats>500||!hash(x.hash)||typeof x.cutoff!=='boolean'||typeof x.active!=='boolean')throw Error('Invalid history record');
  return {...x,weight:amount(x.weight).toString()};
}
export function seatScenario(candidate,competitors,seats,addition='0'){
  if(!uint(seats)||seats<1||seats>500||!Array.isArray(competitors)||competitors.length<seats)throw Error('Complete cutoff sample required');
  const seen=new Set(), others=[];
  for(const c of competitors){if(!validName(c.name)||seen.has(c.name)||c.round!==candidate.round)throw Error('Mixed round or duplicate candidate');seen.add(c.name);if(c.name!==candidate.name)others.push(amount(c.weight))}
  if(others.length<seats)throw Error('Insufficient competing validators');
  others.sort((a,b)=>a>b?-1:a<b?1:0);
  const cutoff=others[seats-1],w=amount(candidate.weight),projected=w+amount(addition);
  const strictGap=cutoff>=w?cutoff-w+1n:0n;
  const ahead=others.filter(v=>v>projected).length,ties=others.filter(v=>v===projected).length;
  return {cutoff:cutoff.toString(),strictGap:strictGap.toString(),projected:projected.toString(),bestRank:ahead+1,worstRank:ahead+ties+1,inside:ahead+ties<seats?'yes':ahead>=seats?'no':'tie-dependent'};
}
export function compareFinalized(relay,indexer,left,right){
  if(indexer?.chain_id!==CHAIN||indexer.genesis_hash!==GENESIS)throw Error('Indexer identity mismatch');
  const ix=indexer.indexed_block_identifier?.index;
  if(!uint(ix)||!uint(relay.finalized))throw Error('Invalid comparison height');
  const h=Math.min(ix,relay.finalized);
  const a=left?.block?.block_identifier,b=right?.block?.block_identifier;
  if(a?.index!==h||b?.index!==h||!hash(a.hash)||!hash(b.hash))throw Error('Responses not at identical requested height');
  return {height:h,relayHash:a.hash,indexerHash:b.hash,result:a.hash===b.hash?'PASS':'REVIEW',note:'Relay and indexer may share infrastructure; not independent operators.'};
}
export function auditPayout(rows){
  if(!Array.isArray(rows)||!rows.length||rows.length>10000)throw Error('Provide one completed interval, one row per voter');
  const seen=new Set();let expected=0n,received=0n,credited=0n;
  const detail=rows.map(r=>{if(typeof r.voter!=='string'||!r.voter.trim()||r.voter.length>128||seen.has(r.voter))throw Error('Duplicate or invalid voter');seen.add(r.voter);const owed=amount(r.expected),paid=amount(r.received),credit=paid<owed?paid:owed;expected+=owed;received+=paid;credited+=credit;return {voter:r.voter,expected:owed.toString(),received:paid.toString(),credit:credit.toString(),shortfall:(owed-credit).toString()}});
  return {expected:expected.toString(),received:received.toString(),credited:credited.toString(),shortfall:(expected-credited).toString(),coverageBps:expected===0n?null:Number(credited*10000n/expected),detail};
}
const allowed=new Set(['/network/status','/validator','/validator/list','/round/validators','/block','/indexer/status','/validator/rounds','/validator/sharing']);
export async function request(base,path,extra={},net=NETWORK){
  if(![RELAY,INDEXER].includes(base)||!allowed.has(path))throw Error('Read-only endpoint not allowed');
  const res=await fetch(base+path,{method:'POST',credentials:'omit',cache:'no-store',redirect:'error',headers:{'Content-Type':'application/json'},body:JSON.stringify({network_identifier:net,...extra}),signal:AbortSignal.timeout(10000)});
  const txt=await res.text();if(txt.length>3_000_000)throw Error('Response too large');const data=JSON.parse(txt);return {http:res.status,data};
}
export async function read(base,path,extra={}){const r=await request(base,path,extra);if(r.http!==200)throw Error(path+' HTTP '+r.http);return r.data}
export async function capture(name){
  if(!validName(name))throw Error('Use 1–20 lowercase letters');
  const start=status(await read(RELAY,'/network/status')),ro=roster(await read(RELAY,'/round/validators')),r=ranking((await read(RELAY,'/validator',{validator_identifier:{name}})).validator),end=status(await read(RELAY,'/network/status'));
  if(r.name!==name)throw Error('Validator identity mismatch');return compact(start,end,r,ro);
}
export async function getRankings(){
  const before=status(await read(RELAY,'/network/status'));
  const rows=[];let offset=0,total;
  for(let page=0;page<10;page++){
    const data=await read(RELAY,'/validator/list',{offset,limit:100});
    if(!Array.isArray(data.validators)||!uint(data.total_count)||data.total_count>1000)throw Error('Unexpected validator listing schema');
    if(total!==undefined&&total!==data.total_count)throw Error('List count changed');
    total=data.total_count;rows.push(...data.validators);
    if(rows.length===total)break;
    if(!data.validators.length||rows.length>total)throw Error('Incomplete listing');
    offset+=data.validators.length;
  }
  const after=status(await read(RELAY,'/network/status'));
  if(before.round!==after.round||rows.length!==total||before.seats!==after.seats)throw Error('Inconsistent list capture');
  const ranked=rows.filter(v=>uint(v.ranking?.rank)&&v.ranking.rank>0).map(ranking).sort((a,b)=>a.rank-b.rank);
  if(new Set(ranked.map(r=>r.name)).size!==ranked.length||ranked.some(r=>r.round!==after.round))throw Error('Mixed round or duplicate names');
  if(ranked.some((r,i)=>r.rank!==i+1||(i>0&&BigInt(r.weight)>BigInt(ranked[i-1].weight))))throw Error('Rank sequence or weight ordering invalid');
  const top=ranked.filter(r=>r.cutoff).sort((a,b)=>a.rank-b.rank);
  if(top.length!==after.seats||top.some((r,i)=>r.rank!==i+1))throw Error('Cutoff rankings incomplete');
  return {ranked,round:after.round,seats:after.seats,observed:new Date().toISOString()};
}
export async function compareLive(){
  const s=status(await read(RELAY,'/network/status')),ix=await read(INDEXER,'/indexer/status');
  if(ix.chain_id!==CHAIN||ix.genesis_hash!==GENESIS||!uint(ix.indexed_block_identifier?.index))throw Error('Indexer identity/status invalid');
  const h=Math.min(s.finalized,ix.indexed_block_identifier.index), id={block_identifier:{index:h}};
  return compareFinalized(s,ix,await read(RELAY,'/block',id),await read(INDEXER,'/block',id));
}
export async function regression(call=request){
  const checks=[];async function check(name,fn){try{const result=await fn();checks.push({name,state:result?'PASS':'REVIEW'})}catch(e){checks.push({name,state:'REVIEW',detail:e.message})}}
  await check('Network identity and finality',async()=>{const r=await call(RELAY,'/network/status');return r.http===200&&!!status(r.data)});
  await check('Wrong network rejected',async()=>{const r=await call(RELAY,'/network/status',{}, {...NETWORK,network:'invalid-network'});return r.http===400&&r.data.code===1001&&r.data.retriable===false});
  await check('Invalid validator name rejected',async()=>{const r=await call(RELAY,'/validator',{validator_identifier:{name:'!'}});return r.http===400&&r.data.code===1000&&r.data.retriable===false});
  await check('Roster uniqueness',async()=>{const r=await call(RELAY,'/round/validators');return r.http===200&&!!roster(r.data)});
  return checks;
}
