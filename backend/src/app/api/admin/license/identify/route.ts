import { checkAuth } from '@/server/middleware/api-auth';
import { isSuperAdmin } from '@/server/auth/permissions';
import { prisma } from '@/server/db/client';
import { withRouterIdentity } from '@/server/services/license/router-device';
import { LicenseError, parseNewRouterIdentityRequest } from '@/server/services/license/core.mjs';
import { licenseStore } from '@/server/services/license/store';
import { result,licenseError,validMutation,acceptActivationAttempt,readBoundedJson } from '@/server/services/license/http';

export const dynamic='force-dynamic';
export const runtime='nodejs';
export async function POST(request:Request){
  if(!validMutation(request))return result({error:'Permintaan identifikasi tidak diizinkan.'},403);
  const auth=await checkAuth({licenseRecovery:true});
  if(!auth.authorized)return auth.response;
  if(!await isSuperAdmin(auth.userId))return result({error:'Akses Super Admin diperlukan.'},403);
  if(!acceptActivationAttempt())return result({error:'Terlalu banyak percobaan. Tunggu satu menit.'},429);
  try{
    const body=await readBoundedJson(request,4096);
    let routerId:string|null=null;
    let router:{ipAddress:string;username:string|null;password:string|null;port:number};
    if(body?.mode==='new'){
      // Read-only discovery for an activated installation; never create a router or grant access.
      if(!licenseStore.list().active)return result({success:false,code:'LICENSE_REQUIRED',error:'Aktivasi awal diperlukan.'},403);
      router=parseNewRouterIdentityRequest(body);
    }else{
      if(!body||Object.keys(body).length!==1||typeof body.routerId!=='string'||body.routerId.length>128||!body.routerId)
        return result({error:'Router tidak valid.'},400);
      const id=body.routerId as string;
      routerId=id;
      const existing=await prisma.router.findFirst({where:{id,type:'mikrotik'},select:{id:true,ipAddress:true,username:true,password:true,port:true}});
      if(!existing)return result({error:'Router tidak ditemukan.'},404);
      router=existing;
    }
    return await withRouterIdentity(router,async identity=>{
      const metadata=licenseStore.list();
      let status='Unlicensed',licenseId:string|null=null,expiresAt:string|null=null;
      try{
        const license=licenseStore.assertRouter(identity.deviceId);
        licenseId=license.licenseId; expiresAt=license.expiresAt;
        status=expiresAt===null?'Permanent':Date.parse(expiresAt)-Date.now()<=30*86400000?'Expiring soon':'Active';
      }catch(e){
        const existing=metadata.licenses.find(l=>l.routerDeviceId===identity.deviceId);
        status=existing?.status??(e instanceof LicenseError&&e.code==='UNLICENSED'?'Unlicensed':'Unavailable');
      }
      return result({success:true,routerId,identity,status,licenseId,expiresAt,connection:'Online'});
    });
  }catch(error){return licenseError(error)}
}
