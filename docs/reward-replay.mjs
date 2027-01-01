/** Independent, exact arithmetic on operator-prepared testnet inputs; no chain access. */
import {CHAIN,GENESIS,amount,uint} from './intelligence-core.mjs';
export const VERSION='0.1.0', DAY=86_400_000, MAX_BYTES=5_242_880;
const MAX_U128=(1n<<128n)-1n, MAX_ROWS=50_000, MAX_BITS=16_384;
const name=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/.test(x);
const hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const fail=msg=>{throw Error(msg)};
const exact=v=>amount(v);
const bounded=(x,msg)=>x<=MAX_U128?x:fail(msg);
const gcd=(a,b)=>{while(b){const r=a%b;a=b;b=r}return a};
const less=(a,b)=>a<b?a:b;
const compareText=(a,b)=>a<b?-1:a>b?1:0;
function addFraction(a,w,total){
 if(!w||!total)return a;
 if(!a)return [w/gcd(w,total),total/gcd(w,total)];
 const [n,d]=a,g=gcd(d,total),nd=d/g*total,nn=n*(total/g)+w*(d/g),reduce=gcd(nn,nd);
 const den=nd/reduce;if(den.toString(2).length>MAX_BITS)fail('Exact rational complexity limit exceeded; use a smaller evidence batch');
 return [nn/reduce,den];
}
function list(x,max,label){if(!Array.isArray(x)||x.length>max)fail('Invalid or oversized '+label);return x}
const validTime=t=>uint(t)&&t<=8_640_000_000_000_000;
function windowTime(t,a,b){return validTime(t)&&t>=a&&t<b}
export function parseReplay(text){
 if(typeof text!=='string'||new TextEncoder().encode(text).length>MAX_BYTES)fail('JSON exceeds 5 MiB limit');
 try{return JSON.parse(text)}catch{fail('Invalid JSON')}
}
export function auditRewardReplay(input){
 if(input?.format!=='anatolianode-reward-replay-v1'||input.chain!==CHAIN||input.genesis!==GENESIS||
   input.complete!==true||input.noEarlierEligibleIntervals!==true||!name(input.validator)||!validTime(input.observedThroughMs))
   fail('Require testnet identity, declared complete history and no earlier eligible interval');
 const intervals=list(input.intervals,16,'intervals');if(!intervals.length)fail('Supply at least one closed interval');
 let budget=0;const count=n=>{budget+=n;if(budget>MAX_ROWS)fail('Evidence exceeds 50,000 rows')};
 let previousEnd=null,lastBlock=0,lastBlockTime=-1,lastSnapshot=0,lastSnapshotTime=-1;
 const blocksSeen=new Set(),blockHashes=new Set();
 const work=intervals.map((item,i)=>{
   const {startMs:s,endMs:e,payoutAddress,shareBps}=item??{},duration=e-s,deadline=e+duration;
   if(!validTime(s)||!validTime(e)||![DAY,DAY*7].includes(duration)||!validTime(deadline)||!name(payoutAddress)||!uint(shareBps)||shareBps>10000||
      input.observedThroughMs<deadline||(previousEnd!==null&&s!==previousEnd))
     fail('Intervals must be contiguous, ordered, resolved and observed through their grace periods');
   previousEnd=e;
   let forgerPayout=0n;const blocks=list(item.forgerBlocks,20_000,'forger blocks');count(blocks.length);
   for(const b of blocks){
     if(!uint(b?.height)||b.height<=lastBlock||!hash(b.hash)||blocksSeen.has(b.height)||blockHashes.has(b.hash)||!windowTime(b.timestampMs,s,e)||b.timestampMs<lastBlockTime||b.producer!==input.validator)
       fail('Malformed, duplicate, wrong-producer or out-of-order forger block');
     blocksSeen.add(b.height);blockHashes.add(b.hash);lastBlock=b.height;lastBlockTime=b.timestampMs;
     forgerPayout=bounded(forgerPayout+exact(b.payout),'Forger payout total exceeds u128');
   }
   const owed=forgerPayout*BigInt(shareBps)/10000n;
   const snapshots=list(item.snapshots,2000,'round snapshots');count(snapshots.length);
   const sums=new Map(),voterSet=new Set();let zeroRounds=0;
   for(const snapshot of snapshots){
     if(!uint(snapshot?.height)||snapshot.height<=lastSnapshot||!windowTime(snapshot.timestampMs,s,e)||snapshot.timestampMs<lastSnapshotTime)
       fail('Malformed or out-of-order round snapshot');
     lastSnapshot=snapshot.height;lastSnapshotTime=snapshot.timestampMs;
     const weights=list(snapshot.weights,1000,'voter weights');count(weights.length);
     let total=0n;const seen=new Set(),rows=[];
     for(const entry of weights){
       if(!name(entry?.voter)||seen.has(entry.voter))fail('Invalid or repeated voter within snapshot');
       seen.add(entry.voter);const w=exact(entry.weight);total=bounded(total+w,'Snapshot weight exceeds u128');
       if(w){rows.push([entry.voter,w]);voterSet.add(entry.voter)}
     }
     if(voterSet.size>1000)fail('More than 1,000 unique voters in an interval');
     if(!total){zeroRounds++;continue}
     if(owed)for(const [voter,w] of rows)sums.set(voter,addFraction(sums.get(voter),w,total));
   }
   const voters=new Map();
   for(const voter of [...voterSet].sort(compareText)){
     const sum=sums.get(voter);
     const expected=sum&&snapshots.length?owed*sum[0]/(sum[1]*BigInt(snapshots.length)):0n;
     voters.set(voter,{expected,credited:0n});
   }
   const expected=[...voters.values()].reduce((n,v)=>n+v.expected,0n);
   if(expected>owed)fail('Expected shares exceed declared pool');
   return {index:i+1,startMs:s,endMs:e,deadlineMs:deadline,payoutAddress,shareBps,forgerPayout,owed,expected,voters,rounds:snapshots.length,zeroRounds};
 });
 const transfers=list(input.transfers,MAX_ROWS,'transfer rows');count(transfers.length);const txSeen=new Set(),ordered=[];
 for(const t of transfers){
   if(!hash(t?.txHash)||!uint(t.operationIndex)||!validTime(t.timestampMs)||t.timestampMs>input.observedThroughMs||
     !name(t.sender)||!name(t.recipient)||t.kind!=='TRANSFER'||t.status!=='SUCCESS'||t.currency?.symbol!=='ROOT'||t.currency?.decimals!==18)
     fail('Only successful ordinary ROOT transfer credits with valid references are supported');
   const id=t.txHash+':'+t.operationIndex;if(txSeen.has(id))fail('Duplicate transfer operation');txSeen.add(id);
   const value=exact(t.amount);if(value===0n)fail('Transfer credit must be positive');ordered.push({...t,value});
 }
 ordered.sort((a,b)=>a.timestampMs-b.timestampMs||compareText(a.txHash,b.txHash)||a.operationIndex-b.operationIndex);
 let received=0n,allocated=0n;const receiptRows=[];
 for(const t of ordered){
   received+=t.value;let balance=t.value;const allocations=[];
   for(const interval of work){
     if(!balance)break;
     if(t.sender!==interval.payoutAddress||!windowTime(t.timestampMs,interval.startMs,interval.deadlineMs))continue;
     const voter=interval.voters.get(t.recipient);if(!voter)continue;
     const credit=less(balance,voter.expected-voter.credited);if(!credit)continue;
     voter.credited+=credit;balance-=credit;allocated+=credit;allocations.push({interval:interval.index,credit:credit.toString()});
   }
   receiptRows.push({txHash:t.txHash,operationIndex:t.operationIndex,amount:t.value.toString(),allocations,unallocated:balance.toString()});
 }
 const reportIntervals=work.map(w=>{
   const credited=[...w.voters.values()].reduce((n,v)=>n+v.credited,0n);
   const shortfall=w.expected-credited,coverageBps=w.expected?Number(credited*10000n/w.expected):null;
   return {index:w.index,startMs:w.startMs,endMs:w.endMs,deadlineMs:w.deadlineMs,payoutAddress:w.payoutAddress,shareBps:w.shareBps,rounds:w.rounds,zeroWeightRounds:w.zeroRounds,
     forgerPayout:w.forgerPayout.toString(),owed:w.owed.toString(),expected:w.expected.toString(),unallocatedPool:(w.owed-w.expected).toString(),credited:credited.toString(),shortfall:shortfall.toString(),coverageBps,
     result:!w.rounds?'NO_ROUND_SNAPSHOTS':!w.expected?'NO_EXPECTED_AMOUNT':shortfall?'UNVERIFIED_SHORTFALL':'UNVERIFIED_RECONCILED',
     voters:[...w.voters].map(([voter,v])=>({voter,expected:v.expected.toString(),credited:v.credited.toString(),shortfall:(v.expected-v.credited).toString()}))};
 });
 const totalExpected=work.reduce((n,w)=>n+w.expected,0n);
 return {format:'anatolianode-reward-replay-report-v1',version:VERSION,chain:CHAIN,genesis:GENESIS,validator:input.validator,observedThroughMs:input.observedThroughMs,status:'NORMALIZED_INPUT_UNVERIFIED',
   totalExpected:totalExpected.toString(),totalCredited:allocated.toString(),totalShortfall:(totalExpected-allocated).toString(),totalTransferCredits:received.toString(),unallocatedTransfers:(received-allocated).toString(),
   coverageBps:totalExpected&&reportIntervals.every(i=>i.coverageBps!==null)?Number(allocated*10000n/totalExpected):null,intervals:reportIntervals,transfers:receiptRows,
   limits:'Input completeness, block finality, round weights, term activation and provenance are declared by the operator, not established by this tool. No raw chain replay or automatic payout. Shortfalls are not proven missed payments.'};
}
export function rewardSample(){
 const block=(height,timestampMs,payout)=>({height,timestampMs,hash:height.toString(16).padStart(64,'0'),producer:'example-validator',payout});
 const snapshot=(height,timestampMs,a,b)=>({height,timestampMs,weights:[{voter:'example-a',weight:a},{voter:'example-b',weight:b}]});
 const tx=(i,timestampMs,recipient,amount)=>({txHash:i.toString(16).padStart(64,'a'),operationIndex:0,timestampMs,sender:'example-payout',recipient,amount,kind:'TRANSFER',status:'SUCCESS',currency:{symbol:'ROOT',decimals:18}});
 return {format:'anatolianode-reward-replay-v1',chain:CHAIN,genesis:GENESIS,complete:true,noEarlierEligibleIntervals:true,validator:'example-validator',observedThroughMs:3*DAY,
  intervals:[
   {startMs:0,endMs:DAY,payoutAddress:'example-payout',shareBps:5000,forgerBlocks:[block(100,1,'200')],snapshots:[snapshot(101,2,'40','60')]},
   {startMs:DAY,endMs:2*DAY,payoutAddress:'example-payout',shareBps:5000,forgerBlocks:[block(200,DAY+1,'200')],snapshots:[snapshot(201,DAY+2,'50','50')]}
  ],transfers:[tx(1,DAY+DAY/2,'example-a','80'),tx(2,DAY+DAY/2,'example-b','50'),tx(3,2*DAY+1,'example-b','60')]};
}
