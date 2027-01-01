import { NextRequest, NextResponse } from 'next/server';
import { requirePermission, checkPermission } from '@/server/middleware/api-auth';
import { prisma } from '@/server/db/client';
import { RouterOSAPI } from 'node-routeros';
import { assertConnectedRouterLicense, assertRouterLicense } from '@/server/services/license/router-device';
import { LicenseError } from '@/server/services/license/core.mjs';
import { licenseError } from '@/server/services/license/http';
import { BandwidthBusy, createBandwidthCoordinator, parseInterfaces, parseTraffic, validInterfaceName } from '@/server/services/mikrotik/dashboard-bandwidth-core.mjs';

export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const runtime = 'nodejs';

const coordinator = createBandwidthCoordinator();
const response = (body: object, status = 200) => NextResponse.json(body, {
  status, headers: { 'Cache-Control': 'no-store, private' },
});

function deadline<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([
    work,
    new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('Router timeout')), ms); }),
  ]).finally(() => { if (timer) clearTimeout(timer); });
}

type RouterCredentials = {id:string; ipAddress:string; username:string|null; password:string|null; port:number};
async function withRouter<T>(router: RouterCredentials, read: (api: RouterOSAPI) => Promise<T>): Promise<T> {
  if (!router.username || !router.password || !router.ipAddress) throw new Error('Router API not configured');
  const port = router.port || 8728;
  const api = new RouterOSAPI({
    host: router.ipAddress, user: router.username, password: router.password, port,
    timeout: 9999, ...(port === 8729 ? { tls: { rejectUnauthorized: true } } : {}),
  });
  // Socket errors can be emitted after a timeout. Do not log credentials or raw errors.
  api.on('error', () => {});
  try {
    await deadline(api.connect(), 4000);
    await assertConnectedRouterLicense(api);
    return await deadline(read(api), 3500);
  } finally {
    try { await deadline(Promise.resolve(api.close()), 500); } catch { /* already closed */ }
  }
}

export async function GET(request: NextRequest) {
  const auth = await requirePermission('dashboard.view');
  if (!auth.authorized) return auth.response;
  const routerPermission = await checkPermission(auth.userId, 'routers.view');
  if (!routerPermission.authorized) return routerPermission.response;

  const routerId = request.nextUrl.searchParams.get('routerId');
  const interfaceName = request.nextUrl.searchParams.get('interface');
  if ((routerId !== null && (!routerId || routerId.length > 128)) ||
      (interfaceName !== null && (!routerId || !validInterfaceName(interfaceName)))) {
    return response({ success: false, error: 'Pilihan router atau interface tidak valid' }, 400);
  }

  try {
    if (routerId === null) {
      const routers = await prisma.router.findMany({
        where: { isActive: true, type: 'mikrotik', username: { not: null }, password: { not: null } },
        select: { id: true, name: true }, orderBy: { name: 'asc' },
      });
      return response({ success: true, routers });
    }

    // Only existing active MikroTik records can be contacted. The browser never supplies host or credentials.
    const router = await prisma.router.findFirst({
      where: { id: routerId, isActive: true, type: 'mikrotik' },
      select: { id: true, ipAddress: true, username: true, password: true, port: true },
    });
    if (!router) return response({ success: false, error: 'Router MikroTik aktif tidak ditemukan' }, 404);
    if (!router.username || !router.password || !router.ipAddress) {
      return response({ success: false, error: 'Kredensial API router belum diatur' }, 422);
    }

    // Check even when a sample would be served from the coordinator cache.
    await assertRouterLicense({...router,port:router.port || 8728});
    if (interfaceName === null) {
      const interfaces = await coordinator.read(router.id, null, () => withRouter(router, async api =>
        parseInterfaces(await api.write('/interface/print', ['=.proplist=name,type,running,disabled,dynamic']))));
      return response({ success: true, routerId: router.id, interfaces });
    }

    const sample = await coordinator.read(router.id, interfaceName, () => withRouter(router, async api => {
      const rows = await api.write('/interface/monitor-traffic', [
        '=once=', '=interface=' + interfaceName,
        '=.proplist=name,rx-bits-per-second,tx-bits-per-second',
      ]);
      return { routerId: router.id, interface: interfaceName, ...parseTraffic(rows, interfaceName), timestamp: new Date().toISOString() };
    }));
    return response({ success: true, ...sample });
  } catch (error) {
    if (error instanceof LicenseError) return licenseError(error);
    if (error instanceof BandwidthBusy) {
      return response({ success: false, error: 'Pemantauan router sedang sibuk; menunggu sampel berikutnya.' }, 503);
    }
    return response({ success: false, error: 'Data MikroTik tidak tersedia. Periksa koneksi API atau interface.' }, 502);
  }
}
