import {classifyAmazonProduct,amazonPurchaseCategories} from './amazon-purchases-shared.js';
// Offline importer for authorized Amazon mail reads. No credentials or mailbox contents are shipped.
const ORDER_ID = /\b\d{3}-\d{7}-\d{7}\b/g;
const LABEL = /(?:Order\s*#|הזמנה\s*מס[׳’‘'״"]?|מס[׳’‘'״"]?\s*הזמנה)\s*(\d{3}-\d{7}-\d{7})/giu;
const tidy = value => String(value ?? '').replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\u034f]/g, '').replace(/\r/g, '').replace(/[ \t]+/g, ' ').replace(/\n\s*\n/g, '\n').trim();
const cleanTitle = value => tidy(value).replace(/\[value withheld[^\]]*\]/gi, '').replace(/\s+/g, ' ').trim().slice(0, 600);
const cents = value => {
 const n=Number(String(value??'').replace(/[$,\s]/g,''));
 return Number.isFinite(n)&&n>=0&&n<100000000?Math.round(n*100):null;
};
const day = iso => new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York'}).format(new Date(iso));
const stopAds = value => tidy(value).split(/Products related to your return|Related to items you.ve viewed|Frequently bought together|Buy it again|Deals for you|More items to consider|Customers who|נקנה לעיתים קרובות|©20\d\d/i)[0];
const titleKey = value => cleanTitle(value).toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const shortTitle = value => /\.\.\.|…/.test(value);

export const amazonCategories=amazonPurchaseCategories;
export const amazonCategory=classifyAmazonProduct;
function sectionFor(text,id,ids){
 const source=stopAds(text);
 if(ids.length===1)return source;
 const marks=[...source.matchAll(LABEL)];
 const mark=marks.findIndex(m=>m[1]===id);
 return mark<0?'':source.slice(marks[mark].index,marks[mark+1]?.index??source.length);
}
function orderAmount(text){
 const match=text.match(/(?:Grand\s+Total|Order\s+Total|סה["״]כ\s+להזמנה|(?:^|\n)Total)\s*:?\s*(?:USD\s*)?\$?\s*([\d,]+(?:\.\d{1,2})?)(?:\s*USD)?/i);
 return match?cents(match[1]):null;
}
function parseItems(text,html){
 const source=stopAds(text),items=[];
 const stars=[...source.matchAll(/(?:^|\n)\s*\*\s+(.+?)\n\s*Quantity:\s*(\d+)\s*\n\s*([\d,]+(?:\.\d{1,2})?)\s*USD\b/g)];
 for(const match of stars)items.push({title:cleanTitle(match[1]),quantity:Number(match[2]),unitCents:cents(match[3]),asin:null,detail:shortTitle(match[1])?'partial':'full'});
 if(items.length)return items;
 const lines=stopAds(html).split('\n').map(x=>x.trim()).filter(Boolean);
 for(let i=1;i<lines.length;i++){
  const qty=lines[i].match(/^(?:Qty\s*:?|Quantity\s*:|כמות\s*:)\s*(\d+)$/i);
  if(!qty)continue;
  const title=cleanTitle(lines[i-1]);
  if(title.length<4||/^(?:Order|View|Grand|Quantity|Product Image|https:)/i.test(title))continue;
  items.push({title,quantity:Number(qty[1]),unitCents:null,asin:null,detail:shortTitle(title)?'partial':'full'});
 }
 return items;
}
function findItem(items,candidate){
 const key=titleKey(candidate.title);
 return items.find(item=>candidate.asin&&item.asin===candidate.asin||titleKey(item.title)===key||
  (key.length>=16&&titleKey(item.title).length>=16&&(shortTitle(item.title)||shortTitle(candidate.title))&&
   (key.startsWith(titleKey(item.title))||titleKey(item.title).startsWith(key))));
}
function mergeItems(existing,candidates,{confirmed=false,allowAppend=true}={}){
 for(const candidate of candidates){
  if(!candidate.title||candidate.quantity!==null&&(!Number.isSafeInteger(candidate.quantity)||candidate.quantity<0||candidate.quantity>100000))continue;
  const item=findItem(existing,candidate);
  if(item){
   if(candidate.title.length>item.title.length&&!shortTitle(candidate.title)){item.title=candidate.title;item.detail=candidate.detail;}
   if(!item.asin&&candidate.asin)item.asin=candidate.asin;
   if(candidate.quantity!==null&&(confirmed||item.quantity===null))item.quantity=candidate.quantity;
   if(candidate.unitCents!==null&&(confirmed||item.unitCents===null))item.unitCents=candidate.unitCents;
  }else if(allowAppend)existing.push({...candidate});
 }
}
function eventKind(m){
 const s=m.subject,t=m.text;
 if(/refund issued|your refund for/i.test(s)&&/Total refund|Refund total/i.test(t))return 'refund';
 if(/cancelled|canceled/i.test(s))return /your order was cancelled|order has been successfully canceled/i.test(t)?'cancelled':'part_cancelled';
 if(/^Delivered|has been delivered|נמסרה|נמסר/i.test(s))return 'delivery';
 if(/^Shipped|has shipped|נשלחה|נשלח/i.test(s))return 'shipment';
 if(/^Now arriving|delivery estimate/i.test(s))return 'delivery_update';
 if(/payment declined/i.test(s))return 'payment_issue';
 if(/return request|your return of|return drop off/i.test(s))return 'return';
 return null;
}
function subjectFallback(subject){
 const quoted=subject.match(/["“]([^"”]+)["”]/);
 if(!quoted)return null;
 const title=cleanTitle(quoted[1]);
 const before=subject.slice(0,quoted.index);
 const qty=before.match(/(?:Ordered:\s*|of\s+|Shipped:\s*|Delivered:\s*)(\d+)\s*x?\s*$/i)?.[1];
 return {title,quantity:qty?Number(qty):null,unitCents:null,asin:null,detail:shortTitle(title)?'partial':'full'};
}

export function extractAmazonPurchases(input){
 const messages=[...input.messages].sort((a,b)=>a.date.localeCompare(b.date)),confirmed=new Set(input.confirmedIds),map=new Map(),refundKeys=new Set();
 const ensure=(id,m)=>{
  if(!map.has(id))map.set(id,{id,date:null,dateSource:'notice',firstSeen:day(m.date),amountCents:null,currency:'USD',items:[],categories:[],events:[],refunds:[],confirmed:false,sourceCount:0});
  return map.get(id);
 };
 for(const m of messages){
  if(!confirmed.has(m.id))continue;
  const text=stopAds(m.text),html=stopAds(m.htmlText);
  const ids=[...new Set([...text.matchAll(LABEL)].map(match=>match[1]))];
  if(!ids.length)ids.push(...(m.orderIds??[]));
  for(const id of ids){
   if(!/^\d{3}-\d{7}-\d{7}$/.test(id))continue;
   const order=ensure(id,m),plain=sectionFor(text,id,ids),rich=sectionFor(html,id,ids);
   order.date=day(m.date);order.dateSource='confirmation';order.confirmed=true;order.sourceCount++;
   order.amountCents=orderAmount(plain)??orderAmount(rich)??order.amountCents;
   const items=parseItems(plain,rich);
   mergeItems(order.items,items,{confirmed:true});
   if(!order.items.length&&ids.length===1){const fallback=subjectFallback(m.subject);if(fallback)mergeItems(order.items,[fallback],{confirmed:true});}
   if(!order.items.length){const category=amazonCategory(m.subject);if(category!=='other')order.categories.push(category);}
   order.events.push({kind:'confirmed',date:m.date});
  }
 }
 for(const m of messages){
  if(confirmed.has(m.id))continue;
  const kind=eventKind(m),feedback=m.from.includes('marketplace-messages@amazon.com');
  if(!kind&&!feedback)continue;
  const ids=[...new Set(m.orderIds??(m.text.match(ORDER_ID)||[]))];
  if(!ids.length)continue;
  for(const id of ids){
   if(!/^\d{3}-\d{7}-\d{7}$/.test(id))continue;
   if(feedback&&!map.has(id))continue;
   const order=ensure(id,m);order.sourceCount++;
   if(kind)order.events.push({kind,date:m.date});
   if(kind==='refund'){
    const amount=m.text.match(/(?:Total refund|Refund total)\s*:\s*\$?\s*([\d,]+\.\d{1,2})/i)??m.text.match(/(?:Total refund|Refund total)\s+\$?\s*([\d,]+\.\d{1,2})/i);
    if(amount&&ids.length===1){
     const value=cents(amount[1]),key=[id,value,...m.products.map(p=>p.asin).sort()].join('|');
     if(value!==null&&!refundKeys.has(key)){order.refunds.push({amountCents:value,date:m.date,provisional:/advanced refund/i.test(m.text)});refundKeys.add(key);}
    }
   }
   if(kind==='shipment'||kind==='delivery'||kind==='cancelled'||kind==='part_cancelled'){
    const plain=sectionFor(m.text,id,ids),rich=sectionFor(m.htmlText,id,ids),candidates=parseItems(plain,rich);
    // A split shipment must not replace the ordered quantity or add a second copy.
    if(!order.items.length)mergeItems(order.items,candidates);
    else mergeItems(order.items,candidates,{allowAppend:false});
    if(!order.items.length&&ids.length===1){
     const fallback=subjectFallback(m.subject);
     if(fallback)mergeItems(order.items,[fallback]);
     else{
      const old=plain.match(/(?:On the way:\s*)?(\d+)\s+of:\s*([^\n]+)/i);
      if(old)mergeItems(order.items,[{title:cleanTitle(old[2]),quantity:null,unitCents:null,asin:null,detail:'partial'}]);
     }
    }
   }
   if(feedback&&ids.length===1){
    const candidates=m.products.filter(p=>p.title.length>8&&!/^(?:Product Image|image|click|see|view)/i.test(p.title)).map(p=>({...p,title:cleanTitle(p.title),quantity:null,unitCents:null,detail:shortTitle(p.title)?'partial':'full'}));
    mergeItems(order.items,candidates);
   }
  }
 }
 for(const order of map.values()){
  order.date??=order.firstSeen;
  for(const item of order.items)item.category=amazonCategory(item.title);
  order.categories=[...new Set(order.items.length?order.items.map(i=>i.category):order.categories)];
  if(!order.categories.length)order.categories=['other'];
  order.events.sort((a,b)=>a.date.localeCompare(b.date));
  const latest=[...order.events].reverse().find(e=>['cancelled','part_cancelled','delivery','shipment','payment_issue','confirmed'].includes(e.kind));
  order.status=latest?.kind??'unknown';
  if(order.refunds.length)order.status='refund';
  order.events=order.events.filter((e,i,a)=>i===a.findIndex(x=>x.kind===e.kind&&x.date===e.date));
  delete order.firstSeen;
 }
 return {version:1,source:'amazon-email',readAt:input.readAt,coverage:{messages:messages.length,confirmations:confirmed.size,years:[...new Set([...map.values()].map(o=>o.date.slice(0,4)))].sort()},orders:[...map.values()].sort((a,b)=>b.date.localeCompare(a.date)||a.id.localeCompare(b.id))};
}
