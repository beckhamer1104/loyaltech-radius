import { NextRequest, NextResponse } from 'next/server';
import { requireAgentAuth } from '@/server/middleware/agent-auth';
import { readMksSettings } from '@/server/services/mks-settings';
export const dynamic = 'force-dynamic';
export async function GET(request: NextRequest) {
  const auth = await requireAgentAuth(request);
  if (!auth.authorized) return auth.response;
  try {
    const settings = await readMksSettings();
    const color = settings.agentColors[auth.agentId];
    return NextResponse.json({settings:{...settings,agentColors:color?{[auth.agentId]:color}:{}}});
  } catch { return NextResponse.json({error:'Gagal membaca pengaturan MKS'},{status:500}); }
}
