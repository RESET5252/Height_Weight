const COLORS={JAY:'#4a7dd6',RUI:'#2fb3c9',YUI:'#e86a92'};
const STORE='growing-together-records-v1';let records=JSON.parse(localStorage.getItem(STORE)||'[]');let metric='height';let chart;let recentChild='JAY';
const $=id=>document.getElementById(id);const fmt=n=>Number(n).toFixed(1);
const BIRTHDAYS={JAY:'2009-11-11',RUI:'2015-02-02',YUI:'2015-02-02'};
function ageInMonths(child,dateText){
  const [y,m,d]=dateText.split('-').map(Number);
  const [by,bm,bd]=BIRTHDAYS[child].split('-').map(Number);
  const start=new Date(Date.UTC(by,bm-1,bd)), end=new Date(Date.UTC(y,m-1,d));
  if(end<start)return null;
  let total=0, cursor=new Date(start);
  while(cursor.getUTCFullYear()<end.getUTCFullYear()){
    const next=new Date(Date.UTC(cursor.getUTCFullYear()+1,0,1));
    const yearDays=(Date.UTC(cursor.getUTCFullYear()+1,0,1)-Date.UTC(cursor.getUTCFullYear(),0,1))/86400000;
    total+=(next-cursor)/86400000/yearDays;
    cursor=next;
  }
  const yearDays=(Date.UTC(cursor.getUTCFullYear()+1,0,1)-Date.UTC(cursor.getUTCFullYear(),0,1))/86400000;
  total+=(end-cursor)/86400000/yearDays;
  return Math.round(total*120)/10;
}
const THEME_STORE='growing-together-theme';const SYNC_URL_KEY='growing-sync-url';const SYNC_TOKEN_KEY='growing-sync-token';
function storeGet(k){try{return localStorage.getItem(k)}catch(e){const m=document.cookie.match(new RegExp('(?:^|; )'+k+'=([^;]*)'));return m?decodeURIComponent(m[1]):null}}
function storeSet(k,v){try{localStorage.setItem(k,v)}catch(e){}document.cookie=k+'='+encodeURIComponent(v)+';max-age=31536000;path=/;SameSite=Lax'}let syncing=false;function applyTheme(theme){document.documentElement.dataset.theme=theme;$('themeToggle').textContent=theme==='dark'?'☀':'☾';$('themeToggle').title=theme==='dark'?'라이트 모드로 전환':'다크 모드로 전환';$('themeToggle').setAttribute('aria-label',$('themeToggle').title);const meta=document.querySelector('meta[name="theme-color"]');if(meta)meta.content=theme==='dark'?'#111522':'#f6f7fb';if(chart)renderChart()}function save(changedRecord=null){localStorage.setItem(STORE,JSON.stringify(records));render();if(changedRecord)markPending(changedRecord)}
function jsonp(params){return new Promise((resolve,reject)=>{const cb='gcb_'+Date.now()+'_'+Math.floor(Math.random()*1e6);const s=document.createElement('script');const timer=setTimeout(()=>{cleanup();reject(new Error('요청 시간 초과'))},15000);function cleanup(){clearTimeout(timer);delete window[cb];s.remove()}window[cb]=data=>{cleanup();resolve(data)};params.callback=cb;s.src=storeGet(SYNC_URL_KEY)+'?'+new URLSearchParams(params).toString();s.onerror=()=>{cleanup();reject(new Error('연결 실패'))};document.head.appendChild(s)})}
// ---- 자동 동기화 (패밀리넷·세금 장부와 같은 패턴) ----
// 미반영 변경은 pending 큐에 남겨 두고, 반영이 끝나기 전에는 불러오기로 덮지 않는다.
const PENDING_KEY='growing-sync-pending-v1';const SYNC_FAILED_KEY='growing-sync-failed';const KNOWN_KEYS_KEY='growing-sync-known-keys-v1';
let autoTimer=null,pullAfterPush=false,lastPullAt=0,lastSyncError='';
function syncConnected(){return !!(storeGet(SYNC_URL_KEY)&&storeGet(SYNC_TOKEN_KEY))}
function recordKey(r){return r.child+'|'+r.date}
function loadPending(){try{const p=JSON.parse(localStorage.getItem(PENDING_KEY)||'[]');return Array.isArray(p)?p:[]}catch(e){return[]}}
function savePending(p){try{localStorage.setItem(PENDING_KEY,JSON.stringify(p))}catch(e){}}
function isDirty(){return loadPending().length>0}
function loadKnownKeys(){try{const k=JSON.parse(localStorage.getItem(KNOWN_KEYS_KEY)||'[]');return new Set(Array.isArray(k)?k:[])}catch(e){return new Set()}}
function saveKnownKeys(set){try{localStorage.setItem(KNOWN_KEYS_KEY,JSON.stringify([...set]))}catch(e){}}
function setSyncState(t,color){const el=$('syncState');if(el){el.textContent=t;el.style.color=color||''}}
function refreshSyncState(){
  if(!syncConnected())setSyncState('동기화 미연결','#94a3b8');
  else if(isDirty()&&localStorage.getItem(SYNC_FAILED_KEY)==='1')setSyncState('동기화 반영 실패 · 재연결 시 재시도','#e11d48');
  else if(isDirty())setSyncState('동기화 반영 대기 중…','#d97706');
  else setSyncState('동기화됨','#0d9488');
}
function markPending(list){
  const map=new Map(loadPending().map(r=>[recordKey(r),r]));
  (Array.isArray(list)?list:[list]).forEach(r=>{if(r&&r.child&&r.date)map.set(recordKey(r),r)});
  savePending([...map.values()]);refreshSyncState();scheduleAutoPush();
}
function scheduleAutoPush(){
  if(!syncConnected()||!isDirty())return;
  clearTimeout(autoTimer);
  autoTimer=setTimeout(()=>{if(pullAfterPush){pullAfterPush=false;syncNow(true)}else pushPending()},1500);
}
async function syncPush(record){const token=storeGet(SYNC_TOKEN_KEY);if(!token||!record)throw new Error('연결 설정이 없습니다.');const res=await jsonp({action:'upsert',token,record:JSON.stringify(record)});if(!res.ok)throw new Error(res.error||'sync error')}
async function pushPending(){
  if(!syncConnected()){refreshSyncState();return false}
  if(!isDirty()){refreshSyncState();return true}
  if(syncing){scheduleAutoPush();return false}
  syncing=true;setSyncState('동기화 반영 중…','#d97706');
  try{
    for(const rec of loadPending()){
      await syncPush(rec);
      savePending(loadPending().filter(r=>!(recordKey(r)===recordKey(rec)&&JSON.stringify(r)===JSON.stringify(rec))));
      const known=loadKnownKeys();known.add(recordKey(rec));saveKnownKeys(known);
    }
    try{localStorage.setItem(SYNC_FAILED_KEY,'0')}catch(e){}
    lastSyncError='';
  }catch(e){
    try{localStorage.setItem(SYNC_FAILED_KEY,'1')}catch(err){}
    lastSyncError='시트 반영 실패: '+e.message;
    setSyncState('동기화 반영 실패 · 재연결 시 재시도','#e11d48');
    return false;
  }finally{syncing=false}
  refreshSyncState();
  if(isDirty())scheduleAutoPush();
  return !isDirty();
}
async function syncPull(auto){
  if(!syncConnected()){refreshSyncState();return false}
  if(isDirty()){pullAfterPush=true;scheduleAutoPush();refreshSyncState();return false}
  if(syncing)return false;
  syncing=true;lastPullAt=Date.now();setSyncState('동기화 불러오는 중…','#d97706');
  try{
    const res=await jsonp({action:'list',token:storeGet(SYNC_TOKEN_KEY)});
    if(!res.ok)throw new Error(res.error||'sync error');
    const remote=Array.isArray(res.records)?res.records:[];
    if(!remote.length&&records.length){
      lastSyncError='시트가 비어 있어 불러오기를 중단하고, 이 기기 기록을 시트에 반영합니다.';
      markPending(records.slice());
      setSyncState('빈 시트 보호됨 · 반영 필요','#d97706');
      return false;
    }
    // 기록 단위 병합: 시트 기록을 기본으로, 시트에 없는 로컬 기록은 지우지 않는다.
    // 단, 이전에 시트에 있던 것으로 아는 기록이 사라졌으면 시트에서 지운 것으로 보고 로컬에서도 뺀다.
    const known=loadKnownKeys();
    const merged=new Map(remote.map(r=>[recordKey(r),r]));
    const localOnly=[];
    records.forEach(r=>{
      if(merged.has(recordKey(r)))return;
      if(known.has(recordKey(r)))return;
      merged.set(recordKey(r),r);localOnly.push(r);
    });
    loadPending().forEach(r=>merged.set(recordKey(r),r));
    records=[...merged.values()];
    localStorage.setItem(STORE,JSON.stringify(records));
    saveKnownKeys(new Set(remote.map(recordKey)));
    render();
    lastSyncError='';
    if(localOnly.length)markPending(localOnly);else refreshSyncState();
    return true;
  }catch(e){
    lastSyncError='연결 실패: '+e.message;
    setSyncState('동기화 불러오기 실패','#e11d48');
    return false;
  }finally{syncing=false}
}
async function syncNow(auto){
  if(!syncConnected()){refreshSyncState();return false}
  lastPullAt=Date.now();
  if(isDirty()){
    const ok=await pushPending();
    if(!ok||isDirty())return false;
  }
  return syncPull(auto);
}
function toast(s){$('toast').textContent=s;$('toast').classList.add('show');setTimeout(()=>$('toast').classList.remove('show'),2300)}
function normalizeAges(){records.forEach(r=>{const a=ageInMonths(r.child,r.date);if(a!=null)r.ageMonths=a})}
function render(){normalizeAges();renderSummary();renderChart();renderRecent();$('recordCount').textContent=records.length+'개 기록'}
function latest(child,key){return records.filter(r=>r.child===child&&r[key]!=null).sort((a,b)=>b.date.localeCompare(a.date))[0]}
function renderSummary(){$('summary').innerHTML=['JAY','RUI','YUI'].map(c=>{let h=latest(c,'height'),w=latest(c,'weight');return '<article class="summary-card"><div class="summary-top"><span class="summary-name">'+c+'</span><span class="avatar '+c.toLowerCase()+'">'+c[0]+'</span></div><div class="summary-value">'+(h?fmt(h.height):'—')+' <small>cm</small></div><div class="summary-value summary-weight">'+(w?fmt(w.weight):'—')+' <small>kg</small></div></article>'}).join('')}
let tooltipTimer=null,tooltipShownKey=null,tooltipToken=0;
const CHILDREN=['JAY','RUI','YUI'];
let visibleChildren=new Set(CHILDREN);
try{const saved=JSON.parse(localStorage.getItem('growing-chart-visible-v1')||'null');if(Array.isArray(saved)){const valid=saved.filter(c=>CHILDREN.includes(c));if(valid.length)visibleChildren=new Set(valid)}}catch(e){}
function saveVisibleChildren(){try{localStorage.setItem('growing-chart-visible-v1',JSON.stringify([...visibleChildren]))}catch(e){}}
const lastLabelPlugin={
  id:'lastLabel',
  afterDatasetsDraw(chart){
    const {ctx,chartArea}=chart;const unit=metric==='height'?'cm':'kg';
    chart.data.datasets.forEach((ds,di)=>{
      if(!ds.data.length)return;
      const meta=chart.getDatasetMeta(di);const pt=meta.data[meta.data.length-1];if(!pt)return;
      const last=ds.data[ds.data.length-1];
      const text=ds.label+' '+Number(last.y).toFixed(1)+unit;
      ctx.save();ctx.font='700 11px "DM Sans","Noto Sans KR",sans-serif';
      const w=ctx.measureText(text).width;
      let x=Math.min(pt.x+8,chartArea.right-w-2);x=Math.max(x,chartArea.left+2);
      let y=pt.y-10;if(ds.label==='YUI')y=pt.y+18;
      y=Math.max(y,chartArea.top+12);y=Math.min(y,chartArea.bottom-4);
      ctx.fillStyle=COLORS[ds.label];ctx.textAlign='left';ctx.textBaseline='middle';
      ctx.fillText(text,x,y);ctx.restore();
    });
  }
};
function scheduleTooltipHide(){
  clearTimeout(tooltipTimer);
  const token=++tooltipToken;
  tooltipTimer=setTimeout(()=>{if(token===tooltipToken)hideTooltip()},1500);
}
function hideTooltip(){
  clearTimeout(tooltipTimer);tooltipTimer=null;tooltipShownKey=null;tooltipToken++;
  if(chart){chart.setActiveElements([]);if(chart.tooltip){chart.tooltip.setActiveElements([],{x:0,y:0});chart.tooltip.opacity=0}chart.update('none')}
}
const tooltipAutoHidePlugin={
  id:'tooltipAutoHide',
  afterDraw(c){
    if(c.tooltip&&c.tooltip.opacity>0&&!tooltipTimer)scheduleTooltipHide();
  }
};
function renderChart(){
  const key=metric;
  const dark=document.documentElement.dataset.theme==='dark';
  const gridColor=dark?'rgba(255,255,255,0.07)':'#eef0f6';
  const tickColor=dark?'#8b93a7':'#9ba0ad';
  const small=window.matchMedia('(max-width:680px)').matches;
  const datasets=CHILDREN.filter(c=>visibleChildren.has(c)).map(c=>({
    label:c,
    data:records
      .filter(r=>r.child===c&&r[key]!=null&&r.ageMonths!=null)
      .map(r=>({x:Number(r.ageMonths)/12,y:Number(r[key]),date:r.date}))
      .sort((a,b)=>a.x-b.x),
    borderColor:COLORS[c],
    backgroundColor:ctx=>{
      const {ctx:cc,chartArea}=ctx.chart;
      if(!chartArea)return COLORS[c]+'33';
      const g=cc.createLinearGradient(0,chartArea.top,0,chartArea.bottom);
      g.addColorStop(0,COLORS[c]+(dark?'59':'40'));
      g.addColorStop(1,COLORS[c]+'00');
      return g;
    },
    showLine:true,
    fill:'origin',
    tension:0.35,
    borderWidth:2.5,
    borderCapStyle:'round',
    borderJoinStyle:'round',
    pointRadius:ctx=>ctx.dataIndex===ctx.dataset.data.length-1?(small?4.5:5.5):(small?2.2:3),
    pointHoverRadius:small?6:7,
    pointBorderWidth:1.5,
    pointBorderColor:'#ffffff',
    pointBackgroundColor:COLORS[c],
    pointHoverBackgroundColor:COLORS[c],
    pointHoverBorderColor:'#ffffff'
  }));
  $('chartTitle').textContent=key==='height'?'키 성장 비교 (cm)':'몸무게 성장 비교 (kg)';
  $('chartUnit').textContent='';
  $('legend').innerHTML=CHILDREN.map(c=>{
    const on=visibleChildren.has(c);
    return '<button type="button" class="legend-item'+(on?'':' off')+'" data-child="'+c+'" aria-pressed="'+on+'" title="'+c+' 표시 '+(on?'끄기':'켜기')+'"><i class="dot" style="background:'+COLORS[c]+'"></i>'+c+'</button>';
  }).join('');
  document.querySelectorAll('#legend .legend-item').forEach(b=>b.onclick=()=>{
    const c=b.dataset.child;
    if(visibleChildren.has(c)){
      if(visibleChildren.size===1){toast('한 명은 표시해야 해요.');return}
      visibleChildren.delete(c);
    }else visibleChildren.add(c);
    saveVisibleChildren();renderChart();
  });
  const pts=datasets.flatMap(d=>d.data);
  let xMin,xMax,yMin,yMax,xStep=2;
  if(pts.length){
    const xs=pts.map(p=>p.x),ys=pts.map(p=>p.y);
    const minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys);
    const xPad=Math.max(0.4,(maxX-minX)*0.04);
    xMin=Math.max(0,Math.floor(minX-xPad));xMax=Math.ceil(maxX+xPad);
    if(xMax-xMin<4){xMax=xMin+4}
    xStep=(xMax-xMin)>10?2:((xMax-xMin)>5?1:0.5);
    const yStep=(maxY-minY)>60?10:5;
    const yPad=Math.max((maxY-minY)*0.08,key==='height'?3:1.5);
    yMin=Math.max(0,Math.floor((minY-yPad)/yStep)*yStep);
    yMax=Math.ceil((maxY+yPad)/yStep)*yStep;
    if(yMax-yMin<yStep*2)yMax=yMin+yStep*2;
  }

  const options={
    responsive:true,
    maintainAspectRatio:false,
    events:['click'],
    interaction:{mode:'nearest',intersect:false},
    animation:{duration:600,easing:'easeOutQuart'},
    onClick:(event,elements)=>{
      if(!elements.length){hideTooltip();return}
      const el=elements[0];const k=el.datasetIndex+':'+el.index;
      if(tooltipShownKey===k){hideTooltip();return}
      tooltipShownKey=k;
      scheduleTooltipHide();
    },
    plugins:{
      legend:{display:false},
      tooltip:{
        backgroundColor:'#27334d',
        padding:12,
        displayColors:true,
        cornerRadius:10,
        animation:{duration:120},
        callbacks:{
          title:items=>items.length?items[0].raw.x.toFixed(1)+'세 · '+items[0].raw.date:'',
          label:item=>item.dataset.label+'  '+item.raw.y+(key==='height'?' cm':' kg')
        }
      }
    },
    scales:{
      x:{
        type:'linear',
        min:xMin,
        max:xMax,
        ticks:{color:tickColor,stepSize:xStep,callback:v=>(Number.isInteger(v)?v:v.toFixed(1))+'세'},
        grid:{color:gridColor},
        border:{display:false}
      },
      y:{
        min:yMin,
        max:yMax,
        grid:{color:gridColor},
        border:{display:false},
        ticks:{color:tickColor,maxTicksLimit:7}
      }
    }
  };

  clearTimeout(tooltipTimer);tooltipTimer=null;tooltipShownKey=null;tooltipToken++;
  if(chart){
    chart.data.datasets=datasets;
    chart.options=options;
    chart.setActiveElements([]);
    if(chart.tooltip){chart.tooltip.setActiveElements([],{x:0,y:0});chart.tooltip.opacity=0}
    chart.update('none');
  }else{
    chart=new Chart($('compareChart'),{type:'scatter',data:{datasets},options,plugins:[lastLabelPlugin,tooltipAutoHidePlugin]});
  }
}
function renderRecent(){
  document.querySelectorAll('#recentChild button').forEach(b=>b.classList.toggle('active',b.dataset.child===recentChild));
  const sorted=records.filter(r=>r.child===recentChild).sort((a,b)=>b.date.localeCompare(a.date)).slice(0,5);
  const delta=(cur,prev,unit)=>{if(cur==null||prev==null)return '';const d=cur-prev;if(Math.abs(d)<0.05)return '<small class="delta flat">±0</small>';return '<small class="delta '+(d>0?'up':'down')+'">'+(d>0?'+':'')+d.toFixed(1)+'</small>'};
  $('recentList').innerHTML=sorted.length?sorted.map((r,i)=>{const prev=sorted[i+1];return '<div class="recent-row"><div class="recent-who"><span class="avatar '+r.child.toLowerCase()+'">'+r.child[0]+'</span><div><b>'+r.date+'</b><small>만 '+(r.ageMonths/12).toFixed(1)+'세</small></div></div><div class="recent-num">'+(r.height==null?'—':fmt(r.height))+' <small>cm</small>'+delta(r.height,prev&&prev.height)+'</div><div class="recent-num">'+(r.weight==null?'—':fmt(r.weight))+' <small>kg</small>'+delta(r.weight,prev&&prev.weight)+'</div></div>'}).join(''):'<div class="empty">아직 기록이 없습니다.</div>';
}
function importWorkbook(file){const reader=new FileReader();reader.onload=e=>{try{const wb=XLSX.read(e.target.result,{type:'array',cellDates:true});const rows=XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{header:1,raw:true});let added=[];for(let i=2;i<rows.length;i++){const row=rows[i];if(!row||!row[0])continue;let date=row[0] instanceof Date?row[0].toISOString().slice(0,10):String(row[0]).slice(0,10);if(!/^\d{4}-\d{2}-\d{2}$/.test(date))continue;const ageJay=Number(row[1]),ageRui=Number(row[4]);[['JAY',ageJay,row[2],row[3]],['RUI',ageRui,row[5],row[6]],['YUI',ageRui,row[7],row[8]]].forEach(([child,age,h,w])=>{if((Number.isFinite(Number(h))&&h!==null&&h!=='')||(Number.isFinite(Number(w))&&w!==null&&w!=='')){added.push({child,date,ageMonths:Number.isFinite(age)?Math.round(age*12*10)/10:null,height:h==null||h===''?null:Number(h),weight:w==null||w===''?null:Number(w)})}})}if(!added.length)throw new Error('측정 데이터를 찾지 못했습니다.');const unique=[...new Map(added.map(r=>[r.child+'|'+r.date,r])).values()];records=records.filter(old=>!unique.some(n=>n.child===old.child&&n.date===old.date));records.push(...unique);save();markPending(unique);toast(unique.length+'개 측정 기록을 가져왔습니다.')}catch(err){toast('가져오기에 실패했습니다: '+err.message)}};reader.readAsArrayBuffer(file)}
applyTheme(localStorage.getItem(THEME_STORE)||'light');$('syncSettings').onclick=()=>{$('syncUrl').value=storeGet(SYNC_URL_KEY)||'';$('syncToken').value=storeGet(SYNC_TOKEN_KEY)||'';$('syncPanel').hidden=false;$('syncUrl2').value=storeGet(SYNC_URL_KEY)||'';$('syncToken2').value=storeGet(SYNC_TOKEN_KEY)||'';$('syncPanel').scrollIntoView({behavior:'smooth'})};
if($('syncCancel'))$('syncCancel').onclick=()=>$('syncDialog').hidden=true;
const saveSync=()=>{const st=$('syncStatus');if(st)st.textContent='저장 중…';const url=$('syncUrl').value.trim(),token=$('syncToken').value.trim();if(!url||!token){if(st)st.textContent='URL과 토큰을 모두 입력해 주세요.';toast('URL과 토큰을 모두 입력해 주세요.');return}storeSet(SYNC_URL_KEY,url);storeSet(SYNC_TOKEN_KEY,token);$('syncDialog').hidden=true;refreshSyncState();syncNow(false).then(ok=>toast(ok?'Google Sheets 동기화 완료':(lastSyncError||'동기화 실패')))};['syncUrl','syncToken'].forEach(id=>{const el=$(id);if(el)el.addEventListener('input',()=>{storeSet(id==='syncUrl'?SYNC_URL_KEY:SYNC_TOKEN_KEY,el.value.trim());refreshSyncState()})});if($('syncSave'))$('syncSave').onclick=saveSync;
refreshSyncState();
if(syncConnected()){if(isDirty()){pullAfterPush=true;scheduleAutoPush()}else syncPull(true)}
setInterval(()=>{if(syncConnected())syncNow(true)},60000);
window.addEventListener('online',()=>{if(syncConnected())syncNow(true)});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&syncConnected()&&Date.now()-lastPullAt>20000)syncNow(true)});
$('syncNow').onclick=async()=>{if(!syncConnected()){toast('먼저 ⚙ 설정에서 시트 주소와 토큰을 입력해 주세요.');return}if(syncing){toast('동기화 중입니다. 잠시 후 다시 눌러 주세요.');return}const ok=await syncNow(false);toast(ok?'동기화 완료 · '+records.length+'개 기록':(lastSyncError||'동기화 실패'))};$('themeToggle').onclick=()=>{const next=document.documentElement.dataset.theme==='dark'?'light':'dark';localStorage.setItem(THEME_STORE,next);applyTheme(next)};$('importBtn').onclick=()=>$('fileInput').click();$('fileInput').onchange=e=>{if(e.target.files[0])importWorkbook(e.target.files[0]);e.target.value=''};
document.querySelectorAll('#recentChild button').forEach(b=>b.onclick=()=>{recentChild=b.dataset.child;renderRecent()});
document.querySelectorAll('[data-metric]').forEach(b=>b.onclick=()=>{metric=b.dataset.metric;document.querySelectorAll('[data-metric]').forEach(x=>x.classList.toggle('active',x===b));renderChart()});
$('date').value=new Date().toISOString().slice(0,10);$('age').readOnly=true;$('age').placeholder='측정 날짜와 아이 선택 시 자동 계산';function updateAgeField(){const v=ageInMonths($('child').value,$('date').value);$('age').value=v==null?'':(v/12).toFixed(1)}$('child').addEventListener('change',updateAgeField);$('date').addEventListener('change',updateAgeField);updateAgeField();
$('recordForm').onsubmit=e=>{e.preventDefault();let h=$('height').value,w=$('weight').value;if(!h&&!w){toast('키 또는 몸무게를 입력해 주세요.');return}const r={child:$('child').value,date:$('date').value,ageMonths:ageInMonths($('child').value,$('date').value),height:h?Number(h):null,weight:w?Number(w):null};records=records.filter(x=>!(x.child===r.child&&x.date===r.date));records.push(r);save(r);e.target.reset();$('date').value=new Date().toISOString().slice(0,10);toast('성장 기록을 저장했습니다.')};
$('exportBtn').onclick=()=>{const blob=new Blob([JSON.stringify(records,null,2)],{type:'application/json'});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='growth-backup.json';a.click();URL.revokeObjectURL(a.href)};
if('serviceWorker'in navigator){let refreshing=false;navigator.serviceWorker.addEventListener('controllerchange',()=>{if(refreshing)return;refreshing=true;location.reload()});window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').then(reg=>reg.update()).catch(()=>{}))}render();
if($('syncCancel2'))$('syncCancel2').onclick=()=>{$('syncPanel').hidden=true};
if($('syncSave2'))$('syncSave2').onclick=()=>{const url=$('syncUrl2').value.trim(),token=$('syncToken2').value.trim();if(!url||!token){$('syncStatus2').textContent='URL과 토큰을 모두 입력해 주세요.';return}storeSet(SYNC_URL_KEY,url);storeSet(SYNC_TOKEN_KEY,token);$('syncStatus2').textContent='저장했습니다. 동기화 중…';refreshSyncState();syncNow(false).then(ok=>{if(ok){toast('Google Sheets 동기화 완료');$('syncPanel').hidden=true}else{$('syncStatus2').textContent=lastSyncError||'동기화 실패'}})};
['syncUrl2','syncToken2'].forEach(id=>{const el=$(id);if(el)el.addEventListener('input',()=>{storeSet(id==='syncUrl2'?SYNC_URL_KEY:SYNC_TOKEN_KEY,el.value.trim());refreshSyncState()})});
