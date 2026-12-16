// Quantities are stored by unit and equipment type. Legacy room/station data is
// read only during aggregation and never forms part of the public response.
const equipmentCategoryLabels={computers:'מחשבים',display:'מסכים ו־KVM',communications:'תקשורת וטלפוניה',printing:'הדפסה וסריקה',peripherals:'ציוד היקפי',supplies:'ציוד מתכלה',other:'ציוד נוסף'};
const equipmentKey=(kind,model='',network='')=>[kind,model,network].map(value=>encodeURIComponent(String(value).trim())).join(':');
const equipmentUnitLabel=value=>String(value??'').trim().replace(/מש["״׳']?ן\s*/g,'מש״ן ').replace(/\s+/g,' ')||'ללא שיוך ליחידה';
const equipmentUnitId=label=>'unit:'+encodeURIComponent(equipmentUnitLabel(label));
const equipmentAmount=value=>Number.isSafeInteger(value)&&value>0?value:0;
function equipmentType(kind,model='',network='',customLabel=''){
 const category={computer:'computers',laptop:'computers',screen:'display',kvm:'display',phone:'communications',printer:'printing',scanner:'printing',toner:'printing',controller:'printing',camera:'peripherals',speaker:'peripherals',mouse:'peripherals',keyboard:'peripherals',supply:'supplies'}[kind]??'other';
 const label=customLabel||[{computer:'מחשב',laptop:'מחשב נייד',screen:'מסך',kvm:'KVM',phone:'טלפון',printer:'מדפסת',scanner:'סורק',camera:'מצלמת רשת',speaker:'רמקול',controller:'בקר מדפסת'}[kind]??'ציוד',model,network].filter(Boolean).join(' · ');
 return {id:equipmentKey(kind,model,network),kind,category,label,model,network};
}
function equipmentDefaults(){
 return [
  ...officeNetworkTypes.map(network=>equipmentType('computer','',network)),
  ...['HP 31.5','HP E273Q','HP E223','HP LA2206X'].map(model=>equipmentType('screen',model)),
  equipmentType('screen'),...['מאובטח','לא מאובטח'].map(model=>equipmentType('kvm',model)),
  ...['IPTEL','משלחת'].map(model=>equipmentType('phone',model)),equipmentType('camera'),equipmentType('speaker'),
  ...[...new Set([...printModels,...printerSupplyCatalog.groups.flatMap(group=>group.models)])].flatMap(model=>['ירוקה','ניהולית'].map(network=>equipmentType('printer',model,network))),
  ...['ירוקה','ניהולית'].map(network=>equipmentType('scanner','',network))
 ];
}
function equipmentLegacyLedger(state){
 const types=new Map(equipmentDefaults().map(type=>[type.id,type])),units=new Map(),seenPrinters=new Set();
 const unitFor=label=>{
  label=equipmentUnitLabel(label);const id=equipmentUnitId(label);
  if(!units.has(id))units.set(id,{id,label,counts:{}});
  return units.get(id);
 };
 const add=(label,type,count=1)=>{
  count=equipmentAmount(count);if(!count)return;
  types.set(type.id,type);const unit=unitFor(label);unit.counts[type.id]=(unit.counts[type.id]??0)+count;
 };
 for(const label of Object.values(officeUnits).flat())unitFor(label);
 const addPrint=(device,label)=>{
  if(!['printer','scanner'].includes(device.kind)||/מנותק/.test(device.network??'')||(device.id&&seenPrinters.has(device.id)))return;
  if(device.id)seenPrinters.add(device.id);
  add(label,equipmentType(device.kind,String(device.model??'').trim(),String(device.network??'').trim()));
  if(device.hasController===true)add(label,equipmentType('controller'));
 };
 const deviceKind=type=>/מדפסת/.test(type)?'printer':/סורק/.test(type)?'scanner':/מצלמ/.test(type)?'camera':/רמקול/.test(type)?'speaker':/מסך/.test(type)?'screen':/kvm/i.test(type)?'kvm':/טלפון/.test(type)?'phone':/מחשב/.test(type)?'computer':null;
 for(const office of state.offices??[]){
  const label=office.unit,linked=new Set();unitFor(label);
  for(const station of stationList(office)){
   const networks=new Map();
   for(const network of station.networks??[]){
    if(!officeNetworkTypes.includes(network.type))continue;
    const count=equipmentAmount(network.count)||Math.max(1,(network.computers??[]).filter(Boolean).length);
    const previous=networks.get(network.type);
    if(!previous||count>previous.count)networks.set(network.type,{...network,count});
   }
   for(const network of networks.values())add(label,equipmentType('computer','',network.type),network.count);
   for(const kind of ['camera','speaker']){
    const explicit=[...networks.values()].filter(network=>network[kind]===true).length;
    add(label,equipmentType(kind),explicit||(station[kind]===true?1:0));
   }
   const screens=station.screenModelCounts??[];
   if(screens.length){
    for(const entry of screens)add(label,equipmentType('screen',String(entry.model??'').trim()),entry.count);
    const known=screens.reduce((sum,entry)=>sum+equipmentAmount(entry.count),0);
    add(label,equipmentType('screen'),Math.max(0,equipmentAmount(station.screenCount)-known));
   }else if(equipmentAmount(station.screenCount)){
    const models=String(station.screenType??'').split(/[,\n]+/).map(value=>value.trim()).filter(Boolean);
    if(models.length===1)add(label,equipmentType('screen',models[0]),station.screenCount);
    else if(models.length===station.screenCount)for(const model of models)add(label,equipmentType('screen',model));
    else add(label,equipmentType('screen'),station.screenCount);
   }
   if(station.hasKvm)add(label,equipmentType('kvm',canonicalKvmType(station.kvmType)||'לא צוין סוג'));
   if(station.iptlPhone)add(label,equipmentType('phone','IPTEL'));
   if(station.missionPhone)add(label,equipmentType('phone','משלחת'));
   for(const id of station.deviceIds??[]){
    linked.add(id);const device=(office.devices??[]).find(entry=>entry.id===id);if(!device)continue;
    const kind=deviceKind(device.type??'');
    if(!kind||(['screen','kvm','phone'].includes(kind)&&((kind==='screen'&&station.screenCount!==null&&station.screenCount!==undefined)||(kind==='kvm'&&station.hasKvm)||(kind==='phone'&&(station.iptlPhone||station.missionPhone))))||(['camera','speaker'].includes(kind)&&(station[kind]||[...networks.values()].some(network=>network[kind]))))continue;
    add(label,equipmentType(kind,String(device.model??'').trim()));
   }
  }
  for(const device of office.devices??[]){
   if(linked.has(device.id))continue;
   const kind=deviceKind(device.type??'');if(kind)add(label,equipmentType(kind,String(device.model??'').trim()));
  }
  for(const device of office.printDevices??[])addPrint(device,label);
 }
 for(const device of state.centralPrintDevices??[])addPrint(device,device.unit);
 return {version:1,types:[...types.values()],units:[...units.values()]};
}
function equipmentLedger(state){return state.equipmentLedger?.version===1?state.equipmentLedger:equipmentLegacyLedger(state);}
function ensureEquipmentLedger(state){return state.equipmentLedger??=equipmentLegacyLedger(state);}
function warehouseEquipmentType(item,ledger){
 const explicit=ledger.types.find(type=>type.id===item.equipmentTypeId);if(explicit)return explicit;
 const supply=printerSupplyMatch(item);
 if(supply)return equipmentType('toner',supply.key,'',supply.name);
 const name=String(item.name??'').trim();
 if(/kvm/i.test(name))return equipmentType('kvm',/לא מאובטח/.test(name)?'לא מאובטח':/מאובטח/.test(name)?'מאובטח':name);
 if(/מצלמ/.test(name)&&!/זום/.test(name))return equipmentType('camera',/ניהולית/.test(name)?'ניהולית':'');
 if(/רמקול/.test(name))return equipmentType('speaker');
 if(/טלפון/.test(name))return equipmentType('phone',/IPT[EI]?L/i.test(name)?'IPTEL':/משלחת|ביטחון/.test(name)?'משלחת':name);
 if(/מסכ|מסך/.test(name))return equipmentType('screen',name);
 if(/מקלד/.test(name))return equipmentType('keyboard',name,'',name);
 if(/עכבר/.test(name))return equipmentType('mouse',name,'',name);
 if(/לפטופ|מחשב.*נייד/.test(name)&&!/כבל|תיק|חשמל|מטען/.test(name))return equipmentType('laptop',name,'',name);
 return equipmentType(item.kind==='supply'?'supply':'other',name,'',name);
}
function equipmentWarehouseItems(state){
 return printerInventoryItems(state).filter(item=>!(item.kind==='asset'&&item.count===0&&!Number.isSafeInteger(item.reorderAt)&&!printerSupplyMatch(item)&&(state.scrap??[]).some(entry=>entry.item===item.name&&(entry.serial??'')===(item.serial??''))));
}
function equipmentSnapshot(state){
 const ledger=equipmentLedger(state),types=new Map(ledger.types.map(type=>[type.id,{...type,records:[]}])) ;
 const inventory=equipmentWarehouseItems(state);
 for(const item of inventory){
  const type=warehouseEquipmentType(item,ledger);if(!types.has(type.id))types.set(type.id,{...type,records:[]});
  types.get(type.id).records.push({id:item.id,name:item.name,kind:item.kind,count:item.count??null,stock:item.stock??null,locations:item.locations??(item.location?[item.location]:[])});
 }
 const units=ledger.units.map(unit=>({id:unit.id,label:unit.label,counts:{...unit.counts},total:Object.values(unit.counts).reduce((sum,value)=>sum+equipmentAmount(value),0)})).sort((a,b)=>Number(!/^מש״ן \d/.test(a.label))-Number(!/^מש״ן \d/.test(b.label))||a.label.localeCompare(b.label,'he',{numeric:true}));
 const catalog=[...types.values()].map(type=>{
  const breakdown=units.filter(unit=>equipmentAmount(unit.counts[type.id])).map(unit=>({id:unit.id,label:unit.label,count:unit.counts[type.id]}));
  const deployed=breakdown.reduce((sum,unit)=>sum+unit.count,0),counted=type.records.every(record=>record.kind==='asset');
  const warehouse=counted?type.records.reduce((sum,record)=>sum+equipmentAmount(record.count),0):null;
  return {...type,warehouse,deployed,total:warehouse===null?null:warehouse+deployed,units:breakdown};
 }).sort((a,b)=>a.label.localeCompare(b.label,'he',{numeric:true}));
 const categories=Object.entries(equipmentCategoryLabels).map(([id,label])=>({id,label,deployed:catalog.filter(type=>type.category===id).reduce((sum,type)=>sum+type.deployed,0)}));
 return {version:1,units,catalog,categories,summary:{deployed:units.reduce((sum,unit)=>sum+unit.total,0),warehouseCounted:inventory.filter(item=>item.kind==='asset').reduce((sum,item)=>sum+equipmentAmount(item.count),0),uncountedTypes:inventory.filter(item=>item.kind==='supply').length,activeUnits:units.filter(unit=>unit.total>0).length,unitCount:units.length}};
}
function equipmentPrinterFleet(state){
 const ledger=equipmentLedger(state),counts=new Map();let total=0,unmatched=0;
 for(const type of ledger.types){
  if(type.kind!=='printer')continue;
  const quantity=ledger.units.reduce((sum,unit)=>sum+equipmentAmount(unit.counts[type.id]),0);if(!quantity)continue;
  total+=quantity;const model=printerPartCode(type.model);
  const group=printerSupplyCatalog.groups.find(entry=>entry.models.some(alias=>printerPartCode(alias)===model));
  if(!group){unmatched+=quantity;continue;}
  const models=counts.get(group.id)??{};models[type.model]=(models[type.model]??0)+quantity;counts.set(group.id,models);
 }
 return {total,unmatched,counts};
}
function equipmentFind(state,unitId,typeId){
 const ledger=ensureEquipmentLedger(state),unit=ledger.units.find(unit=>unit.id===unitId);
 if(!unit)fail('היחידה לא נמצאה.',404);
 let type=ledger.types.find(type=>type.id===typeId);
 if(!type){type=equipmentSnapshot(state).catalog.find(type=>type.id===typeId);if(type){const {records,warehouse,deployed,total,units,...definition}=type;type=definition;ledger.types.push(type);}}
 if(!type)fail('סוג הציוד לא נמצא.',404);
 return {ledger,unit,type,count:equipmentAmount(unit.counts[type.id])};
}
function equipmentQuantity(value,zero=false){const count=Number(value);if(!Number.isSafeInteger(count)||count<(zero?0:1)||count>100000)fail('יש להזין כמות שלמה תקינה.');return count;}
function equipmentAudit(state,user,type,item,unit,quantity,before,after,id=crypto.randomUUID()){
 state.moves.unshift({id,item:item.label,unit:unit.label,unitId:unit.id,type,quantity,before,after,person:user.name,by:user.name,time:new Date().toISOString()});
}
function equipmentMutation(state,user,action,body){
 if(action==='equipmentUnit'){
  const label=equipmentUnitLabel(clean(body.label,60));if(!body.label||label==='ללא שיוך ליחידה')fail('יש להזין שם יחידה.');
  const ledger=ensureEquipmentLedger(state),id=equipmentUnitId(label);
  if(ledger.units.some(unit=>unit.id===id))fail('היחידה כבר קיימת.');
  ledger.units.push({id,label,counts:{}});return;
 }
 if(action==='equipmentType'){
  const label=clean(body.label,100),category=body.category;
  if(!label||!Object.hasOwn(equipmentCategoryLabels,category))fail('יש לבחור קטגוריה ולמלא סוג ציוד.');
  const ledger=ensureEquipmentLedger(state),type=equipmentType('other',label,'',label);type.category=category;
  if(ledger.types.some(entry=>entry.id===type.id))fail('סוג הציוד כבר קיים.');
  ledger.types.push(type);return;
 }
 const {ledger,unit,type,count}=equipmentFind(state,body.unit,body.typeId);
 if(action==='equipmentCount'){
  const after=equipmentQuantity(body.count,true);
  if(body.expectedCount!==count)fail('הספירה ביחידה השתנתה. רעננו ונסו שוב.',409);
  if(after!==count){unit.counts[type.id]=after;equipmentAudit(state,user,'ספירה ביחידה',type,unit,Math.abs(after-count),count,after);}
  return;
 }
 const id=clean(body.id,64);if(!id)fail('חסר מזהה פעולה.');
 if(state.moves.some(entry=>entry.id===id))return;
 const quantity=equipmentQuantity(body.quantity);
 if(body.expectedDeployed!==count)fail('הכמות ביחידה השתנתה. רעננו ונסו שוב.',409);
 if(action==='equipmentScrap'){
  if(quantity>count)fail('אין מספיק יחידות ציוד בפריסה.');
  unit.counts[type.id]=count-quantity;
  state.scrap.unshift({id,item:type.label,unit:unit.label,quantity,serial:'',note:'',time:new Date().toISOString(),by:user.name,status:'ממתין לגריטה'});
  equipmentAudit(state,user,'העברה מהיחידה לגריטה',type,unit,quantity,count,count-quantity,id);return;
 }
 if(action!=='equipmentTransfer'||!['out','return'].includes(body.direction))fail('יש לבחור כיוון העברה.');
 let item=state.items.find(entry=>entry.id===body.item);
 if(!item&&body.direction==='return'&&body.item==='new'){
  item={id:crypto.randomUUID(),name:type.label,kind:'asset',count:0,serial:'',stock:null,locations:[],location:'',reorderAt:null,equipmentTypeId:type.id};state.items.push(item);
 }
 if(!item||warehouseEquipmentType(item,ledger).id!==type.id)fail('יש לבחור פריט מחסן תואם לסוג הציוד.');
 const counted=item.kind==='asset',before=counted?item.count:item.stock;
 if(body.expectedWarehouse!==before)fail('המלאי במחסן השתנה. רעננו ונסו שוב.',409);
 const after=count+(body.direction==='out'?quantity:-quantity);
 if(after<0||after>100000)fail('הכמות חורגת מהציוד הרשום ביחידה.');
 let warehouseAfter;
 if(counted){warehouseAfter=before+(body.direction==='out'?-quantity:quantity);if(warehouseAfter<0||warehouseAfter>100000||(item.serial&&warehouseAfter>1))fail('הכמות חורגת מהמלאי במחסן.');item.count=warehouseAfter;}
 else {if(!stockStates.includes(body.stock))fail('יש לבחור מצב אספקה במחסן לאחר הפעולה.');warehouseAfter=body.stock;item.stock=warehouseAfter;}
 unit.counts[type.id]=after;
 state.moves.unshift({id,item:item.name,unit:unit.label,unitId:unit.id,type:body.direction==='out'?'העברה מהמחסן ליחידה':'החזרה מהיחידה למחסן',quantity,before,after:warehouseAfter,deployedBefore:count,deployedAfter:after,person:user.name,by:user.name,time:new Date().toISOString()});
}
function procurementSnapshot(state){return (state.procurement??[]).map(({id,key,name,quantity,received,status,time,by,updated,itemIds})=>({id,key,name,quantity,received:received??0,status,time,by,updated,itemIds}));}
function procurementMutation(state,user,action,body){
 const queue=state.procurement??=[];
 if(action==='purchasePlan'){
  const entry=warehouseOrderList(state).find(entry=>entry.key===body.key);if(!entry)fail('הפריט כבר אינו ברשימת החוסרים.',409);
  if(queue.some(entry=>entry.key===body.key&&entry.status==='ordered'))fail('כבר קיימת הזמנה פתוחה לפריט.');
  const quantity=equipmentQuantity(body.quantity);
  if(body.expectedQuantity!==entry.quantity)fail('כמות החוסר השתנתה. רעננו ונסו שוב.',409);
  const itemIds=entry.key.startsWith('printer:')?printerSuppliesSnapshot(state).groups.flatMap(group=>group.supplies).find(supply=>'printer:'+supply.key===entry.key)?.items.map(item=>item.id)??[]:[entry.key];
  queue.unshift({id:crypto.randomUUID(),key:entry.key,name:entry.name,quantity,received:0,status:'ordered',itemIds,by:user.name,time:new Date().toISOString()});return;
 }
 if(action==='purchaseReceive'&&state.moves.some(entry=>entry.id===clean(body.id,64)))return;
 const request=queue.find(entry=>entry.id===body.request);if(!request||request.status!=='ordered')fail('ההזמנה אינה פתוחה.',409);
 if(action==='purchaseCancel'){request.status='cancelled';request.updated=new Date().toISOString();return;}
 const id=clean(body.id,64);if(!id)fail('חסר מזהה קליטה.');
 if(state.moves.some(entry=>entry.id===id))return;
 const quantity=equipmentQuantity(body.quantity),item=state.items.find(item=>item.id===body.item&&request.itemIds.includes(item.id));
 if(!item)fail('יש לבחור את הפריט שנקלט למחסן.');
 if(quantity>request.quantity-request.received)fail('הכמות חורגת מיתרת ההזמנה.');
 const before=item.kind==='asset'?item.count:item.stock;
 if(body.expectedWarehouse!==before)fail('המלאי השתנה. רעננו ונסו שוב.',409);
 if(item.kind==='asset'){if(before+quantity>100000||(item.serial&&before+quantity>1))fail('הכמות חורגת מהמותר לפריט.');item.count+=quantity;}
 else{if(!stockStates.includes(body.stock))fail('יש לבחור מצב אספקה לאחר הקליטה.');item.stock=body.stock;}
 request.received+=quantity;request.updated=new Date().toISOString();if(request.received===request.quantity)request.status='received';
 state.moves.unshift({id,item:item.name,type:'קליטת רכש',quantity,before,after:item.kind==='asset'?item.count:item.stock,person:user.name,by:user.name,time:new Date().toISOString()});
}
