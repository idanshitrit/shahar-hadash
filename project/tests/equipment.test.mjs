import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import worker from '../dist/server/index.js';
import {equipmentFixture,EquipmentDatabase} from './equipment-fixture.mjs';
async function fixture(role='admin'){
 const state=equipmentFixture(),token=crypto.randomUUID()+crypto.randomUUID();
 const digest=Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))).toString('hex');
 state.users=[{id:'operator',name:'Operator',username:'operator',role,digest:'fixture'}];state.sessions=[{token:digest,user:'operator',scope:'warehouse',exp:Date.now()+3600000}];
 const db=new EquipmentDatabase(state),origin='https://equipment.test';
 const request=async(action,data,extra={})=>{const path=extra.path??'/api/'+action;const response=await worker.fetch(new Request(origin+path,{method:data?'POST':'GET',headers:{Origin:origin,Authorization:'Bearer '+token,...(data?{'Content-Type':'application/json'}:{}),...extra.headers},...(data?{body:JSON.stringify(data)}:{})}),{DB:db},{waitUntil(){}});return {status:response.status,data:await response.json()};};
 return {db,request,origin};
}
const typeFor=(state,kind,model='',network='')=>state.equipment.catalog.find(type=>type.kind===kind&&type.model===model&&type.network===network);
const unitFor=(state,label)=>state.equipment.units.find(unit=>unit.label===label);
test('legacy station and printer data becomes unit totals; no detailed mapping leaves either API',async()=>{
 const {db,request}=await fixture(),before=JSON.stringify(db.state);
 const {status,data}=await request('state');assert.equal(status,200);
 assert.equal(JSON.stringify(db.state),before);
 const output=JSON.stringify(data);assert.ok(!output.includes('SECRET_'));
 for(const key of ['offices','centralPrintDevices','officeUnits','mappingHistory'])assert.equal(data[key],undefined);
 const unit=unitFor(data,'מש״ן 15');
 assert.equal(unit.counts[typeFor(data,'computer','','השחרה').id],2);
 assert.equal(unit.counts[typeFor(data,'screen','HP E273Q').id],2);
 assert.equal(unit.counts[typeFor(data,'camera').id],2);
 assert.equal(unit.counts[typeFor(data,'speaker').id],2);
 assert.equal(unit.counts[typeFor(data,'kvm','מאובטח').id],1);
 assert.equal(data.printerSupplies.printerCount,3);
 const legacy=await request('state',undefined,{path:'/mapping/api/state'});
 assert.equal(legacy.status,200);assert.ok(legacy.data.equipment);assert.ok(!JSON.stringify(legacy.data).includes('SECRET_'));
 for(const action of ['office','officeStation','officeNetwork','officeDevice','printDevice','officeDelete','officePosition','floorFeature','mappingHistory']){
  assert.equal((await request(action,{}, {path:'/mapping/api/'+action})).status,410);
 }
 assert.equal(JSON.stringify(db.state),before);
 const labels=data.equipment.units.map(unit=>unit.label);
 assert.ok(labels.indexOf('מש״ן 2')<labels.indexOf('מש״ן 15'));assert.ok(labels.indexOf('מש״ן 15')<labels.indexOf('לשכה'));
});
test('shared equipment types combine warehouse records and deployment; qualitative stock remains uncounted',async()=>{
 const {request}=await fixture(),{data}=await request('state');
 const kvm=typeFor(data,'kvm','מאובטח');assert.equal(kvm.warehouse,6);assert.equal(kvm.deployed,1);assert.equal(kvm.total,7);
 const mice=data.equipment.catalog.find(type=>type.records.some(record=>record.id==='mice'));assert.equal(mice.warehouse,null);assert.equal(mice.total,null);
 assert.equal(data.equipment.summary.warehouseCounted,62);
});
test('transfers update both ledgers once, reject stale and excessive quantities, and preserve old detailed data',async()=>{
 const {db,request}=await fixture('member');let {data}=await request('state');const unit=unitFor(data,'מש״ן 15'),type=typeFor(data,'kvm','מאובטח'),legacy=structuredClone(db.state.offices);
 const body={id:'transfer-1',unit:unit.id,typeId:type.id,item:'kvm',direction:'out',quantity:2,expectedWarehouse:6,expectedDeployed:1};
 assert.equal((await request('equipmentTransfer',body)).status,200);
 assert.equal(db.state.items.find(item=>item.id==='kvm').count,4);
 assert.equal(db.state.equipmentLedger.units.find(row=>row.id===unit.id).counts[type.id],3);
 assert.equal((await request('equipmentTransfer',body)).status,200);assert.equal(db.state.moves.length,1);
 assert.equal((await request('equipmentTransfer',{...body,id:'stale'})).status,409);
 assert.equal((await request('equipmentTransfer',{...body,id:'large',quantity:5,expectedWarehouse:4,expectedDeployed:3})).status,400);
 assert.equal((await request('equipmentTransfer',{...body,id:'return',direction:'return',quantity:1,expectedWarehouse:4,expectedDeployed:3})).status,200);
 assert.equal(db.state.items.find(item=>item.id==='kvm').count,5);assert.deepEqual(db.state.offices,legacy);
 data=(await request('state')).data;assert.equal(typeFor(data,'kvm','מאובטח').total,7);assert.ok(!JSON.stringify(data).includes('SECRET_'));
});
test('unit recount changes printer fleet and minima without changing warehouse stock or resurrecting old mapping',async()=>{
 const {db,request}=await fixture();let {data}=await request('state');const unit=unitFor(data,'מש״ן 15'),printer=typeFor(data,'printer','M610','ירוקה');
 const items=structuredClone(db.state.items);
 assert.equal((await request('equipmentCount',{unit:unit.id,typeId:printer.id,count:12,expectedCount:1})).status,200);
 data=(await request('state')).data;assert.equal(data.printerSupplies.printerCount,14);
 assert.equal(data.printerSupplies.groups.find(group=>group.id==='hp-m610').supplies.find(row=>row.key==='hp147-black').minimum,4);
 assert.deepEqual(db.state.items,items);
 assert.equal((await request('equipmentCount',{unit:unit.id,typeId:printer.id,count:5,expectedCount:1})).status,409);
});
test('unit scrap decreases deployment only, creates pending scrap and does not double apply',async()=>{
 const {db,request}=await fixture();const {data}=await request('state'),unit=unitFor(data,'מש״ן 15'),type=typeFor(data,'screen','HP E273Q');
 const body={id:'scrap1',unit:unit.id,typeId:type.id,quantity:1,expectedDeployed:2};
 assert.equal((await request('equipmentScrap',body)).status,200);assert.equal((await request('equipmentScrap',body)).status,200);
 assert.equal(db.state.scrap.length,1);assert.equal(db.state.scrap[0].unit,'מש״ן 15');assert.equal(db.state.scrap[0].status,'ממתין לגריטה');
 assert.equal((await request('equipmentScrap',{...body,id:'excess',quantity:2,expectedDeployed:1})).status,400);
});
test('procurement planning never changes stock; partial receiving changes only the selected warehouse record and is idempotent',async()=>{
 const {db,request}=await fixture('member');const {data}=await request('state');const order=data.orders.find(order=>order.key==='printer:hp147-black');
 // Raise a manual minimum to make a genuine shortage for this small fleet.
 assert.equal((await request('printerSupplyMinimum',{key:'hp147-black',mode:'manual',minimum:4,expectedPolicy:{mode:'auto'}})).status,200);
 assert.equal((await request('purchasePlan',{key:'printer:hp147-black',quantity:3,expectedQuantity:3})).status,200);
 assert.equal(db.state.items.find(item=>item.id==='147').count,1);const purchase=db.state.procurement[0];assert.equal(purchase.status,'ordered');
 assert.equal((await request('purchasePlan',{key:purchase.key,quantity:3,expectedQuantity:3})).status,400);
 const receive={id:'receive-1',request:purchase.id,item:'147',quantity:2,expectedWarehouse:1};
 assert.equal((await request('purchaseReceive',receive)).status,200);assert.equal((await request('purchaseReceive',receive)).status,200);
 assert.equal(db.state.items.find(item=>item.id==='147').count,3);assert.equal(db.state.procurement[0].received,2);assert.equal(db.state.procurement[0].status,'ordered');
 const final={...receive,id:'receive-2',quantity:1,expectedWarehouse:3};assert.equal((await request('purchaseReceive',final)).status,200);assert.equal((await request('purchaseReceive',final)).status,200);
 assert.equal(db.state.items.find(item=>item.id==='147').count,4);assert.equal(db.state.procurement[0].status,'received');
 assert.ok(!(await request('state')).data.orders.some(order=>order.key===purchase.key));
});
test('new unit operations require login, allow content editing by team members, and reject DB write conflicts',async()=>{
 const {db,request}=await fixture('member');assert.equal((await request('equipmentUnit',{label:'מש״ן 16'})).status,200);
 assert.equal((await request('equipmentUnit',{label:'מש״ן 16'})).status,400);
 const before=structuredClone(db.state);db.conflict=true;assert.equal((await request('equipmentUnit',{label:'מש״ן 17'})).status,409);assert.deepEqual(db.state,before);db.conflict=false;
 db.state.sessions=[];assert.equal((await request('equipmentUnit',{label:'מש״ן 18'})).status,401);
 const publicState=(await request('state')).data;assert.equal(publicState.equipment,undefined);
});
test('new home and all legacy entry points serve the consolidated application; inline scripts compile',async()=>{
 for(const path of ['/','/warehouse','/?view=rounds']){
  const response=await worker.fetch(new Request('https://equipment.test'+path),{},{});assert.equal(response.status,200);const html=await response.text();
  assert.ok(html.includes('תמונת הציוד'));assert.ok(!html.includes('id="officeList"'));
  for(const match of html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g))new vm.Script(match[1]);
  assert.ok(!html.includes('__EQUIPMENT_'));assert.ok(!html.includes('__MISSION_SKYLINE__'));
 }
});
