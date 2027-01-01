import { licenseStore } from '@/server/services/license/store';
import { result,licenseError } from '@/server/services/license/http';

export const dynamic='force-dynamic';
export const runtime='nodejs';
export async function GET(){
  try{
    const {machineId,configured,active}=licenseStore.list();
    return result({machineId,configured,active});
  }catch(error){return licenseError(error)}
}
