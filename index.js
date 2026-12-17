// Copilot Usage · SillyTavern 확장
// 화면은 SillyTavern 테마를 따른다: 사용량 창은 SillyTavern Popup, 입력·버튼은 text_pole · menu_button · checkbox_label,
// 색·글꼴·블러·테두리는 SmartTheme 변수. 고정색은 상태색(정상·경고·차단·조회 불가)뿐이다.
import {parse,day,nextReset,measure,level,matches,cleanOrigin,fnv,usagePct} from './core.mjs';
const icon=`<svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="currentColor"><path fill-rule="evenodd" d="M2 10V7Q2 1 8 1L12 2L16 1Q22 1 22 7V10L24 12V17L21 19Q12 26 3 19L0 17V12ZM4 7Q4 3 9 3Q11 3 10 6Q9 10 6 10Q4 10 4 7M20 7Q20 3 15 3Q13 3 14 6Q15 10 18 10Q20 10 20 7M5 12V18Q12 23 19 18V12Q15 13 12 8Q9 13 5 12"/><path stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M9 14v2M15 14v2"/></svg>`;
const ctx=()=>SillyTavern.getContext();
const fmt=n=>n==null?'—':(Math.round(n*10)/10||0).toLocaleString('en-US',{maximumFractionDigits:1});
const clock=(ms,withDate=false)=>{
 if(!Number.isFinite(ms))return '—';
 const d=new Date(ms),t=d.toLocaleTimeString('ko-KR',{hour:'2-digit',minute:'2-digit',hour12:false});
 return withDate||d.toDateString()!==new Date().toDateString()?(d.getMonth()+1)+'/'+d.getDate()+' '+t:t;
};
const save=()=>ctx().saveSettingsDebounced();
const STATE_TEXT={normal:'정상',warn:'경고',block:'차단',unknown:'조회 불가'};
const COVERAGE_KEY='copilot-usage-coverage';
let s,reading=null,last=null,error='',pending,rev=0,box,chip,mini,drawer,fallback,popup=null,coverage=[];
const key=()=>day(s.hour);
const $id=id=>box.querySelector('#cpu-'+id);
const mode=()=>level(s,reading?.today,key(),reading?.recheck);
const note=(type,msg)=>globalThis.toastr?.[type](msg,'Copilot Usage');
const isOpen=()=>Boolean(popup)||Boolean(fallback?.open);

async function refresh(){
 if(pending)return pending;
 const version=rev;
 pending=(async()=>{
 try{
 const r=await fetch(s.origin+'/usage',{signal:AbortSignal.timeout(5000),cache:'no-store',credentials:'omit',redirect:'error'});
 if(!r.ok)throw Error(r.status===401||r.status===403?'프록시가 인증을 요구합니다 ('+r.status+')':'HTTP '+r.status);
 const q=parse(await r.json(),s);
 if(q.account){
  // https·localhost에서는 SHA-256, 그 밖의 http 접속(LAN IP 등)에서는 짧은 해시로 대신한다
  if(globalThis.crypto?.subtle){
   const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(String(q.account)));
   q.account=Array.from(new Uint8Array(bytes).slice(0,12)).join('.');
  }else q.account=fnv(String(q.account));
 }
 if(version!==rev)return;
 const record=measure(s.record,q,key());
 if(JSON.stringify(record)!==JSON.stringify(s.record)){s.record=record;save()}
 reading=last={...q,...record,time:Date.now()};error='';
 }catch(e){
 if(version!==rev)return;
 reading=null;error=e.name==='Error'?e.message:'연결 실패 · 주소와 copilot-api 실행 상태를 확인해 주세요.';
 }finally{if(version===rev){pending=null;render()}}
 })();
 return pending;
}
function resetReading(){
 rev++;pending=null;reading=null;last=null;error='';s.record=null;s.skip='';save();render();refresh();
}

// 생성 검사 기록: 어떤 생성 경로가 실제로 검사를 거쳤는지 남긴다 (일반·regenerate·swipe·quiet 등)
function logCoverage(entry){
 coverage=[entry,...coverage].slice(0,20);
 try{localStorage.setItem(COVERAGE_KEY,JSON.stringify(coverage))}catch{}
 if(drawer)renderCoverage();
}

// generate_interceptor: SillyTavern이 생성 직전에 (chat, contextSize, abort, type)으로 호출한다.
globalThis.copilotUsageGuard=async(_chat,_size,abort,type)=>{
 const entry={at:Date.now(),type:type||'normal',result:'skip'};
 try{
 if(!s||!matches(ctx(),s.origin))return;
 if(!s.limit||s.mode==='off'||s.skip===key()){entry.result='allow';refresh();return}
 await refresh();
 if(!matches(ctx(),s.origin))return;
 const state=mode();
 if(state==='unknown'){entry.result='unavailable';return note('warning','조회 불가 · 이번 생성은 허용합니다.')}
 if(reading.recheck){entry.result='allow';return note('info','누적값이 줄어 기준을 다시 확인하는 중입니다 · 이번 생성은 허용합니다.')}
 const text='오늘 '+fmt(reading.today)+' / '+fmt(s.limit)+' 크레딧';
 entry.result=state==='normal'?'allow':state;
 if(state==='block'){abort(true);note('error',text+' · 한도에 도달해 생성을 중지했습니다. 다음 초기화 '+clock(nextReset(s.hour),true))}
 else if(state==='warn')note('warning',text+(reading.today>=s.limit?' · 경고만 모드라 계속 진행합니다.':' · 경고 기준에 도달했습니다.'));
 }finally{logCoverage(entry)}
};

function render(){
 const state=mode(),view=reading||last,d=view?.today,t=view?.total;
 chip.dataset.state=state;box.dataset.state=state;drawer.dataset.state=state;const m=document.getElementById('cpu-menu');if(m)m.dataset.state=state;
 const pct=usagePct(view?.used,t);
 const daily='<b>'+fmt(d)+'</b>', monthly='<b>'+pct+'</b>';
 const label=s.display==='monthly'?monthly:s.display==='daily'?daily:
  '<span>1D</span>'+daily+'<span>•</span><span>1M</span>'+monthly;
 const short=reading?label:error?'<span>조회 불가</span>':'<span>조회 중…</span>';
 chip.innerHTML=icon+short;
 const menuValue=m?.querySelector('.cpu-menu-value');if(menuValue)menuValue.innerHTML=short;
 $id('connected').textContent=reading?'Copilot API 연결됨':error?'사용량 조회 실패':'연결 확인 중';
 $id('active').textContent=matches(ctx(),s.origin)?'Copilot 대화 연결 사용 중':'다른 API 연결 사용 중';
 $id('time').textContent=reading?'조회 '+clock(reading.time):last?'이전 조회값':'';
 $id('monthPct').textContent=pct;
 $id('todayPct').textContent=usagePct(d,s.limit);
 for(const [id,value] of [['dailySum',d],['monthSum',view?.used],['remain',t>0&&view?Math.max(0,t-view.used):null]])$id(id).textContent=fmt(value);
 chip.hidden=!s.float;
 const desc=reading?'오늘 '+fmt(d)+' 크레딧 사용 · 월 사용률 '+pct+' · 월 전체 '+fmt(t)+(t!=null?' 크레딧':'')+(view.manual?' (수동 입력)':''):error?'조회 불가 · '+error:'조회 중';
 chip.title='Copilot Usage · '+desc+' · 상태 '+STATE_TEXT[state]+' · 눌러서 사용량과 설정 열기';
 chip.setAttribute('aria-label',chip.title);
 mini.textContent=desc;
 $id('state').textContent=STATE_TEXT[state];
 for(const [id,n,max] of [['month',view?.used,t],['today',d,s.limit]]){
 $id(id).innerHTML='<b>'+fmt(n)+'</b> / '+fmt(max);
 $id(id+'Bar').style.width=(max&&n!=null?Math.min(1,n/max)*100:0)+'%';
 $id(id+'Left').textContent=max&&n!=null?fmt(Math.abs(max-n))+(max<n?' 초과':' 남음'):id==='month'?(view?'월 전체 정보 없음 · 아래 연결 및 사용량 기준에서 직접 입력할 수 있습니다':''):'일일 한도 미설정 · 사용량만 표시';
 }
 $id('monthTag').hidden=!view?.manual;
 $id('todayBar').dataset.state=state;
 $id('next').textContent='다음 초기화 '+clock(nextReset(s.hour),true);
 $id('since').textContent=view?.since?'기준 '+clock(view.since)+' 첫 조회 이후'+(view.carry?' (정산 전 사용분 포함)':'')+' · 그 전 사용분은 포함되지 않습니다':'';
 $id('status').textContent=reading?'최근 조회 '+clock(reading.time)+(reading.cycle?' · 월 초기화 '+reading.cycle:''):error?'조회 불가 · '+error+(last?' · 마지막 성공 '+clock(last.time):''):'조회 중…';
 $id('info').textContent=!reading?'사용량을 확인하기 전에는 전송을 허용합니다.':reading.recheck?'누적값이 줄어 기준을 다시 확인하는 중입니다. 관측한 사용량은 보존했고, 확인 전까지 차단하지 않습니다.':s.skip===key()?'다음 초기화까지 제한을 해제했습니다.':state==='block'?'한도에 도달해 생성을 차단합니다.':state==='warn'?'경고 기준에 도달했습니다 · 전송은 허용합니다.':!s.limit?'일일 한도를 입력하면 경고를 설정할 수 있습니다.':s.mode==='off'?'제한이 꺼져 있습니다.':'오늘 '+fmt(s.limit*s.warn/100)+' 크레딧부터 경고합니다.';
 $id('info').dataset.state=state;
 sync();position();
}
// 입력란을 저장된 값과 맞춘다 (입력 중인 칸은 건드리지 않음)
function sync(){
 for(const id of ['display','origin','limit','warn','mode','hour','float','confirmed','total','skip']){
 const el=$id(id);
 if(el===document.activeElement&&el.tagName==='INPUT'&&el.type!=='checkbox')continue;
 if(el.type==='checkbox')el.checked=id==='skip'?s.skip===key():!!s[id];else el.value=s[id]??'';
 }
}

function openPanel(){
 if(!isOpen()){
 const c=ctx();
 if(c.Popup&&c.POPUP_TYPE){
  popup=new c.Popup(box,c.POPUP_TYPE.DISPLAY,'',{allowVerticalScrolling:true,leftAlign:true,animation:'fast',onClose:()=>{popup=null}});
  popup.show();
 }else{fallback.querySelector('.popup-content').append(box);fallback.showModal()}
 }
 box.scrollTop=0;render();refresh();
}
async function ask(text){
 const c=ctx();
 return c.callGenericPopup&&c.POPUP_TYPE?Boolean(await c.callGenericPopup(text,c.POPUP_TYPE.CONFIRM)):confirm(text);
}

function position(){
 if(!chip||chip.hidden)return;
 const v=window.visualViewport;
 const w=(v?.width||innerWidth)-chip.offsetWidth-8,h=(v?.height||innerHeight)-chip.offsetHeight-8;
 let p=null;try{p=JSON.parse(localStorage.getItem('copilot-usage-pos')||'null')}catch{}
 if(p?.corner)p={x:p.corner.endsWith('r')?1:0,y:p.corner.startsWith('t')?0:1};
 chip.style.left=(v?.offsetLeft||0)+Math.max(4,p?4+p.x*w:w-8)+'px';
 chip.style.top=(v?.offsetTop||0)+Math.max(4,p&&p.y!==1?4+p.y*h:h-(document.querySelector('#send_form')?.offsetHeight||60)-10)+'px';
}
function drag(){
 let start,moved=false;
 chip.onpointerdown=e=>{const r=chip.getBoundingClientRect();start={x:e.clientX,y:e.clientY,l:r.left,t:r.top};moved=false;chip.setPointerCapture(e.pointerId)};
 chip.onpointermove=e=>{
 if(!start)return;
 const x=e.clientX-start.x,y=e.clientY-start.y;
 if(!moved&&Math.hypot(x,y)<5)return;
 moved=true;$id('pos').value='drag';
 const v=window.visualViewport,ratio=(n,m)=>Math.max(0,Math.min(1,n/Math.max(1,m-8)));
 try{localStorage.setItem('copilot-usage-pos',JSON.stringify({x:ratio(start.l+x-4-(v?.offsetLeft||0),(v?.width||innerWidth)-chip.offsetWidth),y:ratio(start.t+y-4-(v?.offsetTop||0),(v?.height||innerHeight)-chip.offsetHeight)}))}catch{}
 position();
 };
 chip.onpointerup=chip.onpointercancel=()=>start=null;
 chip.onclick=e=>{if(!moved||!e.detail)openPanel();moved=false};
 window.addEventListener('resize',position);window.visualViewport?.addEventListener('resize',position);
}

// 연결 검사: CORS · 혼합 콘텐츠 · 인증 여부. 응답 값은 보여 주지 않고 필드가 있는지만 표시한다.
async function diagnose(){
 const out=$id('diag');out.hidden=false;out.textContent='검사 중…';
 const url=s.origin+'/usage',target=new URL(url),lines=[location.protocol+'//'+location.host+' → '+url];
 const loopback=['127.0.0.1','localhost','[::1]'].includes(target.hostname);
 if(location.protocol==='https:'&&target.protocol==='http:')lines.push(loopback?'HTTPS 페이지에서 http 루프백 주소: 대부분의 브라우저가 허용합니다.':'HTTPS 페이지에서 http 주소: 혼합 콘텐츠로 차단될 수 있습니다.');
 try{
 const r=await fetch(url,{cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(5000)});
 if(r.status===401||r.status===403)lines.push('✗ 프록시가 인증을 요구합니다 ('+r.status+'). 이 확장은 토큰 입력을 지원하지 않습니다.');
 else if(!r.ok)lines.push('✗ HTTP '+r.status);
 else{
  lines.push('✓ CORS 허용 · 인증 없이 요청할 수 있습니다.');
  let q=null;try{q=(await r.json())?.quota_snapshots?.premium_interactions}catch{}
  lines.push(q?'premium_interactions: '+['credits_used','entitlement','quota_remaining','unlimited'].map(k=>k+(q[k]!==undefined?' ✓':' ✗')).join(', '):'✗ 응답에 premium_interactions가 없습니다.');
 }
 }catch{
 let reach=false;
 try{await fetch(url,{mode:'no-cors',cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(5000)});reach=true}catch{}
 lines.push(reach?'✗ 서버에는 닿았지만 응답을 읽지 못했습니다. copilot-api의 CORS 허용이 필요합니다.':'✗ 서버에 닿지 못했습니다. copilot-api 실행 여부, 주소, 혼합 콘텐츠 차단을 확인해 주세요.');
 }
 out.textContent=lines.join('\n');
}

function renderCoverage(){
 const RES={allow:'허용',warn:'경고 후 허용',block:'중지',unavailable:'조회 불가 · 허용',skip:'대상 아님'};
 const el=drawer.querySelector('.cpu-coverage');
 el.innerHTML=coverage.length?'<table><thead><tr><th>시각</th><th>유형</th><th>결과</th></tr></thead><tbody>'+coverage.map(r=>'<tr><td>'+clock(r.at)+'</td><td>'+String(r.type).replace(/[<>&"]/g,'')+'</td><td>'+(RES[r.result]||r.result)+'</td></tr>').join('')+'</tbody></table>'
  :'<small>아직 기록이 없습니다. 일반 생성, 재생성, 스와이프, 요약 등을 실행하면 경로별로 남습니다.</small>';
}

function init(){
 if(document.querySelector('#cpu-panel'))return;
 s=ctx().extensionSettings.copilotUsage??={origin:'http://127.0.0.1:4141',mode:'warn',warn:80,hour:0,float:true,limit:null,total:null,confirmed:false};
 s.display??="both";
 try{coverage=JSON.parse(localStorage.getItem(COVERAGE_KEY))||[]}catch{coverage=[]}
 chip=document.createElement('button');chip.id='cpu-chip';chip.type='button';
 box=document.createElement('div');box.id='cpu-panel';box.setAttribute('aria-label','Copilot Usage');
 // Popup API가 없는 구버전용 대체 창: 같은 .popup 클래스로 테마 스타일을 받는다
 fallback=document.createElement('dialog');fallback.className='popup cpu-fallback';fallback.setAttribute('aria-label','Copilot Usage');
 fallback.innerHTML='<div class="popup-body"><div class="popup-content"></div></div><div class="popup-button-close cpu-close fa-solid fa-circle-xmark" role="button" tabindex="0" title="닫기" aria-label="닫기"></div>';
 fallback.onclick=e=>{if(e.target===fallback||e.target.classList?.contains('cpu-close'))fallback.close()};
 document.body.append(chip,fallback);
 const meter=(id,title,aside)=>`<div class="cpu-meter"><span>${title}</span><div class="cpu-bar"><i id="cpu-${id}Bar"></i></div><b id="cpu-${id}Pct"></b>
 <small><span id="cpu-${id}"></span> · <span id="cpu-${id}Left"></span> ${aside}</small></div>`;
 const row=(label,control)=>`<label class="cpu-row"><span>${label}</span>${control}</label>`;
 box.innerHTML=`<div class="cpu-head"><span class="cpu-dot"></span><h3>Copilot Usage</h3><small class="cpu-dim">v0.1.3</small></div>
 <section class="cpu-card cpu-server">
 <div class="cpu-line"><span class="cpu-icon">${icon}</span><b id="cpu-connected"></b>
 <button type="button" class="menu_button cpu-sync" id="cpu-sync" title="새로고침" aria-label="새로고침"><i class="fa-solid fa-rotate"></i></button></div>
 <small id="cpu-status" class="cpu-dim"></small>
 <div class="cpu-line cpu-address"><small>서버</small><input aria-label="Copilot API 서버 주소" class="text_pole" id="cpu-origin" type="url" required><button type="button" class="menu_button" id="cpu-test"><i class="fa-solid fa-plug"></i> 검사</button></div>
 <pre class="cpu-diag" id="cpu-diag" hidden></pre></section>
 <div class="cpu-line cpu-title"><i class="fa-solid fa-gauge-high"></i><b>크레딧 사용률</b><small id="cpu-time"></small></div>
 <section class="cpu-card">
 ${meter('month','이번 달','<span class="cpu-tag" id="cpu-monthTag" hidden>수동 입력</span>')}
 ${meter('today','오늘','')}
 <small class="cpu-dim" id="cpu-next"></small><small class="cpu-dim" id="cpu-since"></small></section>
 <div class="cpu-line cpu-title"><i class="fa-solid fa-coins"></i><b>크레딧 사용량</b></div>
 <div class="cpu-stats">${[['오늘 사용','dailySum'],['이번 달 사용','monthSum'],['이번 달 잔여','remain']].map(([title,id])=>'<div class="cpu-card"><small>'+title+'</small><b id="cpu-'+id+'"></b></div>').join('')}</div>
 <div class="cpu-info" id="cpu-info"></div>
 <details class="cpu-prefs"><summary><i class="fa-solid fa-gear"></i>　설정</summary>
 <div class="cpu-line cpu-current"><b>현재 적용</b><span id="cpu-active"></span><span class="cpu-state" id="cpu-state"></span></div>
 <h4><i class="fa-solid fa-thumbtack"></i>　플로팅 사용량</h4>
 <label class="checkbox_label cpu-check"><input type="checkbox" id="cpu-float"><span>화면에 사용량 표시</span></label>
 <div class="cpu-grid"><label>표시 방식<select class="text_pole" id="cpu-display"><option value="monthly">월 사용률 (%)</option><option value="daily">오늘 사용량 (크레딧)</option><option value="both">1D 크레딧 • 1M %</option></select></label>
 <label>위치<select class="text_pole" id="cpu-pos"><option value="br">오른쪽 아래</option><option value="tr">오른쪽 위</option><option value="tl">왼쪽 위</option><option value="bl">왼쪽 아래</option><option value="drag" disabled>직접 이동</option></select></label></div>
 <small class="cpu-dim">끌어서 옮긴 위치는 이 기기에 저장됩니다. 마법봉 메뉴에도 같은 사용량이 표시됩니다.</small>
 ${row('배경 투명도','<span class="cpu-range"><input id="cpu-transparency" type="range" min="0" max="100" step="1"><output id="cpu-percent" for="cpu-transparency"></output></span>')}
 <h4>일일 설정</h4>
 ${row('동작','<select class="text_pole" id="cpu-mode"><option value="off">끔</option><option value="warn">경고만</option><option value="block">차단</option></select>')}
 ${row('일일 한도','<input class="text_pole" type="number" inputmode="decimal" min="0.1" step="0.1" placeholder="미설정" id="cpu-limit">')}
 ${row('경고 시점 (%)','<input class="text_pole" type="number" inputmode="numeric" min="1" max="100" id="cpu-warn" required>')}
 ${row('하루 시작 시각','<select class="text_pole" id="cpu-hour">'+Array.from({length:24},(_,i)=>'<option value="'+i+'">'+i+'시</option>').join('')+'</select>')}
 <label class="checkbox_label cpu-check"><input type="checkbox" id="cpu-skip"><span>오늘만 제한 해제</span></label>
 <details><summary>연결 및 사용량 기준</summary>

 ${row('월 전체 보완값','<input class="text_pole" type="number" min="0.1" step="0.1" placeholder="자동" id="cpu-total">')}
 <label class="checkbox_label cpu-check"><input type="checkbox" id="cpu-confirmed"><span>잔여량 단위가 크레딧임을 확인함</span></label>
 <small class="cpu-dim">credits_used가 없을 때만 사용합니다. GitHub와 단위를 대조해 주세요. 요청 횟수는 크레딧으로 계산할 수 없습니다.</small>
 <div class="cpu-actions"><button type="button" class="menu_button" id="cpu-reset">오늘 기준 재설정</button></div>
 </details>
 <small class="cpu-dim">사용량 반영이 늦을 수 있습니다. 차단은 연결 주소가 일치하는 Custom 채팅 생성에만 적용됩니다.</small></details>`;
 const pos=$id('pos');
 try{pos.value=JSON.parse(localStorage.getItem('copilot-usage-pos'))?.corner||(localStorage.getItem('copilot-usage-pos')?'drag':'br')}catch{}
 pos.onchange=()=>{
  try{localStorage.setItem('copilot-usage-pos',JSON.stringify({corner:pos.value}))}catch{}
  position();
 };
 const slider=$id('transparency');
 slider.value=s.transparency??12;
 function applyTransparency(){
  const value=Number(slider.value);
  chip.style.setProperty('--cpu-alpha',(100-value)+'%');
  chip.style.setProperty('--cpu-blur-scale',String((100-value)/100));
  $id('percent').textContent=value+'%';
 }
 slider.oninput=applyTransparency;
 slider.onchange=()=>{applyTransparency();s.transparency=Number(slider.value);save()};
 applyTransparency();
 $id('sync').onclick=refresh;$id('test').onclick=diagnose;
 $id('reset').onclick=async()=>{if(await ask('다음 조회값을 오늘의 시작점으로 정할까요? 오늘 표시량이 0부터 다시 계산됩니다.'))resetReading()};
 for(const id of ['display','origin','limit','warn','mode','hour','float','confirmed','total','skip']){
 const el=$id(id),check=el.type==='checkbox';
 el.onchange=async()=>{
 if(!el.checkValidity()){el.reportValidity();sync();return}
 let value=check?el.checked:el.type==='number'||id==='hour'?el.value===''?null:Number(el.value):el.value;
 if(id==='origin'){
  const c=cleanOrigin(value);
  if(!c.ok){note('warning','서버 주소만 입력해 주세요. 예: http://127.0.0.1:4141');sync();return}
  if(c.trimmed)note('info','서버 주소만 사용합니다: '+c.value);
  value=c.value;
 }
 if(id==='skip')value=value?key():'';
 if(s[id]===value){sync();return}
 if(['hour','origin'].includes(id)&&s.record&&!await ask('변경하면 오늘 기준값과 임시 해제가 초기화됩니다. 계속할까요?')){sync();return}
 s[id]=value;
 if(id==='origin'){s.confirmed=false;s.total=null}
 if(id==='origin'||id==='hour')return resetReading();
 save();render();
 if(['confirmed','total'].includes(id)){rev++;pending=null;reading=null;render();refresh()}
 };
 }
 // 확장 설정: 다른 확장과 같은 접이식 서랍
 drawer=document.createElement('div');drawer.id='cpu-settings';drawer.className='inline-drawer';
 drawer.innerHTML=`<div class="inline-drawer-toggle inline-drawer-header"><b class="cpu-drawer-title"><span class="cpu-icon">${icon}</span>Copilot Usage</b><div class="inline-drawer-icon fa-solid fa-circle-chevron-down down"></div></div>
 <div class="inline-drawer-content"><small class="cpu-mini"></small>
 <div class="cpu-actions"><button type="button" class="menu_button" data-open>사용량과 설정 열기</button></div>
 <details><summary>생성 검사 기록</summary><div class="cpu-coverage"></div></details></div>`;
 mini=drawer.querySelector('.cpu-mini');drawer.querySelector('[data-open]').onclick=openPanel;
 (document.querySelector('#extensions_settings')||document.querySelector('#extensions_settings2')||document.body).append(drawer);
 const menu=document.createElement('div');menu.id='cpu-menu';menu.className='list-group-item flex-container flexGap5 interactable';menu.tabIndex=0;menu.setAttribute('role','button');
 menu.innerHTML='<span class="cpu-icon extensionsMenuExtensionButton">'+icon+'</span>Copilot Usage <small class="cpu-menu-value"></small>';menu.onclick=openPanel;
 menu.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();openPanel()}};
 document.querySelector('#extensionsMenu')?.append(menu);
 drag();renderCoverage();render();refresh();
 setInterval(()=>{if(!document.hidden&&(s.float||isOpen()))refresh();else render()},60000);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()});
 const c=ctx(),types=c.eventTypes||c.event_types||{};
 if(types.GENERATION_ENDED)c.eventSource?.on(types.GENERATION_ENDED,()=>setTimeout(refresh,4000)); // 반영 지연을 고려해 잠시 뒤 다시 조회
}
jQuery(init);
