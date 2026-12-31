import test from 'node:test';
import assert from 'node:assert/strict';
import { normalize, voucherURL, qrMatrix, printDocument, MKS_ID, paperDimensions } from '../src/lib/utils/mksNative.mjs';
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
 assert.match(printDocument([v],{},()=>image),/PASSWORD<\/div><div class="lt-mks-code">p&amp;\?=/);
});
test('QR matrix deterministic and unique for different username/password',()=>{
 const a=admin(),b=admin({code:'DEMO-2'}),c=admin({password:'other',voucherType:'different'});
 const m=qrMatrix(a);assert.ok(m.length>=21);assert.equal(m.length,m[0].length);assert.deepEqual(m,qrMatrix(a));assert.notDeepEqual(m,qrMatrix(b));assert.notDeepEqual(m,qrMatrix(c));assert.throws(()=>voucherURL(admin({voucherType:'different'})),/kredensial/i);
});
test('A4 and F4 landscape 5 columns × 4 rows, exactly 20 per sheet',()=>{
 for(const paper of ['A4','F4'])for(const n of [1,19,20,21,40,41,100,500]){
  const rows=Array.from({length:n},(_,i)=>admin({code:'DEMO'+i}));
  const html=printDocument(rows,{},()=>image,paper);
  assert.equal((html.match(/class="lt-mks-card"/g)||[]).length,n);
  const sheets=html.split('<section class="lt-mks-sheet">').slice(1);
  assert.equal(sheets.length,Math.ceil(n/20));
  sheets.forEach((sheet,i)=>assert.equal((sheet.match(/class="lt-mks-card"/g)||[]).length,Math.min(20,n-i*20)));
  assert.match(html,new RegExp('size:'+paperDimensions(paper).pageWidth+'mm 210mm'));
  assert.ok(html.includes('repeat(5,var(--lt-width))'));assert.ok(html.includes('repeat(4,var(--lt-height))'));
  assert.match(html,/break-after:page/);
 }
 const a=paperDimensions('A4'),f=paperDimensions('F4');
 assert.equal(a.width,190);assert.equal(a.height,98);
 assert.ok(Math.abs(f.width/a.width-f.height/a.height)<1e-12);
 assert.equal(f.scale,330/297);assert.throws(()=>paperDimensions('Letter'));
 assert.equal(MKS_ID,'lt-mks-f4-native-v42');
});


test('Unlimited/empty limits are omitted independently and finite limits remain',()=>{
 const cases=[
  [null,null,false,false],
  [undefined,undefined,false,false],
  [0,0,false,false],
  ['0','0',false,false],
  [4,null,true,false],
  [null,1073741824,false,true],
  [4,1073741824,true,true]
 ];
 for(const [usageDuration,usageQuota,duration,quota] of cases){
  const v=admin({profile:{...profile,usageDuration,usageQuota}});
  const html=printDocument([v],{},()=>image);
  assert.equal(html.includes('<span>DURASI</span>'),duration);
  assert.equal(html.includes('<span>KUOTA</span>'),quota);
  assert.doesNotMatch(html,/UNLIMITED/);
  assert.match(html,duration||quota?/MASA AKTIF: 1 HARI/:/MASA AKTIF: 1-Hari/);
 }
});

test('wordmark beside logo, agent appears only in footer; stable colors across roles',()=>{
 const id='agent-toger';
 const a=admin({agent:{id,name:'Toger'}});
 const b=normalize({id:'b',code:'DEMO-2',profileName:'Paket 5K',sellingPrice:5000,validity:'1 DAYS'},'agent',[],{id,name:'Toger'});
 const html=printDocument([a],{logo:image},()=>image);
 const html2=printDocument([b],{},()=>image);
 const color=s=>s.match(/--lt-agent:(#[0-9a-fA-F]{6});/)[1];
 assert.equal(color(html),color(html2));
 assert.notEqual(color(html),color(printDocument([admin({agent:{id:'agent-other',name:'Other'}})],{},()=>image)));
 assert.match(html,/<div class="lt-mks-brand"><img [^>]+><div class="lt-mks-brandcopy"><div class="lt-mks-wordmark">LOYAL TECH WiFi<\/div>/);
 assert.match(html,/<div class="lt-mks-footer"><span>CS: [^<]+<\/span><span>AGEN: Toger<\/span>/);
 assert.equal((html.match(/AGEN: Toger/g)||[]).length,1);
 assert.match(html,/--lt-agent-tint:#[0-9a-fA-F]{6}/);
 assert.match(html,/@font-face\{font-family:Manrope;src:url\(data:font\/woff;base64,/);
 assert.match(html,/font-src data:/);
});


test('V4.5 independent nominal and agent colors, adaptive layout and configurable branding',()=>{
 const v=admin({agent:{id:'toger',name:'Toger'},profile:{...profile,sellingPrice:3000}});
 const settings={agentColors:{toger:'#112233'},priceColors:{3000:'#aabbcc'},wifiName:'LOYAL TEST',slogan:'Cepat & hemat',csPhone:'08123',loginURL:'https://wifi.example/login'};
 const html=printDocument([v],{preferences:settings},row=>{assert.equal(new URL(voucherURL(row)).host,'wifi.example');return image});
 assert.match(html,/--lt-price:#aabbcc;--lt-ink:#111;--lt-agent:#112233/);
 assert.match(html,/lt-mks-footer\{background:var\(--lt-price\)/);
 assert.match(html,/lt-mks-card:before\{[^}]*background:var\(--lt-agent\)/);
 assert.match(html,/width:190px;height:98px/);assert.match(html,/width:55px;height:55px/);
 assert.match(html,/Cepat &amp; hemat/);assert.match(html,/CS: 08123/);assert.match(html,/Buka browser: wifi.example/);
 assert.doesNotMatch(html,/PROFIL:/);
 const changed=printDocument([v],{preferences:{...settings,agentColors:{toger:'#445566'}}},()=>image);
 assert.match(changed,/--lt-price:#aabbcc;--lt-ink:#111;--lt-agent:#445566/);
});
test('distinct credentials and long mixed codes remain complete',()=>{
 const v=admin({code:'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.slice(0,24),password:'0123456789abcdefghijklmn',voucherType:'different'});
 const html=printDocument([v],{},()=>image);
 assert.match(html,/lt-mks-creds dual/);assert.match(html,/USERNAME/);assert.match(html,/PASSWORD/);
 assert.ok(html.includes(v.code));assert.ok(html.includes(v.pass));
});
