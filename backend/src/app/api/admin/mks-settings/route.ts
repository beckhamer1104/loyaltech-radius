import { NextResponse } from 'next/server';
import { requirePermission } from '@/server/middleware/api-auth';
import { readMksSettings, saveMksSection, saveAgentColor } from '@/server/services/mks-settings';
import { prisma } from '@/server/db/client';
export const dynamic = 'force-dynamic';
export async function GET(request: Request) {
  const edit = new URL(request.url).searchParams.get('edit') === '1';
  const auth = await requirePermission(edit?'hotspot.manage':'vouchers.view');
  if (!auth.authorized) return auth.response;
  try {
    const settings = await readMksSettings();
    if (!edit) return NextResponse.json({settings});
    const [agents,profiles] = await Promise.all([
      prisma.agent.findMany({select:{id:true,name:true},orderBy:{name:'asc'}}),
      prisma.hotspotProfile.findMany({select:{id:true,name:true,sellingPrice:true},orderBy:{sellingPrice:'asc'}}),
    ]);
    return NextResponse.json({settings,agents,profiles});
  } catch { return NextResponse.json({error:'Gagal membaca pengaturan MKS'}, {status:500}); }
}
export async function PUT(request: Request) {
  const auth = await requirePermission('hotspot.manage');
  if (!auth.authorized) return auth.response;
  if (!request.headers.get('content-type')?.startsWith('application/json')) return NextResponse.json({error:'JSON diperlukan'},{status:415});
  try {
    const raw = await request.text();
    if (raw.length > 1000000) return NextResponse.json({error:'Data terlalu besar'},{status:413});
    const {section,value} = JSON.parse(raw);
    await saveMksSection(section,value);
    return NextResponse.json({settings:await readMksSettings()});
  } catch { return NextResponse.json({error:'Pengaturan tidak valid atau gagal disimpan'},{status:400}); }
}

// Update just one existing agent, never replace another agent's setting.
export async function PATCH(request:Request) {
  const auth=await requirePermission('hotspot.manage');
  if(!auth.authorized)return auth.response;
  if(!request.headers.get('content-type')?.startsWith('application/json'))return NextResponse.json({error:'JSON diperlukan'},{status:415});
  try{
    const raw=await request.text();
    if(raw.length>1000)return NextResponse.json({error:'Data terlalu besar'},{status:413});
    const {agentId,color}=JSON.parse(raw);
    if(typeof agentId!=='string'||!/^[a-zA-Z0-9_-]{1,100}$/.test(agentId)||!(color===null||typeof color==='string'&&/^#[0-9a-f]{6}$/i.test(color)))return NextResponse.json({error:'Warna atau ID agen tidak valid'},{status:400});
    const agent=await prisma.agent.findUnique({where:{id:agentId},select:{id:true}});
    if(!agent)return NextResponse.json({error:'Agen tidak ditemukan'},{status:404});
    await saveAgentColor(agentId,color);
    return NextResponse.json({settings:await readMksSettings()});
  }catch{return NextResponse.json({error:'Gagal menyimpan warna agen'},{status:500});}
}
