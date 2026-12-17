import {test} from 'node:test';
import assert from 'node:assert/strict';
test('extension startup, floating, modal, guard and recovery',async()=>{
 const elements=new Map();
 function el(id){if(!elements.has(id))elements.set(id,{style:{setProperty(k,v){this[k]=v}},dataset:{},setAttribute(){},offsetWidth:160,offsetHeight:36,querySelector:el,append(){},showModal(){this.open=true},close(){this.open=false}});return elements.get(id)}
 const nodes=[];
 const config={mode:'block',hour:0,limit:100,warn:80,origin:'http://127.0.0.1:4141',float:true};
 const ctx={extensionSettings:{copilotUsage:config},mainApi:'openai',chatCompletionSettings:{chat_completion_source:'custom',custom_url:config.origin+'/v1'},saveSettingsDebounced(){}};
 let n=10,blocked=0,calls=0;
 Object.assign(globalThis,{window:globalThis,innerWidth:390,innerHeight:800,addEventListener(){},setInterval(){},jQuery:f=>f(),SillyTavern:{getContext:()=>ctx},document:{querySelector:sel=>sel==='#cpu-panel'?null:el(sel),body:{append(){}},createElement:tag=>{const e=el(tag+nodes.length);nodes.push(e);return e},addEventListener(){}},fetch:async()=>{calls++;if(n===null)throw Error('offline');return {ok:true,json:async()=>({quota_snapshots:{premium_interactions:{credits_used:n,entitlement:1500}}})}}});
 Object.defineProperty(globalThis,'localStorage',{value:{getItem(){return null}},configurable:true});
 await import('../index.js');
 const run=()=>globalThis.copilotUsageGuard([],0,()=>blocked++);
 await run();const [chip,dialog]=nodes;assert.equal(chip.dataset.state,'normal');assert.match(chip.innerHTML,/1,500/);
 const slider=el('#cpu-transparency');
 assert.equal(chip.style['--cpu-alpha'],'88%');
 slider.value='100';slider.oninput();assert.equal(chip.style['--cpu-alpha'],'0%');
 assert.equal(chip.style['--cpu-blur'],'0px');
 slider.value='0';slider.onchange();assert.equal(config.transparency,0);
 assert.equal(chip.style['--cpu-alpha'],'100%');
 chip.onclick({detail:1});assert.ok(dialog.open);await run();
 n=95;await run();assert.equal(chip.dataset.state,'warn');assert.equal(blocked,0);
 n=110;await run();assert.equal(chip.dataset.state,'block');assert.equal(blocked,1);
 n=null;await run();assert.equal(chip.dataset.state,'unknown');assert.equal(blocked,1);
 n=120;await run();assert.equal(blocked,2);
 const prior=calls;ctx.mainApi='other';await run();assert.equal(calls,prior);assert.equal(blocked,2);
});
