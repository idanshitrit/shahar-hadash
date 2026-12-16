import {EquipmentDatabase} from './equipment-fixture.mjs';
export function amazonFixture(){
 const order=(id,date,title,quantity,unitCents,amountCents,category,status='delivery')=>({
  id,date,dateSource:'confirmation',amountCents,currency:'USD',status,confirmed:true,categories:[category],
  items:[{title,quantity,unitCents,category,detail:'full',asin:null}],
  events:[{kind:'confirmed',date:date+'T13:00:00Z'},{kind:status,date:date+'T17:00:00Z'}],refunds:[]
 });
 const orders=[
  order('100-0000001-0000001','2026-12-01','טונר למדפסת · שחור',3,12000,39150,'printing','shipment'),
  order('100-0000002-0000002','2026-10-12','מחשב נייד לדוגמה',4,85000,369750,'computers'),
  order('100-0000003-0000003','2026-08-14','כבלי DisplayPort · מארז',20,1200,26100,'cables'),
  order('100-0000004-0000004','2026-05-18','מקלדות USB',6,2500,16313,'peripherals'),
  order('100-0000005-0000005','2025-11-21','טונר צבעוני לדוגמה',2,23000,50083,'printing'),
  order('100-0000006-0000006','2025-09-11','מערכת מיקרופונים',1,28500,31029,'audio-video'),
  order('100-0000007-0000007','2025-05-04','מארז דיסקים',4,2400,10452,'media'),
  order('100-0000008-0000008','2024-11-01','מחשב נייד לדוגמה',2,75000,163125,'computers'),
  order('100-0000009-0000009','2024-08-17','מדפסת משרדית',1,36000,39150,'printers'),
  order('100-0000010-0000010','2024-05-21','כבל HDMI',3,1000,3263,'cables','cancelled')
 ];
 orders[4].status='refund';orders[4].refunds=[{amountCents:25000,date:'2026-01-10T14:00:00Z',provisional:false}];
 orders.push({id:'100-0000011-0000011',date:'2026-11-15',dateSource:'notice',amountCents:null,currency:'USD',status:'delivery',confirmed:false,categories:['other'],items:[],events:[{kind:'delivery',date:'2026-11-15T16:00:00Z'}],refunds:[]});
 return {version:1,source:'amazon-email',readAt:'2026-12-10T18:00:00Z',coverage:{years:['2024','2025','2026']},orders:orders.sort((a,b)=>b.date.localeCompare(a.date))};
}
export class AmazonTestDatabase extends EquipmentDatabase{
 constructor(state,snapshot=null){super(state);this.purchaseImports=new Map(snapshot?[['fixture',{id:'fixture',imported_at:snapshot.readAt,payload:JSON.stringify(snapshot)}]]:[]);this.purchaseReads=0;this.purchaseWrites=0;}
 prepare(sql){
  if(!sql.includes('amazon_purchase_imports'))return super.prepare(sql);
  const db=this;
  return {values:[],bind(...values){this.values=values;return this;},async first(){
   db.purchaseReads++;
   if(sql.includes('WHERE id=?'))return db.purchaseImports.get(this.values[0])??null;
   return [...db.purchaseImports.values()].sort((a,b)=>b.imported_at.localeCompare(a.imported_at))[0]??null;
  },async run(){
   const [id,imported_at,payload]=this.values;
   if(db.purchaseImports.has(id))return {meta:{changes:0}};
   db.purchaseImports.set(id,{id,imported_at,payload});db.purchaseWrites++;return {meta:{changes:1}};
  }};
 }
}
