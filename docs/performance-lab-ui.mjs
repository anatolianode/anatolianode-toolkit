import {VERSION,CHAIN,GENESIS,capture,compareHistory,versionCoverage,voteDelta,root,fixture,fixtureHistory} from './performance-lab-core.mjs';
const tr={
 observatory:'Ağ Gözlemevi',title:'Validator Performans Laboratuvarı',intro:'Validatorları aynı kesinleşmiş blokta karşılaştırın, aktif sürüm dağılımını ve gözlemler arasındaki oy değişimlerini inceleyin.',
 capture:'Canlı ağ verisini al',demo:'Sentetik örneği yükle',export:'Kanıtı dışa aktar',network:'Ağ gözlemi',versions:'Aktif validator sürüm dağılımı',versionnote:'Bu turda veya en çok iki tur önce bildirilen sürüm. Eksik ya da daha eski bildirim bilinmiyor olarak gösterilir; yazılımın eski olduğu anlamına gelmez.',
 round:'Mevcut tur',roundnote:'Henüz blok üretmeyen validator otomatik olarak slot kaçırmış sayılmaz. Geçmiş oranlar kesinleşmiş indexer verisine dayanır.',
 validators:'Validatorlar',search:'İsimle ara',filter:'Aktiflik filtresi',all:'Tüm kayıtlılar',active:'Aktif kadro',outside:'Kadro dışında',sort:'Sıralama ölçütü',rank:'Sıra',voters:'Oy verenler',name:'İsim',delta:'Oy ağırlığı değişimi',pick:'Karşılaştır',seat:'Kadro',weight:'Oy ağırlığı (tROOT)',version:'Bildirilen sürüm',clear:'Seçimi temizle',compare:'Seçilenleri karşılaştır (en çok 3)',history:'Kesinleşmiş performans',window:'Zaman aralığı',
 method:'Indexer ortak kesinleşmiş yükseklikte üretilen ve kaçırılan slotları, kadroda geçen süreyi bildirir. Geçmiş yetersizse oran yalnızca gözlenen slotlara aittir; resmî oran çıkarılmaz. 30/90/365 günlük pencereler etiketlerinden daha kısa geçmiş içerebilir. Gelecekteki performans garanti edilmez.',
 footer:'Bağımsız, sadece testnet ve salt okunur. Cüzdan, imzalayıcı, SSH, arka planda sorgulama veya işlem gönderimi yoktur. İstekler yalnızca talep üzerine IceRoot kamu API’sine gönderilir. Testnet tokenlarının parasal değeri yoktur.'
};
const $=id=>document.getElementById(id);
const en=Object.fromEntries([...document.querySelectorAll('[data-t]')].map(n=>[n.dataset.t,n.textContent]));
let lang='en',snapshot=null,previous=null,source=null,history=null,busy=false,notice=null,selection=new Set();
const l=(a,b)=>lang==='tr'?b:a;
const el=(tag,text='',className='')=>{const n=document.createElement(tag);n.textContent=text;if(className)n.className=className;return n;};
const number=x=>x===null?'—':Number(x).toLocaleString(lang==='tr'?'tr-TR':'en-CA');
const pct=x=>x===null?'—':(x/10000).toFixed(2)+'%';
const date=x=>new Date(x).toISOString().replace('T',' ').replace('.000Z',' UTC');
const amount=x=>x===null?'—':root(x);
const signed=x=>BigInt(x)>0n?'+'+root(x):root(x);
const roster=r=>r.active?l('Active','Aktif'):l('Outside','Dışarıda');
function metric(label,val){const d=el('div','','metric');d.append(el('span',label),el('strong',val));return d;}
function bar(label,count,max){const d=el('div','','barline'),h=el('div','','barlabel'),p=el('progress');p.max=Math.max(1,max);p.value=count;p.setAttribute('aria-label',label);h.append(el('span',label),el('strong',count+' / '+max));d.append(h,p);return d;}
function state(message,error=false){notice={message,error};$('notice').textContent=message;$('notice').classList.toggle('error',error);}
function controls(){
  for(const id of ['capture','demo','clear','compare','export'])$(id).disabled=busy||(id==='compare'&&selection.size===0)||(id==='export'&&!snapshot)||(id==='clear'&&!selection.size);
  $('selection').textContent=selection.size+' / 3 '+l('selected','seçildi');
}
function network(){
 const s=snapshot; $('metrics').replaceChildren();$('versions').replaceChildren();$('round-progress').replaceChildren();
 $('source').textContent=source==='demo'?l('SYNTHETIC EXAMPLE','SENTETİK ÖRNEK'):source==='live'?l('LIVE CAPTURE','CANLI GÖZLEM'):'—';
 $('observation').textContent=s?l('Block timestamp: ','Blok zamanı: ')+date(s.timestamp):l('Capture data to begin. No automatic requests.','Başlamak için veri alın. Otomatik istek yok.');
 if(!s)return;
 $('metrics').append(metric(l('Observed height','Gözlenen yükseklik'),number(s.height)),metric(l('Finalized height','Kesinleşmiş yükseklik'),number(s.finalized)),metric(l('Finality gap (blocks)','Kesinleşme farkı (blok)'),number(s.height-s.finalized)),metric(l('Round / seats','Tur / koltuk'),number(s.round)+' / '+s.seats));
 for(const g of versionCoverage(s))$('versions').append(bar(g.version==='unknown'?l('Unknown / stale','Bilinmiyor / eski bildirim'):g.version,g.count,s.seats));
 const produced=s.rows.filter(r=>r.active&&r.produced===1).length;
 $('round-progress').append(bar(l('Produced so far','Şu ana kadar üretilen'),produced,s.seats),el('p',l('Not yet observed: ','Henüz gözlenmeyen: ')+(s.seats-produced),'muted'));
}
function rows(){
 const body=$('rows');body.replaceChildren();const q=$('search').value.trim().toLowerCase(),filter=$('filter').value,sort=$('sort').value;
 const list=(snapshot?.rows||[]).filter(r=>r.name.includes(q)&&(filter==='all'||(filter==='active'?r.active:!r.active)));
 const rank=(a,b)=>(a.rank??Infinity)-(b.rank??Infinity)||a.name.localeCompare(b.name);
 list.sort((a,b)=>{if(sort==='name')return a.name.localeCompare(b.name);if(sort==='voters')return (b.voters??-1)-(a.voters??-1)||rank(a,b);if(sort==='change'){const x=voteDelta(previous,snapshot,a),y=voteDelta(previous,snapshot,b);if(!x||!y)return x?-1:y?1:rank(a,b);const v=BigInt(y.weight)-BigInt(x.weight);return v>0n?1:v<0n?-1:rank(a,b);}return rank(a,b);});
 for(const r of list){
  const row=el('tr'),box=el('input'),cell=el('td');box.type='checkbox';box.checked=selection.has(r.address);box.disabled=busy||(!box.checked&&selection.size>=3);box.setAttribute('aria-label',l('Compare ','Karşılaştır ')+r.name);
  box.onchange=()=>{if(box.checked&&selection.size<3)selection.add(r.address);else if(!box.checked)selection.delete(r.address);history=null;rows();historyView();controls();};
  cell.append(box);row.append(cell);
  const d=voteDelta(previous,snapshot,r),current=r.attRound!==null&&snapshot.round-r.attRound<=2;
  row.append(el('td',r.name),el('td',r.rank===null?'—':'#'+r.rank),el('td',roster(r),r.active?'good':''),el('td',amount(r.weight)),el('td',number(r.voters)),el('td',r.version&&current?r.version:l('Unknown','Bilinmiyor'),'muted'),el('td',d?signed(d.weight)+' ('+(d.voters>0?'+':'')+d.voters+' '+l('voters','oy veren')+')':'—',d&&BigInt(d.weight)>0n?'good':d&&BigInt(d.weight)<0n?'warn':''));
  body.append(row);
 }
 if(!list.length){const r=el('tr'),c=el('td',l('No matching data','Eşleşen veri yok'),'muted');c.colSpan=8;r.append(c);body.append(r);}
 $('row-count').textContent=list.length+' / '+(snapshot?.rows.length??0);
 $('delta-note').textContent=previous?l('Compared with captured block #','Karşılaştırılan önceki blok #')+previous.height+' · '+date(previous.timestamp):l('Capture twice in the same session to measure vote changes.','Oy değişimini ölçmek için aynı oturumda iki kez canlı veri alın.');
}
function historyView(){
 const c=$('comparison');c.replaceChildren();$('anchor').textContent=history?l('Common finalized block #','Ortak kesinleşmiş blok #')+history.anchor.index+' · '+date(history.anchor.timestamp)+' · '+history.anchor.hash:l('Select up to three validators and compare.','En fazla üç validator seçin ve karşılaştırın.');
 if(!history)return;
 const day=Number($('window').value);
 for(const r of history.results){
  const card=el('article','','compare-card');card.append(el('h3',r.name));
  if(r.error){card.append(el('p',l('Unavailable: ','Kullanılamıyor: ')+r.error,'warn'));c.append(card);continue;}
  const w=r.windows.find(w=>w.days===day),official=w.reported!==null;
  card.append(el('div',pct(official?w.reported:w.observed),'big'),el('p',official?l('Indexer-reported reliability','Indexer performans oranı'):w.observed===null?l('No observed slots','Gözlenen slot yok'):l('Observed slots only — no official rate','Yalnız gözlenen slotlar — resmî oran yok'),official?'muted':'warn'));
  if(w.observed!==null){const p=el('progress');p.max=1000000;p.value=official?w.reported:w.observed;p.setAttribute('aria-label',l('Observed or reported success','Gözlenen veya bildirilen başarı'));card.append(p);}
  const detail=el('div','','detail');for(const [label,value] of [[l('Produced','Üretilen'),number(w.produced)],[l('Missed','Kaçırılan'),number(w.missed)]]){const d=el('div');d.append(el('span',label),el('strong',value));detail.append(d);}card.append(detail);
  card.append(el('p',l('Time seated: ','Kadroda geçen süre: ')+(w.seatedSeconds/3600).toFixed(2)+' h','muted'));
  if(w.reason)card.append(el('p',w.reason==='insufficient_history'?l('Insufficient history','Yetersiz geçmiş'):w.reason,'warn'));
  c.append(card);
 }
 if(history.results.length<selection.size)c.append(el('p',l('Remaining requests skipped after an error. Retry manually.','Hata sonrası kalan istekler atlandı. Elle tekrar deneyin.'),'warn'));
}
function render(){network();rows();historyView();controls();}
async function run(kind){
 if(busy)return;busy=true;controls();rows();state(l('Reading public API…','Kamu API verisi okunuyor…'));
 try{
 if(kind==='capture'){
  const s=await capture();
  previous=source==='live'&&snapshot&&snapshot.height<=s.height?snapshot:null;snapshot=s;source='live';history=null;
  selection=new Set([...selection].filter(a=>s.rows.some(r=>r.address===a)));
  if(!selection.size){const own=s.rows.find(r=>r.name==='anatolianode');if(own)selection.add(own.address);}
  state(l('Live observation captured.','Canlı gözlem alındı.'));
 }else{
  const selected=snapshot.rows.filter(r=>selection.has(r.address));history=source==='demo'?fixtureHistory(selected):await compareHistory(selected);
  const error=history.results.some(r=>r.error);
  state(error?l('Comparison incomplete; inspect the error.','Karşılaştırma eksik; hatayı inceleyin.'):l('Comparison ready.','Karşılaştırma hazır.'),error);
 }
 }catch(e){if(kind==='compare')history=null;state(l('Request failed; previous capture, if any, is unchanged. ','İstek başarısız; önceki gözlem varsa değişmedi. ')+String(e.message).slice(0,250),true);}
 finally{busy=false;render();}
}
$('capture').onclick=()=>run('capture');$('compare').onclick=()=>run('compare');
$('demo').onclick=()=>{if(busy)return;snapshot=fixture();source='demo';previous=null;history=null;selection=new Set([snapshot.rows[0].address,snapshot.rows[1].address]);state(l('Synthetic example only — not live data.','Yalnızca sentetik örnek — canlı veri değil.'));render();};
$('clear').onclick=()=>{selection.clear();history=null;render();};
for(const id of ['search','filter','sort'])$(id).addEventListener(id==='search'?'input':'change',rows);
$('window').onchange=historyView;
$('language').onclick=()=>{lang=lang==='en'?'tr':'en';document.documentElement.lang=lang;$('language').textContent=lang==='en'?'TR':'EN';for(const n of document.querySelectorAll('[data-t]'))n.textContent=lang==='tr'?tr[n.dataset.t]:en[n.dataset.t];render();if(notice)state(notice.message,notice.error);};
$('export').onclick=()=>{if(!snapshot||busy)return;const data={format:'anatolianode-performance-lab',version:VERSION,chain:CHAIN,genesis:GENESIS,source,snapshot,previous,history,exportedAt:new Date().toISOString()};const u=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'})),a=el('a');a.href=u;a.download='anatolianode-performance-'+source+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);};
render();
