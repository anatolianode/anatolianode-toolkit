/** Read-only IceRoot public testnet comparison. No wallet or local node access. */
export const VERSION = '1.0.0';
export const CHAIN = 17668;
export const GENESIS = '355df584875be7a1f2d5c581afc3e6cb161e70fc9ea114922336139c16a9f454';
const ORIGIN = 'https://api-testnet.iceroot.com';
const ROUTES = new Set(['/api/network/status','/api/validator/list','/api/round/validators','/api/block','/indexer/api/network/status','/indexer/api/validator/reliability']);
export const DAYS = [30,90,365];
const uint = x => Number.isSafeInteger(x) && x >= 0;
const hash = x => typeof x === 'string' && /^[a-f0-9]{64}$/.test(x);
const validName = x => typeof x === 'string' && /^[a-z]{1,20}$/.test(x);
const address = x => typeof x === 'string' && /^tice1[0-9a-z]{20,100}$/.test(x);
const require = (ok, msg) => { if (!ok) throw new Error(msg); };
function stamp(x) {
  require(uint(x?.index) && hash(x?.hash),'Invalid block identifier');
  return {index:x.index, hash:x.hash};
}
export function weight(x) {
  require(typeof x === 'string' && /^\d{1,39}$/.test(x) && BigInt(x) < 2n**128n,'Invalid vote weight');
  return BigInt(x);
}
export function root(n) {
  const a = BigInt(n), sign = a < 0n ? '-' : '', s = (a < 0n ? -a : a).toString().padStart(19,'0');
  const decimal = s.slice(-18).replace(/0+$/,'');
  return sign + s.slice(0,-18) + (decimal ? '.'+decimal : '');
}
export async function read(path, fields = {}, fetcher = fetch) {
  require(ROUTES.has(path),'Endpoint not allowed');
  const res = await fetcher(ORIGIN+path, {
    method:'POST', credentials:'omit', redirect:'error', cache:'no-store', referrerPolicy:'no-referrer',
    headers:{'Content-Type':'application/json'}, signal:AbortSignal.timeout(15000),
    body:JSON.stringify({...fields,network_identifier:{blockchain:'iceroot',network:'testnet'}})
  });
  require(res.ok, path+' HTTP '+res.status+' — retry manually later');
  const reader = res.body.getReader(), decoder = new TextDecoder(); let bytes = 0, out = '';
  try {
    while (true) {
      const {done,value} = await reader.read(); if (done) break;
      bytes += value.byteLength;
      if (bytes > 3_000_000) { await reader.cancel(); throw Error('Response exceeds limit'); }
      out += decoder.decode(value,{stream:true});
    }
    return JSON.parse(out+decoder.decode());
  } finally { reader.releaseLock(); }
}
export function status(x) {
  require(x?.metadata?.chain_id === CHAIN && x?.genesis_block_identifier?.hash === GENESIS,'Wrong chain identity');
  const b=stamp(x.current_block_identifier), m=x.metadata;
  require(uint(m.finalized_height) && m.finalized_height<=b.index && uint(m.round) && m.round>0 && uint(m.seats) && m.seats>=1 && m.seats<=500 && x.sync_status?.current_index===b.index && typeof x.sync_status.synced==='boolean' && uint(x.current_block_timestamp),'Invalid network status');
  return {height:b.index,hash:b.hash,finalized:m.finalized_height,round:m.round,seats:m.seats,synced:x.sync_status.synced,timestamp:x.current_block_timestamp};
}
export function normalizeRow(v, round) {
  require(validName(v?.name) && address(v.address), 'Invalid validator identity');
  const r=v.ranking, a=v.attestation;
  let rank=null,voters=null,w=null,cutoff=null;
  if (r!=null && r.rank!=null && r.rank!==0) {
    require(uint(r.rank)&&r.rank>0&&r.round===round&&uint(r.voters)&&typeof r.within_cutoff==='boolean','Invalid or mixed-round ranking');
    rank=r.rank; voters=r.voters; w=weight(r.vote_weight).toString(); cutoff=r.within_cutoff;
  }
  const attRound=uint(a?.round)&&a.round<=round?a.round:null;
  const version=attRound!==null&&typeof a.software_version==='string'&&/^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/.test(a.software_version)&&a.software_version.length<=64?a.software_version:null;
  return {name:v.name,address:v.address,rank,voters,weight:w,cutoff,version,attRound};
}
export function captureModel(before,after,rawRows,roster) {
  require(before.synced&&after.synced,'Relay not synchronized');
  require(before.round===after.round&&before.seats===after.seats&&after.height>=before.height&&after.finalized>=before.finalized&&roster.round===after.round&&roster.seats===after.seats,'Round changed or height regressed; retry manually');
  require(Array.isArray(rawRows)&&rawRows.length<=1000&&Array.isArray(roster.validators)&&roster.validators.length===after.seats,'Incomplete roster');
  const rows=rawRows.map(v=>normalizeRow(v,after.round));
  require(new Set(rows.map(r=>r.name)).size===rows.length&&new Set(rows.map(r=>r.address)).size===rows.length,'Duplicate validator');
  const ranked=rows.filter(r=>r.rank!==null).sort((a,b)=>a.rank-b.rank);
  require(ranked.length>=after.seats&&ranked.every((r,i)=>r.rank===i+1&&r.cutoff===(i<after.seats)&&(i===0||BigInt(r.weight)<=BigInt(ranked[i-1].weight))),'Incomplete or inconsistent ranking');
  const byAddress=new Map(rows.map(r=>[r.address,r])), current=new Map(), positions=new Set();
  for(const r of roster.validators) {
    require(byAddress.get(r.address)?.name===r.name&&!current.has(r.address)&&uint(r.forging_position)&&r.forging_position<after.seats&&!positions.has(r.forging_position)&&[0,1].includes(r.blocks_produced),'Invalid roster row');
    current.set(r.address,r.blocks_produced);positions.add(r.forging_position);
  }
  return {...after,rows:rows.map(r=>({...r,active:current.has(r.address),produced:current.get(r.address)??null})).sort((a,b)=>(a.rank??Infinity)-(b.rank??Infinity)||a.name.localeCompare(b.name))};
}
export async function capture(call=read) {
  const before=status(await call('/api/network/status'));
  const rows=[];let total,offset=0,lastHeight=before.height;
  for(let page=0;page<10;page++) {
    const p=await call('/api/validator/list',{offset,limit:100});
    const b=stamp(p.block_identifier);
    require(b.index>=lastHeight&&Array.isArray(p.validators)&&uint(p.total_count)&&p.total_count<=1000&&p.validators.length<=100,'Invalid list');
    if(total!==undefined)require(total===p.total_count,'Validator count changed');
    total=p.total_count;lastHeight=b.index;rows.push(...p.validators);
    require(rows.length<=total,'List exceeds total');
    if(rows.length===total)break;
    require(p.validators.length>0&&p.next_offset===rows.length,'Incomplete list pagination');
    offset=p.next_offset;
  }
  require(rows.length===total,'Incomplete list');
  const roster=await call('/api/round/validators'),after=status(await call('/api/network/status'));
  const rb=stamp(roster.block_identifier);
  require(rb.index>=lastHeight&&rb.index<=after.height,'Roster stamp outside capture');
  return captureModel(before,after,rows,roster);
}
export function versionCoverage(snapshot) {
  const groups=new Map();
  for(const r of snapshot.rows.filter(r=>r.active)) {
    const recent=r.attRound!==null&&snapshot.round-r.attRound<=2;
    const key=recent&&r.version?r.version:'unknown';
    groups.set(key,(groups.get(key)||0)+1);
  }
  return [...groups].map(([version,count])=>({version,count})).sort((a,b)=>b.count-a.count||a.version.localeCompare(b.version));
}
export function voteDelta(before,after,row) {
  if(!before||after.height<before.height||after.round<before.round)return null;
  const old=before.rows.find(r=>r.address===row.address);
  if(!old||old.weight===null||row.weight===null)return null;
  return {weight:(BigInt(row.weight)-BigInt(old.weight)).toString(),voters:row.voters-old.voters,rank:old.rank-row.rank};
}
export function reliability(raw, anchor) {
  const b=stamp(raw?.block_identifier);
  require(b.index===anchor.index&&b.hash===anchor.hash&&raw.timestamp===anchor.timestamp,'Reliability anchor mismatch');
  require(Array.isArray(raw.windows)&&raw.windows.length===DAYS.length,'Incomplete reliability windows');
  const windows=DAYS.map(days=>{
    const xs=raw.windows.filter(w=>w.days===days);
    require(xs.length===1,'Missing or duplicate window');
    const w=xs[0];
    require([w.produced,w.missed,w.seated_seconds].every(uint)&&uint(w.produced+w.missed),'Invalid reliability counts');
    const total=w.produced+w.missed;
    const reported=uint(w.ppm)&&w.ppm<=1_000_000&&!w.reason&&total>0?w.ppm:null;
    const observed=total?Number(BigInt(w.produced)*1000000n/BigInt(total)):null;
    // Reported API rate is authoritative; a disagreement is a review, never a silently substituted percentage.
    require(reported===null||Math.abs(reported-observed)<=1,'Reliability rate mismatch');
    return {days,produced:w.produced,missed:w.missed,seatedSeconds:w.seated_seconds,reported,observed,reason:typeof w.reason==='string'?w.reason.slice(0,100):null};
  });
  return windows;
}
export async function compareHistory(selected,call=read) {
  require(Array.isArray(selected)&&selected.length>=1&&selected.length<=3&&new Set(selected.map(r=>r.address)).size===selected.length&&selected.every(r=>address(r.address)&&validName(r.name)),'Select one to three unique validators');
  const relay=status(await call('/api/network/status')),ix=status(await call('/indexer/api/network/status'));
  require(relay.synced&&ix.synced,'Public relay or indexer not synchronized');
  const h=Math.min(relay.finalized,ix.finalized);
  const block=(await call('/api/block',{block_identifier:{index:h}}))?.block;
  const id=stamp(block?.block_identifier);
  require(id.index===h&&uint(block.timestamp),'Invalid finalized anchor');
  const anchor={...id,timestamp:block.timestamp};
  const results=[];
  for (const row of selected) {
    try {
      const raw=await call('/indexer/api/validator/reliability',{validator_identifier:{address:row.address},block_identifier:{index:h},windows:[...DAYS]});
      results.push({name:row.name,address:row.address,windows:reliability(raw,anchor)});
    } catch(e) {
      results.push({name:row.name,address:row.address,error:String(e.message).slice(0,250)});
      // Stop after first error, especially HTTP 503; no automatic retry or extra load.
      break;
    }
  }
  return {anchor,results,indexerHeight:ix.height,relayHeight:relay.height};
}
export function fixture() {
  const make=(name,i,version,attRound,active,produced)=>({name,address:'tice1'+String(i).repeat(60),rank:i,voters:100-i*10,weight:String(BigInt(500-i*60)*10n**18n),cutoff:i<=3,version,attRound,active,produced});
  const rows=[make('examplealpha',1,'0.2.4',50,true,1),make('examplebeta',2,'0.2.3',49,true,0),make('examplegamma',3,null,null,false,null),make('exampledelta',4,'0.2.4',45,true,1)];
  return {height:2570,finalized:2530,round:50,seats:3,synced:true,timestamp:Date.UTC(2027,0,2),rows};
}
export function fixtureHistory(selected) {
  return {anchor:{index:2530,hash:'0'.repeat(64),timestamp:Date.UTC(2027,0,2)},results:selected.map((r,i)=>({name:r.name,address:r.address,windows:DAYS.map(days=>({days,produced:i===0?70:40,missed:i===0?0:2,seatedSeconds:32000,reported:i===0?null:952380,observed:i===0?1000000:952380,reason:i===0?'insufficient_history':null}))})),indexerHeight:2570,relayHeight:2570};
}
