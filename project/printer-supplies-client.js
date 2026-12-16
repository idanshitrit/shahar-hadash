function stockMode(key){return key==='compare'?'deployed':['printers','deployed','warehouse'].includes(key)?key:'all';}
let inventoryMode=legacyMappingLink?'deployed':stockMode(new URLSearchParams(location.search).get('stock'));
let printerSearch='',printerCategory=null,printerShortages=false;
function inventoryModes(){
 const active=view==='journal'?'journal':inventoryMode==='printers'?'all':inventoryMode;
 const modes=[['all','כל הציוד'],['warehouse','מחסן'],['journal','תנועות'],['deployed','ציוד פרוס']];
 const main='<div class="inventoryModes" role="group" aria-label="תצוגת ציוד">'+modes.map(([key,label])=>'<button type="button" data-inventory-mode="'+key+'" aria-pressed="'+(active===key)+'">'+label+'</button>').join('')+'</div>';
 if(active!=='all'||!state.printerSupplies)return main;
 const sections=[['all','קטלוג מלא','/warehouse'],['printers','טונרים ומיכלי פסולת','/warehouse?stock=printers']];
 return main+'<nav class="catalogSubnav" aria-label="קטגוריות בתוך כל הציוד">'+sections.map(([key,label,url])=>'<a href="'+url+'" data-equipment-link'+(inventoryMode===key?' aria-current="page"':'')+'>'+label+'</a>').join('')+'</nav>';
}
function bindInventoryModes(panel){
 const subnav=panel.querySelector('.catalogSubnav');if(subnav)bindEquipmentLinks(subnav);
 panel.querySelectorAll('[data-inventory-mode]').forEach(button=>button.onclick=()=>{
  if(button.dataset.inventoryMode==='journal'){if(view!=='journal')routeEquipment('journal');return;}
  if(view==='journal'){routeEquipment('inventory',button.dataset.inventoryMode);return;}
  inventoryMode=button.dataset.inventoryMode;
  const url=new URL(location.href);url.searchParams.set('view','inventory');
  if(inventoryMode!=='all')url.searchParams.set('stock',inventoryMode);else url.searchParams.delete('stock');
  history.replaceState(null,'',url);renderPanel();
 });
}
function printerSupplyFor(item){
 return state.printerSupplies?.groups.flatMap(group=>group.supplies).find(supply=>supply.key===item.printerSupplyKey);
}
function amazonPurchaseLink(code,description=''){
 const label='חיפוש לרכישה באמזון: '+code;
 return '<a class="amazonPurchase" href="'+esc(amazonPartUrl(code,description))+'" target="_blank" rel="noopener noreferrer" aria-label="'+esc(label)+'" title="'+esc(label)+'"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M3 4h2l3 12h10l3-9H6m4 13h.01M18 20h.01"/></svg>Amazon</a>';
}
function printerCompatibility(supply){
 const family=state.printerSupplies?.groups.find(group=>group.id===supply.group);
 return '<details class="printerSupplyDetails"><summary>דגמים, מק״טים והתאמה</summary>'+(family?'<p dir="auto">'+esc(family.label)+'</p>':'')+'<ul>'+supply.skus.map(sku=>
  '<li><bdi>'+esc(sku.code)+'</bdi>'+(sku.label?' · '+esc(sku.label):'')+amazonPurchaseLink(sku.code,supply.name)+'</li>').join('')+'</ul>'+
  (supply.note?'<p>'+esc(supply.note)+'</p>':'')+'<a href="'+esc(supply.source)+'" target="_blank" rel="noopener noreferrer">פרטי היצרן</a></details>';
}
function printerPolicyEditor(key){
 const supply=state.printerSupplies.groups.flatMap(group=>group.supplies).find(entry=>entry.key===key);
 if(!supply)return;
 const fixed=Number.isSafeInteger(supply.minimumDefault);
 openEditor('printerSupplyMinimum','מינימום · '+supply.name,
  '<p class="printerStockHint">'+(fixed?'מינימום קבוע למדפסת בלשכה: <b>'+supply.suggestedMinimum+'</b> מכל סוג.':'מינימום מוצע לפי המדפסות במיפוי: <b>'+supply.suggestedMinimum+'</b>. במצב אוטומטי הוא מתעדכן עם מספר המדפסות.')+'</p>'+
  '<label>שיטת חישוב<select name="mode"><option value="auto">'+(fixed?'ברירת מחדל קבועה':'אוטומטי לפי המיפוי')+'</option><option value="manual">מינימום לבחירתי</option></select></label>'+
  '<label id="printerManualMinimum">מינימום רצוי<input name="minimum" type="number" min="0" max="100000" required value="'+supply.minimum+'"></label>',
  'שמירת מינימום');
 const form=$('editor');form.elements.mode.value=supply.mode;
 const adjust=()=>{const manual=form.elements.mode.value==='manual';$('printerManualMinimum').hidden=!manual;form.elements.minimum.disabled=!manual;};
 form.elements.mode.onchange=adjust;adjust();
 editorContext={key:supply.key,expectedPolicy:supply.mode==='auto'?{mode:'auto'}:{mode:'manual',minimum:supply.minimum}};
}
function printerSupplyRow(supply){
 const item=supply.items.length===1&&state.items.find(entry=>entry.id===supply.items[0].id);
 const statusClass={good:'stockGood',warn:'stockWarn',bad:'stockBad'}[supply.status];
 const color=supply.color?'<span class="tonerSwatch '+supply.color+'" aria-hidden="true"></span>':'<svg class="printerWasteMark" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M7 3h10v5l3 3v10H4V11l3-3V3zm0 5h10M8 15h8m-8 3h5"/></svg>';
 const shortfall=supply.deficit?'<span class="deficit">להשלמה: '+supply.deficit+'</span>':'';
 const shelves=[...new Set(supply.items.flatMap(entry=>entry.locations))];
 const ratio=supply.minimum?Math.min(100,Math.round(supply.available/supply.minimum*100)):100;
 const quantity=item?quantityStock(item):'<span class="countEditor '+statusClass+'" aria-label="'+esc('כמות כוללת של '+supply.name)+'">'+supply.available+'</span>';
 const records=supply.items.length>1?'<details class="printerSupplyRecords"><summary>עדכון '+supply.items.length+' רשומות מלאי</summary>'+supply.items.map(record=>
  '<button type="button" data-count="'+esc(record.id)+'"><span>'+esc(record.name)+'</span><b>'+record.count+'</b></button>').join('')+'</details>':'';
 return '<div class="printerSupplyRow" data-printer-supply="'+supply.key+'" data-stock-status="'+supply.status+'"><div><div class="printerSupplyTitle">'+productArt(supply.name,supply.category)+color+'<span dir="auto">'+esc(supply.name)+'</span></div>'+
  '<div class="printerSupplyMeta">'+shortfall+(shelves.length?'<span>מדפים: <bdi>'+esc(shelves.join(', '))+'</bdi></span>':'')+amazonPurchaseLink(supply.skus[0].code,supply.name)+'</div>'+
  '<div class="printerSupplyMeter '+supply.status+'" role="meter" aria-label="'+esc('מלאי מול מינימום: '+supply.name)+'" aria-valuemin="0" aria-valuemax="'+Math.max(1,supply.minimum)+'" aria-valuenow="'+Math.min(supply.available,Math.max(1,supply.minimum))+'" aria-valuetext="'+supply.available+' במלאי, מינימום '+supply.minimum+'"><span style="width:'+ratio+'%"></span></div>'+printerCompatibility(supply)+'</div>'+
  '<div class="printerSupplyValues"><div class="printerSupplyQty"><small>במלאי</small>'+quantity+'</div><button class="printerMinimum" type="button" data-printer-minimum="'+supply.key+'" aria-label="'+esc('עריכת מינימום של '+supply.name)+'" title="'+esc(supply.mode==='auto'?'מינימום אוטומטי לפי המיפוי':'מינימום ידני')+'"><span>מינימום</span><b>'+supply.minimum+'</b></button></div>'+records+'</div>';
}
function renderPrinterGroups(){
 const snapshot=state.printerSupplies,query=printerSearch.trim().toLowerCase();
 const cards=snapshot.groups.map(group=>{
  const relevant=group.supplies.filter(supply=>
   matchesMultiSelection(supply.category,printerCategory)&&
   (!printerShortages||supply.deficit>0)&&
   (!query||[group.label,...Object.keys(group.models),supply.name,...supply.skus.map(sku=>sku.code),...supply.items.map(item=>item.name)].join(' ').toLowerCase().includes(query)));
  if(!relevant.length)return '';
  const shortage=group.supplies.filter(supply=>supply.deficit>0).length;
  const modelList=Object.entries(group.models).map(([name,count])=>name+' × '+count).join(' · ')||group.usageLabel||'ללא מדפסות במיפוי';
  return '<article class="printerFamily" aria-label="'+esc(group.label)+'"><div class="printerFamilyHeader"><div><h3 dir="auto">'+esc(group.label)+'</h3><p dir="auto">'+esc(modelList)+'</p><p>'+(shortage?(shortage===1?'סוג אחד להשלמה':shortage+' סוגים להשלמה'):'המלאי עומד במינימום')+'</p></div><div class="printerFamilyCount"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M6 9V3h12v6M6 17H3V9h18v8h-3M6 14h12v7H6zM17 12h1"/></svg><b>'+esc(group.usageLocation||group.printerCount)+'</b></div></div>'+
   relevant.map(printerSupplyRow).join('')+'</article>';
 }).join('');
 $('printerGroups').innerHTML=cards||'<p class="empty">אין פריטים שמתאימים לסינון.</p>';
 $('printerGroups').querySelectorAll('[data-count]').forEach(button=>button.onclick=()=>openCount(button.dataset.count));
 $('printerGroups').querySelectorAll('[data-printer-minimum]').forEach(button=>button.onclick=()=>printerPolicyEditor(button.dataset.printerMinimum));
}
function renderPrinterSupplies(panel,actions){
 const snapshot=state.printerSupplies;
 panel.innerHTML='<div class="tools" id="inventoryHeading"><h2>תמונת ציוד מאוחדת</h2></div>'+inventoryModes()+
  '<div class="printerSummary" aria-label="סיכום מלאי מדפסות"><div class="printerMetric"><span>מדפסות במיפוי</span><strong>'+snapshot.printerCount+'</strong><small>'+snapshot.groups.length+' משפחות מלאי משותפות</small></div><div class="printerMetric"><span>סוגים במינימום</span><strong>'+(snapshot.supplyCount-snapshot.shortageCount)+' <small>/ '+snapshot.supplyCount+'</small></strong><small>טונרים ומיכלים זמינים</small></div><div class="printerMetric"><span>סוגים להשלמה</span><strong>'+snapshot.shortageCount+'</strong><small>'+snapshot.zeroCount+' מתוכם בכמות אפס</small></div></div>'+
  (snapshot.missingCount?'<div class="printerSetup"><p>'+snapshot.missingCount+' סוגים מתאימים למיפוי טרם נוספו למלאי. הם ייפתחו באפס, והכמויות הקיימות יישמרו.</p>'+(state.user.role==='admin'?'<button id="configurePrinterSupplies" class="primary">השלמת הקטלוג</button>':'<span>מנהל יכול להשלים את הקטלוג.</span>')+'</div>':'')+
  (snapshot.unmatched?'<p class="notice">ל־'+snapshot.unmatched+' מדפסות לא נמצא דגם בקטלוג. מלאי המדפסות המזוהות מוצג כאן.</p>':'')+
  '<div class="printerToolbar"><input id="printerSearch" aria-label="חיפוש טונר, מיכל פסולת או דגם מדפסת" placeholder="חיפוש טונר, מק״ט או דגם מדפסת">'+multiFilterMarkup('printerCategory','סוג פריט מדפסות',[{id:'toner',label:'טונרים'},{id:'waste',label:'מיכלי פסולת'}],printerCategory,'טונרים ומיכלי פסולת')+' <button type="button" id="printerShortages" aria-pressed="'+printerShortages+'">רק חוסרים</button></div>'+
  '<div class="printerLegend" aria-label="מקרא צבעי מלאי"><span><i></i>עומד במינימום</span><span><i class="orange"></i>מתחת למינימום</span><span><i class="red"></i>אזל מהמלאי</span></div><div id="printerGroups" class="printerGroups"></div>';
 $('inventoryHeading').append(actions);bindInventoryModes(panel);
 $('printerSearch').value=printerSearch;
 $('printerSearch').oninput=event=>{printerSearch=event.target.value;renderPrinterGroups();};
 bindMultiFilter('printerCategory',printerCategory,values=>{printerCategory=values;renderPrinterGroups();});
 $('printerShortages').onclick=event=>{printerShortages=!printerShortages;event.currentTarget.setAttribute('aria-pressed',String(printerShortages));renderPrinterGroups();};
 if($('configurePrinterSupplies'))$('configurePrinterSupplies').onclick=()=>openEditor('printerSuppliesConfigure','השלמת מלאי המדפסות',
  '<p>סוגי הטונרים ומיכלי הפסולת החסרים יתווספו בכמות <b>0</b>. רשומות קיימות יקושרו למשפחה המתאימה, בלי לשנות את שמן, הכמויות או המדפים.</p>','הוספה למלאי');
 renderPrinterGroups();
}
