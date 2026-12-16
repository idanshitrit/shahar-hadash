export function equipmentFixture(){
 return {users:[],sessions:[],moves:[],scrap:[],weeklyRounds:{},items:[
  {id:'kvm',name:'KVM מאובטח',kind:'asset',count:6,serial:'',locations:['H2','H4'],location:'H2, H4',reorderAt:1},
  {id:'webcam',name:'מצלמות רשת',kind:'asset',count:24,locations:['D2']},
  {id:'loan',name:'לפטופים להשאלה',kind:'asset',count:16,locations:['A2','A3']},
  {id:'mice',name:'עכברי USB',kind:'supply',stock:'מלאי מספק',locations:['A1']},
  {id:'low-keyboard',name:'מקלדות נמוכות',kind:'supply',stock:'נדרש חידוש',locations:['D2']},
  {id:'147',name:'טונר HP 147',kind:'asset',count:1,locations:['F3']},
  {id:'lex50',name:'טונר Lexmark למדפסת MS410',kind:'asset',count:15,locations:['F2']}
 ],offices:[
  {id:'SECRET_OFFICE_ID',name:'SECRET_OFFICE_NAME',floor:'12',unit:'מש״ן 15',location:'SECRET_LOCATION',notes:'SECRET_NOTES',position:{x:1,y:2,w:3,h:4},stationNetworksMigrated:true,devices:[],stations:[
   {id:'SECRET_STATION_ID',name:'SECRET_EMPLOYEE_NAME',screenCount:2,screenModelCounts:[{model:'HP E273Q',count:2}],hasKvm:true,kvmType:'מאובטח',iptlPhone:true,missionPhone:true,notes:'SECRET_STATION_NOTES',networks:[
    {type:'ADSL',computerName:'SECRET_COMPUTER',mac:'SECRET_MAC',camera:false,speaker:false},
    {type:'מנוהלת',camera:true,speaker:true},{type:'ניהולית',camera:true,speaker:true},
    {type:'השחרה',count:2}
   ]}
  ],printDevices:[{id:'p1',kind:'printer',network:'ירוקה',model:'M610',hasController:true}]},
  {id:'other-secret',name:'SECRET_ANOTHER_OFFICE',unit:'מש״ן 2',stations:[],printDevices:[{id:'p2',kind:'printer',network:'ניהולית',model:'MS415dn'}]}
 ],centralPrintDevices:[
  {id:'p1',kind:'printer',network:'ירוקה',model:'M610',unit:'מש״ן 15',floor:'SECRET_FLOOR',location:'SECRET_CENTRAL_LOCATION'},
  {id:'p3',kind:'printer',network:'ניהולית',model:'M610',unit:'מש״ן 11',floor:'11',location:'SECRET_CENTRAL_LOCATION'},
  {id:'scanner',kind:'scanner',network:'ירוקה',model:'S1500',unit:'מש״ן 11'}
 ],mappingHistory:[{office:'SECRET_OFFICE_NAME',station:'SECRET_EMPLOYEE_NAME',unit:'מש״ן 15',time:'2026-12-01T12:00:00Z'}]};
}
export class EquipmentDatabase{
 constructor(state){this.state=state;this.revision=1;this.conflict=false;}
 prepare(){const db=this;return {values:[],bind(...values){this.values=values;return this;},async first(){return {payload:JSON.stringify(db.state),revision:db.revision};},async run(){if(db.conflict||this.values[1]!==db.revision)return {meta:{changes:0}};db.state=JSON.parse(this.values[0]);db.revision++;return {meta:{changes:1}};}};}
}
