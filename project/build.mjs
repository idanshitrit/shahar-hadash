import { readFile, writeFile, mkdir } from 'node:fs/promises';
const roundsView=await readFile('rounds-view.js','utf8');
const productArtSource=await readFile('product-art.js','utf8');
const desktopArt=await readFile('desktop.svg','utf8'),theme=await readFile('theme.css','utf8');
const [server, setup, html, rounds, push, worker, icon, portraits] = await Promise.all(['server.js','setup.js','index.html','rounds.js','push.js','service-worker.js','icon.svg','mapping-portraits.json'].map(file=>readFile(file,'utf8')));
const [equipmentServer,equipmentClient,equipmentCss]=await Promise.all(['equipment.js','equipment-client.js','equipment.css'].map(file=>readFile(file,'utf8')));
const [amazonShared,amazonServer,amazonClient,amazonCss]=await Promise.all(['amazon-purchases-shared.js','amazon-purchases-server.js','amazon-purchases-client.js','amazon-purchases.css'].map(file=>readFile(file,'utf8')));
const [multiShared,multiClient,multiCss]=await Promise.all(['multi-filter-shared.js','multi-filter-client.js','multi-filter.css'].map(file=>readFile(file,'utf8')));
const multiRuntime=multiShared.replace(/^export /gm,'');
const amazonSharedRuntime=amazonShared.replace(/^import .*\n/gm,'').replace(/^export /gm,'');
const [printerCatalog,printerServer,printerClient,printerCss]=await Promise.all(['printer-supplies.json','printer-supplies.js','printer-supplies-client.js','printer-supplies.css'].map(file=>readFile(file,'utf8')));
const [orderServer,orderClient,orderCss]=await Promise.all(['warehouse-orders.js','warehouse-orders-client.js','warehouse-orders.css'].map(file=>readFile(file,'utf8')));
const [purchasingUrls,purchasingCss]=await Promise.all(['purchasing-urls.js','purchasing.css'].map(file=>readFile(file,'utf8')));
const [emblem, skyline, navigation, navigationCss, loading, loadingScript] = await Promise.all(
  ['mission-emblem.png','mission-skyline.png','site-navigation.html','site-navigation.css','site-loading.html','site-loading.js'].map(file=>readFile(file)));
const artParts=JSON.parse(printerCatalog).supplies.flatMap(s=>s.skus.map(sku=>[sku.code.toUpperCase().replace(/[^A-Z0-9]/g,''),s.name]));
const shell = template => template
  .replace('__SITE_NAVIGATION__',navigation.toString('utf8'))
  .replace('__SITE_NAVIGATION_CSS__',navigationCss.toString('utf8'))
  .replace('__SITE_LOADING__',loading.toString('utf8'))
  .replace('__SITE_LOADING_SCRIPT__',loadingScript.toString('utf8'))
  .replace('__ROUNDS_VIEW_SCRIPT__',roundsView)
  .replace('__EQUIPMENT_SCRIPT__','const artPartNames=new Map('+JSON.stringify(artParts)+');\n'+productArtSource+'\n'+equipmentClient.replace('__DESKTOP__',desktopArt.replaceAll('\n','')))
  .replace('__EQUIPMENT_CSS__',equipmentCss)
  .replace('__AMAZON_PURCHASES_SCRIPT__',amazonSharedRuntime+'\n'+amazonClient)
  .replace('__AMAZON_PURCHASES_CSS__',amazonCss)
  .replace('__MULTI_FILTER_SCRIPT__',multiRuntime+'\n'+multiClient)
  .replace('__MULTI_FILTER_CSS__',multiCss+theme)
  .replace('__MISSION_SKYLINE__','data:image/png;base64,'+skyline.toString('base64'))
  .replace('__PRINTER_SUPPLIES_SCRIPT__',printerClient)
  .replace('__PRINTER_SUPPLIES_CSS__',printerCss)
  .replace('__WAREHOUSE_ORDERS_SCRIPT__',orderClient)
  .replace('__WAREHOUSE_ORDERS_CSS__',orderCss)
  .replace('__PURCHASING_URLS__',purchasingUrls)
  .replace('__PURCHASING_CSS__',purchasingCss)
  .replaceAll('__MISSION_EMBLEM__','data:image/png;base64,'+emblem.toString('base64'));
const teamPhoto = await readFile('team-portrait.webp');
await mkdir('dist/server',{recursive:true});
await writeFile('dist/server/index.js',setup.replaceAll('export const','const')+rounds+'\n'+push+'\n'+
  multiRuntime+'\n'+amazonSharedRuntime+'\n'+amazonServer+'\n'+
  'const printerSupplyCatalog = '+printerCatalog+';\n'+equipmentServer+'\n'+printerServer+'\n'+
  purchasingUrls+'\n'+orderServer+'\n'+
  'const page = '+JSON.stringify(shell(html))+';\n'+
  'const serviceWorker = '+JSON.stringify(worker)+';\n'+
  'const mappingPortraits = '+portraits+';\n'+
  'const teamPortrait = '+JSON.stringify('data:image/webp;base64,'+teamPhoto.toString('base64'))+';\n'+
  'const appIcon = '+JSON.stringify(icon)+';\n'+server.replace(/^import .*\n/gm,''));
