import { checkAuth } from '@/server/middleware/api-auth';
import { isSuperAdmin } from '@/server/auth/permissions';
import { licenseStore } from '@/server/services/license/store';
import { result,licenseError,validMutation,readToken,acceptActivationAttempt } from '@/server/services/license/http';

export const dynamic='force-dynamic';
export const runtime='nodejs';
export async function POST(request:Request){
  if(!validMutation(request))return result({success:false,error:'Permintaan aktivasi tidak diizinkan.'},403);
  const auth=await checkAuth({licenseRecovery:true});
  if(!auth.authorized)return auth.response;
  if(!await isSuperAdmin(auth.userId))return result({error:'Akses Super Admin diperlukan.'},403);
  if(!acceptActivationAttempt())return result({error:'Terlalu banyak percobaan. Tunggu satu menit.'},429);
  try{
    const metadata=licenseStore.importToken(await readToken(request));
    return result({success:true,license:metadata});
  }catch(error){return licenseError(error)}
}
