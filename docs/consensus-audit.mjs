/** Multi-operator finalized checkpoint audit. No network access or signatures. */
import {CHAIN,GENESIS,status} from './intelligence-core.mjs';
import {validateFinalityEvidence,makeFinalityEvidence} from './evidence-core.mjs';
export const VERSION='0.1.0';
export const MAX_RECORDS=500, MAX_FILES=100, MAX_FILE_BYTES=1_048_576, MAX_TOTAL_BYTES=5_242_880;
const operatorPattern=/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;
const utcPattern=/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/;
const byText=(a,b)=>a<b?-1:a>b?1:0;
function normalizedTimestamp(value){
 if(typeof value!=='string'||!utcPattern.test(value))throw Error('Expected UTC ISO timestamp');
 const time=Date.parse(value);if(!Number.isFinite(time))throw Error('Invalid UTC timestamp');
 const canonical=new Date(time).toISOString();
 if(canonical!==value.replace(/Z$/,value.includes('.')?'Z':'.000Z'))throw Error('Invalid calendar date');
 return canonical;
}
function normalize(record){
 if(typeof record?.operator!=='string'||!operatorPattern.test(record.operator))throw Error('Use a public operator label (letters, digits, _ or -; 1–64 characters)');
 const observed=normalizedTimestamp(record.observed);
 const checkpoint=validateFinalityEvidence(record), s=status(record.status);
 if(typeof record.status.sync_status.synced!=='boolean')throw Error('Missing or invalid sync flag');
 if(checkpoint.height===s.height&&checkpoint.hash!==s.hash)throw Error('Checkpoint disagrees with reported tip at identical height');
 return {operator:record.operator.toLowerCase(),observed,height:checkpoint.height,hash:checkpoint.hash,tip:s.height,finalized:s.finalized,synced:s.synced};
}
export function parseEvidenceTexts(texts){
 if(!Array.isArray(texts)||!texts.length||texts.length>MAX_FILES)throw Error('Select 1–100 evidence files');
 let bytes=0;const records=[];
 for(const [i,txt] of texts.entries()){
   if(typeof txt!=='string')throw Error('Invalid file content');
   const size=new TextEncoder().encode(txt).length;
   bytes+=size;if(size>MAX_FILE_BYTES||bytes>MAX_TOTAL_BYTES)throw Error('Evidence files exceed the size limit');
   let parsed;try{parsed=JSON.parse(txt)}catch{throw Error('File '+(i+1)+' is not valid JSON')}
   if(Array.isArray(parsed))records.push(...parsed.slice(0,MAX_RECORDS+1));else records.push(parsed);
   if(records.length>MAX_RECORDS)throw Error('Maximum 500 evidence records');
 }
 if(!records.length)throw Error('No evidence records found');
 return records;
}
export function auditEvidence(records){
 if(!Array.isArray(records)||!records.length||records.length>MAX_RECORDS)throw Error('Supply 1–500 evidence records');
 const accepted=[],rejected=[],seen=new Set();let duplicates=0;
 for(const [index,record] of records.entries()){
   let r;try{r=normalize(record)}catch(e){rejected.push({record:index+1,reason:e.message});continue}
   const key=JSON.stringify(r);
   if(seen.has(key)){duplicates++;continue} seen.add(key);accepted.push(r);
 }
 const synced=accepted.filter(r=>r.synced),unsynced=accepted.length-synced.length;
 const buckets=new Map(),operatorHistory=new Map();
 for(const r of synced){
   if(!buckets.has(r.height))buckets.set(r.height,[]);
   buckets.get(r.height).push(r);
   if(!operatorHistory.has(r.operator))operatorHistory.set(r.operator,[]);
   operatorHistory.get(r.operator).push(r);
 }
 const checkpoints=[...buckets].sort((a,b)=>a[0]-b[0]).map(([height,rows])=>{
   const groups=new Map(),operators=new Map();
   for(const r of rows){
     if(!groups.has(r.hash))groups.set(r.hash,new Set());
     groups.get(r.hash).add(r.operator);
     if(!operators.has(r.operator))operators.set(r.operator,new Set());
     operators.get(r.operator).add(r.hash);
   }
   const hashes=[...groups].sort((a,b)=>byText(a[0],b[0])).map(([hash,names])=>({hash,operators:[...names].sort(byText)}));
   const conflictingOperators=[...operators].filter(([,hashes])=>hashes.size>1).map(([name])=>name).sort(byText);
   return {height,observations:rows.length,declaredOperators:operators.size,hashes,conflictingOperators,
     result:hashes.length>1?'REVIEW':operators.size>1?'MATCH_UNVERIFIED':'SINGLE_SOURCE_UNVERIFIED'};
 });
 const regressions=[];
 for(const [operator,rows] of [...operatorHistory].sort((a,b)=>byText(a[0],b[0]))){
   const byTime=new Map();
   for(const r of rows){
     if(!byTime.has(r.observed))byTime.set(r.observed,new Set());
     byTime.get(r.observed).add(r.finalized);
   }
   let highest=-1;
   for(const [observed,values] of [...byTime].sort((a,b)=>byText(a[0],b[0]))){
     const low=Math.min(...values),high=Math.max(...values);
     if(values.size>1)regressions.push({operator,observed,code:'AMBIGUOUS_TIMESTAMP',minimum:low,maximum:high});
     if(low<highest)regressions.push({operator,observed,code:'FINALIZED_HEIGHT_REGRESSION',previousHigh:highest,reported:low});
     highest=Math.max(highest,high);
   }
 }
 const matching=checkpoints.filter(c=>c.result==='MATCH_UNVERIFIED').length;
 const conflicting=checkpoints.filter(c=>c.result==='REVIEW').length;
 const single=checkpoints.length-matching-conflicting;
 const result=conflicting||regressions.length?'REVIEW':!matching?'NO_COMPARABLE_CHECKPOINTS':
   rejected.length||unsynced||single?'INCOMPLETE_COVERAGE':'MATCH_UNVERIFIED';
 return {format:'anatolianode-consensus-audit-v1',version:VERSION,chain:CHAIN,genesis:GENESIS,result,
   counts:{input:records.length,accepted:accepted.length,duplicates,rejected:rejected.length,unsynced,declaredOperators:operatorHistory.size,checkpoints:checkpoints.length,matching,conflicting,single},
   checkpoints,regressions,rejected,
   limits:'Declared labels, sync state, times and hashes are unverified. Different labels do not prove independent operators. A mismatch or regression is a review candidate, not a confirmed consensus fault; no matches prove network-wide health.'};
}
export function sampleEvidence(){
 const build=(operator,height,hash,finalized,observed)=>makeFinalityEvidence(operator,
   {metadata:{chain_id:CHAIN,round:5,seats:53,finalized_height:finalized},genesis_block_identifier:{hash:GENESIS},
    current_block_identifier:{index:finalized+10,hash:'f'.repeat(64)},sync_status:{current_index:finalized+10,synced:true}},
   {block:{block_identifier:{index:height,hash:hash.repeat(64)}}},observed);
 return [
   build('example-alpha',100,'a',100,'2026-12-30T10:00:00Z'),
   build('example-beta',100,'a',100,'2026-12-30T10:01:00Z'),
   build('example-alpha',101,'b',101,'2026-12-30T10:02:00Z'),
   build('example-beta',101,'c',101,'2026-12-30T10:03:00Z'),
   build('example-alpha',102,'d',102,'2026-12-30T10:04:00Z')
 ];
}
