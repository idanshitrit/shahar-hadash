import {normalizeMultiSelection,matchesMultiSelection} from './multi-filter-shared.js';
export const amazonPurchaseCategories=[
 {id:'printing',label:'טונרים, דיו ומתכלים',color:'#2563eb'},
 {id:'computers',label:'מחשבים',color:'#123c69'},
 {id:'display',label:'מסכים, מתקנים ו־KVM',color:'#6268b6'},
 {id:'network',label:'ציוד רשת ותשתיות',color:'#287c83'},
 {id:'cables',label:'כבלים, מתאמים וחשמל',color:'#0b91ac'},
 {id:'audio-video',label:'אודיו, וידאו ואירועים',color:'#7863c9'},
 {id:'peripherals',label:'ציוד היקפי',color:'#d68a28'},
 {id:'media',label:'דיסקים ואחסון',color:'#3a8d79'},
 {id:'printers',label:'מדפסות וציוד הדפסה',color:'#4d78b7'},
 {id:'office',label:'משרד וכלים',color:'#b96791'},
 {id:'mixed',label:'הזמנות מעורבות',color:'#586d8c'},
 {id:'other',label:'אחר / חסר פירוט',color:'#8b98a9'}
];
export const amazonPurchaseStatus={
 confirmed:'אושרה',shipment:'נמצא אישור משלוח',delivery:'נמצא אישור מסירה',
 cancelled:'בוטלה',part_cancelled:'ביטול חלקי',refund:'זיכוי תועד',
 payment_issue:'נמצא עדכון תשלום',unknown:'חסר עדכון'
};
export const amazonPurchaseEvent={
 ...amazonPurchaseStatus,delivery_update:'עודכן מועד המשלוח',return:'בקשת החזרה תועדה'
};
export function classifyAmazonProduct(title){
 const value=String(title??'').toLowerCase().replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g,'').replace(/\s+/g,' ').trim();
 // Product identity precedes specifications and lists of compatible devices.
 const lead=value.split(/\||\b(?:compatible (?:with|for)|works (?:with|for)|fit(?:s)? for|for use (?:in|with))\b/i)[0];
 const head=lead.split(',')[0];
 if(/fuser|\bfuse\.\.\.|imaging unit|יחידת הדמיה|פיוזר/.test(lead))return 'printers';
 if(/\b(?:toner|cartridges?|ink|ribbon|overlaminate|printer supplies|thermal.*labels|cr80)\b|fargo.*(?:film|polyguard)|\bhp (?:original )?(?:147|148|212|658|26|80)[axy]\b|canon (?:pg|cl)[- ]?24[56]|טונר|מחסנית דיו|מתכלי הדפסה/.test(head))return 'printing';
 const pcModel=/^(?:(?:new|newest|renewed|refurbished|202\d)\s+)*(?:dell (?:pro\d*|latitude|xps|inspiron|precision|\d{2} plus)|hp (?:envy|elite(?:book| x360)|probook)|asus vivobook|lenovo (?:thinkpad|thinkbook|ideapad)|microsoft surface (?:laptop|pro))/i.test(head);
 const accessory=/\b(?:battery|charger|bag|case|sleeve|cover|sticker|cable|cord|adapter|adaptor|hub|dock|stand|converter|mount|rack|supply|replacement keyboard)\b/.test(head);
 if(pcModel&&!accessory)return 'computers';
 if(/\b(?:laptop|notebook|desktop computer|mini pc)\b|מחשב(?:ים)?(?: נייד)?/.test(head)&&!accessory&&!/\b(?:keyboard|mouse|monitor|displayport|hdmi)\b/.test(head))return 'computers';
 if(/kvm|(?:tv|television) (?:wall|stand|mount)|wall mount|mobile tv|rfiver|samsung \d+-inch class|מסכים/.test(head))return 'display';
 if(/server rack|network rack|rack cabinet|ארון (?:רשת|תקשורת)/.test(head))return 'network';
 if(/(?:stage|dj club) light|light mounts for dj/.test(head))return 'audio-video';
 if(/security lock|cable lock|drywall anchor|toggle bolt|dual lock|magnifying|magnifier|desk lamp|ceiling light|light mounts|screwdriver|ryobi|worx|night light|lysol|disinfect|ניקוי|כלי עבודה/.test(head))return 'office';
 if(/webcam cover|keyboard sticker|hard drive travel case|carrying case|laptop bag|tablet bag|case logic|laptop.*(?:case|sleeve)|battery.*(?:laptop|pavilion)|laptop battery|standing desk|desktop riser|desk converter|\bdock\b/.test(lead))return 'peripherals';
 if(/\bbattery\b/.test(head)&&/\b(?:laptop|notebook|hp pavilion|dell latitude|dell xps|dell inspiron|hp envy|hp probook)\b/.test(value))return 'peripherals';
 if(/tripod|monopod|selfie stick|microphone clip|mic holder|microphone stand|speaker stand|audio interface/.test(head))return 'audio-video';
 if(/\b(?:cables?|cords?|adapters?|adaptors?|splitters?|chargers?|receptacles?)\b|power su|surge protector|power strip|fiber optical|usb.?c? hub|כבל|מפצל|מתאם/.test(head))return 'cables';
 if(/\bmonitor\b|touchscreen\.\.\.|מסך/.test(head))return 'display';
 if(/deskjet|laserjet|officejet|ecotank|smart[\s-]*tank|\bprinter\b|מדפסת|סורק/.test(head))return 'printers';
 if(/microphone|wireless mic|speaker|camera|webcam|roku|streaming|google tv|projector|jabra|poly av|audio interface|maono|ikaro|ikarao|tripod|ptz pro|nuroum c10|מיקרופונ|רמקול|מצלמ/.test(lead))return 'audio-video';
 if(/(?:cd|dvd)[- ]?r\b|blank (?:dis[ck]s|media|cds)|recordable cds|verbatim|spindle|flash drive|\bssd\b|hard drive|דיסק/.test(lead))return 'media';
 if(/keyboard|mouse|logitech|bag|case|מקלד|עכבר/.test(lead))return 'peripherals';
 if(/label|paper|office supplies|battery|batteries|כלי|מדבקות/.test(lead))return 'office';
 return 'other';
}
export function filterAmazonPurchases(orders,{year='',from='',to='',category='',status='',query=''}={}){
 const q=String(query).trim().toLowerCase(),categories=normalizeMultiSelection(category);
 return orders.filter(order=>matchesMultiSelection(order.date.slice(0,4),year)&&(!from||order.date>=from)&&(!to||order.date<=to)&&
  (categories===null||categories.some(id=>id==='mixed'?order.categories.length>1:order.categories.includes(id)))&&
  matchesMultiSelection(order.status,status)&&(!q||[order.id,...order.items.map(item=>item.title)].join(' ').toLowerCase().includes(q)));
}
export function summarizeAmazonPurchases(orders){
 const active=orders.filter(o=>o.status!=='cancelled'),priced=active.filter(o=>Number.isSafeInteger(o.amountCents));
 const byMonth=new Map(),byCategory=new Map(),products=new Map();
 for(const order of active){
  if(order.amountCents!==null){
   const month=order.date.slice(0,7);byMonth.set(month,(byMonth.get(month)??0)+order.amountCents);
   const category=order.categories.length===1?order.categories[0]:'mixed';
   const group=byCategory.get(category)??{id:category,amountCents:0,orders:0};
   group.amountCents+=order.amountCents;group.orders++;byCategory.set(category,group);
  }
  for(const item of order.items){
   const key=item.asin||item.title.toLowerCase().replace(/\s+/g,' ').trim();
   const record=products.get(key)??{title:item.title,category:item.category,quantity:0,unknownQuantity:0,knownCents:0,pricedLines:0,lines:0,orderIds:[]};
   record.lines++;record.orderIds.push(order.id);
   if(item.quantity!==null)record.quantity+=item.quantity;else record.unknownQuantity++;
   if(item.quantity!==null&&item.unitCents!==null){record.knownCents+=item.quantity*item.unitCents;record.pricedLines++;}
   products.set(key,record);
  }
 }
 return {
  orders:orders.length,active:active.length,priced:priced.length,
  amountCents:priced.reduce((s,o)=>s+o.amountCents,0),
  refundsCents:orders.flatMap(o=>o.refunds).reduce((s,r)=>s+r.amountCents,0),
  cancelled:orders.filter(o=>o.status==='cancelled').length,
  unknownAmount:active.filter(o=>o.amountCents===null).length,
  unknownDetails:orders.filter(o=>!o.items.length).length,
  quantity:[...products.values()].reduce((s,p)=>s+p.quantity,0),
  unknownQuantity:[...products.values()].reduce((s,p)=>s+p.unknownQuantity,0),
  byMonth:[...byMonth].sort((a,b)=>a[0].localeCompare(b[0])).map(([month,amountCents])=>({month,amountCents})),
  byCategory:[...byCategory.values()].sort((a,b)=>b.amountCents-a.amountCents),
  products:[...products.values()].sort((a,b)=>b.quantity-a.quantity||b.knownCents-a.knownCents)
 };
}
export function amazonPurchaseCsv(orders){
 const rows=[['תאריך','מספר הזמנה','מוצרים שתועדו','כמות מפורשת בהזמנה','סכום הזמנה USD','זיכויים מתועדים USD','עדכון אחרון','מקור תאריך'],
 ...orders.map(o=>[o.date,o.id,o.items.map(i=>i.title).join(' | '),o.items.some(i=>i.quantity!==null)?o.items.reduce((s,i)=>s+(i.quantity??0),0):'',
 o.amountCents===null?'':(o.amountCents/100).toFixed(2),(o.refunds.reduce((s,r)=>s+r.amountCents,0)/100).toFixed(2),
 amazonPurchaseStatus[o.status]??'',o.dateSource==='confirmation'?'אישור הזמנה':'הודעה ראשונה שנמצאה'])];
 return '\uFEFF'+rows.map(row=>row.map(value=>{const v=String(value??'');return '"'+(/^[=+@\-\t\r]/.test(v)?"'"+v:v).replaceAll('"','""')+'"';}).join(',')).join('\r\n');
}
