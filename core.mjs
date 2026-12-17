export const valid=n=>Number.isFinite(n)&&n>=0;
export function parse(data,s){
 const q=data?.quota_snapshots?.premium_interactions;
 if(!q) throw Error('premium_interactions 없음');
 const total=!q.unlimited&&valid(q.entitlement)&&q.entitlement>0?q.entitlement:s.total||null;
 let used=q.credits_used;
 if(!valid(used)){
  if(!s.confirmed) throw Error('크레딧 단위 확인 필요');
  if(q.unlimited||!valid(q.entitlement)||!q.entitlement||!valid(q.quota_remaining)||q.quota_remaining>q.entitlement)throw Error('누적 사용량 없음');
  used=q.entitlement-q.quota_remaining;
 }
 return {used,total,cycle:data.quota_reset_date_utc||data.quota_reset_date||'',account:data.analytics_tracking_id||data.login||''};
}
export function day(hour,now=new Date()){
 const d=new Date(now);
 if(d.getHours()<hour)d.setDate(d.getDate()-1);
 return [d.getFullYear(),d.getMonth()+1,d.getDate(),hour].join('-');
}
export function measure(old,q,key){
 let {used,cycle,account}=q;
 if(!old||old.key!==key||old.account!==account)return {key,account,cycle,last:used,base:used,carry:0,today:0};
 let {base,carry}=old;
 if(old.cycle&&cycle&&cycle!==old.cycle&&used<=old.last){carry=old.today;base=0}
 else if(used<old.last)throw Error('누적 감소 · 계정과 정산일 확인 후 기준 재설정');
 return {key,account,cycle:cycle||old.cycle,last:used,base,carry,today:+(carry+used-base).toFixed(8)};
}
export function level(s,n,key){
 if(!valid(n))return 'unknown';
 if(!s.limit||s.mode==='off'||s.skip===key)return 'normal';
 if(s.mode==='block'&&n>=s.limit)return 'block';
 return n>=s.limit*s.warn/100?'warn':'normal';
}
export function matches(ctx,origin){
 const o=ctx.chatCompletionSettings;
 if(ctx.mainApi!=='openai'||o?.chat_completion_source!=='custom')return false;
 try{
 const u=new URL(o.custom_url),v=new URL(origin);
 return u.origin===v.origin||(['localhost','127.0.0.1'].includes(u.hostname)&&['localhost','127.0.0.1'].includes(v.hostname)&&u.protocol===v.protocol&&u.port===v.port)
 }catch{return false}
}
