function beginSiteLoading(){
 const splash=document.getElementById('siteLoading');
 const navigation=performance.getEntriesByType('navigation')[0];
 const sameSite=document.referrer&&new URL(document.referrer).origin===location.origin;
 let visited=false;
 try{
  visited=sessionStorage.getItem('site-opening-seen')==='1';
  sessionStorage.setItem('site-opening-seen','1');
 }catch{}
 const internal=sameSite||(!document.referrer&&visited);
 if(matchMedia('(prefers-reduced-motion: reduce)').matches||
  navigation?.type==='back_forward'||(internal&&navigation?.type!=='reload'))return ()=>{};
 splash.hidden=false;
 const started=performance.now();
 let closing=false;
 const finish=()=>{
  if(closing)return;
  closing=true;
  clearTimeout(fallback);
  setTimeout(()=>{
   splash.classList.add('loadingComplete');
   setTimeout(()=>{splash.hidden=true;},240);
  },Math.max(0,1400-(performance.now()-started)));
 };
 const fallback=setTimeout(finish,3400);
 return finish;
}
const finishSiteLoading=beginSiteLoading();
