import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const code=readFileSync('rounds-view.js','utf8');
const days=['2026-12-14','2026-12-15','2026-12-16','2026-12-17','2026-12-18'].map(date=>({date,slots:[]}));
function view(today){const scope={state:{rounds:{today,days}},esc:s=>s,Date};vm.createContext(scope);vm.runInContext(code,scope);return scope;}
test('opens today, preserves manual selection during refresh, resets at midnight and on re-entry',()=>{
 const scope=view('2026-12-16');
 assert.equal(vm.runInContext('selectedRoundDay(state.rounds).date',scope),'2026-12-16');
 vm.runInContext("roundDayChoice.date='2026-12-15'",scope);
 assert.equal(vm.runInContext('selectedRoundDay(state.rounds).date',scope),'2026-12-15');
 scope.state.rounds.today='2026-12-17';
 assert.equal(vm.runInContext('selectedRoundDay(state.rounds).date',scope),'2026-12-17');
 vm.runInContext("roundDayChoice.date='2026-12-14';resetRoundDayChoice()",scope);
 assert.equal(vm.runInContext('selectedRoundDay(state.rounds).date',scope),'2026-12-17');
});
test('weekends show no schedule for today and still allow browsing the week',()=>{
 const scope=view('2026-12-19'),html=vm.runInContext('roundDayMarkup()',scope);
 assert(html.includes('אין סבב מתוכנן להיום'));assert(html.includes('data-round-date="2026-12-19" aria-pressed="true"'));
});
test('completed, missed, overdue and future rounds have distinct text status',()=>{
 const scope=view('2026-12-16');scope.slots=[{status:'done'},{status:'missed'},{status:'pending',overdue:true},{status:'pending',started:false}];
 assert.deepEqual(Array.from(vm.runInContext('slots.map(slot=>roundCompletionState(slot).label)',scope)),['בוצע','לא בוצע','לא בוצע','טרם בוצע']);
});
