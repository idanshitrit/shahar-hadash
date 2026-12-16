import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import worker from '../dist/server/index.js';
import {equipmentFixture,EquipmentDatabase} from './equipment-fixture.mjs';

const early=Date.parse('2026-12-07T13:00:00Z'); // Monday 08:00, New York.
async function fixture(actor='shay_shindelhaim'){
 const state=equipmentFixture(),token=crypto.randomUUID()+crypto.randomUUID();
 state.users=[
  ['idan_shitrit','עידן שטרית','admin'],['idan_tsur','עידן צור','member'],
  ['shay_shindelhaim','שיי שינדלהיים','member'],['yossi_antar','יוסי ענטר','member']
 ].map(([id,name,role])=>({id,username:id,name,role,digest:'active-fixture'}));
 state.users.push({id:'inactive',username:'inactive',name:'Inactive',role:'member'});
 const digest=Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))).toString('hex');
 state.sessions=[{token:digest,user:actor,scope:'warehouse',exp:Date.now()+86400000}];
 const db=new EquipmentDatabase(state),origin='https://rounds.test';
 const request=async(action,data)=>{
  const background=[];
  const response=await worker.fetch(new Request(origin+'/api/'+action,{
   method:data?'POST':'GET',headers:{Origin:origin,Authorization:'Bearer '+token,...(data?{'Content-Type':'application/json'}:{})},
   ...(data?{body:JSON.stringify(data)}:{})
  }),{DB:db,ROUND_PUSH:'{}'},{waitUntil(promise){background.push(promise);}});
  await Promise.all(background);
  return {status:response.status,data:await response.json()};
 };
 return {db,request};
}
test('any team member can mark another person done before the scheduled hour and on a later day in the current week',async t=>{
 t.mock.method(Date,'now',()=>early);
 const {db,request}=await fixture(),before=structuredClone(db.state.items);
 const rounds=(await request('state')).data.rounds,slot=rounds.days[0].slots[0];
 assert.equal(slot.started,false);assert.equal(slot.user,'idan_tsur');
 assert.equal((await request('roundStatus',{key:slot.key,status:'done'})).status,200);
 const friday=rounds.days[4].slots[0];assert.equal(friday.started,false);
 assert.equal((await request('roundStatus',{key:friday.key,status:'done'})).status,200);
 assert.equal(db.state.weeklyRounds[slot.key].status,'done');
 assert.equal(db.state.weeklyRounds[slot.key].updatedBy,'shay_shindelhaim');
 assert.equal(db.state.roundHistory.at(-1).time,new Date(early).toISOString());
 assert.deepEqual(db.state.items,before);
 const historyCount=db.state.roundHistory.length;
 assert.equal((await request('roundStatus',{key:slot.key,status:'done'})).status,200);
 assert.equal(db.state.roundHistory.length,historyCount);
});
test('late and overnight completion remains available; a completed round retains its completion history',async t=>{
 t.mock.method(Date,'now',()=>Date.parse('2026-12-08T08:30:00Z')); // Tuesday 03:30, New York.
 const {db,request}=await fixture();const slot=(await request('state')).data.rounds.days[0].slots[0];
 assert.equal(slot.started,true);assert.equal(slot.overdue,true);
 assert.equal((await request('roundStatus',{key:slot.key,status:'missed'})).status,200);
 assert.equal((await request('roundStatus',{key:slot.key,status:'done'})).status,200);
 assert.equal((await request('roundStatus',{key:slot.key,status:'missed'})).status,400);
 assert.equal(db.state.roundHistory.length,2);
 assert.equal(db.state.weeklyRounds[slot.key].status,'done');
});
test('members can take another person’s round themselves, assign another member, and replace their own assignment',async t=>{
 t.mock.method(Date,'now',()=>early);
 const {db,request}=await fixture();const slot=(await request('state')).data.rounds.days[0].slots[0];
 assert.equal((await request('round',{key:slot.key,user:'shay_shindelhaim',expectedUser:'idan_tsur'})).status,200);
 assert.equal(db.state.weeklyRounds[slot.key].user,'shay_shindelhaim');
 assert.equal(db.state.weeklyRounds[slot.key].updatedByName,'שיי שינדלהיים');
 assert.equal(db.state.roundHistory[0].type,'assignment');
 assert.equal(db.state.roundHistory[0].previousAssignee,'עידן צור');
 assert.equal((await request('round',{key:slot.key,user:'yossi_antar',expectedUser:'shay_shindelhaim'})).status,200);
 const another=(await request('state')).data.rounds.days[0].slots[1];
 assert.equal(another.user,'idan_shitrit');
 assert.equal((await request('round',{key:another.key,user:'idan_tsur',expectedUser:'idan_shitrit'})).status,200);
 assert.equal(db.state.weeklyRounds[another.key].user,'idan_tsur');
 assert.equal(db.state.roundHistory.length,3);
 assert.ok(db.state.roundHistory.every(entry=>entry.by==='שיי שינדלהיים'));
 assert.equal(db.state.users.find(user=>user.id==='shay_shindelhaim').role,'member');
});
test('assignment edits reject stale screens, inactive users, unchanged assignees, completed rounds and invalid keys',async t=>{
 t.mock.method(Date,'now',()=>early);
 const {db,request}=await fixture();const key=(await request('state')).data.rounds.days[0].slots[0].key;
 for(const body of [
  {key,user:'inactive'}, {key,user:'missing'}, {key,user:'idan_tsur'},
  {key:'1900-01-01 11:30',user:'yossi_antar'}
 ])assert.equal((await request('round',body)).status,400);
 assert.equal((await request('round',{key,user:'yossi_antar',expectedUser:'wrong'})).status,409);
 assert.equal(db.state.roundHistory,undefined);
 assert.equal((await request('roundStatus',{key,status:'done'})).status,200);
 assert.equal((await request('round',{key,user:'yossi_antar'})).status,400);
 assert.equal((await request('roundStatus',{key:'1900-01-01 11:30',status:'done'})).status,400);
});
test('login and database conflict protections still apply to team actions',async t=>{
 t.mock.method(Date,'now',()=>early);
 const {db,request}=await fixture();const key=(await request('state')).data.rounds.days[0].slots[0].key;
 db.conflict=true;assert.equal((await request('roundStatus',{key,status:'done'})).status,409);
 assert.equal(db.state.weeklyRounds[key],undefined);db.conflict=false;
 db.state.sessions=[];
 assert.equal((await request('round',{key,user:'yossi_antar'})).status,401);
 assert.equal((await request('roundStatus',{key,status:'done'})).status,401);
});
test('a member sees enabled early completion and replacement buttons for all pending rounds; assignment history is labelled correctly',async t=>{
 t.mock.method(Date,'now',()=>early);
 const {request}=await fixture(),state=(await request('state')).data;
 const html=await readFile(new URL('../index.html',import.meta.url),'utf8');
 const start=html.indexOf('function renderRounds(panel){'),end=html.indexOf('async function enablePush',start);
 const panel={innerHTML:'',querySelectorAll(){return [];}};
 const scope={state,view:'rounds',Date,esc:value=>String(value??''),shortDate:value=>value,
  table:(labels,rows)=>rows.join(''),$:()=>null,panel};
 const roundsView=await readFile(new URL('../rounds-view.js',import.meta.url),'utf8');
 vm.runInNewContext(roundsView+'\n'+html.slice(start,end)+'\nrenderRounds(panel);',scope);
 const buttons=[...panel.innerHTML.matchAll(/<button[^>]*data-status="done"[^>]*>/g)].map(match=>match[0]);
 assert.equal(buttons.length,2);assert.ok(buttons.every(button=>!button.includes('disabled')));
 assert.equal([...panel.innerHTML.matchAll(/data-round="/g)].length,2);
 assert.ok(panel.innerHTML.includes('aria-current="date"'));
 let allSlots=0;
 for(const day of state.rounds.days){scope.targetDate=day.date;vm.runInNewContext('roundDayChoice.date=targetDate;renderRounds(panel);',scope);allSlots+=[...panel.innerHTML.matchAll(/data-status="done"/g)].length;}
 assert.equal(allSlots,9);
 assert.ok(!panel.innerHTML.includes('אפשר לסמן החל'));
 state.roundHistory=[{type:'assignment',key:state.rounds.days[0].slots[0].key,previousAssignee:'Previous',assignee:'Next',by:'Actor',time:new Date(early).toISOString()}];
 vm.runInNewContext('renderRounds(panel);',scope);
 assert.ok(panel.innerHTML.includes('החלפה במקום Previous'));assert.ok(!panel.innerHTML.includes('<td>לא בוצע</td>'));
});
