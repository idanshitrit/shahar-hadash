function renderWarehouseOrders(){
 if(!Array.isArray(state.orders)){
  $('orderList').innerHTML='<div class="orderListHeading"><h2>ציוד להזמנה</h2></div><p class="orderListIntro">רשימת ההזמנה מתעדכנת. אפשר לרענן בעוד רגע.</p>';
  return;
 }
 const list=$('orderList'),entries=state.orders??[];
 list.innerHTML='<div class="orderListHeading"><div><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M3 4h2l3 12h10l3-9H6m4 13h.01M18 20h.01"/></svg><h2>ציוד להזמנה</h2></div><span class="orderListCount" aria-label="'+entries.length+' סוגי ציוד להזמנה">'+entries.length+'</span></div>'+
  '<p class="orderListIntro">הכמות שחסרה להשלמת המינימום</p>'+
  (entries.length?'<ul class="orderListItems" aria-label="רשימת ציוד להזמנה">'+entries.map(entry=>{
   const known=Number.isSafeInteger(entry.quantity);
   const title=esc('כמות להזמנה של '+entry.name);
   const amount=entry.canEditQuantity?'<button type="button" class="orderQuantity'+(known?'':' orderQuantityUnset')+'" data-order-quantity="'+esc(entry.key)+'" aria-label="'+title+'" title="עריכת כמות להזמנה">'+(known?'<b>'+entry.quantity+'</b><small>להזמנה</small>':'<span>קביעת<br>כמות</span>')+'</button>':
    '<span class="orderQuantity" aria-label="'+title+'"><b>'+entry.quantity+'</b><small>להזמנה</small></span>';
   const detail=entry.minimum!==null?'במלאי '+entry.available+' · מינימום '+entry.minimum:entry.context;
   return '<li class="orderListItem '+entry.status+'" data-order-key="'+esc(entry.key)+'"><div class="orderListItemInfo"><b dir="auto">'+esc(entry.name)+'</b><small>'+esc(detail)+'</small>'+
    (entry.minimum!==null&&entry.context?'<small>'+esc(entry.context)+'</small>':'')+
    (entry.locations.length?'<small class="orderListShelves">מדף <bdi>'+esc(entry.locations.join(', '))+'</bdi></small>':'')+
    (entry.purchaseUrl?'<a class="amazonPurchase" href="'+esc(entry.purchaseUrl)+'" target="_blank" rel="noopener noreferrer" aria-label="'+esc('חיפוש לרכישה באמזון: '+entry.purchaseCode)+'" title="'+esc('חיפוש המק״ט '+entry.purchaseCode+' באמזון')+'">Amazon</a>':'')+'</div>'+amount+'</li>';
  }).join('')+'</ul>':'<p class="orderListEmpty">המלאי עומד בספים שהוגדרו.</p>')+
  (entries.some(entry=>entry.quantity===null)?'<p class="orderListHint">לפריטים ללא ספירה מספרית, אפשר לקבוע כמות להזמנה בלחיצה.</p>':'');
 list.querySelectorAll('[data-order-quantity]').forEach(button=>button.onclick=()=>{
  const entry=entries.find(row=>row.key===button.dataset.orderQuantity);
  openEditor('orderQuantity','ציוד להזמנה · '+entry.name,
   '<p class="printerStockHint">הפריט מסומן בחוסר. הכמות להזמנה נשמרת בנפרד מספירת המלאי.</p>'+
   '<label>כמות להזמנה<input name="quantity" type="number" min="1" max="100000" required value="'+esc(entry.quantity??'')+'"></label>','שמירת כמות להזמנה');
  editorContext={item:entry.key,expectedQuantity:entry.expectedQuantity};
 });
}
