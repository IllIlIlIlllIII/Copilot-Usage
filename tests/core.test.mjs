import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse,measure,day,nextReset,level,matches,cleanOrigin,fnv} from '../core.mjs';
const cfg={limit:100,warn:80,mode:'block'};
const get=(q,s={})=>parse({quota_snapshots:{premium_interactions:q}},s);
const rec=(used,cycle='A',old=null,key='today',account='x')=>measure(old,{used,cycle,account},key);
const a=rec(385.3),b=rec(423.5,'A',a);
test('zero',()=>assert.equal(get({credits_used:0,entitlement:1500}).used,0));
test('fallback',()=>{const q={entitlement:1500,quota_remaining:1100};assert.throws(()=>get(q));assert.equal(get(q,{confirmed:true}).used,400)});
test('manual',()=>assert.equal(get({unlimited:true,credits_used:37},{total:7000}).total,7000));
test('failure',()=>assert.throws(()=>get({})));
test('daily',()=>{assert.equal(b.today,38.2);assert.equal(rec(430.3,'A',b).today,45)});
test('rollover',()=>assert.equal(rec(2,'B',b).today,40.2));
test('decrease keeps observed usage and rechecks',()=>{
 const c=rec(8,'A',b);assert.equal(c.today,38.2);assert.equal(c.recheck,true);
 assert.equal(level(cfg,150,'x',true),'normal');   // 재확인 중에는 차단하지 않음
 const d=rec(10,'A',c);assert.equal(d.today,40.2);assert.equal(d.recheck,false);
});
test('new account',()=>assert.equal(rec(800,'A',b,'today','y').today,0));
test('new day',()=>assert.equal(rec(435,'A',b,'tomorrow').today,0));
test('boundary',()=>assert.equal(day(9,new Date(2026,0,1,8)),day(9,new Date(2025,11,31,23))));
test('colors',()=>assert.deepEqual([0,79.9,80,100,null].map(n=>level(cfg,n,'x')),['normal','normal','warn','block','unknown']));
test('warn only',()=>assert.equal(level({...cfg,mode:'warn'},110,'x'),'warn'));
test('skip',()=>assert.equal(level({...cfg,skip:'x'},110,'x'),'normal'));
test('origin',()=>{const ctx={mainApi:'openai',chatCompletionSettings:{chat_completion_source:'custom',custom_url:'http://localhost:4141/v1'}};assert.ok(matches(ctx,'http://127.0.0.1:4141'));assert.ok(!matches(ctx,'http://localhost:8000'));assert.ok(!matches({...ctx,mainApi:'other'},'http://localhost:4141'))});
test('since is kept for the day',()=>{assert.equal(measure(null,{used:1,cycle:'A',account:'x'},'k',1000).since,1000);assert.equal(measure({...a,since:1000},{used:400,cycle:'A',account:'x'},'today',5000).since,1000)});
test('next reset',()=>{assert.equal(nextReset(0,new Date(2026,11,17,19)),new Date(2026,11,18,0).getTime());assert.equal(nextReset(9,new Date(2026,11,17,8)),new Date(2026,11,17,9).getTime())});
test('manual total flag',()=>{assert.equal(get({credits_used:1},{total:1500}).manual,true);assert.equal(get({credits_used:1,entitlement:300},{total:1500}).manual,false)});
test('clean origin',()=>{assert.deepEqual(cleanOrigin('http://127.0.0.1:4141/v1'),{ok:true,value:'http://127.0.0.1:4141',trimmed:true});assert.equal(cleanOrigin('127.0.0.1:4141').value,'http://127.0.0.1:4141');assert.equal(cleanOrigin('http://u:p@h:1').ok,false);assert.equal(cleanOrigin('ftp://h').ok,false)});
test('fnv hash',()=>{assert.match(fnv('abc'),/^f[0-9a-f]{8}$/);assert.equal(fnv('abc'),fnv('abc'))});

import {usagePct} from '../core.mjs';
test('monthly percentage uses monthly consumption and respects unknown quotas',()=>{
 assert.equal(usagePct(423.5,1500),'28.2%');
 assert.equal(usagePct(0,1500),'0%');
 assert.equal(usagePct(10,null),'—');
 assert.equal(usagePct(10,0),'—');
 assert.equal(usagePct(150,100),'150%');
});
