import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {gzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {extractAmazonPurchases} from '../amazon-mail-parser.mjs';
import {filterAmazonPurchases,summarizeAmazonPurchases,amazonPurchaseCsv,classifyAmazonProduct} from '../amazon-purchases-shared.js';
import {normalizeMultiSelection,matchesMultiSelection} from '../multi-filter-shared.js';
import {equipmentFixture} from './equipment-fixture.mjs';
import {amazonFixture,AmazonTestDatabase} from './amazon-fixture.mjs';
import worker from '../dist/server/index.js';

const a='100-1111111-1111111',b='100-2222222-2222222';
function mail(id,content,subject='Ordered',date='2026-12-01T18:00:00Z',extra={}){
 return {id,date,from:'auto-confirm@amazon.com',subject,text:content,htmlText:content,orderIds:[...new Set(content.match(/\d{3}-\d{7}-\d{7}/g)||[])],products:[],...extra};
}
test('Multiple orders in one mail retain separate totals; header Buy Again is not a content boundary',()=>{
 const m=mail('c','Your Orders\nBuy Again\nOrder # '+a+'\n* USB cable\n Quantity: 3\n 12.50 USD\nGrand Total:\n40.84 USD\nOrder # '+b+'\n* Toner\n Quantity: 2\n 100 USD\nTotal\n217.75 USD');
 const data=extractAmazonPurchases({messages:[m],confirmedIds:['c'],readAt:m.date});
 assert.equal(data.orders.length,2);
 assert.equal(data.orders.find(o=>o.id===a).amountCents,4084);
 assert.equal(data.orders.find(o=>o.id===b).amountCents,21775);
 assert.equal(data.orders.find(o=>o.id===a).items[0].quantity,3);
 assert.equal(data.orders.find(o=>o.id===a).items[0].unitCents,1250);
 assert.equal(summarizeAmazonPurchases(data.orders).amountCents,25859);
});
test('Old bilingual mail extracts quantity, skips recommendations, and never treats the progress tracker as delivery',()=>{
 const m=mail('old','הזמנה מס’ '+a+'\nסה"כ להזמנה: $1,164.94','אישור הזמנה','2024-05-21T18:00:00Z',{
 htmlText:'Ordered\nShipped\nDelivered\nמס‘ הזמנה\n'+a+'\nDell Latitude...\nכמות: 1\nסה"כ להזמנה:\n$1,164.94\nנקנה לעיתים קרובות עם פריטים שקנית\nAdvertised keyboard\nכמות: 5'});
 const data=extractAmazonPurchases({messages:[m],confirmedIds:['old'],readAt:m.date});
 assert.equal(data.orders[0].items.length,1);assert.equal(data.orders[0].items[0].quantity,1);
 assert.equal(data.orders[0].status,'confirmed');assert.equal(data.orders[0].amountCents,116494);
});
test('Shipping mail, refund mail, and a duplicate confirmation cannot multiply purchases or replace ordered quantity',()=>{
 const original=mail('c','Order # '+a+'\n* HP Toner\n Quantity: 4\n 100 USD\nGrand Total:\n435.50 USD');
 const duplicate={...original,id:'c2',date:'2026-12-02T18:00:00Z'};
 const shipping=mail('s','Order # '+a+'\n* HP Toner\n Quantity: 2\n 100 USD','Shipped: HP Toner','2026-12-03T18:00:00Z',{from:'shipment-tracking@amazon.com'});
 const refund=mail('r','Order # '+a+'\nTotal refund $108.88\nProducts related to your return\nAdvertised laptop','Refund issued for HP Toner','2026-12-04T18:00:00Z',{from:'order-update@amazon.com'});
 const data=extractAmazonPurchases({messages:[original,duplicate,shipping,refund],confirmedIds:['c','c2'],readAt:refund.date});
 assert.equal(data.orders.length,1);assert.equal(data.orders[0].items[0].quantity,4);
 assert.equal(data.orders[0].amountCents,43550);assert.equal(data.orders[0].refunds[0].amountCents,10888);
 assert.equal(data.orders[0].items.length,1);
});
test('An unknown amount stays unknown; full cancellations are excluded and category totals reconcile',()=>{
 const data=amazonFixture(),summary=summarizeAmazonPurchases(data.orders);
 assert.equal(summary.orders,11);assert.equal(summary.unknownAmount,1);assert.equal(summary.cancelled,1);
 assert.equal(summary.amountCents,data.orders.filter(o=>o.status!=='cancelled').reduce((s,o)=>s+(o.amountCents??0),0));
 assert.equal(summary.byCategory.reduce((s,c)=>s+c.amountCents,0),summary.amountCents);
 assert.equal(summary.refundsCents,25000);assert.equal(filterAmazonPurchases(data.orders,{year:'2024'}).length,3);
 assert.equal(filterAmazonPurchases(data.orders,{from:'2026-10-01',to:'2026-12-31'}).length,3);
 assert.equal(filterAmazonPurchases(data.orders,{query:'DisplayPort'}).length,1);
});
test('Product identity outranks keyboard, webcam, storage, and compatible laptop mentions',()=>{
 const cases=[
  ['Dell 14 Plus 2-in-1 Laptop, Backlit Keyboard, SSD, Webcam','computers'],
  ['HP Elite x360 Notebook - WUXGA - Intel Core - English Keyboard','computers'],
  ['HP Envy x360 Business Laptop 14 inch, Backlit Keyboard Fingerprint','computers'],
  ['Dell Pro 14 Plus 16GB 512GBSSD IRCamera 3Cell Backlit kb','computers'],
  ['USB C Hub, Multiport Adapter Compatible with Laptop','cables'],
  ['BENFEI HDMI to DisplayPort Cable Compatible with Laptop','cables'],
  ['AINOPE USB Extension Cable, Compatible with Webcam,Keyboard','cables'],
  ['HP Laptop Charger Compatible for HP Envy Notebook','cables'],
  ['Battery Replacement for HP Pavilion Laptop','peripherals'],
  ['Dell Latitude replacement battery','peripherals'],
  ['Amazon Basics Laptop Carrying Case with Shoulder Strap','peripherals'],
  ['ProCase External Hard Drive Travel Case for HDD/SSD','peripherals'],
  ['HQRP Hebrew Keyboard Stickers for Laptop Notebook','peripherals'],
  ['DP KVM Switch for 4 Computers Share Keyboard Mouse','display'],
  ['HP 27h Full HD Monitor','display'],
  ['Sysracks Server Rack Cabinet','network'],
  ['Epson EcoTank ET-3850 Wirel...','printers'],
  ['HP Smart -Tank 6001 Wireles...','printers'],
  ['Lexmark Return Program Imaging Unit Toner','printers'],
  ['HP-Toner LaserJet 110V Fuse...','printers'],
  ['Fargo Color Ribbon for HDP5000','printing'],
  ['Hybsk Direct Thermal Stickers Shipping Labels','printing'],
  ['100 CR80 White PVC Plastic Photo ID Cards','printing'],
  ['XLR Microphone Cable','cables'],
  ['Boobowl Bluetooth Microphone Wireless Case','audio-video'],
  ['Amazon Basics 15.6-Inch...','other']
  ,['HP DeskJet Color Inkjet Printer, Instant Ink trial included','printers']
  ,['67XL Replacement for HP Ink Cartridges','printing']
  ,['Verbatim CD-R Blank Discs Recordable Disc for Data and Music','media']
  ,['MAONO USB Audio Interface for Recording Music','audio-video']
  ,['HDMI Cable for UHD TV Monitor Laptop','cables']
  ,['Tripod Head Selfie Stick for Action Camera with Adapter','audio-video']
  ,['XLR Cable | For microphones, radio stations, stage lighting','cables']
 ];
 for(const [title,category]of cases)assert.equal(classifyAmazonProduct(title),category,title);
});
test('Years, categories and statuses support union selection, all, and explicitly no selection',()=>{
 const orders=amazonFixture().orders;
 assert.equal(filterAmazonPurchases(orders,{year:['2024','2026']}).length,8);
 assert.equal(filterAmazonPurchases(orders,{status:['delivery','shipment']}).length,9);
 const mixed={...orders[0],categories:['printing','printers']};
 const selected=filterAmazonPurchases([mixed],{category:['printing','printers']});
 assert.equal(selected.length,1);assert.equal(summarizeAmazonPurchases(selected).amountCents,mixed.amountCents);
 for(const key of ['category','year','status'])assert.equal(filterAmazonPurchases(orders,{[key]:[]}).length,0);
 assert.equal(filterAmazonPurchases(orders,{year:null,category:null,status:null}).length,orders.length);
 assert.deepEqual(normalizeMultiSelection(['a','b','a']),['a','b']);
 assert.equal(matchesMultiSelection('a',[]),false);assert.equal(matchesMultiSelection('a',null),true);
});
test('CSV has one total per order, keeps missing prices empty, and neutralizes spreadsheet formulas',()=>{
 const order=amazonFixture().orders[0];
 const csv=amazonPurchaseCsv([{...order,items:[{...order.items[0],title:'=HYPERLINK("bad")'}]}]);
 assert.match(csv,/'=HYPERLINK/);assert.equal(csv.split('\r\n').length,2);
 const missing=amazonPurchaseCsv([amazonFixture().orders.find(o=>o.amountCents===null)]);
 assert.match(missing,/,"","0.00",/);
});
async function environment(snapshot=null){
 const token=crypto.randomUUID()+crypto.randomUUID(),state=equipmentFixture();
 state.users=[{id:'member',username:'member',name:'צוות לדוגמה',role:'member',digest:'active'}];
 state.sessions=[{token:createHash('sha256').update(token).digest('hex'),user:'member',scope:'warehouse',exp:Date.now()+86400000}];
 return {token,env:{DB:new AmazonTestDatabase(state,snapshot)},context:{waitUntil(){}}};
}
test('Purchase API requires an app session and is never returned in public state or public HTML',async()=>{
 const {env,context}=await environment(amazonFixture());
 const response=await worker.fetch(new Request('https://example.test/api/amazonPurchases'),env,context);
 assert.equal(response.status,401);assert.equal(env.DB.purchaseReads,0);
 const state=await worker.fetch(new Request('https://example.test/api/state'),env,context);
 assert.equal((await state.json()).user,null);
 const html=await (await worker.fetch(new Request('https://example.test/warehouse?view=purchases'),env,context)).text();
 assert(!html.includes(amazonFixture().orders[0].id));
 assert(!html.includes('view="readonly"'));
 new vm.Script(html.match(/<script>([\s\S]*)<\/script>/)[1]);
});
test('Secret import is verified, durable, idempotent, and does not change warehouse inventory',async()=>{
 const {token,env,context}=await environment(),snapshot=amazonFixture();
 snapshot.privateAccount='SHOULD_NOT_ESCAPE';snapshot.orders[0].address='SHOULD_NOT_ESCAPE';
 const json=JSON.stringify(snapshot),encoded=gzipSync(json).toString('base64'),revision=createHash('sha256').update(json).digest('hex');
 env.AMAZON_PURCHASE_IMPORT=JSON.stringify({revision,parts:1,encoding:'gzip-base64'});env.AMAZON_PURCHASE_PART_0=encoded;
 const request=()=>new Request('https://example.test/api/amazonPurchases',{headers:{Authorization:'Bearer '+token}});
 const before=structuredClone(env.DB.state.items);
 const result=await worker.fetch(request(),env,context);assert.equal(result.status,200);
 assert.equal(result.headers.get('Cache-Control'),'private,no-store');
 const body=await result.text();assert(!body.includes('SHOULD_NOT_ESCAPE'));assert.equal(JSON.parse(body).orders.length,11);
 await worker.fetch(request(),env,context);assert.equal(env.DB.purchaseWrites,1);assert.deepEqual(env.DB.state.items,before);assert.equal(env.DB.revision,1);
 delete env.AMAZON_PURCHASE_IMPORT;delete env.AMAZON_PURCHASE_PART_0;
 assert.equal((await (await worker.fetch(request(),env,context)).json()).orders.length,11);
});
test('An already stored import is reclassified without changing prices, quantities, or warehouse records',async()=>{
 const snapshot=amazonFixture(),laptop=snapshot.orders.find(o=>o.categories.includes('computers'));
 laptop.items[0].title='Dell Business Laptop, 1TB SSD, Backlit Keyboard, Webcam';laptop.items[0].category='peripherals';laptop.categories=['peripherals'];
 const {token,env,context}=await environment(snapshot),before=structuredClone(env.DB.state);
 const response=await worker.fetch(new Request('https://example.test/api/amazonPurchases',{headers:{Authorization:'Bearer '+token}}),env,context);
 assert.equal(response.status,200);const corrected=(await response.json()).orders.find(o=>o.id===laptop.id);
 assert.equal(corrected.items[0].category,'computers');assert.deepEqual(corrected.categories,['computers']);
 assert.equal(corrected.amountCents,laptop.amountCents);assert.equal(corrected.items[0].quantity,laptop.items[0].quantity);
 assert.deepEqual(env.DB.state,before);assert.equal(env.DB.purchaseWrites,0);
});
test('Corrupt or incomplete imports fail visibly instead of reporting an empty successful history',async()=>{
 const {token,env,context}=await environment();
 env.AMAZON_PURCHASE_IMPORT=JSON.stringify({revision:'0'.repeat(64),parts:1,encoding:'gzip-base64'});
 const response=await worker.fetch(new Request('https://example.test/api/amazonPurchases',{headers:{Authorization:'Bearer '+token}}),env,context);
 assert.equal(response.status,503);assert.equal(env.DB.purchaseWrites,0);
 assert.equal((await response.json()).error,'חסרים נתונים בייבוא הרכישות.');
});
