// One-time owner-requested relocation. Keep original locations in the private audit.
export const shelfRelocationId='remove-shelf-E-2026-12-14';
const shelfNumber = location => /^([A-Z])(?:[ -]?\d+)?$/.exec(location)?.[1];
const storedShelves = item => [...new Set((Array.isArray(item.locations)?item.locations:[item.location??''])
  .flatMap(value=>String(value).split(/[,\n]+/)).map(value=>value.trim().toUpperCase()).filter(Boolean))];
const shelfItemValues = items => JSON.stringify(items.map(({location,locations,...rest})=>rest));
export function shelfRelocationPlan(state){
  const records=[];
  for(const item of state.items??[]){
    const previous=storedShelves(item);
    const removedE=previous.some(location=>shelfNumber(location)==='E');
    const next=removedE?[]:previous.map(location=>{
      const letter=shelfNumber(location);
      return letter&&letter>'E'?String.fromCharCode(letter.charCodeAt(0)-1)+location.slice(1):location;
    });
    if(JSON.stringify(previous)===JSON.stringify(next))continue;
    records.push({id:item.id,name:item.name,removedE,mixed:removedE&&previous.some(location=>shelfNumber(location)!=='E'),
      before:{location:item.location??null,locations:item.locations??null},previous,next});
  }
  return {id:shelfRelocationId,changedItems:records.length,clearedItems:records.filter(record=>record.removedE).length,
    shiftedItems:records.filter(record=>!record.removedE).length,records};
}
export function applyShelfRelocation(state,plan,now){
  if(state.locationMaintenance?.[shelfRelocationId])return state.locationMaintenance[shelfRelocationId];
  const before=shelfItemValues(state.items??[]);
  const completedAt=new Date(now).toISOString();
  for(const record of plan.records){
    const item=state.items.find(item=>item.id===record.id);
    if(!item)throw new Error('Shelf relocation item missing');
    Object.assign(item,{locations:record.next,location:record.next.join(', ')});
    (state.moves??=[]).unshift({id:crypto.randomUUID(),item:item.name,serial:item.serial??'',person:'עידן שטרית',by:'עידן שטרית',
      type:'עדכון מיקומים',before:record.previous.join(', '),after:item.location,time:completedAt,
      note:record.removedE?'פינוי מדף E — ללא מיקום':'הזזת אותיות המדפים לאחר הסרת מדף E',maintenanceId:shelfRelocationId});
  }
  if(before!==shelfItemValues(state.items??[]))throw new Error('Shelf relocation changed non-location data');
  const audit={...plan,completedAt,quantitiesUnchanged:true};
  (state.locationMaintenance??={})[shelfRelocationId]=audit;
  return audit;
}
export async function runShelfRelocation(db,action,expectedRevision,now=Date.now()){
  const row=await db.prepare('SELECT revision,payload FROM warehouse WHERE id=1').first();
  if(!row)throw Object.assign(new Error('Warehouse was not found'),{status:404});
  const state=JSON.parse(row.payload),prior=state.locationMaintenance?.[shelfRelocationId];
  if(prior)return {status:'applied',alreadyApplied:true,revision:row.revision,...prior,
    verified:prior.records.every(record=>{const item=state.items.find(item=>item.id===record.id);return item&&JSON.stringify(storedShelves(item))===JSON.stringify(record.next);})};
  const plan=shelfRelocationPlan(state);
  if(action==='preview')return {status:'preview',revision:row.revision,...plan};
  if(action!=='apply')throw Object.assign(new Error('Invalid maintenance action'),{status:400});
  if(expectedRevision!==row.revision)throw Object.assign(new Error('Inventory changed. Preview again.'),{status:409});
  const audit=applyShelfRelocation(state,plan,now);
  const result=await db.prepare('UPDATE warehouse SET payload=?,revision=revision+1 WHERE id=1 AND revision=?').bind(JSON.stringify(state),row.revision).run();
  if(!result.meta.changes)throw Object.assign(new Error('Inventory changed. Preview again.'),{status:409});
  return {status:'applied',revision:row.revision+1,verified:true,...audit};
}
