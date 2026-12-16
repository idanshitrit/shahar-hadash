function multiFilterMarkup(id,label,options,selected=null,allLabel='כל האפשרויות'){
 const values=normalizeMultiSelection(selected),chosen=values===null?options.map(option=>option.id):values;
 const caption=values===null?allLabel:chosen.length===0?'ללא בחירה':chosen.length===1?(options.find(o=>o.id===chosen[0])?.label??chosen[0]):chosen.length+' נבחרו';
 return '<div class="multiFilterControl"><span class="multiFilterLabel" id="'+id+'-label">'+esc(label)+'</span><details class="multiFilter" id="'+id+'" data-all-label="'+esc(allLabel)+'"><summary role="button" aria-labelledby="'+id+'-label '+id+'-value" aria-expanded="false" aria-controls="'+id+'-popup"><span id="'+id+'-value">'+esc(caption)+'</span><svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5 7 5 5 5-5"/></svg></summary><div class="multiFilterPopup" id="'+id+'-popup" role="group" aria-label="'+esc('בחירת '+label)+'"><label class="multiFilterChoice multiFilterAll"><input type="checkbox" data-multi-all '+(chosen.length===options.length?'checked':'')+'>'+esc(allLabel)+'</label><div class="multiFilterOptions">'+options.map(option=>'<label class="multiFilterChoice"><input type="checkbox" data-multi-option value="'+esc(option.id)+'" data-option-label="'+esc(option.label)+'" '+(chosen.includes(option.id)?'checked':'')+'><span>'+esc(option.label)+'</span></label>').join('')+'</div><button type="button" class="multiFilterClose">סגירה</button></div></details></div>';
}
function positionMultiFilter(node){
 if(!node.open)return;
 const popup=node.querySelector('.multiFilterPopup');popup.style.transform='';popup.style.top='';popup.style.bottom='';popup.style.maxHeight='';
 const root=document.documentElement,viewportLeft=root.getBoundingClientRect().left+root.clientLeft,viewportRight=viewportLeft+root.clientWidth,box=popup.getBoundingClientRect();
 const shift=box.left<viewportLeft+10?viewportLeft+10-box.left:box.right>viewportRight-10?viewportRight-10-box.right:0;
 if(shift)popup.style.transform='translateX('+shift+'px)';
 const anchor=node.querySelector('summary').getBoundingClientRect(),header=document.querySelector('header')?.getBoundingClientRect(),topBound=header&&header.bottom>0&&header.bottom<120?header.bottom+8:10;
 const below=root.clientHeight-anchor.bottom-10,above=anchor.top-topBound;
 if(below<box.height&&above>below){popup.style.top='auto';popup.style.bottom='calc(100% + 7px)';popup.style.maxHeight=Math.max(130,above-7)+'px';}
 else popup.style.maxHeight=Math.max(130,below-7)+'px';
}
function setMultiFilterValue(id,selection){
 const node=$(id);if(!node)return;
 const values=normalizeMultiSelection(selection),options=[...node.querySelectorAll('[data-multi-option]')];
 for(const option of options)option.checked=values===null||values.includes(option.value);
 const selected=options.filter(option=>option.checked),all=node.querySelector('[data-multi-all]');
 all.checked=selected.length===options.length;all.indeterminate=selected.length>0&&selected.length<options.length;
 $(id+'-value').textContent=all.checked?node.dataset.allLabel:!selected.length?'ללא בחירה':selected.length===1?selected[0].dataset.optionLabel:selected.length+' נבחרו';
}
function bindMultiFilter(id,selection,onChange){
 const node=$(id);if(!node)return;
 setMultiFilterValue(id,selection);
 node.ontoggle=()=>{node.querySelector('summary').setAttribute('aria-expanded',String(node.open));positionMultiFilter(node);};
 node.querySelector('.multiFilterClose').onclick=()=>{node.open=false;node.querySelector('summary').focus();};
 node.onchange=event=>{
  const target=event.target;if(!target.matches('input[type=checkbox]'))return;
  const options=[...node.querySelectorAll('[data-multi-option]')];
  let next=target.hasAttribute('data-multi-all')?(target.checked?null:[]):options.filter(o=>o.checked).map(o=>o.value);
  if(next!==null&&next.length===options.length)next=null;
  setMultiFilterValue(id,next);onChange(next);
  // Some legacy screens redraw their filters. Keep this chooser open while selecting more.
  const replacement=$(id);
  if(replacement&&replacement!==node){replacement.open=true;positionMultiFilter(replacement);const focus=target.hasAttribute('data-multi-all')?replacement.querySelector('[data-multi-all]'):[...replacement.querySelectorAll('[data-multi-option]')].find(o=>o.value===target.value);focus?.focus();}
 };
}
document.addEventListener('click',event=>{
 const clicked=event.target.closest('.multiFilter')?.id;
 for(const node of document.querySelectorAll('.multiFilter[open]'))if(node.id!==clicked)node.open=false;
});
document.addEventListener('keydown',event=>{
 if(event.key!=='Escape')return;
 const node=event.target.closest('.multiFilter[open]');if(node){event.preventDefault();node.open=false;node.querySelector('summary').focus();}
});
window.addEventListener('resize',()=>document.querySelectorAll('.multiFilter[open]').forEach(positionMultiFilter));
