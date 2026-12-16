const equipmentIcons={home:'<path d="m3 10 9-7 9 7v11H3V10Z"/><path d="M9 21v-8h6v8"/>',equipment:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',transfer:'<path d="M3 7h17m-4-4 4 4-4 4M21 17H4m4-4-4 4 4 4"/>',scrap:'<path d="M3 8h18v12H3zm0 0 3-5h12l3 5M12 11v6m-3-3 3 3 3-3"/>',orders:'<path d="M3 4h2l3 12h10l3-9H6m4 13h.01M18 20h.01"/>',team:'<circle cx="9" cy="7" r="4"/><path d="M2 21v-4a7 7 0 0 1 14 0v4M17 4a4 4 0 0 1 0 8m2 2c3 1 3 4 3 7"/>',unit:'<path d="M3 21h18M5 21V3h14v18M9 7h1m4 0h1m-6 4h1m4 0h1m-6 4h1m4 0h1"/>',box:'<path d="m3 7 9-4 9 4v12l-9 3-9-3V7zm0 0 9 4 9-4M12 11v11M7 5l10 4"/>',edit:'<path d="m4 16-1 5 5-1L20 8l-4-4L4 16zm9-9 4 4"/>',plus:'<path d="M12 5v14M5 12h14"/>',check:'<path d="m5 12 4 4L20 5"/>',download:'<path d="M12 3v12m-4-4 4 4 4-4M4 16v5h16v-5"/>'};
const eqIcon=(key,cls='')=>'<svg class="eqIcon '+cls+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(equipmentIcons[key]??equipmentIcons.equipment)+'</svg>';
let equipmentSearch='',equipmentCategory=null,selectedEquipmentUnit='',orderTab=procurementTab(new URLSearchParams(location.search).get('tab')),movementFrom='',movementTo='',movementUnit=null;
const eqNumber=value=>Number(value??0).toLocaleString('he-IL');
const eqDate=value=>new Date(value).toLocaleString('he-IL',{timeZone:'America/New_York',dateStyle:'short',timeStyle:'short'});
function equipmentButton(label,attr,value,icon='edit'){return '<button class="inventoryAction" type="button" '+attr+'="'+esc(value)+'" aria-label="'+esc(label)+'" title="'+esc(label)+'">'+eqIcon(icon)+'</button>';}
function equipmentEmpty(message){return '<div class="equipmentEmpty">'+eqIcon('box')+'<p>'+esc(message)+'</p></div>';}
function equipmentDateFilters(){return '<label>מתאריך<input id="movementFrom" type="date" value="'+esc(movementFrom)+'"></label><label>עד תאריך<input id="movementTo" type="date" value="'+esc(movementTo)+'"></label>'+multiFilterMarkup('movementUnit','יחידה',state.equipment.units.map(unit=>({id:unit.label,label:unit.label})),movementUnit,'כל היחידות');}
function bindEquipmentDateFilters(){for(const id of ['movementFrom','movementTo'])$(id).onchange=event=>{if(id==='movementFrom')movementFrom=event.target.value;if(id==='movementTo')movementTo=event.target.value;renderPanel();};bindMultiFilter('movementUnit',movementUnit,values=>{movementUnit=values;renderPanel();});}
function overviewWork(data){
 const active=data.procurement.filter(r=>r.status==='ordered');
 const tracked=new Set(active.map(r=>r.key).filter(Boolean));
 const needs=(data.orders??[]).filter(order=>!tracked.has(order.key));
 const scrap=data.scrap.filter(r=>r.status!=='נגרט');
 return [
  [needs.length,'חוסרים ללא הזמנה במעקב','orders','orders'],
  [active.length,'הזמנות במעקב','transfer','orders&tab=ordered'],
  [scrap.length,'רשומות ממתינות לגריטה','scrap','scrap']
 ].filter(([n])=>n>0);
}
function renderEquipmentOverview(panel){
 const summary=state.equipment.summary,work=overviewWork(state);
 const today=new Date().toLocaleDateString('he-IL',{timeZone:'America/New_York',weekday:'long',day:'numeric',month:'long'});
 const rows=[
  ['orders','חוסרים ללא הזמנה','אין חוסרים ללא הזמנה','orders'],
  ['orders&tab=ordered','הזמנות במעקב','אין הזמנות פתוחות','transfer'],
  ['scrap','ממתינים לגריטה','אין גריטות ממתינות','scrap']
 ].map(([route,label,empty,icon])=>{
  const n=work.find(row=>row[3]===route)?.[0]??0;
  return '<a class="workLine" data-equipment-link href="/warehouse?view='+route+'"><i>'+eqIcon(icon)+'</i><span>'+label+'</span>'+(n?'<strong>'+eqNumber(n)+'</strong>':'<small aria-label="'+empty+'">'+eqIcon('check')+' אין כרגע</small>')+'<span aria-hidden="true">‹</span></a>';
 }).join('');
 panel.innerHTML='<div class="overviewWelcome"><div><p class="eyebrow">'+esc(today)+'</p><h1>תמונת הציוד</h1></div></div>'+
 '<div class="homeDesk"><section class="homeStock" aria-label="סיכום ציוד"><div class="stockLinks">'+
 '<a data-equipment-link href="/warehouse?stock=warehouse"><span>'+eqIcon('box')+' במחסן</span><strong>'+eqNumber(summary.warehouseCounted)+'</strong><small>פריטים שנספרו</small></a>'+
 '<a data-equipment-link href="/warehouse?stock=deployed"><span>'+eqIcon('unit')+' ציוד פרוס</span><strong>'+eqNumber(summary.deployed)+'</strong><small>פריטים ביחידות</small></a></div>'+
 '<a class="openCatalog" data-equipment-link href="/warehouse">לכל הציוד ←</a>__DESKTOP__</section>'+
 '<section class="homeWork"><h2>לטיפול ומעקב</h2>'+rows+'</section>'+
 '<section class="homeQuick"><h2>פעולות מהירות</h2><div>'+
 '<button id="homeAdd">'+eqIcon('plus')+'הוספת פריט</button><button id="homeMove">'+eqIcon('edit')+'רישום תנועה</button>'+
 '<a data-equipment-link href="/warehouse?view=journal">'+eqIcon('transfer')+'יומן תנועות</a><a data-equipment-link href="/warehouse?stock=printers">'+eqIcon('equipment')+'טונרים ומיכלי פסולת</a>'+
 '</div></section></div>';
 $('homeAdd').onclick=()=>openItem();
 $('homeMove').onclick=()=>openEquipmentMovementChooser();
 bindEquipmentLinks(panel);
}
function bindEquipmentLinks(root){root.querySelectorAll('[data-equipment-link]').forEach(link=>link.onclick=event=>{event.preventDefault();navigateEquipment(new URL(link.href));});}
function equipmentSearchToolbar(){return '<div class="equipmentFilters"><input id="equipmentSearch" aria-label="חיפוש ציוד" placeholder="חיפוש ציוד, דגם או סוג" value="'+esc(equipmentSearch)+'">'+multiFilterMarkup('equipmentCategory','קטגוריית ציוד',state.equipment.categories,equipmentCategory,'כל הקטגוריות')+'</div>';}
function bindEquipmentSearch(){ $('equipmentSearch').oninput=event=>{equipmentSearch=event.target.value;renderEquipmentRows();};bindMultiFilter('equipmentCategory',equipmentCategory,values=>{equipmentCategory=values;renderEquipmentRows();}); }
function renderEquipmentCatalog(panel,actions){
 panel.innerHTML='<div class="tools" id="inventoryHeading"><h2>תמונת ציוד מאוחדת</h2></div>'+inventoryModes()+equipmentSearchToolbar()+'<div id="equipmentRows"></div>';
 $('inventoryHeading').append(actions);bindInventoryModes(panel);bindEquipmentSearch();renderEquipmentRows();
}

function mapMatch(type,unit=''){
 const clean=v=>String(v).toLowerCase().replace(/["״׳']/g,'');
 const named=clean(equipmentSearch).match(/משן\s*(\d+)/);
 if(unit&&named&&clean(unit).match(/משן\s*(\d+)/)?.[1]!==named[1])return false;
 const hay=clean([type.label,type.model,type.network,unit,...type.records.map(r=>r.name)].join(' '));
 return matchesMultiSelection(type.category,equipmentCategory)&&clean(equipmentSearch).trim().split(/\s+/).every(word=>hay.includes(word));
}
function mapReset(){
 equipmentSearch='';equipmentCategory=null;renderPanel();
}
function openUnitMap(id){
 selectedEquipmentUnit=id;equipmentSearch='';equipmentCategory=null;routeEquipment('inventory','deployed');
}
function renderEquipmentRows(){

 if(inventoryMode==='deployed'){renderEquipmentUnitRows();return;}
 const q=equipmentSearch.trim().toLowerCase(),rows=state.equipment.catalog.filter(type=>(type.records.length||type.deployed)&&matchesMultiSelection(type.category,equipmentCategory)&&[type.label,type.model,type.network,...type.records.map(record=>record.name)].some(value=>String(value).toLowerCase().includes(q)));
 $('equipmentRows').innerHTML=table(['סוג ציוד','במחסן','פרוס ביחידות','סה״כ כמות ידועה','פעולות'],rows.map(type=>'<tr><td>'+productTitle(type.label,'<b>'+esc(type.label)+'</b>',type.kind)+'<small class="equipmentCategoryLabel">'+esc(state.equipment.categories.find(category=>category.id===type.category)?.label)+'</small>'+(type.records.length?'<details class="equipmentRecords"><summary>'+type.records.length+' רשומות מחסן</summary>'+type.records.map(record=>'<div><span>'+esc(record.name)+'</span><b>'+esc(record.kind==='asset'?record.count:record.stock)+'</b></div>').join('')+'</details>':'')+'</td><td>'+(type.warehouse===null?'<span class="muted">לפי מצב מלאי</span>':eqNumber(type.warehouse))+'</td><td><b>'+eqNumber(type.deployed)+'</b>'+(type.units.length?'<details class="equipmentRecords"><summary>'+type.units.length+' יחידות</summary>'+type.units.map(unit=>'<div><span>'+esc(unit.label)+'</span><b>'+eqNumber(unit.count)+'</b></div>').join('')+'</details>':'')+'</td><td>'+ (type.total===null?'—':eqNumber(type.total))+'</td><td><div class="inventoryRowActions">'+equipmentButton('העברה בין המחסן ליחידה','data-type-transfer',type.id,'transfer')+'</div></td></tr>'),'אין ציוד שמתאים לחיפוש.');
 $('equipmentRows').querySelectorAll('[data-type-transfer]').forEach(button=>button.onclick=()=>openEquipmentTransfer('',undefined,button.dataset.typeTransfer));
}
function renderEquipmentUnits(panel,actions){
 const units=state.equipment.units;
 if(!units.some(unit=>unit.id===selectedEquipmentUnit))selectedEquipmentUnit=(units.find(unit=>unit.label==='מש״ן 15'&&unit.total>0)??units.find(unit=>unit.total>0)??units[0])?.id??'';
 panel.innerHTML='<div class="tools" id="inventoryHeading"><h2>ציוד פרוס לפי יחידה</h2><div class="equipmentTools"><button id="newEquipmentUnit" aria-label="הוספת יחידה" title="הוספת יחידה">'+eqIcon('unit')+'</button><button id="newEquipmentCount" class="primary">'+eqIcon('plus')+' רישום כמות</button></div></div>'+inventoryModes()+'<div class="mapPicker"><label>מעבר ליחידה<select id="mapPick">'+units.map(u=>'<option value="'+esc(u.id)+'">'+esc(u.label)+' · '+eqNumber(u.total)+'</option>').join('')+'</select></label><button id="clearUnit">איפוס סינון</button></div><div class="unitWorkspace"><aside class="unitIndex" aria-label="יחידות">'+units.map(unit=>'<button data-unit="'+esc(unit.id)+'" aria-current="'+(unit.id===selectedEquipmentUnit)+'"><span>'+esc(unit.label)+'</span><b>'+eqNumber(unit.total)+'</b></button>').join('')+'</aside><div><div class="unitHeading" id="unitHeading"></div>'+equipmentSearchToolbar()+'<div id="equipmentRows"></div></div></div>';
 bindInventoryModes(panel);bindEquipmentSearch();
 panel.querySelectorAll('[data-unit]').forEach(button=>button.onclick=()=>{selectedEquipmentUnit=button.dataset.unit;renderPanel();});
 $('mapPick').value=selectedEquipmentUnit;$('mapPick').onchange=e=>{selectedEquipmentUnit=e.target.value;renderPanel()};$('clearUnit').onclick=mapReset;
 $('newEquipmentUnit').onclick=()=>openEditor('equipmentUnit','הוספת יחידה','<label>שם יחידה<input name="label" maxlength="60" required placeholder="מש״ן 16"></label>','הוספת יחידה');
 $('newEquipmentCount').onclick=()=>openEquipmentCount();renderEquipmentUnitRows();
}
function renderEquipmentUnitRows(){
 const unit=state.equipment.units.find(unit=>unit.id===selectedEquipmentUnit);if(!unit){$('equipmentRows').innerHTML=equipmentEmpty('הוסיפו יחידה כדי להתחיל.');return;}
 $('unitHeading').innerHTML='<div><h3>'+esc(unit.label)+'</h3><span class="muted">' +Object.values(unit.counts).filter(n=>n>0).length+' סוגי ציוד · לחצו על כמות לעדכון</span></div><strong>'+eqNumber(unit.total)+'<small>יחידות ציוד</small></strong>';
 const rows=state.equipment.catalog.filter(type=>unit.counts[type.id]>0&&mapMatch(type));
 $('equipmentRows').innerHTML=table(['ציוד','קטגוריה','כמות','פעולות'],rows.map(type=>'<tr><td>'+productTitle(type.label,'<b>'+esc(type.label)+'</b>',type.kind)+'</td><td>'+esc(state.equipment.categories.find(category=>category.id===type.category)?.label)+'</td><td><button class="countEditor stockGood" data-unit-count="'+esc(type.id)+'" aria-label="'+esc('עדכון כמות של '+type.label+' ביחידה')+'">'+eqNumber(unit.counts[type.id])+'</button></td><td><div class="inventoryRowActions">'+equipmentButton('החזרה למחסן','data-unit-return',type.id,'transfer')+equipmentButton('העברה לגריטה','data-unit-scrap',type.id,'scrap')+'</div></td></tr>'),'אין ציוד רשום שמתאים לסינון ביחידה זו.');
 $('equipmentRows').querySelectorAll('[data-unit-count]').forEach(button=>button.onclick=()=>openEquipmentCount(button.dataset.unitCount));
 $('equipmentRows').querySelectorAll('[data-unit-return]').forEach(button=>button.onclick=()=>openEquipmentTransfer('','return',button.dataset.unitReturn,unit.id));
 $('equipmentRows').querySelectorAll('[data-unit-scrap]').forEach(button=>button.onclick=()=>openEquipmentScrap(button.dataset.unitScrap,unit.id));
}
function openEquipmentCount(typeId='',unitId=selectedEquipmentUnit){
 const unit=state.equipment.units.find(unit=>unit.id===unitId);if(!unit)return;
 openEditor('equipmentCount','ספירת ציוד · '+unit.label,'<label>סוג ציוד<select name="typeId" required><option value="">בחירה</option>'+state.equipment.catalog.map(type=>'<option value="'+esc(type.id)+'">'+esc(type.label)+'</option>').join('')+'</select></label><label>כמות בפועל ביחידה<input name="count" type="number" required min="0" max="100000" value="0" inputmode="numeric"></label><div class="transferBalance" role="status" id="countDiff"></div><p class="muted">ספירה מעדכנת את הכמות ביחידה בלבד. להעברה מהמחסן, השתמשו ברישום העברה.</p><button type="button" id="newEquipmentType">הוספת סוג ציוד</button>','שמירת ספירה');
 const form=$('editor');form.elements.typeId.value=typeId;
 const sync=()=>{const current=unit.counts[form.elements.typeId.value]??0;form.elements.count.value=current;editorContext={unit:unit.id,expectedCount:current};
 const preview=()=>{
  const n=form.elements.count.valueAsNumber,d=n-current;
  $('countDiff').textContent=!form.elements.typeId.value?'בחרו ציוד להצגת הכמות הרשומה':!form.elements.count.validity.valid?'יש להזין כמות שלמה ותקינה':'כמות רשומה '+current+' · '+(d===0?'ללא שינוי':(d>0?'תוספת של ':'הפחתה של ')+Math.abs(d))+(n===0&&current?' · הציוד יוסר מרשימת היחידה':'');
 };
 form.elements.count.oninput=preview;preview();
 };form.elements.typeId.onchange=sync;sync();
 $('newEquipmentType').onclick=()=>openEditor('equipmentType','סוג ציוד נוסף','<label>סוג / דגם ציוד<input name="label" required maxlength="100"></label><label>קטגוריה<select name="category">'+state.equipment.categories.map(category=>'<option value="'+category.id+'">'+esc(category.label)+'</option>').join('')+'</select></label>','הוספת סוג ציוד');
}
function openEquipmentScrap(typeId,unitId){
 const unit=state.equipment.units.find(unit=>unit.id===unitId),type=state.equipment.catalog.find(type=>type.id===typeId);if(!unit||!type)return;
 moveId=crypto.randomUUID();openEditor('equipmentScrap','גריטה · '+unit.label,'<p>'+esc(type.label)+'</p><label>כמות<input name="quantity" type="number" min="1" max="'+unit.counts[type.id]+'" value="1" required></label><p class="muted">הכמות תיגרע מהציוד ביחידה ותתווסף לתור הגריטה.</p>','העברה לגריטה');editorContext={unit:unit.id,typeId,expectedDeployed:unit.counts[typeId]};
}
function openEquipmentTransfer(itemId='',direction='out',typeId='',unitId=''){
 if(!state.items.length&&!typeId){routeEquipment('inventory','warehouse');openItem();return;}
 const catalog=state.equipment.catalog,units=state.equipment.units;
 if(!units.length){$('notice').textContent='יש להוסיף יחידה לפני רישום העברה.';routeEquipment('inventory','deployed');return;}
 const preferred=typeId&&catalog.find(type=>type.id===typeId);
 const records=preferred?state.items.filter(item=>preferred.records.some(record=>record.id===item.id)):state.items;
 if(!records.length&&direction!=='return')direction='return';
 moveId=crypto.randomUUID();openEditor('equipmentTransfer','העברת ציוד','<div class="transferRoute"><span>'+eqIcon('box')+' מחסן</span>'+eqIcon('transfer')+'<span>'+eqIcon('unit')+' יחידה</span></div><label>כיוון<select name="direction"><option value="out">מהמחסן ליחידה</option><option value="return">מיחידה למחסן</option></select></label><label>יחידה<select name="unit" required>'+units.map(unit=>'<option value="'+esc(unit.id)+'">'+esc(unit.label)+'</option>').join('')+'</select></label><label>פריט מחסן<select name="item" required>'+records.map(item=>'<option value="'+esc(item.id)+'">'+esc(item.name)+'</option>').join('')+(preferred?'<option value="new">פתיחת רשומת מחסן עבור '+esc(preferred.label)+'</option>':'')+'</select></label><label>כמות להעברה<input name="quantity" type="number" min="1" max="100000" value="1" required></label><label id="transferStockLabel" hidden>מצב מלאי במחסן לאחר הפעולה<select name="stock">'+options(states)+'</select></label><p id="transferBalance" class="transferBalance"></p>','אישור העברה');
 const form=$('editor');form.elements.direction.value=direction??'out';if(unitId)form.elements.unit.value=unitId;else if(selectedEquipmentUnit)form.elements.unit.value=selectedEquipmentUnit;
 if(itemId)form.elements.namedItem('item').value=itemId;
 if(!records.length&&preferred)form.elements.namedItem('item').value='new';
 const sync=()=>{
  const item=state.items.find(item=>item.id===form.elements.namedItem('item').value),type=item?catalog.find(type=>type.records.some(record=>record.id===item.id)):preferred,unit=units.find(unit=>unit.id===form.elements.unit.value);
  const expectedWarehouse=item?(item.kind==='asset'?item.count:item.stock):0,expectedDeployed=unit?.counts[type?.id]??0;
  editorContext={typeId:type?.id??'',expectedWarehouse,expectedDeployed};
  $('transferStockLabel').hidden=item?.kind!=='supply';form.elements.stock.disabled=item?.kind!=='supply';
  if(item?.kind==='supply')form.elements.stock.value=item.stock;
  const newOption=form.elements.namedItem('item').querySelector('option[value="new"]');if(newOption)newOption.disabled=form.elements.direction.value!=='return';
  $('transferBalance').textContent='במחסן: '+(item?.kind==='supply'?item.stock:eqNumber(expectedWarehouse))+' · ביחידה: '+eqNumber(expectedDeployed);
 };
 for(const name of ['direction','unit','item'])form.elements.namedItem(name).onchange=sync;sync();
}
function openEquipmentMovementChooser(){
 openEditor('none','רישום תנועה','<div class="flowChoices"><button type="button" id="chooseTransfer">'+eqIcon('transfer')+' העברה בין המחסן ליחידה</button><button type="button" id="chooseWarehouseMove">'+eqIcon('box')+' קליטה או תנועה במחסן</button></div>','סגירה');
 $('chooseTransfer').onclick=()=>openEquipmentTransfer();$('chooseWarehouseMove').onclick=()=>openMove();$('editor').querySelector('button.primary').type='button';$('editor').querySelector('button.primary').onclick=()=>$('modal').close();
}
function renderEquipmentJournal(panel){
 const from=movementFrom,to=movementTo;
 const moves=state.moves.filter(move=>{const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York'}).format(new Date(move.time));return (!from||day>=from)&&(!to||day<=to)&&matchesMultiSelection(move.unit,movementUnit);});
 panel.innerHTML='<div class="tools"><div><h2>תנועות ציוד</h2><span class="muted">העברות, ספירות, קליטות וגריטה</span></div><button id="journalNew" class="primary">'+eqIcon('plus')+' רישום תנועה</button></div>'+inventoryModes()+'<div class="journalFilters">'+equipmentDateFilters()+'</div>'+(from&&to&&from>to?'<p class="error">תאריך הסיום צריך להיות אחרי תאריך ההתחלה.</p>':table(['מועד בניו יורק','פעולה','ציוד','יחידה','כמות','מחסן / ספירה','ציוד ביחידה','נרשם על ידי'],moves.map(move=>'<tr><td>'+esc(eqDate(move.time))+'</td><td><span class="movementType">'+esc(move.type)+'</span></td><td>'+esc(move.item)+'</td><td>'+esc(move.unit||'—')+'</td><td>'+esc(move.quantity??'—')+'</td><td><span dir="auto">'+esc(move.before)+' ← '+esc(move.after)+'</span></td><td>'+(move.deployedAfter!==undefined?esc(move.deployedBefore)+' ← '+esc(move.deployedAfter):'—')+'</td><td>'+esc(move.by)+'</td></tr>'),'אין תנועות בטווח שנבחר.'));
 bindInventoryModes(panel);$('journalNew').onclick=openEquipmentMovementChooser;bindEquipmentDateFilters();
}
function procurementTab(key){return ['ordered','history'].includes(key)?key:'needs';}
function procurementTabs(current){
 const tabs=[['needs','רשימת רכש'],['ordered','הזמנות במעקב'],['history','היסטוריית רכש'],['purchases','ניתוח רכישות אמזון']];
 return '<nav class="procTabs" aria-label="תחומי רכש">'+tabs.map(([key,label])=>{
  const href=key==='purchases'?'/warehouse?view=purchases':'/warehouse?view=orders'+(key==='needs'?'':'&amp;tab='+key);
  return '<a data-equipment-link href="'+href+'"'+(key===current?' aria-current="page"':'')+'>'+label+'</a>';
 }).join('')+'</nav>';
}
function renderProcurement(panel){
 const requests=state.procurement??[],active=requests.filter(request=>request.status==='ordered'),orders=state.orders??[];
 const total=orders.filter(order=>Number.isSafeInteger(order.quantity)).reduce((sum,order)=>sum+order.quantity,0);
 panel.innerHTML=procurementTabs(orderTab)+'<div class="tools"><div><h2>'+({needs:'ציוד להשלמה',ordered:'הזמנות במעקב',history:'היסטוריית רכש'})[orderTab]+'</h2>'+(orderTab==='needs'?'<span class="muted">החוסרים מחושבים לפי המלאי וספי החידוש</span>':'')+'</div><button id="exportOrders">'+eqIcon('download')+' ייצוא רשימת חוסרים</button></div><div class="procurementMetrics"><div><span>סוגים בחוסר</span><strong>'+orders.length+'</strong></div><div><span>יחידות להשלמה</span><strong>'+eqNumber(total)+'</strong></div><div><span>הזמנות פתוחות</span><strong>'+active.length+'</strong></div></div><div id="procurementRows"></div>';
 bindEquipmentLinks(panel);
 const target=$('procurementRows');
 if(orderTab==='needs')target.innerHTML=table(['ציוד','במחסן','מינימום','כמות חסרה','טיפול'],orders.map(order=>{const request=active.find(request=>request.key===order.key);return '<tr><td><b>'+esc(order.name)+'</b><small class="equipmentCategoryLabel">'+esc(order.context)+'</small></td><td>'+esc(order.available??'לפי מצב מלאי')+'</td><td>'+esc(order.minimum??'—')+'</td><td><strong class="orderDeficit">'+esc(order.quantity??'לקביעת כמות')+'</strong></td><td><div class="procurementActions">'+(order.purchaseUrl?'<a class="amazonPurchase" target="_blank" rel="noopener noreferrer" href="'+esc(order.purchaseUrl)+'">Amazon</a>':'')+(request?'<span class="orderedBadge">סומן כהוזמן</span>':'<button data-plan-order="'+esc(order.key)+'">סימון כהוזמן</button>')+'</div></td></tr>'; }),'אין חוסרים לפי הספים שהוגדרו.');
 else {const list=orderTab==='ordered'?active:requests.filter(request=>request.status!=='ordered');target.innerHTML=table(['ציוד','כמות בהזמנה','נקלט למחסן','נרשם','מצב','פעולות'],list.map(request=>'<tr><td><b>'+esc(request.name)+'</b></td><td>'+request.quantity+'</td><td>'+request.received+'</td><td>'+esc(eqDate(request.time))+'</td><td>'+esc({ordered:'במעקב',received:'נקלט במלואו',cancelled:'הסימון בוטל'}[request.status])+'</td><td>'+(request.status==='ordered'?'<button data-receive-order="'+esc(request.id)+'">קליטה למחסן</button> <button data-cancel-order="'+esc(request.id)+'">ביטול סימון</button>':'—')+'</td></tr>'),'אין רשומות להצגה.');}
 target.querySelectorAll('[data-plan-order]').forEach(button=>button.onclick=()=>{const order=orders.find(order=>order.key===button.dataset.planOrder);openEditor('purchasePlan','סימון הזמנה · '+order.name,'<label>כמות שהוזמנה<input name="quantity" type="number" min="1" max="100000" required value="'+esc(order.quantity??'')+'"></label><p class="muted">זהו רישום מעקב בלבד. הכמות במחסן תשתנה בעת הקליטה בפועל.</p>','שמירת סימון');editorContext={key:order.key,expectedQuantity:order.quantity};});
 target.querySelectorAll('[data-cancel-order]').forEach(button=>button.onclick=()=>{openEditor('purchaseCancel','ביטול סימון הזמנה','<p>הפעולה מבטלת את הסימון במערכת בלבד.</p>','ביטול סימון');editorContext={request:button.dataset.cancelOrder};});
 target.querySelectorAll('[data-receive-order]').forEach(button=>button.onclick=()=>{
  const request=requests.find(request=>request.id===button.dataset.receiveOrder),items=state.items.filter(item=>request.itemIds.includes(item.id));
  if(!items.length){$('notice').textContent='יש להוסיף את סוג הציוד למחסן לפני הקליטה.';return;}
  moveId=crypto.randomUUID();openEditor('purchaseReceive','קליטת רכש · '+request.name,'<label>פריט שנקלט<select name="item">'+items.map(item=>'<option value="'+esc(item.id)+'">'+esc(item.name)+'</option>').join('')+'</select></label><label>כמות שהתקבלה<input name="quantity" type="number" min="1" max="'+(request.quantity-request.received)+'" value="'+(request.quantity-request.received)+'" required></label><label id="purchaseStockLabel" hidden>מצב מלאי לאחר הקליטה<select name="stock">'+options(states)+'</select></label>','קליטה ועדכון מלאי');const form=$('editor'),sync=()=>{const item=items.find(item=>item.id===form.elements.namedItem('item').value);editorContext={request:request.id,expectedWarehouse:item.kind==='asset'?item.count:item.stock};$('purchaseStockLabel').hidden=item.kind!=='supply';form.elements.stock.disabled=item.kind!=='supply';};form.elements.namedItem('item').onchange=sync;sync();
 });
 if($('exportOrders'))$('exportOrders').onclick=()=>{const rows=[['ציוד','במחסן','מינימום','כמות להזמנה'],...orders.map(order=>[order.name,order.available??'',order.minimum??'',order.quantity??''])],csv='\uFEFF'+rows.map(row=>row.map(value=>'"'+(/^[=+@-]/.test(String(value))?"'"+String(value):String(value)).replaceAll('"','""')+'"').join(',')).join('\r\n');const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'})),link=document.createElement('a');link.href=url;link.download='shahar-hadash-orders.csv';link.click();URL.revokeObjectURL(url);};
}
function routeEquipment(next,stock){const url=new URL(location.origin+(next==='home'?'/':'/warehouse'));if(next!=='home'&&next!=='inventory')url.searchParams.set('view',next);if(stock&&stock!=='all')url.searchParams.set('stock',stock);navigateEquipment(url);}
function navigateEquipment(url,replace=false){
 const next=url.searchParams.get('view');view=['rounds','opening','users','journal','scrap','orders','purchases'].includes(next)?next:url.pathname==='/warehouse'?'inventory':'home';
 if(view==='rounds')resetRoundDayChoice();
 inventoryMode=stockMode(url.searchParams.get('stock'));
 if(view==='orders')orderTab=procurementTab(url.searchParams.get('tab'));
 if(replace)history.replaceState(null,'',url);else history.pushState(null,'',url);render();window.scrollTo({top:0,behavior:'instant'});
}
let openGroup=null,navTimer;
function setCatalogBranch(expanded){
 $('catalogChildren').hidden=!expanded;
 $('catalogArrow').setAttribute('aria-expanded',String(expanded));
}
$('catalogArrow').addEventListener('click',event=>{
 event.stopPropagation();
 clearTimeout(navTimer);
 setCatalogBranch($('catalogChildren').hidden);
});
function closeSiteNav(){
 setCatalogBranch(false);
 clearTimeout(navTimer);
 if(!openGroup)return;
 openGroup.querySelector('.navDrop').hidden=true;
 openGroup.querySelector('[data-section]').setAttribute('aria-expanded','false');
 openGroup=null;
}
function revealGroup(group){
 clearTimeout(navTimer);
 if(openGroup===group)return;
 closeSiteNav();
 openGroup=group;
 group.querySelector('.navDrop').hidden=false;
 group.querySelector('[data-section]').setAttribute('aria-expanded','true');
}
document.querySelectorAll('.navGroup').forEach(group=>{
 const parent=group.querySelector('[data-section]');
 let touch=false;
 group.addEventListener('pointerenter',event=>{
  if(event.pointerType==='mouse')revealGroup(group);
 });
 group.addEventListener('pointerleave',event=>{
  if(event.pointerType==='mouse'&&openGroup===group&&!group.querySelector('.navDrop').contains(document.activeElement))
   navTimer=setTimeout(closeSiteNav,180);
 });
 parent.addEventListener('pointerdown',event=>{touch=event.pointerType==='touch'||event.pointerType==='pen'});
 parent.addEventListener('click',event=>{
  if(touch&&event.detail&&openGroup!==group){
   event.preventDefault();event.stopImmediatePropagation();revealGroup(group);
  }
  touch=false;
 });
 group.addEventListener('keydown',event=>{
  if(!['ArrowDown','ArrowUp'].includes(event.key))return;
  event.preventDefault();revealGroup(group);
  const links=[...group.querySelectorAll('.navDrop a,.navDrop button')].filter(el=>!el.closest('[hidden]'));
  const i=links.indexOf(document.activeElement);
  links[event.key==='ArrowDown'?(i+1)%links.length:i<=0?links.length-1:i-1].focus();
 });
 group.addEventListener('focusout',event=>{if(openGroup===group&&!group.contains(event.relatedTarget))closeSiteNav()});
});
document.addEventListener('keydown',event=>{
 if(event.key==='Escape'&&openGroup){
  const parent=openGroup.querySelector('[data-section]');
  if(openGroup.contains(document.activeElement))parent.focus();
  closeSiteNav();
 }
});
document.addEventListener('pointerdown',event=>{if(openGroup&&!openGroup.contains(event.target))closeSiteNav()});
document.querySelector('.siteNav').addEventListener('click',closeSiteNav);
document.querySelectorAll('.siteNav a,[data-work-tab]').forEach(link=>link.addEventListener('click',event=>{if(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;event.preventDefault();navigateEquipment(new URL(link.href));}));
window.addEventListener('popstate',()=>navigateEquipment(new URL(location.href),true));
$('newMove').onclick=openEquipmentMovementChooser;
