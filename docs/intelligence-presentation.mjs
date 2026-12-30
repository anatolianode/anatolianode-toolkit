// Presentation only: no network requests, no changes to exact evidence or core arithmetic.
export function shortDecimal(value,max=4){
 const [whole,fraction='']=String(value).split('.');
 if(!fraction||fraction.length<=max)return String(value);
 if(whole==='0'&&!/[1-9]/.test(fraction.slice(0,max)))return '<0.'+'0'.repeat(max-1)+'1';
 return whole+'.'+fraction.slice(0,max)+'…';
}
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=String(text);return n};
export function drawHistory(host,points,get,invert,t){
 host.replaceChildren();
 if(!points.length){host.append(el('div','chart-empty',t('No observations yet','Henüz gözlem yok')));return}
 const raw=points.map(get), values=raw.map(Number),canvas=el('canvas'),note=el('p','chart-note');
 canvas.setAttribute('role','img');canvas.setAttribute('aria-label',points.length+' observations · '+raw.join(', '));
 canvas.tabIndex=0;host.append(canvas,note);
 const w=Math.max(100,canvas.clientWidth),h=canvas.clientHeight||145,dpr=window.devicePixelRatio||1;
 canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
 const c=canvas.getContext('2d');c.scale(dpr,dpr);
 const min=Math.min(...values),max=Math.max(...values),span=max-min||Math.max(1,Math.abs(max)*0.1),left=12,right=w-12,top=24,bottom=h-24;
 const xy=i=>[points.length===1?w/2:left+(right-left)*i/(points.length-1), min===max?(top+bottom)/2:invert?top+(values[i]-min)/span*(bottom-top):bottom-(values[i]-min)/span*(bottom-top)];
 c.font='11px system-ui';c.fillStyle='#a8bbcd';c.strokeStyle='#294053';c.lineWidth=1;
 for(let i=0;i<=3;i++){let y=top+(bottom-top)*i/3;c.beginPath();c.moveTo(left,y);c.lineTo(right,y);c.stroke()}
 c.fillText(shortDecimal(String(invert?min:max),3),left,12);
 c.textAlign='right';c.fillText(shortDecimal(String(invert?max:min),3),right,h-5);c.textAlign='left';
 c.strokeStyle='#72e4c7';c.fillStyle='#72e4c7';c.lineWidth=2;c.beginPath();
 values.forEach((_,i)=>{const [x,y]=xy(i);i?c.lineTo(x,y):c.moveTo(x,y)});c.stroke();
 values.forEach((_,i)=>{const [x,y]=xy(i);c.beginPath();c.arc(x,y,points.length===1?5:3,0,2*Math.PI);c.fill()});
 let chosen=points.length-1;
 const select=i=>{chosen=Math.max(0,Math.min(points.length-1,i));note.textContent=points[chosen].observed+' · '+raw[chosen]};
 select(chosen);
 canvas.addEventListener('pointermove',e=>{const x=e.clientX-canvas.getBoundingClientRect().left;select(points.length===1?0:Math.round((x-left)/(right-left)*(points.length-1)))});
 canvas.addEventListener('keydown',e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();select(chosen+(e.key==='ArrowRight'?1:-1))}});
}
export function presentResult(host,obj,t){
 const open=host.querySelector('.raw-details')?.open;host.replaceChildren();
 if(typeof obj==='string'){host.append(el('p','out-note',obj));return}
 const stat=(label,value)=>{const n=el('div','result-stat');n.append(el('small','',label),el('b','',value??'—'));return n};
 const grid=(pairs)=>{const g=el('div','result-grid');for(const [k,v] of pairs)g.append(stat(k,v));host.append(g)};
 const head=(title,state,tone='neutral')=>{const n=el('div','out-head');n.append(el('strong','',title),el('span','tag '+tone,state));host.append(n)};
 const note=s=>host.append(el('p','out-note',s));
 const pct=(v,div)=>v==null?t('N/A','Yok'):(v/div).toFixed(2)+'%';
 const bar=(v)=>{if(v==null)return;const a=el('div','ratio-track'),b=el('div');b.style.width=Math.max(0,Math.min(100,v))+'%';a.append(b);host.append(a)};
 if(Array.isArray(obj)){
  const passed=obj.filter(x=>x.state==='PASS').length;
  head(t('API checks','API kontrolleri'),passed+'/'+obj.length+' PASS',passed===obj.length?'pass':'review');
  const labels={'Network identity and finality':'Ağ kimliği ve kesinleşme','Wrong network rejected':'Yanlış ağ reddedildi','Invalid validator name rejected':'Geçersiz validator adı reddedildi','Roster uniqueness':'Koltuk listesi benzersizliği'};
  for(const x of obj){const row=el('div','check-row');row.append(el('span','',t(x.name,labels[x.name]||x.name)),el('span','tag '+(x.state==='PASS'?'pass':'review'),x.state));host.append(row);if(x.detail)note(x.detail)}
 }else if('within_cutoff' in obj){
  head(t('Static ranking scenario','Sabit sıralama senaryosu'),obj.within_cutoff==='yes'?t('Within cutoff','Sınır içinde'):obj.within_cutoff==='no'?t('Outside cutoff','Sınır dışında'):t('Tie-dependent','Eşitliğe bağlı'));
  const rank=obj.best_rank===obj.worst_rank?'#'+obj.best_rank:'#'+obj.best_rank+'–'+obj.worst_rank;
  grid([[t('Projected rank','Tahmini sıra'),rank],[t('Seats','Koltuk'),obj.seats],[t('Projected tROOT','Tahmini tROOT'),shortDecimal(obj.projected_tROOT)],[t('Cutoff tROOT','Sınır tROOT'),shortDecimal(obj.cutoff_tROOT)],[t('Strict extra tROOT from current weight','Mevcut ağırlıktan gerekli ek tROOT'),shortDecimal(obj.strict_extra_tROOT)],[t('Round','Tur'),obj.round]]);
  note(t('Static scenario only, not seat assignment. Exact amounts in raw JSON.','Yalnızca sabit senaryo; koltuk ataması değildir. Tam miktarlar ham JSON içinde.'));note(obj.observed);
 }else if('relayHash' in obj || 'hashes' in obj){
  const independent='hashes' in obj,pass=obj.result==='PASS',match=obj.result==='MATCH_UNVERIFIED';
  head(t(independent?'Operator evidence':'Finalized block comparison',independent?'Operatör kanıtı':'Kesinleşmiş blok karşılaştırması'),pass?'PASS':match?t('MATCH · UNVERIFIED','EŞLEŞME · DOĞRULANMADI'):'REVIEW',pass?'pass':match?'neutral':'review');
  grid([[t('Block height','Blok yüksekliği'),obj.height]]);
  (independent?obj.hashes:[obj.relayHash,obj.indexerHash]).forEach((hash,i)=>host.append(el('div','hash',(independent?obj.operators[i]:i?'Indexer':'Relay')+': '+hash)));
  note(t(independent?'File match does not authenticate operators.':'Relay and indexer may share infrastructure; not independent operators.',independent?'Dosya eşleşmesi operatörleri doğrulamaz.':'Relay ve indexer ortak altyapı kullanabilir; bağımsız operatör kontrolü değildir.'));
 }else if(obj.assessment){
  const a=obj.assessment,no=a.result==='NO_CLOSED_INTERVALS'||a.result==='NO_EXPECTED_AMOUNT';
  head(t('Indexer sharing summary','Indexer paylaşım özeti'),no?'NO DATA':a.result==='REVIEW'?'REVIEW':t('SUMMARY ONLY','YALNIZCA ÖZET'),a.result==='REVIEW'?'review':'neutral');
  grid([[t('Block height','Blok yüksekliği'),a.height],[t('Closed intervals','Kapanmış dönem'),a.closedIntervals],[t('Expected (base units)','Beklenen (temel birim)'),a.expected],[t('Credited (base units)','Karşılanan (temel birim)'),a.credited],[t('Shortfall (base units)','Eksik (temel birim)'),a.shortfall],[t('Coverage','Karşılama'),pct(a.coveragePpm,10000)]]);
  if(!no)bar(a.coveragePpm==null?null:a.coveragePpm/10000);
  if(no)note(t('No measurable coverage. Zero expected amount is not 100% performance.','Ölçülebilir oran yok. Sıfır beklenen tutar %100 performans değildir.'));
  for(const issue of a.issues||[])note(issue);
  note(t('Indexer arithmetic only; not independent proof of payments or obligations.','Yalnızca indexer hesap özeti; ödemelerin veya yükümlülüklerin bağımsız kanıtı değildir.'));
 }else if('coverageBps' in obj){
  head(t('Interval calculation','Dönem hesabı'),t('UNVERIFIED INPUT','DOĞRULANMAMIŞ GİRDİ'));
  grid([[t('Expected (base units)','Beklenen (temel birim)'),obj.expected],[t('Received (base units)','Alınan (temel birim)'),obj.received],[t('Credited (base units)','Karşılanan (temel birim)'),obj.credited],[t('Shortfall (base units)','Eksik (temel birim)'),obj.shortfall],[t('Coverage','Karşılama'),pct(obj.coverageBps,100)]]);
  bar(obj.coverageBps==null?null:obj.coverageBps/100);
  note(t('Calculated from supplied data, not verified chain payments.','Girilen veriyle hesaplandı; doğrulanmış zincir ödemesi değildir.'));
 }else{head(t('Result','Sonuç'),t('DETAILS','AYRINTILAR'))}
 const d=el('details','raw-details');d.open=!!open;d.append(el('summary','',t('Raw JSON · exact evidence','Ham JSON · tam kanıt')),el('pre','',JSON.stringify(obj,null,2)));host.append(d)
}
