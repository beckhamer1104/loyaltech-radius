import { licenseStore } from '@/server/services/license/store';
import { result,licenseError,validMutation,readToken,acceptActivationAttempt } from '@/server/services/license/http';

export const dynamic='force-dynamic';
export const runtime='nodejs';
export async function POST(request:Request){
  if(!validMutation(request))return result({success:false,error:'Permintaan aktivasi tidak diizinkan.'},403);
  if(!acceptActivationAttempt())return result({success:false,error:'Terlalu banyak percobaan aktivasi. Tunggu satu menit.'},429);
  try{
    const metadata=licenseStore.importToken(await readToken(request),{bootstrap:true});
    return result({success:true,license:metadata});
  }catch(error){return licenseError(error)}
}
