// Local preview only: isolated demonstration state; never bundled into the Worker.
import http from 'node:http';
import worker from './dist/server/index.js';
import {equipmentFixture,EquipmentDatabase} from './tests/equipment-fixture.mjs';
import {amazonFixture,AmazonTestDatabase} from './tests/amazon-fixture.mjs';
const state=equipmentFixture(),token=crypto.randomUUID()+crypto.randomUUID();
const digest=Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))).toString('hex');
state.users=[{id:'preview',username:'preview',name:'חשבון הדגמה',role:'admin',digest:'preview-only'}];
state.sessions=[{token:digest,user:'preview',scope:'warehouse',exp:Date.now()+86400000}];
const env={DB:new AmazonTestDatabase(state,amazonFixture())},ctx={waitUntil(promise){promise.catch(()=>{});}};
await worker.fetch(new Request('http://preview.test/api/printerSuppliesConfigure',{method:'POST',headers:{Origin:'http://preview.test',Authorization:'Bearer '+token,'Content-Type':'application/json'},body:'{}'}),env,ctx);
http.createServer(async(req,res)=>{try{
 if(req.url==='/__qa/mobile'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});res.end('<!doctype html><meta charset="utf-8"><title>בדיקת נייד · נתוני הדגמה</title><style>body{margin:0;background:#dde5ee;display:grid;justify-content:center}iframe{width:390px;height:844px;border:0;background:white}</style><iframe title="בדיקת נייד" src="/warehouse?view=purchases"></iframe>');return;}
 const chunks=[];for await(const chunk of req)chunks.push(chunk);
 const headers=new Headers();for(const [key,value] of Object.entries(req.headers))if(value!==undefined)headers.set(key,Array.isArray(value)?value.join(','):value);
 headers.set('Authorization','Bearer '+token);
 const origin=req.headers.origin??'http://'+req.headers.host;
 const request=new Request(new URL(req.url,origin),{method:req.method,headers,...(!['GET','HEAD'].includes(req.method)?{body:Buffer.concat(chunks)}:{})});
 const response=await worker.fetch(request,env,ctx);res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));
}catch(error){res.writeHead(500);res.end(String(error));}}).listen(Number(process.env.PORT??3000),'0.0.0.0',()=>console.log('Equipment preview ready'));
