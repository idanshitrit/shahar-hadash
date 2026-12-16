import { setupHash, recoveryHash } from './setup.js';
import { page } from './page.js';

const encoder = new TextEncoder();
const hex = bytes => Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2,'0')).join('');
const hash = async value => hex(await crypto.subtle.digest('SHA-256', encoder.encode(value)));
async function passwordHash(password, salt) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({name:'PBKDF2', salt:encoder.encode(salt), iterations:100000, hash:'SHA-256'}, key, 256));
}

const clean = (value, max=100) => typeof value === 'string' ? value.trim().slice(0,max) : '';
const headers = {'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'};
const answer = (data, status=200, extra={}) => Response.json(data,{status,headers:{...headers,...extra}});
function fail(message, status=400) { throw Object.assign(new Error(message),{status}); }
function warehouseLocations(value) {
  const entries=Array.isArray(value)?value:String(value??'').split(/[,\n]+/);
  if(entries.length>20 || entries.some(entry=>typeof entry!=='string' || entry.length>100))
    fail('אפשר להזין עד 20 מיקומים, באורך של עד 100 תווים לכל מיקום.');
  return [...new Set(entries.map(entry=>entry.trim().toUpperCase()).filter(Boolean))];
}
const expires = 8 * 3600;
const rememberedExpires = 365 * 24 * 3600;
const cookie = (token, maxAge=expires) => 'warehouse_session='+token+'; Secure; HttpOnly; SameSite=Strict; Path=/; Max-Age='+(token ? maxAge : 0);
const publicUser = ({id,name,username,role,phone,digest}) => ({id,name,username,role,phone:phone??'',active:!!digest});
const roster = ['idan_tsur','shay_shindelhaim','yossi_antar'];
const officeNetworkTypes = ['ADSL','ירוקה','ירוקה נקייה','מנוהלת','ניהולית','השחרה','הלבנה'];
const countedNetworks=new Set(['השחרה','הלבנה']);
const printModels=['M402dne','M554','M610','CS410n','CS410dn','MS415dn','MS421','MS811dn','MS812dn'];
const officeUnits = {
  '10': ['מש״ן 1','מש״ן 2','מש״ן 3','מש״ן 10'],
  '11': ['מש״ן 7','מש״ן 8','מש״ן 11','מש״ן 12','מש״ן 13','משפטית','לשכה','רש"דיה'],
  '12': ['מש״ן 15','מש״ן 5','מש״ן 6','נסיעות']
};
const officeFloors = ['10','11','12'];
function mapPosition(body) {
  const [x,y,w,h]=['x','y','w','h'].map(key=>Number(body[key]));
  if (![x,y,w,h].every(Number.isInteger) || x<0 || y<0 || w<1 || h<1 || x+w>24 || y+h>16)
    fail('המיקום והמידות צריכים להיכנס לרשת שרטוט של 24 על 16.');
  return {x,y,w,h};
}
function canonicalKvmType(type) {
  if(type==='נפתח') return 'מאובטח';
  if(['vga, ארבעה פורטים','kvm 4','4'].includes(type?.trim().toLowerCase())) return 'לא מאובטח';
  return type;
}
function stationList(office) {
  const existing=(office.stations??[]).map(({blackeningCount,whiteningCount,officePhone,defensePhone,defensePhoneNumber,...station})=>{
    const legacy=[['השחרה',blackeningCount],['הלבנה',whiteningCount]];
    const networks=[...(station.networks??[])];
    for(const [type,count] of legacy){
      if(count>0&&!networks.some(network=>network.type===type))networks.push({type,count});
    }
    const correctName=office.unit==='מש״ן 15' && office.name==='טכנאים - שמאל' && station.name==='לינוי' &&
      !office.stations.some(entry=>entry.name==='לינוי דוידי');
    return {...station,iptlPhone:station.iptlPhone ?? officePhone===true,
      missionPhone:station.missionPhone===true || defensePhone===true,
      name:correctName?'לינוי דוידי':station.name,kvmType:canonicalKvmType(station.kvmType),networks};
  });
  if (office.stationNetworksMigrated) return existing;
  const networks = office.networks ?? [];
  const stations = existing.map(station => ({
    ...station,
    networks: [...networks.filter(n => (station.networkIds ?? []).includes(n.id))
      .map(n => ({type:n.type, computers:n.computers ?? [], notes:n.notes ?? ''})),
      ...station.networks]
  }));
  const linked = new Set((office.stations ?? []).flatMap(station => station.networkIds ?? []));
  const names = new Set(stations.map(station => station.name));
  for (const network of networks) {
    if (linked.has(network.id)) continue;
    const label = 'עמדה · ' + network.type;
    let name = label;
    for (let suffix = 2; names.has(name); suffix++) name = label + ' ' + suffix;
    names.add(name);
    stations.push({id:'network-'+network.id, name,
      networks:[{type:network.type, computers:network.computers ?? [], notes:network.notes ?? ''}]});
  }
  return stations;
}
const stockStates = ['מלאי מספק','נדרש חידוש','אזל מהמלאי'];
const movementTypes = ['הוצאה','החזרה','קליטה','עדכון אספקה'];
function warehouseReorderAt(value) {
  if(value===undefined || value===null || value==='')return null;
  const limit=Number(value);
  if(!Number.isSafeInteger(limit)||limit<0||limit>100000)fail('סף החידוש צריך להיות מספר שלם בין 0 ל־100000.');
  return limit;
}
function needsWarehouseReorder(item) {
  return item.kind==='supply' ? item.stock!==stockStates[0] :
    Number.isSafeInteger(item.reorderAt) && item.count<=item.reorderAt;
}

async function newUser(body,role) {
  const username = clean(body.username,40).toLowerCase();
  const name = clean(body.name);
  if (!/^[a-z0-9._-]{3,40}$/.test(username) || !name || typeof body.password !== 'string' || body.password.length < 12 || body.password.length > 128)
    fail('הזינו שם מלא, שם משתמש באנגלית וסיסמה בת 12–128 תווים.');
  const salt = crypto.randomUUID();
  return {id:crypto.randomUUID(), username,name,role,salt,digest:await passwordHash(body.password,salt)};
}

function userPortrait(user) {
  const normalize=value=>String(value??'').trim().toLowerCase().replace(/_/g,' ').replace(/\s+/g,' ');
  const keys=[normalize(user.name),normalize(user.username)];
  return mappingPortraits.find(person=>person.names.some(alias=>keys.includes(normalize(alias))));
}
function teamOverview(state,user,now) {
  const inventory=printerInventoryItems(state);
  const weekly=weeklyRounds(state,now);
  const today=weekly.days.find(day=>day.date===weekly.today);
  return {
    assets:inventory.filter(item=>item.kind==='asset').length,
    supplies:inventory.filter(item=>item.kind==='supply').length,
    reorder:warehouseOrderList(state).length,
    moves:(state.moves??[]).length,
    lastMove:state.moves?.[0]?.type,
    scrap:state.scrap.filter(entry=>entry.status!=='נגרט').length,
    slots:today?.slots.map(({slot,name,status})=>({slot,name,status}))??[],
    users:user.role==='admin'?state.users.length:undefined
  };
}
const missionOrigin='https://mission-mapping.df5c4fqvkj.chatgpt.site';
export default {
  async fetch(request,env,context) {
    if (!new URL(request.url).pathname.startsWith('/api/') || request.headers.get('Origin')!==missionOrigin)
      return this.handle(request,env,context,'warehouse');
    const cors={'Access-Control-Allow-Origin':missionOrigin,'Vary':'Origin',
      'Access-Control-Allow-Methods':'GET, POST, OPTIONS','Access-Control-Allow-Headers':'Authorization, Content-Type'};
    if(request.method==='OPTIONS')return new Response(null,{status:204,headers:cors});
    const response=await this.handle(request,env,context,'mapping');
    const resultHeaders=new Headers(response.headers);
    for(const [key,value] of Object.entries(cors))resultHeaders.set(key,value);
    resultHeaders.delete('Set-Cookie');
    return new Response(response.body,{status:response.status,headers:resultHeaders});
  },
  async handle(request, env, context, scope) {
    const url = new URL(request.url);
    if (request.method==='GET' && (url.pathname==='/' || url.pathname==='/warehouse')) {
      const content=page;
      return new Response(content,{headers:{...headers,'Content-Type':'text/html; charset=utf-8','Referrer-Policy':'same-origin','Permissions-Policy':'microphone=(self)'}});
    }
    const unifiedMapping=url.pathname.startsWith('/mapping/api/');
    if (unifiedMapping) scope='mapping';
    if (request.method === 'GET') {
      if (url.pathname === '/service-worker.js') return new Response(serviceWorker,{headers:{...headers,'Content-Type':'text/javascript; charset=utf-8'}});
      if (url.pathname === '/icon.svg') return new Response(appIcon,{headers:{...headers,'Content-Type':'image/svg+xml'}});
      if (url.pathname === '/manifest.webmanifest') return answer({
        id:'/', name:'שחר חדש', short_name:'שחר חדש', start_url:'/', scope:'/',
        display:'standalone', lang:'he', dir:'rtl', theme_color:'#10263c', background_color:'#edf2f6',
        icons:[{src:'/icon.svg',sizes:'any',type:'image/svg+xml',purpose:'any'}]
      });
      if (url.pathname === '/round-notifications') {
        try {
          const result=await scheduledRoundCheck(env);
          return answer(result,200,result.status==='waiting'?{'Retry-After':'0'}:{});
        } catch {
          console.error('Scheduled round notification check failed');
          return answer({status:'retry',error:'שליחת ההתראות לא הושלמה. יש לנסות שוב.'},503,{'Retry-After':'2'});
        }
      }
    }
    if (!unifiedMapping && !url.pathname.startsWith('/api/')) return new Response(null,{status:404});
    const action=url.pathname.slice(unifiedMapping?13:5);
    if(['office','officeDelete','officeNetwork','officeDevice','officeStation','printDevice','officePosition','floorFeature','mappingHistory'].includes(action))
      return answer({error:'המיפוי המפורט הוחלף בכמויות ציוד לפי יחידה.'},410);
    if (scope==='mapping' && !['state','mappingHistory','login','logout','office','officeDelete','officeNetwork','officeDevice','officeStation','printDevice'].includes(action))
      return answer({error:'הפעולה אינה קיימת.'},404);
    if (unifiedMapping && ['login','logout'].includes(action))
      return answer({error:'הפעולה אינה קיימת.'},404);
    if (scope==='warehouse' && ['office','officeDelete','officeNetwork','officeDevice','officeStation','printDevice','officePosition','floorFeature'].includes(action))
      return answer({error:'המיפוי עבר לאתר מיפוי המשלחת.'},404);
    try {
      const db = env.DB;
      const row = await db.prepare('SELECT revision,payload FROM warehouse WHERE id=1').first();
      const state = row ? JSON.parse(row.payload) : {users:[],sessions:[],items:[],moves:[]};
      const bearer = request.headers.get('Authorization')?.match(/^Bearer ([a-f0-9-]{72})$/)?.[1];
      state.scrap ??= [];
      state.weeklyRounds ??= {};
      const admin = state.users.find(u=>u.role==='admin' && u.username==='idan');
      if (admin) admin.username='idan_shitrit';
      for (const username of roster) {
        if (!state.users.length) break;
        const name=roundNames[username];
        const account=rosterAccount(state.users,username);
        if (account) Object.assign(account,{username,name});
        else state.users.push({id:username,username,name,role:'member'});
      }
      const raw = bearer ?? ((scope==='warehouse'||unifiedMapping) ? request.headers.get('Cookie')?.match(/(?:^|; )warehouse_session=([^;]+)/)?.[1] : undefined);
      const tokenHash = raw && await hash(raw);
      const now = Date.now();
      const session = state.sessions.find(s=>s.token===tokenHash && (s.scope??'warehouse')===(unifiedMapping?'warehouse':scope) && s.exp>now);
      const user = session && state.users.find(u=>u.id===session.user);
      if (user?.mustChangePassword && !['logout','changePassword'].includes(action)) {
        if(request.method==='GET' && action==='state')
          return answer({user:{name:user.name,mustChangePassword:true}});
        fail('יש לבחור סיסמה חדשה לפני השימוש במערכת.',403);
      }
      if (scope==='mapping' && request.method==='GET' && action==='mappingHistory') {
        if (!user) fail('יש להתחבר כדי לצפות בהיסטוריית השינויים.',401);
        return answer({entries:state.mappingHistory??[]});
      }
      if (scope==='warehouse' && request.method==='GET' && action==='teamPortrait') {
        if (!user) fail('יש להתחבר כדי לצפות בתמונת הצוות.',401);
        return answer({image:teamPortrait});
      }
      if(scope==='warehouse' && request.method==='GET' && action==='pushDiagnostics'){
        if(!user)fail('יש להתחבר כדי לצפות בזמני ההתראות.',401);
        return answer(roundPushDiagnostics(state,user));
      }
      if(scope==='warehouse' && request.method==='GET' && action==='amazonPurchases'){
        if(!user)fail('יש להתחבר כדי לצפות ברכישות.',401);
        return answer(await amazonPurchasesLoad(env),200,{'Cache-Control':'private,no-store'});
      }
      if (request.method === 'GET' && action==='state') {
        if(scope==='mapping')return answer(user?{user:{id:user.id,name:user.name,role:user.role,username:user.username},equipment:equipmentSnapshot(state)}:{user:null});
        const printerSupplies=user?printerSuppliesSnapshot(state):null;
        return answer(user ? {user:{...publicUser(user),portrait:userPortrait(user)?.image},items:printerWarehouseItems(state,printerSupplies),equipment:equipmentSnapshot(state),procurement:procurementSnapshot(state),printerSupplies,orders:warehouseOrderList(state,printerSupplies),moves:state.moves,scrap:state.scrap,rounds:weeklyRounds(state,now),roundHistory:(state.roundHistory??[]).slice(0,30),pushKey:pushConfig(env)?.publicKey,users:state.users.map(u=>user.role==='admin'?{...publicUser(u),portrait:userPortrait(u)?.image}:{id:u.id,name:u.name,active:!!u.digest})} : {user:null,setup:!row});
      }
      if (request.method !== 'POST' || request.headers.get('Origin') !== (scope==='mapping'&&!unifiedMapping?missionOrigin:url.origin) || !request.headers.get('Content-Type')?.startsWith('application/json')) fail('בקשה לא תקינה.',403);
      const body = await request.json();
      let responseCookie, sessionToken, mappingChange;
      const startSession = async (account, remember=false) => {
        const duration=remember&&!account.mustChangePassword?rememberedExpires:expires;
        const token = crypto.randomUUID()+crypto.randomUUID();
        state.sessions = state.sessions.filter(s=>s.exp>now);
        state.sessions.push({token:await hash(token),scope,user:account.id,exp:now+duration*1000,remember});
        responseCookie = cookie(token,duration);
        sessionToken = token;
      };
      if (action === 'recover') {
        const account = state.users.find(u => u.role === 'admin' && u.username === 'idan_shitrit');
        if (!account || state.usedRecovery === recoveryHash || await hash(clean(body.code,128)) !== recoveryHash) fail('קוד האיפוס אינו תקין או שכבר נעשה בו שימוש.',403);
        const updated = await newUser({...body,name:account.name,username:account.username},'admin');
        account.salt = updated.salt;
        account.digest = updated.digest;
        state.usedRecovery = recoveryHash;
        state.sessions = state.sessions.filter(s => s.user !== account.id);
        await startSession(account);
      } else if (action === 'setup') {
        if (row || await hash(clean(body.code,128)) !== setupHash) fail('קוד ההגדרה אינו תקין או שהמערכת כבר הוגדרה.',403);
        const account = await newUser({...body,name:'עידן שטרית',username:'idan_shitrit'},'admin');
        state.users.push(account);
        await startSession(account);
      } else if (action === 'login') {
        const username=clean(body.username,40).toLowerCase().replace(/\s+/g,'_');
        const canonical = Object.keys(previousUsernames).find(key=>previousUsernames[key]===username) ?? username;
        const account = state.users.find(u=>u.digest && u.username===canonical);
        const supplied = await passwordHash(clean(body.password,128) === body.password ? body.password : String(body.password ?? '').slice(0,128),account?.salt ?? 'warehouse-login');
        if (!account || supplied !== account.digest) fail('שם המשתמש או הסיסמה שגויים.',401);
        await startSession(account,body.remember==='on');
      } else {
        if (!user) fail('יש להתחבר מחדש.',401);
        if(['equipmentUnit','equipmentType','equipmentCount','equipmentTransfer','equipmentScrap'].includes(action)){
          equipmentMutation(state,user,action,body);
        } else if(['purchasePlan','purchaseReceive','purchaseCancel'].includes(action)){
          procurementMutation(state,user,action,body);
        } else if (action === 'logout') {
          state.sessions = state.sessions.filter(s=>s.token!==tokenHash);
          responseCookie = cookie('');
        } else if (action === 'changePassword') {
          if (!user.mustChangePassword) fail('לא נדרש שינוי סיסמה.',400);
          if (body.password!==body.confirmPassword) fail('הסיסמאות אינן תואמות.');
          const updated=await newUser({...user,password:body.password},user.role);
          if (await passwordHash(body.password,user.salt)===user.digest) fail('יש לבחור סיסמה שונה מהסיסמה הזמנית.');
          Object.assign(user,{salt:updated.salt,digest:updated.digest,mustChangePassword:false});
          state.sessions=state.sessions.filter(entry=>entry.user!==user.id);
          await startSession(user,session.remember===true);
        } else if (action === 'temporaryPasswords') {
          if(user.role!=='admin') fail('נדרשת הרשאת מנהל.',403);
          const accounts=state.users.filter(account=>account.id!==user.id&&account.role!=='admin');
          if(!accounts.length) fail('אין חשבונות צוות לאיפוס.');
          for(const account of accounts){
            const updated=await newUser({...account,password:body.password},account.role);
            Object.assign(account,{salt:updated.salt,digest:updated.digest,mustChangePassword:true});
          }
          const resetIds=new Set(accounts.map(account=>account.id));
          state.sessions=state.sessions.filter(entry=>!resetIds.has(entry.user));
        } else if (action === 'user') {
          if (user.role !== 'admin') fail('נדרשת הרשאת מנהל.',403);
          const account = await newUser(body,'member');
          if (state.users.some(u=>u.username===account.username)) fail('שם המשתמש כבר בשימוש.');
          state.users.push(account);
         } else if (action === 'profile') {
          if (user.role !== 'admin') fail('נדרשת הרשאת מנהל.',403);
          const account=state.users.find(u=>u.id===body.user);
          const phone=clean(body.phone,30).replace(/[\s()-]/g,'');
          if (!account || (phone && !/^\+[1-9]\d{7,14}$/.test(phone))) fail('יש להזין מספר בינלאומי, לדוגמה ‎+12125550123.');
          if (body.password) {
            if (account.role==='admin') fail('שינוי סיסמת מנהל זמין ממסך הכניסה.');
            const updated=await newUser({...account,password:body.password},'member');
            account.salt=updated.salt;
            account.digest=updated.digest;
            state.sessions=state.sessions.filter(s=>s.user!==account.id);
          }
          account.phone=phone;
        } else if (action === 'round' || action === 'roundStatus') {
          const round = weeklyRounds(state,now).days.flatMap(day=>day.slots).find(slot=>slot.key===body.key);
          if (!round) fail('יש לבחור פעילות מהשבוע הנוכחי.');
          const saved = state.weeklyRounds[round.key] ??= {};
          if (action === 'round') {
            if (round.status==='done') fail('הפעילות כבר בוצעה.');
            if (Object.hasOwn(body,'expectedUser') && body.expectedUser!==round.user) fail('השיבוץ השתנה. רעננו ובחרו שוב.',409);
            const substitute=state.users.find(u=>u.id===body.user && u.id!==round.user && u.digest);
            if (!substitute) fail('יש לבחור חבר צוות פעיל אחר.');
            (state.roundHistory??=[]).unshift({id:crypto.randomUUID(),key:round.key,type:'assignment',
              previousAssignee:round.name,assignee:substitute.name,before:round.user,after:substitute.id,
              by:user.name,time:new Date(now).toISOString()});
            state.roundHistory=state.roundHistory.slice(0,500);
            saved.user=substitute.id;
            saved.status='pending';
            saved.updated=now;
            saved.updatedBy=user.id;
            saved.updatedByName=user.name;
          } else {
            if (!['done','missed'].includes(body.status)) fail('יש לבחור סטטוס פעילות.');
            if (round.status === 'done' && body.status !== 'done') fail('הפעילות כבר סומנה כבוצעה.');
            if (round.status!==body.status) {
              (state.roundHistory??=[]).unshift({id:crypto.randomUUID(),key:round.key,assignee:round.name,
                before:round.status,after:body.status,by:user.name,time:new Date(now).toISOString()});
              state.roundHistory=state.roundHistory.slice(0,500);
              saved.status=body.status;
              saved.updated=now;
              saved.updatedBy=user.id;
              saved.updatedByName=user.name;
            }
          }
        } else if (action === 'testPush') {
          const broadcast=body.allDevices===true;
          if(broadcast && user.role!=='admin') fail('נדרשת הרשאת מנהל לשליחת בדיקה לכל המכשירים.',403);
          const config=pushConfig(env);
          if (!config) fail('התראות דחיפה עדיין לא זמינות.');
          const subscriptions=(state.pushSubscriptions??[]).filter(entry=>broadcast || entry.user===user.id);
          if(!subscriptions.length) fail(broadcast?'אין מכשירים רשומים להתראות.':'אין מכשיר רשום לחשבון. הפעל התראות במכשיר שתרצה לבדוק.');
          const tag=crypto.randomUUID().replace(/-/g,'');
          const results=await Promise.allSettled(subscriptions.map(sub=>sendPush(config,sub,
            {title:'שחר חדש',body:'זוהי התראת בדיקה מסבב השחרות והלבנות.',tag},tag)));
          const accepted=results.filter(result=>result.status==='fulfilled'&&result.value>=200&&result.value<300).length;
          const expired=results.filter(result=>result.status==='fulfilled'&&[404,410].includes(result.value)).length;
          const failed=results.length-accepted-expired;
          if(broadcast) console.info('Broadcast push test',{total:results.length,accepted,expired,failed});
          if(!accepted && !broadcast){
            const failureLabels={'push-timeout':'תם זמן ההמתנה','push-transport':'אין חיבור לספק',
              'push-signing-key':'מפתח חתימה לא תקין','push-policy':'החיבור נחסם במדיניות הרשת',
              'push-dns':'לא ניתן לאתר את ספק הפוש','push-tls':'חיבור TLS נכשל','push-request':'בקשת הפוש נדחתה לפני שליחה'};
            const statuses=results.map(result=>result.status==='fulfilled'?String(result.value):
              failureLabels[result.reason?.message]??'שגיאת הצפנה או חתימה');
            if(statuses.every(status=>status==='404'||status==='410'))
              fail('רישום המכשיר להתראות פג. הפעילו התראות מחדש במכשיר ובדקו שוב.',410);
            fail('שירות ההתראות לא קיבל את הודעת הבדיקה ('+statuses.join(', ')+').',502);
          }
          const accounts=broadcast?state.users.filter(account=>account.digest).map(account=>{
            const indices=subscriptions.flatMap((sub,index)=>sub.user===account.id?[index]:[]);
            const accepted=indices.filter(index=>{
              const result=results[index];
              return result.status==='fulfilled'&&result.value>=200&&result.value<300;
            }).length;
            return {name:account.name,total:indices.length,accepted};
          }):undefined;
          return answer({accepted,total:subscriptions.length,expired,failed,accounts});
        } else if (action === 'pushSubscription') {
          if (!pushConfig(env)) fail('התראות דחיפה עדיין לא זמינות.');
          const sub = pushSubscription(body.subscription ?? {});
          if (!sub) fail('הדפדפן לא סיפק רישום תקין להתראות.');
          const subscriptions = state.pushSubscriptions ??= [];
          const existing = subscriptions.find(entry=>entry.endpoint===sub.endpoint);
          if (existing?.user===user.id && existing.keys.p256dh===sub.keys.p256dh && existing.keys.auth===sub.keys.auth) return answer({ok:true});
          if (subscriptions.filter(entry=>entry.user===user.id && entry!==existing).length>=10) fail('לחשבון כבר רשומים עשרה מכשירים לקבלת התראות.');
          state.pushSubscriptions = subscriptions.filter(entry=>entry!==existing);
          state.pushSubscriptions.push({...sub,id:crypto.randomUUID(),user:user.id});
        } else if (action==='floorFeature' || action==='officePosition') {
          if (user.role!=='admin') fail('נדרשת הרשאת מנהל לעריכת השרטוט.',403);
          if (!officeFloors.includes(body.floor)) fail('יש לבחור קומה.');
          if (action==='officePosition') {
            const office=(state.offices??[]).find(o=>o.id===body.office && o.floor===body.floor);
            if (!office) fail('המשרד לא נמצא בקומה.',404);
            office.position=mapPosition(body);
          } else {
            const features=state.floorFeatures ??= [];
            const feature=features.find(f=>f.id===body.entry && f.floor===body.floor);
            if (body.entry && !feature) fail('האלמנט לא נמצא בקומה.',404);
            if (body.remove && feature) {
              state.floorFeatures=features.filter(f=>f!==feature);
            } else {
              if (!['wall','hall','stairs','elevator'].includes(body.type)) fail('יש לבחור סוג אלמנט.');
              const fields={floor:body.floor,type:body.type,name:clean(body.name),position:mapPosition(body)};
              if (feature) Object.assign(feature,fields);
              else features.push({id:crypto.randomUUID(),...fields});
            }
          }
        } else if (action==='officeDelete') {
          if (user.role!=='admin') fail('נדרשת הרשאת מנהל למחיקת משרד.',403);
          if (!(state.offices??[]).some(o=>o.id===body.office)) fail('המשרד לא נמצא.',404);
          const office=state.offices.find(o=>o.id===body.office);
          mappingChange={office,operation:'officeDeleted'};
          state.offices=state.offices.filter(o=>o.id!==body.office);
        } else if (action==='printDevice') {
          if (user.role!=='admin') fail('נדרשת הרשאת מנהל לעדכון ציוד הדפסה.',403);
          const office=body.office && (state.offices??[]).find(entry=>entry.id===body.office);
          const central=body.scope==='central';
          if (central ? !officeUnits[body.floor]?.includes(body.unit) : !office)
            fail('המשרד או היחידה לא נמצאו.',404);
          const devices=central?(state.centralPrintDevices??=[]):(office.printDevices??=[]);
          const index=devices.findIndex(entry=>entry.id===body.entry &&
            (!central || (entry.unit===body.unit && entry.floor===body.floor)));
          if ((body.entry || body.remove===true) && index<0) fail('הפריט לא נמצא.',404);
          const previous=devices[index];
          if (body.remove===true) devices.splice(index,1);
          else {
            if (!['printer','scanner'].includes(body.kind) || !['ירוקה','ניהולית'].includes(body.network))
              fail('יש לבחור סוג ציוד ורשת.');
            const model=clean(body.model,100);
            if(model && !printModels.includes(model) && model!==previous?.model)fail('יש לבחור דגם מרשימת הדגמים.');
            if(body.controller!==undefined && !['','yes','no'].includes(body.controller))fail('יש לבחור סימון תקין לבקר הדפסה.');
            const hasController=body.controller===undefined?previous?.hasController??null:body.controller===''?null:body.controller==='yes';
            const device={id:previous?.id??crypto.randomUUID(),kind:body.kind,network:body.network,model,hasController,
              ...(central?{unit:body.unit,floor:body.floor,location:clean(body.location??previous?.location)}:{})};
            if(previous) devices[index]=device;
            else devices.push(device);
          }
          const item=body.remove===true?previous:body;
          mappingChange={office:central?{name:'ציוד מרכזי',unit:body.unit}:office,
            station:(item.kind==='printer'?'מדפסת':'סורק')+' · '+item.network,
            operation:body.remove===true?'printDeleted':previous?'printEdited':'printAdded'};
        } else if (action==='officeStation') {
          if (user.role!=='admin') fail('נדרשת הרשאת מנהל לעדכון עמדות.',403);
          const office=(state.offices??[]).find(o=>o.id===body.office);
          if (!office) fail('המשרד לא נמצא.',404);
          const stations=stationList(office);
          office.stations=stations;
          office.stationNetworksMigrated=true;
          const station=stations.find(s=>s.id===body.entry);
          if (body.entry && !station) fail('העמדה לא נמצאה.',404);
          if (body.remove === true) {
            if (!station) fail('העמדה לא נמצאה.',404);
            office.stations=stations.filter(s=>s!==station);
            mappingChange={office,station:station.name,operation:'stationDeleted'};
          } else {
            const name=clean(body.name);
            if (!name) fail('יש להזין שם משתמש.');
            if (stations.some(s=>s!==station && s.name===name)) fail('שם המשתמש כבר רשום במשרד.');
            const networks=officeNetworkTypes.flatMap(type=>{
              const network=Array.isArray(body.networks) && body.networks.find(n=>n?.type===type);
              if (!network) return [];
              const previous=station?.networks?.find(n=>n.type===type);
              const count=countedNetworks.has(type)?network.count??previous?.count??1:undefined;
              if(count!==undefined&&(!Number.isSafeInteger(count)||count<1))
                fail('כמות חיבורי הרשת צריכה להיות מספר שלם וחיובי.');
              if (typeof network.computerName==='string') {
                const computerName=clean(network.computerName);
                const legacyComputers=previous?.legacyComputers ?? (previous?.computers ?? []).slice(1);
                return [{type,count,computerName,legacyComputers,mac:clean(network.mac,32),
                  camera:network.camera===true,speaker:network.speaker===true,notes:clean(network.notes,500)}];
              }
              if (previous && 'computerName' in previous) return [previous];
              const computers=[...new Set(clean(network.computers,2000).split(/\r?\n/).map(n=>clean(n)).filter(Boolean))];
              return [{type,count,computers,notes:clean(network.notes,500)}];
            });
            const requestedDevices=(office.devices??[]).filter(d=>Array.isArray(body.deviceIds) && body.deviceIds.includes(d.id));
            if (stations.some(s=>s!==station && requestedDevices.some(d=>(s.deviceIds??[]).includes(d.id)))) {
              fail('אחד הפריטים כבר משויך לעמדה אחרת.');
            }
            let screenCount=body.screenCount===undefined ? station?.screenCount ?? null :
              body.screenCount==='' ? null : Number(body.screenCount);
            if (screenCount!==null && (!Number.isSafeInteger(screenCount) || screenCount<0))
              fail('כמות מסכים צריכה להיות מספר שלם שאינו שלילי.');
            let screenType=clean(body.screenType ?? station?.screenType);
            let screenModelCounts=station?.screenModelCounts;
            if (body.screenModelCounts!==undefined) {
              if(!Array.isArray(body.screenModelCounts)||body.screenModelCounts.length>20)
                fail('רשימת דגמי המסכים אינה תקינה.');
              const models=new Set();
              screenModelCounts=body.screenModelCounts.map(entry=>{
                const model=clean(entry?.model), count=entry?.count;
                if(!model||models.has(model)||!Number.isSafeInteger(count)||count<1||count>1000)
                  fail('יש לבחור דגם וכמות שלמה בין 1 ל־1000.');
                models.add(model);
                return {model,count};
              });
              screenCount=screenModelCounts.length?screenModelCounts.reduce((sum,entry)=>sum+entry.count,0):null;
              screenType=screenModelCounts.map(entry=>entry.model).join(', ');
            } else if (body.screenType!==undefined||body.screenCount!==undefined) {
              screenModelCounts=undefined;
            }
            const hasKvm=body.hasKvm===undefined ? station?.hasKvm : body.hasKvm===true;
            const kvmType=hasKvm ? canonicalKvmType(clean(body.kvmType ?? station?.kvmType)) : '';
            if(body.kvmType && hasKvm && !['מאובטח','לא מאובטח'].includes(kvmType)) fail('יש לבחור סוג KVM תקין.');
            const iptlPhone=body.iptlPhone ?? body.officePhone ?? station?.iptlPhone;
            const missionPhone=body.defensePhone===true || (body.missionPhone ?? station?.missionPhone)===true;
            const fields={name,networks,iptlPhone:iptlPhone===true,missionPhone,deviceIds:requestedDevices.map(d=>d.id),
              camera:body.camera===true,speaker:body.speaker===true,screenType,screenCount,screenModelCounts,hasKvm,kvmType,
              missionPhoneNumber:missionPhone?clean(body.missionPhoneNumber ?? station?.missionPhoneNumber,40):'',
              notes:clean(body.notes,500)};
            if (station) Object.assign(station,fields);
            else stations.push({id:crypto.randomUUID(),...fields});
            mappingChange={office,station:name,operation:station?'stationEdited':'stationAdded'};
          }
        } else if (['office','officeNetwork','officeDevice'].includes(action)) {
          if (user.role!=='admin') fail('נדרשת הרשאת מנהל לעדכון מיפוי המשרדים.',403);
          const offices=state.offices ??= [];
          let office=offices.find(o=>o.id===body.office);
          const isNetwork=action==='officeNetwork';
          const name=clean(isNetwork?body.type:body.name);
          if (isNetwork && !officeNetworkTypes.includes(name)) fail('יש לבחור סוג רשת.');
          const notes=clean(body.notes,500);
          if (!name) fail('יש להזין שם.');
          if (action==='office') {
            if (body.office && !office) fail('המשרד לא נמצא.',404);
            const siteLocation=office?.siteLocation ?? (office ? 'nyc' : body.siteLocation ?? 'nyc');
            if (!['nyc','washington'].includes(siteLocation)) fail('יש לבחור מיקום.');
            const location=body.location===undefined ? (office?.location??'') : clean(body.location);
            const floor=siteLocation==='washington'?'':body.floor ?? office?.floor ?? '';
            if (floor && !officeFloors.includes(floor)) fail('יש לבחור קומה 10, 11 או 12.');
            const position=floor ? (body.x===undefined ? office?.position : mapPosition(body)) : undefined;
            const unit=siteLocation==='washington'?'':body.unit ?? (floor===office?.floor ? office.unit : '') ?? '';
            if (unit && !officeUnits[floor]?.includes(unit)) fail('יש לבחור יחידה ששייכת לקומה.');
            const duplicate=offices.find(o=>o!==office && o.name===name && o.location===location &&
              (o.siteLocation??'nyc')===siteLocation && (o.floor??'')===floor && (o.unit??'')===unit);
            if(duplicate && duplicate.recordKind==='print-location' && !body.office)office=duplicate;
            else if(duplicate)fail('משרד עם אותו שם ומיקום כבר קיים ביחידה הזאת.');
            const recordKind=body.recordKind??'office';
            if(!['office','print-location'].includes(recordKind))fail('יש לבחור סיווג תקין.');
            if(recordKind==='print-location'){
              if(siteLocation!=='nyc'||!officeUnits[floor]?.includes(unit))fail('יש לשייך את מיקום ההדפסה ליחידה.');
              if(!office || stationList(office).length || (office.devices??[]).length || (office.networks??[]).length)
                fail('אפשר להסב למיקום משותף רק משרד ללא עמדות וציוד מחשוב.');
              const ids=(office.printDevices??[]).map(device=>device.id).sort();
              if(!Array.isArray(body.expectedPrintIds)||JSON.stringify([...body.expectedPrintIds].sort())!==JSON.stringify(ids))
                fail('רשימת המדפסות השתנתה. רעננו ובדקו שוב.',409);
              const central=state.centralPrintDevices??=[];
              if(ids.some(id=>central.some(device=>device.id===id)))fail('קיים שיוך כפול של ציוד הדפסה. יש לבדוק אותו לפני העברה.',409);
              for(const device of office.printDevices??[])central.push({...device,unit,floor,location:name});
              office.printDevices=[];
            }
            if (office) Object.assign(office,{name,location,notes,floor,unit,position,siteLocation,recordKind});
            else offices.push({id:crypto.randomUUID(),name,location,notes,floor,unit,position,siteLocation,recordKind,networks:[],devices:[]});
            mappingChange={office:office??offices.at(-1),operation:recordKind==='print-location'?'officeLocationConverted':office?'officeEdited':'officeAdded'};
          } else {
            if (!office) fail('המשרד לא נמצא.',404);
            const network=action==='officeNetwork';
            const entries=network?office.networks:office.devices;
            const entry=entries.find(e=>e.id===body.entry);
            if (body.entry && !entry) fail('הרשומה לא נמצאה.',404);
            const type=clean(body.type);
            if (!type) fail('יש להזין סוג.');
            const networkId=clean(body.network,40);
            if (!network && networkId && !office.networks.some(n=>n.id===networkId)) fail('יש לבחור רשת של המשרד.');
            const computers=network ? [...new Set(clean(body.computers,2000).split(/\r?\n/).map(n=>clean(n,100)).filter(Boolean))] : [];
            const fields=network ? {name,type,notes,computers} : {name,type,notes,network:networkId,
              model:clean(body.model),serial:clean(body.serial),asset:clean(body.asset),
              location:clean(body.location),status:clean(body.status)};
            if (entry) Object.assign(entry,fields);
            else entries.push({id:crypto.randomUUID(),...fields});
          }
        } else if (action === 'deleteItem') {
          const item=state.items.find(entry=>entry.id===body.item);
          if (!item) fail('הפריט לא נמצא במלאי.',404);
          state.items=state.items.filter(entry=>entry!==item);
          state.moves.unshift({id:crypto.randomUUID(),item:item.name,serial:item.serial,person:user.name,
            type:'מחיקה מהמלאי',before:item.count??item.stock,after:'נמחק',by:user.name,time:new Date(now).toISOString()});
        } else if (action === 'scrap' || action === 'scrapManual') {
          const id=clean(body.id,64);
          if (!id) fail('חסר מזהה גריטה.');
          if (state.scrap.some(entry=>entry.id===id)) return answer({ok:true});
          const manual=action==='scrapManual';
          const item=manual?{name:clean(body.name),serial:clean(body.serial)}:state.items.find(entry=>entry.id===body.item);
          if(!item?.name) fail(manual?'יש להזין שם פריט.':'הפריט לא נמצא במלאי.');
          const uncounted=item.kind==='supply';
          const quantity=uncounted&&(!body.quantity)?null:Number(body.quantity);
          if (quantity!==null&&(!Number.isSafeInteger(quantity)||quantity<1||quantity>100000))
            fail('יש להזין כמות תקינה.');
          const before=manual?'רישום ישיר':item.count??item.stock;
          if (item.kind==='asset') {
            if(quantity>item.count)fail('הכמות חורגת מהמלאי הזמין.');
            item.count-=quantity;
          } else if (uncounted) {
            if (!stockStates.includes(body.stock)) fail('יש לבחור מצב אספקה לאחר ההעברה לגריטה.');
            item.stock=body.stock;
          }
          const note=clean(body.note,300), time=new Date(now).toISOString();
          state.scrap.unshift({id,item:item.name,serial:item.serial,quantity,note,time,by:user.name,status:'ממתין לגריטה'});
          state.moves.unshift({id,item:item.name,serial:item.serial,person:user.name,type:manual?'רישום ישיר לגריטה':'העברה לגריטה',
            quantity,before,after:manual?'ממתין לגריטה':item.count??item.stock,note,by:user.name,time});
        } else if (action === 'scrapDone') {
          const entry=state.scrap.find(e=>e.id===body.id);
          if (!entry) fail('הפריט לא נמצא ברשימת הגריטה.');
          if (entry.status==='נגרט') return answer({ok:true});
          entry.status='נגרט';
          entry.completed=new Date(now).toISOString();
          entry.completedBy=user.name;
          state.moves.unshift({id:crypto.randomUUID(),item:entry.item,serial:entry.serial,person:user.name,type:'גריטה הושלמה',quantity:entry.quantity,before:'ממתין לגריטה',after:'נגרט',note:entry.note,by:user.name,time:entry.completed});
        } else if (action === 'printerSuppliesConfigure') {
          if(user.role!=='admin')fail('נדרשת הרשאת מנהל להגדרת הקטלוג.',403);
          configurePrinterSupplies(state,user.name,now);
        } else if (action === 'printerSupplyMinimum') {
          const supply=printerSupplyByKey.get(body.key);
          if(!supply||!printerManagedSupply(supply))fail('סוג הציוד לא נמצא.',404);
          if(!['auto','manual'].includes(body.mode))fail('יש לבחור שיטת חישוב.');
          const policies=state.printerSupplyPolicies??={};
          const before=policies[supply.key]??{mode:'auto'};
          if(JSON.stringify(body.expectedPolicy)!==JSON.stringify(before))fail('סף המינימום השתנה. רעננו ונסו שוב.',409);
          const minimum=warehouseReorderAt(body.minimum);
          if(body.mode==='manual'&&minimum===null)fail('יש להזין מינימום.');
          const after=body.mode==='auto'?{mode:'auto'}:{mode:'manual',minimum};
          if(JSON.stringify(before)!==JSON.stringify(after)){
            policies[supply.key]=after;
            state.moves.unshift({id:crypto.randomUUID(),item:supply.name,person:user.name,type:'עדכון מינימום מדפסות',
              before:before.mode==='auto'?'אוטומטי':before.minimum,after:after.mode==='auto'?'אוטומטי':after.minimum,
              by:user.name,time:new Date(now).toISOString()});
          }
        } else if (action === 'orderQuantity') {
          const entry=warehouseOrderList(state).find(entry=>entry.key===body.item&&entry.canEditQuantity);
          if(!entry)fail('הפריט אינו ממתין לקביעת כמות להזמנה.',404);
          if(body.expectedQuantity!==entry.expectedQuantity)fail('הכמות להזמנה השתנתה. רעננו ונסו שוב.',409);
          const quantity=Number(body.quantity);
          if(!Number.isSafeInteger(quantity)||quantity<1||quantity>100000)fail('יש להזין כמות להזמנה בין 1 ל־100000.');
          if(quantity!==entry.expectedQuantity){
            (state.orderQuantities??={})[entry.key]=quantity;
            state.moves.unshift({id:crypto.randomUUID(),item:entry.name,person:user.name,type:'עדכון כמות להזמנה',
              before:entry.expectedQuantity??'לא נקבעה',after:quantity,by:user.name,time:new Date(now).toISOString()});
          }
        } else if (action === 'item') {
          const name = clean(body.name), serial = clean(body.serial);
          const locations=warehouseLocations(body.locations??body.location);
          const location=locations.join(', ');
          const kind = body.kind;
          if (!name || !['supply','asset'].includes(kind)) fail('יש לבחור סוג ולהזין שם פריט.');
          if (state.items.some(i=>i.name===name && i.serial===serial)) fail('כבר קיים פריט בשם ובמספר הסידורי הזה.');
          const count = Number(body.count);
          if (kind==='asset' && (!Number.isSafeInteger(count) || count<0 || count>100000 || (serial && count>1))) fail('הכמות אינה תקינה. פריט עם מספר סידורי מנוהל כיחידה אחת.');
          if (kind==='supply' && !stockStates.includes(body.stock)) fail('יש לבחור מצב אספקה.');
          const reorderAt=kind==='asset'?warehouseReorderAt(body.reorderAt):null;
          state.items.push({id:crypto.randomUUID(),name,location,locations,kind,serial:kind==='asset'?serial:'',count:kind==='asset'?count:null,stock:kind==='supply'?body.stock:null,reorderAt});
        } else if (action === 'itemCount') {
          const item=state.items.find(entry=>entry.id===body.item && entry.kind==='asset');
          if(!item)fail('הפריט לא נמצא במלאי הכמותי.',404);
          const count=Number(body.count);
          if(!Number.isSafeInteger(count)||count<0||count>100000||(item.serial&&count>1))
            fail('יש להזין כמות תקינה. פריט עם מספר סידורי מנוהל כיחידה אחת.');
          if(body.expectedCount!==item.count)fail('הכמות השתנתה מאז פתיחת הטופס. רעננו ונסו שוב.',409);
          const editsThreshold=Object.hasOwn(body,'reorderAt');
          const reorderAt=editsThreshold?warehouseReorderAt(body.reorderAt):item.reorderAt??null;
          if(editsThreshold && body.expectedReorderAt!==(item.reorderAt??null))
            fail('סף החידוש השתנה מאז פתיחת הטופס. רעננו ונסו שוב.',409);
          if(count!==item.count){
            state.moves.unshift({id:crypto.randomUUID(),item:item.name,serial:item.serial,person:user.name,
              type:'ספירת מלאי',quantity:Math.abs(count-item.count),before:item.count,after:count,
              by:user.name,time:new Date(now).toISOString()});
            item.count=count;
          }
          if(reorderAt!==(item.reorderAt??null)){
            state.moves.unshift({id:crypto.randomUUID(),item:item.name,serial:item.serial,person:user.name,
              type:'עדכון סף חידוש',before:item.reorderAt??'ללא סף',after:reorderAt??'ללא סף',
              by:user.name,time:new Date(now).toISOString()});
          }
          item.reorderAt=reorderAt;
        } else if (action === 'itemLocations') {
          const item=state.items.find(entry=>entry.id===body.item);
          if(!item)fail('הפריט לא נמצא במלאי.',404);
          const locations=warehouseLocations(body.locations??body.location);
          const location=locations.join(', ');
          if(location!==item.location){
            state.moves.unshift({id:crypto.randomUUID(),item:item.name,serial:item.serial,person:user.name,
              type:'עדכון מיקומים',before:item.location??'',after:location,by:user.name,time:new Date(now).toISOString()});
          }
          Object.assign(item,{locations,location});
        } else if (action === 'move') {
          const item = state.items.find(i=>i.id===body.item);
          const person = clean(body.person), type = body.type, note = clean(body.note,300);
          if (!item || !person || !movementTypes.includes(type)) fail('יש לבחור פריט, סוג תנועה ולמלא שם מלא.');
          const id = clean(body.id,64);
          if (!id) fail('חסר מזהה תנועה.');
          if (state.moves.some(m=>m.id===id)) return answer({ok:true});
          let quantity = null, before = item.stock, after = item.stock;
          if (item.kind === 'asset') {
            quantity = Number(body.quantity);
            if (type==='עדכון אספקה' || !Number.isSafeInteger(quantity) || quantity<1 || quantity>100000) fail('יש להזין כמות תקינה.');
            before = item.count;
            after = before + (type==='הוצאה'?-quantity:quantity);
            if (after<0 || after>100000 || (item.serial && after>1)) fail('התנועה חורגת מהכמות המותרת לפריט.');
            item.count = after;
          } else {
            after = body.stock;
            if (!stockStates.includes(after)) fail('יש לבחור מצב אספקה לאחר התנועה.');
            item.stock = after;
          }
          state.moves.unshift({id,item:item.name,serial:item.serial,person,type,quantity,before,after,note,by:user.name,time:new Date(now).toISOString()});
        } else fail('הפעולה אינה קיימת.',404);
      }
      if (mappingChange) {
        const {office,station,operation}=mappingChange;
        (state.mappingHistory??=[]).unshift({time:new Date(now).toISOString(),by:user.name,
          operation,office:office.name,station,unit:office.unit,siteLocation:office.siteLocation??'nyc'});
      }
      const result = row
        ? await db.prepare('UPDATE warehouse SET payload=?,revision=revision+1 WHERE id=1 AND revision=?').bind(JSON.stringify(state),row.revision).run()
        : await db.prepare('INSERT OR IGNORE INTO warehouse VALUES (1,0,?)').bind(JSON.stringify(state)).run();
      if (!result.meta.changes) fail('המלאי עודכן במקביל. אפשר ללחוץ שוב כדי לנסות מחדש.',409);
      if (['round','roundStatus','pushSubscription'].includes(action)) context.waitUntil(notifyRounds(env).catch(() => console.error('Round notification update failed')));
      return answer({ok:true, ...(sessionToken ? {sessionToken} : {})},200,responseCookie?{'Set-Cookie':responseCookie}:{});
    } catch (error) {
      if (!error.status) console.error(error.message);
      return answer({error:error.status?error.message:'אירעה שגיאה. נסו שוב.'},error.status??500);
    }
  }
};
