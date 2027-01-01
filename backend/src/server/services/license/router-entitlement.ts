import 'server-only';
import { prisma } from '@/server/db/client';
import { LicenseError } from './core.mjs';
import { assertRouterLicense } from './router-device';

// Require a unique active NAS, never assume a lone or random router is the target.
// A NAS's management endpoint may differ from the session's NAS IP.
export async function requireLicensedNas(address: string) {
  const routers = await prisma.router.findMany({
    where: { isActive: true, OR: [{ nasname: address }, { ipAddress: address }] },
    take: 2,
  });
  if (routers.length !== 1) throw new LicenseError(
    'DEVICE_ID_UNAVAILABLE', 'Target NAS tidak teridentifikasi secara unik.');
  const router = routers[0];
  const identity = await assertRouterLicense({
    ipAddress: router.ipAddress || router.nasname,
    username: router.username,
    password: router.password,
    port: router.port || 8728,
  });
  return { router, identity };
}
