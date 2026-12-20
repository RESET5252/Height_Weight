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
function storeSet(k,v){try{localStorage.setItem(k,v)}catch(e){}document.cookie=k+'='+encodeURIComponent(v)+';max-age=31536000;path=/;SameSite=Lax'}let syncing=false;function applyTheme(theme){document.documentElement.dataset.theme=theme;$('themeToggle').textContent=theme==='dark'?'☀':'☾';$('themeToggle').title=theme==='dark'?'라이트 모드로 전환':'다크 모드로 전환';$('themeToggle').setAttribute('aria-label',$('themeToggle').title);const meta=document.querySelector('meta[name="theme-color"]');if(meta)meta.content=theme==='dark'?'#111522':'#f6f7fb';if(chart)renderChart()}function save(changedRecord=null){localStorage.setItem(STORE,JSON.stringify(records));render();if(changedRecord&&storeGet(SYNC_URL_KEY)&&storeGet(SYNC_TOKEN_KEY))syncPush(changedRecord).catch(()=>toast('시트 저장에 실패했습니다. 연결 설정을 확인해 주세요.'))}
function jsonp(params){return new Promise((resolve,reject)=>{const cb='gcb_'+Date.now()+'_'+Math.floor(Math.random()*1e6);const s=document.createElement('script');const timer=setTimeout(()=>{cleanup();reject(new Error('요청 시간 초과'))},15000);function cleanup(){clearTimeout(timer);delete window[cb];s.remove()}window[cb]=data=>{cleanup();resolve(data)};params.callback=cb;s.src=storeGet(SYNC_URL_KEY)+'?'+new URLSearchParams(params).toString();s.onerror=()=>{cleanup();reject(new Error('연결 실패'))};document.head.appendChild(s)})}
async function syncPull(){if(syncing)return;const token=storeGet(SYNC_TOKEN_KEY);if(!token)return;syncing=true;try{const res=await jsonp({action:'list',token});if(!res.ok)throw new Error(res.error||'sync error');const merged=new Map(records.map(r=>[r.child+'|'+r.date,r]));(res.records||[]).forEach(r=>merged.set(r.child+'|'+r.date,r));records=(res.records||[]);localStorage.setItem(STORE,JSON.stringify(records));render()}finally{syncing=false}}
async function syncPush(record){const token=storeGet(SYNC_TOKEN_KEY);if(!token||!record)return;const res=await jsonp({action:'upsert',token,record:JSON.stringify(record)});if(!res.ok)throw new Error(res.error||'sync error')}
function toast(s){$('toast').textContent=s;$('toast').classList.add('show');setTimeout(()=>$('toast').classList.remove('show'),2300)}
function normalizeAges(){records.forEach(r=>{const a=ageInMonths(r.child,r.date);if(a!=null)r.ageMonths=a})}
function render(){normalizeAges();renderSummary();renderChart();renderRecent();$('recordCount').textContent=records.length+'개 기록'}
function latest(child,key){return records.filter(r=>r.child===child&&r[key]!=null).sort((a,b)=>b.date.localeCompare(a.date))[0]}
function renderSummary(){$('summary').innerHTML=['JAY','RUI','YUI'].map(c=>{let h=latest(c,'height'),w=latest(c,'weight');return '<article class="summary-card"><div class="summary-top"><span class="summary-name">'+c+'</span><span class="avatar '+c.toLowerCase()+'">'+c[0]+'</span></div><div class="summary-value">'+(h?fmt(h.height):'—')+' <small>cm</small></div><div class="summary-value summary-weight">'+(w?fmt(w.weight):'—')+' <small>kg</small></div></article>'}).join('')}
function renderChart(){
  const key=metric;
  const dark=document.documentElement.dataset.theme==='dark';
  const gridColor=dark?'rgba(255,255,255,0.07)':'#eef0f6';
  const tickColor=dark?'#8b93a7':'#9ba0ad';
  const datasets=['JAY','RUI','YUI'].map(c=>({
    label:c,
    data:records
      .filter(r=>r.child===c&&r[key]!=null&&r.ageMonths!=null)
      .map(r=>({x:Number(r.ageMonths)/12,y:Number(r[key]),date:r.date}))
      .sort((a,b)=>a.x-b.x),
    borderColor:COLORS[c],
    backgroundColor:COLORS[c],
    showLine:false,
    pointRadius:window.matchMedia('(max-width:680px)').matches?2.6:4,
    pointHoverRadius:window.matchMedia('(max-width:680px)').matches?5:7,
    pointBorderWidth:0,
    pointBackgroundColor:COLORS[c],
    pointHoverBackgroundColor:COLORS[c],
    pointHoverBorderColor:'#ffffff'
  }));
  $('chartTitle').textContent=key==='height'?'키 성장 비교 (cm)':'몸무게 성장 비교 (kg)';
  $('chartUnit').textContent='';
  $('legend').innerHTML=['JAY','RUI','YUI'].map(c=>'<span class="legend-item"><i class="dot" style="background:'+COLORS[c]+'"></i>'+c+'</span>').join('');

  const options={
    responsive:true,
    maintainAspectRatio:false,
    interaction:{mode:'nearest',intersect:false},
    animation:{duration:600,easing:'easeOutQuart'},
    plugins:{
      legend:{display:false},
      tooltip:{
        backgroundColor:'#27334d',
        padding:12,
        displayColors:true,
        callbacks:{
          title:items=>items.length?items[0].raw.x.toFixed(1)+'세 · '+items[0].raw.date:'',
          label:item=>item.dataset.label+'  '+item.raw.y+(key==='height'?' cm':' kg')
        }
      }
    },
    scales:{
      x:{
        type:'linear',
        min:0,
        ticks:{color:tickColor,stepSize:2,callback:v=>Math.round(v)+'세'},
        grid:{color:gridColor},
        border:{display:false}
      },
      y:{
        grid:{color:gridColor},
        border:{display:false},
        ticks:{color:tickColor,maxTicksLimit:7}
      }
    }
  };

  if(chart){
    chart.data.datasets=datasets;
    chart.options=options;
    chart.update('none');
  }else{
    chart=new Chart($('compareChart'),{type:'scatter',data:{datasets},options});
  }
}
function renderRecent(){
  document.querySelectorAll('#recentChild button').forEach(b=>b.classList.toggle('active',b.dataset.child===recentChild));
  const sorted=records.filter(r=>r.child===recentChild).sort((a,b)=>b.date.localeCompare(a.date)).slice(0,5);
  const delta=(cur,prev,unit)=>{if(cur==null||prev==null)return '';const d=cur-prev;if(Math.abs(d)<0.05)return '<small class="delta flat">±0</small>';return '<small class="delta '+(d>0?'up':'down')+'">'+(d>0?'+':'')+d.toFixed(1)+'</small>'};
  $('recentList').innerHTML=sorted.length?sorted.map((r,i)=>{const prev=sorted[i+1];return '<div class="recent-row"><div class="recent-who"><span class="avatar '+r.child.toLowerCase()+'">'+r.child[0]+'</span><div><b>'+r.date+'</b><small>만 '+(r.ageMonths/12).toFixed(1)+'세</small></div></div><div class="recent-num">'+(r.height==null?'—':fmt(r.height))+' <small>cm</small>'+delta(r.height,prev&&prev.height)+'</div><div class="recent-num">'+(r.weight==null?'—':fmt(r.weight))+' <small>kg</small>'+delta(r.weight,prev&&prev.weight)+'</div></div>'}).join(''):'<div class="empty">아직 기록이 없습니다.</div>';
}
function importWorkbook(file){const reader=new FileReader();reader.onload=e=>{try{const wb=XLSX.read(e.target.result,{type:'array',cellDates:true});const rows=XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{header:1,raw:true});let added=[];for(let i=2;i<rows.length;i++){const row=rows[i];if(!row||!row[0])continue;let date=row[0] instanceof Date?row[0].toISOString().slice(0,10):String(row[0]).slice(0,10);if(!/^\d{4}-\d{2}-\d{2}$/.test(date))continue;const ageJay=Number(row[1]),ageRui=Number(row[4]);[['JAY',ageJay,row[2],row[3]],['RUI',ageRui,row[5],row[6]],['YUI',ageRui,row[7],row[8]]].forEach(([child,age,h,w])=>{if((Number.isFinite(Number(h))&&h!==null&&h!=='')||(Number.isFinite(Number(w))&&w!==null&&w!=='')){added.push({child,date,ageMonths:Number.isFinite(age)?Math.round(age*12*10)/10:null,height:h==null||h===''?null:Number(h),weight:w==null||w===''?null:Number(w)})}})}if(!added.length)throw new Error('측정 데이터를 찾지 못했습니다.');const unique=[...new Map(added.map(r=>[r.child+'|'+r.date,r])).values()];records=records.filter(old=>!unique.some(n=>n.child===old.child&&n.date===old.date));records.push(...unique);save();if(storeGet(SYNC_URL_KEY)&&storeGet(SYNC_TOKEN_KEY))Promise.all(unique.map(r=>syncPush(r))).then(()=>syncPull()).catch(()=>toast('일부 기록의 시트 저장에 실패했습니다.'));toast(unique.length+'개 측정 기록을 가져왔습니다.')}catch(err){toast('가져오기에 실패했습니다: '+err.message)}};reader.readAsArrayBuffer(file)}
applyTheme(localStorage.getItem(THEME_STORE)||'light');$('syncSettings').onclick=()=>{$('syncUrl').value=storeGet(SYNC_URL_KEY)||'';$('syncToken').value=storeGet(SYNC_TOKEN_KEY)||'';$('syncPanel').hidden=false;$('syncUrl2').value=storeGet(SYNC_URL_KEY)||'';$('syncToken2').value=storeGet(SYNC_TOKEN_KEY)||'';$('syncPanel').scrollIntoView({behavior:'smooth'})};
if($('syncCancel'))$('syncCancel').onclick=()=>$('syncDialog').hidden=true;
const saveSync=()=>{const st=$('syncStatus');if(st)st.textContent='저장 중…';const url=$('syncUrl').value.trim(),token=$('syncToken').value.trim();if(!url||!token){if(st)st.textContent='URL과 토큰을 모두 입력해 주세요.';toast('URL과 토큰을 모두 입력해 주세요.');return}storeSet(SYNC_URL_KEY,url);storeSet(SYNC_TOKEN_KEY,token);$('syncDialog').hidden=true;syncPull().then(()=>toast('Google Sheets 동기화 완료')).catch(err=>toast('연결 실패: '+err.message))};['syncUrl','syncToken'].forEach(id=>{const el=$(id);if(el)el.addEventListener('input',()=>storeSet(id==='syncUrl'?SYNC_URL_KEY:SYNC_TOKEN_KEY,el.value.trim()))});if($('syncSave'))$('syncSave').onclick=saveSync;
if(storeGet(SYNC_URL_KEY)&&storeGet(SYNC_TOKEN_KEY)){syncPull().catch(()=>toast('Google Sheets 동기화 실패'));setInterval(()=>syncPull().catch(()=>{}),60000)}$('syncNow').onclick=()=>{if(!storeGet(SYNC_URL_KEY)||!storeGet(SYNC_TOKEN_KEY)){toast('먼저 ⚙ 설정에서 시트 주소와 토큰을 입력해 주세요.');return}syncPull().then(()=>toast('동기화 완료 · '+records.length+'개 기록을 불러왔습니다.')).catch(e=>toast('동기화 실패: '+e.message))};$('themeToggle').onclick=()=>{const next=document.documentElement.dataset.theme==='dark'?'light':'dark';localStorage.setItem(THEME_STORE,next);applyTheme(next)};$('importBtn').onclick=()=>$('fileInput').click();$('fileInput').onchange=e=>{if(e.target.files[0])importWorkbook(e.target.files[0]);e.target.value=''};
document.querySelectorAll('#recentChild button').forEach(b=>b.onclick=()=>{recentChild=b.dataset.child;renderRecent()});
document.querySelectorAll('[data-metric]').forEach(b=>b.onclick=()=>{metric=b.dataset.metric;document.querySelectorAll('[data-metric]').forEach(x=>x.classList.toggle('active',x===b));renderChart()});
$('date').value=new Date().toISOString().slice(0,10);$('age').readOnly=true;$('age').placeholder='측정 날짜와 아이 선택 시 자동 계산';function updateAgeField(){const v=ageInMonths($('child').value,$('date').value);$('age').value=v==null?'':(v/12).toFixed(1)}$('child').addEventListener('change',updateAgeField);$('date').addEventListener('change',updateAgeField);updateAgeField();
$('recordForm').onsubmit=e=>{e.preventDefault();let h=$('height').value,w=$('weight').value;if(!h&&!w){toast('키 또는 몸무게를 입력해 주세요.');return}const r={child:$('child').value,date:$('date').value,ageMonths:ageInMonths($('child').value,$('date').value),height:h?Number(h):null,weight:w?Number(w):null};records=records.filter(x=>!(x.child===r.child&&x.date===r.date));records.push(r);save(r);e.target.reset();$('date').value=new Date().toISOString().slice(0,10);toast('성장 기록을 저장했습니다.')};
$('exportBtn').onclick=()=>{const blob=new Blob([JSON.stringify(records,null,2)],{type:'application/json'});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='growth-backup.json';a.click();URL.revokeObjectURL(a.href)};
if('serviceWorker'in navigator){let refreshing=false;navigator.serviceWorker.addEventListener('controllerchange',()=>{if(refreshing)return;refreshing=true;location.reload()});window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').then(reg=>reg.update()).catch(()=>{}))}render();
if($('syncCancel2'))$('syncCancel2').onclick=()=>{$('syncPanel').hidden=true};
if($('syncSave2'))$('syncSave2').onclick=()=>{const url=$('syncUrl2').value.trim(),token=$('syncToken2').value.trim();if(!url||!token){$('syncStatus2').textContent='URL과 토큰을 모두 입력해 주세요.';return}storeSet(SYNC_URL_KEY,url);storeSet(SYNC_TOKEN_KEY,token);$('syncStatus2').textContent='저장했습니다. 동기화 중…';syncPull().then(()=>{toast('Google Sheets 동기화 완료');$('syncPanel').hidden=true}).catch(err=>{$('syncStatus2').textContent='연결 실패: '+err.message})};
['syncUrl2','syncToken2'].forEach(id=>{const el=$(id);if(el)el.addEventListener('input',()=>storeSet(id==='syncUrl2'?SYNC_URL_KEY:SYNC_TOKEN_KEY,el.value.trim()))});
