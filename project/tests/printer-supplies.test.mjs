import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import worker from '../dist/server/index.js';
const catalog=JSON.parse(await readFile(new URL('../printer-supplies.json',import.meta.url)));
const source=await readFile(new URL('../printer-supplies.js',import.meta.url),'utf8');
const ordersSource=await readFile(new URL('../warehouse-orders.js',import.meta.url),'utf8');
const purchasingSource=await readFile(new URL('../purchasing-urls.js',import.meta.url),'utf8');
const scope={crypto};
vm.runInNewContext('const printerSupplyCatalog='+JSON.stringify(catalog)+';\n'+source+'\n'+purchasingSource+'\n'+ordersSource+'\nglobalThis.helpers={printerCatalogMatch,printerSupplyMatch,printerSuppliesSnapshot,configurePrinterSupplies,printerWarehouseItems,warehouseOrderList};',scope);
const helpers=scope.helpers;
const serializable=value=>JSON.parse(JSON.stringify(value));
const originalStock=[
 ['יחידת הדמיה Lexmark 52D0Z00',2],['יחידת הדמיה Lexmark 50F0Z00',1],
 ['טונר Lexmark למדפסת MS410',5],['טונר Lexmark 521H 52D1H00 שחור',1],
 ['טונר HP 212X W2122X צהוב',2],['טונר HP 212X W2123X מג׳נטה',2],['טונר HP 212X W2120X שחור',2],
 ['טונר HP 147',1],['טונר HP 305X CE410X שחור',1],['טונר HP 124A Q6003A מג׳נטה',1],
 ['טונר HP 53A Q7553A שחור',1],['טונר HP 124A Q6001A כחול',2],
 ['מחסנית דיו Canon PG-245XL שחור',1],['מחסנית דיו Canon CL-246 צבעוני',1],
 ['טונר Lexmark 70C1HK0 שחור',8],['טונר Lexmark 70C1HM0 מג׳נטה',3],
 ['טונר Lexmark 70C1HY0 צהוב',14],['טונר Lexmark 70C1HC0 כחול / ציאן',7]
];
const models={M610:22,CS410dn:7,CS410n:1,M554:2,M402dne:2,MS415dn:5,MS421:5,MS811dn:2,MS812dn:6};
function fixture(){
 const devices=Object.entries(models).flatMap(([model,count])=>Array.from({length:count},()=>({id:crypto.randomUUID(),kind:'printer',model})));
 return {users:[],sessions:[],moves:[],scrap:[],items:originalStock.map(([name,count],index)=>({id:'item-'+index,name,count,kind:'asset',location:'F1',locations:['F1'],serial:'',stock:null})),
  centralPrintDevices:[...devices.slice(2),{id:'scanner',kind:'scanner',model:'M610'}],offices:[{id:'office',printDevices:devices.slice(0,2),stations:[]} ]};
}
function supply(state,key){return helpers.printerSuppliesSnapshot(state).groups.flatMap(group=>group.supplies).find(row=>row.key===key);}
test('configure mapped families and reported Canon usage; preserve every original quantity, name, shelf and ID; idempotent',()=>{
 const state=fixture(),original=structuredClone(state.items);
 const result=helpers.configurePrinterSupplies(state,'Tester',0);
 assert.deepEqual(serializable(result),{added:5,linked:12});
 assert.equal(state.items.length,23);
 for(const item of original){const actual={...state.items.find(row=>row.id===item.id)};delete actual.printerSupplyKey;assert.deepEqual(actual,item);}
 assert.ok(state.items.slice(original.length).every(item=>item.count===0&&item.kind==='asset'));
 assert.deepEqual(serializable(helpers.configurePrinterSupplies(state,'Tester',0)),{added:0,linked:0});
 assert.equal(state.moves.length,1);
 const snapshot=helpers.printerSuppliesSnapshot(state);
 assert.equal(snapshot.printerCount,52);assert.equal(snapshot.groups.length,8);assert.equal(snapshot.supplyCount,17);assert.equal(snapshot.missingCount,0);
 assert.equal(snapshot.shortageCount,9);assert.equal(snapshot.zeroCount,5);
 assert.ok(snapshot.groups.flatMap(group=>group.supplies).every(supply=>['toner','waste'].includes(supply.category)));
});
test('previous maintenance records leave the active inventory and shortage totals without losing stored counts',()=>{
 const state=fixture();helpers.configurePrinterSupplies(state,'Tester',0);
 for(const item of state.items){const supply=helpers.printerCatalogMatch(item);if(supply)item.printerSupplyKey=supply.key;}
 for(const supply of catalog.supplies){
  if(['toner','waste'].includes(supply.category))continue;
  if(state.items.some(item=>item.printerSupplyKey===supply.key))continue;
  state.items.push({id:crypto.randomUUID(),name:supply.name,kind:'asset',count:0,locations:[],printerSupplyKey:supply.key});
 }
 const before=structuredClone(state),snapshot=helpers.printerSuppliesSnapshot(state);
 const visible=helpers.printerWarehouseItems(state,snapshot);
 assert.equal(state.items.length,43);assert.equal(visible.length,21);
 assert.equal(snapshot.supplyCount,17);assert.equal(snapshot.shortageCount,9);
 assert.ok(visible.every(item=>{const supply=helpers.printerCatalogMatch(item);return !supply||['toner','waste'].includes(supply.category);}));
 assert.equal(state.items.find(item=>item.name==='יחידת הדמיה Lexmark 52D0Z00').count,2);
 assert.equal(state.items.find(item=>item.name==='יחידת הדמיה Lexmark 50F0Z00').count,1);
 assert.deepEqual(serializable(state),before);
 assert.deepEqual(serializable(helpers.configurePrinterSupplies(state,'Tester',0)),{added:0,linked:0});
 assert.deepEqual(serializable(state),before);
 assert.equal(supply(state,'lex-cs410-waste').minimum,1);
 assert.equal(supply(state,'hp-m554-waste').minimum,1);
});
test('stock policies aggregate shared printers and colors; zero red, positive shortage orange, minimum green',()=>{
 const state=fixture();helpers.configurePrinterSupplies(state,'Tester',0);
 assert.equal(supply(state,'hp147-black').minimum,6);assert.equal(supply(state,'hp147-black').status,'warn');
 assert.equal(supply(state,'lex52-black').minimum,2);assert.equal(supply(state,'lex52-black').status,'warn');
 assert.equal(supply(state,'lex70-cyan').minimum,2);assert.equal(supply(state,'lex70-cyan').available,7);assert.equal(supply(state,'lex70-cyan').status,'good');
 assert.equal(supply(state,'hp212-cyan').minimum,1);assert.equal(supply(state,'hp212-cyan').status,'bad');
 state.items.find(item=>item.printerSupplyKey==='hp212-cyan').count=1;
 assert.equal(supply(state,'hp212-cyan').status,'good');
 state.printerSupplyPolicies={'hp147-black':{mode:'manual',minimum:1}};
 assert.equal(supply(state,'hp147-black').status,'good');
 state.centralPrintDevices.push(...Array.from({length:10},()=>({id:crypto.randomUUID(),kind:'printer',model:'M610'})));
 assert.equal(supply(state,'hp147-black').suggestedMinimum,8);assert.equal(supply(state,'hp147-black').minimum,1);
 state.printerSupplyPolicies['hp147-black']={mode:'auto'};
 assert.equal(supply(state,'hp147-black').minimum,8);
});
test('SKU alternatives share one physical-color pool; new exact SKU recognized; scanner/duplicate printer IDs excluded',()=>{
 const state=fixture();helpers.configurePrinterSupplies(state,'Tester',0);
 state.items.push({id:'alt',name:'HP W2120A',kind:'asset',count:3});
 state.centralPrintDevices.push({...state.offices[0].printDevices[0]});
 assert.equal(helpers.printerSuppliesSnapshot(state).printerCount,52);
 assert.equal(supply(state,'hp212-black').available,5);
 assert.deepEqual(serializable(helpers.configurePrinterSupplies(state,'Tester',0)),{added:0,linked:1});
 assert.equal(supply(state,'hp212-black').items.length,2);
 assert.equal(helpers.printerSupplyMatch({kind:'asset',name:'unknown W2120XA'}),null);
 assert.equal(helpers.printerSupplyMatch({kind:'asset',name:'HP W1470X'}),null);
 assert.equal(helpers.printerSupplyMatch({kind:'asset',name:'HP 508A CF360A'}),null);
});
test('additional photographed SKU variants aggregate without changing existing stock, locations, fleet or unrelated orders',()=>{
 const state=fixture();helpers.configurePrinterSupplies(state,'Tester',0);
 const original=structuredClone(state.items);
 const additional=[
  ['טונר Lexmark 501X 50F1X00 שחור — מקורי',2],
  ['טונר תואם Lexmark 501X שחור — LEXR-MS410-BLK',3],
  ['טונר Lexmark 56F1H00 שחור — מקורי',3],
  ['טונר תואם Lexmark 521H 52D1H00 שחור',1],
  ['טונר Lexmark 78C10M0 מג׳נטה — מקורי',1],
  ['טונר תואם Lexmark 78C10M0-IPS מג׳נטה',2],
  ['טונר Lexmark 601XE 60F1X0E שחור — מקורי',1],
  ['טונר HP 80X CF280X שחור — מקורי',1],
  ['טונר Canon T03 שחור — מקורי',1]
 ];
 for(const [name,count] of additional){
  const item={id:crypto.randomUUID(),name,count,kind:'asset',serial:'',location:'',locations:[]};
  assert.ok(helpers.printerSupplyMatch(item),name);
  state.items.push(item);
 }
 assert.deepEqual(serializable(state.items.slice(0,original.length)),original);
 assert.equal(supply(state,'lex50-black').available,10);
 assert.equal(supply(state,'lex50-black').items.length,3);
 assert.equal(supply(state,'lex56-black').available,3);
 assert.equal(supply(state,'lex52-black').available,2);
 assert.equal(supply(state,'lex78-magenta').available,3);
 const snapshot=helpers.printerSuppliesSnapshot(state);
 assert.equal(snapshot.printerCount,52);assert.equal(snapshot.shortageCount,7);
 for(const id of ['hp-m401','lex-cs421','lex-mx51x','canon-t03']){
  const group=snapshot.groups.find(group=>group.id===id);
  assert.equal(group.printerCount,0);
  assert.ok(group.supplies.every(row=>row.minimum===0&&row.deficit===0));
 }
 const orders=helpers.warehouseOrderList(state);
 assert.ok(!orders.some(row=>['printer:lex56-black','printer:lex52-black'].includes(row.key)));
 assert.equal(orders.find(row=>row.key==='printer:hp147-black').quantity,5);
 assert.equal(orders.find(row=>row.key==='printer:hp26-black').quantity,1);
 assert.equal(supply(state,'canon245-black').available,1);
 assert.equal(supply(state,'hp26-black').available,0);
 const after=structuredClone(state.items);
 helpers.configurePrinterSupplies(state,'Tester',0);
 assert.equal(state.items.length,after.length);
 assert.deepEqual(serializable(state.items.map(row=>({id:row.id,count:row.count,locations:row.locations}))),after.map(row=>({id:row.id,count:row.count,locations:row.locations})));
});
test('78C10K0 black stock stays separate from 78C10M0 magenta and CS410 black; minima follow compatible printers',()=>{
 const state=fixture();helpers.configurePrinterSupplies(state,'Tester',0);
 const original=structuredClone(state.items);
 state.items.push({id:'black78',name:'טונר Lexmark 78C10K0 שחור',kind:'asset',count:27,locations:[]},
  {id:'magenta78',name:'טונר Lexmark 78C10M0 מג׳נטה',kind:'asset',count:3,locations:[]});
 assert.equal(helpers.printerSupplyMatch(state.items.at(-2)).key,'lex78-black');
 assert.equal(supply(state,'lex78-black').available,27);
 assert.equal(supply(state,'lex78-magenta').available,3);
 assert.equal(supply(state,'lex70-black').available,8);
 assert.equal(supply(state,'lex78-black').minimum,0);
 assert.ok(!helpers.warehouseOrderList(state).some(row=>row.key==='printer:lex78-black'));
 assert.deepEqual(serializable(state.items.slice(0,original.length)),original);
 state.centralPrintDevices.push({id:'compatible',kind:'printer',model:'CS421dn'});
 assert.equal(supply(state,'lex78-black').minimum,1);
 assert.equal(helpers.printerSuppliesSnapshot(state).printerCount,53);
});
test('Canon stock is assigned to the bureau and requires two of each cartridge without inventing a printer model',()=>{
 const state=fixture();helpers.configurePrinterSupplies(state,'Tester',0);
 const group=helpers.printerSuppliesSnapshot(state).groups.find(group=>group.id==='canon245');
 assert.equal(group.usageLocation,'לשכה');assert.deepEqual(serializable(group.models),{});
 for(const key of ['canon245-black','canon246-color']){
  const cartridge=supply(state,key);
  assert.equal(cartridge.available,1);assert.equal(cartridge.minimum,2);assert.equal(cartridge.deficit,1);assert.equal(cartridge.status,'warn');
  state.items.find(item=>item.printerSupplyKey===key).count=2;
  assert.equal(supply(state,key).status,'good');
 }
 state.centralPrintDevices=[];state.offices=[];
 assert.equal(supply(state,'canon245-black').minimum,2);assert.equal(supply(state,'canon246-color').minimum,2);
});
test('order quantities cover all stock, aggregate shared toner variants, and exclude retired parts and scrapped remnants',()=>{
 const state=fixture();helpers.configurePrinterSupplies(state,'Tester',0);
 state.items.push({id:'alt147',name:'HP W1470A',kind:'asset',count:1},
  {id:'camera',name:'מצלמת רשת ניהולית',kind:'asset',count:1,reorderAt:1},
  {id:'discs',name:'דיסקים',kind:'asset',count:2,reorderAt:1},
  {id:'keyboards',name:'מקלדות נמוכות',kind:'supply',stock:'נדרש חידוש'},
  {id:'empty',name:'פריט שאזל ללא סף',kind:'asset',count:0},
  {id:'surplus',name:'טונר עודף',kind:'asset',count:0},
  {id:'retired',name:'פיוזר HP M610',kind:'asset',count:0,printerSupplyKey:'hp-m610-maint'});
 state.scrap=[{item:'טונר עודף',quantity:1,status:'ממתין לגריטה'}];
 const original=JSON.stringify(state),orders=helpers.warehouseOrderList(state);
 const toner=orders.filter(row=>row.key==='printer:hp147-black');
 assert.equal(toner.length,1);assert.equal(toner[0].available,2);assert.equal(toner[0].quantity,4);
 assert.equal(new URL(toner[0].purchaseUrl).hostname,'www.amazon.com');
 assert.equal(new URL(toner[0].purchaseUrl).searchParams.get('k'),'HP W1470A');
 assert.equal(orders.find(row=>row.key==='printer:canon245-black').quantity,1);
 assert.equal(orders.find(row=>row.key==='printer:canon246-color').quantity,1);
 assert.equal(orders.find(row=>row.key==='camera').quantity,1);
 assert.equal(orders.find(row=>row.key==='camera').minimum,2);
 assert.equal(orders.find(row=>row.key==='keyboards').quantity,null);
 assert.equal(orders.find(row=>row.key==='empty').quantity,null);
 assert.ok(['discs','surplus','retired'].every(key=>!orders.some(row=>row.key===key)));
 assert.equal(JSON.stringify(state),original);
 state.items.find(item=>item.id==='item-7').count=5;
 assert.ok(!helpers.warehouseOrderList(state).some(row=>row.key==='printer:hp147-black'));
});
class Database{
 constructor(state){this.state=state;this.revision=1;this.conflict=false;}
 prepare(query){const db=this;return {values:[],bind(...values){this.values=values;return this;},async first(){return {payload:JSON.stringify(db.state),revision:db.revision};},async run(){
  if(db.conflict||this.values[1]!==db.revision)return {meta:{changes:0}};
  db.state=JSON.parse(this.values[0]);db.revision++;return {meta:{changes:1}};
 }};}
}
async function apiFixture(){
 const state=fixture(),token=crypto.randomUUID()+crypto.randomUUID();
 const digest=Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))).toString('hex');
 state.users=[{id:'admin',username:'idan_shitrit',name:'Tester',role:'admin',digest:'fixture'}];
 state.sessions=[{token:digest,user:'admin',scope:'warehouse',exp:Date.now()+3600000}];
 const db=new Database(state),origin='https://fixture.test';
 const request=async(action,data,method=data?'POST':'GET')=>{
  const response=await worker.fetch(new Request(origin+'/api/'+action,{method,headers:{Origin:origin,Authorization:'Bearer '+token,...(data?{'Content-Type':'application/json'}:{})},...(data?{body:JSON.stringify(data)}:{})}),{DB:db},{waitUntil(){}});
  return {status:response.status,data:await response.json()};
 };
 return {db,request};
}
test('authenticated setup, recount, movements and automatic/manual minimum stay in sync; stale edits rejected',async()=>{
 const {db,request}=await apiFixture();
 assert.equal((await request('printerSuppliesConfigure',{})).status,200);
 let result=await request('state');assert.equal(result.status,200);assert.equal(result.data.printerSupplies.printerCount,52);
 assert.equal(result.data.printerSupplies.supplyCount,17);
 assert.equal(result.data.items.some(item=>item.name==='יחידת הדמיה Lexmark 52D0Z00'),false);
 assert.equal((await request('printerSupplyMinimum',{key:'hp-m610-maint',mode:'manual',minimum:10,expectedPolicy:{mode:'auto'}})).status,404);
 const cyan=result.data.items.find(item=>item.printerSupplyKey==='hp212-cyan');assert.equal(cyan.count,0);assert.equal(cyan.printerStock,'bad');
 assert.equal((await request('itemCount',{item:cyan.id,count:2,expectedCount:0})).status,200);
 assert.equal((await request('itemCount',{item:cyan.id,count:10,expectedCount:0})).status,409);
 assert.equal(db.state.items.find(item=>item.id===cyan.id).count,2);
 const min={key:'hp212-cyan',mode:'manual',minimum:3,expectedPolicy:{mode:'auto'}};
 assert.equal((await request('printerSupplyMinimum',min)).status,200);
 assert.equal(supply(db.state,'hp212-cyan').status,'warn');
 assert.equal((await request('printerSupplyMinimum',{...min,minimum:5})).status,409);
 const before=structuredClone(db.state.items);
 assert.equal((await request('printerSuppliesConfigure',{})).status,200);assert.deepEqual(db.state.items,before);
 const movement={id:'movement1',item:cyan.id,person:'Tester',type:'קליטה',quantity:1};
 assert.equal((await request('move',movement)).status,200);assert.equal(supply(db.state,'hp212-cyan').status,'good');
 assert.equal((await request('move',movement)).status,200);assert.equal(supply(db.state,'hp212-cyan').available,3);
 assert.equal((await request('printerSupplyMinimum',{key:'hp212-cyan',mode:'auto',expectedPolicy:{mode:'manual',minimum:3}})).status,200);
 assert.equal(supply(db.state,'hp212-cyan').minimum,1);
 const saved=structuredClone(db.state);db.conflict=true;
 assert.equal((await request('printerSupplyMinimum',{key:'hp212-cyan',mode:'manual',minimum:5,expectedPolicy:{mode:'auto'}})).status,409);assert.deepEqual(db.state,saved);
});
test('setup requires administrator; catalog and quantities require login',async()=>{
 const {db,request}=await apiFixture();db.state.users[0].role='member';
 assert.equal((await request('printerSuppliesConfigure',{})).status,403);
 db.state.sessions=[];const state=await request('state');assert.equal(state.data.user,null);assert.equal(state.data.printerSupplies,undefined);
 assert.equal((await request('printerSupplyMinimum',{key:'hp147-black',mode:'manual',minimum:5})).status,401);
 assert.equal((await request('orderQuantity',{item:'example',quantity:2,expectedQuantity:null})).status,401);
});
test('manual order quantities are saved separately from inventory; stale edits fail; restocked items leave the list',async()=>{
 const {db,request}=await apiFixture();
 db.state.items.push({id:'keyboards',name:'מקלדות נמוכות',kind:'supply',stock:'נדרש חידוש'});
 const originalItems=structuredClone(db.state.items);
 let result=await request('state');assert.ok(result.data.orders.some(row=>row.key==='keyboards'&&row.quantity===null));
 assert.equal((await request('orderQuantity',{item:'keyboards',quantity:6,expectedQuantity:null})).status,200);
 assert.deepEqual(db.state.items,originalItems);
 assert.equal((await request('orderQuantity',{item:'keyboards',quantity:10,expectedQuantity:null})).status,409);
 assert.equal((await request('orderQuantity',{item:'keyboards',quantity:0,expectedQuantity:6})).status,400);
 assert.equal((await request('orderQuantity',{item:'item-7',quantity:7,expectedQuantity:null})).status,404);
 result=await request('state');assert.equal(result.data.orders.find(row=>row.key==='keyboards').quantity,6);
 db.state.items.find(item=>item.id==='keyboards').stock='מלאי מספק';
 result=await request('state');assert.ok(!result.data.orders.some(row=>row.key==='keyboards'));
 assert.equal((await request('orderQuantity',{item:'keyboards',quantity:7,expectedQuantity:6})).status,404);
});
test('scrap transfer moves only the four surplus toner types and leaves Canon quantities intact',async()=>{
 const {db,request}=await apiFixture();
 const spareNames=originalStock.slice(8,12).map(([name])=>name);
 for(const name of spareNames){
  const item=db.state.items.find(item=>item.name===name);
  const data={id:crypto.randomUUID(),item:item.id,quantity:item.count,note:'ממתין לגריטה'};
  assert.equal((await request('scrap',data)).status,200);
  assert.equal((await request('scrap',data)).status,200);
 }
 assert.equal(db.state.scrap.length,4);
 assert.equal(db.state.scrap.reduce((sum,entry)=>sum+entry.quantity,0),5);
 assert.ok(db.state.scrap.every(entry=>entry.status==='ממתין לגריטה'));
 assert.ok(db.state.items.filter(item=>spareNames.includes(item.name)).every(item=>item.count===0));
 for(const [name] of originalStock.slice(12,14))assert.equal(db.state.items.find(item=>item.name===name).count,1);
});
