import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const src=readFileSync('equipment-client.js','utf8');
const {procurementTab,procurementTabs}=new Function(src.slice(src.indexOf('function procurementTab('),src.indexOf('function renderProcurement('))+';return {procurementTab,procurementTabs}')();
const stock=readFileSync('printer-supplies-client.js','utf8');
const stockMode=new Function(stock.slice(0,stock.indexOf('let inventoryMode'))+';return stockMode')();
test('retired comparison links open deployed equipment',()=>{
 assert.equal(stockMode('compare'),'deployed');
 assert(!stock.includes('השוואת יחידות'));
 assert(stock.includes('ציוד פרוס'));
});
test('procurement navigation has a single active destination',()=>{
 for(const key of ['needs','ordered','history','purchases']){
 const html=procurementTabs(key);
 assert.equal(html.match(/aria-current/g).length,1);
 assert.equal(html.match(/data-equipment-link/g).length,4);
 assert(html.includes('/warehouse?view=purchases'));
 }
});
test('orders bookmarks and default tab',()=>{
 assert.equal(procurementTab('history'),'history');
 assert.equal(procurementTab('ordered'),'ordered');
 assert.equal(procurementTab(null),'needs');
});
const inventory=new Function('view','inventoryMode','state',stock.slice(stock.indexOf('function inventoryModes'),stock.indexOf('function bindInventoryModes'))+';return inventoryModes()');
test('printer supplies are nested in all equipment and never a main tab',()=>{
 for(const mode of ['all','printers']){
  const html=inventory('inventory',mode,{printerSupplies:{}});
  assert(html.includes('data-inventory-mode="all" aria-pressed="true"'));
  assert(!html.includes('data-inventory-mode="printers"'));
  assert(html.includes('טונרים ומיכלי פסולת'));
  assert(html.includes('href="/warehouse'+(mode==='printers'?'?stock=printers':'')+'" data-equipment-link aria-current="page"'));
 }
 for(const [view,mode] of [['inventory','warehouse'],['inventory','deployed'],['journal','all']]){
  assert(!inventory(view,mode,{printerSupplies:{}}).includes('catalogSubnav'));
 }
});
