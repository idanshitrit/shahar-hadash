import test from 'node:test';
import assert from 'node:assert/strict';
import {shelfRelocationId,shelfRelocationPlan,runShelfRelocation} from '../shelf-relocation.js';
import {EquipmentDatabase} from './equipment-fixture.mjs';
import worker from '../dist/server/index.js';
function fixture(){return {items:[
 {id:'a',name:'מחשב',locations:['A2','D4'],kind:'asset',count:3},
 {id:'e',name:'מסכים שחורים',locations:['E1'],location:'E1',count:2,serial:'same'},
 {id:'mixed',name:'ציוד משותף',locations:['E2','G3'],count:7},
 {id:'f',name:'טונר',locations:['F1','F2'],count:5},
 {id:'g',name:'KVM',locations:['G1','H4','Z2'],count:10},
 {id:'bc',name:'כבלים',locations:['BC1'],stock:'מלאי מספק'},
 {id:'legacy',name:'סורק',location:'f3, H1',count:1},
 {id:'empty',name:'טרם מוקם',locations:[],location:'',count:2}
 ],moves:[{id:'historic',type:'תנועה קודמת'}],users:[],sessions:[],scrap:[]};}
test('shelf relocation preview does not mutate and shifts each later shelf once',()=>{
 const state=fixture(),before=JSON.stringify(state),plan=shelfRelocationPlan(state);
 assert.equal(JSON.stringify(state),before);
 assert.equal(plan.clearedItems,2);assert.equal(plan.shiftedItems,3);
 assert.deepEqual(plan.records.find(r=>r.id==='e').next,[]);
 assert.deepEqual(plan.records.find(r=>r.id==='mixed').next,[]);
 assert.deepEqual(plan.records.find(r=>r.id==='f').next,['E1','E2']);
 assert.deepEqual(plan.records.find(r=>r.id==='g').next,['F1','G4','Y2']);
 assert.deepEqual(plan.records.find(r=>r.id==='legacy').next,['E3','G1']);
 assert(!plan.records.some(r=>r.id==='a'||r.id==='bc'||r.id==='empty'));
});
test('atomic live update preserves quantities and other data, backs up locations and cannot run twice',async()=>{
 const state=fixture(),original=structuredClone(state),db=new EquipmentDatabase(state);
 const report=await runShelfRelocation(db,'apply',1,Date.parse('2026-12-14T20:00Z'));
 assert.equal(report.status,'applied');assert.equal(report.verified,true);
 assert.equal(db.state.items.length,original.items.length);
 const other=items=>items.map(({location,locations,...rest})=>rest);
 assert.deepEqual(other(db.state.items),other(original.items));
 assert.deepEqual(db.state.locationMaintenance[shelfRelocationId].records.find(r=>r.id==='e').before,{location:'E1',locations:['E1']});
 assert.equal(db.state.moves.length,original.moves.length+5);
 const after=JSON.stringify(db.state),revision=db.revision;
 assert.equal((await runShelfRelocation(db,'apply',revision)).alreadyApplied,true);
 assert.equal(JSON.stringify(db.state),after);assert.equal(db.revision,revision);
});
test('stale preview and database conflicts cannot overwrite newer inventory',async()=>{
 const db=new EquipmentDatabase(fixture()),before=JSON.stringify(db.state);
 await assert.rejects(()=>runShelfRelocation(db,'apply',0),{status:409});
 db.conflict=true;await assert.rejects(()=>runShelfRelocation(db,'apply',1),{status:409});
 assert.equal(JSON.stringify(db.state),before);
});
test('completed maintenance route is absent from the production Worker',async()=>{
 const db=new EquipmentDatabase(fixture()),origin='https://equipment.test';
 const req=key=>new Request(origin+'/maintenance/remove-shelf-e-20261214',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+key},body:JSON.stringify({action:'preview'})});
 const before=JSON.stringify(db.state);
 assert.equal((await worker.fetch(req('wrong'),{DB:db,SHELF_RELOCATION_KEY:'test-key'},{})).status,404);
 assert.equal((await worker.fetch(req('test-key'),{DB:db},{})).status,404);
 const response=await worker.fetch(req('test-key'),{DB:db,SHELF_RELOCATION_KEY:'test-key'},{});
 assert.equal(response.status,404);
 assert.equal(JSON.stringify(db.state),before);
});
