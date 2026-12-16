function warehouseOrderList(state,printers=printerSuppliesSnapshot(state)){
  const entries=[],linkedIds=new Set();
  for(const group of printers.groups){
    for(const supply of group.supplies){
      for(const item of supply.items)linkedIds.add(item.id);
      if(!supply.deficit)continue;
      entries.push({key:'printer:'+supply.key,name:supply.name,context:group.usageLabel||group.label,
        locations:[...new Set(supply.items.flatMap(item=>item.locations))],available:supply.available,
        minimum:supply.minimum,quantity:supply.deficit,canEditQuantity:false,status:supply.status,
        purchaseUrl:amazonPartUrl(supply.skus[0].code,supply.name),purchaseCode:supply.skus[0].code});
    }
  }
  for(const item of printerInventoryItems(state)){
    if(linkedIds.has(item.id))continue;
    const counted=item.kind==='asset';
    const threshold=counted&&Number.isSafeInteger(item.reorderAt)&&item.reorderAt>=0;
    const empty=counted&&item.count===0;
    if(counted?(threshold?item.count>item.reorderAt:!empty):item.stock==='מלאי מספק')continue;
    // Empty remnants transferred to scrap must not become new purchase requests.
    if(empty&&!threshold&&(state.scrap??[]).some(entry=>entry.item===item.name&&(entry.serial??'')===(item.serial??'')))continue;
    const minimum=threshold?item.reorderAt+1:null;
    const saved=state.orderQuantities?.[item.id];
    const manual=Number.isSafeInteger(saved)&&saved>0&&saved<=100000?saved:null;
    entries.push({key:item.id,name:item.name,context:counted?'ציוד במעקב':item.stock,
      locations:item.locations??(item.location?[item.location]:[]),available:counted?item.count:null,minimum,
      quantity:minimum!==null?Math.max(0,minimum-item.count):manual,
      canEditQuantity:minimum===null,expectedQuantity:manual,status:empty||item.stock==='אזל מהמלאי'?'bad':'warn'});
  }
  return entries.sort((a,b)=>(a.status==='bad'?0:1)-(b.status==='bad'?0:1)||a.name.localeCompare(b.name,'he',{numeric:true}));
}
