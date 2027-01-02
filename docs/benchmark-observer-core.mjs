// Independent passive IceRoot public testnet observer, v1.0.0.
export const VERSION='1.0.0';
export const CHAIN=17668;
export const GENESIS='355df584875be7a1f2d5c581afc3e6cb161e70fc9ea114922336139c16a9f454';
export const SLOT_MS=8000;
const EPOCH_MS=1797012000000;
const ORIGIN='https://api-testnet.iceroot.com';
export const PHASES=['before','during','after'];
export const WINDOWS=[6,12];
const check=(condition,message)=>{if(!condition)throw new Error(message)};
const uint=x=>Number.isSafeInteger(x)&&x>=0;
const hash=x=>typeof x==='string'&&/^[0-9a-f]{64}$/.test(x);
const timestamp=x=>uint(x)&&x>=EPOCH_MS&&x<=Date.UTC(2100,0,1);
function id(x){check(uint(x?.index)&&x.index>0&&hash(x.hash),'invalid_id');return {index:x.index,hash:x.hash}}
const slotTime=x=>timestamp(x)&&(x-EPOCH_MS)%SLOT_MS===0;
const maxBytes=8_000_000;
export async function read(route,height,fetcher=fetch){
  check(route==='/api/network/status'||route==='/api/block','route_not_allowed');
  check(route==='/api/block'?uint(height)&&height>0:height===undefined,'invalid_height');
  const body={network_identifier:{blockchain:'iceroot',network:'testnet'}};
  if(route==='/api/block')body.block_identifier={index:height};
  const res=await fetcher(ORIGIN+route,{method:'POST',credentials:'omit',redirect:'error',cache:'no-store',referrerPolicy:'no-referrer',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(12000)});
  check(res.ok,'http_'+res.status);
  check(res.body&&typeof res.body.getReader==='function','invalid_response');
  const reader=res.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});
  let total=0,out='';
  try{
    while(true){const {done,value}=await reader.read();if(done)break;
      total+=value.byteLength;if(total>maxBytes){await reader.cancel();throw new Error('response_too_large')}
      out+=decoder.decode(value,{stream:true});
    }
    return JSON.parse(out+decoder.decode());
  }finally{reader.releaseLock()}
}
export function normalizeStatus(raw){
  check(raw?.metadata?.chain_id===CHAIN&&raw.genesis_block_identifier?.hash===GENESIS&&raw.genesis_block_identifier?.index===1,'wrong_chain');
  const b=id(raw.current_block_identifier),f=raw.metadata.finalized_height;
  check(raw.sync_status?.synced===true&&raw.sync_status?.current_index===b.index,'not_synced');
  check(uint(f)&&f>=1&&f<=b.index&&slotTime(raw.current_block_timestamp),'invalid_status');
  return {height:b.index,hash:b.hash,finalized:f,timestamp:raw.current_block_timestamp};
}
export function normalizeBlock(raw,height){
  const b=raw?.block,ident=id(b?.block_identifier),p=id(b?.parent_block_identifier),m=b.metadata;
  check(ident.index===height&&p.index===height-1&&slotTime(b.timestamp)&&m?.finalized===true,'invalid_block');
  check(uint(m.number_of_transactions)&&uint(m.payload_length)&&uint(m.size)&&m.size>=m.payload_length,'invalid_block_metrics');
  // The API includes a synthetic block reward transaction; the header count excludes it.
  check(Array.isArray(b.transactions)&&b.transactions.every(t=>t?.metadata?.kind==='transaction'||t?.metadata?.kind==='block'),'unknown_transaction_kind');
  check(b.transactions.filter(t=>t.metadata.kind==='transaction').length===m.number_of_transactions,'transaction_count_mismatch');
  check(b.transactions.filter(t=>t.metadata.kind==='block').length<=1,'duplicate_block_record');
  return {height,hash:ident.hash,parentHash:p.hash,time:b.timestamp,tx:m.number_of_transactions,payload:m.payload_length,bytes:m.size};
}
function normalizedBlock(b){
  check(uint(b?.height)&&b.height>1&&hash(b.hash)&&hash(b.parentHash)&&slotTime(b.time)
    &&uint(b.tx)&&uint(b.payload)&&uint(b.bytes)&&b.bytes>=b.payload,'invalid_block_metrics');
  return {height:b.height,hash:b.hash,parentHash:b.parentHash,time:b.time,tx:b.tx,payload:b.payload,bytes:b.bytes};
}
function normalizedStatus(s){
  check(uint(s?.height)&&s.height>=1&&hash(s.hash)&&uint(s.finalized)&&s.finalized>=1&&s.finalized<=s.height&&slotTime(s.timestamp),'invalid_status');
  return {height:s.height,hash:s.hash,finalized:s.finalized,timestamp:s.timestamp};
}
export function validateCapture(c){
  check(c?.version===VERSION&&c.chain===CHAIN&&c.genesis===GENESIS&&['live','demo'].includes(c.source)&&PHASES.includes(c.phase)&&WINDOWS.includes(c.intervals),'invalid_capture');
  check(timestamp(c.observedAt)&&Array.isArray(c.blocks)&&c.blocks.length===c.intervals+1,'invalid_capture');
  const status=normalizedStatus(c.status),endStatus=normalizedStatus(c.endStatus),blocks=c.blocks.map(normalizedBlock);
  check(endStatus.height>=status.height&&endStatus.finalized>=status.finalized&&endStatus.timestamp>=status.timestamp,'status_regressed');
  check(status.height!==endStatus.height||(status.hash===endStatus.hash&&status.timestamp===endStatus.timestamp),'status_changed');
  check(blocks.at(-1).height===status.finalized&&blocks.at(-1).time<=status.timestamp,'anchor_mismatch');
  check(status.height!==status.finalized||(status.hash===blocks.at(-1).hash&&status.timestamp===blocks.at(-1).time),'anchor_mismatch');
  const seen=new Set();
  for(let i=0;i<blocks.length;i++){
    const b=blocks[i];check(!seen.has(b.hash),'duplicate_hash');seen.add(b.hash);
    if(i){const prev=blocks[i-1],delta=b.time-prev.time;
      check(b.height===prev.height+1&&b.parentHash===prev.hash&&delta>=SLOT_MS&&delta%SLOT_MS===0,'broken_chain_or_slot');
    }
  }
  return {version:VERSION,chain:CHAIN,genesis:GENESIS,source:c.source,phase:c.phase,intervals:c.intervals,observedAt:c.observedAt,status,endStatus,blocks};
}
export function metrics(input){
  const c=validateCapture(input),first=c.blocks[0],last=c.blocks.at(-1),count=c.intervals;
  const sample=c.blocks.slice(1),seconds=(last.time-first.time)/1000,slots=seconds/(SLOT_MS/1000);
  const totalTx=sample.reduce((sum,b)=>sum+b.tx,0),totalPayload=sample.reduce((sum,b)=>sum+b.payload,0);
  check(uint(totalTx)&&uint(totalPayload),'metric_overflow');
  return {startHeight:first.height,endHeight:last.height,startTime:first.time,endTime:last.time,seconds,produced:count,
    inferredMissed:slots-count,observedTPS:totalTx/seconds,meanBlockSeconds:seconds/count,
    totalTx,meanPayload:totalPayload/count,maxPayload:Math.max(...sample.map(b=>b.payload)),
    maxBlockBytes:Math.max(...sample.map(b=>b.bytes)),slotSuccess:count/slots,
    finalityGap:c.status.height-c.status.finalized,finalizedAgeSeconds:(c.status.timestamp-last.time)/1000,
    tipAgeSeconds:(c.observedAt-c.status.timestamp)/1000};
}
export const sleep=ms=>new Promise(r=>setTimeout(r,ms));
export async function capture(phase,intervals,{call=read,pause=sleep,onProgress=()=>{},now=Date.now}={}){
  check(PHASES.includes(phase)&&WINDOWS.includes(intervals),'invalid_capture');
  const status=normalizeStatus(await call('/api/network/status'));
  const observedAt=now();check(timestamp(observedAt),'invalid_clock');
  check(status.finalized>intervals+1,'not_enough_history');
  const blocks=[];
  // Single sequential sweep. No retries, no heavy indexer queries, no background polling.
  for(let h=status.finalized-intervals;h<=status.finalized;h++){
    await pause(800);
    blocks.push(normalizeBlock(await call('/api/block',h),h));
    onProgress(blocks.length,intervals+1);
  }
  await pause(800);
  const endStatus=normalizeStatus(await call('/api/network/status'));
  return validateCapture({version:VERSION,chain:CHAIN,genesis:GENESIS,source:'live',phase,intervals,observedAt,status,endStatus,blocks});
}
export function compare(captures){
  check(Array.isArray(captures)&&captures.length>=1&&captures.length<=3,'invalid_session');
  const cs=captures.map(validateCapture).sort((a,b)=>PHASES.indexOf(a.phase)-PHASES.indexOf(b.phase));
  check(new Set(cs.map(c=>c.phase)).size===cs.length,'duplicate_phase');
  check(cs.every(c=>c.source===cs[0].source&&c.intervals===cs[0].intervals),'mixed_source_or_window');
  for(let i=1;i<cs.length;i++){
    const [a,b]=[cs[i-1],cs[i]];
    check(a.blocks.at(-1).height<=b.blocks[0].height&&a.blocks.at(-1).time<=b.blocks[0].time&&a.observedAt<=b.observedAt,'overlapping_or_out_of_order');
    if(a.blocks.at(-1).height===b.blocks[0].height)check(a.blocks.at(-1).hash===b.blocks[0].hash&&a.blocks.at(-1).time===b.blocks[0].time,'boundary_mismatch');
  }
  return cs;
}
export function exportSession(captures){
  return {format:'anatolianode-benchmark-observer',version:VERSION,captures:compare(captures)};
}
export function importSession(data){
  check(data?.format==='anatolianode-benchmark-observer'&&data.version===VERSION,'invalid_session');
  return compare(data.captures);
}
function demoHash(height){return height.toString(16).padStart(64,'0')}
export function demo(intervals=6){
  check(WINDOWS.includes(intervals),'invalid_capture');
  return PHASES.map((phase,j)=>{
    const start=1000+100*j,base=EPOCH_MS+SLOT_MS*(2000+200*j);
    const blocks=Array.from({length:intervals+1},(_,i)=>{
      const tx=i===0?0:[4,67,10][j]+i%3;
      return {height:start+i,hash:demoHash(start+i),parentHash:demoHash(start+i-1),
        time:base+SLOT_MS*(i+(j===1&&i>=3?1:0)),tx,payload:tx*900,bytes:3500+tx*900};
    });
    const last=blocks.at(-1),status={height:last.height+50,hash:demoHash(last.height+50),finalized:last.height,timestamp:last.time+400000};
    return validateCapture({version:VERSION,chain:CHAIN,genesis:GENESIS,source:'demo',phase,intervals,observedAt:status.timestamp+3000,status,endStatus:status,blocks});
  });
}
