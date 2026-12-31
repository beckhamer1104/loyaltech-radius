import test from 'node:test';
import assert from 'node:assert/strict';
import { normalize, voucherURL, qrMatrix, printDocument, MKS_ID } from '../src/lib/utils/mksNative.mjs';
const profile={name:'Paket 5K',sellingPrice:5000,validityValue:1,validityUnit:'DAYS',usageQuota:1073741824,usageDuration:4,usageDurationUnit:'HOURS'};
const raw={id:'demo-a',code:'DEMO-1',password:null,voucherType:'same',profile,agent:{name:'Agen <Test>'},status:'WAITING'};
const admin=(v={})=>normalize({...raw,...v},'admin',[],null);
const image='data:image/png;base64,aGVsbG8=';
test('admin profile, reseller, escaped HTML and no speed/device fields',()=>{
 const v=admin();assert.equal(v.agent,'Agen <Test>');assert.equal(v.price,5000);assert.equal(v.validity,'1 HARI');assert.equal(v.duration,'4 JAM');assert.equal(v.quota,'1 GB');
 const html=printDocument([v],{phone:'0852TEST'},()=>image);assert.match(html,/Agen &lt;Test&gt;/);assert.match(html,/5\.000/);assert.match(html,/1 GB/);assert.match(html,/DEMO-1/);assert.match(html,/#FF4500/);assert.doesNotMatch(html,/SPEED:|1 perangkat|Agen <Test>/i);
});
test('agent credentials, URL encoding and unlimited quota/duration',()=>{
 const v=normalize({id:'b',code:'u &+',password:'p&?=',voucherType:'different',profileName:'Paket agen',sellingPrice:2000,validity:'7 DAYS',usageQuota:null,usageDuration:null},'agent',[],{name:'Reseller A'});
 assert.equal(v.agent,'Reseller A');assert.equal(v.validity,'7 HARI');assert.equal(v.duration,'UNLIMITED');assert.equal(v.quota,'UNLIMITED');
 const u=new URL(voucherURL(v));assert.equal(u.hostname,'loyaltech.gtlo');assert.equal(u.pathname,'/login');assert.equal(u.searchParams.get('username'),'u &+');assert.equal(u.searchParams.get('password'),'p&?=');
 assert.match(printDocument([v],{},()=>image),/PASS: p&amp;\?=/);
});
test('QR matrix deterministic and unique for different username/password',()=>{
 const a=admin(),b=admin({code:'DEMO-2'}),c=admin({password:'other',voucherType:'different'});
 const m=qrMatrix(a);assert.ok(m.length>=21);assert.equal(m.length,m[0].length);assert.deepEqual(m,qrMatrix(a));assert.notDeepEqual(m,qrMatrix(b));assert.notDeepEqual(m,qrMatrix(c));assert.throws(()=>voucherURL(admin({voucherType:'different'})),/kredensial/i);
});
test('F4 landscape 5x4 and 20 cards per sheet, no blank final sheet',()=>{
 for(const n of [1,20,21,40,41]){
  const rows=Array.from({length:n},(_,i)=>admin({code:'DEMO'+i}));
  const html=printDocument(rows,{},()=>image);assert.equal((html.match(/class="lt-mks-card"/g)||[]).length,n);assert.equal((html.match(/class="lt-mks-sheet"/g)||[]).length,Math.ceil(n/20));
  assert.match(html,/size:330mm 210mm/);assert.match(html,/repeat\(5,62mm\)/);assert.match(html,/break-after:page/);
 }
 assert.equal(MKS_ID,'lt-mks-f4-native-v42');
});
