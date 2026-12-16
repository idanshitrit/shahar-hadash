let amazonPurchaseData=null,amazonPurchaseOwner='',amazonPurchaseLoad=null,amazonPurchaseGeneration=0,amazonPurchaseError='',amazonPurchaseBusy=false;
let amazonPurchaseFilters={year:null,from:'',to:'',category:null,status:null,query:''},amazonPurchaseTab='overview',amazonPurchaseLimit=24;
const purchaseMoney=value=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:2}).format(value/100);
const purchaseNumber=value=>Number(value??0).toLocaleString('he-IL');
const purchaseOrderCount=value=>value===1?'הזמנה אחת':purchaseNumber(value)+' הזמנות';
const purchaseDate=value=>new Date(value+'T12:00:00Z').toLocaleDateString('he-IL',{day:'numeric',month:'short',year:'numeric',timeZone:'America/New_York'});
const purchaseCategory=id=>amazonPurchaseCategories.find(category=>category.id===id)??amazonPurchaseCategories.at(-1);
function clearAmazonPurchases(){amazonPurchaseGeneration++;amazonPurchaseData=null;amazonPurchaseOwner='';amazonPurchaseLoad=null;amazonPurchaseError='';amazonPurchaseBusy=false;}
function purchaseSummaryCardTitle(order){return order.items.length?order.items.map(item=>item.title).join(' · '):order.categories.map(id=>purchaseCategory(id).label).join(' · ');}
async function fetchAmazonPurchases(force=false){
 const owner=state.user?.id;
 if(!owner)return;
 if(amazonPurchaseOwner!==owner){clearAmazonPurchases();amazonPurchaseOwner=owner;}
 if(amazonPurchaseLoad)return amazonPurchaseLoad;
 if(amazonPurchaseData&&!force)return;
 const generation=amazonPurchaseGeneration;
 amazonPurchaseBusy=true;amazonPurchaseError='';
 const pending=(async()=>{
  try{const data=await api('amazonPurchases');if(generation!==amazonPurchaseGeneration)return;amazonPurchaseData=data;}
  catch(error){if(generation===amazonPurchaseGeneration)amazonPurchaseError=error.message||'לא ניתן לטעון את נתוני הרכישות.';}
  finally{if(generation===amazonPurchaseGeneration){amazonPurchaseBusy=false;amazonPurchaseLoad=null;if(view==='purchases'&&state.user?.id===owner)renderAmazonPurchases($('panel'));}}
 })();
 amazonPurchaseLoad=pending;return pending;
}
function renderAmazonPurchases(panel){
 if(amazonPurchaseOwner!==state.user.id){clearAmazonPurchases();amazonPurchaseOwner=state.user.id;}
 panel.innerHTML=procurementTabs('purchases')+
 '<div class="purchaseHeading"><div><h2>ניתוח רכישות אמזון</h2><p class="muted" id="purchaseSource"></p></div><div class="purchaseHeadingActions"><button id="purchaseReload" title="טעינה מחדש של הנתונים שנקלטו במערכת" '+(amazonPurchaseBusy?'disabled':'')+'>רענון תצוגה</button><button id="purchaseExport" '+(!amazonPurchaseData?'disabled':'')+'>'+eqIcon('download')+' ייצוא</button></div></div>'+
 '<div id="purchaseMessage" role="status"></div><div id="purchaseControls"></div><div id="purchaseResults"></div>';
 bindEquipmentLinks(panel);
 $('purchaseReload').onclick=()=>{void fetchAmazonPurchases(true);renderAmazonPurchases(panel);};
 $('purchaseExport').onclick=exportAmazonPurchases;
 if(amazonPurchaseError)$('purchaseMessage').innerHTML='<p class="purchaseAlert">'+esc(amazonPurchaseError)+(amazonPurchaseData?' מוצגים הנתונים האחרונים שנטענו.':'')+'</p>';
 if(!amazonPurchaseData){const loading=amazonPurchaseBusy||!amazonPurchaseError;$('purchaseSource').textContent=loading?'טוען את ההיסטוריה שנקלטה במערכת…':'נתונים מאישורי ההזמנות והמשלוחים בחשבון העסקי';$('purchaseResults').innerHTML=loading?'<div class="purchaseLoading" aria-live="polite"><span></span>טוען נתוני רכישות</div>':equipmentEmpty('הטעינה לא הושלמה. אפשר לנסות רענון תצוגה.');if(!amazonPurchaseBusy&&!amazonPurchaseError)void fetchAmazonPurchases();return;}
 const years=amazonPurchaseData.coverage.years??[];
 $('purchaseSource').textContent=amazonPurchaseData.readAt?'אישורי אמזון בחשבון העסקי · נתונים שנקראו ב־'+new Date(amazonPurchaseData.readAt).toLocaleString('he-IL',{timeZone:'America/New_York',dateStyle:'short',timeStyle:'short'}):'עדיין לא נקלטו נתוני רכישות';
 $('purchaseControls').innerHTML='<div class="purchaseFilters"><label class="purchaseSearch">חיפוש<input id="purchaseQuery" placeholder="מוצר, דגם או מספר הזמנה" value="'+esc(amazonPurchaseFilters.query)+'"></label>'+
 multiFilterMarkup('purchaseYear','שנה',years.slice().reverse().map(year=>({id:year,label:year})),amazonPurchaseFilters.year,'כל השנים')+
 multiFilterMarkup('purchaseCategory','קטגוריה',amazonPurchaseCategories,amazonPurchaseFilters.category,'כל הקטגוריות')+
 multiFilterMarkup('purchaseStatus','עדכון הזמנה',Object.entries(amazonPurchaseStatus).map(([id,label])=>({id,label})),amazonPurchaseFilters.status,'כל המצבים')+
 '<label>מתאריך<input id="purchaseFrom" type="date" value="'+esc(amazonPurchaseFilters.from)+'"></label><label>עד תאריך<input id="purchaseTo" type="date" value="'+esc(amazonPurchaseFilters.to)+'"></label><button id="purchaseReset">איפוס סינון</button></div>'+
 '<div class="purchaseTabs" role="tablist" aria-label="תצוגת רכישות">'+[['overview','סקירה וגרפים'],['orders','הזמנות'],['products','מה קנינו']].map(([id,label])=>'<button type="button" role="tab" id="purchaseTab-'+id+'" data-purchase-tab="'+id+'" aria-controls="purchaseResults" aria-selected="'+(amazonPurchaseTab===id)+'">'+label+'</button>').join('')+'</div>';
 for(const [id,key]of [['purchaseQuery','query'],['purchaseFrom','from'],['purchaseTo','to']]){
  $(id)[id==='purchaseQuery'?'oninput':'onchange']=event=>{amazonPurchaseFilters[key]=event.target.value;amazonPurchaseLimit=24;renderAmazonPurchaseResults();};
 }
 for(const [id,key]of [['purchaseYear','year'],['purchaseCategory','category'],['purchaseStatus','status']])bindMultiFilter(id,amazonPurchaseFilters[key],values=>{amazonPurchaseFilters[key]=values;amazonPurchaseLimit=24;renderAmazonPurchaseResults();});
 $('purchaseReset').onclick=()=>{amazonPurchaseFilters={year:null,from:'',to:'',category:null,status:null,query:''};amazonPurchaseLimit=24;renderAmazonPurchases(panel);};
 panel.querySelectorAll('[data-purchase-tab]').forEach(button=>button.onclick=()=>{amazonPurchaseTab=button.dataset.purchaseTab;amazonPurchaseLimit=24;renderAmazonPurchases(panel);});
 renderAmazonPurchaseResults();
}
function selectedAmazonPurchases(){return filterAmazonPurchases(amazonPurchaseData?.orders??[],amazonPurchaseFilters);}
function renderAmazonPurchaseResults(){
 const target=$('purchaseResults');if(!target||!amazonPurchaseData)return;
 target.setAttribute('role','tabpanel');target.setAttribute('aria-labelledby','purchaseTab-'+amazonPurchaseTab);
 if(amazonPurchaseFilters.from&&amazonPurchaseFilters.to&&amazonPurchaseFilters.from>amazonPurchaseFilters.to){target.innerHTML='<p class="purchaseAlert">תאריך הסיום צריך להיות אחרי תאריך ההתחלה.</p>';return;}
 const orders=selectedAmazonPurchases(),summary=summarizeAmazonPurchases(orders);
 if(!orders.length){target.innerHTML=equipmentEmpty('אין רכישות שמתאימות לסינון.');return;}
 const coverage=(summary.unknownAmount?(summary.unknownAmount===1?'הזמנה אחת ללא סכום אינה נכללת בסיכום הכספי. ':purchaseOrderCount(summary.unknownAmount)+' ללא סכום לא נכללות בסיכום הכספי. '):'')+(summary.cancelled?(summary.cancelled===1?'הזמנה אחת שבוטלה אינה נכללת בסכום הרכישות. ':purchaseOrderCount(summary.cancelled)+' שבוטלו אינן נכללות בסכום הרכישות. '):'');
 target.innerHTML='<div class="purchaseKpis"><section class="purchaseKpiMain"><span>שווי רכישות מתועד</span><strong dir="ltr">'+purchaseMoney(summary.amountCents)+'</strong><p>'+purchaseOrderCount(summary.priced)+' עם סכום · לפני זיכויים</p></section><section class="purchaseKpi"><span>הזמנות</span><strong>'+purchaseNumber(summary.orders)+'</strong><div class="purchaseKpiDivider"></div><span>יחידות עם כמות מפורשת</span><b>'+purchaseNumber(summary.quantity)+'</b></section><section class="purchaseKpi"><span>זיכויים שתועדו</span><strong class="purchaseRefundValue" dir="ltr">'+purchaseMoney(summary.refundsCents)+'</strong><p>'+purchaseOrderCount(orders.filter(o=>o.refunds.length).length)+' עם אישור זיכוי</p></section></div>'+
 (coverage?'<p class="purchaseCoverage">'+esc(coverage)+'</p>':'')+
 (amazonPurchaseTab==='overview'?purchaseOverview(orders,summary):amazonPurchaseTab==='orders'?purchaseOrdersSection(orders,false):purchaseProductsSection(summary))+
 '<div class="purchaseFootnote"><b>איך קוראים את הנתונים?</b><p>כל מספר הזמנה נספר פעם אחת. סינון לפי קטגוריות מציג הזמנות המכילות לפחות אחת מהקטגוריות שנבחרו; בהזמנה מעורבת מוצג הסכום המלא. הסכומים הם מתוך אישורי ההזמנה וכוללים מס ומשלוח כאשר נכללו באישור. זיכויים מוצגים בנפרד, גם אם בוצעו בשנה אחרת. כמויות הפריטים הן כמויות ההזמנה, לרבות מארזים, ואינן יתרות המחסן. מצב המשלוח מתבסס על המיילים שנמצאו ויכול להתייחס למשלוח חלקי.</p><p>זהו עדכון נתונים שנקרא מהמייל, ללא סנכרון רציף. היסטוריית המייל עשויה להיות חלקית; מידע חסר מוצג כחסר.</p></div>';
 target.querySelectorAll('[data-purchase-category]').forEach(button=>button.onclick=()=>{amazonPurchaseFilters.category=[button.dataset.purchaseCategory];setMultiFilterValue('purchaseCategory',amazonPurchaseFilters.category);amazonPurchaseLimit=24;renderAmazonPurchaseResults();});
 target.querySelectorAll('[data-purchase-month]').forEach(button=>button.onclick=()=>{const month=button.dataset.purchaseMonth;amazonPurchaseFilters.year=[month.slice(0,4)];amazonPurchaseFilters.from=month+'-01';amazonPurchaseFilters.to=new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5)),0,12)).toISOString().slice(0,10);setMultiFilterValue('purchaseYear',amazonPurchaseFilters.year);$('purchaseFrom').value=amazonPurchaseFilters.from;$('purchaseTo').value=amazonPurchaseFilters.to;amazonPurchaseLimit=24;renderAmazonPurchaseResults();});
 target.querySelectorAll('[data-purchase-open-tab]').forEach(button=>button.onclick=()=>{amazonPurchaseTab=button.dataset.purchaseOpenTab;renderAmazonPurchases($('panel'));});
 const more=$('purchaseMore');if(more)more.onclick=()=>{amazonPurchaseLimit+=24;renderAmazonPurchaseResults();};
}
function purchaseOverview(orders,summary){
 const months=summary.byMonth,max=Math.max(1,...months.map(m=>m.amountCents));
 const labels=months.filter((_,index)=>index%Math.max(1,Math.ceil(months.length/5))===0||index===months.length-1);
 return '<div class="purchaseCharts"><section class="purchaseCard purchaseTrend"><div class="purchaseCardHeading"><div><span class="eyebrow">לאורך זמן</span><h3>רכישות לפי חודש</h3></div><span class="purchaseCurrency">USD</span></div>'+(months.length?'<div class="purchaseMonthChart" style="--purchase-months:'+months.length+'">'+months.map(m=>'<div class="purchaseMonthColumn"><button type="button" data-purchase-month="'+m.month+'" style="height:'+Math.max(1,m.amountCents/max*100)+'%" aria-label="'+esc(m.month+' · '+purchaseMoney(m.amountCents))+'"><span>'+esc(m.month)+'<b dir="ltr">'+purchaseMoney(m.amountCents)+'</b></span></button></div>').join('')+'</div><div class="purchaseMonthLabels" aria-hidden="true">'+labels.map(m=>'<span>'+m.month.slice(5)+'/'+m.month.slice(2,4)+'</span>').join('')+'</div><p class="purchaseChartNote">בחירת עמודה מסננת לחודש. מוצגים חודשים עם סכום מתועד.</p>':equipmentEmpty('אין סכומים מתועדים בטווח שנבחר.'))+'</section>'+
 '<section class="purchaseCard"><div class="purchaseCardHeading"><div><span class="eyebrow">הרכב הרכש</span><h3>לפי קטגוריה</h3></div></div>'+purchaseDonut(summary)+'<p class="purchaseChartNote">הזמנה הכוללת כמה קטגוריות מוצגת כ״מעורבת״.</p></section></div>'+
 '<div class="purchaseLowerGrid"><section class="purchaseCard"><div class="purchaseCardHeading"><div><span class="eyebrow">היסטוריית הרכישות</span><h3>הזמנות אחרונות</h3></div><button data-purchase-open-tab="orders">לכל ההזמנות</button></div>'+purchaseOrdersSection(orders.slice(0,5),true)+'</section>'+
 '<section class="purchaseCard purchaseFrequent"><div class="purchaseCardHeading"><div><span class="eyebrow">מה קנינו שוב</span><h3>מוצרים לפי כמות</h3></div><button data-purchase-open-tab="products">לכל הפריטים</button></div>'+(summary.products.some(p=>p.quantity>0)?'<ol>'+summary.products.filter(p=>p.quantity>0).slice(0,6).map(p=>'<li><span dir="auto">'+esc(p.title)+'</span><b>'+purchaseNumber(p.quantity)+'</b></li>').join('')+'</ol><p class="purchaseChartNote">מוצגות כמויות שנכתבו במפורש. מארז נספר כפי שהוזמן.</p>':equipmentEmpty('לא נמצאו כמויות מפורשות בסינון הנוכחי.'))+'</section></div>';
}
function purchaseDonut(summary){
 if(!summary.amountCents)return equipmentEmpty('אין סכומים להצגת חלוקה.');
 let offset=0;
 const circles=summary.byCategory.map(group=>{const length=group.amountCents/summary.amountCents*100,markup='<circle cx="80" cy="80" r="60" pathLength="100" fill="none" stroke="'+purchaseCategory(group.id).color+'" stroke-width="22" stroke-dasharray="'+length+' '+(100-length)+'" stroke-dashoffset="'+(-offset)+'" transform="rotate(-90 80 80)"/>';offset+=length;return markup;}).join('');
 return '<div class="purchaseDonutWrap"><div class="purchaseDonut"><svg viewBox="0 0 160 160" role="img" aria-label="חלוקת שווי הרכישות לפי קטגוריה">'+circles+'</svg><div><b>'+summary.byCategory.length+'</b><span>קטגוריות</span></div></div><ul class="purchaseLegend">'+summary.byCategory.map(group=>'<li><button data-purchase-category="'+group.id+'" aria-label="'+esc('סינון לפי '+purchaseCategory(group.id).label)+'"><i style="background:'+purchaseCategory(group.id).color+'"></i><span>'+esc(purchaseCategory(group.id).label)+'</span><b dir="ltr">'+purchaseMoney(group.amountCents)+'</b></button></li>').join('')+'</ul></div>';
}
function purchaseOrdersSection(orders,compact){
 const shown=compact?orders:orders.slice(0,amazonPurchaseLimit);
 return (!compact?'<div class="purchaseListHeading"><h3>'+purchaseOrderCount(orders.length)+' בתצוגה</h3><span class="muted">לחצו על הזמנה לפירוט</span></div>':'')+'<div class="purchaseOrders">'+shown.map(purchaseOrderCard).join('')+'</div>'+(!compact&&shown.length<orders.length?'<button class="purchaseMore" id="purchaseMore">הצגת הזמנות נוספות</button>':'');
}
function purchaseOrderCard(order){
 const refund=order.refunds.reduce((sum,r)=>sum+r.amountCents,0),category=order.categories.length===1?purchaseCategory(order.categories[0]).label:'הזמנה מעורבת';
 return '<details class="purchaseOrder"><summary><div class="purchaseOrderName"><span class="purchaseOrderCategory">'+esc(category)+'</span><b dir="auto">'+esc(purchaseSummaryCardTitle(order))+'</b><span class="purchaseOrderId" dir="ltr">'+esc(order.id)+'</span></div><time>'+esc(purchaseDate(order.date))+(order.dateSource==='notice'?'<small>לפי ההודעה הראשונה שנמצאה</small>':'')+'</time><div class="purchaseOrderAmount"><strong dir="ltr">'+(order.amountCents===null?'לא צוין סכום':purchaseMoney(order.amountCents))+'</strong><span class="purchaseStatus purchaseStatus-'+order.status+'">'+esc(amazonPurchaseStatus[order.status])+'</span></div><span class="purchaseChevron" aria-hidden="true">⌄</span></summary>'+
 '<div class="purchaseOrderBody">'+(order.items.length?'<div class="purchaseItemHeaders"><span>מוצר</span><span>כמות</span><span>מחיר יחידה</span><span>עלות פריטים</span></div>'+order.items.map(item=>'<div class="purchaseItem"><div><span dir="auto">'+esc(item.title)+'</span><small>'+esc(purchaseCategory(item.category).label)+(item.detail==='partial'?' · שם חלקי מהאישור':'')+'</small></div><div><small>כמות</small><b>'+esc(item.quantity??'לא צוינה')+'</b></div><div><small>מחיר יחידה</small><b dir="ltr">'+(item.unitCents===null?'לא צוין':purchaseMoney(item.unitCents))+'</b></div><div><small>עלות פריטים</small><b dir="ltr">'+(item.quantity===null||item.unitCents===null?'לא צוינה':purchaseMoney(item.quantity*item.unitCents))+'</b></div></div>').join(''):'<p class="muted">שם המוצר והכמות לא נכללו באישורים שנמצאו להזמנה הזו.</p>')+
 '<p class="purchaseChartNote">מחירי הפריטים, כשפורטו, מוצגים לפני מס ומשלוח. סכום ההזמנה מוצג כפי שנכתב באישור.</p>'+
 (refund?'<div class="purchaseRefund"><b>זיכויים שתועדו: <span dir="ltr">'+purchaseMoney(refund)+'</span></b>'+order.refunds.map(r=>'<span>'+esc(new Date(r.date).toLocaleDateString('he-IL',{timeZone:'America/New_York'}))+' · <b dir="ltr">'+purchaseMoney(r.amountCents)+'</b>'+(r.provisional?' · זיכוי מוקדם לפי האישור':'')+'</span>').join('')+'</div>':'')+
 '<div class="purchaseOrderFoot"><div class="purchaseTimeline">'+order.events.map(event=>'<span>'+esc(amazonPurchaseEvent[event.kind])+' · '+esc(new Date(event.date).toLocaleDateString('he-IL',{timeZone:'America/New_York'}))+'</span>').join('')+'</div><a target="_blank" rel="noopener noreferrer" href="https://www.amazon.com/your-orders/order-details?orderID='+encodeURIComponent(order.id)+'">פתיחה באמזון</a></div></div></details>';
}
function purchaseProductsSection(summary){
 const products=summary.products,shown=products.slice(0,amazonPurchaseLimit);
 return '<div class="purchaseListHeading"><h3>מה קנינו</h3><span class="muted">פריטים זהים מאוחדים לפי השם שתועד · כמויות הזמנה</span></div><p class="purchaseChartNote">העלות כוללת רק שורות שנמצאו להן מחיר וכמות, לפני מס ומשלוח. היא עשויה להיות חלקית.</p>'+
 (shown.length?'<div class="purchaseProducts">'+shown.map(p=>'<article><div><span class="purchaseOrderCategory">'+esc(purchaseCategory(p.category).label)+'</span><h4 dir="auto">'+esc(p.title)+'</h4><span class="muted">'+purchaseOrderCount(new Set(p.orderIds).size)+'</span></div><div><small>כמות מפורשת</small><b>'+((p.quantity||!p.unknownQuantity)?purchaseNumber(p.quantity):'לא צוינה')+'</b>'+(p.unknownQuantity?'<small>חסרה כמות ב־'+p.unknownQuantity+' שורות</small>':'')+'</div><div><small>עלות פריטים ידועה</small><b dir="ltr">'+(p.pricedLines?purchaseMoney(p.knownCents):'לא צוינה')+'</b>'+(p.pricedLines&&p.pricedLines<p.lines?'<small>מחיר חלקי</small>':'')+'</div></article>').join('')+'</div>':equipmentEmpty('לא נמצאו שמות מוצרים באישורים שנבחרו.'))+
 (shown.length<products.length?'<button class="purchaseMore" id="purchaseMore">הצגת פריטים נוספים</button>':'');
}
function exportAmazonPurchases(){
 if(!amazonPurchaseData)return;
 const csv=amazonPurchaseCsv(selectedAmazonPurchases()),url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'})),link=document.createElement('a');
 link.href=url;link.download='shahar-hadash-amazon-purchases.csv';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
