// Manufacturer catalog is injected by build.mjs. Runtime quantities stay in D1.
const printerSupplyByKey=new Map(printerSupplyCatalog.supplies.map(supply=>[supply.key,supply]));
const printerManagedSupply=supply=>['toner','waste'].includes(supply.category);
const printerPartCode=value=>String(value??'').normalize('NFKC').toUpperCase().replace(/[^A-Z0-9]/g,'');
function printerCatalogMatch(item){
  if(item.kind!=='asset')return null;
  if(printerSupplyByKey.has(item.printerSupplyKey))return printerSupplyByKey.get(item.printerSupplyKey);
  const name=String(item.name??'').trim();
  const codes=name.toUpperCase().match(/[A-Z0-9]+(?:-[A-Z0-9]+)*/g)?.map(printerPartCode)??[];
  return printerSupplyCatalog.supplies.find(supply=>
    supply.legacyNames?.includes(name)||supply.skus.some(sku=>codes.includes(printerPartCode(sku.code))))??null;
}
function printerSupplyMatch(item){
  const supply=printerCatalogMatch(item);
  return supply&&printerManagedSupply(supply)?supply:null;
}
function printerInventoryItems(state){
  // Retain existing part records and counts in storage; they are no longer managed or displayed.
  return (state.items??[]).filter(item=>{
    const supply=printerCatalogMatch(item);
    return !supply||printerManagedSupply(supply);
  });
}
function printerFleet(state){
  if(typeof equipmentPrinterFleet==='function')return equipmentPrinterFleet(state);
  const counts=new Map(),seen=new Set();
  const devices=[...(state.centralPrintDevices??[]),...(state.offices??[]).flatMap(office=>office.printDevices??[])];
  let total=0,unmatched=0;
  for(const device of devices){
    if(device.kind!=='printer'||(device.id&&seen.has(device.id)))continue;
    if(device.id)seen.add(device.id);
    total++;
    const model=printerPartCode(device.model);
    const group=printerSupplyCatalog.groups.find(entry=>entry.models.some(alias=>printerPartCode(alias)===model));
    if(!group){unmatched++;continue;}
    const models=counts.get(group.id)??{};
    models[device.model]=(models[device.model]??0)+1;
    counts.set(group.id,models);
  }
  return {total,unmatched,counts};
}
function printerSupplyMinimum(supply,printerCount){
  if(Number.isSafeInteger(supply.minimumDefault)&&supply.minimumDefault>=0)return supply.minimumDefault;
  const divisor=supply.category==='toner'?4:8;
  return printerCount?Math.max(1,Math.ceil(printerCount/divisor)):0;
}
function printerSuppliesSnapshot(state){
  const fleet=printerFleet(state),linked=new Map();
  for(const item of state.items??[]){
    const supply=printerSupplyMatch(item);
    if(supply){const items=linked.get(supply.key)??[];items.push(item);linked.set(supply.key,items);}
  }
  const groups=printerSupplyCatalog.groups.map(group=>{
    const models=fleet.counts.get(group.id)??{};
    const printerCount=Object.values(models).reduce((sum,count)=>sum+count,0);
    const supplies=printerSupplyCatalog.supplies.filter(supply=>supply.group===group.id&&printerManagedSupply(supply)).map(supply=>{
      const items=linked.get(supply.key)??[];
      const available=items.reduce((sum,item)=>sum+(Number.isSafeInteger(item.count)?item.count:0),0);
      const policy=state.printerSupplyPolicies?.[supply.key];
      const suggestedMinimum=printerSupplyMinimum(supply,printerCount);
      const manual=policy?.mode==='manual'&&Number.isSafeInteger(policy.minimum)&&policy.minimum>=0;
      const minimum=manual?policy.minimum:suggestedMinimum;
      const deficit=Math.max(0,minimum-available);
      return {...supply,items:items.map(item=>({id:item.id,name:item.name,count:item.count,locations:item.locations??(item.location?[item.location]:[])})),
        available,minimum,suggestedMinimum,mode:manual?'manual':'auto',deficit,
        status:deficit===0?'good':available===0?'bad':'warn',configured:items.length>0};
    });
    return {...group,models,printerCount,supplies};
  }).filter(group=>group.printerCount||group.usageLabel||group.supplies.some(supply=>supply.items.length));
  const supplies=groups.flatMap(group=>group.supplies);
  return {configured:!!state.printerSuppliesConfigured,printerCount:fleet.total,unmatched:fleet.unmatched,groups,
    supplyCount:supplies.length,missingCount:supplies.filter(supply=>!supply.configured).length,
    shortageCount:supplies.filter(supply=>supply.deficit>0).length,
    zeroCount:supplies.filter(supply=>supply.status==='bad').length,
    deficit:supplies.reduce((sum,supply)=>sum+supply.deficit,0)};
}
function printerWarehouseItems(state,snapshot){
  const policies=new Map(snapshot.groups.flatMap(group=>group.supplies.map(supply=>[supply.key,supply])));
  return printerInventoryItems(state).map(item=>{
    const supply=printerSupplyMatch(item),policy=supply&&policies.get(supply.key);
    return policy?{...item,printerSupplyKey:supply.key,printerMinimum:policy.minimum,printerStock:policy.status}:item;
  });
}
function configurePrinterSupplies(state,by,now){
  const fleet=printerFleet(state);
  let added=0,linked=0;
  for(const item of state.items){
    const supply=printerSupplyMatch(item);
    if(supply&&item.printerSupplyKey!==supply.key){item.printerSupplyKey=supply.key;linked++;}
  }
  for(const supply of printerSupplyCatalog.supplies){
    if(!printerManagedSupply(supply))continue;
    const usage=printerSupplyCatalog.groups.find(group=>group.id===supply.group)?.usageLabel;
    if((!fleet.counts.has(supply.group)&&!usage)||state.items.some(item=>item.printerSupplyKey===supply.key))continue;
    state.items.push({id:crypto.randomUUID(),name:supply.name,kind:'asset',count:0,stock:null,
      serial:'',location:'',locations:[],reorderAt:null,printerSupplyKey:supply.key});
    added++;
  }
  const first=!state.printerSuppliesConfigured;
  state.printerSuppliesConfigured=true;
  if(first||added||linked)state.moves.unshift({id:crypto.randomUUID(),item:'טונרים ומיכלי פסולת',person:by,
    type:'הגדרת קטלוג מדפסות',before:0,after:added,note:'נוספו '+added+' סוגים בכמות אפס; שויכו '+linked+' רשומות קיימות ללא שינוי כמות.',
    by,time:new Date(now).toISOString()});
  return {added,linked};
}
