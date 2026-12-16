import {readFileSync} from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
const code=readFileSync('equipment-client.js','utf8');
const overview=new Function(code.slice(code.indexOf('function overviewWork'),code.indexOf('function renderEquipmentOverview'))+';return overviewWork')();
const {productKind,productArt}=new Function(readFileSync('product-art.js','utf8')+';return {productKind,productArt}')();
test('summary excludes covered shortages and finished work',()=>{
 const rows=overview({orders:[{key:'x'},{key:'y'}],procurement:[{key:'x',status:'ordered'}],scrap:[{status:'נגרט'}]});
 assert.deepEqual(rows.map(row=>row[0]),[1,1]);
 assert.equal(overview({orders:[],procurement:[],scrap:[]}).length,0);
});
test('accessories, models and supply types get appropriate artwork',()=>{
 for(const [name,kind] of [['תיק למחשב נייד','bag'],['כבל חשמל למחשב נייד','power'],['עכברי USB','mouse'],['מקלדות נמוכות','keyboard'],['Lexmark 52D0Z00','drum'],['HP 212X Yellow','toner'],['סורק Fujitsu S1500','scanner'],['כבל רשת','lan'],['מחשב נייד','laptop']])assert.equal(productKind(name),kind);
 assert.equal(productKind('Lexmark','waste'),'waste');
 assert(!productArt('<script>bad()</script>').includes('<script>'));
});
test('warehouse names distinguish cable accessories and office supplies',()=>{
 for(const [kind,names] of Object.entries({
  ties:['אזיקונים','אזיקון שחור','אזיקונים לכבלי רשת','אזיקונים לבנים','zip ties','Cable ties'],
  organizer:['מארגני כבלים','סידור כבלים','סקוטש לכבלים'],
  power:['מאריכי חשמל','כבלי חשמל למחשבים ניידים','כבל קומקום ישראל'],
  adapter:['מתאם HDMI למסך','מתאמי USB-C'],stand:['רגליים לטלוויזיה'],
  fiber:['סיב טקטי','כבלי סיבים אופטיים'],mouse:['עכבר אופטי'],kit:['ארגז ביקור שר'],
  bag:['תיקים למחשבים ניידים'],battery:['סוללות AAA'],strip:['מפצלי חשמל'],
  pad:['משטח לעכבר'],waste:['מיכל איסוף טונר'],ink:['מחסנית דיו Canon CL-246']
 }))for(const name of names){
  assert.equal(productKind(name),kind,name);
  assert.notEqual(productArt(name),productArt('unknown'),name);
 }
});
test('printer supplies and individual part numbers resolve to the right illustration',()=>{
 const catalog=JSON.parse(readFileSync('printer-supplies.json','utf8')).supplies;
 const parts=new Map(catalog.flatMap(s=>s.skus.map(k=>[k.code.toUpperCase().replace(/[^A-Z0-9]/g,''),s.name])));
 const kind=new Function('artPartNames',readFileSync('product-art.js','utf8')+';return productKind')(parts);
 for(const s of catalog){
  const expected={toner:s.name.includes('דיו')?'ink':'toner',maintenance:'fuser',transfer:'roller',feed:'roller',imaging:'drum',waste:'waste'}[s.category];
  assert.equal(kind(s.name),expected,s.name);
  for(const sku of s.skus)assert.equal(kind(sku.code),expected,sku.code);
 }
});
