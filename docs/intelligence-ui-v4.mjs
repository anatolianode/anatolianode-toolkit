import * as C from './intelligence-core.mjs';
import * as E from './evidence-core.mjs';
import {shortDecimal, drawHistory, presentResult} from './intelligence-presentation.mjs';
const $=id=>document.getElementById(id);
let tr=false,records=[], evidence={},busy=false;
const t=(en,tu)=>tr?tu:en;
const outputs=new Map();
function translate(){document.documentElement.lang=tr?'tr':'en';for(const n of document.querySelectorAll('[data-en]'))n.textContent=tr?n.dataset.tr:n.dataset.en;$('language').textContent=tr?'English':'Türkçe';render();for(const [id,obj] of outputs)presentResult($(id),obj,t)}
function save(){try{localStorage.setItem('anatolianode-intelligence-v1',JSON.stringify(records))}catch(e){$('status').textContent=t('Browser archive storage unavailable. Export to preserve data.','Tarayıcı arşivi kaydedilemedi. Veriyi dışa aktarın.')}}
try{const a=JSON.parse(localStorage.getItem('anatolianode-intelligence-v1')||'[]');if(Array.isArray(a))records=a.slice(0,500).map(C.validateHistory)}catch(e){records=[]}
function add(row){row=C.validateHistory(row);const key=r=>[r.name,r.observed,r.hash,r.source].join('|');records=[row,...records.filter(r=>key(r)!==key(row))].sort((a,b)=>Date.parse(b.observed)-Date.parse(a.observed)).slice(0,500);save();render()}
function render(){
 const subset=records.filter(r=>r.name===$('name').value.trim()),latest=subset[0], exact=latest?C.root(latest.weight):'';
 $('rank').textContent=latest?'#'+latest.rank:'—';
 $('weight').textContent=latest?shortDecimal(exact):'—';$('weight').title=exact;
 $('lag').textContent=latest?latest.height-latest.finalized:'—';
 $('seat').textContent=latest?(latest.active?t('Yes','Evet'):t('No','Hayır')):'—';
 $('history').replaceChildren();
 for(const r of subset.slice(0,100)){
  const line=document.createElement('tr'),exact=C.root(r.weight);
  for(const [i,v] of [r.observed,r.round,r.rank,shortDecimal(exact),r.voters,r.height-r.finalized,r.active?t('Yes','Evet'):t('No','Hayır'),r.source].entries()){
   const cell=document.createElement('td');cell.textContent=String(v);if(i===3)cell.title=exact;line.append(cell)
  }
  $('history').append(line)
 }
 const pts=subset.slice(0,60).reverse();
 drawHistory($('chart'),pts,r=>C.root(r.weight),false,t);
 drawHistory($('lagChart'),pts,r=>String(r.height-r.finalized),false,t);
 drawHistory($('rankChart'),pts,r=>String(r.rank),true,t);
}
function output(id,obj){outputs.set(id,obj);presentResult($(id),obj,t)}
function readInput(id){const v=$(id).value.trim();if(!v)throw Error(t('Enter JSON or load the synthetic example first.','Önce JSON girin veya yapay örneği yükleyin.'));try{return JSON.parse(v)}catch{throw Error(t('Invalid JSON. Check the brackets and quotes.','Geçersiz JSON. Parantezleri ve tırnakları kontrol edin.'))}}
async function job(id,fn){if(busy)return;busy=true;const buttons=[...document.querySelectorAll('button')].filter(b=>b.id!=='language');buttons.forEach(b=>b.disabled=true);output(id,t('Working…','Çalışıyor…'));try{await fn()}catch(err){output(id,t('Unavailable / review: ','Kullanılamıyor / inceleme: ')+err.message)}finally{busy=false;buttons.forEach(b=>b.disabled=false)}}
$('language').onclick=()=>{tr=!tr;translate()};$('name').oninput=render;
$('capture').onclick=()=>job('status',async()=>{const r=await C.capture($('name').value.trim());add(r);evidence.capture=r;output('status',t('Live capture saved: ','Canlı veri kaydedildi: ')+r.observed)});
$('predict').onclick=()=>job('prediction',async()=>{const x=await C.getRankings(),name=$('name').value.trim(),candidate=x.ranked.find(r=>r.name===name);if(!candidate)throw Error('No ranked candidate in complete list');const z=C.seatScenario(candidate,x.ranked,x.seats,C.decimal($('extra').value.trim()).toString());evidence.prediction={...x,scenario:z};output('prediction',{round:x.round,observed:x.observed,rank:candidate.rank,seats:x.seats,cutoff_tROOT:C.root(z.cutoff),strict_extra_tROOT:C.root(z.strictGap),projected_tROOT:C.root(z.projected),best_rank:z.bestRank,worst_rank:z.worstRank,within_cutoff:z.inside,note:t('Static scenario, not seat assignment.','Sabit senaryo, koltuk ataması değildir.')})});
$('regress').onclick=()=>job('qa',async()=>{const r=await C.regression();evidence.regression={observed:new Date().toISOString(),checks:r};output('qa',r)});
$('compare').onclick=()=>job('comparison',async()=>{const r=await C.compareLive();evidence.comparison={observed:new Date().toISOString(),...r};output('comparison',r)});
$('example').onclick=()=>{$('rows').value=JSON.stringify([{voter:'synthetic-a',expected:'100',received:'80'},{voter:'synthetic-b',expected:'100',received:'120'}],null,2);output('reward',t('Synthetic example only.','Yalnızca yapay örnek.'))};
$('audit').onclick=()=>job('reward',async()=>{const r=C.auditPayout(readInput('rows'));evidence.reward={source:'USER_INPUT_UNVERIFIED',...r};output('reward',{source:'USER_INPUT_UNVERIFIED',...r})});
$('sharing').onclick=()=>job('reward',async()=>{const name=$('name').value.trim();if(!C.validName(name))throw Error('Invalid validator name');const ix=await C.read(C.INDEXER,'/indexer/status');if(ix.chain_id!==C.CHAIN||ix.genesis_hash!==C.GENESIS)throw Error('Indexer identity mismatch');const data=await C.read(C.INDEXER,'/validator/sharing',{validator_identifier:{name}});evidence.sharing={observed:new Date().toISOString(),name,response:data};output('reward',{assessment:E.sharingSummary(data),raw:data})});
$('export').onclick=()=>{const blob=new Blob([JSON.stringify({format:'anatolianode-evidence-v1',archive:records,evidence},null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='anatolianode-intelligence-evidence.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)};
$('import').onchange=async()=>{try{const f=$('import').files[0];if(!f||f.size>4_000_000)throw Error('Invalid/large file');const raw=JSON.parse(await f.text()),a=Array.isArray(raw)?raw:raw.archive;if(!Array.isArray(a)||a.length>5000)throw Error('Invalid archive');const validated=a.map(r=>({...C.validateHistory(r),source:'IMPORTED_UNVERIFIED'}));const seen=new Set();records=[...records,...validated].sort((a,b)=>Date.parse(b.observed)-Date.parse(a.observed)).filter(r=>{const k=[r.name,r.observed,r.hash,r.source].join('|');if(seen.has(k))return false;seen.add(k);return true}).slice(0,500);save();render();output('status',t('Imported records are unverified.','İçe aktarılan kayıtlar doğrulanmamıştır.'))}catch(e){output('status',e.message)}finally{$('import').value=''}};
$('publicArchive').onclick=()=>job('status',async()=>{const res=await fetch('https://raw.githubusercontent.com/anatolianode/anatolianode-toolkit/main/data/intelligence-history.json',{credentials:'omit',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(10000)});if(!res.ok)throw Error('Public archive not yet available (HTTP '+res.status+')');const txt=await res.text();if(txt.length>5_000_000)throw Error('Archive too large');const a=JSON.parse(txt);if(!Array.isArray(a)||a.length>5000)throw Error('Invalid public archive');const rows=a.map(r=>({...C.validateHistory(r),source:'PUBLIC_ARCHIVE_UNVERIFIED'}));const seen=new Set();records=[...records,...rows].sort((a,b)=>Date.parse(b.observed)-Date.parse(a.observed)).filter(r=>{const k=[r.name,r.observed,r.hash,r.source].join('|');if(seen.has(k))return false;seen.add(k);return true}).slice(0,500);save();render();output('status',t('Public archive loaded; observations are not independently authenticated.','Açık arşiv yüklendi; gözlemler bağımsız olarak doğrulanmamıştır.'))});
$('clear').onclick=()=>{if(confirm(t('Clear the browser archive?','Tarayıcı arşivi temizlensin mi?'))){records=[];save();render();}};
$('compareFiles').onclick=()=>job('fileComparison',async()=>{const a=$('sourceA').value,b=$('sourceB').value;if(a.length>5000000||b.length>5000000)throw Error('Evidence too large');const r=E.compareEvidence(readInput('sourceA'),readInput('sourceB'));evidence.independentComparison=r;output('fileComparison',r)});
$('compareDemo').onclick=()=>{const sample=operator=>({format:'anatolianode-finality-evidence-v1',operator,observed:'2026-12-30T00:00:00Z',status:{metadata:{chain_id:C.CHAIN,finalized_height:100,round:5,seats:53},genesis_block_identifier:{hash:C.GENESIS},current_block_identifier:{index:110,hash:'c'.repeat(64)},sync_status:{current_index:110,synced:true}},block:{block:{block_identifier:{index:100,hash:'a'.repeat(64)}}}});$('sourceA').value=JSON.stringify(sample('synthetic-a'),null,2);$('sourceB').value=JSON.stringify(sample('synthetic-b'),null,2);output('fileComparison',t('Synthetic data only.','Yalnızca yapay veri.'))};
$('ledgerCalculate').onclick=()=>job('ledgerResult',async()=>{const value=$('ledger').value;if(value.length>5000000)throw Error('Ledger too large');const r=E.auditLedger(readInput('ledger'));output('ledgerResult',r)});
$('ledgerExample').onclick=()=>{const d=86400000,tx=(recipient,amount,i)=>({sender:'synthetic-payout',recipient,amount,txHash:i.toString(16).padStart(64,'0'),operationIndex:0,timestampMs:d});$('ledger').value=JSON.stringify({format:'anatolianode-reward-ledger-v1',complete:true,payoutAddress:'synthetic-payout',shareBps:5000,netForgerPayout:'400',startMs:d,endMs:2*d,observedThroughMs:3*d,shareDenominator:'2',voters:[{voter:'synthetic-a',shareNumerator:'1'},{voter:'synthetic-b',shareNumerator:'1'}],transfers:[tx('synthetic-a','80',1),tx('synthetic-b','120',2)]},null,2);output('ledgerResult',t('Synthetic data only.','Yalnızca yapay veri.'))};
let resizeTimer;window.addEventListener('resize',()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(render,120)});
translate();output('status',t('Ready. No live queries made yet.','Hazır. Henüz canlı sorgu yapılmadı.'));
