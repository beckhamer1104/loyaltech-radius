import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,rmSync,mkdirSync,copyFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
import {printDocument} from '../src/lib/utils/mksNative.mjs';
import {demo,pngForQr} from './mks-print-fixtures.mjs';
import {calculatePrintLayout,DEFAULT_PRINT_OPTIONS,MIKHMON_FLOW_PRESET} from '../src/lib/utils/mksPrintLayout.mjs';
const previewDir=process.env.MKS_PREVIEW_DIR;
// Real Chromium physical PDF sizes, no invented data or printed browser headers.
test('Chromium print PDF physical size, exact pagination, every dummy credential once',()=>{
 const folder=mkdtempSync(join(tmpdir(),'lt-mks-print-'));
 const chrome=process.env.CHROME_BIN||'google-chrome';
 const cases=[];
 for(const paper of ['A4','F4'])for(const n of [1,19,20,21,40,41,100,500])cases.push({paper,n});
 for(const paper of ['A4','F4','Legal','Custom'])for(const orientation of ['landscape','portrait'])for(const mode of ['fit','original','flow']){
  if((paper==='A4'||paper==='F4')&&orientation==='landscape'&&mode==='fit')continue;
  cases.push({paper,orientation,mode,n:21});
 }
 if(previewDir)mkdirSync(previewDir,{recursive:true});
 try{
  for(const [i,can] of cases.entries()){
   const {n,...opt}=can;
   const options={...DEFAULT_PRINT_OPTIONS,...(opt.mode==='flow'?MIKHMON_FLOW_PRESET:{}),...opt};
   const layout=calculatePrintLayout(options),vouchers=demo(n);
   const name='mks-'+i+'-'+options.paper+'-'+options.orientation+'-'+options.mode+'-'+n;
   const input=join(folder,name+'.html'),output=join(folder,name+'.pdf');
   // Unique test QR for all small print jobs. Large pagination fixtures reuse an
   // actual QR bitmap to keep CI focused on page count and text extraction.
   const fixture=n>40?pngForQr({...vouchers[0],loginURL:'http://loyaltech.gtlo/login'}):null;
   writeFileSync(input,printDocument(vouchers,{},fixture?()=>fixture:pngForQr,options));
   execFileSync(chrome,['--headless','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--no-pdf-header-footer','--virtual-time-budget=2000','--user-data-dir='+join(folder,'chrome'),'--print-to-pdf='+output,pathToFileURL(input).href],{stdio:'ignore',timeout:90000});
   const info=execFileSync('pdfinfo',[output],{encoding:'utf8'});
   assert.equal(Number(info.match(/^Pages:\s+(\d+)/m)[1]),Math.ceil(n/layout.perPage),name+' pages');
   const [,width,height]=info.match(/^Page size:\s+([\d.]+) x ([\d.]+) pts/m);
   assert.ok(Math.abs(Number(width)-layout.pageWidth*72/25.4)<2,info);
   assert.ok(Math.abs(Number(height)-layout.pageHeight*72/25.4)<2,info);
   const extracted=execFileSync('pdftotext',[output,'-'],{encoding:'utf8'});
   for(const v of vouchers)assert.equal(extracted.split(v.code).length-1,1,name+' missing/duplicate: '+v.code);
   assert.doesNotMatch(extracted,/file:\/\//);
   if(previewDir&&n===20&&options.orientation==='landscape'&&options.mode==='fit')copyFileSync(output,join(previewDir,'Voucher-MKS-V46-'+options.paper+'.pdf'));
  }
 }finally{rmSync(folder,{recursive:true,force:true});}
});

// Exercise the live lab failure case: both credentials are 14 characters,
// and use isolated dummy values, never voucher credentials from production.
test('dual long credentials print as complete strings on A4/F4',()=>{
 const folder=mkdtempSync(join(tmpdir(),'lt-mks-long-'));
 const chrome=process.env.CHROME_BIN||'google-chrome';
 try{
  const vouchers=demo(3).map((v,i)=>({...v,type:'different',code:'LTTEST1234567'+i,pass:'WXYZ123456789'+i}));
  for(const paper of ['A4','F4'])for(const mode of ['fit','original']){
   const options={...DEFAULT_PRINT_OPTIONS,paper,mode};
   const input=join(folder,paper+'-'+mode+'.html'),output=join(folder,paper+'-'+mode+'.pdf');
   writeFileSync(input,printDocument(vouchers,{},pngForQr,options));
   execFileSync(chrome,['--headless','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--no-pdf-header-footer','--virtual-time-budget=2000','--user-data-dir='+join(folder,'chrome'),'--print-to-pdf='+output,pathToFileURL(input).href],{stdio:'ignore',timeout:90000});
   const info=execFileSync('pdfinfo',[output],{encoding:'utf8'});
   assert.equal(Number(info.match(/^Pages:\s+(\d+)/m)[1]),1);
   const extracted=execFileSync('pdftotext',[output,'-'],{encoding:'utf8'});
   for(const v of vouchers)for(const value of [v.code,v.pass])assert.equal(extracted.split(value).length-1,1,paper+' '+mode+' missing, split or duplicate dummy credential');
  }
 }finally{rmSync(folder,{recursive:true,force:true});}
});

// The live lab 5x4 layout uses short numeric vouchers without usage caps.
test('expanded short numeric vouchers fill one A4/F4 sheet and remain intact',()=>{
 const folder=mkdtempSync(join(tmpdir(),'lt-mks-roomy-'));
 const chrome=process.env.CHROME_BIN||'google-chrome';
 try{
  const vouchers=demo(20).map((v,i)=>({...v,code:String(630000+i),pass:String(630000+i),type:'same',quota:'UNLIMITED',duration:'UNLIMITED',agent:'Aldo',agentKey:'lab-aldo'}));
  for(const paper of ['A4','F4']){
   const options={...DEFAULT_PRINT_OPTIONS,paper};
   const input=join(folder,paper+'.html'),output=join(folder,paper+'.pdf');
   writeFileSync(input,printDocument(vouchers,{},pngForQr,options));
   execFileSync(chrome,['--headless','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--no-pdf-header-footer','--virtual-time-budget=2000','--user-data-dir='+join(folder,'chrome'),'--print-to-pdf='+output,pathToFileURL(input).href],{stdio:'ignore',timeout:90000});
   const info=execFileSync('pdfinfo',[output],{encoding:'utf8'});
   assert.equal(Number(info.match(/^Pages:\s+(\d+)/m)[1]),1);
   const extracted=execFileSync('pdftotext',[output,'-'],{encoding:'utf8'});
   for(const v of vouchers)assert.equal(extracted.split(v.code).length-1,1,paper+' missing/split/duplicate code');
   assert.equal((extracted.match(/MASA AKTIF:/g)||[]).length,20,paper+' validity labels');
   assert.equal((extracted.match(/AGEN: Aldo/g)||[]).length,20,paper+' agent labels');
  }
 }finally{rmSync(folder,{recursive:true,force:true});}
});
