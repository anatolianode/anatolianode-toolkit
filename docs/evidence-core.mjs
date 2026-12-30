/** Pure read-only evidence validators. Provenance and completeness remain external. */
import {status,CHAIN,GENESIS,uint,amount,auditPayout} from './intelligence-core.mjs';
const hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const label=x=>typeof x==='string'&&x.trim().length>0&&x.length<=128;
const sum=xs=>xs.reduce((a,b)=>a+b,0n);
export function validateFinalityEvidence(e){
  if(e?.format!=='anatolianode-finality-evidence-v1'||!label(e.operator)||!Number.isFinite(Date.parse(e.observed)))throw Error('Invalid evidence metadata');
  const s=status(e.status),block=e.block?.block?.block_identifier;
  if(!uint(block?.index)||block.index<1||block.index>s.finalized||!hash(block.hash))throw Error('Block not proven finalized by supplied status');
  return {height:block.index,hash:block.hash};
}
export function makeFinalityEvidence(operator,statusResponse,blockResponse,observed=new Date().toISOString()){
  // Keep only the fields needed for comparison; no endpoint, hostname, private metadata or transactions.
  const s=statusResponse?.metadata, current=statusResponse?.current_block_identifier;
  const evidence={format:'anatolianode-finality-evidence-v1',operator,observed,status:{
    metadata:{chain_id:s?.chain_id,finalized_height:s?.finalized_height,round:s?.round,seats:s?.seats},
    genesis_block_identifier:{hash:statusResponse?.genesis_block_identifier?.hash},
    current_block_identifier:{index:current?.index,hash:current?.hash},
    sync_status:{current_index:statusResponse?.sync_status?.current_index,synced:statusResponse?.sync_status?.synced}
  },block:{block:{block_identifier:{index:blockResponse?.block?.block_identifier?.index,hash:blockResponse?.block?.block_identifier?.hash}}}};
  validateFinalityEvidence(evidence);return evidence;
}
export function compareEvidence(a,b){
  const x=validateFinalityEvidence(a),y=validateFinalityEvidence(b);
  if(a.operator.trim().toLowerCase()===b.operator.trim().toLowerCase())throw Error('Distinct declared operators required');
  if(x.height!==y.height)throw Error('Supply the same finalized block height');
  return {chain:CHAIN,genesis:GENESIS,height:x.height,operators:[a.operator,b.operator],hashes:[x.hash,y.hash],result:x.hash===y.hash?'MATCH_UNVERIFIED':'REVIEW',note:'Operator identity, independence and authenticity are not established by these files.'};
}
export function sharingSummary(data){
  const b=data?.block_identifier,s=data?.summary;
  if(!uint(b?.index)||!hash(b.hash)||!uint(data.timestamp)||!Array.isArray(data.intervals)||!uint(data.total_count)||data.intervals.length>data.total_count||!uint(s?.closed_intervals)||!uint(s?.intervals_with_shortfall)||s.intervals_with_shortfall>s.closed_intervals||s.closed_intervals>data.total_count||!uint(s?.ratio_ppm)||s.ratio_ppm>1000000)throw Error('Unexpected sharing response schema');
  const expected=amount(s.expected),credited=amount(s.credited),shortfall=amount(s.shortfall);
  const ratio=expected===0n?null:Number(credited*1000000n/expected);
  const issues=[];
  if(credited>expected||expected-credited!==shortfall)issues.push('Aggregate expected/credited/shortfall do not reconcile');
  if(expected===0n&&s.ratio_ppm!==1000000)issues.push('Unexpected zero-denominator ratio convention');
  if(expected>0n&&Math.abs(ratio-s.ratio_ppm)>1)issues.push('Ratio differs from exact aggregate by over one ppm');
  if(s.closed_intervals===0&&(expected!==0n||credited!==0n||shortfall!==0n))issues.push('No closed intervals but nonzero totals');
  if(s.closed_intervals>0&&shortfall>0n&&s.intervals_with_shortfall===0)issues.push('Positive shortfall but zero flagged intervals');
  if(shortfall===0n&&s.intervals_with_shortfall>0)issues.push('Zero shortfall but flagged intervals');
  const result=issues.length?'REVIEW':s.closed_intervals===0?'NO_CLOSED_INTERVALS':expected===0n?'NO_EXPECTED_AMOUNT':'SUMMARY_ARITHMETIC_ONLY';
  return {result,height:b.index,closedIntervals:s.closed_intervals,intervalsReturned:data.intervals.length,totalIntervals:data.total_count,expected:expected.toString(),credited:credited.toString(),shortfall:shortfall.toString(),coveragePpm:ratio,issues,note:'Indexer summary arithmetic only; not independent evidence of payments or obligations. Zero denominator is not 100% performance.'};
}
/** Recompute one declared interval from independently prepared normalized evidence.
 * Fractions must already represent the time-weighted share of validator weight.
 * This does not infer them from vote events or prove that supplied history is complete.
 * Floor rounding is an explicit assumption, not a claim of exact indexer parity.
 */
export function auditLedger(e){
  if(e?.format!=='anatolianode-reward-ledger-v1'||e.complete!==true||!label(e.payoutAddress)||!uint(e.shareBps)||e.shareBps>10000||!uint(e.startMs)||!uint(e.endMs)||!uint(e.observedThroughMs)||![86400000,604800000].includes(e.endMs-e.startMs)||e.observedThroughMs<e.endMs+(e.endMs-e.startMs))throw Error('Supply complete interval, valid terms, and coverage through the full grace period');
  if(!Array.isArray(e.voters)||!e.voters.length||e.voters.length>10000||!Array.isArray(e.transfers)||e.transfers.length>100000)throw Error('Invalid or oversized ledger');
  const denominator=amount(e.shareDenominator),pool=amount(e.netForgerPayout)*BigInt(e.shareBps)/10000n;
  if(denominator===0n)throw Error('Zero share denominator');
  const voters=new Map();
  for(const v of e.voters){if(!label(v.voter)||voters.has(v.voter))throw Error('Duplicate or invalid voter');const share=amount(v.shareNumerator);voters.set(v.voter,{share,paid:0n})}
  if(sum([...voters.values()].map(v=>v.share))!==denominator)throw Error('Voter shares do not sum to denominator');
  const seen=new Set(),deadline=e.endMs+(e.endMs-e.startMs);let excluded=0;
  for(const tr of e.transfers){
    if(!hash(tr.txHash)||!uint(tr.operationIndex)||!uint(tr.timestampMs)||!label(tr.sender)||!label(tr.recipient))throw Error('Invalid transfer reference');
    const key=tr.txHash+':'+tr.operationIndex;if(seen.has(key))throw Error('Duplicate transfer operation');seen.add(key);
    const value=amount(tr.amount);
    if(tr.sender!==e.payoutAddress||!voters.has(tr.recipient)||tr.timestampMs<e.startMs||tr.timestampMs>=deadline){excluded++;continue}
    voters.get(tr.recipient).paid+=value;
  }
  const rows=[...voters].map(([voter,v])=>({voter,expected:(pool*v.share/denominator).toString(),received:v.paid.toString()}));
  const result=auditPayout(rows);
  return {result:'NORMALIZED_INPUT_UNVERIFIED',pool:pool.toString(),roundingRemainder:(pool-BigInt(result.expected)).toString(),excludedTransfers:excluded,deadlineMs:deadline,...result,note:'Floor rounding, half-open time window, declared payout address, supplied complete time-weighted shares. No chain replay or payout execution; source provenance and interval attribution must be verified externally.'};
}
