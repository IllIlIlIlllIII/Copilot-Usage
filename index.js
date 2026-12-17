import {parse,day,measure,level,matches} from './core.mjs';
const icon=`<svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="currentColor"><path fill-rule="evenodd" d="M2 10V7Q2 1 8 1L12 2L16 1Q22 1 22 7V10L24 12V17L21 19Q12 26 3 19L0 17V12ZM4 7Q4 3 9 3Q11 3 10 6Q9 10 6 10Q4 10 4 7M20 7Q20 3 15 3Q13 3 14 6Q15 10 18 10Q20 10 20 7M5 12V18Q12 23 19 18V12Q15 13 12 8Q9 13 5 12"/><path stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M9 14v2M15 14v2"/></svg>`;
const ctx=()=>SillyTavern.getContext();
const fmt=n=>n==null?'—':n.toLocaleString('en-US',{maximumFractionDigits:1});
const save=()=>ctx().saveSettingsDebounced();
let s,reading,error='',pending,rev=0,box,chip,mini;
const key=()=>day(s.hour);
const $id=id=>box.querySelector('#cpu-'+id);
const mode=()=>level(s,reading?.today,key());
const note=(type,msg)=>globalThis.toastr?.[type](msg,'Copilot Usage');
async function refresh(){
 if(pending)return pending;
 const version=rev;
 pending=(async()=>{
 try{
 const r=await fetch(s.origin+'/usage',{signal:AbortSignal.timeout(5000),cache:'no-store',credentials:'omit',redirect:'error'});
 if(!r.ok)throw Error('HTTP '+r.status);
 const q=parse(await r.json(),s);
 if(q.account&&!globalThis.crypto?.subtle)throw Error("계정 구분을 위해 localhost 또는 HTTPS로 접속하세요.");
 if(q.account){
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(String(q.account)));
 q.account=Array.from(new Uint8Array(bytes).slice(0,12)).join('.');
 }
 if(version!==rev)return;
 const record=measure(s.record,q,key());
 if(JSON.stringify(record)!==JSON.stringify(s.record)){s.record=record;save()}
 reading={...q,...record,time:new Date().toLocaleTimeString('ko-KR')};error='';
 }catch(e){
 if(version!==rev)return;
 reading=null;error=e.name==='Error'?e.message:'연결 실패 · 주소와 copilot-api 실행 상태를 확인하세요.';
 }finally{if(version===rev){pending=null;render()}}
 })();
 return pending;
}
function resetReading(){
 rev++;pending=null;reading=null;error='';s.record=null;s.skip='';save();render();refresh();
}
globalThis.copilotUsageGuard=async(_chat,_size,abort)=>{
 if(!s||!matches(ctx(),s.origin)||!s.limit||s.mode==='off'||s.skip===key())return;
 await refresh();
 if(!matches(ctx(),s.origin))return;
 const state=mode();
 if(state==='unknown')return note('warning','조회 불가 · 이번 생성은 허용합니다.');
 const text='오늘 '+fmt(reading.today)+' / '+fmt(s.limit)+' 크레딧';
 if(state==='block'){abort(true);note('error',text+' · 한도 도달. '+s.hour+'시 초기화')}
 else if(state==='warn')note('warning',text);
};
function render(){
 const state=mode(),d=reading?.today,t=reading?.total;
 chip.dataset.state=state;box.dataset.state=state;
 chip.innerHTML=icon+(reading?'1D <b>'+fmt(d)+'</b><span>•</span>1M <b>'+fmt(t)+'</b>':error?'조회 불가':'조회 중…');
 chip.hidden=!s.float;
 const desc=reading?'오늘 '+fmt(d)+' 크레딧 사용 · 월 전체 '+fmt(t):error||'조회 중';
 chip.title='Copilot Usage · '+desc+' · 설정 열기';
 chip.setAttribute('aria-label',chip.title);
 mini.textContent=desc;
 for(const [id,n,max] of [['month',reading?.used,t],['today',d,s.limit]]){
 $id(id).textContent=fmt(n)+' / '+fmt(max);
 $id(id+'Bar').value=max&&n!=null?Math.min(1,n/max):0;
 $id(id+'Left').textContent=max&&n!=null?fmt(Math.abs(max-n))+(max<n?' 초과':' 남음'):'';
 }
 $id('todayBar').dataset.state=state;
 $id('status').textContent=reading?'최근 조회 '+reading.time+(reading.cycle?' · 월 초기화 '+reading.cycle:''):error||'조회 중…';
 $id('info').textContent=!reading?'사용량 확인 전에는 전송을 허용합니다.':s.skip===key()?'다음 초기화까지 제한 해제 중':state==='block'?'한도 도달 · 생성 차단':state==='warn'?'경고 기준 도달 · 전송 허용':!s.limit?'일일 한도를 입력하면 경고를 설정할 수 있어요.':s.mode==='off'?'제한 꺼짐':'오늘 '+fmt(s.limit*s.warn/100)+' 크레딧부터 경고';
 $id('skip').checked=s.skip===key();position();
}
function openPanel(){if(!box.open)box.showModal();box.scrollTop=0;refresh()}
function position(){
 if(!chip||chip.hidden)return;
 const v=window.visualViewport;
 const w=(v?.width||innerWidth)-chip.offsetWidth-8,h=(v?.height||innerHeight)-chip.offsetHeight-8;
 const p=JSON.parse(localStorage.getItem('copilot-usage-pos')||'null');
 chip.style.left=(v?.offsetLeft||0)+Math.max(4,p?4+p.x*w:w-8)+'px';
 chip.style.top=(v?.offsetTop||0)+Math.max(4,p?4+p.y*h:h-(document.querySelector('#send_form')?.offsetHeight||60)-10)+'px';
}
function drag(){
 let start,moved=false;
 chip.onpointerdown=e=>{const r=chip.getBoundingClientRect();start={x:e.clientX,y:e.clientY,l:r.left,t:r.top};moved=false;chip.setPointerCapture(e.pointerId)};
 chip.onpointermove=e=>{
 if(!start)return;
 const x=e.clientX-start.x,y=e.clientY-start.y;
 if(!moved&&Math.hypot(x,y)<5)return;
 moved=true;
 const v=window.visualViewport,ratio=(n,m)=>Math.max(0,Math.min(1,n/Math.max(1,m-8)));
 localStorage.setItem('copilot-usage-pos',JSON.stringify({x:ratio(start.l+x-4-(v?.offsetLeft||0),(v?.width||innerWidth)-chip.offsetWidth),y:ratio(start.t+y-4-(v?.offsetTop||0),(v?.height||innerHeight)-chip.offsetHeight)}));position();
 };
 chip.onpointerup=chip.onpointercancel=()=>start=null;
 chip.onclick=e=>{if(!moved||!e.detail)openPanel();moved=false};
 window.addEventListener('resize',position);window.visualViewport?.addEventListener('resize',position);
}
function init(){
 if(document.querySelector('#cpu-panel'))return;
 s=ctx().extensionSettings.copilotUsage??={origin:'http://127.0.0.1:4141',mode:'warn',warn:80,hour:0,float:true,limit:null,total:null,confirmed:false};
 chip=document.createElement('button');chip.id='cpu-chip';
 box=document.createElement('dialog');box.id='cpu-panel';box.setAttribute('aria-label','Copilot Usage');
 document.body.append(chip,box);
 const meter=(id,title)=>`<section><label>${title}<b id="cpu-${id}"></b></label><progress max="1" id="cpu-${id}Bar"></progress><small id="cpu-${id}Left"></small></section>`;
 box.innerHTML=`<header>${icon}<b>Copilot Usage</b><button id="cpu-sync">새로고침</button><button id="cpu-close" aria-label="닫기">×</button></header>
 <small id="cpu-status"></small>
 ${meter('month','이번 달')}${meter('today','오늘')}
 <small>단위 · 크레딧　/　오늘 첫 조회 이후 추정치</small>
 <p id="cpu-info"></p>
 <label>동작<select id="cpu-mode"><option value="off">끔</option><option value="warn">경고만</option><option value="block">차단</option></select></label>
 <label>일일 한도<input type="number" min="0.1" step="0.1" placeholder="미설정" id="cpu-limit"></label>
 <label>경고 시점 (%)<input type="number" min="1" max="100" id="cpu-warn" required></label>
 <label>하루 시작 시각<select id="cpu-hour">${Array.from({length:24},(_,i)=>'<option value="'+i+'">'+i+'시</option>').join('')}</select></label>
 <label>오늘만 제한 해제<input type="checkbox" id="cpu-skip"></label>
 <label>플로팅 표시<input type="checkbox" id="cpu-float"></label>
 <label>배경 투명도<input id="cpu-transparency" type="range" min="0" max="100" step="1"><output id="cpu-percent" for="cpu-transparency"></output></label>
 <details><summary>연결 및 사용량 기준</summary>
 <small>copilot-api 서버 주소 · /usage 제외</small><input id="cpu-origin" type="url" required>
 <label>월 전체 보완값<input type="number" min="0.1" step="0.1" placeholder="자동" id="cpu-total"></label>
 <label>잔여량 단위가 크레딧임을 확인함<input type="checkbox" id="cpu-confirmed"></label>
 <small>credits_used가 없을 때만 사용합니다. GitHub와 단위를 대조하세요. 요청 횟수는 크레딧으로 계산할 수 없습니다.</small>
 <button id="cpu-reset">오늘 기준 재설정</button></details>
 <small>사용량 반영이 늦을 수 있어요. 차단은 연결 주소가 일치하는 Custom 채팅 생성에만 적용됩니다.</small>`;
 const slider=$id('transparency');
 slider.value=s.transparency??12;
 function applyTransparency(){
  const value=Number(slider.value);
  chip.style.setProperty('--cpu-alpha',(100-value)+'%');
  chip.style.setProperty('--cpu-blur',Math.min(8,(100-value)/11)+'px');
  $id('percent').textContent=value+'%';
 }
 slider.oninput=applyTransparency;
 slider.onchange=()=>{applyTransparency();s.transparency=Number(slider.value);save()};
 applyTransparency();
 $id('close').onclick=()=>box.close();$id('sync').onclick=refresh;
 $id('reset').onclick=()=>{if(confirm('다음 조회값을 오늘의 시작점으로 정할까요? 오늘 표시량이 0부터 다시 계산됩니다.'))resetReading()};
 for(const id of ['origin','limit','warn','mode','hour','float','confirmed','total','skip']){
 const el=$id(id),check=el.type==='checkbox';
 if(check)el.checked=!!s[id];else el.value=s[id]??'';
 el.onchange=()=>{
 if(!el.checkValidity()){el.reportValidity();el.value=s[id]??'';return}
 let value=check?el.checked:el.type==='number'||id==='hour'?el.value===''?null:Number(el.value):el.value;
 if(id==='origin'){
 try{
 const u=new URL(value);
 if(!['https:','http:'].includes(u.protocol)||u.username||u.password||u.pathname!=='/'||u.search||u.hash)throw Error();
 el.value=value=u.origin;
 }catch{note('warning','서버 주소만 입력하세요. 예: http://127.0.0.1:4141');el.value=s.origin;return}
 }
 if(id==='skip')value=value?key():'';
 if(s[id]===value)return;
 if(['hour','origin'].includes(id)&&s.record&&!confirm('변경하면 오늘 기준값과 임시 해제가 초기화됩니다. 계속할까요?')){el.value=s[id];return}
 s[id]=value;
 if(id==='origin'){s.confirmed=false;s.total=null;$id('confirmed').checked=false;$id('total').value=''}
 if(id==='origin'||id==='hour')return resetReading();
 save();render();
 if(['confirmed','total'].includes(id)){rev++;pending=null;reading=null;render();refresh()}
 };
 }
 const drawer=document.createElement('div');drawer.id='cpu-settings';
 drawer.innerHTML='<button class="menu_button">Copilot Usage</button><small></small>';
 mini=drawer.querySelector('small');drawer.querySelector('button').onclick=openPanel;
 (document.querySelector('#extensions_settings')||document.querySelector('#extensions_settings2')||document.body).append(drawer);
 const menu=document.createElement('div');menu.className='list-group-item flex-container flexGap5 interactable';menu.tabIndex=0;menu.setAttribute('role','button');menu.innerHTML=icon+' Copilot Usage';menu.onclick=openPanel;
 menu.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();openPanel()}};
 document.querySelector('#extensionsMenu')?.append(menu);
 drag();render();refresh();
 setInterval(()=>{if(!document.hidden)refresh()},60000);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()});
}
jQuery(init);
