// First matching accessory wins over the device it belongs to.
const productRules=[
 ['ties',/אזי?קו[נן]|אזי?קני|אזי?ק[ןנ]ים|זיפ טיי|(?:zip|cable|wire|tie)[ -]?(?:ties|tie|wraps?)|ty[ -]?rap/i],
 ['organizer',/מארגנ.*כבל|אורגניי?זר.*כבל|חבק.*כבל|מארגן.*כבל|מסדר.*כבל|סידור כבל|תופס.*כבל|תפס.*כבל|מחזיק.*כבל|תעל.*כבל|סקו[טת]ש|ולקרו|velcro|cable (?:management|organizer|clip|sleeve)/i],
 ['battery',/סולל|בטרי|בטריי|batter(?:y|ies)|^a{2,3}$/i],
 ['tape',/איזולירבנד|סלוטייפ|דבק|tape/i],
 ['label',/מדבקות|תוויות|labels?/i],
 ['kit',/ארגז|מזווד|ביקור שר|ציוד ביקור|toolbox|tool kit/i],
 ['adapter',/מתא[םמ]|ממיר|dongle|(?:hdmi|usb|vga|dvi|displayport|ethernet).*adapter|adapter.*(?:hdmi|usb|vga|dvi|displayport|ethernet)/i],
 ['pad',/משטח.*עכבר|פד לעכבר|mouse ?pad/i],
 ['clean',/מגבונ|מגבון|ספריי|ניקוי|אוויר דחוס|cleaning|compressed air/i],
 ['roller',/גליל.*(?:הזנה|העברה|איסוף|הפרדה)|גומיית איסוף|roller/i],
 ['fuser',/ערכת תחזוקה|פיוזר|fuser/i],
 ['ink',/מחסני?ת דיו|ראש דיו|ink cartridge|pg-?245|cl-?246/i],
 ['waste',/איסוף טונר|מי?כל.*איסוף/i],
 ['drum',/ערכת הדמיה|image unit/i],

 ['waste',/פסולת|waste|איסוף אבקה/i],
 ['drum',/תוף|יחידת (הדמיה|תמונה)|imag(?:e|ing) unit|drum|52d0z00|50fdz00/i],
 ['toner',/טי?ונר|toner|cartridge|מחסני?ת דיו|ראש דיו|212[xXaA]|50f0200|521h1/i],
 ['bag',/(?:^| )תיק(?:י[ם]?)?(?: |$)|backpack|laptop bag|sleeve/i],
 ['strip',/מפצל.*חשמל|רב שקע|power strip|surge protector/i],
 ['charger',/מטען|ספק כח|ספק כוח|charger|power adapter/i],
 ['fiber',/סיב|fiber|fibre|כבל.*אופטי/i],
 ['lan',/כבל.*רשת|ethernet|cat[ -]?[567]|rj-?45|network cable/i],
 ['power',/כבל.*חשמל|חשמל של|כבל.*קומקום|power cord|power cable|מארי(?:ך|כי|כים).*חשמל|חשמל.*מארי|חשמל.*נייד|extension cord/i],
 ['cable',/כבל|מארי(?:ך|כי|כים)|cable|hdmi|displayport|\bdvi\b|\bvga\b/i],
 ['stand',/רגלי|מעמד|mount|monitor arm/i],
 ['kvm',/kvm|בקר מדפס/i],
 ['mouse',/עכבר|mouse|mice/i],
 ['keyboard',/מקלד|keyboard/i],
 ['camera',/מצלמ|webcam|camera|c92[02]/i],
 ['headset',/אוזנ|אזני|headset|headphone/i],
 ['speaker',/רמקול|speaker/i],
 ['phone',/טלפון|ipte?l|phone/i],
 ['scanner',/סורק|scanner|scansnap|s1500/i],
 ['printer',/מדפס|printer|laserjet|lexmark|officejet/i],
 ['screen',/מסך|מסכ|טלוויז|טלויז|monitor|display|e273q|e223|\btv\b/i],
 ['laptop',/לפטופ|מחשב.*נייד|^נייד|laptop|notebook|macbook|thinkpad|latitude/i],
 ['computer',/מחשב|desktop|computer|optiplex|workstation/i],
 ['switch',/מתג|switch|router|נתב|רכזת|hub|תחנת עגינה|dock/i],
 ['drive',/דיסק|ssd|hdd|flash drive|זיכרון/i],
 ['strip',/מפצל/i],['cable',/usb/i]
];
function artCatalogName(name){
 if(typeof artPartNames==='undefined')return '';
 for(const token of String(name).toUpperCase().match(/[A-Z0-9-]{3,}/g)??[]){
  const label=artPartNames.get(token.replaceAll('-',''));
  if(label)return label;
 }
 return '';
}
function productKind(name,hint){
 name=String(name??'').normalize('NFKC').replace(/[־–—]/g,'-').replace(/\s+/g,' ').trim();
 const catalogName=artCatalogName(name);
 if(catalogName)name=catalogName;
 if(/מחסני?ת דיו|ראש דיו|ink cartridge|pg-?245|cl-?246/i.test(name))return 'ink';
 if(hint==='waste'||/איסוף טונר|פסולת|waste/i.test(name))return 'waste';
 if(/יחידת הדמיה|ערכת הדמיה|image unit|imaging unit|52d0z00|50fdz00/i.test(name))return 'drum';
 if(hint==='toner'&&!/תוף|פסולת|drum|waste/i.test(name))return 'toner';
 return productRules.find(([,re])=>re.test(name))?.[0]||hint||'box';
}
function productArt(name,hint){
 const kind=productKind(name,hint);
 const ink='#293442',metal='#a4b2c3',light='#e2e9f1',blue='#4093ed',dark='#131c2b';
 name=artCatalogName(name)||name;
 const accent=/מגנטה|מג׳נטה|ורוד|magenta/i.test(name)?'#dc3689':/צהוב|yellow/i.test(name)?'#f7be14':/כחול|ציאן|cyan/i.test(name)?'#06b6e5':ink;
 const r=(x,y,w,h,c,rad=2)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rad}" fill="${c}"/>`;
 const c=(x,y,d,f)=>`<circle cx="${x}" cy="${y}" r="${d}" fill="${f}"/>`;
 const p=(path,f)=>`<path d="${path}" fill="${f}"/>`;
 const line=(path,color=ink,w=3)=>`<path d="${path}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
 const repeat=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('');
 const screen=r(7,8,50,32,dark,3)+r(10,11,44,26,blue,1)+p('M10 30Q24 12 38 24T54 18V37H10Z','#acdfff')+p('M10 23Q28 39 54 22V37H10Z','#275dbe');
 const port=(i)=>r(10+i*8,29,6,5,dark,.6)+r(11+i*8,30,4,2,metal,0);
 let art;
 switch(kind){
 case 'ties':{
  const shade=/לבן|לבנ|white/i.test(name)?'#98a6b9':ink;
  art=line('M29 20C22 3 3 12 7 31C11 50 35 50 33 29L58 7',shade,4)+r(26,18,10,11,shade,2)+r(29,21,4,4,light,1)+
    line('M15 49L56 21M27 52L59 31',shade,3)+r(49,18,9,7,ink,1)+r(52,28,9,7,ink,1)+r(52,20,3,2,metal,0)+r(55,30,3,2,metal,0);
  break;}
 case 'organizer':art=repeat(3,i=>line('M5 '+(12+i*13)+'H59',[blue,metal,ink][i],4))+r(21,5,22,42,ink,6)+r(24,7,16,38,'#4c6079',4)+repeat(3,i=>r(27,11+13*i,10,4,light));break;
 case 'battery':art=repeat(2,i=>r(14+i*20,4,8,6,metal)+r(10+i*20,9,16,41,ink,3)+r(10+i*20,10,16,12,'#ec9956')+line('M'+(15+i*20)+' 16h6m-3 -3v6',dark,1.5)+r(15+i*20,43,6,2,light));break;
 case 'tape':art=c(29,30,21,ink)+r(29,40,32,11,ink)+c(29,26,21,'#4b5d74')+c(29,26,12,light)+c(29,26,9,'#fff')+p('M50 40H61V51L50 46Z',metal);break;
 case 'label':art=r(9,9,43,41,metal,4)+r(13,5,43,41,'white',4)+repeat(3,i=>r(17,9+i*12,35,9,'#bcdcff')+r(21,12+i*12,21,2,blue));break;
 case 'kit':art=line('M23 16V8H41V16',ink,5)+r(4,14,56,35,ink,5)+r(5,15,54,13,'#55657a')+r(13,24,7,10,metal)+r(44,24,7,10,metal)+r(24,35,16,6,light);break;
 case 'adapter':art=line('M23 19C0 17 3 42 17 42H31',ink,4)+r(20,12,15,14,ink)+r(34,14,11,10,metal)+r(27,32,31,19,ink,4)+r(44,35,11,13,metal)+r(47,37,6,9,dark);break;
 case 'pad':art=r(4,11,56,36,blue,5)+r(4,8,56,36,ink,5)+r(33,13,16,25,light,8)+r(40,16,2,6,metal);break;
 case 'clean':art=r(17,17,30,35,metal,5)+r(18,23,28,23,blue)+r(24,10,16,8,ink)+r(27,4,10,8,metal)+line('M39 6L55 3M39 9L55 12',blue,2);break;
 case 'roller':art=r(2,26,60,5,metal)+repeat(3,i=>r(8+i*18,17,12,22,ink,3)+r(10+i*18,21,8,4,metal));break;
 case 'fuser':art=r(4,11,56,34,ink,4)+r(9,17,46,15,dark)+r(10,19,44,9,'#d87a40')+r(14,36,36,4,metal);break;
 case 'ink':art=r(16,6,32,39,ink,4)+r(22,43,20,6,dark)+r(20,12,24,25,'white')+repeat(3,i=>r(22+i*7,19,6,12,/שחור|black/i.test(name)?ink:[blue,'#dc3689','#f7be14'][i]));break;

 case 'laptop':art=screen+p('M7 40H57L63 47H1Z',metal)+r(1,47,62,3,ink)+p('M12 41H52L55 44H9Z',ink)+r(26,45,12,2,light);break;
 case 'screen':art=r(28,37,8,12,metal)+r(19,48,26,3,metal)+screen;break;
 case 'computer':art=r(17,4,30,48,ink,4)+r(20,7,24,42,dark)+r(23,11,18,3,metal)+c(38,22,2,blue)+repeat(6,i=>r(24,29+i*3,16,1,ink));break;
 case 'mouse':art=r(17,5,30,46,metal,15)+r(18,5,28,43,light,14)+line('M32 6V23M19 23H45',metal,1)+r(30,10,4,9,ink);break;
 case 'keyboard':art=r(2,14,60,30,metal,4)+r(2,12,60,30,ink,4)+repeat(4,j=>repeat(10,i=>r(5+i*5.5,15+j*5,4.4,3.8,light,.7)))+r(18,36,28,3,light);break;
 case 'headset':art=line('M11 34V23a21 18 0 0 1 42 0v12',ink,5)+r(6,23,13,23,dark,6)+r(45,23,13,23,dark,6)+line('M51 40Q51 51 32 50',metal)+r(26,48,10,4,ink);break;
 case 'camera':art=r(23,30,18,12,metal)+r(15,41,34,4,ink)+r(5,11,54,24,ink,11)+c(32,23,11,dark)+c(32,23,7,blue)+c(32,23,5,'#123264')+c(30,21,2,'#fff')+c(51,23,1.6,'#60dfbf');break;
 case 'speaker':art=repeat(2,i=>r(7+27*i,8,23,40,ink,5)+c(18.5+27*i,32,9,dark)+c(18.5+27*i,32,5,metal)+c(18.5+27*i,17,3,metal));break;
 case 'phone':art=r(9,10,46,38,ink,5)+r(6,6,14,45,dark,6)+r(11,16,9,24,ink)+r(25,14,26,11,'#9ed5ff')+repeat(12,i=>r(26+i%4*6,29+Math.floor(i/4)*5,4,3,metal,1));break;
 case 'printer':art=r(15,5,34,20,metal)+r(18,3,28,18,'white')+r(6,17,52,27,ink,5)+r(7,18,50,10,metal)+c(50,23,2,blue)+r(13,30,38,8,dark)+p('M17 34H47L51 51H13Z',light)+repeat(3,i=>r(21,38+4*i,22,1,metal));break;
 case 'scanner':art=p('M15 29L10 6H54L49 29Z',ink)+p('M19 28L15 4H49L45 28Z','white')+r(8,23,48,18,metal,4)+r(12,33,40,6,ink)+p('M19 36H45L50 52H14Z',light)+c(50,28,2,blue);break;
 case 'toner':case 'drum':art=r(3,21,58,17,ink)+r(8,16,48,26,dark,5)+r(11,18,42,8,'#526075')+r(14,20,21,5,'white')+r(37,20,13,5,accent)+r(10,33,44,6,kind==='drum'?'#32bca5':accent)+r(19,12,26,5,ink);break;
 case 'waste':art=r(7,16,50,26,metal,5)+r(12,11,40,8,ink)+repeat(4,i=>r(13+11*i,8,6,6,dark))+r(11,22,42,16,light)+r(21,27,22,5,metal);break;
 case 'bag':art=line('M24 17V8H40V17',ink,4)+r(7,13,50,36,ink,7)+r(10,25,44,21,dark,5)+r(13,29,38,1,metal)+r(18,29,2,5,metal);break;
 case 'charger':art=line('M25 32H14Q4 32 6 17Q6 9 17 9H35')+r(32,6,10,6,metal)+r(20,18,32,28,ink,5)+r(26,46,3,7,metal)+r(43,46,3,7,metal)+p('M38 21L29 33H35L32 42L43 29H36Z',light);break;
 case 'strip':art=line('M13 32C2 32 2 9 17 9H30')+r(9,19,51,24,metal,5)+r(9,17,51,24,light,5)+repeat(3,i=>c(18+i*13,29,5.7,'white')+r(15+i*13,26,1.6,5,ink)+r(19+i*13,26,1.6,5,ink))+r(52,23,5,12,'#f07247');break;
 case 'power':case 'lan':case 'fiber':case 'cable':{
 const wire=kind==='lan'?blue:kind==='fiber'?'#e7ac23':ink;
 art=line('M9 17V31C9 55 48 54 48 29C48 8 19 8 19 29C19 51 56 50 56 27V17',wire,4)+r(4,10,10,11,ink)+r(51,10,10,11,ink);
 art+=kind==='power'?r(5,4,3,8,metal)+r(11,4,3,8,metal):r(5,4,8,7,metal,1)+r(52,4,8,7,metal,1);
 if(kind==='lan')art+=repeat(4,i=>r(5+i*2,4,1,4,'#f4bf48'));
 break;}
 case 'stand':art=line('M12 12H52M32 12V39L12 48M32 39L52 48',ink,5);break;
 case 'switch':case 'kvm':art=p('M5 23L12 14H52L59 23Z',metal)+r(5,23,54,18,ink)+repeat(6,port)+repeat(3,i=>c(13+8*i,37,1,'#51dabe'));break;
 case 'drive':art=r(15,14,34,34,ink,5)+r(21,6,22,10,metal)+r(20,22,24,16,light)+r(24,25,16,3,blue);break;
 default:art=p('M7 17L32 5L57 17V41L32 53L7 41Z','#ddaa70')+p('M7 17L32 5L57 17L32 29Z','#f4d8ad')+p('M32 29L57 17V41L32 53Z','#b98451')+p('M18 12L24 9L49 21V30L43 33V24Z','#ffedc9');
 }
 return '<svg class="productArt" viewBox="0 0 64 56" aria-hidden="true" focusable="false">'+art+'</svg>';
}
function productTitle(name,content,hint){
 return '<div class="productTitle">'+productArt(name,hint)+'<div>'+content+'</div></div>';
}
