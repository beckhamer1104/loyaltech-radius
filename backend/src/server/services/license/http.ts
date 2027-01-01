import 'server-only';
import { NextResponse } from 'next/server';
import { LicenseError, MAX_TOKEN_LENGTH } from './core.mjs';

export function result(data:object,status=200){
  return NextResponse.json(data,{status,headers:{'Cache-Control':'no-store, private'}});
}
export function licenseError(error:unknown){
  if(error instanceof LicenseError)return result({success:false,code:error.code,error:error.message},
    ['KEY_CONFIG','CLOCK','CLOCK_ROLLBACK','STORAGE','BUSY'].includes(error.code)?503:403);
  return result({success:false,error:'Pemeriksaan lisensi tidak tersedia.'},503);
}
// Accept only same-origin browser JSON requests with a non-simple header. The trusted reverse
// proxy must overwrite Host/X-Forwarded-Host and not accept arbitrary forwarded host values.
export function validMutation(request:Request){
  if(request.headers.get('x-requested-with')!=='LoyalTech-License') return false;
  const contentType=request.headers.get('content-type')?.split(';',1)[0].trim().toLowerCase();
  if(contentType!=='application/json')return false;
  const origin=request.headers.get('origin');
  if(!origin||request.headers.get('sec-fetch-site')==='cross-site')return false;
  try{
    const url=new URL(origin);
    if(!['http:','https:'].includes(url.protocol)||url.username||url.password||url.pathname!=='/'||url.search||url.hash)return false;
    const hosts=[request.headers.get('host'),request.headers.get('x-forwarded-host')];
    return hosts.includes(url.host);
  }catch{return false}
}
// Local rate limit per Node worker. Proxy/Redis-wide limits are a deployment prerequisite.
let bucket=0,attempts=0;
export function acceptActivationAttempt(now=Date.now()){
  const minute=Math.floor(now/60000);
  if(minute!==bucket){bucket=minute;attempts=0}
  return ++attempts<=20;
}
export async function readBoundedJson(request:Request,limit:number){
  if(!request.body)throw new LicenseError('FORMAT','Isi lisensi kosong.');
  const reader=request.body.getReader();
  let size=0; const chunks:Uint8Array[]=[];
  try{
    while(true){
      const {done,value}=await reader.read(); if(done)break;
      size+=value.byteLength;
      if(size>limit){await reader.cancel();throw new LicenseError('FORMAT','Lisensi terlalu panjang.')}
      chunks.push(value);
    }
  }finally{reader.releaseLock()}
  let body:any;
  try{body=JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{throw new LicenseError('FORMAT','Isi lisensi tidak valid.')}
  return body;
}
export async function readToken(request:Request){
  const body=await readBoundedJson(request,MAX_TOKEN_LENGTH+64);
  if(!body||typeof body.token!=='string'||body.token.trim().length>MAX_TOKEN_LENGTH)
    throw new LicenseError('FORMAT','License Key tidak valid.');
  return body.token.trim();
}
