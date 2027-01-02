import {capture,metrics,compare,exportSession,importSession,demo} from './benchmark-observer-core.mjs';
const $=id=>document.getElementById(id);
const copy={
en:{intro:'Observe finalized public testnet blocks and compare real activity before, during and after a benchmark. No transactions, load generation or validator access.',capture:'Capture a sample',passive:'READ-ONLY',phase:'Observation phase',window:'Consecutive block intervals',before:'Before',during:'During',after:'After',captureLive:'Capture live data',demo:'Try demo',limits:'Manual only · 9 or 15 sequential public API calls, spaced 800 ms apart · no automatic retries.',comparison:'Phase comparison',tpsTitle:'Observed throughput',tpsNote:'User transactions per second across the sampled chain-time interval; not maximum network capacity.',details:'Measurement details',evidence:'Save and reopen evidence',evidenceNote:'JSON stores the sampled block hashes and metrics inputs. Import validates structure and recomputes values, but cannot authenticate the original source or prove finality.',save:'Export JSON',load:'Open JSON',reset:'Clear session',footer:'Independent AnatoliaNode research tool. Testnet only. Results are observations, not official benchmark scores or consensus proofs.',api:'API reference',consensus:'Consensus reference',ready:'Select a phase to capture, or try the synthetic demo.',working:'Reading public data…',progress:'Blocks read',done:'Sample captured.',demoDone:'Synthetic demonstration loaded. No network calls made.',loaded:'Evidence opened; original provenance unverified.',cleared:'Session cleared.',error:'Capture or import stopped',live:'PUBLIC API DATA',imported:'IMPORTED — UNVERIFIED',synthetic:'SYNTHETIC DEMO',demoNotice:'Illustrative values only; not IceRoot performance data.',liveNotice:'Finalized historical sample, not the live tip. Slot gaps are inferred from the documented eight-second schedule. Phase labels are operator-assigned.',importNotice:'Imported sample: publication and original provenance have not been independently verified.',observed:'Observed TPS',produced:'Produced blocks',missed:'Inferred missed slots',success:'Observed slot success',avg:'Mean block interval',tx:'User transactions',duration:'Elapsed chain time (s)',payload:'Mean payload (KiB)',maxPayload:'Max payload (KiB)',maxBlock:'Max block size (KiB)',gap:'Finality gap (blocks)',age:'Finalized age at tip (s)',tipAge:'Tip age at capture (s)',label:'Metric',clockWarning:'Tip appears stale or local clock skewed — interpret with caution.',seconds:'s',replace:'Clear or export the current session before switching source or window.',phaseError:'Use non-overlapping samples in chronological phase order.',networkError:'Public API unavailable or response invalid. Nothing was changed. Retry manually later.'},
tr:{intro:'Kesinleşmiş testnet bloklarını gözlemleyin; benchmark öncesi, sırası ve sonrasındaki gerçek aktiviteyi karşılaştırın. İşlem gönderilmez, yük üretilmez, validator erişimi gerekmez.',capture:'Örneklem al',passive:'SALT OKUNUR',phase:'Gözlem aşaması',window:'Ardışık blok aralığı',before:'Önce',during:'Sırasında',after:'Sonra',captureLive:'Canlı veri al',demo:'Demoyu dene',limits:'Yalnız manuel · 800 ms arayla 9 veya 15 sıralı public API isteği · otomatik tekrar yok.',comparison:'Aşama karşılaştırması',tpsTitle:'Gözlenen işlem hızı',tpsNote:'Örneklenen zincir zamanı boyunca saniyedeki kullanıcı işlemleri; ağın azami kapasitesi değildir.',details:'Ölçüm detayları',evidence:'Kanıtı kaydet ve aç',evidenceNote:'JSON, örneklenen blok hashlerini ve ölçüm girdilerini saklar. İçe aktarırken yapı kontrol edilir ve değerler yeniden hesaplanır; kaynağın özgünlüğü ve finality kanıtlanamaz.',save:'JSON indir',load:'JSON aç',reset:'Oturumu temizle',footer:'Bağımsız AnatoliaNode araştırma aracı. Yalnız testnet. Sonuçlar gözlemdir; resmî benchmark puanı veya konsensüs kanıtı değildir.',api:'API belgesi',consensus:'Konsensüs belgesi',ready:'Bir aşama seçip ölçüm al veya sentetik demoyu dene.',working:'Public API okunuyor…',progress:'Okunan blok',done:'Örneklem kaydedildi.',demoDone:'Sentetik demo yüklendi. Ağ isteği yapılmadı.',loaded:'Kanıt açıldı; özgün kaynak doğrulanmadı.',cleared:'Oturum temizlendi.',error:'Ölçüm veya içe aktarma durdu',live:'PUBLIC API VERİSİ',imported:'İÇE AKTARILDI — DOĞRULANMADI',synthetic:'SENTETİK DEMO',demoNotice:'Yalnızca örnek değerler; IceRoot performans verisi değildir.',liveNotice:'Kesinleşmiş geçmiş örneklem; canlı zincir ucu değil. Slot boşlukları belgelenmiş sekiz saniyelik düzenden çıkarılır. Aşama etiketlerini operatör belirler.',importNotice:'İçe aktarılan örneklem: yayın ve özgün kaynak bağımsız doğrulanmadı.',observed:'Gözlenen TPS',produced:'Üretilen blok',missed:'Çıkarılan kaçırılan slot',success:'Gözlenen slot başarısı',avg:'Ort. blok aralığı',tx:'Kullanıcı işlemi',duration:'Geçen zincir zamanı (sn)',payload:'Ort. payload (KiB)',maxPayload:'En büyük payload (KiB)',maxBlock:'En büyük blok (KiB)',gap:'Finality farkı (blok)',age:'Uçta kesinleşmiş blok yaşı (sn)',tipAge:'Ölçümde zincir ucu yaşı (sn)',label:'Ölçüm',clockWarning:'Zincir ucu eski veya yerel saat sapmış olabilir — dikkatle yorumlayın.',seconds:'sn',replace:'Kaynak veya pencereyi değiştirmeden mevcut oturumu temizle ya da dışa aktar.',phaseError:'Çakışmayan örneklemleri kronolojik aşama sırasına göre kullan.',networkError:'Public API erişilemiyor veya yanıt geçersiz. Değişiklik yapılmadı. Daha sonra manuel deneyin.'}
};
let lang='en',captures=[],busy=false,imported=false,state='ready',errorCode='',progress='';
const t=k=>copy[lang][k]??k;
const fmt=(n,d=2)=>n.toLocaleString(lang==='tr'?'tr-TR':'en-CA',{maximumFractionDigits:d,minimumFractionDigits:0});
const utc=ms=>new Date(ms).toISOString().replace('T',' ').slice(0,19)+' UTC';
function el(tag,text,cls){const node=document.createElement(tag);if(text!==undefined)node.textContent=text;if(cls)node.className=cls;return node}
function setState(s,e=''){state=s;errorCode=e;progress='';renderStatus()}
function renderStatus(){$('status').className='status'+(state==='error'?' error':'');$('status').textContent=state==='error'?t('error')+': '+t(errorCode)+'':t(state)+(progress?' · '+t('progress')+' '+progress:'')}
function disable(){for(const id of ['live','demo','window','phase','load','reset'])$(id).disabled=busy;$('save').disabled=busy||!captures.length}
function render(){
  document.documentElement.lang=lang;
  document.querySelectorAll('[data-t]').forEach(x=>x.textContent=t(x.dataset.t));
  $('en').setAttribute('aria-pressed',String(lang==='en'));$('tr').setAttribute('aria-pressed',String(lang==='tr'));
  renderStatus();disable();$('results').hidden=!captures.length;
  if(!captures.length)return;
  const synthetic=captures[0].source==='demo',ms=captures.map(metrics);
  $('source').textContent=t(synthetic?'synthetic':imported?'imported':'live');
  $('notice').textContent=t(synthetic?'demoNotice':imported?'importNotice':'liveNotice')+(ms.some(m=>m.tipAgeSeconds>60||m.tipAgeSeconds< -15)?' '+t('clockWarning'):'');
  $('cards').replaceChildren();$('plot').replaceChildren();$('head').replaceChildren();$('table').replaceChildren();
  const keys=[['produced',m=>fmt(m.produced,0)],['missed',m=>fmt(m.inferredMissed,0)],['success',m=>fmt(m.slotSuccess*100)+'%'],['avg',m=>fmt(m.meanBlockSeconds)+' '+t('seconds')]];
  const details=[['tx',m=>fmt(m.totalTx,0)],['duration',m=>fmt(m.seconds)],['payload',m=>fmt(m.meanPayload/1024)],['maxPayload',m=>fmt(m.maxPayload/1024)],['maxBlock',m=>fmt(m.maxBlockBytes/1024)],['gap',m=>fmt(m.finalityGap,0)],['age',m=>fmt(m.finalizedAgeSeconds)],['tipAge',m=>fmt(m.tipAgeSeconds)]];
  for(let i=0;i<captures.length;i++){
    const c=captures[i],m=ms[i],card=el('article',undefined,'metric-card');
    card.append(el('h3',t(c.phase)),el('div','#'+m.startHeight+' → #'+m.endHeight,'stamp'),el('div',utc(m.startTime)+' – '+utc(m.endTime),'stamp'),el('div',fmt(m.observedTPS,4),'big'),el('div',t('observed'),'big-label'));
    for(const [k,f] of keys){const r=el('div',undefined,'card-row');r.append(el('span',t(k)),el('strong',f(m)));card.append(r)}
    $('cards').append(card);
    const row=el('div',undefined,'plot-row');const bar=el('progress',undefined,'track');bar.max=Math.max(0.001,...ms.map(x=>x.observedTPS));bar.value=m.observedTPS;bar.dataset.phase=c.phase;bar.setAttribute('aria-label',t(c.phase)+' '+t('observed'));row.append(el('span',t(c.phase)),bar,el('span',fmt(m.observedTPS,4),'plot-value'));$('plot').append(row);
  }
  const header=el('tr');header.append(el('th',t('label')),...captures.map(c=>el('th',t(c.phase))));$('head').append(header);
  for(const [k,f] of details){const row=el('tr');row.append(el('td',t(k)),...ms.map(m=>el('td',f(m))));$('table').append(row)}
}
$('en').onclick=()=>{lang='en';render()};$('tr').onclick=()=>{lang='tr';render()};
$('demo').onclick=()=>{if(busy)return;if(captures.length){setState('error','replace');return}captures=demo(Number($('window').value));imported=false;setState('demoDone');render()};
$('live').onclick=async()=>{
  if(busy)return;const phase=$('phase').value,n=Number($('window').value);
  if(captures.length&&(captures[0].source!=='live'||captures[0].intervals!==n)){setState('error','replace');return}
  busy=true;setState('working');disable();
  try{const c=await capture(phase,n,{onProgress:(a,b)=>{progress=a+'/'+b;renderStatus()}});
    captures=compare([...captures.filter(x=>x.phase!==phase),c]);setState('done');
  }catch(e){console.warn('Observer stopped:',e.message);setState('error',/overlapping|boundary/.test(e.message)?'phaseError':'networkError')}
  finally{busy=false;render()}
};
$('save').onclick=()=>{if(busy||!captures.length)return;const url=URL.createObjectURL(new Blob([JSON.stringify(exportSession(captures),null,2)+'\n'],{type:'application/json'}));const a=el('a');a.href=url;a.download='anatolianode-benchmark-observer-'+captures[0].source+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)};
$('load').onchange=async()=>{const file=$('load').files[0];if(!file||busy)return;
  if(captures.length){setState('error','replace');$('load').value='';return}
  busy=true;disable();try{if(file.size>250000)throw Error('too large');captures=importSession(JSON.parse(await file.text()));imported=true;$('window').value=String(captures[0].intervals);setState('loaded')}catch{setState('error','invalid JSON / geçersiz JSON')}finally{$('load').value='';busy=false;render()}
};
$('reset').onclick=()=>{if(busy)return;captures=[];imported=false;setState('cleared');render()};
render();
