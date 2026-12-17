// Copilot Usage · 계산 모듈 (DOM·SillyTavern 의존 없음)
export const valid=n=>Number.isFinite(n)&&n>=0;

// /usage 응답에서 월 누적·월 전체·정산일·계정을 뽑는다.
export function parse(data,s){
 const q=data?.quota_snapshots?.premium_interactions;
 if(!q) throw Error('premium_interactions 없음');
 const api=!q.unlimited&&valid(q.entitlement)&&q.entitlement>0?q.entitlement:null;
 const total=api??(s.total||null);
 let used=q.credits_used;
 if(!valid(used)){
  if(!s.confirmed) throw Error('크레딧 단위 확인 필요');
  if(q.unlimited||!valid(q.entitlement)||!q.entitlement||!valid(q.quota_remaining)||q.quota_remaining>q.entitlement)throw Error('누적 사용량 없음');
  used=q.entitlement-q.quota_remaining;
 }
 return {used,total,manual:api==null&&total!=null,
  cycle:data.quota_reset_date_utc||data.quota_reset_date||'',account:data.analytics_tracking_id||data.login||''};
}

// 설정한 시각(기기 현지)부터 다음 날 같은 시각 직전까지가 하루다.
export function day(hour,now=new Date()){
 const d=new Date(now);
 if(d.getHours()<hour)d.setDate(d.getDate()-1);
 return [d.getFullYear(),d.getMonth()+1,d.getDate(),hour].join('-');
}
export function nextReset(hour,now=new Date()){
 const d=new Date(now),n=new Date(d.getFullYear(),d.getMonth(),d.getDate(),hour);
 if(n<=d)n.setDate(n.getDate()+1);
 return n.getTime();
}

/**
 * 성공한 조회 하나를 오늘 기록에 반영한다.
 * - 새 하루·새 계정: 이번 값이 기준
 * - 같은 날 월 정산(누적 감소 + 정산일 변경): 직전까지의 오늘 사용분을 이월
 * - 설명되지 않는 누적 감소: 관측분을 보존하고 기준을 다시 잡는다. 다음 정상 조회 전까지 recheck=true (차단하지 않음)
 */
export function measure(old,q,key,now=Date.now()){
 const {used,cycle,account}=q;
 if(!old||old.key!==key||old.account!==account)return {key,account,cycle,last:used,base:used,carry:0,today:0,since:now,recheck:false};
 let {base,carry}=old,recheck=false;
 if(old.cycle&&cycle&&cycle!==old.cycle&&used<=old.last){carry=old.today;base=0}
 else if(used<old.last){carry=old.today;base=used;recheck=true}
 return {key,account,cycle:cycle||old.cycle,last:used,base,carry,today:+(carry+used-base).toFixed(8),since:old.since??now,recheck};
}

export function level(s,n,key,recheck=false){
 if(!valid(n))return 'unknown';
 if(!s.limit||s.mode==='off'||s.skip===key||recheck)return 'normal';
 if(s.mode==='block'&&n>=s.limit)return 'block';
 return n>=s.limit*s.warn/100?'warn':'normal';
}

const loop=h=>['localhost','127.0.0.1','[::1]'].includes(h);
export function matches(ctx,origin){
 const o=ctx.chatCompletionSettings;
 if(ctx.mainApi!=='openai'||o?.chat_completion_source!=='custom')return false;
 try{
 const u=new URL(o.custom_url),v=new URL(origin);
 return u.origin===v.origin||(loop(u.hostname)&&loop(v.hostname)&&u.protocol===v.protocol&&u.port===v.port)
 }catch{return false}
}

// 서버 주소 정리: '/v1' 같은 경로는 떼고, 계정 정보가 든 주소나 http(s)가 아닌 주소는 거절한다.
export function cleanOrigin(text){
 const t=String(text??'').trim();
 let u;try{u=new URL(/^[a-z]+:\/\//i.test(t)?t:'http://'+t)}catch{return {ok:false}}
 if(!['http:','https:'].includes(u.protocol)||u.username||u.password)return {ok:false};
 return {ok:true,value:u.origin,trimmed:u.pathname!=='/'||!!u.search||!!u.hash};
}

// 계정 식별자를 그대로 저장하지 않기 위한 짧은 해시 (crypto.subtle이 없는 http 접속용 대체)
export function fnv(text){
 let h=0x811c9dc5;
 for(let i=0;i<text.length;i++){h^=text.charCodeAt(i);h=Math.imul(h,0x01000193)>>>0}
 return 'f'+h.toString(16).padStart(8,'0');
}

export function usagePct(used,total){
 if(!valid(used)||!valid(total)||!total)return '—';
 const n=used/total*100;
 if(n>0&&n<0.1)return '<0.1%';
 return (n<100&&n>=99.95?'99.9':String(Math.round(n*10)/10))+'%';
}
