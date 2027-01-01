import 'server-only';
import { RouterOSAPI } from 'node-routeros';
import { LicenseError, isChrBoardName, makeRouterDeviceId } from './core.mjs';
import { licenseStore } from './store';

type RouterCredentials = {ipAddress:string; username:string|null; password:string|null; port:number};
export type RouterIdentity = {deviceId:string; model:string; kind:'routerboard'|'chr'};
type RouterReader = {write(command:string, params:string[]):Promise<unknown[]>};

function deadline<T>(work:Promise<T>,ms:number):Promise<T>{
  let timer:ReturnType<typeof setTimeout>|undefined;
  return Promise.race([work,new Promise<never>((_,reject)=>{
    timer=setTimeout(()=>reject(new Error('Router API timeout')),ms);
  })]).finally(()=>{if(timer)clearTimeout(timer)});
}
function row(rows:unknown):Record<string,unknown>{
  if(!Array.isArray(rows)||rows.length!==1||!rows[0]||typeof rows[0]!=='object')
    throw new LicenseError('DEVICE_ID_UNAVAILABLE','Respons identitas MikroTik tidak valid.');
  return rows[0] as Record<string,unknown>;
}
// No IP address, MAC, hostname, board model or credentials are used as fallback identity.
export async function identifyConnectedRouter(api:RouterReader):Promise<RouterIdentity>{
  const resource=row(await deadline(api.write('/system/resource/print',['=.proplist=board-name']),3500));
  const boardName=String(resource['board-name']??'').trim();
  if(isChrBoardName(boardName)){
    const license=row(await deadline(api.write('/system/license/print',['=.proplist=system-id']),3500));
    return {kind:'chr',model:'CHR',deviceId:makeRouterDeviceId('chr',license['system-id'])};
  }
  const board=row(await deadline(api.write('/system/routerboard/print',['=.proplist=routerboard,serial-number,model']),3500));
  if(![true,'true','yes'].includes(board.routerboard as any))
    throw new LicenseError('DEVICE_ID_UNAVAILABLE','RouterBOARD atau CHR yang teridentifikasi diperlukan.');
  return {kind:'routerboard',model:String(board.model??boardName).slice(0,80),deviceId:makeRouterDeviceId('routerboard',board['serial-number'])};
}
export async function withRouterIdentity<T>(router:RouterCredentials, action:(identity:RouterIdentity, api:RouterOSAPI)=>Promise<T>):Promise<T>{
  if(!router.ipAddress||!router.username||!router.password||!Number.isInteger(router.port)||router.port<1||router.port>65535)
    throw new LicenseError('DEVICE_ID_UNAVAILABLE','Kredensial API MikroTik belum lengkap.');
  const api=new RouterOSAPI({
    host:router.ipAddress,user:router.username,password:router.password,port:router.port,timeout:9999,
    ...(router.port===8729?{tls:{rejectUnauthorized:true}}:{}),
  });
  api.on('error',()=>{});
  try{
    await deadline(api.connect(),4000);
    return await action(await identifyConnectedRouter(api),api);
  }catch(e){
    if(e instanceof LicenseError)throw e;
    throw new LicenseError('DEVICE_ID_UNAVAILABLE','Identitas perangkat tidak dapat dibaca. Periksa koneksi dan izin RouterOS API.');
  }finally{try{await deadline(Promise.resolve(api.close()),500)}catch{/* closed or unavailable */}}
}
export async function assertConnectedRouterLicense(api:RouterReader):Promise<RouterIdentity>{
  const identity=await identifyConnectedRouter(api);
  licenseStore.assertRouter(identity.deviceId);
  return identity;
}
export async function assertRouterLicense(router:RouterCredentials):Promise<RouterIdentity>{
  return withRouterIdentity(router,async identity=>{
    licenseStore.assertRouter(identity.deviceId);
    return identity;
  });
}
