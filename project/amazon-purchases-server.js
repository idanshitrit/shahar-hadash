// Account data arrives through secret runtime import parts, never through Git or public HTML.
function validateAmazonPurchaseSnapshot(input){
 const invalid=()=>{throw Object.assign(new Error('קובץ נתוני הרכישות אינו תקין.'),{status:503});};
 if(!input||input.version!==1||input.source!=='amazon-email'||!Number.isFinite(Date.parse(input.readAt))||!Array.isArray(input.orders)||input.orders.length>10000)invalid();
 const ids=new Set(),allowed=new Set(amazonPurchaseCategories.map(c=>c.id)),statuses=new Set(Object.keys(amazonPurchaseStatus));
 const money=n=>n===null||Number.isSafeInteger(n)&&n>=0&&n<=10000000000;
 const validDate=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&new Date(value+'T12:00:00Z').toISOString().slice(0,10)===value;
 const orders=input.orders.map(o=>{
  if(!o||!/^\d{3}-\d{7}-\d{7}$/.test(o.id)||ids.has(o.id)||!validDate(o.date)||!money(o.amountCents)||o.currency!=='USD'||!statuses.has(o.status)||!Array.isArray(o.items)||o.items.length>200||!Array.isArray(o.events)||o.events.length>200||!Array.isArray(o.refunds)||o.refunds.length>100)invalid();
  ids.add(o.id);
  const items=o.items.map(item=>{
   if(!item||typeof item.title!=='string'||!item.title.trim()||item.title.length>600||!money(item.unitCents)||!(item.quantity===null||Number.isSafeInteger(item.quantity)&&item.quantity>=0&&item.quantity<=100000)||!allowed.has(item.category))invalid();
   return {title:item.title.trim(),quantity:item.quantity,unitCents:item.unitCents,category:classifyAmazonProduct(item.title),detail:item.detail==='full'?'full':'partial',asin:/^[A-Z0-9]{10}$/.test(item.asin??'')?item.asin:null};
  });
  const events=o.events.map(event=>{if(!event||!Object.hasOwn(amazonPurchaseEvent,event.kind)||!Number.isFinite(Date.parse(event.date)))invalid();return {kind:event.kind,date:event.date};});
  const refunds=o.refunds.map(refund=>{if(!refund||refund.amountCents===null||!money(refund.amountCents)||!Number.isFinite(Date.parse(refund.date)))invalid();return {amountCents:refund.amountCents,date:refund.date,provisional:refund.provisional===true};});
  const categories=[...new Set(items.length?items.map(item=>item.category):(o.categories??[]).filter(c=>allowed.has(c)))];
  return {id:o.id,date:o.date,dateSource:o.dateSource==='confirmation'?'confirmation':'notice',amountCents:o.amountCents,currency:'USD',items,categories:categories.length?categories:['other'],events,refunds,status:o.status,confirmed:o.confirmed===true};
 });
 return {version:1,source:'amazon-email',readAt:input.readAt,orders:orders.sort((a,b)=>b.date.localeCompare(a.date)||a.id.localeCompare(b.id)),coverage:{years:[...new Set(orders.map(o=>o.date.slice(0,4)))].sort()}};
}
async function amazonPurchasesLoad(env){
 const manifestText=env.AMAZON_PURCHASE_IMPORT;
 if(manifestText){
  const manifest=JSON.parse(manifestText);
  if(!/^[a-f0-9]{64}$/.test(manifest.revision)||!Number.isInteger(manifest.parts)||manifest.parts<1||manifest.parts>90||manifest.encoding!=='gzip-base64')throw Object.assign(new Error('ייבוא הרכישות לא הושלם.'),{status:503});
  const found=await env.DB.prepare('SELECT id FROM amazon_purchase_imports WHERE id=?').bind(manifest.revision).first();
  if(!found){
   let encoded='';
   for(let part=0;part<manifest.parts;part++){
    const value=env['AMAZON_PURCHASE_PART_'+part];
    if(typeof value!=='string'||value.length>5000)throw Object.assign(new Error('חסרים נתונים בייבוא הרכישות.'),{status:503});
    encoded+=value;
   }
   const zipped=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));
   const json=await new Response(new Blob([zipped]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
   if(json.length>3000000)throw Object.assign(new Error('קובץ הרכישות גדול מדי.'),{status:503});
   const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(json))),b=>b.toString(16).padStart(2,'0')).join('');
   if(digest!==manifest.revision)throw Object.assign(new Error('בדיקת ייבוא הרכישות נכשלה.'),{status:503});
   const snapshot=validateAmazonPurchaseSnapshot(JSON.parse(json));
   await env.DB.prepare('INSERT OR IGNORE INTO amazon_purchase_imports (id,imported_at,payload) VALUES (?,?,?)').bind(manifest.revision,snapshot.readAt,JSON.stringify(snapshot)).run();
  }
 }
 const row=await env.DB.prepare('SELECT payload FROM amazon_purchase_imports ORDER BY imported_at DESC,id DESC LIMIT 1').first();
 if(!row)return {version:1,source:'amazon-email',readAt:null,orders:[],coverage:{years:[]}};
 return validateAmazonPurchaseSnapshot(JSON.parse(row.payload));
}
