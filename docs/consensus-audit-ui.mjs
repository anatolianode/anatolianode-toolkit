import {auditEvidence,parseEvidenceTexts,sampleEvidence,MAX_FILES,MAX_FILE_BYTES,MAX_TOTAL_BYTES} from './consensus-audit.mjs';
const el=id=>document.getElementById(id);
const make=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=String(text);return n};
let report=null,serial=0;
function clear(message='No evidence loaded.',clearFiles=true){
 serial++;report=null;el('results').hidden=true;el('export').disabled=true;
 for(const id of ['counts','checkpoints','findings','result'])el(id).replaceChildren();
 if(clearFiles)el('files').value='';
 el('status').textContent=message;
}
function render(r,label){
 report={...r,inputKind:label};el('status').textContent=label==='synthetic'?'Synthetic example — not network evidence.':'Imported evidence — provenance unverified.';
 el('results').hidden=false;el('export').disabled=false;el('result').textContent=r.result.replaceAll('_',' ');
 const metrics=[['Input records',r.counts.input],['Synced declared operators',r.counts.declaredOperators],['Matching checkpoints',r.counts.matching],['Conflicting checkpoints',r.counts.conflicting],['Single-source checkpoints',r.counts.single],['Rejected / unsynced',r.counts.rejected+r.counts.unsynced]];
 for(const [label,count] of metrics){const item=make('div');item.className='metric';item.append(make('span',label),make('strong',count));el('counts').append(item)}
 for(const c of r.checkpoints){const row=make('tr');const cell=make('td');for(const h of c.hashes){const item=make('div',h.hash+' · '+h.operators.join(', '));item.style.overflowWrap='anywhere';item.style.whiteSpace='normal';item.style.minWidth='220px';cell.append(item)}
 row.append(make('td',c.height),make('td',c.declaredOperators),make('td',c.result.replaceAll('_',' ')),cell);el('checkpoints').append(row)}
 if(!r.checkpoints.length){const row=make('tr');const cell=make('td','No valid synced checkpoints');cell.colSpan=4;row.append(cell);el('checkpoints').append(row)}
 const findings=[...r.regressions.map(x=>x.operator+' · '+x.observed+' · '+x.code+(x.previousHigh!==undefined?' · '+x.previousHigh+' → '+x.reported:' · '+x.minimum+'–'+x.maximum)),
 ...r.rejected.map(x=>'Record '+x.record+': '+x.reason),...r.checkpoints.filter(x=>x.conflictingOperators.length).map(x=>'Height '+x.height+' · conflicting observations by '+x.conflictingOperators.join(', '))];
 if(r.counts.unsynced)findings.push(r.counts.unsynced+' unsynced record(s) excluded from comparison.');
 if(r.counts.duplicates)findings.push(r.counts.duplicates+' exact duplicate(s) ignored.');
 if(!findings.length)findings.push('No additional findings in the supplied records.');
 for(const text of findings){const item=make('div',text);item.className='flag';el('findings').append(item)}
}
el('files').addEventListener('change',()=>clear('Files selected. Analyze to view findings.',false));
el('reset').addEventListener('click',()=>clear());
el('sample').addEventListener('click',()=>{clear();render(auditEvidence(sampleEvidence()),'synthetic')});
el('audit').addEventListener('click',async()=>{
 const files=[...el('files').files];clear('Analyzing…',false);const token=serial;
 try{
  if(!files.length||files.length>MAX_FILES||files.some(f=>f.size>MAX_FILE_BYTES)||files.reduce((n,f)=>n+f.size,0)>MAX_TOTAL_BYTES)throw Error('Select bounded JSON files within the stated limits.');
  const texts=await Promise.all(files.map(f=>f.text()));
  if(token!==serial)return;
  render(auditEvidence(parseEvidenceTexts(texts)),'imported');
 }catch(e){if(token===serial)clear(e.message,false)}
});
el('export').addEventListener('click',()=>{if(!report)return;const url=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)+'\n'],{type:'application/json'}));const link=make('a');link.href=url;link.download='consensus-audit-'+report.inputKind+'.json';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)});
