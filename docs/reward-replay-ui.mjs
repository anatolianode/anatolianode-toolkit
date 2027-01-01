import {auditRewardReplay,rewardSample,parseReplay,MAX_BYTES} from './reward-replay.mjs';
const el=id=>document.getElementById(id),make=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=String(text);return n};
let report=null,serial=0;
const percent=bps=>bps===null?'Not measurable':(bps/100).toFixed(2)+'%';
function clear(message='No evidence loaded.',resetFile=true){
 serial++;report=null;el('result').hidden=true;el('export').disabled=true;
 for(const id of ['identity','metrics','intervals','attribution','transfers','pagination'])el(id).replaceChildren();
 if(resetFile)el('file').value='';el('status').textContent=message;
}
function download(data,filename){const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)+'\n'],{type:'application/json'}));const a=make('a');a.href=url;a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)}
function render(r,kind){
 report={...r,inputKind:kind};el('result').hidden=false;el('export').disabled=false;
 el('status').textContent=kind==='synthetic'?'Synthetic example — not actual network payouts.':'Imported normalized evidence — unverified.';
 el('identity').textContent=r.validator+' · chain '+r.chain;
 const metrics=[['Expected',r.totalExpected],['Credited',r.totalCredited],['Calculated shortfall',r.totalShortfall],['All-interval coverage',percent(r.coverageBps)],['Unallocated transfers',r.unallocatedTransfers]];
 for(const [label,value] of metrics){const metric=make('div');metric.className='metric';const strong=make('strong',value);strong.style.overflowWrap='anywhere';metric.append(make('span',label),strong);el('metrics').append(metric)}
 for(const i of r.intervals){
   const detail=make('details');detail.className='progress-box';const summary=make('summary','Interval '+i.index+' · '+i.result.replaceAll('_',' ')+' · '+percent(i.coverageBps));detail.append(summary);
   detail.append(make('p',new Date(i.startMs).toISOString()+' — '+new Date(i.endMs).toISOString()+' | Grace ends '+new Date(i.deadlineMs).toISOString()));
   detail.append(make('p','Forger payouts '+i.forgerPayout+' · Declared pool '+i.owed+' · Expected '+i.expected+' · Credited '+i.credited+' · Shortfall '+i.shortfall+' · Unallocated pool '+i.unallocatedPool+' · Round snapshots '+i.rounds+' ('+i.zeroWeightRounds+' zero weight)'));
   const wrap=make('div');wrap.className='table-wrap';wrap.tabIndex=0;const table=make('table'),head=make('thead'),header=make('tr'),body=make('tbody');
   for(const text of ['Voter','Expected','Credited','Shortfall'])header.append(make('th',text));head.append(header);
   for(const v of i.voters){const row=make('tr');for(const x of [v.voter,v.expected,v.credited,v.shortfall])row.append(make('td',x));body.append(row)}
   table.append(head,body);wrap.append(table);detail.append(wrap);el('intervals').append(detail);
 }
 el('attribution').textContent='Credits are applied to the oldest eligible interval first, then only the remaining amount can be applied to a later interval.';
 for(const t of r.transfers.slice(0,100)){const row=make('tr');for(const x of [t.txHash.slice(0,16)+'…:'+t.operationIndex,t.amount,t.allocations.map(a=>'#'+a.interval+': '+a.credit).join(', ')||'None',t.unallocated])row.append(make('td',x));el('transfers').append(row)}
 el('pagination').textContent='Showing '+Math.min(r.transfers.length,100)+' of '+r.transfers.length+' transfer rows. Export contains all rows.';
}
el('file').addEventListener('change',()=>clear('File selected. Analyze to view results.',false));
el('clear').addEventListener('click',()=>clear());el('sample').addEventListener('click',()=>{clear();render(auditRewardReplay(rewardSample()),'synthetic')});
el('sample-export').addEventListener('click',()=>download(rewardSample(),'reward-replay-synthetic-input.json'));
el('export').addEventListener('click',()=>{if(report)download(report,'reward-replay-'+report.inputKind+'-report.json')});
el('audit').addEventListener('click',async()=>{
 const file=el('file').files[0];clear('Analyzing…',false);const token=serial;
 try{if(!file||file.size>MAX_BYTES)throw Error('Select a JSON file up to 5 MiB');const txt=await file.text();if(token!==serial)return;render(auditRewardReplay(parseReplay(txt)),'imported')}
 catch(e){if(token===serial)clear(e.message,false)}
});
