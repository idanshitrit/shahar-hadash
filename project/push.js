const bytes = value => Uint8Array.from(atob(value.replace(/-/g,'+').replace(/_/g,'/')), c => c.charCodeAt(0));
const b64 = value => btoa(String.fromCharCode(...new Uint8Array(value))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
function concat(...parts) {
  const result = new Uint8Array(parts.reduce((total, part) => total+part.length,0));
  let offset = 0;
  for (const part of parts) {
    result.set(part,offset);
    offset += part.length;
  }
  return result;
}
function pushSubscription(body) {
  try {
    const {endpoint, keys} = body;
    const url = new URL(endpoint);
    const hosts = ['fcm.googleapis.com','updates.push.services.mozilla.com','web.push.apple.com'];
    if (endpoint.length > 2048 || url.protocol !== 'https:' || url.username || url.password || url.port ||
      !hosts.includes(url.hostname) || bytes(keys.p256dh).length !== 65 || bytes(keys.auth).length !== 16) return null;
    return {endpoint, keys:{p256dh:keys.p256dh,auth:keys.auth}};
  } catch {
    return null;
  }
}
async function derive(secret, salt, info, length) {
  const key = await crypto.subtle.importKey('raw',secret,'HKDF',false,['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({name:'HKDF',hash:'SHA-256',salt,info},key,length*8));
}
async function sendPush(config, sub, message, topic) {
  const recipient = bytes(sub.keys.p256dh);
  const curve = {name:'ECDH',namedCurve:'P-256'};
  const sender = await crypto.subtle.generateKey(curve,true,['deriveBits']);
  const senderPublic = new Uint8Array(await crypto.subtle.exportKey('raw',sender.publicKey));
  const recipientKey = await crypto.subtle.importKey('raw',recipient,curve,false,[]);
  const shared = await crypto.subtle.deriveBits({name:'ECDH',public:recipientKey},sender.privateKey,256);
  const material = await derive(shared,bytes(sub.keys.auth),concat(encoder.encode('WebPush: info\0'),recipient,senderPublic),32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await derive(material,salt,encoder.encode('Content-Encoding: aes128gcm\0'),16);
  const iv = await derive(material,salt,encoder.encode('Content-Encoding: nonce\0'),12);
  const aes = await crypto.subtle.importKey('raw',key,'AES-GCM',false,['encrypt']);
  const ciphertext = await crypto.subtle.encrypt({name:'AES-GCM',iv},aes,concat(encoder.encode(JSON.stringify(message)),Uint8Array.of(2)));
  const token = b64(encoder.encode(JSON.stringify({typ:'JWT',alg:'ES256'})))+'.'+b64(encoder.encode(JSON.stringify({
    aud:new URL(sub.endpoint).origin, exp:Math.floor(Date.now()/1000)+3600, sub:config.subject
  })));
  let signer;
  try {
    const privateKey=typeof config.privateKey==='string'?JSON.parse(config.privateKey):config.privateKey;
    signer=await crypto.subtle.importKey('jwk',privateKey,{name:'ECDSA',namedCurve:'P-256'},false,['sign']);
  } catch(error) {
    throw new Error('push-signing-key',{cause:error});
  }
  const signature = await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},signer,encoder.encode(token));
  const controller = new AbortController();
  const timeout = setTimeout(()=>controller.abort(),8000);
  try {
    const response = await fetch(sub.endpoint,{
    method:'POST',redirect:'manual',signal:controller.signal,
    headers:{Authorization:'vapid t='+token+'.'+b64(signature)+', k='+config.publicKey,
      'Content-Encoding':'aes128gcm','Content-Type':'application/octet-stream',TTL:'3600',Urgency:'high',Topic:topic},
    body:concat(salt,Uint8Array.of(0,0,16,0,65),senderPublic,new Uint8Array(ciphertext))
  });
    const status=response.status;
    await response.body?.cancel().catch(()=>{});
    return status;
  } catch(error) {
    if(controller.signal.aborted)throw new Error('push-timeout');
    const detail=String(error?.message??'');
    if(/blocked|denied|allowlist|not allowed|forbidden|egress|policy|restricted/i.test(detail))throw new Error('push-policy');
    if(/dns|resolve|enotfound/i.test(detail))throw new Error('push-dns');
    if(/certificate|ssl|tls/i.test(detail))throw new Error('push-tls');
    if(/header|request body|invalid request/i.test(detail))throw new Error('push-request');
    throw new Error('push-transport');
  } finally {
    clearTimeout(timeout);
  }
}
const pushConfig = env => env.ROUND_PUSH ? JSON.parse(env.ROUND_PUSH) : null;
async function notifyRounds(env, now = Date.now(), lockAttempt = 0) {
  const config = pushConfig(env);
  if (!config) throw new Error('Round push configuration is missing');
  const db = env.DB;
  const row = await db.prepare('SELECT revision,payload FROM warehouse WHERE id=1').first();
  if (!row) return;
  const state = JSON.parse(row.payload);
  const {days,today,time} = weeklyRounds(state,now);
  const subscriptions = state.pushSubscriptions ?? [];
  const manager = rosterAccount(state.users,'yossi_antar');
  const jobs = [];
  const todaysRounds = days.find(day=>day.date===today)?.slots ?? [];
  const completedToday = days.flatMap(day=>day.slots).filter(round=>{
    const update = state.weeklyRounds?.[round.key];
    return round.status==='done' && update?.updated && nyClock.format(update.updated).startsWith(today);
  });
  const minute = t => Number(t.slice(0,2))*60+Number(t.slice(3,5));
  for (const round of todaysRounds) {
    const late = minute(time)-minute(round.slot);
    const scope = {title:'סבב השחרות והלבנות', tag:round.key};
    if (late >= 0 && late < 30 && round.status === 'pending')
      jobs.push({round,type:'assigned',user:round.user,message:{...scope,body:'הגיע הזמן לפעילות שלך בשעה '+round.slot+'.'}});
    if (late >= 30 && round.status !== 'done')
      jobs.push({round,type:'late',user:manager?.id,message:{...scope,body:'הפעילות של '+round.slot+' ('+round.name+') עדיין לא בוצעה.'}});
  }
  for (const round of completedToday) {
    jobs.push({round,type:'done',user:manager?.id,message:{title:'סבב השחרות והלבנות',tag:round.key,
      body:(state.weeklyRounds?.[round.key]?.updatedByName??round.name)+' סימן שהפעילות של '+round.name+' ('+round.key+') בוצעה.'}});
  }
  const receipts = state.pushReceipts ??= {};
  const deliveries = [];
  for (const job of jobs) {
    for (const sub of subscriptions.filter(sub=>job.user && sub.user===job.user)) {
      const key = job.round.key+' '+job.type+' '+sub.id;
      if ((receipts[key] ?? 0)>now) continue;
      receipts[key] = now+45000;
      deliveries.push({job,sub,key});
    }
  }
  if (!deliveries.length) return {accepted:0,failed:0};
  for (const key of Object.keys(receipts)) if (receipts[key]<now && key.slice(0,10)<today) delete receipts[key];
  const save = (payload,revision)=>db.prepare('UPDATE warehouse SET payload=?,revision=revision+1 WHERE id=1 AND revision=?')
    .bind(JSON.stringify(payload),revision).run();
  if (!(await save(state,row.revision)).meta.changes) {
    if(lockAttempt<3)return notifyRounds(env,now,lockAttempt+1);
    throw new Error('Round notification reservation conflict');
  }
  const results = await Promise.all(deliveries.map(async ({job,sub,key})=>{
    const attemptedAt=Date.now();
    try {
      const status=await sendPush(config,sub,job.message,(await hash(key)).slice(0,32));
      return {key,sub,job,attemptedAt,finishedAt:Date.now(),status};
    }
    catch { return {key,sub,job,attemptedAt,finishedAt:Date.now(),status:503}; }
  }));
  const failed=results.some(({status})=>!(status>=200&&status<300)&&status!==404&&status!==410);
  for (let attempt=0;attempt<5;attempt++) {
    const fresh = await db.prepare('SELECT revision,payload FROM warehouse WHERE id=1').first();
    const updated = JSON.parse(fresh.payload);
    updated.pushDeliveryLog??=[];
    for (const {key,sub,job,status,attemptedAt,finishedAt} of results) {
      if (status===404 || status===410) updated.pushSubscriptions=updated.pushSubscriptions.filter(s=>s.id!==sub.id);
      if ((status>=200&&status<300) || status===404 || status===410) updated.pushReceipts[key]=now+172800000;
      else delete updated.pushReceipts[key];
      updated.pushDeliveryLog.unshift({key,user:sub.user,round:job.round.key,type:job.type,attemptedAt,finishedAt,status});
    }
    updated.pushDeliveryLog=updated.pushDeliveryLog.slice(0,120);
    if ((await save(updated,fresh.revision)).meta.changes) {
      console.info('Round push delivery',{checkedAt:new Date(now).toISOString(),accepted:results.filter(r=>r.status>=200&&r.status<300).length,failed:results.filter(r=>r.status>=300).length});
      if(failed)throw new Error('Scheduled push delivery failed');
      return {accepted:results.filter(r=>r.status>=200&&r.status<300).length,failed:0};
    }
  }
  throw new Error('Round notification delivery log conflict');
}

// Scheduled tasks may start before their nominal time. Hold each request for at
// most 20 seconds, then tell the caller to continue until the server is due.
function nextRoundCheck(now) {
  const [date,time]=nyClock.format(now).split(' ');
  const weekday=new Date(date+'T12:00:00Z').getUTCDay();
  if(weekday===0||weekday===6)return null;
  const [hour,minute,second]=time.split(':').map(Number);
  const current=((hour*60+minute)*60+second)*1000+now%1000;
  const times=['11:30','12:00','15:00','15:30'];
  for(const slot of times){
    const [h,m]=slot.split(':').map(Number);
    const delay=(h*60+m)*60000-current;
    if(delay>0)return {slot,delay,dueAt:now+delay};
  }
  return null;
}
async function scheduledRoundCheck(env,clock=Date.now,pause=ms=>new Promise(resolve=>setTimeout(resolve,ms))) {
  let next=nextRoundCheck(clock());
  if(next&&next.delay<=300000){
    await pause(Math.min(20000,next.delay));
    const now=clock();
    if(now<next.dueAt)return {status:'waiting',serverTime:new Date(now).toISOString(),
      scheduledFor:new Date(next.dueAt).toISOString(),retryAfterSeconds:0};
  }
  const now=clock();
  const result=await notifyRounds(env,now);
  return {status:'checked',serverTime:new Date(now).toISOString(),...result};
}
function roundPushDiagnostics(state,user) {
  const accounts=new Map(state.users.map(account=>[account.id,account.name]));
  const entries=(state.pushDeliveryLog??[]).filter(entry=>user.role==='admin'||entry.user===user.id).map(entry=>({
    round:entry.round,type:entry.type,name:accounts.get(entry.user)??'משתמש',attemptedAt:entry.attemptedAt,
    finishedAt:entry.finishedAt,status:entry.status,estimated:false
  }));
  const known=new Set((state.pushDeliveryLog??[]).map(entry=>entry.key));
  for(const [key,expiry] of Object.entries(state.pushReceipts??{})){
    if(known.has(key))continue;
    const [date,slot,type,device]=key.split(' ');
    const sub=state.pushSubscriptions?.find(entry=>entry.id===device);
    if(!sub||(user.role!=='admin'&&sub.user!==user.id))continue;
    const estimatedAt=expiry-172800000;
    if(estimatedAt<new Date(date+'T00:00:00Z').getTime())continue;
    entries.push({round:date+' '+slot,type,name:accounts.get(sub.user)??'משתמש',attemptedAt:estimatedAt,
      finishedAt:estimatedAt,status:202,estimated:true});
  }
  return {timeZone:'America/New_York',entries:entries.sort((a,b)=>b.attemptedAt-a.attemptedAt).slice(0,40)};
}
