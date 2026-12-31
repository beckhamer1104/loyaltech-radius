import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
import {printDocument,normalize} from '../src/lib/utils/mksNative.mjs';
// Real Chromium print pagination, using only dummy non-production vouchers.
test('Chromium A4/F4 PDF page count and physical paper dimensions',()=>{
 const folder=mkdtempSync(join(tmpdir(),'lt-mks-print-'));
 const chrome=process.env.CHROME_BIN||'google-chrome';
 const image='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jP1sAAAAASUVORK5CYII=';
 try{
  for(const paper of ['A4','F4'])for(const n of [1,19,20,21,40,41,100,500]){
   const vouchers=Array.from({length:n},(_,i)=>normalize({id:String(i),code:'DEMO'+i,voucherType:'same',profile:{sellingPrice:3000,validityValue:1,validityUnit:'DAYS'}},'admin',[],null));
   const input=join(folder,paper+n+'.html'),output=join(folder,paper+n+'.pdf');
   writeFileSync(input,printDocument(vouchers,{},()=>image,paper));
   execFileSync(chrome,['--headless','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--no-pdf-header-footer','--virtual-time-budget=2000','--user-data-dir='+join(folder,'chrome'),'--print-to-pdf='+output,pathToFileURL(input).href],{stdio:'ignore',timeout:60000});
   const info=execFileSync('pdfinfo',[output],{encoding:'utf8'});
   assert.equal(Number(info.match(/^Pages:\s+(\d+)/m)[1]),Math.ceil(n/20),paper+' '+n);
   const [,width,height]=info.match(/^Page size:\s+([\d.]+) x ([\d.]+) pts/m);
   assert.ok(Math.abs(Number(width)-(paper==='A4'?297:330)*72/25.4)<2,info);
   assert.ok(Math.abs(Number(height)-210*72/25.4)<2,info);
  }
 }finally{rmSync(folder,{recursive:true,force:true});}
});
