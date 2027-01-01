import {deflateSync} from 'node:zlib';
import {normalize,qrMatrix} from '../src/lib/utils/mksNative.mjs';
// No additional dependencies: PNG fixture uses the production QR matrix.
const crc32=buf=>{let crc=0xffffffff;for(const b of buf){crc^=b;for(let bit=0;bit<8;bit++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}return (crc^0xffffffff)>>>0;};
function chunk(type,data){
 const bytes=Buffer.concat([Buffer.from(type),data]),out=Buffer.alloc(12+data.length);
 out.writeUInt32BE(data.length,0);bytes.copy(out,4);out.writeUInt32BE(crc32(bytes),8+data.length);return out;
}
export function pngForQr(v){
 const qr=qrMatrix(v),n=qr.length,cell=6,size=(n+8)*cell,header=Buffer.alloc(13),matrix=Buffer.alloc(size*(size+1),255);
 header.writeUInt32BE(size,0);header.writeUInt32BE(size,4);header[8]=8;header[9]=0;
 for(let y=0;y<size;y++)matrix[y*(size+1)]=0;
 qr.forEach((row,y)=>row.forEach((on,x)=>{if(on)for(let yy=0;yy<cell;yy++)for(let xx=0;xx<cell;xx++)matrix[((y+4)*cell+yy)*(size+1)+1+(x+4)*cell+xx]=0;}));
 return 'data:image/png;base64,'+Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',header),chunk('IDAT',deflateSync(matrix)),chunk('IEND',Buffer.alloc(0))]).toString('base64');
}
export const demo=n=>Array.from({length:n},(_,i)=>normalize({id:String(i),code:'D'+String(i).padStart(6,'0'),voucherType:'same',profile:{sellingPrice:3000,validityValue:1,validityUnit:'DAYS',usageQuota:i%2===0?1073741824:0,usageDuration:i%3===0?4:0,usageDurationUnit:'HOURS'}},'admin',[],null));
