import { checkAuth } from '@/server/middleware/api-auth';
import { isSuperAdmin } from '@/server/auth/permissions';
import { prisma } from '@/server/db/client';
import { licenseStore } from '@/server/services/license/store';
import { result,licenseError } from '@/server/services/license/http';

export const dynamic='force-dynamic';
export const runtime='nodejs';
export async function GET(){
  const auth=await checkAuth({licenseRecovery:true});
  if(!auth.authorized)return auth.response;
  if(!await isSuperAdmin(auth.userId))return result({error:'Akses Super Admin diperlukan.'},403);
  try{
    const status=licenseStore.list();
    const routers=await prisma.router.findMany({
      where:{type:'mikrotik'},select:{id:true,name:true,isActive:true},orderBy:{name:'asc'},
    });
    return result({...status,routers,history:licenseStore.history()});
  }catch(error){return licenseError(error)}
}
