let roundDayChoice={date:null,today:null};
function resetRoundDayChoice(){roundDayChoice={date:null,today:null};}
function selectedRoundDay(rounds){
 const {days,today}=rounds;
 if(roundDayChoice.today!==today||(!days.some(day=>day.date===roundDayChoice.date)&&roundDayChoice.date!==today))
  roundDayChoice={date:today,today};
 return days.find(day=>day.date===roundDayChoice.date)??{date:today,slots:[]};
}
function roundCompletionState(slot){
 if(slot.status==='done')return {kind:'done',label:'בוצע',icon:'✓',hint:'הביצוע עודכן במערכת'};
 if(slot.status==='missed')return {kind:'missed',label:'לא בוצע',icon:'✕',hint:'סומן כלא בוצע'};
 if(slot.overdue)return {kind:'missed',label:'לא בוצע',icon:'!',hint:'מועד הסבב עבר ולא נרשם ביצוע'};
 return {kind:'pending',label:'טרם בוצע',icon:'◷',hint:slot.started?'ממתין לעדכון ביצוע':'ממתין למועד הסבב'};
}
function roundDayMarkup(){
 const {days,today}=state.rounds,selected=selectedRoundDay(state.rounds);
 const weekday=date=>new Date(date+'T12:00:00Z').toLocaleDateString('he-IL',{weekday:'long',timeZone:'UTC'});
 const dateLabel=date=>new Date(date+'T12:00:00Z').toLocaleDateString('he-IL',{day:'numeric',month:'long',timeZone:'UTC'});
 const tabDays=days.some(day=>day.date===today)?days:[...days,{date:today,slots:[]}];
 const completed=selected.slots.filter(slot=>slot.status==='done').length;
 const dayTitle=(selected.date===today?'היום · ':'')+weekday(selected.date)+' · '+dateLabel(selected.date);
 const tabs=tabDays.map(day=>'<button type="button" data-round-date="'+day.date+'" aria-pressed="'+(day.date===selected.date)+'"'+
  (day.date===today?' aria-current="date"':'')+'><span>'+esc(day.date===today?'היום':weekday(day.date).replace('יום ',''))+'</span><small>'+esc(day.date.slice(8)+'.'+day.date.slice(5,7))+
  ''+'</small></button>').join('');
 const cards=selected.slots.map((slot,index)=>{
  const status=roundCompletionState(slot),key=esc(slot.key),done=slot.status==='done';
  const swap=slot.changed?'<small class="roundReplacement">החלפה במקום '+esc(slot.previous)+'</small>':'';
  return '<article class="roundSlotCard is-'+status.kind+'" aria-label="'+esc((index===0?'סבב בוקר':'סבב צהריים')+' '+slot.slot)+'">'+
   '<div class="roundSlotTop"><span>'+ (index===0?'סבב בוקר':'סבב צהריים')+'</span><bdi>'+esc(slot.slot)+'</bdi></div>'+
   '<div class="roundAssignee"><small>אחראי הסבב</small><strong>'+esc(slot.name)+'</strong>'+swap+'</div>'+
   '<div class="roundStatusBanner" role="status"><span aria-hidden="true">'+status.icon+'</span><div><strong>'+status.label+'</strong><small>'+status.hint+'</small></div></div>'+
   (slot.updatedBy?'<p class="roundUpdated">עודכן על ידי '+esc(slot.updatedBy)+'</p>':'')+
   '<div class="roundStatusActions" role="group" aria-label="עדכון ביצוע הסבב">'+
    '<button class="roundMarkDone" type="button" data-status="done" data-key="'+key+'" aria-pressed="'+done+'"'+(done?' disabled':'')+'><span aria-hidden="true">✓</span> '+(done?'הסבב בוצע':'סימון בוצע')+'</button>'+
    (!done?'<button class="roundMarkMissed" type="button" data-status="missed" data-key="'+key+'" aria-pressed="'+(slot.status==='missed')+'"'+(slot.status==='missed'?' disabled':'')+'><span aria-hidden="true">✕</span> סימון לא בוצע</button>':'')+'</div>'+
   (!done?'<button class="roundReplace" type="button" data-round="'+key+'">החלפת אחראי</button>':'')+'</article>';
 }).join('');
 return '<div class="roundDayTabs" role="group" aria-label="בחירת יום לסבב">'+tabs+'</div>'+
  '<div class="roundDayHeading"><div><h3>'+esc(dayTitle)+'</h3><p aria-live="polite">'+(selected.slots.length?completed+' מתוך '+selected.slots.length+' סבבים בוצעו':'אין סבב מתוכנן ליום הזה')+'</p></div>'+
  (selected.date!==today?'<button type="button" data-round-date="'+today+'">חזרה להיום</button>':'')+'</div>'+
  '<div class="roundDayCards">'+(cards||'<div class="roundNoSchedule"><strong>אין סבב מתוכנן להיום</strong><p>אפשר לבחור יום אחר מהשבוע למעלה.</p></div>')+'</div>';
}
