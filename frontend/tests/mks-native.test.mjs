import test from 'node:test';
import assert from 'node:assert/strict';
import { normalize, voucherURL, qrMatrix, printDocument, MKS_ID, paperDimensions } from '../src/lib/utils/mksNative.mjs';
import {calculatePrintLayout,DEFAULT_PRINT_OPTIONS,MIKHMON_FLOW_PRESET,readPrintPreference,savePrintPreference} from '../src/lib/utils/mksPrintLayout.mjs';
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
  assert.match(html,/--lt-columns:5;--lt-rows:4/);
  assert.ok(html.includes('repeat(var(--lt-columns),var(--lt-width))'));assert.ok(html.includes('repeat(var(--lt-rows),var(--lt-height))'));
  assert.match(html,/break-after:page/);
 }
 const a=calculatePrintLayout('A4'),f=calculatePrintLayout('F4');
 assert.ok(f.width>a.width);
 assert.ok(a.gridHeight/a.printableHeight>.99);
 assert.ok(f.gridHeight/f.printableHeight>.99);
 assert.throws(()=>paperDimensions('Letter'));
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

test('Smart Print uses physical paper sizes, exact 20-card defaults, no overflow',()=>{
 for(const paper of ['A4','F4','Legal','Custom']) {
  for(const orientation of ['landscape','portrait']) {
   for(const mode of ['original','fit','flow']) {
    const l=calculatePrintLayout({paper,orientation,mode,customWidth:208,customHeight:310});
    assert.ok(l.gridWidth<=l.printableWidth&&l.gridHeight<=l.printableHeight);
    assert.ok(l.offsetX>=0&&l.offsetY>=0);
    if(mode!=='flow')assert.equal(l.perPage,20);
    if(mode==='original'||mode==='flow')assert.ok(Math.abs(l.width/l.height-190/98)<1e-9);
    if(mode==='fit'){
      assert.ok(l.gridWidth/l.printableWidth>.99);
      assert.ok(l.gridHeight/l.printableHeight>.99);
      assert.ok(Math.abs(l.width/(l.baseWidth*25.4/96)-l.height/(l.baseHeight*25.4/96))<1e-9);
    }
    const n=l.perPage+1;
    const html=printDocument(Array.from({length:n},(_,i)=>admin({id:'id-'+i,code:'CODE'+i})),{},()=>image,l.options);
    assert.equal((html.match(/class="lt-mks-card"/g)||[]).length,n);
    assert.equal((html.match(/class="lt-mks-sheet"/g)||[]).length,2);
    assert.ok(html.includes('@page{size:'+l.pageWidth+'mm '+l.pageHeight+'mm'));
   }
  }
 }
 assert.deepEqual([calculatePrintLayout({paper:'A4'}).pageWidth,calculatePrintLayout({paper:'A4'}).pageHeight],[297,210]);
 assert.deepEqual([calculatePrintLayout({paper:'F4'}).pageWidth,calculatePrintLayout({paper:'F4'}).pageHeight],[330,210]);
 assert.deepEqual([calculatePrintLayout({paper:'Legal'}).pageWidth,calculatePrintLayout({paper:'Legal'}).pageHeight],[355.6,215.9]);
});
test('Mikhmon flow keeps LoyalTech native card dimensions instead of copying GPL templates',()=>{
 const l=calculatePrintLayout({...DEFAULT_PRINT_OPTIONS,...MIKHMON_FLOW_PRESET});
 assert.equal(l.scale,1);assert.equal(l.columns,6);assert.equal(l.rows,7);
 assert.equal(l.options.marginLeft,7);assert.equal(l.options.marginTop,9);
 assert.equal(l.options.marginRight,3);assert.equal(l.options.marginBottom,3);
});
test('Custom margins, center controls, invalid layout rejection and local per-account preferences',()=>{
 const l=calculatePrintLayout({paper:'Custom',customWidth:200,customHeight:300,rows:3,columns:3,marginTop:10,marginBottom:12,marginLeft:7,marginRight:8,gapX:1.5,gapY:2.5,centerX:false,centerY:false,border:false,cutLines:true,background:false});
 assert.equal(l.offsetX,0);assert.equal(l.offsetY,0);assert.equal(l.perPage,9);
 const html=printDocument([admin()],{},()=>image,l.options);
 assert.match(html,/lt-mks-grid lt-fit lt-plain lt-no-border lt-cut/);
 assert.throws(()=>calculatePrintLayout({rows:0}));
 assert.throws(()=>calculatePrintLayout({gapX:-1}));
 assert.throws(()=>calculatePrintLayout({paper:'Custom',customWidth:100,customHeight:100,columns:10,rows:12}));
 assert.throws(()=>calculatePrintLayout({paper:'F4',rows:Infinity}));
 const vals=new Map();
 globalThis.localStorage={setItem:(k,v)=>vals.set(k,v),getItem:k=>vals.get(k)||null};
 try{
   savePrintPreference('admin','a',{...DEFAULT_PRINT_OPTIONS,paper:'A4'});
   assert.equal(readPrintPreference('admin','a').paper,'A4');
   assert.equal(readPrintPreference('admin','b').paper,'F4');
   assert.equal(readPrintPreference('agent','a').paper,'F4');
   assert.throws(()=>savePrintPreference('admin','a',{...DEFAULT_PRINT_OPTIONS,rows:0}));
   assert.equal(readPrintPreference('admin','a').paper,'A4');
 }finally{delete globalThis.localStorage;}
});

test('live 14-character username/password use full-width credential rows without altering short template',()=>{
 const v=admin({code:'LTTEST12345678',password:'WXYZ1234567890',voucherType:'different'});
 const short=admin({code:'D000000',password:'P000000',voucherType:'different'});
 for(const paper of ['A4','F4']){
  const html=printDocument([v,short],{},()=>image,paper);
  assert.equal((html.match(/class="lt-mks-creds dual stacked"/g)||[]).length,1);
  assert.equal((html.match(/class="lt-mks-creds dual"/g)||[]).length,1);
  assert.ok(html.includes(v.code));assert.ok(html.includes(v.pass));
  assert.match(html,/white-space:nowrap;overflow-wrap:normal/);
  assert.match(html,/--lt-code-size:6\.86px/);
 }
});

test('roomy Fit to Page enlarges short single codes and QR without changing pagination or other modes',()=>{
 const simple=admin({code:'123456',profile:{...profile,usageQuota:0,usageDuration:0}});
 const limited=admin({code:'654321'});
 const dual=admin({code:'112233',password:'998877',voucherType:'different',profile:{...profile,usageQuota:0,usageDuration:0}});
 for(const paper of ['F4','A4']){
  const html=printDocument([simple,limited,dual],{},()=>image,{paper,mode:'fit'});
  assert.match(html,/class="lt-mks-grid lt-fit lt-roomy"/);
  assert.equal((html.match(/data-roomy-single="true"/g)||[]).length,1);
  assert.match(html,/--lt-roomy-code-size:20\.00px/);
  assert.match(html,/\[data-roomy-single\] \.lt-mks-qr\{width:78px;height:78px\}/);
  assert.equal(calculatePrintLayout({paper,mode:'fit'}).perPage,20);
  for(const mode of ['original','flow']){
   const original=printDocument([simple],{},()=>image,{paper,mode});
   assert.doesNotMatch(original,/class="lt-mks-grid[^"]*lt-roomy/);
  }
 }
});
