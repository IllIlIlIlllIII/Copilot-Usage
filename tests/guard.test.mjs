import {test} from 'node:test';
import assert from 'node:assert/strict';
test('extension startup, floating, popup, guard, coverage and recovery',async()=>{
 const elements=new Map();
 function el(id){if(!elements.has(id))elements.set(id,{id,style:{setProperty(k,v){this[k]=v}},dataset:{},setAttribute(){},offsetWidth:160,offsetHeight:36,querySelector:el,append(){},showModal(){this.open=true},close(){this.open=false}});return elements.get(id)}
 const nodes=[];
 const config={mode:'block',hour:0,limit:100,warn:80,origin:'http://127.0.0.1:4141',float:true};
 const ctx={extensionSettings:{copilotUsage:config},mainApi:'openai',chatCompletionSettings:{chat_completion_source:'custom',custom_url:config.origin+'/v1'},saveSettingsDebounced(){}};
 let n=10,blocked=0,calls=0;const store={};
 Object.assign(globalThis,{window:globalThis,innerWidth:390,innerHeight:800,addEventListener(){},setInterval(){},jQuery:f=>f(),SillyTavern:{getContext:()=>ctx},document:{querySelector:sel=>sel==='#cpu-panel'?null:el(sel),getElementById:id=>el('#'+id),body:{append(){}},createElement:tag=>{const e=el(tag+nodes.length);nodes.push(e);return e},addEventListener(){}},fetch:async()=>{calls++;if(n===null)throw Error('offline');return {ok:true,json:async()=>({quota_snapshots:{premium_interactions:{credits_used:n,entitlement:1500}}})}}});
 Object.defineProperty(globalThis,'localStorage',{value:{getItem:k=>store[k]??null,setItem:(k,v)=>{store[k]=v}},configurable:true});
 await import('../index.js');
 assert.match(nodes[3].innerHTML,/inline-drawer-content" style="display:none"/);assert.equal(typeof el('[data-open]').onclick,'function');assert.ok(!nodes.some(n=>n.id==='cpu-menu'));
 const run=type=>globalThis.copilotUsageGuard([],0,()=>blocked++,type);
 await run();const [chip,,fallback]=nodes;assert.equal(chip.dataset.state,'normal');assert.match(chip.innerHTML,/1D.*1M.*0[.]7%/);
 const display=el('#cpu-display');display.checkValidity=()=>true;
 for(const [choice,expected] of [['monthly','0.7%'],['daily','0'],['both','1D0•1M0.7%']]){
  display.value=choice;await display.onchange();
  assert.equal(config.display,choice);
  assert.equal(chip.innerHTML.replace(/<[^>]+>/g,''),expected);
 }
 assert.doesNotMatch(nodes[1].innerHTML,/모델|추론/);
 assert.match(nodes[1].innerHTML,/cpu-prefs/);
 // 배경 투명도: 기본 12%, 100%면 배경과 블러가 사라짐
 const slider=el('#cpu-transparency');
 assert.equal(chip.style['--cpu-alpha'],'88%');
 slider.value='100';slider.oninput();assert.equal(chip.style['--cpu-alpha'],'0%');assert.equal(chip.style['--cpu-blur-scale'],'0');
 slider.value='0';slider.onchange();assert.equal(config.transparency,0);assert.equal(chip.style['--cpu-alpha'],'100%');
 // 탭하면 창이 열린다 (Popup API가 없으면 대체 창)
 chip.onclick({detail:1});assert.ok(fallback.open);await run();
 n=95;await run('regenerate');assert.equal(chip.dataset.state,'warn');assert.equal(blocked,0);
 n=110;await run('swipe');assert.equal(chip.dataset.state,'block');assert.equal(blocked,1);
 // 조회 실패: 조회 불가, 차단하지 않음, 마지막 성공 값은 상세창에 남음
 n=null;await run();assert.equal(chip.dataset.state,'unknown');assert.equal(blocked,1);assert.match(chip.innerHTML,/조회 불가/);
 assert.match(el('#cpu-today').innerHTML,/100/);assert.match(el('#cpu-status').textContent,/마지막 성공/);
 n=120;await run();assert.equal(blocked,2);
 // 누적 감소: 관측분을 보존하고 확인 전까지 차단하지 않음
 n=5;await run();assert.equal(blocked,2);assert.match(el('#cpu-info').textContent,/다시 확인/);
 const prior=calls;ctx.mainApi='other';await run('quiet');assert.equal(calls,prior);assert.equal(blocked,2);
 const log=JSON.parse(store['copilot-usage-coverage']);
 assert.deepEqual(log.slice(0,4).map(r=>[r.type,r.result]),[['quiet','skip'],['normal','allow'],['normal','block'],['normal','unavailable']]);
 assert.equal(log.find(r=>r.type==='swipe').result,'block');
});
