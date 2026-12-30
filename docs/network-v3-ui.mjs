import {capture,archiveRows,ARCHIVE,summarize,compare,observations,totalRoot} from './network-v3-core.mjs';
import {VERSION,distribution,cutoffProgress,dailyWindow,movements} from './network-v31-analytics.mjs';
const $=id=>document.getElementById(id);
const tr={distribution:'Sıralı oy dağılımı',prev:'Önceki',next:'Sonraki',window:'Grafik aralığı',title:'Ağ Gözlemevi',intro:'Ağ genelinde sıralama, aktif liste ve günlük kanıtlar. Bağımsız, sadece okuma amaçlı araştırma.',capture:'Ağ verisini al',load:'Günlük arşivi yükle',export:'JSON dışa aktar',health:'Ağ sağlığı',scope:'Tek gözlem çalışma süresi veya tüm ağ sağlığının kanıtı değildir. Toplam oy ağırlığı token arzı değildir.',candidate:'Validator analizi',name:'Validator adı',seatnote:'Sıralama eşiği statik hesaplamadır; gerçek aktif üyelik ayrı gösterilir. Koltuk garantisi yoktur.',ranking:'Tüm validator sıralaması',all:'Tüm sıralama',active:'Aktif liste',cutoff:'Eşik içinde',outside:'Eşik dışında',rank:'Sıra',voters:'Oy verenler',daily:'Günlük arşiv ve eğilimler',dailyNote:'UTC günü başına bir gözlem, en fazla 90 gün. Açık arşiv doğrulanmamıştır. Sürekli izleme veya eksik gün tahmini yoktur.',footer:'Yalnızca testnet. Cüzdan erişimi, ödeme veya anahtar yoktur. Testnet tokenlarının parasal değeri yoktur. IceRoot veya Mono Labs bu bağımsız aracı işletmez.'};
let lang='en',current=null,source='',history=[],busy=false,notice='ready',page=0;
const PAGE_SIZE=15;
const l=(en,tu)=>lang==='tr'?tu:en, t=k=>lang==='tr'?tr[k]:document.querySelector('[data-t="'+k+'"]')?.dataset.en;
document.querySelectorAll('[data-t]').forEach(e=>e.dataset.en=e.textContent);
function el(tag,text,cls){const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e}
function metric(label,value){const e=el('div',null,'metric');const v=el('strong',String(value));if(/^-?\d+\.\d+…$/.test(String(value)))v.className='amount';e.append(el('span',label),v);return e}
const money=n=>{if(n==null)return '—';const q=BigInt(n),s=totalRoot(q<0n?-q:q);const [a,b='']=s.split('.');const digits=Math.max(0,Math.min(4,10-a.length));if(a.length>10)return (q<0n?'-':'')+a[0]+'.'+a.slice(1,4)+'e'+(a.length-1)+'…';return (q<0n?'-':'')+a+(b&&digits?'.'+b.slice(0,digits):'')+(b.length>digits?'…':'')};
const signed=n=> (BigInt(n)>0n?'+':'')+money(n);
const yes=b=>b?l('Yes','Evet'):l('No','Hayır');
const empty=(target,msg)=>target.replaceChildren(el('p',msg,'empty'));
function table(headers,rows){const x=el('table'),head=el('thead'),body=el('tbody');const hr=el('tr');headers.forEach(h=>hr.append(el('th',h)));head.append(hr);for(const row of rows){const r=el('tr');row.forEach(v=>r.append(el('td',v)));body.append(r)}x.append(head,body);return x}
function showDistribution(x){
 const target=$('distribution'),rows=distribution(x),bar=el('div',null,'distribution-track');bar.setAttribute('aria-hidden','true');
 const labels=[l('Top-ranked seats','İlk sıralardaki koltuklar'),l('Outside ranking cutoff','Sıralama eşiği dışında')];
 target.replaceChildren();
 if(rows[0].bps!==null){for(const r of rows){const span=el('span');span.style.flexGrow=String(BigInt(r.weight)===0n?0:Math.max(.0001,r.bps));bar.append(span)}target.append(bar)}
 rows.forEach((r,i)=>{const line=el('div',null,'distribution-row');line.append(el('span',labels[i]+' · '+r.count),el('strong',money(r.weight)+' tROOT · '+(r.bps===null?'—':(r.bps/100).toFixed(2)+'%')));target.append(line)});
 target.append(el('p',l('Share of ranked vote weight, not actual roster ownership or a decentralization score. Percentages are truncated.','Sıralı oy ağırlığı payı; gerçek aktif liste sahipliği veya merkeziyetsizlik puanı değildir. Yüzdeler aşağı kesilir.'),'small'));
}
function showProgress(c,cutoff){
 const target=$('progress');target.replaceChildren();if(!c)return;
 const box=el('div',null,'progress-box'),p=cutoffProgress(c.weight,cutoff);box.append(el('h3',l('Weight relative to ranking cutoff','Sıralama eşiğine göre oy ağırlığı')));
 if(p){const n=BigInt(p.bps),pct=(n/100n).toString()+'.'+(n%100n).toString().padStart(2,'0')+'%';box.append(el('div',pct,'value'));const bar=el('div',null,'progress-track'),fill=el('span');fill.style.width=p.barBps/100+'%';bar.setAttribute('aria-hidden','true');bar.append(fill);box.append(bar)}else box.append(el('p',l('Not applicable: zero cutoff.','Uygulanamaz: sıfır eşik.'),'small'));
 box.append(el('p',money(c.weight)+' / '+money(cutoff)+' tROOT · '+l('Static comparison, not seat probability.','Statik karşılaştırma, koltuk olasılığı değil.'),'small'));target.append(box);
}
function showCharts(name){
 const target=$('charts');target.replaceChildren();const days=Number($('window').value),rows=dailyWindow(history,days,name);
 if(!rows.length)return;
 target.append(el('p',l('Latest archived UTC date anchors the window. Dots are observed days only; missing dates remain blank.','Aralık son arşiv UTC gününe göre hesaplanır. Noktalar yalnızca gözlem günlerini gösterir; eksik günler boş kalır.')+' · '+rows.length+'/'+days,'small'));
 for(const [key,title,fmt] of [['weight',l('Validator vote weight (tROOT)','Validator oy ağırlığı (tROOT)'),money],['rank',l('Validator rank (lower is better)','Validator sırası (düşük daha iyi)'),String],['cutoff',l('Ranking cutoff (tROOT)','Sıralama eşiği (tROOT)'),money],['lag',l('Finality lag (blocks)','Kesinleşme farkı (blok)'),String]]){
  const box=el('div',null,'chart-block');box.append(el('h3',title));const valid=rows.filter(r=>r[key]!=null);if(!valid.length){box.append(el('p',l('No observations in this window.','Bu aralıkta gözlem yok.'),'small'));target.append(box);continue}
  const canvas=el('canvas');canvas.setAttribute('role','img');canvas.setAttribute('aria-label',title+' · '+valid.map(r=>r.date+': '+fmt(r[key])).join('; '));box.append(canvas,el('p',valid.at(-1).date+' · '+fmt(valid.at(-1)[key]),'small'));target.append(box);
  const draw=()=>{if(!canvas.isConnected)return;const w=canvas.clientWidth||280,h=130,dpr=Math.min(devicePixelRatio||1,2);canvas.width=w*dpr;canvas.height=h*dpr;const ctx=canvas.getContext('2d');if(!ctx)return;ctx.scale(dpr,dpr);const values=valid.map(r=>BigInt(r[key]));const lo=values.reduce((a,b)=>a<b?a:b),hi=values.reduce((a,b)=>a>b?a:b);const left=9,right=w-9,top=10,bottom=100;ctx.strokeStyle='#2b4255';ctx.lineWidth=1;for(let i=0;i<4;i++){const y=top+(bottom-top)*i/3;ctx.beginPath();ctx.moveTo(left,y);ctx.lineTo(right,y);ctx.stroke()}ctx.fillStyle='#72e2cc';for(let i=0;i<valid.length;i++){const x=left+(right-left)*valid[i].offset/(days-1),rel=hi===lo?.5:Number((values[i]-lo)*1000000n/(hi-lo))/1000000,y=key==='rank'?top+(bottom-top)*rel:bottom-(bottom-top)*rel;ctx.beginPath();ctx.arc(x,y,3.5,0,Math.PI*2);ctx.fill()}ctx.fillStyle='#a4b9ca';ctx.font='11px system-ui';ctx.fillText(l('Window start','Aralık başı'),left,124);ctx.textAlign='right';ctx.fillText(rows.at(-1).date,right,124)};
  requestAnimationFrame(draw);
 }
}
function showMovers(result,d){
 const wrap=el('div',null,'movement-grid');
 for(const [heading,items,cls] of [[l('Largest weight gains','En büyük oy artışları'),d.gainers,'gain'],[l('Largest weight losses','En büyük oy düşüşleri'),d.losers,'loss']]){
 const box=el('div',null,'movement-block');box.append(el('h3',heading));
 if(!items.length)box.append(el('p',l('No change observed.','Değişim gözlenmedi.'),'small'));
 for(const r of items){const line=el('div',null,'movement-row');line.append(el('span',r.name),el('strong',signed(r.weightChange)+' tROOT',cls));box.append(line)}wrap.append(box);
 }
 result.append(wrap,el('p',l('Movers include validators present in both archived observations only. New and departed validators are listed separately.','Değişim listesi yalnızca her iki arşiv gözleminde bulunan validatorları kapsar. Yeni ve ayrılan validatorlar ayrı listelenir.'),'small'));
}
function render(){
 document.documentElement.lang=lang;document.querySelectorAll('[data-t]').forEach(e=>e.textContent=lang==='tr'?tr[e.dataset.t]:e.dataset.en);$('language').textContent=lang==='en'?'TR':'EN';$('search').placeholder=l('Filter by name','İsme göre filtrele');$('search').setAttribute('aria-label',$('search').placeholder);$('filter').setAttribute('aria-label',l('Filter roster','Listeyi filtrele'));for(const opt of $('window').options)opt.textContent=opt.value+' '+l('days','gün');
 $('capture').disabled=$('load').disabled=busy;$('export').disabled=!current;
 const messages={ready:l('Ready. No live requests made.','Hazır. Henüz canlı sorgu yok.'),capturing:l('Reading a coherent ranking and roster…','Tutarlı sıralama ve aktif liste okunuyor…'),loading:l('Loading public daily archive…','Açık günlük arşiv yükleniyor…'),live:l('Live snapshot captured.','Canlı gözlem alındı.'),archive:l('Public archive loaded.','Açık arşiv yüklendi.')};
 $('status').textContent=messages[notice]??notice;
 if(!current){$('prev').disabled=$('next').disabled=true;for(const id of ['metrics','candidate-result','flags','trend','daily-result','distribution','progress','charts'])empty($(id),l('No observation yet.','Henüz gözlem yok.'));return}
 const name=$('candidate').value.trim().toLowerCase(),s=summarize(current,name);
 $('source').textContent=source==='live'?l('LIVE','CANLI'):l('PUBLIC ARCHIVE · UNVERIFIED','AÇIK ARŞİV · DOĞRULANMAMIŞ');
 $('observed').textContent=current.observed+' · '+l('Round','Tur')+' '+s.round;
 $('metrics').replaceChildren(...[
 [l('Ranked validators','Sıralanan validator'),s.ranked],[l('Active roster','Aktif liste'),s.active],[l('Seats','Koltuk'),s.seats],[l('Block height','Blok yüksekliği'),s.height],[l('Finality lag (blocks)','Kesinleşme farkı (blok)'),s.lag],[l('Relay synced','Relay senkron'),yes(s.synced)],[l('Cutoff (tROOT)','Eşik (tROOT)'),money(s.cutoff)],[l('Ranked vote weight (tROOT)','Toplam sıralı oy (tROOT)'),money(s.total)],[l('Top-seat share of ranked weight','İlk koltukların oy payı'),s.topShareBps==null?'—':(s.topShareBps/100).toFixed(2)+'%']
 ].map(v=>metric(...v)));
 showDistribution(current);
 const previous=history.find(x=>Date.parse(x.observed)<Date.parse(current.observed)&&x.observed.slice(0,10)!==current.observed.slice(0,10));
 const flags=observations(current,previous);const flagLabels={UNSYNCED:l('Relay reports unsynced','Relay senkron olmadığını bildiriyor'),HEIGHT_REGRESSION:l('Height lower than earlier observation','Yükseklik önceki gözlemden düşük'),LAG_INCREASE:l('Finality lag increased by at least 50 blocks','Kesinleşme farkı en az 50 blok arttı'),SEATS_CHANGED:l('Seat count changed','Koltuk sayısı değişti')};
 $('flags').replaceChildren(...(flags.length?flags.map(f=>el('div',f.level+' · '+flagLabels[f.code],f.level==='INFO'?'flag info':'flag')):[el('p',l('No configured review flag triggered.','Tanımlı inceleme uyarısı tetiklenmedi.'),'small')]),el('p',previous?l('Comparison: ','Karşılaştırma: ')+previous.observed:l('No earlier daily observation for comparison.','Karşılaştırılacak önceki günlük gözlem yok.'),'small'));
 const c=s.candidate;
 if(c)$('candidate-result').replaceChildren(...[[t('rank'),'#'+c.rank],[l('Vote weight (tROOT)','Oy ağırlığı (tROOT)'),money(c.weight)],[t('voters'),c.voters],[t('active'),yes(c.active)],[t('cutoff'),yes(c.cutoff)],[l('Strict additional weight (tROOT)','Eşiği aşmak için ek oy (tROOT)'),money(c.strictGap)]].map(v=>metric(...v)));
 else empty($('candidate-result'),current.active.includes(name)?l('Active roster member, not in ranking.','Aktif listede, sıralamada değil.'):l('Validator not found in this observation.','Validator bu gözlemde bulunamadı.'));
 showProgress(c,s.cutoff);
 const active=new Set(current.active),term=$('search').value.toLowerCase(),f=$('filter').value;
 const rows=current.ranked.filter(r=>r.name.includes(term)&&(f==='all'||f==='active'&&active.has(r.name)||f==='cutoff'&&r.cutoff||f==='outside'&&!r.cutoff));
 $('rowcount').textContent=rows.length+' / '+current.ranked.length;
 const pages=Math.max(1,Math.ceil(rows.length/PAGE_SIZE));page=Math.max(0,Math.min(page,pages-1));$('page').textContent=(page+1)+' / '+pages;$('prev').disabled=page===0;$('next').disabled=page>=pages-1;
 const labels=[t('rank'),t('name'),'tROOT',t('voters'),t('active'),t('cutoff')];
 $('rankings').replaceChildren(...rows.slice(page*PAGE_SIZE,(page+1)*PAGE_SIZE).map(r=>{const row=el('tr');[r.rank,r.name,money(r.weight),r.voters,yes(active.has(r.name)),yes(r.cutoff)].forEach((v,i)=>{const cell=el('td',v,i===4&&active.has(r.name)?'good':'');cell.dataset.label=labels[i];if(i===2)cell.title=totalRoot(r.weight);row.append(cell)});return row}));
 const rankedNames=new Set(current.ranked.map(r=>r.name));const unranked=current.active.filter(n=>!rankedNames.has(n));$('unranked').textContent=unranked.length?l('Active but not ranked: ','Aktif fakat sıralamada değil: ')+unranked.join(', '):'';
 if(!history.length){empty($('charts'),l('Load the archive to view charts.','Grafikler için arşivi yükleyin.'));empty($('trend'),l('Load the archive to view daily observations.','Günlük gözlemler için arşivi yükleyin.'));empty($('daily-result'),l('No daily comparison yet.','Henüz günlük karşılaştırma yok.'));return}
 showCharts(name);
 $('trend').replaceChildren(table([l('UTC date','UTC tarihi'),t('rank'),'tROOT',t('voters'),t('active'),l('Cutoff tROOT','Eşik tROOT'),l('Lag','Fark')],dailyWindow(history,Number($('window').value),name).reverse().map(z=>[z.date,z.rank??'—',money(z.weight),z.voters??'—',yes(z.active),money(z.cutoff),z.lag])));
 if(history.length<2){empty($('daily-result'),l('At least two daily observations are needed.','En az iki günlük gözlem gerekli.'));return}
 const d=movements(history[1],history[0]),result=$('daily-result');result.replaceChildren(el('h3',l('Latest daily comparison','Son günlük karşılaştırma')),el('p',d.from+' → '+d.to,'small'));
 const grid=el('div',null,'metrics');grid.append(...[[l('Ranked entrants','Sıralamaya giren'),d.entered.length],[l('Ranked departures','Sıralamadan çıkan'),d.left.length],[l('Roster entrants','Aktif listeye giren'),d.activeEntered.length],[l('Roster departures','Aktif listeden çıkan'),d.activeLeft.length],[l('Cutoff change tROOT','Eşik değişimi tROOT'),signed(d.cutoffChange)],[l('Finality lag change','Kesinleşme farkı değişimi'),d.lagChange]].map(v=>metric(...v)));result.append(grid);
 for(const [label,names] of [[l('Ranked entrants','Sıralamaya giren'),d.entered],[l('Ranked departures','Sıralamadan çıkan'),d.left],[l('Roster entrants','Aktif listeye giren'),d.activeEntered],[l('Roster departures','Aktif listeden çıkan'),d.activeLeft]])result.append(el('p',label+': '+(names.length?names.join(', '):l('None observed','Gözlenmedi')),'small'));
 showMovers(result,d);
 const w=el('div',null,'table-wrap');w.tabIndex=0;w.append(table([t('name'),l('Rank improvement','Sıra iyileşmesi'),l('Weight change tROOT','Oy değişimi tROOT'),l('Voter count change','Oy veren sayısı değişimi')],d.changes.sort((a,b)=>Math.abs(b.rankChange)-Math.abs(a.rankChange)).map(r=>[r.name,r.rankChange,signed(r.weightChange),r.voterChange])));result.append(w,el('p',l('Voter counts are aggregate; no individual voter identity changes inferred.','Oy veren sayıları toplamdır; bireysel kimlik değişimi çıkarılmaz.'),'small'));
}
async function act(type){if(busy)return;busy=true;notice=type==='live'?'capturing':'loading';render();try{if(type==='live'){current=await capture();source='live';notice='live'}else{const response=await fetch(ARCHIVE,{cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(15000)});if(!response.ok)throw Error('Archive HTTP '+response.status);const raw=await response.text();if(raw.length>25000000)throw Error('Archive too large');history=archiveRows(JSON.parse(raw));if(!history.length)throw Error('Archive empty');if(source!=='live'){current=history[0];source='archive'}notice='archive'}}catch(e){notice=l('Unavailable / review: ','Kullanılamıyor / incele: ')+e.message}finally{busy=false;render()}}
$('capture').onclick=()=>act('live');$('load').onclick=()=>act('archive');$('language').onclick=()=>{lang=lang==='en'?'tr':'en';render()};for(const id of ['candidate','search','filter','window'])$(id).addEventListener('input',()=>{page=0;render()});$('prev').onclick=()=>{page--;render()};$('next').onclick=()=>{page++;render()};window.addEventListener('resize',()=>{if(history.length)showCharts($('candidate').value.trim().toLowerCase())});
$('export').onclick=()=>{if(!current)return;const blob=new Blob([JSON.stringify({version:VERSION,snapshot:current,source,archive:history},null,2)],{type:'application/json'});const url=URL.createObjectURL(blob),a=el('a');a.href=url;a.download='anatolianode-network-v1.3.1-evidence.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)};
render();
